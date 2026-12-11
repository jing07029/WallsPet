import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const G = createRequire(import.meta.url)('../gemini-loop/pet-geometry.js');
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
const parkLeft = process.argv.includes('--park-left');
const checkEdges = parkLeft || process.argv.includes('--dock');

async function until(fn, label, ms = 12000) {
  const deadline = Date.now() + ms;
  while (Date.now() < deadline) {
    const result = await fn();
    if (result) return result;
    await sleep(80);
  }
  throw new Error('Timeout: ' + label);
}

const target = await until(async () => {
  try {
    const list = await (await fetch('http://127.0.0.1:19834/json/list')).json();
    return list.find(page => page.type === 'page' && page.url.endsWith('/pet-window.html'));
  } catch { return null; }
}, 'native WebView');
const ws = new WebSocket(target.webSocketDebuggerUrl);
await new Promise((resolve, reject) => {
  ws.addEventListener('open', resolve, { once: true });
  ws.addEventListener('error', reject, { once: true });
});
let seq = 0;
const pending = new Map(), errors = [];
ws.addEventListener('message', event => {
  const data = JSON.parse(event.data);
  if (data.id) {
    const request = pending.get(data.id);
    if (!request) return;
    pending.delete(data.id);
    clearTimeout(request.timeout);
    if (data.error) request.reject(new Error(JSON.stringify(data.error)));
    else request.resolve(data.result);
  }
  if (data.method === 'Runtime.exceptionThrown') {
    errors.push(data.params.exceptionDetails.exception?.description || data.params.exceptionDetails.text);
  }
});

function call(method, params = {}) {
  return new Promise((resolve, reject) => {
    const id = ++seq;
    const timeout = setTimeout(() => {
      pending.delete(id);
      reject(new Error('CDP timeout: ' + method));
    }, 12000);
    pending.set(id, { resolve, reject, timeout });
    ws.send(JSON.stringify({ id, method, params }));
  });
}

async function evaluate(expression) {
  const result = await call('Runtime.evaluate', { expression, awaitPromise:true, returnByValue:true });
  if (result.exceptionDetails) throw new Error(result.exceptionDetails.exception?.description || result.exceptionDetails.text);
  return result.result.value;
}

async function setSize(size) {
  await evaluate('prefs.sizePx=' + size + ';applyPetSizeCss(' + size + ');postNative({type:"setSize",size:' + size + '});');
  await until(() => evaluate('innerHeight===' + (size + 104)), 'native resize to ' + size);
}

async function drag(dx, dy) {
  await evaluate('postNative({type:"drag",dx:' + dx + ',dy:' + dy + '});');
}

async function checkDock(side) {
  await drag(side === 'left' ? -100000 : 100000, 0);
  await sleep(170);
  await evaluate('postNative({type:"dragStart"}); postNative({type:"dragRelease"});');
  await until(() => evaluate('window.__petGetState().dockedSide===' + JSON.stringify(side) + ' && !edgeSettling'), side + ' native dock');
  await until(() => evaluate('hitPose.startsWith("edge_")'), 'native edge mask');
  const dock = await evaluate('({ width:innerWidth, clip:hostViewport, size:prefs.sizePx, key:renderedRestKey, ' +
    'tilt:tiltDeg, squashX, squashY, land:landAnim.active })');
  const delta = dock.clip[side] - G.dockAnchor(dock.size, dock.width, side);
  assert.ok(Math.abs(delta) <= 1, side + ' aligned clip: ' + delta);
  assert.ok(dock.key.endsWith('_' + side), side + ' visible pose');
  assert.deepEqual([dock.tilt, dock.squashX, dock.squashY, dock.land], [0, 1, 1, false]);
  await sleep(180);
  const before = await evaluate('dockRepaints');
  await sleep(630);
  assert.equal(await evaluate('dockRepaints'), before, side + ' parked repaints');
  return { side, clipDelta: Math.round(delta * 100) / 100, repaints:0 };
}

let original, leaveParked = false;
const observed = [], parked = [];
try {
  await call('Runtime.enable');
  await until(() => evaluate('typeof hostViewport!=="undefined" && !!hostViewport && !!restBitmap && Boolean(hitMasks.rest)'), 'native viewport and masks');
  original = await evaluate('({size:prefs.sizePx,noSleep:prefs.noSleep})');
  await evaluate('prefs.noSleep=true; currentWorkState="idle"; notePetActivity("test",true,true); stopStroll();');
  await evaluate('if (window.dockRepaints === undefined) { window.dockRepaints=0; const savedDraw=drawRest; drawRest=(...args)=>{dockRepaints++;return savedDraw(...args)}; }');

  for (const size of [180, 200, 240, 280, 340]) {
    await setSize(size);
    const dims = await evaluate('({w:innerWidth,h:innerHeight})');
    const visual = G.layout(size, dims.w, dims.h);
    const edges = [
      ['top', 0, -100000], ['bottom', 0, 100000],
      ['left', -100000, 0], ['right', 100000, 0]
    ];
    for (const [side, dx, dy] of edges) {
      await drag(dx, dy);
      const viewport = await until(async () => {
        const area = await evaluate('hostViewport');
        return Math.abs(area[side] - visual[side]) <= 2 && area;
      }, size + ' px ' + side);
      observed.push({ size, side, delta: Math.round((viewport[side] - visual[side]) * 100) / 100 });
    }
  }

  await setSize(original.size);
  await evaluate('postNative({type:"dock"});transitionToRest(0);');
  await sleep(500);
  assert.equal(await evaluate('HAS_WIN_HOST'), true);
  const point = await evaluate(`(() => {
    for (let y=120;y<235;y+=3) {
      for (let x=150;x<innerWidth-150;x+=3) {
        if (PetGeometry.contains(hostViewport,x,y)
          && PetGeometry.hitStage(hitMasks.rest,x,y,prefs.sizePx,innerWidth,false)
          && !document.elementFromPoint(x,y)?.closest("button")) return {x,y};
      }
    }
  })()`);
  assert.ok(point, 'native body press point');
  await evaluate('window.winTapAcks=0; const originalTapCallback=window.__petWinTap; window.__petWinTap=id=>{winTapAcks++;originalTapCallback(id)};');
  await call('Input.dispatchMouseEvent', { type:'mousePressed', ...point, button:'left', clickCount:1 });
  await call('Input.dispatchMouseEvent', { type:'mouseReleased', ...point, button:'left', clickCount:1 });
  await until(() => evaluate('winTapAcks===1 && !dragging'), 'native press and release acknowledgement');
  for (const side of checkEdges ? ['right', 'left'] : []) {
    parked.push(await checkDock(side));
    if (side === 'left' && parkLeft) { leaveParked = true; break; }
    await evaluate('applyWorkState("tool");handleTypingPulse();');
    await sleep(160);
    assert.equal(await evaluate('window.__petGetState().dockedSide'), side);
    assert.equal(await evaluate('mode'), 'rest');
    await evaluate('postNative({type:"edgeUndock"});');
    await until(() => evaluate('window.__petGetState().dockedSide==="none" && !edgeSettling'), 'explicit native undock');
    await evaluate('applyWorkState("idle");');
  }
  assert.deepEqual(errors, []);
  console.log(JSON.stringify({ result:'PASS', host:'Windows WebView2 and Win32', checks:observed, parked }, null, 2));
} finally {
  try {
    if (original && !leaveParked) {
      await evaluate('postNative({type:"edgeUndock"});prefs.noSleep=' + JSON.stringify(original.noSleep) + ';');
      await setSize(original.size);
      await until(() => evaluate('!edgeSettling'), 'restore undock');
      await evaluate('postNative({type:"dock"});');
    }
  } finally { ws.close(); }
}
