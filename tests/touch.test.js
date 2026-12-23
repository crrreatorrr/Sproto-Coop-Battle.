// On-screen battle controls (public/js/touch.js) and the touch source in public/js/input.js, without
// a browser: a tiny stand-in page, the real Input, the real Sim and the real hub client.
'use strict';

const assert = require('assert');
const path = require('path');
const js = file => path.join(__dirname, '..', 'public', 'js', file + '.js');

// ---- a page with just what touch.js uses ----
let clock = 0;
const heard = {};
const listen = into => (type, fn) => { (into[type] = into[type] || []).push(fn); };
const fire = (type, e) => (heard[type] || []).forEach(fn => fn(e || {}));
class El {
  constructor(tag) { this.tagName = tag.toUpperCase(); this.children = []; this.style = {}; this.attrs = {}; this.heard = {}; this.className = ''; this.hidden = false; this.textContent = ''; this.addEventListener = listen(this.heard); }
  get firstChild() { return this.children[0]; }
  appendChild(el) { this.children.push(el); return el; }
  removeChild(el) { this.children.splice(this.children.indexOf(el), 1); return el; }
  setAttribute(k, v) { this.attrs[k] = v; }
  getAttribute(k) { return this.attrs[k]; }
  fire(type, e) { (this.heard[type] || []).forEach(fn => fn(e)); }
}
const page = { w: 844, h: 390, safe: [0, 47, 21, 47], store: new Map(), blocked: false };
const picture = () => { const k = Math.min(page.w / 640, page.h / 360), w = 640 * k, h = 360 * k; return { left: (page.w - w) / 2, top: page.h > page.w ? 0 : (page.h - h) / 2, width: w, height: h }; };
const canvas = { getBoundingClientRect: picture };
const body = new El('body'), docHeard = {};
const doc = { hidden: false, body, createElement: tag => new El(tag), getElementById: id => (id === 'game' ? canvas : null), addEventListener: listen(docHeard) };
const define = (name, value) => Object.defineProperty(globalThis, name, { value, configurable: true, writable: true });
define('document', doc);
define('addEventListener', listen(heard));
define('performance', { now: () => clock });
define('navigator', { getGamepads: () => [], maxTouchPoints: 0 });
define('getComputedStyle', () => ({ paddingTop: page.safe[0] + 'px', paddingRight: page.safe[1] + 'px', paddingBottom: page.safe[2] + 'px', paddingLeft: page.safe[3] + 'px' }));
define('localStorage', {
  getItem: k => { if (page.blocked) throw new Error('blocked'); return page.store.has(k) ? page.store.get(k) : null; },
  setItem: (k, v) => { if (page.blocked) throw new Error('blocked'); page.store.set(k, v); },
});
Object.defineProperty(globalThis, 'innerWidth', { get: () => page.w, configurable: true });
Object.defineProperty(globalThis, 'innerHeight', { get: () => page.h, configurable: true });

globalThis.PadMap = require(js('gamepad'));
const { Sim } = require('./browser-hub-online.cjs').loadGame();
const I = require(js('input'));
const freshTouch = () => { delete require.cache[js('touch')]; return require(js('touch')); };
let T = freshTouch();

const bitsOf = o => 'lrudajsp'.split('').filter(k => o[k]).join('');
const read = () => bitsOf(I.read('k1'));
const down = code => I.keyDown({ code, repeat: false, target: null });
const up = code => I.keyUp({ code });
const frame = (ms = 16.7) => { clock += ms; I.poll(clock); const p = I.pressed('k1', 'game'); I.pressed('k2', 'game'); I.endFrame(); return p; };

// ---- Input.touch: the same promises as a key ----
{
  I.read('k1');
  I.touch.set({ r: 1, a: 1 });
  assert.strictEqual(read(), 'ra');
  assert.strictEqual(I.pack(I.read('k1')), 2 | 16, 'the same bits as a keyboard');
  assert.strictEqual(I.pack(I.read('k2')), 0, 'only the WASD side');
  I.touch.set({ r: 1 }); assert.strictEqual(read(), 'r');
  I.touch.set({ r: 1, a: 1 }); I.touch.set({ r: 1 });
  assert.deepStrictEqual([read(), read()], ['ra', 'r'], 'a tap shorter than a step is reported once');
  I.touch.set({ r: 1, a: 1 }); assert.strictEqual(read(), 'ra');
  I.touch.set({ r: 1 }); I.touch.set({ r: 1, a: 1 });
  assert.deepStrictEqual([read(), read(), read()], ['r', 'ra', 'ra'], 'released and pressed again between reads: a new edge');
  I.touch.set({}); assert.strictEqual(read(), '');

  // One edge per press for the drop-in check, and none for a menu or a yes / no box.
  frame(); I.read('k1');
  I.touch.set({ a: 1 });
  let p = frame();
  assert.strictEqual(p.a, 1, 'an edge that claims a seat');
  assert.strictEqual(p.ok, 0, 'but it answers no question');
  assert.strictEqual(frame().a, 0, 'held: one edge');
  I.touch.set({}); I.touch.set({ a: 1, j: 1 }); I.touch.set({});
  p = frame(); assert.deepStrictEqual([p.a, p.j, p.back], [1, 1, 0], 'a tap between two frames');
  I.touch.set({ a: 1 }); assert.strictEqual(I.pressed('k1').a, 0, 'menus do not hear the touch controls'); I.endFrame();
  assert.strictEqual(I.pressed('k1', 'game').a, 0, 'and it is not kept for later');
  I.touch.set({}); I.endFrame();

  // latch: the press that took a seat does not also swing, however long the finger stays.
  I.read('k1'); I.touch.set({ a: 1 }); I.latch('k1');
  assert.strictEqual(read(), '');
  I.touch.set({ a: 1, r: 1 }); assert.strictEqual(read(), 'r', 'still the same press');
  I.touch.set({ r: 1 }); I.touch.set({ r: 1, a: 1 }); assert.strictEqual(read(), 'ra', 'lifted and pressed: counts');
  // blur, muting and clear.
  fire('blur'); assert.strictEqual(read(), '', 'blur'); I.touch.set({ r: 1 }); assert.strictEqual(read(), '', 'until it is lifted');
  I.touch.set({}); I.touch.set({ r: 1 }); assert.strictEqual(read(), 'r');
  I.touch.set({ r: 1, j: 1 }); I.setMuted('k1', true); assert.strictEqual(read(), ''); I.touch.set({}); I.setMuted('k1', false); assert.strictEqual(read(), '');
  I.touch.set({ j: 1 }); I.touch.clear(); assert.strictEqual(read(), '', 'clear drops a press that waits');
  // Menus read nothing, so a press there never reaches the run that starts next.
  for (let i = 0; i < 20; i++) frame();
  I.touch.set({ j: 1 }); I.touch.set({}); frame(); assert.strictEqual(read(), '');

  // The keyboard side beside it, whatever its bindings.
  const C = I.Controls;
  C.apply(C.bindKey(C.defaults(), 'k1', 'a', 'KeyE').cfg);
  I.touch.set({ a: 1 }); assert.strictEqual(read(), 'a'); down('KeyD'); assert.strictEqual(read(), 'ra'); I.touch.set({});
  assert.strictEqual(read(), 'r'); up('KeyD'); assert.strictEqual(read(), '');
  assert.ok(!/Touch/.test(JSON.stringify([C.get(), I.LAYOUTS, I.GAME_LAYOUTS, C.defaults()])), 'not in any list of bindings');
  C.apply(C.defaults());
  console.log('touch source ok');
}

// ---- the stick: eight directions, a dead zone, no flicker at the borders ----
{
  const r = 50, at = (deg, was, len = 40) => T.stickDir(Math.cos(deg * Math.PI / 180) * len, Math.sin(deg * Math.PI / 180) * len, r, was);
  for (let i = 0; i < 8; i++) assert.strictEqual(at(i * 45, -1), i);
  assert.strictEqual(at(0, -1, 14), -1, 'dead zone'); assert.strictEqual(at(0, 0, 14), 0, 'a held direction lasts a little further in');
  assert.strictEqual(at(0, 0, 8), -1);
  assert.strictEqual(at(26, 0), 0); assert.strictEqual(at(26, 1), 1, 'past the border the last direction stays'); assert.strictEqual(at(35, 0), 1);
  assert.strictEqual(at(-26, 0), 0); assert.strictEqual(at(-35, 0), 7); assert.strictEqual(at(184, 4), 4); assert.strictEqual(at(-176, 4), 4);
  assert.strictEqual(at(180, 0), 4, 'straight across');
  let changes = 0, dir = at(20, -1);
  for (let i = 0; i < 100; i++) { const next = at(22.5 + (i % 2 ? 5 : -5), dir); if (next !== dir) changes++; dir = next; }
  assert.strictEqual(changes, 0, 'a shaking thumb on a border');
}

// ---- layout: inside the safe area, nothing overlaps, the boss bar and the panels stay free ----
{
  const cross = (p, q) => p.x < q.x + q.w - 0.01 && q.x < p.x + p.w - 0.01 && p.y < q.y + q.h - 0.01 && q.y < p.y + p.h - 0.01;
  let n = 0;
  const notch = { portrait: { t: 47, r: 0, b: 34, l: 0 }, landscape: { t: 0, r: 47, b: 21, l: 47 } }, none = { t: 0, r: 0, b: 0, l: 0 };
  for (const [w, h] of [[667, 375], [844, 390], [568, 320], [932, 430], [390, 844], [375, 667], [320, 568], [360, 740], [1024, 768], [768, 1024]]) {
    const tall = h > w, k = Math.min(w / 640, h / 360);
    for (const safe of [none, notch[tall ? 'portrait' : 'landscape']]) for (const y of tall ? (h < 2 * w ? [safe.t] : [safe.t, (h - 360 * k) / 2]) : [(h - 360 * k) / 2]) {
      for (const size of ['SMALL', 'MEDIUM', 'LARGE']) for (const swapped of [false, true]) {
        const L = T.layout({ w, h, safe, canvas: { x: (w - 640 * k) / 2, y, w: 640 * k, h: 360 * k }, size, swapped });
        const label = [w, h, safe.t, Math.round(y), size, swapped].join(' '), names = Object.keys(L.buttons); n++;
        assert.deepStrictEqual(names.sort(), ['attack', 'block', 'dash', 'item', 'jump', 'menu', 'power']);
        const panels = { x: (w - 640 * k) / 2, y, w: 640 * k, h: 40 * k };
        for (const a of names) {
          const r = L.buttons[a];
          assert.ok(r.w >= 52 && r.h >= 52, label + ' ' + a + ' is big enough');
          assert.ok(r.x >= safe.l && r.y >= safe.t && r.x + r.w <= w - safe.r && r.y + r.h <= h - safe.b, label + ' ' + a + ' is in the safe area');
          assert.ok(!cross(r, L.bar), label + ' ' + a + ' leaves the boss bar free');
          assert.ok(!cross(r, panels), label + ' ' + a + ' leaves the player panels free');
          for (const b of names) if (a < b) assert.ok(!cross(r, L.buttons[b]), label + ' ' + a + ' / ' + b);
          if (a !== 'menu') assert.ok(!cross(r, L.zone), label + ' ' + a + ' is outside the stick zone');
          if (L.below) assert.ok(r.y >= y + 360 * k, label + ' ' + a + ' is under the picture');
        }
        assert.ok(L.buttons.attack.w >= 72 && names.every(a => a === 'attack' || L.buttons[a].w < L.buttons.attack.w), 'ATTACK is the largest');
        assert.ok(L.zone.w >= 2 * L.rest.r, label + ' room for the stick');
        assert.ok(!cross({ x: L.rest.x - L.rest.r, y: L.rest.y - L.rest.r, w: 2 * L.rest.r, h: 2 * L.rest.r }, L.bar), label + ' the resting stick leaves the boss bar free');
        if (tall && y === safe.t) assert.ok(L.below, label + ' uses the empty space');
      }
    }
  }
  console.log('layout ok: ' + n + ' cases');
}

// ---- fingers on the page ----
let player = null, menus = 0;
const view = extra => Object.assign({ on: true, player, ability: '', menu: () => { menus++; } }, extra);
const row = extra => Object.assign({ s: 0, st: 'idle', z: 0, fc: 1, cl: 'fighter', ac: 0, pw: [], hp: 100 }, extra);
let overlay = null;
const button = name => overlay.children.find(el => el.className.split(' ')[0] === 'tc-' + name);
const words = el => el.textContent + el.children.map(words).join(' ');
const centre = name => { const s = button(name).style, n = v => parseFloat(v); return [n(s.left) + n(s.width) / 2, n(s.top) + n(s.height) / 2]; };
const point = (type, id, xy) => overlay.fire(type, { type, pointerId: id, pointerType: 'touch', clientX: xy[0], clientY: xy[1], preventDefault() {} });
const press = (id, at) => point('pointerdown', id, typeof at === 'string' ? centre(at) : at);
const slide = (id, at) => point('pointermove', id, typeof at === 'string' ? centre(at) : at);
const lift = (id, at) => point('pointerup', id, typeof at === 'string' ? centre(at) : at || [0, 0]);
const begin = (p, extra) => { player = p; T.sync({ on: false }); T.sync(view(extra)); overlay = body.children[body.children.length - 1]; I.touch.clear(); frame(); I.read('k1'); };
const STICK = [150, 250];
{
  begin(row());
  assert.strictEqual(overlay.hidden, false);
  // The browser may say 'resize' right after a run starts, with nothing resized.
  press(1, 'attack'); read(); fire('resize'); T.sync(view()); assert.strictEqual(read(), 'a', 'the first resize event of the page lets go of nothing'); lift(1); read();
  press(1, STICK); assert.strictEqual(read(), '', 'the stick starts where the thumb lands');
  slide(1, [190, 250]); press(2, 'attack'); press(3, 'jump');
  assert.strictEqual(read(), 'raj', 'three fingers at once');
  slide(1, [150, 290]); assert.strictEqual(read(), 'daj', 'Down + Attack');
  lift(3); slide(1, [150, 205]); assert.strictEqual(read(), 'ua', 'Up + Attack');
  slide(1, [400, 250]); assert.strictEqual(read(), 'ra'); slide(1, [352, 250]);
  assert.strictEqual(read(), 'a', 'the base followed the thumb, so 48 px back is centred');
  slide(1, [330, 250]); assert.strictEqual(read(), 'la');
  lift(1); assert.strictEqual(read(), 'a'); lift(2); assert.strictEqual(read(), '');

  // Sliding from button to button moves the press.
  press(1, 'jump'); assert.strictEqual(read(), 'j'); slide(1, 'attack'); assert.strictEqual(read(), 'a');
  slide(1, 'block'); assert.strictEqual(read(), 's'); slide(1, [420, 120]); assert.strictEqual(read(), ''); slide(1, 'attack'); assert.strictEqual(read(), 'a');
  // A second finger on the same button is a new press.
  press(2, 'attack'); assert.deepStrictEqual([read(), read()], ['', 'a']); lift(1); assert.strictEqual(read(), 'a'); lift(2); assert.strictEqual(read(), '');
  // A tap between two reads.
  press(1, 'block'); lift(1); assert.deepStrictEqual([read(), read()], ['s', '']);

  // Everything that must let go, and a finger that was down stays silent until it is lifted.
  const ends = {
    cancel: () => { point('pointercancel', 1, [0, 0]); point('pointercancel', 2, [0, 0]); },
    capture: () => { point('lostpointercapture', 1, [0, 0]); point('lostpointercapture', 2, [0, 0]); },
    blur: () => fire('blur'), pagehide: () => fire('pagehide'), resize: () => { page.w = 667; page.h = 375; fire('resize'); T.sync(view()); }, turn: () => fire('orientationchange'),
    hidden: () => { doc.hidden = true; docHeard.visibilitychange.forEach(fn => fn()); doc.hidden = false; },
    'menu opens': () => { T.sync(view({ on: false })); assert.strictEqual(overlay.hidden, true); T.sync(view()); },
    'seat lost': () => { T.sync(view({ player: null })); point('pointerup', 2, [0, 0]); T.sync(view()); },
    'size changed': () => { T.choose('TOUCH BUTTONS: MEDIUM', 1); T.sync(view()); T.choose('TOUCH BUTTONS: LARGE', -1); T.sync(view()); },
  };
  for (const how in ends) {
    frame(1000); I.read('k1'); // long after the last one, or two pushes to the right would be a dash
    press(1, STICK); slide(1, [190, 250]); press(2, 'attack'); assert.strictEqual(read(), 'ra', how);
    ends[how](); frame();
    assert.strictEqual(read(), '', how + ' lets go');
    slide(1, [110, 250]); slide(2, 'jump'); assert.strictEqual(read(), '', how + ': the same fingers count for nothing');
    lift(1); lift(2);
    press(3, 'jump'); assert.strictEqual(read(), 'j', how + ': a new one does'); lift(3); read();
  }

  press(1, 'attack'); read(); fire('resize'); T.sync(view()); assert.strictEqual(read(), 'a', 'a canvas redrawn in place lets go of nothing'); lift(1); read();
  page.w = 844; page.h = 390; fire('resize'); T.sync(view());

  // The MENU button works on release, inside it, and never by sliding on to it.
  press(1, 'menu'); assert.strictEqual(menus, 0); lift(1, [300, 200]); assert.strictEqual(menus, 0, 'slid off: no menu');
  press(1, 'attack'); slide(1, 'menu'); lift(1, 'menu'); assert.strictEqual(menus, 0);
  read(); press(2, 'jump'); press(1, 'menu'); lift(1, 'menu'); assert.strictEqual(menus, 1); assert.strictEqual(read(), '', 'the menu lets everything go'); lift(2);
  // A screen reader's click, and none for the click a browser makes up after a touch.
  button('attack').fire('click', { detail: 0 }); assert.deepStrictEqual([read(), read()], ['a', '']);
  button('attack').fire('click', { detail: 1 }); assert.strictEqual(read(), '');
  button('menu').fire('click', { detail: 0 }); assert.strictEqual(menus, 2);
  let stopped = 0;
  for (const type of ['touchstart', 'touchmove', 'contextmenu', 'selectstart']) overlay.fire(type, { preventDefault() { stopped++; } });
  assert.strictEqual(stopped, 4, 'no zoom, scroll, selection or callout');
  // A page that was zoomed in a menu can be pinched back, and the stick with a button is still play.
  const stops = () => { stopped = 0; for (const type of ['touchstart', 'touchmove', 'gesturestart']) overlay.fire(type, { preventDefault() { stopped++; } }); return stopped; };
  define('visualViewport', { scale: 1.5 });
  press(1, STICK); assert.strictEqual(stops(), 0, 'one finger may become a pinch'); press(2, [300, 250]); assert.strictEqual(stops(), 0, 'stick and nothing'); lift(2);
  press(2, 'attack'); assert.strictEqual(stops(), 3, 'stick and ATTACK'); lift(1); press(1, 'jump'); assert.strictEqual(stops(), 0, 'two buttons'); lift(1); lift(2);
  define('visualViewport', { scale: 1 }); press(1, STICK); press(2, [300, 250]); assert.strictEqual(stops(), 3, 'never on a page that is not zoomed'); lift(1); lift(2); read();
  // The mouse is not a finger.
  overlay.fire('pointerdown', { type: 'pointerdown', pointerId: 9, pointerType: 'mouse', clientX: centre('attack')[0], clientY: centre('attack')[1], preventDefault() {} });
  assert.strictEqual(read(), '');
  for (const name of ['attack', 'jump', 'block', 'dash', 'menu']) assert.ok(button(name).attrs['aria-label'].length > 3);
  console.log('fingers ok');
}

// ---- what the buttons say ----
{
  begin(null);
  assert.ok(/JOIN/.test(words(button('attack')))); assert.ok(button('jump').hidden && button('dash').hidden && !button('menu').hidden);
  press(1, STICK); slide(1, [190, 250]); assert.strictEqual(read(), '', 'no stick without a seat'); lift(1);
  press(1, 'attack'); assert.strictEqual(frame().a, 1, 'ATTACK claims a seat'); I.latch('k1'); T.sync(view({ player: row() }));
  assert.ok(/ATTACK/.test(words(button('attack')))); assert.strictEqual(read(), '', 'the join press does not swing'); lift(1); press(1, 'attack'); assert.strictEqual(read(), 'a'); lift(1);
  begin(row()); assert.ok(button('power').hidden, 'the Fighter has no ability'); assert.ok(button('item').hidden, 'nothing saved');
  T.sync(view({ player: row({ cl: 'mage', ac: 125, pw: [1, 2] }), ability: 'ORB' }));
  assert.ok(/ORB/.test(words(button('power'))) && /3S/.test(words(button('power')))); assert.ok(/x2/.test(words(button('item'))));
  T.sync(view({ player: row({ cl: 'mage', pw: [2] }), ability: 'ORB' })); assert.ok(/READY/.test(words(button('power')))); assert.ok(/x1/.test(words(button('item'))));
  T.sync(view({ player: row({ st: 'ufo', cl: 'mage' }), ability: 'ORB' })); assert.ok(/LASER/.test(words(button('attack'))) && /BOMB/.test(words(button('jump'))) && button('block').hidden && button('power').hidden);
}

// ---- settings ----
{
  define('navigator', { getGamepads: () => [], maxTouchPoints: 0 });
  down('KeyF'); up('KeyF'); frame(); assert.deepStrictEqual(T.settingsItems(), [], 'no rows without touch');
  define('navigator', { getGamepads: () => [], maxTouchPoints: 5 });
  assert.deepStrictEqual(T.settingsItems(), ['TOUCH BUTTONS: MEDIUM', 'TOUCH SIDES: NORMAL']);
  assert.strictEqual(T.choose('SOUND: ON', 1), false);
  assert.strictEqual(T.choose('TOUCH SIDES: NORMAL', 1), true); T.choose('TOUCH BUTTONS: MEDIUM', 1);
  assert.deepStrictEqual(T.settingsItems(), ['TOUCH BUTTONS: LARGE', 'TOUCH SIDES: SWAPPED']);
  T = freshTouch(); assert.deepStrictEqual(T.settingsItems(), ['TOUCH BUTTONS: LARGE', 'TOUCH SIDES: SWAPPED'], 'kept in this browser');
  begin(row()); assert.ok(centre('attack')[0] < page.w / 2 && centre('menu')[0] > page.w / 2, 'swapped: ATTACK on the left');
  press(1, [650, 250]); slide(1, [610, 250]); assert.strictEqual(read(), 'l', 'and the stick on the right'); lift(1);
  T.sync({ on: false });
  for (const junk of ['{', 'null', '[]', '{"size":"HUGE","sides":7}']) { page.store.set(T.STORE_KEY, junk); T = freshTouch(); assert.deepStrictEqual(T.settingsItems(), ['TOUCH BUTTONS: MEDIUM', 'TOUCH SIDES: NORMAL'], junk); }
  page.blocked = true; T = freshTouch(); assert.strictEqual(T.choose('TOUCH BUTTONS: MEDIUM', -1), true);
  assert.deepStrictEqual(T.settingsItems(), ['TOUCH BUTTONS: SMALL', 'TOUCH SIDES: NORMAL'], 'works with storage blocked');
  page.blocked = false; page.store.clear(); T = freshTouch();
  console.log('labels and settings ok');
}

// ---- the player panels and the boss bar on a phone, and untouched elsewhere ----
{
  const vm = require('vm'), fs = require('fs');
  const words = [], g = new Proxy({}, { get: (t, k) => (k in t ? t[k] : k === 'measureText' ? s => ({ width: s.length * 8 }) : () => {}), set: (t, k, v) => { t[k] = v; return true; } });
  let phone = false;
  const world = { Sim, MANIFEST: globalThis.MANIFEST, Phone: { compact: () => phone }, AssetLoader: { lru: () => new Map() },
    Render: { img: () => ({}), ready: () => false, text: (_g, s, x, y, size) => { if (s) words.push([String(s), size, x, y]); }, playableFrame: () => null, drawFighter() {}, drawBackground() {}, drawNativeHead: () => true } };
  world.window = world.globalThis = world;
  vm.runInNewContext(fs.readFileSync(js('render-fx'), 'utf8'), world);
  const state = Sim.create([0, 1, 2, 3].map(i => ({ ctrl: i ? 'cpu' : 'local', owner: 0, fid: i, weapon: 0, classId: ['mage', 'fighter', 'healer', 'ranged'][i], name: 'P' + i })), 0, { seed: 3 });
  Sim.step(state);
  const snap = Object.assign(Sim.snapshot(state), { god: 1, enemies: [], boss: { bi: 6, ph: 1, hp: 50, mh: 100, x: 400, y: 60, fc: 1, st: 'idle', t: 5 } });
  snap.players[1].st = 'down'; snap.players[1].dt = 599; snap.players[2].st = 'dead'; snap.players[3].st = 'ufo'; snap.players[3].ut = 700;
  const draw = () => { words.length = 0; world.RenderFx.drawWorld(g, snap, { local: [0] }); return words.filter(w => w[3] < 70 || w[3] > 330); };
  assert.deepStrictEqual(Array.from(new Set(draw().map(w => w[1]))).sort(), [6, 7, 8], 'the desktop panels keep their sizes');
  phone = true;
  const big = draw();
  for (const w of big) assert.ok(w[1] >= 9, 'readable on a phone: ' + w);
  for (const s of ['YOU', 'DOWN 10', 'DEAD', 'UFO 12', 'HIGH CITADEL', 'GOD MODE']) assert.ok(big.some(w => w[0] === s), s + ' in ' + big.map(w => w[0]));
  console.log('phone HUD ok');
}

// ---- the real sim: main.js's loop at a display rate, fingers between frames ----
// acts: [[ms, fn], ...]. Returns every state P1 went through, with the ms it began at.
function play(fps, acts, o = {}) {
  const state = Sim.create(['local', 'cpu', 'cpu', 'cpu'].map((ctrl, i) => ({ ctrl, owner: 0, fid: i, weapon: 0, classId: i ? 'fighter' : o.classId || 'fighter', name: 'P' + i })), 0, { seed: 3 });
  const me = state.players[0], seen = [];
  for (let i = 0; i < 200; i++) Sim.step(state);
  if (o.setup) o.setup(me);
  begin(Sim.snapshot(state).players[0], { online: o.online });
  const start = clock; let acc = 0, was = '';
  const queue = acts.slice();
  while (clock - start < (o.ms || 1200)) {
    // A finger moves at its own time, not at the frame's.
    while (queue.length && queue[0][0] <= clock - start) { const at = clock, [ms, fn] = queue.shift(); clock = start + ms; fn(me); clock = at; }
    frame(1000 / fps); acc += 1000 / fps;
    while (acc >= 1000 / 60) {
      acc -= 1000 / 60;
      me.in = o.relay ? o.relay.read() : I.read('k1');
      state.enemies.length = 0; me.hp = 100; me.hs = 0;
      Sim.step(state);
      if (me.st !== was) { was = me.st; seen.push([was, Math.round(clock - start), me.face]); }
    }
    if (o.relay) o.relay.frame(clock);
    T.sync(view({ player: Sim.snapshot(state).players[0], online: o.online }));
  }
  T.sync({ on: false });
  return { seen: seen.map(s => s[0]), at: st => (seen.find(s => s[0] === st) || [])[1], face: st => (seen.find(s => s[0] === st) || [])[2], me };
}
const count = (run, st) => run.seen.filter(s => s === st).length;
{
  for (const fps of [8, 18, 30, 60, 120, 144]) {
    for (const online of [false, undefined]) {
      const label = fps + ' Hz, online ' + online;
      let run = play(fps, [[100, () => press(1, 'dash')], [180, () => lift(1)]], { online });
      assert.strictEqual(count(run, 'dash'), 1, label + ': one dash'); assert.strictEqual(run.face('dash'), 1, 'the way the Sproto faces');
      run = play(fps, [[50, () => { press(1, STICK); slide(1, [110, 250]); }], [400, () => press(2, 'dash')], [480, () => lift(2)]], { online });
      assert.strictEqual(count(run, 'dash'), 1, label + ': with the stick held'); assert.strictEqual(run.face('dash'), -1, 'the way the stick points');
      assert.strictEqual(run.seen[run.seen.length - 1], 'walk', 'and it walks on');
      assert.ok(run.at('dash') - 400 <= (online === false ? 65 : 155) + 2000 / fps, label + ': after ' + (run.at('dash') - 400) + ' ms');
      // Dash, then Attack: the dash strike.
      run = play(fps, [[100, () => press(1, 'dash')], [260, () => press(2, 'attack')]], { online: false });
      assert.ok(run.seen.includes('dashatk'), label + ': dash strike ' + run.seen);
    }
    if (fps < 30) continue; // the rest is about a finger's own timing
    // Two flicks of the stick, quick ones and ones slower than the sim's own double tap.
    for (const gap of [150, 210, 280]) {
      const flick = t => [[t, () => { press(1, STICK); slide(1, [190, 250]); }], [t + 60, () => lift(1)]];
      const run = play(fps, [...flick(100), ...flick(100 + gap)], { online: false });
      assert.strictEqual(count(run, 'dash'), 1, fps + ' Hz: flicks ' + gap + ' ms apart ' + run.seen);
    }
    const slow = play(fps, [[100, () => { press(1, STICK); slide(1, [190, 250]); }], [250, () => lift(1)], [600, () => { press(1, STICK); slide(1, [190, 250]); }]], { online: false });
    assert.strictEqual(count(slow, 'dash'), 0, 'two steps are not a dash');
    const quick = (name, ms = 70) => [[100, () => press(1, name)], [100 + ms, () => lift(1)]];
    assert.ok(play(fps, quick('block')).seen.includes('special'), fps + ' Hz: a tap of BLOCK spins');
    let run = play(fps, quick('block', 500)); assert.ok(run.seen.includes('block') && !run.seen.includes('special'), 'a hold blocks');
    run = play(fps, [[50, () => { press(1, STICK); slide(1, [150, 290]); }], [100, () => press(2, 'jump')], [170, () => lift(2)], [330, () => press(3, 'attack')]]);
    assert.ok(run.seen.includes('slam'), fps + ' Hz: Down + Attack in the air slams ' + run.seen);
    run = play(fps, [[50, () => { press(1, STICK); slide(1, [150, 205]); }], [200, () => press(2, 'attack')]]);
    assert.ok(run.seen.includes('attack') && run.me.launch, fps + ' Hz: Up + Attack launches');
    run = play(fps, [[100, () => press(1, 'jump')], [220, () => press(2, 'attack')]]); assert.ok(run.seen.includes('jumpatk'));
    // ITEM uses one saved power-up per press, for a class with an ability too, and nothing without one.
    for (const classId of ['fighter', 'mage']) {
      const item = play(fps, [[100, () => press(1, 'item')], [500, () => lift(1)]], { classId, setup: me => { me.powers = [0, 1]; } });
      assert.strictEqual(item.me.powers.length, 1, fps + ' Hz ' + classId + ': one item used'); assert.ok(!item.seen.includes('cast'));
    }
  }
  console.log('moves in the real sim ok');
}

// ---- a relay guest: 60 Hz sends, the host keeps presses until a step reads them ----
{
  const Net = require(js('net'));
  for (const fps of [30, 60, 120]) for (const lag of [[20, 20], [5, 45], [60, 10]]) {
    const gate = I.sendGate(), host = Net.remoteInputs(), wire = [];
    let n = 0, last = 0;
    const relay = {
      read: () => { while (wire.length && wire[0][0] <= clock) host.set(1, wire.shift()[1], clock); return I.unpack(host.read(1, 'k1', clock)); },
      frame: now => {
        if (!gate.ready(now)) return;
        const inp = { k1: I.pack(I.read('k1')) };
        if (gate.due(JSON.stringify(inp), now)) { last = Math.max(last, now + lag[0] + (n++ * 7 % (lag[1] + 1))); wire.push([last, inp]); }
      },
    };
    const run = play(fps, [[50, () => { press(1, STICK); slide(1, [190, 250]); }], [400, () => press(2, 'dash')], [480, () => lift(2)]], { relay });
    assert.strictEqual(count(run, 'dash'), 1, 'relay ' + fps + ' Hz, lag ' + lag + ': ' + run.seen);
  }
  console.log('relay guest ok');
}

// ---- a server match: the hub client's own pump against the stand-in server, in virtual time ----
async function banked(o) {
  const { createAuthorityMatch, OP } = require('./browser-hub-online.cjs');
  const NetHub = require(js('net-hub'));
  const match = createAuthorityMatch({ id: 'm', privateRoom: true, seed: 5, features: true }), who = { userId: 'u', sessionId: 's', username: 'u' };
  let serial = 0, seed = 9, deliver = null;
  const jobs = [], last = { up: 0, down: 0 }, seen = [], from = clock;
  const at = (t, fn) => jobs.push({ t: from + t, n: serial++, fn });
  const random = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
  const travel = (way, fn) => { last[way] = Math.max(last[way], clock - from + Math.max(0, o.rtt / 2 + (random() * 2 - 1) * (o.jitter || 0))); at(last[way], fn); };
  const flush = events => events.forEach(ev => { const text = JSON.stringify(ev.body); travel('down', () => deliver({ op: ev.op, json: () => JSON.parse(text) })); });
  const ctl = NetHub.create({
    now: () => clock, readMask: dev => I.pack(I.read(dev)),
    transport: {
      rpc: async id => (id === 'coop.version' ? { enabled: true, protocol: NetHub.PROTOCOL, fingerprint: NetHub.FINGERPRINT, features: { inputBatch: true } } : { code: 'ABCDEFGHJKLM', matchId: 'm' }),
      joinMatch: async () => ({
        onMessage: fn => { deliver = fn; },
        send: (op, msg) => { const text = JSON.stringify(msg); travel('up', () => { if (op === OP.HELLO) match.hello(who, JSON.parse(text)); else if (op === OP.READY) match.ready(who); else match.queue(who, op, JSON.parse(text), text.length); flush(match.drain()); }); },
      }),
    },
  });
  ctl.claim('k1'); await ctl.createRoom(); at(300, () => ctl.ready());
  const step = Sim.step;
  Sim.step = state => {
    const me = state.players[0];
    for (const p of state.players) p.hp = 100;
    state.enemies.length = 0; me.hs = 0;
    const was = me.st, out = step(state);
    if (me.st !== was) seen.push(me.st);
    return out;
  };
  const loop = () => { flush(match.loop(clock)); if (clock - from < o.end) at(clock - from + 50, loop); };
  const pump = () => {
    I.pressed('k1', 'game'); I.endFrame(); I.poll(clock);
    ctl.pump(clock);
    T.sync(view({ player: row({ fc: 1 }) }));
    if (clock - from < o.end) at(clock - from + 1000 / o.hz, pump);
  };
  at(50 + o.phase, loop); at(1, pump);
  for (const [t, fn] of o.acts) at(t, fn);
  begin(row());
  try {
    while (jobs.length) { jobs.sort((a, b) => a.t - b.t || a.n - b.n); const job = jobs.shift(); clock = job.t; job.fn(); }
  } finally { Sim.step = step; }
  T.sync({ on: false });
  return seen;
}
(async () => {
  let missed = 0, runs = 0; const bad = [];
  for (const [rtt, jitter] of [[4, 0], [60, 5], [120, 10], [200, 0]]) for (const hz of [30, 60, 120]) for (const phase of [0, 17, 34]) for (const held of [false, true]) {
    const acts = held ? [[3000, () => { press(1, STICK); slide(1, [190, 250]); }]] : [];
    for (let i = 0; i < 12; i++) { const t = 4000 + i * 1007; acts.push([t, () => press(2, 'dash')], [t + 80, () => lift(2)]); }
    const seen = await banked({ rtt, jitter, hz, phase, acts, end: 16500 });
    const dashes = seen.filter(s => s === 'dash').length;
    runs += 12; missed += Math.abs(12 - dashes);
    if (dashes !== 12) bad.push(`rtt ${rtt}+-${jitter} ${hz} Hz phase ${phase} ${held ? 'held' : 'free'}: ${dashes}/12`);
  }
  if (process.env.SHOW) console.log(bad.join('\n'));
  assert.strictEqual(missed, 0, missed + ' of ' + runs + ' dashes were lost or doubled in a server match:\n' + bad.join('\n'));
  console.log('server match ok: ' + runs + ' dashes');
})().catch(err => { console.error(err); process.exit(1); });
