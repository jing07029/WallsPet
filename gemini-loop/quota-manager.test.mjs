import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { EventEmitter } from 'node:events';
import { PassThrough, Writable } from 'node:stream';
import { AntigravityQuotaProbe, CodexQuotaProbe, DualQuotaManager, clampFraction, quotaLevel, formatResetText, formatStaleNote, sanitizeErrorName, resolveSpawnSpec } from './quota-manager.mjs';

const temp = t => { const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'hakimi-quota-')); t.after(() => fs.rmSync(dir, { recursive: true, force: true })); return dir; };
const gemini = (left = 0.09, updatedAt = 123456) => AntigravityQuotaProbe.parseQuotaResponse({ groups: [{ displayName: 'Gemini Models', buckets: [{ remainingFraction: left, window: '5h', resetTime: 2000000000 }] }] }, { updatedAt });
const gpt = (updatedAt = 123456) => CodexQuotaProbe.parseRateLimits({ primary: { usedPercent: 5, resetsAt: 2000000000 }, secondary: { usedPercent: 20, windowDurationMins: 10080, resetsAt: 2000000000 } }, { updatedAt, nowSec: 1000 });
const fixture = (t, overrides = {}) => {
  const calls = { gemini: 0, gpt: 0 };
  const manager = new DualQuotaManager({ cachePath: path.join(temp(t), 'quota-cache.json'), antigravityProbe: { queryLive: async () => { calls.gemini++; return gemini(); } }, codexProbe: { queryLive: async () => { calls.gpt++; return gpt(); } }, ...overrides });
  return { manager, calls };
};

test('fractions, exact warning thresholds and error-name sanitization', () => {
  assert.equal(clampFraction(-1), 0); assert.equal(clampFraction(2), 1); assert.equal(clampFraction(0.42), 0.42);
  for (const v of [NaN, Infinity, -Infinity, '0.5', undefined]) assert.throws(() => clampFraction(v), RangeError);
  assert.deepEqual([0, 10, 11, 20, 35, 36, 100].map(quotaLevel), ['low', 'low', 'mid', 'mid', 'mid', 'ok', 'ok']);
  assert.equal(sanitizeErrorName({ code: 'ECONNRESET', message: 'secret' }), 'ECONNRESET');
  assert.equal(sanitizeErrorName({ name: 'Type-Error /!' }), 'TypeError');
  assert.equal(sanitizeErrorName({}), 'Error'); assert.equal(sanitizeErrorName({ code: 'x'.repeat(80) }).length, 40);
});

test('localized reset and stale times at day/week boundaries', () => {
  const now = new Date(2026, 0, 1, 10, 20).getTime() / 1000;
  const reset = now + 3600;
  assert.equal(formatResetText(reset, now), '11:20');
  assert.equal(formatResetText(null, now), ''); assert.equal(formatResetText(NaN, now), '');
  const next = now + 86400, day = new Date(next * 1000).getDay();
  const labels = { 'zh-CN': ['周日','周一','周二','周三','周四','周五','周六'], 'zh-TW': ['週日','週一','週二','週三','週四','週五','週六'], en: ['Sun','Mon','Tue','Wed','Thu','Fri','Sat'], ja: ['日','月','火','水','木','金','土'], ko: ['일','월','화','수','목','금','토'] };
  for (const [lang, days] of Object.entries(labels)) assert.equal(formatResetText(next, now, lang), days[day]);
  assert.equal(formatResetText(now + 604800, now), '1/8');
  assert.equal(formatResetText(now - 60, now), '10:19');
  assert.deepEqual(['zh-CN','zh-TW','en','ja','ko'].map(l => formatStaleNote(now * 1000, l)), ['10:20 的数据','10:20 的資料','Cached 10:20','10:20 のデータ','10:20 데이터']);
});

test('Antigravity summary groups select Gemini only and normalize windows/reset times', () => {
  const snap = AntigravityQuotaProbe.parseQuotaResponse({ response: { groups: [
    { name: 'Other Models', buckets: [{ remainingFraction: 0 }] },
    { displayName: '  GEMINI Models ', buckets: [{ remainingFraction: 1.5, resetTime: '2030-01-02T03:04:05Z' }, { remainingFraction: 0.10, window: 'weekly', resetTime: '2000000000' }, { remainingFraction: 0.35, window: 'daily', resetTime: 'invalid' }, { remainingFraction: 'invalid' }] },
    { groupName: 'gemini models', buckets: [{ remainingFraction: -1, window: 'other' }] }
  ] } }, { updatedAt: 12 });
  assert.equal(snap.available, true); assert.equal(snap.source, 'live'); assert.equal(snap.updatedAt, 12); assert.equal(snap.low, true);
  assert.deepEqual(snap.bars.map(b => [b.provider,b.group,b.window,b.leftPct,b.level]), [['gemini','Gemini','5h',100,'ok'],['gemini','Gemini','weekly',10,'low'],['gemini','Gemini','daily',35,'mid'],['gemini','Gemini','5h',0,'low']]);
  assert.deepEqual(snap.bars.map(b => b.resetAt), [Date.parse('2030-01-02T03:04:05Z') / 1000, 2000000000, null, null]);
});

test('Antigravity GetUserStatus fallback chooses minimum remaining Gemini model', () => {
  const snap = AntigravityQuotaProbe.parseQuotaResponse({ userStatus: { cascadeModelConfigData: { clientModelConfigs: [
    { model: 'claude', quotaInfo: { remainingFraction: 0 } },
    { modelId: 'gemini-pro', disabled: true, quotaInfo: { remainingFraction: 0 } },
    { displayName: 'Gemini disabled', enabled: false, quotaInfo: { remainingFraction: 0 } },
    { model: 'gemini-no-quota' },
    { label: 'Gemini Pro', quotaInfo: { remainingFraction: 0.8 } },
    { name: 'Gemini Flash', quotaInfo: { remainingFraction: 0.2, resetTime: 2000000000 } }
  ] } } });
  assert.equal(snap.bars.length, 1); assert.equal(snap.bars[0].leftPct, 20); assert.equal(snap.low, false);
});

test('empty and invalid Antigravity payloads are unavailable', () => {
  for (const payload of [null, undefined, false, '', [], {}, { groups: {} }, { groups: [null, { name: 'Gemini Models', buckets: [{}, { remainingFraction: 'NaN' }] }] }, { userStatus: { cascadeModelConfigData: { clientModelConfigs: {} } } }]) {
    const snap = AntigravityQuotaProbe.parseQuotaResponse(payload);
    assert.equal(snap.available, false); assert.equal(snap.source, 'unavailable'); assert.deepEqual(snap.bars, []);
  }
});

test('findHub picks newest alive PID and skips invalid hubs', t => {
  const dir = temp(t); const alive = new Set([11, 22]);
  const hub = (name, value, seconds) => { const file = path.join(dir, name); fs.writeFileSync(file, typeof value === 'string' ? value : JSON.stringify(value)); fs.utimesSync(file, seconds, seconds); };
  hub('hub_old.json', { pid: 11, csrfToken: 'test-token', port: 1234 }, 1);
  hub('hub_new.json', { pid: 22, csrfToken: 'test-token', httpsPort: '2345' }, 2);
  hub('hub_dead.json', { pid: 33, csrfToken: 'test-token', port: 1234 }, 3);
  hub('hub_empty.json', { pid: 22, csrfToken: ' ', port: 1234 }, 4);
  hub('hub_bad-port.json', { pid: 22, csrfToken: 'test-token', port: 65536 }, 5);
  hub('hub_fractional.json', { pid: 22, csrfToken: 'test-token', port: 12.5 }, 6);
  hub('hub_bad.json', '{invalid', 7);
  hub('other.json', { pid: 22, csrfToken: 'test-token', port: 9999 }, 8);
  const probe = new AntigravityQuotaProbe({ daemonDir: dir, pidAliveFn: p => alive.has(p) });
  assert.equal(probe.findHub().httpsPort, 2345);
  alive.delete(22); assert.equal(probe.findHub().httpsPort, 1234);
  alive.clear(); assert.equal(probe.findHub(), null); assert.equal(probe.findHub(path.join(dir, 'missing')), null);
  assert.equal(AntigravityQuotaProbe.isPidAlive(process.pid), true);
  for (const pid of [0, -1, 1.5, '12', null]) assert.equal(probe.isPidAlive(pid), false);
});

test('Antigravity RPC uses fixed HTTPS loopback, exact method order and CSRF header', async () => {
  const requests = [];
  const probe = new AntigravityQuotaProbe({ request: (opts, callback) => {
    const req = new EventEmitter(); req.destroy = () => {}; req.end = body => {
      requests.push({ opts, body: JSON.parse(body) });
      queueMicrotask(() => { const res = new PassThrough(); res.statusCode = 200; callback(res); res.end(JSON.stringify(requests.length === 1 ? {} : { userStatus: { cascadeModelConfigData: { clientModelConfigs: [{ model: 'gemini', quotaInfo: { remainingFraction: 0.4 } }] } } })); });
    }; return req;
  } });
  probe.findHub = () => ({ httpsPort: 1234, csrfToken: 'test-token' });
  assert.equal((await probe.queryLive()).bars[0].leftPct, 40);
  assert.deepEqual(requests.map(r => r.opts.path.split('/').at(-1)), ['RetrieveUserQuotaSummary', 'GetUserStatus']);
  for (const { opts, body } of requests) {
    assert.equal(opts.hostname, '127.0.0.1'); assert.equal(opts.rejectUnauthorized, false); assert.equal(opts.method, 'POST'); assert.equal(opts.agent, false);
    assert.equal(opts.headers['X-Codeium-Csrf-Token'], 'test-token'); assert.equal(opts.headers['Content-Length'], Buffer.byteLength(JSON.stringify(body)));
    assert.deepEqual(body, { metadata: { ideName: 'antigravity', extensionName: 'antigravity', locale: 'en' } });
  }
});

test('Antigravity RPC stops after first available result, rejects absent daemon and enforces deadline', async () => {
  const noHub = new AntigravityQuotaProbe(); noHub.findHub = () => null;
  await assert.rejects(noHub.queryLive(), { code: 'ConnectionError' });
  let count = 0;
  const probe = new AntigravityQuotaProbe({ request: (opts, callback) => {
    count++; const req = new EventEmitter(); req.destroy = () => {}; req.end = () => queueMicrotask(() => { const res = new PassThrough(); res.statusCode = 200; callback(res); res.end(JSON.stringify({ groups: [{ name: 'Gemini Models', buckets: [{ remainingFraction: 1 }] }] })); }); return req;
  } });
  probe.findHub = () => ({ httpsPort: 1234, csrfToken: 'test-token' });
  assert.equal((await probe.queryLive()).available, true); assert.equal(count, 1);
  let destroyed = false;
  probe.request = () => Object.assign(new EventEmitter(), { end() {}, destroy() { destroyed = true; } });
  await assert.rejects(probe.queryLive({ timeoutMs: 15 }), { code: 'TimeoutError' }); assert.equal(destroyed, true);
});

test('Codex primary/secondary windows, clamping, expired reset and envelopes', () => {
  const limits = { primary: { usedPercent: 5, windowDurationMins: 300, resetsAt: 2000 }, secondary: { usedPercent: 92, windowDurationMins: 10080, resetsAt: 3000 } };
  const snap = CodexQuotaProbe.parseRateLimits(limits, { nowSec: 1000 });
  assert.deepEqual(snap.bars.map(b => [b.provider,b.group,b.window,b.leftPct,b.level]), [['gpt','GPT','5h',95,'ok'],['gpt','GPT','weekly',8,'low']]); assert.equal(snap.low, true);
  assert.deepEqual(CodexQuotaProbe.parseRateLimits({ rateLimitsByLimitId: { codex: limits } }, { nowSec: 1000 }).bars, snap.bars);
  assert.deepEqual(CodexQuotaProbe.parseRateLimits({ rateLimits: limits }, { nowSec: 1000 }).bars, snap.bars);
  for (const resetsAt of [999, 1000]) assert.equal(CodexQuotaProbe.parseRateLimits({ primary: { usedPercent: 100, resetsAt } }, { nowSec: 1000 }).bars[0].leftPct, 100);
  const more = CodexQuotaProbe.parseRateLimits({ primary: { usedPercent: -5, windowDurationMins: 1440 }, secondary: { usedPercent: 120, windowDurationMins: 30 } });
  assert.deepEqual(more.bars.map(b => [b.window,b.leftPct,b.resetAt]), [['daily',100,null],['1h',0,null]]);
  assert.equal(CodexQuotaProbe.parseRateLimits({ primary: { usedPercent: 0 } }).bars[0].leftPct, 100);
  for (const p of [null, {}, { primary: {} }, { primary: { usedPercent: 'bad' } }]) assert.equal(CodexQuotaProbe.parseRateLimits(p).available, false);
});

test('Codex discovery prefers explicit CLI, stable newest extension and filters Electron', t => {
  const dir = temp(t), extensions = path.join(dir, '.vscode', 'extensions');
  const touch = p => { fs.mkdirSync(path.dirname(p), { recursive: true }); fs.writeFileSync(p, ''); return p; };
  const ext = version => touch(path.join(extensions, 'openai.chatgpt-' + version, 'bin', 'windows-x86_64', 'codex.exe'));
  ext('1.9.0'); const stable = ext('1.10.0'); ext('1.10.0-beta');
  const probe = new CodexQuotaProbe({ homeDir: dir, platform: 'win32', env: {} });
  assert.equal(probe.findBinary(), stable);
  const explicit = touch(path.join(dir, 'cli', 'codex.exe')); assert.equal(probe.findBinary(explicit), explicit);
  const electron = touch(path.join(dir, 'electron', 'codex.exe')); touch(path.join(dir, 'electron', 'resources.pak'));
  assert.equal(probe.isCliBinary(electron), false); assert.equal(probe.findBinary(electron), stable);
  fs.unlinkSync(path.join(dir, 'electron', 'resources.pak')); touch(path.join(dir, 'electron', 'ffmpeg.dll')); assert.equal(probe.isCliBinary(electron), false);
  assert.equal(probe.isCliBinary(dir), false); assert.equal(probe.isCliBinary(path.join(dir, 'absent')), false);
  probe.env.HAKIMI_CODEX_BIN = explicit; assert.equal(probe.findBinary(), explicit);
  delete probe.env.HAKIMI_CODEX_BIN; probe.env.WALLSPET_CODEX_BIN = explicit; assert.equal(probe.findBinary(), explicit);
});

test('Codex discovery PATH, npm and macOS/Linux candidates', t => {
  const dir = temp(t);
  const touch = p => { fs.mkdirSync(path.dirname(p), { recursive: true }); fs.writeFileSync(p, ''); return p; };
  const cli = touch(path.join(dir, 'path', 'codex.cmd'));
  assert.equal(new CodexQuotaProbe({ homeDir: dir, platform: 'win32', env: { PATH: path.dirname(cli) } }).findBinary(), cli);
  const npm = touch(path.join(dir, 'npm', 'codex.cmd'));
  assert.equal(new CodexQuotaProbe({ homeDir: dir, platform: 'win32', env: { APPDATA: dir } }).findBinary(), npm);
  for (const [platform, rel] of [['darwin','macos-aarch64'], ['linux','linux-x86_64']]) {
    const homeDir = path.join(dir, platform), bin = touch(path.join(homeDir,'.vscode','extensions','openai.chatgpt-2.0.0','bin',rel,'codex'));
    assert.equal(new CodexQuotaProbe({ homeDir, platform, env: {} }).findBinary(), bin);
  }
  assert.equal(new CodexQuotaProbe({ homeDir: path.join(dir, 'missing'), env: {} }).findBinary(), null);
});

function npmShim(t, { extension = '.cmd', entryName = 'codex.js' } = {}) {
  const dir = path.join(temp(t), 'codex & %TEMP% test');
  const entry = path.join(dir, 'node_modules', '@openai', 'codex', 'bin', entryName);
  fs.mkdirSync(path.dirname(entry), { recursive: true });
  fs.writeFileSync(entry, '');
  const shim = path.join(dir, 'codex' + extension);
  fs.writeFileSync(shim, [
    '@ECHO off',
    'SET dp0=%~dp0',
    'IF EXIST "%dp0%\\node.exe" (',
    '  SET "_prog=%dp0%\\node.exe"',
    ') ELSE (',
    '  SET "_prog=node"',
    ')',
    'endLocal & goto #_undefined_# 2>NUL || title %COMSPEC% & "%_prog%" "%dp0%\\node_modules\\@openai\\codex\\bin\\' + entryName + '" %*'
  ].join('\r\n'));
  // npm's optional Node runtime must not be mistaken for the CLI entrypoint.
  fs.writeFileSync(path.join(dir, 'node.exe'), '');
  return { shim, entry };
}
test('resolveSpawnSpec keeps executable paths literal and disables shells', () => {
  for (const bin of ['/usr/local/bin/codex', 'C:/CLI & %TEMP% Tools/codex.exe']) {
    assert.deepEqual(resolveSpawnSpec(bin), { command: bin, args: ['app-server'], options: { shell: false, windowsHide: true } });
  }
});
test('resolveSpawnSpec resolves npm scripts in paths with spaces and shell characters', t => {
  for (const extension of ['.cmd', '.bat']) for (const entryName of ['codex.js', 'codex.cjs', 'codex.mjs']) {
    const { shim, entry } = npmShim(t, { extension, entryName });
    assert.deepEqual(resolveSpawnSpec(shim), { command: process.execPath, args: [entry, 'app-server'], options: { shell: false, windowsHide: true } });
  }
});
test('resolveSpawnSpec selects the script after a directly quoted Node runtime', t => {
  const { shim, entry } = npmShim(t);
  fs.writeFileSync(shim, '"%~dp0node.exe" "%~dp0node_modules\\@openai\\codex\\bin\\codex.js" %*\r\n');
  assert.deepEqual(resolveSpawnSpec(shim), { command: process.execPath, args: [entry, 'app-server'], options: { shell: false, windowsHide: true } });
  fs.unlinkSync(entry);
  assert.throws(() => resolveSpawnSpec(shim), { code: 'ENOEXEC' });
});
test('resolveSpawnSpec resolves a direct native shim entrypoint', t => {
  const { shim, entry } = npmShim(t, { entryName: 'codex.exe' });
  fs.writeFileSync(shim, '@"%~dp0node_modules\\@openai\\codex\\bin\\codex.exe" %*\r\n');
  assert.deepEqual(resolveSpawnSpec(shim), { command: entry, args: ['app-server'], options: { shell: false, windowsHide: true } });
});
test('unsupported, missing and non-file shim targets fail cleanly without spawning', async t => {
  const { shim } = npmShim(t);
  let spawns = 0;
  const probe = new CodexQuotaProbe({ platform: 'win32', spawnFn: () => { spawns++; throw new Error('must not spawn'); } });
  for (const content of [
    '@echo unsupported %*',
    'IF EXIST "%dp0%\\node.exe" (\r\nSET "_prog=%dp0%\\node.exe"\r\n)',
    'rem "%dp0%\\node_modules\\@openai\\codex\\bin\\codex.js" %*',
    '"%dp0%\\node_modules\\%UNRESOLVED%\\codex.js" %*'
  ]) {
    fs.writeFileSync(shim, content);
    assert.throws(() => resolveSpawnSpec(shim), { name: 'UnsupportedShimError', code: 'ENOEXEC', message: 'ENOEXEC' });
    await assert.rejects(probe.queryLive({ binary: shim }), { code: 'ENOEXEC', message: 'ENOEXEC' });
  }
  const missing = npmShim(t);
  fs.unlinkSync(missing.entry);
  assert.throws(() => resolveSpawnSpec(missing.shim), { code: 'ENOEXEC' });
  fs.mkdirSync(missing.entry);
  assert.throws(() => resolveSpawnSpec(missing.shim), { code: 'ENOEXEC' });
  fs.unlinkSync(missing.shim);
  assert.throws(() => resolveSpawnSpec(missing.shim), { code: 'ENOEXEC' });
  assert.equal(spawns, 0);
});

function mockCli({ reply, platform = 'linux' } = {}) {
  const sent = [], spawns = [], child = new EventEmitter(); child.stdout = new PassThrough(); child.pid = 1234; child.exitCode = null;
  child.stdin = new Writable({ write(chunk, encoding, done) { const msg = JSON.parse(chunk); sent.push(msg); done(); queueMicrotask(() => { for (const m of reply?.(msg) || []) child.stdout.write(typeof m === 'string' ? m + '\n' : JSON.stringify(m) + '\n'); }); } });
  const probe = new CodexQuotaProbe({ platform, spawnFn: (...args) => { spawns.push(args); return child; } });
  let terminated = 0; probe.terminateTree = async c => { assert.equal(c, child); terminated++; };
  return { probe, child, sent, spawns, terminated: () => terminated };
}
test('Codex app-server exact handshake and ByLimitId extraction; always closes streams', async () => {
  const mock = mockCli({ reply: msg => msg.id === 1 ? ['noise', { method: 'notice' }, { id: 1, result: {} }] : msg.id === 2 ? [{ id: 2, result: { rateLimitsByLimitId: { codex: { primary: { usedPercent: 22 } } } } }] : [] });
  assert.equal((await mock.probe.queryLive({ binary: '/cli/codex' })).bars[0].leftPct, 78);
  assert.deepEqual(mock.sent, [{ id: 1, method: 'initialize', params: { clientInfo: { name: 'antigravity-hakimi-theme', version: '10.57' } } }, { method: 'initialized' }, { id: 2, method: 'account/rateLimits/read' }]);
  assert.equal(mock.spawns[0][0], '/cli/codex'); assert.deepEqual(mock.spawns[0][1], ['app-server']);
  assert.deepEqual(mock.spawns[0][2], { shell: false, windowsHide: true, stdio: ['pipe','pipe','ignore'], detached: true });
  assert.equal(mock.terminated(), 1); assert.equal(mock.child.stdin.destroyed, true); assert.equal(mock.child.stdout.destroyed, true);
});
test('Codex legacy rateLimits result and Windows npm shim spawn without a shell', async t => {
  const { shim, entry } = npmShim(t);
  const mock = mockCli({ platform: 'win32', reply: msg => msg.id === 1 ? [{ id: 1, result: {} }] : msg.id === 2 ? [{ id: 2, result: { rateLimits: { secondary: { usedPercent: 30 } } } }] : [] });
  assert.equal((await mock.probe.queryLive({ binary: shim })).bars[0].leftPct, 70);
  assert.equal(mock.spawns[0][0], process.execPath);
  assert.deepEqual(mock.spawns[0][1], [entry, 'app-server']);
  assert.deepEqual(mock.spawns[0][2], { shell: false, windowsHide: true, stdio: ['pipe','pipe','ignore'], detached: false });
});
test('Codex stdout EIO rejects with a sanitized failure and closes readline and streams', async t => {
  const uncaught = [];
  const monitor = err => uncaught.push(err);
  process.on('uncaughtExceptionMonitor', monitor);
  t.after(() => process.off('uncaughtExceptionMonitor', monitor));
  const mock = mockCli();
  const pending = mock.probe.queryLive({ binary: '/cli/codex' });
  mock.child.stdout.destroy(Object.assign(new Error('secret token C:/private/path'), { code: 'EIO' }));
  await assert.rejects(pending, err => {
    assert.equal(sanitizeErrorName(err), 'EIO');
    assert.equal(err.message, 'EIO');
    assert.equal(err.code, 'EIO');
    return true;
  });
  await new Promise(resolve => setImmediate(resolve));
  assert.deepEqual(uncaught, []);
  assert.equal(mock.terminated(), 1);
  assert.equal(mock.child.stdin.destroyed, true);
  assert.equal(mock.child.stdout.destroyed, true);
  assert.equal(mock.child.stdout.listenerCount('data'), 0);
});
test('Codex stdin EPIPE rejects cleanly and late cleanup pipe errors are handled', async () => {
  const mock = mockCli();
  const terminate = mock.probe.terminateTree;
  mock.probe.terminateTree = async child => {
    await terminate(child);
    child.stdin.emit('error', Object.assign(new Error('private cleanup pipe'), { code: 'EPIPE' }));
  };
  const pending = mock.probe.queryLive({ binary: '/cli/codex' });
  mock.child.stdin.destroy(Object.assign(new Error('private pipe'), { code: 'EPIPE' }));
  await assert.rejects(pending, { code: 'EPIPE', message: 'EPIPE' });
  assert.equal(mock.terminated(), 1);
  assert.equal(mock.child.stdin.destroyed, true);
  assert.equal(mock.child.stdout.destroyed, true);
});
test('Codex Windows cleanup invokes taskkill after the launcher has already exited', async () => {
  const mock = mockCli({ platform: 'win32' });
  delete mock.probe.terminateTree;
  const spawn = mock.probe.spawnFn;
  let invocation;
  mock.probe.spawnFn = (...args) => {
    if (args[0] !== 'taskkill') return spawn(...args);
    invocation = args;
    const killer = new EventEmitter();
    queueMicrotask(() => killer.emit('exit', 0));
    return killer;
  };
  const pending = mock.probe.queryLive({ binary: 'C:/CLI/codex.exe' });
  mock.child.exitCode = 0;
  mock.child.emit('exit', 0);
  await assert.rejects(pending, { code: 'ProcessExitError' });
  assert.deepEqual(invocation, ['taskkill', ['/PID', '1234', '/T', '/F'], { windowsHide: true, stdio: 'ignore' }]);
  assert.equal(mock.child.stdin.destroyed, true);
  assert.equal(mock.child.stdout.destroyed, true);
  assert.equal(mock.child.stdout.listenerCount('data'), 0);
});
test('Codex missing binary, RPC errors, invalid result, timeout and spawn error clean up', async () => {
  const absent = new CodexQuotaProbe(); absent.findBinary = () => null;
  await assert.rejects(absent.queryLive(), { code: 'FileNotFoundError' });
  for (const failAt of [1, 2, 'invalid']) {
    const mock = mockCli({ reply: msg => msg.id === failAt ? [{ id: msg.id, error: { message: 'secret stderr' } }] : msg.id === 1 ? [{ id: 1, result: {} }] : msg.id === 2 ? [{ id: 2, result: {} }] : [] });
    await assert.rejects(mock.probe.queryLive({ binary: '/cli/codex' }), { code: failAt === 'invalid' ? 'ResponseError' : 'RpcError' });
    assert.equal(mock.terminated(), 1); assert.equal(mock.child.stdin.destroyed, true); assert.equal(mock.child.stdout.destroyed, true);
  }
  const hung = mockCli(); await assert.rejects(hung.probe.queryLive({ binary: '/cli/codex', timeoutMs: 15 }), { code: 'TimeoutError' }); assert.equal(hung.terminated(), 1); assert.equal(hung.child.stdin.destroyed, true); assert.equal(hung.child.stdout.destroyed, true);
  const failed = mockCli(); queueMicrotask(() => failed.child.emit('error', Object.assign(new Error('private path'), { code: 'ENOENT' })));
  await assert.rejects(failed.probe.queryLive({ binary: '/cli/codex' }), { code: 'ENOENT' }); assert.equal(failed.terminated(), 1); assert.equal(failed.child.stdin.destroyed, true); assert.equal(failed.child.stdout.destroyed, true);
});

test('DualQuotaManager idle cadence is exactly Gemini 30s and GPT 120s', async t => {
  const { manager, calls } = fixture(t);
  await manager.poll({ nowMs: 0 }); assert.deepEqual(calls, { gemini: 1, gpt: 1 });
  await manager.poll({ nowMs: 29999 }); assert.deepEqual(calls, { gemini: 1, gpt: 1 });
  await manager.poll({ nowMs: 30000 }); assert.deepEqual(calls, { gemini: 2, gpt: 1 });
  await manager.poll({ nowMs: 119999 }); assert.deepEqual(calls, { gemini: 3, gpt: 1 });
  await manager.poll({ nowMs: 120000 }); assert.deepEqual(calls, { gemini: 3, gpt: 2 });
});
test('DualQuotaManager busy cadence is exactly Gemini 15s and GPT 60s', async t => {
  const { manager, calls } = fixture(t);
  await manager.poll({ busy: true, nowMs: 0 });
  await manager.poll({ busy: true, nowMs: 14999 }); assert.deepEqual(calls, { gemini: 1, gpt: 1 });
  await manager.poll({ busy: true, nowMs: 15000 }); assert.deepEqual(calls, { gemini: 2, gpt: 1 });
  await manager.poll({ busy: true, nowMs: 59999 }); assert.deepEqual(calls, { gemini: 3, gpt: 1 });
  await manager.poll({ busy: true, nowMs: 60000 }); assert.deepEqual(calls, { gemini: 3, gpt: 2 });
});
test('cadence adapts to busy/idle and refresh aliases target only one provider', async t => {
  const { manager, calls } = fixture(t);
  await manager.poll({ nowMs: 0 }); await manager.poll({ busy: true, nowMs: 15000 }); assert.deepEqual(calls, { gemini: 2, gpt: 1 });
  await manager.poll({ busy: false, nowMs: 30000 }); assert.deepEqual(calls, { gemini: 2, gpt: 1 });
  await manager.refreshNow('antigravity', 31000); assert.deepEqual(calls, { gemini: 3, gpt: 1 });
  await manager.refreshNow('codex', 32000); assert.deepEqual(calls, { gemini: 3, gpt: 2 });
  await manager.refreshNow(null, 33000); assert.deepEqual(calls, { gemini: 4, gpt: 3 });
  await manager.refreshNow('invalid', 34000); assert.deepEqual(calls, { gemini: 4, gpt: 3 });
});
test('atomic last-success cache saves only whitelisted fields and reloads stale', async t => {
  const { manager } = fixture(t, { antigravityProbe: { queryLive: async () => ({ ...gemini(), csrfToken: 'do-not-save', raw: 'private' }) } });
  const originalRename = fs.renameSync; let renamed = 0;
  fs.renameSync = (from, to) => { assert.equal(path.dirname(from), path.dirname(to)); assert.notEqual(from, to); assert.equal(fs.existsSync(from), true); renamed++; originalRename(from, to); };
  try { await manager.refreshNow(null, 1000); } finally { fs.renameSync = originalRename; }
  assert.equal(renamed, 1); const text = fs.readFileSync(manager.cachePath, 'utf8');
  assert.equal(/do-not-save|private|csrfToken/.test(text), false);
  assert.deepEqual(Object.keys(JSON.parse(text)).sort(), ['gemini','gpt']);
  assert.deepEqual(fs.readdirSync(path.dirname(manager.cachePath)), ['quota-cache.json']);
  const reloaded = new DualQuotaManager({ cachePath: manager.cachePath }).snapshot(42);
  assert.equal(reloaded.gemini.source, 'stale'); assert.equal(reloaded.gpt.source, 'stale'); assert.equal(reloaded.gemini.error, null);
  assert.equal(reloaded.gemini.bars[0].leftPct, 9); assert.equal(reloaded.anyLow, true); assert.equal(reloaded.updatedAt, 42);
  assert.equal(reloaded.mergedBars.length, 3);
  reloaded.gemini.bars[0].leftPct = 0; assert.equal(manager.snapshot().gemini.bars[0].leftPct, 9);
});
test('atomic rename failure preserves previous cache and removes temporary file', async t => {
  const { manager } = fixture(t); await manager.refreshNow();
  const before = fs.readFileSync(manager.cachePath, 'utf8'), rename = fs.renameSync;
  fs.renameSync = () => { throw new Error('simulated'); };
  try { manager._saveCacheAtomic(); } finally { fs.renameSync = rename; }
  assert.equal(fs.readFileSync(manager.cachePath, 'utf8'), before); assert.deepEqual(fs.readdirSync(path.dirname(manager.cachePath)), ['quota-cache.json']);
});
test('live failure retains last-known bars without leaking raw error or token to cache/UI', async t => {
  const { manager } = fixture(t); await manager.refreshNow(); const before = fs.readFileSync(manager.cachePath, 'utf8');
  manager.antigravityProbe.queryLive = async () => { throw Object.assign(new Error('CSRF=secret-token C:/private/user stderr'), { code: 'ECONNREFUSED' }); };
  const snap = await manager.refreshNow('gemini');
  assert.equal(snap.gemini.source, 'stale'); assert.equal(snap.gemini.error, 'ECONNREFUSED'); assert.equal(snap.gemini.bars[0].leftPct, 9); assert.equal(snap.gemini.updatedAt, 123456);
  assert.equal(/secret-token|private|stderr/.test(JSON.stringify(snap)), false); assert.equal(fs.readFileSync(manager.cachePath, 'utf8'), before);
  manager.antigravityProbe.queryLive = async () => gemini(0.9, 999999);
  assert.equal((await manager.refreshNow('gemini')).gemini.source, 'live'); assert.equal(manager.snapshot().gemini.error, null);
});
test('first failure is unavailable, invalid/corrupt cache is ignored, failures respect cadence', async t => {
  const cachePath = path.join(temp(t), 'quota-cache.json'); fs.writeFileSync(cachePath, '{broken');
  let calls = 0; const manager = new DualQuotaManager({ cachePath, gptEnabled: false, antigravityProbe: { queryLive: async () => { calls++; throw new Error('secret'); } } });
  const snap = await manager.poll({ nowMs: 0 }); assert.equal(snap.gemini.source, 'unavailable'); assert.equal(snap.gemini.error, 'Error'); assert.equal(snap.gemini.updatedAt, 0); assert.deepEqual(snap.mergedBars, []);
  await manager.poll({ nowMs: 29999 }); assert.equal(calls, 1); await manager.poll({ nowMs: 30000 }); assert.equal(calls, 2);
  fs.writeFileSync(cachePath, JSON.stringify({ gemini: { available: true, bars: [{ provider: 'gemini', leftRatio: null, leftPct: 20, window: '5h' }], updatedAt: 1 } }));
  assert.equal(new DualQuotaManager({ cachePath }).snapshot().gemini.available, false);
});
test('empty live snapshot degrades to stale and only successful providers overwrite cache', async t => {
  const { manager } = fixture(t); await manager.refreshNow();
  manager.antigravityProbe.queryLive = async () => ({ available: false, bars: [] });
  manager.codexProbe.queryLive = async () => gpt(999999);
  const snap = await manager.refreshNow(); assert.equal(snap.gemini.source, 'stale'); assert.equal(snap.gpt.source, 'live');
  const saved = JSON.parse(fs.readFileSync(manager.cachePath, 'utf8')); assert.equal(saved.gemini.updatedAt, 123456); assert.equal(saved.gemini.source, 'live'); assert.equal(saved.gpt.updatedAt, 999999);
});
test('concurrent poll/refresh deduplicates each provider and starts providers in parallel', async t => {
  let releaseG, releaseC, gCalls = 0, cCalls = 0;
  const { manager } = fixture(t, { antigravityProbe: { queryLive: () => { gCalls++; return new Promise(resolve => { releaseG = resolve; }); } }, codexProbe: { queryLive: () => { cCalls++; return new Promise(resolve => { releaseC = resolve; }); } } });
  const p1 = manager.poll({ nowMs: 0 }), p2 = manager.refreshNow(null, 1), p3 = manager.refreshNow('codex', 2), p4 = manager.poll({ busy: true, nowMs: 3 });
  await Promise.resolve(); assert.equal(gCalls, 1); assert.equal(cCalls, 1);
  releaseG(gemini()); releaseC(gpt()); await Promise.all([p1,p2,p3,p4]);
  assert.equal(Object.keys(manager._inflight).length, 0); assert.equal(manager.snapshot().gpt.available, true);
});
test('disabled providers are never probed and Codex binary override is passed through', async t => {
  let binary;
  const { manager, calls } = fixture(t, { geminiEnabled: false, codexBinOverride: '/chosen/codex', codexProbe: { queryLive: async opts => { binary = opts.binary; return gpt(); } } });
  await manager.poll({ nowMs: 0 }); await manager.refreshNow('gemini'); assert.equal(calls.gemini, 0); assert.equal(binary, '/chosen/codex');
});


test('PID liveness treats EPERM as alive and ESRCH/other failures as dead', () => {
  const kill = process.kill;
  try {
    for (const [code, expected] of [['EPERM',true],['ESRCH',false],['EINVAL',false]]) {
      process.kill = () => { throw Object.assign(new Error('private'), { code }); };
      assert.equal(AntigravityQuotaProbe.isPidAlive(1234), expected);
    }
  } finally { process.kill = kill; }
});
test('Windows termination always attempts hidden taskkill and only falls back for a live child', async () => {
  for (const exitCode of [null, 0]) for (const failure of [false, 'error', 'exit', 'throw']) {
    let killed = 0, invocation;
    const probe = new CodexQuotaProbe({ platform:'win32', spawnFn:(...args) => {
      invocation = args;
      if (failure === 'throw') throw new Error('private');
      const killer = new EventEmitter();
      queueMicrotask(() => failure === 'error' ? killer.emit('error', new Error('private')) : killer.emit('exit', failure === 'exit' ? 1 : 0));
      return killer;
    } });
    await probe.terminateTree({ pid:4321, exitCode, kill(){killed++;} });
    assert.deepEqual(invocation,['taskkill',['/PID','4321','/T','/F'],{windowsHide:true,stdio:'ignore'}]);
    assert.equal(killed, failure && exitCode === null ? 1 : 0);
  }
});
test('Windows termination times out a hung taskkill and kills the live child', async () => {
  let killed = 0, killerKilled = 0;
  const killer = Object.assign(new EventEmitter(), { kill() { killerKilled++; } });
  const probe = new CodexQuotaProbe({ platform: 'win32', spawnFn: () => killer });
  await probe.terminateTree({ pid: 4321, exitCode: null, kill() { killed++; } });
  assert.equal(killed, 1);
  assert.equal(killerKilled, 1);
  // A late taskkill error/exit must remain handled and must not repeat fallback.
  killer.emit('error', new Error('late error'));
  killer.emit('exit', 1);
  assert.equal(killed, 1);
});
test('POSIX termination kills detached process group and falls back to child', async () => {
  const kill = process.kill; const calls=[]; let fallback=0;
  const probe = new CodexQuotaProbe({ platform:'linux' });
  try {
    process.kill = (...args) => { calls.push(args); };
    await probe.terminateTree({pid:4321,kill(){fallback++;}});
    assert.deepEqual(calls,[[-4321,'SIGKILL']]); assert.equal(fallback,0);
    process.kill = () => { throw new Error('exited'); };
    await probe.terminateTree({pid:4321,kill(signal){assert.equal(signal,'SIGKILL');fallback++;}});
    assert.equal(fallback,1);
  } finally { process.kill=kill; }
});
