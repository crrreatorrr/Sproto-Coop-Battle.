// Audio facade (window.Audio2): AudioContext, buses, mute, volume sliders, and the synth effects and
// music loops that back every file. After the first key or click it loads js/audio-engine.js and
// js/audio-events.js (files, voices, music director, event routing); until then everything is synth.
(function (root) {
'use strict';
let ctx = null, master = null, B = null, muted = false, gestured = false, E = null, loading = false, held = false, primed = null, store = null;
const T = 0.22; // synth trim, so the synth sits with full-scale files
const mutedKey = 'sproto-coop-muted-v1', volKey = 'sproto-coop-audio-v1', vol = { master: 1, music: 0.8, sfx: 1, ui: 1, ambience: 1 };
const errs = {}, unit = v => Math.min(1, Math.max(0, v)), quiet = () => {}, hidden = () => !!(root.document && root.document.hidden);
try { store = root.localStorage; muted = store?.getItem(mutedKey) === '1'; } catch (_) { /* blocked storage */ }
try {
  const v = JSON.parse(store?.getItem(volKey)) || {};
  if (!('ui' in v)) v.ui = v.sfx; // saved before the UI slider, when UI followed SFX
  for (const k in vol) if (Number.isFinite(v[k])) vol[k] = unit(v[k]);
} catch (_) { /* defaults */ }
function oops(kind, e) { if (!errs[kind]) { errs[kind] = 1; try { root.console?.warn('[audio] ' + kind, e); } catch (_) { /* none */ } } }
const safe = (kind, fn) => function (a, b, c) { try { return fn(a, b, c); } catch (e) { oops(kind, e); } };
function save(k, v) { try { if (store) { store.setItem(k, v); return; } } catch (e) { root.Progress?.saveFailed?.(e); return; } root.Progress?.saveFailed?.(); }
// Only the slider that moved is written over what is stored: another tab may have set the others.
function saveVol(bus) {
  let old = null;
  try { old = JSON.parse(store?.getItem(volKey)); } catch (_) { /* unreadable: write ours */ }
  save(volKey, JSON.stringify({ ...vol, ...(old && typeof old === 'object' ? old : {}), [bus]: vol[bus] }));
}
// r: ramp time in s (sliders and mute 0.03, no click); 0: jump. Sliders are linear; gain is v².
function set(p, v, r) { if (r && p.setTargetAtTime) p.setTargetAtTime(v, ctx.currentTime, r / 3); else p.value = v; }
const sq = k => vol[k] * vol[k];
function apply(r) {
  if (!B || !ctx) return;
  set(master.gain, muted || hidden() ? 0 : sq('master'), r); set(B.music.gain, sq('music'), r); set(B.sfx.gain, sq('sfx'), r);
  set(B.ui.gain, sq('ui'), r); set(B.ambience.gain, 0.8 * sq('ambience'), r);
}
function toggle() { muted = !muted; tempo(); apply(0.03); save(mutedKey, muted ? '1' : '0'); if (!muted && gestured && !hidden()) wake(); return muted; }
// 'master' | 'music' | 'sfx' | 'ui' | 'ambience': get, or set 0..1 (kept between visits).
function volume(bus, v) {
  if (!vol.hasOwnProperty(bus)) return undefined;
  if (v != null && Number.isFinite(+v)) { vol[bus] = unit(+v); apply(0.03); saveVol(bus); }
  return vol[bus];
}
// master (slider x mute) -> limiter -> destination, over music / ambience / sfx / ui buses. The
// engine adds the music duck, filters, sfx groups and tracks under these.
function build() {
  const g = to => { const n = ctx.createGain(); n.connect(to); return n; };
  let lim = ctx.destination;
  if (ctx.createDynamicsCompressor) {
    lim = ctx.createDynamicsCompressor(); lim.connect(ctx.destination);
    [['threshold', -6], ['knee', 0], ['ratio', 8], ['attack', 0.003], ['release', 0.25]].forEach(p => { lim[p[0]].value = p[1]; });
  }
  master = g(lim);
  B = { master, music: g(master), ambience: g(master), sfx: g(master), ui: g(master), synth, synthMusic, muted: () => muted };
  apply();
  ctx.onstatechange = safe('state', onState);
}
// A call, a Bluetooth switch (iOS 'interrupted') or the autoplay lock stopped it: the next gesture
// resumes it, never this handler (no resume loop).
function onState() {
  const s = ctx && ctx.state;
  if (s === 'running') padTries = 0;
  else if (s && s !== 'closed' && !hidden() && !muted) oops('stopped until a gesture: ' + s);
}
// One retry per script, then the synth for the session.
const loadScript = safe('load', (path, done, again) => {
  const d = root.document, A = root.AssetLoader;
  if (!d?.createElement) return;
  const s = d.createElement('script');
  s.src = A && A.resolve ? A.resolve(path) : path; s.async = true;
  s.onload = safe('load', done || quiet);
  s.onerror = safe('load', () => {
    s.remove?.();
    if (again) oops('load ' + path + ': synth only');
    else setTimeout(() => loadScript(path, done, 1), 1500);
  });
  (d.head || d.documentElement).appendChild(s);
});
function engineUp() {
  const e = root.CoopAudioEngine;
  if (E || !e) return;
  try { if (ctx) e.init(ctx, B); e.load('audio/sound_manifest.json')?.catch?.(quiet); e.preload('boot'); E = e; }
  catch (err) { oops('engine: synth only', err); }
}
function wake() {
  const s = ctx && ctx.state;
  if (!s || s === 'running' || s === 'closed') return;
  try { ctx.resume()?.catch?.(quiet); } catch (e) { oops('resume', e); }
}
// iOS unlocks a context when a buffer starts in a gesture: one silent sample.
function prime() {
  if (primed === ctx) return;
  primed = ctx;
  try { const s = ctx.createBufferSource(); s.buffer = ctx.createBuffer(1, 1, 22050); s.connect(master); s.start(0); } catch (e) { oops('prime', e); }
}
// Call inside a gesture. A closed context (hub release) is rebuilt with new buses and the engine
// re-inits, dropping buffers decoded on the old one.
function ensure() {
  held = false;
  if (ctx && ctx.state === 'closed') ctx = null;
  if (!ctx) {
    const AC = root.AudioContext || root.webkitAudioContext;
    if (!AC) return null;
    try { ctx = new AC(); build(); } catch (e) { ctx = null; oops('context', e); return null; }
    if (E) { try { E.init(ctx, B); } catch (e) { E = null; oops('engine: synth only', e); } }
  }
  prime(); wake();
  gestured = true;
  if (!loading) { loading = true; if (!root.CoopAudioEvents) loadScript('js/audio-events.js'); if (root.CoopAudioEngine) engineUp(); else loadScript('js/audio-engine.js', engineUp); }
  return ctx;
}
// For the hub: close the context; only ensure(), not a key or click, reopens it.
function release() {
  held = true; synthMusic('');
  const c = ctx; ctx = null;
  if (c && c.state !== 'closed') c.close()?.catch?.(quiet);
}
// Any key, click or tap starts or resumes sound; a running or closed context is left alone.
function gesture() { if (!held && !(ctx && (ctx.state === 'running' || ctx.state === 'closed'))) ensure(); }
const onGesture = safe('gesture', gesture);
['pointerdown', 'keydown', 'touchend', 'click'].forEach(k => root.addEventListener?.(k, onGesture, { capture: true, passive: true }));
// Hidden tab: 50 ms fade, then suspend; back: resume (if started and unmuted), 150 ms fade-in.
// Game pause is scene({paused}) only: the context keeps running for the pause menu.
const nap = () => { if (hidden() && ctx && ctx.state === 'running') ctx.suspend()?.catch?.(quiet); };
function back() { if (ctx && ctx.state !== 'closed') { if (gestured && !muted) wake(); apply(0.15); } }
root.document?.addEventListener?.('visibilitychange', safe('visibility', () => {
  if (!hidden()) back();
  else if (ctx && ctx.state !== 'closed') { apply(0.05); setTimeout(safe('visibility', nap), 60); }
}));
// Restored from the back/forward cache: the same as coming back to the tab.
root.addEventListener?.('pageshow', safe('pageshow', e => { if (e && e.persisted) back(); }));
const live = () => (ctx && ctx.state !== 'closed' ? ctx : null);
let out = null;
function tone(freq, dur, type, slide, vol) {
  const c = live(); if (!c || muted) return;
  const o = c.createOscillator(), g = c.createGain(), t = c.currentTime;
  o.type = type || 'square'; o.frequency.setValueAtTime(freq, t);
  if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(20, freq * slide), t + dur);
  g.gain.setValueAtTime((vol || 0.5) * T, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  o.connect(g); g.connect(out || B.sfx); o.start(t); o.stop(t + dur);
}
function noise(dur, vol, hp) {
  const c = live(); if (!c || muted) return;
  const n = Math.floor(c.sampleRate * dur), buf = c.createBuffer(1, n, c.sampleRate), d = buf.getChannelData(0);
  for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n);
  const s = c.createBufferSource(), g = c.createGain(), f = c.createBiquadFilter();
  f.type = 'lowpass'; f.frequency.value = hp || 1800; s.buffer = buf; g.gain.value = (vol || 0.6) * T;
  s.connect(f); f.connect(g); g.connect(out || B.sfx); s.start();
}
const SFX = {
  swing: () => noise(0.07, 0.25, 4000), eswing: () => noise(0.06, 0.12, 2500), hit: () => { tone(180, 0.08, 'square', 0.5, 0.35); noise(0.05, 0.3); },
  hurt: () => tone(140, 0.15, 'sawtooth', 0.5, 0.35), ko: () => tone(300, 0.25, 'square', 0.3, 0.3), jump: () => tone(300, 0.1, 'square', 2, 0.15),
  special: () => tone(200, 0.35, 'sawtooth', 4, 0.3), bosshit: () => noise(0.06, 0.35, 900), bossfire: () => tone(500, 0.2, 'sawtooth', 0.3, 0.25),
  boom: () => noise(0.4, 0.7, 600), heal: () => { tone(600, 0.1); setTimeout(() => tone(900, 0.12), 80); }, coin: () => { tone(988, 0.08); setTimeout(() => tone(1319, 0.2), 70); },
  ufo: () => tone(400, 0.6, 'sine', 3, 0.4), laser: () => tone(1200, 0.08, 'square', 0.4, 0.12), ball: () => tone(250, 0.2, 'sine', 2, 0.3),
  bowfire: () => { tone(460, 0.07, 'triangle', 0.35, 0.22); noise(0.045, 0.16, 3500); },
  magicbolt: () => tone(670, 0.12, 'triangle', 1.65, 0.2),
  orbcast: () => { tone(190, 0.28, 'sine', 2.5, 0.35); tone(440, 0.16, 'triangle', 1.8, 0.2); },
  shield: () => tone(800, 0.1, 'triangle', 0.5, 0.3), down: () => tone(400, 0.6, 'triangle', 0.25, 0.4), revive: () => { tone(500, 0.1); setTimeout(() => tone(750, 0.1), 90); setTimeout(() => tone(1000, 0.2), 180); },
  respawn: () => tone(300, 0.3, 'triangle', 3, 0.3), crate: () => noise(0.15, 0.5, 1200), wave: () => tone(220, 0.3, 'square', 1.5, 0.2), go: () => { tone(660, 0.1); setTimeout(() => tone(880, 0.15), 120); },
  bossin: () => { tone(110, 0.8, 'sawtooth', 0.5, 0.4); [0, 220, 440].forEach(d => setTimeout(() => tone(740, 0.16, 'square', 0.8, 0.3), d)); }, transform: () => tone(90, 1.2, 'sawtooth', 3, 0.35), bossdown: () => noise(1.2, 0.8, 500),
  clear: () => [523, 659, 784, 1047].forEach((f, i) => setTimeout(() => tone(f, 0.18), i * 120)), stage: () => tone(440, 0.2, 'square', 1.5, 0.2),
  // Ranged Shadow warning; bosses rely on their attack animations.
  warn: () => { tone(932, 0.13, 'square', 1, 0.5); setTimeout(() => tone(698, 0.2, 'square', 1, 0.5), 140); }, throw: () => noise(0.05, 0.15, 3000), victory: () => [523, 659, 784, 1047, 1319].forEach((f, i) => setTimeout(() => tone(f, 0.25), i * 150)),
  menu: () => tone(700, 0.05, 'square', 1, 0.2), join: () => tone(500, 0.15, 'square', 2, 0.3),
};
let budget = 0, last = 0;
// A synth effect by legacy key on a bus ('sfx' by default). True when the key exists.
function synth(name, bus) {
  const fn = SFX[String(name).split(':')[0]];
  if (!fn || !live()) return false;
  const now = performance.now();
  if (now - last > 16) { budget = 0; last = now; }
  if (budget++ > 5) return true; // avoid stacking dozens of hits on one frame
  out = B && B[bus] || null; fn(); out = null;
  return true;
}
function play(name) { synth(name); }

// ---- music ----
// Each track is 32 sixteenth-note steps of MIDI notes (0 = rest). A timer schedules the next few
// steps just ahead of the audio clock. The audio context is never created here: browsers only
// allow sound after a key or button press, and ensure() runs on those.
const TRACKS = {
  menu: { bpm: 100, hat: 4, kick: 0, wave: 'triangle',
    bass: [48, 0, 0, 0, 55, 0, 0, 0, 45, 0, 0, 0, 52, 0, 0, 0, 41, 0, 0, 0, 48, 0, 0, 0, 43, 0, 0, 0, 43, 0, 47, 0],
    lead: [72, 0, 76, 0, 79, 0, 76, 0, 72, 0, 76, 0, 81, 0, 79, 0, 69, 0, 72, 0, 77, 0, 72, 0, 71, 0, 74, 0, 79, 0, 74, 0] },
  stage: { bpm: 132, hat: 2, kick: 8, wave: 'square',
    bass: [45, 0, 45, 0, 45, 0, 57, 0, 43, 0, 43, 0, 43, 0, 55, 0, 41, 0, 41, 0, 41, 0, 53, 0, 43, 0, 43, 0, 47, 0, 52, 0],
    lead: [69, 0, 72, 0, 76, 0, 72, 0, 67, 0, 71, 0, 74, 0, 71, 0, 65, 0, 69, 0, 72, 0, 69, 0, 67, 0, 71, 0, 74, 0, 76, 0] },
  boss: { bpm: 156, hat: 2, kick: 4, wave: 'sawtooth',
    bass: [40, 40, 52, 40, 40, 40, 52, 40, 41, 41, 53, 41, 41, 41, 53, 41, 40, 40, 52, 40, 40, 40, 52, 40, 43, 43, 55, 43, 41, 41, 53, 47],
    lead: [76, 0, 0, 0, 79, 0, 77, 0, 76, 0, 0, 0, 72, 0, 74, 0, 76, 0, 0, 0, 79, 0, 77, 0, 83, 0, 81, 0, 79, 0, 77, 0] },
};
const KEYS = [0, 2, -2, 3, -3, 5]; // stages rotate through keys so twelve stages do not sound identical
const AHEAD = 0.12;
const mus = { name: '', key: 0, step: 0, next: 0, timer: null, gain: null, hiss: null, lv: -1, pause: false };
function note(midi, at, dur, type, vol) {
  const o = ctx.createOscillator(), g = ctx.createGain();
  o.type = type; o.frequency.setValueAtTime(440 * Math.pow(2, (midi - 69) / 12), at);
  g.gain.setValueAtTime(vol, at); g.gain.exponentialRampToValueAtTime(0.001, at + dur);
  o.connect(g); g.connect(mus.gain); o.start(at); o.stop(at + dur);
}
function drum(at, kick) {
  if (kick) {
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = 'sine'; o.frequency.setValueAtTime(130, at); o.frequency.exponentialRampToValueAtTime(40, at + 0.11);
    g.gain.setValueAtTime(0.9, at); g.gain.exponentialRampToValueAtTime(0.001, at + 0.12);
    o.connect(g); g.connect(mus.gain); o.start(at); o.stop(at + 0.12);
    return;
  }
  if (!mus.hiss || mus.hiss.ctx !== ctx) { // one shared buffer of noise for every hi-hat
    const n = Math.floor(ctx.sampleRate * 0.03); mus.hiss = ctx.createBuffer(1, n, ctx.sampleRate); mus.hiss.ctx = ctx;
    const d = mus.hiss.getChannelData(0); for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n);
  }
  const s = ctx.createBufferSource(), g = ctx.createGain();
  s.buffer = mus.hiss; g.gain.value = 0.16; s.connect(g); g.connect(mus.gain); s.start(at);
}
function pump() {
  const tr = TRACKS[mus.name];
  if (!tr || !ctx || muted || ctx.state !== 'running') return;
  const to = B.hs || B.music; // under the engine's filters once it is up
  if (!mus.gain || mus.to !== to) { mus.gain = ctx.createGain(); mus.lv = -1; mus.gain.connect(mus.to = to); }
  const lv = 0.42 * T * (mus.pause ? 0.4 : 1); // about -8 dB while paused, as the director does
  if (mus.lv !== lv) { set(mus.gain.gain, lv, mus.lv >= 0 && 0.3); mus.lv = lv; }
  const now = ctx.currentTime, len = 15 / tr.bpm; // one sixteenth note
  if (mus.next < now) mus.next = now + 0.03; // first run, or after a mute or a stalled tab: never a burst
  while (mus.next < now + AHEAD) {
    const i = mus.step, at = mus.next;
    if (tr.bass[i]) note(tr.bass[i] + mus.key, at, len * 1.8, 'triangle', 0.5);
    if (tr.lead[i]) note(tr.lead[i] + mus.key, at, len * 1.6, tr.wave, 0.14);
    if (tr.kick && i % tr.kick === 0) drum(at, true);
    if (i % tr.hat === 0) drum(at, false);
    mus.step = (i + 1) % tr.bass.length; mus.next += len;
  }
}
// Pick the loop: 'menu', 'stage', 'boss' or '' for silence. Safe to call every frame.
function synthMusic(name, stage) {
  const key = name === 'menu' ? 0 : KEYS[(stage | 0) % KEYS.length];
  if (name === mus.name && key === mus.key) return;
  mus.name = TRACKS[name] ? name : ''; mus.key = key; mus.step = 0; mus.next = 0;
  tempo();
}
// The loop's timer runs only while a track is picked and sound is on.
function tempo() {
  const on = !!mus.name && !muted;
  if (on && !mus.timer) mus.timer = setInterval(pump, 40);
  if (!on && mus.timer) { clearInterval(mus.timer); mus.timer = null; }
}
// Once scene() drives the music director, the legacy music() calls are ignored.
let sceneAt = -1e9;
const directing = () => E && E.ready() && performance.now() - sceneAt < 1000;
function music(name, stage) { if (!directing()) synthMusic(name, stage); }

// ---- events, snapshots, UI and scenes ----
// The engine routes them through audio-events.js to manifest ids, each played from its file or its
// synth fallback. False means it is not up: raw sim event names play the synth as before.
// A throwing engine is logged once per method; the synth plays instead.
function up() { try { return E && E.ready() && live(); } catch (e) { oops('engine ready', e); return null; } }
function viaE(m, a, b) { try { return E[m](a, b); } catch (e) { oops('engine ' + m, e); return false; } }
function event(name, snap) { if (!(up() && viaE('event', name, snap))) synth(name); }
function snapshot(snap, opts) { if (up()) viaE('snapshot', snap, opts); }
// UI names and their synth fallback ('' = silent); any other name is silent.
const UI = { error: 'hurt', join: 'join', story: '', tick: '', new_best: 'coin', type: '', boot: '' };
'move confirm back open close leave toggle page connect disconnect reward unlock'.split(' ').forEach(k => { UI[k] = 'menu'; });
// Also any name the manifest gives a ui:<name> trigger (engine only; silent before it is up).
function ui(name) {
  const known = UI.hasOwnProperty(name);
  if (up() && (known || (E.ids && E.ids('ui:' + name).length)) && viaE('ui', name)) return;
  if (known) synth(UI[name], 'ui');
}
const NONE = {};
function scene(view) {
  sceneAt = performance.now();
  if (up() && viaE('scene', view || NONE)) { mus.pause = false; return; } // the director ducks it
  const s = view && view.snap; let n = 'menu';
  mus.pause = !!(view && view.paused);
  if (!view || view.screen === 'loading') n = '';
  else if (view.screen === 'game') n = !s || s.mode === 'gameover' || s.mode === 'victory' ? '' : s.boss && s.boss.st !== 'dead' ? 'boss' : 'stage';
  synthMusic(n, s && s.si);
}

// A pad press starts sound where the browser allows it (most only count keys, clicks and taps as a
// gesture). True once a pad press found the context still suspended from an earlier try: the page
// should ask for one key or click.
let padTries = 0;
function padNeedsGesture() {
  const c = ensure();
  if (!c || c.state === 'running') { padTries = 0; return false; }
  return ++padTries > 1;
}
root.Audio2 = {
  play: safe('play', play), ensure: safe('ensure', ensure), music: safe('music', music), toggle: safe('toggle', toggle),
  isMuted: () => muted, padNeedsGesture: safe('pad', padNeedsGesture), event: safe('event', event),
  snapshot: safe('snapshot', snapshot), ui: safe('ui', ui), scene: safe('scene', scene), volume: safe('volume', volume),
  release: safe('release', release),
};
})(typeof window !== 'undefined' ? window : globalThis);
