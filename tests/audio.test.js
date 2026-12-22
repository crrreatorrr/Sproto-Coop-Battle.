// Synthesized music and the ranged Shadow warning (public/js/audio.js), against a fake WebAudio clock.
// No sound is checked, only scheduling: nothing before a user gesture, a steady look-ahead,
// silence when muted or stopped, and no burst of notes after a stall.
'use strict';

const assert = require('assert');
const path = require('path');

let made = [], clock = 0, timers = [], contexts = 0;
const param = () => ({ value: 0, setValueAtTime() {}, exponentialRampToValueAtTime() {} });
const node = kind => ({ kind, type: '', frequency: param(), gain: param(), connect() {}, stop() {}, start(at) { made.push({ kind, at: at === undefined ? clock : at }); } });
class FakeContext {
  constructor() { contexts++; this.state = 'running'; this.sampleRate = 8000; this.destination = {}; }
  get currentTime() { return clock; }
  resume() { this.state = 'running'; }
  createOscillator() { return node('osc'); }
  createGain() { return node('gain'); }
  createBiquadFilter() { return node('filter'); }
  createBuffer(ch, n) { const d = new Float32Array(n); return { getChannelData: () => d }; }
  createBufferSource() { return node('noise'); }
}
globalThis.window = { AudioContext: FakeContext };
const realSet = globalThis.setInterval, realClear = globalThis.clearInterval;
globalThis.setInterval = fn => { timers.push(fn); return timers.length; };
globalThis.clearInterval = id => { timers[id - 1] = null; };
require(path.join(__dirname, '..', 'public', 'js', 'audio.js'));
const A = globalThis.window.Audio2;
const pump = () => timers.forEach(fn => fn && fn());

// ---- choosing a track never creates the audio context: that needs a key or button press ----
A.music('menu');
pump();
assert.strictEqual(contexts, 0, 'no AudioContext before a user gesture');
assert.strictEqual(made.length, 0);

// ---- after a gesture the loop is scheduled a little ahead of the clock, never behind it ----
A.ensure();
assert.strictEqual(contexts, 1);
pump();
assert.ok(made.length > 0, 'notes are scheduled');
assert.ok(made.every(n => n.at >= clock && n.at <= clock + 0.2), 'only the next few steps are scheduled');
const perPump = made.length;

// ---- a steady clock keeps a steady stream; a 30 s stalled tab does not dump 30 s of notes ----
made = [];
for (let i = 0; i < 100; i++) { clock += 0.04; pump(); }
const steady = made.length;
assert.ok(steady > 20 && steady < 200, 'steady stream: ' + steady);
made = []; clock += 30; pump();
assert.ok(made.length <= perPump + 2, 'no burst after a stall: ' + made.length);
assert.ok(made.every(n => n.at >= clock), 'nothing is scheduled in the past');

// ---- the boss loop is busier than the menu loop, and stages change key without restarting it ----
const count = name => { A.music(name, 0); made = []; for (let i = 0; i < 100; i++) { clock += 0.04; pump(); } return made.length; };
const menu = count('menu'), stage = count('stage'), boss = count('boss');
assert.ok(boss > stage && stage > menu, 'intensity rises: ' + [menu, stage, boss]);
const liveTimers = () => timers.filter(Boolean).length;
assert.strictEqual(liveTimers(), 1, 'one timer however often the track changes');
A.music('boss', 0); A.music('boss', 0);
assert.strictEqual(liveTimers(), 1);

// ---- mute silences music and effects; unmuting resumes without a burst ----
A.toggle();
made = []; for (let i = 0; i < 20; i++) { clock += 0.04; pump(); }
A.play('warn');
assert.strictEqual(made.length, 0, 'muted: nothing scheduled');
A.toggle();
pump();
assert.ok(made.length > 0 && made.length <= perPump + 4, 'unmuted: resumes from now');

// ---- silence stops the timer; the klaxon and unknown events are safe ----
A.music('');
assert.strictEqual(liveTimers(), 0, 'no timer while silent');
made = []; clock += 1; pump();
assert.strictEqual(made.length, 0);
A.play('warn');
assert.ok(made.filter(n => n.kind === 'osc').length >= 1, 'the ranged Shadow warning plays');
made = []; A.play('charge');
assert.strictEqual(made.length, 0, 'boss charge warnings are silent');
A.play('no-such-event'); A.play('hit:120');
A.music('nonsense');
assert.strictEqual(liveTimers(), 0, 'an unknown track is silence');

// ---- mute is kept between visits; a pad can only start sound where the browser allows it ----
{
  const vm = require('vm'), fs = require('fs');
  const store = { 'sproto-coop-muted-v1': '1' };
  let resumes = 0;
  class Stuck extends FakeContext { constructor() { super(); this.state = 'suspended'; } resume() { resumes++; } }
  const win = { AudioContext: Stuck, localStorage: { getItem: k => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); } } };
  const ctx = { window: win, performance, setTimeout, setInterval: () => 0, clearInterval() {} };
  vm.createContext(ctx);
  vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'public', 'js', 'audio.js'), 'utf8'), ctx);
  const B = win.Audio2;
  assert.strictEqual(B.isMuted(), true, 'a saved mute is restored on the next visit');
  B.toggle();
  assert.strictEqual(store['sproto-coop-muted-v1'], '0', 'unmuting is saved');
  assert.strictEqual(B.padNeedsGesture(), false, 'the first pad press only tries to start sound');
  assert.strictEqual(resumes, 1);
  assert.strictEqual(B.padNeedsGesture(), true, 'still suspended after a later pad press: ask for a key or click');
  win.AudioContext = FakeContext;
}

// ---- SCB-L16 / SCB-L17: a slider moved in another tab is kept; a full store is reported ----
{
  const file = require.resolve(path.join(__dirname, '..', 'public', 'js', 'audio.js'));
  const saved = new Map(), KEY = 'sproto-coop-audio-v1', was = globalThis.window;
  const tab = extra => {
    globalThis.window = Object.assign({ localStorage: { getItem: k => (saved.has(k) ? saved.get(k) : null), setItem: (k, v) => saved.set(k, v) } }, extra);
    delete require.cache[file]; require(file);
    return globalThis.window.Audio2;
  };
  const one = tab(), two = tab();
  one.volume('music', 0.2);
  two.volume('sfx', 0.4);
  assert.deepStrictEqual(JSON.parse(saved.get(KEY)), { master: 1, music: 0.2, sfx: 0.4, ui: 1, ambience: 1 });
  let why = null;
  const full = tab({ localStorage: { getItem: () => null, setItem() { throw new Error('QuotaExceededError'); } }, Progress: { saveFailed: e => { why = e; } } });
  assert.strictEqual(full.volume('music', 0.5), 0.5, 'still set for this visit');
  assert.ok(/Quota/.test(why.message));
  globalThis.window = was;
}

// ---- the facade API: before a gesture nothing makes a context; without the engine it is synth ----
{
  const vm = require('vm'), fs = require('fs');
  let made2 = 0, timer = 0;
  const store = { 'sproto-coop-audio-v1': '{"master":"loud","music":0.4}' };
  class Count extends FakeContext { constructor() { super(); made2++; } }
  const win = { AudioContext: Count, localStorage: { getItem: k => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); } } };
  const ctx = { window: win, performance, setTimeout, setInterval: () => ++timer, clearInterval() {} };
  vm.createContext(ctx);
  vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'public', 'js', 'audio.js'), 'utf8'), ctx);
  const C = win.Audio2;
  ['play', 'ensure', 'music', 'toggle', 'isMuted', 'padNeedsGesture', 'event', 'snapshot', 'ui', 'scene', 'volume']
    .forEach(k => assert.strictEqual(typeof C[k], 'function', 'Audio2.' + k));
  C.scene({ screen: 'loading' }); C.scene({ screen: 'title', paused: false }); C.scene({ screen: 'game', snap: { si: 2, mode: 'play', boss: null } });
  C.event('hit:40', { camX: 0 }); C.snapshot({ t: 1 }, { events: false }); C.ui('move'); C.ui('nonsense'); C.scene(null);
  assert.strictEqual(made2, 0, 'scene/event/ui/snapshot never create an AudioContext before a gesture');
  assert.ok(timer > 0, 'scene() picks the synth loop without the engine (it starts after a gesture)');
  assert.deepStrictEqual([C.volume('master'), C.volume('music'), C.volume('sfx')], [1, 0.4, 1], 'saved sliders; a bad value keeps its default');
  assert.strictEqual(C.volume('music', 0.25), 0.25);
  assert.strictEqual(JSON.parse(store['sproto-coop-audio-v1']).music, 0.25, 'sliders are kept between visits');
  assert.strictEqual(C.volume('voice'), undefined);
  C.ensure();
  assert.strictEqual(made2, 1);
  made = [];
  C.ui('nonsense'); C.ui('tick');
  assert.strictEqual(made.length, 0, 'unknown UI names (and ticks) are silent');
  C.ui('confirm'); C.event('warn');
  assert.ok(made.filter(n => n.kind === 'osc').length >= 2, 'UI and events play the synth until the engine is up');
  assert.doesNotThrow(() => { C.event(null); C.ui(undefined); C.snapshot(undefined); C.scene({ screen: 'game' }); C.volume('sfx', 'x'); });
}

globalThis.setInterval = realSet; globalThis.clearInterval = realClear;
console.log('audio ok');
