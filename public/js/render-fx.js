// In-game drawing loaded at the lobby or first stage. The title keeps its own
// fighter and stage previews. Combat sheets are authored by tools/build-combat-sprites.py.
(function (root) {
'use strict';
const S = root.Sim, R = root.Render, M = root.MANIFEST;
const { W, H, FLOOR_TOP } = S;
const BS = S.BOSS_SCALE, img = R.img, ready = R.ready, text = R.text;
const { playableFrame, canFilter, drawFighter, drawBackground, weapon } = R;
const fxImg = k => img('assets/fx/' + k + '.png');

// Actor rows: walk, lane/lob, spread, homing, charge, sweep, transform keys, summon.
// Legacy FX rows: lane/lob, spread, homing, impact. Optional phase.fx clips
// add signature/special impacts and snapshot-aged hurt/death overlays.
const BOSS_CELL = 220, BOSS_FX_CELL = 96, BOSS_FOOT = 206;
// Column 0 of the walk row is the newer standing art that the authored clips and the phase change
// use; the other cells are the older drawing. Mixing them made the boss flicker between two machines.
const BOSS_WALK = [1, 2];
const BOSS_SPRITE_SIZE = Math.round(BS * 256);
// The older cells were drawn smaller than the standing art. Per phase: the scale that gives them its
// size, for [walk, charge and sweep rows, shot rows]. Measured from the sheets (visible area, 1 = same).
const BOSS_ROW_SCALE = {
  '01-marina-bront': [[1.08, 1.06], [1.06, 1]],
  '02-last-light-vela': [[1, 1], [1.26, 1]],
  '03-mudline-crapto': [[1.27, 1], [1.24, 1.1]],
  '04-ranch-zephyr': [[1, 1], [1.07, 1]],
  '05-neon-sproto102': [[1.2, 1.04], [1.22, 1.09]],
  '06-circuit-rune': [[1.17, 1.08], [1.46, 1.38]],
  '07-moonkeep-bigswole': [[1, 1.04], [1.1, 1]],
  '08-crown-alpha777': [[1.21, 1.14], [1.16, 1]],
  '09-hatchery-highsproto': [[1.24, 1.21], [1.26, 1.2]],
  '10-verse-sprotosales': [[1.28, 1.13], [1.25, 1.23]],
  '11-rooftop-sproto1668': [[1.08, 1.17], [1.3, 1.15]],
  '12-codebreak-sproto3106': [[1, 1], [1.1, 1.09]],
};
function bossRowScale(b, row, col) {
  const scale = BOSS_ROW_SCALE[M.bosses[b.bi].key]?.[b.ph];
  if (!scale || row > 5 || (row === 0 && col === 0)) return 1;
  return scale[row >= 1 && row <= 3 ? 1 : 0];
}

// Grip-centered equipment, right-facing shots and centered effects share this grid.
// See tools/build-combat-sprites.py for the source art.
const CELL = 64;
const CLASS_ROWS = {
  mage: { staff: 0, wand: 24, rod: 25, scepter: 26 },
  healer: { staff: 1, rod: 27, scepter: 28 },
  ranged: { bow: 2, crossbow: 29 },
};
const WEAPON_ROWS = { bow: 3, scimitar: 4, mace: 5, rapier: 30, greatsword: 31, cudgel: 32, halberd: 33, 'twin-blades': 34 };
const SHOT_ROWS = { 'mage-bolt': 6, 'healer-bolt': 7, arrow: 8, 'arcane-orb': 9, 'power-arrow': 10, enemyArrow: 11, knife: 12 };
const ENEMY_SHOTS = new Map([
  ['knife', [0, 41]],
  ['enemyArrow', [1, 41]],
  ['enemyBolt', [2, 53]],
  ['enemyTwin', [3, 59]],
]);
const HIT_ROWS = { 'class-heal': 13, 'mage-hit': 14, 'healer-hit': 15, 'arrow-hit': 16, enemyShotHit: 17, spark: 18 };
const ROLE_COLORS = { mage: '#e0b0ff', healer: '#81f0b1', ranged: '#83dfff' };
const CAST_POSES = {
  wand: { body: [25, 14, 12, 13], degrees: [-50, -70, -6, -36] },
  staff: { body: [25, 15, 26, 13], degrees: [-58, -116, -4, -42] },
  rod: { body: [25, 27, 12, 25], degrees: [-54, -84, -3, -62] },
  scepter: { body: [25, 15, 30, 27], degrees: [-62, -128, -8, -48] },
};
const TRAIL_ROWS = {
  katana: 19, scimitar: 19, 'twin-blades': 19, hammer: 20, mace: 20, cudgel: 20,
  spear: 21, rapier: 21, pike: 21, axe: 22, greatsword: 22, halberd: 22,
  bo: 23, flail: 23, club: 20, knife: 19,
};
const Tints = root.AssetLoader.lru(30);

// Preserve the legacy melee art that the title preview does not draw.
const stageWeapons = {};
function makeStageWeapon(id) {
  if (stageWeapons[id]) return stageWeapons[id];
  if (!['axe', 'flail', 'club', 'knife', 'pike'].includes(id)) return null;
  const c = document.createElement('canvas'), g = c.getContext('2d');
  const px = (ctx, x, y, w, h, color) => { ctx.fillStyle = color; ctx.fillRect(x, y, w, h); };
  const ol = '#14121c';
  let gx = 6, gy = 4;
  switch (id) {
    case 'axe': c.width = 40; c.height = 22;
      px(g, 0, 9, 30, 4, ol); px(g, 1, 10, 28, 2, '#8a5a32');
      px(g, 24, 1, 14, 20, ol); px(g, 25, 2, 12, 18, '#aab4c8'); px(g, 34, 2, 3, 18, '#eef4ff'); px(g, 25, 9, 4, 4, '#4a4a58'); gx = 5; gy = 11; break;
    case 'flail': c.width = 46; c.height = 16;
      px(g, 0, 6, 14, 4, ol); px(g, 1, 7, 12, 2, '#7a4a2a');
      for (let i = 0; i < 5; i++) { px(g, 14 + i * 4, 7, 3, 2, '#9aa2b4'); }
      g.fillStyle = ol; g.beginPath(); g.arc(38, 8, 8, 0, 7); g.fill(); g.fillStyle = '#7a8296'; g.beginPath(); g.arc(38, 8, 6, 0, 7); g.fill();
      px(g, 30, 7, 2, 2, '#c8d0e0'); px(g, 37, 0, 2, 2, '#c8d0e0'); px(g, 37, 14, 2, 2, '#c8d0e0'); px(g, 44, 7, 2, 2, '#c8d0e0'); gx = 4; gy = 8; break;
    case 'club': c.width = 30; c.height = 10;
      px(g, 0, 3, 30, 5, ol); px(g, 1, 4, 10, 3, '#6a4a2a'); px(g, 11, 2, 18, 7, ol); px(g, 12, 3, 16, 5, '#8a5a32'); px(g, 18, 3, 2, 2, '#c8c8c8'); px(g, 24, 6, 2, 2, '#c8c8c8'); gx = 4; gy = 5; break;
    case 'knife': c.width = 18; c.height = 6;
      px(g, 0, 2, 6, 3, ol); px(g, 1, 3, 4, 1, '#3a2a2a'); px(g, 6, 1, 11, 4, ol); px(g, 6, 2, 10, 2, '#dfe6f2'); gx = 3; gy = 3; break;
    case 'pike': c.width = 58; c.height = 9;
      px(g, 0, 3, 46, 3, ol); px(g, 1, 4, 44, 1, '#5a4a3a'); px(g, 46, 1, 11, 7, ol); px(g, 47, 2, 9, 5, '#9aa2b4'); gx = 18; break;
  }
  return stageWeapons[id] = { c, gx, gy };
}

function combatCell(g, row, frame, x, y, size, tint) {
  const sheet = fxImg('combat');
  if (!ready(sheet)) return false;
  const srcX = (frame + (row % 2) * 4) * CELL, srcY = Math.floor(row / 2) * CELL;
  const dx = Math.round(x - size / 2), dy = Math.round(y - size / 2);
  if (!tint) {
    g.drawImage(sheet, srcX, srcY, CELL, CELL, dx, dy, size, size);
    return true;
  }
  const key = [row, frame, tint].join('|');
  let cell = Tints.get(key);
  if (!cell) {
    cell = document.createElement('canvas');
    cell.width = cell.height = CELL;
    const ctx = cell.getContext('2d');
    ctx.drawImage(sheet, srcX, srcY, CELL, CELL, 0, 0, CELL, CELL);
    ctx.globalCompositeOperation = 'source-atop';
    ctx.globalAlpha = 0.32;
    ctx.fillStyle = tint;
    ctx.fillRect(0, 0, CELL, CELL);
    Tints.set(key, cell);
  }
  g.drawImage(cell, dx, dy, size, size);
  return true;
}

// A firing pose includes anticipation, aim, release and recovery. Release keys off the
// exact simulation tick so changing a weapon's windup keeps sound and sprites aligned.
function shotFrame(t, windup, duration) {
  if (t < windup) return t * 2 < windup ? 0 : 1;
  return t < windup + Math.min(6, (duration - windup) / 2) ? 2 : 3;
}

// Each stroke uses the original pose's hand as its pivot. The anticipation,
// contact and settle follow the same ticks in a live game and a network snapshot.
const STROKES = {
  //                  guard, load, finish, family, visible pixels beyond the grip
  katana:         [-48, -136, 45, 'cut', 37],
  scimitar:       [-54, -113, 58, 'cut', 29],
  'twin-blades':  [-42, -153, 69, 'cut', 29],
  greatsword:     [-62, -171, 52, 'weight', 31],
  axe:            [-58, -152, 67, 'weight', 32],
  halberd:        [-39, -146, 39, 'weight', 29],
  hammer:         [-62, -137, 76, 'weight', 33],
  mace:           [-59, -116, 65, 'weight', 28],
  cudgel:         [-52, -100, 45, 'weight', 28],
  bo:             [-40, -156, 77, 'turn', 39],
  flail:          [-50, -119, 68, 'turn', 37],
  spear:          [-29, -36, 3, 'thrust', 43],
  rapier:         [-35, -49, -6, 'thrust', 29],
  staff:          [-57, -133, 54, 'turn', 27],
  wand:           [-44, -83, 18, 'cut', 25],
  rod:            [-55, -116, 40, 'cut', 28],
  scepter:        [-62, -128, 59, 'weight', 27],
  bow:            [-15, -64, 26, 'cut', 19],
  crossbow:       [-10, -38, 10, 'thrust', 20],
};
const blend = (a, b, k) => a + (b - a) * k;
const unit = k => Math.max(0, Math.min(1, k));

function playerStroke(o, w, profile) {
  const [guard, back, end, family, radius] = profile;
  const thrust = family === 'thrust', weighted = family === 'weight';
  const reverse = o.cb === 2 && !thrust;
  const load = reverse ? end + 5 : back;
  const finish = reverse ? back + 15 : end;
  const startup = w.startup, activeEnd = startup + w.active;
  const t = o.t, swing = t > startup && t <= activeEnd;
  const attackAngle = tick => {
    if (tick <= startup) return blend(guard, load, ease(unit(tick / startup)));
    if (tick <= activeEnd) {
      const k = (tick - startup) / w.active;
      // The head of a hammer gathers speed late; an edge or point snaps out early.
      return blend(load, finish, weighted ? k * k : 1 - (1 - k) ** 2);
    }
    const k = unit((tick - activeEnd) / w.recovery);
    const overshoot = (reverse ? -1 : 1) * (weighted ? 18 : 9);
    return blend(finish, guard, ease(k)) + Math.sin(k * Math.PI * 2) * (1 - k) * overshoot;
  };
  const poses = thrust ? [14, 11, 12, 13] : reverse ? [25, 14, 15, 13]
    : weighted ? [25, 29, 30, 10] : [25, 11, 12, 13];
  const body = t <= startup ? Number(t * 2 >= startup) : swing ? 2 : 3;
  const angles = [attackAngle(t - 1.75), attackAngle(t - .85), attackAngle(t)];
  const pull = t <= startup ? ease(unit(t / startup))
    : swing ? 1 - ease(unit((t - startup) / w.active * 1.7)) : 0;
  return { pose: poses[body], ang: angles[2], phase: swing ? 2 : t > activeEnd ? 3 : 0,
    swoosh: swing, strokeAngles: angles, radius, thrust,
    depthScale: thrust ? 1 - .36 * pull : 1,
    chainLag: blend(angles[0], angles[1], .5) - angles[2] };
}

function castAngle(t, timing, guard, loaded, release, recoil) {
  const apex = Math.max(1, timing.windup - 3);
  if (t <= apex) return blend(guard, loaded, ease(unit(t / apex)));
  if (t < timing.windup) return blend(loaded, release, ease((t - apex) / (timing.windup - apex)));
  const elapsed = t - timing.windup;
  if (elapsed <= 2) return blend(release, recoil, ease(elapsed / 2));
  return blend(recoil, guard, ease(unit((elapsed - 2) / Math.max(1, timing.duration - timing.windup - 2))));
}

function combatPose(o, id, weapon) {
  const classId = o.cl || (weapon && weapon.classId);
  if (o.st === 'cast' || o.st === 'shoot' || o.st === 'heal') {
    const timing = S.classMoveTiming(classId, o.w, Boolean(o.ab));
    const phase = shotFrame(o.t, timing.windup, timing.duration);
    if (o.st === 'heal') {
      const rod = weapon?.gear === 'rod';
      return { pose: (rod ? [25, 27, 31, 25] : [25, 15, 31, 27])[phase], ang: castAngle(o.t, timing, -55, rod ? -110 : -134, -90, -78), phase };
    }
    if (o.st === 'shoot') {
      const crossbow = weapon && weapon.gear === 'crossbow';
      return { pose: (crossbow ? [25, 27, 13, 25] : [14, 25, 11, 13])[phase], ang: castAngle(o.t, timing, crossbow ? -10 : -15, -3, -4, crossbow ? -18 : -11), phase,
        rangedFrame: o.t < timing.windup ? Math.min(3, Math.floor(o.t * 4 / timing.windup))
          : 4 + Math.min(3, Math.floor((o.t - timing.windup) * 4 / (timing.duration - timing.windup))) };
    }
    const cast = CAST_POSES[weapon?.gear] || CAST_POSES.staff;
    return { pose: cast.body[phase], ang: castAngle(o.t, timing, ...cast.degrees), phase };
  }
  if (o.st === 'ranged' && weapon && weapon.ranged) {
    const { startup, recovery } = weapon.ranged;
    const phase = shotFrame(o.t, startup, startup + recovery);
    const angle = Math.atan2(o.ay - o.y, Math.abs(o.ax - o.x)) * 180 / Math.PI;
    const aim = Math.max(-28, Math.min(28, angle || 0));
    if (id === 'bow') return { pose: [14, 25, 11, 13][phase], ang: [-28, aim, aim, 14][phase], phase };
    return { pose: [14, 15, 12, 13][phase], ang: [-48, -105, aim, 35][phase], phase };
  }
  if (o.st !== 'attack' || !weapon) return null;
  const profile = o.cl && STROKES[weapon.gear || id];
  if (profile) return playerStroke(o, weapon, profile);
  const t = o.t, a = weapon.startup, b = a + weapon.active;
  const phase = t <= a ? 0 : t <= b ? 1 : 2;
  const k = phase === 0 ? t / a : phase === 1 ? (t - a) / weapon.active : Math.min(1, (t - b) / weapon.recovery);
  const swing = phase === 1;
  const trailFrame = Math.min(3, Math.max(0, Math.ceil(k * 4) - 1));
  const action = (body, angle) => ({ pose: body[phase], ang: angle[phase], phase: swing ? 2 : phase, swoosh: swing, trailFrame });
  if (id === 'scimitar' || id === 'twin-blades') {
    const rising = (o.cb || 1) % 2 === 0;
    return rising ? action([14, 15, 25], [48, 65 - 175 * k, -102 + 55 * k])
      : action([25, 12, 13], [-95, -105 + 140 * k, 35 - 60 * k]);
  }
  if (id === 'hammer' || id === 'mace' || id === 'cudgel') {
    return action([15, 12, 10], [-90 - 45 * k, -140 + 204 * k, 64 - 52 * k]);
  }
  if (id === 'spear' || id === 'rapier' || id === 'pike') {
    return action([14, 12, 13], [-12 - 18 * k, -4 + 8 * k, 8 - 40 * k]);
  }
  if (id === 'axe' || id === 'greatsword' || id === 'halberd') {
    return action([29, 30, 13], [-62 - 103 * k, -165 + 195 * k, 30 - 70 * k]);
  }
  if (id === 'bo' || id === 'flail') {
    const backswing = (o.cb || 1) % 2 === 0;
    return backswing ? action([29, 30, 13], [75, 80 - 193 * k, -113 + 50 * k])
      : action([11, 12, 13], [-70 - 69 * k, -139 + 200 * k, 61 - 65 * k]);
  }
  return null;
}

const HEAVY_GEAR = new Set(['hammer', 'mace', 'cudgel', 'axe', 'greatsword', 'halberd']);

function authoredPose(o, id, weapon, base, native) {
  const clips = o.cl && (native?.clips || M.fighters[o.f]?.clips);
  if (!clips) return base;
  let clip;
  let frame;
  const t = o.t;
  switch (o.st) {
    case 'down': case 'dead': {
      if (!native) return base;
      const range = o.st === 'dead' ? clips.death || clips.defeat : clips.defeat || clips.death;
      if (!range) return base;
      return { ...base, lying: false, tilt: false, pose: range[0] + Math.min(range[1] - 1, Math.floor(t / 5)), fallback: base.pose };
    }
    case 'heal': case 'cast':
      clip = 'cast'; frame = base.phase; break;
    case 'shoot':
      clip = native?.rangedClip || (clips.authoredRanged ? 'authoredRanged' : clips.ranged ? 'ranged' : 'cast');
      frame = clips.authoredRanged ? base.rangedFrame : base.phase; break;
    case 'hit':
      clip = 'recoil'; frame = Math.floor(t / 4); break;
    case 'dash':
      clip = 'dash'; frame = Math.floor(t / 5); break;
    case 'jump':
      clip = 'jump'; frame = t < 2 ? 0 : t < 6 ? 1 : o.z > 24 && t < 18 ? 2 : 3; break;
    case 'jumpatk':
      clip = 'airKick'; frame = Math.floor(t / 4); break;
    case 'special':
      clip = 'special'; frame = Math.floor(t / 9); break;
    case 'attack':
      if (!weapon || !HEAVY_GEAR.has(id)) return base;
      clip = 'heavy';
      if (t <= weapon.startup) frame = t * 2 <= weapon.startup ? 0 : 1;
      else if (t <= weapon.startup + weapon.active) frame = (t - weapon.startup) * 2 <= weapon.active ? 2 : 3;
      else frame = 4;
      break;
    default: return base;
  }
  const range = clips[clip];
  if (native && range) {
    const ticks = ({ hit: 17, dash: 14, jump: 24, jumpatk: 20, special: 36 })[o.st];
    if (o.st === 'shoot' || o.st === 'cast' || o.st === 'heal') {
      const timing = S.classMoveTiming(o.cl, o.w, Boolean(o.ab));
      const release = Math.floor(range[1] / 2);
      frame = t < timing.windup ? Math.floor(t * release / timing.windup)
        : release + Math.floor((t - timing.windup) * (range[1] - release) / (timing.duration - timing.windup));
    } else if (ticks) frame = Math.floor(t * range[1] / ticks);
    else if (clip === 'heavy') {
      const total = weapon.startup + weapon.active + weapon.recovery;
      frame = Math.floor(t * range[1] / total);
    }
  }
  return range ? { ...base, pose: range[0] + Math.min(frame, range[1] - 1), fallback: base.pose } : base;
}

function pose(o, id, weapon, native) {
  const base = combatPose(o, id, weapon) || fighterPose(o, weapon);
  const profile = o.cl && STROKES[weapon?.gear || id];
  if (profile && (o.st === 'idle' || o.st === 'walk')) {
    const walk = o.st === 'walk';
    base.ang = profile[0] + Math.sin(o.t / (walk ? 5 : 12)) * (walk ? 5 : 2);
  }
  return authoredPose(o, id, weapon, base, native);
}

// One simulated seat has one collision origin. The second combo stroke exchanges
// the partners' positions before contact; roles and offsets are snapshot-derived.
const PAIR_POSES = {
  idle:[0,1], walk:[32,33,34,35,36,37,38,39], jab:[11,12,12,13],
  heavy:[13,15,15,12,26,13], cast:[29,27,30,13], ranged:[29,27,30,13],
  special:[7,11,12,13,15,29,30,13], recoil:[0,24,24,7,0], defeat:[24,7,20,20,7,0],
};
// Rightmost phase-two ink of grip-centred gear atlas cells, measured from x=32.
const PAIR_TIP = {0:32,1:32,2:4,3:29,4:30,5:32,24:32,25:32,26:32,27:32,28:32,29:23,30:31,31:31,32:30,33:30,34:30};
function pairTipLength(o, weapon) {
  const row = CLASS_ROWS[o.cl]?.[weapon.gear] ?? WEAPON_ROWS[weapon.id];
  if (row !== undefined) return PAIR_TIP[row];
  const art = R.weapon(weapon.id);
  return art.c.width - art.gx;
}

function pairLayout(o, w, meta) {
  const f = M.fighters[o.f], t = o.t, scale = R.fighterScale;
  const melee = o.st === 'attack' && w;
  const second = melee && o.cb === 2;
  const casting = o.st === 'cast' || o.st === 'shoot' || o.st === 'heal';
  const hit = melee ? w.startup + 1 : 0;
  const end = melee ? w.startup + w.active + w.recovery + (o.cb === 3 ? 6 : 0) : 1;
  const plant = melee ? ease(unit(t / hit)) *
    (1 - ease(unit((t - w.startup - w.active) / Math.max(1,end - w.startup - w.active)))) : 0;
  const timing = casting ? S.classMoveTiming(o.cl, o.w, Boolean(o.ab)) : null;
  const spacing = (meta?.spacing || 61.2) * scale / 2;
  // Solana's approved down animation uses upright reaction art and a foot pivot.
  // Hold that pose until a real revive advances; other pairs have authored falls.
  const solanaDown = f.id === 'solanadelray-duo' && ['down','dead','knock','lying'].includes(o.st);
  const downAge = o.st === 'down' && Number.isFinite(o.dt) ? Math.max(t, S.DOWN_TICKS - o.dt) : t;
  const rising = o.st === 'down' ? unit(((o.rv || 0) - (S.REVIVE_TICKS - 17)) / 17) : 0;
  const base = pose(o, w?.id, w);
  const members = [0,1].map(i => {
    const member = meta?.pair?.[i];
    const active = melee && (second ? i === 1 : i === 0);
    let action = 'idle', progress = (t / 52 + i * .23) % 1, contactTick = 0, duration = 1;
    if (active) { action = second ? 'heavy' : 'jab'; contactTick = hit; duration = end; }
    else if (melee && second) { action = 'recoil'; progress = Math.sin(Math.PI * unit(t / end)) * .65; }
    else if (casting) { action = o.st === 'shoot' ? 'ranged' : 'cast'; contactTick = timing.windup; duration = timing.duration; }
    else if (o.st === 'walk') { action = 'walk'; progress = (t / 40 + i * .25) % 1; }
    else if (o.st === 'special') { action = 'special'; progress = unit(t / 36); }
    else if (o.st === 'hit') { action = 'recoil'; progress = unit(t / 17); }
    else if (['down','dead','lying','knock'].includes(o.st)) {
      action = 'defeat';
      progress = solanaDown ? Math.min(.48,downAge*1.75/66) + rising*.51 : Math.min(.68, t / 25);
    } else if (o.st !== 'idle' && !melee) action = null;
    let compact = member?.compact ?? i * 40, index;
    let nativePose;
    if (action) {
      const seq = member?.actions?.[action] || PAIR_POSES[action];
      const contact = member?.contact?.[action] ?? ({jab:1, heavy:3, cast:2, ranged:2})[action];
      if (contactTick) {
        index = t < contactTick ? Math.floor(t * contact / contactTick)
          : contact + Math.floor((t - contactTick) * (seq.length - contact) / Math.max(1,duration - contactTick));
      } else index = Math.floor(progress * seq.length);
      index = Math.min(seq.length - 1, Math.max(0,index));
      nativePose = member ? seq[index] : null;
      compact += PAIR_POSES[action][Math.min(PAIR_POSES[action].length-1,Math.floor(index*PAIR_POSES[action].length/seq.length))];
    } else {
      const local = root.AssetLoader.poseIndex(base.pose);
      const fallback = local >= 0 && local < 40 ? local : 0;
      nativePose = member ? member.start + fallback : null;
      compact += fallback;
    }
    compact = meta?.compactFrames?.[nativePose] ?? compact;
    const hand = meta?.hands[nativePose] || f.hands[i] || f.hands[0];
    const p = { ...base, pose:nativePose, phase:0, ang:-38, swoosh:false, lying:false, tilt:false };
    let x = i ? -spacing : spacing, floor = i ? -2 : 2, lift = 0;
    if (melee) {
      if (active) {
        const target = w.reach + (o.cb === 3 ? 8 : 0) - (hand[0] - 3 - f.foot[0]) * scale - pairTipLength(o,w);
        x = blend(x, target, plant);
        p.ang = t < hit ? blend(-38,-124,ease(unit(t / Math.max(1,w.startup)))) :
          t === hit ? 0 : blend(14, -38, ease(unit((t-hit)/(end-hit))));
        p.phase = t < hit ? (t === 0 ? 0 : 1) : t <= w.startup + w.active ? 2 : 3;
        p.swoosh = p.phase === 2;
      } else if (second) x = blend(x,-spacing-7,plant);
      if (second) floor = blend(floor,i ? 3 : -3,plant);
    } else if (casting) {
      const plant = ease(unit(t / timing.windup)) * (1 - ease(unit((t - timing.windup - 2) / Math.max(1,timing.duration - timing.windup - 2))));
      // Align the lead's authored glove to fireClassShot's actual (12,-24) origin.
      if (!i) {
        x = blend(x,12 - (hand[0] - f.foot[0]) * scale,plant);
        lift = plant * (-24 - (hand[1] - f.foot[1]) * scale - floor);
      } else x -= plant * 8;
      p.ang = 28;
    } else if (o.st === 'special') { p.ang = base.ang; p.swoosh = base.swoosh; }
    if (solanaDown) p.bodyAngle = (i ? -.84 : .84) * Math.min(1,downAge/16,1-rising);
    return { i, x, floor, lift, hand, P:p, pose:nativePose, compact, active, facing:member?.facing || 1 };
  });
  if (melee) {
    const attacker = members[second ? 1 : 0], partner = members[second ? 0 : 1];
    partner.x = blend(partner.x,Math.min(partner.x,attacker.x-spacing),plant);
  }
  if (second) {
    // Lift the crossing partner as their horizontal silhouettes overlap.
    members[1].lift -= 13 * (1 - ease(unit(Math.abs(members[0].x-members[1].x) / Math.max(1,spacing*1.3))));
  }
  return members.sort((a,b) => a.floor-b.floor);
}

// The ball and grip are cropped from the original Coop flail. Five links bend
// from the turning handle toward the lagging head, including during recovery.
function flail(g, o, P) {
  const { c } = weapon('flail');
  const lag = Math.max(-95, Math.min(95, P.chainLag || 0));
  const rest = Math.sin((64 - P.ang) * Math.PI / 180) * 57;
  const bend = (rest * (P.swoosh ? .12 : .8) + lag * 1.25 + Math.sin(o.t / 6) * 4) * Math.PI / 180;
  let x = 8, y = 0;
  g.drawImage(c, 0, 0, 14, 16, -4, -8, 14, 16);
  for (let i = 0; i < 5; i++) {
    const a = bend * (.4 + i * .15);
    x += Math.cos(a) * 4.1; y += Math.sin(a) * 4.1;
    const xx = Math.round(x), yy = Math.round(y);
    g.fillStyle = '#35384b'; g.fillRect(xx - 2, yy - 1, 5, 3);
    g.fillStyle = '#c8d0e0'; g.fillRect(xx - 1, yy - 1, 3, 1);
  }
  g.drawImage(c, 30, 0, 16, 16, Math.round(x + Math.cos(bend) * 5) - 8, Math.round(y + Math.sin(bend) * 5) - 8, 16, 16);
}

function gear(g, o, id, P, hand, scale, weapon) {
  // The thrown knife leaves the Shadow's hand on the release frame.
  if (id === 'knife' && o.st === 'ranged' && P.phase >= 2) return true;
  const classId = o.cl || (weapon && weapon.classId);
  const variants = CLASS_ROWS[classId];
  const throwing = id === 'knife' && o.st === 'ranged';
  const row = throwing ? 35 : variants ? variants[weapon && weapon.gear] : WEAPON_ROWS[id];
  if (row === undefined && !(o.cl && STROKES[id])) return false;
  g.save();
  g.translate(hand[0] - 3, hand[1]);
  const bowAtRest = !o.cl && id === 'bow' && (o.st === 'idle' || o.st === 'walk');
  g.rotate((bowAtRest ? -15 : P.ang) * Math.PI / 180);
  if (P.depthScale) g.scale(P.depthScale, 1);
  let drawn = true;
  if (row !== undefined) {
    drawn = combatCell(g, row, P.phase || 0, 0, 0, CELL / scale, weapon && weapon.tint);
  } else {
    g.scale(1 / scale, 1 / scale);
    if (id === 'flail') flail(g, o, P);
    else {
      const { c, gx, gy } = R.weapon(id);
      g.drawImage(c, -gx, -gy);
    }
  }
  g.restore();
  return drawn;
}

function shadowFrame(e, weapon) {
  switch (e.st) {
    case 'walk': return 1 + (Math.floor(e.t / 6) % 4);
    case 'attack': return e.t <= weapon.startup ? 5 : e.t <= weapon.startup + weapon.active ? 6 : 7;
    case 'ranged': {
      const { startup, echo = 0 } = weapon.ranged;
      if (e.t < startup) return 8;
      if (e.t < startup + 6) return 9;
      if (e.t < startup + echo) return 8;
      return e.t < startup + echo + 6 ? 9 : 10;
    }
    case 'hit': case 'grabbed': case 'knock': return 11;
    case 'lying': case 'dead': return 12;
    default: return 0;
  }
}

function drawShadow(g, sheet, e, weapon, sx, sy, alpha) {
  if (!Number.isInteger(e.sh) || !ready(sheet)) return false;
  const col = shadowFrame(e, weapon);
  g.save();
  g.globalAlpha = alpha;
  g.translate(Math.round(sx), Math.round(sy));
  g.scale(e.fc * 1.6, 1.6);
  g.drawImage(sheet, col * CELL, e.sh * CELL, CELL, CELL, -32, -56, CELL, CELL);
  g.restore();
  return true;
}

function strokeTrail(g, P, hand, scale) {
  g.save();
  g.translate(hand[0] - 3, hand[1]);
  g.scale(1 / scale, 1 / scale);
  const reach = P.radius;
  if (P.thrust) {
    g.rotate(P.ang * Math.PI / 180);
    g.fillStyle = '#dcefff99';
    g.fillRect(9, -4, Math.max(5, reach - 17), 1); g.fillRect(15, 4, Math.max(4, reach - 19), 1);
  } else {
    for (let i = 0; i < 2; i++) {
      const a = P.strokeAngles[i] * Math.PI / 180, b = P.strokeAngles[i + 1] * Math.PI / 180;
      if (Math.abs(b - a) < .025) continue;
      g.beginPath();
      g.arc(0, 0, reach, a, b, b < a);
      g.arc(0, 0, reach - (i ? 3 : 1), b, a, b > a);
      g.closePath(); g.fillStyle = i ? '#fff2ceae' : '#b0d3ea80'; g.fill();
    }
  }
  g.restore();
  return true;
}

function trail(g, id, P, hand, scale) {
  if (P.strokeAngles) return strokeTrail(g, P, hand, scale);
  const row = TRAIL_ROWS[id];
  if (row === undefined) return false;
  g.save();
  g.translate(hand[0], hand[1]);
  let drawn;
  if (row === 20 && P.trailFrame !== undefined) {
    drawn = combatCell(g, row, P.trailFrame, 22, 16, 64);
  } else {
    g.rotate((P.ang - 18) * Math.PI / 180);
    const weapon = R.weapon(id);
    const len = weapon.c.width - weapon.gx;
    const size = WEAPON_ROWS[id] !== undefined ? 60 : Math.min(102, Math.max(54, len * 2.08));
    drawn = combatCell(g, row, P.trailFrame ?? 1, 0, 0, size);
  }
  g.restore();
  return drawn;
}

function projectile(g, p, sx, sy, shadowSheet) {
  const art = root.CoopFighterProjectiles?.[M.fighters?.[p.f]?.id];
  if (art) {
    const sheet = img(root.AssetLoader.fighterProjectiles);
    if (ready(sheet)) {
      const age = p.t / 60;
      const index = art.frames[Math.floor(p.t / (art.frameMs / (1000 / 60))) % art.frames.length];
      const angle = art.aim ? Math.atan2(p.vy || 0, p.vx) : 0;
      g.save();
      g.translate(Math.round(sx), Math.round(sy));
      if (art.mirrorX && p.vx < 0) g.scale(-1, 1);
      const wobble = art.wobble ? Math.sin(age * art.wobble[1]) * art.wobble[0] : 0;
      g.rotate(angle + age * art.spin + wobble);
      g.imageSmoothingEnabled = false;
      const size = art.size;
      g.drawImage(sheet, index % 8 * 96, Math.floor(index / 8) * 96, 96, 96, -size / 2, -size / 2, size, size);
      g.restore();
      return true;
    }
  }
  const imported = p.k === 'enemyBolt' || p.k === 'enemyTwin';
  const row = imported ? SHOT_ROWS.enemyArrow : SHOT_ROWS[p.k];
  if (row === undefined) return false;
  // Screen y changes with belt depth; vx/vy are actual velocity on that plane.
  const spin = p.k === 'knife' ? p.t * 0.55 * Math.sign(p.vx) : 0;
  const frame = Math.floor(p.t / 3) % 4;
  const enemyShot = ENEMY_SHOTS.get(p.k);
  const source = enemyShot && root.AssetLoader.enemyProjectileSheet?.(enemyShot[0]);
  const sheet = source && img(source);
  g.save(); g.translate(Math.round(sx), Math.round(sy)); g.rotate(Math.atan2(p.vy || 0, p.vx) + spin);
  let drawn;
  if (ready(sheet) && sheet.naturalWidth === 4 * CELL && sheet.naturalHeight === ENEMY_SHOTS.size * CELL) {
    const [enemyRow, size] = enemyShot;
    g.imageSmoothingEnabled = false;
    g.drawImage(sheet, frame * CELL, enemyRow * CELL, CELL, CELL, -size / 2, -size / 2, size, size);
    drawn = true;
  } else if (imported && Number.isInteger(p.sh) && ready(shadowSheet)) {
    const echo = p.k === 'enemyTwin';
    const size = (echo ? 59 : 53) + (frame % 2) * 3;
    // Warm motion ticks distinguish hostile shots even when the source art is dark.
    g.fillStyle = '#4d2042'; g.fillRect(-17, -2, 10, 4);
    g.fillStyle = echo ? '#fff1bb' : '#ffd395';
    g.fillRect(-16, -1, 7, 2);
    if (echo) g.fillRect(-14, 3, 5, 1);
    g.drawImage(shadowSheet, 13 * CELL, p.sh * CELL, CELL, CELL, -size / 2, -size / 2, size, size);
    drawn = true;
  } else {
    const weapon = S.WEAPONS[p.w];
    const size = p.k === 'arcane-orb' ? 49 : weapon?.gear === 'crossbow' ? 34 : 41;
    drawn = combatCell(g, row, frame, 0, 0, size, weapon?.tint);
  }
  g.restore();
  return drawn;
}

// Impact burst frame f (0..3), row 0 orange, 1 violet.
function burstFrame(g, row, f, x, y, size, alpha) {
  const im = fxImg('burst'); if (!ready(im)) return false;
  g.save(); g.globalAlpha = alpha; g.drawImage(im, f * 48, row * 48, 48, 48, Math.round(x - size / 2), Math.round(y - size / 2), size, size); g.restore();
  return true;
}
// Rear sweep: crystal spikes ripple up and collapse only when the strike lands.
function sweepSpikes(g, bw, camX, list, lx, lw) {
  const im = fxImg('spikes'); if (!ready(im)) return false;
  const warn = S.SWEEP_WARN, rear = -bw.fc, x0 = bw.x - camX;
  for (let row = 0; row < 4; row++) {
    const ly = 12 + row * 32, gy = FLOOR_TOP + ly;
    for (let col = 0; ; col++) {
      const x = x0 + rear * ((bw.w || 150) * 0.3 + 14 + col * 30 + (row % 2) * 15);
      if (x < lx - 10 || x > lx + lw + 10) { if (col > 12) break; if ((x - x0) * rear > lw + 40) break; continue; }
      if (bw.t < warn) continue;
      const e = bw.t - warn - Math.floor(col * 0.7) - (row % 2); // spikes ripple outward
      if (e < 0) continue;
      list.push({ y: ly - 0.2, d: () => {
        if (e < 12) {
          const h = Math.round(56 * Math.min(1, (e + 1) / 4)), w = 37;
          g.drawImage(im, 0, 63 - Math.round(h * 63 / 56), 42, Math.round(h * 63 / 56), Math.round(x - w / 2), gy - h + 2, w, h);
        } else if (e < 20) {
          const f = Math.floor((e - 12) / 2);
          g.drawImage(im, f * 42, 71, 42, 16, Math.round(x - 19), gy - 14, 38, 14);
        }
      } });
    }
  }
  return true;
}

function drawFx(g, f, camX) {
  const sx = f.x - camX, sy = FLOOR_TOP + f.y - f.z;
  const authored = root.CoopBossFxSelection?.effect(f);
  if (authored?.ended) return;
  if (authored && drawRegisteredBossFx(g, authored, sx, sy,
    f.k === 'bossSpecialImpact' ? f.sm + 25 : f.sm || 82, false, FLOOR_TOP + f.y)) return;
  if (f.k === 'bossSpecialImpact') {
    const ph = M.bosses[f.bi].phases[f.ph], color = S.bossExtraAttack(f.bi, 'special').color;
    const size = f.sm, age = f.t / 36, alpha = Math.max(0, 1 - age);
    const radius = size * (0.18 + age * 0.74);
    g.save();
    g.globalAlpha = alpha * 0.8;
    g.strokeStyle = color; g.lineWidth = 4 - age * 3;
    g.beginPath(); g.ellipse(sx, sy + 9, radius, radius * 0.35, 0, 0, 7); g.stroke();
    g.globalAlpha = alpha * 0.55;
    g.strokeStyle = color; g.lineWidth = 1.5;
    g.beginPath(); g.ellipse(sx, sy + 9, radius * 0.85, radius * 0.3, 0, 0, 7); g.stroke();
    g.fillStyle = color;
    for (let i = 0; i < 10; i++) {
      const angle = i * 0.628 + (f.id % 19) * 0.21;
      const dx = Math.cos(angle) * radius, dy = Math.sin(angle) * radius * 0.55;
      g.fillRect(Math.round(sx + dx), Math.round(sy + dy - 35 * age), i % 2 ? 4 : 2, 2);
    }
    g.globalAlpha = alpha;
    drawBossFx(g, ph, 3, Math.min(3, Math.floor(f.t / 8)), sx, sy, size + 25, false);
    g.restore();
    return;
  }
  if (f.k === 'bossHit') {
    const color = S.bossExtraAttack(f.bi, 'special').color;
    const r = 6 + f.t * 1.6;
    g.save();
    g.globalAlpha = Math.max(0, 1 - f.t / 14);
    g.fillStyle = color;
    for (let i = 0; i < 5; i++) {
      const angle = i * Math.PI * 0.4 + f.id;
      g.fillRect(Math.round(sx + Math.cos(angle) * r), Math.round(sy + Math.sin(angle) * r), 5, 3);
    }
    g.restore();
    return;
  }
  if (f.k === 'bossImpact') {
    const ph = M.bosses[f.bi]?.phases[f.ph];
    const frame = ph?.fxColumns ? Math.min(15, Math.floor(f.t * 16 / 24)) : Math.min(3, Math.floor(f.t / 6));
    if (ph && drawBossFx(g, ph, 3, frame, sx, sy, f.sm || 82, false)) return;
    f = { ...f, k: 'boom' };
  }
  if (HIT_ROWS[f.k] !== undefined) {
    const heal = f.k === 'class-heal', frameTicks = heal ? 6 : 3;
    const frame = Math.min(3, Math.floor(f.t / frameTicks));
    const life = heal ? 30 : 15;
    g.save(); g.globalAlpha = Math.max(0, Math.min(1, (life - f.t) / 5));
    const drawn = combatCell(g, HIT_ROWS[f.k], frame, sx, sy - (heal ? 6 : 0), heal ? 62 : 44);
    g.restore();
    if (drawn) return;
  }
  if (f.k === 'spark') {
    g.strokeStyle = f.t < 4 ? '#fff' : '#ffd23d'; g.lineWidth = 2;
    const r = 4 + f.t * 1.4;
    for (let i = 0; i < 6; i++) { const a = i * 1.047 + f.id; g.beginPath(); g.moveTo(sx + Math.cos(a) * r * .4, sy + Math.sin(a) * r * .4); g.lineTo(sx + Math.cos(a) * r, sy + Math.sin(a) * r); g.stroke(); }
  } else if (f.k === 'boom' && fxImg('burst') && ready(fxImg('burst'))) {
    const size = f.sm ? 34 : 60, fr = Math.min(3, Math.floor(f.t / 5));
    if (f.t < 6) { g.fillStyle = `rgba(255,190,80,${0.5 * (1 - f.t / 6)})`; g.beginPath(); g.arc(sx, sy, size * 0.45, 0, 7); g.fill(); }
    burstFrame(g, 0, fr, sx, sy, size * (fr === 2 ? 1.15 : 1), fr < 3 ? 1 : Math.max(0, 1 - (f.t - 15) / 17));
  } else if (f.k === 'boom') {
    const r = (f.sm ? 10 : 20) * Math.min(1, f.t / 8) + f.t * 0.4;
    g.globalAlpha = Math.max(0, 1 - f.t / 32);
    g.fillStyle = '#ff6a1a'; g.beginPath(); g.arc(sx, sy, r, 0, 7); g.fill();
    g.fillStyle = '#ffd23d'; g.beginPath(); g.arc(sx, sy, r * 0.65, 0, 7); g.fill();
    g.fillStyle = '#ffad3d'; g.beginPath(); g.arc(sx, sy, r * 0.3 * Math.max(0, 1 - f.t / 12), 0, 7); g.fill();
    g.globalAlpha = 1;
  } else if (f.k === 'ring') {
    g.strokeStyle = `rgba(255,255,255,${1 - f.t / 20})`; g.lineWidth = 3; g.beginPath(); g.ellipse(sx, sy, 10 + f.t * 4, 4 + f.t * 1.3, 0, 0, 7); g.stroke();
  } else if (f.k === 'text') {
    g.globalAlpha = Math.max(0, 1 - f.t / 60); text(g, f.tx, sx, sy - f.t * 0.6, 8, '#fff', 'center'); g.globalAlpha = 1;
  } else if (f.k === 'parry') {
    const a = Math.max(0, 1 - f.t / 16);
    g.strokeStyle = `rgba(255,255,255,${a})`; g.lineWidth = 3; g.beginPath(); g.arc(sx, sy, 8 + f.t * 2, 0, 7); g.stroke();
    g.fillStyle = `rgba(140,220,255,${a * .6})`; g.beginPath(); g.arc(sx, sy, 6, 0, 7); g.fill();
  } else if (f.k === 'wave' || f.k === 'thrust') {
    const a = Math.max(0, 1 - f.t / 18), d = f.sm || 1, len = f.k === 'wave' ? 170 : 150;
    g.fillStyle = f.k === 'wave' ? `rgba(255,190,90,${a * .55})` : `rgba(220,240,255,${a * .6})`;
    const x0 = sx, x1 = sx + d * len * Math.min(1, f.t / 6);
    g.fillRect(Math.min(x0, x1), sy - (f.k === 'wave' ? 6 : 3), Math.abs(x1 - x0), f.k === 'wave' ? 12 : 6);
  } else if (f.k === 'nova') {
    const r = 20 + f.t * 8, a = Math.max(0, 1 - f.t / 40);
    g.strokeStyle = `rgba(255,170,60,${a})`; g.lineWidth = 6; g.beginPath(); g.ellipse(sx, sy, r, r * .35, 0, 0, 7); g.stroke();
    g.strokeStyle = `rgba(255,255,200,${a})`; g.lineWidth = 2; g.beginPath(); g.ellipse(sx, sy, r * .8, r * .28, 0, 0, 7); g.stroke();
    if (f.t < 8) { g.fillStyle = `rgba(255,240,200,${0.35 * (1 - f.t / 8)})`; g.fillRect(0, 0, W, H); }
    const im = fxImg('burst');
    if (ready(im) && f.t < 24) { g.save(); g.translate(sx, sy); g.scale(1, 0.4); burstFrame(g, 1, Math.min(3, 1 + Math.floor(f.t / 8)), 0, 0, 60 + f.t * 6, 1 - f.t / 24); g.restore(); }
  } else if (f.k === 'bolt') {
    const a = Math.max(0, 1 - f.t / 18);
    g.strokeStyle = `rgba(160,235,255,${a})`; g.lineWidth = 3; g.beginPath();
    let bx = sx, by = 40; g.moveTo(bx, by);
    for (let k = 1; k <= 6; k++) { by = 40 + (sy - 30 - 40) * k / 6; bx = sx + (k < 6 ? ((f.id * 37 + k * 53) % 21) - 10 : 0); g.lineTo(bx, by); }
    g.stroke(); g.strokeStyle = `rgba(255,255,255,${a})`; g.lineWidth = 1; g.stroke();
    g.fillStyle = `rgba(160,235,255,${a * .5})`; g.beginPath(); g.ellipse(sx, sy, 16, 5, 0, 0, 7); g.fill();
  } else if (f.k === 'meteor') {
    const left = f.sm - f.t; // ticks until impact
    if (left > 0) {
      const k = Math.min(1, left / 40), mx = sx + k * 120, my = sy - 20 - k * 260;
      g.fillStyle = 'rgba(255,60,40,.25)'; g.beginPath(); g.ellipse(sx, FLOOR_TOP + f.y, Math.max(2, 14 * (1 - k * .5)), 5, 0, 0, 7); g.fill();
      g.strokeStyle = 'rgba(255,170,60,.7)'; g.lineWidth = 4; g.beginPath(); g.moveTo(mx + 20, my - 40); g.lineTo(mx, my); g.stroke();
      g.fillStyle = '#5a3a2a'; g.beginPath(); g.arc(mx, my, 7, 0, 7); g.fill(); g.fillStyle = '#ff8a3d'; g.beginPath(); g.arc(mx - 2, my - 2, 3, 0, 7); g.fill();
    }
  } else if (f.k === 'shield') {
    g.strokeStyle = `rgba(120,255,140,${1 - f.t / 14})`; g.lineWidth = 2; g.beginPath(); g.arc(sx, sy, 30, 0, 7); g.stroke();
  }
}

function floor(g, snap, camX, list) {
  // Lock the warning line to the host's actual aim path, with dash marks and a target cap.
  for (const e of snap.enemies) {
    const shot = S.ENEMY_WEAPONS[e.w]?.ranged;
    const end = shot && shot.startup + (shot.echo || 0);
    if (e.st !== 'ranged' || !shot || e.t >= end || e.ax === undefined) continue;
    const x = e.x + e.fc * 16 - camX, y = FLOOR_TOP + e.y;
    const ax = e.ax - camX, ay = FLOOR_TOP + e.ay;
    const k = e.t < shot.startup ? e.t / shot.startup : (e.t - shot.startup) / shot.echo;
    g.save();
    g.strokeStyle = `rgba(156,33,58,${0.5 + 0.32 * k})`;
    g.lineWidth = 11;
    g.beginPath(); g.moveTo(x, y); g.lineTo(ax, ay); g.stroke();
    g.strokeStyle = shot.echo ? '#fff1bb' : '#ffd395'; g.lineWidth = 1.5; g.setLineDash(shot.echo ? [8, 3, 2, 3] : [6, 4]);
    g.beginPath(); g.moveTo(x, y); g.lineTo(ax, ay); g.stroke();
    g.setLineDash([]);
    g.beginPath(); g.arc(ax, ay, 4, 0, 7); g.stroke();
    g.restore();
  }
  // Burning lanes left by a charger: they flicker, and fade as they burn out.
  for (const h of snap.hz || []) {
    const a = Math.min(1, (h.l - h.t) / 40), x = h.x0 - camX, w = h.x1 - h.x0, y = FLOOR_TOP + h.y;
    g.fillStyle = `rgba(255,90,20,${0.45 * a})`; g.fillRect(x, y - h.hf, w, h.hf * 2);
    g.fillStyle = `rgba(255,236,170,${0.8 * a})`; g.fillRect(x, y - h.hf - 1, w, 1); g.fillRect(x, y + h.hf, w, 1);
    const flame = fxImg('flame');
    if (ready(flame)) {
      const fh = Math.round(h.hf * 2.1), fw = Math.round(fh * 26 / 46);
      g.save(); g.globalAlpha = a;
      for (let fxn = x + ((h.id * 7) % 12) + fw / 2, k = 0; fxn < x + w; fxn += fw * 0.62, k++) {
        const f = (Math.floor(snap.t / 5) + k * 3 + h.id) % 4, dy = (k % 2) * 3 - 1;
        g.drawImage(flame, f * 26, 0, 26, 46, Math.round(fxn - fw / 2), y + h.hf * 0.5 + dy - fh, fw, fh);
      }
      g.restore();
    }
  }
  // The rear-sweep impact remains visible, without a preview of its danger area.
  const bw = snap.boss;
  if (bw && bw.st === 'sweep' && bw.t >= S.SWEEP_WARN) {
    const rear = -bw.fc, reach = (bw.w || 150) / 2 + S.SWEEP_REACH, x0 = bw.x - camX, x1 = x0 + rear * reach;
    const lx = Math.max(0, Math.min(x0, x1)), lw = Math.min(W, Math.max(x0, x1)) - lx;
    sweepSpikes(g, bw, camX, list, lx, lw);
  }
}

const THEMES = [
  { sky: ['#6ec6ff', '#d8f2ff'], far: ['waves', '#2f6fae'], mid: ['cranes', '#24476e'], floor: ['#8a5a32', '#6e4426', 'planks'] },
  { sky: ['#1a0b2e', '#4a1a5e'], far: ['buildings', '#2a1640'], mid: ['neon', '#ff4fd8'], floor: ['#2a2238', '#3a2f4e', 'checker'] },
  { sky: ['#5a4a32', '#9a845a'], far: ['hills', '#4a3a26'], mid: ['trench', '#3a2c1c'], floor: ['#5a4428', '#4a3820', 'mud'] },
  { sky: ['#ff8a3a', '#ffd27a'], far: ['hills', '#b05a2a'], mid: ['fence', '#5a2e1a'], floor: ['#a8743a', '#8a6230', 'dirt'] },
  { sky: ['#0a0a2a', '#2a1a5a'], far: ['buildings', '#1a1a40'], mid: ['neon', '#22e3e9'], floor: ['#2a2a34', '#34343e', 'road'] },
  { sky: ['#03140a', '#0a3a1e'], far: ['circuit', '#1a6a3a'], mid: ['pillars', '#0e2a18'], floor: ['#2a3a32', '#34463c', 'grid'] },
  { sky: ['#0a0e2a', '#3a3a6a'], far: ['moon', '#e8e8d0'], mid: ['castle', '#1e2036'], floor: ['#4a4a5a', '#3c3c4a', 'bricks'] },
  { sky: ['#3a1a08', '#7a4a10'], far: ['pillars', '#a8842a'], mid: ['banners', '#a8202a'], floor: ['#7a1a20', '#d8b04a', 'carpet'] },
  { sky: ['#3a0e2a', '#8a2a5a'], far: ['eggs', '#d87ab0'], mid: ['pipes', '#4a1a3a'], floor: ['#c8b8c8', '#a898a8', 'tiles'] },
  { sky: ['#02020a', '#10103a'], far: ['stars', '#ffffff'], mid: ['planets', '#6a5cff'], floor: ['#4a4252', '#3a3442', 'rock'] },
  { sky: ['#2a1a4a', '#ff7a5a'], far: ['buildings', '#3a2a5a'], mid: ['vents', '#2a2236'], floor: ['#5a5a62', '#4c4c54', 'gravel'] },
  { sky: ['#020c0a', '#0a2a24'], far: ['shaft', '#1a4a40'], mid: ['circuit', '#3affc8'], floor: ['#2a3432', '#3a4644', 'grid'] },
];
const bgCache = {};
function seeded(n) { let s = n * 9301 + 49297; return () => ((s = (s * 9301 + 49297) % 233280) / 233280); }
function layer(type, color, h, seed) {
  const c = document.createElement('canvas'); c.width = 640; c.height = h; const g = c.getContext('2d'); const r = seeded(seed);
  g.fillStyle = color; g.strokeStyle = color;
  const base = h;
  switch (type) {
    case 'waves': g.fillRect(0, base - 60, 640, 60); g.fillStyle = 'rgba(255,255,255,.35)'; for (let x = 0; x < 640; x += 24) g.fillRect(x + (x / 24 % 2) * 8, base - 56 + (x % 3) * 12, 12, 2); break;
    case 'cranes': for (let x = 20; x < 640; x += 160) { g.fillRect(x, base - 120, 8, 120); g.fillRect(x - 30, base - 120, 110, 6); g.fillRect(x + 60, base - 114, 2, 40); g.fillRect(x + 54, base - 76, 14, 10); } g.fillRect(0, base - 18, 640, 18); break;
    case 'buildings': for (let x = 0; x < 640;) { const w = 40 + r() * 50, bh = 60 + r() * 110; g.fillStyle = color; g.fillRect(x, base - bh, w - 4, bh); g.fillStyle = 'rgba(255,230,140,.35)'; for (let wy = base - bh + 8; wy < base - 8; wy += 12) for (let wx = x + 5; wx < x + w - 10; wx += 9) if (r() < .45) g.fillRect(wx, wy, 4, 6); x += w; } break;
    case 'neon': for (let x = 30; x < 640; x += 120 + r() * 60) { g.fillStyle = 'rgba(0,0,0,.45)'; g.fillRect(x - 4, base - 92, 76, 36); g.strokeStyle = color; g.lineWidth = 3; g.strokeRect(x, base - 88, 68, 28); g.fillStyle = color; g.fillRect(x + 8, base - 78, 52, 8); } g.fillStyle = 'rgba(0,0,0,.4)'; g.fillRect(0, base - 30, 640, 30); break;
    case 'hills': g.beginPath(); g.moveTo(0, base); for (let x = 0; x <= 640; x += 32) g.lineTo(x, base - 40 - Math.sin(x / 90 + seed) * 25 - r() * 10); g.lineTo(640, base); g.fill(); break;
    case 'trench': for (let x = 0; x < 640; x += 64) { g.fillRect(x, base - 70 - r() * 20, 60, 100); g.fillStyle = 'rgba(0,0,0,.3)'; g.fillRect(x + 4, base - 50, 52, 4); g.fillStyle = color; } break;
    case 'fence': for (let x = 0; x < 640; x += 28) g.fillRect(x, base - 46, 6, 46); g.fillRect(0, base - 40, 640, 5); g.fillRect(0, base - 22, 640, 5); g.fillRect(380, base - 120, 120, 90); g.beginPath(); g.moveTo(370, base - 120); g.lineTo(440, base - 160); g.lineTo(510, base - 120); g.fill(); break;
    case 'circuit': g.lineWidth = 2; for (let i = 0; i < 26; i++) { let x = r() * 640, y = r() * h; g.beginPath(); g.moveTo(x, y); for (let k = 0; k < 4; k++) { if (k % 2) y += (r() - .5) * 60; else x += (r() - .5) * 120; g.lineTo(x, y); } g.stroke(); g.fillRect(x - 3, y - 3, 6, 6); } break;
    case 'pillars': for (let x = 20; x < 640; x += 110) { g.fillRect(x, 0, 30, base); g.fillStyle = 'rgba(255,255,255,.18)'; g.fillRect(x + 4, 0, 5, base); g.fillStyle = color; g.fillRect(x - 6, base - 14, 42, 14); } break;
    case 'moon': g.beginPath(); g.arc(470, 60, 34, 0, 7); g.fill(); g.fillStyle = 'rgba(0,0,0,.08)'; g.beginPath(); g.arc(460, 52, 8, 0, 7); g.arc(484, 72, 6, 0, 7); g.fill(); g.fillStyle = '#fff'; for (let i = 0; i < 50; i++) g.fillRect(r() * 640, r() * h * .7, 1, 1); break;
    case 'castle': g.fillRect(0, base - 70, 640, 70); for (let x = 0; x < 640; x += 20) g.fillRect(x, base - 82, 12, 12); for (let x = 60; x < 640; x += 200) { g.fillRect(x, base - 140, 50, 140); for (let k = 0; k < 4; k++) g.fillRect(x + k * 14, base - 152, 8, 12); g.fillStyle = '#ffd27a'; g.fillRect(x + 20, base - 116, 8, 14); g.fillStyle = color; } break;
    case 'banners': for (let x = 70; x < 640; x += 110) { g.fillRect(x, 10, 26, 80); g.beginPath(); g.moveTo(x, 90); g.lineTo(x + 13, 104); g.lineTo(x + 26, 90); g.fill(); g.fillStyle = '#d8b04a'; g.fillRect(x + 9, 30, 8, 8); g.fillStyle = color; } break;
    case 'eggs': for (let i = 0; i < 14; i++) { const x = r() * 640, y = base - 20 - r() * 100, s = 10 + r() * 16; g.globalAlpha = .5 + r() * .5; g.beginPath(); g.ellipse(x, y, s * .75, s, 0, 0, 7); g.fill(); } g.globalAlpha = 1; break;
    case 'pipes': for (let x = 0; x < 640; x += 90) { g.fillRect(x, 0, 14, base); g.fillRect(x, base - 40 - r() * 60, 90, 10); } break;
    case 'stars': for (let i = 0; i < 140; i++) { g.globalAlpha = r(); g.fillRect(r() * 640, r() * h, r() < .1 ? 2 : 1, r() < .1 ? 2 : 1); } g.globalAlpha = 1; break;
    case 'planets': g.beginPath(); g.arc(150, 70, 40, 0, 7); g.fill(); g.fillStyle = '#ff7ab0'; g.beginPath(); g.arc(520, 40, 16, 0, 7); g.fill(); g.strokeStyle = 'rgba(255,255,255,.4)'; g.lineWidth = 3; g.beginPath(); g.ellipse(150, 70, 66, 12, -0.3, 0, 7); g.stroke(); break;
    case 'vents': g.fillRect(0, base - 30, 640, 30); for (let x = 20; x < 640; x += 140) { g.fillRect(x, base - 64, 46, 34); g.fillStyle = 'rgba(255,255,255,.12)'; for (let k = 0; k < 4; k++) g.fillRect(x + 4, base - 58 + k * 7, 38, 3); g.fillStyle = color; g.fillRect(x + 90, base - 110, 4, 80); } break;
    case 'shaft': for (let x = 0; x < 640; x += 40) { g.fillRect(x, 0, 3, h); } for (let y = 10; y < h; y += 34) g.fillRect(0, y, 640, 2); break;
  }
  return c;
}
function floorTile(a, b, pat) {
  const c = document.createElement('canvas'); c.width = 64; c.height = 140; const g = c.getContext('2d');
  g.fillStyle = a; g.fillRect(0, 0, 64, 140);
  g.fillStyle = b;
  switch (pat) {
    case 'planks': for (let y = 0; y < 140; y += 14) { g.fillRect(0, y, 64, 2); g.fillRect((y * 7) % 64, y, 2, 14); } break;
    case 'checker': for (let y = 0; y < 140; y += 20) for (let x = 0; x < 64; x += 32) g.fillRect(x + ((y / 20) % 2) * 16, y, 16, 20); break;
    case 'mud': for (let i = 0; i < 9; i++) { g.beginPath(); g.ellipse((i * 23) % 64, (i * 37) % 140, 10, 3, 0, 0, 7); g.fill(); } break;
    case 'dirt': for (let i = 0; i < 40; i++) g.fillRect((i * 29) % 64, (i * 53) % 140, 2, 2); break;
    case 'road': g.fillRect(0, 66, 30, 4); g.fillStyle = 'rgba(0,0,0,.2)'; g.fillRect(0, 0, 64, 6); break;
    case 'grid': for (let y = 0; y < 140; y += 20) g.fillRect(0, y, 64, 1); g.fillRect(0, 0, 1, 140); g.fillRect(32, 0, 1, 140); break;
    case 'bricks': for (let y = 0; y < 140; y += 12) { g.fillRect(0, y, 64, 2); g.fillRect(((y / 12) % 2) * 16, y, 2, 12); g.fillRect(((y / 12) % 2) * 16 + 32, y, 2, 12); } break;
    case 'carpet': g.fillRect(0, 30, 64, 4); g.fillRect(0, 106, 64, 4); g.fillStyle = 'rgba(0,0,0,.15)'; for (let x = 0; x < 64; x += 8) g.fillRect(x, 34, 4, 72); break;
    case 'tiles': for (let y = 0; y < 140; y += 16) g.fillRect(0, y, 64, 1); for (let x = 0; x < 64; x += 16) g.fillRect(x, 0, 1, 140); break;
    case 'rock': for (let i = 0; i < 12; i++) { g.beginPath(); g.arc((i * 19) % 64, (i * 41) % 140, 2 + (i % 4), 0, 7); g.fill(); } break;
    case 'gravel': for (let i = 0; i < 70; i++) g.fillRect((i * 13) % 64, (i * 31) % 140, 1, 1); g.fillRect(0, 0, 64, 3); break;
  }
  return c;
}
function background(si) {
  if (bgCache[si]) return bgCache[si];
  const th = THEMES[((M.bosses[si]?.scenery || si + 1) - 1) % THEMES.length];
  return bgCache[si] = { th, far: layer(th.far[0], th.far[1], FLOOR_TOP, si * 3 + 1), mid: layer(th.mid[0], th.mid[1], FLOOR_TOP, si * 3 + 2), floor: floorTile(...th.floor) };
}
function drawFallbackBackground(g, si, camX) {
  const bg = background(si); // drawn fallback while the stage art loads
  const grd = g.createLinearGradient(0, 0, 0, FLOOR_TOP);
  grd.addColorStop(0, bg.th.sky[0]); grd.addColorStop(1, bg.th.sky[1]);
  g.fillStyle = grd; g.fillRect(0, 0, W, FLOOR_TOP);
  const par = (c, f) => { const o = -Math.floor((camX * f) % 640); g.drawImage(c, o, 0); g.drawImage(c, o + 640, 0); };
  par(bg.far, 0.2); par(bg.mid, 0.5);
  const o = -Math.floor(camX % 64);
  for (let x = o; x < W; x += 64) g.drawImage(bg.floor, x, FLOOR_TOP - 8);
  g.fillStyle = 'rgba(0,0,0,.25)'; g.fillRect(0, FLOOR_TOP - 8, W, 4);
}

// Pose + weapon angle for a fighter in a given state. Angles in degrees, 0 = forward, negative = up.
function fighterPose(o, wpn) {
  const t = o.t;
  switch (o.st) {
    case 'walk': return { pose: 'w0' + (Math.floor(t / 5) % 8), ang: -48 + Math.sin(t / 5) * 6, hand: 2 };
    case 'jump': return { pose: o.z > 30 && t < 14 ? 8 : 9, ang: -70 };
    case 'jumpatk': return { pose: 23, ang: Math.min(70, -60 + t * 18), swoosh: t < 10 };
    case 'land': return { pose: 10, ang: -20 };
    case 'dash': return { pose: 6, ang: -25 };
    case 'dashatk': return { pose: 12, ang: t < 9 ? -120 + t * 17 : 30, swoosh: t >= 2 && t <= 9 };
    case 'block': return { pose: 25, ang: -95 };
    case 'grab': return o.kn ? { pose: 16, ang: 70 } : { pose: 27, ang: 70 };
    case 'throw': return { pose: 28, ang: 20 };
    case 'slam': return { pose: 23, ang: 85, swoosh: true };
    case 'hit': return { pose: 24, ang: -10 };
    case 'knock': case 'lying': case 'down': case 'dead': return { pose: 24, ang: 0, lying: o.st !== 'knock' || o.z < 4, tilt: o.st === 'knock' };
    case 'special': return { pose: 31, ang: t * 32, swoosh: true };
    case 'attack': {
      const w = wpn || { startup: 6, active: 4, recovery: 8 };
      const cb = o.cb || 1;
      const a1 = w.startup, a2 = w.startup + w.active;
      const k = t <= a1 ? t / a1 : t <= a2 ? (t - a1) / w.active : 1;
      const phase = t <= a1 ? 0 : t <= a2 ? 1 : 2;
      if (cb === 2) return { pose: phase === 0 ? 14 : 15, ang: phase === 0 ? 40 + 20 * k : phase === 1 ? 60 - 170 * k : -110, swoosh: phase === 1 };
      if (cb === 3) return { pose: phase === 0 ? 29 : 30, ang: phase === 0 ? -60 - 110 * k : phase === 1 ? -170 + 225 * k : 55, swoosh: phase === 1 };
      return { pose: phase === 0 ? 11 : phase === 1 ? 12 : 13, ang: phase === 0 ? -50 - 80 * k : phase === 1 ? -130 + 150 * k : 20, swoosh: phase === 1 };
    }
    default: return { pose: Math.floor(t / 30) % 2, ang: -52 + Math.sin(t / 12) * 3 };
  }
}

function shadow(g, sx, sy, w) { g.fillStyle = 'rgba(0,0,0,.32)'; g.beginPath(); g.ellipse(sx, sy, w, w * 0.3, 0, 0, 7); g.fill(); }
function variantOf(snap, p) { let v = 0; for (const o of snap.players) if (o.s < p.s && o.f === p.f) v++; return v; }

function drawHead(g, fid, variant, x, y, size) {
  const f = M.fighters[fid];
  if (R.drawNativeHead?.(g, f, variant, f.foot[0] - 18, f.box[1] - 3, 36, 30, x, y, size, size * 30 / 36)) return;
  const src = playableFrame(fid, 0, variant);
  if (!src || (!ready(src) && !src.getContext)) return;
  const k = src.width / 128;
  g.drawImage(src, (f.foot[0] - 18) * k, (f.box[1] - 3) * k, 36 * k, 30 * k, x, y, size, size * 30 / 36);
}

function drawUfo(g, p, sx, sy) {
  const rear = img('assets/ufo/cockpit-rear.png'), front = img('assets/ufo/cockpit-front.png');
  if (!ready(rear) || !ready(front)) return;
  const sc = 0.62, face = p.fc || 1;
  g.save(); g.translate(Math.round(sx), Math.round(sy)); g.scale(face * sc, sc); g.translate(-94, -51);
  g.drawImage(rear, 0, 0);
  const f = M.fighters[p.f];
  const [sx0, sy0, sw, sh] = [f.foot[0] - 18, f.box[1] - 3, 40, 32];
  const scale = Math.min(53 / sw, 43 / sh) * 1.05, w = sw * scale, h = sh * scale;
  const original = R.drawNativeHead?.(g, f, 0, sx0, sy0, sw, sh, 100 - w / 2, 55 - h, w, h);
  const src = !original && playableFrame(p.f, 0, 0);
  if (src && (ready(src) || src.getContext)) {
    const k = src.width / 128;
    g.drawImage(src, sx0 * k, sy0 * k, sw * k, sh * k, 100 - w / 2, 55 - h, w, h);
  }
  g.drawImage(front, 0, 0);
  g.restore();
  if (p.inv > 0 && p.inv % 8 < 5) { const sh = img('assets/ufo/shield' + (1 + (Math.floor(p.t / 4) % 4)) + '.png'); if (ready(sh)) g.drawImage(sh, sx - sh.width * 0.35, sy - sh.height * 0.35, sh.width * 0.7, sh.height * 0.7); }
}

// Power-up icons: Sproto Storm (ring), Meteor Rain (meteor), Chain Lightning (bolt).
const POWER_COLORS = ['#ff9a3d', '#ff5a5a', '#5ad8ff'];
function powerIcon(g, pt, x, y, r) {
  const c = POWER_COLORS[pt] || '#fff';
  g.fillStyle = '#14121c'; g.beginPath(); g.arc(x, y, r + 1.5, 0, 7); g.fill();
  g.fillStyle = c; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill();
  g.fillStyle = 'rgba(255,255,255,.35)'; g.beginPath(); g.arc(x - r * .3, y - r * .3, r * .35, 0, 7); g.fill();
  g.strokeStyle = '#14121c'; g.fillStyle = '#14121c'; g.lineWidth = Math.max(1, r / 4);
  if (pt === 0) { g.beginPath(); g.arc(x, y, r * .5, 0, 7); g.stroke(); g.beginPath(); g.arc(x, y, r * .15, 0, 7); g.fill(); }
  else if (pt === 1) { g.beginPath(); g.arc(x + r * .2, y + r * .2, r * .35, 0, 7); g.fill(); g.beginPath(); g.moveTo(x - r * .6, y - r * .6); g.lineTo(x + r * .05, y + r * .05); g.stroke(); }
  else { g.beginPath(); g.moveTo(x + r * .15, y - r * .7); g.lineTo(x - r * .35, y + r * .1); g.lineTo(x + r * .05, y + r * .1); g.lineTo(x - r * .15, y + r * .7); g.lineTo(x + r * .4, y - r * .15); g.lineTo(x, y - r * .15); g.closePath(); g.fill(); }
}
function drawItem(g, it, camX, t) {
  const sx = it.x - camX, sy = FLOOR_TOP + it.y;
  if (it.k === 'crate') {
    shadow(g, sx, sy, 14);
    g.fillStyle = '#14121c'; g.fillRect(sx - 13, sy - 24, 26, 24);
    g.fillStyle = '#b07a3a'; g.fillRect(sx - 12, sy - 23, 24, 22);
    g.fillStyle = '#8a5a2a'; g.fillRect(sx - 12, sy - 13, 24, 2); g.fillRect(sx - 1, sy - 23, 2, 22);
    g.fillStyle = '#d89a52'; g.fillRect(sx - 12, sy - 23, 24, 2);
  } else if (it.k === 'snack') {
    const bob = Math.sin(t / 8) * 2; shadow(g, sx, sy, 8);
    g.fillStyle = '#14121c'; g.fillRect(sx - 7, sy - 18 + bob, 14, 16);
    g.fillStyle = '#e83a3a'; g.fillRect(sx - 6, sy - 17 + bob, 12, 14);
    g.fillStyle = '#fff'; g.fillRect(sx - 6, sy - 12 + bob, 12, 4); g.fillStyle = '#c8d0e0'; g.fillRect(sx - 5, sy - 19 + bob, 10, 2);
  } else if (it.k === 'power') {
    const bob = Math.sin(t / 7 + it.id) * 3; shadow(g, sx, sy, 8);
    g.fillStyle = `rgba(255,255,255,${0.15 + 0.1 * Math.sin(t / 5)})`; g.beginPath(); g.arc(sx, sy - 16 + bob, 13, 0, 7); g.fill();
    powerIcon(g, it.pt, sx, sy - 16 + bob, 8);
  } else if (it.k === 'gem') {
    const bob = Math.sin(t / 8) * 2; shadow(g, sx, sy, 6);
    g.fillStyle = '#3affc8'; g.beginPath(); g.moveTo(sx, sy - 20 + bob); g.lineTo(sx + 7, sy - 12 + bob); g.lineTo(sx, sy - 4 + bob); g.lineTo(sx - 7, sy - 12 + bob); g.fill();
    g.fillStyle = '#fff'; g.fillRect(sx - 2, sy - 16 + bob, 2, 3);
  } else if (it.k === 'ufo') {
    // Empty saucer (cockpit layers only, no pilot) as the pickup icon.
    const rear = img('assets/ufo/cockpit-rear.png'), front = img('assets/ufo/cockpit-front.png'); const bob = Math.sin(t / 10) * 4;
    shadow(g, sx, sy, 22);
    g.fillStyle = `rgba(120,255,140,${0.18 + 0.1 * Math.sin(t / 6)})`; g.beginPath(); g.moveTo(sx - 10, sy - 40 + bob); g.lineTo(sx + 10, sy - 40 + bob); g.lineTo(sx + 24, sy); g.lineTo(sx - 24, sy); g.fill();
    if (ready(rear) && ready(front)) { g.drawImage(rear, sx - 47, sy - 70 + bob, 94, 51); g.drawImage(front, sx - 47, sy - 70 + bob, 94, 51); }
  }
}

// On a phone (Phone.compact) a 7 px word is too small to read, so the panels, the banner, the boss
// bar and the end-of-run table have a second drawing with fewer and larger words.
const small = () => !!(root.Phone && root.Phone.compact());
// The largest size up to `most` at which a line fits: every letter of the game font is one size wide.
const fitted = (s, width, most, least) => Math.max(least, Math.min(most, Math.floor(width / Math.max(1, Array.from(s).length))));
function drawPhoneHud(g, snap, mine) {
  const pw = W / S.SLOTS;
  snap.players.forEach((p, i) => {
    if (p.c === 'none') return;
    const x = i * pw + 2, y = 2, col = S.SLOT_COLORS[p.s], here = mine.indexOf(p.s) >= 0, bar = pw - 44;
    g.fillStyle = 'rgba(8,6,16,.95)'; g.fillRect(x, y, pw - 4, 38);
    g.fillStyle = col; g.fillRect(x, y, pw - 4, 3);
    drawHead(g, p.f, variantOf(snap, p), x + 3, y + 8, 30);
    text(g, 'P' + (p.s + 1), x + 36, y + 12, 12, col);
    if (p.st === 'dead') { text(g, 'DEAD', x + 36, y + 28, 12, '#ff4d4d'); return; }
    if (p.st === 'down') text(g, 'DOWN ' + Math.ceil(p.dt / 60), x + pw - 8, y + 12, 10, '#ff7777', 'right');
    else if (p.st === 'ufo') text(g, 'UFO ' + Math.ceil(p.ut / 60), x + pw - 8, y + 12, 10, '#7aff8a', 'right');
    else {
      text(g, here ? 'YOU' : p.c === 'cpu' ? 'CPU' : p.c === 'away' ? 'AWAY' : '', x + 66, y + 12, 9, here ? '#fff' : '#c8c6e0');
      if (p.c !== 'cpu' && p.c !== 'away') text(g, p.l > 1 ? '♥♥' : '♥', x + pw - 8, y + 12, 12, '#ff5a7a', 'right');
    }
    g.fillStyle = '#000'; g.fillRect(x + 35, y + 21, bar + 2, 14);
    g.fillStyle = '#500'; g.fillRect(x + 36, y + 22, bar, 12);
    g.fillStyle = p.hp > 30 ? '#4dff7a' : '#ff4d4d'; g.fillRect(x + 36, y + 22, Math.round(bar * Math.max(0, Math.min(1, p.hp / (p.mh || S.MAX_HP)))), 12);
  });
  if (snap.god) text(g, 'GOD MODE', W / 2, 60, 10, '#8ef8d6', 'center');
  const b = snap.boss;
  if (!b) return;
  const changing = b.st === 'transform';
  g.fillStyle = 'rgba(8,6,16,.9)'; g.fillRect(120, H - 22, 400, 20);
  g.fillStyle = '#500'; g.fillRect(122, H - 20, 396, 16);
  g.fillStyle = b.ph ? '#d92f3f' : '#c96a14'; g.fillRect(122, H - 20, Math.round(396 * Math.max(0, b.hp) / b.mh), 16);
  if (changing) {
    g.fillStyle = S.bossExtraAttack(b.bi, 'special').color;
    g.fillRect(122, H - 7, Math.round(396 * S.clamp(b.t / S.BOSS_TRANSFORM_TICKS, 0, 1)), 3);
  }
  text(g, changing ? 'TRANSFORMING' : M.bosses[b.bi].machines[b.ph].toUpperCase(), W / 2, H - 11, 12, '#fff', 'center', 390);
}
function drawHud(g, snap, mine) {
  if (small()) { drawPhoneHud(g, snap, mine || []); return; }
  const pw = W / S.SLOTS;
  snap.players.forEach((p, i) => {
    if (p.c === 'none') return; // an empty seat has no Sproto and no panel
    const x = i * pw + 2, y = 2, col = S.SLOT_COLORS[p.s];
    g.fillStyle = 'rgba(8,6,16,.95)'; g.fillRect(x, y, pw - 4, 38);
    g.fillStyle = col; g.fillRect(x, y, pw - 4, 2);
    drawHead(g, p.f, variantOf(snap, p), x + 2, y + 5, 22);
    text(g, 'P' + (p.s + 1), x + 26, y + 9, 8, col);
    text(g, p.c === 'cpu' ? 'CPU' : p.c === 'away' ? 'AWAY' : p.c === 'remote' ? 'NET' : '', x + 50, y + 9, 7, '#c8c6e0');
    text(g, p.n, x + 26, y + 19, 8, '#fff', 'left', pw - 35);
    if (p.st === 'dead') {
      text(g, 'DEAD', x + 26, y + 30, 7, '#ff4d4d');
    } else {
      g.fillStyle = '#300'; g.fillRect(x + 26, y + 25, pw - 34, 5);
      g.fillStyle = p.hp > 30 ? '#4dff7a' : '#ff4d4d'; g.fillRect(x + 26, y + 25, (pw - 34) * Math.min(1, p.hp / (p.mh || S.MAX_HP)), 5);
      if (p.c !== 'cpu') text(g, p.l > 1 ? '♥♥' : '♥', x + 3, y + 32, 6, '#ff5a7a');
      (p.pw || []).forEach((pt, k) => powerIcon(g, pt, x + 76 + k * 9, y + 34, 3.5));
      text(g, String(p.sc).padStart(6, '0'), x + 26, y + 34, 6, '#e8e6f8');
      if (p.st === 'down') text(g, 'DOWN ' + Math.ceil(p.dt / 60) + 'S', x + pw - 9, y + 9, 7, '#ff7777', 'right');
      else if (p.st === 'ufo') text(g, 'UFO ' + Math.ceil(p.ut / 60), x + pw - 9, y + 9, 7, '#7aff8a', 'right');
      else if (ROLE_COLORS[p.cl]) {
        const label = p.cl === 'mage' ? 'ORB' : p.cl === 'healer' ? 'MEND' : 'SHOT';
        const status = p.ac ? `${Math.ceil(p.ac / 60)}S` : 'READY';
        text(g, `${label} ${status}`, x + pw - 9, y + 9, 7, ROLE_COLORS[p.cl], 'right');
      }
    }
  });
  if (snap.god) text(g, 'GOD MODE · 2x ATTACK · UNLIMITED HP', W / 2, 58, 7, '#8ef8d6', 'center');
  const b = snap.boss;
  if (b) {
    g.fillStyle = 'rgba(8,6,16,.8)'; g.fillRect(120, H - 22, 400, 18);
    const label = b.st === 'transform' ? 'TRANSFORMING' : M.bosses[b.bi].machines[b.ph].toUpperCase();
    text(g, label, 126, H - 13, 7, '#ff8a8a', 'left', 168);
    g.fillStyle = '#300'; g.fillRect(300, H - 17, 214, 8);
    g.fillStyle = b.ph ? '#ff4d4d' : '#ffa23d'; g.fillRect(300, H - 17, 214 * Math.max(0, b.hp) / b.mh, 8);
    if (b.st === 'transform') {
      const progress = S.clamp(b.t / S.BOSS_TRANSFORM_TICKS, 0, 1);
      g.fillStyle = S.bossExtraAttack(b.bi, 'special').color;
      g.fillRect(300, H - 7, Math.round(214 * progress), 2);
    }
  }
}

// End-of-run panel. sum comes from Progress.summarize; info carries the reason, the best run and
// which seats are played here. Counters a snapshot does not carry are shown as dashes.
function drawPhoneSummary(g, sum, info) {
  const x = 14, y = 44, w = W - 28, h = 300, num = v => (v === undefined || v === null ? '-' : String(v)), good = '#7aff8a';
  const line = (s, ly, most, color) => { if (s) text(g, s, W / 2, ly, fitted(s, w - 16, most, 7), color, 'center', w - 12); };
  g.fillStyle = 'rgba(0,0,0,.7)'; g.fillRect(0, 0, W, H);
  g.fillStyle = 'rgba(10,8,22,.97)'; g.fillRect(x, y, w, h);
  g.fillStyle = sum.victory ? good : '#ff5a5a'; g.fillRect(x, y, w, 3);
  text(g, sum.victory ? 'VICTORY!' : 'GAME OVER', W / 2, y + 26, 24, sum.victory ? good : '#ff5a5a', 'center');
  line(info.why, y + 51, 10, '#c8c6e0');
  line('STAGE ' + sum.stage + ' OF ' + M.bosses.length + '   TIME ' + root.Progress.clock(sum.ticks) + '   SCORE ' + sum.score, y + 72, 12, '#ffd23d');
  const cols = [[356, 'SCORE'], [418, 'KOS'], [512, 'REVIVES'], [614, 'PARRIES']];
  for (const c of cols) text(g, c[1], c[0], y + 97, 10, '#c8c6e0', 'right');
  sum.rows.forEach((r, i) => {
    const ry = y + 120 + i * 25, here = (info.local || []).indexOf(r.slot) >= 0;
    if (here) { g.fillStyle = 'rgba(255,255,255,.12)'; g.fillRect(x + 6, ry - 11, w - 12, 22); }
    text(g, 'P' + (r.slot + 1), x + 12, ry, 12, S.SLOT_COLORS[r.slot]);
    text(g, here ? 'YOU' : r.name, x + 46, ry, 11, here ? good : r.cpu ? '#c8c6e0' : '#fff', 'left', 200);
    [r.score, r.kills, r.revives, r.parries].forEach((v, k) => text(g, num(v), cols[k][0], ry, 12, '#e8e6f8', 'right'));
  });
  const b = info.best;
  line(info.god ? 'GOD MODE RUNS ARE NOT RECORDED' : info.newBest ? 'NEW BEST RUN!' : b ? 'BEST: ' + (b.victory ? 'VICTORY' : 'STAGE ' + b.stage) + ' · SCORE ' + b.score + ' · ' + root.Progress.clock(b.ticks) : '', y + 236, 11, info.newBest && !info.god ? good : '#c8c6e0');
  if (info.prompt && info.blink) line(info.prompt, y + 272, 12, '#fff');
}
function drawSummary(g, sum, info) {
  if (small()) { drawPhoneSummary(g, sum, info); return; }
  const x = 70, y = 50, w = 500, h = 272, num = v => (v === undefined || v === null ? '-' : String(v));
  g.fillStyle = 'rgba(0,0,0,.6)'; g.fillRect(0, 0, W, H);
  g.fillStyle = 'rgba(10,8,22,.95)'; g.fillRect(x, y, w, h);
  g.fillStyle = sum.victory ? '#7aff8a' : '#ff5a5a'; g.fillRect(x, y, w, 3);
  text(g, sum.victory ? 'VICTORY!' : 'GAME OVER', W / 2, y + 24, 18, sum.victory ? '#7aff8a' : '#ff5a5a', 'center');
  if (info.why) text(g, info.why, W / 2, y + 44, 6, '#c8c6e0', 'center');
  text(g, 'STAGE ' + sum.stage + ' OF ' + M.bosses.length + '    TIME ' + root.Progress.clock(sum.ticks) + '    TEAM SCORE ' + sum.score, W / 2, y + 62, 7, '#ffd23d', 'center');
  const cols = [[x + 330, 'SCORE'], [x + 384, 'KOS'], [x + 438, 'REVIVES'], [x + 488, 'PARRIES']];
  for (const c of cols) text(g, c[1], c[0], y + 82, 6, '#c8c6e0', 'right');
  sum.rows.forEach((r, i) => {
    const ry = y + 98 + i * 15, col = S.SLOT_COLORS[r.slot], here = (info.local || []).indexOf(r.slot) >= 0;
    if (here) { g.fillStyle = 'rgba(255,255,255,.08)'; g.fillRect(x + 8, ry - 7, w - 16, 14); }
    text(g, 'P' + (r.slot + 1), x + 14, ry, 7, col);
    text(g, r.name, x + 44, ry, 8, '#fff', 'left', 128);
    text(g, r.cpu ? 'CPU' : here ? 'YOU' : '', x + 185, ry, 7, r.cpu ? '#c8c6e0' : '#7aff8a');
    [r.score, r.kills, r.revives, r.parries].forEach((v, k) => text(g, num(v), cols[k][0], ry, 7, '#e8e6f8', 'right'));
  });
  const b = info.best;
  const line = info.god ? 'GOD MODE RUNS ARE NOT RECORDED' : info.newBest ? 'NEW BEST RUN!' : b ? 'BEST RUN: ' + (b.victory ? 'VICTORY' : 'STAGE ' + b.stage) + '  ·  SCORE ' + b.score + '  ·  ' + root.Progress.clock(b.ticks) : '';
  if (line) text(g, line, W / 2, y + 204, 7, info.newBest && !info.god ? '#7aff8a' : '#c8c6e0', 'center');
  if (info.prompt && info.blink) text(g, info.prompt, W / 2, y + 244, 8, '#fff', 'center');
}

function bossPose(b, sx) {
  const t = b.t;
  if (M.bosses[b.bi].attacks === 'bar') {
    if (b.st === 'dead') return [b.ph, 8, 4 + Math.min(3, Math.floor(t / 14))];
    if (b.fl > 0 && b.st !== 'fire') return [b.ph, 8, Math.min(3, Math.floor((6 - b.fl) * 4 / 6))];
    if (b.st === 'fire') {
      const col = root.CoopBossFxSelection.barFireColumn(b.ph, b.ba, t);
      return [b.ph, 1 + b.ba, col];
    }
    if (b.st === 'sweep') return [b.ph, 7, t < S.SWEEP_WARN ? Math.min(3, Math.floor(t * 4 / S.SWEEP_WARN)) : 4 + Math.min(3, Math.floor((t - S.SWEEP_WARN) / 6))];
    if (b.st === 'charge') {
      const remaining = b.fc < 0 ? sx - 60 : W - 60 - sx;
      return [b.ph, 6, t < 24 ? Math.floor(t / 6) : remaining < 34 ? 6 + Math.floor(t / 5) % 2 : 4 + Math.floor(t / 6) % 2];
    }
    return [b.ph, 0, (b.st === 'enter' || t % 72 >= 36 ? 4 : 0) + Math.floor(t / 9) % 4];
  }
  if (b.st === 'signature' || b.st === 'special') {
    const attack = S.bossExtraAttack(b.bi, b.st);
    const end = attack.warning + attack.zones[attack.zones.length - 1][4] + 6;
    const col = t < Math.ceil(attack.warning / 2) ? 0 : t < attack.warning ? 1 : t < end ? 2 : 3;
    return [b.ph, b.st === 'signature' ? 6 : b.ar === 2 ? 8 : 7, col];
  }
  if (b.st === 'fire') {
    const row = b.mi ? 3 : b.row === 2 ? 2 : 1;
    const multishot = row === 1 && b.ar !== 2 && b.ar !== 3;
    const active = multishot ? (b.ph ? 3 : 2) : 1;
    const age = t - 30;
    const firing = age % 8 < 4 && Math.floor(age / 8) < active;
    return [b.ph, row, age < 0 ? 0 : firing ? 1 : 2];
  }
  if (b.st === 'charge') {
    const remaining = b.fc < 0 ? sx - 60 : W - 60 - sx;
    return [b.ph, 4, t < (b.ar === 1 ? 36 : 24) ? 0 : remaining < 34 ? 2 : 1];
  }
  if (b.st === 'sweep') return [b.ph, 5, t < S.SWEEP_WARN ? 0 : t < S.SWEEP_WARN + 6 ? 1 : 2];
  if (b.st === 'idle' && b.ar === 2 && b.su !== undefined) return [b.ph, 7, b.su < 12 ? 1 : 2];
  // Where an authored walk exists the standing art matches it, so hold that while its page loads.
  const authored = root.CoopBossTransformations?.animations?.bosses?.[M.bosses[b.bi].key]?.phases?.[b.ph]?.actions?.walk;
  return [b.ph, 0, b.st === 'dead' || authored ? 0 : BOSS_WALK[Math.floor(t / 9) % BOSS_WALK.length]];
}

const ease = x => x * x * (3 - 2 * x);

function transformPulse(t, at, duration) {
  if (t < at || t >= at + duration) return 0;
  return Math.sin(Math.PI * (t - at) / duration);
}

function drawTransformDischarge(g, b, sx, sy, width, color, keys) {
  const finish = keys?.at(-1) ?? 442;
  const release = b.t >= finish;
  const groundPulse = release ? finish : (keys?.[1] ?? 96) - 20;
  const glow = transformPulse(b.t, groundPulse, 26);
  if (glow > 0) {
    const age = (b.t - groundPulse) / 26;
    const radius = Math.round(width * (0.2 + 0.55 * ease(age)));
    g.save();
    g.strokeStyle = color;
    g.globalAlpha = glow * 0.48;
    g.lineWidth = release ? 3 : 2;
    g.beginPath();
    g.ellipse(sx, sy, radius, Math.max(1, Math.round(radius * 0.22)), 0, 0, 2 * Math.PI);
    g.stroke();
    g.restore();
  }

  // Short jets from the changing joint, in the machine's accent color.
  // The planted actor stays drawn at the same ground origin throughout.
  if (!keys) return;
  const joint = keys.findIndex((tick, key) => key >= 2 && key <= 4 && b.t >= tick - 10 && b.t < tick + 14);
  if (joint < 0) return;
  const age = (b.t - keys[joint] + 10) / 24;
  const hinge = root.CoopBossMorphGuides?.[b.bi]?.[joint]?.[1] || [60, 134];
  const scale = BOSS_SPRITE_SIZE / BOSS_CELL;
  const x = sx + (hinge[0] - BOSS_CELL / 2) * -b.fc * scale;
  const y = sy + (hinge[1] - BOSS_FOOT) * scale;
  g.save();
  g.fillStyle = color;
  g.globalAlpha = Math.sin(Math.PI * age) * 0.7;
  for (let i = 0; i < 4; i++) {
    g.fillRect(Math.round(x + b.fc * age * (12 + 9 * i)),
      Math.round(y + (i - 1.5) * age * 18), 5, 2);
  }
  g.restore();
}

function drawBossCel(g, b, sx, sy, sprite, row, col, scale = 1) {
  const phase = M.bosses[b.bi].phases[b.ph], C = phase.actorCell || BOSS_CELL, size = Math.round(BOSS_SPRITE_SIZE * scale);
  const foot = Math.round((phase.actorFoot || BOSS_FOOT) * size / C);
  g.save();
  g.imageSmoothingEnabled = false;
  if (b.st === 'dead') g.globalAlpha = b.t % 6 < 3 ? 0.5 : 1;
  g.translate(Math.round(sx), Math.round(sy));
  if (b.fc > 0) g.scale(-1, 1);
  if (b.fl > 0 && canFilter()) g.filter = 'brightness(0.92) sepia(0.4) saturate(1.3)';
  g.drawImage(sprite, col * C, row * C, C, C, -Math.round(size / 2), -foot, size, size);
  g.restore();
}

// A plain machine in the boss's colour, for while its sheet is missing: it must never fight unseen.
function drawBossStandIn(g, b, sx, sy) {
  const body = M.bosses[b.bi].phases[b.ph].body;
  const w = Math.round((body[2] - body[0]) * BS), h = Math.round((body[3] - body[1]) * BS);
  const color = S.bossExtraAttack(b.bi, 'special').color, ol = '#14121c';
  const part = (x, y, pw, ph, fill) => {
    x = Math.round(x); y = Math.round(y); pw = Math.round(pw); ph = Math.round(ph);
    g.fillStyle = ol; g.fillRect(x - 2, y - 2, pw + 4, ph + 4);
    g.fillStyle = fill; g.fillRect(x, y, pw, ph);
  };
  g.save();
  if (b.st === 'dead') g.globalAlpha = b.t % 6 < 3 ? 0.5 : 1;
  g.translate(Math.round(sx), Math.round(sy));
  if (b.fc > 0) g.scale(-1, 1);
  part(-w * .34, -h * .36, w * .2, h * .36, '#565b70');
  part(w * .14, -h * .36, w * .2, h * .36, '#565b70');
  part(-w * .4, -h * .9, w * .8, h * .56, b.fl > 0 ? '#fff' : '#7d839c');
  part(-w * .4, -h * .44, w * .8, h * .08, color);
  part(-w * .26, -h * .8, w * .34, h * .26, '#24304a');
  part(-w * .2, -h * .7, w * .08, h * .06, '#fff');
  part(-w * .06, -h * .7, w * .08, h * .06, '#fff');
  part(-w * .66, -h * .58, w * .36, h * .1, color);
  g.restore();
}

function drawBossTransform(g, b, sx, sy) {
  const boss = M.bosses[b.bi], phases = boss.phases;
  if (boss.attacks === 'bar') {
    const morph = root.CoopBossMorph?.sprotel;
    const frame = morph?.pose(b.t);
    const [phase, row, col] = frame ? morph.poses[frame.key] : [b.t < 240 ? 0 : 1, 0, 0];
    const placed = root.AssetLoader.bossActorFrame(M, b.bi, phase, row);
    const sheet = img(placed.src);
    if (!ready(sheet)) return drawBossStandIn(g, { ...b, ph: phase }, sx, sy);
    const sheets = phases.map(p => [img(p.sheet), img(root.AssetLoader.lowerBossActorPath(p))]);
    const folded = morph?.generate(0, frame, sheets);
    const progress = ease(S.clamp((b.t - 28) / 414, 0, 1));
    const width = (phases[0].body[2] - phases[0].body[0]) * (1 - progress) +
      (phases[1].body[2] - phases[1].body[0]) * progress;
    shadow(g, sx, sy, width * BS * .45);
    drawTransformDischarge(g, b, sx, sy, width, '#24d8df');
    if (folded) drawBossCel(g, { ...b, ph: phase }, sx, sy, folded, 0, 0);
    else drawBossCel(g, { ...b, ph: phase }, sx, sy, sheet, placed.row, col);
    return;
  }
  const authored = root.CoopBossTransformPlayer?.shared();
  if (root.CoopBossTransformations?.clips?.[boss.key]) {
    shadow(g, sx, sy, (phases[1].body[2] - phases[1].body[0]) * BS * 0.45);
    if (!authored?.draw(g, boss.key, b.t, sx, sy, b.fc, BOSS_SPRITE_SIZE)) {
      const sheet = img(phases[0].sheet);
      if (ready(sheet)) drawBossCel(g, b, sx, sy, sheet, 0, 0);
      else drawBossStandIn(g, b, sx, sy);
    }
    return;
  }
  const morph = root.CoopBossMorph;
  const frame = morph?.pose(b.t);
  const [phase, row, col] = frame ? morph.poses[frame.key] : [b.t < 258 ? 0 : 1, 0, 0];
  const sheet = img(phases[phase].sheet);
  if (!ready(sheet)) return drawBossStandIn(g, { ...b, ph: phase }, sx, sy);
  const folded = morph?.generate(b.bi, frame, phases.map(p => img(p.sheet)));
  const first = morph?.keyTicks[0] ?? 28, last = morph?.keyTicks.at(-1) ?? 442;
  const p = ease(S.clamp((b.t - first) / (last - first), 0, 1));
  const width = (phases[0].body[2] - phases[0].body[0]) * (1 - p) +
    (phases[1].body[2] - phases[1].body[0]) * p;
  const color = S.bossExtraAttack(b.bi, 'special').color;
  shadow(g, sx, sy, width * BS * 0.45);
  drawTransformDischarge(g, b, sx, sy, width, color, morph?.keyTicks);
  drawBossCel(g, b, sx, sy, folded || sheet, folded ? 0 : row, folded ? 0 : col);
}

function drawBoss(g, b, camX) {
  const sx = b.x - camX, sy = FLOOR_TOP + b.y;
  if (b.st === 'transform') return drawBossTransform(g, b, sx, sy);
  const [phase, row, col] = bossPose(b, sx);
  const boss = M.bosses[b.bi], ph = boss.phases[phase];
  const frame = boss.attacks === 'bar' ? root.AssetLoader.bossActorFrame(M, b.bi, phase, row) : null;
  const sheet = img(frame ? frame.src : ph.sheet);
  shadow(g, sx, sy, (ph.body[2] - ph.body[0]) * BS * 0.45);
  const shake = (b.st === 'charge' && col === 0) || (b.st === 'sweep' && col === 0) ? (b.t % 4 < 2 ? 2 : -2) : 0;
  const played = root.CoopBossActionPlayer?.shared()?.draw(g, M.bosses[b.bi].key, phase, {
    x: sx, y: sy, facing: b.fc, extent: BOSS_SPRITE_SIZE,
    filter: b.fl > 0 && canFilter() ? 'brightness(0.92) sepia(0.4) saturate(1.3)' : undefined,
  });
  if (!played) {
    const y = sy + (b.st === 'dead' ? b.t * 0.15 : 0);
    if (ready(sheet)) drawBossCel(g, b, sx + shake, y, sheet, frame ? frame.row : row, col, bossRowScale(b, row, col));
    else drawBossStandIn(g, b, sx + shake, y);
  }
  for (const choice of root.CoopBossFxSelection?.overlays(b) || []) {
    // bossHit has no phase, and generic death booms have no boss identity.
    // Keep those events unchanged; these optional attached overlays instead
    // use the explicit boss phase/flash/death ages from the same snapshot.
    const z = (ph.body[3] - ph.body[1]) * BS * 0.45;
    drawRegisteredBossFx(g, choice, sx, sy - z, choice.purpose === 'death' ? 120 : 82, false);
  }
  if (b.su !== undefined && b.st !== 'idle' && b.st !== 'dead') {
    g.save();
    g.globalAlpha = (27 - b.su) / 27;
    drawBossFx(g, ph, 3, Math.min(3, Math.floor(b.su / 7)), sx - b.fc * 62, sy - 74, 42, false);
    g.restore();
  }
}

// FX clips share the actor timeline math, but never retain another event's
// image or run a client-side clock. A late/malformed atlas keeps legacy art.
const bossFxPlans = new WeakMap(), invalidBossFxClips = new WeakSet();
let bossFxCellCanvas;
function bossFxCell(sheet, frame) {
  if (!bossFxCellCanvas) bossFxCellCanvas = document.createElement('canvas');
  if (bossFxCellCanvas.width !== BOSS_FX_CELL || bossFxCellCanvas.height !== BOSS_FX_CELL) {
    bossFxCellCanvas.width = bossFxCellCanvas.height = BOSS_FX_CELL;
  }
  const cell = bossFxCellCanvas.getContext('2d');
  cell.clearRect(0, 0, BOSS_FX_CELL, BOSS_FX_CELL);
  cell.imageSmoothingEnabled = false;
  cell.drawImage(sheet, frame.x, frame.y, BOSS_FX_CELL, BOSS_FX_CELL,
    0, 0, BOSS_FX_CELL, BOSS_FX_CELL);
  return bossFxCellCanvas;
}

function drawRegisteredBossFx(g, choice, x, y, size, flip, groundY) {
  const clip = root.CoopBossFxSelection?.clipFor(root.CoopBossTransformations?.animations, M, choice);
  if (!clip || typeof clip !== 'object' || !root.CoopSpriteTimeline?.plan || invalidBossFxClips.has(clip)) return false;
  let plan = bossFxPlans.get(clip);
  if (!plan) {
    try {
      plan = root.CoopSpriteTimeline.plan(clip, { anchorInside: true,
        maxTextureSide: 2048, maxPageBytes: 8 * 1024 * 1024, allowRepeatedSources: true,
        validateSource: src => /^assets\/bosses\/[a-z0-9/._-]+\.(png|webp)$/.test(src) &&
          src.split('/').every(segment => segment && segment !== '.' && segment !== '..') &&
          !/^assets\/bosses\/(actions|transformations)\//.test(src) });
      if (plan.cell.some(n => n !== BOSS_FX_CELL) || clip.frameTicks.length > 64 ||
          plan.coreRect.some((n, i) => n !== [0, 0, BOSS_FX_CELL, BOSS_FX_CELL][i])) {
        invalidBossFxClips.add(clip); return false;
      }
      bossFxPlans.set(clip, plan);
    } catch (_) { invalidBossFxClips.add(clip); return false; }
  }
  const frame = plan.at(choice.age, choice.loop), sheet = img(frame.page.src);
  if (!ready(sheet) || sheet.naturalWidth !== frame.page.width || sheet.naturalHeight !== frame.page.height) return false;
  // Fractional world extents must sample the same cel regardless of its atlas
  // row. One reusable 96x96 RGBA scratch (36,864 bytes) also clears transparent
  // regions before the next cel; destination placement stays unchanged.
  const picture = bossFxCell(sheet, frame);
  // Ground-contact cels opt in explicitly. The event's z remains serialized
  // and authoritative; only these two visual origins use the belt floor.
  if (clip.grounded === true && (choice.purpose === 'signature' || choice.purpose === 'special') &&
      Number.isFinite(groundY)) y = groundY;
  g.save();
  g.translate(Math.round(x), Math.round(y));
  g.imageSmoothingEnabled = false;
  if (flip) g.scale(-1, 1);
  g.drawImage(picture, 0, 0, ...plan.cell,
    -plan.anchor[0] * size / BOSS_FX_CELL, -plan.anchor[1] * size / BOSS_FX_CELL, size, size);
  g.restore();
  return true;
}

function drawBossFx(g, ph, row, col, x, y, size, flip, rawRow, angle = 0) {
  const sheet = img(ph.proj), C = ph.fxCell || BOSS_FX_CELL;
  if (ph.fxColumns && row === 3 && !rawRow) row = ph.impactRow;
  if (!ready(sheet)) return false;
  g.save();
  g.translate(Math.round(x), Math.round(y));
  g.imageSmoothingEnabled = false;
  if (angle) g.rotate(angle);
  if (flip) g.scale(-1, 1);
  g.drawImage(sheet, col * C, row * C, C, C, -size / 2, -size / 2, size, size);
  g.restore();
  return true;
}

function drawProj(g, p, camX, shadowSheet, position) {
  const sx = position.x - camX, sy = FLOOR_TOP + position.y - position.z;
  if (projectile(g, p, sx, sy, shadowSheet)) return;
  if (p.k === 'boss') {
    const ph = M.bosses[p.bi].phases[p.ph];
    shadow(g, sx, FLOOR_TOP + position.y, 7);
    if (p.ma !== undefined) {
      const size = [96, 58, 44][p.ma];
      const angle = p.ma === 2 ? 0 : Math.sign(p.vx) * Math.atan2(-(p.vz || 0), Math.abs(p.vx));
      drawBossFx(g, ph, p.ma, Math.floor(p.t / 3) % 16, sx, sy, size, p.vx > 0, true, angle);
      return;
    }
    if (p.ba !== undefined) {
      const size = [28, 38, 36, 34, 78][p.ba];
      drawBossFx(g, ph, p.ba, Math.floor(p.t / 3) % 16, sx, sy, size, p.vx > 0 && p.ba === 4, true);
      return;
    }
    const row = p.r === 3 ? 2 : p.r === 1 ? 1 : 0;
    const choice = root.CoopBossFxSelection?.projectile(p);
    if (!drawRegisteredBossFx(g, choice, sx, sy, row === 2 ? 68 : 60, p.vx > 0) &&
        !drawBossFx(g, ph, row, Math.floor(p.t / 4) % 4, sx, sy, row === 2 ? 68 : 60, p.vx > 0)) {
      g.fillStyle = '#ff5'; g.fillRect(sx - 4, sy - 4, 8, 8);
    }
  } else if (p.k === 'laser') {
    const im = img('assets/ufo/laser.png'); if (!ready(im)) return;
    g.save(); g.translate(sx, sy); g.scale(p.vx < 0 ? -0.8 : 0.8, 0.8); g.drawImage(im, -im.width / 2, -im.height / 2); g.restore();
  } else if (p.k === 'ball') {
    shadow(g, sx, FLOOR_TOP + p.y, 8);
    const im = img('assets/ufo/beach-ball.png'); if (!ready(im)) return;
    g.save(); g.translate(sx, sy); g.rotate(p.t * 0.25); g.drawImage(im, -12, -12, 24, 24); g.restore();
  } else if (p.k === 'knife') {
    const wa = weapon('knife'); g.save(); g.translate(sx, sy); g.rotate(p.t * 0.6); g.drawImage(wa.c, -9, -3); g.restore();
  } else {
    g.fillStyle = p.k.startsWith('enemy') ? '#ff965c' : '#e6d9ff';
    g.fillRect(Math.round(sx - 4), Math.round(sy - 2), 8, 4);
  }
}

// A down-pointing arrow in the slot colour over a Sproto played on this device.
function localMarker(g, x, y, col) {
  const k = small() ? 1.7 : 1;
  const tri = (w, h, c) => { w *= k; h *= k; g.fillStyle = c; g.beginPath(); g.moveTo(x - w, y - h); g.lineTo(x + w, y - h); g.lineTo(x, y); g.fill(); };
  tri(8, 10, '#000'); tri(6, 8, '#fff'); tri(4, 6, col);
}
function drawBanner(g, snap) {
  const bn = snap.banner; if (!bn) return;
  const phone = small();
  // On a phone the touch buttons fill the right edge, so GO! stands left of them.
  if (bn.arrow) { if (Math.floor(snap.t / 12) % 2) text(g, 'GO! >>>', phone ? W - 100 : W - 20, phone ? 82 : 120, phone ? 20 : 16, '#ffd23d', 'right'); return; }
  const b = bn.boss && snap.boss;
  const name = b && M.bosses[b.bi].machines[b.ph].toUpperCase();
  const a = Math.min(1, bn.t / 20);
  if (b && b.st === 'transform') {
    g.save();
    g.globalAlpha = a;
    text(g, name, W / 2, snap.god ? 78 : 59, phone ? 16 : 12, S.bossExtraAttack(b.bi, 'special').color, 'center', W - 24);
    g.restore();
    return;
  }
  const shown = (root.Story && root.Story.bannerSub(snap)) || bn.sub;
  g.globalAlpha = a;
  g.fillStyle = 'rgba(0,0,0,.5)'; g.fillRect(0, 128, W, shown ? 62 : 44);
  text(g, name || bn.text, W / 2, 150, bn.boss ? 18 : 22, bn.power ? '#8ef8ff' : bn.boss ? '#ff6a6a' : '#ffd23d', 'center');
  if (shown) text(g, shown, W / 2, 176, phone ? fitted(shown, W - 24, 13, 9) : 8, '#fff', 'center', W - 24);
  g.globalAlpha = 1;
}

// opts.local: slots played on this device (they get a marker). opts.noBanner: the caller draws
// its own end-of-run panel instead of the banner.
function drawWorld(g, snap, opts) {
  root.CoopBossActionPlayer?.shared()?.sync(snap);
  root.CoopBossTransformPlayer?.shared().sync(snap);
  const mine = (opts && opts.local) || [];
  const camX = snap.camX;
  const sk = snap.sk || 0;
  const shadowStage = M.bosses[snap.si].shadowStage ?? snap.si;
  const sheetName = M.shadows?.sheets[shadowStage], toSheet = root.AssetLoader.shadowSheet;
  const shadowPath = toSheet ? toSheet(sheetName) : sheetName;
  const shadowSheet = shadowPath && img(shadowPath);
  g.save();
  if (sk) g.translate(Math.round(Math.sin(snap.t * 1.7) * sk), Math.round(Math.cos(snap.t * 2.3) * sk * 0.6));
  drawBackground(g, snap.si, camX);
  if (snap.boss?.st === 'transform') {
    const t = snap.boss.t;
    const focus = ease(S.clamp((t - 14) / 64, 0, 1)) * ease(S.clamp((470 - t) / 62, 0, 1));
    g.fillStyle = `rgba(10,7,25,${0.38 * focus})`;
    g.fillRect(0, 0, W, H);
  }
  const list = [];
  for (const it of snap.items) list.push({ y: it.y - (it.k === 'ufo' ? 0.5 : 0), d: () => drawItem(g, it, camX, snap.t) });
  // Downed players are drawn first so standing teammates appear over them while reviving.
  for (const p of snap.players) {
    if (p.st === 'dead' || p.c === 'none') continue;
    const sx = p.x - camX, sy = FLOOR_TOP + p.y;
    list.push({ y: p.y - (p.st === 'down' ? 1 : 0), d: () => {
      if (p.st === 'ufo' || !M.fighters[p.f]?.paired) shadow(g, sx, sy, p.st === 'ufo' ? 26 : 13);
      g.fillStyle = S.SLOT_COLORS[p.s]; g.fillRect(sx - 9, sy + 2, 18, 2);
      if (p.st === 'ufo') { drawUfo(g, p, sx, sy - p.z - 6); }
      else {
        const blink = p.inv > 0 && p.st !== 'attack' && Math.floor(p.inv / 3) % 2;
        drawFighter(g, p, sx, sy - p.z, variantOf(snap, p), S.WEAPONS[p.w].id, S.WEAPONS[p.w], blink ? 0.45 : 1, true);
      }
      const tagY = sy - p.z - (p.st === 'ufo' ? 60 : 72);
      text(g, 'P' + (p.s + 1), sx, tagY, 6, S.SLOT_COLORS[p.s], 'center');
      if (mine.indexOf(p.s) >= 0) localMarker(g, sx, tagY - 8 - (Math.floor(snap.t / 10) % 2), S.SLOT_COLORS[p.s]);
      if (p.st === 'down') {
        g.fillStyle = '#300'; g.fillRect(sx - 16, sy - 40, 32, 4);
        g.fillStyle = '#4dff7a'; g.fillRect(sx - 16, sy - 40, 32 * p.rv / S.REVIVE_TICKS, 4);
        const needHuman = p.nr; // this Sproto's one CPU revive is spent: only a human can help now
        text(g, String(Math.ceil(p.dt / 60)), sx, sy - 62, 10, p.dt < 180 ? '#ff4d4d' : '#fff', 'center');
        if (!needHuman && Math.floor(snap.t / 15) % 2) text(g, 'REVIVE!', sx, sy - 50, 6, '#ffd23d', 'center');
      }
    } });
  }
  for (const e of snap.enemies) {
    const sx = e.x - camX, sy = FLOOR_TOP + e.y, wpn = S.ENEMY_WEAPONS[e.w];
    list.push({ y: e.y, d: () => {
      shadow(g, sx, sy, 12);
      const body = e.st === 'grabbed' ? { ...e, st: 'hit' } : e;
      const weaponId = wpn.id === 'bow' && e.st === 'attack' ? 'knife' : wpn.id;
      const alpha = e.d && e.st === 'lying' && e.t > 20 && e.t % 6 < 3 ? 0.3 : 1;
      if (!drawShadow(g, shadowSheet, e, wpn, sx, sy - e.z, alpha)) {
        drawFighter(g, body, sx, sy - e.z, 'shadow', weaponId, wpn, alpha);
      }
      if (!e.d && (e.hp < e.mh || e.el)) { g.fillStyle = '#300'; g.fillRect(sx - 10, sy - 68 - e.z, 20, 3); g.fillStyle = e.el ? '#ffd23d' : '#ff4d4d'; g.fillRect(sx - 10, sy - 68 - e.z, 20 * e.hp / e.mh, 3); }
      // Elite: a gold bar, and a shield on the side it guards while the guard is up.
      const twin = M.shadows?.stages[shadowStage]?.[e.sh]?.role === 'twin';
      if (!e.d && (e.el || twin)) {
        text(g, twin ? 'SHADOW TWINS' : 'ELITE', sx, sy - 76 - e.z, 5, '#ffd23d', 'center');
        if (e.el === 2 && (e.st === 'walk' || e.st === 'idle' || e.st === 'attack')) {
          const hx = sx + e.fc * 13, hy = sy - 30 - e.z;
          g.fillStyle = 'rgba(150,215,255,.45)'; g.strokeStyle = '#e8f6ff'; g.lineWidth = 2;
          g.beginPath(); g.ellipse(hx, hy, 6, 16, 0, 0, 7); g.fill(); g.stroke();
        }
      }
    } });
  }
  floor(g, snap, camX, list); // active fire lanes and sweep impacts
  const boss = snap.boss;
  if (boss) list.push({ y: boss.y, d: () => drawBoss(g, boss, camX) });
  for (const p of snap.projs) {
    const origin = root.CoopBossFxSelection?.projectileOrigin(boss, p, M, BOSS_SPRITE_SIZE, snap.players);
    const depth = origin ? Math.max(boss.y, origin.y) : p.y;
    list.push({ y: depth + 0.1, d: () => drawProj(g, p, camX, shadowSheet, origin || p) });
  }
  list.sort((a, b) => a.y - b.y);
  for (const o of list) o.d();
  for (const f of snap.fx) drawFx(g, f, camX);
  g.restore();
  drawHud(g, snap, mine);
  if (!(opts && opts.noBanner)) drawBanner(g, snap);
}

// Render-only blend between two Sim.snapshot views. A snapshot is not restart state.
function interpolateSnapshot(a, b, k) {
  if (!b) return a;
  if (!a || k >= 1) return b;
  const L = (x, y) => x + (y - x) * k;
  const byId = (arr, key) => { const m = new Map(); for (const o of arr || []) m.set(o[key], o); return m; };
  const pa = byId(a.players, 's'), ea = byId(a.enemies, 'id'), ra = byId(a.projs, 'id');
  const mix = (o, p) => (p ? Object.assign({}, o, { x: L(p.x, o.x), y: L(p.y, o.y), z: L(p.z, o.z) }) : o);
  const nextBoss = b.boss, previousBoss = a.boss;
  let boss = nextBoss;
  if (nextBoss && previousBoss && a.si === b.si && nextBoss.bi === previousBoss.bi) {
    boss = { ...nextBoss, x: L(previousBoss.x, nextBoss.x), y: L(previousBoss.y, nextBoss.y) };
    if (nextBoss.st === previousBoss.st && nextBoss.ph === previousBoss.ph && nextBoss.t >= previousBoss.t) {
      boss.t = L(previousBoss.t, nextBoss.t);
    }
  }
  const sameBarAttack = boss?.st === 'fire' && previousBoss?.st === 'fire' &&
    boss.bi === previousBoss.bi && boss.ph === previousBoss.ph && boss.ba === previousBoss.ba &&
    boss.t < nextBoss.t && M.bosses[boss.bi]?.attacks === 'bar' && a.si === b.si;
  const projs = [];
  for (const shot of b.projs || []) {
    const prev = ra.get(shot.id);
    const blended = mix(shot, prev);
    if (prev && (shot.k === 'boss' || shot.f !== undefined) && prev.k === shot.k && a.si === b.si) {
      blended.t = L(prev.t, shot.t);
    } else if (!prev && sameBarAttack && shot.k === 'boss' && shot.bi === boss.bi &&
               shot.ph === boss.ph && (shot.ma ?? shot.ba) === boss.ba) {
      // A new packet may already contain a shot the interpolated actor hasn't
      // fired yet. Advance its visual age with the same clock as the pose.
      const age = shot.t - (nextBoss.t - boss.t);
      if (age < 1) continue;
      projs.push({ ...shot, t: age });
      continue;
    }
    projs.push(blended);
  }
  return Object.assign({}, b, {
    camX: a.si === b.si ? L(a.camX, b.camX) : b.camX,
    players: (b.players || []).map(o => mix(o, pa.get(o.s))),
    enemies: (b.enemies || []).map(o => mix(o, ea.get(o.id))),
    projs,
    boss,
  });
}

root.RenderFx = { pose, pairLayout, gear, trail, makeStageWeapon, drawFallbackBackground, drawWorld, drawSummary, interpolateSnapshot };
})(typeof window !== 'undefined' ? window : globalThis);
