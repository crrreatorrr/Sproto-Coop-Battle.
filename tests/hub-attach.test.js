// NetHub.attach: once main.js has let go of a banked controller (MAIN MENU, Esc, a new practice
// run, an account change), that controller's late updates must not move the app back into the
// match, and a hub that went dark must not keep its realtime socket open.
'use strict';

const assert = require('assert');
const path = require('path');

global.window = global;
const NetHub = require(path.join(__dirname, '..', 'public/js/net-hub.js'));
const wait = ms => new Promise(resolve => setTimeout(resolve, ms));

function fakeHub(opts) {
  opts = opts || {};
  const handle = {
    send() {}, onMessage(fn) { this.m = fn; }, onClose(fn) { this.c = fn; },
    async leave() { await wait(20); },
  };
  const rt = {
    disconnects: 0,
    async rpc(id) {
      await wait(10);
      if (id === 'coop.version') return opts.version || { enabled: true, protocol: NetHub.PROTOCOL, fingerprint: NetHub.FINGERPRINT };
      if (id === 'coop.room_create') return { code: 'ABCDEFGHJKLM', matchId: 'm1' };
      return {};
    },
    async joinMatch() { return handle; },
    async connect() {},
    disconnect() { rt.disconnects++; },
    addMatchmaker() {}, removeMatchmaker() {},
  };
  global.SPROTO_COOP_REALTIME = () => rt;
  return { rt, handle };
}

function welcome(handle) {
  handle.m({
    opCode: NetHub.OP.WELCOME, generation: 1, yours: ['k1'], phase: 'playing',
    seats: [{ slot: 0, accountId: 'acct', device: 'k1', human: 1 }],
    snapshot: { state: { players: [] }, tick: 5 },
  });
}

(async () => {
  // MAIN MENU / Esc from a live server run: leave() finishes a round trip later.
  {
    const { handle } = fakeHub();
    const app = { slots: [], role: 'banked', screen: 'lobby' };
    const ctl = NetHub.attach(app, {});
    ctl.claim('k1');
    await ctl.createRoom();
    welcome(handle);
    assert.strictEqual(app.screen, 'game');
    ctl.leave(); app.authority = null; app.role = 'local'; app.screen = 'title'; app.sim = null; // main.js leaveLobby
    await wait(120);
    assert.strictEqual(app.screen, 'title', 'a controller main.js let go of pulled the title back into the match');
    console.log('leaving a server run stays on the title');
  }

  // START: new practice run (abandonBanked) keeps its own practice seats.
  {
    const { handle } = fakeHub();
    const app = { slots: [], role: 'banked', screen: 'lobby' };
    const ctl = NetHub.attach(app, {});
    ctl.claim('k1');
    await ctl.createRoom();
    welcome(handle);
    ctl.abandonToPractice();
    const practice = [{ ctrl: 'local', owner: 0, dev: 'k1' }, { ctrl: 'cpu' }, { ctrl: 'cpu' }, { ctrl: 'cpu' }];
    Object.assign(app, { authority: null, role: 'local', sim: null, snap: null, screen: 'lobby', slots: practice });
    await wait(120);
    assert.strictEqual(app.slots, practice, 'the server seats replaced the new practice lobby');
    assert.strictEqual(app.snap, null);
    console.log('a new practice run keeps its own lobby');
  }

  // A version mismatch sends the app to the title and closes the realtime socket.
  {
    const { rt } = fakeHub({ version: { enabled: true, protocol: NetHub.PROTOCOL, fingerprint: 'other' } });
    const app = { slots: [], role: 'banked', screen: 'lobby' };
    const ctl = NetHub.attach(app, {});
    ctl.claim('k1');
    await ctl.createRoom();
    await wait(80);
    assert.strictEqual(app.screen, 'title');
    assert.strictEqual(app.role, 'local');
    assert.strictEqual(app.authority, null, 'a dark controller stayed attached');
    assert.ok(rt.disconnects >= 1, 'the dark hub socket was left open');
    console.log('a dark hub returns to the title and closes its socket');
  }
  // Leaving while the join is still in flight must not take the seat afterwards.
  {
    const { rt, handle } = fakeHub();
    let left = 0;
    const slowJoin = rt.joinMatch;
    rt.joinMatch = async () => { await wait(40); return slowJoin(); };
    handle.leave = async () => { left++; };
    const app = { slots: [], role: 'banked', screen: 'lobby' };
    const ctl = NetHub.attach(app, {});
    ctl.claim('k1');
    const job = ctl.createRoom();
    await wait(25); // version and room_create answered, joinMatch pending
    ctl.leave(); app.authority = null; app.role = 'local'; app.screen = 'title';
    await job;
    await wait(40);
    assert.strictEqual(ctl.view().matchId, '', 'a join that finished after leave() still took the match');
    assert.strictEqual(left, 1, 'the late match handle was not left');
    assert.strictEqual(app.screen, 'title');
    console.log('leaving during a join does not take the seat');
  }
  // The server pays a banked boss clear inside the match and never sends a receipt; the pay line
  // says SEE BALANCE. The shown balance must be read again after each clear and at the end, or it
  // stays at the value from sign-in for the whole run.
  {
    const { handle } = fakeHub();
    let reads = 0;
    const app = { slots: [], role: 'banked', screen: 'lobby' };
    const ctl = NetHub.attach(app, { refreshBalance: () => { reads++; } });
    ctl.claim('k1');
    await ctl.createRoom();
    welcome(handle);
    const snap = (mode, tick) => handle.m({ opCode: NetHub.OP.SNAPSHOT, state: { mode, si: 0, players: [] }, tick });
    snap('play', 6); snap('boss', 7);
    assert.strictEqual(reads, 0, 'the balance was read before anything was paid');
    snap('clear', 8); snap('clear', 9); snap('clear', 10);
    assert.strictEqual(reads, 1, 'a stage clear did not read the balance exactly once');
    snap('play', 11); snap('clear', 12);
    assert.strictEqual(reads, 2, 'the next stage clear did not read the balance');
    snap('victory', 13);
    assert.strictEqual(reads, 3, 'the final boss did not read the balance');
    handle.m({ opCode: NetHub.OP.END, reason: 'victory', matchId: 'm1' });
    assert.strictEqual(reads, 4, 'the end of the match did not read the balance');
    handle.m({ opCode: NetHub.OP.END, reason: 'victory', matchId: 'm1' });
    assert.strictEqual(reads, 4, 'a repeated END read the balance again');
    ctl.leave(); app.authority = null; app.role = 'local'; app.screen = 'title';
    snap('play', 14); snap('clear', 15);
    assert.strictEqual(reads, 4, 'a controller main.js let go of still read the balance');
    console.log('a banked clear and the match end read the Ticket balance again');
  }
  // A banked lobby backed by the previous server only offers fighters it can simulate.
  require('../public/js/manifest.js');
  const previousPin = '3699a75333ca158af854c9b68ab2ed8817823958833a24642ff3440a05fe08b5';
  const singlePin = '658a844079162287e6343e114becf24bf00df9f02b3243327d15bd971e952e17';
  for (const [fingerprint, count] of [[previousPin, 24], [singlePin, 235], [NetHub.FINGERPRINT, 255]]) {
    const { rt, handle } = fakeHub({ version: { enabled: true, protocol: NetHub.PROTOCOL, fingerprint } });
    const call = rt.rpc.bind(rt);
    rt.rpc = async (id, args) => {
      if (id === 'coop.room_create') assert.strictEqual(args.sim, fingerprint);
      return call(id, args);
    };
    rt.joinMatch = async (_id, meta) => {
      assert.strictEqual(meta.fingerprint, fingerprint);
      return handle;
    };
    const sent = [];
    handle.send = (_op, msg) => sent.push(msg);
    const ctl = NetHub.create({});
    ctl.claim('k1');
    await ctl.createRoom();
    const offered = ctl.view().playableFids.map(i => MANIFEST.fighters[i].id);
    assert.strictEqual(offered.length, count);
    assert.ok(!offered.includes('aktree') && !offered.includes('solanadelray'));
    assert.strictEqual(offered.includes('aktree-reborn'), fingerprint !== previousPin);
    assert.strictEqual(offered.includes('solanadelray-duo'), fingerprint === NetHub.FINGERPRINT);
    assert.ok(sent.some(msg => msg.t === 'hello' && msg.fingerprint === fingerprint));
    await ctl.leave();
  }
  console.log('hub attach ok');
})().catch(err => { console.error(err); process.exit(1); });
