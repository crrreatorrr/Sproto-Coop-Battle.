// Friends and party trips in a real browser on the mock hub, with the rooms of the stand-in server: the way
// into the party's room, "Play alone", and the card when the party goes to another game. By keyboard and
// controller at 1280x720, and by touch at 568x320 and 320x568.
// Usage: node tests/browser-party.cjs [part ...]   (parts: arrival pad ready late lost waiting reload card quiet phone; default all)
// SHOTS_DIR=<folder> saves pictures there.
'use strict';
const assert = require('assert/strict');
const path = require('path');
const { startServer, launch, openPhone, frames, startRun } = require('./fixtures/phone-browser.cjs');
const hubMock = require('./fixtures/hub-browser.cjs');
const { createStandin, createAuthorityMatch, tokenFor } = require('./browser-hub-online.cjs');

const GAME = 'sproto-coop-battle', HOLD = 'JOINING YOUR PARTY';
const SIZES = { tiny: { width: 568, height: 320 }, narrow: { width: 320, height: 568 } };
const SHOTS = process.env.SHOTS_DIR || '';
const shot = async (page, name) => { await frames(page, 3); if (SHOTS) await page.screenshot({ path: path.join(SHOTS, 'party-' + name + '.png') }); };
const step = text => console.log('  ' + text);
const until = (page, fn, arg, ms = 30000) => page.waitForFunction(fn, arg, { timeout: ms, polling: 50 });
const app = (page, fn, arg) => page.evaluate(fn, arg);
const screen = (page, name) => until(page, want => window.SprotoApp && window.SprotoApp.screen === want, name);
const panel = (page, name) => until(page, want => ((window.SprotoApp.panel || {}).title || '') === want, name);
const settled = page => until(page, () => { const a = window.SprotoApp; return performance.now() - Math.max(a.panelAt, a.cardAt, a.roomAt) > 550; });
const buttons = page => app(page, () => Array.from(document.querySelectorAll('#pier-actions button')).map(b => b.textContent));
const key = async (page, code) => { await page.keyboard.down(code); await frames(page, 2); await page.keyboard.up(code); await frames(page, 2); };
const view = page => app(page, () => { const v = window.SprotoApp.authority && window.SprotoApp.authority.view(); return v && { matchId: v.matchId, phase: v.phase, yours: v.yours, people: v.seats.filter(s => s.human).map(s => s.accountId) }; });
const seat = async (hub, id) => (await hub.plaza('player-1').rpc('party.get')).party.travel.seats.find(one => one.userId === id).state;

/** The mock hub makes its rooms on the stand-in server, as the live one makes them on its own. */
function together(world, hub) {
  hub.realtime.createMatch = (name, params) => {
    const id = 'party-' + ++world.rooms;
    world.standin.matches.set(id, createAuthorityMatch({ id, privateRoom: true, roster: JSON.parse(params.roster), names: JSON.parse(params.names) }));
    return id;
  };
  hub.realtime.matchesByLabel = () => [...world.standin.matches].filter(([, match]) => match.state.phase !== 'done').map(([matchId]) => ({ matchId, label: null }));
  return hub;
}
async function trip(world, size, state) {
  const { hub, page, others } = await hubMock.load().HubSDKMock.mockArrival({ game: GAME, size, state });
  return { hub: together(world, hub), hashes: [page, ...others].map(one => new URL(one.address(), 'http://game.test').hash) };
}
/** Two friends in a party. The first is its leader and stays in the plaza. */
async function friends(world) {
  const hub = together(world, hubMock.load().HubSDKMock.createMockHub()), boss = hub.plaza('player-1'), pal = hub.plaza('player-2');
  hub.player('player-1').befriend('player-2');
  await boss.social.party.invite('player-2');
  await pal.social.party.respond((await pal.social.party.invites())[0].inviteId, true);
  return { hub, boss, hash: await hub.enter(GAME, { player: 'player-2' }) };
}

function prepare(world, hub, userId, more) {
  return async page => {
    await hubMock.onMock(page, hub);
    await page.addInitScript(({ url, token }) => {
      window.SPROTO_COOP_REALTIME = extra => window.HubSDK.createRealtime({ serverUrl: url, getToken: async () => token, reconnect: window.__line ? extra.reconnect : { baseDelayMs: 40, maxDelayMs: 200, maxAttempts: 30 } });
    }, { url: world.nakama, token: tokenFor(userId, userId) });
    if (more) await more(page);
  };
}
async function open(world, hub, userId, hash, more) {
  const ctx = await world.browser.newContext({ viewport: { width: 1280, height: 720 } }), page = await ctx.newPage(), errors = [];
  page.on('pageerror', err => errors.push(err.message));
  await prepare(world, hub, userId, more)(page);
  await page.goto(world.base + '/' + hash);
  return { page, done: async () => { assert.deepEqual(errors, []); await ctx.close(); } };
}
async function openSmall(world, hub, userId, hash, size, more) {
  const p = await openPhone(world.browser, world.base + '/' + hash, size, { before: prepare(world, hub, userId, more) });
  return { ...p, done: async () => { assert.deepEqual(p.errors, []); await p.context.close(); } };
}
const withPad = page => page.addInitScript(() => {
  const pad = { id: 'Test pad (STANDARD GAMEPAD)', index: 0, connected: true, mapping: 'standard', axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })) };
  window.__press = (i, on) => { pad.buttons[i] = { pressed: on, value: on ? 1 : 0 }; };
  navigator.getGamepads = () => [pad, null, null, null];
});
const padPress = async (page, i) => { await app(page, n => window.__press(n, true), i); await frames(page, 3); await app(page, n => window.__press(n, false), i); await frames(page, 3); };
/** Where the focus goes and which buttons the page offers, from now on. */
const watch = page => app(page, () => { window.__focus = []; document.addEventListener('focusin', e => window.__focus.push(e.target.id || e.target.tagName)); });
const press = async (page, label) => { await until(page, l => Array.from(document.querySelectorAll('#pier-actions button')).some(b => b.textContent === l), label); await page.getByRole('button', { name: label, exact: true }).tap(); };

async function arrival(world) {
  const { hub, hashes } = await trip(world, 2);
  const one = await open(world, hub, 'player-1', hashes[0]), two = await openSmall(world, hub, 'player-2', hashes[1], SIZES.tiny);
  for (const { page } of [one, two]) await until(page, () => { const v = window.SprotoApp.authority && window.SprotoApp.authority.view(); return v && v.phase === 'lobby' && v.seats.filter(s => s.human).length === 2; });
  assert.equal((await view(one.page)).matchId, (await view(two.page)).matchId);
  assert.deepEqual((await view(one.page)).people, ['player-1', 'player-2']);
  assert.deepEqual(await app(one.page, () => [window.SprotoApp.screen, window.SprotoApp.role, window.SprotoApp.panel, document.activeElement.tagName]), ['lobby', 'banked', null, 'BODY']);
  await shot(one.page, 'room'); await shot(two.page, 'room-tiny');
  // Both are ready, and the run starts as after a room code.
  for (const { page } of [one, two]) await settled(page);
  await key(one.page, 'Enter');
  await press(two.page, 'READY');
  await until(one.page, () => window.SprotoApp.authority.view().phase === 'playing');
  await until(one.page, () => window.SprotoApp.screen === 'game');
  step('two pages of a party meet in one room and start a run');
  await one.done(); await two.done();
}

async function pad(world) {
  const { hub, hashes } = await trip(world, 1);
  const { page, done } = await open(world, hub, 'player-1', hashes[0], withPad);
  await screen(page, 'lobby');
  assert.deepEqual((await view(page)).yours, ['k1'], 'nothing pressed yet: the keyboard has the place');
  await settled(page);
  await padPress(page, 0);
  await until(page, () => window.SprotoApp.authority.view().yours.join() === 'gp0');
  assert.deepEqual((await view(page)).people, ['player-1'], 'one player, one place');
  await padPress(page, 9);
  await until(page, () => window.SprotoApp.authority.view().phase === 'playing');
  step('the first press of a controller takes the place over');
  await done();
}

const two = page => until(page, () => { const v = window.SprotoApp.authority && window.SprotoApp.authority.view(); return v && ['lobby', 'playing'].includes(v.phase) && v.seats.filter(s => s.human).length === 2; });

/** READY by mouse, and then the first press of a controller: the place moves, and the player stays ready. */
async function ready(world) {
  const { hub, hashes } = await trip(world, 2);
  const one = await open(world, hub, 'player-1', hashes[0], withPad), pal = await open(world, hub, 'player-2', hashes[1]);
  for (const { page } of [one, pal]) { await two(page); await settled(page); }
  const room = world.standin.matches.get((await view(one.page)).matchId).state;
  await one.page.getByRole('button', { name: 'READY', exact: true }).click();
  await until(one.page, () => /You are ready/.test(window.SprotoApp.msg));
  await padPress(one.page, 0);
  await until(one.page, () => window.SprotoApp.authority.view().yours.join() === 'gp0');
  assert.equal(room.phase, 'lobby');
  await pal.page.getByRole('button', { name: 'READY', exact: true }).click();
  for (const { page } of [one, pal]) await until(page, () => window.SprotoApp.screen === 'game', null, 8000);
  step('ready stays ready when another device takes the place over');
  await one.done(); await pal.done();
}

/** The room comes up unasked. A press that was meant for the title or for PLAY ALONE is no READY, and leaves nothing. */
async function late(world) {
  for (const how of ['Enter', 'Escape', 'KeyB', 'pad', 'button', 'click']) {
    const { hub, hashes } = await trip(world, 1);
    const { page, done } = await open(world, hub, 'player-1', hashes[0], async page => {
      await withPad(page);
      await page.addInitScript(how => {
        const press = () => {
          const a = window.SprotoApp;
          if (!a || a.screen !== 'lobby') { requestAnimationFrame(press); return; }
          const ready = Array.from(document.querySelectorAll('#pier-actions button')).find(b => b.textContent === 'READY'), canvas = document.querySelector('canvas');
          if ((how === 'button' || how === 'click') && !ready) { requestAnimationFrame(press); return; }
          window.__late = performance.now() - a.roomAt;
          if (how === 'pad') { window.__press(9, true); setTimeout(() => window.__press(9, false), 100); }
          else if (how === 'button') ready.click();
          else if (how === 'click') { const r = ready.getBoundingClientRect(); canvas.dispatchEvent(new MouseEvent('click', { bubbles: true, clientX: r.left + r.width / 2, clientY: r.top + r.height / 2 })); }
          else { const e = type => document.dispatchEvent(new KeyboardEvent(type, { code: how, key: how, bubbles: true })); e('keydown'); setTimeout(() => e('keyup'), 100); }
        };
        requestAnimationFrame(press);
      }, how);
    });
    await until(page, () => window.__late !== undefined);
    await page.waitForTimeout(800);
    assert.deepEqual(await app(page, () => [window.SprotoApp.screen, window.SprotoApp.role]), ['lobby', 'banked'], how + ' ' + await app(page, () => window.__late) + ' ms after the room came');
    assert.equal(world.standin.matches.get((await view(page)).matchId).state.phase, 'lobby', how);
    await key(page, 'Enter');
    await screen(page, 'game');
    await done();
  }
  step('a press in the first half second of the room is not for the room');
}

/** No connection for longer than the server holds the place: REJOIN by touch, keyboard and controller. */
async function lost(world) {
  for (const [how, playing] of [['touch', false], ['keyboard', false], ['pad', true]]) {
    const { hub, hashes } = await trip(world, 2), line = async page => {
      await withPad(page);
      await page.addInitScript(() => {
        const Real = window.WebSocket;
        window.__line = 'up';
        class Dead extends EventTarget {
          constructor() { super(); this.readyState = 3; setTimeout(() => { const e = new CloseEvent('close', { code: 1006 }); if (this.onclose) this.onclose(e); this.dispatchEvent(e); }, 50); }
          send() {}
          close() {}
        }
        window.WebSocket = new Proxy(Real, { construct: (target, args) => (window.__line === 'up' ? new target(...args) : new Dead()) });
      });
    };
    const small = how === 'touch', one = small ? await openSmall(world, hub, 'player-1', hashes[0], SIZES.tiny, line) : await open(world, hub, 'player-1', hashes[0], line), pal = await open(world, hub, 'player-2', hashes[1]);
    const { page } = one;
    for (const p of [page, pal.page]) { await two(p); await settled(p); }
    const { matchId } = await view(page);
    if (playing) {
      // Two at this screen, on the controller and on the arrow keys.
      await padPress(page, 0);
      await app(page, () => window.SprotoApp.authority.claim('k2'));
      await until(page, () => window.SprotoApp.authority.view().yours.join() === 'gp0,k2');
      for (const p of [page, pal.page]) await key(p, 'Enter');
      for (const p of [page, pal.page]) await screen(p, 'game');
    }
    const devices = (await view(page)).yours;
    await app(page, () => { window.__line = 'down'; });
    await world.standin.drop('player-1');
    await until(page, () => window.SprotoApp.authority.view().phase === 'ended', null, 40000);
    await panel(page, 'YOU LOST THE CONNECTION');
    await until(page, () => document.querySelectorAll('#pier-actions button').length === 3);
    assert.deepEqual(await buttons(page), ['REJOIN', 'PRACTICE RUN', 'MAIN MENU'], how);
    assert.match(await app(page, () => document.getElementById('live').textContent), /YOUR PARTY MAY STILL BE THERE/);
    await shot(page, 'lost-' + how);
    await app(page, () => { window.__line = 'up'; });
    await settled(page);
    if (small) await press(page, 'REJOIN'); else if (how === 'pad') await padPress(page, 0); else await key(page, 'Enter');
    await until(page, id => { const a = window.SprotoApp, v = a.authority && a.authority.view(); return v && v.matchId === id && a.screen === (v.phase === 'playing' ? 'game' : 'lobby'); }, matchId);
    await until(page, want => window.SprotoApp.authority.view().yours.join() === want, devices.join());
    assert.equal((await view(page)).phase, playing ? 'playing' : 'lobby');
    assert.deepEqual([...new Set((await view(page)).people)].sort(), ['player-1', 'player-2'], how);
    // It is the party's room as before: a reload comes back to it.
    await page.reload();
    await until(page, id => { const v = window.SprotoApp && window.SprotoApp.authority && window.SprotoApp.authority.view(); return v && v.matchId === id; }, matchId);
    step('REJOIN after a lost connection: ' + how + (playing ? ', in the run' : ', on the crew board'));
    await one.done(); await pal.done();
  }
}

async function waiting(world) {
  for (const how of ['Enter', 'Escape', 'pad', 'click']) {
    const { hub, hashes } = await trip(world, 2, 'wait');
    const { page, done } = await open(world, hub, 'player-1', hashes[0], withPad);
    await screen(page, 'title');
    await until(page, () => !!window.SprotoApp.trip); // the hub has said that it has parties
    await watch(page);
    const menu = await app(page, () => window.SprotoApp.menu);
    await key(page, 'ArrowDown'); // the title does not listen yet
    await panel(page, HOLD);
    assert.deepEqual(await app(page, () => [window.SprotoApp.menu, window.SprotoApp.screen, window.__focus.length, document.activeElement.tagName]), [menu, 'title', 0, 'BODY']);
    assert.deepEqual(await buttons(page), ['PLAY ALONE']);
    await shot(page, 'waiting');
    await settled(page);
    if (how === 'pad') await padPress(page, 1); else if (how === 'click') await page.getByRole('button', { name: 'PLAY ALONE', exact: true }).click(); else await key(page, how);
    await panel(page, '');
    await until(page, () => window.SprotoApp.trip.over);
    await key(page, 'ArrowDown');
    assert.notEqual(await app(page, () => window.SprotoApp.menu), menu, 'the title listens again');
    assert.equal(await seat(hub, 'player-1'), 'declined');
    hub.advance(60000); // the room is there by now, and this page stays out of it
    await page.waitForTimeout(1500);
    assert.deepEqual(await app(page, () => [window.SprotoApp.screen, window.SprotoApp.role, !!window.SprotoApp.authority]), ['title', 'local', false]);
    await done();
  }
  step('waiting for the room: PLAY ALONE by Enter, Escape, controller and mouse');
  // The address also names a room. That question waits for the party, no matter if the title or the hub is first.
  const slowly = () => new Promise(ok => setTimeout(ok, 800));
  for (const first of ['hub', 'title']) {
    const { hub, hashes } = await trip(world, 2, 'wait'), answer = hub.client.rpc;
    if (first === 'title') hub.client.rpc = async (...call) => { await slowly(); return answer.apply(hub.client, call); };
    const { page, done } = await open(world, hub, 'player-1', '?room=ABCD' + hashes[0], async page => {
      if (first === 'hub') await page.route(/\.(png|webp)(\?|$)/, async r => { await slowly(); await r.fallback(); });
      await page.addInitScript(() => { window.__screens = []; setInterval(() => { const a = window.SprotoApp; if (a && a.booted && window.__screens.at(-1) !== a.screen) window.__screens.push(a.screen); }, 5); });
    });
    await panel(page, HOLD);
    assert.deepEqual(await app(page, () => window.__screens), first === 'hub' ? ['title'] : ['join', 'title'], first + ' first');
    await settled(page);
    await key(page, 'Enter');
    await screen(page, 'join');
    assert.equal(await page.inputValue('#code'), 'ABCD');
    await key(page, 'Escape');
    await screen(page, 'title');
    await page.waitForTimeout(500);
    assert.equal(await app(page, () => window.SprotoApp.screen), 'title', 'asked once');
    await done();
  }
  step('a link to a room comes after the party');
}

async function reload(world) {
  const { hub, hashes } = await trip(world, 1);
  const { page, done } = await open(world, hub, 'player-1', hashes[0]);
  await screen(page, 'lobby');
  await settled(page);
  await key(page, 'Enter');
  await screen(page, 'game');
  const { matchId } = await view(page);
  await page.reload();
  await until(page, id => { const a = window.SprotoApp, v = a && a.authority && a.authority.view(); return a && a.screen === 'game' && v.matchId === id && v.yours.join() === 'k1'; }, matchId);
  assert.equal(await app(page, () => document.getElementById('join').hidden !== false || getComputedStyle(document.getElementById('join')).display === 'none'), true, 'no question about the room from before');
  await key(page, 'Escape');
  await until(page, () => !!window.SprotoApp.pauseMenu);
  await app(page, () => { const a = window.SprotoApp; a.pauseMenu.sel = a.menuItems().indexOf('MAIN MENU'); });
  await key(page, 'Enter');
  if (await app(page, () => window.SprotoApp.confirmMain)) await key(page, 'Enter');
  await screen(page, 'title');
  await page.reload();
  await screen(page, 'title');
  await until(page, () => window.SprotoApp.trip && window.SprotoApp.trip.over);
  assert.equal(await app(page, () => window.SprotoApp.role), 'local');
  step('a reload goes back into the run, but not into a room that the player has left');
  await done();
}

const GO = 'GO WITH PARTY TO SPROTO RACER', STAY = 'STAY HERE WITHOUT THE PARTY';
const cardIs = (page, on) => until(page, want => !!window.SprotoApp.card === want, on);
/** The leader starts a trip, and the page hears of it with its next heartbeat. */
async function leaderGoes(boss, page) {
  await boss.social.party.travel('sproto-racer');
  // A page that comes back into view beats at once when its 45 s are over, so the test need not wait for them.
  await app(page, () => { const now = Date.now; Date.now = () => now() + 60000; document.dispatchEvent(new Event('visibilitychange')); Date.now = now; });
  await until(page, () => !!window.SprotoApp.card);
}
async function card(world) {
  const { hub, boss, hash } = await friends(world);
  const { page, done } = await open(world, hub, 'player-2', hash, withPad);
  await screen(page, 'title');
  await until(page, () => window.SprotoApp.trip && window.SprotoApp.trip.over);
  await watch(page);
  const rows = await app(page, () => window.SprotoApp.menuItems()), menu = await app(page, () => window.SprotoApp.menu);
  await leaderGoes(boss, page);
  await frames(page, 3);
  await shot(page, 'card-title');
  assert.deepEqual(await app(page, () => window.SprotoApp.menuItems()), [...rows, GO, STAY], 'the other rows stay where they are');
  assert.deepEqual(await app(page, () => [window.SprotoApp.menu, window.__focus.length, document.activeElement.tagName]), [menu, 0, 'BODY']);
  assert.match(await app(page, () => document.getElementById('live').textContent), /YOUR PARTY IS GOING TO SPROTO RACER/i);
  await settled(page);
  // A fight goes on without it. Its pause menu has both answers.
  await startRun(page);
  await until(page, () => !!window.SprotoApp.sim);
  await frames(page, 5);
  assert.ok(!(await buttons(page)).some(b => [GO, STAY].includes(b)), 'no card over a fight');
  await shot(page, 'card-fight');
  await key(page, 'Escape');
  await until(page, () => !!window.SprotoApp.pauseMenu);
  await frames(page, 3);
  await shot(page, 'card-paused');
  await app(page, name => { const a = window.SprotoApp; a.pauseMenu.sel = a.menuItems().indexOf(name); }, STAY);
  await key(page, 'Enter');
  await cardIs(page, false);
  assert.deepEqual(await app(page, () => [window.SprotoApp.pauseMenu, window.SprotoApp.screen]), [null, 'game'], 'and the run goes on');
  step('the card waits for the pause menu; STAY HERE by keyboard');
  // Another trip, on the crew board: the controller answers through its menu.
  await key(page, 'Escape');
  await app(page, () => { const a = window.SprotoApp; a.pauseMenu.sel = a.menuItems().indexOf('MAIN MENU'); });
  await key(page, 'Enter'); await key(page, 'Enter');
  await screen(page, 'title');
  await app(page, () => { window.SprotoApp.menu = 0; });
  await key(page, 'Enter');
  await screen(page, 'lobby');
  await leaderGoes(boss, page);
  await shot(page, 'card-lobby');
  await settled(page);
  await padPress(page, 8);
  await until(page, () => !!window.SprotoApp.pauseMenu);
  await app(page, name => { const a = window.SprotoApp; a.pauseMenu.sel = a.menuItems().indexOf(name); }, STAY);
  await padPress(page, 0);
  await cardIs(page, false);
  assert.equal(await app(page, () => window.SprotoApp.screen), 'lobby');
  step('STAY HERE by controller on the crew board');
  // And one more: GO saves, and leaves for the hub.
  await app(page, () => { window.SprotoApp.progress.update(d => window.Progress.clearStage(d, 1).data); });
  await leaderGoes(boss, page);
  await app(page, () => { window.SprotoApp.screen = 'stages'; });
  await shot(page, 'card-stages');
  await settled(page);
  await page.getByRole('button', { name: GO, exact: true }).click();
  await page.waitForURL(url => url.pathname === '/hub/');
  assert.equal(hub.player('player-2').save(GAME).data.unlocked, 2, 'saved before it left');
  step('GO saves and leaves for the hub');
  await done();
}

/** Nothing of this for a page without a hub, a guest, a hub without parties and a page that is offline. */
async function quiet(world) {
  const sdk = hubMock.load().HubSDKMock, off = sdk.createMockHub({ features: ['items.v1'] }), some = sdk.createMockHub(), cut = sdk.createMockHub();
  some.player('visitor').guest = true;
  const cases = [['direct', some, '', false], ['guest', some, await some.enter(GAME, { player: 'visitor' }), false], ['switches off', off, await off.enter(GAME), true], ['offline', cut, await cut.enter(GAME), false]];
  cut.network('offline');
  for (const [name, hub, hash, asks] of cases) {
    const asked = [];
    const { page, done } = await open(world, hub, 'player-1', hash, async page => {
      page.on('request', req => { if (/\/js\/party\.js/.test(req.url())) asked.push(req.url()); });
      await page.addInitScript(() => {
        window.__held = 0;
        const look = () => { const a = window.SprotoApp; if (a && a.screen === 'title' && ((a.trip && a.trip.listed) || (a.panel && /PARTY|MOMENT/.test(a.panel.title)))) window.__held++; requestAnimationFrame(look); };
        requestAnimationFrame(look);
      });
    });
    await screen(page, 'title');
    await until(page, () => window.SprotoApp.t > 5);
    const menu = await app(page, () => window.SprotoApp.menu);
    await key(page, 'ArrowRight');
    assert.notEqual(await app(page, () => window.SprotoApp.menu), menu, name + ': the title listens at once');
    await page.waitForTimeout(1500);
    assert.equal(await app(page, () => window.__held), 0, name + ': nothing holds the title');
    assert.equal(await app(page, () => window.SprotoApp.card), null);
    if (!asks) assert.deepEqual([asked, hub.calls('party.arrival').length, hub.calls('social.beat').length], [[], 0, 0], name);
    await done();
  }
  step('direct, guest, switches off, offline: the title is as before');
}

async function phone(world) {
  for (const [name, size] of Object.entries(SIZES)) {
    const inside = async (page, labels) => {
      await until(page, want => want.every(label => Array.from(document.querySelectorAll('#pier-actions button')).some(b => b.textContent === label)), labels);
      const boxes = await page.locator('#pier-actions button').evaluateAll((all, want) => all.filter(b => want.includes(b.textContent)).map(b => { const r = b.getBoundingClientRect(); return { w: r.width, h: r.height, in: r.left >= -0.5 && r.right <= innerWidth + 0.5 && r.top >= -0.5 && r.bottom <= innerHeight + 0.5 }; }), labels);
      assert.equal(boxes.length, labels.length, name + ': ' + labels);
      for (const box of boxes) assert.ok(box.w >= 40 && box.h >= 40 && box.in, name + ' button ' + JSON.stringify(box));
    };
    const wait = await trip(world, 2, 'wait'), first = await openSmall(world, wait.hub, 'player-1', wait.hashes[0], size);
    await panel(first.page, HOLD);
    await shot(first.page, 'waiting-' + name);
    await inside(first.page, ['PLAY ALONE']);
    await settled(first.page);
    await press(first.page, 'PLAY ALONE');
    await panel(first.page, '');
    await first.done();

    const { hub, boss, hash } = await friends(world), { page, done } = await openSmall(world, hub, 'player-2', hash, size);
    await until(page, () => window.SprotoApp.trip && window.SprotoApp.trip.over);
    await shot(page, 'before-' + name);
    await leaderGoes(boss, page);
    await shot(page, 'card-title-' + name);
    await inside(page, [GO, STAY]);
    await settled(page);
    await press(page, 'LOCAL PLAY');
    await screen(page, 'lobby');
    await shot(page, 'card-lobby-' + name);
    await inside(page, [GO, STAY]);
    await app(page, () => { window.SprotoApp.screen = 'stages'; });
    await shot(page, 'card-stages-' + name);
    await inside(page, [GO, STAY]);
    await startStage(page);
    assert.ok(!(await buttons(page)).some(b => [GO, STAY].includes(b)), 'no card over a fight');
    await page.locator('#touch button.tc-menu').tap();
    await until(page, () => !!window.SprotoApp.pauseMenu);
    await shot(page, 'card-paused-' + name);
    await inside(page, [GO, STAY]);
    await press(page, STAY);
    await cardIs(page, false);
    await done();
    step('by touch: ' + name);
  }
}
async function startStage(page) { await press(page, 'START STAGE'); await screen(page, 'game'); await until(page, () => !!window.SprotoApp.sim); await frames(page, 5); }

async function main() {
  const parts = { arrival, pad, ready, late, lost, waiting, reload, card, quiet, phone }, want = process.argv.slice(2);
  for (const name of want) assert.ok(parts[name], 'no part named ' + name);
  const server = await startServer(), browser = await launch(), standin = createStandin({ features: true });
  const world = { browser, base: server.url, standin, rooms: 0, nakama: 'http://127.0.0.1:' + await standin.listen() };
  try {
    for (const [name, part] of Object.entries(parts)) if (!want.length || want.includes(name)) await part(world);
  } finally {
    await browser.close();
    server.stop();
  }
  console.log('browser party trips ok');
}
main().then(() => process.exit(0), err => { console.error(err); process.exit(1); });
