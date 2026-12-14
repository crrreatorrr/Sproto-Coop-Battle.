// Sound engine (public/js/audio-engine.js) behind the audio.js facade, against a fake WebAudio
// context, a fake clock and a fake fetch. No sound is checked: voices, caps, stealing, variants,
// jitter, pan, synth fallback, scopes, the decoded-music budget, ducking and context recreation.
'use strict';

const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const JS = path.join(__dirname, '..', 'public', 'js');
const REAL_MANIFEST = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'public', 'audio', 'sound_manifest.json'), 'utf8'));
const tick = () => new Promise(r => setTimeout(r, 2));
async function flush(n) { for (let i = 0; i < (n || 12); i++) await tick(); }

// ---- a fake WebAudio world ----
function world(opts) {
  opts = opts || {};
  const env = { clock: 0, contexts: [], started: [], fetches: [], inFlight: 0, maxInFlight: 0, held: [], hold: false, fail: {}, dur: {}, store: {}, logs: [] };
  class Param {
    constructor(v) { this.v0 = v; this.ev = []; }
    get value() { return this.at(env.clock); }
    set value(v) { this.v0 = v; this.ev = []; }
    setValueAtTime(v, t) { this.add({ t, v, k: 's' }); }
    linearRampToValueAtTime(v, t) { this.add({ t, v, k: 'l' }); }
    exponentialRampToValueAtTime(v, t) { this.add({ t, v, k: 'l' }); }
    cancelScheduledValues(t) { this.ev = this.ev.filter(e => e.t < t); }
    add(e) { this.ev.push(e); this.ev.sort((a, b) => a.t - b.t); }
    at(time) {
      let pv = this.v0, pt = 0;
      for (const e of this.ev) {
        if (e.t <= time) { pv = e.v; pt = e.t; continue; }
        return e.k === 'l' ? pv + (e.v - pv) * (time - pt) / (e.t - pt) : pv;
      }
      return pv;
    }
  }
  const node = (kind, extra) => Object.assign({ kind, to: null, connect(to) { this.to = to; return to; }, disconnect() {} }, extra);
  class Ctx {
    constructor() { this.state = 'running'; this.sampleRate = 8000; this.destination = node('dest'); env.contexts.push(this); }
    get currentTime() { return env.clock; }
    resume() { this.state = 'running'; return Promise.resolve(); }
    suspend() { this.state = 'suspended'; return Promise.resolve(); }
    close() { this.state = 'closed'; return Promise.resolve(); }
    createGain() { return node('gain', { gain: new Param(1) }); }
    createBiquadFilter() { return node('filter', { type: 'lowpass', frequency: new Param(350), gain: new Param(0), Q: new Param(1) }); }
    createDynamicsCompressor() { return node('comp', { threshold: new Param(-24), knee: new Param(30), ratio: new Param(12), attack: new Param(0.003), release: new Param(0.25) }); }
    createStereoPanner() { return node('pan', { pan: new Param(0) }); }
    createOscillator() { const c = this; return node('osc', { frequency: new Param(440), start(at) { env.started.push({ kind: 'osc', ctx: c, at }); }, stop() {} }); }
    createBuffer(ch, n) { const d = new Float32Array(n); return { getChannelData: () => d }; }
    createBufferSource() {
      const c = this;
      return node('src', {
        buffer: null, loop: false, playbackRate: new Param(1), stopAt: null,
        start(when, off) { this.when = when; this.off = off || 0; env.started.push({ kind: 'src', ctx: c, src: this, id: this.buffer && this.buffer.path, when, off: this.off }); },
        stop(t) { this.stopAt = t === undefined ? env.clock : t; },
      });
    }
    decodeAudioData(ab) {
      const c = this;
      return Promise.resolve({ path: ab.path, ctx: c, duration: ab.duration, length: Math.round(ab.duration * 48000), numberOfChannels: 2 });
    }
  }
  const respond = (u, manifest) => {
    const p = String(u).replace(/[?#].*$/, '');
    env.fetches.push(p);
    if (p.endsWith('sound_manifest.json')) return Promise.resolve({ ok: true, json: () => Promise.resolve(manifest) });
    if (env.fail[p]) { env.fail[p]--; return Promise.resolve({ ok: false, status: 404 }); }
    return Promise.resolve({ ok: true, arrayBuffer: () => Promise.resolve({ path: p, duration: env.dur[p] || 0.5 }) });
  };
  const store = env.store;
  const listeners = {};
  const doc = opts.document ? { hidden: false, addEventListener: (k, fn) => { listeners[k] = fn; } } : undefined;
  const win = {
    AudioContext: Ctx, document: doc, location: { search: opts.search || '' },
    Audio: function () { return { canPlayType: t => (opts.ogg === false ? '' : /ogg/.test(t) ? 'probably' : '') }; },
    localStorage: { getItem: k => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); } },
    console: { warn: (...a) => env.logs.push(['warn', a.join(' ')]), log: (...a) => env.logs.push(['log', a.join(' ')]) },
    fetch: u => {
      env.inFlight++; env.maxInFlight = Math.max(env.maxInFlight, env.inFlight);
      const go = () => respond(u, opts.manifest).then(r => { env.inFlight--; return r; });
      if (!env.hold) return go();
      return new Promise(res => env.held.push(() => res(go())));
    },
  };
  const sandbox = { window: win, performance, setTimeout, clearTimeout, setInterval: () => 0, clearInterval() {}, Promise, Math, JSON, Object, Array, Number, String, Error, Float32Array };
  vm.createContext(sandbox);
  const run = f => vm.runInContext(fs.readFileSync(path.join(JS, f), 'utf8'), sandbox, { filename: f });
  if (opts.router) win.CoopAudioEvents = opts.router;
  run('audio-engine.js');
  run('audio.js');
  env.win = win; env.A = win.Audio2; env.E = win.CoopAudioEngine; env.listeners = listeners; env.Param = Param;
  env.release = () => { const h = env.held; env.held = []; h.forEach(f => f()); };
  env.srcs = id => env.started.filter(s => s.kind === 'src' && s.id && s.id.indexOf(id) >= 0);
  env.E.retryMs = 1;
  return env;
}
async function up(env) {
  env.A.ensure();
  await flush();
  const B = env.E._.B();
  env.synth = []; env.music = [];
  B.synth = (k, bus) => { env.synth.push({ k, bus }); return true; };
  B.synthMusic = (k, si) => { env.music.push({ k, si }); };
  return B;
}
// ---- a small manifest that exercises every rule ----
const F = (dir, id) => ['audio/' + dir + '/' + id + '.ogg', 'audio/' + dir + '/' + id + '.m4a'];
const S = (id, o) => Object.assign({ id, bus: 'sfx', group: 'player', files: F('sfx', id), variants: 1, loop: false, priority: 70, maxInstances: 4, gainDb: 0, pitchJitter: 0.03, scope: 'boot', triggers: [], fallback: null, present: true }, o);
function testManifest() {
  const sounds = [
    S('ui_move', { bus: 'ui', group: 'ui', files: F('ui', 'ui_move'), priority: 20, maxInstances: 1, triggers: ['ui:move'], fallback: 'menu' }),
    S('sfx_step', { variants: 3, maxInstances: 2, pitchJitter: 0.06, gainDb: -6, variantFiles: [1, 2, 3].map(i => F('sfx', 'sfx_step_0' + i)) }),
    S('sfx_hit', { fallback: 'hit', triggers: ['ev:hit'] }),
    S('sfx_missing', { present: false, fallback: 'boom' }),
    S('sfx_nofb', { present: false, fallback: null }),
    S('sfx_fail', { fallback: 'hurt' }),
    S('sfx_flaky', { fallback: 'hurt' }),
    S('sfx_lazy', { scope: 'level:3', fallback: 'coin' }),
    S('sfx_loop', { loop: true, maxInstances: 1, pitchJitter: 0 }),
    S('sfx_boss_x', { group: 'boss', priority: 90, maxInstances: 2, scope: ['boot', 'boss:shared'] }),
    S('sfx_boss_sig0', { group: 'boss', priority: 90, scope: 'boss:0' }),
    S('sfx_mecha_shot', { group: 'boss', priority: 90, scope: 'boss:mecha' }),
    S('amb_0', { bus: 'ambience', group: 'ambience', files: F('ambience', 'amb_0'), loop: true, scope: 'level:0', triggers: ['music:ambience:0'] }),
    S('mus_menu', { bus: 'music', group: 'music', files: F('music', 'mus_menu'), loop: true, scope: 'menu', triggers: ['music:menu'], fallback: 'music:menu', tempo: { bpm: 100, beatsPerBar: 4 } }),
    S('mus_stage_0', { bus: 'music', group: 'music', files: F('music', 'mus_stage_0'), loop: true, scope: 'level:0', triggers: ['music:stage:0'], fallback: 'music:stage' }),
    S('mus_p1a', { bus: 'music', group: 'music', files: F('music', 'mus_p1a'), loop: true, scope: 'boss:mecha', family: 'mecha', phase: 1, triggers: ['music:boss_p1:0'] }),
    S('mus_p2a', { bus: 'music', group: 'music', files: F('music', 'mus_p2a'), loop: true, scope: 'boss:mecha', family: 'mecha', phase: 2, triggers: ['music:boss_p2:0'] }),
    S('mus_p1b', { bus: 'music', group: 'music', files: F('music', 'mus_p1b'), loop: true, scope: 'boss:mecha', family: 'mecha', phase: 1, triggers: ['music:boss_p1:2'] }),
  ];
  for (let i = 0; i < 13; i++) sounds.push(S('sfx_low' + i, { priority: 30 }));
  for (let i = 0; i < 13; i++) sounds.push(S('sfx_mid' + i, { priority: 70 }));
  return { version: 1, formats: ['ogg', 'm4a'], base: 'audio/', sounds };
}

module.exports = { world, up, flush, S, F };
if (require.main === module) (async () => {
  // ---- before a gesture nothing starts; the engine and router load only after ensure() ----
  {
    const env = world({ manifest: testManifest() });
    env.A.scene({ screen: 'title' }); env.A.event('hit'); env.A.ui('move'); env.A.snapshot({ t: 1 }, { events: false });
    assert.strictEqual(env.contexts.length, 0, 'no AudioContext before a user gesture');
    assert.strictEqual(env.fetches.length, 0, 'nothing is fetched before a gesture');
    assert.strictEqual(env.E.ready(), false);
  }

  // ---- boot: manifest, format pick, at most 4 fetches at once, bus graph and limiter ----
  {
    const env = world({ manifest: testManifest() });
    env.hold = true;
    env.A.ensure();
    await flush(); env.release(); await flush();
    assert.ok(env.E.ready(), 'manifest loaded');
    assert.ok(env.held.length > 0, 'boot files queue behind the fetch limit');
    for (let i = 0; i < 40 && env.held.length; i++) { assert.ok(env.inFlight <= 4); env.release(); await flush(); }
    assert.ok(env.maxInFlight <= 4, 'at most 4 concurrent fetches: ' + env.maxInFlight);
    assert.ok(env.fetches.some(p => p === 'audio/sfx/sfx_hit.ogg'), 'Opus .ogg where it plays');
    assert.ok(!env.fetches.some(p => /amb_0|mus_|sfx_lazy|sfx_missing/.test(p)), 'only the boot scope; never a file that is not present');
    const B = env.E._.B(), lim = B.master.to;
    assert.strictEqual(lim.kind, 'comp');
    assert.deepStrictEqual([lim.threshold.value, lim.knee.value, lim.ratio.value, lim.attack.value, lim.release.value], [-6, 0, 8, 0.003, 0.12]);
    assert.strictEqual(B.music.gain.value, 0.8, 'music slider default 0.8');
    assert.strictEqual(B.hs.to, B.lp); assert.strictEqual(B.lp.to, B.duck); assert.strictEqual(B.duck.to, B.music);
    assert.strictEqual(B.player.to, B.sfx); assert.strictEqual(B.ui.to, B.master);
    const m4a = world({ manifest: testManifest(), ogg: false });
    m4a.A.ensure(); await flush();
    assert.ok(m4a.fetches.includes('audio/sfx/sfx_hit.m4a') && !m4a.fetches.some(p => p.endsWith('.ogg')), 'AAC .m4a elsewhere');
  }

  const env = world({ manifest: testManifest(), document: true });
  const B = await up(env), E = env.E;
  const at = s => { env.clock = s; };
  let t = 10; at(t);
  const step = d => { t += d; at(t); };

  // ---- a decoded id plays from its file with jitter inside the manifest bounds ----
  {
    const n0 = env.srcs('sfx_hit').length;
    assert.strictEqual(E.play('sfx_hit', {}), true);
    E.play('sfx_hit', {});
    assert.strictEqual(env.srcs('sfx_hit').length, n0 + 1, 'a retrigger within 30 ms is merged');
    const rates = [], gains = [];
    for (let i = 0; i < 60; i++) {
      step(1);
      E.play('sfx_step', {});
      const s = env.srcs('sfx_step').pop().src;
      rates.push(s.playbackRate.value); gains.push(s.to.gain.value);
    }
    assert.ok(rates.every(r => r >= 0.94 - 1e-9 && r <= 1.06 + 1e-9), 'pitch jitter within the manifest ±6 %');
    assert.ok(Math.max(...rates) - Math.min(...rates) > 0.02, 'pitch actually varies');
    const lo = Math.pow(10, -7.5 / 20), hi = Math.pow(10, -4.5 / 20);
    assert.ok(gains.every(g => g >= lo - 1e-9 && g <= hi + 1e-9), 'gain = gainDb ± 1.5 dB');
    // variants: a shuffled round, never the same twice in a row, every take used
    const takes = env.srcs('sfx_step').slice(-60).map(s => s.id.match(/0(\d)\.ogg/)[1]);
    for (let i = 1; i < takes.length; i++) assert.notStrictEqual(takes[i], takes[i - 1], 'no immediate repeat');
    for (let i = 0; i + 3 <= takes.length; i += 3) assert.strictEqual(new Set(takes.slice(i, i + 3)).size, 3, 'each round plays every take once');
    const jit0 = env.srcs('sfx_hit');
    step(1); E.play('sfx_hit', {});
    const r = jit0.length ? env.srcs('sfx_hit').pop().src.playbackRate.value : 1;
    assert.ok(r >= 0.97 - 1e-9 && r <= 1.03 + 1e-9, 'default ±3 %');
  }

  // ---- stereo pan by screen x: clamp((x - camX) / 640 * 2 - 1, -1, 1) * 0.6 ----
  {
    const panOf = (x, camX) => { step(1); E.play('sfx_hit', { x, camX }); return env.srcs('sfx_hit').pop().src.to.to.pan.value; };
    assert.ok(Math.abs(panOf(1320, 1000)) < 1e-9, 'centre');
    assert.ok(Math.abs(panOf(1000, 1000) + 0.6) < 1e-9, 'left edge -0.6');
    assert.ok(Math.abs(panOf(1640, 1000) - 0.6) < 1e-9, 'right edge +0.6');
    assert.ok(Math.abs(panOf(5000, 1000) - 0.6) < 1e-9, 'clamped');
    assert.ok(Math.abs(panOf(1160, undefined) + 0.3) < 1e-9, 'the last camera is remembered');
    step(1); E.play('ui_move', { x: 0, camX: 1000 });
    assert.strictEqual(env.srcs('ui_move').pop().src.to.to, B.ui, 'UI is centred, on the ui bus');
  }

  // ---- caps: per id, per group, priority stealing, drops ----
  {
    step(5);
    E.play('sfx_boss_x', {}); step(0.05); E.play('sfx_boss_x', {}); step(0.05); E.play('sfx_boss_x', {});
    const boss = env.srcs('sfx_boss_x');
    assert.strictEqual(boss.length, 3);
    assert.ok(boss[0].src.stopAt !== null && boss[1].src.stopAt === null, 'maxInstances 2: the oldest of the same id is stolen');
    step(5);
    for (let i = 0; i < 12; i++) { E.play('sfx_low' + i, {}); step(0.01); }
    const live = () => E._.voices().filter(v => v.g === 'player' && v.end > env.clock).length;
    assert.strictEqual(live(), 12, 'player group holds 12 voices');
    E.play('sfx_mid0', {});
    assert.ok(env.srcs('sfx_low0')[0].src.stopAt !== null, 'a higher priority steals the oldest lower-priority voice');
    assert.strictEqual(env.srcs('sfx_mid0').length, 1);
    step(5);
    for (let i = 0; i < 12; i++) { E.play('sfx_mid' + i, {}); step(0.01); }
    const before = env.started.length;
    E.play('sfx_low12', {});
    assert.strictEqual(env.started.length, before, 'a full group of equal or higher priority drops the newcomer');
    step(0.05);
    E.play('sfx_mid0', {});
    assert.ok(env.srcs('sfx_mid0')[1].src.stopAt !== null, 'or steals the oldest of its own id');
  }

  // ---- fallback: not present, not decoded yet, failed fetch, unknown id ----
  {
    step(5);
    assert.strictEqual(E.play('sfx_missing', {}), true);
    assert.deepStrictEqual(env.synth.pop(), { k: 'boom', bus: 'player' }, 'not present: its synth fallback, never fetched');
    assert.ok(!env.fetches.some(p => /sfx_missing/.test(p)));
    step(1); env.synth.length = 0;
    assert.strictEqual(E.play('sfx_nofb', {}), true);
    assert.strictEqual(env.synth.length, 0, 'no fallback: a silent no-op');
    assert.strictEqual(E.play('sfx_nope', {}), false, 'unknown id: the caller plays the raw event');
    step(1);
    E.play('sfx_lazy', {});
    assert.deepStrictEqual(env.synth.pop(), { k: 'coin', bus: 'player' }, 'not decoded yet: synth now...');
    await flush();
    step(1); E.play('sfx_lazy', {});
    assert.strictEqual(env.srcs('sfx_lazy').length, 1, '...and the file once it is in');
    env.fail['audio/sfx/sfx_fail.ogg'] = 2; env.fail['audio/sfx/sfx_flaky.ogg'] = 1;
    E.unload('boot'); // drop and fetch again under failure
    delete E._.cache().sfx_fail; delete E._.cache().sfx_flaky;
    step(1); E.play('sfx_fail', {}); E.play('sfx_flaky', {});
    await flush(20);
    assert.strictEqual(env.fetches.filter(p => p === 'audio/sfx/sfx_fail.ogg').length >= 2, true, 'one retry after a failed fetch');
    assert.ok(E._.failed().sfx_fail, 'two failures mark the id for the session');
    assert.ok(!E._.failed().sfx_flaky && E._.cache().sfx_flaky, 'a retry that works is kept');
    step(1); env.synth.length = 0; E.play('sfx_fail', {});
    assert.deepStrictEqual(env.synth.pop(), { k: 'hurt', bus: 'player' }, 'failed: synth for the session');
    const n = env.fetches.length; step(1); E.play('sfx_fail', {}); await flush();
    assert.strictEqual(env.fetches.length, n, 'a failed id is not fetched again');
    // synth fallback voices count against caps and merge per key
    step(1); env.synth.length = 0; E.play('sfx_missing', {}); E.play('sfx_missing', {});
    assert.strictEqual(env.synth.length, 1);
    E.preload('boot'); await flush();
  }

  // ---- facade + router: ids play, [] is silence, {id:null, fallback} is synth, unknown ids fall back ----
  {
    let next = [];
    env.win.CoopAudioEvents = { init() {}, route: () => next, derive: () => next, ui: () => next, direct: () => ({ state: 'silent' }) };
    step(1); const n = env.srcs('sfx_hit').length;
    next = [{ id: 'sfx_hit', x: 1320 }]; env.A.event('hit:1320', { camX: 1000 });
    assert.strictEqual(env.srcs('sfx_hit').length, n + 1);
    step(1); env.synth.length = 0; const osc = env.started.filter(s => s.kind === 'osc').length;
    next = []; env.A.event('charge', {});
    assert.strictEqual(env.synth.length + env.started.filter(s => s.kind === 'osc').length - osc, 0, 'an empty list is silence');
    step(1); next = [{ id: null, fallback: 'boom', x: 10 }]; env.A.event('boom:10', {});
    assert.deepStrictEqual(env.synth.pop(), { k: 'boom', bus: 'sfx' }, "the router's legacy key");
    step(1); next = [{ id: 'sfx_unknown' }]; env.A.event('warn', {});
    assert.ok(env.started.filter(s => s.kind === 'osc').length > osc, 'unknown ids: the raw event plays the synth');
    step(1); next = [{ id: 'ui_move' }]; env.A.ui('move');
    assert.strictEqual(env.srcs('ui_move').length, 2);
    env.A.ui('no-such-ui-name');
    step(1); next = [{ id: 'sfx_hit' }]; const m = env.srcs('sfx_hit').length;
    env.A.snapshot({ t: 5, camX: 0 }, { events: false }); env.A.snapshot({ t: 5, camX: 0 });
    assert.strictEqual(env.srcs('sfx_hit').length, m + 1, 'derive runs once per new snapshot');
    env.A.toggle(); step(1); env.A.event('hit', {});
    assert.strictEqual(env.srcs('sfx_hit').length, m + 1, 'muted: nothing plays');
    env.A.toggle();
    delete env.win.CoopAudioEvents;
  }

  // ---- loops: a looping id asked for by the router lives while it is asked for ----
  {
    step(1);
    E.play('sfx_loop', {});
    const l = env.srcs('sfx_loop');
    assert.strictEqual(l.length, 1); assert.strictEqual(l[0].src.loop, true);
    step(0.3); E.play('sfx_loop', {});
    assert.strictEqual(env.srcs('sfx_loop').length, 1, 'renewed, not restarted');
    step(0.6); E.play('sfx_hit', {});
    assert.ok(l[0].src.stopAt !== null, 'released 0.5 s after the last request');
  }

  // ---- ducking: -4 dB in 30 ms, held, back over 300 ms; the deepest duck wins ----
  {
    step(5); const t0 = t;
    E.duck(-4, 250);
    const g = s => B.duck.gain.at(t0 + s);
    assert.ok(Math.abs(g(0.1) - Math.pow(10, -4 / 20)) < 1e-6, 'ducked');
    assert.ok(Math.abs(g(0.9) - 1) < 1e-6, 'released');
    step(0.05); E.duck(-24, 100);
    assert.ok(B.duck.gain.at(t + 0.06) < Math.pow(10, -20 / 20), 'deeper duck wins');
  }

  // ---- scopes and the decoded-music budget (LRU of music outside the active scopes) ----
  {
    step(5);
    E.preload('level:0');
    await flush();
    assert.ok(E._.cache().mus_stage_0 && E._.cache().amb_0, 'level:0 brings its theme and bed');
    E.preload('boss:0');
    await flush();
    const c = E._.cache();
    assert.ok(c.mus_p1a && c.mus_p2a && c.sfx_boss_sig0 && c.sfx_mecha_shot && c.sfx_boss_x, 'boss:0 = its take of the family, its own sfx, shared sfx');
    assert.ok(!c.mus_p1b, 'not the other take');
    E.preload('level:3'); await flush();
    E.unload('level:3');
    assert.ok(!E._.cache().sfx_lazy, 'small buffers leave with their scope');
    E.preload('menu'); await flush();
    E.unload('menu');
    assert.ok(E._.cache().mus_menu, 'music stays while the budget has room');
    const bytes = id => E._.cache()[id].bytes;
    E.budget = bytes('mus_menu') + bytes('mus_stage_0') + bytes('mus_p1a') + bytes('mus_p2a') + bytes('amb_0') - 1;
    E.unload('boss:0');
    const kept = ['mus_p1a', 'mus_p2a'].filter(id => E._.cache()[id]);
    assert.strictEqual(kept.length, 1, 'least recently used music outside the scopes goes first, only as much as needed');
    assert.ok(E._.cache().mus_menu, 'the most recently decoded stays');
    E.budget = 1;
    E.preload('menu'); E.unload('menu'); // nothing outside the active scopes survives a tiny budget
    await flush();
    assert.ok(E._.cache().mus_stage_0 && E._.cache().amb_0, 'music in an active scope is never evicted');
    E.budget = 96 * 1048576;
  }

  // ---- real manifest: boss scopes pick the family take per boss ----
  {
    const real = world({ manifest: REAL_MANIFEST });
    real.A.ensure(); await flush();
    const ids = sc => real.E._.scopeIds(sc);
    assert.ok(ids('boss:0').includes('mus_boss_mecha_p1') && !ids('boss:0').includes('mus_boss_mecha_p1b'), 'boss 1: mecha take a');
    assert.ok(ids('boss:2').includes('mus_boss_mecha_p1b') && !ids('boss:2').includes('mus_boss_mecha_p1'), 'boss 3: mecha take b');
    assert.ok(ids('boss:12').includes('mus_boss_bar_p1') && ids('boss:12').includes('sfx_boss_intro_sting'), 'bar boss + shared');
    assert.ok(ids('level:12').includes('mus_stage_02_bar') && ids('level:12').includes('amb_bar'), 'stage 13 reuses the bar');
    assert.ok(ids('boot').includes('ui_confirm') && ids('menu').includes('mus_menu_pier'));
    const absent = REAL_MANIFEST.sounds.filter(s => !s.present).map(s => s.files[0]);
    real.E.preload('level:0'); real.E.preload('boss:0'); await flush();
    assert.ok(!real.fetches.some(p => absent.includes(p)), 'files marked not present are never fetched');
  }

  // ---- volume sliders persist; mute keeps its own key ----
  {
    assert.strictEqual(env.A.volume('music'), 0.8);
    env.A.volume('music', 0.5); env.A.volume('sfx', 2); env.A.volume('master', -1);
    assert.deepStrictEqual(JSON.parse(env.store['sproto-coop-audio-v1']), { master: 0, music: 0.5, sfx: 1 });
    assert.strictEqual(B.music.gain.value, 0.5); assert.strictEqual(B.master.gain.value, 0);
    assert.strictEqual(env.A.volume('nope', 1), undefined);
    env.A.volume('master', 1);
    env.A.toggle(); assert.strictEqual(B.master.gain.value, 0); assert.strictEqual(env.store['sproto-coop-muted-v1'], '1');
    env.A.toggle(); assert.strictEqual(B.master.gain.value, 1);
    // a fresh page reads them back (garbage values keep the default)
    const w2 = world({ manifest: testManifest() });
    w2.store['sproto-coop-audio-v1'] = JSON.stringify({ master: 0.3, music: 'x', sfx: 0.7 });
    vm.runInContext(fs.readFileSync(path.join(JS, 'audio.js'), 'utf8'), vm.createContext({ window: w2.win, performance, setTimeout, setInterval: () => 0, clearInterval() {} }));
    assert.deepStrictEqual([w2.win.Audio2.volume('master'), w2.win.Audio2.volume('music'), w2.win.Audio2.volume('sfx')], [0.3, 0.8, 0.7]);
  }

  // ---- tab hidden suspends, visible resumes after a gesture ----
  {
    const ctx = env.contexts[env.contexts.length - 1];
    env.win.document.hidden = true; env.listeners.visibilitychange();
    assert.strictEqual(ctx.state, 'suspended');
    env.win.document.hidden = false; env.listeners.visibilitychange();
    assert.strictEqual(ctx.state, 'running');
  }

  // ---- after releaseForHub closes the context, ensure() builds a new one and decodes again ----
  {
    const old = env.contexts[env.contexts.length - 1];
    old.close();
    step(1); const n = env.started.length;
    env.A.event('hit', {});
    assert.strictEqual(env.started.length, n, 'nothing plays on a closed context');
    assert.strictEqual(env.contexts.length, 1, 'and none is made without a gesture');
    const f = env.fetches.length;
    env.A.ensure();
    assert.strictEqual(env.contexts.length, 2, 'a new context');
    assert.deepStrictEqual(Object.keys(E._.cache()), [], 'buffers of the old context are dropped');
    await flush();
    assert.ok(env.fetches.length > f && E._.cache().sfx_hit, 'active scopes decode again');
    assert.strictEqual(E._.cache().sfx_hit.b[0].ctx, env.contexts[1]);
    step(1); E.play('sfx_hit', {});
    assert.strictEqual(env.srcs('sfx_hit').pop().ctx, env.contexts[1], 'plays on the new context');
  }

  console.log('audio engine ok');
})().catch(e => { console.error(e); process.exit(1); });
