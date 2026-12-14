// Audio event router, snapshot deriver and music director state (public/js/audio-events.js).
// Pure functions over view snapshots: no WebAudio. A synthetic manifest whose sound ids equal
// their trigger keys keeps every assertion readable ('derive:parry' -> id 'derive:parry').
'use strict';

const assert = require('assert');
const path = require('path');

globalThis.window = {};
require(path.join(__dirname, '..', 'public', 'js', 'audio-events.js'));
const AE = globalThis.window.CoopAudioEvents;
assert.ok(AE, 'window.CoopAudioEvents is defined');

const KEYS = [
  'ev:jump', 'ev:swing', 'ev:special', 'ev:throw', 'ev:warn', 'ev:eswing', 'ev:laser', 'ev:hurt', 'ev:down', 'ev:revive',
  'ev:respawn', 'ev:ko', 'ev:crate', 'ev:bowfire', 'ev:magicbolt', 'ev:orbcast', 'ev:bosshit', 'ev:bossin', 'ev:wave', 'ev:go',
  'ev:transform:boss', 'ev:bossdown:boss', 'ev:bossfire:mecha', 'ev:bossfire:blade', 'ev:bossfire:artillery', 'ev:bossfire:uncanny',
  'ev:bossfire:bar:0', 'ev:bossfire:bar:1', 'ev:bossfire:bar:2', 'ev:bossfire:bar:3', 'ev:bossfire:bar:4',
  'ev:bossfire:marlin:0', 'ev:bossfire:marlin:1', 'ev:bossfire:marlin:2', 'ev:heal',
  'derive:dash', 'derive:grab', 'derive:player_throw', 'derive:crate_hit', 'derive:arrow_hit', 'derive:magic_hit', 'derive:finisher',
  'derive:hit_cut', 'derive:hit_blunt', 'derive:swing_cut', 'derive:swing_weight', 'derive:swing_turn', 'derive:swing_thrust',
  'derive:parry', 'derive:block', 'derive:block_chip', 'derive:deflect', 'derive:guard_hit', 'derive:guard_break', 'derive:ufo_shield_hit',
  'derive:snack', 'derive:mend', 'derive:gem', 'derive:power_saved', 'derive:ufo_pickup', 'derive:power_use', 'derive:power_storm',
  'derive:meteor_fall', 'derive:lightning', 'derive:player_ko', 'derive:enemy_death', 'derive:land', 'derive:footstep',
  'derive:ability_ready', 'derive:down_countdown', 'derive:revive_progress', 'derive:seat_join', 'derive:seat_leave',
  'derive:enemy_spawn', 'derive:enemy_knockdown', 'derive:power_shot', 'derive:healer_bolt', 'derive:slam', 'derive:meteor_hit',
  'derive:ufo_eject', 'derive:ufo_ball_boom', 'derive:boss_missile_boom', 'derive:boss_bomb_land', 'derive:bar_mug_land',
  'derive:boss_sweep_hit', 'derive:boss_wall_hit', 'derive:boss_death_boom', 'derive:boss_missile', 'derive:boss_bomb_lob',
  'derive:bar_intro', 'derive:bar_transform', 'derive:bar_cup_bounce', 'derive:boss_charge_rush', 'derive:boss_summon',
  'derive:transform_key', 'derive:transform_pulse', 'derive:transform_jet', 'derive:low_health', 'derive:fire_lane',
  'derive:boss_charge_windup', 'derive:boss_sweep_warn', 'derive:boss_signature_warn', 'derive:boss_special_warn',
  'derive:eswing_club', 'derive:eswing_knife', 'derive:eswing_pike', 'derive:warn_knife', 'derive:warn_bow', 'derive:warn_bolt',
  'derive:warn_twin', 'derive:shot_knife', 'derive:shot_arrow', 'derive:shot_bolt', 'derive:shot_twin',
  'derive:boss_step', 'derive:boss_step:mecha', 'derive:boss_enter_step', 'derive:boss_fire_windup', 'derive:boss_fire_windup:artillery',
  'derive:boss_signature:1', 'derive:boss_special:4',
  'ui:move', 'ui:confirm', 'ui:back', 'ui:error', 'ui:toggle', 'ui:pause', 'ui:payout', 'ui:dialogue',
  'music:menu', 'music:finale', 'music:stinger:stage_start', 'music:stinger:stage_clear', 'music:stinger:victory', 'music:stinger:gameover',
];
const sounds = KEYS.map(k => ({ id: k, group: 'player', triggers: [k] }));
for (let i = 0; i < 13; i++) for (const m of ['stage', 'ambience', 'boss_p1', 'boss_p2']) sounds.push({ id: 'music:' + m + ':' + i, group: 'music', triggers: ['music:' + m + ':' + i] });
// ev:hit is layered in the real manifest: a contact sound and an enemy hurt layer.
sounds.push({ id: 'hit_punch', group: 'player', triggers: ['ev:hit', 'derive:knee'] }, { id: 'hit_enemy', group: 'enemy', triggers: ['ev:hit'] });
AE.init({ sounds });

const ids = list => list.map(r => (r.id ? r.id : 'fb:' + r.fallback));
const player = o => Object.assign({ s: 0, f: 0, w: 0, c: 'key0', n: 'P1', x: 100, y: 50, z: 0, fc: 1, hp: 100, l: 2, st: 'idle', t: 40, cb: 0, kn: 0, inv: 0, dt: 0, rv: 0, ut: 0, us: 0, pw: [], k: 0, rvn: 0, pa: 0, mh: 100, cl: 'fighter', ac: 0, ab: 0 }, o);
const enemy = o => Object.assign({ id: 50, f: 0, w: 0, x: 300, y: 50, z: 0, fc: -1, st: 'walk', t: 40, hp: 40, mh: 40, d: 0, el: 0 }, o);
const boss = o => Object.assign({ bi: 0, ph: 0, hp: 4000, mh: 4000, x: 450, y: 60, fc: -1, st: 'idle', t: 40, row: 1, wl: null, fl: 0, mi: 0, w: 200, ar: 0 }, o);
const snap = o => Object.assign({ t: 1000, sk: 0, god: 0, mode: 'play', si: 0, len: 4000, camX: 0, lock: 0, banner: null, players: [player()], enemies: [], projs: [], items: [], fx: [], boss: null, hz: [] }, o);
const fx = o => Object.assign({ id: 900, x: 100, y: 50, z: 0, t: 1 }, o);
const route = (name, s, prev) => ids(AE.route(name, s, prev));
const has = (list, id) => ids(list).indexOf(id) >= 0;

// ---------------- router: the §4.6 disambiguation table ----------------
// bossdown: game over (director stinger) vs final blow
assert.deepStrictEqual(route('bossdown', snap({ mode: 'gameover' })), []);
assert.deepStrictEqual(route('bossdown', snap({ mode: 'gameover', boss: boss() })), []);
assert.deepStrictEqual(route('bossdown', snap({ boss: boss({ st: 'dead', t: 0, hp: 0 }) })), ['ev:bossdown:boss']);
// transform: boss phase riser vs player power-up use
assert.deepStrictEqual(route('transform', snap({ boss: boss({ st: 'transform', t: 0, ph: 1 }) })), ['ev:transform:boss']);
assert.deepStrictEqual(route('transform', snap({ boss: boss({ bi: 12, st: 'transform', t: 1, ph: 1 }) })), ['ev:transform:boss', 'derive:bar_transform']);
assert.deepStrictEqual(route('transform', snap({ banner: { text: 'METEOR RAIN!', t: 49, power: 1 }, players: [player({ st: 'special', t: 0 })], boss: boss({ st: 'transform', t: 200 }) })), ['derive:power_use', 'derive:meteor_fall']);
assert.deepStrictEqual(route('transform', snap({ banner: { text: 'SPROTO STORM!', t: 49, power: 1 } })), ['derive:power_use', 'derive:power_storm']);
assert.deepStrictEqual(route('transform', snap({ banner: { text: 'CHAIN LIGHTNING!', t: 49, power: 1 } })), ['derive:power_use', 'derive:lightning']);
// shield: parry / UFO shield / guard / chip / block / deflect / god mode off
assert.deepStrictEqual(route('shield', snap({ players: [player({ st: 'block', t: 3, pa: 2 })] }), snap({ t: 999, players: [player({ st: 'block', t: 2, pa: 1 })] })), ['derive:parry']);
assert.deepStrictEqual(route('shield', snap({ players: [player({ st: 'block', t: 3 })], fx: [fx({ k: 'parry', x: 114 })] })), ['derive:parry']);
assert.deepStrictEqual(route('shield', snap({ players: [player({ st: 'ufo', us: 3 })], fx: [fx({ k: 'shield', x: 100 })] })), ['derive:ufo_shield_hit']);
assert.deepStrictEqual(route('shield', snap({ enemies: [enemy({ x: 300, el: 2 })], fx: [fx({ k: 'shield', x: 300 })] })), ['derive:guard_hit']);
assert.deepStrictEqual(route('shield', snap({ players: [player({ st: 'block', t: 12 })], fx: [fx({ k: 'shield', x: 100 })] })), ['derive:block_chip']);
assert.deepStrictEqual(route('shield', snap({ players: [player({ st: 'block', t: 0 })] })), ['derive:block']);
assert.deepStrictEqual(route('shield', snap({ fx: [fx({ k: 'spark', z: 30 })] })), ['derive:deflect']);
assert.deepStrictEqual(route('shield', snap({ god: 0, banner: { text: 'GOD MODE OFF', sub: '', t: 89 } })), ['ui:toggle']);
assert.deepStrictEqual(route('shield', snap({ god: 0 }), snap({ t: 999, god: 1 })), ['ui:toggle']);
// ko: player death vs Shadow body thud
assert.deepStrictEqual(route('ko', snap({ players: [player({ st: 'dead', t: 0 })] })), ['derive:player_ko']);
assert.deepStrictEqual(route('ko', snap({ players: [player({ st: 'dead', t: 300 })] })), ['ev:ko']);
assert.deepStrictEqual(route('ko', snap()), ['ev:ko']);
// jump vs dash
assert.deepStrictEqual(route('jump', snap({ players: [player({ st: 'dash', t: 0 })] })), ['derive:dash']);
assert.deepStrictEqual(route('jump', snap({ players: [player({ st: 'jump', t: 0 })] })), ['ev:jump']);
// heal / coin / ufo kinds
assert.deepStrictEqual(route('heal', snap({ fx: [fx({ k: 'text', tx: '+40' })] })), ['derive:snack']);
assert.deepStrictEqual(route('heal', snap({ fx: [fx({ k: 'class-heal' }), fx({ id: 901, k: 'text', tx: '+24 HP' })] })), ['derive:mend']);
assert.deepStrictEqual(route('coin', snap({ fx: [fx({ k: 'text', tx: 'METEOR SAVED' })] })), ['derive:power_saved']);
assert.deepStrictEqual(route('coin', snap()), ['derive:gem']);
assert.deepStrictEqual(route('ufo', snap({ players: [player({ st: 'ufo', t: 0 })] })), ['derive:ufo_pickup']);
assert.deepStrictEqual(route('ufo', snap({ god: 1, banner: { text: 'GOD MODE ON', t: 89 } })), ['ui:toggle']);
assert.deepStrictEqual(route('ufo', snap({ god: 1 }), snap({ t: 999, god: 0 })), ['ui:toggle']);
// throw: enemy shot release (has :x) vs player throw
assert.deepStrictEqual(route('throw:300', snap({ enemies: [enemy({ x: 300, st: 'ranged', w: 4 })] })), ['derive:shot_arrow']);
assert.deepStrictEqual(route('throw:300', snap({ enemies: [enemy({ x: 300, st: 'ranged', w: 6 })] })), ['derive:shot_twin']);
assert.deepStrictEqual(route('throw', snap({ players: [player({ st: 'throw', t: 0 })] })), ['derive:player_throw']);
// charge: telegraph by the boss state it started
assert.deepStrictEqual(route('charge', snap({ boss: boss({ st: 'charge', t: 0 }) })), ['derive:boss_charge_windup']);
assert.deepStrictEqual(route('charge', snap({ boss: boss({ st: 'sweep', t: 0 }) })), ['derive:boss_sweep_warn']);
assert.deepStrictEqual(route('charge', snap({ boss: boss({ st: 'signature', t: 0, ph: 1 }) })), ['derive:boss_signature_warn']);
assert.deepStrictEqual(route('charge', snap({ boss: boss({ st: 'special', t: 0, ph: 1 }) })), ['derive:boss_special_warn']);
assert.deepStrictEqual(route('charge', snap({ boss: boss() })), [], 'charge stays silent without a telegraph state');
// boom: the specific impact from the freshest fx
const boomOf = (f, extra) => route('boom', snap(Object.assign({ fx: [fx(f)] }, extra)));
assert.deepStrictEqual(boomOf({ k: 'bossImpact', z: 8, bi: 3, ph: 0 }, { boss: boss({ bi: 3, ar: 3 }) }), ['derive:boss_bomb_land']);
assert.deepStrictEqual(boomOf({ k: 'bossImpact', z: 8, bi: 12, ph: 0 }, { boss: boss({ bi: 12 }) }), ['derive:bar_mug_land']);
assert.deepStrictEqual(boomOf({ k: 'bossImpact', z: 52, bi: 0, ph: 0 }, { boss: boss() }), ['derive:boss_missile_boom']);
assert.deepStrictEqual(boomOf({ k: 'bossImpact', z: 10, bi: 1, ph: 1 }, { boss: boss({ bi: 1, ph: 1, st: 'signature' }) }), ['derive:boss_signature:1']);
assert.deepStrictEqual(boomOf({ k: 'bossSpecialImpact', z: 10, bi: 4, ph: 1 }, { boss: boss({ bi: 4, ph: 1, st: 'special' }) }), ['derive:boss_special:4']);
assert.deepStrictEqual(boomOf({ k: 'nova' }, { boss: boss({ st: 'sweep', t: 36 }) }), ['derive:boss_sweep_hit']);
assert.deepStrictEqual(boomOf({ k: 'boom', z: 20 }, { boss: boss({ st: 'idle', t: 0 }) }), ['derive:boss_wall_hit']);
assert.deepStrictEqual(boomOf({ k: 'boom', z: 6 }), ['derive:meteor_hit']);
assert.deepStrictEqual(boomOf({ k: 'boom', z: 40, sm: 1 }), ['derive:ufo_eject']);
assert.deepStrictEqual(boomOf({ k: 'boom', z: 10 }), ['derive:ufo_ball_boom']);
assert.deepStrictEqual(boomOf({ k: 'ring' }, { players: [player({ st: 'land', t: 0 })] }), ['derive:slam']);
assert.deepStrictEqual(boomOf({ k: 'boom', z: 70 }, { boss: boss({ st: 'dead', t: 21, hp: 0 }) }), ['derive:boss_death_boom']);
assert.deepStrictEqual(boomOf({ k: 'boom', z: 70 }, { boss: boss({ st: 'dead', t: 28, hp: 0 }) }), [], 'death booms thin to every 21 ticks');
assert.deepStrictEqual(boomOf({ k: 'boom', z: 70 }, { boss: boss({ st: 'dead', t: 147, hp: 0 }) }), [], 'at most 6 death booms');
assert.deepStrictEqual(route('boom', snap()), ['fb:boom'], 'unknown boom: legacy synth');
assert.deepStrictEqual(boomOf({ k: 'boom', z: 6, t: 20 }), ['fb:boom'], 'stale fx are not fresh');
// bossfire: family / missile / bomb lob / bar / marlin shots
const fire = b => route('bossfire', snap({ boss: boss(Object.assign({ st: 'fire', t: 30 }, b)) }));
assert.deepStrictEqual(fire({ bi: 0 }), ['ev:bossfire:mecha']);
assert.deepStrictEqual(fire({ bi: 11 }), ['ev:bossfire:mecha']);
assert.deepStrictEqual(fire({ bi: 1 }), ['ev:bossfire:blade']);
assert.deepStrictEqual(fire({ bi: 10 }), ['ev:bossfire:blade']);
assert.deepStrictEqual(fire({ bi: 4 }), ['ev:bossfire:artillery']);
assert.deepStrictEqual(fire({ bi: 8 }), ['ev:bossfire:uncanny']);
assert.deepStrictEqual(fire({ bi: 0, mi: 1, row: 3 }), ['derive:boss_missile']);
assert.deepStrictEqual(fire({ bi: 3, ar: 3, row: 1 }), ['derive:boss_bomb_lob']);
assert.deepStrictEqual(fire({ bi: 12, ba: 2, row: 3 }), ['ev:bossfire:bar:2']);
assert.deepStrictEqual(fire({ bi: 12, ba: 4, row: 5 }), ['ev:bossfire:bar:4']);
assert.deepStrictEqual(fire({ bi: 12, ph: 1, ba: 0 }), ['ev:bossfire:marlin:0']);
assert.deepStrictEqual(fire({ bi: 12, ph: 1, ba: 3 }), ['ev:bossfire:marlin:2'], 'marlin weapon 3 fires bubbles');
// hit: impact layer from the attacker, over the enemy hurt layer; knee / crate without x
const enemies = [enemy({ x: 140 })];
assert.deepStrictEqual(route('hit:140', snap({ enemies, players: [player({ st: 'attack', t: 4, w: 0, cb: 1 })] })), ['derive:hit_cut', 'hit_enemy']);
assert.deepStrictEqual(route('hit:140', snap({ enemies, players: [player({ st: 'attack', t: 4, w: 2, cb: 1 })] })), ['derive:hit_blunt', 'hit_enemy']);
assert.deepStrictEqual(route('hit:140', snap({ enemies, players: [player({ st: 'attack', t: 4, w: 0, cb: 3 })] })), ['derive:finisher', 'hit_enemy']);
assert.deepStrictEqual(route('hit:140', snap({ enemies, fx: [fx({ k: 'arrow-hit', x: 140 })] })), ['derive:arrow_hit', 'hit_enemy']);
assert.deepStrictEqual(route('hit:140', snap({ enemies, fx: [fx({ k: 'mage-hit', x: 140 })] })), ['derive:magic_hit', 'hit_enemy']);
assert.deepStrictEqual(route('hit:140', snap({ enemies })), ['hit_punch', 'hit_enemy'], 'no attacker: the full ev:hit layer');
assert.deepStrictEqual(route('hit', snap({ players: [player({ st: 'grab', kn: 1 })] })), ['hit_punch'], 'knee');
assert.deepStrictEqual(route('hit', snap()), ['derive:crate_hit']);
assert.deepStrictEqual(AE.route('hit:140', snap({ enemies }))[0].x, 140, ':x is kept for panning');
// swing / eswing / warn / bossin / pass-through
assert.deepStrictEqual(route('swing', snap({ players: [player({ st: 'attack', t: 0, w: 3 })] })), ['derive:swing_thrust']);
assert.deepStrictEqual(route('swing', snap({ players: [player({ st: 'attack', t: 0, w: 1 })] })), ['derive:swing_turn']);
assert.deepStrictEqual(route('swing', snap({ players: [player({ st: 'attack', t: 0, cl: 'mage', w: 13 })] })), ['derive:swing_turn']);
assert.deepStrictEqual(route('swing', snap({ players: [player({ st: 'grab', t: 0 })] })), ['derive:grab']);
assert.deepStrictEqual(route('swing', snap({ players: [player({ st: 'dashatk', t: 0 })] })), ['ev:swing']);
assert.deepStrictEqual(route('eswing', snap({ enemies: [enemy({ st: 'attack', t: 0, w: 2 })] })), ['derive:eswing_pike']);
assert.deepStrictEqual(route('eswing', snap({ enemies: [enemy({ st: 'attack', t: 0, w: 4 })] })), ['derive:eswing_club'], 'the archer swings its bow like a club');
assert.deepStrictEqual(route('eswing', snap()), ['ev:eswing'], 'no attacker in view: generic');
assert.deepStrictEqual(route('warn:300', snap({ enemies: [enemy({ x: 300, st: 'ranged', t: 0, w: 5 })] })), ['derive:warn_bolt']);
assert.deepStrictEqual(route('warn:300', snap({ enemies: [enemy({ x: 300, st: 'ranged', t: 0, w: 4 })] })), ['derive:warn_bow'], 'the archer draws its bow');
assert.deepStrictEqual(route('warn:300', snap()), ['ev:warn']);
assert.deepStrictEqual(route('bossin', snap({ si: 12, boss: boss({ bi: 12, st: 'enter', t: 0 }) })), ['ev:bossin', 'derive:bar_intro']);
assert.deepStrictEqual(route('bossin', snap({ boss: boss({ st: 'enter', t: 0 }) })), ['ev:bossin']);
assert.deepStrictEqual(route('laser', snap()), ['ev:laser']);
assert.deepStrictEqual(route('bowfire', snap()), ['ev:bowfire']);
assert.deepStrictEqual(route('nothing-like-this', snap()), ['fb:nothing-like-this'], 'unknown events keep their legacy synth key');
for (const e of ['stage', 'clear', 'victory']) assert.deepStrictEqual(route(e, snap()), [], e + ' is a director stinger');
assert.deepStrictEqual(route('', snap()), []);
assert.deepStrictEqual(route('jump', null, null), ['ev:jump'], 'no snapshot: still a sound');

// ---------------- deriver ----------------
const D = (prev, next, opts) => ids(AE.derive(prev, next, opts || { events: true }));
assert.deepStrictEqual(D(null, snap()), [], 'no previous snapshot');
assert.deepStrictEqual(D(snap(), snap()), [], 'same tick');
assert.deepStrictEqual(D(snap({ t: 1001 }), snap({ t: 1000 })), [], 'older snapshot');
// landing, footsteps (own seats only), ability ready, down countdown, revive progress
assert.deepStrictEqual(D(snap({ t: 998, players: [player({ st: 'jump', t: 20, z: 3 })] }), snap({ players: [player({ st: 'land', t: 1 })] })), ['derive:land']);
const walk = [snap({ t: 1019, players: [player({ x: 100 })] }), snap({ t: 1021, players: [player({ x: 103 })] })];
assert.deepStrictEqual(D(walk[0], walk[1], { events: true, mine: [0] }), ['derive:footstep']);
assert.deepStrictEqual(D(walk[0], walk[1], { events: true, mine: [1] }), [], 'not my seat: no footsteps');
assert.deepStrictEqual(D(snap({ t: 998, players: [player({ cl: 'mage', ac: 2 })] }), snap({ players: [player({ cl: 'mage', ac: 0 })] }), { events: true, mine: [0] }), ['derive:ability_ready']);
assert.deepStrictEqual(D(snap({ t: 998, players: [player({ st: 'down', dt: 181, t: 400 })] }), snap({ players: [player({ st: 'down', dt: 179, t: 402 })] })), ['derive:down_countdown']);
assert.deepStrictEqual(D(snap({ t: 998, players: [player({ st: 'down', dt: 300, rv: 12, t: 300 })] }), snap({ players: [player({ st: 'down', dt: 298, rv: 15, t: 302 })] })), ['derive:revive_progress']);
assert.deepStrictEqual(D(snap({ t: 998, players: [player({ c: 'none', st: 'out' })] }), snap({ players: [player({ c: 'key0' })] })), ['derive:seat_join']);
assert.deepStrictEqual(D(snap({ t: 998, players: [player()] }), snap({ players: [player({ c: 'cpu' })] })), ['derive:seat_leave']);
// enemies: spawn (one per frame), knockdown, guard break
assert.deepStrictEqual(D(snap({ t: 998 }), snap({ enemies: [1, 2, 3, 4, 5].map(id => enemy({ id })) })), ['derive:enemy_spawn']);
assert.deepStrictEqual(D(snap({ t: 998, enemies: [enemy({ st: 'knock', t: 10 })] }), snap({ enemies: [enemy({ st: 'lying', t: 1 })] })), ['derive:enemy_knockdown']);
assert.deepStrictEqual(D(snap({ t: 998, enemies: [enemy({ el: 2 })] }), snap({ enemies: [enemy({ el: 1 })] })), ['derive:guard_break']);
// boss: walk steps (family), fire wind-up, charge rush, summon, transform keys, enrage, enter steps
const bossPair = (a, b, extra) => [snap(Object.assign({ t: 998, boss: boss(a) }, extra)), snap(Object.assign({ t: 1000, boss: boss(b) }, extra))];
let pr = bossPair({ x: 450, t: 30 }, { x: 448, t: 32 });
assert.deepStrictEqual(D(pr[0], snap({ t: 999, boss: boss({ x: 448, t: 31 }) })), ['derive:boss_step:mecha'], 'mecha stomp on the 9-tick beat (998 -> 999)');
assert.deepStrictEqual(D(snap({ t: 1000, boss: boss({ x: 450 }) }), snap({ t: 1001, boss: boss({ x: 448 }) })), [], 'no beat crossed between 1000 and 1001');
assert.deepStrictEqual(D(snap({ t: 998, boss: boss({ bi: 1, x: 450 }) }), snap({ t: 999, boss: boss({ bi: 1, x: 448 }) })), ['derive:boss_step'], 'blade: generic step');
assert.deepStrictEqual(D(snap({ t: 998, boss: boss({ x: 450 }) }), snap({ t: 999, boss: boss({ x: 450 }) })), [], 'standing still: no step');
pr = bossPair({ st: 'idle', t: 50 }, { bi: 4, st: 'fire', t: 1, wl: [60] }, {});
pr[0].boss.bi = 4;
assert.deepStrictEqual(D(pr[0], pr[1]), ['derive:boss_fire_windup:artillery']);
pr = bossPair({ st: 'idle', t: 50 }, { st: 'fire', t: 1, wl: [60] });
assert.deepStrictEqual(D(pr[0], pr[1]), ['derive:boss_fire_windup']);
assert.deepStrictEqual(D(...bossPair({ st: 'charge', t: 22 }, { st: 'charge', t: 24 })), ['derive:boss_charge_rush']);
assert.deepStrictEqual(D(...bossPair({ st: 'charge', t: 22, ar: 1 }, { st: 'charge', t: 24, ar: 1 })), [], 'the charger winds up for 36 ticks');
assert.deepStrictEqual(D(...bossPair({ st: 'charge', t: 34, ar: 1 }, { st: 'charge', t: 36, ar: 1 })), ['derive:boss_charge_rush']);
assert.deepStrictEqual(D(...bossPair({ ar: 2 }, { ar: 2, su: 1 })), ['derive:boss_summon']);
assert.deepStrictEqual(D(...bossPair({ ar: 2, su: 20 }, { ar: 2, su: 0 })), ['derive:boss_summon'], 'a new summon resets su');
assert.deepStrictEqual(D(...bossPair({ ar: 2, su: 1 }, { ar: 2, su: 3 })), []);
assert.deepStrictEqual(D(...bossPair({ st: 'transform', t: 27, ph: 1 }, { st: 'transform', t: 29, ph: 1 })), ['derive:transform_key']);
assert.deepStrictEqual(D(...bossPair({ st: 'transform', t: 440, ph: 1 }, { st: 'transform', t: 442, ph: 1 })), ['derive:transform_key', 'derive:transform_pulse']);
assert.deepStrictEqual(D(...bossPair({ st: 'transform', t: 163, ph: 1 }, { st: 'transform', t: 165, ph: 1 })), ['derive:transform_jet']);
assert.deepStrictEqual(D(...bossPair({ hp: 1001 }, { hp: 999 })), ['fb:warn'], 'enrage entry: legacy warn until the manifest has a sound');
assert.deepStrictEqual(D(...bossPair({ st: 'enter', t: 19 }, { st: 'enter', t: 21 })), ['derive:boss_enter_step']);
// bar cup bounce
const cup = z => snap({ projs: [{ id: 70, k: 'boss', ba: 3, bi: 12, x: 300, y: 50, z, t: 9 }] });
assert.deepStrictEqual(D(Object.assign(cup(6), { t: 998 }), cup(1)), ['derive:bar_cup_bounce']);

// ---------------- banked dedup: ev synths only when the client gets no events ----------------
const before = snap({
  t: 994, lock: 0,
  players: [player({ st: 'idle', t: 30, hp: 100 }), player({ s: 1, st: 'idle', x: 200, pa: 0 })],
  enemies: [enemy({ id: 51, x: 160, hp: 40 })],
  items: [{ id: 80, k: 'gem', x: 120, y: 50 }],
  projs: [],
  boss: null,
});
const after = snap({
  t: 1000, lock: 1,
  players: [player({ st: 'dash', t: 2, hp: 100 }), player({ s: 1, st: 'block', t: 4, x: 200, pa: 1 })],
  enemies: [enemy({ id: 51, x: 160, hp: 30 })],
  items: [],
  projs: [{ id: 81, k: 'arrow', x: 130, y: 50, z: 24, t: 1 }, { id: 82, k: 'enemyBolt', x: 300, y: 50, z: 18, t: 2 }],
  fx: [fx({ id: 90, k: 'boom', z: 6, t: 3 })],
  banner: null,
});
const live = D(before, after, { events: true });
assert.deepStrictEqual(live, [], 'with events every ev:* equivalent is left to the router');
const banked = D(before, after, { events: false });
for (const id of ['derive:dash', 'derive:parry', 'hit_enemy', 'ev:wave', 'derive:gem', 'ev:bowfire', 'derive:shot_bolt', 'derive:meteor_hit']) {
  assert.ok(banked.indexOf(id) >= 0, 'banked synthesises ' + id + ' in ' + JSON.stringify(banked));
}
// boss edges in banked play: bossin, bosshit, telegraphs, transform, final blow, bossfire
const bk = (a, b, extra) => D(...bossPair(a, b, extra), { events: false });
assert.ok(has(AE.derive(snap({ t: 998 }), snap({ boss: boss({ st: 'enter', t: 1 }) }), { events: false }), 'ev:bossin'));
assert.deepStrictEqual(D(snap({ t: 998 }), snap({ boss: boss({ st: 'enter', t: 1 }) }), { events: true }), []);
assert.deepStrictEqual(bk({ hp: 3000 }, { hp: 2900, fl: 6 }), ['ev:bosshit']);
assert.deepStrictEqual(bk({ st: 'idle', t: 50 }, { st: 'sweep', t: 2 }), ['derive:boss_sweep_warn']);
assert.deepStrictEqual(bk({ st: 'idle', t: 50, ph: 1 }, { st: 'signature', t: 2, ph: 1 }), ['derive:boss_signature_warn']);
assert.deepStrictEqual(bk({ st: 'idle', t: 50 }, { st: 'charge', t: 2 }), ['derive:boss_charge_windup']);
assert.deepStrictEqual(bk({ hp: 2100 }, { hp: 2000, ph: 1, st: 'transform', t: 2 }), ['ev:bosshit', 'ev:transform:boss']);
assert.deepStrictEqual(bk({ hp: 50 }, { hp: 0, st: 'dead', t: 2 }), ['ev:bosshit', 'ev:bossdown:boss']);
assert.deepStrictEqual(D(...bossPair({ hp: 50 }, { hp: 0, st: 'dead', t: 2 })), [], 'events mode: the router owns these');
const shot = [snap({ t: 998, boss: boss({ bi: 1, st: 'fire', t: 29 }) }), snap({ boss: boss({ bi: 1, st: 'fire', t: 31 }), projs: [{ id: 60, k: 'boss', r: 0, bi: 1, x: 300, y: 50, z: 16, t: 1 }, { id: 61, k: 'boss', r: 0, bi: 1, x: 300, y: 70, z: 16, t: 1 }] })];
assert.deepStrictEqual(D(shot[0], shot[1], { events: false }), ['ev:bossfire:blade'], 'one shot sound per volley');
// mode / banner edges in banked play: go arrow, power use, god mode
assert.deepStrictEqual(D(snap({ t: 998, banner: null }), snap({ banner: { text: 'GO! >>>', sub: '', t: 90, arrow: 1 } }), { events: false }), ['ev:go']);
assert.deepStrictEqual(D(snap({ t: 998 }), snap({ banner: { text: 'SPROTO STORM!', t: 50, power: 1 } }), { events: false }), ['derive:power_use', 'derive:power_storm']);
assert.deepStrictEqual(D(snap({ t: 998, god: 0 }), snap({ god: 1 }), { events: false }), ['ui:toggle']);
// player edges in banked play
const pe = (a, b) => D(snap({ t: 998, players: [player(a)] }), snap({ players: [player(b)] }), { events: false });
assert.deepStrictEqual(pe({ st: 'idle' }, { st: 'down', t: 1, hp: 0 }), ['ev:down']);
assert.deepStrictEqual(pe({ st: 'down', t: 500, dt: 100, hp: 0 }, { st: 'dead', t: 1, dt: 0, hp: 0 }), ['derive:player_ko']);
assert.deepStrictEqual(pe({ st: 'down', t: 300, dt: 300, rv: 68, hp: 0 }, { st: 'idle', t: 1, hp: 50 }), ['ev:revive']);
assert.deepStrictEqual(pe({ hp: 80 }, { hp: 70, st: 'hit', t: 1 }), ['ev:hurt']);
assert.deepStrictEqual(pe({ st: 'idle' }, { st: 'attack', t: 1, w: 9 }), ['derive:swing_weight']);
assert.deepStrictEqual(pe({ st: 'idle' }, { st: 'jump', t: 1, z: 8 }), ['ev:jump']);
assert.deepStrictEqual(pe({ st: 'dead', l: 2 }, { st: 'jump', t: 1, z: 140, l: 1 }), ['ev:respawn'], 'a respawn drop is not a jump');

// ---------------- 100 ms snapshot gaps (banked: 6 ticks) ----------------
assert.deepStrictEqual(D(snap({ t: 994, players: [player({ st: 'jump', t: 20, z: 12 })] }), snap({ players: [player({ st: 'land', t: 4 })] })), ['derive:land'], 'a land entered mid-gap');
assert.deepStrictEqual(D(snap({ t: 994, players: [player({ st: 'slam', t: 9, z: 12 })] }), snap({ players: [player({ st: 'land', t: 4 })] })), [], 'a slam landing is the slam boom, not a land');
assert.deepStrictEqual(D(snap({ t: 994, boss: boss({ x: 450 }) }), snap({ boss: boss({ x: 444 }) })), ['derive:boss_step:mecha'], 'step beat crossed inside the gap');
assert.deepStrictEqual(D(...bossPair({ st: 'charge', t: 20 }, { st: 'charge', t: 26 }).map((s, k) => Object.assign(s, { t: k ? 1000 : 994 }))), ['derive:boss_charge_rush']);
assert.deepStrictEqual(D(snap({ t: 994, boss: boss({ st: 'idle', t: 80 }) }), snap({ boss: boss({ st: 'charge', t: 5 }) })), [], 'still winding up: no rush yet');
assert.deepStrictEqual(D(snap({ t: 994, boss: boss({ st: 'idle', t: 80 }) }), snap({ boss: boss({ st: 'fire', t: 5, wl: [60] }) })), ['derive:boss_fire_windup']);
assert.deepStrictEqual(D(snap({ t: 994, boss: boss({ st: 'idle', t: 80 }) }), snap({ boss: boss({ st: 'fire', t: 40, wl: [60] }) })), [], 'a fire state older than the gap is not new');
assert.deepStrictEqual(D(snap({ t: 994, players: [player({ st: 'down', dt: 182, t: 400 })] }), snap({ players: [player({ st: 'down', dt: 176, t: 406 })] })), ['derive:down_countdown']);
// long gap or stage change: no entity edges (no spawn / step floods)
assert.deepStrictEqual(D(snap({ t: 700 }), snap({ enemies: [enemy()] })), [], 'a 300-tick gap is a discontinuity');
assert.deepStrictEqual(D(snap({ t: 998, si: 0 }), snap({ si: 1, enemies: [enemy()] })), [], 'a stage change is a discontinuity');
// output is capped per id
const crowd = n => snap({ enemies: Array.from({ length: n }, (_, k) => enemy({ id: 100 + k, st: k < 0 ? 'walk' : 'lying', t: 1 })) });
const crowdPrev = n => snap({ t: 998, enemies: Array.from({ length: n }, (_, k) => enemy({ id: 100 + k, st: 'knock', t: 9 })) });
assert.deepStrictEqual(D(crowdPrev(8), crowd(8)), ['derive:enemy_knockdown', 'derive:enemy_knockdown'], 'at most 2 of one id per frame');

// ---------------- UI ----------------
assert.deepStrictEqual(ids(AE.ui('move')), ['ui:move']);
assert.deepStrictEqual(ids(AE.ui('open')), ['ui:pause'], 'open falls back to the pause whoosh');
assert.deepStrictEqual(ids(AE.ui('close')), ['ui:back']);
assert.deepStrictEqual(ids(AE.ui('reward')), ['ui:payout']);
assert.deepStrictEqual(ids(AE.ui('story')), ['ui:dialogue']);
assert.deepStrictEqual(ids(AE.ui('join')), ['fb:join'], 'no manifest id: legacy synth key');
assert.deepStrictEqual(ids(AE.ui('nope')), ['fb:menu']);
assert.deepStrictEqual(AE.ui(''), []);
assert.ok(AE.ui('move').every(r => r.x === undefined), 'UI sounds are centred');

// ---------------- director ----------------
const view = (s, o) => Object.assign({ screen: 'game', mode: s && s.mode, paused: false, snap: s, mine: [0], cut: false, finale: false }, o);
let st = AE.direct({ screen: 'loading' }, null);
assert.strictEqual(st.state, 'silent');
st = AE.direct({ screen: 'title' }, st);
assert.strictEqual(st.state, 'menu');
assert.strictEqual(st.music.id, 'music:menu');
assert.strictEqual(st.stinger, null);
// menu -> stage 1: stage start stinger, stage theme + ambience bed
st = AE.direct(view(snap({ t: 10 })), st);
assert.strictEqual(st.state, 'stage');
assert.strictEqual(st.stage, 0);
assert.strictEqual(st.music.id, 'music:stage:0');
assert.strictEqual(st.ambience.id, 'music:ambience:0');
assert.strictEqual(st.stinger.id, 'music:stinger:stage_start');
assert.strictEqual(st.family, 'mecha', 'the stage boss family, for preloading');
st = AE.direct(view(snap({ t: 20 })), st);
assert.strictEqual(st.stinger, null, 'a stinger plays once per transition');
// boss intro while the boss walks in, then p1 (family + take), then p2 at the phase change
st = AE.direct(view(snap({ t: 3000, boss: boss({ st: 'enter', t: 1 }) })), st);
assert.strictEqual(st.state, 'boss_intro');
assert.strictEqual(st.music.id, 'music:stage:0', 'the stage theme carries the intro');
st = AE.direct(view(snap({ t: 3121, boss: boss({ st: 'idle', t: 0 }) })), st);
assert.strictEqual(st.state, 'boss_intro', 'held until 2.2 s after the boss appeared');
st = AE.direct(view(snap({ t: 3133, boss: boss({ st: 'idle', t: 12 }) })), st);
assert.strictEqual(st.state, 'boss_p1');
assert.deepStrictEqual([st.family, st.take, st.phase, st.music.id], ['mecha', 'a', 0, 'music:boss_p1:0']);
assert.strictEqual(AE.direct(view(snap({ t: 7000, boss: boss({ st: 'idle', t: 5 }) })), { state: 'stage', stage: 0, mode: 'play' }).state, 'boss_p1', 'first seen mid-fight (late join): no intro');
const late = AE.direct(view(snap({ si: 2, t: 9000, boss: boss({ bi: 2, st: 'idle', t: 300 }) })), { state: 'boss_p1', introSi: 2, introT: 8000, stage: 2, mode: 'play' });
assert.deepStrictEqual([late.state, late.family, late.take], ['boss_p1', 'mecha', 'b']);
assert.deepStrictEqual([AE.family(5), AE.take(5), AE.family(7), AE.take(7), AE.family(8), AE.family(12)], ['blade', 'b', 'artillery', 'b', 'uncanny', 'bar']);
st = AE.direct(view(snap({ t: 4000, boss: boss({ st: 'transform', t: 0, ph: 1, hp: 2000 }) })), st);
assert.strictEqual(st.state, 'boss_p2');
assert.strictEqual(st.phase, 1);
assert.strictEqual(st.music.id, 'music:boss_p2:0');
// enrage, low health (own alive seats only), pause, fire lanes
st = AE.direct(view(snap({ t: 4600, boss: boss({ ph: 1, hp: 900 }), hz: [{ id: 5, y: 60, x0: 100, x1: 300, t: 4, l: 200, hf: 11 }] })), st);
assert.strictEqual(st.mods.enrage, true);
assert.deepStrictEqual(st.loops.map(l => l.key + ':' + l.id), ['fire_lane:derive:fire_lane']);
const lowSnap = snap({ t: 4700, boss: boss({ ph: 1 }), players: [player({ hp: 20 }), player({ s: 1, hp: 5 })] });
let low = AE.direct(view(lowSnap), st);
assert.strictEqual(low.mods.lowHealth, true);
assert.deepStrictEqual(low.loops.map(l => l.id), ['derive:low_health']);
assert.strictEqual(AE.direct(view(lowSnap, { mine: [2] }), st).mods.lowHealth, false, 'another device\'s seat');
low = AE.direct(view(snap({ t: 4700, boss: boss({ ph: 1 }), players: [player({ hp: 0, st: 'down' })] })), st);
assert.strictEqual(low.mods.lowHealth, false, 'a downed seat hands over to the down countdown');
assert.strictEqual(AE.direct(view(lowSnap, { paused: true }), st).mods.pause, true);
// final blow -> clear (boss music fades), then the clear stinger when the mode flips
st = AE.direct(view(snap({ t: 5000, boss: boss({ ph: 1, hp: 0, st: 'dead', t: 1 }) })), st);
assert.strictEqual(st.state, 'clear');
assert.strictEqual(st.music, null);
assert.strictEqual(st.stinger, null);
st = AE.direct(view(snap({ t: 5151, mode: 'clear' })), st);
assert.strictEqual(st.stinger.id, 'music:stinger:stage_clear');
st = AE.direct(view(snap({ t: 5372, si: 1 })), st);
assert.deepStrictEqual([st.state, st.stage, st.stinger.id, st.music.id], ['stage', 1, 'music:stinger:stage_start', 'music:stage:1']);
// stage 13: the bar played "wrong"
st = AE.direct(view(snap({ t: 9000, si: 12 })), st);
assert.strictEqual(st.mods.wrong, true);
assert.strictEqual(st.music.id, 'music:stage:12');
const bar = AE.direct(view(snap({ t: 9900, si: 12, boss: boss({ bi: 12, t: 300 }) })), Object.assign({}, st, { introSi: 12, introT: 9000 }));
assert.deepStrictEqual([bar.state, bar.family, bar.mods.wrong, bar.music.id], ['boss_p1', 'bar', false, 'music:boss_p1:12']);
// defeat and victory
const lost = AE.direct(view(snap({ t: 9950, si: 12, mode: 'gameover', boss: boss({ bi: 12 }) })), bar);
assert.deepStrictEqual([lost.state, lost.stinger.id, lost.music, lost.ambience.id], ['defeat', 'music:stinger:gameover', null, 'music:ambience:12']);
assert.strictEqual(AE.direct(view(snap({ t: 9951, si: 12, mode: 'gameover' })), lost).stinger, null);
let won = AE.direct(view(snap({ t: 9990, si: 12, mode: 'victory' })), { state: 'clear', mode: 'clear', stage: 12 });
assert.deepStrictEqual([won.state, won.stinger.id, won.music.id], ['victory', 'music:stinger:victory', 'music:finale']);
won = AE.direct(view(snap({ t: 9999, si: 12, mode: 'victory' }), { cut: true }), won);
assert.deepStrictEqual([won.state, won.stinger, won.music.id], ['finale', null, 'music:finale']);
assert.strictEqual(AE.direct({ screen: 'title', finale: true }, null).state, 'finale');
assert.strictEqual(AE.direct(null, null).state, 'silent');

// ---------------- trace hook ----------------
AE.trace(true);
AE.route('bossfire', snap({ boss: boss({ bi: 4 }) }));
const traced = AE.trace(false);
assert.deepStrictEqual(traced, [['ev:bossfire:artillery', 'ev:bossfire']]);

// ---------------- reused result arrays: right across consecutive calls, no state between frames ----------------
{
  const swing = [snap({ t: 998, players: [player()] }), snap({ players: [player({ st: 'attack', t: 0, w: 3 })] })];
  const a = AE.derive(swing[0], swing[1], { events: false });
  assert.deepStrictEqual(ids(a), ['derive:swing_thrust']);
  const b = AE.derive(snap({ t: 998 }), snap(), { events: false });
  assert.strictEqual(b, a, 'derive reuses one array');
  assert.deepStrictEqual(ids(b), [], 'and empties it');
  assert.deepStrictEqual(ids(AE.derive(swing[0], swing[1], { events: false })), ['derive:swing_thrust'], 'same pair, same answer');
  // a banked enemy hit is routed into derive's own array; route() has its own
  const hit = [snap({ t: 998, enemies: [enemy({ x: 140 })], players: [player({ st: 'attack', t: 4, cb: 1 })] }),
    snap({ enemies: [enemy({ x: 140, hp: 30 })], players: [player({ st: 'attack', t: 6, cb: 1 })] })];
  const d = AE.derive(hit[0], hit[1], { events: false });
  assert.deepStrictEqual(ids(d), ['derive:hit_cut', 'hit_enemy']);
  const r = AE.route('laser', snap());
  assert.notStrictEqual(r, d);
  assert.deepStrictEqual([ids(r), ids(d)], [['ev:laser'], ['derive:hit_cut', 'hit_enemy']], 'route() leaves derive\'s result alone');
  assert.strictEqual(AE.route('jump', snap()), r, 'route reuses one array');
  // entity and fx lookups start fresh every call
  assert.deepStrictEqual(D(snap({ t: 998, enemies: [enemy()] }), snap({ enemies: [enemy()] })), []);
  assert.deepStrictEqual(D(snap({ t: 998 }), snap({ enemies: [enemy()] })), ['derive:enemy_spawn'], 'no enemy kept from the call before');
  assert.deepStrictEqual(D(snap({ t: 998, enemies: [enemy()] }), snap({ enemies: [enemy()] })), []);
  const heal = fx({ k: 'class-heal' }), banked = { events: false };
  assert.deepStrictEqual(D(snap({ t: 998, fx: [heal] }), snap({ fx: [heal] }), banked), [], 'an fx seen before is not fresh');
  assert.deepStrictEqual(D(snap({ t: 998 }), snap({ fx: [heal] }), banked), ['derive:mend']);
  assert.deepStrictEqual(D(snap({ t: 998, fx: [heal] }), snap({ fx: [heal] }), banked), []);
  const snack = { id: 7, k: 'snack', x: 10 };
  assert.deepStrictEqual(D(snap({ t: 998, items: [snack] }), snap({ items: [] }), banked), ['derive:snack'], 'an item taken');
  assert.deepStrictEqual(D(snap({ t: 998, items: [snack] }), snap({ items: [snack] }), banked), []);
  // the per-sound cap resets: eight landings give two, then one gives one
  const land = n => [snap({ t: 998, players: Array.from({ length: n }, (_, s) => player({ s, st: 'jump', t: 20 })) }), snap({ players: Array.from({ length: n }, (_, s) => player({ s, st: 'land', t: 1 })) })];
  assert.deepStrictEqual(D(...land(8)), ['derive:land', 'derive:land']);
  assert.deepStrictEqual(D(...land(1)), ['derive:land']);
}

// ---------------- heavy impacts (the engine ducks music under them) ----------------
{
  const heavy = list => list.filter(r => r.heavy).map(r => r.id || 'fb:' + r.fallback);
  assert.deepStrictEqual(heavy(AE.route('down', snap())), ['ev:down'], 'a player going down');
  assert.deepStrictEqual(heavy(AE.route('boom', snap({ boss: boss(), fx: [fx({ k: 'boom', z: 20 })] }))), ['derive:boss_wall_hit']);
  assert.deepStrictEqual(heavy(AE.route('boom', snap({ boss: boss({ ar: 3 }), fx: [fx({ k: 'bossImpact', z: 8 })] }))), ['derive:boss_bomb_land']);
  assert.deepStrictEqual(heavy(AE.route('boom', snap({ boss: boss({ bi: 1, st: 'signature', ph: 1 }), fx: [fx({ k: 'bossImpact', z: 10, bi: 1 })] }))), ['derive:boss_signature:1']);
  assert.deepStrictEqual(heavy(AE.route('boom', snap({ boss: boss({ bi: 4, ph: 1 }), fx: [fx({ k: 'bossSpecialImpact', bi: 4 })] }))), ['derive:boss_special:4']);
  assert.deepStrictEqual(heavy(AE.route('transform', snap({ banner: { text: 'SPROTO STORM!', t: 49, power: 1 } }))), ['derive:power_use'], 'the power-up, not its kind');
  assert.deepStrictEqual(heavy(AE.route('swing', snap({ players: [player({ st: 'attack', t: 0 })] }))), [], 'a swing is not heavy');
  assert.deepStrictEqual(heavy(AE.route('boom', snap())), [], 'an unexplained boom is not');
}

// ---------------- director: combat flag, low-health hysteresis, shared frozen parts ----------------
{
  const s1 = AE.direct(view(snap({ lock: 1, enemies: [enemy()] })), null);
  assert.strictEqual(s1.combat, true, 'a locked wave with a live enemy');
  assert.strictEqual(s1.state, 'stage', 'no combat state of its own');
  assert.strictEqual(AE.direct(view(snap({ lock: 1, enemies: [enemy({ d: 1 })] })), s1).combat, false, 'only dead ones left');
  assert.strictEqual(AE.direct(view(snap({ enemies: [enemy()] })), s1).combat, false, 'no wave lock');
  assert.strictEqual(AE.direct(view(snap({ lock: 1, mode: 'clear', enemies: [enemy()] })), s1).combat, false, 'not in play');
  assert.strictEqual(AE.direct({ screen: 'title' }, null).combat, false);
  const hp = (h, prev) => AE.direct(view(snap({ players: [player({ hp: h })] })), prev);
  let lowSt = hp(24, null);
  assert.strictEqual(lowSt.mods.lowHealth, true, 'enter below 25 %');
  lowSt = hp(28, lowSt);
  assert.strictEqual(lowSt.mods.lowHealth, true, 'stay up to 30 %');
  lowSt = hp(30, lowSt);
  assert.strictEqual(lowSt.mods.lowHealth, true);
  lowSt = hp(31, lowSt);
  assert.strictEqual(lowSt.mods.lowHealth, false, 'leave above 30 %');
  assert.strictEqual(hp(28, lowSt).mods.lowHealth, false, 'no re-entry at 28 %');
  assert.strictEqual(hp(25, null).mods.lowHealth, false);
  // a held state is never changed by the next call; its parts are frozen
  const held = AE.direct(view(snap({ t: 4700, boss: boss({ ph: 1 }), players: [player({ hp: 10 })] })), null), json = JSON.stringify(held);
  AE.direct(view(snap({ t: 4800 })), held);
  AE.direct({ screen: 'title' }, held);
  assert.strictEqual(JSON.stringify(held), json);
  assert.ok(Object.isFrozen(held.mods) && Object.isFrozen(held.music) && Object.isFrozen(held.loops) && Object.isFrozen(held.loops[0]));
  assert.notStrictEqual(AE.direct(view(snap()), null), AE.direct(view(snap()), null), 'a new state object every call');
}
// UI names added for the shared pack: new_best and type fall back to payout and move
assert.deepStrictEqual(ids(AE.ui('new_best')), ['ui:payout']);
assert.deepStrictEqual(ids(AE.ui('type')), ['ui:move']);

console.log('audio-events: router, deriver, dedup, gaps, ui and director OK');
