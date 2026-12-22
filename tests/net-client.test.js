// public/js/net.js: the host's store of guest inputs and a guest's checks on what a host sends.
'use strict';
const assert = require('assert');
globalThis.window = globalThis;
require('../public/js/manifest.js');
const S = require('../public/js/sim.js');
require('../public/js/ai.js');
const Net = require('../public/js/net.js');
const manifest = globalThis.MANIFEST;
const KNOWN = { fighters: manifest.fighters.length, bosses: manifest.bosses.length, weapons: S.WEAPONS.length, foeWeapons: S.ENEMY_WEAPONS.length };

// ---- guest inputs on the host ----
{
  const R = Net.remoteInputs(), A = 16, RIGHT = 2;
  R.set(5, { k1: RIGHT }, 0);
  assert.strictEqual(R.read(5, 'k1', 10), RIGHT);
  assert.strictEqual(R.read(5, 'k1', 900), RIGHT, 'a short gap keeps the input');
  assert.strictEqual(R.read(5, 'k1', 1500), 0, 'a silent guest stops walking');
  R.set(5, { k1: RIGHT }, 1600);
  assert.strictEqual(R.read(5, 'k1', 1610), RIGHT, 'and walks again once it is heard');
  // A press and its release between two steps still count once.
  R.set(5, { k1: A }, 2000); R.set(5, { k1: 0 }, 2001);
  assert.deepStrictEqual([1, 2, 3].map(() => R.read(5, 'k1', 2002)), [A, 0, 0]);
  // Released and pressed again between two steps: the sim must see the gap.
  R.set(5, { k1: A }, 2100); assert.strictEqual(R.read(5, 'k1', 2101), A);
  R.set(5, { k1: 0 }, 2102); R.set(5, { k1: A }, 2103);
  assert.deepStrictEqual([1, 2, 3].map(() => R.read(5, 'k1', 2104)), [0, A, A]);
  // The release may also be a message that no longer names the device.
  R.set(5, {}, 2150); R.read(5, 'k1', 2151);
  R.set(5, { k1: A }, 2160); R.set(5, {}, 2161);
  assert.deepStrictEqual([1, 2].map(() => R.read(5, 'k1', 2162)), [A, 0]);
  R.set(5, { k2: A }, 2200);
  assert.strictEqual(R.read(5, 'k1', 2201), 0, 'a device the guest no longer plays is idle');
  R.drop(5); assert.strictEqual(R.read(5, 'k2', 2201), 0);
}

// ---- real snapshots pass, in every stage and through a boss fight ----
const json = v => JSON.parse(JSON.stringify(v));
const kinds = new Set();
let real = null;
const seats = S.partySlots(manifest).map((s, i) => ({ ...s, ctrl: i ? 'cpu' : 'local', owner: 0, name: 'P' + i }));
for (let si = 0; si < KNOWN.bosses; si++) {
  const sim = S.create(seats, 7 + si, si, {});
  S.toggleGod(sim);
  for (let t = 0; t < 5400; t++) {
    const p = sim.players[0];
    p.in = { l: 0, r: t % 90 < 60 ? 1 : 0, u: 0, d: 0, a: t % 12 < 3 ? 1 : 0, j: 0, s: t % 200 === 0 ? 1 : 0, p: 0 };
    S.step(sim); sim.events.length = 0;
    if (t % 20) continue;
    const s = json(S.snapshot(sim));
    assert.ok(Net.snapshotOk(s, KNOWN), 'stage ' + (si + 1) + ' tick ' + t);
    for (const k of ['enemies', 'projs', 'items', 'fx', 'hz']) if (s[k].length) kinds.add(k);
    if (s.boss) { kinds.add('boss'); real = s; }
  }
}
assert.ok(real && kinds.has('enemies') && kinds.has('projs') && kinds.has('fx'), 'the run covered ' + [...kinds]);

// ---- broken ones do not ----
const bad = (what, change) => { const s = json(real); change(s); assert.ok(!Net.snapshotOk(s, KNOWN), what); };
assert.ok(!Net.snapshotOk({}, KNOWN) && !Net.snapshotOk(null, KNOWN) && !Net.snapshotOk([], KNOWN));
bad('players null', s => { s.players = null; });
bad('a null player', s => { s.players[1] = null; });
bad('five players', s => { s.players.push(s.players[0]); });
bad('stage 99', s => { s.si = 99; });
bad('stage as text', s => { s.si = '__proto__'; });
bad('boss 99', s => { s.boss.bi = 99; });
bad('banner text object', s => { s.banner = { text: {}, sub: 5, t: 90 }; });
bad('fighter 9999', s => { s.players[1].f = 9999; });
bad('null enemies', s => { s.enemies = Array(5000).fill(null); });
bad('endless hazard', s => { s.hz = [{ id: 1, y: 10, x0: 0, x1: 1e12, t: 10, l: 60, hf: 10 }]; });
bad('huge number', s => { s.camX = 1e15; });
bad('player weapon 99', s => { s.players[1].w = 99; });
bad('boss phase 5', s => { s.boss.ph = 5; });
bad('an effect of boss 99', s => { s.fx = [{ id: 1, k: 'boom', x: 1, y: 1, z: 0, t: 1, bi: 99, ph: 0 }]; });
bad('enemy weapon 99', s => { s.enemies = [{ id: 1, f: 0, w: 99, x: 1, y: 1, z: 0, fc: 1, st: 'idle', t: 0, hp: 1, mh: 1, d: 0 }]; });
bad('a hazard drawn in steps of nothing', s => { s.hz = [{ id: 1, y: 10, x0: 0, x1: 100, t: 10, l: 60, hf: 0 }]; });
bad('long text', s => { s.players[0].n = 'W'.repeat(30000); });
const row = { fid: 0, weapon: 0, classId: 'fighter', ctrl: 'cpu', owner: 0, dev: '', label: '' };
assert.ok(Net.slotsOk([row, row, row, { ...row, ctrl: 'remote', owner: 9, dev: 'k1', label: 'Guest · Keys WASD' }], KNOWN));
for (const change of [null, { fid: 9999 }, { ctrl: 'boss' }, { label: { a: 1 } }, { label: 'W'.repeat(30000) }]) {
  assert.ok(!Net.slotsOk([row, row, row, change && { ...row, ...change }], KNOWN), JSON.stringify(change).slice(0, 60));
}
console.log('net client: guest inputs and host message checks ok');
