// Phones and tablets: how much room the canvas has, the graphics setting, and keeping the screen on.
// main.js calls sync() and frame() once per drawn frame; render.js and asset-loader.js read quality().
(function (root) {
'use strict';
const doc = root.document, nav = root.navigator || {}, vv = root.visualViewport;
const on = (target, type, run, opts) => { if (target && target.addEventListener) target.addEventListener(type, run, opts); };
const media = query => !!root.matchMedia && root.matchMedia(query).matches;
// Storage may be blocked or full: a value that cannot be kept lasts for this page only.
const store = name => ({
  get(key) { try { return root[name].getItem(key); } catch (err) { return null; } },
  set(key, value) { try { if (value === null) root[name].removeItem(key); else root[name].setItem(key, value); } catch (err) { /* blocked */ } },
});
const kept = store('localStorage'), session = store('sessionStorage');

// ---------- which device ----------
// Touch is the input in use: a finger was the last thing the player used, or nothing was used yet
// on a device whose main pointer is a finger.
const touch = () => !!root.Input && root.Input.lastKind() === 'touch';
// A phone or tablet, whatever is used right now: its main pointer is a finger, or it has a touch
// screen of phone size (some phones with a pen report a fine pointer).
const handheld = media('(pointer: coarse)') ||
  (nav.maxTouchPoints > 0 && !!root.screen && Math.min(root.screen.width, root.screen.height) <= 500);
const hidden = () => !!doc && doc.visibilityState === 'hidden';

// ---------- screen ----------
const typing = () => { const el = doc && doc.activeElement; return !!el && (/^(INPUT|TEXTAREA)$/.test(el.tagName) || el.isContentEditable === true); };
const css = (name, value) => { if (doc && doc.documentElement && doc.documentElement.style.setProperty) doc.documentElement.style.setProperty(name, value); };
let size = null; // the window behind the browser's bars, as last measured
function measure() {
  if (!handheld || !vv) return (size = { w: root.innerWidth, h: root.innerHeight });
  // The visual viewport leaves out the browser's bars on iOS and Android. Times its scale it does
  // not change while the player zooms in, apart from rounding.
  const w = Math.round(vv.width * vv.scale), h = Math.round(vv.height * vv.scale);
  if (size && vv.scale !== 1 && Math.abs(w - size.w) <= 2 && Math.abs(h - size.h) <= 2) return size;
  // Only the on-screen keyboard takes height while the player types: the picture keeps its size.
  if (size && typing() && w === size.w && h < size.h) return size;
  size = { w, h };
  css('--page-h', h + 'px');
  return size;
}
// The safe areas (notch, rounded corners, home bar) as the browser reports them in CSS.
let probe = null;
function insets() {
  if (!handheld || !doc || !doc.body || !root.getComputedStyle) return { top: 0, right: 0, bottom: 0, left: 0 };
  if (!probe) {
    probe = doc.createElement('div');
    probe.style.cssText = 'position:fixed;visibility:hidden;pointer-events:none;padding:env(safe-area-inset-top) env(safe-area-inset-right) env(safe-area-inset-bottom) env(safe-area-inset-left)';
    doc.body.appendChild(probe);
  }
  const s = root.getComputedStyle(probe), px = value => parseFloat(value) || 0;
  return { top: px(s.paddingTop), right: px(s.paddingRight), bottom: px(s.paddingBottom), left: px(s.paddingLeft) };
}
// CSS pixels the 640x360 canvas may fill: the window without the browser's bars and the safe areas.
function room() {
  const all = measure(), edge = insets();
  return { w: all.w - edge.left - edge.right, h: all.h - edge.top - edge.bottom };
}
// Canvas pixels per game pixel at a CSS scale of k. LOW draws the plain 640x360 picture.
function density(k) { return quality() !== 'low' && k * (root.devicePixelRatio || 1) > 1 ? 2 : 1; }
// A phone or a tablet: menus use their large-text, large-target layouts. The largest tablets show
// 2.15 CSS pixels per game pixel, where the 12 px MENU button of the desktop layout is still too small.
let scale = 1;
const compact = () => touch() && scale < 2.2;
function setScale(k) {
  scale = k;
  css('--game-w', Math.floor(640 * k) + 'px');
  css('--game-h', Math.floor(360 * k) + 'px');
}
// main.js fits the canvas on 'resize'. Never from inside a frame: a new canvas size clears the picture.
const refit = () => { if (root.dispatchEvent && root.Event) root.dispatchEvent(new root.Event('resize')); };
const refitIn = ms => { if (root.setTimeout) root.setTimeout(refit, ms); };
if (handheld) {
  on(root, 'orientationchange', () => refitIn(300)); // iOS reports the new size late
  on(doc, 'focusout', () => refitIn(300)); // the keyboard is closing
  on(vv, 'resize', () => {
    const before = size, after = measure();
    if (before !== after && (!before || before.w !== after.w || before.h !== after.h)) refit();
    mark();
  });
}
// Classes on <body> for the page's CSS. phone: laid out for touch; portrait: taller than wide;
// playing: a run is on screen; live: it is not paused; zoomed: the player has pinched the page.
let view = {}, marked = '';
function mark() {
  if (!doc || !doc.body) return;
  const all = size || measure();
  const state = { phone: handheld || touch(), portrait: all.h > all.w, playing: !!view.playing, live: !!view.live, zoomed: !!vv && vv.scale > 1.01 };
  const key = Object.values(state).join();
  if (key === marked) return;
  marked = key;
  for (const name of Object.keys(state)) doc.body.classList.toggle(name, state[name]);
}
// Menus may be zoomed with two fingers; a live run may not, unless it began zoomed (to get back out).
on(doc, 'gesturestart', e => { if (view.live && !(vv && vv.scale > 1.01)) e.preventDefault(); }, { passive: false });
on(doc, 'contextmenu', e => { if (touch() && !/^(INPUT|TEXTAREA|PRE)$/.test(e.target && e.target.tagName)) e.preventDefault(); });
// Full screen entered by touch turns to landscape where the browser allows it (Android).
on(doc, 'fullscreenchange', () => {
  if (!doc.fullscreenElement || !touch()) return;
  try { const job = root.screen.orientation.lock('landscape'); if (job && job.catch) job.catch(() => {}); } catch (err) { /* iOS and desktops have no lock */ }
});
// Once per session, in a portrait run: the picture is bigger the other way round.
const HINT_KEY = 'sproto-coop-battle.turn-hint.v1', HINT_MS = 6000;
let hintEl = null, hintSeen = !!session.get(HINT_KEY), hintLeft = 0;
function turnHint(dt) {
  const wanted = handheld && !!view.live && touch() && !!size && size.h > size.w;
  if (wanted && !hintSeen && doc.body) {
    hintSeen = true; hintLeft = HINT_MS;
    session.set(HINT_KEY, '1');
    hintEl = doc.createElement('div');
    hintEl.id = 'turn-hint';
    hintEl.setAttribute('role', 'status');
    hintEl.textContent = 'TURN YOUR PHONE FOR A BIGGER PICTURE';
    hintEl.style.cssText = 'position:fixed;z-index:3;left:50%;transform:translateX(-50%);top:calc(env(safe-area-inset-top) + var(--game-h) + 8px);width:max-content;max-width:min(226px,100vw - 132px);box-sizing:border-box;padding:7px 10px;pointer-events:none;background:#14112a;border:2px solid #ffd23d;color:#ffd23d;font:9px/1.6 "Press Start 2P",monospace;text-align:center';
    doc.body.appendChild(hintEl);
  }
  if (!hintEl) return;
  hintLeft -= dt;
  if (!wanted || hintLeft <= 0) { hintEl.remove(); hintEl = null; }
}

// ---------- graphics ----------
const LEVELS = ['high', 'medium', 'low'];
const SETTINGS = ['auto', ...LEVELS];
const KEY = 'sproto-coop-battle.graphics.v1';
const STEP_KEY = 'sproto-coop-battle.graphics-steps.v1'; // AUTO's steps down, for this session
const LIVE_KEY = 'sproto-coop-battle.graphics-live.v1'; // set while a run is on screen
// What AUTO starts with. A phone that tells nothing about itself (every iPhone) gets the middle.
function autoLevel(device) {
  if (!device.handheld) return 'high';
  if (device.saveData || /2g$/.test(device.link || '') || device.memory <= 2) return 'low';
  return device.memory >= 8 && device.cores >= 8 && (device.link || '4g') === '4g' ? 'high' : 'medium';
}
const link = nav.connection || {};
const first = LEVELS.indexOf(autoLevel({ handheld, memory: nav.deviceMemory, cores: nav.hardwareConcurrency, saveData: !!link.saveData, link: link.effectiveType }));
let setting = SETTINGS.includes(kept.get(KEY)) ? kept.get(KEY) : 'auto';
let steps = Math.min(2, Math.max(0, Math.floor(Number(session.get(STEP_KEY))) || 0));
const quality = () => (setting === 'auto' ? LEVELS[Math.min(2, first + steps)] : setting); // 'high' | 'medium' | 'low'
function stepDown() {
  if (quality() === 'low') return;
  steps++;
  session.set(STEP_KEY, String(steps));
  refitIn(0);
}
// The page vanished in the middle of a run it was showing: a phone does that to a tab that uses too
// much memory. Take less this time.
if (handheld && setting === 'auto' && session.get(LIVE_KEY)) stepDown();
session.set(LIVE_KEY, null);
const noteLive = () => { if (handheld) session.set(LIVE_KEY, view.live && !hidden() ? '1' : null); };
on(root, 'pagehide', () => { if (handheld) session.set(LIVE_KEY, null); });

// Rows for the settings screen, and what a row does (dir -1 or 1). choose: false when not its row.
const settingsItems = () => ['GRAPHICS: ' + (setting === 'auto' ? 'AUTO (' + quality().toUpperCase() + ')' : setting.toUpperCase())];
function choose(item, dir) {
  if (!String(item).startsWith('GRAPHICS:')) return false;
  setting = SETTINGS[(SETTINGS.indexOf(setting) + (dir < 0 ? SETTINGS.length - 1 : 1)) % SETTINGS.length];
  kept.set(KEY, setting);
  refitIn(0);
  return true;
}

// AUTO on a phone steps down when a live run stays slow: three windows of two seconds in a row with
// a median frame over 22 ms (under 45 a second), and at most one step in 20 s. It never steps up.
const WINDOW_MS = 2000, SLOW_MS = 22, SLOW_WINDOWS = 3, STEP_GAP_MS = 20000, SETTLE_MS = 5000;
let frames = [], spent = 0, work = 0, slowRun = 0, liveFor = 0, sinceStep = STEP_GAP_MS;
let best = Infinity; // the shortest median window seen on any screen, so what this display can do
let triedCap = false;
const clearWindow = () => { frames = []; spent = 0; work = 0; };
function watchSpeed(now, dt) {
  if (!handheld || setting !== 'auto') return;
  sinceStep += dt;
  liveFor = view.live ? liveFor + dt : 0;
  // A tab that was hidden comes back with one long frame, which the median below leaves out.
  if (hidden() || dt <= 0) { clearWindow(); slowRun = 0; return; }
  // Unpacking art makes single frames long. That passes by itself.
  if (root.AssetLoader && root.AssetLoader.shared().debug().decodeSlots) return;
  frames.push(dt); spent += dt;
  work += root.performance ? Math.max(0, root.performance.now() - now) : 0;
  if (spent < WINDOW_MS) return;
  const sorted = frames.slice().sort((a, b) => a - b), median = sorted[sorted.length >> 1];
  // Low-power mode holds the page at an even 30 frames a second with time to spare. That looks the
  // same as a slow graphics chip that misses every other frame, except on a display that has been
  // faster in this visit: there one step is tried, and no more if it changes nothing.
  const even = frames.filter(ms => Math.abs(ms - 1000 / 30) < 3).length >= frames.length * 0.85 && work / frames.length < 16;
  const capped = even && (triedCap || best > SLOW_MS);
  clearWindow();
  best = Math.min(best, median);
  slowRun = view.live && liveFor > SETTLE_MS && median > SLOW_MS && !capped ? slowRun + 1 : 0;
  if (slowRun < SLOW_WINDOWS || sinceStep < STEP_GAP_MS) return;
  slowRun = 0; sinceStep = 0;
  if (even) triedCap = true;
  stepDown();
}

// ---------- keep the screen on ----------
// During a live run, and while an online player waits for others: a phone that locks itself drops out
// of its room.
let lock = null, asking = false;
const needed = () => (!!view.live || !!view.waiting) && !hidden();
function keepAwake() {
  if (needed()) {
    if (lock || asking || !nav.wakeLock) return;
    asking = true;
    let job;
    try { job = nav.wakeLock.request('screen'); } catch (err) { asking = false; return; }
    job.then(got => {
      asking = false; lock = got;
      on(got, 'release', () => { if (lock === got) lock = null; }); // the browser takes it back on a hidden page
      if (!needed()) keepAwake();
    }, () => { asking = false; }); // refused, for example to save power: ask again with the next change
  } else if (lock) {
    const old = lock; lock = null;
    Promise.resolve(old.release()).catch(() => {});
  }
}
on(doc, 'visibilitychange', () => { noteLive(); keepAwake(); });

// view: { playing, live, waiting, party, stage } from main.js. live: a run is on screen and not
// paused. waiting: an online player is in a menu or a queue where others count on this device.
// party (fighter indexes) and stage: what the menus before a run show. A phone fetches their art early.
let planKey = '', planFor = 0;
function sync(next) {
  const changed = !!view.live !== !!next.live || !!view.waiting !== !!next.waiting;
  view = next;
  mark();
  if (changed) { noteLive(); keepAwake(); }
}
function prepare(dt) {
  if (!handheld || !view.party || view.playing || !root.Render || !root.Render.prepare) return;
  const key = view.stage + '|' + view.party.join();
  if (key !== planKey) { planKey = key; planFor = 0; return; }
  const waited = planFor;
  planFor += dt;
  if (waited < 400 && planFor >= 400) root.Render.prepare(view.stage, view.party); // the cursor rests
}
function frame(now, dt) {
  watchSpeed(now, dt);
  turnHint(dt);
  prepare(dt);
}
mark();
root.Phone = { touch, handheld, compact, room, density, setScale, quality, autoLevel, settingsItems, choose, sync, frame };
if (typeof module !== 'undefined' && module.exports) module.exports = root.Phone;
})(typeof window !== 'undefined' ? window : globalThis);
