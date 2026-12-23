// Coming back after a lock, an app switch or a dropped link (public/js/comeback.js).
'use strict';
const assert = require('assert');
const path = require('path');
const C = require(path.join(__dirname, '..', 'public/js/comeback.js'));

// A clock whose timers run by hand.
function clock() {
  let t = 0, id = 0; const jobs = new Map();
  return {
    now: () => t, later: (fn, ms) => { jobs.set(++id, { at: t + ms, fn }); return id; }, cancel: i => jobs.delete(i), size: () => jobs.size,
    run(ms) {
      const end = t + ms;
      for (;;) {
        const next = [...jobs].filter(([, j]) => j.at <= end).sort((a, b) => a[1].at - b[1].at)[0];
        if (!next) break;
        jobs.delete(next[0]); t = next[1].at; next[1].fn();
      }
      t = end;
    },
  };
}
const room = { code: 'ABCD', name: 'ada' };
const setup = () => { const c = clock(), log = []; return { c, log, r: C.createRejoin({ ...c, join: x => log.push('join ' + x.code), gaveUp: why => log.push('gave up: ' + why) }) }; };

{ // the room comes back
  const { c, log, r } = setup();
  assert.strictEqual(r.msLeft(), 0);
  r.start(room); r.start({ code: 'ZZZZ' });
  c.run(400);
  assert.deepStrictEqual(log, ['join ABCD'], 'a second drop does not start a second job');
  r.failed('Connection closed'); c.run(1100);
  assert.strictEqual(log.length, 2);
  assert.strictEqual(r.done(), room);
  assert.strictEqual(r.room, null);
  c.run(60000);
  assert.strictEqual(log.length, 2, 'nothing runs after done');
  assert.strictEqual(c.size(), 0);
}
{ // a full room (this guest's own dead link still counts) is asked again for longer than the relay's 25 s
  const { c, log, r } = setup();
  r.start(room);
  for (let i = 0; i < 40 && r.room; i++) { const n = log.length; c.run(5000); if (r.room && log.length > n) r.failed('Room is full'); }
  assert.strictEqual(log[log.length - 1], 'gave up: Room is full');
  assert.ok(c.now() >= C.REJOIN_MS && C.REJOIN_MS > 30000, 'kept asking for ' + c.now());
  assert.ok(log.length < 16, 'and did not hammer the relay: ' + log.length);
}
for (const why of ['Room ABCD not found', 'Host left the game', 'Room code is invalid']) { // final answers
  const { c, log, r } = setup();
  r.start(room); c.run(400); r.failed(why);
  assert.deepStrictEqual(log, ['join ABCD', 'gave up: ' + why]);
  c.run(60000);
  assert.strictEqual(log.length, 2);
}
{ // a network that swallows everything: no answer at all, so each attempt and then the job must end
  const { c, log, r } = setup();
  r.start(room);
  c.run(C.REJOIN_MS / 2);
  assert.ok(log.length > 2, 'a silent attempt is followed by another: ' + log.length);
  c.run(C.REJOIN_MS / 2 + 2000);
  assert.strictEqual(r.room, null, 'and it gives up in time');
  assert.match(log[log.length - 1], /^gave up: Could not reach/);
  assert.strictEqual(c.size(), 0, 'no timer is left');
}
{ // the player leaves
  const { c, log, r } = setup();
  r.start(room); r.stop(); c.run(60000); r.failed('Connection closed');
  assert.deepStrictEqual(log, []);
}

// ---- panels: no state of a server match may leave a phone with a still picture and no way on ----
const snap = { mode: 'play' };
const phases = ['playing', 'reconnecting', 'ended', 'replaced'];
for (const phase of phases) for (const snapshot of [null, snap]) {
  const p = C.serverPanel({ phase, snapshot, code: '', reconnectMs: 9100, endReason: 'reconnect_timeout' }, true);
  if (phase === 'playing' && snapshot) { assert.strictEqual(p, null); continue; }
  assert.ok(p && p.title && p.text && p.actions.includes('menu'), phase + ' has a way out');
  assert.ok(p.title.length <= 26 && p.text.length <= 60, phase + ' fits a phone');
}
assert.ok(C.serverPanel({ phase: 'reconnecting', snapshot: null, reconnectMs: 9100 }, false), 'without a picture every device gets the panel');
assert.strictEqual(C.serverPanel({ phase: 'reconnecting', snapshot: snap, reconnectMs: 9100 }, false), null, 'a keyboard keeps its status line');
assert.ok(C.serverPanel({ phase: 'reconnecting', snapshot: snap, reconnectMs: 9100 }, true).text.includes('10 S'));
assert.ok(C.serverPanel({ phase: 'reconnecting', restarting: true, resumeMs: 3000 }, true).text.includes('3 S'));
// REJOIN is offered only while the room can take the player back.
{
  const me = { human: true, accountId: 'me' }, ada = { human: true, accountId: 'ada' }, cpu = { human: false, accountId: '' };
  const lost = { phase: 'ended', code: 'ABCDEFGHJKLM', endReason: 'reconnect_timeout', accountId: 'me', snapshot: snap }, min = 60000;
  const panel = (view, room, at) => C.serverPanel(view, true, C.canRejoin(view, room, at)), offers = (...a) => panel(...a).actions.includes('rejoin');
  const party = { ...lost, seats: [me, ada, cpu, cpu] }, solo = { ...lost, seats: [me, cpu, cpu, cpu] }, room = { since: 0, lostAt: 4 * min };
  assert.deepStrictEqual(panel(party, room, 5 * min).actions, ['rejoin', 'practice', 'menu']);
  assert.ok(!offers(party, room, 10 * min), 'its code has run out');
  assert.ok(/CODE HAS RUN OUT/.test(panel(party, room, 10 * min).text));
  assert.ok(!offers(solo, room, 4 * min + 15000), 'the server ends a match when its last player is gone');
  assert.ok(/NOBODY ELSE WAS IN/.test(panel(solo, room, 5 * min).text));
  assert.ok(offers({ ...solo, snapshot: null }, room, 4 * min + 15000) && !offers({ ...solo, snapshot: null }, room, 4 * min + 30000), 'an empty lobby stays open for 30 s');
  assert.ok(!offers({ ...party, code: '' }, room, 5 * min), 'a match from the queue has no code');
  for (const endReason of ['abandoned', 'resume_failed', 'server_restart', '']) { const p = panel({ ...party, endReason }, room, 5 * min); assert.ok(!p.actions.includes('rejoin') && /SERVER CLOSED IT/.test(p.text), endReason); }
  assert.ok(![party, solo].some(v => [1, 5, 11].some(m => /WENT ON WITHOUT YOU/.test(panel(v, room, m * min).text))));
}
for (const mode of ['gameover', 'victory']) assert.strictEqual(C.serverPanel({ phase: 'ended', snapshot: { mode } }, true), null, 'the run summary covers a finished match');
assert.strictEqual(C.serverPanel({ phase: 'playing', snapshot: snap, stalledMs: 2000 }, true), null, 'a short stall has its own line');
assert.ok(C.serverPanel({ phase: 'playing', snapshot: snap, stalledMs: 12000 }, true).text.includes('12 S'));
assert.strictEqual(C.serverPanel({ phase: 'playing', snapshot: snap, stalledMs: 12000 }, false), null);
assert.strictEqual(C.serverPanel(null, true), null);
assert.strictEqual(C.guestPanel({ left: 0, quiet: 2000, touch: true }), null);
assert.strictEqual(C.guestPanel({ left: 0, quiet: 60000, touch: false }), null);
assert.ok(C.guestPanel({ left: 0, quiet: 60000, touch: true }).actions.includes('rejoin'));
assert.ok(C.guestPanel({ left: 12000, quiet: 0, touch: false }).text.includes('12 S'));

// ---- the room before a reload ----
function memory(fail) {
  const m = new Map();
  const guard = fn => (...a) => { if (fail) throw new Error('blocked'); return fn(...a); };
  return { getItem: guard(k => (m.has(k) ? m.get(k) : null)), setItem: guard((k, v) => { m.set(k, v); writes++; }), removeItem: guard(k => { m.delete(k); }) };
}
let writes = 0;
{
  const s = memory();
  C.remember({ role: 'guest', code: 'ABCD', name: 'ada', token: 'ab12', link: 'ABCD' }, s, 1000); C.remember({ role: 'guest', code: 'ABCD', name: 'ada', token: 'ab12', link: 'ABCD' }, s, 2000);
  assert.strictEqual(writes, 1, 'an unchanged room is not written every frame');
  // A long match: its age counts from the last minute in it, not from the start.
  for (let t = 3000; t < 20 * 60000; t += 5000) C.remember({ role: 'guest', code: 'ABCD', name: 'ada', token: 'ab12', link: 'ABCD' }, s, t);
  assert.ok(writes < 25, 'once a minute: ' + writes);
  assert.deepStrictEqual(C.recall(s, 25 * 60000), { role: 'guest', code: 'ABCD', name: 'ada', token: 'ab12', link: 'ABCD' });
  assert.strictEqual(C.recall(s, 5000), null, 'told once');
  C.remember({ role: 'local', code: '', name: '' }, s, 1000);
  assert.strictEqual(C.recall(s, 1000 + 11 * 60000), null, 'too old');
  C.remember({ role: 'local', code: '<b>', name: '' }, s, 1000);
  assert.deepStrictEqual(C.recall(s, 2000), { role: 'local', code: '', name: '', token: '', link: '' });
  C.remember(null, s, 1);
  assert.strictEqual(C.recall(s, 2), null, 'leaving forgets it');
  s.setItem('sproto-coop-battle.room.v1', '{bad'); assert.strictEqual(C.recall(s, 2), null);
  assert.strictEqual(C.recall(memory(true)), null, 'blocked storage');
  C.remember({ role: 'host', code: 'WXYZ' }, memory(true), 1);
  C.remember(null, null); assert.strictEqual(C.recall(null), null);
}
console.log('comeback ok');
