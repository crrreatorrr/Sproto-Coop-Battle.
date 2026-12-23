// WebSocket client for the relay in server/server.js, the host's store of guest inputs, and the
// checks a guest runs on what a host sends. The relay forwards a host's lobby and snapshots as
// they are, so a modified host could otherwise crash or hang every guest in its room.
(function (root) {
'use strict';
function connect(handlers) {
  const proto = location.protocol === 'https:' ? 'wss:' : 'ws:';
  const url = (root.SPROTO_SERVER || `${proto}//${location.host}`) + '/ws';
  const ws = new WebSocket(url);
  const api = {
    ws, id: 0, open: false,
    send(msg) { if (ws.readyState === 1) ws.send(JSON.stringify(msg)); },
    close() { try { ws.close(); } catch (e) { /* ignore */ } },
  };
  // On a network that swallows everything the browser itself would wait a minute or more.
  const slow = setTimeout(() => { if (ws.readyState === 0) api.close(); }, 10000);
  ws.onopen = () => { clearTimeout(slow); api.open = true; handlers.open && handlers.open(api); };
  ws.onmessage = e => { let m; try { m = JSON.parse(e.data); } catch (err) { return; } handlers.message && handlers.message(m, api); };
  ws.onclose = () => { clearTimeout(slow); api.open = false; handlers.close && handlers.close(api); };
  // Only a connection that never opened is "could not reach": a later drop is reported by close.
  ws.onerror = () => { if (!api.open && handlers.error) handlers.error('Could not reach the game server at ' + url, api); };
  return api;
}

// What the host holds for each guest device. A press and its release can arrive between two steps,
// so new presses are kept until a step has read them. A guest sends at least 15 times a second;
// one that goes silent (dead link, hidden tab) reads as idle instead of repeating its last input.
const STALE_MS = 1000;
function remoteInputs() {
  const guests = new Map(); // guest id -> { at, devs: { dev: { bits, fresh, out } } }
  return {
    set(id, inp, now) {
      let guest = guests.get(id);
      if (!guest) guests.set(id, guest = { at: now, devs: {} });
      guest.at = now;
      for (const dev in guest.devs) if (!inp || !(dev in inp)) guest.devs[dev].bits = 0; // let go; an unread press still counts
      for (const dev in inp || {}) {
        const bits = inp[dev] | 0, d = guest.devs[dev] || (guest.devs[dev] = { bits: 0, fresh: 0, out: 0 });
        d.fresh |= bits & ~d.bits;
        d.bits = bits;
      }
    },
    // The bits for one simulation step.
    read(id, dev, now) {
      const guest = guests.get(id), d = guest && guest.devs[dev];
      if (!d) return 0;
      if (now - guest.at > STALE_MS) { d.bits = d.fresh = d.out = 0; return 0; }
      const again = d.fresh & d.out; // released and pressed again since the last step: show the gap first
      d.out = (d.bits | d.fresh) & ~again;
      d.fresh = again;
      return d.out;
    },
    drop(id) { guests.delete(id); },
    clear() { guests.clear(); },
  };
}

// ---------- a guest that comes back ----------
// Each connection gets a new id, and the relay may count a dead link as open for 25 s more. So a
// guest also sends a random token when it joins, the same one each time it comes back. The relay
// gives it to the host only and no lobby or snapshot holds it: an id, which everyone in the room
// can see, is not enough to get another guest's seat.
const TOKEN = /^[0-9a-f]{32}$/, KEEP_GUESTS = 32;
const AWAIT_MS = 45000; // as long as a guest goes back by itself (REJOIN_MS in comeback.js)
const newToken = () => Array.from(root.crypto.getRandomValues(new Uint8Array(16)), b => b.toString(16).padStart(2, '0')).join('');
// What the host knows about its guests, by token.
function guestBook(now = () => Date.now()) {
  const book = new Map(); // token -> { id, away, seats: [{ i, dev }] }; away: since when, or 0; seats are noted then
  const replaced = new Set(); // old ids of guests that are back under a new one
  const held = (slots, id) => slots.map((s, i) => ({ s, i })).filter(({ s }) => s.ctrl === 'remote' && s.owner === id).map(({ s, i }) => ({ i, dev: s.dev }));
  const all = () => Array.from(book.entries());
  return {
    // A guest joined: the id and the seats it had before, or null when it was not here.
    arrive(id, token, slots) {
      if (typeof token !== 'string' || !TOKEN.test(token)) return null;
      const was = book.get(token);
      book.set(token, { id, away: 0, seats: [] });
      if (book.size > KEEP_GUESTS) { const old = all().find(([, g]) => g.away); if (old) book.delete(old[0]); }
      if (!was) return null;
      if (!was.away) replaced.add(was.id);
      return { id: was.id, seats: was.away ? was.seats : held(slots, was.id) };
    },
    // The relay closed a link. False when its guest is back already, on another one.
    leave(id, slots) {
      if (replaced.delete(id)) return false;
      const row = all().find(([, g]) => g.id === id);
      if (row) Object.assign(row[1], { away: now(), seats: held(slots, id) });
      return true;
    },
    // Is a guest that went away still expected back in seat i? Later it gets the seat only if it is free.
    awaited: i => all().some(([, g]) => g.away && now() - g.away < AWAIT_MS && g.seats.some(s => s.i === i)),
    clear() { book.clear(); replaced.clear(); },
  };
}

// ---------- checks on a host's messages ----------
const isObj = v => !!v && typeof v === 'object' && !Array.isArray(v);
const index = (v, n) => Number.isInteger(v) && v >= 0 && v < n;
const BIG = /^(sc|t|id)$/; // scores, clocks and ids; every other number is a position, a size or a count
// Every value is plain data of a sane size: numbers in range, short strings, short lists, shallow.
function plain(v, key, depth) {
  if (v === null || v === undefined || typeof v === 'boolean') return true;
  if (typeof v === 'number') return Number.isFinite(v) && Math.abs(v) <= (BIG.test(key) ? 1e12 : 1e6);
  if (typeof v === 'string') return v.length <= 200;
  if (typeof v !== 'object' || depth > 5) return false;
  if (Array.isArray(v)) return v.length <= 400 && v.every(x => plain(x, key, depth + 1));
  const keys = Object.keys(v);
  return keys.length <= 60 && keys.every(k => plain(v[k], k, depth + 1));
}
const placed = o => isObj(o) && typeof o.x === 'number' && typeof o.y === 'number';
const text = v => v === undefined || v === null || typeof v === 'string';
// known: how many { fighters, bosses, weapons, foeWeapons } this build has.
function snapshotOk(s, known) {
  if (!isObj(s) || !plain(s, '', 0)) return false;
  const byBoss = o => (o.bi == null || index(o.bi, known.bosses)) && (o.ph == null || index(o.ph, 2));
  const fid = o => index(o.f, known.fighters), list = (v, ok) => Array.isArray(v) && v.every(ok);
  if (typeof s.mode !== 'string' || !index(s.si, known.bosses) || typeof s.t !== 'number' || typeof s.camX !== 'number' || typeof s.len !== 'number') return false;
  if (!list(s.players, p => placed(p) && fid(p) && index(p.s, 4) && index(p.w, known.weapons) && typeof p.st === 'string' && text(p.n) && Array.isArray(p.pw)) || s.players.length !== 4) return false;
  if (!list(s.enemies, e => placed(e) && fid(e) && index(e.w, known.foeWeapons) && typeof e.st === 'string')) return false;
  if (!list(s.projs, p => placed(p) && typeof p.k === 'string' && (p.f == null || fid(p)) && byBoss(p))) return false;
  if (!list(s.items, i => placed(i) && typeof i.k === 'string') || !list(s.fx, f => placed(f) && typeof f.k === 'string' && text(f.tx) && byBoss(f))) return false;
  if (!list(s.hz, h => isObj(h) && ['y', 'x0', 'x1', 't', 'l', 'hf'].every(k => typeof h[k] === 'number') && Math.abs(h.x1 - h.x0) <= 5000 && h.hf >= 4 && h.hf <= 200)) return false;
  if (s.banner != null && !(isObj(s.banner) && text(s.banner.text) && text(s.banner.sub))) return false;
  return s.boss == null || (placed(s.boss) && index(s.boss.bi, known.bosses) && index(s.boss.ph, 2) && typeof s.boss.st === 'string');
}
function slotsOk(slots, known) {
  return Array.isArray(slots) && slots.length === 4 && slots.every(s => isObj(s) && plain(s, '', 1) && index(s.fid, known.fighters)
    && ['local', 'remote', 'cpu', 'none'].includes(s.ctrl) && text(s.label) && text(s.name) && text(s.classId) && text(s.dev));
}
const Net = { connect, remoteInputs, newToken, guestBook, snapshotOk, slotsOk, STALE_MS };
root.Net = Net;
if (typeof module !== 'undefined' && module.exports) module.exports = Net;
})(typeof window !== 'undefined' ? window : globalThis);
