// Sproto Coop Battle — audio event router, snapshot deriver, music director state. Client only,
// pure, never authoritative; the server sim never loads it. Ids: sound_manifest.json `triggers`.
// Rules: docs/audio/SOUND_ARCHITECTURE.md §4.6-4.8. Results: {id, x} or {id: null, fallback, x}.
// derive() and route() run every frame, so they allocate nothing per call but the result entries:
// each returns its own reused array, valid until its next call (consume it at once, never keep it).
// direct() returns a new state object; its music / ambience / stinger / mods / loops are shared and
// frozen. Trigger chains are built once and shared: never mutate one.
(function (root) {
'use strict';

// Boss index -> music family / take (docs/audio/prompts.music.json).
const FAM = { m: 'mecha', b: 'blade', a: 'artillery', u: 'uncanny', r: 'bar' };
const FAMS = 'mbmuabmaubbmr', TAKES = 'aabaababbabba', BAR = 12, BOSSES = 13;
const bossIdx = bi => ((bi | 0) % BOSSES + BOSSES) % BOSSES;
const family = bi => FAM[FAMS[bossIdx(bi)]];
const take = bi => TAKES[bossIdx(bi)];
// Fighter weapon index (Sim.WEAPONS order) -> swing class: c cut, w weight, r turn, t thrust.
const FIGHTER_SWING = 'crwtwwcwtwwtc';
const SWING = { c: 'cut', w: 'weight', r: 'turn', t: 'thrust' }, IMPACT = { c: 'cut', t: 'cut', w: 'blunt', r: 'blunt' };
// Enemy weapon index (Sim.ENEMY_WEAPONS order) -> melee id / ranged shot; projectile kind -> shot.
const E_MELEE = ['club', 'knife', 'pike', 'knife', 'club', 'club', 'club']; // the archer swings its bow like a club
const E_SHOT_BY_W = [null, null, null, 'knife', 'arrow', 'bolt', 'twin'];
const E_SHOT = { knife: 'knife', enemyArrow: 'arrow', enemyBolt: 'bolt', enemyTwin: 'twin' };
const CLASS_SHOT = { arrow: ['ev:bowfire'], 'power-arrow': ['derive:power_shot', 'ev:bowfire'], 'mage-bolt': ['ev:magicbolt'], 'arcane-orb': ['ev:orbcast'], 'healer-bolt': ['derive:healer_bolt', 'ev:magicbolt'] };
const ITEM = { snack: ['derive:snack', 'ev:heal'], gem: ['derive:gem', 'ev:coin'], power: ['derive:power_saved', 'ev:coin'], ufo: ['derive:ufo_pickup', 'ev:ufo'], crate: ['ev:crate'] };
const TELEGRAPH = { charge: 'derive:boss_charge_windup', sweep: 'derive:boss_sweep_warn', signature: 'derive:boss_signature_warn', special: 'derive:boss_special_warn' };
const TF_KEYS = [28, 96, 174, 258, 342, 442], TF_PULSE = [76, 442], TF_JETS = [164, 248, 332];
// Moments a manifest may lack (older builds): legacy synth meanwhile (null = silent).
const LEGACY = { 'derive:boss_enrage': 'warn', 'derive:boss_mark': null };
const UI_ALIAS = { open: 'pause', close: 'back', tick: 'move', reward: 'payout', story: 'dialogue', new_best: 'payout', type: 'move' };
const UI_LEGACY = { error: 'hurt', join: 'join', connect: 'join', reward: 'coin', payout: 'coin', unlock: 'coin', relic: 'coin', new_best: 'coin' };

// ---- chains built once (no key concatenated per event) ----
const NONE = Object.freeze([]), NO_SNAP = Object.freeze({});
const CH_SWING = ['ev:swing'], CH_ESWING = ['ev:eswing'], CH_WARN = ['ev:warn'], CH_BOSSFIRE = ['ev:bossfire'];
const POWER_USE = ['derive:power_use', 'ev:transform'], CH_STORM = ['derive:power_storm'], CH_METEOR = ['derive:meteor_fall'], CH_LIGHTNING = ['derive:lightning'];
const CH_ARROW_HIT = ['derive:arrow_hit'], CH_MAGIC_HIT = ['derive:magic_hit'], CH_FINISHER = ['derive:finisher'];
const CH_TF_KEY = ['derive:transform_key'], CH_TF_PULSE = ['derive:transform_pulse'], CH_TF_JET = ['derive:transform_jet'];
const SWING_CH = {}, IMPACT_CH = {}, TELE_CH = {}, SHOT_KIND_CH = {}, FIRE_CH = {}, STEP_CH = {}, ENTER_CH = {}, WIND_CH = {};
for (const k in SWING) { SWING_CH[k] = ['derive:swing_' + SWING[k], 'ev:swing']; IMPACT_CH[k] = ['derive:hit_' + IMPACT[k]]; }
for (const k in TELEGRAPH) TELE_CH[k] = [TELEGRAPH[k]];
for (const k in E_SHOT) SHOT_KIND_CH[k] = ['derive:shot_' + E_SHOT[k], 'ev:throw'];
const TELE_ST = Object.keys(TELEGRAPH);
const E_MELEE_CH = E_MELEE.map(k => ['derive:eswing_' + k, 'ev:eswing']);
const E_WARN_CH = E_SHOT_BY_W.map(k => k && ['derive:warn_' + k.replace('arrow', 'bow'), 'ev:warn']);
const E_SHOT_CH = E_SHOT_BY_W.map(k => k && ['derive:shot_' + k, 'ev:throw']);
for (const k in FAM) {
  const f = FAM[k], shot = ['ev:bossfire:' + f, 'ev:bossfire'];
  FIRE_CH[f] = { shot, missile: ['derive:boss_missile'].concat(shot), lob: ['derive:boss_bomb_lob'].concat(shot) };
  STEP_CH[f] = ['derive:boss_step:' + f, 'derive:boss_step'];
  ENTER_CH[f] = ['derive:boss_enter_step:' + f, 'derive:boss_enter_step'];
  WIND_CH[f] = ['derive:boss_fire_windup:' + f, 'derive:boss_fire_windup'];
}
// Per-index chains, made on first use: tab[i] = [key + i] or [key + i, alt + i].
const SIG_CH = [], SPEC_CH = [], BAR_CH = [], MARLIN_CH = [], M_STAGE = [], M_AMB = [], M_P1 = [], M_P2 = [];
const idx = (tab, i, key, alt, tail) => tab[i] || (tab[i] = (alt ? [key + i, alt + i] : [key + i]).concat(tail || NONE));
const EV_CH = Object.create(null), evChain = ev => EV_CH[ev] || (EV_CH[ev] = ['ev:' + ev]);

let IDX = {}, BY = {}, trace = null, ONE = new Map(), SETS = [];
function init(manifest) {
  IDX = {}; BY = {}; ONE = new Map(); SETS = [];
  for (const s of manifest && Array.isArray(manifest.sounds) ? manifest.sounds : []) {
    if (!s || typeof s.id !== 'string') continue;
    BY[s.id] = s;
    for (const t of s.triggers || []) (IDX[t] || (IDX[t] = [])).push(s.id);
  }
  return api;
}
// Heavy impacts (the engine ducks the music under them): boss signature slams and specials, the
// charge wall hit, bombs, a power-up, a player going down. Keyed by the chain's first key.
const HEAVY = new Set(['derive:boss_wall_hit', 'derive:boss_bomb_land', 'derive:bar_mug_land', 'derive:power_use', 'ev:down']);
const isHeavy = k => HEAVY.has(k) || k.startsWith('derive:boss_special:') || k.startsWith('derive:boss_signature:');
function entry(id, leg, x, heavy) {
  const r = id ? { id } : { id: null, fallback: leg };
  if (x !== undefined) r.x = x;
  if (heavy) r.heavy = true;
  return r;
}
// The first chain key with manifest ids wins (all its ids, layered). Else the legacy synth key:
// `fb`, LEGACY, or the name of the chain's first `ev:` key.
function resolve(out, chain, x, fb, heavy) {
  for (let i = 0; i < chain.length; i++) {
    const l = IDX[chain[i]];
    if (l) { for (const id of l) out.push(entry(id, null, x, heavy)); return out; }
  }
  let leg = fb;
  if (leg === undefined) leg = LEGACY[chain[0]];
  if (leg === undefined) for (const k of chain) if (k.startsWith('ev:')) { const j = k.indexOf(':', 3); leg = j < 0 ? k.slice(3) : k.slice(3, j); break; }
  if (leg) out.push(entry(null, leg, x, heavy));
  return out;
}
function put(out, chain, x, fb) { if (trace) trace.push(chain); return resolve(out, chain, x, fb, isHeavy(chain[0])); }

// ---- snapshot helpers (no closures or filtered copies: these run every frame) ----
const human = c => !!c && c !== 'none' && c !== 'cpu';
const at = (o, x) => (o ? o.x : x);
// The entry of list nearest x within max (ties: the later one), among those pass accepts.
function near(list, x, max, pass) {
  let best = null, d = max === undefined ? Infinity : max;
  if (list) for (let i = 0; i < list.length; i++) { const o = list[i]; if (pass && !pass(o)) continue; const k = Math.abs(o.x - x); if (k <= d) { d = k; best = o; } }
  return best;
}
const IS_LAND = o => o.st === 'land', IS_UFO = o => o.st === 'ufo', IS_RANGED = o => o.st === 'ranged', IS_GUARDING = o => o.st === 'block' || o.st === 'down';
const ATTACKS = ['attack', 'dashatk', 'jumpatk', 'slam', 'special', 'throw', 'grab'], IS_ATTACKING = o => ATTACKS.indexOf(o.st) >= 0;
const RE_MELEE = /^(attack|dashatk|jumpatk|slam|grab)$/, RE_SHOT_HIT = /-hit$/, RE_SAVED = / SAVED$/, RE_STORM = /STORM/, RE_METEOR = /METEOR/, RE_LIGHTNING = /LIGHTNING/;
const IS_SNACK = f => f.tx === '+40', IS_SAVED = f => RE_SAVED.test(f.tx || ''), IS_HIGH = f => f.z > 0;
// The entry with this id. Sim lists keep their order, so the search starts at `from` and wraps.
function byId(list, id, from) {
  const n = list ? list.length : 0;
  for (let k = 0; k < n; k++) { const o = list[(from + k) % n]; if (o.id === id) return o; }
  return null;
}
// Freshness window: the gap since the previous snapshot (1..6 ticks normally), 3..30 ticks. One
// shared context: route() and derive() are never re-entered while it is in use.
const C = { s: NO_SNAP, pv: null, dt: 2, win: 3 };
function ctx(s, prev) {
  const dt = prev && s.t >= prev.t ? s.t - prev.t : 2;
  C.s = s; C.pv = prev; C.dt = dt; C.win = Math.min(30, Math.max(3, dt + 1));
  return C;
}
// fx f (at index i of the snapshot's fx) is young and was not in the previous snapshot.
const freshAt = (c, f, i) => f.t <= c.win && !(c.pv && byId(c.pv.fx, f.id, i));
function freshFx(c, k, pass) {
  const fx = c.s.fx;
  if (fx) for (let i = 0; i < fx.length; i++) { const f = fx[i]; if (f.k === k && freshAt(c, f, i) && (!pass || pass(f))) return f; }
  return null;
}
const entered = (o, st, c) => o && o.st === st && o.t <= c.win;
// o entered st since q (or restarted it), within the window.
const into = (o, q, st, win) => o.st === st && (q.st !== st || o.t < q.t) && o.t <= win;
const cross = (a, z, n) => Math.floor(a / n) !== Math.floor(z / n);
function freshP(ps, st, c) { let best = null; for (const p of ps) if (entered(p, st, c) && (!best || p.t < best.t)) best = p; return best; }
const prevP = (pv, k) => (pv && pv.players ? pv.players[k] : null);
const swingCls = p => (p.cl && p.cl !== 'fighter' ? (p.cl === 'ranged' ? null : 'r') : FIGHTER_SWING[p.w | 0]);
const swingChain = p => SWING_CH[swingCls(p)] || CH_SWING;
const eswingChain = e => E_MELEE_CH[e.w] || CH_ESWING;
const warnChain = e => (e && E_WARN_CH[e.w]) || CH_WARN;

function bossFireChain(b) {
  if (!b) return CH_BOSSFIRE;
  const fam = family(b.bi);
  if (fam === 'bar' || b.ba !== undefined) return b.ph ? idx(MARLIN_CH, Math.min(2, b.ba | 0), 'ev:bossfire:marlin:', null, ['ev:bossfire:bar', 'ev:bossfire']) : idx(BAR_CH, b.ba | 0, 'ev:bossfire:bar:', null, ['ev:bossfire:bar', 'ev:bossfire']);
  const ch = FIRE_CH[fam];
  return b.mi ? ch.missile : b.ar === 3 && b.row === 1 ? ch.lob : ch.shot;
}
// The impact chain for one fresh fx: a chain, null for a thinned boss death boom, undefined for none.
function boomOf(c, f) {
  const s = c.s, b = s.boss;
  const bi = bossIdx(f.bi !== undefined ? f.bi : b ? b.bi : s.si);
  if (f.k === 'bossSpecialImpact') return idx(SPEC_CH, bi, 'derive:boss_special:');
  if (f.k === 'bossImpact') return f.z === 10 && b && b.st === 'signature' ? idx(SIG_CH, bi, 'derive:boss_signature:') : f.z === 8 ? (bi === BAR ? ['derive:bar_mug_land'] : ['derive:boss_bomb_land']) : ['derive:boss_missile_boom'];
  if (f.k === 'nova') return b && b.st === 'sweep' ? ['derive:boss_sweep_hit'] : undefined;
  if (f.k === 'ring') return near(s.players, f.x, 30, IS_LAND) ? ['derive:slam'] : undefined;
  if (f.k !== 'boom') return undefined;
  if (b && b.st === 'dead') {
    // Death chain: a boom every 7 ticks, thinned to every 21 (max 6).
    const t = b.t - (f.t - 1);
    return t > 0 && t % 21 === 0 && t <= 126 ? ['derive:boss_death_boom'] : null;
  }
  return f.sm ? ['derive:ufo_eject'] : f.z === 6 ? ['derive:meteor_hit'] : f.z === 10 ? ['derive:ufo_ball_boom'] : f.z === 20 && b ? ['derive:boss_wall_hit'] : undefined;
}
function powerKind(s) {
  const text = s.banner && s.banner.text || '';
  return RE_STORM.test(text) ? CH_STORM : RE_METEOR.test(text) ? CH_METEOR : RE_LIGHTNING.test(text) ? CH_LIGHTNING : null;
}

// ---- router: one sim event (name or name:x) + latest snapshot (+ the one before) -> sounds ----
const R_OUT = [];
function route(name, snap, prevSnap) {
  R_OUT.length = 0;
  if (typeof name !== 'string' || !name) return R_OUT;
  const i = name.indexOf(':'), ev = i < 0 ? name : name.slice(0, i);
  const xn = i < 0 ? NaN : Number(name.slice(i + 1)), x = Number.isFinite(xn) ? xn : undefined;
  const s = snap || NO_SNAP, pv = prevSnap || null;
  return routeTo(R_OUT, ev, x, s, pv, ctx(s, pv));
}
function routeTo(out, ev, x, s, pv, c) {
  const ps = s.players || NONE, b = s.boss;
  switch (ev) {
    case 'jump': { const d = freshP(ps, 'dash', c); return d ? put(out, ['derive:dash', 'ev:jump'], d.x) : put(out, ['ev:jump'], at(freshP(ps, 'jump', c), x)); }
    case 'swing': {
      let p = null;
      for (const q of ps) if (RE_MELEE.test(q.st) && q.t <= c.win && (!p || q.t < p.t)) p = q;
      return put(out, p && p.st === 'grab' ? ['derive:grab', 'ev:swing'] : p && p.st === 'attack' ? swingChain(p) : CH_SWING, at(p, x));
    }
    case 'hit': {
      if (x === undefined) { let k = null; for (const p of ps) if (p.kn) { k = p; break; } return put(out, k ? ['derive:knee', 'ev:hit'] : ['derive:crate_hit', 'ev:hit'], at(k, x)); }
      // A Shadow damaged at x: the weapon / shot impact over the manifest's enemy hurt layer.
      let impact = null, shot = null, d = 60;
      const fx = s.fx;
      if (fx) for (let i = 0; i < fx.length; i++) { const f = fx[i]; if (!RE_SHOT_HIT.test(f.k) || !freshAt(c, f, i)) continue; const k = Math.abs(f.x - x); if (k <= d) { d = k; shot = f; } }
      if (shot) impact = shot.k === 'arrow-hit' ? CH_ARROW_HIT : CH_MAGIC_HIT;
      else {
        const p = near(ps, x, 140, IS_ATTACKING);
        if (p && p.st === 'attack') impact = p.cb === 3 ? CH_FINISHER : IMPACT_CH[swingCls(p)] || null;
      }
      if (!impact || !IDX[impact[0]]) return put(out, ['ev:hit'], x);
      put(out, impact, x);
      for (const id of IDX['ev:hit'] || NONE) if (BY[id].group === 'enemy') out.push({ id, x });
      return out;
    }
    case 'throw': {
      if (x === undefined) return put(out, ['derive:player_throw', 'ev:throw'], at(freshP(ps, 'throw', c), x));
      const e = near(s.enemies, x, 24, IS_RANGED);
      return put(out, (e && E_SHOT_CH[e.w]) || ['ev:throw'], x);
    }
    case 'warn': {
      const e = near(s.enemies, x === undefined ? 0 : x, x === undefined ? Infinity : 24, IS_RANGED);
      return put(out, warnChain(e), x === undefined ? at(e, x) : x);
    }
    case 'eswing': {
      let e = null;
      for (const q of s.enemies || NONE) if (entered(q, 'attack', c) && (!e || q.t < e.t)) e = q;
      return put(out, e ? eswingChain(e) : CH_ESWING, at(e, x));
    }
    case 'shield': {
      for (let k = 0; k < ps.length; k++) { const q = prevP(pv, k); if (q && (ps[k].pa || 0) > (q.pa || 0)) return put(out, ['derive:parry', 'ev:shield'], ps[k].x); }
      const parry = freshFx(c, 'parry');
      if (parry) return put(out, ['derive:parry', 'ev:shield'], parry.x);
      if ((pv && pv.god && !s.god) || (s.banner && s.banner.text === 'GOD MODE OFF' && s.banner.t >= 88)) return put(out, ['derive:god_off', 'ui:toggle', 'ev:shield']);
      const fx = s.fx;
      if (fx) for (let i = 0; i < fx.length; i++) {
        const f = fx[i];
        if (f.k !== 'shield' || !freshAt(c, f, i)) continue;
        const u = near(ps, f.x, 24, IS_UFO);
        if (u) return put(out, ['derive:ufo_shield_hit', 'ev:shield'], u.x);
        if (near(s.enemies, f.x, 6)) return put(out, ['derive:guard_hit', 'ev:shield'], f.x);
        const blk = near(ps, f.x, 6, IS_GUARDING);
        if (blk) return put(out, ['derive:block_chip', 'ev:shield'], blk.x);
      }
      const raised = freshP(ps, 'block', c);
      if (raised) return put(out, ['derive:block', 'ev:shield'], raised.x);
      const spark = freshFx(c, 'spark', IS_HIGH);
      return put(out, [spark ? 'derive:deflect' : 'derive:block', 'ev:shield'], at(spark, x));
    }
    case 'boom': {
      // The first fresh impact decides: a thinned boss death boom is silent.
      const fx = s.fx;
      if (fx) for (let i = 0; i < fx.length; i++) {
        const f = fx[i];
        if (!freshAt(c, f, i)) continue;
        const ch = boomOf(c, f);
        if (ch !== undefined) return ch ? put(out, ch, f.x, 'boom') : out;
      }
      return put(out, ['ev:boom'], x);
    }
    case 'heal': { const sn = freshFx(c, 'text', IS_SNACK); return put(out, [sn ? 'derive:snack' : 'derive:mend', 'ev:heal'], at(sn, x)); }
    case 'coin': { const sv = freshFx(c, 'text', IS_SAVED); return put(out, [sv ? 'derive:power_saved' : 'derive:gem', 'ev:coin'], at(sv, x)); }
    case 'ufo': {
      const godOn = pv ? !pv.god && s.god : s.god && s.banner && s.banner.text === 'GOD MODE ON' && s.banner.t >= 88;
      return godOn ? put(out, ['derive:god_on', 'ui:toggle', 'ev:ufo']) : put(out, ['derive:ufo_pickup', 'ev:ufo'], at(freshP(ps, 'ufo', c), x));
    }
    case 'transform': {
      if (b && b.st === 'transform' && b.t < 10) {
        put(out, ['ev:transform:boss', 'ev:transform'], b.x);
        return bossIdx(b.bi) === BAR ? put(out, ['derive:bar_transform'], b.x) : out;
      }
      const px = at(freshP(ps, 'special', c), x), kind = powerKind(s);
      put(out, POWER_USE, px);
      return kind ? put(out, kind, px) : out;
    }
    // A game over (no boss dying) is the director's 'gameover' stinger.
    case 'bossdown': return s.mode === 'gameover' || !b || b.st !== 'dead' ? out : put(out, ['ev:bossdown:boss', 'ev:bossdown'], b.x);
    case 'charge': return b && TELE_CH[b.st] ? put(out, TELE_CH[b.st], b.x) : out;
    case 'bossfire': return put(out, bossFireChain(b), b ? b.x : x);
    case 'bossin':
      put(out, ['ev:bossin'], b ? b.x : x);
      return (b ? bossIdx(b.bi) : s.si) === BAR ? put(out, ['derive:bar_intro'], b ? b.x : x) : out;
    case 'ko':
      for (let k = 0; k < ps.length; k++) {
        const q = prevP(pv, k), p = ps[k];
        if (p.st === 'dead' && (q ? q.st !== 'dead' : p.t <= c.win)) return put(out, ['derive:player_ko', 'ev:ko'], p.x, 'ko');
      }
      return put(out, ['ev:ko'], x);
    // Stage start / clear / victory are director stingers (direct().stinger).
    case 'stage': case 'clear': case 'victory': return out;
    default: return put(out, evChain(ev), x);
  }
}

// ---- deriver: two consecutive view snapshots -> moments no sim event marks; with
// opts.events === false (banked: no events) also the ev:* equivalents. ----
const MAX_PER_ID = 2, MAX_OUT = 14, D_OUT = [], CAP = new Map();
function ticks(out, list, chain, from, b) { for (const k of list) if (from < k && b.t >= k) put(out, chain, b.x); }
function derive(prevSnap, snap, opts) {
  const out = D_OUT;
  out.length = 0;
  if (!snap || !prevSnap || !(snap.t > prevSnap.t)) return out;
  const banked = !!opts && opts.events === false, mine = opts && Array.isArray(opts.mine) ? opts.mine : null;
  const s = snap, Q = prevSnap, c = ctx(s, Q), dt = c.dt, win = c.win;
  const cont = dt <= 90 && s.si === Q.si; // no entity edges across a stage change or a long gap
  const b = s.boss, a = Q.boss;
  if (cont) {
    const ps = s.players || NONE, qs = Q.players || NONE;
    for (let k = 0; k < ps.length; k++) {
      const p = ps[k], q = qs[k];
      if (!q) continue;
      if (human(p.c) !== human(q.c)) put(out, [human(p.c) ? 'derive:seat_join' : 'derive:seat_leave'], p.x);
      if (p.c === 'none' || p.st === 'out') continue;
      const own = mine ? mine.indexOf(p.s !== undefined ? p.s : k) >= 0 : human(p.c);
      if (into(p, q, 'land', win) && q.st !== 'slam') put(out, ['derive:land'], p.x);
      if (own && p.st === 'idle' && p.z === 0 && Math.abs(p.x - q.x) + Math.abs(p.y - q.y) >= 0.6 * dt && cross(Q.t, s.t, 20)) put(out, ['derive:footstep'], p.x);
      if (own && q.ac > 0 && p.ac === 0 && p.cl && p.cl !== 'fighter') put(out, ['derive:ability_ready'], p.x);
      if (p.st === 'down' && q.st === 'down' && p.dt <= 180 && cross(q.dt, p.dt, 60)) put(out, ['derive:down_countdown'], p.x);
      if (p.st === 'down' && Math.floor((p.rv || 0) / 14) > Math.floor((q.rv || 0) / 14)) put(out, ['derive:revive_progress'], p.x);
      if (!banked) continue;
      if ((p.pa || 0) > (q.pa || 0)) put(out, ['derive:parry', 'ev:shield'], p.x);
      else if (into(p, q, 'block', win)) put(out, ['derive:block', 'ev:shield'], p.x);
      else if (p.st === 'block' && p.hp < q.hp) put(out, ['derive:block_chip', 'ev:shield'], p.x);
      if (p.st === 'ufo' && (p.us | 0) < (q.us | 0)) put(out, ['derive:ufo_shield_hit', 'ev:shield'], p.x);
      if (into(p, q, 'dash', win)) put(out, ['derive:dash', 'ev:jump'], p.x);
      if (into(p, q, 'jump', win) && p.z < 60 && q.st !== 'ufo') put(out, ['ev:jump'], p.x);
      if (into(p, q, 'attack', win)) put(out, swingChain(p), p.x);
      else if (into(p, q, 'dashatk', win) || into(p, q, 'jumpatk', win) || into(p, q, 'slam', win)) put(out, CH_SWING, p.x);
      if (into(p, q, 'grab', win)) put(out, ['derive:grab', 'ev:swing'], p.x);
      if (into(p, q, 'throw', win)) put(out, ['derive:player_throw', 'ev:throw'], p.x);
      if (p.kn && !q.kn) put(out, ['derive:knee', 'ev:hit'], p.x);
      if (into(p, q, 'special', win) && !(s.banner && s.banner.power)) put(out, ['ev:special'], p.x);
      if (into(p, q, 'down', win)) put(out, ['ev:down'], p.x);
      else if (into(p, q, 'dead', win)) put(out, ['derive:player_ko', 'ev:ko'], p.x, 'ko');
      else if (p.hp < q.hp && p.st !== 'block') put(out, ['ev:hurt'], p.x);
      if (q.st === 'down' && p.st !== 'down' && p.st !== 'dead') put(out, ['ev:revive'], p.x);
      if ((p.l | 0) < (q.l | 0) && p.st !== 'dead') put(out, ['ev:respawn'], p.x);
    }
    const es = s.enemies || NONE;
    let spawned = 0, hits = 0;
    for (let i = 0; i < es.length; i++) {
      const e = es[i], q = byId(Q.enemies, e.id, i);
      if (!q) { if (!spawned++) put(out, ['derive:enemy_spawn'], e.x); continue; }
      if (q.el === 2 && e.el === 1) put(out, ['derive:guard_break'], e.x);
      if (into(e, q, 'lying', win) && !e.d) put(out, ['derive:enemy_knockdown'], e.x);
      if (!banked) continue;
      if (e.hp < q.hp && hits++ < 3) { const rx = Math.round(e.x); routeTo(out, 'hit', Number.isFinite(rx) ? rx + 0 : undefined, s, Q, c); }
      if (into(e, q, 'lying', win) && e.d) put(out, ['derive:enemy_death', 'ev:ko'], e.x);
      if (into(e, q, 'attack', win)) put(out, eswingChain(e), e.x);
      if (into(e, q, 'ranged', win)) put(out, warnChain(e), e.x);
    }
    const rs = s.projs || NONE;
    let bossShot = false;
    for (let i = 0; i < rs.length; i++) {
      const r = rs[i], q = byId(Q.projs, r.id, i);
      if (q && r.k === 'boss' && r.ba === 3 && q.z > 3 && r.z <= 3) put(out, ['derive:bar_cup_bounce'], r.x);
      if (q || !banked) continue;
      if (CLASS_SHOT[r.k]) put(out, CLASS_SHOT[r.k], r.x);
      else if (SHOT_KIND_CH[r.k]) put(out, SHOT_KIND_CH[r.k], r.x);
      else if (r.k === 'laser' || r.k === 'ball') put(out, r.k === 'laser' ? ['ev:laser'] : ['ev:ball'], r.x);
      else if (r.k === 'boss' && !bossShot) { bossShot = true; put(out, bossFireChain(b), b ? b.x : r.x); }
    }
    if (banked) {
      const qi = Q.items || NONE;
      for (let i = 0; i < qi.length; i++) { const it = qi[i]; if (ITEM[it.k] && !byId(s.items, it.id, i)) put(out, ITEM[it.k], it.x); }
    }
    const fx = s.fx || NONE;
    for (let i = 0; i < fx.length; i++) {
      const f = fx[i];
      if (!freshAt(c, f, i)) continue;
      if (f.k === 'mark') put(out, ['derive:boss_mark'], f.x);
      else if (banked && f.k === 'class-heal') put(out, ['derive:mend', 'ev:heal'], f.x);
      else if (banked && f.k === 'shield' && near(s.enemies, f.x, 6)) put(out, ['derive:guard_hit', 'ev:shield'], f.x);
    }
    if (banked) for (let i = 0; i < fx.length; i++) { const f = fx[i]; if (!freshAt(c, f, i)) continue; const ch = boomOf(c, f); if (ch) put(out, ch, f.x, 'boom'); }
    if (b && a) {
      const fam = family(b.bi);
      if (b.st === 'enter' && a.st === 'enter' && cross(a.t, b.t, 20)) put(out, ENTER_CH[fam], b.x);
      if (b.st === 'idle' && Math.abs(b.x - a.x) + Math.abs(b.y - a.y) > 0.3 && cross(Q.t, s.t, 9)) put(out, STEP_CH[fam], b.x);
      if (into(b, a, 'fire', win)) put(out, WIND_CH[fam], b.x);
      const wind = b.ar === 1 ? 36 : 24; // charger winds up longer
      if (b.st === 'charge' && b.t >= wind && (a.st === 'charge' ? a.t < wind : b.t - dt < wind)) put(out, ['derive:boss_charge_rush'], b.x);
      if (b.su !== undefined && b.su !== null && (a.su === undefined || a.su === null || b.su < a.su)) put(out, ['derive:boss_summon'], b.x);
      if (b.st === 'transform') {
        const from = a.st === 'transform' ? a.t : -1;
        ticks(out, TF_KEYS, CH_TF_KEY, from, b); ticks(out, TF_PULSE, CH_TF_PULSE, from, b); ticks(out, TF_JETS, CH_TF_JET, from, b);
      }
      if (b.hp > 0 && b.mh && b.hp / b.mh < 0.25 && a.hp / a.mh >= 0.25) put(out, ['derive:boss_enrage'], b.x);
      if (banked) {
        if (b.hp < a.hp) put(out, ['ev:bosshit'], b.x);
        for (const st of TELE_ST) if (into(b, a, st, win)) put(out, TELE_CH[st], b.x);
        if ((b.ph | 0) > (a.ph | 0)) { put(out, ['ev:transform:boss', 'ev:transform'], b.x); if (bossIdx(b.bi) === BAR) put(out, ['derive:bar_transform'], b.x); }
        if (b.st === 'dead' && a.st !== 'dead') put(out, ['ev:bossdown:boss', 'ev:bossdown'], b.x);
      }
    }
  }
  if (banked) {
    if (b && !a && s.mode === 'play') routeTo(out, 'bossin', undefined, s, Q, c);
    if (s.mode === 'play' && !b && s.lock && !Q.lock && cont) put(out, ['ev:wave']);
    const nb = s.banner, ob = Q.banner;
    const changed = nb && (!ob || ob.text !== nb.text || ob.sub !== nb.sub || !!ob.arrow !== !!nb.arrow);
    if (changed && nb.arrow) put(out, ['ev:go']);
    if (changed && nb.power) { const kind = powerKind(s); put(out, POWER_USE); if (kind) put(out, kind); }
    if (!!s.god !== !!Q.god) put(out, s.god ? ['derive:god_on', 'ui:toggle', 'ev:ufo'] : ['derive:god_off', 'ui:toggle', 'ev:shield']);
  }
  // At most MAX_PER_ID of one sound and MAX_OUT in all, in order.
  if (out.length > MAX_PER_ID) {
    let w = 0;
    CAP.clear();
    for (let i = 0; i < out.length && w < MAX_OUT; i++) {
      const r = out[i], k = r.id || r.fallback, n = (CAP.get(k) || 0) + 1;
      CAP.set(k, n);
      if (n <= MAX_PER_ID) out[w++] = r;
    }
    out.length = w;
  }
  return out;
}

// ---- UI ----
function ui(name) {
  if (typeof name !== 'string' || !name) return [];
  const chain = ['ui:' + name];
  if (UI_ALIAS[name]) chain.push('ui:' + UI_ALIAS[name]);
  return put([], chain, undefined, UI_LEGACY[name] || 'menu');
}

// ---- music director state (pass the previous result back as prevState) ----
const GAME = { stage: 1, boss_intro: 1, boss_p1: 1, boss_p2: 1, clear: 1, victory: 1, defeat: 1 };
const INTRO_TICKS = 132, LOW_IN = 0.25, LOW_OUT = 0.3; // intro: 2.2 s after the boss appears
const STING_FB = { stage_start: 'stage', stage_clear: 'clear', victory: 'victory', gameover: 'bossdown' };
const STING_CH = { stage_start: ['music:stinger:stage_start'], stage_clear: ['music:stinger:stage_clear'], victory: ['music:stinger:victory'], gameover: ['music:stinger:gameover'] };
const CH_MENU = ['music:menu'], CH_FINALE = ['music:finale'], CH_LOW = ['derive:low_health'], CH_FIRE = ['derive:fire_lane'];
const MODS = [];
for (let m = 0; m < 16; m++) MODS.push(Object.freeze({ lowHealth: !!(m & 1), enrage: !!(m & 2), pause: !!(m & 4), wrong: !!(m & 8) }));
const SCRATCH = [];
// A chain's first sound as a shared frozen object, or null; kept per chain until the next init().
function one(chain, fb) {
  if (trace) trace.push(chain);
  let r = ONE.get(chain);
  if (r === undefined) { r = resolve(SCRATCH, chain, undefined, fb)[0] || null; SCRATCH.length = 0; ONE.set(chain, r && Object.freeze(r)); }
  return r;
}
function loopOf(key, chain) {
  const r = one(chain);
  let l = r && ONE.get(key);
  if (r && !l) ONE.set(key, l = Object.freeze(Object.assign({ key }, r)));
  return l || null;
}
function direct(view, prevState) {
  const v = view || NO_SNAP, pv = prevState || NO_SNAP, snap = v.snap || null, b = snap && snap.boss;
  let state = 'silent', stage = null, bi = null, phase = null, mode = null, introT = null, introSi = null;
  if (v.finale || (v.cut && snap && snap.mode === 'victory')) state = 'finale';
  else if (!v.screen || v.screen === 'loading') state = 'silent';
  else if (v.screen !== 'game') state = 'menu';
  else if (snap) {
    stage = snap.si | 0; mode = snap.mode || 'play';
    if (mode === 'gameover') state = 'defeat';
    else if (mode === 'victory') state = 'victory';
    else if (mode === 'clear') state = 'clear';
    else if (b) {
      bi = bossIdx(b.bi); phase = b.ph ? 1 : 0;
      if (b.st === 'dead' || b.hp <= 0) state = 'clear';
      else if (phase) state = 'boss_p2';
      else {
        introSi = stage;
        // First sight: the tick it appeared (walking in), else mid-fight (late join: no intro).
        introT = pv.introSi === stage && typeof pv.introT === 'number' ? pv.introT : b.st === 'enter' ? snap.t - (b.t | 0) : snap.t - INTRO_TICKS;
        state = b.st === 'enter' || snap.t - introT < INTRO_TICKS ? 'boss_intro' : 'boss_p1';
      }
    } else state = 'stage';
  }
  if (bi === null && stage !== null) bi = bossIdx(stage); // in 'stage': the boss to preload
  const inPlay = state === 'stage' || state === 'boss_intro' || state === 'boss_p1' || state === 'boss_p2';
  // Low health (own seats, up): enter below 25 %, leave above 30 % (AUDIO_SPEC §9).
  let lowHealth = false;
  if (inPlay && Array.isArray(v.mine)) {
    const ps = snap.players || NONE, was = !!(pv.mods && pv.mods.lowHealth);
    for (let k = 0; k < ps.length && !lowHealth; k++) {
      const p = ps[k], r = p.mh ? p.hp / p.mh : 1;
      if (v.mine.indexOf(p.s !== undefined ? p.s : k) >= 0 && p.st !== 'down' && p.st !== 'dead' && p.st !== 'out' && p.hp > 0 && (was ? r <= LOW_OUT : r < LOW_IN)) lowHealth = true;
    }
  }
  const enrage = !!(b && (state === 'boss_p1' || state === 'boss_p2') && b.hp > 0 && b.mh && b.hp / b.mh < 0.25);
  const wrong = stage === BAR && (state === 'stage' || state === 'boss_intro');
  const mods = MODS[(lowHealth ? 1 : 0) | (enrage ? 2 : 0) | (v.paused ? 4 : 0) | (wrong ? 8 : 0)];
  // Track ids (the engine crossfades), ambience bed, and this transition's stinger.
  const music = state === 'menu' ? one(CH_MENU, 'menu')
    : state === 'stage' || state === 'boss_intro' ? one(idx(M_STAGE, stage, 'music:stage:'), 'stage')
    : state === 'boss_p1' ? one(idx(M_P1, bi, 'music:boss_p1:'), 'boss')
    : state === 'boss_p2' ? one(idx(M_P2, bi, 'music:boss_p2:', 'music:boss_p1:'), 'boss')
    : state === 'victory' || state === 'finale' ? one(CH_FINALE) : null;
  const ambience = stage !== null && GAME[state] && state !== 'victory' ? one(idx(M_AMB, stage, 'music:ambience:')) : null;
  let stinger = null;
  if (state !== pv.state || mode !== pv.mode || stage !== pv.stage) {
    const st = state === 'stage' && (!GAME[pv.state] || pv.stage !== stage || pv.state === 'clear') ? 'stage_start'
      : mode === 'clear' && pv.mode !== 'clear' ? 'stage_clear'
      : state === 'victory' && pv.state !== 'victory' && pv.state !== 'finale' ? 'victory'
      : state === 'defeat' && pv.state !== 'defeat' ? 'gameover' : null;
    if (st) stinger = one(STING_CH[st], STING_FB[st]);
  }
  // Fighting a locked wave: no music of its own yet, a flag for the engine (and future assets).
  let combat = false;
  if (inPlay && snap.lock) for (const e of snap.enemies || NONE) if (!e.d) { combat = true; break; }
  const lo = lowHealth ? loopOf('low_health', CH_LOW) : null;
  const fi = inPlay && snap.hz && snap.hz.length > 0 ? loopOf('fire_lane', CH_FIRE) : null;
  const set = (lo ? 1 : 0) | (fi ? 2 : 0);
  const loops = SETS[set] || (SETS[set] = Object.freeze(lo && fi ? [lo, fi] : lo ? [lo] : fi ? [fi] : []));
  return { state, stage, family: bi !== null ? family(bi) : null, take: bi !== null ? take(bi) : null, phase, bi, mode, introT, introSi, mods, combat, music, ambience, stinger, loops };
}

const api = {
  init, route, derive, ui, direct, family, take, UI_ALIAS,
  has: key => !!IDX[key],
  // Test hook: trace(true) collects the chains handed to the resolver; trace() returns them.
  trace(on) { const t = trace; trace = on ? [] : null; return t; },
};
root.CoopAudioEvents = api;
if (typeof module !== 'undefined') module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
