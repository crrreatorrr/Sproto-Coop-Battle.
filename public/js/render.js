// Sproto Coop Battle — canvas renderer. Draws a snapshot (see Sim.snapshot), never the live sim,
// so host and guests render exactly the same way.
(function (root) {
'use strict';
const S = root.Sim, M = root.MANIFEST;
const { W, H, FLOOR_TOP } = S;
const FS = 0.92;           // fighter draw scale (sprites are 128px cells)
const FONT = '"Press Start 2P", ui-monospace, monospace';

if (!root.AssetLoader) throw new Error('asset-loader.js must load before render.js');
const Cells = root.AssetLoader.lru(96);
const Tints = root.AssetLoader.lru(96);
const DetailCells = root.AssetLoader.lru(32);
const NativeTints = root.AssetLoader.lru(24);
// The graphics setting (phone.js): 'high' everywhere but on phones, unless the player picks a level.
const quality = () => (root.Phone ? root.Phone.quality() : 'high');
let level = 'high';
function loader() {
  const L = root.AssetLoader.shared();
  if (level !== quality()) {
    level = quality();
    L.setLevel(level);
    DetailCells.clear(); NativeTints.clear();
  }
  return L;
}
function img(src) { return loader().image(src); }
const ready = im => !!(im && im.complete && im.naturalWidth > 0);
let ufoQueued = false, fxRequested = false, lastTick = 0;
function preload(onProgress) {
  return loader().preload(root.AssetLoader.groups(M).startup, onProgress);
}
// The game calls this when a run or a stage starts; drawWorld calls it for every frame (entering = false).
function enterStage(i, entering = true) {
  const L = loader();
  L.enterStage(i, M, entering);
  // UFO and combat art load after the title.
  if (!ufoQueued) {
    ufoQueued = true;
    const groups = root.AssetLoader.groups(M);
    L.prefetch(groups.ufo.concat(groups.fx));
  }
  loadFx();
}
// In-game scripts, fetched once the first stage is entered. scripts/build.mjs reads this list to
// make dist/js/fx.bundle.js (same order); the built page names it in CoopFxBundle.
const FX_SCRIPTS = [
  ['CoopFighterProjectiles', 'fighter-projectiles.js'],
  ['CoopSpriteTimeline', 'sprite-timeline.js'],
  ['CoopSpriteClipPlayer', 'sprite-clip-player.js'],
  ['CoopBossActionSelection', 'boss-action-selection.js'],
  ['CoopBossActionPlayer', 'boss-action-player.js'],
  ['CoopBossFxSelection', 'boss-fx-selection.js'],
  ['CoopBossTransformPlayer', 'boss-transform-player.js'],
  ['CoopBossMorphField', 'boss-morph-field.js'],
  ['CoopBossMorph', 'boss-morph.js'],
  ['RenderFx', 'render-fx.js'],
];
function loadFx() {
  if (fxRequested || !root.document) return;
  fxRequested = true;
  const bundle = typeof root.CoopFxBundle === 'string' && /^[a-z0-9.-]+\.js$/.test(root.CoopFxBundle) ? root.CoopFxBundle : '';
  const scripts = bundle && !FX_SCRIPTS.some(([global]) => root[global]) ? [['RenderFx', bundle]] : FX_SCRIPTS;
  for (const [global, file] of scripts) {
    if (root[global]) continue;
    const el = root.document.createElement('script');
    el.async = false;
    el.src = root.AssetLoader.resolve('js/' + file, root.document.baseURI);
    el.onerror = () => { el.remove(); root.setTimeout(() => { fxRequested = false; }, 1000); };
    root.document.head.appendChild(el);
  }
}
// A phone calls this while the player is still in the menus, so that the first fight does not begin
// with a wait: the stage's scenery and the party's compact art.
function prepare(si, fids) {
  if (!M.bosses[si]) return;
  const L = loader();
  for (const f of new Set(fids.map(fid => M.fighters[fid]).filter(Boolean))) {
    if (f.cell === 64) L.fighterAtlas(f);
    else L.prefetch([root.AssetLoader.atlasPath(f)]);
  }
  L.prefetch(root.AssetLoader.openingPaths(M, si));
}
function bossImages(bi) { const b = M.bosses[bi]; return b.phases.map(p => [img(p.sheet), img(p.proj)]); }
function loadStatus() {
  const stat = loader().status();
  stat.cells = Cells.size;
  stat.tints = Tints.size;
  stat.cellBytes = Cells.size * 128 * 128 * 4;
  stat.tintBytes = Tints.size * 128 * 128 * 4;
  stat.detailCellBytes = DetailCells.size * 256 * 256 * 4;
  return stat;
}

// ---------- high-resolution fighter art ----------
// HIGH draws it for every Sproto. MEDIUM fetches it only for the Sprotos played on this device and
// for a menu preview the cursor rests on; LOW never. The others use the compact sheets, which have
// the same poses at half the resolution.
const PREVIEW_MS = 400;
let own = [], inWorld = false, preview = { f: null, since: 0 };
function sharp(f) {
  if (quality() === 'high') return true;
  if (quality() === 'low') return false;
  if (own.includes(f)) return true;
  if (inWorld) return false;
  const t = root.performance.now();
  if (preview.f !== f) preview = { f, since: t };
  return t - preview.since >= PREVIEW_MS;
}

// ---------- tinted fighter frames ----------
let filterOK = null;
// Other scripts tint whole boss sprites with a filter while they draw. LOW does without.
const canFilter = () => quality() !== 'low' && hasFilter();
function hasFilter() {
  if (filterOK === null) { const c = document.createElement('canvas').getContext('2d'); c.filter = 'hue-rotate(90deg)'; filterOK = c.filter === 'hue-rotate(90deg)'; }
  return filterOK;
}
const HUES = [0, 150, 235, 300, 60, 190];
// Copy one atlas cell straight from the decoded image into a capped 128 px canvas. No full-atlas
// staging canvas and no getImageData readback: a 1:1 drawImage with smoothing off keeps the pixels.
function cellCanvas(fid, pose) {
  const f = M.fighters[fid];
  if (!f) return null;
  const separateMotion = !f.cell && typeof pose === 'number' && pose >= 40;
  const path = separateMotion ? root.AssetLoader.motionPath(f) : root.AssetLoader.atlasPath(f);
  if (!path) return null;
  const index = root.AssetLoader.poseIndex(pose);
  if (index < 0) return null;
  const key = fid + '|' + index;
  const hit = Cells.get(key);
  if (hit) return hit;
  const sheet = f.cell === 64 ? loader().fighterAtlas(f) : img(path);
  if (!ready(sheet)) return null;
  const cell = f.cell || (separateMotion ? 64 : 128);
  const rect = root.AssetLoader.frameRect(pose, cell, separateMotion, sheet.naturalWidth / cell);
  if (rect.x + rect.w > sheet.naturalWidth || rect.y + rect.h > sheet.naturalHeight) return null;
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const g = c.getContext('2d');
  g.imageSmoothingEnabled = false;
  g.drawImage(sheet, rect.x, rect.y, rect.w, rect.h, 0, 0, 128, 128);
  Cells.set(key, c);
  return c;
}
function frameCanvas(fid, pose, variant) { // variant: 0 = original, 1..5 = alt palette, 'shadow' = enemy
  const src = cellCanvas(fid, pose);
  if (!src) return null;
  if (!variant) return src;
  const key = fid + '|' + pose + '|' + variant;
  const hit = Tints.get(key);
  if (hit) return hit;
  const c = copyCell(src, 0, 0, 128, variant);
  Tints.set(key, c);
  return c;
}

function copyCell(src, x, y, size, variant) {
  const c = document.createElement('canvas'); c.width = c.height = size;
  const g = c.getContext('2d');
  if (!variant) g.drawImage(src, x, y, size, size, 0, 0, size, size);
  else if (variant === 'shadow') {
    if (hasFilter()) g.filter = 'saturate(0.35) brightness(0.55) contrast(1.2)';
    g.drawImage(src, x, y, size, size, 0, 0, size, size); g.filter = 'none';
    g.globalCompositeOperation = 'source-atop'; g.fillStyle = 'rgba(110,30,140,0.35)'; g.fillRect(0, 0, size, size);
  } else if (hasFilter()) { g.filter = `hue-rotate(${HUES[variant]}deg) saturate(1.2)`; g.drawImage(src, x, y, size, size, 0, 0, size, size); }
  else { g.drawImage(src, x, y, size, size, 0, 0, size, size); g.globalCompositeOperation = 'source-atop'; g.fillStyle = S.SLOT_COLORS[variant] + '66'; g.fillRect(0, 0, size, size); }
  return c;
}

function playableFrame(fid, pose, variant, idleAge) {
  const f = M.fighters[fid];
  if (!f || f.native || f.id === 'aktree' || variant === 'shadow' || !sharp(f)) return frameCanvas(fid, pose, variant);
  let index = root.AssetLoader.poseIndex(pose);
  if (index < 0) return null;
  const beat = Math.floor(idleAge) % 180;
  if (f.id === 'dumpstar' && index <= 1 && beat >= 92 && beat < 99) {
    index = 40 + index * 2 + Number(beat >= 94 && beat < 97);
  }
  const key = fid + '|' + index + '|' + (variant || 0);
  const cached = DetailCells.get(key);
  if (cached) return cached;
  const sheet = loader().fighterDetail(f.id, Math.floor(index / 8));
  const x = index % 8 * 256;
  if (!ready(sheet) || sheet.naturalWidth !== 2048 || sheet.naturalHeight !== 256) {
    return frameCanvas(fid, pose, variant);
  }
  const cell = copyCell(sheet, x, 0, 256, variant);
  DetailCells.set(key, cell);
  return cell;
}

// Keep original sheet texels until the final viewport transform, including for
// left-facing source art. Only browsers without Canvas filters need a tint scratch.
let nativeTint;
function drawNative(g, sheet, frame, facing, variant) {
  const [, x, y, w, h, dx, dy, dw, dh] = frame;
  g.save();
  g.imageSmoothingEnabled = false;
  if (facing === -1) { g.translate(128, 0); g.scale(-1, 1); }
  if (variant && hasFilter() && quality() !== 'high') g.drawImage(tintedNative(sheet, frame, variant), 0, 0, w, h, dx, dy, dw, dh);
  else if (variant && !hasFilter()) {
    nativeTint ||= document.createElement('canvas');
    nativeTint.width = w;
    nativeTint.height = h;
    const tint = nativeTint.getContext('2d');
    tint.drawImage(sheet, x, y, w, h, 0, 0, w, h);
    tint.globalCompositeOperation = 'source-atop';
    tint.fillStyle = S.SLOT_COLORS[variant] + '66';
    tint.fillRect(0, 0, w, h);
    g.drawImage(nativeTint, 0, 0, w, h, dx, dy, dw, dh);
  } else {
    if (variant) g.filter = 'hue-rotate(' + HUES[variant] + 'deg) saturate(1.2)';
    g.drawImage(sheet, x, y, w, h, dx, dy, dw, dh);
  }
  g.restore();
}
// A filter on every draw is slow on a phone: tint each frame once and keep it.
function tintedNative(sheet, [, x, y, w, h], variant) {
  const key = [sheet.src, x, y, variant].join('|');
  let c = NativeTints.get(key);
  if (c) return c;
  c = document.createElement('canvas'); c.width = w; c.height = h;
  const g = c.getContext('2d');
  g.filter = 'hue-rotate(' + HUES[variant] + 'deg) saturate(1.2)';
  g.drawImage(sheet, x, y, w, h, 0, 0, w, h);
  NativeTints.set(key, c);
  return c;
}

function drawNativeHead(g, f, variant, sx, sy, sw, sh, dx, dy, dw, dh) {
  if (!f.native) return false;
  const meta = loader().nativeMeta(f);
  if (f.paired) {
    const fid = M.fighters.indexOf(f);
    // At HUD and cockpit scale the 64px fallback retains the faces. Reserve the
    // ten full-size texture pages for the actual body animation of all four seats.
    const halves = [0,1].map(i => frameCanvas(fid,40*i,variant));
    if (halves.some(cell => !cell)) return drawPortrait(g,fid,dx+dw/2,dy+dh/2,Math.min(dw,dh));
    halves.forEach((cell,i) => {
      const box = meta?.pair?.[i].box || f.box;
      const side = Math.min(32,box[2]-box[0]);
      const x = (box[0]+box[2]-side)/2, y = box[1];
      const w = Math.min(dw*.56,dh);
      g.drawImage(cell,x,y,side,side,dx+i*(dw-w),dy+(dh-w)/2,w,w);
    });
    return true;
  }
  const frame = meta?.frames[0];
  if (!sharp(f)) return false; // the caller draws the compact head
  loader().fighterAtlas(f);
  const sheet = frame && loader().nativePage(f, frame[0]);
  if (!ready(sheet)) return false;
  g.save();
  g.beginPath(); g.rect(dx, dy, dw, dh); g.clip();
  g.translate(dx, dy); g.scale(dw / sw, dh / sh); g.translate(-sx, -sy);
  drawNative(g, sheet, frame, meta.facing, variant);
  g.restore();
  return true;
}

// ---------- pixel weapons (procedural; every Sproto is armed) ----------
// Each weapon is drawn pointing right with its grip at (gx, gy).
const weaponArt = {};
function px(g, x, y, w, h, c) { g.fillStyle = c; g.fillRect(x, y, w, h); }
function makeWeapon(id) {
  const c = document.createElement('canvas'); const g = c.getContext('2d');
  let gx = 6, gy = 4;
  const ol = '#14121c';
  switch (id) {
    case 'katana': c.width = 44; c.height = 9;
      px(g, 0, 3, 11, 3, ol); px(g, 1, 4, 9, 1, '#7a2a2a'); px(g, 3, 3, 1, 3, '#d8b04a'); px(g, 7, 3, 1, 3, '#d8b04a');
      px(g, 11, 1, 3, 7, ol); px(g, 12, 2, 1, 5, '#e8c45a');
      px(g, 14, 3, 28, 3, ol); px(g, 14, 4, 27, 1, '#eef4ff'); px(g, 14, 3, 26, 1, '#9fb2c8'); px(g, 41, 4, 2, 1, ol); gx = 5; break;
    case 'bo': c.width = 62; c.height = 6;
      px(g, 0, 1, 62, 4, ol); px(g, 1, 2, 60, 2, '#a86a32'); px(g, 1, 2, 60, 1, '#d89a52');
      px(g, 0, 1, 5, 4, '#3a3a48'); px(g, 57, 1, 5, 4, '#3a3a48'); px(g, 28, 1, 6, 4, '#c23a3a'); gx = 22; gy = 3; break;
    case 'hammer': c.width = 40; c.height = 18;
      px(g, 0, 7, 28, 4, ol); px(g, 1, 8, 26, 2, '#7a5a3a'); px(g, 2, 8, 6, 2, '#3a2a2a');
      px(g, 27, 0, 12, 18, ol); px(g, 28, 1, 10, 16, '#8a92a8'); px(g, 28, 1, 10, 3, '#c8d0e0'); px(g, 30, 7, 6, 4, '#d8b04a'); gx = 5; gy = 9; break;
    case 'spear': c.width = 70; c.height = 9;
      px(g, 0, 3, 56, 3, ol); px(g, 1, 4, 54, 1, '#b07a42');
      px(g, 54, 2, 3, 5, '#c23a3a');
      px(g, 57, 1, 12, 7, ol); px(g, 58, 2, 8, 5, '#dfe6f2'); px(g, 66, 3, 3, 3, '#dfe6f2'); px(g, 58, 4, 10, 1, '#8fa0b8'); gx = 24; break;
    default: return weapon('bo');
  }
  return weaponArt[id] = { c, gx, gy };
}
const weapon = id => weaponArt[id] || (root.RenderFx && root.RenderFx.makeStageWeapon(id)) || makeWeapon(id);

let projectileArtQueued = false;
// look: what this device's player wears from the hub (items-panel.js). It changes the picture only.
function drawFighter(g, o, sx, sy, variant, wpnId, wpnStats, alpha, groundShadow, look) {
  const f = M.fighters[o.f];
  if (!f) return;
  if (o.cl) {
    loadFx();
    if (o.cl !== 'fighter' && !projectileArtQueued) {
      projectileArtQueued = true;
      loader().prefetch([root.AssetLoader.fighterProjectiles]);
    }
    const motion = root.AssetLoader.motionPath(f);
    if (motion) img(motion); // start the class-motion sheet early
  }
  const art = root.RenderFx;
  const native = f.native && variant !== 'shadow' ? loader().nativeMeta(f) : null;
  if (f.paired && variant !== 'shadow') {
    const members = art?.pairLayout ? art.pairLayout(o, wpnStats, native) : [1,0].map(i => ({
      i, x:i ? -19 : 19, floor:i ? -2 : 2, lift:0, compact:40*i, hand:f.hands[i] || f.hands[0],
      P:{pose:0,ang:-38}, facing:1,
    }));
    if (groundShadow) {
      g.save(); g.fillStyle = 'rgba(0,0,0,.32)';
      for (const body of members) {
        g.beginPath(); g.ellipse(sx+body.x*(o.fc||1),sy+(o.z||0)+body.floor,12,3.6,0,0,2*Math.PI); g.fill();
      }
      g.restore();
    }
    for (const body of members) {
      drawBody(g, o, sx + body.x * (o.fc || 1), sy + body.floor + body.lift, variant,
        wpnId, wpnStats, alpha, native, body.P, body, look);
    }
    return;
  }
  const P = art ? art.pose(o, wpnId, wpnStats, native) : { pose: Math.floor(o.t / 30) % 2, ang: -52 + Math.sin(o.t / 12) * 3 };
  drawBody(g, o, sx, sy, variant, wpnId, wpnStats, alpha, native, P, null, look);
}

function drawBody(g, o, sx, sy, variant, wpnId, wpnStats, alpha, native, P, member, look) {
  const f = M.fighters[o.f], art = root.RenderFx;
  let pose = P.pose;
  const frame = native?.frames[root.AssetLoader.poseIndex(pose)];
  if (f.native) loader().fighterAtlas(f);
  const sheet = frame && sharp(f) && loader().nativePage(f, frame[0]);
  const original = ready(sheet);
  let fr = !original && playableFrame(o.f, member ? member.compact : pose, variant, o.st === 'idle' ? o.t : undefined);
  if (!member && !original && !fr && P.fallback !== undefined) {
    pose = P.fallback;
    fr = playableFrame(o.f, pose, variant);
  }
  const poseIdx = typeof pose === 'number' ? pose : (f.cell ? root.AssetLoader.poseIndex(pose) : (o.st === 'walk' ? 2 + (Math.floor(o.t / 5) % 4) : 0));
  const face = o.fc || 1;
  g.save();
  g.globalAlpha = alpha == null ? 1 : alpha;
  g.translate(Math.round(sx), Math.round(sy));
  if (P.bodyAngle) g.rotate(P.bodyAngle);
  else if (P.lying) { g.rotate(-face * Math.PI / 2); g.translate(face * 10, 22); }
  else if (P.tilt) g.rotate(-face * 0.6);
  g.scale(face * FS, FS);
  g.translate(-f.foot[0], -f.foot[1]);
  // weapon behind body when raised back, in front otherwise
  const hand = member?.hand || native?.hands[poseIdx] || (poseIdx >= 40 ? f.motionHands?.[poseIdx - 40] : f.hands[poseIdx]) || f.hands[0];
  const drawW = () => {
    const own = wpnId && look && look.weapon && look.weapon(wpnId, wpnStats);
    if (!own && art && art.gear(g, o, wpnId, P, hand, FS, wpnStats)) return;
    if (!wpnId) return;
    const wa = own || weapon(wpnId);
    g.save(); g.translate(hand[0] - 3, hand[1]); g.rotate(P.ang * Math.PI / 180); g.scale((own && P.depthScale || 1) / FS, 1 / FS);
    g.drawImage(wa.c, -wa.gx, -wa.gy);
    g.restore();
  };
  const behind = P.ang < -100 || P.ang > 200;
  const show = original || fr && (ready(fr) || fr.getContext);
  if (show && behind) drawW();
  const drawSprite = (to = g) => {
    if (original) drawNative(to, sheet, frame, member?.facing || native.facing, variant);
    else if (show) to.drawImage(fr, 0, 0, 128, 128);
  };
  drawSprite();
  if (show && look && look.robe && !member) look.robe(g, drawSprite, f); // a pair has no room for it
  if (show && !behind) {
    drawW();
    if (member && wpnId) {
      g.save(); g.beginPath(); g.ellipse(hand[0],hand[1],2.5,3,0,0,2*Math.PI); g.clip();
      drawSprite(); g.restore();
    }
  }
  if (show && P.swoosh && wpnId && !(art && art.trail(g, wpnId, P, hand, FS))) {
    const len = weapon(wpnId).c.width - weapon(wpnId).gx;
    g.strokeStyle = 'rgba(255,255,255,0.55)'; g.lineWidth = 3 / FS;
    g.beginPath(); const a = P.ang * Math.PI / 180;
    g.arc(hand[0], hand[1], len / FS, a - 0.9, a, false); g.stroke();
  }
  g.restore();
}

const firstNativeFid = M.fighters.findIndex(f => f.native);
function drawPortrait(g, fid, cx, cy, size) {
  if (!M.fighters[fid]) return false;
  const offset = M.fighters[fid].native ? fid - firstNativeFid : -1;
  const perPage = root.AssetLoader.NATIVE_PORTRAIT_SLOTS;
  const portraits = offset < 0 ? img(root.AssetLoader.portraits) : loader().nativePortrait(Math.floor(offset / perPage));
  const cellIndex = offset < 0 ? fid : offset % perPage;
  if (!ready(portraits)) return false;
  const cell = 28;
  if (Math.floor(cellIndex / 8) * cell + cell > portraits.naturalHeight) return false;
  g.drawImage(portraits, cellIndex % 8 * cell, Math.floor(cellIndex / 8) * cell, cell, cell,
    Math.round(cx - size / 2), Math.round(cy - size / 2), size, size);
  return true;
}

// ---------- backgrounds ----------
// Sproto Arcade stage art: scenery above the floor scrolls at half speed, the floor scrolls with
// the fighters. Copies alternate with mirrored copies so the panoramas loop without seams.
function mirrorTile(g, im, x0, y, h) {
  const w = im.width * (h / im.height);
  let k = Math.floor(-x0 / w), x = x0 + k * w;
  for (; x < W; x += w, k++) {
    if (k % 2 === 0) g.drawImage(im, Math.round(x), y, Math.ceil(w) + 1, h);
    else { g.save(); g.translate(Math.round(x + w), y); g.scale(-1, 1); g.drawImage(im, 0, 0, Math.ceil(w) + 1, h); g.restore(); }
  }
}
function drawBackground(g, si, camX) {
  const n = String(M.bosses[si % M.bosses.length].scenery || si % M.bosses.length + 1).padStart(2, '0');
  const back = img(`assets/stages/${n}-back.jpg`), floor = img(`assets/stages/${n}-floor.webp`);
  if (ready(back) && ready(floor)) {
    mirrorTile(g, back, -camX * 0.5, 0, 226);
    mirrorTile(g, floor, -camX, FLOOR_TOP - 6, 150);
    const grd = g.createLinearGradient(0, FLOOR_TOP - 6, 0, FLOOR_TOP + 6);
    grd.addColorStop(0, 'rgba(0,0,0,.35)'); grd.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = grd; g.fillRect(0, FLOOR_TOP - 6, W, 12);
    return;
  }
  if (root.RenderFx) return root.RenderFx.drawFallbackBackground(g, si, camX);
  g.fillStyle = '#221b37'; g.fillRect(0, 0, W, FLOOR_TOP);
  g.fillStyle = '#352b36'; g.fillRect(0, FLOOR_TOP, W, H - FLOOR_TOP);
}

// ---------- entities ----------
function text(g, s, x, y, size, color, align, width) {
  if (!s) return;
  g.save();
  g.font = `${Math.round(size)}px ${FONT}`;
  g.textAlign = align || 'left';
  g.textBaseline = 'middle';
  if (width && g.measureText(s).width > width) {
    const letters = Array.from(s);
    while (letters.length && g.measureText(letters.join('') + '…').width > width) letters.pop();
    s = letters.join('') + '…';
  }
  x = Math.round(x);
  y = Math.round(y);
  g.fillStyle = '#0a0814';
  g.fillText(s, x + 1, y + 1);
  g.fillStyle = color;
  g.fillText(s, x, y);
  g.restore();
}

function drawSummary(g, sum, info) { if (root.RenderFx) root.RenderFx.drawSummary(g, sum, info); }

// Fetch the in-game renderer by the time the lobby preview is on screen.
function drawWorld(g, snap, opts) {
  enterStage(snap.si, snap.t < lastTick); // a guest's new run shows as a clock that went back
  lastTick = snap.t;
  own = snap.players.filter(p => opts?.local?.includes(p.s)).map(p => M.fighters[p.f]);
  inWorld = true;
  try { drawStage(g, snap, opts); } finally { inWorld = false; }
  drawProgress(g);
}
function drawStage(g, snap, opts) {
  if (root.RenderFx) return root.RenderFx.drawWorld(g, snap, opts);
  drawBackground(g, snap.si, snap.camX);
  // Keep basic silhouettes visible while the in-game script downloads or retries.
  for (const p of snap.players) {
    if (p.c !== 'none' && p.st !== 'dead') {
      const wpn = S.WEAPONS[p.w];
      drawFighter(g, p, p.x - snap.camX, FLOOR_TOP + p.y - p.z, 0, wpn.id, wpn);
    }
  }
  for (const e of snap.enemies) drawFighter(g, e, e.x - snap.camX, FLOOR_TOP + e.y - e.z, 'shadow');
}

// On a phone: how far the art of the opening is, once the wait has been noticed.
let waitSince = 0;
function drawProgress(g) {
  if (!root.Phone?.handheld) return;
  const done = loader().openingProgress(), t = root.performance.now();
  if (done >= 1) { waitSince = 0; return; }
  waitSince ||= t;
  if (t - waitSince < 600) return;
  g.fillStyle = 'rgba(10,8,20,.8)'; g.fillRect(W / 2 - 84, H - 36, 168, 30);
  text(g, 'LOADING ART', W / 2, H - 24, 12, '#ffd23d', 'center');
  g.fillStyle = '#3a3558'; g.fillRect(W / 2 - 76, H - 13, 152, 3);
  g.fillStyle = '#ffd23d'; g.fillRect(W / 2 - 76, H - 13, Math.round(152 * done), 3);
}
// A phone may empty canvases while the page is in the background: draw the kept cells again.
if (root.Phone?.handheld) document.addEventListener('visibilitychange', () => {
  if (document.visibilityState !== 'hidden') for (const cells of [Cells, Tints, DetailCells, NativeTints]) cells.clear();
});

root.Render = { W, H, fighterScale:FS, img, ready, preload, enterStage, prepare, bossImages, loadStatus, drawWorld, drawSummary, drawFighter, drawNativeHead, drawPortrait, drawBackground, text, weapon, frameCanvas, playableFrame, canFilter, FONT,
  interpolateSnapshot: (a, b, k) => root.RenderFx ? root.RenderFx.interpolateSnapshot(a, b, k) : b || a };
})(window);
