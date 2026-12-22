// Controller settings (Input.Controls in public/js/input.js): defaults match the shipped layouts,
// press-to-bind swaps or warns on conflicts, reserved keys are refused, storage round-trips and
// survives junk, and applied bindings change what the input layer reports (keys and pads). The
// sim is not involved: it still receives the same l/r/u/d/a/j/s/p bits.
'use strict';

const assert = require('assert');
const path = require('path');
globalThis.PadMap = require(path.join(__dirname, '..', 'public', 'js', 'gamepad.js'));
const pads = [];
Object.defineProperty(globalThis, 'navigator', { value: { getGamepads: () => pads }, configurable: true });
const I = require(path.join(__dirname, '..', 'public', 'js', 'input.js'));
const C = I.Controls, P = PadMap;

const down = code => I.keyDown({ code, repeat: false, target: null });
const up = code => I.keyUp({ code });
function memStore() { const m = new Map(); return { getItem: k => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), m }; }
function pad(pressed) {
  return { id: 'pad', connected: true, axes: [0, 0], buttons: Array.from({ length: 17 }, (_, i) => ({ pressed: pressed.includes(i), value: pressed.includes(i) ? 1 : 0 })) };
}

// ---- defaults are the shipped layouts ----
{
  const d = C.defaults();
  assert.deepStrictEqual(d.keys.k1, { l: ['KeyA'], r: ['KeyD'], u: ['KeyW'], d: ['KeyS'], a: ['KeyF'], j: ['KeyG'], s: ['KeyH'], p: ['KeyR'], start: ['Enter', 'Space'] });
  assert.deepStrictEqual(d.keys.k2.a, ['Comma', 'Numpad1', 'KeyK']);
  assert.deepStrictEqual(d.pads[0].a, [P.BTN.X, P.BTN.RB]);
  assert.deepStrictEqual(d.pads[3].l, [P.BTN.LEFT]);
  assert.deepStrictEqual(d.dz, [0.2, 0.2, 0.2, 0.2]);
  assert.deepStrictEqual(C.get(), d, 'no storage in Node: defaults applied');
  assert.deepStrictEqual(I.GAME_LAYOUTS.k1.j, ['KeyG', 'Space'], 'Space jumps in battle');
  assert.deepStrictEqual(I.GAME_LAYOUTS.k1.start, ['Enter']);
}

// ---- keyboard binding: replace the main key, keep alternates, swap or warn ----
{
  let r = C.bindKey(C.defaults(), 'k1', 'a', 'KeyJ');
  assert.deepStrictEqual(r.cfg.keys.k1.a, ['KeyJ']);
  assert.deepStrictEqual(r.moved, []);
  r = C.bindKey(C.defaults(), 'k2', 'a', 'KeyJ');
  assert.deepStrictEqual(r.cfg.keys.k2.a, ['KeyJ', 'Numpad1', 'KeyK'], 'alternates stay');
  // Taking a key from the other layout warns (that action keeps its other keys)...
  r = C.bindKey(C.defaults(), 'k1', 'a', 'KeyK');
  assert.deepStrictEqual(r.cfg.keys.k2.a, ['Comma', 'Numpad1']);
  assert.deepStrictEqual(r.moved, [{ dev: 'k2', action: 'a', to: 'Comma' }]);
  // ...and a single-key action left empty gets the old key: a swap.
  r = C.bindKey(C.defaults(), 'k1', 'a', 'KeyH');
  assert.deepStrictEqual(r.cfg.keys.k1.a, ['KeyH']);
  assert.deepStrictEqual(r.cfg.keys.k1.s, ['KeyF'], 'special took F: swapped');
  // Both layouts may share a START key; any other use of Enter is taken from both.
  r = C.bindKey(C.defaults(), 'k1', 'start', 'NumpadEnter');
  assert.deepStrictEqual(r.cfg.keys.k2.start, ['Enter', 'NumpadEnter'], 'START keys may be shared');
  r = C.bindKey(C.defaults(), 'k1', 'p', 'Enter');
  // (Before SCB-M2 this left Space and NumpadEnter only: no START in battle on a laptop.)
  assert.deepStrictEqual(r.cfg.keys.k1.start, ['KeyR', 'Space'], 'START takes the old POWER key');
  assert.deepStrictEqual(r.cfg.keys.k2.start, ['KeyR', 'NumpadEnter']);
  assert.deepStrictEqual(r.moved, [{ dev: 'k1', action: 'start', to: 'KeyR' }, { dev: 'k2', action: 'start', to: 'KeyR' }]);
  // Reserved keys are refused and change nothing.
  for (const code of ['Escape', 'Tab', 'KeyP', 'KeyB', 'KeyM', 'KeyN', 'Digit9', 'Numpad9', 'F11']) {
    r = C.bindKey(C.defaults(), 'k1', 'a', code);
    assert.strictEqual(r.error, 'reserved', code);
    assert.deepStrictEqual(r.cfg, C.defaults());
  }
  // Every key appears at most once on the keyboard (START aside) after a run of binds.
  let cfg = C.defaults();
  for (const [dev, act, code] of [['k1', 'a', 'KeyK'], ['k2', 'j', 'KeyF'], ['k1', 'l', 'ArrowLeft'], ['k2', 's', 'KeyA'], ['k1', 'j', 'Period']]) cfg = C.bindKey(cfg, dev, act, code).cfg;
  const seen = new Map();
  for (const dev of ['k1', 'k2']) for (const a of C.ACTIONS) for (const k of cfg.keys[dev][a]) {
    if (a !== 'start') { assert.ok(!seen.has(k), k + ' bound twice'); seen.set(k, dev + a); }
  }
}

// ---- SCB-M1 / SCB-M2: no bind leaves an action without a key, or a side without START ----
{
  const laptop = k => k !== 'Space' && !/^Numpad/.test(k);
  const check = (cfg, why) => {
    assert.deepStrictEqual(C.sanitize(cfg), cfg, why + ': what is applied is what was bound');
    const seen = new Map();
    for (const dev of ['k1', 'k2']) {
      for (const a of C.ACTIONS) {
        assert.ok(cfg.keys[dev][a].length, why + ': ' + dev + '.' + a + ' has a key');
        for (const k of cfg.keys[dev][a]) {
          assert.ok(!seen.has(k) || (a === 'start' && seen.get(k) === 'start'), why + ': ' + k + ' bound twice');
          seen.set(k, a);
        }
      }
      C.apply(cfg);
      assert.ok(I.GAME_LAYOUTS[dev].start.some(laptop), why + ': ' + dev + ' has START in battle without a numpad');
      assert.ok(I.LAYOUTS[dev].start.some(laptop), why + ': and in menus');
    }
  };
  // The reported case: ATTACK to T, then START to G. Nothing custom is lost.
  let r = C.bindKey(C.bindKey(C.defaults(), 'k1', 'a', 'KeyT').cfg, 'k1', 'start', 'KeyG');
  assert.strictEqual(r.error, undefined);
  C.apply(r.cfg);
  assert.deepStrictEqual(C.get().keys.k1.a, ['KeyT'], 'ATTACK keeps its custom key');
  assert.strictEqual(C.get().keys.k1.start[0], 'KeyG');
  assert.deepStrictEqual(r.moved, [{ dev: 'k1', action: 'j', to: C.get().keys.k1.j[0] }], 'the message names the key JUMP really got');
  // Every single bind from the defaults, then a long run of random ones.
  const all = ['Enter', 'Space', 'NumpadEnter', 'KeyT', 'Digit1', 'ShiftLeft'].concat(...['k1', 'k2'].flatMap(d => Object.values(C.defaults().keys[d])));
  for (const dev of ['k1', 'k2']) for (const a of C.ACTIONS) for (const k of all) {
    r = C.bindKey(C.defaults(), dev, a, k);
    assert.strictEqual(r.error, undefined);
    assert.strictEqual(r.cfg.keys[dev][a][0], k);
    check(r.cfg, dev + '.' + a + ' <- ' + k);
  }
  let cfg = C.defaults(), n = 7;
  const next = m => { n = (n * 1103515245 + 12345) % 2147483648; return Math.floor(n / 65536) % m; };
  for (let i = 0; i < 3000; i++) {
    r = C.bindKey(cfg, next(2) ? 'k1' : 'k2', C.ACTIONS[next(9)], all[next(all.length)]);
    if (r.error) { assert.strictEqual(r.error, 'nokey'); assert.strictEqual(r.cfg, cfg, 'a refused bind changes nothing'); continue; }
    cfg = r.cfg; check(cfg, 'random bind ' + i);
  }
  // A config saved by an older build, with no START left in battle, gets only that key added.
  const old = C.defaults();
  old.keys.k1.a = ['Enter']; old.keys.k1.start = ['Space']; old.keys.k1.s = ['KeyE']; old.keys.k2.start = ['NumpadEnter'];
  const fixed = C.sanitize(old);
  check(fixed, 'old save');
  assert.deepStrictEqual(fixed.keys.k1.a, ['Enter']);
  assert.deepStrictEqual(fixed.keys.k1.s, ['KeyE']);
  assert.strictEqual(fixed.keys.k1.start[0], 'Space');
  assert.strictEqual(fixed.keys.k1.start.length, 2);
  assert.strictEqual(fixed.keys.k2.start[0], 'NumpadEnter');
  // One bad action is repaired alone.
  const hurt = C.defaults();
  hurt.keys.k1.a = ['KeyT']; hurt.keys.k1.j = [];
  assert.deepStrictEqual(C.sanitize(hurt).keys.k1.a, ['KeyT']);
  assert.deepStrictEqual(C.sanitize(hurt).keys.k1.j, ['KeyG']);
  // The prompt names the key that works in battle.
  C.apply(C.bindKey(C.defaults(), 'k1', 'a', 'Enter').cfg);
  assert.strictEqual(C.startLabel('k1'), 'F');
  C.apply(C.defaults());
  assert.strictEqual(C.startLabel('k1'), 'ENTER');
}

// ---- SCB-L16: two tabs, each saving another device ----
{
  const store = memStore();
  const file = require.resolve('../public/js/input.js');
  const tab = () => { delete require.cache[file]; return require(file).Controls; };
  globalThis.localStorage = store;
  const one = tab(), two = tab();
  one.apply(one.bindKey(one.get(), 'k1', 'a', 'KeyT').cfg);
  assert.strictEqual(one.save(one.get()), true);
  const mine = two.get(); mine.dz[0] = 0.3; two.apply(mine);
  assert.strictEqual(two.save(two.get()), true);
  let kept = one.load();
  assert.deepStrictEqual(kept.keys.k1.a, ['KeyT'], 'the second tab keeps the keys of the first');
  assert.strictEqual(kept.dz[0], 0.3);
  one.apply(one.reset(one.get(), 'k1')); one.save(one.get());
  kept = one.load();
  assert.deepStrictEqual(kept, Object.assign(C.defaults(), { dz: [0.3, 0.2, 0.2, 0.2] }), 'a reset is a change too');
  delete globalThis.localStorage;
  delete require.cache[file];
}

// ---- pad binding: per pad, swap inside that pad ----
{
  let r = C.bindPad(C.defaults(), 1, 'j', P.BTN.Y);
  assert.deepStrictEqual(r.cfg.pads[1].j, [P.BTN.Y]);
  assert.deepStrictEqual(r.cfg.pads[1].p, [P.BTN.LT, P.BTN.RT], 'Y left POWER');
  assert.deepStrictEqual(r.cfg.pads[0], C.defaults().pads[0], 'other pads untouched');
  r = C.bindPad(C.defaults(), 0, 'j', P.BTN.START);
  assert.deepStrictEqual(r.cfg.pads[0].start, [P.BTN.A], 'START left empty takes A: swapped');
}

// ---- reset: keyboard tabs reset both layouts, pad tabs one pad ----
{
  let cfg = C.bindKey(C.defaults(), 'k2', 'a', 'KeyJ').cfg;
  cfg = C.bindPad(cfg, 2, 'a', P.BTN.Y).cfg;
  cfg.dz[2] = 0.35;
  const k = C.reset(cfg, 'k1');
  assert.deepStrictEqual(k.keys, C.defaults().keys);
  assert.deepStrictEqual(k.pads[2].a, [P.BTN.Y, P.BTN.RB], 'keyboard reset leaves pads');
  const p = C.reset(cfg, 'gp2');
  assert.deepStrictEqual(p.pads[2], C.defaults().pads[2]);
  assert.strictEqual(p.dz[2], 0.2);
  assert.deepStrictEqual(p.keys.k2.a, ['KeyJ', 'Numpad1', 'KeyK'], 'pad reset leaves keys');
}

// ---- storage: round trip, junk, throwing storage ----
{
  const store = memStore();
  let cfg = C.bindKey(C.defaults(), 'k1', 'a', 'KeyJ').cfg;
  cfg = C.bindPad(cfg, 0, 'j', P.BTN.Y).cfg;
  cfg.dz[0] = 0.3;
  assert.strictEqual(C.save(cfg, store), true);
  assert.ok(store.m.has('sproto-coop-battle.controls.v1'), 'game-specific key');
  assert.deepStrictEqual(C.load(store), cfg);
  store.setItem(C.STORE_KEY, '{not json');
  assert.deepStrictEqual(C.load(store), C.defaults());
  store.setItem(C.STORE_KEY, JSON.stringify({ keys: { k1: { a: ['Escape'] }, k2: 7 }, pads: [{ a: [99] }, 'x'], dz: [9, 0.1, -1, 'a'] }));
  const junk = C.load(store);
  assert.deepStrictEqual(junk.keys, C.defaults().keys);
  assert.deepStrictEqual(junk.pads, C.defaults().pads);
  assert.deepStrictEqual(junk.dz, [0.2, 0.1, 0.2, 0.2]);
  const broken = { getItem() { throw new Error('denied'); }, setItem() { throw new Error('denied'); } };
  assert.deepStrictEqual(C.load(broken), C.defaults());
  assert.strictEqual(C.save(cfg, broken), false);
  assert.strictEqual(C.save(cfg, null), false);
}

// ---- applied live: the input layer reports the new bindings ----
{
  C.apply(C.bindKey(C.defaults(), 'k1', 'a', 'KeyJ').cfg);
  down('KeyJ'); assert.strictEqual(I.read('k1').a, 1, 'J attacks'); up('KeyJ');
  down('KeyF'); assert.strictEqual(I.read('k1').a, 0, 'F does not'); up('KeyF');
  I.endFrame();
  down('KeyJ'); assert.strictEqual(I.pressed('k1').ok, 1, 'J confirms in menus too'); up('KeyJ');
  I.endFrame();

  let cfg = C.bindPad(C.defaults(), 0, 'j', P.BTN.Y).cfg;
  cfg.dz[0] = 0.5;
  C.apply(cfg);
  pads[0] = pad([]); I.poll(0); // connect (latch)
  pads[0] = pad([P.BTN.Y]); I.poll(16);
  assert.strictEqual(I.read('gp0').j, 1, 'Y jumps on pad 1');
  pads[0] = pad([P.BTN.A]); I.poll(32);
  assert.strictEqual(I.read('gp0').j, 0, 'A no longer jumps');
  assert.strictEqual(I.pressed('gp0').ok, 1, 'A is still OK in menus');
  pads[0] = Object.assign(pad([]), { axes: [0.45, 0] }); I.poll(48);
  assert.strictEqual(I.read('gp0').r, 0, 'inside the 50% dead zone');
  C.apply(C.defaults());
  I.poll(64);
  assert.strictEqual(I.read('gp0').r, 1, 'the default 20% dead zone moves');

  // Press-to-bind reads raw pad edges; a button held when capture starts does not count.
  pads[0] = pad([P.BTN.A]); I.poll(80);
  assert.strictEqual(C.rawEdge(0), -1, 'priming');
  pads[0] = pad([P.BTN.A, P.BTN.LB]); I.poll(96);
  assert.strictEqual(C.rawEdge(0), P.BTN.LB);
  assert.strictEqual(C.rawEdge(0), -1, 'one edge');

  // A key swallowed after binding is ignored until released, auto-repeat included.
  down('KeyF'); I.swallow('KeyF');
  I.keyDown({ code: 'KeyF', repeat: true, target: null });
  assert.strictEqual(I.read('k1').a, 0, 'swallowed');
  up('KeyF'); down('KeyF');
  assert.strictEqual(I.read('k1').a, 1, 'works again after release');
  up('KeyF');
}

assert.strictEqual(C.keyLabel('KeyF'), 'F');
assert.strictEqual(C.keyLabel('Comma'), ',');
assert.strictEqual(C.keyLabel('Numpad1'), 'NUM 1');
assert.strictEqual(C.keyLabel('ArrowLeft'), 'LEFT');
assert.strictEqual(C.padLabel(P.BTN.RB), 'RB');
console.log('controls ok');
