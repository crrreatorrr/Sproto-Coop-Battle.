'use strict';

const assert = require('node:assert/strict');
globalThis.window = globalThis;
require('../public/js/manifest.js');
const Sim = require('../public/js/sim.js');
require('../public/js/ai.js');
const Protocol = require('../public/js/net-protocol.js');

{
  const { session } = Protocol.createMatch({ mode: 'banked', seed: 14 });
  const { players } = session.state;
  assert.deepEqual(players.map(player => player.ctrl), ['cpu', 'cpu', 'cpu', 'cpu']);
  assert.deepEqual(players.map(player => player.classId), ['fighter', 'mage', 'healer', 'ranged']);
  const leader = { accountId: 'leader', device: 'k1', generation: 3 };
  const guest = { accountId: 'guest', device: 'k1', generation: 3 };
  assert.ok(Protocol.assignSeat(session, { ...leader, slot: 0 }).ok);
  assert.ok(Protocol.assignSeat(session, { ...guest, slot: 3 }).ok);

  const config = { slot: 1, classId: 'ranged', fighter: globalThis.MANIFEST.fighters[4].id };
  assert.equal(Protocol.selectCpuLoadout(session, { ...guest, ...config }, 1).reason, 'owner');
  assert.equal(Protocol.selectCpuLoadout(session, { ...leader, ...config, generation: 2 }, 1).reason, 'owner');
  assert.equal(Protocol.selectCpuLoadout(session, { ...leader, ...config, slot: 3 }, 1).reason, 'occupied');
  assert.equal(Protocol.parseCpuLoadouts({ 1: { classId: 'ranged', hp: 900 } }).reason, 'loadout');
  assert.equal(Protocol.parseCpuLoadouts({ 4: { classId: 'ranged' } }).reason, 'loadout');
  const locked = Sim.WEAPONS[Sim.weaponChoices('ranged', 2)[1]].id;
  assert.equal(Protocol.selectCpuLoadout(session, { ...leader, ...config, weapon: locked }, 1).reason, 'weapon_locked');
  assert.ok(Protocol.selectCpuLoadout(session, { ...leader, ...config, weapon: locked }, 2).ok);
  assert.equal(players[1].classId, 'ranged');
  assert.equal(players[1].fid, 4);
  assert.equal(players[1].hp, Sim.maxHp(players[1]));

  Sim.step(session.state);
  assert.equal(Protocol.selectCpuLoadout(session, { ...leader, ...config }, 2).reason, 'phase');
  Object.assign(players[1], { hp: 27, lives: 1, abilityCd: 72, inv: 0 });
  const dropIn = { accountId: 'drop-in', device: 'k1', generation: 1, slot: 1 };
  assert.ok(Protocol.assignSeat(session, dropIn, 1).ok);
  assert.equal(players[1].ctrl, 'local');
  assert.equal(Sim.WEAPONS[players[1].weapon].tier, 1);
  assert.ok(Protocol.releaseSeat(session, dropIn).ok);
  assert.equal(players[1].ctrl, 'cpu');
  assert.deepEqual([players[1].hp, players[1].lives, players[1].abilityCd, players[1].inv], [27, 1, 72, 0]);
}

{
  const slots = Sim.partySlots();
  slots[0].ctrl = 'local';
  const state = Sim.create(slots, 16, 0, { cpuParty: true });
  state.stage.waves = [];
  state.items = [];
  const [human, mage, healer, ranged] = state.players;
  Object.assign(human, { x: 96, y: 55, hp: 38 });
  Object.assign(healer, { x: 180, y: 55 });
  for (const shooter of [mage, ranged]) Object.assign(shooter, { x: 140, y: 55 });
  state.enemies.push({
    id: state.nextId++, x: 245, y: 55, z: 0, vx: 0, vy: 0, vz: 0, face: -1,
    fid: 0, weapon: 0, st: 'idle', t: 0, hp: 1000, maxHp: 1000, hs: 1000,
  });
  const casts = new Set();
  for (let i = 0; i < 160; i++) {
    Sim.step(state);
    for (const projectile of state.projs) casts.add(projectile.owner);
  }
  assert.ok(human.hp > 38 && healer.abilityCd > 0, 'the CPU healer treats the wounded human');
  assert.ok(casts.has(mage.slot) && casts.has(ranged.slot), 'ranged CPUs use their class projectiles');
  assert.equal(Sim.humansOf(state), 1, 'teammates do not increase encounter difficulty');
  human.idle = Sim.IDLE_AFTER;
  for (let i = 0; i < 100; i++) Sim.step(state);
  assert.ok(state.players.slice(1).every(p => !p.in.a && !p.in.p && !p.in.l && !p.in.r), 'CPU teammates stop fighting or advancing for an idle human');
  Object.assign(human, { hp: 0, lives: 0, st: 'dead', dead: true });
  Sim.step(state);
  assert.equal(state.mode, 'gameover', 'standing CPUs cannot keep the run alive after the last human runs out of lives');
}

// SCB-M4: a human who was just playing and is now down still counts as present, so the CPUs fight on.
function downedParty(idle) {
  const slots = Sim.partySlots();
  slots[0].ctrl = 'local';
  const state = Sim.create(slots, 16, 0, { cpuParty: true });
  state.stage.waves = [];
  state.items = [];
  state.players.forEach((p, k) => Object.assign(p, { x: 200 + k * 40, y: 30 + k * 15, inv: 0 }));
  const human = state.players[0];
  Object.assign(human, { st: 'down', hp: 0, downT: Sim.DOWN_TICKS, npcRevived: true, lives: 2, idle });
  const foes = [420, 440].map(x => ({ id: state.nextId++, x, y: 50, z: 0, vx: 0, vy: 0, vz: 0, face: -1,
    fid: 0, weapon: 0, st: 'walk', t: 0, cd: 0, hp: 60, maxHp: 60, inv: 0, offX: 0, offY: 0 }));
  state.enemies.push(...foes);
  return { state, human, foes };
}
{
  const { state, human, foes } = downedParty(20);
  for (let i = 0; i < 590; i++) Sim.step(state);
  assert.equal(human.st, 'down');
  assert.ok(foes.every(e => e.hp <= 0), 'CPU teammates keep fighting while an active human is down');

  // With no Shadow left they wait beside the downed human instead of walking off to the next wave.
  const calm = downedParty(20);
  calm.state.enemies = [];
  for (let i = 0; i < 500; i++) Sim.step(calm.state);
  assert.ok(calm.state.players.slice(1).every(p => p.x < calm.human.x + 180), 'CPUs stay near the downed human');

  const away = downedParty(Sim.IDLE_AFTER);
  for (let i = 0; i < 590; i++) {
    Sim.step(away.state);
    assert.ok(away.state.players.slice(1).every(p => !p.in.a && !p.in.p && !p.in.l && !p.in.r), 'a human who was idle before going down is still absent');
  }

  // A human who plays and then leaves for good: the CPUs' fighting on their behalf is bounded.
  const slots = Sim.partySlots();
  slots[0].ctrl = 'local';
  const gone = Sim.create(slots, 21, 0, { cpuParty: true });
  let last = 0;
  for (let i = 0; i < 60 * 60 * 10 && gone.mode === 'play'; i++) {
    gone.players[0].in = { l: 0, r: gone.t < 400 ? 1 : 0, u: 0, d: 0, a: 0, j: 0, s: 0, p: 0 };
    Sim.step(gone);
    if (gone.players.slice(1).some(p => p.in.a)) last = gone.t;
  }
  assert.equal(gone.mode, 'gameover', 'an absent human does not keep the run open');
  assert.ok(last < 400 + Sim.IDLE_AFTER + 4 * (Sim.DOWN_TICKS + Sim.REVIVE_TICKS), 'CPUs stop attacking for a human who left: ' + last);

  // Out of lives: the run ends at once, whether or not CPUs still stand.
  const out = downedParty(20);
  Object.assign(out.human, { lives: 1, downT: 1 });
  Sim.step(out.state);
  assert.equal(out.state.mode, 'gameover', 'the last human bleeding out on their last life ends the run');
}

// SCB-L1: a CPU Fighter keeps attacking a boss that stands at the back or front edge of the belt.
for (const slot of [0, 1]) for (const lane of [0, Sim.DEPTH]) {
  const state = Sim.create(Array.from({ length: Sim.SLOTS }, (_, i) => ({ fid: i, classId: 'fighter', weapon: 0, ctrl: i === 3 ? 'local' : 'cpu' })), 3, 0, { cpuParty: true });
  state.stage.waves = [];
  state.items = [];
  state.players.forEach(p => { if (p.slot !== slot && p.slot !== 3) Object.assign(p, { st: 'dead', dead: true, lives: 0 }); });
  const cpu = state.players[slot], human = state.players[3];
  Object.assign(cpu, { x: 300, y: 60 });
  state.boss = { bi: 0, phase: 1, hp: 4e5, maxHp: 1e6, x: 420, y: lane, z: 0, face: -1, st: 'idle', t: 0, row: 0, w: 150, cycle: 0, flash: 0, tx: 0, ty: 0, hitCd: 0, adds: 0, arch: 0, addT: 0 };
  let swings = 0, was = '';
  for (let i = 0; i < 1200; i++) {
    Object.assign(human, { x: 200, y: lane, idle: 0, inv: 99 });
    Object.assign(state.boss, { x: 420, y: lane, st: 'idle', t: 0, rear: 0 });
    cpu.inv = 99;
    Sim.step(state);
    if (cpu.st === 'attack' && was !== 'attack') swings++;
    was = cpu.st;
  }
  assert.ok(swings >= 8, 'CPU Fighter in seat ' + (slot + 1) + ' attacks a boss at lane ' + lane + ': ' + swings);
}

console.log('CPU party selection, seat transfers, and class behavior ok');
