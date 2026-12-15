// Audio coverage (AUDIO_SPEC §8) against the real public/audio/sound_manifest.json:
// - every sound marked present has its files (both formats, every variant) under public/;
// - every sim event (scanned from sim.js / combat.js) routes to a manifest id, or is on IGNORE;
// - every trigger chain the router / deriver / ui / director can produce resolves to a manifest id,
//   or its first key is on IGNORE (it then plays the legacy synth or nothing);
// - every manifest trigger is reachable from some chain, or is on KNOWN_UNREACHABLE.
// CHAINS is checked for honesty twice: every trigger literal in audio-events.js must appear in it,
// and every chain traced while driving the router over many snapshots must be listed.
// Sounds still missing (present: false) are reported as a count, not a failure: assets are arriving.
'use strict';

const assert = require('assert');
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
globalThis.window = {};
require(path.join(ROOT, 'public', 'js', 'audio-events.js'));
const AE = globalThis.window.CoopAudioEvents;
const manifest = JSON.parse(fs.readFileSync(path.join(ROOT, 'public', 'audio', 'sound_manifest.json'), 'utf8'));
AE.init(manifest);
const BY = new Map(manifest.sounds.map(s => [s.id, s]));

// Chains whose first key may have no manifest sound, on purpose.
const IGNORE = {
  'ev:stage': 'director stinger music:stinger:stage_start (direct().stinger)',
  'ev:clear': 'director stinger music:stinger:stage_clear',
  'ev:victory': 'director stinger music:stinger:victory',
  'ev:charge': 'silent unless the boss is in a telegraph state; then derive:boss_*_windup/_warn',
  'ev:bossdown': 'game over: director stinger music:stinger:gameover; the final blow is ev:bossdown:boss',
  'ev:boom': 'an impact no fresh fx explains: legacy synth "boom"',
  'ev:bossfire': 'no boss in the snapshot: legacy synth "bossfire"',
  'ev:throw': 'MANIFEST SUGGESTION: a Shadow shot whose shooter is not in the snapshot (rare); legacy synth "throw"',
  'ev:eswing': 'MANIFEST SUGGESTION: a Shadow swing with no attacker in the snapshot (rare); legacy synth "eswing"',
};
// Manifest triggers no chain produces.
const KNOWN_UNREACHABLE = {
  'derive:launcher': 'the snapshot cannot tell a launcher (cb 2) from combo hit 2; sfx_hit_finisher stays reachable through derive:finisher',
};

// ---- every chain the module can hand to its resolver (mirror of audio-events.js) ----
const FAMILY = ['mecha', 'blade', 'mecha', 'uncanny', 'artillery', 'blade', 'mecha', 'artillery', 'uncanny', 'blade', 'blade', 'mecha', 'bar'];
const CHAINS = [];
const add = (...c) => CHAINS.push(c);
const each = (str, f) => str.split(' ').forEach(f);
each('jump swing hit special throw warn eswing laser ball hurt down revive respawn ko crate bowfire orbcast magicbolt bosshit bossin boom wave go bossfire', e => add('ev:' + e));
add('ev:transform:boss', 'ev:transform'); add('ev:bossdown:boss', 'ev:bossdown');
each('dash:jump grab:swing player_throw:throw knee:hit crate_hit:hit parry:shield block:shield block_chip:shield deflect:shield guard_hit:shield ' +
  'ufo_shield_hit:shield snack:heal mend:heal gem:coin power_saved:coin ufo_pickup:ufo power_use:transform player_ko:ko enemy_death:ko ' +
  'power_shot:bowfire healer_bolt:magicbolt', p => { const [d, e] = p.split(':'); add('derive:' + d, 'ev:' + e); });
add('derive:god_on', 'ui:toggle', 'ev:ufo'); add('derive:god_off', 'ui:toggle', 'ev:shield');
each('arrow_hit magic_hit finisher hit_cut hit_blunt power_storm meteor_fall lightning land footstep ability_ready down_countdown revive_progress ' +
  'seat_join seat_leave enemy_spawn enemy_knockdown guard_break slam meteor_hit ufo_eject ufo_ball_boom boss_missile_boom boss_bomb_land bar_mug_land ' +
  'boss_sweep_hit boss_wall_hit boss_death_boom bar_intro bar_transform bar_cup_bounce boss_charge_rush boss_summon transform_key transform_pulse ' +
  'transform_jet boss_enrage boss_mark low_health fire_lane boss_charge_windup boss_sweep_warn boss_signature_warn boss_special_warn', d => add('derive:' + d));
each('cut weight turn thrust', k => add('derive:swing_' + k, 'ev:swing'));
each('club knife pike', k => add('derive:eswing_' + k, 'ev:eswing'));
each('knife bow bolt twin', k => add('derive:warn_' + k, 'ev:warn'));
each('knife arrow bolt twin', k => add('derive:shot_' + k, 'ev:throw'));
for (let i = 0; i < 13; i++) {
  const f = FAMILY[i];
  each('boss_step boss_enter_step boss_fire_windup', d => add('derive:' + d + ':' + f, 'derive:' + d));
  if (f !== 'bar') {
    add('ev:bossfire:' + f, 'ev:bossfire');
    add('derive:boss_missile', 'ev:bossfire:' + f, 'ev:bossfire'); add('derive:boss_bomb_lob', 'ev:bossfire:' + f, 'ev:bossfire');
    add('derive:boss_signature:' + i); add('derive:boss_special:' + i);
  }
  each('stage ambience boss_p1', m => add('music:' + m + ':' + i));
  add('music:boss_p2:' + i, 'music:boss_p1:' + i);
}
for (let k = 0; k < 5; k++) add('ev:bossfire:bar:' + k, 'ev:bossfire:bar', 'ev:bossfire');
for (let k = 0; k < 3; k++) add('ev:bossfire:marlin:' + k, 'ev:bossfire:bar', 'ev:bossfire');
each('menu finale stinger:stage_start stinger:stage_clear stinger:victory stinger:gameover', m => add('music:' + m));
const UI = 'move confirm back error toggle page pause join leave connect disconnect reconnecting type dialogue unlock relic new_best payout boot';
each(UI, u => add('ui:' + u));
for (const k in AE.UI_ALIAS) add('ui:' + k, 'ui:' + AE.UI_ALIAS[k]);
const CHAIN_SET = new Set(CHAINS.map(c => JSON.stringify(c)));
const KEYS = new Set([].concat(...CHAINS));

// ---- 1. files of present sounds; tempo and fallback in either manifest form (AUDIO_SPEC §9) ----
// music: {bpm, beatsPerBar, bars, loopSeconds} (new) or tempo (old); fallback "synth:<key>",
// "legacy:<key>" (new) or a bare key (old), or null.
const tempoOf = s => s.music || s.tempo || null;
const fallbackOf = s => (typeof s.fallback === 'string' ? s.fallback.replace(/^(synth|legacy):/, '') : null);
const missing = [];
let filesChecked = 0;
for (const s of manifest.sounds) {
  assert.ok(Array.isArray(s.files) && s.files.length >= 2, s.id + ' lists files');
  for (const fmt of manifest.formats || ['ogg', 'm4a']) assert.ok(s.files.some(f => f.endsWith('.' + fmt)), s.id + ' lists a .' + fmt + ' file');
  const tempo = tempoOf(s);
  if (tempo) assert.ok(tempo.bpm > 0 && tempo.beatsPerBar > 0 && tempo.loopSeconds > 0, s.id + ' has a usable tempo');
  if (s.fallback != null) assert.ok(/^[a-z_]+(:[a-z_]+)?$/.test(fallbackOf(s) || ''), s.id + ' fallback names a synth key: ' + s.fallback);
  const all = s.files.concat(...(s.variantFiles || []).map(v => (Array.isArray(v) ? v : [v])));
  if (!s.present) { missing.push(s.id); continue; }
  for (const f of all) {
    filesChecked++;
    const p = path.join(ROOT, 'public', f);
    assert.ok(fs.existsSync(p) && fs.statSync(p).size > 0, s.id + ' is marked present but ' + f + ' is missing or empty');
  }
}

// ---- 2. sim events ----
function simEvents() {
  const names = new Set();
  for (const file of ['sim.js', 'combat.js']) {
    const src = fs.readFileSync(path.join(ROOT, 'public', 'js', file), 'utf8');
    const re = /\bev\(\s*state\s*,([^;]*?)\)\s*[;}]|events\.push\(([^;]*?)\)\s*;/g;
    let m;
    while ((m = re.exec(src))) {
      const arg = m[1] || m[2];
      const lit = /(===|!==|==|!=)?\s*'([a-z]+)'/g;
      let q;
      while ((q = lit.exec(arg))) if (!q[1]) names.add(q[2]);
    }
  }
  return names;
}
const SIM = simEvents();
for (const e of ['stage', 'hit', 'shield', 'boom', 'bossfire', 'bossdown', 'transform', 'charge', 'bowfire', 'orbcast', 'magicbolt', 'ufo', 'victory']) {
  assert.ok(SIM.has(e), 'the sim scan finds ' + e);
}
assert.ok(!SIM.has('ranged'), 'comparison literals are not event names');

// Snapshots that drive every branch of the router.
const player = o => Object.assign({ s: 0, c: 'key0', x: 100, y: 50, z: 0, hp: 100, mh: 100, l: 2, st: 'idle', t: 40, cb: 0, kn: 0, dt: 0, rv: 0, us: 0, pa: 0, cl: 'fighter', w: 0, ac: 0 }, o);
const enemy = o => Object.assign({ id: 50, w: 0, x: 140, y: 50, z: 0, st: 'walk', t: 40, hp: 40, mh: 40, d: 0, el: 0 }, o);
const boss = o => Object.assign({ bi: 0, ph: 0, hp: 4000, mh: 4000, x: 450, y: 60, st: 'idle', t: 40, row: 1, mi: 0, ar: 0, fl: 0 }, o);
const snap = o => Object.assign({ t: 1000, god: 0, mode: 'play', si: 0, camX: 0, lock: 0, banner: null, players: [player()], enemies: [], projs: [], items: [], fx: [], boss: null, hz: [] }, o);
const fx = o => Object.assign({ id: 900, x: 140, y: 50, z: 0, t: 1 }, o);
const SCENES = [snap(), snap({ mode: 'gameover' })];
for (let w = 0; w < 13; w++) SCENES.push(snap({ players: [player({ st: 'attack', t: 1, w, cb: w % 4 })], enemies: [enemy()] }));
for (const cl of ['mage', 'healer', 'ranged']) SCENES.push(snap({ players: [player({ st: 'attack', t: 1, cl, w: 20 })], enemies: [enemy()] }));
for (const st of ['dash', 'jump', 'grab', 'dashatk', 'throw', 'block', 'dead', 'ufo', 'special', 'land']) SCENES.push(snap({ players: [player({ st, t: 0, kn: st === 'grab' ? 1 : 0 })] }));
for (let w = 0; w < 7; w++) SCENES.push(snap({ enemies: [enemy({ w, st: 'ranged', t: 0 }), enemy({ id: 51, w, st: 'attack', t: 0 })] }));
for (const k of ['parry', 'spark', 'arrow-hit', 'mage-hit', 'class-heal']) SCENES.push(snap({ fx: [fx({ k, z: 20 })], enemies: [enemy()] }));
SCENES.push(snap({ fx: [fx({ k: 'shield', x: 140 })], enemies: [enemy()] }), snap({ fx: [fx({ k: 'shield', x: 100 })], players: [player({ st: 'block', t: 10 })] }));
SCENES.push(snap({ fx: [fx({ k: 'shield', x: 100 })], players: [player({ st: 'ufo', t: 10 })] }));
SCENES.push(snap({ god: 1, banner: { text: 'GOD MODE ON', t: 89 } }), snap({ banner: { text: 'GOD MODE OFF', t: 89 } }));
for (const tx of ['+40', 'STORM SAVED']) SCENES.push(snap({ fx: [fx({ k: 'text', tx })] }));
for (const text of ['SPROTO STORM!', 'METEOR RAIN!', 'CHAIN LIGHTNING!']) SCENES.push(snap({ banner: { text, t: 49, power: 1 } }));
for (const f of [{ k: 'boom', z: 6 }, { k: 'boom', z: 10 }, { k: 'boom', z: 30, sm: 1 }, { k: 'ring' }]) SCENES.push(snap({ fx: [fx(f)], players: [player({ st: 'land', t: 0, x: 140 })] }));
for (let bi = 0; bi < 13; bi++) {
  for (const st of ['idle', 'enter', 'charge', 'sweep', 'signature', 'special', 'fire']) SCENES.push(snap({ si: bi, boss: boss({ bi, st, t: 0, ph: st === 'signature' || st === 'special' ? 1 : 0 }) }));
  SCENES.push(snap({ si: bi, boss: boss({ bi, st: 'transform', t: 0, ph: 1 }) }), snap({ si: bi, boss: boss({ bi, st: 'dead', t: 21, hp: 0 }), fx: [fx({ k: 'boom', z: 50 })] }));
  SCENES.push(snap({ si: bi, boss: boss({ bi, st: 'fire', mi: 1, row: 3 }) }), snap({ si: bi, boss: boss({ bi, st: 'fire', ar: 3, row: 1 }) }));
  for (let ba = 0; ba < 5; ba++) for (const ph of [0, 1]) if (bi === 12) SCENES.push(snap({ si: 12, boss: boss({ bi, ba, ph, st: 'fire' }) }));
  if (bi !== 12) { // the bar boss has no phase-2 signature / special (sim.js startBossExtra)
    SCENES.push(snap({ si: bi, boss: boss({ bi, st: 'signature', ph: 1 }), fx: [fx({ k: 'bossImpact', z: 10, bi, ph: 1 })] }));
    SCENES.push(snap({ si: bi, boss: boss({ bi, st: 'special', ph: 1 }), fx: [fx({ k: 'bossSpecialImpact', z: 10, bi, ph: 1 })] }));
  }
  SCENES.push(snap({ si: bi, boss: boss({ bi, ar: 3 }), fx: [fx({ k: 'bossImpact', z: 8, bi })] }), snap({ si: bi, boss: boss({ bi }), fx: [fx({ k: 'bossImpact', z: 40, bi })] }));
  SCENES.push(snap({ si: bi, boss: boss({ bi, st: 'sweep', t: 36 }), fx: [fx({ k: 'nova' })] }), snap({ si: bi, boss: boss({ bi, st: 'idle', t: 0 }), fx: [fx({ k: 'boom', z: 20 })] }));
}

AE.trace(true);
const unrouted = [];
for (const e of SIM) {
  const probe = /^(hit|warn|throw)$/.test(e) ? [e, e + ':140'] : [e];
  let mapped = false;
  for (const name of probe) {
    for (const s of SCENES) {
      for (const r of AE.route(name, s, null)) {
        assert.ok(r.id ? BY.has(r.id) : typeof r.fallback === 'string', e + ' returned ' + JSON.stringify(r));
        if (r.id) mapped = true;
      }
    }
  }
  if (!mapped && !IGNORE['ev:' + e]) unrouted.push(e);
}
// Drive the deriver (banked and live) and the director too, so their chains are traced.
const pairs = [];
for (let k = 1; k < SCENES.length; k++) pairs.push([Object.assign({}, SCENES[k - 1], { t: 994, si: SCENES[k].si }), SCENES[k]]);
pairs.push([snap({ t: 994, players: [player({ st: 'down', dt: 182, rv: 0, t: 300 }), player({ s: 1, c: 'none', st: 'out' }), player({ s: 2, cl: 'mage', ac: 3, x: 90 })], enemies: [enemy({ el: 2, st: 'knock' })], items: [{ id: 7, k: 'snack' }, { id: 8, k: 'gem' }, { id: 9, k: 'power' }, { id: 10, k: 'ufo' }, { id: 11, k: 'crate' }], boss: boss({ ar: 2, hp: 1100, st: 'charge', t: 20 }) }),
  snap({ players: [player({ st: 'down', dt: 176, rv: 20, t: 306 }), player({ s: 1, c: 'key1' }), player({ s: 2, cl: 'mage', ac: 0, x: 96 })], enemies: [enemy({ el: 1, st: 'lying', t: 1 }), enemy({ id: 52 })], projs: [{ id: 1, k: 'arrow' }, { id: 2, k: 'power-arrow' }, { id: 3, k: 'mage-bolt' }, { id: 4, k: 'arcane-orb' }, { id: 5, k: 'healer-bolt' }, { id: 6, k: 'knife' }, { id: 12, k: 'laser' }, { id: 13, k: 'ball' }], fx: [fx({ k: 'mark' }), fx({ id: 901, k: 'class-heal' })], boss: boss({ ar: 2, hp: 900, su: 0, st: 'charge', t: 26, fl: 6 }), lock: 1, banner: { text: 'GO! >>>', arrow: 1, t: 90 }, god: 1 })]);
pairs.push([snap({ t: 994, boss: boss({ st: 'transform', t: 20, ph: 1 }) }), snap({ boss: boss({ st: 'transform', t: 450, ph: 1 }) })]);
for (const [a, b] of pairs) for (const events of [true, false]) {
  for (const r of AE.derive(a, b, { events, mine: [0, 1, 2] })) assert.ok(r.id ? BY.has(r.id) : typeof r.fallback === 'string', 'derive returned ' + JSON.stringify(r));
}
let prev = null;
for (const s of SCENES.concat([snap({ mode: 'clear' }), snap({ mode: 'victory' })])) prev = AE.direct({ screen: 'game', snap: s, mine: [0] }, prev);
for (const screen of ['title', 'loading']) prev = AE.direct({ screen }, prev);
AE.direct({ screen: 'game', snap: snap({ hz: [{ id: 1 }], players: [player({ hp: 10 })] }), mine: [0] }, null);
for (const u of UI.split(' ').concat(Object.keys(AE.UI_ALIAS))) AE.ui(u);
const traced = AE.trace(false);
const unlisted = [...new Set(traced.map(c => JSON.stringify(c)))].filter(c => !CHAIN_SET.has(c));
assert.deepStrictEqual(unlisted, [], 'chains produced by audio-events.js but missing from CHAINS');

// Every full trigger literal in the module appears in CHAINS.
const src = fs.readFileSync(path.join(ROOT, 'public', 'js', 'audio-events.js'), 'utf8');
// (a literal followed by `+` is a prefix completed at run time; CHAINS spells out its expansions)
const literals = new Set((src.match(/'(?:ev|derive|music|ui):[a-z0-9_:]*[a-z0-9_]'(?!\s*\+)/g) || []).map(s => s.slice(1, -1)));
const notInChains = [...literals].filter(k => !KEYS.has(k));
assert.deepStrictEqual(notInChains, [], 'trigger literals in audio-events.js missing from CHAINS');

// ---- 3. every chain resolves, or is ignored on purpose ----
const unresolved = CHAINS.filter(c => !c.some(k => AE.has(k)) && !IGNORE[c[0]]);
// ---- 4. every manifest trigger is reachable ----
const unreachable = [];
for (const s of manifest.sounds) for (const t of s.triggers || []) if (!KEYS.has(t) && !KNOWN_UNREACHABLE[t]) unreachable.push(s.id + ' ' + t);
for (const t in KNOWN_UNREACHABLE) assert.ok(!KEYS.has(t), t + ' is reachable now: drop it from KNOWN_UNREACHABLE');

console.log('audio-coverage: ' + manifest.sounds.length + ' sounds, ' + filesChecked + ' files checked, ' + SIM.size + ' sim events, ' + CHAINS.length + ' chains (' + traced.length + ' traced)');
const ignoredInUse = Object.keys(IGNORE).filter(k => !AE.has(k));
console.log('audio-coverage: ignored triggers: ' + ignoredInUse.join(', '));
if (missing.length) console.log('audio-coverage: ' + missing.length + ' sounds not delivered yet (present: false): ' + missing.join(', '));
assert.deepStrictEqual(unrouted, [], 'sim events with no manifest sound and not on IGNORE');
assert.deepStrictEqual(unresolved.map(c => c.join(' > ')), [], 'trigger chains with no manifest sound and not on IGNORE');
assert.deepStrictEqual(unreachable, [], 'manifest triggers no router chain produces');
// ---- 5. beds, *_loop ids and music loops are flagged loop (a bed without it plays once, then silence) ----
const mustLoop = s => s.group === 'ambience' || /_loop$/.test(s.id) || s.group === 'music';
assert.deepStrictEqual(manifest.sounds.filter(s => mustLoop(s) && !s.loop).map(s => s.id), [], 'looping sounds without loop: true');
console.log('audio-coverage OK');
