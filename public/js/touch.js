// On-screen battle controls. They feed the WASD side (k1) through Input, so the sim, the relay and
// the hub get the same eight input bits as from a keyboard.
(function (root) {
'use strict';
const STORE_KEY = 'sproto-coop-battle.touch.v1';
const SIZES = ['SMALL', 'MEDIUM', 'LARGE'], SIDES = ['NORMAL', 'SWAPPED'];
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

// ---------- settings ----------
function clean(raw) {
  const from = (list, v, usual) => (list.includes(v) ? v : usual);
  return { size: from(SIZES, raw && raw.size, 'MEDIUM'), sides: from(SIDES, raw && raw.sides, 'NORMAL') };
}
function load() {
  try { return clean(JSON.parse(root.localStorage.getItem(STORE_KEY))); } catch (err) { return clean(null); }
}
function save() {
  try { root.localStorage.setItem(STORE_KEY, JSON.stringify(settings)); } catch (err) {
    if (root.Progress && root.Progress.saveFailed) root.Progress.saveFailed(err);
  }
}
const settings = load();
const hasTouch = () => (!!root.Input && root.Input.lastKind() === 'touch') || (typeof navigator !== 'undefined' && navigator.maxTouchPoints > 0);
const settingsItems = () => (hasTouch() ? ['TOUCH BUTTONS: ' + settings.size, 'TOUCH SIDES: ' + settings.sides] : []);
// (item, dir) -> true when the row was one of settingsItems()
function choose(item, dir) {
  const row = /^TOUCH (BUTTONS|SIDES)\b/.exec(item || '');
  if (!row) return false;
  const key = row[1] === 'SIDES' ? 'sides' : 'size', list = key === 'sides' ? SIDES : SIZES;
  settings[key] = list[(list.indexOf(settings[key]) + (dir < 0 ? list.length - 1 : 1)) % list.length];
  save();
  letGo(); stale = true;
  return true;
}

// ---------- the stick ----------
// Eight directions, clockwise from right. A direction starts at START of the radius and lasts until
// the thumb is back inside STOP; a neighbour takes over only TURN (of an eighth) past the border.
const DIRS = [['r'], ['r', 'd'], ['d'], ['l', 'd'], ['l'], ['l', 'u'], ['u'], ['r', 'u']];
const START = 0.32, STOP = 0.2, TURN = 0.16;
function stickDir(dx, dy, r, was) {
  if (Math.hypot(dx, dy) < r * (was < 0 ? START : STOP)) return -1;
  const at = Math.atan2(dy, dx) / (Math.PI / 4);
  if (was >= 0) {
    const off = Math.abs(((at - was) % 8 + 12) % 8 - 4);
    if (off < 0.5 + TURN) return was;
  }
  return (Math.round(at) + 8) % 8;
}

// ---------- moves that need more than one press ----------
// A dash is a double tap of left or right within 14 sim ticks (233 ms). Here the sim reads every
// step, so one read per part is enough. The server sees input in 50 ms steps, so online each part
// lasts long enough for the two presses to land in different steps.
const PART_MS = 40;
function dashSteps(dir, online) {
  const on = { l: dir < 0 ? 1 : 0, r: dir > 0 ? 1 : 0 }, off = { l: 0, r: 0 }, ms = online ? PART_MS : 0;
  // The release before it is only needed while the stick is held that way already.
  return [{ bits: off, skip: true }, { bits: on, ms }, { bits: off, ms }, { bits: on, ms }];
}
// Down + Power uses a saved power-up and does nothing without one.
const ITEM_STEPS = [{ bits: { d: 1, u: 0, p: 1 } }, { bits: { p: 0 } }];
const FLICK_MS = 300;

// ---------- layout ----------
// CSS pixels. a: ATTACK, b: the other buttons, g: gap, r: stick radius.
const DIM = { SMALL: { a: 72, b: 52, g: 7, r: 44 }, MEDIUM: { a: 78, b: 56, g: 8, r: 50 }, LARGE: { a: 92, b: 66, g: 9, r: 58 } };
const EDGE = 10, MENU = 52;
const cross = (p, q) => p.x < q.x + q.w && q.x < p.x + p.w && p.y < q.y + q.h && q.y < p.y + p.h;
// o: { w, h, safe: { t, r, b, l }, canvas: { x, y, w, h }, size, swapped }. The buttons sit in the
// bottom right corner of the safe area: ATTACK in the corner, the rest around it. In portrait they
// use the empty space under the picture; otherwise they lie over it, clear of the player panels and
// the boss health bar.
function layout(o) {
  const mirror = r => (o.swapped ? Object.assign({}, r, { x: o.w - r.x - (r.w || 0) }) : r);
  const safe = o.swapped ? Object.assign({}, o.safe, { l: o.safe.r, r: o.safe.l }) : o.safe;
  const c = mirror(o.canvas), k = c.w / 640, under = c.y + c.h;
  const right = o.w - safe.r - EDGE, low = o.h - safe.b - EDGE, panels = Math.max(c.y + 42 * k, safe.t);
  const bar = { x: c.x + 120 * k, y: c.y + 338 * k, w: 400 * k, h: 20 * k };
  // The chosen size, or the largest one under it that has room: under the picture if any has.
  const big = Math.min(o.w, o.h) >= 700 ? 1.25 : 1;
  const dims = SIZES.slice(0, SIZES.indexOf(o.size) + 1).reverse().map(size => {
    const m = DIM[size], n = v => Math.round(v * big), d = { a: n(m.a), b: n(m.b), g: n(m.g), r: n(m.r) };
    return Object.assign(d, { tall: d.a + 2 * (d.b + d.g) });
  });
  const wide = right - safe.l;
  const fits = room => dims.find(d => room >= d.tall + d.g && wide >= 3 * (d.b + d.g) + 2 * d.r);
  const below = !!fits(low - under), { a, b, g, r, tall } = fits(low - under) || fits(low - panels) || dims[dims.length - 1];
  const lift = below ? clamp((low - under - tall) * 0.36, 0, 130) : 0;
  // JUMP sits a little higher than ATTACK. Over the picture it rises more when it would touch the
  // boss bar, and on a tablet, where the bar is further up, the whole group goes above the bar.
  const set = (base, hop) => {
    // from the corner: the right edge and the bottom edge of each button
    const box = (x, y, n) => ({ x: right - x - n, y: base - y - n, w: n, h: n }), row = Math.max(a, hop + b) + g;
    return {
      attack: box(0, 0, a), jump: box(a + g, hop, b), dash: box(0, row, b), block: box(b + g, row, b),
      power: box(2 * (b + g), row, b), item: box(b + g, row + b + g, b),
    };
  };
  const hop = Math.round(a * 0.22), clear = all => !Object.values(all).some(q => cross(q, bar));
  let base = low - lift, buttons = set(base, hop);
  if (!clear(buttons)) buttons = set(base, Math.min(a / 2, Math.ceil(base - bar.y + 4)));
  if (!clear(buttons)) { base = bar.y - 4; buttons = set(base, hop); }
  const edge = Math.min(buttons.power.x, buttons.jump.x) - g; // where the buttons begin
  const zone = { x: 0, y: below ? under : panels, w: Math.min(o.w * 0.46, edge), h: 0 };
  zone.h = o.h - zone.y;
  const rest = { x: safe.l + EDGE + 8 + r, y: base - Math.max(r, a / 2), r };
  if (!below && rest.x + r > bar.x) rest.y = Math.min(rest.y, bar.y - 4 - r);
  for (const n in buttons) buttons[n] = mirror(buttons[n]);
  buttons.menu = { x: o.w - o.safe.r - EDGE - MENU, y: Math.max(below ? under + EDGE : panels + 2, o.safe.t + 4), w: MENU, h: MENU };
  return { buttons, zone: mirror(zone), rest: mirror(rest), below, bar: mirror(bar) };
}

// ---------- on the page ----------
const BITS = { attack: 'a', jump: 'j', block: 's', power: 'p' };
const LABELS = { attack: 'ATTACK', jump: 'JUMP', block: 'BLOCK', power: 'POWER', item: 'ITEM', dash: 'DASH', menu: 'MENU' };
const NAMES = { attack: 'Attack', jump: 'Jump', block: 'Block. A quick tap spins', power: 'Power', item: 'Use a saved power-up', dash: 'Dash', menu: 'Pause menu' };
const POWER_COLORS = ['#ff9a3d', '#ff5a5a', '#5ad8ff']; // as in the player panels
const CSS = `
#touch { position:fixed; top:0; left:0; right:0; height:var(--page-h,100%); z-index:5; overflow:hidden; touch-action:none; user-select:none; -webkit-user-select:none; -webkit-touch-callout:none; -webkit-tap-highlight-color:transparent; font-family:"Press Start 2P",ui-monospace,monospace; }
#touch[hidden], #touch [hidden] { display:none; }
#touch .tc-safe { position:absolute; visibility:hidden; padding:env(safe-area-inset-top,0px) env(safe-area-inset-right,0px) env(safe-area-inset-bottom,0px) env(safe-area-inset-left,0px); }
#touch button { position:absolute; margin:0; padding:0; border:0; background:none; color:#fff1d0; font:inherit; line-height:1; touch-action:none; -webkit-appearance:none; appearance:none; }
body.zoomed #touch, body.zoomed #touch button { touch-action:pinch-zoom; }
#touch .tc-face { position:absolute; inset:3px; overflow:hidden; display:flex; flex-direction:column; align-items:center; justify-content:center; gap:5px; background:rgba(20,17,42,.5); text-shadow:1px 1px 0 #0a0814, -1px 0 0 #0a0814, 0 -1px 0 #0a0814; }
#touch .tc-edge { position:absolute; inset:3px; box-shadow:0 -3px 0 #ffd23d, 0 3px 0 #ffd23d, -3px 0 0 #ffd23d, 3px 0 0 #ffd23d; opacity:.8; }
#touch.tc-below .tc-face { background:#14112a; }
#touch.tc-below .tc-edge { opacity:1; }
#touch b, #touch small { position:relative; font-weight:400; white-space:nowrap; }
#touch small { font-size:.9em; color:#ffd23d; }
#touch .tc-attack .tc-face { background:rgba(255,210,61,.72); color:#14112a; text-shadow:none; }
#touch.tc-below .tc-attack .tc-face { background:#ffd23d; }
#touch .tc-fill { position:absolute; left:0; right:0; bottom:0; height:0; background:rgba(255,210,61,.3); }
#touch .tc-wait b { color:#b9b4d6; }
#touch .tc-menu .tc-face, #touch .tc-menu .tc-edge { inset:12px 3px; }
#touch .tc-on .tc-face, #touch.tc-below .tc-on .tc-face { background:#fff1d0; color:#14112a; text-shadow:none; }
#touch .tc-on small { color:#14112a; }
#touch .tc-pips { position:relative; display:flex; gap:4px; }
#touch .tc-pips i { width:9px; height:9px; box-shadow:0 0 0 2px #0a0814; }
#touch .tc-stick { position:absolute; left:0; top:0; border-radius:50%; background:rgba(20,17,42,.34); box-shadow:inset 0 0 0 3px rgba(255,241,208,.5); pointer-events:none; }
#touch.tc-below .tc-stick { background:#14112a; box-shadow:inset 0 0 0 3px #6d668f; }
#touch .tc-stick.tc-held { box-shadow:inset 0 0 0 3px #ffd23d; }
#touch .tc-stick i { position:absolute; width:0; height:0; border:5px solid transparent; }
#touch .tc-stick i:nth-child(1) { right:3px; top:calc(50% - 5px); border-left-color:#ffd23d; }
#touch .tc-stick i:nth-child(2) { left:calc(50% - 5px); bottom:3px; border-top-color:#ffd23d; }
#touch .tc-stick i:nth-child(3) { left:3px; top:calc(50% - 5px); border-right-color:#ffd23d; }
#touch .tc-stick i:nth-child(4) { left:calc(50% - 5px); top:3px; border-bottom-color:#ffd23d; }
#touch .tc-knob { position:absolute; left:28%; top:28%; width:44%; height:44%; border-radius:50%; background:rgba(255,241,208,.72); box-shadow:inset 0 0 0 3px #14112a; }
@media (prefers-reduced-motion:no-preference) { #touch .tc-stick { transition:opacity .15s; } }
`;
let ui = null, place = null, view = { on: false }, shown = false, stale = false, checks = 0, painted = '';
// Fingers by pointerId. A finger that was down when the controls let go is in here no more, so it
// counts for nothing until it is lifted and put down again.
const fingers = new Map();
let stick = null; // { id, x, y, dir }: the finger on the stick, and where its base is
const flicks = { l: -1e9, r: -1e9, clean: true }; // when left and right were last pushed
const now = () => (root.performance ? root.performance.now() : Date.now());

function build() {
  const doc = root.document, make = (tag, cls, into) => { const el = doc.createElement(tag); el.className = cls; into.appendChild(el); return el; };
  const box = doc.createElement('div');
  box.id = 'touch'; box.hidden = true;
  box.setAttribute('role', 'group'); box.setAttribute('aria-label', 'Battle controls');
  make('style', '', box).textContent = CSS;
  ui = { box, safe: make('div', 'tc-safe', box), stick: make('div', 'tc-stick', box), buttons: {} };
  ui.stick.setAttribute('aria-hidden', 'true');
  for (let i = 0; i < 4; i++) make('i', '', ui.stick);
  ui.knob = make('span', 'tc-knob', ui.stick);
  for (const name in LABELS) {
    const el = make('button', 'tc-' + name, box);
    el.type = 'button'; el.tabIndex = -1;
    el.setAttribute('aria-label', NAMES[name]);
    const face = make('span', 'tc-face', el);
    const b = { el, face, fill: name === 'power' ? make('span', 'tc-fill', face) : null };
    if (name === 'dash') make('small', '', face).textContent = '>>';
    b.word = make('b', '', face); b.word.textContent = LABELS[name];
    if (name === 'power') b.note = make('small', '', face);
    if (name === 'item') { b.pips = make('span', 'tc-pips', face); b.note = make('small', '', face); }
    make('span', 'tc-edge', el);
    // A screen reader or a switch sends a click without a finger: one short press.
    el.addEventListener('click', e => { if (!e.detail) tap(name); });
    ui.buttons[name] = b;
  }
  const on = (type, fn) => box.addEventListener(type, fn);
  on('pointerdown', down); on('pointermove', move); on('pointerup', up); on('pointercancel', up); on('lostpointercapture', up);
  // touch-action covers most browsers; iOS also needs these stopped to not zoom, select or call out.
  const stop = e => { if (e.cancelable !== false) e.preventDefault(); };
  for (const type of ['touchend', 'contextmenu', 'selectstart', 'dragstart']) box.addEventListener(type, stop, { passive: false });
  for (const type of ['touchstart', 'touchmove', 'gesturestart']) box.addEventListener(type, e => { if (!mayPinch()) stop(e); }, { passive: false });
  for (const type of ['blur', 'pagehide']) root.addEventListener(type, letGo);
  root.addEventListener('orientationchange', () => { letGo(); stale = true; });
  // phone.js also sends 'resize' to redraw the canvas in the same place: that lets go of nothing.
  let was = root.innerWidth + 'x' + root.innerHeight;
  root.addEventListener('resize', () => { const at = root.innerWidth + 'x' + root.innerHeight; if (at !== was) letGo(); was = at; stale = true; });
  doc.addEventListener('visibilitychange', () => { if (doc.hidden) letGo(); });
  doc.body.appendChild(box);
}
// A page the player zoomed in a menu can always be pinched back during a run. Only the stick together
// with buttons is play then; any other two fingers are a pinch. (The first finger alone must pass
// too: a browser that saw it stopped does not zoom with the second.)
function mayPinch() {
  const vv = root.visualViewport;
  return !!vv && vv.scale > 1.01 && !(stick && fingers.size > 1 && Array.from(fingers.values()).every(f => f.stick || f.name));
}
function measure() {
  const cv = root.document.getElementById('game'), c = cv ? cv.getBoundingClientRect() : { left: 0, top: 0, width: root.innerWidth, height: root.innerHeight };
  const s = root.getComputedStyle(ui.safe), px = v => parseFloat(v) || 0;
  return {
    w: ui.box.clientWidth || root.innerWidth, h: ui.box.clientHeight || root.innerHeight,
    safe: { t: px(s.paddingTop), r: px(s.paddingRight), b: px(s.paddingBottom), l: px(s.paddingLeft) },
    canvas: { x: c.left, y: c.top, w: c.width, h: c.height }, size: settings.size, swapped: settings.sides === 'SWAPPED',
  };
}
let measured = '';
function arrange() {
  stale = false;
  const at = measure(), key = JSON.stringify(at);
  if (key === measured) return;
  measured = key;
  letGo();
  place = layout(at);
  for (const name in place.buttons) {
    const r = place.buttons[name], s = ui.buttons[name].el.style, letters = Math.max(5, LABELS[name].length);
    s.left = r.x + 'px'; s.top = r.y + 'px'; s.width = r.w + 'px'; s.height = r.h + 'px';
    s.fontSize = Math.floor((r.w - 10) / letters) + 'px';
  }
  ui.stick.style.width = ui.stick.style.height = place.rest.r * 2 + 'px';
  drawStick(0, 0);
  painted = '';
}
function drawStick(dx, dy) {
  if (!place) return;
  const r = place.rest.r, at = stick || place.rest;
  ui.stick.style.transform = `translate(${Math.round(at.x - r)}px, ${Math.round(at.y - r)}px)`;
  ui.stick.className = stick ? 'tc-stick tc-held' : 'tc-stick';
  ui.knob.style.transform = `translate(${Math.round(dx)}px, ${Math.round(dy)}px)`;
}

// ---------- fingers ----------
const active = name => !ui.buttons[name].el.hidden;
const pressed = name => Array.from(fingers.values()).some(f => f.name === name);
const inside = (r, x, y) => x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h;
// The button under a finger. A thumb may miss by a few pixels, and more once it is on a button.
function pick(x, y, was) {
  let best = null, least = Infinity;
  for (const name in place.buttons) {
    if (!active(name) || (name === 'menu' && was !== undefined)) continue;
    const r = place.buttons[name];
    const gap = Math.hypot(Math.max(r.x - x, 0, x - r.x - r.w), Math.max(r.y - y, 0, y - r.y - r.h));
    if (gap <= (name === was ? 20 : 9) && gap < least) { best = name; least = gap; }
  }
  return best;
}
function held() {
  const bits = {};
  if (stick && stick.dir >= 0) for (const k of DIRS[stick.dir]) bits[k] = 1;
  for (const f of fingers.values()) if (BITS[f.name]) bits[BITS[f.name]] = 1;
  return bits;
}
function send() {
  root.Input.touch.set(held());
  for (const name in ui.buttons) {
    const cls = 'tc-' + name + (pressed(name) ? ' tc-on' : '') + (ui.buttons[name].wait ? ' tc-wait' : '');
    if (ui.buttons[name].el.className !== cls) ui.buttons[name].el.className = cls;
  }
}
// A finger arrives on a button (or leaves for none).
function enter(f, name) {
  if (f.name === name) return;
  const again = name && pressed(name);
  f.name = name;
  if (name === 'dash') dash();
  else if (name === 'item') root.Input.touch.play(ITEM_STEPS);
  else if (again && BITS[name]) { // a second finger on the same button is a new press
    const bits = held(); delete bits[BITS[name]];
    root.Input.touch.set(bits);
  }
  send();
}
function dash() {
  const bits = held(), dir = bits.r ? 1 : bits.l ? -1 : (view.player && view.player.fc) || 1;
  root.Input.touch.play(dashSteps(dir, view.online !== false));
}
function steer(x, y) {
  const r = place.rest.r;
  let dx = x - stick.x, dy = y - stick.y;
  const far = Math.hypot(dx, dy);
  if (far > r) { // the base follows a thumb that goes past its rim
    stick.x += dx * (1 - r / far); stick.y += dy * (1 - r / far);
    dx = x - stick.x; dy = y - stick.y;
  }
  const was = stick.dir;
  stick.dir = stickDir(dx, dy, r, was);
  const size = Math.hypot(dx, dy), knob = r * 0.56, k = size > knob ? knob / size : 1;
  drawStick(dx * k, dy * k);
  if (stick.dir === was) return;
  push(was);
  send();
}
// Two flicks of the stick to one side are a dash, also when they are slower than the sim's own window.
function push(was) {
  if (stick.dir < 0) { flicks.clean = true; return; }
  const side = DIRS[stick.dir][0], before = was < 0 ? '' : DIRS[was][0];
  if ((side === 'l' || side === 'r') && side !== before) {
    const t = now(), twice = flicks.clean && t - flicks[side] < FLICK_MS;
    flicks[side] = twice ? -1e9 : t;
    if (twice) dash();
  }
  flicks.clean = false;
}
function down(e) {
  if (!shown || !place || e.pointerType === 'mouse') return;
  e.preventDefault();
  drop(e.pointerId);
  const x = e.clientX, y = e.clientY, name = pick(x, y), f = { name: null };
  if (name === 'menu') { f.menu = true; f.name = 'menu'; fingers.set(e.pointerId, f); send(); return; }
  fingers.set(e.pointerId, f);
  if (name) enter(f, name);
  else if (!stick && view.player && inside(place.zone, x, y)) {
    f.stick = true;
    stick = { id: e.pointerId, x, y, dir: -1 };
    flicks.clean = true;
    drawStick(0, 0);
  }
}
function move(e) {
  const f = fingers.get(e.pointerId);
  if (!f) return;
  e.preventDefault();
  if (f.stick) steer(e.clientX, e.clientY);
  else if (!f.menu) enter(f, pick(e.clientX, e.clientY, f.name));
}
function up(e) {
  const f = fingers.get(e.pointerId);
  if (!f) return;
  drop(e.pointerId);
  if (f.menu && e.type === 'pointerup' && inside(place.buttons.menu, e.clientX, e.clientY)) openMenu();
}
function drop(id) {
  if (!fingers.delete(id)) return;
  if (stick && stick.id === id) { stick = null; drawStick(0, 0); }
  send();
}
function openMenu() { letGo(); if (view.menu) view.menu(); }
// Every finger is let go, and has to be lifted before it counts again.
function letGo() {
  fingers.clear(); stick = null;
  flicks.l = flicks.r = -1e9; flicks.clean = true;
  if (root.Input) root.Input.touch.clear();
  if (ui) { drawStick(0, 0); send(); }
}
function tap(name) {
  if (!shown || !active(name)) return;
  if (name === 'menu') { openMenu(); return; }
  const f = {};
  fingers.set('tap', f); enter(f, name); drop('tap');
}

// ---------- once per drawn frame ----------
const COOLDOWN = {};
function cooldownOf(cl) {
  if (!(cl in COOLDOWN)) { const c = root.Sim && root.Sim.CLASSES.find(x => x.id === cl); COOLDOWN[cl] = (c && c.cooldown) || 0; }
  return COOLDOWN[cl];
}
function paint() {
  const p = view.player, ufo = !!p && p.st === 'ufo', items = (p && p.pw) || [], ability = (!ufo && view.ability) || '';
  const full = p ? cooldownOf(p.cl) : 0, wait = ability && p.ac > 0 ? p.ac : 0;
  const ready = wait ? (full ? Math.round(clamp(1 - wait / full, 0, 1) * 20) * 5 : 0) : 100;
  const key = [!!p, ufo, items.join(''), ability, Math.ceil(wait / 60), ready].join();
  if (key === painted) return;
  painted = key;
  const b = ui.buttons, word = (n, s, name) => { b[n].word.textContent = s; b[n].el.setAttribute('aria-label', name || NAMES[n]); };
  word('attack', !p ? 'JOIN' : ufo ? 'LASER' : LABELS.attack, !p ? 'Join the fight' : ufo ? 'Laser' : '');
  word('jump', ufo ? 'BOMB' : LABELS.jump, ufo ? 'Drop a bomb' : '');
  ui.stick.hidden = !p;
  b.jump.el.hidden = !p;
  b.block.el.hidden = b.dash.el.hidden = !p || ufo;
  b.power.el.hidden = !ability; // the Fighter's Power only uses a saved power-up: that is ITEM
  b.item.el.hidden = !items.length || ufo;
  if (ability) {
    word('power', ability, 'Power: ' + ability + (wait ? '. Ready in ' + Math.ceil(wait / 60) + ' seconds' : '. Ready'));
    b.power.note.textContent = wait ? Math.ceil(wait / 60) + 'S' : 'READY';
    b.power.note.style.fontSize = '.8em';
    b.power.fill.style.height = ready + '%';
  }
  b.power.wait = !!wait;
  if (items.length) {
    word('item', LABELS.item, NAMES.item + '. ' + items.length + ' left');
    b.item.note.textContent = 'x' + items.length;
    while (b.item.pips.firstChild) b.item.pips.removeChild(b.item.pips.firstChild);
    for (const kind of items) { const pip = root.document.createElement('i'); pip.style.background = POWER_COLORS[kind] || '#fff'; b.item.pips.appendChild(pip); }
  }
  // A finger on a button that is gone now holds nothing.
  for (const f of fingers.values()) if (f.name && !active(f.name)) f.name = null;
  if (!p && stick) drop(stick.id);
  send();
}
// view, once per drawn frame from main.js:
//   on      the controls are wanted (touch in use, a run on screen, no menu or panel over it)
//   player  the snapshot row of the Sproto k1 plays, or null while k1 has no seat
//   ability the Power label for that class ('ORB', 'MEND', 'SHOT', or '' for the Fighter)
//   menu    opens the pause menu
//   online  false in a run this browser steps itself: a dash then takes 4 sim steps instead of 9
function sync(next) {
  view = next || { on: false };
  if (!view.on) {
    if (shown) { shown = false; letGo(); ui.box.hidden = true; }
    return;
  }
  if (!ui) build();
  if (!shown) { shown = true; ui.box.hidden = false; stale = true; painted = ''; }
  // The canvas may move without a resize event, so look again twice a second.
  if (stale || ++checks % 30 === 0) arrange();
  const cls = place.below ? 'tc-below' : '';
  if (ui.box.className !== cls) ui.box.className = cls;
  paint();
}
root.TouchControls = { sync, settingsItems, choose, layout, stickDir, dashSteps, STORE_KEY };
if (typeof module !== 'undefined' && module.exports) module.exports = root.TouchControls;
})(typeof window !== 'undefined' ? window : globalThis);
