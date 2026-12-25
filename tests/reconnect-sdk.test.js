// A real socket drop through the vendored hub SDK (0.12 IIFE) and net-hub.js: the SDK keeps the
// match joined and reports 'reconnecting', so the banked run must show RECONNECTING Ns from that
// state, go back to playing once the match has re-joined, and end at the 15 s seat hold, with the
// SDK told to give up then (reconnect.giveUpAfterMs) instead of retrying forever.
'use strict';

const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const root = path.join(__dirname, '..');
global.window = global;
const NetHub = require(path.join(root, 'public/js/net-hub.js'));
const OP = NetHub.OP;

function loadSdk() {
  const context = { console, TextEncoder, TextDecoder, URL, URLSearchParams, atob, btoa, setTimeout, clearTimeout, queueMicrotask };
  context.window = context;
  context.globalThis = context;
  vm.createContext(context);
  vm.runInContext(fs.readFileSync(path.join(root, 'vendor/hub-sdk/dist/hub-sdk.iife.js'), 'utf8'), context, { filename: 'hub-sdk.iife.js' });
  return context.HubSDK;
}
const HubSDK = loadSdk();
const b64 = text => Buffer.from(text, 'utf8').toString('base64');
const token = 'h.' + Buffer.from(JSON.stringify({ uid: 'acct-ada', usn: 'ada', exp: 4e9 })).toString('base64url') + '.s';

function world(opts) {
  const w = { clock: 0, timers: [], sockets: [], sent: [], rpcs: [], refuse: false, captured: null };
  w.setTimeout = (fn, ms) => { const t = { at: w.clock + Math.max(0, ms | 0), fn, dead: false }; w.timers.push(t); return t; };
  w.clearTimeout = t => { if (t) t.dead = true; };
  w.flush = async () => { for (let i = 0; i < 30; i++) await new Promise(resolve => setImmediate(resolve)); };
  w.advance = async ms => {
    const end = w.clock + ms;
    for (;;) {
      const due = w.timers.filter(t => !t.dead && t.at <= end).sort((a, b) => a.at - b.at)[0];
      if (!due) break;
      due.dead = true;
      w.clock = Math.max(w.clock, due.at);
      due.fn();
      await w.flush();
    }
    w.clock = end;
    await w.flush();
  };
  class FakeSocket {
    constructor(url) {
      this.url = url;
      this.readyState = 0;
      w.sockets.push(this);
      const refuse = w.refuse;
      Promise.resolve().then(() => {
        if (refuse) { this.readyState = 3; if (this.onclose) this.onclose({ code: 1006, reason: 'refused' }); return; }
        this.readyState = 1;
        if (this.onopen) this.onopen({});
      });
    }
    reply(env) { Promise.resolve().then(() => { if (this.readyState === 1 && this.onmessage) this.onmessage({ data: JSON.stringify(env) }); }); }
    send(text) {
      const env = JSON.parse(text);
      if (env.match_join) this.reply({ cid: env.cid, match: { match_id: env.match_join.match_id, self: { user_id: 'acct-ada', session_id: 'sess' + w.sockets.length, username: 'ada' }, presences: [] } });
      else if (env.match_leave) this.reply({ cid: env.cid });
      else if (env.rpc) {
        w.rpcs.push({ id: env.rpc.id, at: w.clock });
        const answer = w.answer ? w.answer(env.rpc.id, w.rpcs.filter(r => r.id === env.rpc.id).length) : {};
        this.reply({ cid: env.cid, rpc: { id: env.rpc.id, payload: JSON.stringify(answer) } });
      }
      else if (env.match_data_send) w.sent.push({ op: Number(env.match_data_send.op_code), body: JSON.parse(Buffer.from(env.match_data_send.data, 'base64').toString('utf8')) });
      else if (env.cid) this.reply({ cid: env.cid });
    }
    close() { if (this.readyState === 3) return; this.readyState = 3; Promise.resolve().then(() => this.onclose && this.onclose({ code: 1000, reason: 'client' })); }
    drop() { this.readyState = 3; if (this.onclose) this.onclose({ code: 1006, reason: 'network' }); }
    deliver(op, body) { this.reply({ match_data: { match_id: 'm1', op_code: String(op), data: b64(JSON.stringify(body)) } }); }
  }
  global.SPROTO_COOP_REALTIME = options => {
    w.captured = options;
    return HubSDK.createRealtime(Object.assign({}, options, {
      serverUrl: 'http://127.0.0.1:1',
      getToken: async () => token,
      WebSocketImpl: FakeSocket,
      timers: { setTimeout: w.setTimeout, clearTimeout: w.clearTimeout },
      now: () => w.clock,
      // Short backoff so a test hour is not needed; the cap comes from net-hub.js.
      reconnect: Object.assign({}, options && options.reconnect, { baseDelayMs: 400, maxDelayMs: 800 }),
    }));
  };
  w.ctl = NetHub.create({ now: () => w.clock, setTimeout: w.setTimeout, clearTimeout: w.clearTimeout, keepSocket: true });
  w.start = async () => {
    w.ctl.claim('k1');
    w.ctl.state.matchId = 'm1';
    await w.ctl.rejoin();
    await w.flush();
    w.socket().deliver(OP.WELCOME, { t: 'welcome', phase: 'playing', generation: 1, yours: ['k1'], seats: [{ slot: 0, accountId: 'acct-ada', device: 'k1', human: 1, ctrl: 'local' }] });
    await w.flush();
    assert.strictEqual(w.ctl.view().phase, 'playing');
  };
  w.socket = () => w.sockets[w.sockets.length - 1];
  return w;
}

(async () => {
  {
    // The socket drops and comes back: RECONNECTING with the 15 s countdown, then playing again.
    const w = world();
    await w.start();
    assert.deepStrictEqual(w.captured && w.captured.reconnect, { giveUpAfterMs: NetHub.RECONNECT_MS, maxDelayMs: 1000 }, 'net-hub tries at least once a second for as long as the seat is held');
    w.clock = 1000;
    w.socket().drop();
    await w.flush();
    let view = w.ctl.view();
    assert.strictEqual(view.phase, 'reconnecting', 'a real socket drop shows RECONNECTING');
    assert.strictEqual(view.reconnectMs, 15000);
    assert.strictEqual(view.restarting, false);
    await w.advance(2000);
    assert.ok(w.ctl.view().reconnectMs < 15000, 'the countdown runs');
    await w.advance(2000);
    view = w.ctl.view();
    assert.ok(w.sockets.length >= 2, 'the SDK opened a new socket');
    assert.strictEqual(view.phase, 'playing', 'back to playing once the match re-joined');
    assert.strictEqual(view.reconnectMs, 0);
    assert.ok(w.sent.some(m => m.op === OP.HELLO), 'HELLO went out again after the re-join');
    await w.advance(30000);
    assert.strictEqual(w.ctl.view().phase, 'playing', 'the 15 s hold no longer runs');
    assert.deepStrictEqual(w.rpcs.filter(r => r.id === 'coop.resume'), []);
    console.log('sdk socket drop: RECONNECTING, then the run goes on');
  }

  {
    // On the crew board the server frees the place of a lost line, and the player is not ready any more. Who had
    // pressed READY is ready again with the place, once; who had not, or who has another room since, is not.
    for (const pressed of [true, false]) {
      const w = world(), ready = () => w.sent.filter(m => m.op === OP.READY).length;
      const seat = { slot: 0, accountId: 'acct-ada', device: 'k1', human: 1, ctrl: 'local' };
      const welcome = (op, yours = ['k1']) => { w.socket().deliver(op, { t: 'welcome', phase: 'lobby', generation: 1, yours, seats: yours.length ? [seat] : [] }); return w.flush(); };
      w.ctl.claim('k1');
      w.ctl.state.matchId = 'm1';
      await w.ctl.rejoin();
      await w.flush();
      await welcome(OP.WELCOME);
      if (pressed) w.ctl.ready();
      await w.flush();
      assert.strictEqual(ready(), pressed ? 1 : 0);
      w.socket().drop();
      await w.advance(4000);
      assert.strictEqual(ready(), pressed ? 1 : 0, 'not before the server has given the place again');
      await welcome(OP.RESUME);
      assert.strictEqual(ready(), pressed ? 2 : 0);
      await welcome(OP.RESUME);
      assert.strictEqual(ready(), pressed ? 2 : 0, 'once');
      w.socket().drop();
      await w.advance(4000);
      await welcome(OP.RESUME, []);
      assert.strictEqual(ready(), pressed ? 2 : 0, 'not without a place');
    }
    console.log('sdk socket drop on the crew board: ready again with the place');
  }

  {
    // The network stays down: the hold ends the run at 15 s and the SDK stops retrying soon after.
    const w = world();
    await w.start();
    w.refuse = true;
    w.clock = 1000;
    w.socket().drop();
    await w.flush();
    assert.strictEqual(w.ctl.view().phase, 'reconnecting');
    await w.advance(15000);
    let view = w.ctl.view();
    assert.strictEqual(view.phase, 'ended');
    assert.strictEqual(view.endReason, 'reconnect_timeout');
    assert.strictEqual(view.offerPractice, true);
    await w.advance(30000);
    const opened = w.sockets.length;
    w.refuse = false;
    await w.advance(60000);
    view = w.ctl.view();
    assert.strictEqual(w.sockets.length, opened, 'the SDK gave up: no new sockets');
    assert.strictEqual(view.phase, 'ended');
    assert.deepStrictEqual(w.rpcs.filter(r => r.id === 'coop.resume'), [], 'a lost hold is not a server restart');
    console.log('sdk socket drop: the seat hold ends the run and the SDK gives up');
  }

  {
    // coop.resume answers maintenance with retryAt (unix seconds). The SDK 0.12 error carries it on
    // details / retryAt, so the next try waits for it instead of the 2 s backoff.
    const w = world();
    const wall = Date.now();
    await w.start();
    w.answer = (id, n) => (id === 'coop.resume' && n === 1 ? { error: 'maintenance', message: 'draining', retryAt: Math.floor(wall / 1000) + 60 } : id === 'coop.resume' ? { error: 'match_finished' } : {});
    w.socket().deliver(OP.END, { t: 'end', reason: 'server_shutdown', resume: 'server', matchId: 'm1' });
    await w.flush();
    await w.advance(1000);
    assert.deepStrictEqual(w.rpcs.filter(r => r.id === 'coop.resume').map(r => r.at), [1000]);
    const wait = w.ctl.view().resumeMs;
    assert.ok(wait > 50000 && wait <= 60000, 'waits for retryAt, not the 2 s backoff: ' + wait);
    console.log('sdk maintenance retryAt reaches the resume backoff');
  }
})().then(() => console.log('reconnect sdk ok'), err => {
  console.error(err);
  process.exit(1);
});
