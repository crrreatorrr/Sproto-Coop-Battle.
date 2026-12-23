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
// REJOIN is offered only while the room can take the player back, and the panel says what is known.
{
  const me = { human: true, accountId: 'me' }, ada = { human: true, accountId: 'ada' }, cpu = { human: false, accountId: '' };
  const lost = { phase: 'ended', code: 'ABCDEFGHJKLM', endReason: 'reconnect_timeout', accountId: 'me', snapshot: snap }, min = 60000;
  const panel = (view, room, at) => C.serverPanel(view, true, C.afterLoss(view, room, at)), offers = (...a) => panel(...a).actions.includes('rejoin');
  const party = { ...lost, seats: [me, ada, cpu, cpu] }, solo = { ...lost, seats: [me, cpu, cpu, cpu] }, room = { since: 0, lostAt: 4 * min };
  assert.deepStrictEqual(panel(party, room, 5 * min).actions, ['rejoin', 'practice', 'menu']);
  assert.ok(!offers(party, room, 10 * min), 'its code has run out');
  assert.ok(/CODE HAS RUN OUT/.test(panel(party, room, 10 * min).text));
  // Alone: the server may need 25 s to notice, and holds the seat for 15 s more.
  for (const view of [solo, { ...solo, snapshot: null }]) {
    for (const s of [15, 30, 44]) assert.ok(offers(view, room, 4 * min + s * 1000) && !/CLOSED/.test(panel(view, room, 4 * min + s * 1000).text), 'not known to be closed after ' + s + ' s');
    assert.ok(!offers(view, room, 4 * min + 45000) && /NOBODY ELSE WAS IN THE ROOM, SO IT IS CLOSED/.test(panel(view, room, 4 * min + 45000).text));
  }
  // A quick match never had a code to go back by, so none can have run out.
  for (const at of [15000, 11 * min]) {
    const quick = panel({ ...party, code: '' }, { since: 0, lostAt: 0 }, at);
    assert.ok(!quick.actions.includes('rejoin') && !/CODE|CLOSED/.test(quick.text) && /YOUR SEAT/.test(quick.text), quick.text);
  }
  for (const endReason of ['abandoned', 'resume_failed', 'server_restart', '']) { const p = panel({ ...party, endReason }, room, 5 * min); assert.ok(!p.actions.includes('rejoin') && /SERVER CLOSED IT/.test(p.text), endReason); }
  assert.ok(![party, solo].some(v => [1, 5, 11].some(m => /WENT ON WITHOUT YOU/.test(panel(v, room, m * min).text))));
}
{ // A locked phone stops the page: the loss that shows after waking happened when it was stopped.
  let t = 0;
  const sleep = C.createSleep(() => t), run = ms => { for (const end = t + ms; t < end;) { t += 1000; sleep.beat(); } };
  run(60000);
  assert.strictEqual(sleep.lostAt(55000), 55000, 'awake: when it showed');
  t = 360000; // five minutes without a beat, and the dead link shows in the first moment
  const shown = t; sleep.beat();
  assert.strictEqual(sleep.lostAt(shown), 60000);
  run(20000);
  assert.strictEqual(sleep.lostAt(t), 60000, 'a dead link may take some time to show');
  assert.strictEqual(sleep.lostAt(shown), 60000);
  run(60000);
  assert.strictEqual(sleep.lostAt(t), t, 'a later loss is a new one');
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
  C.remember({ role: 'guest', code: 'ABCD', name: 'ada', link: 'ABCD' }, s, 1000); C.remember({ role: 'guest', code: 'ABCD', name: 'ada', link: 'ABCD' }, s, 2000);
  assert.strictEqual(writes, 1, 'an unchanged room is not written every frame');
  // A long match: its age counts from the last minute in it, not from the start.
  for (let t = 3000; t < 20 * 60000; t += 5000) C.remember({ role: 'guest', code: 'ABCD', name: 'ada', link: 'ABCD' }, s, t);
  assert.ok(writes < 25, 'once a minute: ' + writes);
  assert.deepStrictEqual(C.recall(s, 25 * 60000), { role: 'guest', code: 'ABCD', name: 'ada', link: 'ABCD' });
  assert.strictEqual(C.recall(s, 5000), null, 'told once');
  C.remember({ role: 'local', code: '', name: '' }, s, 1000);
  assert.strictEqual(C.recall(s, 1000 + 11 * 60000), null, 'too old');
  C.remember({ role: 'local', code: '<b>', name: '' }, s, 1000);
  assert.deepStrictEqual(C.recall(s, 2000), { role: 'local', code: '', name: '', link: '' });
  C.remember(null, s, 1);
  assert.strictEqual(C.recall(s, 2), null, 'leaving forgets it');
  s.setItem('sproto-coop-battle.room.v1', '{bad'); assert.strictEqual(C.recall(s, 2), null);
  assert.strictEqual(C.recall(memory(true)), null, 'blocked storage');
  C.remember({ role: 'host', code: 'WXYZ' }, memory(true), 1);
  C.remember(null, null); assert.strictEqual(C.recall(null), null);
}
// ---- a guest keeps its token for a room, however it left ----
const tabsOf = () => { // tabs of one browser: each hears the others, never itself
  const all = [];
  return () => { const tab = { postMessage: data => all.filter(x => x !== tab && x.onmessage).forEach(x => x.onmessage({ data })) }; all.push(tab); return tab; };
};
{
  let n = 0; const fresh = () => (++n).toString(16).padStart(32, '0');
  const tab = memory(), browser = memory(), channel = tabsOf(), open = (own = tab) => C.createIdentity(fresh, [own, browser], channel());
  let me = open();
  assert.ok(!me.knows('ABCD'));
  const mine = me.token('ABCD'); assert.match(mine, /^[0-9a-f]{32}$/);
  assert.strictEqual(me.token('ABCD'), mine, 'a first try that failed is not a new guest at the second');
  me.joined('ABCD', mine); me.left();
  assert.ok(me.knows('ABCD') && me.token('ABCD') === mine, 'left by the menu');
  me.left();
  const other = me.token('WXYZ'); assert.notStrictEqual(other, mine);
  me.left(); assert.strictEqual(me.token('ABCD'), mine, 'a room that did not open does not count');
  me.left(); me = open(); // the old page is gone, so it answers nobody
  for (let i = 0; i < 3; i++) assert.strictEqual(me.token('ABCD'), mine, 'after a reload, also when tries fail');
  me.left(); assert.strictEqual(open(memory()).token('ABCD'), mine, 'the link opened in a new tab');
  me.joined('WXYZ', other); assert.ok(!me.knows('ABCD'), 'only the last room is kept');
}
{ // Two tabs at the same time are two guests, also when one is a copy of the other.
  let n = 0; const fresh = () => (++n).toString(16).padStart(32, '0');
  const tab = memory(), browser = memory(), channel = tabsOf(), open = own => C.createIdentity(fresh, [own, browser], channel());
  const early = open(memory()), a = open(tab), mine = a.token('ABCD'); a.joined('ABCD', mine);
  const copy = open(tab);
  assert.ok(!copy.knows('ABCD') && copy.token('ABCD') !== mine, 'its token is in use in the first tab');
  assert.notStrictEqual(early.token('ABCD'), mine, 'a tab that was open before does not know it either');
  // Both left: the first to go back takes it, and the other one hears of that.
  a.left(); const b = open(tab), c = open(tab);
  assert.strictEqual(b.token('ABCD'), mine); assert.notStrictEqual(c.token('ABCD'), mine);
}
{ // blocked or broken storage, and a browser without channels
  const bad = memory(); bad.setItem('sproto-coop-battle.guest.v1', '{"code":"ABCD","token":"x"}');
  for (const stores of [[memory(true), null], [bad], []]) {
    const me = C.createIdentity(() => 'a'.repeat(32), stores, null);
    assert.ok(!me.knows('ABCD')); me.joined('ABCD', me.token('ABCD')); assert.ok(me.knows('ABCD'));
  }
}
console.log('comeback ok');
