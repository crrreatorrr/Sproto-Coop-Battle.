// Coming back after a phone was locked, another app was in front or the link dropped: when to rejoin
// a practice room, what to tell the player while a match is out of reach, and which room this tab was
// in before the browser reloaded it. main.js owns the connections and draws the panels.
(function (root) {
'use strict';
// The relay drops a silent guest after 25 s and only then frees its place in a full room, so asking
// has to go on for longer than that.
const REJOIN_MS = 45000;
const DELAYS = [300, 1000, 2000, 4000, 5000];
const ATTEMPT_MS = 6000; // a link that neither opens nor answers in this time counts as failed
// Relay answers that can change by themselves. "Room X not found" and "Host left the game" cannot.
const RETRY = /full|too many|could not reach|closed/i;

// Asks for the same room until it is back, the answer is final or the time is up.
// opts: join(room) opens a connection; gaveUp(why); now(), later(fn, ms) and cancel(id) are for tests.
function createRejoin(opts) {
  const now = opts.now || (() => Date.now());
  const later = opts.later || ((fn, ms) => setTimeout(fn, ms)), cancel = opts.cancel || (id => clearTimeout(id));
  let job = null;
  function again() {
    const mine = job, wait = DELAYS[Math.min(job.tries, DELAYS.length - 1)];
    cancel(job.timer);
    job.timer = later(() => {
      if (job !== mine) return;
      job.tries++;
      job.timer = later(() => { if (job === mine) failed('Could not reach the room'); }, Math.min(ATTEMPT_MS, Math.max(1000, job.until - now())));
      opts.join(job.room);
    }, Math.min(wait, Math.max(0, job.until - now())));
  }
  // An attempt ended without the room.
  function failed(why) {
    if (!job) return;
    if (RETRY.test(why || '') && now() < job.until) { again(); return; }
    cancel(job.timer); job = null;
    opts.gaveUp(why);
  }
  return {
    get room() { return job && job.room; },
    msLeft: () => (job ? Math.max(0, job.until - now()) : 0),
    start(room) {
      if (job) return;
      job = { room, until: now() + REJOIN_MS, tries: 0, timer: null };
      again();
    },
    failed,
    // The room is back: hands over the room and ends the job.
    done() { const room = job && job.room; if (job) cancel(job.timer); job = null; return room; },
    stop() { if (job) cancel(job.timer); job = null; },
  };
}

// ---------- panels ----------
// { title, text, actions } or null while the match needs no panel. Actions: 'rejoin' (the same room
// again), 'practice' (a new local run), 'menu' (the title). Texts fit two short lines on a phone.
const QUIET_MS = 8000; // a match this long without a word from the other side gets a panel
const seconds = ms => Math.max(0, Math.ceil(ms / 1000));
const OVER = { gameover: 1, victory: 1 };
// Whether a server room can still take this player back once the seat is lost. The server ends a match
// when the hold of its last player is over, closes a lobby 30 s after everybody left it, and finds no
// room by a code older than 10 minutes. room: { since, lostAt }, when this device first saw the room
// and when it lost it. The code may be older than that, so a rejoin can still find the room closed.
const CODE_MS = 10 * 60000, EMPTY_LOBBY_MS = 30000;
const others = view => (view.seats || []).some(s => s.human && s.accountId !== view.accountId);
function canRejoin(view, room, at) {
  if (!view.code || view.phase !== 'ended' || view.endReason !== 'reconnect_timeout' || at - room.since >= CODE_MS) return false;
  return others(view) || (!view.snapshot && at - room.lostAt < EMPTY_LOBBY_MS);
}
// view: NetHub's view of a server match. touch: a keyboard has its own line for all of this, so
// without touch only a match with no picture at all gets a panel. again: offer to join it again.
function serverPanel(view, touch, again) {
  if (!view) return null;
  const mode = view.snapshot && view.snapshot.mode;
  if (OVER[mode] || (view.snapshot && !touch)) return null;
  if (view.phase === 'playing' && view.snapshot) return view.stalledMs > QUIET_MS ? { title: 'NO SIGNAL FROM THE SERVER', text: 'YOUR CONNECTION MAY BE GONE. WAITING ' + Math.floor(view.stalledMs / 1000) + ' S.', actions: ['menu'] } : null;
  if (view.phase === 'playing') return { title: 'JOINING THE MATCH', text: 'WAITING FOR THE SERVER.', actions: ['menu'] };
  if (view.phase === 'reconnecting') {
    const text = view.restarting ? 'ASKING THE SERVER FOR THE MATCH' + (view.resumeMs > 0 ? ' AGAIN IN ' + seconds(view.resumeMs) + ' S.' : '.') : 'YOUR SEAT IS HELD FOR ' + seconds(view.reconnectMs) + ' S.';
    return { title: 'RECONNECTING', text, actions: ['menu'] };
  }
  if (view.phase === 'replaced') return { title: 'PLAYING SOMEWHERE ELSE', text: 'THIS ACCOUNT OPENED THE GAME IN ANOTHER TAB OR DEVICE.', actions: ['practice', 'menu'] };
  if (view.phase === 'ended') {
    const cut = view.endReason === 'reconnect_timeout';
    const text = !cut ? 'THE SERVER CLOSED IT.' : again ? 'YOUR SEAT WAS GIVEN UP. THE ROOM MAY STILL BE OPEN.' : others(view) ? 'YOUR SEAT WAS GIVEN UP. THE ROOM CODE HAS RUN OUT.' : 'NOBODY ELSE WAS IN THE ROOM, SO IT IS CLOSED.';
    return { title: cut ? 'YOU LOST THE CONNECTION' : 'THE MATCH IS OVER', text, actions: (again ? ['rejoin'] : []).concat('practice', 'menu') };
  }
  return null;
}
// A guest in a practice room. left: ms the rejoin still has (0: not rejoining); quiet: ms without a
// word from the host.
function guestPanel({ left, quiet, touch }) {
  if (left > 0) return { title: 'RECONNECTING', text: 'GOING BACK TO THE ROOM. ' + seconds(left) + ' S LEFT.', actions: ['menu'] };
  if (touch && quiet > QUIET_MS) return { title: 'NO SIGNAL FROM THE HOST', text: 'THEIR PHONE MAY BE LOCKED. WAITING ' + Math.floor(quiet / 1000) + ' S.', actions: ['rejoin', 'menu'] };
  return null;
}

// ---------- the room before a reload ----------
// A phone may throw a background page away and load it again. sessionStorage survives that.
const KEY = 'sproto-coop-battle.room.v1', KEEP_MS = 10 * 60000;
const store = () => { try { return root.sessionStorage || null; } catch (err) { return null; } };
let written = '', wroteAt = 0;
// spot: { role, code, name, token, link } in a room or a run, or null on the title. token is how the
// host of a relay room knows this guest again (net.js); link is the room in the page's own address.
// Written when it changes, and once a minute so its age is the player's absence.
function remember(spot, s = store(), at = Date.now()) {
  const key = spot ? [spot.role, spot.code, spot.name, spot.token, spot.link].join('|') : '';
  if (!s || (key === written && (!spot || at - wroteAt < 60000))) return;
  try {
    if (spot) s.setItem(KEY, JSON.stringify({ role: spot.role, code: spot.code || '', name: spot.name || '', token: spot.token || '', link: spot.link || '', at })); else s.removeItem(KEY);
    written = key; wroteAt = at;
  } catch (err) { written = key; wroteAt = at; /* private mode: nothing to come back to */ }
}
// What the last page left, once.
function recall(s = store(), at = Date.now()) {
  try {
    const raw = s && s.getItem(KEY), v = raw && JSON.parse(raw);
    if (raw) s.removeItem(KEY);
    if (!v || !['local', 'host', 'guest', 'banked'].includes(v.role) || !(at - v.at < KEEP_MS)) return null;
    return { role: v.role, code: /^[A-HJ-NP-Z2-9]{4,12}$/.test(v.code) ? v.code : '', name: String(v.name || '').slice(0, 12), token: String(v.token || '').slice(0, 32), link: String(v.link || '').slice(0, 64) };
  } catch (err) { return null; }
}

const Comeback = { REJOIN_MS, QUIET_MS, createRejoin, canRejoin, serverPanel, guestPanel, remember, recall };
root.Comeback = Comeback;
if (typeof module !== 'undefined' && module.exports) module.exports = Comeback;
})(typeof window !== 'undefined' ? window : globalThis);
