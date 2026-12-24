// What the player reads about the Marina Anchor after a stage 1 clear, in a real browser on the mock hub.
// What is sent and kept is in tests/anchor.test.js.
// Usage: node tests/browser-anchor.cjs [part ...]   (parts: earned waits blocked alone server; default all)
// SHOTS_DIR=<folder> saves pictures there.
'use strict';
const assert = require('assert/strict');
const path = require('path');
const { startServer, launch, startRun } = require('./fixtures/phone-browser.cjs');
const hubMock = require('./fixtures/hub-browser.cjs');

const GAME = 'sproto-coop-battle', ANCHOR = 'marina_anchor';
const EARNED = /^You earned Marina Anchor\. Use it in /, SIGN_IN = 'Sign in to earn the Marina Anchor.';
const SAVED = 'Your Marina Anchor is saved. Sign in to receive it.', AGAIN = 'The hub did not answer. Your Marina Anchor is saved and will be sent again.';
const NO_ANSWER = 'The hub did not answer.';
const SHOTS = process.env.SHOTS_DIR || '';
const shot = async (page, name) => { if (SHOTS) await page.screenshot({ path: path.join(SHOTS, name + '.png') }); };
const step = text => console.log('  ' + text);
const until = (page, fn, arg, ms = 30000) => page.waitForFunction(fn, arg, { timeout: ms, polling: 50 });
const app = (page, fn, arg) => page.evaluate(fn, arg);
const kind = (page, want) => until(page, k => window.SprotoApp && window.SprotoApp.screen === 'title' && window.SprotoApp.hub.kind === k, want);
const heard = page => app(page, () => window.__heard.slice());
const hears = (page, text) => until(page, t => window.__heard.some(s => s === t || (t.startsWith('/') && new RegExp(t.slice(1, -1)).test(s))), text instanceof RegExp ? String(text) : text);
const anchors = hub => Array.from(hub.player().relics).filter(id => id === ANCHOR).length;

async function open(browser, base, hub, query = '') {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } }), page = await ctx.newPage(), errors = [];
  page.on('pageerror', err => errors.push(err.message));
  // Every message a player gets, in order: the strip on the canvas and the live region say the same.
  await page.addInitScript(() => { window.__heard = []; addEventListener('DOMContentLoaded', () => document.getElementById('live') && new MutationObserver(() => { const s = document.getElementById('live').textContent; if (s) { window.__heard.push(s); (window.__at = window.__at || {})[s] = performance.now(); } }).observe(document.getElementById('live'), { childList: true, characterData: true, subtree: true })); });
  await hubMock.onMock(page, hub);
  await page.goto(base + '/' + query);
  return { page, done: async () => { assert.deepEqual(errors, []); await ctx.close(); } };
}
/** The boss of stage 1 falls in the next step of the sim, and the stage is clear. */
async function clearStage(page, opts = {}) {
  await until(page, () => window.SprotoApp.sim && window.SprotoApp.sim.t > 30);
  await app(page, ({ out, god }) => {
    const S = window.Sim, real = S.step, me = window.SprotoApp.slots.findIndex(s => s.ctrl === 'local');
    window.__heard.length = 0;
    S.step = sim => {
      S.step = real;
      real(sim);
      if (out) Object.assign(sim.players[me], { st: 'dead', lives: 0, hp: 0 });
      if (god) sim.god = true;
      sim.mode = 'clear'; sim.clearT = 0; sim.events.push('bossdown', 'clear');
    };
  }, opts);
  await until(page, () => window.SprotoApp.sim.mode === 'clear');
}

async function earned(browser, base, hub) {
  let { page, done } = await open(browser, base, hub, await hub.enter(GAME));
  await kind(page, 'account');
  await startRun(page);
  await clearStage(page, { out: true });
  await page.waitForTimeout(1500);
  assert.equal(hub.calls('session.event').length, 0, 'out when the boss fell: no report');
  await page.goto('about:blank');
  await page.goto(base + '/' + await hub.enter(GAME));
  await kind(page, 'account');
  await startRun(page);
  await clearStage(page);
  await hears(page, EARNED);
  const lines = await heard(page), unlock = lines.findIndex(s => /STAGE 2|unlocked/i.test(s));
  assert.ok(unlock >= 0, 'the new stage is told too: ' + lines.join(' | '));
  const gap = await app(page, ([a, b]) => window.__at[b] - window.__at[a], [lines[unlock], lines.find(s => EARNED.test(s))]);
  assert.ok(gap > 3000, 'after the new stage, not in its place: ' + Math.round(gap) + ' ms');
  await shot(page, 'anchor-earned');
  assert.equal(anchors(hub), 1);
  assert.equal(JSON.stringify(Array.from(hub.calls('session.event'), c => c.body.data)), '[{"stage":1,"godMode":false}]');
  step('nothing for a player who was out; "You earned" after the new stage');
  await done();
}

async function waits(browser, base, hub) {
  const { page, done } = await open(browser, base, hub, await hub.enter(GAME));
  await kind(page, 'account');
  hub.fail('session.event', 'offline');
  await startRun(page);
  await clearStage(page);
  await hears(page, AGAIN);
  await shot(page, 'anchor-again');
  await page.reload();
  await kind(page, 'account');
  for (let i = 0; i < 40 && !anchors(hub); i++) await page.waitForTimeout(100);
  assert.equal(anchors(hub), 1, 'the reload brought it');
  await done();

  // The session ends in the middle of the run.
  const next = hubMock.load().HubSDKMock.createMockHub({ player: { name: 'kenji' } });
  const two = await open(browser, base, next, await next.enter(GAME));
  await kind(two.page, 'account');
  await startRun(two.page);
  await next.enter('sproto-arcade');
  await clearStage(two.page);
  await hears(two.page, SAVED);
  await shot(two.page, 'anchor-saved');
  assert.equal(anchors(next), 0);
  await app(two.page, () => window.CoopHub.session.signIn());
  await hubMock.answerSignIn(two.page, base, next);
  await kind(two.page, 'account');
  for (let i = 0; i < 40 && !anchors(next); i++) await two.page.waitForTimeout(100);
  assert.equal(anchors(next), 1, 'and signing in too');
  step('no answer and an ended session: said, kept, and delivered');
  await two.done();
}

// A browser that refuses all storage: the SDK has the report in this page's memory only, so the page
// does not promise it. The next page proves that nothing was kept.
async function blocked(browser, base, hub) {
  const { page, done } = await open(browser, base, hub);
  await page.addInitScript(() => { for (const area of ['indexedDB', 'localStorage', 'sessionStorage']) Object.defineProperty(window, area, { get() { throw new DOMException('The operation is insecure.', 'SecurityError'); } }); });
  const back = async () => { await page.goto('about:blank'); await page.goto(base + '/' + await hub.enter(GAME)); await kind(page, 'account'); };
  await back();
  hub.fail('session.event', 'offline');
  await startRun(page);
  await clearStage(page);
  await hears(page, NO_ANSWER);
  await shot(page, 'anchor-no-answer');
  await back();
  await startRun(page);
  await hub.enter('sproto-arcade'); // the session ends in the middle of the run
  await clearStage(page);
  await hears(page, SIGN_IN);
  await back();
  await page.waitForTimeout(500);
  assert.equal(anchors(hub), 0, 'nothing was kept, so nothing may be promised');
  step('a browser without storage: no promise that the Relic is saved');
  await done();
}

async function alone(browser, base, hub) {
  const { page, done } = await open(browser, base, hub);
  await until(page, () => window.SprotoApp && window.SprotoApp.screen === 'title' && window.CoopHub.session && window.CoopHub.session.canSignIn());
  await startRun(page);
  await clearStage(page);
  await hears(page, SIGN_IN);
  await shot(page, 'anchor-alone');
  assert.equal(hub.calls('session.event').length, 0);
  await page.goto('about:blank');
  await page.goto(base + '/' + await hub.enter(GAME));
  await kind(page, 'account');
  await page.waitForTimeout(500);
  assert.equal(anchors(hub), 0, 'an old clear does not give it');
  step('opened on its own: SIGN IN is named, nothing is sent or kept');
  await done();
}

// The hub's server runs the match and gives the Relic. The page is shown a cleared stage 1.
async function server(browser, base, hub) {
  const { page, done } = await open(browser, base, hub, await hub.enter(GAME));
  await kind(page, 'account');
  await startRun(page);
  await until(page, () => window.SprotoApp.sim && window.SprotoApp.sim.t > 30);
  await app(page, () => {
    const a = window.SprotoApp, snap = window.Sim.snapshot(a.sim), seats = a.slots.map(s => ({ ...s, owner: 'me' }));
    Object.assign(snap, { mode: 'clear', si: 0 });
    window.__heard.length = 0;
    const view = { snapshot: snap, prevSnapshot: snap, snapAt: performance.now(), snapGap: 100, slots: seats, status: 'playing', linked: true };
    a.authority = new Proxy({}, { get: (t, k) => (k === 'view' ? () => view : k === 'accountId' ? () => 'me' : () => undefined) });
    a.role = 'banked';
  });
  hub.player().give(ANCHOR);
  await hears(page, EARNED);
  assert.equal((await heard(page)).filter(s => EARNED.test(s)).length, 1);
  assert.equal(hub.calls('session.event').length, 0, 'the page sends nothing');
  assert.ok(hub.calls('inventory.get').length <= 2, 'asked once for one clear, not on every frame');
  step('a server match: the page reads what the server gave, and sends nothing');
  await done();
}

async function main() {
  if (!hubMock.ok('browser anchor')) return;
  const want = process.argv.slice(2), parts = { earned, waits, blocked, alone, server };
  const site = await startServer(), browser = await launch();
  try {
    for (const [name, part] of Object.entries(parts)) {
      if (want.length && !want.includes(name)) continue;
      await part(browser, site.url, hubMock.load().HubSDKMock.createMockHub({ player: { name: 'kenji' } }));
    }
  } finally {
    await browser.close();
    site.stop();
  }
  console.log('browser anchor ok');
}
main().then(() => process.exit(0), err => { console.error(err); process.exit(1); });
