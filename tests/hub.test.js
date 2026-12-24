// C1 hub session: redeem once, balance, return, and the pinned SDK.
'use strict';

const assert = require('assert');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const { spawnSync } = require('child_process');

const root = path.join(__dirname, '..');
const IIFE = path.join(root, 'vendor/hub-sdk/dist/hub-sdk.iife.js');
const PIN = path.join(root, 'vendor/hub-sdk/SOURCE.pin.json');
const EXPECTED = 'e00f8d989115b9421e9d7ebdd24869c24bd06a110c6425fea3603baf6a0949da';
const SIM = 'adfd6cd0d817a44f23c86f3560d0f94bd3aaceeb9225c1a54af7ad789d2324de';

function memory() {
  const map = new Map();
  return {
    getItem(key) { return map.has(key) ? map.get(key) : null; },
    setItem(key, value) { map.set(key, String(value)); },
    removeItem(key) { map.delete(key); },
  };
}

function emitter() {
  const map = new Map();
  return {
    addEventListener(type, fn) {
      if (!map.has(type)) map.set(type, new Set());
      map.get(type).add(fn);
    },
    removeEventListener(type, fn) {
      const set = map.get(type);
      if (set) set.delete(fn);
    },
    size(type) { return map.has(type) ? map.get(type).size : 0; },
  };
}

function loadSdk() {
  const context = {
    console, crypto, TextEncoder, TextDecoder, URL, URLSearchParams, atob, btoa,
    performance, setTimeout, clearTimeout, queueMicrotask, Buffer,
  };
  context.window = context;
  context.globalThis = context;
  context.self = context;
  vm.createContext(context);
  vm.runInContext(fs.readFileSync(IIFE, 'utf8'), context, { filename: 'hub-sdk.iife.js' });
  return context.HubSDK;
}

function loadLink() {
  vm.runInThisContext(fs.readFileSync(path.join(root, 'public/js/hub-config.js'), 'utf8'), { filename: 'hub-config.js' });
  vm.runInThisContext(fs.readFileSync(path.join(root, 'public/js/hub-link.js'), 'utf8'), { filename: 'hub-link.js' });
  return globalThis.CoopHub;
}

function jwt(payload) {
  return 'h.' + Buffer.from(JSON.stringify(payload)).toString('base64url') + '.s';
}

function deferred() {
  let resolve;
  const promise = new Promise(ok => { resolve = ok; });
  return { promise, resolve };
}

// SCB-H5: the hub reads a match's messages once per 50 ms loop and takes only that loop's three
// frames. The real controller plays against those rules (the stand-in match) in virtual time.
// `keys(t)` is the held mask; returns seat 0's mask on every frame the server stepped from o.from on.
// o.hang / o.stall: [start, end] spans in which the page / the server does nothing. Messages wait.
async function bankedRun(keys, o) {
  const { loadGame, createAuthorityMatch, OP } = require('./browser-hub-online.cjs');
  const { Sim } = loadGame();
  const NetHub = require('../public/js/net-hub.js');
  const match = createAuthorityMatch({ id: 'm', privateRoom: true, seed: 5, features: true });
  const who = { userId: 'u', sessionId: 's', username: 'u' };
  let clock = 0, serial = 0, seed = 9, deliver = null, most = 0, silent = false;
  const jobs = [], got = [], last = { up: 0, down: 0 };
  const at = (t, fn) => jobs.push({ t, n: serial++, fn });
  const random = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
  const after = (spans, t) => (spans || []).reduce((when, [a, b]) => (when >= a && when < b ? b : when), t);
  const travel = (way, fn) => {
    const jitter = o.jitter ? (random() * 2 - 1) * o.jitter : 0;
    last[way] = Math.max(last[way], clock + Math.max(0, o.rtt / 2 + jitter)); // ordered, like a socket
    at(after(way === 'down' ? o.hang : o.stall, last[way]), fn);
  };
  const flush = events => events.forEach(ev => {
    const body = JSON.stringify(ev.body);
    if (!silent) travel('down', () => deliver({ op: ev.op, json: () => JSON.parse(body) }));
  });
  const handle = {
    onMessage: fn => { deliver = fn; },
    send: (op, body) => {
      const text = JSON.stringify(body);
      travel('up', () => {
        const msg = JSON.parse(text);
        if (op === OP.HELLO) match.hello(who, msg);
        else if (op === OP.READY) match.ready(who);
        else match.queue(who, op, msg, text.length);
        flush(match.drain());
      });
    },
  };
  const ctl = NetHub.create({
    now: () => clock, readMask: () => keys(clock),
    transport: {
      rpc: async id => (id === 'coop.version'
        ? { enabled: true, protocol: NetHub.PROTOCOL, fingerprint: NetHub.FINGERPRINT, features: { inputBatch: true } }
        : { code: 'ABCDEFGHJKLM', matchId: 'm' }),
      joinMatch: async () => handle,
    },
  });
  ctl.claim('k1');
  await ctl.createRoom();
  at(300, () => ctl.ready());
  const realStep = Sim.step;
  Sim.step = state => {
    if (clock >= (o.from || 3000)) got.push(pressBits(state.players[0].in));
    for (const player of state.players) player.hp = 100;
    return realStep(state);
  };
  const loop = () => {
    const size = match.state.queue.reduce((n, row) => n + (row.msg.batch ? row.msg.batch.length : 1), 0);
    most = Math.max(most, size);
    flush(match.loop(clock));
    let next = clock + 50; // a late loop is skipped, the rest stay on the 50 ms grid
    while (next < after(o.stall, next)) next += 50;
    if (clock < o.end) at(next, loop);
  };
  const pump = () => {
    if (o.onPump) o.onPump(clock, ctl, on => { silent = on; });
    ctl.pump(clock);
    if (clock < o.end) at(after(o.hang, clock + 1000 / (o.hz || 60)), pump);
  };
  at(50 + (o.phase || 0), loop);
  at(1, pump);
  try {
    while (jobs.length) {
      jobs.sort((a, b) => a.t - b.t || a.n - b.n);
      const job = jobs.shift();
      clock = job.t;
      job.fn();
    }
  } finally { Sim.step = realStep; }
  assert.strictEqual(ctl.view().phase, 'playing');
  return { got, most, ctl };
}
function pressBits(inp) { return (inp.r ? 2 : 0) | (inp.a ? 16 : 0); }

async function bankedInput() {
  const right = () => 2;
  for (const [rtt, jitter, hz, least] of [[4, 0, 60, 1], [60, 0, 144, 1], [120, 10, 60, 0.99], [200, 0, 60, 1], [120, 30, 60, 0.85]]) {
    for (const phase of [0, 17, 34]) {
      const run = await bankedRun(right, { rtt, jitter, hz, phase, end: 12000 });
      const held = run.got.filter(mask => mask & 2).length / run.got.length;
      const label = `rtt ${rtt} +-${jitter} ms, ${hz} Hz, phase ${phase}`;
      assert.ok(held >= least, `${label}: a held key reached ${(held * 100).toFixed(1)}% of frames`);
      assert.ok(run.most <= 16, `${label}: ${run.most} messages in one loop, the hub refuses the 17th`);
    }
  }
  // 40 taps a third of a second apart: one press each, never lost and never doubled.
  for (const [rtt, jitter] of [[4, 0], [60, 10], [200, 0]]) {
    for (const ms of [30, 80, 120]) {
      const tap = t => (t >= 3200 && t < 3200 + 40 * 307 && (t - 3200) % 307 < ms ? 16 : 0);
      const { got } = await bankedRun(tap, { rtt, jitter, phase: 13, end: 16500 });
      const presses = got.filter((mask, i) => mask & 16 && !(got[i - 1] & 16)).length;
      assert.strictEqual(presses, 40, `${ms} ms taps at rtt ${rtt} +-${jitter} ms`);
    }
  }
  console.log('banked input: held keys and taps reach the hub loop');
}

// A page that hangs reads its waiting messages late, all at once. That once passed for a server that
// had lost steps: every input then went out a step too late ("stale") for up to 3 seconds.
async function bankedHang() {
  const burst = [0, 230, 470, 690, 900].map((t, i) => [700 + t, 700 + t + 90 + i * 25]);
  const cases = [
    ['one page hang', { hang: [[2800, 3060]] }, 250],
    ['a long page hang', { hang: [[2800, 3300]] }, 250],
    ['page hangs while the fight starts', { hang: burst }, 250],
    ['a server stall', { stall: [[2800, 3100]] }, 550],
    ['page and server hang together', { hang: [[2600, 2725]], stall: [[2695, 2845]] }, 550],
  ];
  for (const [label, spans, most] of cases) {
    for (const rtt of [4, 30, 120]) {
      for (let phase = 0; phase < 50; phase += 10) {
        const from = Math.max(...[].concat(spans.hang || [], spans.stall || []).map(span => span[1]));
        const { got } = await bankedRun(() => 2, Object.assign({ rtt, phase, from, end: from + 3000 }, spans));
        const lost = got.filter(mask => !(mask & 2)).length / 60 * 1000;
        assert.ok(lost <= most, `${label}, rtt ${rtt}, phase ${phase}: a held key was lost for ${Math.round(lost)} ms after it`);
      }
    }
  }
  console.log('banked hang: a held key is back soon after the page or the server hangs');
}

// SCB-M23: a silent server shows up in view().stalledMs; a sleeping tab does not.
async function bankedStall() {
  const seen = {};
  const run = await bankedRun(() => 0, {
    rtt: 60, end: 9000,
    onPump: (t, ctl, silence) => {
      const stalled = ctl.view().stalledMs;
      if (t < 5000) assert.strictEqual(stalled, 0, 'healthy at ' + t);
      if (t >= 5000 && t < 8000) silence(true);
      if (t >= 8000) silence(false);
      if (stalled && !seen.first) seen.first = t;
      if (t < 8000) seen.most = Math.max(seen.most || 0, stalled);
    },
  });
  assert.ok(seen.first > 6400 && seen.first < 6700, 'first shown at ' + seen.first);
  assert.ok(seen.most > 2800 && seen.most < 3100, 'counts up: ' + seen.most);
  assert.strictEqual(run.ctl.view().stalledMs, 0, 'clears with the next message');

  const NetHub = require('../public/js/net-hub.js');
  let clock = 1000;
  const ctl = NetHub.create({ now: () => clock });
  const seat = { slot: 0, accountId: 'u', device: 'k1', generation: 1, human: 1, ctrl: 'local' };
  const start = { t: 'start', tick: 0, seats: [seat] };
  ctl.apply(NetHub.OP.WELCOME, { phase: 'lobby', yours: ['k1'], seats: [seat] });
  for (; clock < 9000; clock += 100) { ctl.pump(clock); assert.strictEqual(ctl.view().stalledMs, 0, 'a lobby is allowed to be quiet'); }
  ctl.apply(NetHub.OP.START, start);
  ctl.pump(clock);
  clock += 60000; // no frames in a hidden tab
  assert.strictEqual(ctl.view().stalledMs, 0, 'the first look after a sleep');
  for (let i = 0; i < 14; i++) { ctl.pump(clock); assert.strictEqual(ctl.view().stalledMs, 0, 'just back'); clock += 100; }
  for (let i = 0; i < 5; i++) { ctl.pump(clock); clock += 100; }
  assert.ok(ctl.view().stalledMs > 1500, 'still silent once awake: ' + ctl.view().stalledMs);
  ctl.apply(NetHub.OP.END, { reason: 'gameover' });
  assert.strictEqual(ctl.view().stalledMs, 0, 'an ended run is not stalled');
  console.log('banked stall: view().stalledMs');
}

// SCB-L33: malformed server messages are ignored.
function bankedMalformed() {
  const NetHub = require('../public/js/net-hub.js');
  const OP = NetHub.OP;
  const seat = { slot: 0, accountId: 'u', device: 'k1', generation: 1, human: 1, ctrl: 'local' };
  const ctl = NetHub.create({ now: () => 1000 });
  ctl.apply(OP.WELCOME, { phase: 'playing', yours: ['k1'], seats: [seat] });
  const bad = [null, undefined, 5, 'x', [], { seats: null }, { seats: [null] }, { seats: [seat, 7] }, { seats: 'x' }];
  for (const msg of bad) {
    assert.doesNotThrow(() => ctl.apply(OP.SEATS, msg), JSON.stringify(msg));
    assert.strictEqual(ctl.view().seats.length, 1, 'the seats stay: ' + JSON.stringify(msg));
    assert.strictEqual(ctl.view().seats[0].device, 'k1');
  }
  const worse = bad.concat([{ snapshot: 5 }, { snapshot: { state: { players: 3 } } }, { state: { players: 'x' }, tick: 3 },
    { kind: 'sproto-coop-battle-snapshot-delta', d: 4 }, { reason: null }, { c: 1, s: null }, { status: 'constructor' }]);
  for (const op of Object.values(OP)) {
    for (const msg of worse) {
      const fresh = NetHub.create({ now: () => 1000 });
      fresh.apply(OP.WELCOME, { phase: 'playing', yours: ['k1'], seats: [seat] });
      assert.doesNotThrow(() => { fresh.apply(op, msg); fresh.pump(1100); fresh.view(); }, op + ' ' + JSON.stringify(msg));
    }
  }
  console.log('malformed hub messages are ignored');
}

async function main() {
  for (const file of ['public/js/hub-config.js', 'public/js/hub-link.js', 'public/js/main.js', 'tests/hub.test.js']) {
    const checked = spawnSync(process.execPath, ['--check', path.join(root, file)], { encoding: 'utf8' });
    assert.strictEqual(checked.status, 0, checked.stderr || file);
  }

  const pin = JSON.parse(fs.readFileSync(PIN, 'utf8'));
  const iife = fs.readFileSync(IIFE);
  const hash = crypto.createHash('sha256').update(iife).digest('hex');
  assert.strictEqual(pin.version, '0.17.0');
  assert.strictEqual(pin.global, 'HubSDK');
  assert.strictEqual(pin.iifeSha256, EXPECTED);
  assert.strictEqual(hash, EXPECTED);
  const text = iife.toString('utf8');
  assert.ok(text.includes('Not a CDN import'));
  assert.ok(text.includes('sproto-coop-battle'));
  assert.ok(!/NAKAMA_HTTP_KEY/i.test(text));
  assert.ok(!/https?:\/\/(cdn\.|unpkg\.com|cdnjs\.|jsdelivr\.)/i.test(text));
  const simHash = crypto.createHash('sha256').update(fs.readFileSync(path.join(root, 'build/coop-sim.js'))).digest('hex');
  assert.strictEqual(simHash, SIM);

  const mainJs = fs.readFileSync(path.join(root, 'public/js/main.js'), 'utf8');
  assert.ok(mainJs.includes("['LOCAL PLAY', 'HOST ONLINE', 'JOIN ONLINE']"));
  assert.ok(!mainJs.includes('earnTickets') && !mainJs.includes('reportEvent'));
  assert.ok(mainJs.includes('hub.reportStageClear('));
  // The only event write is the Marina Anchor stage clear in hub-link.js. No earn, no score.
  const linkJs = fs.readFileSync(path.join(root, 'public/js/hub-link.js'), 'utf8');
  assert.ok(!linkJs.includes('earnTickets') && !linkJs.includes('submitScore') && !linkJs.includes('tickets.earn'));
  assert.strictEqual(linkJs.split('reportEvent').length - 1, 1);
  assert.strictEqual(linkJs.split("sdk.reportEvent('coop.stage_clear', body, key)").length - 1, 1);

  const HubSDK = loadSdk();
  const CoopHub = loadLink();
  assert.strictEqual(CoopHub.GAME_ID, 'sproto-coop-battle');
  assert.strictEqual(CoopHub.usernameFromToken(jwt({ usn: 'ken' })), 'ken');
  assert.strictEqual(CoopHub.usernameFromToken('mock.device'), '');
  assert.strictEqual(CoopHub.trustedHubPage({ protocol: 'https:', hostname: 'play.example.com' }, 'https://evil.example/hub/'), 'https://example.com/hub/');
  assert.strictEqual(CoopHub.trustedHubPage({ protocol: 'https:', hostname: 'play.example.com' }, 'javascript:alert(1)'), 'https://example.com/hub/');
  assert.strictEqual(CoopHub.exitUrl({ protocol: 'http:', hostname: 'localhost', port: '8080' }, ''), '/hub/#from=sproto-coop-battle');
  assert.strictEqual(
    CoopHub.exitUrl({ protocol: 'http:', hostname: 'localhost', port: '8080' }, 'http://127.0.0.1:5173/hub/'),
    'http://127.0.0.1:5173/hub/#from=sproto-coop-battle',
  );

  async function openReal(loc, ticket) {
    const local = memory();
    const sessionStore = memory();
    const events = emitter();
    const hash = { value: '' };
    const assigned = [];
    let released = 0;
    let link;
    function assign(url) {
      if (link) link.markNavigated();
      if (assigned[assigned.length - 1] !== url) assigned.push(url);
    }
    if (ticket) hash.value = '#t=' + ticket;
    const sdk = HubSDK.createHubSdk({
      useMock: true,
      hubUrl: CoopHub.trustedHubPage(loc, loc.hubUrl || ''),
      local,
      session: sessionStore,
      now: () => loc.now || Date.now(),
      readHash: () => hash.value,
      writeHash: (value) => { hash.value = value || ''; },
      assign,
    });
    const earns = { n: 0 };
    const relics = [];
    const origEarn = sdk.earnTickets.bind(sdk);
    sdk.earnTickets = function () { earns.n += 1; return origEarn.apply(sdk, arguments); };
    const origEvent = sdk.reportEvent.bind(sdk);
    // The Marina Anchor stage clear is the one allowed event; anything else counts as an earn.
    sdk.reportEvent = function (eventId, data, key) {
      if (eventId === 'coop.stage_clear') relics.push(JSON.parse(JSON.stringify([eventId, data, key])));
      else earns.n += 1;
      return origEvent.apply(sdk, arguments);
    };
    link = CoopHub.createSession({
      sdk,
      location: loc,
      config: { hubUrl: loc.hubUrl || '', serverUrl: '', serverKey: '' },
      local,
      session: sessionStore,
      readHash: () => hash.value,
      writeHash: (value) => { hash.value = value || ''; },
      assign,
      events,
      release: () => { released += 1; },
      now: () => loc.now || Date.now(),
    });
    await link.connect();
    return { link, assigned, hash, sdk, earns, relics, released: () => released, events, sessionStore };
  }

  const now = Date.now();
  const play = { protocol: 'https:', hostname: 'play.example.com', search: '?return=https://evil.example/steal', now };
  const ticket = await HubSDK.mintMockTicket({ game: 'sproto-coop-battle', playerId: 'player-a', now });
  const hub = await openReal(play, ticket);
  assert.strictEqual(hub.hash.value.includes('t='), false);
  assert.strictEqual(hub.link.state.kind, 'guest');
  assert.strictEqual(hub.link.state.playerId, 'player-a');
  assert.notStrictEqual(hub.link.state.label, hub.link.state.playerId);
  assert.strictEqual(hub.link.state.practice, true);
  assert.strictEqual(hub.link.state.bankedWrites, 0);
  const balanceA = hub.link.refreshBalance();
  const balanceB = hub.link.refreshBalance();
  assert.strictEqual(balanceA, balanceB);
  assert.strictEqual(await balanceA, 0);
  assert.strictEqual(hub.link.state.balance, 0);
  hub.link.requestReturn(false);
  assert.deepStrictEqual(hub.assigned, ['https://example.com/hub/#from=sproto-coop-battle']);
  assert.strictEqual(hub.earns.n, 0);
  assert.strictEqual(hub.released(), 1);
  assert.strictEqual(hub.events.size('storage'), 0);

  const again = await HubSDK.mintMockTicket({ game: 'sproto-coop-battle', playerId: 'player-a', now, jti: 'again' });
  const first = await openReal(play, again);
  first.hash.value = '#t=' + again;
  const replaySdk = HubSDK.createHubSdk({
    useMock: true,
    hubUrl: CoopHub.trustedHubPage(play, ''),
    local: memory(),
    session: first.sessionStore,
    now: () => now,
    readHash: () => first.hash.value,
    writeHash: (value) => { first.hash.value = value || ''; },
    assign: () => {},
  });
  const replay = CoopHub.createSession({
    sdk: replaySdk,
    location: play,
    config: { hubUrl: '' },
    session: first.sessionStore,
    readHash: () => first.hash.value,
    writeHash: (value) => { first.hash.value = value || ''; },
    assign: () => {},
    events: emitter(),
    now: () => now,
  });
  await replay.connect();
  assert.strictEqual(first.hash.value.includes('t='), false);
  // A used ticket goes on with the visit this tab already holds (SDK 0.16): no error to show.
  assert.strictEqual(replay.state.ticketError, '');
  assert.strictEqual(replay.state.message, '');
  assert.strictEqual(replay.state.playable, true);
  assert.strictEqual(replay.state.playerId, 'player-a');

  const expired = await HubSDK.mintMockTicket({ game: 'sproto-coop-battle', playerId: 'old', now, ttlSeconds: -30 });
  const expiredRun = await openReal(play, expired);
  assert.strictEqual(expiredRun.hash.value.includes('t='), false);
  assert.strictEqual(expiredRun.link.state.ticketError, 'ticket_expired');
  assert.strictEqual(expiredRun.link.state.kind, 'offline');
  assert.strictEqual(expiredRun.link.state.playerId, null);
  assert.strictEqual(expiredRun.link.state.playable, true);

  const wrong = await HubSDK.mintMockTicket({ game: 'sproto-fighter', playerId: 'other', now });
  const wrongRun = await openReal(play, wrong);
  assert.strictEqual(wrongRun.hash.value.includes('t='), false);
  assert.strictEqual(wrongRun.link.state.ticketError, 'ticket_game');
  assert.strictEqual(wrongRun.link.state.kind, 'offline');
  assert.strictEqual(wrongRun.link.state.playable, true);

  const alone = await openReal({ protocol: 'http:', hostname: '127.0.0.1', port: '8080', now });
  assert.strictEqual(alone.link.state.kind, 'offline');
  assert.strictEqual(alone.link.state.playerId, null);
  assert.strictEqual(alone.link.state.label, 'OFFLINE');
  assert.strictEqual(alone.link.state.balance, null);
  assert.strictEqual(alone.link.canSignIn(), false, 'a page whose SDK has no sign-in does not offer one');
  alone.link.requestReturn(false);
  assert.deepStrictEqual(alone.assigned, ['/hub/#from=sproto-coop-battle']);
  assert.strictEqual(alone.link.state.confirmCount, 0);

  // Marina Anchor: a stage 1 clear (stageIdx 0) reports once per run, God Mode included.
  const clearTicket = await HubSDK.mintMockTicket({ game: 'sproto-coop-battle', playerId: 'relic-a', now, jti: 'relic-a' });
  const clearRun = await openReal(play, clearTicket);
  assert.strictEqual(clearRun.link.state.kind, 'guest');
  assert.strictEqual(await clearRun.link.reportStageClear(1, false, 'run-1'), null);
  assert.strictEqual(await clearRun.link.reportStageClear(0, false, ''), null);
  assert.deepStrictEqual(clearRun.relics, []);
  const firstClear = clearRun.link.reportStageClear(0, false, 'run-1');
  assert.strictEqual(clearRun.link.reportStageClear(0, false, 'run-1'), firstClear);
  assert.strictEqual((await firstClear).granted, 'marina_anchor');
  assert.deepStrictEqual(clearRun.relics, [['coop.stage_clear', { stage: 1, godMode: false }, 'coop.stage_clear:1:run-1']]);
  const ownedClear = await clearRun.link.reportStageClear(0, true, 'run-2');
  assert.strictEqual(ownedClear.granted, undefined);
  assert.deepStrictEqual(clearRun.relics[1], ['coop.stage_clear', { stage: 1, godMode: true }, 'coop.stage_clear:1:run-2']);
  assert.strictEqual(clearRun.earns.n, 0);
  const godTicket = await HubSDK.mintMockTicket({ game: 'sproto-coop-battle', playerId: 'relic-god', now, jti: 'relic-god' });
  const godRun = await openReal(play, godTicket);
  assert.strictEqual((await godRun.link.reportStageClear(0, true, 'run-god')).granted, 'marina_anchor');
  assert.deepStrictEqual(godRun.relics, [['coop.stage_clear', { stage: 1, godMode: true }, 'coop.stage_clear:1:run-god']]);
  const standalone = await openReal({ protocol: 'http:', hostname: '127.0.0.1', port: '8080', now });
  assert.strictEqual(standalone.link.state.kind, 'offline');
  assert.strictEqual(await standalone.link.reportStageClear(0, false, 'run-solo'), null);
  assert.deepStrictEqual(standalone.relics, []);
  clearRun.link.leave();
  assert.strictEqual(await clearRun.link.reportStageClear(0, false, 'run-3'), null);
  assert.strictEqual(clearRun.relics.length, 2);

  const events = emitter();
  const pending = [];
  let session = {
    token: jwt({ usn: 'ken', uid: 'acct-a', exp: Math.floor(now / 1000) + 3600 }),
    playerId: 'acct-a',
    game: 'sproto-coop-battle',
    ranked: true,
    expiresAt: now + 3600000,
  };
  const calls = { balance: 0, earn: 0, event: 0, score: 0, exit: 0 };
  const fake = {
    init: async () => ({ playerId: session.playerId, ranked: true, relics: [], effects: {}, ticketsCapLeft: 0, serverTime: 50 }),
    getSession: () => session,
    getTicketBalance: () => {
      calls.balance += 1;
      const box = deferred();
      pending.push(box);
      return box.promise;
    },
    earnTickets: () => { calls.earn += 1; return Promise.reject(new Error('no earn')); },
    reportEvent: () => { calls.event += 1; return Promise.reject(calls.event > 1 ? Object.assign(new Error('no event'), { code: 'invalid_event' }) : new TypeError('Failed to fetch')); },
    submitScore: () => { calls.score += 1; return Promise.reject(new Error('no score')); },
    exit: () => { calls.exit += 1; },
  };
  const assigned = [];
  let released = 0;
  const account = CoopHub.createSession({
    sdk: fake,
    location: { protocol: 'https:', hostname: 'play.example.com', search: '?return=https://evil.example' },
    config: { hubUrl: '' },
    local: memory(),
    session: memory(),
    events,
    release: () => { released += 1; },
    assign: (url) => assigned.push(url),
    now: () => now,
    readHash: () => '',
    writeHash: () => {},
  });
  await account.connect();
  assert.strictEqual(account.state.kind, 'account');
  assert.strictEqual(account.state.label, 'ken');
  assert.strictEqual(calls.balance, 1);
  const one = account.refreshBalance();
  const two = account.refreshBalance();
  assert.strictEqual(one, two);
  assert.strictEqual(calls.balance, 1);
  session = {
    token: jwt({ usn: 'ada', uid: 'acct-b', exp: Math.floor(now / 1000) + 3600 }),
    playerId: 'acct-b',
    game: 'sproto-coop-battle',
    ranked: true,
    expiresAt: now + 3600000,
  };
  account.checkSession();
  assert.strictEqual(account.state.playerId, 'acct-b');
  assert.strictEqual(account.state.label, 'ada');
  assert.strictEqual(account.state.balance, null);
  pending[0].resolve({ balance: 40 });
  assert.strictEqual(await one, null);
  assert.notStrictEqual(account.state.balance, 40);
  pending[1].resolve({ balance: 7 });
  await account.refreshBalance();
  assert.strictEqual(account.state.balance, 7);
  assert.strictEqual(calls.earn + calls.event + calls.score, 0);
  // A failing report never throws into the game loop: without an answer it waits, a final no is null.
  assert.deepStrictEqual({ ...await account.reportStageClear(0, false, 'run-lost') }, { waits: 'The hub did not answer.', had: false });
  assert.strictEqual(await account.reportStageClear(0, false, 'run-fail'), null);
  assert.strictEqual(calls.event, 2);
  assert.strictEqual(calls.earn + calls.score, 0);

  // A hub guest: Nakama names a device login with ten random letters. It is not an account name.
  for (const [usn, kind, label] of [['QwErTyUiOp', 'guest', 'GUEST'], ['', 'guest', 'GUEST'], ['tenletters', 'account', 'tenletters'], ['ken_95', 'account', 'ken_95']]) {
    const link = CoopHub.createSession({
      sdk: Object.assign({}, fake, {
        getSession: () => ({ token: jwt({ usn, uid: 'acct-g' }), playerId: 'acct-g', expiresAt: now + 1000 }),
        getTicketBalance: async () => ({ balance: 0 }),
      }),
      location: { protocol: 'https:', hostname: 'play.example.com', search: '' }, config: { hubUrl: '' },
      local: memory(), session: memory(), events: emitter(), release() {}, assign() {}, now: () => now, readHash: () => '', writeHash() {},
    });
    await link.connect();
    assert.deepStrictEqual([link.state.kind, link.state.label, link.state.playerId], [kind, label, 'acct-g']);
  }

  const asked = account.requestReturn(true);
  assert.strictEqual(asked.confirm, true);
  assert.strictEqual(account.state.confirmCount, 1);
  assert.strictEqual(assigned.length, 0);
  const left = account.requestReturn(true);
  assert.strictEqual(left.left, true);
  assert.strictEqual(account.state.confirmCount, 1);
  assert.deepStrictEqual(assigned, ['https://example.com/hub/#from=sproto-coop-battle']);
  account.requestReturn(true);
  assert.strictEqual(assigned.length, 1);
  assert.strictEqual(released, 1);
  assert.strictEqual(events.size('focus'), 0);
  assert.strictEqual(calls.exit, 1);

  account.notifyStorage({ key: CoopHub.TAB_KEY, newValue: JSON.stringify({ tabId: 'other-tab', playerId: 'acct-b' }) });
  assert.strictEqual(account.state.playerId, 'acct-b');
  account.notifyStorage({ key: CoopHub.TAB_KEY, newValue: JSON.stringify({ tabId: 'other-tab', playerId: 'acct-c' }) });
  assert.strictEqual(account.state.kind, 'offline');
  assert.strictEqual(account.state.balance, null);
  assert.strictEqual(account.state.playerId, null);
  session = {
    token: jwt({ uid: 'acct-d' }),
    playerId: 'acct-d',
    game: 'sproto-coop-battle',
    ranked: false,
    expiresAt: now - 1,
  };
  const expiredSession = CoopHub.createSession({
    sdk: fake,
    location: { protocol: 'https:', hostname: 'play.example.com' },
    config: {},
    local: memory(),
    session: memory(),
    events: emitter(),
    assign: () => {},
    now: () => now,
    readHash: () => '',
    writeHash: () => {},
  });
  await expiredSession.connect();
  assert.strictEqual(expiredSession.state.kind, 'offline');
  assert.strictEqual(expiredSession.state.message, 'Hub session expired');
  session = null;
  const signedOut = CoopHub.createSession({
    sdk: {
      init: async () => ({ playerId: 'acct-a', serverTime: 10, ranked: true, relics: [], effects: {}, ticketsCapLeft: 0 }),
      getSession: () => ({ token: jwt({ usn: 'ken' }), playerId: 'acct-a', expiresAt: now + 1000 }),
      getTicketBalance: () => Promise.resolve({ balance: 3 }),
      exit: () => {},
    },
    location: { protocol: 'https:', hostname: 'play.example.com' },
    config: {},
    events: emitter(),
    assign: () => {},
    now: () => now,
    readHash: () => '',
    writeHash: () => {},
  });
  await signedOut.connect();
  assert.strictEqual(signedOut.state.kind, 'account');
  const logoutSdk = {
    current: { token: jwt({ usn: 'ken' }), playerId: 'acct-a', expiresAt: now + 5000 },
  };
  const logout = CoopHub.createSession({
    sdk: {
      init: async () => ({ playerId: 'acct-a', serverTime: 10, ranked: true, relics: [], effects: {}, ticketsCapLeft: 0 }),
      getSession: () => logoutSdk.current,
      getTicketBalance: () => Promise.resolve({ balance: 3 }),
      exit: () => {},
    },
    location: { protocol: 'https:', hostname: 'play.example.com' },
    config: {},
    events: emitter(),
    assign: () => {},
    now: () => now,
    readHash: () => '',
    writeHash: () => {},
  });
  await logout.connect();
  assert.strictEqual(await logout.refreshBalance(), 3);
  assert.strictEqual(logout.state.balance, 3);
  logoutSdk.current = null;
  logout.checkSession();
  assert.strictEqual(logout.state.kind, 'offline');
  assert.strictEqual(logout.state.balance, null);
  assert.strictEqual(logout.state.message, 'Hub visit ended. Re-enter from the hub to save');

  const broken = CoopHub.createSession({
    sdk: { init: async () => { throw Object.assign(new Error('down'), { code: 'init_failed' }); }, getSession: () => null },
    location: { protocol: 'http:', hostname: 'localhost' },
    config: {},
    readHash: () => '',
    writeHash: () => {},
    assign: () => {},
    events: emitter(),
  });
  await broken.connect();
  assert.strictEqual(broken.state.kind, 'error');
  assert.strictEqual(broken.state.playable, true);
  // SDK 0.12: a hub that never answers makes init reject with a retryable 'timeout' after 15 s.
  // The ticket visit goes on standalone and says why instead of a blank message.
  let hungInits = 0;
  const hung = CoopHub.createSession({
    sdk: { init: async () => { hungInits++; throw Object.assign(new Error('init timed out after 15000 ms'), { code: 'timeout', retryable: true, details: { timeoutMs: 15000 } }); }, getSession: () => null },
    location: { protocol: 'http:', hostname: 'localhost' },
    config: {},
    readHash: () => '#t=ticket-1',
    writeHash: () => {},
    assign: () => {},
    events: emitter(),
  });
  await hung.connect();
  assert.strictEqual(hung.state.kind, 'offline');
  assert.strictEqual(hung.state.playable, true);
  assert.strictEqual(hung.state.ticketError, 'timeout');
  assert.strictEqual(hung.state.message, 'Hub did not answer. Reload to try again');
  assert.strictEqual(hungInits, 1, 'the title is held for one time limit; the ticket stays for a reload (SDK 0.16)');
  const quiet = broken.requestReturn(false);
  assert.strictEqual(quiet.confirm, false);
  assert.strictEqual(broken.state.confirmCount, 0);

  const stale = CoopHub.createSession({
    sdk: {
      init: async () => ({ playerId: 'cached', serverTime: 0, ranked: false, relics: [], effects: {}, ticketsCapLeft: 0 }),
      getSession: () => ({ token: jwt({ uid: 'cached' }), playerId: 'cached', expiresAt: now + 1000 }),
      getTicketBalance: () => { throw new Error('should not read a dead profile'); },
      exit: () => {},
    },
    location: { protocol: 'https:', hostname: 'play.example.com' },
    config: {},
    readHash: () => '',
    writeHash: () => {},
    assign: () => {},
    events: emitter(),
    now: () => now,
  });
  await stale.connect();
  assert.strictEqual(stale.state.kind, 'error');
  assert.strictEqual(stale.state.balance, null);
  assert.strictEqual(stale.state.playerId, null);
  assert.strictEqual(stale.state.playable, true);

  bankedMalformed();
  await bankedStall();
  await bankedInput();
  await bankedHang();

  const build = await import('../scripts/build.mjs');
  const assets = await import('../scripts/check-assets.mjs');
  const built = build.buildDist({ release: false, serverKey: '' });
  assert.ok(built.distFiles.includes('vendor/hub-sdk/dist/hub-sdk.iife.js'));
  assert.ok(built.distFiles.includes('js/hub-link.js'));
  const distScan = assets.scanTree(path.join(root, 'dist'));
  assert.deepStrictEqual(distScan.hits, []);
  assert.deepStrictEqual(distScan.forbidden, []);
  const distSdk = fs.readFileSync(path.join(root, 'dist/vendor/hub-sdk/dist/hub-sdk.iife.js'));
  assert.strictEqual(crypto.createHash('sha256').update(distSdk).digest('hex'), EXPECTED);

  console.log('hub ok');
}

main().catch(err => {
  console.error(err);
  process.exit(1);
});
