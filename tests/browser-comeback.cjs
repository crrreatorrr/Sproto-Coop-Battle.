// What a phone player sees after a dropped link, a locked phone, another app in front or a reload:
// always a panel or a message and a way on, never a frozen or black picture.
// Usage: node tests/browser-comeback.cjs [part ...]   (parts: guest seats hand local server; default all)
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
  await block(b, true); // or it is back before the panel is read
  (await socketOf(b.page)).terminate();
  await cutOff(b.page, true);
  assert.match(await said(b.page), /RECONNECTING/);
  assert.ok((await buttons(b.page)).includes('MAIN MENU'), 'a way out while reconnecting');
  await shot(b.page, 'guest-reconnecting');
  await block(b, false);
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

// The same, when the guest left the room and joins it by hand: the host still knows whose seat it was.
async function handPart(browser, url) {
  const init = () => {
    let msg = '';
    window.toasts = [];
    // Every message that the page shows, and a pad that a test can plug in: a reload hides it again.
    const watch = setInterval(() => { const app = window.SprotoApp; if (!app) return; clearInterval(watch); msg = app.msg; Object.defineProperty(app, 'msg', { get: () => msg, set: v => { msg = v; if (v) window.toasts.push(v); } }); }, 1);
    const pad = { index: 0, id: 'Test pad', connected: true, mapping: 'standard', axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })) };
    navigator.getGamepads = () => [window.padOn ? pad : null, null, null, null];
  };
  const [a, b] = [await openPhone(browser, url, PHONES.landscape), await openPhone(browser, url, PHONES.landscape, { init })];
  const code = await host(a.page);
  await join(b.page, code, 'Bea');
  await startHosted(a.page);
  await until(b.page, () => window.SprotoApp.screen === 'game' && window.SprotoApp.view);
  await until(a.page, () => window.SprotoApp.sim.mode === 'play');
  await a.page.evaluate(() => { window.SprotoApp.sim.humans = 2; });
  const humans = () => a.page.evaluate(() => window.SprotoApp.sim.humans);
  const ctrl = want => until(a.page, w => window.SprotoApp.slots.map(s => s.ctrl).join() === w, want);
  const seat = page => page.evaluate(() => window.SprotoApp.slots.flatMap((s, i) => (s.ctrl === 'remote' && s.owner === window.SprotoApp.myId ? ['P' + (i + 1) + ' ' + s.dev] : [])).join());
  // Joins by the dialog and says which seat that gave. A guest without one presses ATTACK, as a player would.
  const enter = async (page, typed = true) => {
    if (await page.evaluate(() => document.getElementById('join').hidden)) await press(page, 'JOIN ONLINE');
    await until(page, () => !document.getElementById('join').hidden);
    if (typed) await page.fill('#code', code); else assert.equal(await page.inputValue('#code'), code, 'the dialog has the code');
    await page.evaluate(() => { window.toasts.length = 0; document.getElementById('joinForm').requestSubmit(); });
    await until(page, () => window.SprotoApp.inRoom);
    const seated = () => window.SprotoApp.slots.some(s => s.ctrl === 'remote' && s.owner === window.SprotoApp.myId);
    if (!await until(page, seated, null, 2500).catch(() => null)) { await page.evaluate(() => window.SprotoApp.net.send({ t: 'want', dev: 'k1' })); await until(page, seated); }
    return seat(page);
  };
  const toasts = page => page.evaluate(() => window.toasts.join(' | '));
  const ready = page => until(page, () => window.SprotoApp && ['title', 'join'].includes(window.SprotoApp.screen), null, 60000);

  // MAIN MENU, twice in a row: the same Sproto each time, and no word about taking a seat.
  for (let n = 0; n < 2; n++) {
    await b.page.keyboard.press('Escape');
    await press(b.page, 'MAIN MENU'); await press(b.page, 'YES');
    await until(b.page, () => window.SprotoApp.screen === 'title');
    await ctrl('local,cpu,cpu,cpu');
    assert.equal(await enter(b.page), 'P2 k1');
    assert.match(await toasts(b.page), /Back in room/); assert.doesNotMatch(await toasts(b.page), /Take a seat|take a slot/);
  }
  assert.equal(await humans(), 2);
  step('a guest that left by the menu and joins again has its own seat');

  // Reloaded on another network, so the relay hears no goodbye from the old link. The first try fails.
  const old = await socketOf(b.page), heard = old.emit;
  let goodbye = null;
  old.emit = (type, ...args) => (type === 'close' ? (goodbye = () => heard.call(old, type, ...args), true) : heard.call(old, type, ...args));
  await b.page.reload(); await ready(b.page);
  await block(b, true);
  await b.page.evaluate(() => document.getElementById('joinForm').requestSubmit());
  const kept = async want => {
    await until(b.page, re => { const e = document.getElementById('joinError'); return !document.getElementById('join').hidden && !e.hidden && new RegExp(re).test(e.textContent); }, want);
    assert.equal(await b.page.inputValue('#code'), code, 'the dialog keeps the code');
  };
  await kept('Could not join.*code is kept');
  await block(b, false);
  // Two more guests came in, and with the old link the relay counts three: the room is full for now.
  const others = await Promise.all(['Cid', 'Dot'].map(name => new Promise((resolve, reject) => {
    const ws = new WebSocketClient(url.replace('http', 'ws') + 'ws');
    ws.on('open', () => ws.send(JSON.stringify({ t: 'join', code, name })));
    ws.on('message', data => { const m = JSON.parse(data); if (m.t === 'joined') resolve(ws); if (m.t === 'error') reject(new Error(m.error)); });
    ws.on('error', reject);
  })));
  await b.page.evaluate(() => document.getElementById('joinForm').requestSubmit());
  await kept('full.*code is kept');
  others.forEach(ws => ws.close());
  await until(a.page, () => /left/.test(window.SprotoApp.msg));
  await a.page.waitForTimeout(300);
  assert.ok(goodbye, 'the relay has not noticed');
  assert.equal(await enter(b.page, false), 'P2 k1');
  assert.deepEqual([await humans(), await a.page.evaluate(() => window.SprotoApp.slots.map(s => s.ctrl).join())], [2, 'local,remote,cpu,cpu']);
  goodbye(); // now it does
  await a.page.waitForTimeout(500);
  assert.equal(await seat(b.page), 'P2 k1');
  step('a first try without a network or into a full room keeps the code, and does not make it a stranger');

  // The CPU lost the Sproto's last life meanwhile: it is still this guest's, and it is told so.
  await b.page.evaluate(() => { window.toasts.length = 0; });
  await block(b, true);
  await b.page.evaluate(() => window.SprotoApp.net.close());
  await ctrl('local,cpu,cpu,cpu');
  await a.page.evaluate(() => { const p = window.SprotoApp.sim.players[1]; Object.assign(p, { hp: 0, lives: 0, dead: true, st: 'dead', t: 0 }); });
  await block(b, false);
  await until(b.page, () => window.toasts.some(t => /Your Sproto is out/.test(t)));
  assert.doesNotMatch(await toasts(b.page), /Take a seat/);
  assert.equal(await seat(b.page), 'P2 k1');
  step('a guest whose Sproto is out has it back, and is told that it waits for the next stage');

  // A computer, in P3: a reload, the link again, the link in a new tab, and a copy of that tab.
  const desk = await browser.newContext({ viewport: { width: 960, height: 540 } }), errors = [];
  await desk.addInitScript(init);
  const tab = async (address, before) => { const page = await desk.newPage(); page.on('pageerror', e => errors.push(e.message)); if (before) await page.addInitScript(before.run, before.arg); await page.goto(address); await ready(page); return page; };
  const link = url + '?room=' + code;
  let d = await tab(url);
  assert.equal(await enter(d), 'P3 k1');
  await d.reload(); await ready(d);
  assert.equal(await d.evaluate(() => window.SprotoApp.screen), 'title', 'on a computer a reload starts at the title');
  assert.equal(await enter(d), 'P3 k1');
  await d.goto(link); await ready(d);
  assert.equal(await enter(d, false), 'P3 k1');
  await d.close(); await ctrl('local,remote,cpu,cpu');
  d = await tab(link);
  assert.equal(await enter(d, false), 'P3 k1');
  assert.equal(await humans(), 3);
  step('so has a guest that reloaded the page on a computer or opened the link again');
  // A second tab, opened while the first one plays: once that is closed, it is the same guest.
  const second = await tab(link);
  await d.close(); await ctrl('local,remote,cpu,cpu');
  assert.equal(await enter(second, false), 'P3 k1');
  assert.match(await toasts(second), /Back in room/);
  d = second;
  step('a second tab takes over after the first one is closed');
  const copied = await d.evaluate(() => JSON.stringify(Object.entries(sessionStorage)));
  const twin = await tab(link, { run: text => { if (!sessionStorage.length) for (const [k, v] of JSON.parse(text)) sessionStorage.setItem(k, v); }, arg: copied });
  assert.equal(await enter(twin, false), 'P4 k1');
  assert.equal(await seat(d), 'P3 k1', 'the first tab keeps its seat');
  await twin.close(); await ctrl('local,remote,remote,cpu');
  step('a copied tab is a player of its own');

  // A pad: hidden after a reload until one of its buttons is pressed. Only a pad that was there can go.
  await d.evaluate(() => { window.padOn = true; const n = window.SprotoApp.net; n.send({ t: 'leave', dev: 'k1' }); n.send({ t: 'want', dev: 'gp0' }); });
  await until(d, () => window.SprotoApp.slots.some(s => s.owner === window.SprotoApp.myId && s.dev === 'gp0'));
  await d.reload(); await ready(d);
  assert.equal(await enter(d), 'P3 gp0');
  await until(d, () => window.SprotoApp.screen === 'game' && window.SprotoApp.view);
  await frames(d, 40);
  assert.equal(await seat(d), 'P3 gp0', 'the hidden pad still has its seat');
  await d.evaluate(() => { window.padOn = true; }); await frames(d, 5);
  await d.evaluate(() => { window.padOn = false; });
  await ctrl('local,remote,cpu,cpu');
  step('a pad that the browser still hides after a reload keeps its seat; one that goes away does not');

  // The host's list of seats: other players sit down and stand up.
  const sit = (seats, owner) => a.page.evaluate(([list, id]) => { for (const i of list) Object.assign(window.SprotoApp.slots[i], id ? { ctrl: 'remote', owner: id, dev: 'k1', label: 'Other' } : { ctrl: 'cpu', owner: 0, dev: '', label: '' }); window.SprotoApp.lobbyDirty = true; }, [seats, owner]);

  // The pad stays off after the reload, and the player goes on with the keyboard: the same Sproto, and
  // one seat, with another one free (P3) and in a full room.
  await sit([2], 98);
  for (const full of [false, true]) {
    await d.evaluate(() => { window.padOn = true; const n = window.SprotoApp.net; n.send({ t: 'leave', dev: 'k1' }); n.send({ t: 'want', dev: 'gp0' }); });
    await until(d, () => window.SprotoApp.slots[3].dev === 'gp0');
    if (!full) await sit([2], 0); else await sit([2], 98);
    await d.reload(); await ready(d);
    assert.equal(await enter(d), 'P4 gp0');
    await until(d, () => window.SprotoApp.screen === 'game' && window.SprotoApp.view);
    await d.keyboard.down('KeyF');
    await until(d, () => window.SprotoApp.slots.some(s => s.dev === 'k1' && s.owner === window.SprotoApp.myId));
    await d.keyboard.up('KeyF');
    await d.waitForTimeout(300);
    assert.equal(await seat(d), 'P4 k1', full ? 'in a full room' : 'with a free seat');
  }
  await sit([2], 0);
  await d.close(); await ctrl('local,remote,cpu,cpu');
  step('another device of the guest takes the place of a pad that stays off');

  // Somebody else took the seat while the link was gone. The guest did not leave, so it is seated
  // again without a word: at once in a CPU seat, or as soon as one is free.
  const away = async (then, seats) => {
    await b.page.evaluate(() => { window.toasts.length = 0; });
    await block(b, true);
    await b.page.evaluate(() => window.SprotoApp.net.close());
    await ctrl(then);
    await sit(seats, 97);
    await block(b, false);
    await until(b.page, () => window.toasts.some(t => /Back in room/.test(t)));
  };
  await away('local,cpu,cpu,cpu', [1]);
  await until(b.page, () => window.SprotoApp.slots.some(s => s.ctrl === 'remote' && s.owner === window.SprotoApp.myId));
  assert.equal(await seat(b.page), 'P3 k1');
  await away('local,remote,cpu,cpu', [2, 3]);
  await b.page.waitForTimeout(3500);
  assert.equal(await seat(b.page), '');
  await sit([3], 0);
  await until(b.page, () => window.SprotoApp.slots.some(s => s.ctrl === 'remote' && s.owner === window.SprotoApp.myId));
  assert.equal(await seat(b.page), 'P4 k1');
  assert.doesNotMatch(await toasts(b.page), /Take a seat/);
  step('a guest whose seat was taken while it was away gets another one by itself');

  // It left by the menu and joined again: it is told to take a seat, once there is one.
  await b.page.keyboard.press('Escape');
  await press(b.page, 'MAIN MENU'); await press(b.page, 'YES');
  await until(b.page, () => window.SprotoApp.screen === 'title');
  await ctrl('local,remote,remote,cpu'); await sit([3], 99);
  await b.fingers.down(1, 4, 4); await b.fingers.up(1); // the Escape key made it a keyboard player, who has a line of its own
  await press(b.page, 'JOIN ONLINE'); await b.page.fill('#code', code);
  await b.page.evaluate(() => { window.toasts.length = 0; document.getElementById('joinForm').requestSubmit(); });
  await until(b.page, () => window.SprotoApp.screen === 'game' && window.SprotoApp.view);
  await b.page.waitForTimeout(3500);
  assert.doesNotMatch(await toasts(b.page), /Take a seat/);
  await sit([1], 0);
  await until(b.page, () => /Back in room.*Take a seat to play/.test(window.toasts.join()));
  assert.equal(await seat(b.page), '');
  step('a guest without a seat is told when it can take one');

  assert.deepEqual(a.errors.concat(b.errors, errors), []);
  await Promise.all([a.context, b.context, desk].map(context => context.close()));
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
      if (code) await until(phone.page, () => !document.getElementById('join').hidden); // net-hub.js may still load
      if (code) await phone.page.evaluate(text => { document.getElementById('code').value = text; document.getElementById('joinForm').requestSubmit(); }, code);
      await until(phone.page, () => window.SprotoApp.code.length === 12 && window.SprotoApp.authority.view().phase === 'lobby');
      return phone;
    };

    // The link breaks in the server room, before the first picture: this used to be a black screen.
    const a = await open('acct-ada');
    await block(a, true); // or it is back before the panel is read
    await standin.drop('acct-ada');
    await cutOff(a.page, true);
    assert.match(await said(a.page), /RECONNECTING/);
    assert.ok((await buttons(a.page)).includes('MAIN MENU'));
    await shot(a.page, 'server-lobby-drop');
    await block(a, false);
    await cutOff(a.page, false);
    step('a drop in a server room shows a panel, then the room again');

    // No way back in time. Bea, in Ada's room on the arrow keys, may join it again. Cleo was alone in a
    // lobby and locked the phone for five minutes, and a friend came in after the link was lost. Dora
    // was alone in a run, and the server ends it.
    const code = await a.page.evaluate(() => window.SprotoApp.code);
    const [b, c, d] = await Promise.all([open('acct-bea', code), open('acct-cleo'), open('acct-dora')]);
    const plays = dev => until(b.page, want => window.SprotoApp.authority.view().slots.filter(s => s.ctrl === 'local').map(s => s.dev).join() === want, dev);
    await plays('k1'); // the server has answered
    await b.page.evaluate(() => { window.SprotoApp.authority.claim('k2'); window.SprotoApp.authority.release('k1'); });
    await plays('k2');
    await press(d.page, 'READY');
    await until(d.page, () => window.SprotoApp.authority.view().snapshot);
    await Promise.all([b, c, d].map(p => block(p, true)));
    await c.page.evaluate(() => { const real = Date.now.bind(Date); Date.now = () => real() + 300000; });
    const lone = await c.page.evaluate(() => window.SprotoApp.code);
    await Promise.all(['acct-bea', 'acct-cleo', 'acct-dora'].map(id => standin.drop(id)));
    await cutOff(b.page, true);
    const friend = await open('acct-finn', lone);
    await Promise.all([b, c, d].map(p => until(p.page, () => window.SprotoApp.authority.view().phase === 'ended', null, 40000)));
    for (const p of [c, d]) {
      await frames(p.page, 3);
      assert.match(await said(p.page), /THE ROOM MAY BE CLOSED/, JSON.stringify(await p.page.evaluate(() => { const v = window.SprotoApp.authority.view(); return [v.phase, v.endReason, v.message, v.seats]; })));
      const alone = await buttons(p.page);
      assert.ok(alone.includes('REJOIN') && alone.includes('PRACTICE RUN') && alone.includes('MAIN MENU'), alone.join());
    }
    await shot(c.page, 'server-lost-alone');
    standin.matches.delete(await d.page.evaluate(() => window.SprotoApp.authority.view().matchId));
    await Promise.all([block(c, false), block(d, false)]);
    await Promise.all([press(c.page, 'REJOIN'), press(d.page, 'REJOIN')]);
    // Back with the friend: two players, once the server has sent the seats.
    await until(c.page, room => { const v = window.SprotoApp.authority && window.SprotoApp.authority.view(); return v && ['lobby', 'playing'].includes(v.phase) && v.code === room && v.seats.filter(s => s.human).length === 2; }, lone);
    await until(d.page, () => window.SprotoApp.screen === 'title' && /That room is closed now/.test(window.SprotoApp.msg));
    assert.ok(!await d.page.isVisible('#join'));
    await Promise.all([c, d, friend].map(p => p.context.close()));
    step('a player who was alone may go back: to a friend who joined since, or to hear that the room is closed');
    await frames(b.page, 3);
    assert.match(await said(b.page), /LOST THE CONNECTION/);
    const offers = await buttons(b.page);
    assert.ok(offers.includes('REJOIN') && offers.includes('PRACTICE RUN') && offers.includes('MAIN MENU'), offers.join());
    await shot(b.page, 'server-lost');
    // The phone has no network yet: the code stays, in the dialog, until a try goes through.
    await press(b.page, 'REJOIN');
    await until(b.page, () => !document.getElementById('join').hidden);
    assert.equal(await b.page.inputValue('#code'), code);
    assert.match(await b.page.textContent('#joinError'), /code is kept/); assert.ok(await b.page.isVisible('#joinError'));
    await shot(b.page, 'server-rejoin-offline');
    await b.page.evaluate(() => document.getElementById('joinForm').requestSubmit());
    await until(b.page, () => document.getElementById('join').hidden);
    await until(b.page, () => !document.getElementById('join').hidden);
    assert.equal(await b.page.inputValue('#code'), code, 'also after a second try');
    step('REJOIN without a network keeps the room code');
    await block(b, false);
    // Nor does a sign-in that has ended lose it, or a server that is closed for a moment.
    const again = async want => {
      await b.page.evaluate(() => { document.getElementById('joinError').textContent = ''; document.getElementById('joinForm').requestSubmit(); });
      await until(b.page, re => new RegExp(re).test(document.getElementById('joinError').textContent) && !document.getElementById('join').hidden, want);
      assert.equal(await b.page.inputValue('#code'), code);
    };
    await b.page.evaluate(() => { const real = window.SPROTO_COOP_REALTIME; window.SPROTO_COOP_REALTIME = () => { window.SPROTO_COOP_REALTIME = real; throw new Error('The hub session has ended; re-enter from the hub to keep saving'); }; });
    await again('Could not join.*code is kept');
    standin.setDark(true);
    await again('dark.*code is kept');
    standin.setDark(false);
    await b.page.evaluate(() => document.getElementById('joinForm').requestSubmit());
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

    // The same on a slow line: the client for server matches takes a while. The dialog stays and says what
    // it waits for, CANCEL ends that for good, and a second try goes through.
    let arrive = [], fetched = 0;
    await b.page.route('**/js/net-hub.js*', route => { fetched++; arrive.push(() => route.continue().catch(() => {})); });
    const dialog = () => b.page.evaluate(() => { const e = document.getElementById('joinError'); return [window.SprotoApp.screen, !document.getElementById('join').hidden, e.hidden ? '' : e.textContent, document.getElementById('code').readOnly]; });
    const OPENING = ['join', true, 'Opening the server room…', true], submit = () => b.page.evaluate(() => document.getElementById('joinForm').requestSubmit());
    await b.page.reload();
    await until(b.page, () => window.SprotoApp && window.SprotoApp.screen === 'join', null, 60000);
    // Nobody is signed in: "in a moment" only while the sign-in may still be on its way. After that the hub may
    // have refused it or not answered, and the line is true for both.
    await until(b.page, () => window.CoopHub.session && window.CoopHub.session.state.ready);
    await b.page.evaluate(() => { window.realtime = window.SPROTO_COOP_REALTIME; window.SPROTO_COOP_REALTIME = null; });
    await submit();
    assert.equal((await dialog())[2], 'No hub session on this page. Reload it, or sign in to the hub.');
    await b.page.evaluate(() => { window.CoopHub.session.state.ready = false; });
    await submit();
    assert.equal((await dialog())[2], 'Not signed in to the hub yet. Try again in a moment.');
    await b.page.evaluate(() => { window.CoopHub.session.state.ready = true; window.SPROTO_COOP_REALTIME = window.realtime; });
    await b.signIn();
    await submit(); await submit();
    assert.deepEqual(await dialog(), OPENING);
    await b.page.waitForTimeout(1000);
    assert.deepEqual(await dialog(), OPENING, 'for as long as it takes');
    await shot(b.page, 'server-join-slow');
    // Any pad may cancel it, not only the first one.
    await b.page.evaluate(() => {
      const pad = index => ({ index, id: 'Test pad', connected: true, mapping: 'standard', axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })) });
      window.pads = [pad(0), pad(1), null, null];
      navigator.getGamepads = () => window.pads;
    });
    await frames(b.page, 3);
    await b.page.evaluate(() => { window.pads[1].buttons[1] = { pressed: true, value: 1 }; });
    await until(b.page, () => window.SprotoApp.screen === 'title');
    await b.page.evaluate(() => { window.pads = [null, null, null, null]; });
    assert.deepEqual((await dialog()).slice(0, 2), ['title', false]);
    await press(b.page, 'JOIN ONLINE'); // another dialog is open when the file comes
    assert.equal(fetched, 1);
    arrive.splice(0).forEach(go => go());
    await until(b.page, () => !!window.NetHub);
    await frames(b.page, 5);
    assert.deepEqual(await dialog(), ['join', true, '', false], 'the join that was cancelled does not come back');
    // Who cancelled is not asked again after a reload. Another try, as from a page that was still in the room.
    await b.page.evaluate(room => sessionStorage.setItem('sproto-coop-battle.room.v1', JSON.stringify({ role: 'banked', code: room, at: Date.now() })), code);
    await b.page.reload();
    await until(b.page, () => window.SprotoApp && window.SprotoApp.screen === 'join', null, 60000);
    await b.signIn();
    await submit();
    assert.deepEqual(await dialog(), OPENING);
    arrive.splice(0).forEach(go => go());
    await until(b.page, () => window.SprotoApp.authority && ['lobby', 'playing'].includes(window.SprotoApp.authority.view().phase));
    assert.ok(!await b.page.isVisible('#join'));
    assert.equal(await b.page.evaluate(() => window.SprotoApp.authority.view().code), code);
    await b.page.unroute('**/js/net-hub.js*');
    step('while the server room opens slowly the dialog says so, and CANCEL ends it');

    // A room that is really gone: the title and the reason, not the same code once more.
    await b.page.reload();
    await until(b.page, () => window.SprotoApp && window.SprotoApp.screen === 'join', null, 60000);
    await b.signIn();
    standin.matches.clear();
    await b.page.evaluate(() => document.getElementById('joinForm').requestSubmit());
    await until(b.page, () => window.SprotoApp.screen === 'title' && /Room not found/.test(window.SprotoApp.msg));
    assert.ok(!await b.page.isVisible('#join'));
    step('a server room that is gone does not come up again');
    await a.context.close(); await b.context.close();
    assert.deepEqual(a.errors.concat(b.errors, c.errors, d.errors, friend.errors), []);
  } finally { await standin.close(); }
}

(async () => {
  const wanted = process.argv.slice(2), parts = { guest: guestPart, seats: seatsPart, hand: handPart, local: localPart, server: serverPart };
  // All parts load their pages from one address at once: over 2,000 requests on a fast machine.
  relay.setLimitsForTests({ maxSocketsPerIp: 40, connectBurst: 200, connectRate: 100, joinBurst: 60, joinRate: 30, httpBurst: 20000, httpRate: 5000 });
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
