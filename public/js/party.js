// Friends and party trips (docs/coop-hub.md): friends see "in Coop Battle", a card says that the party goes
// to another game, and a player who came here with the party gets into its room without a code. main.js
// loads this script only for the visit of a signed-in player, and draws the card and the waiting.
// The rules of a trip are the hub's and its SDK's (HubSDK.createSocial, HubSDK.runPartyArrival).
(function (root) {
'use strict';
const HERE = 'sproto-coop-battle';
// The hub names a game by its id only.
const NAMES = {
  'hpos10i': 'HPOS10I', 'nobu': 'NOBU', 'peoples-bitcoin': 'PEOPLE\'S BITCOIN', 'sproto': 'SPROTO DUEL', 'sproto-arcade': 'SPROTO ARCADE',
  'sproto-fighter': 'SPROTO FIGHTER', 'sproto-open-world': 'SPROTO OPEN WORLD', 'sproto-racer': 'SPROTO RACER',
};
// Why the way into the party's room ended. A code without words here gets the last line.
const GONE = 'You are not in that party any more.', CLOSED = 'The room of your party is closed.', NOT_NOW = 'Server matches are closed just now. Your party has no room here.';
const NO_ANSWER = 'Could not reach the room of your party.';
const WORDS = {
  version_mismatch: 'This page is out of date. Reload it to join your party.', party_too_small: 'Your party did not come along this time.',
  room_ended: CLOSED, match_ended: CLOSED, match_not_found: CLOSED, removed: GONE, not_in_roster: GONE, not_on_travel: GONE,
  match_full: 'The room of your party is full.', already_in_match: 'You were still in another match, so your party started without you.',
  replaced: 'You are in that room in another tab or on another device.', capacity_dark: NOT_NOW, game_unavailable: NOT_NOW,
  room_failed: 'Could not open a room for your party. Reload the page to try again.',
  timeout: NO_ANSWER, rt_timeout: NO_ANSWER, rt_connect_failed: NO_ANSWER, rt_disconnected: NO_ANSWER, rt_closed: NO_ANSWER,
};
const words = code => WORDS[code] || 'Could not join your party.';
// The hub only says these to somebody who came with a party. (The SDK says room_failed also when the hub
// has not answered at all, and then nobody knows of a party.)
const SEATED = ['version_mismatch', 'room_failed', 'game_unavailable'];
// The trip whose room this player has left. A reload of the page must not put them back in.
const LEFT = 'sproto-coop-battle.party.v1';

// host: what main.js gives.
//   sdk, lib       the hub's SDK for this visit, and its script's global
//   trip           { known, over, back }: is there a room to go to, is the way there done with, and was this
//                  player in it before. Shared with
//                  main.js, which ends the way with "Play alone" (alone() below)
//   reloaded       this page load goes on with a visit; it did not come from the hub
//   me(), clock()  this player's id; the hub's time in ms
//   place()        what the player does: 'free', 'menu' (something is open) or 'playing'
//   load()         loads net-hub.js and resolves with NetHub
//   room()         a new controller for a server match, off the screen
//   device()       the device that takes a place in the room
//   enter(ctl, device)  shows the room. device: the one that has just got a place, or ''
//   shown()        the controller on the screen
//   toast(text), timers
//   store          this tab's storage; reading it may throw
function create(host) {
  const { trip } = host, social = host.lib.socialFromSdk(host.sdk, { timers: host.timers });
  if (!social) return null;
  // The SDK knows this page's list of features by the object, so the object stays and its function changes.
  const ask = social.arrival;
  let hub = null, pin = null; // pin: the versions of a hub that has not taken this page's yet
  let travelId = '', named = false, room = null, inside = false, away = false, stopped = false;
  let gate = null; // a join that waits until the player has closed a menu
  let answered = ''; // the trip this player stays out of
  const quiet = job => job.catch(() => {});
  const memory = (id) => {
    try {
      if (id === undefined) return host.store.getItem(LEFT);
      host.store.setItem(LEFT, id);
    } catch (err) { /* private mode */ }
    return null;
  };

  function drop() {
    if (inside || !room) return; // the room on the screen is main.js's
    quiet(room.leave());
    room = null;
  }
  // The way to the room is over before it began: nobody there waits for this player. The hub keeps the seat of
  // somebody who has been in the room before, so this tab remembers it too.
  const decline = id => { memory(id); quiet(social.party.stay(id)); };

  // Play alone. An answer that comes later is ignored, and a room joined meanwhile is left.
  function alone() {
    trip.over = true;
    if (inside) return;
    if (travelId) decline(travelId);
    drop();
    frame();
  }

  // Once a frame, and when something of the trip changes.
  function frame() {
    if (inside && !away && host.shown() !== room) { away = true; memory(travelId); }
    if (!trip.over && trip.known && host.place() === 'playing') { host.toast('You are playing without your party.'); alone(); return; }
    if (!gate || (!trip.over && host.place() !== 'free')) return;
    const go = gate;
    gate = null;
    go();
  }

  async function join({ matchId }) {
    await new Promise(done => { gate = done; frame(); });
    const left = () => Object.assign(new Error('left'), { code: 'left' });
    if (trip.over) throw left();
    drop(); // the connection of an earlier try
    const ctl = room = host.room(), device = host.device();
    let fresh = false;
    try { fresh = await ctl.joinMatch(matchId, device); } catch (err) {
      if (room === ctl) drop();
      throw err;
    }
    inside = trip.over = true;
    memory('');
    host.enter(ctl, fresh ? device : '');
  }

  // An older hub that net-hub.js can still play on names its own versions. It is asked once more with those.
  const versed = versions => ask(pin || versions).catch(err => {
    const want = !pin && err && err.code === 'version_mismatch' && err.details && err.details.want;
    if (!want || !hub.speaks(want.protocol, want.fingerprint)) throw err;
    return ask(pin = want);
  });

  async function arrive() {
    social.arrival = async versions => {
      const answer = stopped ? null : await versed(versions).catch(err => {
        if (err && SEATED.includes(err.code)) named = true;
        throw err;
      });
      if (!answer || stopped) return null;
      if (host.reloaded && memory() === answer.travelId) return null;
      const open = answer.state === 'ready' || answer.state === 'wait';
      if (trip.over) { if (open) decline(answer.travelId); return null; }
      named = true;
      if (open) { travelId = answer.travelId; trip.known = true; }
      return answer;
    };
    let end = { result: 'none' };
    try {
      hub = await host.load().catch(host.load);
      end = await host.lib.runPartyArrival(social, { versions: { protocol: String(hub.PROTOCOL), fingerprint: hub.FINGERPRINT }, join }, host.timers);
    } catch (err) { console.warn('[party] no way into a room', (err && err.message) || err); } // net-hub.js did not load
    const mine = !trip.over; // the player has not gone on by themselves
    trip.over = true;
    drop();
    frame();
    if (mine && named && end.result === 'failed') host.toast(words(end.code));
  }

  // The connection was gone for so long that the server gave the place up. The same way in again, as after a reload.
  function again() {
    room = null;
    inside = away = trip.over = false;
    trip.back = true;
    return arrive();
  }

  // The party goes somewhere else and keeps a place for this player: { text, go, stay }, or null.
  function card() {
    const party = social.party.current, to = party && party.travel;
    if (!to || to.travelId === answered || host.clock() >= to.enterBy) return null;
    const seat = to.seats.find(one => one.userId === host.me());
    if (!seat || seat.state !== 'held') return null;
    const name = to.game === HERE ? 'A NEW CO-OP ROOM' : NAMES[to.game] || 'ANOTHER GAME';
    return { id: to.travelId, text: 'YOUR PARTY IS GOING TO ' + name, go: 'GO WITH PARTY TO ' + name, stay: 'STAY HERE WITHOUT THE PARTY' };
  }
  function stay() {
    const to = card();
    if (!to) return;
    answered = to.id;
    social.party.stay(to.id).catch(err => {
      if (answered !== to.id || stopped || (err && err.code && !err.retryable)) return; // the hub has no trip to stay out of
      answered = '';
      host.toast('The hub did not answer. Try again.');
    });
  }

  return {
    // The heartbeat goes on until the visit ends. The way to a room is asked for once per page load.
    start() { social.start(); return arrive(); },
    // This page leaves, or its player is not signed in any more. A match on the screen is main.js's.
    stop() {
      stopped = trip.over = true;
      social.stop();
      drop();
      frame();
    },
    // Is this the controller of the party's room?
    holds: ctl => inside && ctl === room,
    frame, alone, again, card, stay,
  };
}

const CoopParty = { create, words, NAMES };
root.CoopParty = CoopParty;
if (typeof module !== 'undefined' && module.exports) module.exports = CoopParty;
})(typeof window !== 'undefined' ? window : globalThis);
