// Sproto Coop Battle — audio event router, snapshot deriver, music director state. Client only,
// pure, never authoritative; the server sim never loads it. Ids: sound_manifest.json `triggers`.
// Rules: docs/audio/SOUND_ARCHITECTURE.md §4.6-4.8. Results: {id, x} or {id: null, fallback, x}.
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
// Moments with no manifest sound yet: legacy synth meanwhile (null = silent).
const LEGACY = { 'derive:boss_enrage': 'warn', 'derive:boss_mark': null };
const UI_ALIAS = { open: 'pause', close: 'back', tick: 'move', reward: 'payout', story: 'dialogue' };
const UI_LEGACY = { error: 'hurt', join: 'join', connect: 'join', reward: 'coin', payout: 'coin', unlock: 'coin', relic: 'coin', new_best: 'coin' };

let IDX = {}, BY = {}, trace = null;
function init(manifest) {
  IDX = {}; BY = {};
  for (const s of manifest && Array.isArray(manifest.sounds) ? manifest.sounds : []) {
    if (!s || typeof s.id !== 'string') continue;
    BY[s.id] = s;
    for (const t of s.triggers || []) (IDX[t] || (IDX[t] = [])).push(s.id);
  }
  return api;
}
// The first chain key with manifest ids wins (all its ids, layered). Else the legacy synth key:
// `fb`, LEGACY, or the name of the chain's first `ev:` key.
function put(out, chain, x, fb) {
  if (trace) trace.push(chain);
  for (const k of chain) {
    const l = IDX[k];
    if (l) { for (const id of l) out.push(x === undefined ? { id } : { id, x }); return out; }
  }
  let leg = fb;
  if (leg === undefined) leg = LEGACY[chain[0]];
  if (leg === undefined) for (const k of chain) if (k.slice(0, 3) === 'ev:') { leg = k.split(':')[1]; break; }
  if (leg) out.push(x === undefined ? { id: null, fallback: leg } : { id: null, fallback: leg, x });
  return out;
}

// ---- snapshot helpers ----
const human = c => !!c && c !== 'none' && c !== 'cpu';
function near(list, x, max) {
  let best = null, d = max === undefined ? Infinity : max;
  for (const o of list || []) { const k = Math.abs(o.x - x); if (k <= d) { d = k; best = o; } }
  return best;
}
const idSet = list => { const s = new Set(); for (const o of list || []) s.add(o.id); return s; };
// Freshness window: the gap since the previous snapshot (1..6 ticks normally), 3..30 ticks.
function ctx(s, prev) {
  const dt = prev && s.t >= prev.t ? s.t - prev.t : 2;
  return { s, dt, win: Math.min(30, Math.max(3, dt + 1)), fxIds: prev ? idSet(prev.fx) : null };
}
const freshFx = c => (c.s.fx || []).filter(f => f.t <= c.win && (!c.fxIds || !c.fxIds.has(f.id)));
const entered = (o, st, c) => o && o.st === st && o.t <= c.win;
const swingCls = p => (p.cl && p.cl !== 'fighter' ? (p.cl === 'ranged' ? null : 'r') : FIGHTER_SWING[p.w | 0]);
const ATTACKS = ['attack', 'dashatk', 'jumpatk', 'slam', 'special', 'throw', 'grab'];
const swingChain = p => (swingCls(p) ? ['derive:swing_' + SWING[swingCls(p)], 'ev:swing'] : ['ev:swing']);
const eswingChain = e => (E_MELEE[e.w] ? ['derive:eswing_' + E_MELEE[e.w], 'ev:eswing'] : ['ev:eswing']);
const warnChain = e => (e && E_SHOT_BY_W[e.w] ? ['derive:warn_' + E_SHOT_BY_W[e.w].replace('arrow', 'bow'), 'ev:warn'] : ['ev:warn']);

function bossFireChain(b) {
  if (!b) return ['ev:bossfire'];
  const fam = family(b.bi);
  if (fam === 'bar' || b.ba !== undefined) return [b.ph ? 'ev:bossfire:marlin:' + Math.min(2, b.ba | 0) : 'ev:bossfire:bar:' + (b.ba | 0), 'ev:bossfire:bar', 'ev:bossfire'];
  const shot = ['ev:bossfire:' + fam, 'ev:bossfire'];
  return b.mi ? ['derive:boss_missile'].concat(shot) : b.ar === 3 && b.row === 1 ? ['derive:boss_bomb_lob'].concat(shot) : shot;
}
// Per fresh impact fx: {chain, x}, or null for a thinned death boom.
function booms(c) {
  const s = c.s, b = s.boss, res = [];
  for (const f of freshFx(c)) {
    const bi = bossIdx(f.bi !== undefined ? f.bi : b ? b.bi : s.si);
    let ch = null;
    if (f.k === 'bossSpecialImpact') ch = 'derive:boss_special:' + bi;
    else if (f.k === 'bossImpact') ch = f.z === 10 && b && b.st === 'signature' ? 'derive:boss_signature:' + bi : f.z === 8 ? (bi === BAR ? 'derive:bar_mug_land' : 'derive:boss_bomb_land') : 'derive:boss_missile_boom';
    else if (f.k === 'nova') ch = b && b.st === 'sweep' ? 'derive:boss_sweep_hit' : null;
    else if (f.k === 'ring') ch = near((s.players || []).filter(q => q.st === 'land'), f.x, 30) ? 'derive:slam' : null;
    else if (f.k === 'boom') {
      if (b && b.st === 'dead') {
        // Death chain: a boom every 7 ticks, thinned to every 21 (max 6).
        const at = b.t - (f.t - 1);
        if (!(at > 0 && at % 21 === 0 && at <= 126)) { res.push(null); continue; }
        ch = 'derive:boss_death_boom';
      } else ch = f.sm ? 'derive:ufo_eject' : f.z === 6 ? 'derive:meteor_hit' : f.z === 10 ? 'derive:ufo_ball_boom' : f.z === 20 && b ? 'derive:boss_wall_hit' : null;
    }
    if (ch) res.push({ chain: [ch], x: f.x });
  }
  return res;
}
function powerChains(s) {
  const text = s.banner && s.banner.text || '';
  const kind = /STORM/.test(text) ? 'derive:power_storm' : /METEOR/.test(text) ? 'derive:meteor_fall' : /LIGHTNING/.test(text) ? 'derive:lightning' : null;
  return kind ? [['derive:power_use', 'ev:transform'], [kind]] : [['derive:power_use', 'ev:transform']];
}

// ---- router: one sim event (name or name:x) + latest snapshot (+ the one before) -> sounds ----
function route(name, snap, prevSnap) {
  const out = [];
  if (typeof name !== 'string' || !name) return out;
  const i = name.indexOf(':'), ev = i < 0 ? name : name.slice(0, i);
  const xn = i < 0 ? NaN : Number(name.slice(i + 1)), x = Number.isFinite(xn) ? xn : undefined;
  const s = snap || {}, pv = prevSnap || null, c = ctx(s, pv), ps = s.players || [], b = s.boss;
  const prevP = k => (pv && pv.players ? pv.players[k] : null);
  const freshP = st => { let best = null; for (const p of ps) if (entered(p, st, c) && (!best || p.t < best.t)) best = p; return best; };
  const fxOf = (k, test) => freshFx(c).filter(f => f.k === k && (!test || test(f)));
  const at = o => (o ? o.x : x);
  const P = (chain, px, fb) => put(out, chain, px, fb);
  switch (ev) {
    case 'jump': { const d = freshP('dash'); return d ? P(['derive:dash', 'ev:jump'], d.x) : P(['ev:jump'], at(freshP('jump'))); }
    case 'swing': {
      let p = null;
      for (const q of ps) if (/^(attack|dashatk|jumpatk|slam|grab)$/.test(q.st) && q.t <= c.win && (!p || q.t < p.t)) p = q;
      return P(p && p.st === 'grab' ? ['derive:grab', 'ev:swing'] : p && p.st === 'attack' ? swingChain(p) : ['ev:swing'], at(p));
    }
    case 'hit': {
      if (x === undefined) { const k = ps.filter(p => p.kn)[0]; return P(k ? ['derive:knee', 'ev:hit'] : ['derive:crate_hit', 'ev:hit'], at(k)); }
      // A Shadow damaged at x: the weapon / shot impact over the manifest's enemy hurt layer.
      let impact = null;
      const shot = near(freshFx(c).filter(f => /-hit$/.test(f.k)), x, 60);
      if (shot) impact = shot.k === 'arrow-hit' ? 'derive:arrow_hit' : 'derive:magic_hit';
      else {
        const p = near(ps.filter(q => ATTACKS.indexOf(q.st) >= 0), x, 140);
        if (p && p.st === 'attack') impact = p.cb === 3 ? 'derive:finisher' : swingCls(p) ? 'derive:hit_' + IMPACT[swingCls(p)] : null;
      }
      if (!impact || !IDX[impact]) return P(['ev:hit'], x);
      P([impact], x);
      for (const id of IDX['ev:hit'] || []) if (BY[id].group === 'enemy') out.push({ id, x });
      return out;
    }
    case 'throw': {
      if (x === undefined) return P(['derive:player_throw', 'ev:throw'], at(freshP('throw')));
      const e = near((s.enemies || []).filter(q => q.st === 'ranged'), x, 24);
      return P(e && E_SHOT_BY_W[e.w] ? ['derive:shot_' + E_SHOT_BY_W[e.w], 'ev:throw'] : ['ev:throw'], x);
    }
    case 'warn': {
      const e = near((s.enemies || []).filter(q => q.st === 'ranged'), x === undefined ? 0 : x, x === undefined ? Infinity : 24);
      return P(warnChain(e), x === undefined ? at(e) : x);
    }
    case 'eswing': {
      let e = null;
      for (const q of s.enemies || []) if (entered(q, 'attack', c) && (!e || q.t < e.t)) e = q;
      return P(e ? eswingChain(e) : ['ev:eswing'], at(e));
    }
    case 'shield': {
      for (let k = 0; k < ps.length; k++) { const q = prevP(k); if (q && (ps[k].pa || 0) > (q.pa || 0)) return P(['derive:parry', 'ev:shield'], ps[k].x); }
      const parry = fxOf('parry')[0];
      if (parry) return P(['derive:parry', 'ev:shield'], parry.x);
      if ((pv && pv.god && !s.god) || (s.banner && s.banner.text === 'GOD MODE OFF' && s.banner.t >= 88)) return P(['derive:god_off', 'ui:toggle', 'ev:shield']);
      for (const f of fxOf('shield')) {
        const u = near(ps.filter(p => p.st === 'ufo'), f.x, 24);
        if (u) return P(['derive:ufo_shield_hit', 'ev:shield'], u.x);
        if (near(s.enemies, f.x, 6)) return P(['derive:guard_hit', 'ev:shield'], f.x);
        const blk = near(ps.filter(p => p.st === 'block' || p.st === 'down'), f.x, 6);
        if (blk) return P(['derive:block_chip', 'ev:shield'], blk.x);
      }
      const raised = freshP('block');
      if (raised) return P(['derive:block', 'ev:shield'], raised.x);
      const spark = fxOf('spark', f => f.z > 0)[0];
      return P([spark ? 'derive:deflect' : 'derive:block', 'ev:shield'], at(spark));
    }
    case 'boom': {
      const list = booms(c);
      if (list[0] === null) return out; // a thinned boss death boom
      const hit = list.filter(Boolean)[0];
      return hit ? P(hit.chain, hit.x, 'boom') : P(['ev:boom'], x);
    }
    case 'heal': { const sn = fxOf('text', f => f.tx === '+40')[0]; return P([sn ? 'derive:snack' : 'derive:mend', 'ev:heal'], at(sn)); }
    case 'coin': { const sv = fxOf('text', f => / SAVED$/.test(f.tx || ''))[0]; return P([sv ? 'derive:power_saved' : 'derive:gem', 'ev:coin'], at(sv)); }
    case 'ufo': {
      const godOn = pv ? !pv.god && s.god : s.god && s.banner && s.banner.text === 'GOD MODE ON' && s.banner.t >= 88;
      return godOn ? P(['derive:god_on', 'ui:toggle', 'ev:ufo']) : P(['derive:ufo_pickup', 'ev:ufo'], at(freshP('ufo')));
    }
    case 'transform': {
      if (b && b.st === 'transform' && b.t < 10) {
        P(['ev:transform:boss', 'ev:transform'], b.x);
        return bossIdx(b.bi) === BAR ? P(['derive:bar_transform'], b.x) : out;
      }
      const p = freshP('special');
      for (const ch of powerChains(s)) P(ch, at(p));
      return out;
    }
    // A game over (no boss dying) is the director's 'gameover' stinger.
    case 'bossdown': return s.mode === 'gameover' || !b || b.st !== 'dead' ? out : P(['ev:bossdown:boss', 'ev:bossdown'], b.x);
    case 'charge': return b && TELEGRAPH[b.st] ? P([TELEGRAPH[b.st]], b.x) : out;
    case 'bossfire': return P(bossFireChain(b), b ? b.x : x);
    case 'bossin':
      P(['ev:bossin'], b ? b.x : x);
      return (b ? bossIdx(b.bi) : s.si) === BAR ? P(['derive:bar_intro'], b ? b.x : x) : out;
    case 'ko':
      for (let k = 0; k < ps.length; k++) {
        const q = prevP(k), p = ps[k];
        if (p.st === 'dead' && (q ? q.st !== 'dead' : p.t <= c.win)) return P(['derive:player_ko', 'ev:ko'], p.x, 'ko');
      }
      return P(['ev:ko'], x);
    // Stage start / clear / victory are director stingers (direct().stinger).
    case 'stage': case 'clear': case 'victory': return out;
    default: return P(['ev:' + ev], x);
  }
}

// ---- deriver: two consecutive view snapshots -> moments no sim event marks; with
// opts.events === false (banked: no events) also the ev:* equivalents. ----
const MAX_PER_ID = 2, MAX_OUT = 14;
function derive(prevSnap, snap, opts) {
  const out = [];
  if (!snap || !prevSnap || !(snap.t > prevSnap.t)) return out;
  const banked = !!opts && opts.events === false, mine = opts && Array.isArray(opts.mine) ? opts.mine : null;
  const s = snap, Q = prevSnap, c = ctx(s, Q), dt = c.dt;
  const cont = dt <= 90 && s.si === Q.si; // no entity edges across a stage change or a long gap
  const cross = (a, z, n) => Math.floor(a / n) !== Math.floor(z / n);
  const E = (chain, x, fb) => put(out, chain, x, fb);
  const b = s.boss, a = Q.boss;
  if (cont) {
    const ps = s.players || [], qs = Q.players || [];
    for (let k = 0; k < ps.length; k++) {
      const p = ps[k], q = qs[k];
      if (!q) continue;
      if (human(p.c) !== human(q.c)) E([human(p.c) ? 'derive:seat_join' : 'derive:seat_leave'], p.x);
      if (p.c === 'none' || p.st === 'out') continue;
      const own = mine ? mine.indexOf(p.s !== undefined ? p.s : k) >= 0 : human(p.c);
      const into = st => p.st === st && (q.st !== st || p.t < q.t) && p.t <= c.win;
      if (into('land') && q.st !== 'slam') E(['derive:land'], p.x);
      if (own && p.st === 'idle' && p.z === 0 && Math.abs(p.x - q.x) + Math.abs(p.y - q.y) >= 0.6 * dt && cross(Q.t, s.t, 20)) E(['derive:footstep'], p.x);
      if (own && q.ac > 0 && p.ac === 0 && p.cl && p.cl !== 'fighter') E(['derive:ability_ready'], p.x);
      if (p.st === 'down' && q.st === 'down' && p.dt <= 180 && cross(q.dt, p.dt, 60)) E(['derive:down_countdown'], p.x);
      if (p.st === 'down' && Math.floor((p.rv || 0) / 14) > Math.floor((q.rv || 0) / 14)) E(['derive:revive_progress'], p.x);
      if (!banked) continue;
      if ((p.pa || 0) > (q.pa || 0)) E(['derive:parry', 'ev:shield'], p.x);
      else if (into('block')) E(['derive:block', 'ev:shield'], p.x);
      else if (p.st === 'block' && p.hp < q.hp) E(['derive:block_chip', 'ev:shield'], p.x);
      if (p.st === 'ufo' && (p.us | 0) < (q.us | 0)) E(['derive:ufo_shield_hit', 'ev:shield'], p.x);
      if (into('dash')) E(['derive:dash', 'ev:jump'], p.x);
      if (into('jump') && p.z < 60 && q.st !== 'ufo') E(['ev:jump'], p.x);
      if (into('attack')) E(swingChain(p), p.x);
      else if (into('dashatk') || into('jumpatk') || into('slam')) E(['ev:swing'], p.x);
      if (into('grab')) E(['derive:grab', 'ev:swing'], p.x);
      if (into('throw')) E(['derive:player_throw', 'ev:throw'], p.x);
      if (p.kn && !q.kn) E(['derive:knee', 'ev:hit'], p.x);
      if (into('special') && !(s.banner && s.banner.power)) E(['ev:special'], p.x);
      if (into('down')) E(['ev:down'], p.x);
      else if (into('dead')) E(['derive:player_ko', 'ev:ko'], p.x, 'ko');
      else if (p.hp < q.hp && p.st !== 'block') E(['ev:hurt'], p.x);
      if (q.st === 'down' && p.st !== 'down' && p.st !== 'dead') E(['ev:revive'], p.x);
      if ((p.l | 0) < (q.l | 0) && p.st !== 'dead') E(['ev:respawn'], p.x);
    }
    const prevE = {};
    for (const e of Q.enemies || []) prevE[e.id] = e;
    let spawned = 0, hits = 0;
    for (const e of s.enemies || []) {
      const q = prevE[e.id];
      if (!q) { if (!spawned++) E(['derive:enemy_spawn'], e.x); continue; }
      const into = st => e.st === st && (q.st !== st || e.t < q.t) && e.t <= c.win;
      if (q.el === 2 && e.el === 1) E(['derive:guard_break'], e.x);
      if (into('lying') && !e.d) E(['derive:enemy_knockdown'], e.x);
      if (!banked) continue;
      if (e.hp < q.hp && hits++ < 3) for (const r of route('hit:' + Math.round(e.x), s, Q)) out.push(r);
      if (into('lying') && e.d) E(['derive:enemy_death', 'ev:ko'], e.x);
      if (into('attack')) E(eswingChain(e), e.x);
      if (into('ranged')) E(warnChain(e), e.x);
    }
    const prevPr = {};
    for (const r of Q.projs || []) prevPr[r.id] = r;
    let bossShot = false;
    for (const r of s.projs || []) {
      const q = prevPr[r.id];
      if (q && r.k === 'boss' && r.ba === 3 && q.z > 3 && r.z <= 3) E(['derive:bar_cup_bounce'], r.x);
      if (q || !banked) continue;
      if (CLASS_SHOT[r.k]) E(CLASS_SHOT[r.k], r.x);
      else if (E_SHOT[r.k]) E(['derive:shot_' + E_SHOT[r.k], 'ev:throw'], r.x);
      else if (r.k === 'laser' || r.k === 'ball') E(['ev:' + r.k], r.x);
      else if (r.k === 'boss' && !bossShot) { bossShot = true; E(bossFireChain(b), b ? b.x : r.x); }
    }
    if (banked) {
      const now = idSet(s.items);
      for (const it of Q.items || []) if (!now.has(it.id) && ITEM[it.k]) E(ITEM[it.k], it.x);
    }
    for (const f of freshFx(c)) {
      if (f.k === 'mark') E(['derive:boss_mark'], f.x);
      else if (banked && f.k === 'class-heal') E(['derive:mend', 'ev:heal'], f.x);
      else if (banked && f.k === 'shield' && near(s.enemies, f.x, 6)) E(['derive:guard_hit', 'ev:shield'], f.x);
    }
    if (banked) for (const h of booms(c)) if (h) E(h.chain, h.x, 'boom');
    if (b && a) {
      const fam = family(b.bi);
      const into = st => b.st === st && (a.st !== st || b.t < a.t) && b.t <= c.win;
      if (b.st === 'enter' && a.st === 'enter' && cross(a.t, b.t, 20)) E(['derive:boss_enter_step:' + fam, 'derive:boss_enter_step'], b.x);
      if (b.st === 'idle' && Math.abs(b.x - a.x) + Math.abs(b.y - a.y) > 0.3 && cross(Q.t, s.t, 9)) E(['derive:boss_step:' + fam, 'derive:boss_step'], b.x);
      if (into('fire')) E(['derive:boss_fire_windup:' + fam, 'derive:boss_fire_windup'], b.x);
      const wind = b.ar === 1 ? 36 : 24; // charger winds up longer
      if (b.st === 'charge' && b.t >= wind && (a.st === 'charge' ? a.t < wind : b.t - dt < wind)) E(['derive:boss_charge_rush'], b.x);
      if (b.su !== undefined && b.su !== null && (a.su === undefined || a.su === null || b.su < a.su)) E(['derive:boss_summon'], b.x);
      if (b.st === 'transform') {
        const from = a.st === 'transform' ? a.t : -1;
        const tick = (list, key) => { for (const k of list) if (from < k && b.t >= k) E([key], b.x); };
        tick(TF_KEYS, 'derive:transform_key'); tick(TF_PULSE, 'derive:transform_pulse'); tick(TF_JETS, 'derive:transform_jet');
      }
      if (b.hp > 0 && b.mh && b.hp / b.mh < 0.25 && a.hp / a.mh >= 0.25) E(['derive:boss_enrage'], b.x);
      if (banked) {
        if (b.hp < a.hp) E(['ev:bosshit'], b.x);
        for (const st in TELEGRAPH) if (into(st)) E([TELEGRAPH[st]], b.x);
        if ((b.ph | 0) > (a.ph | 0)) { E(['ev:transform:boss', 'ev:transform'], b.x); if (bossIdx(b.bi) === BAR) E(['derive:bar_transform'], b.x); }
        if (b.st === 'dead' && a.st !== 'dead') E(['ev:bossdown:boss', 'ev:bossdown'], b.x);
      }
    }
  }
  if (banked) {
    if (b && !a && s.mode === 'play') for (const r of route('bossin', s, Q)) out.push(r);
    if (s.mode === 'play' && !b && s.lock && !Q.lock && cont) E(['ev:wave']);
    const nb = s.banner, ob = Q.banner;
    const changed = nb && (!ob || ob.text !== nb.text || ob.sub !== nb.sub || !!ob.arrow !== !!nb.arrow);
    if (changed && nb.arrow) E(['ev:go']);
    if (changed && nb.power) for (const ch of powerChains(s)) E(ch);
    if (!!s.god !== !!Q.god) E(s.god ? ['derive:god_on', 'ui:toggle', 'ev:ufo'] : ['derive:god_off', 'ui:toggle', 'ev:shield']);
  }
  const n = {};
  return out.filter(r => (n[r.id || r.fallback] = (n[r.id || r.fallback] || 0) + 1) <= MAX_PER_ID).slice(0, MAX_OUT);
}

// ---- UI ----
function ui(name) {
  if (typeof name !== 'string' || !name) return [];
  const chain = ['ui:' + name];
  if (UI_ALIAS[name]) chain.push('ui:' + UI_ALIAS[name]);
  return put([], chain, undefined, UI_LEGACY[name] || 'menu').map(r => (r.id ? { id: r.id } : { id: null, fallback: r.fallback }));
}

// ---- music director state (pass the previous result back as prevState) ----
const GAME = { stage: 1, boss_intro: 1, boss_p1: 1, boss_p2: 1, clear: 1, victory: 1, defeat: 1 };
const INTRO_TICKS = 132; // 2.2 s after the boss appears
const STING_FB = { stage_start: 'stage', stage_clear: 'clear', victory: 'victory', gameover: 'bossdown' };
const one = (chain, fb) => put([], chain, undefined, fb)[0] || null;
function direct(view, prevState) {
  const v = view || {}, pv = prevState || {}, snap = v.snap || null, b = snap && snap.boss;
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
  let lowHealth = false;
  if (inPlay && Array.isArray(v.mine)) {
    (snap.players || []).forEach((p, k) => {
      if (v.mine.indexOf(p.s !== undefined ? p.s : k) >= 0 && p.st !== 'down' && p.st !== 'dead' && p.st !== 'out' && p.hp > 0 && p.mh && p.hp / p.mh < 0.25) lowHealth = true;
    });
  }
  const mods = {
    lowHealth,
    enrage: !!(b && (state === 'boss_p1' || state === 'boss_p2') && b.hp > 0 && b.mh && b.hp / b.mh < 0.25),
    pause: !!v.paused,
    wrong: stage === BAR && (state === 'stage' || state === 'boss_intro'),
  };
  // Track ids (the engine crossfades), ambience bed, and this transition's stinger.
  const music = state === 'menu' ? one(['music:menu'], 'menu')
    : state === 'stage' || state === 'boss_intro' ? one(['music:stage:' + stage], 'stage')
    : state === 'boss_p1' ? one(['music:boss_p1:' + bi], 'boss')
    : state === 'boss_p2' ? one(['music:boss_p2:' + bi, 'music:boss_p1:' + bi], 'boss')
    : state === 'victory' || state === 'finale' ? one(['music:finale']) : null;
  const ambience = stage !== null && GAME[state] && state !== 'victory' ? one(['music:ambience:' + stage]) : null;
  let stinger = null;
  if (state !== pv.state || mode !== pv.mode || stage !== pv.stage) {
    const st = state === 'stage' && (!GAME[pv.state] || pv.stage !== stage || pv.state === 'clear') ? 'stage_start'
      : mode === 'clear' && pv.mode !== 'clear' ? 'stage_clear'
      : state === 'victory' && pv.state !== 'victory' && pv.state !== 'finale' ? 'victory'
      : state === 'defeat' && pv.state !== 'defeat' ? 'gameover' : null;
    if (st) stinger = one(['music:stinger:' + st], STING_FB[st]);
  }
  const loops = [];
  const loop = (key, on) => { const r = on && one(['derive:' + key]); if (r) loops.push(Object.assign({ key }, r)); };
  loop('low_health', lowHealth);
  loop('fire_lane', inPlay && snap.hz && snap.hz.length > 0);
  return { state, stage, family: bi !== null ? family(bi) : null, take: bi !== null ? take(bi) : null, phase, bi, mode, introT, introSi, mods, music, ambience, stinger, loops };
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
