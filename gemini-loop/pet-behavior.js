// Monotonic idle-sleep state machine. No timers, DOM, native APIs or persisted timestamps.
function createPetBehavior(now) {
  var state = { phase: 'awake', since: now, lastActivityAt: now, manualUntil: 0, automatic: false,
    dockedSide: 'none' };
  function setPhase(phase, at) { state.phase = phase; state.since = at; }
  function activity(at, immediate) {
    at = Math.max(state.lastActivityAt, Number(at) || 0);
    state.lastActivityAt = at;
    var asleep = state.phase === 'drowsy' || state.phase === 'sleeping';
    if (asleep || (immediate && state.phase === 'waking')) setPhase(immediate ? 'awake' : 'waking', at);
    state.manualUntil = 0; state.automatic = false;
    return asleep;
  }
  function nap(at, manual) {
    state.automatic = !manual; state.manualUntil = manual ? at + 32000 : 0;
    setPhase('drowsy', at);
  }
  function undock() { state.dockedSide = 'none'; }
  function dock(side, at) {
    activity(at, true); state.dockedSide = side === 'left' || side === 'right' ? side : 'none';
  }
  function tick(at, context, prefs) {
    context = context || {}; prefs = prefs || {};
    var docked = state.dockedSide !== 'none';
    var busy = !docked && context.workState && context.workState !== 'idle';
    var active = busy || context.dragging || (!docked && (context.strolling || context.wand)) || context.hidden;
    if (busy) activity(at, true);
    if ((state.phase === 'drowsy' || state.phase === 'sleeping') &&
        (active || (state.automatic && prefs.noSleep) ||
          (state.manualUntil && at >= state.manualUntil))) activity(at, busy);
    if (state.phase === 'waking' && at - state.since >= 240) setPhase('awake', at);
    if (state.phase === 'drowsy' && at - state.since >= 1800) setPhase('sleeping', at);
    var delay = Math.max(60, Number(prefs.sleepAfterSec) || 600) * 1000;
    if (state.phase === 'awake' && !active && !prefs.noSleep && at - state.lastActivityAt >= delay) nap(at, false);
    return state;
  }
  return { state: state, activity: activity, nap: nap, tick: tick, dock: dock, undock: undock,
    sleeping: function () { return state.phase === 'drowsy' || state.phase === 'sleeping'; } };
}
function createPetClicks(onSingle, onDouble, schedule, cancelTimer) {
  var delay = 220;
  var pending = null;
  function cancel() {
    if (pending) cancelTimer(pending.timer);
    pending = null;
  }
  function tap(point, now) {
    if (pending) {
      var previous = pending;
      cancel();
      if (now - previous.time <= delay && Math.hypot(point.screenX - previous.point.screenX, point.screenY - previous.point.screenY) <= 18) {
        onDouble(point);
        return;
      }
      onSingle(previous.point);
    }
    var record = { point: point, time: now, timer: null };
    pending = record;
    record.timer = schedule(function () {
      if (pending !== record) return;
      pending = null;
      onSingle(record.point);
    }, delay);
  }
  return { tap: tap, cancel: cancel };
}

function petFrameInterval(state) {
  if (state.hidden) return 500;
  if (state.locked) return state.dirty ? 0 : 250;
  return state.active ? 1000 / 60 : 72;
}

var PetBehaviorAPI = { create: createPetBehavior, createClicks: createPetClicks, frameInterval: petFrameInterval };
if (typeof module === 'object' && module.exports) module.exports = PetBehaviorAPI;
else (typeof globalThis === 'object' ? globalThis : this).PetBehavior = PetBehaviorAPI;
