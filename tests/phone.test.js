// phone.js with a fake window: what AUTO picks, when it steps down, storage that fails, the room the
// canvas gets with safe areas, browser bars and a keyboard, and the wake lock.
'use strict';

const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const source = fs.readFileSync(path.join(__dirname, '..', 'public', 'js', 'phone.js'), 'utf8');
const KEY = 'sproto-coop-battle.graphics.v1', STEPS = 'sproto-coop-battle.graphics-steps.v1', LIVE = 'sproto-coop-battle.graphics-live.v1';
const settle = async () => { for (let i = 0; i < 10; i++) await Promise.resolve(); };

function target(extra) {
  const heard = {};
  return Object.assign({
    addEventListener(type, run) { (heard[type] = heard[type] || []).push(run); },
    fire(type, event) { for (const run of heard[type] || []) run(event || {}); },
  }, extra);
}
function storage(seed) {
  const map = new Map(Object.entries(seed || {}));
  return { getItem: k => (map.has(k) ? map.get(k) : null), setItem: (k, v) => map.set(k, String(v)), removeItem: k => map.delete(k), map };
}
function element(tag) {
  const style = { setProperty(name, value) { style[name] = value; } };
  return { tagName: tag, style, setAttribute() {}, remove() { this.gone = true; }, textContent: '' };
}

// A page on a phone (coarse pointer) unless told otherwise.
function open(o = {}) {
  const names = new Set(), children = [], timers = [];
  const doc = target({
    visibilityState: 'visible', activeElement: null, fullscreenElement: null,
    documentElement: element('HTML'), createElement: element,
    body: Object.assign(element('BODY'), {
      classList: { toggle: (name, yes) => (yes ? names.add(name) : names.delete(name)) },
      appendChild: el => children.push(el),
    }),
  });
  const pad = Object.assign({ top: 0, right: 0, bottom: 0, left: 0 }, o.insets);
  const clock = { t: 0 };
  const win = target({
    document: doc, navigator: o.nav || {}, innerWidth: 844, innerHeight: 390, devicePixelRatio: 3,
    screen: { width: 390, height: 844, orientation: o.orientation },
    visualViewport: o.vv === null ? undefined : target({ width: 844, height: 390, scale: 1 }),
    matchMedia: query => ({ matches: query === '(pointer: coarse)' && o.coarse !== false }),
    getComputedStyle: () => ({ paddingTop: pad.top + 'px', paddingRight: pad.right + 'px', paddingBottom: pad.bottom + 'px', paddingLeft: pad.left + 'px' }),
    localStorage: o.local || storage(), sessionStorage: o.session || storage(),
    Input: { kind: 'touch', lastKind() { return this.kind; } },
    performance: { now: () => clock.t },
    setTimeout: (run, ms) => { timers.push({ run, ms }); },
    Event: class { constructor(type) { this.type = type; } },
    dispatchEvent(event) { win.fire(event.type, event); },
  });
  if (o.blocked) for (const name of ['localStorage', 'sessionStorage']) Object.defineProperty(win, name, { get() { throw new Error('SecurityError'); } });
  Object.assign(win, o.win);
  let fits = 0;
  win.addEventListener('resize', () => { fits++; });
  vm.runInNewContext(source, { window: win });
  const phone = win.Phone;
  return {
    win, doc, phone, pad, names, children, timers, clock,
    get fits() { return fits; },
    flush() { for (const t of timers.splice(0)) t.run(); },
    size(w, h) { Object.assign(win, { innerWidth: w, innerHeight: h }); Object.assign(win.visualViewport, { width: w, height: h }); },
    // Drawn frames for a stretch of time, each `ms` long (or picked by a function), with `work` ms of script.
    play(seconds, ms, work = 4) {
      let spent = 0, i = 0;
      while (spent < seconds * 1000) {
        const dt = typeof ms === 'function' ? ms(i++) : ms;
        const at = (clock.t += dt - work);
        clock.t += work;
        phone.frame(at, dt);
        spent += dt;
      }
    },
  };
}
const LIVE_VIEW = { screen: 'game', playing: true, live: true };
const PAUSED = { screen: 'game', playing: true, live: false };
const MENU = { screen: 'title', playing: false, live: false };

function testAutoTable() {
  const pick = open().phone.autoLevel;
  const phone = more => pick({ handheld: true, saveData: false, ...more });
  assert.strictEqual(pick({ handheld: false, memory: 2, cores: 2, saveData: true, link: '2g' }), 'high', 'a desktop is never lowered');
  assert.strictEqual(phone({}), 'medium', 'an iPhone tells nothing');
  assert.strictEqual(phone({ cores: 2 }), 'medium', 'cores without memory mean nothing');
  assert.strictEqual(phone({ memory: 8, cores: 8, link: '4g' }), 'high');
  assert.strictEqual(phone({ memory: 8, cores: 8 }), 'high');
  assert.strictEqual(phone({ memory: 8, cores: 4, link: '4g' }), 'medium');
  assert.strictEqual(phone({ memory: 8, cores: 8, link: '3g' }), 'medium');
  assert.strictEqual(phone({ memory: 4, cores: 8, link: '4g' }), 'medium');
  assert.strictEqual(phone({ memory: 2, cores: 8, link: '4g' }), 'low');
  assert.strictEqual(phone({ memory: 8, cores: 8, link: '2g' }), 'low');
  assert.strictEqual(phone({ memory: 8, cores: 8, link: 'slow-2g' }), 'low');
  assert.strictEqual(phone({ memory: 8, cores: 8, link: '4g', saveData: true }), 'low');

  assert.strictEqual(open({ coarse: false }).phone.quality(), 'high');
  assert.strictEqual(open().phone.quality(), 'medium');
  assert.strictEqual(open({ nav: { deviceMemory: 2, hardwareConcurrency: 8 } }).phone.quality(), 'low');
  assert.strictEqual(open({ nav: { deviceMemory: 8, hardwareConcurrency: 8, connection: { effectiveType: '4g' } } }).phone.quality(), 'high');
  const pen = open({ coarse: false, nav: { maxTouchPoints: 5 } });
  assert.strictEqual(pen.phone.handheld, true, 'a phone whose pen makes the pointer fine is still a phone');
  const laptop = open({ coarse: false, nav: { maxTouchPoints: 10 }, win: { screen: { width: 1440, height: 900 } } });
  assert.strictEqual(laptop.phone.handheld, false, 'a laptop with a touch screen is a desktop');
}

function testSetting() {
  const local = storage(), a = open({ local });
  assert.deepStrictEqual(Array.from(a.phone.settingsItems()), ['GRAPHICS: AUTO (MEDIUM)']);
  assert.strictEqual(a.phone.choose('SOUND: ON', 1), false);
  const seen = [];
  for (let i = 0; i < 4; i++) { assert.strictEqual(a.phone.choose(a.phone.settingsItems()[0], 1), true); seen.push(a.phone.settingsItems()[0]); }
  assert.deepStrictEqual(seen, ['GRAPHICS: HIGH', 'GRAPHICS: MEDIUM', 'GRAPHICS: LOW', 'GRAPHICS: AUTO (MEDIUM)']);
  a.phone.choose('GRAPHICS: AUTO (MEDIUM)', -1);
  assert.strictEqual(a.phone.quality(), 'low', 'left goes the other way round');
  assert.strictEqual(local.getItem(KEY), 'low');
  const fits = a.fits;
  a.flush();
  assert.ok(a.fits > fits, 'the canvas is fitted again after the frame, not inside it');
  assert.strictEqual(a.phone.density(1), 1, 'LOW draws one canvas pixel per game pixel');
  assert.strictEqual(open({ local }).phone.quality(), 'low', 'kept for the next visit');
  assert.strictEqual(open().phone.density(1), 2);
  assert.strictEqual(open({ coarse: false, win: { devicePixelRatio: 1 } }).phone.density(1), 1);
  assert.strictEqual(open({ coarse: false, win: { devicePixelRatio: 1 } }).phone.density(1.5), 2);

  assert.strictEqual(open({ local: storage({ [KEY]: '{"broken' }) }).phone.quality(), 'medium', 'bad data means AUTO');
  assert.strictEqual(open({ session: storage({ [STEPS]: 'NaN' }) }).phone.quality(), 'medium');
  assert.strictEqual(open({ session: storage({ [STEPS]: '-5' }) }).phone.quality(), 'medium');
  const shut = open({ blocked: true });
  shut.phone.choose('GRAPHICS: AUTO (MEDIUM)', 1);
  assert.strictEqual(shut.phone.quality(), 'high', 'blocked storage: the choice lasts for the page');
  const full = storage(); full.setItem = () => { throw new Error('QuotaExceededError'); };
  const f = open({ local: full });
  f.phone.choose('GRAPHICS: AUTO (MEDIUM)', -1);
  assert.strictEqual(f.phone.quality(), 'low');
}

function testStepDown() {
  const strong = { deviceMemory: 8, hardwareConcurrency: 8 };
  const slow = i => [30, 45, 38, 52][i % 4];
  let p = open({ nav: strong });
  p.phone.sync(LIVE_VIEW);
  p.play(60, 1000 / 60);
  assert.strictEqual(p.phone.quality(), 'high', 'a smooth run changes nothing');
  p.play(5, slow);
  assert.strictEqual(p.phone.quality(), 'high', 'a slow moment is not a slow run');
  p.play(10, 1000 / 60);
  p.play(9, slow);
  assert.strictEqual(p.phone.quality(), 'medium');
  p.play(10, slow);
  assert.strictEqual(p.phone.quality(), 'medium', 'the next step waits for 20 s');
  p.play(16, slow);
  assert.strictEqual(p.phone.quality(), 'low');
  p.play(60, 1000 / 60);
  assert.strictEqual(p.phone.quality(), 'low', 'and it never goes back up');
  assert.strictEqual(p.phone.settingsItems()[0], 'GRAPHICS: AUTO (LOW)');
  assert.strictEqual(p.win.localStorage.getItem(KEY), null, 'the step is for this session only');
  assert.strictEqual(open({ nav: strong, session: p.win.sessionStorage }).phone.quality(), 'low');

  const same = (name, run, o = {}) => { const q = open({ nav: strong, ...o }), was = q.phone.quality(); run(q); assert.strictEqual(q.phone.quality(), was, name); };
  same('menus do not count', q => { q.phone.sync(MENU); q.play(60, slow); });
  same('a paused run does not count', q => { q.phone.sync(PAUSED); q.play(60, slow); });
  same('a chosen level stays', q => { q.phone.choose('GRAPHICS: AUTO', 1); q.phone.sync(LIVE_VIEW); q.play(60, slow); });
  same('a desktop stays', q => { q.phone.sync(LIVE_VIEW); q.play(60, slow); }, { coarse: false });
  same('gaps of a hidden tab do not count', q => { q.phone.sync(LIVE_VIEW); q.play(60, i => (i % 40 ? 1000 / 60 : 250)); });
  same('a hidden page does not count', q => { q.phone.sync(LIVE_VIEW); q.doc.visibilityState = 'hidden'; q.play(60, slow); });
  same('single long frames do not count', q => { q.phone.sync(LIVE_VIEW); q.play(60, i => (i % 5 ? 1000 / 60 : 120)); });
  same('frames that unpack art do not count', q => {
    q.win.AssetLoader = { shared: () => ({ debug: () => ({ decodeSlots: 1 }) }) };
    q.phone.sync(LIVE_VIEW); q.play(60, slow);
  });
  same('an even 30 with time to spare is low-power mode', q => { q.phone.sync(MENU); q.play(10, 1000 / 30); q.phone.sync(LIVE_VIEW); q.play(90, 1000 / 30); });

  p = open({ nav: strong });
  p.phone.sync(LIVE_VIEW); p.play(60, 250);
  assert.strictEqual(p.phone.quality(), 'low', 'four frames a second is slow, not a gap');
  // The same 30 on a display that ran at 60 before: one try, then it counts as a cap.
  p = open({ nav: strong });
  p.phone.sync(MENU); p.play(10, 1000 / 60);
  p.phone.sync(LIVE_VIEW); p.play(120, 1000 / 30);
  assert.strictEqual(p.phone.quality(), 'medium');
  // An even 30 that the script itself needs is slow.
  p = open({ nav: strong });
  p.phone.sync(LIVE_VIEW); p.play(120, 1000 / 30, 28);
  assert.strictEqual(p.phone.quality(), 'low');
}

function testLostTab() {
  const session = storage(), strong = { deviceMemory: 8, hardwareConcurrency: 8 };
  let p = open({ nav: strong, session });
  p.phone.sync(LIVE_VIEW);
  assert.strictEqual(session.getItem(LIVE), '1');
  assert.strictEqual(open({ nav: strong, session }).phone.quality(), 'medium', 'the browser dropped the tab in a run');
  for (const leave of [q => q.win.fire('pagehide'), q => q.phone.sync(PAUSED), q => { q.doc.visibilityState = 'hidden'; q.doc.fire('visibilitychange'); }]) {
    const own = storage();
    p = open({ nav: strong, session: own });
    p.phone.sync(LIVE_VIEW);
    leave(p);
    assert.strictEqual(open({ nav: strong, session: own }).phone.quality(), 'high', 'an ordinary reload is no crash');
  }
}

function testRoom() {
  const plain = o => ({ w: o.w, h: o.h });
  const desk = open({ coarse: false, insets: { top: 40 } });
  assert.deepStrictEqual(plain(desk.phone.room()), { w: 844, h: 390 });
  desk.win.innerWidth = 1281; desk.win.innerHeight = 719;
  assert.deepStrictEqual(plain(desk.phone.room()), { w: 1281, h: 719 }, 'a desktop uses the window as before');
  assert.deepStrictEqual(plain(open({ vv: null }).phone.room()), { w: 844, h: 390 });

  const p = open({ insets: { left: 47, right: 47, bottom: 21 } });
  assert.deepStrictEqual(plain(p.phone.room()), { w: 750, h: 369 }, 'inside the safe areas');
  // The browser's bars: the visual viewport is shorter than the window.
  Object.assign(p.pad, { left: 0, right: 0, top: 47, bottom: 34 });
  Object.assign(p.win, { innerWidth: 390, innerHeight: 844 });
  Object.assign(p.win.visualViewport, { width: 390, height: 700 });
  assert.deepStrictEqual(plain(p.phone.room()), { w: 390, h: 619 });
  assert.strictEqual(p.doc.documentElement.style['--page-h'], '700px');
  p.win.visualViewport.height = 650;
  assert.strictEqual(p.phone.room().h, 569, 'a bar that comes back takes its room');
  p.win.visualViewport.height = 700; p.phone.room();
  // Zoomed menus keep the picture's size, whatever the rounding.
  Object.assign(p.win.visualViewport, { width: 194.6, height: 350.4, scale: 2 });
  assert.deepStrictEqual(plain(p.phone.room()), { w: 390, h: 619 });
  Object.assign(p.win.visualViewport, { width: 390, height: 700, scale: 1 });

  // The keyboard takes height, not the picture's size.
  p.doc.activeElement = { tagName: 'INPUT' };
  p.win.visualViewport.height = 380;
  const fits = p.fits;
  p.win.visualViewport.fire('resize');
  assert.strictEqual(p.fits, fits, 'no refit for a keyboard');
  assert.deepStrictEqual(plain(p.phone.room()), { w: 390, h: 619 });
  assert.ok(p.names.has('portrait'), 'and it is still a portrait page');
  // Turned while typing, then closed.
  Object.assign(p.pad, { top: 0, bottom: 0 });
  Object.assign(p.win.visualViewport, { width: 844, height: 180 });
  assert.deepStrictEqual(plain(p.phone.room()), { w: 844, h: 180 });
  p.doc.activeElement = null;
  p.win.visualViewport.height = 390;
  p.win.visualViewport.fire('resize');
  assert.ok(p.fits > fits);
  assert.deepStrictEqual(plain(p.phone.room()), { w: 844, h: 390 });

  // iOS tells the new size late, and the keyboard closes after the field was left.
  let before = p.fits;
  p.doc.fire('focusout');
  p.flush();
  assert.ok(p.fits > before);
  before = p.fits;
  p.win.fire('orientationchange');
  assert.ok(p.timers.some(t => t.ms === 300));
  p.flush();
  assert.ok(p.fits > before);
  p.phone.setScale(1.0833);
  assert.strictEqual(p.doc.documentElement.style['--game-w'], '693px');
  assert.strictEqual(p.phone.compact(), true);
  p.phone.setScale(1366 / 640); // a large tablet
  assert.strictEqual(p.phone.compact(), true);
  p.phone.setScale(2.5);
  assert.strictEqual(p.phone.compact(), false);
}

function testPage() {
  const p = open();
  assert.deepStrictEqual([...p.names], ['phone'], 'set before the first fit');
  p.size(390, 844); p.phone.room();
  p.phone.sync(LIVE_VIEW);
  assert.deepStrictEqual([...p.names].sort(), ['live', 'phone', 'playing', 'portrait']);
  const pinch = () => { let stopped = false; p.doc.fire('gesturestart', { preventDefault() { stopped = true; } }); return stopped; };
  assert.strictEqual(pinch(), true, 'no pinch zoom in a live run');
  p.win.visualViewport.scale = 1.5;
  assert.strictEqual(pinch(), false, 'a zoomed page can be pinched back');
  p.win.visualViewport.scale = 1;
  p.phone.sync(PAUSED);
  assert.strictEqual(pinch(), false, 'menus may be zoomed');
  assert.ok(!p.names.has('live') && p.names.has('playing'));
  p.phone.sync(MENU);
  assert.deepStrictEqual([...p.names].sort(), ['phone', 'portrait']);
  const desk = open({ coarse: false });
  desk.win.Input.kind = 'keys';
  desk.phone.sync(LIVE_VIEW);
  assert.deepStrictEqual([...desk.names].sort(), ['live', 'playing']);

  // The hint to turn the phone: portrait, touch, a live run, once per session.
  const hint = q => q.children.filter(el => el.id === 'turn-hint');
  const h = open(); h.size(390, 844); h.phone.room();
  h.phone.sync(MENU); h.play(1, 16);
  assert.strictEqual(hint(h).length, 0);
  h.phone.sync(LIVE_VIEW); h.play(1, 16);
  assert.strictEqual(hint(h).length, 1);
  assert.ok(/pointer-events:none/.test(hint(h)[0].style.cssText));
  h.play(8, 16);
  assert.strictEqual(hint(h)[0].gone, true, 'it goes away by itself');
  h.phone.sync(PAUSED); h.phone.sync(LIVE_VIEW); h.play(1, 16);
  assert.strictEqual(hint(h).length, 1);
  const again = open({ session: h.win.sessionStorage }); again.size(390, 844); again.phone.room();
  again.phone.sync(LIVE_VIEW); again.play(1, 16);
  assert.strictEqual(hint(again).length, 0);
  const wide = open(); wide.phone.room(); wide.phone.sync(LIVE_VIEW); wide.play(1, 16);
  assert.strictEqual(hint(wide).length, 0);

  // Landscape is asked for only in a full screen that touch opened, and a refusal is silent.
  const asked = [], orientation = { lock: way => { asked.push(way); return Promise.reject(new Error('no')); } };
  const o = open({ orientation });
  o.doc.fire('fullscreenchange');
  assert.deepStrictEqual(asked, []);
  o.doc.fullscreenElement = {};
  o.win.Input.kind = 'pad'; o.doc.fire('fullscreenchange');
  assert.deepStrictEqual(asked, []);
  o.win.Input.kind = 'touch'; o.doc.fire('fullscreenchange');
  assert.deepStrictEqual(asked, ['landscape']);
  const ios = open(); ios.doc.fullscreenElement = {}; ios.doc.fire('fullscreenchange');

  // The art of the first fight is fetched once the cursor rests in the menus.
  const jobs = [], q = open({ win: { Render: { prepare: (stage, party) => jobs.push([stage, party.join()].join(':')) } } });
  q.phone.sync({ ...MENU, party: [1, 2], stage: 0 }); q.play(0.2, 16);
  q.phone.sync({ ...MENU, party: [1, 3], stage: 0 }); q.play(3, 16);
  assert.deepStrictEqual(jobs, ['0:1,3']);
}

async function testWakeLock() {
  const held = [];
  let answer = null;
  const nav = { wakeLock: { request() {
    const got = target({ released: false, release() { this.released = true; this.fire('release'); return Promise.resolve(); } });
    held.push(got);
    return answer ? answer(got) : Promise.resolve(got);
  } } };
  const p = open({ nav }), active = () => held.filter(l => !l.released).length;
  p.phone.sync(MENU); await settle();
  assert.strictEqual(held.length, 0);
  for (let i = 0; i < 20; i++) p.phone.sync(LIVE_VIEW);
  await settle();
  assert.strictEqual(held.length, 1, 'asked once, not once per frame');
  p.phone.sync(PAUSED); await settle();
  assert.strictEqual(active(), 0);
  p.phone.sync(LIVE_VIEW); await settle();
  // The browser takes the lock back on a hidden page.
  p.doc.visibilityState = 'hidden'; held[1].release(); p.doc.fire('visibilitychange'); await settle();
  assert.strictEqual(active(), 0);
  p.doc.visibilityState = 'visible'; p.doc.fire('visibilitychange'); await settle();
  assert.strictEqual(held.length, 3);
  assert.strictEqual(active(), 1, 'held again once the page is visible');
  // The run ends while the browser is still answering.
  p.phone.sync(MENU); await settle();
  let grant;
  answer = got => new Promise(resolve => { grant = () => resolve(got); });
  p.phone.sync(LIVE_VIEW); p.phone.sync(MENU); grant(); await settle();
  assert.strictEqual(active(), 0, 'a late lock is let go');
  // An online player who waits in a lobby or a queue would lose the seat when the phone locks itself.
  answer = null;
  const WAITING = { ...MENU, waiting: true };
  const before = held.length;
  for (let i = 0; i < 5; i++) p.phone.sync(WAITING);
  await settle();
  assert.deepStrictEqual([held.length - before, active()], [1, 1], 'held while waiting for others');
  p.phone.sync({ ...LIVE_VIEW, waiting: false }); await settle();
  p.phone.sync(WAITING); await settle();
  assert.deepStrictEqual([held.length - before, active()], [1, 1], 'one lock from the lobby into the run and back');
  p.doc.visibilityState = 'hidden'; held.at(-1).release(); p.doc.fire('visibilitychange'); await settle();
  assert.strictEqual(active(), 0);
  p.doc.visibilityState = 'visible'; p.doc.fire('visibilitychange'); await settle();
  assert.strictEqual(active(), 1, 'and again when the player comes back to the lobby');
  p.phone.sync(MENU); await settle();
  assert.strictEqual(active(), 0, 'the menus of a local game let the phone sleep');
  assert.ok(!p.win.sessionStorage.getItem('sproto-coop-battle.graphics-live.v1'), 'waiting is not a run that could take the tab down');
  answer = () => Promise.reject(new Error('NotAllowedError'));
  p.phone.sync(LIVE_VIEW); await settle();
  const asks = held.length;
  p.phone.sync(LIVE_VIEW); await settle();
  assert.strictEqual(held.length, asks, 'a refusal is not asked again every frame');
  open({ nav: { wakeLock: { request() { throw new Error('gone'); } } } }).phone.sync(LIVE_VIEW);
  open().phone.sync(LIVE_VIEW); // no wake lock at all
}

process.on('unhandledRejection', err => { console.error(err); process.exit(1); });
(async () => {
  testAutoTable();
  testSetting();
  testStepDown();
  testLostTab();
  testRoom();
  testPage();
  await testWakeLock();
  await settle();
  console.log('phone ok');
})();
