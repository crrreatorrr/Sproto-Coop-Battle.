// Sound engine (window.CoopAudioEngine), loaded lazily by audio.js after the first key or click.
// It reads audio/sound_manifest.json, decodes files per scope (boot, menu, level:<si>, boss:<si>,
// finale), plays voices with caps, priority stealing, variants, jitter and stereo pan, ducks the
// music, and runs the music director. Anything not decoded (not present, still loading, failed)
// plays its manifest `fallback` synth key through audio.js, so the game is never silent.
// Audio is never authoritative: nothing here feeds back into the sim or netcode.
(function (root) {
'use strict';
const CAP = { boss: 6, player: 12, enemy: 12, world: 8, ui: 4, stinger: 3 }; // voices per group
const PER = { boss: 2, player: 4, enemy: 3, world: 3, ui: 2, stinger: 1 };   // default per id
const PRI = { boss: 90, player: 70, enemy: 50, world: 40, ui: 20, stinger: 95 };
const dB = d => Math.pow(10, d / 20);
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const list = v => (v == null ? [] : Array.isArray(v) ? v : [v]);
const LOG = /[?&]audiolog=1\b/.test((root.location && root.location.search) || '');
const errs = {};
function oops(kind, e) { if (!errs[kind] && root.console) { errs[kind] = 1; root.console.warn('[audio] ' + kind, e); } }
function log(m) { if ((LOG || E.log) && root.console) root.console.log('[audio] ' + m); }

let ctx = null, B = null, gen = 0, ambG = null;
let man = null, manP = null, byId = {}, byTrig = {}, fmt = 0;
let cache = {}, loading = {}, failed = {}, queue = [], busy = 0, used = 0;
let voices = [], last = {}, bags = {}, loops = {}, scopes = {}, camX = null;
let sPrev = null, sCur = null, dPrev = null;
const dk = { base: 1, lvl: 1, end: 0 };
const D = {};
const now = () => (ctx ? ctx.currentTime : 0);
const first = trig => (byTrig[trig] || [])[0];
const url = p => (root.AssetLoader && root.AssetLoader.resolve ? root.AssetLoader.resolve(p) : p);
const wait = ms => new Promise(r => setTimeout(r, ms));
const ready = id => cache[id] || null;

// ---- automation helpers (every call tolerates a context that lacks a method) ----
function ramp(p, v, s, at) {
  const t = Math.max(at || 0, now());
  try { p.cancelScheduledValues(t); p.setValueAtTime(p.value, t); p.linearRampToValueAtTime(v, t + (s || 0.005)); } catch (e) { p.value = v; }
}
// Down to `lo` in 30 ms, hold until t + hold, back to `hi` over 300 ms.
function dip(p, lo, hi, t, hold) {
  try {
    p.cancelScheduledValues(t); p.setValueAtTime(p.value, t); p.linearRampToValueAtTime(lo, t + 0.03);
    p.setValueAtTime(lo, t + Math.max(0.03, hold)); p.linearRampToValueAtTime(hi, t + Math.max(0.03, hold) + 0.3);
  } catch (e) { p.value = hi; }
}
function fadeStop(v, f, at) {
  if (!v) return;
  const t = Math.max(at || 0, now()), p = v.gain.gain;
  try { p.cancelScheduledValues(t); p.setValueAtTime(p.value, t); p.linearRampToValueAtTime(0, t + f); v.src.stop(t + f + 0.05); }
  catch (e) { try { v.src.stop(); } catch (_) { /* already stopped */ } }
}

// ---- manifest and buffers ----
function slot(fn) {
  return new Promise((res, rej) => {
    queue.push(() => { busy++; Promise.resolve().then(fn).then(res, rej).then(free, free); });
    next();
  });
}
function free() { busy--; next(); }
function next() { while (busy < E.maxFetch && queue.length) queue.shift()(); }
function retry(fn) { return slot(fn).catch(() => wait(E.retryMs).then(() => slot(fn))); }
function get(path, json) {
  return root.fetch(url(path)).then(r => { if (!r.ok) throw new Error(r.status + ' ' + path); return json ? r.json() : r.arrayBuffer(); });
}
function decode(a) {
  const c = ctx;
  return new Promise((res, rej) => { const p = c.decodeAudioData(a, res, rej); if (p && p.then) p.then(res, rej); });
}
function canOgg() {
  try { const a = root.Audio ? new root.Audio() : root.document.createElement('audio'); return !!a.canPlayType('audio/ogg; codecs=opus'); }
  catch (e) { return false; }
}
function load(path) {
  if (!manP) {
    manP = retry(() => get(path, true)).then(index, e => { manP = null; oops('manifest', e); });
  }
  return manP;
}
function index(m) {
  byId = {}; byTrig = {};
  (m.sounds || []).forEach(s => { byId[s.id] = s; list(s.triggers).forEach(t => { (byTrig[t] = byTrig[t] || []).push(s.id); }); });
  fmt = Math.max(0, list(m.formats).indexOf(canOgg() ? 'ogg' : 'm4a')); // decided once per session
  man = m;
  for (const sc in scopes) preload(sc);
  const R = root.CoopAudioEvents;
  if (R && R.setManifest) R.setManifest(m);
  return m;
}
// Fetch and decode every variant of an id (at most 4 fetches at once, one retry after 400 ms).
// A failure marks the id for the session: it plays its synth fallback from then on.
function want(id) {
  const s = byId[id];
  if (!s || !s.present || !ctx || failed[id] || cache[id] || loading[id]) return;
  const ld = loading, g = gen;
  ld[id] = 1;
  Promise.all((s.variantFiles || [s.files]).map(f => retry(() => get(f[fmt] || f[0]).then(decode)))).then(bufs => {
    delete ld[id];
    if (g !== gen) return;
    let bytes = 0;
    bufs.forEach(b => { bytes += b.length * b.numberOfChannels * 4; });
    cache[id] = { b: bufs, bytes, big: s.bus === 'music' || s.bus === 'ambience', used: ++used };
    evict(); arrived(id);
  }, e => { delete ld[id]; if (g === gen) { failed[id] = 1; oops('load ' + id, e); } });
}
// A scope's ids. boss:<si> is that boss's own sounds, boss:shared, and its family's sounds with
// only the take this boss uses (music:boss_p1:<si> / music:boss_p2:<si>).
function scopeIds(sc) {
  if (!man) return [];
  const m = /^boss:(\d+)$/.exec(sc), p1 = m && first('music:boss_p1:' + m[1]), fam = p1 && byId[p1].family;
  return man.sounds.filter(s => {
    const l = list(s.scope);
    if (l.indexOf(sc) >= 0 || (m && l.indexOf('boss:shared') >= 0)) return true;
    if (!fam || l.indexOf('boss:' + fam) < 0) return false;
    return s.bus !== 'music' || list(s.triggers).some(t => t === 'music:boss_p1:' + m[1] || t === 'music:boss_p2:' + m[1]);
  }).map(s => s.id);
}
function activeIds() { const k = {}; for (const sc in scopes) scopeIds(sc).forEach(id => { k[id] = 1; }); return k; }
function preload(sc) { scopes[sc] = 1; scopeIds(sc).forEach(want); }
// Small buffers leave with their scope; music and ambience stay until the LRU budget needs room.
function unload(sc) {
  if (!scopes[sc]) return;
  delete scopes[sc];
  const keep = activeIds();
  for (const id in cache) if (!keep[id] && !cache[id].big) delete cache[id];
  evict();
}
function evict() {
  const keep = activeIds(), live = {};
  [D.cur, D.old].forEach(v => { if (v) live[v.id] = 1; });
  for (const k in loops) live[loops[k].id] = 1;
  let total = 0;
  for (const id in cache) if (cache[id].big) total += cache[id].bytes;
  const out = Object.keys(cache).filter(id => cache[id].big && !keep[id] && !live[id]).sort((a, b) => cache[a].used - cache[b].used);
  while (total > E.budget && out.length) { const id = out.shift(); total -= cache[id].bytes; delete cache[id]; }
}
function arrived(id) {
  for (const k in loops) if (loops[k].id === id && !loops[k].v) begin(k);
  if (id === D.want && !(D.cur && D.cur.id === id)) track(id, Object.assign({}, D.wo, { at: 0, outAt: null, fade: Math.max(1, D.wo.fade || 0) }));
}

// ---- voices ----
const group = s => (s.bus === 'ui' ? 'ui' : s.group || s.bus);
function out(s) {
  if (s.bus === 'music') return s.group === 'stinger' ? B.music : B.hs;
  if (s.bus === 'ambience') return ambG;
  return s.bus === 'ui' ? B.ui : B[s.group] || B.sfx;
}
function pan(x, cx) {
  if (typeof x !== 'number') return null;
  if (typeof cx === 'number') camX = cx;
  return camX === null ? null : clamp((x - camX) / 640 * 2 - 1, -1, 1) * 0.6;
}
function source(s, buf, o) {
  const src = ctx.createBufferSource(), g = ctx.createGain(), t = Math.max(o.when || 0, now()), r = o.rate || 1;
  let tail = g;
  src.buffer = buf; src.loop = !!s.loop; src.playbackRate.value = r; g.gain.value = o.gain;
  if (s.loop && loopLen(s, buf) < buf.duration - 0.005) { src.loopStart = 0; src.loopEnd = loopLen(s, buf); }
  src.connect(g);
  if (o.pan != null && ctx.createStereoPanner) { tail = ctx.createStereoPanner(); tail.pan.value = o.pan; g.connect(tail); }
  tail.connect(o.to || out(s));
  src.start(t, o.offset || 0);
  const v = { id: s.id, g: group(s), t, src, gain: g, end: s.loop ? Infinity : t + buf.duration / r };
  src.onended = () => { voices = voices.filter(x => x !== v); };
  return v;
}
function kill(v) {
  voices = voices.filter(x => x !== v);
  if (v.src) fadeStop(v, 0.015);
}
// Room for one more voice: steal the oldest of the same id at its cap; when the group is full,
// the oldest of the same id, else the oldest of lower priority; else drop (false).
function room(s, g, pri, t) {
  voices = voices.filter(v => v.end > t);
  const same = voices.filter(v => v.id === s.id);
  if (same.length >= (s.maxInstances || PER[g] || 4)) { kill(same[0]); return true; }
  const mine = voices.filter(v => v.g === g);
  if (mine.length < (CAP[g] || 8)) return true;
  const victim = same[0] || mine.filter(v => v.pri < pri)[0];
  if (victim) kill(victim);
  return !!victim;
}
// Variants go round in a shuffled order, never the same one twice in a row.
function pick(id, bufs) {
  const b = bags[id] || (bags[id] = { q: [], last: -1 });
  if (!b.q.length) {
    for (let i = 0; i < bufs.length; i++) if (bufs[i]) b.q.push(i);
    for (let i = b.q.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)), x = b.q[i]; b.q[i] = b.q[j]; b.q[j] = x; }
    if (b.q.length > 1 && b.q[0] === b.last) b.q.push(b.q.shift());
  }
  return (b.last = b.q.shift());
}
// A legacy synth key through audio.js; one per key per 30 ms.
function synth(fb, bus, t) {
  if (!fb || t - last['fb:' + fb] < 0.03) return;
  last['fb:' + fb] = t;
  B.synth(fb, bus);
}
// Play a manifest id: {x, camX} pan it, {rate, db} shape it. True when the id is known (played,
// merged into a twin from the last 30 ms, dropped by its caps, or played as its synth fallback).
function play(id, o) {
  const s = byId[id];
  if (!s || !ctx) return false;
  o = o || {};
  const t = now(), g = group(s), pri = s.priority == null ? PRI[g] || 50 : s.priority;
  tick(t);
  if (s.loop) return startLoop(id, id, { lease: 0.5 }); // a loop lives while it is asked for
  if (t - last[id] < (g === 'stinger' ? 2 : 0.03)) return true;
  last[id] = t;
  const c = ready(id);
  if (!c) {
    want(id);
    const fb = s.fallback;
    if (!fb || /^music:/.test(fb) || t - last['fb:' + fb] < 0.03 || !room(s, g, pri, t)) return true;
    synth(fb, s.bus === 'sfx' ? g : s.bus, t);
    voices.push({ id, g, pri, t, end: t + 0.3 }); // synth voices count against the same caps
    return true;
  }
  if (!room(s, g, pri, t)) return true;
  c.used = ++used;
  const steady = s.bus === 'music' || s.bus === 'ambience';
  const jit = steady ? 0 : s.pitchJitter == null ? 0.03 : s.pitchJitter;
  const v = source(s, c.b[pick(id, c.b)], {
    rate: (o.rate || 1) * (1 + (Math.random() * 2 - 1) * jit),
    gain: dB((s.gainDb || 0) + (o.db || 0) + (steady ? 0 : (Math.random() * 2 - 1) * 1.5)),
    pan: s.bus === 'sfx' ? pan(o.x, o.camX) : null, when: o.when,
  });
  v.pri = pri; voices.push(v);
  return true;
}

// ---- loops (ambience beds, heartbeat, fire lanes) ----
function startLoop(key, id, o) {
  o = o || {};
  const L = loops[key], t = now();
  if (L && L.id === id) {
    if (o.lease) L.lease = L.lease && t + o.lease;
    if (o.rate && L.v && L.v.src.playbackRate.value !== o.rate) L.v.src.playbackRate.value = o.rate;
    return true;
  }
  stopLoop(key, o.fade);
  if (!byId[id] || !ctx) return false;
  loops[key] = { id, o, lease: o.lease ? t + o.lease : 0 };
  if (ready(id)) begin(key); else want(id);
  return true;
}
function begin(key) {
  const L = loops[key], s = byId[L.id], c = ready(L.id), f = L.o.fade || 0;
  if (!c) return;
  c.used = ++used;
  L.v = source(s, c.b[0], { rate: L.o.rate || 1, gain: f ? 0 : dB(s.gainDb || 0) });
  if (f) ramp(L.v.gain.gain, dB(s.gainDb || 0), f);
}
function stopLoop(key, fade) {
  const L = loops[key];
  if (!L) return;
  delete loops[key];
  fadeStop(L.v, fade || 0.05);
}
function tick(t) { for (const k in loops) if (loops[k].lease && loops[k].lease < t) stopLoop(k, 0.2); }

// ---- ducking: music duck gain = director hold (pause, boss intro) x timed ducks ----
// duck(-4, 250): down in 30 ms, held 250 ms, back over 300 ms. The deepest active duck wins.
function duck(db, ms) {
  if (!B) return;
  const t = now(), end = t + 0.03 + (ms == null ? 250 : ms) / 1000;
  dk.lvl = t < dk.end ? Math.min(dk.lvl, dB(db)) : dB(db);
  dk.end = Math.max(t < dk.end ? dk.end : 0, end);
  dip(B.duck.gain, dk.base * dk.lvl, dk.base, t, dk.end - t);
}
function hold(db, s) {
  const t = now();
  dk.base = dB(db);
  if (t < dk.end) dip(B.duck.gain, dk.base * dk.lvl, dk.base, t, dk.end - t);
  else ramp(B.duck.gain, dk.base, s);
}

// ---- music director (SOUND_ARCHITECTURE §4.7) ----
// Two music voices, D.cur and the fading D.old. A state with no decoded file plays the legacy
// synth loop of its manifest fallback, and crossfades to the file when it arrives.
const bpm = s => (s && s.tempo && s.tempo.bpm > 0 ? s.tempo.bpm : 0);
function barLen(s) { return bpm(s) ? 60 / bpm(s) * (s.tempo.beatsPerBar || 4) : 0; }
// Loop length: the measured tempo.loopSeconds when the manifest has it, else the buffer's length.
function loopLen(s, buf) { const l = s && s.tempo && s.tempo.loopSeconds; return l > 0 && l <= buf.duration ? l : buf.duration; }
function track(id, o) {
  const t = now(), cur = D.cur, s = id && byId[id], c = s && ready(id);
  D.want = id; D.wo = o;
  if (cur && cur.id === id) { setRate(cur, o.rate || 1, t); return; }
  if (s && !c) { want(id); if (o.keep && cur) return; } // keep the playing take until this one is in
  const at = Math.max(o.at || 0, t), outAt = o.outAt == null ? at : o.outAt;
  if (!c) {
    fadeStop(cur, o.outFade || o.fade || 0.6, outAt); D.cur = null;
    const fb = o.quiet ? '' : s ? s.fallback : o.fb;
    B.synthMusic(fb ? String(fb).replace('music:', '') : '', D.si);
    return;
  }
  B.synthMusic('', 0);
  const buf = c.b[0], r = o.rate || 1, f = o.fade || 0.05, lvl = dB((s.gainDb || 0) + (o.db || 0));
  let when = at, off = 0;
  if (o.same && cur) { // the next take at the same place, on the next bar of the playing one
    const cs = byId[cur.id], bar = barLen(cs) / cur.rate;
    if (bar > 0) when = cur.t0 + Math.ceil((at - cur.t0) / bar - 1e-6) * bar;
    // beats into the playing loop, carried into the new loop (loops may differ in length)
    const pos = (when - cur.t0) * cur.rate % loopLen(cs, cur.buf);
    off = (bpm(cs) && bpm(s) ? pos * bpm(cs) / bpm(s) : pos) % loopLen(s, buf);
  }
  c.used = ++used;
  const v = source(s, buf, { rate: r, gain: 0, offset: off, when, to: B.hs });
  Object.assign(v, { t0: when - off / r, rate: r, buf });
  try { v.gain.gain.setValueAtTime(0, when); v.gain.gain.linearRampToValueAtTime(lvl, when + f); } catch (e) { v.gain.gain.value = lvl; }
  if (D.old) fadeStop(D.old, 0.03); // a third track replaces the fading one
  fadeStop(cur, o.outFade || f, o.same ? when : outAt);
  D.old = cur; D.cur = v;
}
function setRate(v, r, t) {
  if (v.rate === r) return;
  const pos = (t - v.t0) * v.rate;
  v.src.playbackRate.value = r; v.t0 = t - pos / r; v.rate = r;
}
// Stinger on the music bus, ducking the track -8 dB for its length. Takes an id or a router
// result ({id} or {id: null, fallback}); returns its length in seconds (0 for synth or none).
function sting(r) {
  const id = r && typeof r === 'object' ? r.id : r;
  if (D.fresh || !r) return 0;
  if (!id) { synth(r.fallback, 'music', now()); return 0; }
  const c = ready(id);
  play(id);
  if (!c) return 0;
  const len = c.b[0].duration;
  duck(-8, len * 1000);
  return len;
}
function amb(id, fade, rate) { D.amb = id; if (id) startLoop('amb', id, { fade, rate }); else stopLoop('amb', fade); }
function runScopes(si) {
  for (const sc in scopes) {
    const m = /^(?:level|boss):(\d+)$/.exec(sc);
    if (m && (si < 0 || (+m[1] !== si && +m[1] !== si + 1))) unload(sc);
  }
  if (si < 0) unload('finale');
  else { preload('level:' + si); preload('boss:' + si); }
}
// The track for a state: the router's pick (direct().music) when it gives one, else the manifest
// trigger. A router pick with no id carries the synth loop key for it.
function pickTrack(d, trig) {
  if (!('music' in d)) return [first(trig)];
  return d.music ? [d.music.id, d.music.fallback] : [null];
}
// `len` is the length of the stinger the router already asked for (null: choose one here).
function enter(st, prev, si, d, t, len) {
  const m = d.mods || {}, fromBoss = /^boss_p/.test(prev), own = !('ambience' in d);
  const S = key => (len === null ? sting(first('music:stinger:' + key)) : len);
  const go = (trig, o) => { const k = pickTrack(d, trig); o.fb = k[1]; track(k[0], o); };
  log('music ' + prev + ' -> ' + st + ' (stage ' + si + (d.family ? ', ' + d.family + ' ' + (d.take || '') : '') + ')');
  D.state = st; D.si = si;
  if (st === 'menu' || st === 'silent') runScopes(-1);
  else if (/^(stage|boss_|clear)/.test(st)) runScopes(si);
  switch (st) {
    case 'menu':
      preload('menu');
      go('music:menu', { fade: 1.5 });
      if (own) amb(first('music:ambience:menu'), 1.5);
      break;
    case 'stage': {
      unload('menu');
      const at = t + (prev === 'stage' ? 0 : Math.min(3, S('stage_start')));
      go('music:stage:' + si, { fade: prev === 'stage' ? 1.5 : 1, at, outAt: t, rate: m.wrong ? 0.97 : 1 });
      if (own) amb(first('music:ambience:' + si), 2, m.wrong ? 0.94 : 1);
      break;
    }
    case 'boss_intro': // the -18 dB dip is a hold (see mods); start streaming what comes next
      if (first('music:stage:' + (si + 1))) { preload('level:' + (si + 1)); preload('boss:' + (si + 1)); } else preload('finale');
      if (prev !== 'stage') go('music:stage:' + si, { fade: 1, rate: m.wrong ? 0.97 : 1 });
      break;
    case 'boss_p1':
      go('music:boss_p1:' + si, { fade: 0.1 });
      break;
    case 'boss_p2': {
      const riser = ready(first('ev:transform:boss')), lead = prev === 'boss_p1' ? (riser ? riser.b[0].duration : 2.5) : 0;
      if (lead) duck(-4, lead * 1000);
      go('music:boss_p2:' + si, { fade: 0.4, same: 1, keep: 1, at: t + lead });
      break;
    }
    case 'clear':
      D.stung = D.fresh || len !== null; D.stingAt = t + (fromBoss ? 2.5 : 0);
      if (fromBoss) { duck(-24, 190); dip(ambG.gain, dB(D.lv.a - 24), dB(D.lv.a), t, 0.22); } // final blow: 220 ms near-silence
      track(null, { fade: 1.2, at: t + (fromBoss ? 0.22 : 0) }); // then the music fades over 1.2 s
      break;
    case 'victory':
      preload('finale');
      go('music:finale', { at: t + S('victory'), fade: 1, outAt: t, outFade: 0.6, db: -6, quiet: 1 });
      break;
    case 'finale':
      preload('finale');
      go('music:finale', { fade: 1.5, db: -6, quiet: 1 });
      break;
    case 'defeat':
      track(null, { fade: 0.6 });
      S('gameover');
      break;
    default: // silent
      track(null, { fade: 0.6 });
      amb(null, 0.6);
  }
}
function mods(m, st, d) {
  const run = /^(stage|boss_|clear)/.test(st), L = D.lv;
  const low = run && !!m.lowHealth, pause = !!m.pause, enr = !!m.enrage && /^boss_p/.test(st);
  const wrong = !!m.wrong && (st === 'stage' || st === 'boss_intro');
  const h = (st === 'boss_intro' ? -18 : 0) + (pause ? -8 : 0), a = (pause ? -6 : 0) + (st === 'defeat' ? -6 : 0);
  const lp = Math.min(low ? 1200 : 20000, pause ? 800 : 20000, wrong ? 2400 : 20000);
  if (L.h !== h) { L.h = h; hold(h, 0.3); }
  if (L.a !== a) { L.a = a; ramp(ambG.gain, dB(a), 0.3); }
  if (L.lp !== lp) { L.lp = lp; ramp(B.lp.frequency, lp, 0.4); }
  if (L.enr !== enr) { L.enr = enr; ramp(B.hs.gain, enr ? 4 : 0, 0.4); if (enr) play(first('music:enrage') || 'sfx_boss_enrage'); }
  if ('ambience' in d) { const id = d.ambience && d.ambience.id; if (id !== D.amb) amb(id, 2, wrong ? 0.94 : 1); }
  if (Array.isArray(d.loops)) { // the router names the loops that should run now (heartbeat, fire lanes)
    const on = {};
    d.loops.forEach(r => { if (r && r.id) { on['dl:' + r.key] = 1; startLoop('dl:' + r.key, r.id, { fade: 0.3 }); } });
    for (const k in loops) if (k.slice(0, 3) === 'dl:' && !on[k]) stopLoop(k, 0.4);
  } else if (L.low !== low) {
    L.low = low;
    const hb = first('derive:low_health') || 'sfx_heartbeat_loop';
    if (low) startLoop('hb', hb, { fade: 0.3 }); else stopLoop('hb', 0.4);
  }
}
// d = CoopAudioEvents.direct(view, previous d): {state, stage, family, take, mods, and optionally
// music, ambience, stinger, loops (router picks) and cleared}. t defaults to the audio clock.
function update(d, t) {
  if (!ctx || !man || !d || B.muted()) return; // paused while muted; resumes from the current state
  t = t == null ? now() : t;
  tick(t);
  const st = d.state || 'silent', si = d.stage | 0;
  const len = 'stinger' in d ? sting(d.stinger) : null; // first, so a theme can wait for it
  if (st !== D.state || (si !== D.si && /^(stage|boss_|clear)/.test(st))) enter(st, D.state, si, d, t, len);
  if (st === 'clear' && !D.stung && (d.cleared || (d.cleared === undefined && t >= D.stingAt))) {
    D.stung = true; sting(first('music:stinger:stage_clear'));
  }
  mods(d.mods || {}, st, d);
  D.fresh = false;
}
function reset() {
  Object.assign(D, { state: 'silent', si: -1, cur: null, old: null, want: null, wo: {}, amb: null, fresh: true, stung: true, stingAt: 0, lv: { a: 0 } });
  dk.base = 1; dk.lvl = 1; dk.end = 0;
}

// ---- engine setup and the router glue used by audio.js ----
// A new context (first gesture, or after audio.js recreated a closed one) drops every buffer:
// they only play on the context that decoded them. Active scopes are fetched again.
function init(c, buses) {
  ctx = c; B = buses; gen++;
  cache = {}; loading = {}; queue = []; voices = []; loops = {}; last = {}; camX = null;
  B.duck = ctx.createGain(); B.duck.connect(B.music);
  B.lp = ctx.createBiquadFilter(); B.lp.type = 'lowpass'; B.lp.frequency.value = 20000; B.lp.connect(B.duck);
  B.hs = ctx.createBiquadFilter(); B.hs.type = 'highshelf'; B.hs.frequency.value = 3000; B.hs.gain.value = 0; B.hs.connect(B.lp);
  ['player', 'enemy', 'boss', 'world'].forEach(k => { B[k] = ctx.createGain(); B[k].connect(B.sfx); });
  ambG = ctx.createGain(); ambG.connect(B.ambience);
  reset();
  for (const sc in scopes) preload(sc);
}
let told = null, mine = null;
function router() {
  const R = root.CoopAudioEvents || {};
  if (man && R.init && told !== R) { told = R; R.init(man); } // the router builds its table from the manifest
  return R;
}
// True when the router's list was handled: played, or silent on purpose (empty, or muted).
function played(ids, snap) {
  if (!Array.isArray(ids)) return false;
  if (!ids.length || B.muted()) return true;
  let hit = false;
  ids.forEach(o => {
    if (o && o.id ? play(o.id, { x: o.x, camX: snap && snap.camX }) : o && o.fallback) hit = true;
    if (o && !o.id && o.fallback) synth(o.fallback, snap ? 'sfx' : 'ui', now()); // the router's legacy key
  });
  return hit;
}
function event(name, snap) { const R = router(); return !!R.route && played(R.route(name, snap, snap === sCur ? sPrev : sCur), snap); }
function snapshot(snap, opts) {
  if (!snap || snap === sCur) return;
  const prev = sCur, R = router();
  sPrev = sCur; sCur = snap;
  if (R.derive) played(R.derive(prev, snap, Object.assign({ events: true, mine }, opts)), snap);
}
function ui(name) { const R = router(); return !!R.ui && played(R.ui(name), null); }
function scene(view) {
  const R = router();
  if (!R.direct) return false;
  if (Array.isArray(view.mine)) mine = view.mine;
  dPrev = R.direct(view, dPrev);
  update(dPrev);
  return true;
}

const E = root.CoopAudioEngine = {
  init, load, preload, unload, play, startLoop, stopLoop, duck, event, snapshot, ui, scene,
  director: { update, get state() { return D.state; }, get debug() { return D; } },
  ready: () => !!man && !!ctx,
  ids: trig => (byTrig[trig] || []).slice(),
  get manifest() { return man; },
  maxFetch: 4, retryMs: 400, budget: 96 * 1048576, log: false,
  // test and debug views
  _: { B: () => B, voices: () => voices, cache: () => cache, failed: () => failed, scopes: () => scopes, loops: () => loops, scopeIds, dk },
};
reset();
})(typeof window !== 'undefined' ? window : globalThis);
