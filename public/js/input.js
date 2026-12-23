// Local input devices: two keyboard layouts and up to four gamepads.
// Pads go through PadMap (gamepad.js): polled once a frame by poll(), latched on connect.
(function (root) {
'use strict';
const P = root.PadMap;
const keys = new Set();
const tapped = new Set(); // keydowns since the last menu poll, so quick taps between frames still count
const ignored = new Set(); // keys just bound in the controller settings: ignored until released
// Which device family the player used last ('keys', 'pad' or 'touch'), for on-screen prompts and the
// touch controls. A device whose main pointer is a finger starts on 'touch'.
let lastKind = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches ? 'touch' : 'keys';
const typing = t => !!t && (/^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName) || t.isContentEditable === true);
const isBound = code => ['k1', 'k2'].some(dev => DEVICE_CODES[dev].includes(code));
// A browser or system shortcut (Ctrl+P, Cmd+B), not a game key. Ctrl and the right Alt (AltGr also
// sets ctrlKey on Windows) can be bound to an action; then holding one is play, not a shortcut.
function isShortcut(e) {
  if (/^(Control|Meta|OS)/.test(e.code || '')) return false;
  return !!e.metaKey || (!!e.ctrlKey && !['ControlLeft', 'ControlRight', 'AltRight'].some(isBound));
}
function keyDown(e) {
  // A phone's own keyboard sends key events too, but only while the player types.
  if (!(lastKind === 'touch' && typing(e.target))) lastKind = 'keys';
  if (typing(e.target) || isShortcut(e)) return;
  if (ignored.has(e.code)) { if (e.preventDefault) e.preventDefault(); return; }
  if (!e.repeat) { tapped.add(e.code); strike(e.code); }
  keys.add(e.code);
  // A key bound to an action keeps its browser default (Firefox quick find on ' and /) only on a
  // focused button or link, or with Alt.
  const free = !e.altKey && !(e.target && /^(BUTTON|A)$/.test(e.target.tagName)) && isBound(e.code);
  if ((free || ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space', 'Slash'].includes(e.code)) && e.preventDefault) e.preventDefault();
}
// macOS sends no keyup for a key released while Cmd is held, so nothing counts as held once Cmd is
// up. A key that is still down comes back with its next auto-repeat.
function keyUp(e) {
  keys.delete(e.code); ignored.delete(e.code);
  if (/^(Meta|OS)/.test(e.code || '')) letGo();
}
function letGo() { holdOff(); keys.clear(); tapped.clear(); for (const dev in struck) struck[dev].clear(); }
// Drop a key that the controller settings just captured, so it does not also act as a menu press.
function swallow(code) { keys.delete(code); tapped.delete(code); for (const dev in struck) struck[dev].delete(code); ignored.add(code); }
if (typeof addEventListener === 'function') {
  addEventListener('keydown', keyDown);
  addEventListener('keyup', keyUp);
  addEventListener('blur', letGo);
  addEventListener('pointerdown', e => { lastKind = e.pointerType === 'mouse' ? 'keys' : 'touch'; }, { capture: true, passive: true });
}

// Menu layouts: what each key means on the title, lobby, stage select and pause menu.
// Enter (and Space on the WASD side) confirms, Attack also confirms, Jump backs out.
const LAYOUTS = {
  k1: { l: ['KeyA'], r: ['KeyD'], u: ['KeyW'], d: ['KeyS'], a: ['KeyF'], j: ['KeyG'], s: ['KeyH'], p: ['KeyR'], start: ['Enter', 'Space'] },
  k2: { l: ['ArrowLeft'], r: ['ArrowRight'], u: ['ArrowUp'], d: ['ArrowDown'], a: ['Comma', 'Numpad1', 'KeyK'], j: ['Period', 'Numpad2', 'KeyL'], s: ['Slash', 'Numpad3', 'Semicolon'], p: ['Quote', 'Numpad4'], start: ['Enter', 'NumpadEnter'] },
};
// In battle Space is the WASD player's second jump key (G still works), so it is not START there:
// mashing jump as a run ends must not skip the game-over screen. Enter stays START.
const GAME_LAYOUTS = {
  k1: Object.assign({}, LAYOUTS.k1, { j: ['KeyG', 'Space'], start: ['Enter'] }),
  k2: LAYOUTS.k2,
};
const DEFAULT_KEYS = JSON.parse(JSON.stringify(LAYOUTS)); // before any saved controller settings
const DEVICE_NAMES = { k1: 'Keys WASD', k2: 'Keys Arrows', gp0: 'Pad 1', gp1: 'Pad 2', gp2: 'Pad 3', gp3: 'Pad 4' };
const codesOf = layout => Object.keys(layout).reduce((all, k) => all.concat(layout[k]), []);
const DEVICE_CODES = {};
// The on-screen controls (touch.js) play the WASD side with made-up key codes, one per action. They
// are in no layout, so rebinding and the controller settings never see them, while a short tap, a
// blur, muting and latching work as they do for keys. They count in battle only.
const TOUCH = { l: 'Touch:l', r: 'Touch:r', u: 'Touch:u', d: 'Touch:d', a: 'Touch:a', j: 'Touch:j', s: 'Touch:s', p: 'Touch:p' };
const touchCodes = dev => (dev === 'k1' ? Object.values(TOUCH) : []);
const deviceCodes = () => { for (const dev in LAYOUTS) DEVICE_CODES[dev] = Array.from(new Set(codesOf(LAYOUTS[dev]).concat(codesOf(GAME_LAYOUTS[dev]), touchCodes(dev)))); };
deviceCodes();

// A press can start and end between two sim steps. While a side is in play (its read() is being
// called), each press waits in struck until one read has reported it. If the key went up and down
// again since a read that saw it down, one read reports it up first, so the sim gets a new edge.
const struck = { k1: new Map(), k2: new Map() }; // code -> true: report it up once first
const given = { k1: new Set(), k2: new Set() }; // codes the last read reported down
const lastRead = { k1: null, k2: null }; // { at, frames }: the last read, and frames ended since
const LIVE_MS = 120; // longer than two banked input bursts (50 ms)
let clock = null; // the time of the last poll()
// 144 Hz has frames without a sim step, 18 fps has several steps in one frame: both stay live.
// Menus call no read(), so a menu press is never kept for play.
function inPlay(dev) {
  const r = lastRead[dev];
  return !!r && !muted.has(dev) && (r.frames <= 1 || (clock !== null && r.at !== null && clock - r.at < LIVE_MS));
}
function strike(code) {
  for (const dev in struck) if (DEVICE_CODES[dev].includes(code) && inPlay(dev)) struck[dev].set(code, given[dev].has(code) && !keys.has(code));
}
function readKeys(dev) {
  const o = {}, layout = GAME_LAYOUTS[dev], wait = struck[dev], down = new Set();
  lastRead[dev] = { at: clock, frames: 0 };
  for (const c of new Set(codesOf(layout).concat(touchCodes(dev)))) {
    if (wait.get(c)) { wait.set(c, false); continue; }
    if (wait.delete(c) || keys.has(c)) down.add(c);
  }
  given[dev] = down;
  for (const k in layout) o[k] = layout[k].some(c => down.has(c)) ? 1 : 0;
  if (dev === 'k1') {
    for (const k in TOUCH) if (down.has(TOUCH[k])) o[k] = 1;
    playMoves(o);
  }
  return o;
}
// ---------- touch ----------
// Moves that one finger cannot press by hand (a double tap for a dash, Down + Power together): a few
// steps, each setting some bits until a read has reported them and `ms` have passed since. A slow
// display makes many reads at once, so a step also ends after MOST_READS: two make under 14 ticks.
let moves = [];
const MOST_READS = 5;
let lastOut = null; // what the last read of k1 reported
function playMoves(o) {
  while (moves.length) {
    const m = moves[0];
    // A first step that asks for what the last read reported already (released, say) is done.
    const done = m.reads ? clock - m.at >= m.ms || m.reads >= MOST_READS : m.skip && lastOut && Object.keys(m.bits).every(k => lastOut[k] === m.bits[k]);
    if (!done) break;
    moves.shift();
  }
  if (moves.length) {
    const m = moves[0];
    if (!m.reads++) m.at = clock;
    Object.assign(o, m.bits);
  }
  lastOut = Object.assign({}, o);
}
function dropMoves() { moves = []; lastOut = null; }
// What a finger holds now stops counting until it is lifted.
function holdOff() {
  dropMoves();
  for (const c of touchCodes('k1')) if (keys.delete(c)) ignored.add(c);
}
const touch = {
  // The actions held on screen now, for example { r: 1, a: 1 }. A missing one is up.
  set(held) {
    for (const k in TOUCH) {
      const c = TOUCH[k];
      if (!held[k]) { keys.delete(c); ignored.delete(c); }
      else if (!keys.has(c) && !ignored.has(c)) { tapped.add(c); strike(c); keys.add(c); }
    }
  },
  // steps: [{ bits, ms, skip }]. Ignored while another move is still playing.
  play(steps) { if (!moves.length) moves = steps.map(s => ({ bits: s.bits, ms: s.ms || 0, skip: !!s.skip, reads: 0, at: 0 })); },
  // Everything up at once, a press that still waits for a read included.
  clear() {
    touch.set({});
    for (const c of touchCodes('k1')) { tapped.delete(c); struck.k1.delete(c); }
    dropMoves();
  },
};
// ---------- gamepads ----------
const PADS = 4;
const trackers = Array.from({ length: PADS }, () => P.createTracker());
const padGame = Array.from({ length: PADS }, () => P.EMPTY_GAME);
const padEdges = Array.from({ length: PADS }, () => P.EMPTY_EDGES);
const muted = new Set();
const getPads = () => (typeof navigator !== 'undefined' && navigator.getGamepads ? navigator.getGamepads() : []) || [];
// Call once at the top of every frame. Hot-plug and unplug are picked up here.
let padPress = false; // a pad button went down this frame
function poll(now) {
  const pads = getPads();
  clock = now;
  padPress = false;
  for (let i = 0; i < PADS; i++) {
    const res = P.update(trackers[i], pads[i], now);
    padGame[i] = res.game; padEdges[i] = res.edges;
    if (res.active) { lastKind = 'pad'; padPress = true; }
  }
}
const isPad = dev => typeof dev === 'string' && dev.startsWith('gp');
const EMPTY = { l: 0, r: 0, u: 0, d: 0, a: 0, j: 0, s: 0, p: 0, start: 0 };
// Held gameplay bits for one device (the sim and the online input mask read this).
function read(dev) {
  if (muted.has(dev)) return Object.assign({}, EMPTY);
  if (GAME_LAYOUTS[dev]) return readKeys(dev);
  if (isPad(dev)) return Object.assign({}, padGame[+dev.slice(2)] || EMPTY);
  return Object.assign({}, EMPTY);
}
// While a device drives the pause menu its gameplay bits read as idle.
function setMuted(dev, on) {
  if (on) muted.add(dev); else muted.delete(dev);
  if (struck[dev]) struck[dev].clear();
  if (dev === 'k1') dropMoves();
}
// Ignore whatever this pad holds now until it is released (after closing a menu, after joining).
// On a keyboard only a press still waiting for play is dropped; on the touch controls also what is
// held, because a finger is still down when the frame that acts on its tap runs.
function latch(dev) {
  if (dev === 'k1') holdOff();
  if (struck[dev]) struck[dev].clear();
  else if (isPad(dev) && trackers[+dev.slice(2)]) P.latch(trackers[+dev.slice(2)]);
}
// End of frame: forget taps and settle keyboard edges for every layout, polled or not. A menu
// action often returns before the other layout is polled; without this, that layout would report
// the same held Enter as a fresh press on the next frame and skip a whole screen.
function endFrame() {
  tapped.clear();
  for (const dev in struck) {
    if (lastRead[dev]) lastRead[dev].frames++;
    if (!inPlay(dev)) struck[dev].clear();
  }
  if (!inPlay('k1')) dropMoves();
  for (const dev in DEVICE_CODES) prevKeys[dev] = new Set(DEVICE_CODES[dev].filter(c => keys.has(c)));
}
function devices() {
  const list = ['k1', 'k2'];
  const pads = getPads();
  for (let i = 0; i < PADS; i++) if (pads[i] && pads[i].connected) list.push('gp' + i);
  return list;
}
// Edge detection per device. ctx 'game' reads the battle layout, anything else the menu layout.
// ok / back are the menu verbs: A / B on a pad, Attack / Jump on a keyboard. Keyboard edges are
// tracked per key code, so switching layouts never invents a press. Pad edges are consumed once.
const prevKeys = {};
function pressed(dev, ctx) {
  if (isPad(dev)) {
    const i = +dev.slice(2), e = padEdges[i] || P.EMPTY_EDGES;
    padEdges[i] = P.EMPTY_EDGES;
    return Object.assign({}, e);
  }
  const out = Object.assign({}, EMPTY, { ok: 0, back: 0, view: 0 });
  const lay = (ctx === 'game' ? GAME_LAYOUTS : LAYOUTS)[dev];
  if (!lay) return out;
  const prev = prevKeys[dev] || new Set();
  for (const k in lay) for (const c of lay[k]) if ((keys.has(c) && !prev.has(c)) || tapped.has(c)) out[k] = 1;
  // A tap is reported once; Enter is shared by both layouts, so START taps stay for the other one.
  for (const k in lay) if (k !== 'start') for (const c of lay[k]) tapped.delete(c);
  prevKeys[dev] = new Set(DEVICE_CODES[dev].filter(c => keys.has(c)));
  out.ok = out.a; out.back = out.j;
  // The touch controls are only on screen in battle, and never answer a menu or a yes / no box.
  if (dev === 'k1') for (const k in TOUCH) {
    const c = TOUCH[k];
    if (ctx === 'game' && ((keys.has(c) && !prev.has(c)) || tapped.has(c))) out[k] = 1;
    tapped.delete(c);
  }
  return out;
}
// ---------- controller settings ----------
// Bindings per device: the two keyboard layouts (one shared keyboard) and one button map per pad
// slot, plus each pad's left-stick dead zone. Saved in localStorage and applied live by rewriting
// LAYOUTS / GAME_LAYOUTS in place and each pad tracker's map. This is the input layer only: the
// sim still receives the same l/r/u/d/a/j/s/p bits, so no pinned file changes.
const ACTIONS = ['l', 'r', 'u', 'd', 'a', 'j', 's', 'p', 'start'];
const STORE_KEY = 'sproto-coop-battle.controls.v1';
// Esc / Tab / P menus, B Bar, M mute, N feedback, 9 God Mode, and the browser's own keys.
const RESERVED = /^(Escape|Tab|KeyP|KeyB|KeyM|KeyN|Digit9|Numpad9|F\d+|Meta\w*|OS\w*|ContextMenu|Unidentified)?$/;
const DZ = { min: 0.05, max: 0.5, step: 0.05 };
const clone = o => JSON.parse(JSON.stringify(o));
const uniq = list => Array.from(new Set(list));
let config = null;
let base = null; // what this tab last loaded or saved: save() writes only what differs from it
function defaults() {
  return { keys: clone(DEFAULT_KEYS), pads: Array.from({ length: PADS }, () => clone(P.DEFAULT_MAP)), dz: Array(PADS).fill(P.CONFIG.leftDeadzone) };
}
// Is `code` in use by an action other than this one? Both sides may share a START key.
const taken = (c, action, code) => ['k1', 'k2'].some(d => ACTIONS.some(a => !(a === 'start' && action === 'start') && c.keys[d][a].includes(code)));
// START has to work in battle, where Space jumps, and on a keyboard without a numpad.
const goodStart = code => code !== 'Space' && !/^Numpad/.test(code);
const SPARE = {
  k1: ['KeyE', 'KeyQ', 'KeyT', 'KeyC', 'KeyV', 'KeyX', 'KeyZ', 'Digit1', 'Digit2', 'Digit3', 'Digit4', 'Digit5'],
  k2: ['KeyJ', 'KeyU', 'KeyI', 'KeyO', 'KeyY', 'BracketLeft', 'BracketRight', 'Backslash', 'Minus', 'Equal', 'Digit8', 'Digit0'],
};
// A free key for an action that has none: `first`, then its own defaults, its side's, a spare.
function freeKey(c, dev, action, first) {
  const own = DEFAULT_KEYS[dev], other = dev === 'k1' ? 'k2' : 'k1';
  const list = [].concat(first || [], own[action], codesOf(own), SPARE[dev], SPARE[other]);
  return list.find(k => !RESERVED.test(k) && !taken(c, action, k) && (action !== 'start' || goodStart(k))) || '';
}
// Adds a START key when a side has none that works everywhere (at the front with `main`).
function keepStart(c, dev, first, main) {
  const list = c.keys[dev].start;
  if (list.some(goodStart)) return true;
  const key = freeKey(c, dev, 'start', first);
  if (!key) return false;
  const rest = list.slice(0, MAX_KEYS - 1);
  c.keys[dev].start = main ? [key].concat(rest) : rest.concat(key);
  return true;
}
const MAX_KEYS = 6;
// Anything malformed in storage falls back to that device's defaults. On the keyboard only the
// actions without a usable key are repaired; every other binding is kept.
function sanitize(raw) {
  const c = defaults();
  if (!raw || typeof raw !== 'object') return c;
  const okList = (list, ok) => Array.isArray(list) && list.length > 0 && list.length <= MAX_KEYS && list.every(ok);
  const okKey = k => typeof k === 'string' && /^\w{1,24}$/.test(k) && !RESERVED.test(k);
  const empty = [];
  if (raw.keys && typeof raw.keys === 'object') for (const dev of ['k1', 'k2']) {
    const src = raw.keys[dev] || {};
    for (const a of ACTIONS) {
      c.keys[dev][a] = Array.isArray(src[a]) ? uniq(src[a].filter(okKey)).slice(0, MAX_KEYS) : [];
      if (!c.keys[dev][a].length) empty.push([dev, a]);
    }
  }
  let whole = true;
  for (const [dev, a] of empty) {
    const own = DEFAULT_KEYS[dev][a].filter(k => !taken(c, a, k)), key = own.length ? '' : freeKey(c, dev, a);
    c.keys[dev][a] = own.length ? own : key ? [key] : [];
    if (!c.keys[dev][a].length) whole = false;
  }
  for (const dev of ['k1', 'k2']) if (!keepStart(c, dev)) whole = false;
  if (!whole) c.keys = clone(DEFAULT_KEYS); // no key left to give: only a hand-edited save gets here
  for (let i = 0; i < PADS; i++) {
    const src = raw.pads && raw.pads[i];
    if (src && ACTIONS.every(a => okList(src[a], b => Number.isInteger(b) && b >= 0 && b < 16))) {
      for (const a of ACTIONS) c.pads[i][a] = uniq(src[a]);
    }
    const dz = raw.dz && +raw.dz[i];
    if (dz >= DZ.min && dz <= DZ.max) c.dz[i] = Math.round(dz * 100) / 100;
  }
  return c;
}
// In battle Space is the WASD player's second jump, not START (see GAME_LAYOUTS above).
function battleLayout(b) {
  if (!b.start.includes('Space')) return clone(b);
  return Object.assign(clone(b), { j: uniq(b.j.concat('Space')), start: b.start.filter(c => c !== 'Space') });
}
function apply(next) {
  config = sanitize(next);
  for (const dev of ['k1', 'k2']) { LAYOUTS[dev] = clone(config.keys[dev]); GAME_LAYOUTS[dev] = battleLayout(config.keys[dev]); }
  deviceCodes();
  for (let i = 0; i < PADS; i++) { trackers[i].map = clone(config.pads[i]); trackers[i].cfg.leftDeadzone = config.dz[i]; }
  return config;
}
const storage = () => { try { return root.localStorage || null; } catch (err) { return null; } };
function load(store) {
  try {
    const s = store === undefined ? storage() : store, raw = s && s.getItem(STORE_KEY);
    return sanitize(raw ? JSON.parse(raw) : null);
  } catch (err) { return defaults(); }
}
// Another tab may have saved since this one loaded: only the devices changed here (the keyboard,
// or one pad and its dead zone) are written over the stored settings.
function save(c, store) {
  let why = null;
  try {
    const s = store === undefined ? storage() : store;
    if (s) {
      const raw = s.getItem(STORE_KEY), out = raw ? load(s) : clone(c);
      const changed = pick => !base || JSON.stringify(pick(c)) !== JSON.stringify(pick(base));
      if (changed(x => x.keys)) out.keys = clone(c.keys);
      for (let i = 0; i < PADS; i++) {
        if (changed(x => x.pads[i])) out.pads[i] = clone(c.pads[i]);
        if (changed(x => x.dz[i])) out.dz[i] = c.dz[i];
      }
      s.setItem(STORE_KEY, JSON.stringify(out));
      base = clone(c);
      return true;
    }
  } catch (err) { why = err; }
  if (store === undefined && root.Progress && root.Progress.saveFailed) root.Progress.saveFailed(why);
  return false;
}
// Bind `code` as the main key of one action. Its other keys stay. A key may serve one action on
// the whole keyboard (both layouts), except that both layouts may share a START key (Enter). A key
// taken from another action is a swap: that action gets this one's old main key, or a free key when
// the old one is still in use elsewhere, so no action is left without a key and each side keeps a
// START that works in battle. `moved` lists what changed. With no free key left the bind is refused
// (error 'nokey'), like a reserved key: `cfg` is then the unchanged config.
function bindKey(cur, dev, action, code) {
  if (RESERVED.test(code)) return { cfg: cur, moved: [], error: 'reserved' };
  const c = clone(cur), list = c.keys[dev][action], old = list[0], moved = [];
  if (old === code) return { cfg: c, moved };
  c.keys[dev][action] = [code].concat(list.slice(1).filter(k => k !== code));
  for (const d of ['k1', 'k2']) for (const a of ACTIONS) {
    if ((d === dev && a === action) || (a === 'start' && action === 'start')) continue;
    const l = c.keys[d][a], at = l.indexOf(code);
    if (at < 0) continue;
    l.splice(at, 1);
    moved.push({ dev: d, action: a, to: '' });
  }
  for (const m of moved) {
    const l = c.keys[m.dev][m.action];
    if (m.action === 'start') { if (!keepStart(c, m.dev, old, true)) return { cfg: cur, moved: [], error: 'nokey' }; }
    else if (!l.length) l.push(freeKey(c, m.dev, m.action, old));
    m.to = c.keys[m.dev][m.action][0];
    if (!m.to) return { cfg: cur, moved: [], error: 'nokey' };
  }
  // START moved to Space or a numpad key keeps its old key beside it.
  if (action === 'start' && !keepStart(c, dev, old)) return { cfg: cur, moved: [], error: 'nokey' };
  return { cfg: c, moved };
}
// The same for one pad's buttons (a button serves one action on that pad).
function bindPad(cur, pad, action, btn) {
  const c = clone(cur), m = c.pads[pad], list = m[action], old = list[0], moved = [];
  if (old === btn) return { cfg: c, moved };
  m[action] = [btn].concat(list.slice(1).filter(b => b !== btn));
  for (const a of ACTIONS) {
    if (a === action) continue;
    const at = m[a].indexOf(btn);
    if (at < 0) continue;
    m[a].splice(at, 1);
    if (!m[a].length && !ACTIONS.some(x => m[x].includes(old))) m[a].push(old);
    moved.push({ dev: 'gp' + pad, action: a, to: m[a].length ? m[a][0] : -1 });
  }
  return { cfg: c, moved };
}
// Reset one tab: both keyboard layouts together (they share one keyboard), or one pad.
function reset(cur, dev) {
  const c = clone(cur), d = defaults();
  if (isPad(dev)) { const i = +dev.slice(2); c.pads[i] = d.pads[i]; c.dz[i] = d.dz[i]; } else c.keys = d.keys;
  return c;
}
const KEY_NAMES = { Comma: ',', Period: '.', Slash: '/', Semicolon: ';', Quote: "'", Backquote: '`', Minus: '-', Equal: '=', BracketLeft: '[', BracketRight: ']', Backslash: '\\', NumpadEnter: 'NUM ENTER', ShiftLeft: 'L-SHIFT', ShiftRight: 'R-SHIFT', ControlLeft: 'L-CTRL', ControlRight: 'R-CTRL', AltLeft: 'L-ALT', AltRight: 'R-ALT' };
function keyLabel(code) {
  if (!code) return '-';
  if (KEY_NAMES[code]) return KEY_NAMES[code];
  return code.replace(/^Key|^Digit|^Arrow/, '').replace(/^Numpad/, 'NUM ').toUpperCase();
}
const padLabel = b => (b >= 0 && P.BUTTON_NAMES[b]) || '-';
// A pad button that went down since the last call, for press-to-bind (-1: none). Reads the raw,
// unlatched state after poll(), so it also sees buttons the menu verbs ignore.
const rawPrev = [];
function rawEdge(i) {
  const tr = trackers[i];
  if (!tr || !tr.present) { rawPrev[i] = null; return -1; }
  const prev = rawPrev[i] || tr.raw;
  let hit = -1;
  for (let k = 0; k < tr.raw.length; k++) if (hit < 0 && tr.raw[k] && !prev[k] && !tr.latched[k]) hit = k;
  rawPrev[i] = tr.raw.slice();
  return hit;
}
// The key that is START in battle on one side, for on-screen prompts.
const startLabel = dev => keyLabel((GAME_LAYOUTS[dev] || GAME_LAYOUTS.k1).start.find(goodStart));
const Controls = { ACTIONS, STORE_KEY, DZ, defaults, sanitize, load, save, apply, bindKey, bindPad, reset, keyLabel, padLabel, startLabel, rawEdge, isReserved: code => RESERVED.test(code), get: () => clone(config), padPresent: i => !!(trackers[i] && trackers[i].present) };
base = clone(apply(load()));

const pack = i => (i.l) | (i.r << 1) | (i.u << 2) | (i.d << 3) | (i.a << 4) | (i.j << 5) | (i.s << 6) | ((i.p | 0) << 7);
const unpack = n => ({ l: n & 1, r: (n >> 1) & 1, u: (n >> 2) & 1, d: (n >> 3) & 1, a: (n >> 4) & 1, j: (n >> 5) & 1, s: (n >> 6) & 1, p: (n >> 7) & 1 });
// Practice relay guest sends: the host steps at 60 Hz, so a 120/144 Hz display must not send every
// animation frame. A changed input goes out at the next 60 Hz slot; an unchanged one is repeated
// as a heartbeat. The host keeps the last input it got, so a skipped repeat changes nothing.
function sendGate(opts) {
  opts = opts || {};
  const period = opts.period == null ? 1000 / 60 : opts.period;
  const heartbeat = opts.heartbeat == null ? 1000 / 15 : opts.heartbeat;
  let lastKey = null, lastAt = -Infinity, nextAt = -Infinity;
  return {
    // False: due() would refuse any input now. Ask before Input.read(), so that a short press is
    // not taken by a read whose result is never sent.
    ready: now => now >= nextAt,
    due(key, now) {
      if (now < nextAt) return false;
      if (key === lastKey && now - lastAt < heartbeat) return false;
      // Slots advance by one period per send, so the average never passes 60/s; after an idle
      // spell the next slot is at least half a period away.
      nextAt = Math.max(nextAt + period, now + period / 2);
      lastKey = key; lastAt = now;
      return true;
    },
    reset() { lastKey = null; lastAt = -Infinity; nextAt = -Infinity; },
  };
}
const Input = { poll, endFrame, read, devices, pressed, pack, unpack, sendGate, keys, DEVICE_NAMES, LAYOUTS, GAME_LAYOUTS, isPad, latch, setMuted, keyDown, keyUp, isShortcut, swallow, touch, Controls, lastKind: () => lastKind, padPressed: () => padPress };
root.Input = Input;
if (typeof module !== 'undefined' && module.exports) module.exports = Input;
})(typeof window !== 'undefined' ? window : globalThis);
