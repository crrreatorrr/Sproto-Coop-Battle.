// SIGN IN, the way back, the import question and the end of a session, in a real browser on the mock
// hub: by keyboard at 1280x720 and by touch on a phone, lying down and held upright.
// Usage: node tests/browser-hub-signin.cjs [part ...]   (parts: keys room ended unsaved guest older phone; default all)
// SHOTS_DIR=<folder> saves a picture of every panel there.
'use strict';
const assert = require('assert/strict');
const path = require('path');
const { startServer, launch, openPhone, PHONES, frames, startRun } = require('./fixtures/phone-browser.cjs');
const hubMock = require('./fixtures/hub-browser.cjs');

const SHOTS = process.env.SHOTS_DIR || '';
const SIZES = { ...PHONES, tiny: { width: 568, height: 320 }, narrow: { width: 320, height: 568 } }; // and the smallest phones
const shot = async (page, name) => { if (SHOTS) await page.screenshot({ path: path.join(SHOTS, name + '.png') }); };
const step = text => console.log('  ' + text);
const until = (page, fn, arg, ms = 30000) => page.waitForFunction(fn, arg, { timeout: ms, polling: 50 });
const app = (page, fn, arg) => page.evaluate(fn, arg);
const title = page => until(page, () => window.SprotoApp && window.SprotoApp.screen === 'title');
const panel = (page, name) => until(page, want => ((window.SprotoApp.panel || {}).title || '') === want, name);
const said = page => app(page, () => document.getElementById('live').textContent);
const selected = page => app(page, () => { const a = window.SprotoApp; return a.panel && a.panel.actions[a.panelSel]; });
const buttons = page => app(page, () => Array.from(document.querySelectorAll('#pier-actions button')).map(b => b.textContent));
const key = async (page, code) => { await page.keyboard.down(code); await frames(page, 2); await page.keyboard.up(code); await frames(page, 2); };
const settled = page => until(page, () => performance.now() - window.SprotoApp.panelAt > 550); // a panel listens a moment after it shows
// The strip at the top edge of the picture, where the pause menu shows a message.
const strip = page => app(page, () => { const c = document.querySelector('canvas'), k = c.width / 640, d = c.getContext('2d').getImageData(0, 0, c.width, Math.floor(16 * k)).data; let h = 0; for (let i = 0; i < d.length; i += 4) h = (h * 31 + d[i] + d[i + 1] * 3 + d[i + 2] * 7) | 0; return h; });
async function choose(page, item, leaves) {
  await app(page, name => { const a = window.SprotoApp, i = a.menuItems().indexOf(name); if (i < 0) throw new Error('no ' + name + ' in ' + a.menuItems()); if (a.pauseMenu) a.pauseMenu.sel = i; else a.menu = i; }, item);
  if (leaves) await page.keyboard.press('Enter', { delay: 80 }); else await key(page, 'Enter'); // no frames to wait for once the page is gone
}
const clearStages = (page, n) => app(page, n => { for (let i = 1; i <= n; i++) window.SprotoApp.progress.update(d => window.Progress.clearStage(d, i).data); }, n);
const unlocked = page => app(page, () => window.SprotoApp.progress.get().unlocked);

async function open(browser, base, hub, query = '') {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } }), page = await ctx.newPage(), errors = [];
  page.on('pageerror', err => errors.push(err.message));
  await hubMock.onMock(page, hub);
  await page.goto(base + '/' + query);
  return { ctx, page, done: async () => { assert.deepEqual(errors, []); await ctx.close(); } };
}

async function keys(browser, base, hub) {
  const { page, done } = await open(browser, base, hub);
  await title(page);
  await clearStages(page, 3);
  await until(page, () => window.SprotoApp.menuItems().includes('SIGN IN'));
  await choose(page, 'SIGN IN', true);
  await hubMock.answerSignIn(page, base, hub);
  await panel(page, 'ADD YOUR PROGRESS?');
  assert.equal(new URL(page.url()).hash, '', 'no ticket in the address');
  assert.match(await said(page), /Add progress from this device to kenji\? 3 stages\. You can do this once for each game\./);
  assert.deepEqual(await buttons(page), ['ADD IT', 'NOT MINE', 'LATER']);
  await shot(page, 'question');
  await settled(page);
  assert.equal(await unlocked(page), 1, 'nothing moves before the answer');
  // Esc closes it, and the menu under it did not hear a thing.
  await key(page, 'Escape');
  await panel(page, '');
  assert.equal(await app(page, () => window.SprotoApp.screen), 'title');
  // The question comes unasked: a press meant for the menu, or one made before anybody could read it, answers nothing.
  await page.reload();
  await until(page, () => !!(window.SprotoApp && window.CoopHub));
  await app(page, () => { const live = document.getElementById('live'); window.SprotoApp.heard = []; new MutationObserver(() => window.SprotoApp.heard.push(live.textContent)).observe(live, { childList: true }); });
  const early = await app(page, async () => {
    const a = window.SprotoApp, frame = () => new Promise(done => requestAnimationFrame(done)), log = [];
    const press = (type, code = 'Enter') => { a.panelAt = Math.max(a.panelAt, a.panel ? performance.now() : 0); document.dispatchEvent(new KeyboardEvent(type, { code, key: code, bubbles: true })); }; // always a new panel, however slow the machine is
    while (!a.panel) await frame();
    await frame();
    a.menu = a.menuItems().findIndex(item => item.startsWith('FULL SCREEN'));
    if (a.menu < 0) throw new Error('no FULL SCREEN');
    const calls = a.fsCalls;
    for (const code of ['Enter', 'ArrowRight', 'Enter', 'Escape']) { press('keydown', code); await frame(); press('keyup', code); await frame(); log.push(!!a.panel); }
    // A click or a tap lasts a few frames, and the page keeps its buttons as they were pressed.
    const add = Array.from(document.querySelectorAll('#pier-actions button')).find(b => b.textContent === 'ADD IT');
    add.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true })); await frame(); await frame();
    window.dispatchEvent(new PointerEvent('pointerup')); a.panelAt = performance.now(); add.click();
    await frame(); log.push(!!a.panel);
    const chosen = a.panel.actions[a.panelSel];
    // SETTINGS covers the question. It closes, and Enter comes in the very frame that brings the question back.
    a.radio = { dev: 'keys', screen: a.screen, sel: 0, pad: 0 };
    while (a.panel) await frame();
    a.menu = 0; a.radio = null; press('keydown'); a.panelAt = performance.now() - 5000; // it was first shown long ago
    await frame(); await frame(); log.push(performance.now() - a.panelAt < 5000); // and its half second starts anew
    press('keyup'); await frame(); log.push(!!a.panel);
    return { open: log.join(), chosen, unlocked: a.progress.get().unlocked, full: a.fsCalls - calls };
  });
  assert.deepEqual(early, { open: 'true,true,true,true,true,true,true', chosen: 'later', unlocked: 1, full: 0 });
  await settled(page);
  assert.equal(await selected(page), 'later', 'the answer that changes nothing is chosen first');
  await key(page, 'ArrowRight');
  assert.equal(await selected(page), 'add');
  await key(page, 'Enter');
  // The hub takes its time: the page says that it is at work, and then how it went, in the SDK's words.
  await until(page, () => window.SprotoApp.heard.some(t => /Added to your account/.test(t)));
  assert.deepEqual((await app(page, () => window.SprotoApp.heard)).slice(-2), ['Adding your progress…', 'Added to your account.']);
  // The offer can go away while ADD IT is pressed: then nothing is being added, and the page stops saying so.
  await app(page, () => { const s = window.CoopHub.session, real = s.answerImport; s.answerImport = () => { s.answerImport = real; s.state.offer = null; return Promise.resolve(''); }; s.state.offer = { accountName: 'kenji', summary: ['3 stages'] }; });
  await panel(page, 'ADD YOUR PROGRESS?');
  await settled(page);
  await page.getByRole('button', { name: 'ADD IT', exact: true }).click();
  await panel(page, '');
  await until(page, () => window.SprotoApp.msgT <= 0, null, 5000);
  assert.equal(await unlocked(page), 4);
  assert.equal(hub.player().save('sproto-coop-battle').data.unlocked, 4);
  assert.ok(!(await app(page, () => window.SprotoApp.menuItems())).includes('SIGN IN'), 'signed in: nothing to offer');
  step('SIGN IN, the question, LATER, and ADD IT after a reload');
  await done();
}

async function room(browser, base, hub) {
  const { page, done } = await open(browser, base, hub, '?room=ABCD');
  await until(page, () => window.SprotoApp && window.SprotoApp.screen === 'join');
  assert.equal(await page.inputValue('#code'), 'ABCD');
  await key(page, 'Escape');
  await title(page);
  await choose(page, 'SIGN IN', true);
  await hubMock.answerSignIn(page, base, hub, { cancel: true });
  await until(page, () => window.SprotoApp && window.SprotoApp.screen === 'join');
  assert.equal(await page.inputValue('#code'), 'ABCD', 'the link the player came with is back');
  assert.equal(new URL(page.url()).search, '?room=ABCD');
  step('a room link survives the way to the hub and back');
  await done();
}

async function ended(browser, base, hub) {
  const { page, done } = await open(browser, base, hub, await hub.enter('sproto-coop-battle'));
  await title(page);
  await until(page, () => window.SprotoApp.hub.kind === 'account');
  await startRun(page);
  await until(page, () => !!window.SprotoApp.sim);
  // The player opens another game: this session ends in the middle of the fight.
  await hub.enter('sproto-arcade');
  await app(page, () => { window.CoopHub.session.reportStageClear(0, false, 'the-call-that-finds-out'); });
  await until(page, () => window.SprotoApp.hub.ended === 'saved');
  const t = await app(page, () => window.SprotoApp.sim.t);
  await until(page, from => window.SprotoApp.sim.t > from + 30, t);
  assert.equal(await app(page, () => window.SprotoApp.panel), null, 'no panel over a fight');
  // SIGN IN asks before it ends the run.
  await key(page, 'Escape');
  await until(page, () => !!window.SprotoApp.pauseMenu);
  await choose(page, 'SIGN IN');
  assert.equal(await app(page, () => window.SprotoApp.confirmMain), 'signin');
  await shot(page, 'leave-to-sign-in');
  await key(page, 'Escape');
  assert.equal(await app(page, () => window.SprotoApp.screen), 'game');
  await choose(page, 'MAIN MENU'); await key(page, 'Enter');
  await panel(page, 'SIGN IN AGAIN?');
  assert.match(await said(page), /Your hub session has ended\. Your progress is saved\./);
  await shot(page, 'ended');
  await settled(page);
  await key(page, 'ArrowRight'); await key(page, 'Enter'); // LATER
  await panel(page, '');
  await choose(page, 'HUB QUICK');
  await panel(page, 'SIGN IN AGAIN?');
  await settled(page);
  assert.equal(await selected(page), 'signin', 'each panel starts at its own first answer');
  await page.keyboard.press('Enter', { delay: 80 });
  await hubMock.answerSignIn(page, base, hub);
  await title(page);
  await until(page, () => window.SprotoApp.hub.kind === 'account' && !window.SprotoApp.hub.ended);
  step('a session that ends in a fight waits for the menu, and SIGN IN brings it back');
  await done();
}

// The session ends and the last save did not arrive: the page does not call it saved until it has. And a
// page that loads after a sign-out says that it is this device's now.
async function unsaved(browser, base, hub) {
  const { page, done } = await open(browser, base, hub, await hub.enter('sproto-coop-battle'));
  const words = () => app(page, () => window.SprotoApp.panel && window.SprotoApp.panel.text);
  // Every text that a panel shows from the first frame on: a wrong one that is put right at once was wrong too.
  await page.addInitScript(() => {
    window.panels = [];
    const look = () => { const p = window.SprotoApp && window.SprotoApp.panel; if (p && window.panels[window.panels.length - 1] !== p.text) window.panels.push(p.text); requestAnimationFrame(look); };
    look();
  });
  await until(page, () => window.SprotoApp && window.SprotoApp.hub.kind === 'account');
  await page.reload();
  await title(page);
  await until(page, () => window.SprotoApp.hub.kind === 'account' && window.SprotoApp.progress.sync() === 'synced');
  hub.fail('save.get', 'offline', 99); hub.fail('save.put', 'offline', 99);
  await hub.enter('sproto-arcade');
  await app(page, () => window.CoopHub.session.reportStageClear(0, false, 'the-call-that-finds-out').then(() => { for (const i of [1, 2]) window.SprotoApp.progress.update(d => window.Progress.clearStage(d, i).data); }));
  assert.equal(await app(page, () => window.SprotoApp.hub.ended), 'saved');
  await panel(page, 'SIGN IN AGAIN?');
  assert.match(await words(), /^Your hub session has ended\. Your progress is kept on this device until you sign in\./);
  hub.fail('save.get', 'offline', 0); hub.fail('save.put', 'offline', 0);
  await app(page, () => window.SprotoApp.progress.flush());
  await until(page, () => /Your progress is saved\./.test(window.SprotoApp.panel.text));
  assert.equal(hub.player().save('sproto-coop-battle').data.unlocked, 3);
  await frames(page, 3); // the list is written once a frame, so it can be behind the panel
  assert.deepEqual((await app(page, () => window.panels)).map(t => /is saved\./.test(t)), [false, true]);
  // The page loads again: what is said first waits for the cloud save to be read.
  await page.reload();
  await panel(page, 'SIGN IN AGAIN?');
  await until(page, () => window.SprotoApp.progress.sync() === 'synced');
  await frames(page, 3);
  assert.deepEqual((await app(page, () => window.panels)).map(t => /is saved\./.test(t)), [true]);
  // LATER, and a run that brings something new: the next question waits for that save, and says so meanwhile.
  await settled(page);
  await key(page, 'ArrowRight'); await key(page, 'Enter');
  await panel(page, '');
  await startRun(page);
  await until(page, () => !!window.SprotoApp.sim);
  await clearStages(page, 4);
  await until(page, () => window.SprotoApp.progress.sync() === 'synced'); // a new stage goes up by itself
  await key(page, 'Escape');
  await until(page, () => !!window.SprotoApp.pauseMenu);
  await choose(page, 'MAIN MENU'); await key(page, 'Enter');
  await title(page);
  hub.fail('save.get', 'offline', 99); hub.fail('save.put', 'offline', 99);
  await app(page, () => {
    const a = window.SprotoApp;
    window.panels.length = 0; window.heard = [];
    new MutationObserver(() => window.heard.push(document.getElementById('live').textContent)).observe(document.getElementById('live'), { childList: true });
    a.progress.update(d => window.Progress.clearStage(d, 5).data); // the last clear of that run, not sent yet
    a.menu = a.menuItems().indexOf('HUB QUICK');
  });
  await key(page, 'Enter');
  await panel(page, 'SIGN IN AGAIN?');
  assert.ok((await app(page, () => window.heard)).includes('Checking your progress…'));
  assert.deepEqual((await app(page, () => window.panels)).map(t => /is saved\./.test(t)), [false]);
  hub.fail('save.get', 'offline', 0); hub.fail('save.put', 'offline', 0);

  await page.goto('about:blank');
  await page.goto(base + '/' + await hub.enter('sproto-coop-battle'));
  await until(page, () => window.SprotoApp && window.SprotoApp.hub.kind === 'account');
  await hub.plaza().rpc('account.sign_out', {});
  await page.reload();
  await panel(page, 'SIGN IN AGAIN?');
  assert.match(await words(), /^You are signed out of the hub\. .* What you do before that stays on this device\.$/);
  await frames(page, 3);
  await shot(page, 'loaded-after-sign-out');
  step('an ended session: "saved" only when it is, and a page that loads after the sign-out says so');
  await done();
}

// A guest whose session is on has no account yet; after its end the same row reads SIGN IN.
async function guest(browser, base, hub) {
  hub.player('visitor').guest = true;
  const enter = () => hub.enter('sproto-coop-battle', { player: 'visitor' }), known = async page => { await title(page); await until(page, () => window.SprotoApp.hub.kind === 'guest'); await frames(page, 3); }; // the buttons come with the next frame
  const { page, done } = await open(browser, base, hub, await enter());
  await known(page);
  assert.ok((await buttons(page)).includes('CREATE ACCOUNT') && !(await buttons(page)).includes('SIGN IN'), (await buttons(page)).join());
  await choose(page, 'SETTINGS'); await key(page, 'Escape'); // the row is chosen below, with its arrow
  await app(page, () => { const a = window.SprotoApp; a.menu = a.menuItems().indexOf('CREATE ACCOUNT'); }); await frames(page, 3);
  await shot(page, 'guest');
  await startRun(page);
  await until(page, () => !!window.SprotoApp.sim);
  await key(page, 'Escape');
  await until(page, () => !!window.SprotoApp.pauseMenu);
  await frames(page, 3);
  await shot(page, 'guest-paused');
  await choose(page, 'CREATE ACCOUNT');
  assert.equal(await app(page, () => window.SprotoApp.confirmMain), 'signin');
  await key(page, 'Escape');
  await hub.enter('sproto-arcade', { player: 'visitor' });
  await app(page, () => { window.CoopHub.session.reportStageClear(0, false, 'the-call-that-finds-out'); });
  await until(page, () => window.SprotoApp.hub.ended === 'saved');
  const items = await app(page, () => window.SprotoApp.menuItems());
  assert.ok(items.includes('SIGN IN') && !items.includes('CREATE ACCOUNT'), items.join());
  await done();
  for (const [name, size] of Object.entries(SIZES)) {
    const p = await openPhone(browser, base, size, { before: page => hubMock.onMock(page, hub) });
    await p.page.goto('about:blank'); await p.page.goto(base + '/' + await enter());
    await known(p.page);
    await frames(p.page, 3);
    await shot(p.page, 'guest-' + name);
    // Five buttons in the top row: every word of them is still in one piece.
    if (size.width > size.height) {
      const drawn = await app(p.page, async () => {
        const seen = new Set(), proto = CanvasRenderingContext2D.prototype, real = proto.fillText;
        proto.fillText = function (text, ...rest) { seen.add(String(text)); return real.call(this, text, ...rest); };
        for (let i = 0; i < 3; i++) await new Promise(requestAnimationFrame);
        proto.fillText = real;
        return [...seen];
      });
      for (const word of ['SETTINGS', 'ITEMS', 'CREATE', 'ACCOUNT', 'SCREEN', 'RETURN']) assert.ok(drawn.some(text => text.split(' ').includes(word)), name + ': ' + word + ' in ' + drawn.join('|'));
    }
    await p.page.getByRole('button', { name: 'CREATE ACCOUNT', exact: true }).tap();
    await p.page.waitForURL(url => /signin=sproto-coop-battle/.test(url.hash) || /signin/.test(url.href));
    await p.page.context().close();
  }
  step('a guest reads CREATE ACCOUNT, and SIGN IN once the session has ended');
}

// Without the hub's sign-in (an SDK before 0.17, or a page served without one) the menus are as before.
// And when the hub cannot be reached, the pause menu says so and the run goes on.
async function older(browser, base, hub) {
  const { page, done } = await open(browser, base, hub);
  await page.route('**/hub-sdk.iife.js*', route => route.fulfill({ status: 404, body: '' }));
  await page.addInitScript(() => {
    if (location.search === '?older') window.CoopHubSignIn = false;
    const pad = { id: 'Test pad (STANDARD GAMEPAD)', index: 0, connected: true, mapping: 'standard', axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })) };
    window.__press = (i, on) => { pad.buttons[i] = { pressed: on, value: on ? 1 : 0 }; };
    navigator.getGamepads = () => [pad, null, null, null];
  });
  await page.goto(base + '/?older');
  await title(page); await frames(page, 5);
  assert.equal(await app(page, () => window.CoopHub.session.state.ready), true);
  const none = await app(page, () => window.SprotoApp.menuItems());
  assert.ok(!none.includes('SIGN IN') && !none.includes('ITEMS'), none.join());
  await page.goto(base + '/');
  await title(page);
  await until(page, () => window.SprotoApp.menuItems().includes('SIGN IN'));
  await startRun(page);
  await until(page, () => !!window.SprotoApp.sim);
  await key(page, 'Escape');
  await until(page, () => !!window.SprotoApp.pauseMenu);
  const before = await strip(page);
  await choose(page, 'SIGN IN');
  assert.equal(await app(page, () => window.SprotoApp.confirmMain), 'signin');
  for (const b of [0, 1]) { // the other player attacks and jumps: that answers nothing
    await app(page, i => window.__press(i, true), b); await frames(page, 3);
    await app(page, i => window.__press(i, false), b); await frames(page, 3);
  }
  assert.equal(await app(page, () => window.SprotoApp.confirmMain), 'signin', 'only the player whose menu asked answers');
  await key(page, 'Enter');
  await until(page, () => window.SprotoApp.msg === 'Hub unavailable' && window.SprotoApp.msgT > 0);
  await frames(page, 3);
  assert.notEqual(await strip(page), before, 'the message is on the screen');
  await shot(page, 'sign-in-failed');
  assert.deepEqual(await app(page, () => [window.SprotoApp.screen, !!window.SprotoApp.pauseMenu, window.SprotoApp.paused]), ['game', true, true]);
  step('no SIGN IN without the hub\'s sign-in, and a failed one says so in the pause menu');
  await done();
}

// The touch screens, with the words and buttons where a finger finds them.
async function phone(browser, base, hub) {
  for (const [name, size] of Object.entries(SIZES)) {
    const p = await openPhone(browser, base, size, { before: page => hubMock.onMock(page, hub) });
    const press = async label => { await until(p.page, l => Array.from(document.querySelectorAll('#pier-actions button')).some(b => b.textContent === l), label); await p.page.getByRole('button', { name: label, exact: true }).tap(); };
    await clearStages(p.page, 2);
    await shot(p.page, 'title-' + name);
    await press('SIGN IN');
    await hubMock.answerSignIn(p.page, base, hub, { player: 'phone-' + name });
    await panel(p.page, 'ADD YOUR PROGRESS?');
    await frames(p.page, 3);
    await shot(p.page, 'question-' + name);
    for (const box of await p.page.locator('#pier-actions button').evaluateAll(all => all.map(b => { const r = b.getBoundingClientRect(); return { w: r.width, h: r.height, in: r.left >= 0 && r.right <= innerWidth + 0.5 }; }))) assert.ok(box.w >= 40 && box.h >= 40 && box.in, name + ' button ' + JSON.stringify(box));
    await settled(p.page);
    await press('ADD IT');
    await until(p.page, () => window.SprotoApp.progress.get().unlocked === 3);
    step('the question by touch: ' + name);
    await p.page.context().close();
  }
}

async function main() {
  const parts = { keys, room, ended, unsaved, guest, older, phone }, want = process.argv.slice(2);
  const server = await startServer(), browser = await launch();
  try {
    for (const [name, part] of Object.entries(parts)) if (!want.length || want.includes(name)) await part(browser, server.url, hubMock.load().HubSDKMock.createMockHub({ player: { name: 'kenji' } }));
  } finally {
    await browser.close();
    server.stop();
  }
  console.log('browser hub sign-in ok');
}
main().then(() => process.exit(0), err => { console.error(err); process.exit(1); });
