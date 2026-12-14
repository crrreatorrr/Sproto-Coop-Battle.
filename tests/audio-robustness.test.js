// The audio facade (public/js/audio.js) under hostile browsers: autoplay locks, iOS interruptions,
// hidden tabs, a context closed for the hub, a lazy script that fails, a throwing context or engine,
// and storage that throws. Plain node + assert against fake WebAudio, window, document and storage.
'use strict';

const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const SRC = fs.readFileSync(path.join(__dirname, '..', 'public', 'js', 'audio.js'), 'utf8');
const rejections = [];
process.on('unhandledRejection', e => rejections.push(e));
const tick = () => new Promise(r => setImmediate(r));

function param(v) {
  return { value: v, targets: [], setTargetAtTime(x, t, tc) { this.value = x; this.targets.push([x, t, tc]); }, setValueAtTime() {}, exponentialRampToValueAtTime() {}, linearRampToValueAtTime() {} };
}
// A fresh fake world: window, document, storage, timers, console and an AudioContext class.
function world(opt = {}) {
  const w = { intervals: [], links: [], listeners: {}, doc: { hidden: false, listeners: {}, scripts: [] }, ctxs: [], timers: [], warns: [], started: [], engine: null };
  const store = opt.store || {};
  class Ctx {
    constructor() {
      if (opt.noContext) throw new Error('no audio device');
      w.ctxs.push(this);
      this.state = opt.startState || 'suspended'; // the autoplay lock: a context starts suspended
      this.resumes = 0; this.suspends = 0; this.closes = 0; this.currentTime = 0; this.sampleRate = 8000;
      this.destination = { kind: 'destination' };
      this.rejectResume = !!opt.rejectResume;
    }
    resume() {
      this.resumes++;
      if (opt.throwResume) throw new Error('resume blew up');
      if (this.rejectResume) return Promise.reject(new Error('not allowed'));
      if (!this.stayStuck) this.state = 'running';
      return Promise.resolve();
    }
    suspend() { this.suspends++; if (opt.throwSuspend) throw new Error('suspend blew up'); this.state = 'suspended'; return opt.rejectSuspend ? Promise.reject(new Error('x')) : Promise.resolve(); }
    close() { this.closes++; this.state = 'closed'; return opt.rejectClose ? Promise.reject(new Error('x')) : Promise.resolve(); }
    node(kind) {
      if (opt.throwNodes) throw new Error('node blew up');
      const c = this, n = { kind, ctx: c, type: '', gain: param(1), frequency: param(0), connect(to) { w.links.push([n, to]); }, stop() {}, start(at) { w.started.push({ kind, ctx: c, buffer: n.buffer, at }); } };
      return n;
    }
    createGain() { return this.node('gain'); }
    createOscillator() { return this.node('osc'); }
    createBufferSource() { return this.node('source'); }
    createBiquadFilter() { return this.node('filter'); }
    createDynamicsCompressor() { const n = this.node('limiter'); ['threshold', 'knee', 'ratio', 'attack', 'release'].forEach(k => { n[k] = param(0); }); return n; }
    createBuffer(ch, len) { const d = new Float32Array(len); return { length: len, getChannelData: () => d }; }
  }
  const doc = {
    get hidden() { return w.doc.hidden; },
    addEventListener(k, fn) { (w.doc.listeners[k] = w.doc.listeners[k] || []).push(fn); },
    createElement: () => ({ remove() { this.removed = true; } }),
    head: { appendChild: s => { w.doc.scripts.push(s); } },
  };
  if (opt.noDom) { delete doc.createElement; }
  const win = {
    AudioContext: Ctx,
    document: doc,
    console: { warn: (...a) => w.warns.push(a.join(' ')) },
    addEventListener(k, fn, o) { (w.listeners[k] = w.listeners[k] || []).push({ fn, o }); },
  };
  if (opt.storageThrows) Object.defineProperty(win, 'localStorage', { get() { throw new Error('SecurityError'); } });
  else win.localStorage = {
    getItem: k => { if (opt.getThrows) throw new Error('get'); return k in store ? store[k] : null; },
    setItem: (k, v) => { if (opt.setThrows) throw new Error('QuotaExceeded'); store[k] = String(v); },
  };
  if (opt.assetLoader) win.AssetLoader = opt.assetLoader;
  if (opt.engine) win.CoopAudioEngine = w.engine = opt.engine;
  if (opt.events) win.CoopAudioEvents = {};
  const sandbox = { window: win, performance, setTimeout: fn => { w.timers.push(fn); return w.timers.length; }, setInterval: fn => { w.pump = fn; w.intervals.push(fn); return w.intervals.length; }, clearInterval: id => { w.intervals[id - 1] = null; } };
  vm.createContext(sandbox);
  vm.runInContext(SRC, sandbox);
  w.win = win; w.A = win.Audio2; w.store = store;
  w.fire = (k, e) => (w.listeners[k] || []).forEach(l => l.fn(e || { type: k, isTrusted: true }));
  w.vis = hidden => { w.doc.hidden = hidden; (w.doc.listeners.visibilitychange || []).forEach(fn => fn()); };
  w.runTimers = () => { const t = w.timers.splice(0); t.forEach(fn => fn()); };
  w.ctx = () => w.ctxs[w.ctxs.length - 1];
  return w;
}
// A fake engine that records its calls; ready() decides whether the facade routes through it.
function fakeEngine(ready = true, over = {}) {
  const e = { inits: [], scenes: [], uis: [], events: [], snaps: [], B: null, ctx: null, loads: 0 };
  Object.assign(e, {
    init(c, B) { e.inits.push(c); e.ctx = c; e.B = B; },
    load() { e.loads++; return Promise.resolve(); }, preload() {},
    ready: () => ready && !!e.ctx,
    scene(v) { e.scenes.push(v); return true; }, ui(n) { e.uis.push(n); return true; },
    event(n) { e.events.push(n); return true; }, snapshot(s) { e.snaps.push(s); },
  }, over);
  return e;
}
const synthPlayed = w => w.started.filter(s => s.kind === 'osc' || (s.kind === 'source' && !(s.buffer && s.buffer.length === 1))).length;

const tests = [];
const test = (name, fn) => tests.push([name, fn]);

test('no AudioContext before a user gesture; the gesture listeners are passive capture listeners', () => {
  const w = world();
  const A = w.A;
  A.scene({ screen: 'title' }); A.scene({ screen: 'game', paused: true, snap: { si: 1, mode: 'play' } });
  A.event('hit:10', { camX: 0 }); A.snapshot({ t: 1 }, { events: true }); A.ui('move'); A.music('menu');
  A.volume('ui', 0.5); A.isMuted();
  w.vis(true); w.vis(false);
  assert.strictEqual(w.ctxs.length, 0, 'nothing made a context');
  for (const k of ['pointerdown', 'keydown', 'touchend', 'click']) {
    assert.ok(w.listeners[k] && w.listeners[k].length === 1, 'listens to ' + k);
    assert.ok(w.listeners[k][0].o.capture && w.listeners[k][0].o.passive, k + ' is passive capture');
  }
  const gestures = Object.keys(w.listeners).filter(k => w.listeners[k].some(l => l.o && l.o.capture)).sort();
  assert.deepStrictEqual(gestures, ['click', 'keydown', 'pointerdown', 'touchend'], 'exactly the four gesture events');
  assert.ok(!/removeEventListener/.test(SRC), 'never removed');
});

test('context creation fails inside the gesture: caught, the game runs silent, later gestures try again', () => {
  const w = world({ noContext: true });
  assert.doesNotThrow(() => { w.fire('keydown'); w.fire('click'); });
  assert.strictEqual(w.A.ensure(), null);
  assert.doesNotThrow(() => { w.A.event('hit'); w.A.ui('confirm'); w.A.scene({ screen: 'title' }); w.A.volume('sfx', 0.5); w.vis(true); w.runTimers(); w.vis(false); });
  assert.strictEqual(w.started.length, 0, 'silent');
  assert.ok(w.warns.some(m => /context/.test(m)), 'logged once');
  assert.strictEqual(w.warns.filter(m => /context/.test(m)).length, 1);
});

test('the first gesture creates the context, resumes it inside the handler and plays one silent sample', () => {
  const w = world();
  let during = -1;
  const orig = w.win.AudioContext.prototype.resume;
  w.win.AudioContext.prototype.resume = function () { during = w.firing ? 1 : 0; return orig.call(this); };
  w.firing = true; w.fire('keydown'); w.firing = false;
  assert.strictEqual(w.ctxs.length, 1);
  assert.strictEqual(during, 1, 'resume() is called synchronously inside the gesture');
  const prime = w.started.filter(s => s.kind === 'source' && s.buffer && s.buffer.length === 1);
  assert.strictEqual(prime.length, 1, 'one 1-sample buffer started in the same gesture (iOS unlock)');
  w.fire('pointerdown'); w.fire('touchend'); w.A.ensure();
  assert.strictEqual(w.ctxs.length, 1, 'later gestures reuse the context');
  assert.strictEqual(w.started.filter(s => s.buffer && s.buffer.length === 1).length, 1, 'the unlock sample plays once per context');
  assert.strictEqual(w.ctx().resumes, 1, 'a running context is not resumed again');
});

test('interrupted (iOS) or re-suspended: resumed on the next gesture, never by the state handler', async () => {
  const w = world();
  w.fire('keydown');
  const c = w.ctx();
  assert.strictEqual(c.state, 'running');
  assert.strictEqual(typeof c.onstatechange, 'function', 'listens to statechange');
  c.state = 'interrupted';
  for (let i = 0; i < 5; i++) c.onstatechange();
  assert.strictEqual(c.resumes, 1, 'no resume from statechange: no loop');
  w.fire('pointerdown');
  assert.strictEqual(c.resumes, 2, 'the next gesture resumes it');
  assert.strictEqual(c.state, 'running');
  // Chrome's autoplay lock: resume() is refused (a rejected promise) and the state stays put.
  c.state = 'suspended'; c.rejectResume = true; c.stayStuck = true; c.onstatechange();
  w.fire('keydown'); w.fire('click');
  assert.strictEqual(c.resumes, 4, 'one try per gesture, no retry timer');
  assert.strictEqual(w.timers.length, 0, 'no timer was armed to retry');
  await tick();
  assert.strictEqual(rejections.length, 0, 'a refused resume() is caught');
  // The pad hint stays honest: a second pad press on a stuck context asks for a key or click.
  assert.strictEqual(w.A.padNeedsGesture(), false);
  assert.strictEqual(w.A.padNeedsGesture(), true);
  c.rejectResume = false; c.stayStuck = false; c.state = 'running'; c.onstatechange();
  assert.strictEqual(w.A.padNeedsGesture(), false, 'running again: no hint');
});

test('hidden tab: 50 ms fade then suspend; back: resume and a 150 ms fade-in, only after a gesture and unmuted', () => {
  const e = fakeEngine(false);
  const w = world({ engine: e });
  w.fire('keydown');
  const c = w.ctx(), g = e.B.master.gain, last = () => g.targets[g.targets.length - 1];
  w.vis(true);
  assert.strictEqual(c.suspends, 0, 'not suspended before the fade');
  assert.ok(last()[0] === 0 && Math.abs(last()[2] * 3 - 0.05) < 1e-9, 'master fades to 0 over 50 ms');
  w.runTimers();
  assert.strictEqual(c.suspends, 1, 'then suspend()');
  assert.strictEqual(c.state, 'suspended');
  c.onstatechange();
  w.vis(false);
  assert.strictEqual(c.resumes, 2, 'visible: resume() once');
  assert.strictEqual(c.state, 'running');
  assert.ok(last()[0] === 1 && Math.abs(last()[2] * 3 - 0.15) < 1e-9, 'master fades back in over 150 ms');
  // Back before the fade ends: no suspend.
  w.vis(true); w.vis(false); w.runTimers();
  assert.strictEqual(c.suspends, 1, 'a quick return cancels the suspend');
  w.A.toggle(); // mute
  w.vis(true); w.runTimers(); w.vis(false);
  assert.strictEqual(c.suspends, 2);
  assert.strictEqual(c.resumes, 2, 'muted: stays suspended on return');
  assert.strictEqual(last()[0], 0, 'muted: master stays at 0');
  w.A.toggle(); // unmute
  assert.strictEqual(c.resumes, 3, 'unmuting resumes it');
  // No gesture yet: no context, nothing to suspend or resume.
  const w2 = world();
  w2.vis(true); w2.runTimers(); w2.vis(false);
  assert.strictEqual(w2.ctxs.length, 0);
  // A rejected or throwing suspend() is caught.
  const w3 = world({ rejectSuspend: true, startState: 'running' });
  w3.fire('keydown'); w3.vis(true); w3.runTimers();
  const w4 = world({ throwSuspend: true, startState: 'running' });
  w4.fire('keydown'); w4.vis(true);
  assert.doesNotThrow(() => w4.runTimers());
  return tick().then(() => assert.strictEqual(rejections.length, 0));
});

test('mixer: limiter at -6 dB / knee 0 / 8:1 / 3 ms / 250 ms; nothing but the limiter reaches the destination', () => {
  const w = world({ startState: 'running' });
  w.fire('keydown');
  const c = w.ctx();
  w.A.play('hit'); w.A.play('boom'); w.A.event('warn'); w.A.ui('confirm'); w.A.ui('error');
  w.A.scene({ screen: 'game', paused: false, snap: { si: 0, mode: 'play' } }); w.pump();
  w.runTimers();
  const lim = w.links.find(([n]) => n.kind === 'limiter')[0];
  assert.deepStrictEqual(['threshold', 'knee', 'ratio', 'attack', 'release'].map(k => lim[k].value), [-6, 0, 8, 0.003, 0.25]);
  const direct = w.links.filter(([, to]) => to === c.destination).map(([n]) => n.kind);
  assert.deepStrictEqual(direct, ['limiter'], 'synth voices, the unlock sample and music all go through the mixer');
  const prime = w.started.find(s => s.buffer && s.buffer.length === 1);
  assert.ok(prime, 'the unlock sample still plays');
  assert.ok(!/audioSession/.test(SRC), 'the iOS silent switch is respected (audioSession untouched)');
});

test('game pause goes to the engine and never suspends the context; the synth ducks without it', () => {
  const e = fakeEngine();
  const w = world({ engine: e, events: true });
  w.fire('keydown');
  const c = w.ctx();
  assert.strictEqual(e.inits.length, 1);
  const view = { screen: 'game', mode: 'play', paused: true, snap: { si: 0, mode: 'play' } };
  w.A.scene(view);
  assert.strictEqual(e.scenes[0], view, 'the view (paused) reaches the engine unchanged');
  assert.strictEqual(c.suspends, 0, 'pause does not suspend the context');
  w.A.ui('open');
  assert.deepStrictEqual(e.uis, ['open'], 'UI sounds still play in the pause menu');
  // No engine: the synth loop drops about 8 dB (x0.4) while paused, with a ramp, still running.
  const w2 = world({ startState: 'running' });
  w2.A.ensure();
  const c2 = w2.ctx(), mk = c2.createGain.bind(c2), gains = [];
  c2.createGain = () => { const n = mk(); gains.push(n); return n; };
  w2.A.scene({ screen: 'game', paused: false, snap: { si: 0, mode: 'play' } });
  w2.pump();
  const loop = gains[0];
  assert.ok(loop && Math.abs(loop.gain.value - 0.42 * 0.22) < 1e-9, 'synth loop level');
  w2.A.scene({ screen: 'game', paused: true, snap: { si: 0, mode: 'play' } });
  w2.pump();
  const t = loop.gain.targets[loop.gain.targets.length - 1];
  assert.ok(t && Math.abs(t[0] - 0.42 * 0.22 * 0.4) < 1e-9 && t[2] > 0, 'paused: about -8 dB, ramped');
  assert.strictEqual(c2.suspends, 0);
});

test('a context closed for the hub: keys leave it closed, ensure() rebuilds it and re-inits the engine', () => {
  const e = fakeEngine();
  const w = world({ engine: e, events: true });
  w.fire('keydown');
  const c1 = w.ctx(), B1 = e.B;
  // What main.js releaseForHub does today: ensure(), then close() the returned context.
  const got = w.A.ensure();
  assert.strictEqual(got, c1);
  got.close();
  w.fire('keydown'); w.fire('pointerdown');
  assert.strictEqual(w.ctxs.length, 1, 'a key after the hub release does not reopen sound');
  w.A.event('hit'); w.A.ui('move'); w.A.scene({ screen: 'title' });
  assert.strictEqual(w.started.filter(s => s.ctx === c1 && s.kind === 'osc').length, 0, 'nothing plays on the closed context');
  const c2 = w.A.ensure();
  assert.notStrictEqual(c2, c1);
  assert.strictEqual(w.ctxs.length, 2);
  assert.strictEqual(e.inits.length, 2, 'the engine is re-initialised (it drops buffers of the old context)');
  assert.strictEqual(e.inits[1], c2);
  assert.notStrictEqual(e.B, B1, 'new buses');
  assert.strictEqual(e.B.master.ctx, c2, 'the buses belong to the new context');
  // release(): the facade closes it itself; gestures leave it closed, ensure() reopens it.
  w.A.release();
  assert.strictEqual(c2.closes, 1);
  w.fire('keydown');
  assert.strictEqual(w.ctxs.length, 2, 'released: keys do not reopen it');
  w.A.ensure();
  assert.strictEqual(w.ctxs.length, 3);
  assert.strictEqual(e.inits.length, 3);
});

test('lazy loader: one retry, then synth for the session, no unhandled rejection', async () => {
  const w = world();
  w.fire('keydown');
  const srcs = () => w.doc.scripts.map(s => s.src);
  assert.deepStrictEqual(srcs(), ['js/audio-events.js', 'js/audio-engine.js']);
  const eng = w.doc.scripts[1];
  eng.onerror();
  assert.ok(eng.removed, 'the failed tag is removed');
  assert.strictEqual(w.doc.scripts.length, 2, 'the retry waits');
  w.runTimers();
  assert.deepStrictEqual(srcs().slice(2), ['js/audio-engine.js'], 'one retry');
  w.doc.scripts[2].onerror();
  w.runTimers();
  assert.strictEqual(w.doc.scripts.length, 3, 'no second retry');
  assert.ok(w.warns.some(m => /synth only/.test(m)), 'logged');
  const before = synthPlayed(w);
  w.A.event('hit'); w.A.ui('confirm'); w.A.scene({ screen: 'title' });
  assert.ok(synthPlayed(w) > before, 'events and UI play the synth');
  // The engine arrives but its manifest load rejects: caught.
  const e = fakeEngine(false, { load: () => Promise.reject(new Error('404')) });
  const w2 = world();
  w2.fire('keydown');
  w2.win.CoopAudioEngine = e;
  w2.doc.scripts[1].onload();
  assert.strictEqual(e.inits.length, 1, 'the engine is initialised when it arrives');
  // An AssetLoader whose resolve() throws does not break the gesture.
  const w3 = world({ assetLoader: { resolve() { throw new Error('bad manifest'); } } });
  assert.doesNotThrow(() => w3.fire('keydown'));
  assert.strictEqual(w3.ctxs.length, 1);
  // No DOM: synth only.
  const w4 = world({ noDom: true });
  assert.doesNotThrow(() => w4.fire('keydown'));
  await tick(); await tick();
  assert.strictEqual(rejections.length, 0);
});

test('UI names: new_best, type and boot are accepted; manifest ui:<name> triggers reach the engine', async () => {
  // Before the engine: new_best plays the synth coin, type and boot are accepted and silent.
  const w = world({ startState: 'running' });
  w.fire('keydown');
  await new Promise(r => setTimeout(r, 25));
  let n = synthPlayed(w);
  w.A.ui('new_best');
  assert.ok(synthPlayed(w) > n, 'new_best: synth fallback');
  n = synthPlayed(w);
  w.A.ui('type'); w.A.ui('boot'); w.A.ui('relic'); w.A.ui('nonsense');
  assert.strictEqual(synthPlayed(w), n, 'type, boot and unlisted names are silent without the engine');
  // With the engine: the three new names, and any name with a ui:<name> trigger, are routed.
  const trig = { 'ui:new_best': ['ui_new_best'], 'ui:type': ['ui_type'], 'ui:boot': ['ui_boot'], 'ui:relic': ['ui_unlock'] };
  const e = fakeEngine(true, { ids: t => (trig[t] || []).slice() });
  const w2 = world({ engine: e, events: true });
  w2.fire('keydown');
  ['new_best', 'type', 'boot', 'relic', 'nonsense', 'move'].forEach(k => w2.A.ui(k));
  assert.deepStrictEqual(e.uis, ['new_best', 'type', 'boot', 'relic', 'move'], 'routed; an unknown name is not');
  // An engine without ids() still gets the fixed list.
  const e3 = fakeEngine(true); delete e3.ids;
  const w3 = world({ engine: e3, events: true });
  w3.fire('keydown'); w3.A.ui('boot'); w3.A.ui('relic');
  assert.deepStrictEqual(e3.uis, ['boot']);
});

test('back/forward cache: pageshow with persisted resumes once, after a gesture and while unmuted', () => {
  const e = fakeEngine(false);
  const w = world({ engine: e });
  const show = persisted => w.fire('pageshow', { type: 'pageshow', persisted });
  show(true);
  assert.strictEqual(w.ctxs.length, 0, 'no context before a gesture');
  w.fire('keydown');
  const c = w.ctx(), g = e.B.master.gain;
  c.state = 'suspended';
  show(false);
  assert.strictEqual(c.resumes, 1, 'a fresh load (persisted false) does nothing');
  show(true);
  assert.strictEqual(c.resumes, 2, 'restored from the cache: resume() once');
  assert.ok(Math.abs(g.targets[g.targets.length - 1][2] * 3 - 0.15) < 1e-9, 'with the 150 ms fade-in');
  c.state = 'suspended'; w.A.toggle(); // mute
  show(true);
  assert.strictEqual(c.resumes, 2, 'muted: stays suspended');
  c.state = 'closed';
  assert.doesNotThrow(() => show(true));
  assert.doesNotThrow(() => w.fire('pageshow'), 'no event object');
});

test('the synth music timer stops while muted and restarts on unmute', () => {
  const w = world({ startState: 'running' });
  const live = () => w.intervals.filter(Boolean).length;
  w.fire('keydown');
  w.A.scene({ screen: 'title' });
  assert.strictEqual(live(), 1, 'one timer for the menu loop');
  w.A.toggle();
  assert.strictEqual(live(), 0, 'muted: no timer');
  w.A.scene({ screen: 'game', snap: { si: 2, mode: 'play' } }); w.A.music('boss', 1);
  assert.strictEqual(live(), 0, 'track changes while muted start no timer');
  w.A.toggle();
  assert.strictEqual(live(), 1, 'unmuted: the timer is back');
  w.A.scene({ screen: 'loading' });
  assert.strictEqual(live(), 0, 'silence: no timer');
  // Muted from a saved setting: never starts.
  const w2 = world({ store: { 'sproto-coop-muted-v1': '1' } });
  w2.A.scene({ screen: 'title' });
  assert.strictEqual(w2.intervals.filter(Boolean).length, 0);
});

const API = ['play', 'ensure', 'music', 'toggle', 'isMuted', 'padNeedsGesture', 'event', 'snapshot', 'ui', 'scene', 'volume', 'release'];
function hammer(w) {
  const A = w.A, snap = { si: 0, mode: 'play', camX: 0 };
  const calls = [
    () => A.ensure(), () => A.play('hit'), () => A.music('stage', 1), () => A.event('hit:20', snap), () => A.event(null),
    () => A.snapshot(snap, { events: true }), () => A.snapshot(undefined), () => A.ui('confirm'), () => A.ui(undefined),
    () => A.scene({ screen: 'game', paused: true, snap }), () => A.scene(null), () => A.volume('ui', 0.3), () => A.volume('ui'),
    () => A.toggle(), () => A.toggle(), () => A.isMuted(), () => A.padNeedsGesture(),
    () => w.fire('keydown'), () => w.vis(true), () => w.vis(false), () => A.release(), () => A.ensure(),
  ];
  for (let r = 0; r < 3; r++) calls.forEach(fn => assert.doesNotThrow(fn));
}

test('every public method survives a throwing context, engine or storage', async () => {
  const thrower = () => { throw new Error('engine blew up'); };
  const worlds = [
    world({ noContext: true }),
    world({ throwNodes: true }),
    world({ throwResume: true }),
    world({ throwSuspend: true, startState: 'running' }),
    world({ rejectResume: true, rejectClose: true, rejectSuspend: true }),
    world({ engine: fakeEngine(true, { scene: thrower, ui: thrower, event: thrower, snapshot: thrower }), events: true }),
    world({ engine: fakeEngine(true, { ready: thrower }), events: true }),
    world({ engine: fakeEngine(true, { init: thrower }), events: true }),
    world({ engine: fakeEngine(true, { load: thrower }), events: true }),
    world({ storageThrows: true }),
    world({ getThrows: true, setThrows: true }),
  ];
  worlds.forEach(w => {
    API.forEach(k => assert.strictEqual(typeof w.A[k], 'function', 'Audio2.' + k));
    hammer(w);
  });
  // A throwing engine method falls back to the synth and is logged once per kind.
  const w = worlds[5];
  await new Promise(r => setTimeout(r, 25)); // past the synth's per-frame voice budget
  const before = synthPlayed(w);
  w.A.ensure(); w.A.event('hit'); w.A.event('hit');
  assert.ok(synthPlayed(w) > before, 'the synth plays when the engine throws');
  const n = w.warns.filter(m => /engine event/.test(m)).length;
  assert.strictEqual(n, 1, 'logged once per kind');
  assert.strictEqual(worlds[0].A.ensure(), null, 'no context: ensure() returns null');
  assert.strictEqual(worlds[0].A.padNeedsGesture(), false);
  await tick();
  assert.strictEqual(rejections.length, 0);
});

const BUSES = ['master', 'music', 'sfx', 'ui', 'ambience'];
test('settings: five linear sliders persisted, clamped, migrated; gains follow v² with a ramp; UI and ambience have their own', () => {
  const e = fakeEngine(false);
  const w = world({ engine: e });
  const get = x => BUSES.map(b => x.A.volume(b));
  assert.deepStrictEqual(get(w), [1, 0.8, 1, 1, 1], 'defaults');
  assert.strictEqual(w.A.volume('voice'), undefined);
  assert.strictEqual(w.A.volume('toString'), undefined, 'only the five buses');
  assert.strictEqual(w.A.volume('ui', 0.4), 0.4);
  assert.strictEqual(w.A.volume('sfx', 2), 1, 'clamped high');
  assert.strictEqual(w.A.volume('music', -1), 0, 'clamped low');
  assert.strictEqual(w.A.volume('ambience', 0.5), 0.5);
  assert.strictEqual(w.A.volume('master', 'loud'), 1, 'a bad value changes nothing');
  assert.deepStrictEqual(JSON.parse(w.store['sproto-coop-audio-v1']), { master: 1, music: 0, sfx: 1, ui: 0.4, ambience: 0.5 }, 'the linear values are saved');
  w.fire('keydown');
  const B = e.B, near = (a, b) => Math.abs(a - b) < 1e-9;
  assert.ok(near(B.ui.gain.value, 0.16), 'UI gain = 0.4²');
  assert.ok(near(B.ambience.gain.value, 0.8 * 0.25), 'ambience gain = 0.8 trim × 0.5², not tied to music');
  assert.strictEqual(B.music.gain.value, 0);
  w.A.volume('music', 0.5);
  assert.ok(near(B.ambience.gain.value, 0.2), 'the music slider no longer moves ambience');
  assert.ok(near(B.music.gain.value, 0.25), 'music gain = 0.5²');
  w.A.volume('sfx', 0.2);
  assert.ok(near(B.ui.gain.value, 0.16), 'SFX does not move the UI bus');
  const t = B.sfx.gain.targets[B.sfx.gain.targets.length - 1];
  assert.ok(t && near(t[0], 0.04) && near(t[2] * 3, 0.03), 'slider changes ramp over ~30 ms, no jump');
  assert.strictEqual(w.A.volume('sfx'), 0.2, 'volume() returns the linear value');
  w.A.toggle();
  const m = B.master.gain.targets[B.master.gain.targets.length - 1];
  assert.ok(m && m[0] === 0 && m[2] > 0, 'mute ramps too, and stays separate from the master slider');
  assert.strictEqual(w.A.volume('master'), 1);
  // A new visit keeps them.
  const w2 = world({ store: w.store });
  assert.deepStrictEqual(get(w2), [1, 0.5, 0.2, 0.4, 0.5]);
  // Old saves: UI takes the old SFX level (it followed SFX); ambience starts at 1.
  const w3 = world({ store: { 'sproto-coop-audio-v1': '{"master":0.5,"music":0.6,"sfx":0.3}' } });
  assert.deepStrictEqual(get(w3), [0.5, 0.6, 0.3, 0.3, 1]);
  const w5 = world({ store: { 'sproto-coop-audio-v1': '{"master":0.5,"music":0.6,"sfx":0.3,"ui":0.9}' } });
  assert.deepStrictEqual(get(w5), [0.5, 0.6, 0.3, 0.9, 1]);
  // Bad JSON, a wrong shape, or storage that throws: defaults, and setting still works for the session.
  for (const o of [{ store: { 'sproto-coop-audio-v1': '{nope' } }, { store: { 'sproto-coop-audio-v1': '7' } }, { store: { 'sproto-coop-audio-v1': '"x"' } }, { store: { 'sproto-coop-audio-v1': 'null' } }, { storageThrows: true }, { getThrows: true, setThrows: true }]) {
    const x = world(o);
    assert.deepStrictEqual(get(x), [1, 0.8, 1, 1, 1], JSON.stringify(o));
    assert.strictEqual(x.A.volume('ambience', 0.7), 0.7);
    assert.strictEqual(x.A.volume('ambience'), 0.7);
  }
});

test('mute is kept between visits and applied to the master bus', () => {
  const store = { 'sproto-coop-muted-v1': '1' };
  const e = fakeEngine(false);
  const w = world({ store, engine: e });
  assert.strictEqual(w.A.isMuted(), true);
  w.fire('keydown');
  assert.strictEqual(e.B.master.gain.value, 0, 'muted master');
  assert.strictEqual(w.A.toggle(), false);
  assert.strictEqual(store['sproto-coop-muted-v1'], '0');
  assert.strictEqual(w.A.toggle(), true);
  assert.strictEqual(store['sproto-coop-muted-v1'], '1');
  const w2 = world({ setThrows: true });
  assert.strictEqual(w2.A.toggle(), true, 'storage that throws: mute still works for the session');
  assert.strictEqual(w2.A.isMuted(), true);
});

test('per-frame calls allocate nothing in the facade and never touch timers', () => {
  const w = world();
  const view = { screen: 'game', paused: false, snap: { si: 0, mode: 'play', boss: null } }, snap = view.snap;
  const n = w.timers.length;
  for (let i = 0; i < 1000; i++) { w.A.scene(view); w.A.snapshot(snap, { events: true }); }
  assert.strictEqual(w.timers.length, n, 'scene() and snapshot() arm no timers');
  assert.ok(!/requestAnimationFrame/.test(SRC), 'the facade never uses requestAnimationFrame');
});

(async () => {
  for (const [name, fn] of tests) {
    try { await fn(); } catch (e) { console.error('FAIL ' + name); throw e; }
  }
  await tick(); await tick();
  assert.strictEqual(rejections.length, 0, 'no unhandled rejection: ' + rejections.join(', '));
  console.log('audio robustness ok (' + tests.length + ' tests)');
})().catch(e => { console.error(e); process.exit(1); });
