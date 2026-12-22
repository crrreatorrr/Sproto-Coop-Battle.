// Seat ownership, banked rejects, and ingress limits. No Ticket mint path.
'use strict';

const assert = require('assert');
const fs = require('fs');
const path = require('path');

globalThis.window = globalThis;
require('../public/js/manifest.js');
const Sim = require('../public/js/sim.js');
require('../public/js/ai.js');
require('../public/js/net-protocol.js');

const src = fs.readFileSync(path.join(__dirname, '..', 'public', 'js', 'net-protocol.js'), 'utf8');
assert.ok(!/earnTickets|apply_event|mintTicket|score\.submit/.test(src));
assert.ok(!CoopProtocol.earn && !CoopProtocol.mint && !CoopProtocol.settle);
assert.strictEqual(CoopProtocol.LIMITS.loopHz, 20);
assert.strictEqual(CoopProtocol.LIMITS.substeps, 3);
assert.strictEqual(CoopProtocol.LIMITS.simHz, 60);
assert.strictEqual(CoopProtocol.LIMITS.snapshotHz, 10);
assert.ok(CoopProtocol.LIMITS.snapshotMaxHz <= 15 && CoopProtocol.LIMITS.snapshotMaxHz >= 10);
assert.strictEqual(CoopProtocol.LIMITS.maxStateBytes, Sim.MAX_STATE_BYTES);
assert.strictEqual(CoopProtocol.LIMITS.maxSeats, 4);
assert.strictEqual(CoopProtocol.LIMITS.reconnectGraceMs, 15000);

const manifest = CoopProtocol.contentManifest(MANIFEST);
assert.strictEqual(manifest.stages.length, MANIFEST.bosses.length);
assert.ok(manifest.stages.every(stage => stage.oneClear && stage.phaseCount === MANIFEST.bosses[stage.index].phases.length && stage.canonicalBossId && stage.length > 0));
assert.deepStrictEqual(manifest.stages.map(stage => stage.canonicalBossId).filter((id, i, all) => all.indexOf(id) === i).length, MANIFEST.bosses.length);
assert.strictEqual(manifest.gameId, 'sproto-coop-battle');

function banked(seed) {
  const made = CoopProtocol.createMatch({ mode: 'banked', seed: seed || 42, matchId: 'm' });
  assert.strictEqual(made.ok, true);
  return made.session;
}
function buttons(mask) {
  return CoopProtocol.unpackMask(mask);
}

{
  const session = banked();
  assert.strictEqual(session.state.stageIdx, 0);
  assert.strictEqual(session.state.god, false);
  assert.deepStrictEqual(CoopProtocol.command(session, { t: 'god' }, 0), { ok: false, reason: 'rejected' });
  assert.strictEqual(session.state.god, false);
  assert.deepStrictEqual(CoopProtocol.command(session, { t: 'stage', index: 5 }, 0), { ok: false, reason: 'rejected' });
  assert.strictEqual(session.state.stageIdx, 0);
  assert.deepStrictEqual(CoopProtocol.command(session, { t: 'state', state: { mode: 'victory' } }, 0), { ok: false, reason: 'rejected' });
  assert.deepStrictEqual(CoopProtocol.command(session, { t: 'earn', amount: 20 }, 0), { ok: false, reason: 'rejected' });
  assert.deepStrictEqual(CoopProtocol.command(session, { t: 'score', value: 1 }, 0), { ok: false, reason: 'rejected' });
  assert.strictEqual(session.state.mode, 'play');
  assert.deepStrictEqual(CoopProtocol.createMatch({ mode: 'banked', seed: 5, stage: 4 }), { ok: false, reason: 'stage' });
  const facts = CoopProtocol.terminalFacts(session);
  assert.strictEqual(facts.tickets, 0);
  assert.strictEqual(facts.scoreSubmitted, 0);
  assert.strictEqual(facts.canonicalBossId, manifest.stages[0].canonicalBossId);
  console.log('banked rejects god, stage select, state writes, earn, and score');
}

{
  const made = CoopProtocol.createMatch({ mode: 'practice', seed: 9, stage: 2, matchId: 'practice' });
  assert.strictEqual(made.ok, true);
  assert.strictEqual(made.session.state.stageIdx, 2);
  const on = CoopProtocol.command(made.session, { t: 'god' }, 0);
  assert.strictEqual(on.ok, true);
  assert.strictEqual(made.session.state.god, true);
  CoopProtocol.command(made.session, { t: 'god' }, 0);
  assert.strictEqual(made.session.state.god, false);
  const staged = CoopProtocol.command(made.session, { t: 'stage', index: 7 }, 0);
  assert.strictEqual(staged.ok, true);
  assert.strictEqual(made.session.state.stageIdx, 7);
  assert.deepStrictEqual(CoopProtocol.command(made.session, { t: 'state', state: { hp: 1 } }, 0), { ok: false, reason: 'rejected' });
  const direct = Sim.create([{ fid: 0, weapon: 0, ctrl: 'local' }, { fid: 1, weapon: 1, ctrl: 'cpu' }, { fid: 2, weapon: 2, ctrl: 'cpu' }, { fid: 3, weapon: 3, ctrl: 'cpu' }, { fid: 4, weapon: 4, ctrl: 'cpu' }, { fid: 5, weapon: 5, ctrl: 'cpu' }], 3);
  Sim.toggleGod(direct);
  assert.strictEqual(direct.god, true);
  console.log('practice god and stage select still apply; state replacement does not');
}

{
  const mask = CoopProtocol.packMask({ l: 1, r: 0, u: 1, d: 0, a: 1, j: 0, s: 1, p: 1 });
  assert.strictEqual(mask, 1 | 4 | 16 | 64 | 128);
  assert.deepStrictEqual(buttons(mask), { l: 1, r: 0, u: 1, d: 0, a: 1, j: 0, s: 1, p: 1 });
}

function seat(session, slot, device, generation) {
  const result = CoopProtocol.assignSeat(session, { accountId: 'ken', generation: generation || 1, device: device, slot: slot });
  assert.strictEqual(result.ok, true, result.reason);
  return result;
}

{
  const session = banked();
  seat(session, 0, 'k1');
  const teammates = session.state.players.slice(1).map(p => p.fid);
  const pairs = MANIFEST.fighters.filter(f => f.paired);
  assert.strictEqual(pairs.length, 20);
  for (const pair of pairs) {
    const pick = { accountId: 'ken', generation: 1, slot: 0, fighter: pair.id };
    assert.strictEqual(CoopProtocol.selectLoadout(session, pick, 1).ok, true, pair.name);
    const { players } = CoopProtocol.snapshotEnvelope(session).state;
    assert.strictEqual(players.length, 4);
    assert.strictEqual(players[0].f, MANIFEST.fighters.indexOf(pair));
    assert.deepStrictEqual(players.slice(1).map(p => p.f), teammates);
    assert.strictEqual(session.seats.filter(s => s.human).length, 1);
  }
}

{
  const session = banked(11);
  const player = session.state.players[2];
  assert.ok(session.state.players.every(p => p.ctrl === 'cpu' && p.st === 'idle'));
  const items = session.state.items.map(item => item.id);
  const first = seat(session, 2, 'k1');
  assert.strictEqual(player.ctrl, 'local');
  assert.strictEqual(first.lives, 2, 'the first human in a seat gets a fresh Sproto');
  assert.strictEqual(player.st, 'idle');
  assert.ok(session.state.players.filter((p, i) => i !== 2).every(p => p.ctrl === 'cpu'), 'other seats keep their CPUs');
  player.hp = 17;
  player.lives = 1;
  player.powers = [0, 1];
  player.st = 'down';
  player.downT = 400;
  seat(session, 2, 'k1');
  assert.strictEqual(player.ctrl, 'local');
  assert.strictEqual(player.hp, 17, 'retaking a seat you hold resets nothing');
  assert.strictEqual(player.lives, 1);
  assert.deepStrictEqual(player.powers, [0, 1]);
  assert.strictEqual(player.downT, 400);
  assert.deepStrictEqual(session.state.items.map(item => item.id), items);
  const stale = CoopProtocol.releaseSeat(session, { accountId: 'ken', generation: 9, slot: 2 });
  assert.strictEqual(stale.ok, false);
  assert.strictEqual(player.ctrl, 'local');
  assert.strictEqual(player.lives, 1);
  const released = CoopProtocol.releaseSeat(session, { accountId: 'ken', generation: 1, slot: 2 });
  assert.strictEqual(released.ok, true);
  assert.strictEqual(player.ctrl, 'cpu', 'a CPU takes over the released seat');
  assert.strictEqual(player.st, 'down');
  assert.strictEqual(player.hp, 17);
  assert.strictEqual(player.lives, 1);
  assert.deepStrictEqual(player.powers, [0, 1]);
  assert.deepStrictEqual(session.state.items.map(item => item.id), items);
  seat(session, 2, 'k1', 2);
  assert.strictEqual(player.hp, 17);
  assert.strictEqual(player.lives, 1);
  assert.strictEqual(player.ctrl, 'local');
  assert.strictEqual(player.st, 'down', 'a Sproto that left while down comes back down');
  assert.strictEqual(player.downT, 400);
  const old = CoopProtocol.acceptInput(session, input(session, 1, 1, 1), 10);
  assert.strictEqual(old.reason, 'owner');
  const fresh = CoopProtocol.acceptInput(session, input(session, 1, 2, 1), 10);
  assert.strictEqual(fresh.ok, true);
  // Leaving and retaking a seat never refreshes spawn protection.
  player.inv = 0;
  assert.strictEqual(CoopProtocol.releaseSeat(session, { accountId: 'ken', generation: 2, slot: 2 }).ok, true);
  seat(session, 2, 'k1', 3);
  assert.strictEqual(player.inv, 0, 'a returning Sproto keeps the invulnerability it left with');
  // A dead Sproto still gets the next stage's recovery under CPU control.
  Object.assign(player, { lives: 0, dead: true, hp: 0, st: 'dead' });
  assert.strictEqual(CoopProtocol.releaseSeat(session, { accountId: 'ken', generation: 3, slot: 2 }).ok, true);
  Sim.startStage(session.state, 1);
  assert.strictEqual(player.ctrl, 'cpu');
  seat(session, 2, 'k1', 4);
  assert.strictEqual(player.st, 'idle');
  assert.strictEqual(player.lives, 1);
  assert.strictEqual(player.hp, Math.round(Sim.classOf(player).hp * 0.6));
  assert.ok(session.state.players.filter((p, i) => i !== 2).every(p => p.ctrl === 'cpu'), 'CPU teammates persist across stages');
  console.log('join, release, and generation takeover keep lives and items');
}

function input(session, seq, generation, mask, extra) {
  return Object.assign({
    t: 'input',
    accountId: 'ken',
    generation: generation,
    seq: seq,
    frame: session.state.t + 1,
    seats: [{ slot: 2, device: 'k1', mask: mask }],
  }, extra || {});
}

{
  const session = banked(15);
  seat(session, 2, 'k1');
  const t0 = session.state.t;
  assert.strictEqual(CoopProtocol.acceptInput(session, input(session, 1, 1, NaN), 20).reason, 'nan');
  assert.strictEqual(CoopProtocol.acceptInput(session, input(session, 1, 1, 1, { frame: NaN }), 20).reason, 'nan');
  assert.strictEqual(CoopProtocol.acceptInput(session, input(session, 1, 1, 1, { frame: t0 }), 20).reason, 'stale');
  assert.strictEqual(CoopProtocol.acceptInput(session, input(session, 1, 1, 1, { frame: t0 + 4 }), 20).reason, 'future');
  assert.strictEqual(CoopProtocol.acceptInput(session, input(session, 1, 1, 1, { accountId: 'other' }), 20).reason, 'owner');
  assert.strictEqual(CoopProtocol.acceptInput(session, input(session, 1, 1, 1, { seats: [{ slot: 1, device: 'k1', mask: 1 }] }), 20).reason, 'owner');
  const fat = input(session, 1, 1, 1, { pad: 'x'.repeat(900) });
  assert.strictEqual(CoopProtocol.acceptInput(session, fat, 20).reason, 'oversized');
  assert.strictEqual(session.state.t, t0);
  assert.strictEqual(session.state.players[2].lives, 2);
  const badLoop = CoopProtocol.stepLoop(session, [input(session, 1, 1, 1, { frame: 9 }), null, null], 30);
  assert.strictEqual(badLoop.ok, false);
  assert.strictEqual(session.state.t, t0);
  let now = 1000;
  for (let n = 1; n <= 12; n++) {
    const stepped = CoopProtocol.stepLoop(session, [input(session, n, 1, n % 2), null, null], now);
    assert.strictEqual(stepped.ok, true, stepped.reason);
  }
  const limited = CoopProtocol.stepLoop(session, [input(session, 13, 1, 1), null, null], now);
  assert.strictEqual(limited.reason, 'rate');
  const dup = CoopProtocol.stepLoop(session, [input(session, 12, 1, 1), null, null], now + 1000);
  assert.strictEqual(dup.reason, 'duplicate');
  const next = CoopProtocol.stepLoop(session, [input(session, 13, 1, 1), null, null], now + 1000);
  assert.strictEqual(next.ok, true, next.reason);
  console.log('rejected nan, stale, future, owner, oversized, rate, and duplicate');
}

{
  // A loop whose second frame fails restores seq and the rate buckets to their exact values from
  // before the loop (the first frame's seq and token are given back), and steps nothing.
  const session = banked(16);
  seat(session, 2, 'k1');
  assert.strictEqual(CoopProtocol.stepLoop(session, [input(session, 1, 1, 1), null, null], 500).ok, true);
  const seqBefore = JSON.stringify(session.seq), bucketsBefore = JSON.stringify(session.limiters), t = session.state.t;
  const good = input(session, 2, 1, 1), bad = input(session, 3, 1, 1, { frame: t + 2, seats: [{ slot: 2, device: 'k1', mask: 1.5 }] });
  const failed = CoopProtocol.stepLoop(session, [good, bad, null], 900);
  assert.strictEqual(failed.reason, 'mask');
  assert.strictEqual(JSON.stringify(session.seq), seqBefore);
  assert.strictEqual(JSON.stringify(session.limiters), bucketsBefore);
  assert.strictEqual(session.state.t, t);
  // The restored buckets are live: the next good loop spends from them and is not a duplicate.
  const again = CoopProtocol.stepLoop(session, [input(session, 2, 1, 1), null, null], 900);
  assert.strictEqual(again.ok, true, again.reason);
  assert.strictEqual(session.seq['ken#1'], 2);
  console.log('a failed loop restores seq and rate buckets exactly');
}

{
  const session = banked(19);
  const devices = ['k1', 'k2', 'gp0', 'gp1'];
  for (let i = 0; i < 4; i++) seat(session, i, devices[i]);
  assert.strictEqual(CoopProtocol.beginEncounter(session).ok, true);
  const seats = devices.map((device, slot) => ({ slot: slot, device: device, mask: 1 }));
  const stepped = CoopProtocol.stepLoop(session, [{
    t: 'input', accountId: 'ken', generation: 1, seq: 1, frame: 1, seats: seats,
  }, null, null], 50);
  assert.strictEqual(stepped.ok, true, stepped.reason);
  let facts = CoopProtocol.participationFacts(session);
  assert.strictEqual(facts.accounts.length, 1);
  assert.strictEqual(facts.accounts[0].slots.length, 4);
  assert.strictEqual(facts.accounts[0].eligible, 1);
  assert.strictEqual(facts.accounts[0].presentAtStart, 1);
  assert.strictEqual(facts.tickets, 0);
  const phase = session.state.boss;
  facts = CoopProtocol.participationFacts(session);
  assert.strictEqual(facts.canonicalBossId, manifest.stages[0].canonicalBossId);
  assert.ok(!phase || facts.accounts.length === 1);
  console.log('one account on four seats is one participation row');
}

{
  const session = banked(23);
  CoopProtocol.beginEncounter(session);
  for (let n = 0; n < 8; n++) {
    const stepped = CoopProtocol.stepLoop(session, [null, null, null], 10 + n);
    assert.strictEqual(stepped.ok, true);
  }
  seat(session, 0, 'k1');
  CoopProtocol.stepLoop(session, [{
    t: 'input', accountId: 'ken', generation: 1, seq: 1, frame: session.state.t + 1,
    seats: [{ slot: 0, device: 'k1', mask: 1 }],
  }, null, null], 80);
  const facts = CoopProtocol.participationFacts(session);
  assert.strictEqual(facts.accounts[0].presentAtStart, 0);
  assert.strictEqual(facts.accounts[0].eligible, 0);
  console.log('late join is not present at encounter start');
}

{
  const session = banked(29);
  seat(session, 0, 'k1');
  CoopProtocol.beginEncounter(session);
  const player = session.state.players[0];
  session.state.enemies = [];
  session.state.stage.waves.forEach(wave => { wave.done = true; wave.active = false; });
  session.state.players.forEach(other => { if (other.slot !== 0) { other.st = 'dead'; other.dead = true; } });
  player.st = 'down';
  player.hp = 0;
  player.downT = 8000;
  player.lives = 1; // no spare life: with one, the sim now brings the last human back at once (plan A3)
  for (let n = 0; n < 200; n++) {
    const stepped = CoopProtocol.stepLoop(session, [null, null, null], 200 + n);
    assert.strictEqual(stepped.ok, true);
  }
  const downed = CoopProtocol.participationFacts(session).accounts[0];
  assert.strictEqual(downed.afk, 0);
  assert.strictEqual(downed.eligible, 1);
  assert.ok(downed.downTicks > 0);
  console.log('a downed player is not marked AFK');
}

{
  const session = banked(31);
  seat(session, 0, 'k1');
  CoopProtocol.beginEncounter(session);
  session.state.enemies = [];
  session.state.stage.waves.forEach(wave => { wave.done = true; wave.active = false; });
  session.state.players.forEach(other => { if (other.slot !== 0) { other.st = 'dead'; other.dead = true; } });
  for (let n = 0; n < 200; n++) {
    const stepped = CoopProtocol.stepLoop(session, [null, null, null], 1);
    assert.strictEqual(stepped.ok, true, stepped.reason);
  }
  const idle = CoopProtocol.participationFacts(session).accounts[0];
  assert.strictEqual(idle.afk, 1);
  assert.strictEqual(idle.eligible, 0);
  assert.strictEqual(idle.nonNeutral, 0);
  const ended = CoopProtocol.endEncounter(session);
  assert.strictEqual(ended.tickets, 0);
  assert.strictEqual(session.encounter, null);
  console.log('sustained neutral input is AFK and ends with zero tickets');
}

{
  const cpu = banked(37);
  CoopProtocol.beginEncounter(cpu);
  CoopProtocol.stepLoop(cpu, [null, null, null], 1);
  assert.deepStrictEqual(CoopProtocol.participationFacts(cpu).accounts, []);
  console.log('cpu-only encounter has no eligible account');
}

// A seat that was out (dead) when the boss fell is not eligible for that boss, however active it
// was earlier; a seat that was only down is. Mid-stage seats never change the locked human count.
{
  const session = banked(41);
  seat(session, 0, 'k1');
  const bea = CoopProtocol.assignSeat(session, { slot: 1, accountId: 'acct-bea', device: 'k1', generation: 1 });
  assert.strictEqual(bea.ok, true);
  const cy = CoopProtocol.assignSeat(session, { slot: 2, accountId: 'acct-cy', device: 'k1', generation: 1 });
  assert.strictEqual(cy.ok, true);
  CoopProtocol.beginEncounter(session);
  const state = session.state;
  const row = id => CoopProtocol.participationFacts(session).accounts.find(a => a.accountId === id);
  const press = (frame, now) => CoopProtocol.stepLoop(session, [{ t: 'input', accountId: 'acct-bea', generation: 1, seq: frame, frame: state.t + 1, seats: [{ slot: 1, device: 'k1', mask: 16 }] }, null, null], now);
  assert.strictEqual(press(1, 10).ok, true); // bea is active: one input would defeat the AFK test
  for (let n = 0; n < 5; n++) CoopProtocol.stepLoop(session, [null, null, null], 20 + n);
  assert.strictEqual(row('acct-bea').eligible, 1, 'eligible while the fight is on');
  assert.strictEqual(row('acct-bea').out, 0);
  // bea is put out (second death), cy is merely down, ken stands. Then the boss falls.
  Object.assign(state.players[1], { st: 'dead', dead: true, lives: 0, hp: 0 });
  Object.assign(state.players[2], { st: 'down', hp: 0, downT: 500 });
  state.enemies = []; state.stage.waves.forEach(w => { w.done = true; w.active = false; });
  state.boss = { bi: 0, phase: 1, hp: 0, maxHp: 2600, x: state.camX + 400, y: 60, z: 0, face: -1, st: 'dead', t: 0, row: 0, w: 150, cycle: 0, flash: 0, tx: 0, ty: 0, hitCd: 0, adds: 0, arch: 0, addT: 0 };
  assert.strictEqual(row('acct-bea').eligible, 0, 'out on the very tick the boss fell: not eligible');
  for (let n = 0; n < 150 && state.mode !== 'clear'; n++) CoopProtocol.stepLoop(session, [null, null, null], 100 + n);
  assert.strictEqual(state.mode, 'clear');
  for (const [id, out, eligible] of [['ken', 0, 1], ['acct-bea', 1, 0], ['acct-cy', 0, 1]]) {
    assert.strictEqual(row(id).out, out, id + ' out');
    assert.strictEqual(row(id).eligible, eligible, id + ' eligible');
  }
  // The latch holds: the next stage brings bea back, but this boss's facts do not change.
  for (let n = 0; n < 120 && state.stageIdx === 0; n++) CoopProtocol.stepLoop(session, [null, null, null], 400 + n);
  assert.strictEqual(state.stageIdx, 1);
  assert.notStrictEqual(state.players[1].st, 'dead', 'bea returns for the next stage');
  assert.strictEqual(row('acct-bea').eligible, 0, 'still not eligible for the boss she was out for');
  const closed = CoopProtocol.endEncounter(session);
  assert.strictEqual(closed.accounts.find(a => a.accountId === 'acct-bea').eligible, 0);
  // A new encounter starts clean.
  CoopProtocol.beginEncounter(session);
  CoopProtocol.stepLoop(session, [null, null, null], 900);
  assert.strictEqual(row('acct-bea').out, 0);
  assert.strictEqual(row('acct-bea').eligible, 1);
  console.log('a seat that was out for the kill is not eligible for that boss');
}

// SCB-L6: the size limits are bytes, so text outside ASCII counts at its UTF-8 size.
{
  const session = banked(141);
  seat(session, 2, 'k1');
  const padded = text => input(session, 1, 1, 1, { note: text });
  const room = CoopProtocol.LIMITS.maxInputBytes - Buffer.byteLength(JSON.stringify(padded('')));
  for (const [char, bytes] of [['a', 1], ['\u00e9', 2], ['\u6f22', 3], ['\ud83d\ude00', 4]]) {
    const fits = padded(char.repeat(Math.floor(room / bytes)));
    assert.ok(Buffer.byteLength(JSON.stringify(fits)) <= CoopProtocol.LIMITS.maxInputBytes);
    const over = padded(char.repeat(Math.floor(room / bytes) + 1));
    assert.ok(Buffer.byteLength(JSON.stringify(over)) > CoopProtocol.LIMITS.maxInputBytes);
    assert.strictEqual(CoopProtocol.acceptInput(session, over, 10).reason, 'oversized', bytes + '-byte characters over the limit');
    session.seq = {};
    assert.strictEqual(CoopProtocol.acceptInput(session, fits, 10).ok, true, bytes + '-byte characters inside the limit');
  }
  assert.strictEqual(CoopProtocol.splitInputBatch({ t: 'inputs', batch: [padded('\u6f22'.repeat(700))] }).reason, 'oversized');
  console.log('payload limits count UTF-8 bytes');
}

// SCB-L7: a seat never goes back to an older connection of its account, on any of its seats.
{
  const session = banked(43);
  seat(session, 0, 'k1', 5);
  const claim = (slot, device, generation) => CoopProtocol.assignSeat(session, { slot, accountId: 'ken', device, generation });
  const before = JSON.stringify(session.seats);
  assert.deepStrictEqual(claim(0, 'k1', 2), { ok: false, reason: 'owner' });
  assert.deepStrictEqual(claim(1, 'k2', 4), { ok: false, reason: 'owner' }, 'nor through a second device');
  assert.strictEqual(JSON.stringify(session.seats), before, 'a refused claim changes no seat');
  assert.strictEqual(claim(0, 'k1', 5).ok, true, 'the same connection may ask again');
  assert.strictEqual(claim(1, 'k2', 6).ok, true, 'a newer one takes over');
  assert.deepStrictEqual(session.seats.slice(0, 2).map(s => s.generation), [6, 6]);
  assert.strictEqual(CoopProtocol.assignSeat(session, { slot: 2, accountId: 'bea', device: 'k1', generation: 1 }).ok, true, 'other accounts count separately');
  // A released seat has no owner, so a new match-long count may start again.
  for (const slot of [0, 1]) assert.strictEqual(CoopProtocol.releaseSeat(session, { slot, accountId: 'ken', generation: 6 }).ok, true);
  assert.strictEqual(claim(0, 'k1', 1).ok, true);
  console.log('a seat refuses an older connection generation');
}

console.log('protocol ok');
