// Friends and party trips (public/js/party.js) with the real hub SDK 0.17 on its mock hub, the real net-hub.js
// and rooms that run the game's own simulation: the heartbeat, the way into the party's room, the card.
'use strict';
const assert = require('assert');
const hubMock = require('./hub-mock.cjs');
const { open, settle, same } = require('./fixtures/hub-page.cjs');
const { createAuthorityMatch } = require('./browser-hub-online.cjs');
const NetHub = require('../public/js/net-hub.js');
const CoopParty = require('../public/js/party.js');

const GAME = 'sproto-coop-battle', FAST = 20; // the SDK's seconds pass this much faster
const start = Date.now(), now = () => start + (Date.now() - start) * FAST;
const timers = { now, set: (fn, ms) => setTimeout(fn, ms / FAST), clear: id => clearTimeout(id) };
const until = async (is, what, ms = 8000) => {
  for (const end = Date.now() + ms; !is();) {
    if (Date.now() > end) throw new Error('waited in vain for ' + what);
    await new Promise(done => setTimeout(done, 5));
  }
};
const refusal = code => Object.assign(new Error(code), { code });

/** The mock hub makes a room where the hub's server would, with the game's own match in it. */
function roomsOn(hub) {
  const live = new Map(), made = [];
  hub.realtime.createMatch = (name, params) => {
    const id = 'room-' + (made.length + 1);
    assert.strictEqual(name, 'sproto_coop');
    made.push(params);
    live.set(id, Object.assign(createAuthorityMatch({ id, roster: JSON.parse(params.roster), names: JSON.parse(params.names) }), { pages: new Map() }));
    return id;
  };
  hub.realtime.matchesByLabel = () => [...live.keys()].map(matchId => ({ matchId, label: null }));
  const deliver = room => {
    for (const { to, op, body } of room.drain()) {
      for (const [session, page] of room.pages) if (!to || to.sessionId === session) setImmediate(() => page.hear({ opCode: op, ...JSON.parse(JSON.stringify(body)) }));
    }
  };
  return { live, made, deliver };
}

let sessions = 0;
/** One connection to the rooms, as net-hub.js expects it from the SDK. net: what goes wrong, and what happened. */
function connect(rooms, userId, net) {
  const presence = { userId, sessionId: 's' + ++sessions, username: userId };
  const line = { joined: null, closed: false };
  net.lines.push(line);
  const leave = async () => {
    const room = rooms.live.get(line.joined);
    line.joined = null;
    if (room && room.pages.delete(presence.sessionId)) { room.leave(presence); rooms.deliver(room); }
  };
  return {
    rpc: async (id) => (id === 'coop.version' ? net.version || { enabled: true, protocol: 1, fingerprint: NetHub.FINGERPRINT } : {}),
    async joinMatch(matchId, meta) {
      line.meta = meta;
      net.tries++;
      if (net.hold) await net.hold;
      const error = net.errors.shift();
      if (error) throw typeof error === 'function' ? error() : refusal(error);
      const room = rooms.live.get(matchId);
      if (!room) throw refusal('match_not_found');
      if (!room.rosterAllows(userId)) throw refusal('match_rejected:not_in_roster');
      line.joined = matchId;
      return {
        self: { userId },
        onMessage(hear) { room.pages.set(presence.sessionId, { hear }); },
        send(op, body) {
          net.sent.push([op, body]);
          if (net.deaf) return;
          if (net.refuse && op === NetHub.OP.HELLO && body.devices.length) { room.state.out.push({ to: presence, op: NetHub.OP.REJECT, body: { reason: net.refuse } }); }
          // The room runs this page's version. For an older hub it takes that hub's version for its own.
          else if (op === NetHub.OP.HELLO) room.hello(presence, { ...JSON.parse(JSON.stringify(body)), fingerprint: net.version && body.fingerprint === net.version.fingerprint ? NetHub.FINGERPRINT : body.fingerprint });
          else if (op === NetHub.OP.READY) room.ready(presence);
          else if (op === NetHub.OP.RELEASE) room.release(presence, body);
          rooms.deliver(room);
        },
        leave,
      };
    },
    disconnect() { line.closed = true; void leave(); },
  };
}

/** A page of the game: hub-link.js signed in on the mock hub, and party.js with what main.js would give it. */
async function pageOf(sdk, hub, rooms, page, userId, opts = {}) {
  const game = open(sdk, page), net = { errors: [], lines: [], sent: [], tries: 0, ...opts.net };
  await game.link.connect();
  await settle();
  let loads = opts.failedLoads || 0;
  const me = { game, net, trip: { known: false, over: false }, place: opts.place || 'free', shown: null, device: null, said: [], skew: 0 };
  me.party = CoopParty.create({
    sdk: game.link.sdk(), lib: sdk.HubSDK, trip: me.trip, timers, reloaded: game.state.start === 'resume',
    get store() { if (opts.noStore) throw new Error('blocked'); return page.env.session; },
    me: () => game.state.playerId, clock: () => hub.now() + me.skew, place: () => me.place,
    load: async () => { if (loads-- > 0) throw new Error('offline'); return NetHub; },
    room: () => NetHub.create({ openTransport: async () => connect(rooms, userId, net), setTimeout: timers.set, clearTimeout: timers.clear }),
    device: () => opts.device || 'k1', enter: (ctl, device) => { me.shown = ctl; me.device = device; }, shown: () => me.shown, toast: text => me.said.push(text),
  });
  me.ended = me.party.start();
  return me;
}
const seats = me => me.shown.view().seats.filter(seat => seat.human).map(seat => [seat.accountId, seat.device]);
const seatOf = async (hub, id) => (await hub.plaza('player-1').rpc('party.get')).party.travel?.seats.find(seat => seat.userId === id).state;

async function arrival(size, state, opts = {}) {
  const sdk = hubMock.load(), { hub, page, others } = await sdk.HubSDKMock.mockArrival({ game: GAME, size, state });
  const rooms = roomsOn(hub);
  return { sdk, hub, rooms, page, others, first: await pageOf(sdk, hub, rooms, page, 'player-1', opts) };
}

/** Two pages of one party: the same room, a place each, and the versions that the hub's match asks for. */
async function twoPages() {
  const { sdk, hub, rooms, others, first } = await arrival(2);
  const second = await pageOf(sdk, hub, rooms, others[0], 'player-2', { noStore: true }); // this browser keeps nothing
  await Promise.all([first.ended, second.ended]);
  assert.strictEqual(rooms.made.length, 1, 'one room for both');
  same([first.shown.view().matchId, second.shown.view().matchId], ['room-1', 'room-1']);
  await settle();
  same(seats(first), [['player-1', 'k1'], ['player-2', 'k1']]);
  same([first.device, second.device, first.shown.view().phase], ['k1', 'k1', 'lobby']);
  same(hub.calls('party.arrival')[0].body, { versions: { protocol: String(NetHub.PROTOCOL), fingerprint: NetHub.FINGERPRINT } }, 'the mock does not check them, the hub does');
  same(hub.calls('party.arrived').map(call => call.body.ok), [true, true]);
  same([await seatOf(hub, 'player-1'), await seatOf(hub, 'player-2'), first.said, second.said], ['joined', 'joined', [], []]);
  same([first.trip, second.trip], [{ known: true, over: true }, { known: true, over: true }]);
}

/** Friends see where this player is, from the first moment on. */
async function heartbeat() {
  const { hub, first } = await arrival(2);
  await first.ended;
  assert.ok(hub.calls('social.beat').some(call => call.userId === 'player-1'));
  hub.player('player-1').befriend('player-2');
  same((await hub.plaza('player-2').social.friends.list(0)).map(friend => friend.place), [{ where: 'game', game: GAME, joinable: false }]);
  const beats = hub.calls('social.beat').length;
  first.party.stop();
  await new Promise(done => setTimeout(done, 2 * 45000 / FAST));
  assert.strictEqual(hub.calls('social.beat').length, beats, 'none after the page has left');
}

/** Somebody else is just making the room; no room at all; a trip that is over. */
async function otherAnswers() {
  const wait = await arrival(2, 'wait');
  await until(() => wait.first.trip.known, 'the trip');
  same([wait.first.trip.over, wait.first.shown], [false, null]);
  wait.hub.advance(11000);
  await wait.first.ended;
  same(seats(wait.first), [['player-1', 'k1']]);

  const solo = await arrival(2, 'solo');
  await solo.first.ended;
  same([solo.first.trip, solo.first.shown, solo.first.said], [{ known: false, over: true }, null, []]);

  const ended = await arrival(2, 'ended');
  await ended.first.ended;
  same([ended.first.trip, ended.first.shown, ended.first.said], [{ known: false, over: true }, null, ['The room of your party is closed.']]);
}

/** What can go wrong on the way in. Every try opens its own connection, and none stays open. */
async function trouble() {
  const lost = await arrival(1, 'ready', { failedLoads: 1, net: { errors: ['rt_disconnected', 'rt_timeout'] } });
  await lost.first.ended;
  same([lost.first.net.tries, seats(lost.first)], [3, [['player-1', 'k1']]]);
  same(lost.first.net.lines.map(line => line.closed), [true, true, false]);

  const deaf = await arrival(1, 'ready', { net: { deaf: true } }); // it joins, and then nobody answers
  await until(() => deaf.first.net.tries === 2, 'a second try');
  deaf.first.net.deaf = false;
  await deaf.first.ended;
  same([deaf.first.net.lines[0].closed, seats(deaf.first)], [true, [['player-1', 'k1']]]);

  // The last match is let go of a few seconds after it was left.
  const busy = await arrival(1, 'ready', { net: { errors: ['match_rejected:already_in_match', 'match_rejected:already_in_match'] } });
  await busy.first.ended;
  same([busy.first.net.tries, seats(busy.first)], [3, [['player-1', 'k1']]]);
  const stuck = await arrival(1, 'ready', { net: { errors: Array(99).fill('match_rejected:already_in_match') } });
  await stuck.first.ended;
  same([stuck.first.shown, stuck.first.said], [null, ['You were still in another match, so your party started without you.']]);
  assert.ok(stuck.first.net.lines.every(line => line.closed));

  // The room ended before this page was in it: the hub makes another one.
  const gone = await arrival(1, 'ready');
  gone.first.net.errors.push(() => { gone.rooms.live.delete('room-1'); gone.hub.advance(3000); return refusal('match_not_found'); });
  await gone.first.ended;
  same([gone.rooms.made.length, gone.first.shown && gone.first.shown.view().matchId], [2, 'room-2']);

  const full = await arrival(1, 'ready', { net: { refuse: 'match_full' } });
  await full.first.ended;
  same([full.first.shown, full.first.said, full.first.net.lines.map(line => line.closed)], [null, ['The room of your party is full.'], [true]]);
  same(full.hub.calls('party.arrived').map(call => call.body.code), ['match_full']);

  const dark = await arrival(1, 'ready', { net: { version: { enabled: false } } });
  await dark.first.ended;
  same([dark.first.shown, dark.first.said, dark.first.net.tries], [null, ['Server matches are closed just now. Your party has no room here.'], 0]);

  // The hub has another version than this page. It says so before there is a trip to speak of.
  const old = hubMock.load(), { hub, page } = await old.HubSDKMock.mockArrival({ game: GAME, size: 1 });
  hub.fail('party.arrival', { error: 'version_mismatch', status: 409 }, 99);
  const late = await pageOf(old, hub, roomsOn(hub), page, 'player-1');
  await late.ended;
  assert.strictEqual(hub.calls('party.arrival').length, 1);
  same([late.shown, late.said], [null, ['This page is out of date. Reload it to join your party.']]);
}

/** A hub that is older than this page. net-hub.js plays on two earlier versions, so the way in must not end at the hub's answer. */
async function olderHub() {
  const old = '658a844079162287e6343e114becf24bf00df9f02b3243327d15bd971e952e17', want = { protocol: '1', fingerprint: old };
  for (const [wanted, joins] of [[want, true], [{ ...want, fingerprint: 'f'.repeat(64) }, false], [{ ...want, protocol: '2' }, false]]) {
    const sdk = hubMock.load(), { hub, page } = await sdk.HubSDKMock.mockArrival({ game: GAME, size: 1 });
    hub.fail('party.arrival', { error: 'version_mismatch', want: wanted });
    const me = await pageOf(sdk, hub, roomsOn(hub), page, 'player-1', { net: { version: { enabled: true, protocol: 1, fingerprint: old } } });
    await me.ended;
    const asked = hub.calls('party.arrival').map(call => call.body.versions);
    if (joins) {
      same([asked.length, asked.at(-1), me.net.lines[0].meta.fingerprint], [2, want, old]);
      same([seats(me), me.said], [[['player-1', 'k1']], []]);
    } else same([asked.length, me.net.tries, me.said], [1, 0, ['This page is out of date. Reload it to join your party.']]);
  }
}

/** The connection was gone for so long that the server gave the place up: REJOIN goes the same way in again. */
async function lostPlace() {
  const { sdk, hub, rooms, page, others, first } = await arrival(2), second = await pageOf(sdk, hub, rooms, others[0], 'player-2');
  await Promise.all([first.ended, second.ended]);
  const lose = async () => { const ctl = first.shown; const back = first.party.again(); first.shown = null; await ctl.leave(); first.party.frame(); return back; };
  const old = first.shown;
  same([first.party.holds(old), first.party.holds(null), second.party.holds(old)], [true, false, false]);
  await lose();
  same([first.shown !== old, first.shown.view().matchId, first.party.holds(old), first.party.holds(first.shown), first.said], [true, 'room-1', false, true, []]);
  await settle();
  same(seats(first).sort(), [['player-1', 'k1'], ['player-2', 'k1']]);
  // No way in this time, and a reload tries again.
  first.net.errors.push('match_rejected:match_full');
  await lose();
  same([first.shown, first.said, first.trip.over], [null, ['The room of your party is full.'], true]);
  const next = page.reload(), back = await pageOf(sdk, hub, rooms, next, 'player-1');
  await back.ended;
  assert.strictEqual(back.shown.view().matchId, 'room-1');
  // PLAY ALONE on the way back: the hub keeps the seat of somebody who was in the room, but a reload stays out.
  back.net.hold = new Promise(() => {});
  const ctl = back.shown;
  void back.party.again();
  back.shown = null;
  await ctl.leave();
  await until(() => back.net.tries === 2, 'the join');
  back.party.alone();
  const later = await pageOf(sdk, hub, rooms, next.reload(), 'player-1');
  await later.ended;
  same([await seatOf(hub, 'player-1'), later.shown, later.net.tries], ['joined', null, 0]);
}

/** Play alone: while the page waits, just as the room answers, and before the hub has said anything. */
async function alone() {
  const wait = await arrival(2, 'wait');
  await until(() => wait.first.trip.known, 'the trip');
  wait.first.party.alone();
  await settle();
  assert.strictEqual(await seatOf(wait.hub, 'player-1'), 'declined', 'the others need not wait');
  wait.hub.advance(11000);
  await wait.first.ended;
  same([wait.first.shown, wait.first.said, wait.first.net.tries, wait.rooms.made.length], [null, [], 0, 0]);

  let answer;
  const late = await arrival(1, 'ready', { net: { hold: new Promise(done => { answer = done; }) } });
  await until(() => late.first.net.tries === 1, 'the join');
  late.first.party.alone();
  answer();
  await late.first.ended;
  await settle();
  same([late.first.shown, late.first.said, late.first.net.lines.map(line => [line.joined, line.closed])], [null, [], [[null, true]]], 'a room that was joined meanwhile is left');
  same([...late.rooms.live.values()].map(room => room.pages.size), [0]);
  assert.strictEqual(late.hub.calls('party.arrived').filter(call => call.body.ok).length, 0);

  const early = await arrival(2, 'ready', { place: 'free' });
  early.first.party.alone();
  await early.first.ended;
  await settle();
  same([early.first.shown, early.first.net.tries, await seatOf(early.hub, 'player-1')], [null, 0, 'declined']);
}

/** The trip turns up late: a menu is closed first, and nobody is taken out of a run. */
async function atWork() {
  const menu = await arrival(1, 'ready', { place: 'menu' });
  await until(() => menu.first.trip.known, 'the trip');
  await settle();
  menu.first.party.frame();
  same([menu.first.net.tries, menu.first.shown], [0, null]);
  menu.first.place = 'free';
  menu.first.party.frame();
  await menu.first.ended;
  same(seats(menu.first), [['player-1', 'k1']]);

  const run = await arrival(2, 'ready', { place: 'playing' });
  await run.first.ended;
  await settle();
  same([run.first.net.tries, run.first.shown, run.first.said, await seatOf(run.hub, 'player-1')], [0, null, ['You are playing without your party.'], 'declined']);
}

/** A reload goes back to the same place, but not into a room that the player has left. */
async function reload() {
  const { sdk, hub, rooms, page, first } = await arrival(1);
  await first.ended;
  first.shown.claim('gp0');
  await until(() => first.shown.view().yours.length === 2, 'the second device');
  first.shown.ready();
  const room = rooms.live.get('room-1');
  for (let i = 0; i < 3; i++) { room.loop(Date.now()); rooms.deliver(room); }
  assert.strictEqual(room.state.phase, 'playing');
  first.net.lines[0].joined = null; // the page is gone without a word
  const next = page.reload(), back = await pageOf(sdk, hub, rooms, next, 'player-1', { device: 'gp1' });
  await back.ended;
  same([back.device, back.shown.view().yours, back.shown.view().phase], ['', ['k1', 'gp0'], 'playing'], 'the same two places, and no third');
  same(back.shown.state.wanted, ['k1', 'gp0'], 'and a lost connection asks for these again');
  back.party.frame();
  back.shown = null; // MAIN MENU
  back.party.frame();
  const later = await pageOf(sdk, hub, rooms, next.reload(), 'player-1');
  await later.ended;
  same([later.shown, later.said, later.net.tries], [null, [], 0]);
  // "Rejoin" in the plaza opens the game anew.
  const { party } = await hub.plaza('player-1').rpc('party.get');
  const rejoin = next.reload(await hub.enter(GAME, { player: 'player-1', travel: party.travel.travelId, confirm: true })); // the same tab
  const again = await pageOf(sdk, hub, rooms, rejoin, 'player-1');
  await again.ended;
  same(again.shown.view().yours, ['k1', 'gp0']);
}

/** The party goes on to another game. */
async function theCard() {
  const { sdk, hub, others, rooms, first } = await arrival(2);
  const second = await pageOf(sdk, hub, rooms, others[0], 'player-2');
  await Promise.all([first.ended, second.ended]);
  assert.strictEqual(second.party.card(), null, 'their own trip is no news');
  const leader = hub.plaza('player-1');
  await leader.social.party.travel('sproto-open-world');
  await until(() => second.party.card(), 'the card');
  same(second.party.card(), { id: 'travel-2', text: 'YOUR PARTY IS GOING TO SPROTO OPEN WORLD', go: 'GO WITH PARTY TO SPROTO OPEN WORLD', stay: 'STAY HERE WITHOUT THE PARTY' });
  second.skew = 11 * 60000; // the place is kept for ten minutes, by the hub's clock
  assert.strictEqual(second.party.card(), null);
  second.skew = 0;
  hub.fail('party.stay', 'offline');
  second.party.stay();
  assert.strictEqual(second.party.card(), null, 'it closes at once');
  await until(() => second.party.card(), 'the card again');
  same(second.said, ['The hub did not answer. Try again.']);
  second.party.stay();
  await settle();
  same([second.party.card(), await seatOf(hub, 'player-2'), hub.calls('party.stay').at(-1).body], [null, 'declined', { travelId: 'travel-2' }]);
  // The next trip asks again, also one to a new room of this game.
  await leader.social.party.travel(GAME);
  await until(() => second.party.card(), 'the next card');
  assert.strictEqual(second.party.card().text, 'YOUR PARTY IS GOING TO A NEW CO-OP ROOM');
  await leader.social.party.cancelTravel();
  await until(() => !second.party.card(), 'the end of that trip');
  second.party.stop();
  same(sdk.HubSDK.GAME_IDS.filter(id => id !== GAME && !CoopParty.NAMES[id]), [], 'every game has its name');
}

/** Without friends and parties on the hub nothing is said, and nothing goes on. */
async function switchedOff() {
  for (const features of [[], ['items.v1']]) {
    const sdk = hubMock.load(), hub = sdk.HubSDKMock.createMockHub({ features }), rooms = roomsOn(hub);
    const me = await pageOf(sdk, hub, rooms, hub.page(GAME, { hash: await hub.enter(GAME) }), hub.player().id);
    await me.ended;
    same([me.trip, me.shown, me.said, me.party.card()], [{ known: false, over: true }, null, [], null]);
    const beats = hub.calls('social.beat').length;
    await new Promise(done => setTimeout(done, 2 * 45000 / FAST));
    assert.strictEqual(hub.calls('social.beat').length, beats, 'no heartbeat goes on');
  }
  // A signed-in player who came alone.
  const sdk = hubMock.load(), hub = sdk.HubSDKMock.createMockHub(), rooms = roomsOn(hub);
  const me = await pageOf(sdk, hub, rooms, hub.page(GAME, { hash: await hub.enter(GAME) }), hub.player().id);
  await me.ended;
  same([me.trip, me.said, hub.calls('party.arrival').length], [{ known: false, over: true }, [], 1]);
  // The hub stops answering before it has said a word: that is no news about a party either.
  const mute = await (async () => { hub.fail('party.arrival', 'offline', 99); return pageOf(sdk, hub, rooms, hub.page(GAME, { hash: await hub.enter(GAME, { confirm: true }) }), hub.player().id); })();
  await mute.ended;
  same([mute.trip.over, mute.said], [true, []]);
  // net-hub.js does not load: friends still see this player, and nothing hangs.
  const bare = await pageOf(sdk, hub, rooms, hub.page(GAME, { hash: await hub.enter(GAME, { confirm: true }) }), hub.player().id, { failedLoads: 2 });
  await bare.ended;
  same([bare.trip.over, bare.said], [true, []]);
}

/** The place goes from one device to another in one step of the server. Who was ready before stays ready. */
async function otherDevice() {
  for (const ready of [false, true]) {
    const { rooms, first } = await arrival(1);
    await first.ended;
    const room = rooms.live.get('room-1');
    if (ready) first.shown.ready();
    first.shown.move('k1', 'gp0');
    await settle();
    same([seats(first), first.shown.view().yours], [[['player-1', 'gp0']], ['gp0']]);
    room.loop(Date.now());
    assert.strictEqual(room.state.phase, ready ? 'playing' : 'lobby');
  }
  // A player who gives the place back is not ready any more, also not on the next device.
  const { rooms, first } = await arrival(1);
  await first.ended;
  const room = rooms.live.get('room-1');
  first.shown.ready();
  first.shown.release('k1');
  first.shown.claim('k2');
  first.shown.move('k2', 'gp0');
  room.loop(Date.now());
  assert.strictEqual(room.state.phase, 'lobby');
}

/** A device that the server has no place for is told so. */
function refusedDevice() {
  const state = NetHub.createState();
  NetHub.applyMessage(state, NetHub.OP.REJECT, { reason: 'match_full' }, 1);
  assert.strictEqual(state.message, 'No place is free for that device now');
}

(async () => {
  const all = { twoPages, heartbeat, otherAnswers, trouble, olderHub, lostPlace, alone, atWork, reload, theCard, switchedOff, otherDevice, refusedDevice };
  const only = process.argv.slice(2);
  for (const name of only) assert.ok(all[name], 'no part named ' + name);
  let bad = 0;
  process.exitCode = 1; // a part that never ends lets node leave early
  for (const [name, part] of Object.entries(all)) {
    if (only.length && !only.includes(name)) continue;
    try { await part(); console.log('ok   ' + name); } catch (err) { bad++; console.error('FAIL ' + name + '\n' + (err && err.stack)); }
  }
  if (!bad) console.log('party trips: ok');
  process.exit(bad ? 1 : 0); // a waiting heartbeat must not hold the test
})();
