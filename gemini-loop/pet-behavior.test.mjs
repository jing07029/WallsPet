import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const require=createRequire(import.meta.url), B=require('./pet-behavior.js'), G=require('./pet-geometry.js');
test('default sleep starts at 600 seconds with 1.8s drowsy transition',()=>{
  const b=B.create(100); b.tick(600099,{workState:'idle'},{}); assert.equal(b.state.phase,'awake');
  b.tick(600100,{workState:'idle'},{}); assert.equal(b.state.phase,'drowsy');
  b.tick(601899,{workState:'idle'},{}); assert.equal(b.state.phase,'drowsy');
  b.tick(601900,{workState:'idle'},{}); assert.equal(b.state.phase,'sleeping');
  b.tick(3600000,{workState:'idle'},{}); assert.equal(b.state.phase,'sleeping');
});
test('minimum timeout, noSleep, and each busy state prevent automatic sleep',()=>{
  for(const context of [{dragging:true},{strolling:true},{wand:true},{hidden:true},
    ...['think','tool','wait','result','success','error'].map(workState=>({workState}))]) {
    const b=B.create(0); b.tick(700000,context,{}); assert.equal(b.state.phase,'awake');
  }
  const b=B.create(0); b.tick(60000,{}, {noSleep:true}); assert.equal(b.state.phase,'awake');
  b.tick(59999,{}, {sleepAfterSec:1}); assert.equal(b.state.phase,'awake');
  b.tick(60000,{}, {sleepAfterSec:1}); assert.equal(b.state.phase,'drowsy');
});
test('all interaction reasons reset monotonic activity and wake without timers',()=>{
  for(const reason of ['poke','drag','feed','wand','stroll','typing','wake']) {
    const b=B.create(0); b.tick(600000,{},{}); b.tick(602000,{},{});
    assert.equal(b.activity(602100),true,reason); assert.equal(b.state.phase,'waking');
    b.tick(602339,{},{}); assert.equal(b.state.phase,'waking'); b.tick(602340,{},{}); assert.equal(b.state.phase,'awake');
    b.activity(0); assert.equal(b.state.lastActivityAt,602100);
  }
});
test('work wakes an undocked pet immediately and resets inactivity after a long task',()=>{
  const b=B.create(0); b.nap(2,false);
  b.tick(700000,{workState:'tool'},{}); assert.equal(b.state.phase,'awake'); assert.equal(b.state.dockedSide,'none');
  b.tick(700001,{workState:'idle'},{}); assert.equal(b.state.phase,'awake');
  b.tick(1300000,{workState:'idle'},{}); assert.equal(b.state.phase,'drowsy');
});
test('manual nap remains available with noSleep and expires cleanly',()=>{
  const b=B.create(0); b.nap(10,true); b.tick(1810,{}, {noSleep:true}); assert.equal(b.state.phase,'sleeping');
  b.tick(32010,{}, {noSleep:true}); assert.equal(b.state.phase,'waking');
  b.tick(32250,{}, {noSleep:true}); assert.equal(b.state.phase,'awake');
});
test('a new drag/feed/work action can interrupt an in-progress wake transition',()=>{
  const b=B.create(0); b.nap(0,true); b.activity(1900); assert.equal(b.state.phase,'waking');
  b.activity(1901,true); assert.equal(b.state.phase,'awake');
});
test('docking uses each selected monitor edge including internal seams, threshold and release speed',()=>{
  const left={left:-1920,top:0,right:0,bottom:1040},right={left:0,top:0,right:2560,bottom:1400};
  assert.equal(G.dockSide(left,{left:-120,right:0},0,1,true),'right');
  assert.equal(G.dockSide(right,{left:0,right:120},0,1,true),'left');
  assert.equal(G.dockSide(right,{left:24,right:144},6,1,true),'left');
  assert.equal(G.dockSide(right,{left:25,right:145},0,1,true),'none');
  assert.equal(G.dockSide(right,{left:48,right:288},0,2,true),'left');
  assert.equal(G.dockSide(right,{left:0,right:120},6.3,1,true),'none');
  assert.equal(G.dockSide(right,{left:0,right:120},0,1,false),'none');
  assert.equal(G.easeOutCubic(0),0); assert.equal(G.easeOutCubic(1),1); assert.equal(G.easeOutCubic(.5),.875);
});
test('docking stays quiet through work, sleep and a change of work state', () => {
  const pet = B.create(0);
  pet.dock('left', 0);
  pet.tick(100, { workState:'think' }, {});
  assert.equal(pet.state.lastActivityAt, 0);
  pet.tick(600000, { workState:'tool' }, {});
  assert.equal(pet.state.phase, 'drowsy');
  pet.tick(601800, { workState:'tool' }, {});
  assert.equal(pet.state.phase, 'sleeping');
  assert.equal(pet.state.dockedSide, 'left');
  pet.tick(601801, { workState:'success' }, {});
  assert.equal(pet.state.phase, 'sleeping');
  assert.equal(pet.state.dockedSide, 'left');
  pet.undock();
  pet.tick(601802, { workState:'tool' }, {});
  assert.equal(pet.state.phase, 'awake');
  assert.equal(pet.state.dockedSide, 'none');
});

test('a nearby second tap shows quota without triggering either single click', () => {
  const events = [];
  const timers = new Map();
  let nextTimer = 0;
  const clicks = B.createClicks(
    point => events.push(['single', point.screenX]),
    point => events.push(['double', point.screenX]),
    (fn, delay) => {
      assert.equal(delay, 220);
      timers.set(++nextTimer, fn);
      return nextTimer;
    },
    id => timers.delete(id)
  );
  const tap = (screenX, now) => clicks.tap({ screenX, screenY:100 }, now);
  tap(100, 0);
  assert.deepEqual(events, []);
  tap(106, 200);
  assert.deepEqual(events, [['double', 106]]);
  assert.equal(timers.size, 0);
  tap(100, 600);
  tap(131, 730);
  assert.deepEqual(events.at(-1), ['single', 100]);
  timers.get(nextTimer)();
  assert.deepEqual(events.at(-1), ['single', 131]);
  tap(130, 1500);
  clicks.cancel();
  assert.ok(!timers.has(nextTimer));
});

test('render cadence reserves full-rate drawing for actions and disables steady dock drawing', () => {
  assert.equal(B.frameInterval({ active:true }), 1000 / 60);
  assert.ok(B.frameInterval({}) >= 1000 / 15 && B.frameInterval({}) <= 1000 / 12);
  assert.equal(B.frameInterval({ locked:true, dirty:true }), 0);
  assert.ok(B.frameInterval({ locked:true, active:true }) >= 200);
  assert.ok(B.frameInterval({ hidden:true, active:true }) >= 500);
});
