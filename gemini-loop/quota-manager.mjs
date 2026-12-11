import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import https from 'node:https';
import { spawn } from 'node:child_process';
import readline from 'node:readline';

export function clampFraction(v) {
  if (!Number.isFinite(v)) throw new RangeError('Invalid fraction');
  return Math.max(0, Math.min(1, v));
}
export function quotaLevel(pct) { return pct <= 10 ? 'low' : pct <= 35 ? 'mid' : 'ok'; }
const clock = (d) => String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0');
export function formatResetText(resetAtSec, nowSec, lang = 'zh-CN') {
  if (!Number.isFinite(resetAtSec)) return '';
  const d = new Date(resetAtSec * 1000), delta = resetAtSec - nowSec;
  if (!Number.isFinite(d.getTime())) return '';
  if (delta < 86400) return clock(d);
  if (delta < 604800) {
    const days = { 'zh-CN': ['周日','周一','周二','周三','周四','周五','周六'], 'zh-TW': ['週日','週一','週二','週三','週四','週五','週六'], en: ['Sun','Mon','Tue','Wed','Thu','Fri','Sat'], ja: ['日','月','火','水','木','金','土'], ko: ['일','월','화','수','목','금','토'] };
    return (days[lang] || days['zh-CN'])[d.getDay()];
  }
  return (d.getMonth() + 1) + '/' + d.getDate();
}
export function formatStaleNote(updatedAtMs, lang = 'zh-CN') {
  const time = clock(new Date(updatedAtMs));
  return ({ 'zh-CN': time + ' 的数据', 'zh-TW': time + ' 的資料', en: 'Cached ' + time, ja: time + ' のデータ', ko: time + ' 데이터' })[lang] || time + ' 的数据';
}
export function sanitizeErrorName(err) {
  return String(err?.code || err?.name || 'Error').replace(/[^A-Za-z0-9_]/g, '').slice(0, 40) || 'Error';
}
const error = (code) => Object.assign(new Error(code), { code });
const clone = (v) => JSON.parse(JSON.stringify(v));
const empty = (provider) => ({ provider, available: false, source: 'unavailable', bars: [], low: false, updatedAt: 0, note: '', error: null });
function snapshotFor(provider, bars, source, updatedAt) {
  return { provider, available: bars.length > 0, source: bars.length ? source : 'unavailable', bars, low: bars.some(b => b.leftPct <= 10), updatedAt, note: '', error: null };
}
function resetSeconds(value) {
  if (value == null || value === '') return null;
  const number = Number(value);
  const sec = Number.isFinite(number) ? number : Date.parse(value) / 1000;
  return Number.isFinite(sec) ? Math.trunc(sec) : null;
}
function makeBar(provider, ratio, window, resetAt) {
  const leftRatio = clampFraction(ratio), leftPct = Math.round(leftRatio * 100);
  return { provider, group: provider === 'gemini' ? 'Gemini' : 'GPT', window, leftPct, leftRatio, level: quotaLevel(leftPct), resetAt };
}

export class AntigravityQuotaProbe {
  constructor({ daemonDir, pidAliveFn = AntigravityQuotaProbe.isPidAlive, request = https.request } = {}) {
    this.daemonDir = daemonDir;
    this.pidAliveFn = pidAliveFn;
    this.request = request;
  }
  static isPidAlive(pid) {
    if (!Number.isInteger(pid) || pid <= 0) return false;
    try { process.kill(pid, 0); return true; } catch (err) { return err.code === 'EPERM'; }
  }
  isPidAlive(pid) { return AntigravityQuotaProbe.isPidAlive(pid); }
  findHub(daemonDir = this.daemonDir || path.join(os.homedir(), '.gemini', 'antigravity', 'daemon')) {
    let entries;
    try {
      entries = fs.readdirSync(daemonDir).filter(n => /^hub_.*\.json$/.test(n)).map(name => {
        try { const file = path.join(daemonDir, name); return { file, mtime: fs.statSync(file).mtimeMs }; } catch { return null; }
      }).filter(Boolean).sort((a, b) => b.mtime - a.mtime);
    } catch { return null; }
    for (const { file } of entries) {
      try {
        const hub = JSON.parse(fs.readFileSync(file, 'utf8'));
        const port = Number(hub.httpsPort || hub.port);
        if (typeof hub.csrfToken === 'string' && hub.csrfToken.trim() && Number.isInteger(port) && port >= 1 && port <= 65535 && this.pidAliveFn(hub.pid) === true) return { ...hub, httpsPort: port };
      } catch {}
    }
    return null;
  }
  static parseQuotaResponse(payload, { nowSec = Date.now() / 1000, source = 'live', updatedAt = Date.now() } = {}) {
    const root = payload?.response && typeof payload.response === 'object' ? payload.response : payload || {};
    let bars = [];
    for (const group of Array.isArray(root.groups) ? root.groups : []) {
      if (![group?.displayName, group?.name, group?.groupName].some(n => typeof n === 'string' && n.trim().toLowerCase() === 'gemini models')) continue;
      for (const bucket of Array.isArray(group.buckets) ? group.buckets : []) {
        if (bucket?.remainingFraction == null) continue;
        try { bars.push(makeBar('gemini', Number(bucket.remainingFraction), ['5h', 'daily', 'weekly'].includes(bucket.window) ? bucket.window : '5h', resetSeconds(bucket.resetTime))); } catch {}
      }
    }
    if (!bars.length) {
      const models = root.userStatus?.cascadeModelConfigData?.clientModelConfigs;
      for (const model of Array.isArray(models) ? models : []) {
        if (!model || model.disabled || model.enabled === false || !model.quotaInfo || ![model.model, model.modelId, model.label, model.displayName, model.name].join(' ').toLowerCase().includes('gemini')) continue;
        const q = model.quotaInfo;
        if (q.remainingFraction == null) continue;
        try { bars.push(makeBar('gemini', Number(q.remainingFraction), ['5h', 'daily', 'weekly'].includes(q.window) ? q.window : '5h', resetSeconds(q.resetTime))); } catch {}
      }
      bars = bars.length ? [bars.reduce((a, b) => a.leftRatio <= b.leftRatio ? a : b)] : [];
    }
    return snapshotFor('gemini', bars, source, updatedAt);
  }
  parseQuotaResponse(payload, options) { return AntigravityQuotaProbe.parseQuotaResponse(payload, options); }
  async queryLive({ timeoutMs = 5000 } = {}) {
    const deadline = Date.now() + timeoutMs, hub = this.findHub();
    if (!hub) throw error('ConnectionError');
    const body = JSON.stringify({ metadata: { ideName: 'antigravity', extensionName: 'antigravity', locale: 'en' } });
    let lastError = error('ConnectionError');
    for (const method of ['RetrieveUserQuotaSummary', 'GetUserStatus']) {
      const remaining = deadline - Date.now();
      if (remaining <= 0) throw error('TimeoutError');
      try {
        const payload = await new Promise((resolve, reject) => {
          let settled = false, req;
          const finish = (err, value) => { if (settled) return; settled = true; clearTimeout(timer); err ? reject(err) : resolve(value); };
          const timer = setTimeout(() => { finish(error('TimeoutError')); req?.destroy(); }, remaining);
          try {
            req = this.request({ hostname: '127.0.0.1', port: hub.httpsPort, method: 'POST', agent: false, path: '/exa.language_server_pb.LanguageServerService/' + method, rejectUnauthorized: false, headers: { 'X-Codeium-Csrf-Token': hub.csrfToken, 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(body) } }, res => {
              let raw = '';
              res.setEncoding('utf8');
              res.on('data', chunk => { raw += chunk; if (raw.length > 2 * 1024 * 1024) { finish(error('ResponseError')); req.destroy(); } });
              res.on('error', err => finish(err));
              res.on('end', () => {
                if (res.statusCode < 200 || res.statusCode >= 300) return finish(error('ResponseError'));
                try { finish(null, JSON.parse(raw)); } catch { finish(error('ParseError')); }
              });
            });
            req.on('error', err => finish(err));
            req.end(body);
          } catch (err) { finish(err); }
        });
        const result = this.parseQuotaResponse(payload);
        if (result.available) return result;
        lastError = error('QuotaUnavailable');
      } catch (err) { lastError = err; }
    }
    throw lastError;
  }
}

// Resolve npm batch shims without passing their paths or contents to a shell.
export function resolveSpawnSpec(binPath) {
  const options = { shell: false, windowsHide: true };
  if (!/\.(cmd|bat)$/i.test(binPath)) return { command: binPath, args: ['app-server'], options };
  const unsupported = () => Object.assign(error('ENOEXEC'), { name: 'UnsupportedShimError' });
  let text;
  try {
    const stat = fs.statSync(binPath);
    if (!stat.isFile() || stat.size > 64 * 1024) throw unsupported();
    text = fs.readFileSync(binPath, 'utf8');
  } catch { throw unsupported(); }
  for (const line of text.split(/\r?\n/)) {
    // Ignore checks, assignments and comments (notably npm's node.exe check).
    if (/^\s*@?(?:rem\b|::|if\b|set\b)/i.test(line)) continue;
    const targets = [...line.matchAll(/"(?:%dp0%|%~dp0)[\\/]?([^"\r\n]+\.(?:exe|[cm]?js))"/gi)];
    const scripts = targets.filter(match => /\.[cm]?js$/i.test(match[1]));
    // A quoted node.exe before a script is a runtime, not the CLI target.
    for (const match of scripts.length ? scripts : targets) {
      const relative = match[1];
      // Only the known shim-directory token is expanded; never evaluate batch text.
      if (/[%\x00-\x1f]/.test(relative)) continue;
      const entry = path.resolve(path.dirname(binPath), ...relative.split(/[\\/]/));
      try { if (!fs.statSync(entry).isFile()) continue; } catch { continue; }
      return /\.[cm]?js$/i.test(entry)
        ? { command: process.execPath, args: [entry, 'app-server'], options }
        : { command: entry, args: ['app-server'], options };
    }
  }
  throw unsupported();
}

export class CodexQuotaProbe {
  constructor({ homeDir = os.homedir(), platform = process.platform, env = process.env, spawnFn = spawn } = {}) {
    Object.assign(this, { homeDir, platform, env, spawnFn });
  }
  static isCliBinary(filePath) {
    try { const dir = path.dirname(filePath); return fs.statSync(filePath).isFile() && !fs.existsSync(path.join(dir, 'resources.pak')) && !fs.existsSync(path.join(dir, 'ffmpeg.dll')); } catch { return false; }
  }
  isCliBinary(filePath) { return CodexQuotaProbe.isCliBinary(filePath); }
  findBinary(override = '') {
    const candidates = [], explicit = override || this.env.HAKIMI_CODEX_BIN || this.env.WALLSPET_CODEX_BIN;
    if (explicit) candidates.push(explicit);
    const extDir = path.join(this.homeDir, '.vscode', 'extensions');
    try {
      const version = n => { const m = n.match(/^openai\.chatgpt-(\d+)\.(\d+)\.(\d+)(.*)$/); return m ? [Number(m[1]), Number(m[2]), Number(m[3]), m[4] ? 0 : 1] : [0, 0, 0, 0]; };
      const dirs = fs.readdirSync(extDir).filter(n => /^openai\.chatgpt-/.test(n)).sort((a, b) => {
        const av = version(a), bv = version(b); for (let i = 0; i < av.length; i++) if (av[i] !== bv[i]) return bv[i] - av[i]; return b.localeCompare(a);
      });
      const rels = this.platform === 'win32' ? ['windows-x86_64/codex.exe'] : this.platform === 'darwin' ? ['macos-aarch64/codex', 'macos-x86_64/codex'] : ['linux-x86_64/codex', 'linux-aarch64/codex'];
      for (const dir of dirs) for (const rel of rels) candidates.push(path.join(extDir, dir, 'bin', rel));
    } catch {}
    const names = this.platform === 'win32' ? ['codex.exe', 'codex.cmd', 'codex'] : ['codex'];
    for (const dir of String(this.env.PATH || this.env.Path || '').split(this.platform === 'win32' ? ';' : ':').filter(Boolean)) for (const name of names) candidates.push(path.join(dir.replace(/^"|"$/g, ''), name));
    if (this.platform === 'win32' && this.env.APPDATA) candidates.push(path.join(this.env.APPDATA, 'npm', 'codex.cmd'));
    return candidates.find(p => this.isCliBinary(p)) || null;
  }
  async terminateTree(child) {
    const fallback = () => { if (child?.exitCode === null) { try { child.kill(); } catch {} } };
    if (!(child?.pid > 0)) { fallback(); return; }
    if (this.platform === 'win32') {
      // The launcher can exit before its descendants, so still kill its tree.
      await new Promise(resolve => {
        let killer, timer, settled = false;
        const done = failed => {
          if (settled) return;
          settled = true;
          clearTimeout(timer);
          if (failed) fallback();
          resolve();
        };
        try {
          killer = this.spawnFn('taskkill', ['/PID', String(child.pid), '/T', '/F'], { windowsHide: true, stdio: 'ignore' });
          timer = setTimeout(() => { done(true); try { killer.kill(); } catch {} }, 3000);
          killer.once('error', () => done(true));
          killer.once('exit', code => done(code !== 0));
        } catch { done(true); }
      });
    } else {
      try { process.kill(-child.pid, 'SIGKILL'); } catch { try { child.kill('SIGKILL'); } catch {} }
    }
  }
  static parseRateLimits(rateLimits, { nowSec = Date.now() / 1000, source = 'live', updatedAt = Date.now() } = {}) {
    const bars = [];
    // Also accepts the result envelope for callers inspecting an app-server reply.
    rateLimits = rateLimits?.rateLimitsByLimitId?.codex || rateLimits?.rateLimits || rateLimits;
    for (const key of ['primary', 'secondary']) {
      const win = rateLimits?.[key];
      if (!win || win.usedPercent == null) continue;
      try {
        let mins = parseInt(win.windowDurationMins ?? 300, 10);
        if (!Number.isFinite(mins)) mins = 300;
        const resetAt = resetSeconds(win.resetsAt);
        let ratio = clampFraction(1 - Number(win.usedPercent) / 100);
        if (resetAt !== null && resetAt <= nowSec) ratio = 1;
        const window = mins >= 10080 ? 'weekly' : mins >= 1440 ? 'daily' : Math.max(1, Math.floor(mins / 60)) + 'h';
        bars.push(makeBar('gpt', ratio, window, resetAt));
      } catch {}
    }
    return snapshotFor('gpt', bars, source, updatedAt);
  }
  parseRateLimits(payload, options) { return CodexQuotaProbe.parseRateLimits(payload, options); }
  async queryLive({ binary = null, timeoutMs = 15000 } = {}) {
    const bin = binary || this.findBinary();
    if (!bin) throw error('FileNotFoundError');
    let child, reader, timer;
    try {
      const spec = resolveSpawnSpec(bin);
      child = this.spawnFn(spec.command, spec.args, { ...spec.options, stdio: ['pipe', 'pipe', 'ignore'], detached: this.platform !== 'win32' });
      child.stdin?.on('error', () => {});
      return await new Promise((resolve, reject) => {
        let stage = 1, settled = false;
        const finish = (err, data) => { if (settled) return; settled = true; err ? reject(err) : resolve(data); };
        const send = msg => { try { child.stdin.write(JSON.stringify(msg) + '\n'); } catch (err) { finish(err); } };
        timer = setTimeout(() => finish(error('TimeoutError')), timeoutMs);
        child.once('error', err => finish(err));
        child.once('exit', () => finish(error('ProcessExitError')));
        child.stdin?.on('error', err => finish(err));
        child.stdout.on('error', err => finish(err));
        reader = readline.createInterface({ input: child.stdout, crlfDelay: Infinity });
        reader.on('error', err => finish(err));
        reader.on('line', line => {
          let msg; try { msg = JSON.parse(line); } catch { return; }
          if (!msg || typeof msg !== 'object' || settled) return;
          if (msg.id === 1 && stage === 1) {
            if ('error' in msg) return finish(error('RpcError'));
            stage = 2;
            send({ method: 'initialized' });
            send({ id: 2, method: 'account/rateLimits/read' });
          } else if (msg.id === 2 && stage === 2) {
            if ('error' in msg) return finish(error('RpcError'));
            const limits = msg.result?.rateLimitsByLimitId?.codex || msg.result?.rateLimits;
            if (!limits || typeof limits !== 'object' || Array.isArray(limits)) return finish(error('ResponseError'));
            finish(null, this.parseRateLimits(limits));
          }
        });
        send({ id: 1, method: 'initialize', params: { clientInfo: { name: 'antigravity-hakimi-theme', version: '10.57' } } });
      });
    } catch (err) {
      throw error(sanitizeErrorName(err));
    } finally {
      clearTimeout(timer);
      try { reader?.close(); } catch {}
      try {
        await this.terminateTree(child);
      } finally {
        try { child?.stdin?.destroy(); } catch {}
        try { child?.stdout?.destroy(); } catch {}
      }
    }
  }
}

// Whitelist fields on both cache reads and writes; probe payloads never reach disk.
function cleanSuccess(provider, value) {
  if (value?.provider !== provider || !value.available || !Array.isArray(value.bars) || !Number.isFinite(value.updatedAt)) return null;
  const bars = [];
  for (const b of value.bars) {
    if (b?.provider !== provider || !Number.isFinite(b.leftRatio) || !Number.isFinite(b.leftPct) || !/^(?:[1-9][0-9]*h|daily|weekly)$/.test(b.window)) continue;
    bars.push(makeBar(provider, b.leftRatio, b.window, Number.isFinite(b.resetAt) ? Math.trunc(b.resetAt) : null));
  }
  return bars.length ? snapshotFor(provider, bars, 'live', value.updatedAt) : null;
}
export class DualQuotaManager {
  constructor({ cachePath, antigravityProbe = new AntigravityQuotaProbe(), codexProbe = new CodexQuotaProbe(), geminiEnabled = true, gptEnabled = true, codexBinOverride = '' } = {}) {
    Object.assign(this, { cachePath, antigravityProbe, codexProbe, codexBinOverride });
    this._enabled = { gemini: geminiEnabled, gpt: gptEnabled };
    this._success = {};
    this._current = { gemini: empty('gemini'), gpt: empty('gpt') };
    this._lastPoll = { gemini: -Infinity, gpt: -Infinity };
    this._inflight = {};
    try {
      const cached = JSON.parse(fs.readFileSync(cachePath, 'utf8'));
      for (const provider of ['gemini', 'gpt']) {
        const clean = cleanSuccess(provider, cached[provider]);
        if (clean) { this._success[provider] = clean; this._current[provider] = { ...clone(clean), source: 'stale', error: null }; }
      }
    } catch {}
  }
  _saveCacheAtomic() {
    if (!this.cachePath) return;
    const dir = path.dirname(this.cachePath);
    const tmp = path.join(dir, path.basename(this.cachePath) + '.' + process.pid + '.' + Date.now() + '.' + Math.random().toString(36).slice(2) + '.tmp');
    try {
      fs.mkdirSync(dir, { recursive: true });
      fs.writeFileSync(tmp, JSON.stringify(this._success), { encoding: 'utf8', flag: 'wx', mode: 0o600 });
      fs.renameSync(tmp, this.cachePath);
    } catch { try { fs.unlinkSync(tmp); } catch {} }
  }
  _probe(provider, nowMs) {
    if (this._inflight[provider]) return this._inflight[provider];
    this._lastPoll[provider] = nowMs;
    const pending = Promise.resolve().then(async () => {
      try {
        const raw = provider === 'gemini' ? await this.antigravityProbe.queryLive() : await this.codexProbe.queryLive({ binary: this.codexBinOverride || null });
        const clean = cleanSuccess(provider, raw);
        if (!clean) throw error('QuotaUnavailable');
        this._success[provider] = clean;
        this._current[provider] = clone(clean);
        return true;
      } catch (err) {
        const errCode = sanitizeErrorName(err);
        this._current[provider] = this._success[provider] ? { ...clone(this._success[provider]), source: 'stale', error: errCode } : { ...empty(provider), error: errCode };
        return false;
      }
    }).finally(() => { delete this._inflight[provider]; });
    this._inflight[provider] = pending;
    return pending;
  }
  async poll({ busy = false, nowMs = Date.now() } = {}) {
    const results = await Promise.all(['gemini', 'gpt'].filter(p => this._enabled[p] && (this._inflight[p] || nowMs - this._lastPoll[p] >= (p === 'gemini' ? busy ? 15000 : 30000 : busy ? 60000 : 120000))).map(p => this._probe(p, nowMs)));
    if (results.some(Boolean)) this._saveCacheAtomic();
    return this.snapshot(nowMs);
  }
  async refreshNow(provider = null, nowMs = Date.now()) {
    provider = ({ antigravity: 'gemini', codex: 'gpt' })[provider] || provider;
    const targets = provider === null ? ['gemini', 'gpt'] : ['gemini', 'gpt'].includes(provider) ? [provider] : [];
    const results = await Promise.all(targets.filter(p => this._enabled[p]).map(p => this._probe(p, nowMs)));
    if (results.some(Boolean)) this._saveCacheAtomic();
    return this.snapshot(nowMs);
  }
  snapshot(nowMs = Date.now()) {
    const gemini = clone(this._current.gemini), gpt = clone(this._current.gpt);
    return { gemini, gpt, mergedBars: [...gemini.bars, ...gpt.bars], anyLow: Boolean(gemini.low || gpt.low), updatedAt: nowMs };
  }
}
