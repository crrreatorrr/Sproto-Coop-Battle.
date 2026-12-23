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
// What has become of a server room once this player's seat in it is lost. The server notices a dead
// link after up to 25 s, holds the seat for 15 s more and then ends a match without players, and it
// finds no room by a code older than 10 minutes. room: { since, lostAt }, when this device first saw
// the room and when it lost it. The code may be older than that, so 'open' can still be closed.
const CODE_MS = 10 * 60000, ALONE_MS = 45000;
const LOST = {
  open: 'YOUR SEAT WAS GIVEN UP. THE ROOM MAY STILL BE OPEN.', // the only one with a way back
  expired: 'YOUR SEAT WAS GIVEN UP. THE ROOM CODE HAS RUN OUT.',
  closed: 'NOBODY ELSE WAS IN THE ROOM, SO IT IS CLOSED.',
  seat: 'THE SERVER GAVE YOUR SEAT TO THE CPU.', // a quick match has no code to go back by
};
function afterLoss(view, room, at) {
  if (view.phase !== 'ended' || view.endReason !== 'reconnect_timeout') return '';
  const others = (view.seats || []).some(s => s.human && s.accountId !== view.accountId);
  if (!others && at - room.lostAt >= ALONE_MS) return 'closed';
  return !view.code ? 'seat' : at - room.since < CODE_MS ? 'open' : 'expired';
}
// view: NetHub's view of a server match. touch: a keyboard has its own line for all of this, so
// without touch only a match with no picture at all gets a panel. lost: what afterLoss says.
function serverPanel(view, touch, lost) {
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
    return { title: cut ? 'YOU LOST THE CONNECTION' : 'THE MATCH IS OVER', text: cut ? LOST[lost] || LOST.seat : 'THE SERVER CLOSED IT.', actions: (lost === 'open' ? ['rejoin'] : []).concat('practice', 'menu') };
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

// ---------- how long the page was stopped ----------
// A locked phone stops the page without a word, and a dead link shows only after waking. beat() runs
// once a second; a gap between two beats is a time in which nothing ran.
const GAP_MS = 5000, LATE_MS = 30000; // how long after waking a dead link may take to show
function createSleep(now = () => Date.now()) {
  let last = now(), from = 0, to = 0;
  return {
    beat() { const t = now(); if (t - last > GAP_MS) { from = last; to = t; } last = t; },
    // When a link was lost that showed at t: when the page was stopped, if it had just woken up.
    lostAt: t => (to && t >= from && t - to < LATE_MS ? from : t),
  };
}

// ---------- who this guest is ----------
// The host of a practice room knows a guest that comes back by its token (guestBook in net.js). The
// token belongs to the room's code until another room is joined, however the guest left: a menu, a
// reload, the link opened again, or a join that failed. This tab's own token comes first, then the
// browser's last one, for a link that opens a new tab. A copied tab gets both too, so the tabs tell
// each other which token is in use: two players in two tabs stay two guests.
const ME = 'sproto-coop-battle.guest.v1';
const session = () => { try { return root.sessionStorage || null; } catch (err) { return null; } };
const browser = () => { try { return root.localStorage || null; } catch (err) { return null; } };
const channel = () => { try { return new root.BroadcastChannel(ME); } catch (err) { return null; } }; // too old, or blocked
function createIdentity(newToken, stores = [session(), browser()], tabs = channel()) {
  let known = [], trying = null, using = '';
  const tell = message => { if (tabs) tabs.postMessage(message); };
  for (const s of stores) {
    try {
      const v = s && JSON.parse(s.getItem(ME));
      if (v && typeof v.code === 'string' && /^[0-9a-f]{32}$/.test(v.token) && !known.some(k => k.token === v.token)) known.push({ code: v.code, token: v.token });
    } catch (err) { /* blocked or not ours */ }
  }
  if (tabs) tabs.onmessage = ({ data }) => {
    if (!data) return;
    if (data.ask && data.ask === using) tell({ taken: using });
    if (data.taken) known = known.filter(k => k.token !== data.taken);
  };
  known.forEach(k => tell({ ask: k.token }));
  return {
    // Was this guest in that room before?
    knows: code => known.some(k => k.code === code),
    // The token to join that room with: the old one, or the same new one until a join went through.
    token(code) {
      const old = known.find(k => k.code === code);
      if (!old && !(trying && trying.code === code)) trying = { code, token: newToken() };
      using = (old || trying).token;
      tell({ taken: using });
      return using;
    },
    joined(code, token) {
      known = [{ code, token }]; trying = null;
      for (const s of stores) try { if (s) s.setItem(ME, JSON.stringify(known[0])); } catch (err) { /* this page still knows it */ }
    },
    left() { using = ''; },
  };
}

// ---------- the room before a reload ----------
// A phone may throw a background page away and load it again. sessionStorage survives that.
const KEY = 'sproto-coop-battle.room.v1', KEEP_MS = 10 * 60000;
let written = '', wroteAt = 0;
// spot: { role, code, name, link } in a room or a run, or null on the title. link is the room in the
// page's own address. Written when it changes, and once a minute so its age is the player's absence.
function remember(spot, s = session(), at = Date.now()) {
  const key = spot ? [spot.role, spot.code, spot.name, spot.link].join('|') : '';
  if (!s || (key === written && (!spot || at - wroteAt < 60000))) return;
  try {
    if (spot) s.setItem(KEY, JSON.stringify({ role: spot.role, code: spot.code || '', name: spot.name || '', link: spot.link || '', at })); else s.removeItem(KEY);
    written = key; wroteAt = at;
  } catch (err) { written = key; wroteAt = at; /* private mode: nothing to come back to */ }
}
// What the last page left, once.
function recall(s = session(), at = Date.now()) {
  try {
    const raw = s && s.getItem(KEY), v = raw && JSON.parse(raw);
    if (raw) s.removeItem(KEY);
    if (!v || !['local', 'host', 'guest', 'banked'].includes(v.role) || !(at - v.at < KEEP_MS)) return null;
    return { role: v.role, code: /^[A-HJ-NP-Z2-9]{4,12}$/.test(v.code) ? v.code : '', name: String(v.name || '').slice(0, 12), link: String(v.link || '').slice(0, 64) };
  } catch (err) { return null; }
}

const Comeback = { REJOIN_MS, QUIET_MS, createRejoin, afterLoss, serverPanel, guestPanel, createSleep, createIdentity, remember, recall };
root.Comeback = Comeback;
if (typeof module !== 'undefined' && module.exports) module.exports = Comeback;
})(typeof window !== 'undefined' ? window : globalThis);
