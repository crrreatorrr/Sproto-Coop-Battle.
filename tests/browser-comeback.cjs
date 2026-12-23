// What a phone player sees after a dropped link, a locked phone, another app in front or a reload:
// always a panel or a message and a way on, never a frozen or black picture.
// Usage: node tests/browser-comeback.cjs [part ...]   (parts: guest seats local server; default all)
'use strict';

const assert = require('assert/strict');
const fs = require('fs');
const path = require('path');
const relay = require('../server/server.js');
const { PHONES, launch, openPhone, startRun, frames } = require('./fixtures/phone-browser.cjs');
const { WebSocket: WebSocketClient } = require('ws');
const { createStandin, tokenFor } = require('./browser-hub-online.cjs');

const root = path.join(__dirname, '..');
const SHOTS = process.env.SHOTS_DIR || '';
const shot = async (page, name) => { if (SHOTS) { fs.mkdirSync(SHOTS, { recursive: true }); await page.screenshot({ path: path.join(SHOTS, name + '.png') }); } };
const step = text => console.log('  ' + text);

// The page can hide itself: Chromium keeps every headless page visible.
const HIDE = () => {
  let hidden = false;
  Object.defineProperty(document, 'hidden', { configurable: true, get: () => hidden });
  Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => (hidden ? 'hidden' : 'visible') });
  window.setHidden = on => { hidden = on; document.dispatchEvent(new Event('visibilitychange')); };
};
const hide = (page, on) => page.evaluate(v => window.setHidden(v), on);
// The panel is drawn on the canvas; its words are in the live region and its buttons in #pier-actions.
const buttons = page => page.evaluate(() => Array.from(document.querySelectorAll('#pier-actions button')).filter(b => !b.disabled).map(b => b.textContent));
const said = page => page.evaluate(() => { const el = document.querySelector('[aria-live]'); return el ? el.textContent : ''; });
// Waits for the button: its screen is drawn a frame after the state changes.
const press = async (page, label) => {
  const click = name => {
    const b = Array.from(document.querySelectorAll('#pier-actions button')).find(x => x.textContent.trim().toUpperCase() === name);
    if (b) b.click();
    return !!b;
  };
  await until(page, click, label).catch(async () => assert.fail('no button ' + label + ' in: ' + (await buttons(page)).join(', ')));
};
const until = (page, fn, arg, ms = 20000) => page.waitForFunction(fn, arg, { timeout: ms });
const cutOff = (page, on) => until(page, v => window.SprotoApp.cutOff === v, on);
const mine = page => page.evaluate(() => window.SprotoApp.slots.filter(s => s.ctrl === 'remote' && s.owner === window.SprotoApp.myId).map(s => s.dev));

async function host(page) {
  await press(page, 'HOST ONLINE');
  await until(page, () => window.SprotoApp.screen === 'lobby' && window.SprotoApp.code.length === 4);
  return page.evaluate(() => window.SprotoApp.code);
}
async function join(page, code, name) {
  await press(page, 'JOIN ONLINE');
  await until(page, () => !document.getElementById('join').hidden);
  await page.fill('#code', code);
  await page.fill('#name', name);
  await page.evaluate(() => document.getElementById('joinForm').requestSubmit());
  await until(page, () => window.SprotoApp.inRoom);
  await page.evaluate(() => window.SprotoApp.net.send({ t: 'want', dev: 'k1' }));
  await until(page, () => window.SprotoApp.slots.some(s => s.ctrl === 'remote' && s.owner === window.SprotoApp.myId));
}
async function startHosted(page) {
  await press(page, 'CHOOSE STAGE');
  await until(page, () => window.SprotoApp.screen === 'stages');
  await press(page, 'START STAGE');
  await until(page, () => window.SprotoApp.screen === 'game');
}
// A phone without a network: no socket opens until it is let through again.
const block = (p, on) => p.page.evaluate(yes => {
  window.RealSocket = window.RealSocket || window.WebSocket;
  class NoSocket extends EventTarget {
    constructor() { super(); this.readyState = 3; setTimeout(() => { const e = new CloseEvent('close', { code: 1006 }); if (this.onclose) this.onclose(e); this.dispatchEvent(e); }, 50); }
    send() {}
    close() {}
  }
  window.WebSocket = yes ? NoSocket : window.RealSocket;
}, on);
// The relay's end of a link. All parts use one relay at the same time, so it is always asked for by id.
const socket = id => Array.from(relay.wss.clients).find(ws => ws.id === id);
const socketOf = async page => socket(await page.evaluate(() => window.SprotoApp.myId));

async function guestPart(browser, url) {
  const a = await openPhone(browser, url, PHONES.landscape, { init: HIDE });
  const b = await openPhone(browser, url, PHONES.landscape, { init: HIDE });
  const code = await host(a.page);
  await join(b.page, code, 'Bea');
  await startHosted(a.page);
  await until(b.page, () => window.SprotoApp.screen === 'game' && window.SprotoApp.view);
  assert.deepEqual(await mine(b.page), ['k1']);

  // The link breaks: a panel at once, then the same room and seat.
  (await socketOf(b.page)).terminate();
  await cutOff(b.page, true);
  assert.match(await said(b.page), /RECONNECTING/);
  assert.ok((await buttons(b.page)).includes('MAIN MENU'), 'a way out while reconnecting');
  await shot(b.page, 'guest-reconnecting');
  await cutOff(b.page, false);
  await until(b.page, () => window.SprotoApp.slots.some(s => s.ctrl === 'remote' && s.owner === window.SprotoApp.myId));
  assert.equal(await b.page.evaluate(() => window.SprotoApp.code), code);
  assert.deepEqual(await mine(b.page), ['k1'], 'the same device holds a seat again');
  step('a guest whose link broke is back in room ' + code + ' with a seat');

  // The phone slept and its socket died without a word: nothing is heard after waking.
  const dead = await socketOf(b.page);
  dead.send = () => {}; // the relay still counts it as open, as with a phone that is gone
  await hide(b.page, true);
  await b.page.waitForTimeout(3200);
  await hide(b.page, false);
  await cutOff(b.page, true);
  await cutOff(b.page, false);
  await until(b.page, () => window.SprotoApp.slots.some(s => s.ctrl === 'remote' && s.owner === window.SprotoApp.myId));
  step('a guest with a dead link after a locked phone rejoined by itself');

  // The browser threw the page away: the join dialog opens with the same room.
  await b.page.reload();
  await until(b.page, () => window.SprotoApp && window.SprotoApp.screen === 'join', null, 60000);
  assert.equal(await b.page.inputValue('#code'), code);
  assert.equal(await b.page.inputValue('#name'), 'Bea');
  await shot(b.page, 'guest-reloaded');
  await b.page.evaluate(() => document.getElementById('joinForm').requestSubmit());
  await until(b.page, () => window.SprotoApp.screen === 'game' && window.SprotoApp.view);
  await until(b.page, () => window.SprotoApp.slots.some(s => s.ctrl === 'remote' && s.owner === window.SprotoApp.myId));
  step('a reloaded guest page offers the same room, and its seat is there');

  // The same for a guest who came by a shared link: not the plain dialog of the link again.
  await b.page.goto(url + '?room=' + code);
  await until(b.page, () => window.SprotoApp && window.SprotoApp.screen === 'join', null, 60000);
  assert.equal(await b.page.inputValue('#code'), code);
  assert.match(await b.page.textContent('#joinNote'), /relay/i, 'opened by link');
  await b.page.fill('#name', 'Bee');
  await b.page.evaluate(() => document.getElementById('joinForm').requestSubmit());
  await until(b.page, () => window.SprotoApp.screen === 'game' && window.SprotoApp.view);
  await frames(b.page, 2);
  await b.page.reload();
  await until(b.page, () => window.SprotoApp && window.SprotoApp.screen === 'join', null, 60000);
  assert.match(await b.page.textContent('#joinNote'), /reloaded/i);
  assert.equal(await b.page.inputValue('#name'), 'Bee');
  await b.page.evaluate(() => document.getElementById('joinForm').requestSubmit());
  await until(b.page, () => window.SprotoApp.screen === 'game' && window.SprotoApp.view);
  step('and so does a page that was opened by a shared link');

  // The host leaves for good.
  await a.page.close();
  await until(b.page, () => window.SprotoApp.screen === 'title');
  assert.match(await b.page.evaluate(() => window.SprotoApp.msg), /host left/i);
  step('a guest whose host left is told so on the title');
  assert.deepEqual(a.errors.concat(b.errors), []);
  await a.context.close(); await b.context.close();
}

// Who sits where: a guest that comes back gets its own seat and never a second one, also with CPU
// seats free. Ada hosts (P1), Bea is P2, Cleo P3, and P4 stays with the CPU unless a step says so.
async function seatsPart(browser, url) {
  const a = await openPhone(browser, url, PHONES.landscape), b = await openPhone(browser, url, PHONES.landscape), c = await openPhone(browser, url, PHONES.landscape);
  const code = await host(a.page);
  await join(b.page, code, 'Bea');
  await join(c.page, code, 'Cleo');
  await startHosted(a.page);
  for (const p of [b, c]) await until(p.page, () => window.SprotoApp.screen === 'game' && window.SprotoApp.view);
  // Stage 1 is counted for three humans, as its first wave does; Cleo's Sproto is on its last life.
  await a.page.evaluate(() => { const sim = window.SprotoApp.sim; sim.humans = 3; sim.players[2].lives = 1; });

  const me = p => p.page.evaluate(() => { const A = window.SprotoApp; return { id: A.myId, token: A.token, run: A.runId, seats: A.slots.flatMap((s, i) => (s.ctrl === 'remote' && s.owner === A.myId ? ['P' + (i + 1) + ' ' + s.dev] : [])) }; });
  const room = () => a.page.evaluate(() => { const A = window.SprotoApp; return { humans: A.sim.humans, ctrl: A.slots.map(s => s.ctrl).join(), sim: A.sim.players.map(p => p.ctrl).join(), owners: A.slots.map(s => s.owner) }; });
  const back = (p, was) => until(p.page, id => window.SprotoApp.myId !== id && !window.SprotoApp.cutOff && window.SprotoApp.slots.some(s => s.ctrl === 'remote' && s.owner === window.SprotoApp.myId), was.id);
  const seated = p => until(p.page, () => window.SprotoApp.slots.some(s => s.ctrl === 'remote' && s.owner === window.SprotoApp.myId));
  const hostSees = ctrl => until(a.page, want => window.SprotoApp.slots.map(s => s.ctrl).join() === want, ctrl);
  const full = 'local,remote,remote,cpu';
  let bea = await me(b), cleo = await me(c);
  assert.deepEqual([bea.seats, cleo.seats], [['P2 k1'], ['P3 k1']]);
  assert.match(cleo.token, /^[0-9a-f]{32}$/); assert.notEqual(cleo.token, bea.token);

  // The relay still counts Cleo's dead link as open: only the phone knows that it is gone.
  let old = socket(cleo.id), was = cleo;
  old._socket.pause();
  await c.page.evaluate(() => { const ws = window.SprotoApp.net.ws, gone = ws.onclose; ws.onclose = ws.onmessage = null; gone(); });
  await back(c, was);
  assert.equal(old.readyState, 1, 'the relay still holds the old link');
  cleo = await me(c);
  assert.deepEqual([cleo.seats, cleo.run === was.run], [['P3 k1'], true]);
  assert.deepEqual(await room(), { humans: 3, ctrl: full, sim: full, owners: [0, bea.id, cleo.id, 0] });
  // The old link is still a guest to the relay. A seat that it takes now is freed when it closes.
  await a.page.evaluate(id => window.SprotoApp.net.ws.onmessage({ data: JSON.stringify({ t: 'want', from: id, dev: 'k2' }) }), was.id);
  await hostSees('local,remote,remote,remote');
  await a.page.evaluate(() => { window.SprotoApp.sim.humans = 3; });
  old.terminate(); // now the relay notices, and the host hears that the old id left
  await hostSees(full);
  await a.page.waitForTimeout(300);
  assert.deepEqual(await room(), { humans: 3, ctrl: full, sim: full, owners: [0, bea.id, cleo.id, 0] });
  assert.deepEqual((await me(c)).seats, ['P3 k1']);
  step('a guest back before the relay dropped its old link has its own seat, and only that');

  // A clean drop with the CPU also in P2: P3 again, with what was left of that Sproto.
  await b.page.evaluate(() => window.SprotoApp.net.send({ t: 'leave', dev: 'k1' }));
  await hostSees('local,cpu,remote,cpu');
  was = cleo; socket(cleo.id).terminate();
  await back(c, was); cleo = await me(c);
  assert.deepEqual(cleo.seats, ['P3 k1']);
  const sproto = await a.page.evaluate(() => { const p = window.SprotoApp.sim.players[2]; return [p.owner, p.lives]; });
  assert.deepEqual(sproto, [cleo.id, 1], 'the same Sproto, not a fresh one');
  assert.equal((await room()).humans, 3);
  await b.page.evaluate(() => window.SprotoApp.net.send({ t: 'want', dev: 'k1' }));
  await seated(b);
  assert.deepEqual((await me(b)).seats, ['P2 k1']);
  step('after a clean drop it is the same seat and Sproto again');

  // Both drop at once and Cleo is back first. Meanwhile a stranger tries: first with a wrong token
  // and Bea's old id, then by asking for any seat.
  await Promise.all([block(b, true), block(c, true)]);
  const wasBoth = [bea, cleo]; for (const g of wasBoth) socket(g.id).terminate();
  await hostSees('local,cpu,cpu,cpu');
  const stranger = new WebSocketClient(url.replace('http', 'ws') + 'ws');
  await new Promise((done, bad) => { stranger.onopen = done; stranger.onerror = bad; });
  const heard = []; stranger.onmessage = e => heard.push(String(e.data));
  stranger.send(JSON.stringify({ t: 'join', code, name: 'Eve', id: bea.id, from: bea.id, token: 'f'.repeat(32) }));
  await until(a.page, () => Object.values(window.SprotoApp.guestNames).includes('Eve'));
  assert.equal((await room()).ctrl, 'local,cpu,cpu,cpu', 'a wrong token opens no seat');
  stranger.send(JSON.stringify({ t: 'want', dev: 'k1' }));
  await hostSees('local,cpu,cpu,remote'); // P4: the seats that are waited for are not given away
  await block(c, false); await back(c, cleo); cleo = await me(c);
  await block(b, false); await back(b, bea); bea = await me(b);
  assert.deepEqual([bea.seats, cleo.seats], [['P2 k1'], ['P3 k1']]);
  assert.ok(heard.length > 3 && ![bea.token, cleo.token].some(t => heard.join().includes(t)), 'no guest hears another one\'s token');
  stranger.close();
  await hostSees(full);
  step('two guests that drop together get their own seats back, and a wrong token gets none of them');

  // Ada's run ends, and she is further along in another one when Cleo is back: a new run, not the old.
  await block(c, true);
  socket(cleo.id).terminate();
  await hostSees('local,remote,cpu,cpu');
  const seen = await c.page.evaluate(() => window.SprotoApp.snap.t);
  await a.page.evaluate(() => { window.SprotoApp.sim.mode = 'gameover'; });
  await press(a.page, 'BACK TO THE LOBBY');
  await until(a.page, () => window.SprotoApp.screen === 'lobby');
  await startHosted(a.page);
  await a.page.evaluate(t => { window.SprotoApp.sim.t = t + 5000; }, seen);
  await block(c, false); await back(c, cleo);
  await until(c.page, t => window.SprotoApp.snap.t > t, seen + 4000);
  assert.notEqual((await me(c)).run, cleo.run, 'its clears count for the new run');
  assert.deepEqual((await me(c)).seats, ['P3 k1']);
  step('a guest that comes back into another run counts its clears for that one');

  assert.deepEqual(a.errors.concat(b.errors, c.errors), []);
  for (const p of [a, b, c]) await p.context.close();
}

async function localPart(browser, url) {
  const { page, errors, context } = await openPhone(browser, url, PHONES.landscape, { init: HIDE });
  await startRun(page);
  await until(page, () => window.SprotoApp.view && window.SprotoApp.view.mode === 'play', null, 40000);
  await hide(page, true);
  await hide(page, false);
  await until(page, () => window.SprotoApp.pauseMenu);
  await frames(page, 3);
  const t = await page.evaluate(() => window.SprotoApp.sim.t);
  await frames(page, 6);
  assert.equal(await page.evaluate(() => window.SprotoApp.sim.t), t, 'the run waits');
  await shot(page, 'local-paused');
  await press(page, 'RESUME');
  await until(page, from => window.SprotoApp.sim.t > from, t);
  step('a solo run waits in the pause menu while another app is in front');

  assert.deepEqual(errors, []);
  await context.close();
}

async function serverPart(browser, url) {
  const standin = createStandin({ features: true });
  const nakama = 'http://127.0.0.1:' + await standin.listen();
  try {
    const sdk = fs.readFileSync(path.join(root, 'vendor/hub-sdk/dist/hub-sdk.iife.js'), 'utf8');
    const open = async (id, code) => { // into a room of its own, or into the one with this code
      const user = { serverUrl: nakama, token: tokenFor(id, id), id };
      const init = sdk + '\n;window.HubSDK = HubSDK;(' + HIDE + ')();(' + (spec => {
        window.SPROTO_COOP_REALTIME = () => window.HubSDK.createRealtime({
          serverUrl: spec.serverUrl, getToken: async () => spec.token,
          reconnect: { baseDelayMs: 1500, maxDelayMs: 1500, maxAttempts: 30 },
        });
      }) + ')(' + JSON.stringify(user) + ');';
      const phone = await openPhone(browser, url, PHONES.landscape, { init });
      phone.signIn = () => phone.page.evaluate(u => {
        const state = window.CoopHub && window.CoopHub.session && window.CoopHub.session.state;
        if (state) { state.kind = 'account'; state.label = u.id; state.playerId = u.id; state.bankedWrites = 0; }
        Object.assign(window.SprotoApp.hub, { kind: 'account', label: u.id });
        window.SprotoApp._hubPlayer = u.id;
      }, user);
      await phone.signIn();
      await until(phone.page, () => Array.from(document.querySelectorAll('#pier-actions button')).some(b => b.textContent.trim() === 'HUB ROOM'));
      await press(phone.page, code ? 'JOIN HUB' : 'HUB ROOM');
      if (code) await phone.page.evaluate(text => { document.getElementById('code').value = text; document.getElementById('joinForm').requestSubmit(); }, code);
      await until(phone.page, () => window.SprotoApp.code.length === 12 && window.SprotoApp.authority.view().phase === 'lobby');
      return phone;
    };

    // The link breaks in the server room, before the first picture: this used to be a black screen.
    const a = await open('acct-ada');
    await standin.drop('acct-ada');
    await cutOff(a.page, true);
    assert.match(await said(a.page), /RECONNECTING/);
    assert.ok((await buttons(a.page)).includes('MAIN MENU'));
    await shot(a.page, 'server-lobby-drop');
    await cutOff(a.page, false);
    step('a drop in a server room shows a panel, then the room again');

    // No way back in time. Bea, in Ada's room on the arrow keys, may join it again; Cleo was alone in a
    // run, which the server ends with her seat, so the panel says that and offers no way back.
    const code = await a.page.evaluate(() => window.SprotoApp.code);
    const [b, c] = await Promise.all([open('acct-bea', code), open('acct-cleo')]);
    const plays = dev => until(b.page, want => window.SprotoApp.authority.view().slots.filter(s => s.ctrl === 'local').map(s => s.dev).join() === want, dev);
    await plays('k1'); // the server has answered
    await b.page.evaluate(() => { window.SprotoApp.authority.claim('k2'); window.SprotoApp.authority.release('k1'); });
    await plays('k2');
    await press(c.page, 'READY');
    await until(c.page, () => window.SprotoApp.authority.view().snapshot);
    await Promise.all([block(b, true), block(c, true)]);
    await Promise.all([standin.drop('acct-bea'), standin.drop('acct-cleo')]);
    await cutOff(b.page, true);
    await Promise.all([b, c].map(p => until(p.page, () => window.SprotoApp.authority.view().phase === 'ended', null, 40000)));
    await frames(c.page, 3);
    assert.match(await said(c.page), /NOBODY ELSE WAS IN THE ROOM/, JSON.stringify(await c.page.evaluate(() => { const v = window.SprotoApp.authority.view(); return [v.phase, v.endReason, v.message, v.seats]; })));
    const alone = await buttons(c.page);
    assert.ok(!alone.includes('REJOIN') && alone.includes('PRACTICE RUN') && alone.includes('MAIN MENU'), alone.join());
    await shot(c.page, 'server-lost-alone');
    await c.context.close();
    step('a player who was alone in a server match is told that it is over');
    await frames(b.page, 3);
    assert.match(await said(b.page), /LOST THE CONNECTION/);
    const offers = await buttons(b.page);
    assert.ok(offers.includes('REJOIN') && offers.includes('PRACTICE RUN') && offers.includes('MAIN MENU'), offers.join());
    await shot(b.page, 'server-lost');
    await block(b, false);
    await press(b.page, 'REJOIN');
    await until(b.page, () => window.SprotoApp.authority && ['lobby', 'playing'].includes(window.SprotoApp.authority.view().phase));
    assert.equal(await b.page.evaluate(() => window.SprotoApp.authority.view().code), code);
    await plays('k2');
    step('a player who lost a server match can join its room again, on the same controls');

    // The browser threw the page away: the join dialog opens with the same server room.
    await b.page.reload();
    await until(b.page, () => window.SprotoApp && window.SprotoApp.screen === 'join', null, 60000);
    await b.signIn();
    assert.equal(await b.page.inputValue('#code'), code);
    assert.match(await b.page.textContent('#joinTitle'), /HUB/);
    await b.page.evaluate(() => document.getElementById('joinForm').requestSubmit());
    await until(b.page, () => window.SprotoApp.authority && ['lobby', 'playing'].includes(window.SprotoApp.authority.view().phase));
    assert.equal(await b.page.evaluate(() => window.SprotoApp.authority.view().code), code);
    step('a reloaded page offers the same server room');
    await a.context.close(); await b.context.close();
    assert.deepEqual(a.errors.concat(b.errors, c.errors), []);
  } finally { await standin.close(); }
}

(async () => {
  const wanted = process.argv.slice(2), parts = { guest: guestPart, seats: seatsPart, local: localPart, server: serverPart };
  relay.setLimitsForTests({ maxSocketsPerIp: 40, connectBurst: 200, connectRate: 100, joinBurst: 60, joinRate: 30 });
  await new Promise(resolve => relay.listen(0, '127.0.0.1', resolve));
  const url = 'http://127.0.0.1:' + relay.server.address().port + '/';
  const browser = await launch();
  try {
    const results = await Promise.allSettled(Object.keys(parts).filter(k => !wanted.length || wanted.includes(k)).map(k => parts[k](browser, url).catch(err => { err.message = k + ': ' + err.message; throw err; })));
    const bad = results.filter(r => r.status === 'rejected');
    if (bad.length) { bad.forEach(r => console.error(r.reason)); process.exitCode = 1; } else console.log('Coming back on a phone passed.');
  } finally {
    await browser.close();
    relay.resetForTests();
    process.exit(process.exitCode || 0);
  }
})();
