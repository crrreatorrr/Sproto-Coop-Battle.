// Sound engine (window.CoopAudioEngine), loaded lazily by audio.js after the first gesture: scoped
// decoding, voices (caps, stealing, variants, jitter, pan), ducks and the music director. Anything
// not decoded plays its manifest `fallback` synth key through audio.js. Never authoritative.
(function (root) {
'use strict';
const CAP = { boss: 6, player: 12, enemy: 12, world: 8, ui: 4, stinger: 3 }; // voices per group (sub-caps of maxVoices)
const PER = { boss: 2, player: 4, enemy: 3, world: 3, ui: 2, stinger: 1 };   // default per id
const PRI = { boss: 90, player: 70, enemy: 50, world: 40, ui: 20, stinger: 95 };
// Mixer and director values (AUDIO_SPEC §9; SOUND_ARCHITECTURE §4.4-4.8). Seconds unless _MS / _DB / _HZ.
const K = {
  DUCK_ATTACK: 0.03, DUCK_RELEASE: 0.3, HOLD_ATTACK: 0.3,
  STINGER_DB: -8, STINGER_ATTACK: 0.05, STINGER_RELEASE: 0.5,
  FINAL_DB: -30, FINAL_NPC_DB: -12, FINAL_ATTACK: 0.01, FINAL_MS: 220, FINAL_RELEASE: 0.3,
  INTRO_DB: -18, PAUSE_DB: -8, AMB_PAUSE_DB: -10, AMB_DEFEAT_DB: -6, RISER_DB: -4,
  HEAVY_DB: -4, HEAVY_MS: 250, VOICE_DB: -6, FINALE_DB: -6, HEARTBEAT_DB: -8, ENRAGE_DB: 4,
  STEAL_FADE: 0.015, STOP_PAD: 0.05, MIN_GAP_MS: 25, STING_GAP_MS: 2000, LEASE: 0.5,
  PITCH_JITTER: 0.03, GAIN_JITTER_DB: 1.5, POOL_MAX: 48,
  Q_AHEAD: 0.1, Q_MAX: 2.5, XFADE: 1.5, P2_FADE: 0.4, RISER_LEAD: 2.5, CLEAR_FADE: 1.2, DEFEAT_FADE: 0.6, MENU_FADE: 1.5,
  LOW_HZ: 1200, PAUSE_HZ: 900, WRONG_HZ: 2400, WRONG_AMB_HZ: 1800, OPEN_HZ: 20000, FILTER_S: 0.4,
};
// Heavy impacts duck the music: the router's `heavy` flag, the manifest `duck` field, or these ids.
const HEAVY = /^sfx_(?:boss_(?:wall_hit|bomb_land)|boss\d\d_(?:signature|special)|bar_mug_land|power_activate|player_down)$/;
const RUN = /^(?:stage|boss_|clear)/;
const dB = d => Math.pow(10, d / 20);
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const list = v => (v == null ? [] : Array.isArray(v) ? v : [v]);
const fbk = f => (typeof f === 'string' ? f.replace(/^(?:synth|legacy):/, '') : f); // "synth:<key>" | "legacy:<key>" | key
const LOG = /[?&]audiolog=1\b/.test((root.location && root.location.search) || '');
const errs = {}, told1 = {};
function oops(kind, e) { if (!errs[kind] && root.console) { errs[kind] = 1; root.console.warn('[audio] ' + kind, e); } }
const logging = () => LOG || E.log;
// ?audiolog=1 (or CoopAudioEngine.log): window.__audioLog gets {t, from, to, reason}; console too.
function note(from, to, reason) {
  if (!logging()) return;
  const L = root.__audioLog || (root.__audioLog = []);
  L.push({ t: Math.round(now() * 1000) / 1000, from, to, reason });
  if (L.length > 500) L.shift();
  if (root.console) root.console.log('[audio] ' + reason + ': ' + from + ' -> ' + to);
}
function missing(id, why) { if (logging() && !told1[id]) { told1[id] = 1; note(id, 'fallback', why); } }

let ctx = null, B = null, gen = 0, ambG = null, MD = null, AD = null, ND = null;
let man = null, manP = null, byId = {}, byTrig = {}, fmt = 0, heavy = {}, blowIds = {};
let cache = {}, loading = {}, failed = {}, gone = {}, queue = [], busy = 0, used = 0;
let voices = [], pool = [], last = {}, bags = {}, loops = {}, scopes = {}, camX = null, vA = null;
let sPrev = null, sCur = null, dPrev = null;
const D = {}, NOMODS = {}, LEASE_O = { lease: K.LEASE }, DL_O = { fade: 0.3 }, HB_O = { fade: 0.3, abs: K.HEARTBEAT_DB };
const DLK = {}, DOPT = { events: true, mine: null }, PO = { x: 0, camX: 0, heavy: false };
const now = () => (ctx ? ctx.currentTime : 0);
const rnd = () => E.rng();
const first = trig => (byTrig[trig] || [])[0];
const url = p => (root.AssetLoader && root.AssetLoader.resolve ? root.AssetLoader.resolve(p) : p);
const wait = ms => new Promise(r => setTimeout(r, ms));
const ready = id => cache[id] || null;
const dlk = k => DLK[k] || (DLK[k] = 'dl:' + k);

// ---- automation: anchored (cancel, set the current value) then ramped: no jumps, no zipper ----
function ramp(p, v, s, exp) {
  const t = now();
  try { p.cancelScheduledValues(t); p.setValueAtTime(p.value, t); p[exp ? 'exponentialRampToValueAtTime' : 'linearRampToValueAtTime'](v, t + (s || 0.005)); }
  catch (e) { p.value = v; }
}
// a -> b over f from t along a quarter sine / cosine (equal power), in 8 linear steps.
function eqRamp(p, a, b, t, f) {
  for (let i = 1; i <= 8; i++) { const x = i / 8 * Math.PI / 2; p.linearRampToValueAtTime(a * Math.cos(x) + b * Math.sin(x), t + f * i / 8); }
}
// Fade a voice to 0 over f from `at` (default now), then stop it; onended frees its nodes.
function fadeStop(v, f, at, eq) {
  if (!v || !v.src) return;
  const n = now(), t = Math.max(at || 0, n), p = v.gain.gain, from = t > n + 1e-3 ? v.lvl : p.value;
  try { p.cancelScheduledValues(t); p.setValueAtTime(from, t); if (eq) eqRamp(p, from, 0, t, f); else p.linearRampToValueAtTime(0, t + f); }
  catch (e) { p.value = 0; }
  try { v.src.stop(t + f + K.STOP_PAD); } catch (e) { /* already stopped */ }
  v.end = Math.min(v.end, t + f);
}

// ---- ducks (music, ambience, enemy + world sfx): keyed holds and timed dips. The deepest wins;
// when it ends the gain releases (its own release) to the next deepest. Scheduled at once ----
const ducker = p => ({ p, on: [], rel: K.DUCK_RELEASE });
function deepest(on, at) {
  let x = null;
  for (let i = 0; i < on.length; i++) if (on[i].end > at && (!x || on[i].db < x.db)) x = on[i];
  return x;
}
function dapply(d, t) {
  const on = d.on, p = d.p;
  let n = 0;
  for (let i = 0; i < on.length; i++) if (on[i].end > t) on[n++] = on[i];
  on.length = n;
  let lv = p.value, at = t, x = deepest(on, t), g = x ? dB(x.db) : 1;
  try {
    p.cancelScheduledValues(t); p.setValueAtTime(lv, t);
    if (Math.abs(g - lv) > 1e-6) { at = t + (g < lv ? x.att : d.rel); p.linearRampToValueAtTime(g, at); lv = g; }
    for (let from = t; ;) { // dips end one by one: release to the next deepest
      let e = Infinity;
      for (let i = 0; i < n; i++) if (on[i].end > from && on[i].end < e) e = on[i].end;
      if (e === Infinity) break;
      const was = deepest(on, from);
      from = e; x = deepest(on, e); g = x ? dB(x.db) : 1;
      if (Math.abs(g - lv) < 1e-6) continue;
      const s = Math.max(e, at);
      p.setValueAtTime(lv, s); at = s + (was ? was.rel : K.DUCK_RELEASE); p.linearRampToValueAtTime(g, at); lv = g;
    }
  } catch (e) { p.value = g; }
}
// Set (db < 0) or clear (db >= 0) the duck `k`; a dip lasts ms, a hold (ms = null) until cleared.
function dset(d, k, db, ms, att, rel) {
  if (!d) return;
  const on = d.on, t = now();
  for (let i = on.length - 1; i >= 0; i--) if (on[i].k === k) { d.rel = on[i].rel; on.splice(i, 1); }
  if (db < 0) on.push({ k, db, end: ms == null ? Infinity : t + ms / 1000, att: att || K.DUCK_ATTACK, rel: rel || K.DUCK_RELEASE });
  dapply(d, t);
}
// duck(db, ms, key): a keyed music dip, 30 ms attack, 300 ms release after ms (default 'impact').
function duck(db, ms, key) { dset(MD, key || 'impact', db, ms == null ? K.HEAVY_MS : ms); }
// The final blow: 220 ms near-silence on music and ambience, -12 dB on enemy + world sfx. Once
// per blow (the director's clear and the router's explode both ask); returns when the hold ends.
function blow(t) {
  if (t - D.blowAt < 1) return D.blowAt + K.FINAL_MS / 1000;
  D.blowAt = t;
  note('play', 'near-silence', 'final blow');
  dset(MD, 'final', K.FINAL_DB, K.FINAL_MS, K.FINAL_ATTACK, K.FINAL_RELEASE);
  dset(AD, 'final', K.FINAL_DB, K.FINAL_MS, K.FINAL_ATTACK, K.FINAL_RELEASE);
  dset(ND, 'final', K.FINAL_NPC_DB, K.FINAL_MS, K.FINAL_ATTACK, K.FINAL_RELEASE);
  return t + K.FINAL_MS / 1000;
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
// The manifest `duck` field: "impact" | "voice" | {db, holdMs}; absent: the HEAVY ids.
function duckOf(s) {
  const d = s.duck;
  if (d === 'impact' || (d == null && HEAVY.test(s.id))) return { k: 'impact', db: K.HEAVY_DB, ms: K.HEAVY_MS };
  if (d === 'voice') return { k: 'voice', db: K.VOICE_DB, ms: 0 }; // held for the line's length
  return d && typeof d === 'object' && d.db < 0 ? { k: 'impact', db: d.db, ms: d.holdMs == null ? K.HEAVY_MS : d.holdMs } : null;
}
function index(m) {
  byId = {}; byTrig = {}; heavy = {}; blowIds = {};
  (m.sounds || []).forEach(s => {
    byId[s.id] = s;
    list(s.triggers).forEach(t => { (byTrig[t] = byTrig[t] || []).push(s.id); if (t === 'ev:bossdown:boss') blowIds[s.id] = 1; });
    const h = duckOf(s);
    if (h) heavy[s.id] = h;
  });
  fmt = Math.max(0, list(m.formats).indexOf(canOgg() ? 'ogg' : 'm4a')); // decided once per session
  man = m;
  for (const sc in scopes) preload(sc);
  return m;
}
// Fetch and decode every variant (4 fetches at once, one retry); a failure is for the session.
function want(id, force) {
  const s = byId[id];
  if (force) delete gone[id];
  if (!s || !s.present || !ctx || failed[id] || cache[id] || loading[id] || gone[id]) return;
  const ld = loading, g = gen;
  ld[id] = 1;
  Promise.all((s.variantFiles || [s.files]).map(f => retry(() => get(f[fmt] || f[0]).then(decode)))).then(bufs => {
    delete ld[id];
    if (g !== gen) return;
    let bytes = 0;
    bufs.forEach(b => { bytes += b.length * b.numberOfChannels * 4; });
    cache[id] = { b: bufs, bytes, big: s.bus === 'music' || s.bus === 'ambience', used: ++used };
    evict(); arrived(id);
  }, e => { delete ld[id]; if (g === gen) { failed[id] = 1; oops('load', id + ': ' + e); } });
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
function preload(sc) { scopes[sc] = 1; scopeIds(sc).forEach(id => want(id)); }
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
  let total = 0; // every decoded byte counts; only music and ambience outside the scopes can go
  for (const id in cache) total += cache[id].bytes;
  const out = Object.keys(cache).filter(id => cache[id].big && !keep[id] && !live[id]).sort((a, b) => cache[a].used - cache[b].used);
  while (total > E.budget && out.length) { const id = out.shift(); total -= cache[id].bytes; delete cache[id]; }
}
// A track that has fully handed over (the stage theme under boss p1, p1 under p2) leaves the
// cache once its fade is done, even though its scope is still active: a boss fight would
// otherwise hold ~120 MiB decoded. Scope preloads skip it; it streams back if a track asks for it.
function shed(id, at) { if (id) D.shed.push({ id, at }); }
function sheds(t) {
  const q = D.shed;
  for (let i = q.length - 1; i >= 0; i--) {
    if (t < q[i].at) continue;
    const id = q[i].id;
    q.splice(i, 1);
    if (!(D.cur && D.cur.id === id) && cache[id]) { delete cache[id]; gone[id] = 1; note(id, 'released', 'memory'); }
  }
}
function arrived(id) {
  for (const k in loops) if (loops[k].id === id && !loops[k].v) begin(k);
  if (id === D.want && !(D.cur && D.cur.id === id)) track(id, Object.assign({}, D.wo, { at: 0, outAt: null, fade: Math.max(1, D.wo.fade || 0) }));
}

// ---- voices: one record per sound; the gain (+ panner) chain behind each source is pooled ----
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
const rec = (id, g, pri, t, end) => ({ id, g, pri, t, end, src: null, gain: null, c: null, lvl: 1, t0: t, rate: 1, buf: null });
function chain(panned) {
  for (let i = pool.length - 1; i >= 0; i--) {
    if (!pool[i].p === !panned) { const c = pool[i]; pool[i] = pool[pool.length - 1]; pool.length--; return c; }
  }
  return { x: ctx, g: ctx.createGain(), p: panned ? ctx.createStereoPanner() : null };
}
// Loops play the whole decoded buffer: its length is the bar grid's truth (AUDIO_SPEC §9).
function source(s, buf, o) {
  const src = ctx.createBufferSource(), c = chain(o.pan != null && !!ctx.createStereoPanner);
  const t = Math.max(o.when || 0, now()), r = o.rate || 1, to = o.to || out(s);
  src.buffer = buf; src.loop = !!s.loop; src.playbackRate.value = r; c.g.gain.value = o.gain;
  src.connect(c.g);
  if (c.p) { c.p.pan.value = o.pan; c.g.connect(c.p); c.p.connect(to); } else c.g.connect(to);
  src.start(t, o.offset || 0);
  const v = rec(s.id, group(s), 0, t, s.loop ? Infinity : t + (buf.duration - (o.offset || 0)) / r);
  v.src = src; v.gain = c.g; v.c = c; v.lvl = o.gain; v.rate = r; v.buf = buf;
  src._v = v; src.onended = ended;
  return v;
}
function ended() { const v = this._v; this._v = null; if (v) release(v); }
// A finished or stopped voice: off the list, every node disconnected, its chain back in the pool.
function release(v) {
  drop(v);
  const c = v.c, src = v.src;
  v.c = null; v.src = null; v.gain = null;
  if (!c) return;
  try { src.disconnect(); c.g.disconnect(); if (c.p) c.p.disconnect(); c.g.gain.cancelScheduledValues(0); } catch (e) { return; }
  if (c.x === ctx && pool.length < K.POOL_MAX) pool.push(c);
}
function drop(v) {
  const i = voices.indexOf(v);
  if (i < 0) return;
  for (let j = i; j < voices.length - 1; j++) voices[j] = voices[j + 1];
  voices.length--;
}
// A stolen voice fades over 15 ms (no click) and frees its nodes when it stops.
function kill(v) { drop(v); fadeStop(v, K.STEAL_FADE); }
// Can one more voice play? Picks the victim vA without stopping it: at the id's cap the oldest of
// the id; in a full group the oldest of the id, else the oldest lower priority; at maxVoices the
// oldest of the lowest priority not above the newcomer. False: drop, stop nothing. commit() stops
// vA once the new sound has started.
function admit(s, g, pri, t) {
  let n = 0, same = 0, old = null, mine = 0, low = null, glob = null;
  for (let i = 0; i < voices.length; i++) if (voices[i].end > t) voices[n++] = voices[i];
  voices.length = n; // finished voices stop counting; their nodes go back when onended fires
  for (let i = 0; i < n; i++) {
    const v = voices[i];
    if (v.id === s.id) { same++; if (!old) old = v; }
    if (v.g === g) { mine++; if (!low && v.pri < pri) low = v; }
    if (!glob || v.pri < glob.pri) glob = v;
  }
  vA = null;
  if (same >= (s.maxInstances || PER[g] || 4)) vA = old;
  else if (mine >= (CAP[g] || 8)) { vA = old || low; if (!vA) return false; }
  else if (n >= E.maxVoices) { if (!glob || glob.pri > pri) return false; vA = glob; }
  return true;
}
function commit() { if (vA) { const v = vA; vA = null; kill(v); } }
// Variants go round in a shuffled order, never the same one twice in a row.
function pick(id, bufs) {
  const b = bags[id] || (bags[id] = { q: [], last: -1 });
  if (!b.q.length) {
    for (let i = 0; i < bufs.length; i++) if (bufs[i]) b.q.push(i);
    for (let i = b.q.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)), x = b.q[i]; b.q[i] = b.q[j]; b.q[j] = x; }
    if (b.q.length > 1 && b.q[0] === b.last) b.q.push(b.q.shift());
  }
  return (b.last = b.q.shift());
}
// A legacy synth key through audio.js; one per key per repeat gap.
function synth(fb, bus, t) {
  fb = fbk(fb);
  if (!fb || t - last['fb:' + fb] < K.MIN_GAP_MS / 1000) return;
  last['fb:' + fb] = t;
  B.synth(fb, bus);
}
// Play a manifest id: {x, camX} pan it, {rate, db} shape it, {heavy} ducks the music. True when
// the id is known (played, inside its repeat gap, dropped by the caps, or played as its fallback).
function play(id, o) {
  const s = byId[id];
  if (!s || !ctx) return false;
  o = o || NOMODS;
  const t = now(), g = group(s), pri = s.priority == null ? PRI[g] || 50 : s.priority;
  tick(t);
  if (s.loop) return startLoop(id, id, LEASE_O); // a loop lives while it is asked for
  if (t - last[id] < (s.minGapMs != null ? s.minGapMs : g === 'stinger' ? K.STING_GAP_MS : K.MIN_GAP_MS) / 1000) return true;
  last[id] = t;
  const c = ready(id), h = heavy[id];
  if (!c) {
    want(id);
    const fb = fbk(s.fallback);
    missing(id, s.present ? (failed[id] ? 'failed' : 'loading') : 'not present');
    if (!fb || /^music:/.test(fb) || t - last['fb:' + fb] < K.MIN_GAP_MS / 1000 || !admit(s, g, pri, t)) return true;
    synth(fb, s.bus === 'sfx' ? g : s.bus, t);
    voices.push(rec(id, g, pri, t, t + 0.3)); // synth voices count against the same caps
    commit();
    if (h || o.heavy) duck(h ? h.db : K.HEAVY_DB, h ? h.ms || K.HEAVY_MS : K.HEAVY_MS, h ? h.k : 'impact');
    return true;
  }
  if (!admit(s, g, pri, t)) return true;
  c.used = ++used;
  const steady = s.bus === 'music' || s.bus === 'ambience';
  const jit = steady ? 0 : s.pitchJitter == null ? K.PITCH_JITTER : s.pitchJitter;
  // the final blow's explode waits for the 220 ms near-silence to end
  const when = blowIds[id] ? blow(t) : o.when;
  const v = source(s, c.b[pick(id, c.b)], {
    rate: (o.rate || 1) * (1 + (rnd() * 2 - 1) * jit),
    gain: dB((s.gainDb || 0) + (o.db || 0) + (steady ? 0 : (rnd() * 2 - 1) * K.GAIN_JITTER_DB)),
    pan: s.spatial !== false && (s.spatial || s.bus === 'sfx') ? pan(o.x, o.camX) : null, when,
  });
  v.pri = pri; voices.push(v);
  commit();
  if (h || o.heavy) duck(h ? h.db : K.HEAVY_DB, h ? h.ms || (v.end - v.t) * 1000 : K.HEAVY_MS, h ? h.k : 'impact');
  return true;
}

// ---- loops (beds, heartbeat, fire lanes): silent until the file is in, never a one-shot per frame ----
function startLoop(key, id, o) {
  o = o || NOMODS;
  const L = loops[key], t = now();
  if (L && L.id === id) {
    if (o.lease) L.lease = L.lease && t + o.lease;
    if (o.rate && L.v && L.v.src && L.v.src.playbackRate.value !== o.rate) L.v.src.playbackRate.value = o.rate;
    return true;
  }
  stopLoop(key, o.fade);
  if (!byId[id] || !ctx) return false;
  loops[key] = { id, o, lease: o.lease ? t + o.lease : 0, v: null };
  note('off', id, 'loop ' + key);
  if (ready(id)) begin(key); else { want(id); missing(id, byId[id].present ? 'loading' : 'not present'); }
  return true;
}
function begin(key) {
  // the heartbeat sits at -8 dB whatever the manifest trim (abs), so a gainDb of -8 is not doubled
  const L = loops[key], s = byId[L.id], c = ready(L.id), f = L.o.fade || 0, lvl = dB(L.o.abs != null ? L.o.abs : (s.gainDb || 0) + (L.o.db || 0));
  if (!c) return;
  c.used = ++used;
  L.v = source(s, c.b[0], { rate: L.o.rate || 1, gain: f ? 0 : lvl });
  L.v.lvl = lvl;
  if (f) ramp(L.v.gain.gain, lvl, f);
}
function stopLoop(key, fade) {
  const L = loops[key];
  if (!L) return;
  delete loops[key];
  note(L.id, 'off', 'loop ' + key);
  fadeStop(L.v, fade || 0.05);
}
function tick(t) { for (const k in loops) if (loops[k].lease && loops[k].lease < t) stopLoop(k, 0.2); }

// ---- music director (SOUND_ARCHITECTURE §4.7, AUDIO_SPEC §9 music timing) ----
// D.cur and the fading D.old. No decoded file: the synth loop, then a crossfade when it arrives.
const tempo = s => (s && (s.music || s.tempo)) || null; // `music` (AUDIO_SPEC §9) or the older `tempo`
const bpm = s => { const m = tempo(s); return m && m.bpm > 0 ? m.bpm : 0; };
const barLen = s => (bpm(s) ? 60 / bpm(s) * (tempo(s).beatsPerBar || 4) : 0);
// Seconds into the loop of a playing track at `at`; a pass is the decoded buffer's length.
function posAt(v, at) { const L = v.buf.duration, p = ((at - v.t0) * v.rate) % L; return p < 0 ? p + L : p; }
// The next bar (or beat) line of a playing track at or after `at`, counted from the top of each
// pass (the decoded length: no drift; the last bar may run a few ms long). qBar: its index, or -1.
let qBar = -1;
function nextLine(v, at, beat) {
  const s = byId[v.id], b = bpm(s);
  qBar = -1;
  if (!b) return at;
  const u = beat ? 60 / b : barLen(s), L = v.buf.duration, n = Math.max(1, Math.round(L / u)), pos = posAt(v, at);
  let k = Math.ceil(pos / u - 1e-6), p = k * u;
  if (k >= n || p > L - 1e-6) { k = 0; p = L; }
  qBar = k;
  return at + (p - pos) / v.rate;
}
// A transition: the next bar at least 0.1 s ahead; past 2.5 s away, the next beat instead.
function quant(v, at) {
  const w = nextLine(v, at + K.Q_AHEAD, 0);
  return w - at > K.Q_MAX ? nextLine(v, at + K.Q_AHEAD, 1) : w;
}
// Where p2 enters: the same bar (modulo its own bar count, from its decoded length: p1 and p2 may
// differ in bars, bpm or length), else the same seconds modulo its loop length.
function entry(cs, s, buf, k, pos) {
  const L = buf.duration, b2 = barLen(s) || barLen(cs), n2 = bpm(s) ? Math.max(1, Math.round(L / b2)) : 0;
  const off = k < 0 || !b2 ? pos : n2 ? (k % n2) * b2 : k * b2;
  return off % L;
}
function track(id, o) {
  const t = now(), cur = D.cur && D.cur.src ? D.cur : null, s = id && byId[id], c = s && ready(id);
  D.want = id; D.wo = o;
  if (cur && cur.id === id) { setRate(cur, o.rate || 1, t); return; }
  if (s && !c) { want(id, 1); missing(id, s.present ? 'loading' : 'not present'); if (o.keep && cur) return; } // keep the playing take until this one is in
  const at = Math.max(o.at || 0, t), outAt = o.outAt == null ? at : o.outAt;
  if (!c) {
    fadeStop(cur, o.outFade || o.fade || 0.6, outAt); D.cur = null;
    const fb = fbk(o.quiet ? '' : s ? s.fallback : o.fb);
    B.synthMusic(fb ? String(fb).replace('music:', '') : '', D.si);
    note(cur ? cur.id : '-', fb ? 'synth ' + fb : 'silence', 'track');
    return;
  }
  B.synthMusic('', 0);
  const buf = c.b[0], r = o.rate || 1, lvl = dB((s.gainDb || 0) + (o.db || 0)), xf = !!cur && o.outAt == null;
  let when = at, off = 0, f = o.fade || 0.05;
  if (xf && o.same) { // p2: the same place, on the next bar of p1
    when = nextLine(cur, at, 0);
    off = entry(byId[cur.id], s, buf, qBar, posAt(cur, when));
  } else if (xf) { // a crossfade from a playing track: on its grid, or 1.5 s without tempo
    if (bpm(byId[cur.id])) when = quant(cur, at); else { f = K.XFADE; qBar = -1; }
  } else qBar = -1;
  c.used = ++used;
  const v = source(s, buf, { rate: r, gain: 0, offset: off, when, to: B.hs });
  v.t0 = when - off / r; v.lvl = lvl;
  try { v.gain.gain.setValueAtTime(0, when); if (xf) eqRamp(v.gain.gain, 0, lvl, when, f); else v.gain.gain.linearRampToValueAtTime(lvl, when + f); }
  catch (e) { v.gain.gain.value = lvl; }
  note(cur ? cur.id : '-', id, 'track at ' + when.toFixed(3) + (off ? ' from ' + off.toFixed(3) : '') + (qBar >= 0 ? ' bar ' + qBar : ''));
  if (D.old) fadeStop(D.old, 0.03); // a third track replaces the fading one
  fadeStop(cur, xf ? f : o.outFade || f, xf ? when : outAt, xf);
  if (o.shed && cur) shed(cur.id, when + f + K.STOP_PAD + 0.1);
  D.old = cur; D.cur = v;
}
function setRate(v, r, t) {
  if (v.rate === r || !v.src) return;
  const pos = (t - v.t0) * v.rate;
  v.src.playbackRate.value = r; v.t0 = t - pos / r; v.rate = r;
}
// direct().stinger ({id} or {id: null, fallback}) on the music bus, ducking the track -8 dB
// (50 ms in, held, 500 ms out). Returns its length (0: synth or none).
function sting(r) {
  if (D.fresh || !r) return 0;
  const id = typeof r === 'object' ? r.id : r;
  note('-', id || fbk(r.fallback) + ' (synth)', 'stinger');
  if (!id) { synth(r.fallback, 'music', now()); return 0; }
  const c = ready(id);
  play(id);
  if (!c) return 0;
  const len = c.b[0].duration;
  dset(MD, 'stinger', K.STINGER_DB, len * 1000, K.STINGER_ATTACK, K.STINGER_RELEASE);
  return len;
}
function amb(id, fade, rate) { D.amb = id; if (id) startLoop('amb', id, { fade, rate }); else stopLoop('amb', fade); }
// What comes after this boss streams in once p1 has gone (p2, or the clear), not at the intro:
// earlier, a fight would hold ~100 MiB decoded. Its boss follows with the next stage.
function ahead(si) { if (first('music:stage:' + (si + 1))) preload('level:' + (si + 1)); else preload('finale'); }
function runScopes(si) {
  for (const sc in scopes) {
    const m = /^(?:level|boss):(\d+)$/.exec(sc);
    if (m && (si < 0 || (+m[1] !== si && +m[1] !== si + 1))) unload(sc);
  }
  if (si < 0) unload('finale');
  else { preload('level:' + si); preload('boss:' + si); }
}
// The track for a state: direct().music when given (no id: its synth key), else the trigger.
function pickTrack(d, trig) {
  if (!('music' in d)) return [first(trig)];
  return d.music ? [d.music.id, d.music.fallback] : [null];
}
// `len` is the length of the stinger direct() asked for on this frame (stingers come only from it).
function enter(st, prev, si, d, t, len) {
  const m = d.mods || NOMODS, own = !('ambience' in d);
  const go = (trig, o) => { const k = pickTrack(d, trig); o.fb = k[1]; track(k[0], o); };
  note(prev, st, 'music (stage ' + si + (d.family ? ', ' + d.family + ' ' + (d.take || '') : '') + ')');
  D.state = st; D.si = si;
  if (st === 'menu' || st === 'silent') runScopes(-1);
  else if (RUN.test(st)) runScopes(si);
  switch (st) {
    case 'menu':
      preload('menu');
      go('music:menu', { fade: K.MENU_FADE });
      if (own) amb(first('music:ambience:menu'), K.MENU_FADE);
      break;
    case 'stage': { // after a stinger the theme starts from bar 1 once it ends; else a crossfade on the bar
      unload('menu');
      const wait = prev !== 'stage' && len > 0;
      go('music:stage:' + si, { fade: prev === 'stage' ? 1.5 : 1, at: wait ? t + Math.min(3, len) : t, outAt: wait ? t : null, rate: m.wrong ? 0.97 : 1 });
      if (own) amb(first('music:ambience:' + si), 2, m.wrong ? 0.94 : 1);
      break;
    }
    case 'boss_intro': // the -18 dB dip is a hold (see mods)
      if (prev !== 'stage') go('music:stage:' + si, { fade: 1, rate: m.wrong ? 0.97 : 1 });
      break;
    case 'boss_p1':
      go('music:boss_p1:' + si, { fade: 0.1, shed: 1 });
      break;
    case 'boss_p2': { // the router plays the riser on the transform; p2 lands on a bar after it
      const p1 = prev === 'boss_p1', riser = ready(first('ev:transform:boss')), lead = p1 ? (riser ? riser.b[0].duration : K.RISER_LEAD) : 0;
      if (lead) duck(K.RISER_DB, lead * 1000, 'riser');
      go('music:boss_p2:' + si, { fade: K.P2_FADE, same: p1 ? 1 : 0, keep: 1, at: t + lead, shed: 1 });
      ahead(si);
      break;
    }
    case 'clear': { // final blow: near-silence, then the boss music fades over 1.2 s
      const end = /^boss_/.test(prev) ? blow(t) : t;
      track(null, { fade: K.CLEAR_FADE, at: end });
      ahead(si);
      break;
    }
    case 'victory':
      preload('finale');
      go('music:finale', { at: t + len, fade: 1, outAt: len ? t : null, outFade: K.DEFEAT_FADE, db: K.FINALE_DB, quiet: 1 });
      break;
    case 'finale':
      preload('finale');
      go('music:finale', { fade: K.MENU_FADE, db: K.FINALE_DB, quiet: 1 });
      break;
    case 'defeat':
      track(null, { fade: K.DEFEAT_FADE });
      break;
    default: // silent
      track(null, { fade: K.DEFEAT_FADE });
      amb(null, K.DEFEAT_FADE);
  }
}
function flip(name, on) { note(name + (on ? ' off' : ' on'), name + (on ? ' on' : ' off'), 'mod'); }
// Modifiers: compared with the last frame, so a steady frame schedules nothing and allocates nothing.
function mods(m, st, d) {
  const L = D.lv, run = RUN.test(st);
  const low = run && !!m.lowHealth, pause = !!m.pause, enr = !!m.enrage && /^boss_p/.test(st);
  const wrong = !!m.wrong && (st === 'stage' || st === 'boss_intro'), intro = st === 'boss_intro', def = st === 'defeat';
  const lp = Math.min(low ? K.LOW_HZ : K.OPEN_HZ, pause ? K.PAUSE_HZ : K.OPEN_HZ, wrong ? K.WRONG_HZ : K.OPEN_HZ);
  if (L.intro !== intro) { L.intro = intro; dset(MD, 'intro', intro ? K.INTRO_DB : 0, null, K.HOLD_ATTACK); }
  if (L.pause !== pause) {
    L.pause = pause; flip('pause', pause);
    dset(MD, 'pause', pause ? K.PAUSE_DB : 0, null, K.HOLD_ATTACK); dset(AD, 'pause', pause ? K.AMB_PAUSE_DB : 0, null, K.HOLD_ATTACK);
  }
  if (L.def !== def) { L.def = def; dset(AD, 'defeat', def ? K.AMB_DEFEAT_DB : 0, null, K.HOLD_ATTACK); }
  if (L.lp !== lp) { L.lp = lp; ramp(B.lp.frequency, lp, K.FILTER_S, 1); }
  if (L.wrong !== wrong) { L.wrong = wrong; flip('wrong', wrong); ramp(B.alp.frequency, wrong ? K.WRONG_AMB_HZ : K.OPEN_HZ, K.FILTER_S, 1); }
  if (L.enr !== enr) { L.enr = enr; flip('enrage', enr); ramp(B.hs.gain, enr ? K.ENRAGE_DB : 0, K.FILTER_S); if (enr) play(first('music:enrage') || 'sfx_boss_enrage'); }
  if ('ambience' in d) { const id = d.ambience && d.ambience.id; if (id !== D.amb) amb(id, 2, wrong ? 0.94 : 1); }
  if (L.low !== low) { L.low = low; flip('lowHealth', low); }
  const dl = d.loops;
  if (Array.isArray(dl)) { // the router names the loops that should run now (heartbeat, fire lanes)
    for (let i = 0; i < dl.length; i++) if (dl[i] && dl[i].id) startLoop(dlk(dl[i].key), dl[i].id, dl[i].key === 'low_health' ? HB_O : DL_O);
    for (const k in loops) {
      if (k.indexOf('dl:') !== 0) continue;
      let on = false;
      for (let i = 0; i < dl.length && !on; i++) on = !!(dl[i] && dl[i].id && dlk(dl[i].key) === k);
      if (!on) stopLoop(k, 0.4);
    }
  } else if (low !== !!loops.hb) {
    if (low) startLoop('hb', first('derive:low_health') || 'sfx_heartbeat_loop', HB_O); else stopLoop('hb', 0.4);
  }
}
// d = CoopAudioEvents.direct(view, previous d): {state, stage, family, take, mods, and optionally
// music, ambience, stinger, loops (router picks)}. t defaults to the audio clock.
function update(d, t) {
  if (!ctx || !man || !d || B.muted()) return; // paused while muted; resumes from the current state
  t = t == null ? now() : t;
  tick(t);
  if (D.shed.length) sheds(t);
  const st = d.state || 'silent', si = d.stage | 0;
  const len = sting(d.stinger); // first, so a theme can wait for it
  if (st !== D.state || (si !== D.si && RUN.test(st))) enter(st, D.state, si, d, t, len);
  mods(d.mods || NOMODS, st, d);
  D.fresh = false;
}
function reset() {
  Object.assign(D, { state: 'silent', si: -1, cur: null, old: null, want: null, wo: {}, amb: null, fresh: true, lv: { intro: false, pause: false, def: false, wrong: false, enr: false, low: false, lp: K.OPEN_HZ }, blowAt: -9, shed: [] });
}

// ---- engine setup and the router glue used by audio.js ----
// A new context drops every buffer (they play only where decoded); active scopes load again.
// music: tracks -> highshelf (enrage) -> lowpass -> duck -> music bus; ambience: bed -> duck -> lowpass
// (stage 13) -> ambience bus; sfx: player, boss -> sfx; enemy, world -> npc duck -> sfx.
function init(c, buses) {
  ctx = c; B = buses; gen++;
  cache = {}; loading = {}; gone = {}; queue = []; voices = []; pool = []; loops = {}; last = {}; camX = null;
  const gain = to => { const n = ctx.createGain(); n.connect(to); return n; };
  const filt = (type, hz, to) => { const f = ctx.createBiquadFilter(); f.type = type; f.frequency.value = hz; f.connect(to); return f; };
  B.duck = gain(B.music);
  B.lp = filt('lowpass', K.OPEN_HZ, B.duck);
  B.hs = filt('highshelf', 3000, B.lp); B.hs.gain.value = 0;
  B.npc = gain(B.sfx);
  B.player = gain(B.sfx); B.boss = gain(B.sfx); B.enemy = gain(B.npc); B.world = gain(B.npc);
  B.alp = filt('lowpass', K.OPEN_HZ, B.ambience);
  ambG = gain(B.alp);
  MD = ducker(B.duck.gain); AD = ducker(ambG.gain); ND = ducker(B.npc.gain);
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
  for (let i = 0; i < ids.length; i++) {
    const o = ids[i];
    if (!o) continue;
    if (o.id) { PO.x = o.x; PO.camX = snap && snap.camX; PO.heavy = !!o.heavy; if (play(o.id, PO)) hit = true; }
    else if (o.fallback) { hit = true; synth(o.fallback, snap ? 'sfx' : 'ui', now()); if (o.heavy) duck(K.HEAVY_DB, K.HEAVY_MS, 'impact'); } // the router's legacy key
  }
  return hit;
}
function event(name, snap) { const R = router(); return !!R.route && played(R.route(name, snap, snap === sCur ? sPrev : sCur), snap); }
function snapshot(snap, opts) {
  if (!snap || snap === sCur) return;
  const prev = sCur, R = router();
  sPrev = sCur; sCur = snap;
  DOPT.events = !(opts && opts.events === false); DOPT.mine = mine;
  if (R.derive) played(R.derive(prev, snap, DOPT), snap);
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
  maxFetch: 4, retryMs: 400, budget: 96 * 1048576, maxVoices: 32, log: false, rng: Math.random, K,
  // test and debug views
  _: { B: () => B, voices: () => voices, pool: () => pool, cache: () => cache, failed: () => failed, scopes: () => scopes, loops: () => loops, ducks: () => ({ music: MD, ambience: AD, npc: ND }), scopeIds },
};
reset();
})(typeof window !== 'undefined' ? window : globalThis);
