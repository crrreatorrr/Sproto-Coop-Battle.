// What a phone player sees after a dropped link, a locked phone, another app in front or a reload:
// always a panel or a message and a way on, never a frozen or black picture.
// Usage: node tests/browser-comeback.cjs [part ...]   (parts: guest local server; default all)
'use strict';

const assert = require('assert/strict');
const fs = require('fs');
const path = require('path');
const relay = require('../server/server.js');
const { PHONES, launch, openPhone, startRun, frames } = require('./fixtures/phone-browser.cjs');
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
// The newest relay connection: in the guest part that is always the guest's.
const guestSocket = () => Array.from(relay.wss.clients).sort((x, y) => y.id - x.id)[0];

async function guestPart(browser, url) {
  const a = await openPhone(browser, url, PHONES.landscape, { init: HIDE });
  const b = await openPhone(browser, url, PHONES.landscape, { init: HIDE });
  const code = await host(a.page);
  await join(b.page, code, 'Bea');
  await startHosted(a.page);
  await until(b.page, () => window.SprotoApp.screen === 'game' && window.SprotoApp.view);
  assert.deepEqual(await mine(b.page), ['k1']);

  // The link breaks: a panel at once, then the same room and seat.
  guestSocket().terminate();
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
  const dead = guestSocket();
  dead.send = () => {}; // the relay still counts it as open, as with a phone that is gone
  await hide(b.page, true);
  await b.page.waitForTimeout(3200);
  await hide(b.page, false);
  await cutOff(b.page, true);
  await cutOff(b.page, false);
  await until(b.page, () => window.SprotoApp.slots.some(s => s.ctrl === 'remote' && s.owner === window.SprotoApp.myId));
  step('a guest with a dead link after a locked phone rejoined by itself');

  // The crew is full and the relay has not noticed the dead link yet, so the old seat is still taken
  // when the guest is back in the room. It gets the seat as soon as that link is gone.
  await a.page.evaluate(() => {
    window.SprotoApp.slots.filter(s => s.ctrl === 'cpu').forEach((s, i) => Object.assign(s, i ? { ctrl: 'remote', owner: 99, dev: 'k1' } : { ctrl: 'local', owner: 0, dev: 'k2' }));
    window.SprotoApp.lobbyDirty = true; // the host tells the guest
  });
  await until(b.page, () => window.SprotoApp.slots.every(s => s.ctrl !== 'cpu'));
  const old = guestSocket();
  // Only the phone knows that its link is gone. The relay hears nothing more, not even a goodbye, and
  // still counts the old link as open.
  old._socket.pause();
  await b.page.evaluate(() => { const ws = window.SprotoApp.net.ws, gone = ws.onclose; ws.onclose = ws.onmessage = null; gone(); });
  await cutOff(b.page, true);
  await cutOff(b.page, false);
  assert.equal(old.readyState, 1, 'the relay still holds the old link');
  assert.deepEqual(await mine(b.page), [], 'its old seat is still taken');
  old.terminate();
  await until(b.page, () => window.SprotoApp.slots.some(s => s.ctrl === 'remote' && s.owner === window.SprotoApp.myId));
  assert.deepEqual(await mine(b.page), ['k1']);
  step('a guest back before the relay freed the old seat gets it once it is free');

  // The browser threw the page away: the join dialog opens with the same room.
  await b.page.reload();
  await until(b.page, () => window.SprotoApp && window.SprotoApp.screen === 'join', null, 60000);
  assert.equal(await b.page.inputValue('#code'), code);
  assert.equal(await b.page.inputValue('#name'), 'Bea');
  await shot(b.page, 'guest-reloaded');
  await b.page.evaluate(() => document.getElementById('joinForm').requestSubmit());
  await until(b.page, () => window.SprotoApp.screen === 'game' && window.SprotoApp.view);
  step('a reloaded guest page offers the same room');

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
    const open = async (id, reconnect) => {
      const user = { serverUrl: nakama, token: tokenFor(id, id), id, reconnect };
      const init = sdk + '\n;window.HubSDK = HubSDK;(' + HIDE + ')();(' + (spec => {
        window.SPROTO_COOP_REALTIME = () => window.HubSDK.createRealtime({
          serverUrl: spec.serverUrl, getToken: async () => spec.token,
          reconnect: spec.reconnect ? { baseDelayMs: 1500, maxDelayMs: 1500, maxAttempts: 30 } : false,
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
      await press(phone.page, 'HUB ROOM');
      await until(phone.page, () => window.SprotoApp.code.length === 12 && window.SprotoApp.authority.view().phase === 'lobby');
      return phone;
    };

    // The link breaks in the server room, before the first picture: this used to be a black screen.
    const a = await open('acct-ada', true);
    await standin.drop('acct-ada');
    await cutOff(a.page, true);
    assert.match(await said(a.page), /RECONNECTING/);
    assert.ok((await buttons(a.page)).includes('MAIN MENU'));
    await shot(a.page, 'server-lobby-drop');
    await cutOff(a.page, false);
    step('a drop in a server room shows a panel, then the room again');
    await a.context.close();

    // No way back in time: the panel says so and offers the room again.
    const b = await open('acct-bea', false);
    const code = await b.page.evaluate(() => window.SprotoApp.code);
    await standin.drop('acct-bea');
    await cutOff(b.page, true);
    await until(b.page, () => window.SprotoApp.authority.view().phase === 'ended', null, 40000);
    await frames(b.page, 3);
    assert.match(await said(b.page), /LOST THE CONNECTION/);
    const offers = await buttons(b.page);
    assert.ok(offers.includes('REJOIN') && offers.includes('PRACTICE RUN') && offers.includes('MAIN MENU'), offers.join());
    await shot(b.page, 'server-lost');
    await press(b.page, 'REJOIN');
    await until(b.page, () => window.SprotoApp.authority && ['lobby', 'playing'].includes(window.SprotoApp.authority.view().phase));
    assert.equal(await b.page.evaluate(() => window.SprotoApp.authority.view().code), code);
    step('a player who lost a server match can join its room again');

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
    await b.context.close();
    assert.deepEqual(a.errors.concat(b.errors), []);
  } finally { await standin.close(); }
}

(async () => {
  const wanted = process.argv.slice(2), parts = { guest: guestPart, local: localPart, server: serverPart };
  relay.setLimitsForTests({ maxSocketsPerIp: 40, connectBurst: 200, connectRate: 100 });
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
