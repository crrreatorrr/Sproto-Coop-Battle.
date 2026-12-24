// The hub's shared items in this game: the ITEMS screen, and three looks drawn in code (the hub has
// no art for them). Loaded late, by the menu or for a player who wears something. A look changes the
// picture only, and only on this device: no hitbox, no timing, no message to anyone.
(function (root) {
'use strict';
const { Sim: S, MANIFEST: M, Render: R } = root;
const TAP = root.PierMenus.phone, GAME = 'sproto-coop-battle';
const GOLD = '#ffd23d', TEXT = '#f8efff', MUTED = '#cfc3dd', PANEL = '#1b1530', INK = '#14121c';
const session = () => (root.CoopHub && root.CoopHub.session) || null;

function sheet(w, h, paint) {
  const c = root.document.createElement('canvas'); c.width = w; c.height = h;
  const g = c.getContext('2d');
  paint((x, y, w, h, color) => { g.fillStyle = color; g.fillRect(x, y, w, h); }, g);
  return c;
}

// ---------- The Gavel: as long as the weapon it stands for, with the same grip ----------
// How far each weapon's own picture goes past the grip; a hit reaches as far as before, so it may not look longer.
const TIP = { katana: 37, bo: 39, hammer: 33, spear: 44, axe: 32, flail: 37 }, gavels = {};
function gavel(id, stats) {
  const pole = id === 'bo' || id === 'spear' || id === 'halberd' || (stats && stats.gear === 'staff'), gx = pole ? 20 : 6, w = gx + (TIP[id] || 29);
  return gavels[w] ||= {
    gx, gy: 11,
    c: sheet(w, 22, px => {
      px(0, 9, w - 8, 5, INK); px(1, 10, w - 10, 3, '#9a5a2a'); px(1, 10, w - 10, 1, '#d8975a');
      px(gx - 5, 9, 2, 5, '#e8c45a'); px(gx + 4, 9, 2, 5, '#e8c45a');
      px(w - 15, 0, 14, 22, INK); px(w - 14, 1, 12, 20, '#7a3b1a'); px(w - 14, 1, 4, 20, '#b56a35');
      px(w - 14, 4, 12, 2, '#e8c45a'); px(w - 14, 16, 12, 2, '#e8c45a');
    }),
  };
}

// ---------- the Warlock Robe: the fighter's own shape, dyed from the shoulders down ----------
const PAD = 32, CELL = 128 + 2 * PAD;
let cloth = null;
function robe(g, paint, f) {
  const at = g.getTransform(), k = S.clamp(Math.hypot(at.a, at.b), 1, 3), size = Math.ceil(CELL * k);
  cloth ||= root.document.createElement('canvas');
  if (cloth.width !== size) cloth.width = cloth.height = size;
  const c = cloth.getContext('2d'), foot = f.foot[1], top = Math.min(f.hands[0][1] - 5, foot - 24), hem = foot - 5;
  c.setTransform(k, 0, 0, k, PAD * k, PAD * k);
  c.globalCompositeOperation = 'source-over'; c.clearRect(-PAD, -PAD, CELL, CELL); c.imageSmoothingEnabled = false;
  paint(c);
  c.globalCompositeOperation = 'source-in'; // from here on only where the fighter is
  const dye = c.createLinearGradient(0, top, 0, hem);
  dye.addColorStop(0, '#8a4fe0'); dye.addColorStop(1, '#4a1f96');
  c.fillStyle = dye; c.fillRect(-PAD, top, CELL, hem - top);
  c.globalCompositeOperation = 'source-atop';
  c.fillStyle = '#ffd23d';
  c.fillRect(-PAD, top, CELL, 2); c.fillRect(-PAD, hem - 3, CELL, 2);
  for (let i = 0; i < 6; i++) c.fillRect(f.foot[0] - 20 + i * 8, top + 9 + (i % 2) * 8, 2, 2);
  g.save();
  const alpha = g.globalAlpha;
  g.globalCompositeOperation = 'multiply'; g.drawImage(cloth, -PAD, -PAD, CELL, CELL);
  g.globalCompositeOperation = 'source-over'; g.globalAlpha = alpha * 0.5; g.drawImage(cloth, -PAD, -PAD, CELL, CELL);
  g.restore();
}

// ---------- the Kennel Pup ----------
// Facing right, feet on the last row. o outline, b coat, l light coat, w white, r collar, g its tag, e eye.
const PUP = [
  '..........oo..oo.',
  'o........obbooblo',
  'oo.......obbbbbbo',
  'obo.....obbbebbeo',
  'obo.....obbbbwwoo',
  '.obooooooobbbwwo.',
  '.obbbbbbbborrgo..',
  '..obbbbbbbbbbo...',
  '..obllllllbbbo...',
  '..obwwwwllbbo....',
];
const LEGS = ['..obo....obo.....', '..obbo....obo....', '.obo.....obo.....'];
const COAT = { o: INK, b: '#c98544', l: '#e2a968', w: '#fff3da', r: '#d3383e', g: '#ffd23d', e: INK };
let pups = null;
const pup = i => (pups ||= LEGS.map(legs => sheet(17, 11, px => PUP.concat(legs).forEach((row, y) => Array.from(row).forEach((dot, x) => { if (COAT[dot]) px(x, y, 1, 1, COAT[dot]); })))))[i];
function drawPup(g, x, y, face, frame, size) {
  g.save();
  g.translate(Math.round(x), Math.round(y)); g.scale(face * size, size); g.imageSmoothingEnabled = false;
  g.drawImage(pup(frame), -8, -11);
  g.restore();
}
// It runs after its Sproto on this screen alone. Drawn on the bare floor: everything that matters in
// a fight is painted over it.
const trot = { x: 0, y: 0, face: 1, t: -1, stage: -1, run: false };
function follow(g, snap, p, camX, floor) {
  if (p.st === 'dead') { trot.t = -1; return; }
  const x = p.x - (p.fc || 1) * 27, y = p.y - 3, ticks = snap.t - trot.t;
  if (trot.t < 0 || trot.stage !== snap.si || ticks < 0 || ticks > 120 || Math.abs(x - trot.x) > 260) Object.assign(trot, { x, y, face: p.fc || 1, run: false });
  else if (ticks > 0) {
    const dx = x - trot.x, dy = y - trot.y, far = Math.hypot(dx, dy);
    trot.run = far > (trot.run ? 3 : 14);
    if (trot.run) {
      const step = Math.min(far, ticks * Math.min(4, 1.2 + far / 24)) / far;
      trot.x += dx * step; trot.y += dy * step;
      if (Math.abs(dx) > 2) trot.face = Math.sign(dx);
    } else trot.face = p.x > trot.x ? 1 : -1;
  }
  trot.t = snap.t; trot.stage = snap.si;
  drawPup(g, trot.x - camX, floor + trot.y, trot.face, trot.run ? 1 + Math.floor(snap.t / 5) % 2 : 0, 1.6);
}

// What this game can show, by item. The hub's catalog has the names and the texts.
const ART = {
  pb_gavel: { slot: 'weapon', mature: true, icon: (g, x, y) => { const a = gavel('hammer'); g.drawImage(a.c, x - 20, y - 11); } },
  duel_warlock_robe: { slot: 'outfit', icon: (g, x, y) => { g.fillStyle = INK; g.beginPath(); g.moveTo(x - 6, y - 17); g.lineTo(x + 6, y - 17); g.lineTo(x + 17, y + 17); g.lineTo(x - 17, y + 17); g.fill();
    g.fillStyle = '#7a3fd0'; g.beginPath(); g.moveTo(x - 5, y - 15); g.lineTo(x + 5, y - 15); g.lineTo(x + 14, y + 15); g.lineTo(x - 14, y + 15); g.fill();
    g.fillStyle = GOLD; g.fillRect(x - 5, y - 15, 10, 2); g.fillRect(x - 13, y + 11, 26, 2); g.fillRect(x - 1, y - 13, 2, 24); } },
  pet_kennel_pup: { slot: 'pet', icon: (g, x, y) => drawPup(g, x, y + 12, 1, 0, 2) },
};

// ---------- the inventory ----------
let bag = null, owner = '', job = null, failed = '';
const LOST = 'Could not load your items. They are safe.', OVER = 'Your hub session has ended. Sign in again to use your items.';
/** The last copy stays when a later read fails, or when the session is over (the SDK then answers
 * with an empty catalog): a failure never looks like an empty inventory. Every account owns something. */
function load() {
  const s = session(), sdk = s && s.sdk(), who = s && s.state.playerId;
  if (owner !== who) { bag = null; owner = who; job = null; failed = ''; }
  if (!sdk || !who || !s.state.items || s.state.ended) return Promise.resolve();
  return job ||= sdk.getInventory().then(got => {
    if (owner !== who) return;
    if (!got.defs.size || !got.items.length) { failed = LOST; return; }
    bag = got; failed = '';
    s.state.worn = got.shown; s.state.matureOk = got.matureOk;
  }, () => { if (owner === who) failed = LOST; }).finally(() => { if (owner === who) job = null; });
}
const mayShow = (def, s) => !!def && (!def.mature || s.state.matureOk);
/** How this game uses the item now, or null. */
const useOf = def => (def && ART[def.id] ? root.HubSDK.usableHere(def, GAME, root.SprotoApp.role === 'banked') : null);

/** What seat `seat` wears on this screen: for Render.drawWorld. Null when it is nothing. */
function look(seat) {
  const s = session(), worn = s && s.state.items && s.state.worn, on = {};
  if (!worn || seat === undefined) return null;
  for (const id of Object.values(worn)) {
    const art = ART[id], def = bag && owner === s.state.playerId && bag.defs.get(id);
    if (!art || worn[art.slot] !== id || ((def ? def.mature : art.mature) && !s.state.matureOk) || (def && !useOf(def))) continue;
    on[art.slot] = id;
  }
  if (!on.weapon && !on.outfit && !on.pet) return null;
  return { s: seat, weapon: on.weapon ? gavel : null, robe: on.outfit ? robe : null, pet: on.pet ? follow : null };
}
/** The worn title as text, for next to the player's name. Its words come with the inventory. */
function title() {
  const s = session(), id = s && s.state.items && s.state.worn && s.state.worn.title;
  if (!id) return '';
  if (!bag || owner !== s.state.playerId) { if (!failed) load(); return ''; }
  const def = bag.defs.get(id);
  return mayShow(def, s) ? def.name : '';
}

// ---------- the ITEMS screen ----------
const PAGE = 4;
let busy = false;
const has = id => bag.items.some(item => item.id === id);
// What can be used here, then what is won here. The plaza lists everything else.
function rows() {
  const s = session();
  if (!bag || owner !== s.state.playerId) return [];
  return Array.from(bag.defs.values())
    .filter(def => mayShow(def, s) && (useOf(def) || def.sourceGame === GAME) && (has(def.id) || def.status === 'live'))
    .map(def => ({ def, use: useOf(def), mine: has(def.id) }))
    .sort((a, b) => !a.use - !b.use || b.mine - a.mine || a.def.sort - b.def.sort);
}
/** The titles the account owns, as text: they are put on in the plaza, for every game. */
function titles() {
  const names = Array.from(bag.defs.values()).filter(def => def.type === 'title' && has(def.id) && mayShow(def, session())).map(def => def.name);
  return names.length ? (names.length > 1 ? 'Titles: ' : 'Title: ') + names.join(', ') + '. Titles are chosen in the plaza.' : '';
}
const wears = row => !!row.use && (session().state.worn || {})[row.use.slot] === row.def.id;

function open(app, dev) {
  app.items = { dev, screen: app.screen, sel: 0 };
  failed = '';
  load();
}
function press(app, ui, row) {
  const s = session(), who = owner;
  if (busy) return;
  if (!row.mine || !row.use) { ui.sfx('error'); ui.toast(row.mine ? 'Nothing to put on. It is yours.' : row.def.howTo); return; }
  busy = true;
  const slot = row.use.slot, itemId = wears(row) ? null : row.def.id;
  ui.sfx('confirm');
  s.sdk().equipItem({ target: GAME, slot, itemId }).then(answer => {
    if (owner !== who) return;
    if (!answer.ok) {
      ui.toast(answer.reason === 'no_session' ? OVER : answer.reason === 'stale_seq' ? 'You changed this somewhere else. Try again.' : answer.reason === 'not_owned' ? 'That item is not yours any more.' : 'That does not work here.');
      return load();
    }
    const worn = { ...s.state.worn };
    if (itemId) worn[slot] = itemId; else delete worn[slot];
    s.state.worn = worn;
  }, e => { ui.sfx('error'); ui.toast(s.state.ended || /session/.test(e && e.code) ? OVER : 'Could not save that. Try again.'); }).finally(() => { busy = false; });
}
/** What the screen has to say in place of the items: { text, act, label }. */
function notice(ui) {
  const s = session();
  if (!s || s.state.kind === 'offline' || s.state.kind === 'error') return { text: 'Sign in to use your items from the other games.', label: 'SIGN IN', act: ui.signIn };
  if (s.state.ended) return { text: OVER, label: 'SIGN IN', act: ui.signIn };
  if (rows().length) return null;
  if (failed) return { text: failed, label: 'TRY AGAIN', act: () => { failed = ''; load(); } };
  return { text: 'Loading your items…' };
}

function draw(g, app, ui) {
  const v = app.items, list = rows(), pages = Math.max(1, Math.ceil(list.length / PAGE)), tall = TAP.stacked(), say = notice(ui);
  v.sel = S.clamp(v.sel, 0, Math.max(0, list.length - 1));
  const page = Math.floor(v.sel / PAGE), size = tall ? 14 : 10, small = tall ? 13 : 8, w = tall ? 312 : 204;
  ui.modal();
  g.fillStyle = '#0c0818'; g.fillRect(0, 0, S.W, S.H);
  TAP.words(g, 'ITEMS', 14, 28, 18, GOLD, 300, 1, 'left');
  TAP.tap(g, ui, 500, 4, 132, 46, 'DONE', ui.close, { main: !!say && !say.act, size: 14 });
  if (say) {
    TAP.words(g, say.text, S.W / 2, 150, tall ? 20 : 13, TEXT, 520, 4);
    if (say.act) TAP.tap(g, ui, 220, 214, 200, 52, say.label, say.act, { main: true, size: 13 });
    return;
  }
  list.slice(page * PAGE, (page + 1) * PAGE).forEach((row, i) => {
    const x = tall ? 4 + i % 2 * 320 : 8 + i % 2 * 210, y = 56 + Math.floor(i / 2) * 120, h = 114, on = wears(row), at = page * PAGE + i;
    g.fillStyle = v.sel === at ? GOLD : on ? '#8fdc9a' : '#554863'; g.fillRect(x, y, w, h);
    g.fillStyle = PANEL; g.fillRect(x + 2, y + 2, w - 4, h - 4);
    g.save();
    if (!row.mine) g.globalAlpha = 0.45;
    if (ART[row.def.id]) ART[row.def.id].icon(g, x + 28, y + 28);
    else { g.fillStyle = '#e8c45a'; g.beginPath(); g.moveTo(x + 28, y + 15); g.lineTo(x + 40, y + 28); g.lineTo(x + 28, y + 41); g.lineTo(x + 16, y + 28); g.fill(); }
    g.restore();
    TAP.words(g, row.def.name, x + 54, y + 28, size, TEXT, w - 62, 2, 'left');
    TAP.words(g, row.mine && row.use ? row.use.text : row.def.howTo, x + 10, y + (tall ? 67 : 70), small, MUTED, w - 20, 3, 'left');
    TAP.words(g, on ? 'WORN' : !row.mine ? 'NOT YOURS YET' : row.use ? 'PUT IT ON' : 'YOURS', x + 10, y + (tall ? 102 : 101), small, on ? '#8fdc9a' : row.mine ? GOLD : '#a99bbd', w - 20, 1, 'left');
    const act = () => { v.sel = at; press(app, ui, row); }, name = row.def.name + (row.use && row.mine ? on ? ': take off' : ': put on' : row.mine ? ': yours' : ': how to get it');
    if (tall) TAP.tap(g, ui, 0, 0, 0, 0, name, act); else ui.hit(x, y, w, h, act, () => { v.sel = at; }, name);
  });
  if (!tall) preview(g, app, ui);
  if (pages > 1) {
    const go = to => () => { v.sel = to * PAGE; ui.sfx('page'); };
    TAP.tap(g, ui, 8, 304, 100, 50, '< PREV', go(page - 1), { off: !page });
    TAP.tap(g, ui, 112, 304, 100, 50, 'NEXT >', go(page + 1), { off: page === pages - 1 });
  }
  const line = app.msgT > 0 && app.msg ? app.msg : failed ? 'The hub did not answer. This is your last list.' : [tall || pages > 1 ? '' : 'Only you see them. They do not change the fight.', titles()].filter(Boolean).join(' ');
  if (line) TAP.words(g, line, tall ? 320 : pages > 1 ? 318 : 212, tall ? 322 : 326, size, app.msgT > 0 ? '#fff' : MUTED, tall ? 620 : pages > 1 ? 196 : 400, 3);
}
// This device's first Sproto, as it will look in a run.
function preview(g, app, ui) {
  const seat = app.slots[ui.mySeats()[0]] || app.slots[0], job = S.classOf(seat), at = S.weaponFor(job.id, seat.weapon), on = look(0) || {};
  g.fillStyle = PANEL; g.fillRect(430, 56, 202, 298);
  g.fillStyle = 'rgba(0,0,0,.35)'; g.beginPath(); g.ellipse(540, 268, 40, 9, 0, 0, 7); g.fill();
  if (on.pet) drawPup(g, 474, 272, 1, 0, 3);
  g.save(); g.translate(540, 268); g.scale(1.8, 1.8);
  R.drawFighter(g, { f: seat.fid, cl: job.id, w: at, st: 'idle', t: app.t, z: 0, fc: 1 }, 0, 0, 0, S.WEAPONS[at].id, S.WEAPONS[at], 1, false, on);
  g.restore();
  TAP.words(g, M.fighters[seat.fid].name, 531, 306, 10, TEXT, 190, 2);
  if (title()) TAP.words(g, title(), 531, 334, 10, GOLD, 190);
}
function input(app, ui, p) {
  const v = app.items, list = rows(), say = notice(ui);
  if (p.back) { ui.close(); return; }
  if (say) { if ((p.ok || p.start) && say.act) { ui.sfx('confirm'); say.act(); } return; }
  const step = (p.r ? 1 : 0) - (p.l ? 1 : 0) + (p.d ? 2 : 0) - (p.u ? 2 : 0);
  if (step) { const to = v.sel + step; if (to >= 0 && to < list.length) { v.sel = to; ui.sfx('move'); } }
  else if (p.ok || p.start) press(app, ui, list[v.sel]);
}

root.CoopItems = { open, draw, input, look, title, load };
})(window);
