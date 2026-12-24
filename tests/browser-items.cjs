// The ITEMS screen and the looks in a real browser on the mock hub: by keyboard, by touch on a phone,
// and proof that a look changes the picture only.
// Usage: node tests/browser-items.cjs [part ...]   (parts: keys late same older phone; default all)
// SHOTS_DIR=<folder> saves pictures there.
'use strict';
const assert = require('assert/strict');
const path = require('path');
const { startServer, launch, openPhone, PHONES, frames, startRun } = require('./fixtures/phone-browser.cjs');
const hubMock = require('./fixtures/hub-browser.cjs');

const GAME = 'sproto-coop-battle', NAMES = ['Kennel Pup', 'The Gavel', 'Warlock Robe'];
const SHOTS = process.env.SHOTS_DIR || '';
const shot = async (page, name) => { if (SHOTS) await page.screenshot({ path: path.join(SHOTS, name + '.png') }); };
const step = text => console.log('  ' + text);
const until = (page, fn, arg, ms = 30000) => page.waitForFunction(fn, arg, { timeout: ms, polling: 50 });
const app = (page, fn, arg) => page.evaluate(fn, arg);
const key = async (page, code) => { await page.keyboard.down(code); await frames(page, 2); await page.keyboard.up(code); await frames(page, 2); };
const button = (page, text) => until(page, t => Array.from(document.querySelectorAll('#pier-actions button')).some(b => b.textContent === t), text);
const signedIn = page => until(page, () => window.SprotoApp && window.SprotoApp.screen === 'title' && ['account', 'guest'].includes(window.SprotoApp.hub.kind));
const worn = page => app(page, () => { const l = window.CoopItems && window.CoopItems.look(0); return l ? ['weapon', 'robe', 'pet'].filter(k => l[k]).join() : ''; });
async function openItems(page) {
  await app(page, () => { const a = window.SprotoApp, i = a.menuItems().indexOf('ITEMS'); if (i < 0) throw new Error('no ITEMS in ' + a.menuItems()); if (a.pauseMenu) a.pauseMenu.sel = i; else a.menu = i; });
  await key(page, 'Enter');
  await until(page, () => !!window.SprotoApp.items);
}
async function open(browser, base, hub, query = '') {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } }), page = await ctx.newPage(), errors = [];
  page.on('pageerror', err => errors.push(err.message));
  await hubMock.onMock(page, hub);
  await page.goto(base + '/' + query);
  return { page, done: async () => { assert.deepEqual(errors, []); await ctx.close(); } };
}

async function keys(browser, base, hub) {
  const { page, done } = await open(browser, base, hub, await hub.enter(GAME));
  await signedIn(page);
  assert.equal(await app(page, () => typeof window.CoopItems), 'undefined', 'nothing worn: nothing loaded');
  await openItems(page);
  await button(page, 'Kennel Pup: put on');
  await app(page, () => { const a = window.SprotoApp; a.menu = a.menuItems().findIndex(item => item.startsWith('FULL SCREEN')); if (a.menu < 0) throw new Error('no FULL SCREEN'); }); // the menu below keeps out of it
  await key(page, 'Enter'); await button(page, 'Kennel Pup: take off');
  await key(page, 'ArrowRight'); await key(page, 'Enter'); await button(page, 'The Gavel: take off');
  await key(page, 'ArrowLeft'); await key(page, 'ArrowDown'); await key(page, 'Enter'); await button(page, 'Warlock Robe: take off');
  assert.equal(await worn(page), 'weapon,robe,pet');
  await shot(page, 'items');
  await key(page, 'Escape');
  assert.deepEqual(await app(page, () => [window.SprotoApp.items, window.SprotoApp.screen]), [null, 'title']);
  // A new page wears them without ITEMS being opened, and the title shows as text.
  hub.player().give('fighter_duelist_title');
  await hub.plaza(hub.player().id).rpc('loadout.equip', { v: 1, target: 'hub', slot: 'title', itemId: 'fighter_duelist_title', seq: hub.now() });
  await page.goto('about:blank');
  await page.goto(base + '/' + await hub.enter(GAME));
  await signedIn(page);
  await until(page, () => window.CoopItems && window.CoopItems.title() === 'Duelist');
  assert.equal(await worn(page), 'weapon,robe,pet');
  await shot(page, 'title-worn');
  // In a run: from the pause menu and back into it, and the fight waits.
  await startRun(page);
  await until(page, () => window.SprotoApp.sim && window.SprotoApp.sim.t > 60);
  await shot(page, 'run-worn');
  await key(page, 'Escape');
  await until(page, () => !!window.SprotoApp.pauseMenu);
  await openItems(page);
  await button(page, 'Kennel Pup: take off');
  const t = await app(page, () => window.SprotoApp.sim.t);
  await key(page, 'Enter'); await button(page, 'Kennel Pup: put on');
  await key(page, 'Escape');
  assert.ok(await app(page, () => !window.SprotoApp.items && !!window.SprotoApp.pauseMenu), 'back in the pause menu');
  assert.equal(await app(page, () => window.SprotoApp.sim.t), t, 'the run stood still');
  assert.equal(await worn(page), 'weapon,robe');
  step('ITEMS by keyboard, worn after a new visit, and from the pause menu');
  await done();
}

// Its script comes late: whoever went back into the fight meanwhile is left alone there. And only the
// player who opened ITEMS drives it, because the others may still be fighting.
async function late(browser, base, hub) {
  const { page, done } = await open(browser, base, hub);
  await page.addInitScript(() => {
    const pad = { id: 'Test pad (STANDARD GAMEPAD)', index: 0, connected: true, mapping: 'standard', axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })) };
    window.__press = (i, on) => { pad.buttons[i] = { pressed: on, value: on ? 1 : 0 }; };
    navigator.getGamepads = () => [pad, null, null, null];
  });
  let send;
  const sent = new Promise(done => { send = done; });
  await page.route('**/js/items-panel.js*', async route => { await sent; await route.continue(); });
  await page.goto('about:blank');
  await page.goto(base + '/' + await hub.enter(GAME));
  await signedIn(page);
  await startRun(page);
  await until(page, () => window.SprotoApp.sim && window.SprotoApp.sim.t > 30);
  await key(page, 'Escape');
  await until(page, () => !!window.SprotoApp.pauseMenu);
  await app(page, () => { const a = window.SprotoApp; a.pauseMenu.sel = a.menuItems().indexOf('ITEMS'); });
  await key(page, 'Enter');
  await key(page, 'Escape');
  await until(page, () => !window.SprotoApp.pauseMenu);
  send();
  await until(page, () => !!window.CoopItems);
  await frames(page, 5);
  assert.deepEqual(await app(page, () => [window.SprotoApp.items, window.SprotoApp.paused]), [null, false], 'no ITEMS over the fight');

  await key(page, 'Escape');
  await until(page, () => !!window.SprotoApp.pauseMenu);
  await openItems(page);
  await button(page, 'Kennel Pup: put on');
  for (const b of [0, 1]) { // A would put it on, B would close the screen
    await app(page, i => window.__press(i, true), b); await frames(page, 3);
    await app(page, i => window.__press(i, false), b); await frames(page, 3);
  }
  assert.equal(hub.calls('loadout.equip').length, 0, 'the other player\'s buttons do nothing here');
  await button(page, 'Kennel Pup: put on');
  await key(page, 'Enter');
  await button(page, 'Kennel Pup: take off');
  step('ITEMS that load late, and another player\'s buttons');
  await done();
}

// The same run with and without looks, and what is drawn over what.
async function same(browser, base, hub) {
  const me = hub.player();
  const { page, done } = await open(browser, base, hub, await hub.enter(GAME));
  await signedIn(page);
  await openItems(page);
  for (const name of NAMES) { await button(page, name + ': put on'); await page.getByRole('button', { name: name + ': put on', exact: true }).evaluate(b => b.click()); await button(page, name + ': take off'); }
  await key(page, 'Escape');
  await startRun(page);
  await until(page, () => window.RenderFx && window.SprotoApp.sim && window.SprotoApp.sim.t > 30);
  const seen = await app(page, () => {
    const S = window.Sim, canvas = () => { const c = document.createElement('canvas'); c.width = 640; c.height = 360; return c.getContext('2d', { willReadFrequently: true }); };
    const crew = window.SprotoApp.sim.players.map((p, i) => ({ fid: p.fid, weapon: p.weapon, classId: p.classId, ctrl: i ? 'cpu' : 'local', name: p.name }));
    const play = look => {
      const sim = S.create(crew, 7, 0, { cpuParty: true }), g = canvas(), out = [];
      let hash = 7;
      for (let t = 0; t < 1200; t++) {
        if (t % 8 === 0) hash = Math.imul(hash, 48271) >>> 0;
        sim.players[0].in = window.Input.unpack(hash >>> 9 & 255);
        S.step(sim);
        if (t % 6 === 0) { const snap = S.snapshot(sim), before = JSON.stringify(snap); window.Render.drawWorld(g, snap, { local: [0], look }); if (JSON.stringify(snap) !== before) throw new Error('drawing changed the snapshot'); out.push(before); }
      }
      return out.join('\n');
    };
    const look = window.CoopItems.look(0), snap = S.snapshot(window.SprotoApp.sim), result = { plain: play(null), worn: play(look) };
    snap.players.forEach(p => { p.inv = 0; }); // a fighter that blinks is half see-through
    const draw = l => { const g = canvas(); window.Render.drawWorld(g, snap, { local: [0], look: l }); return g.getImageData(0, 0, 640, 360).data; };
    const differ = (a, b) => { let n = 0; for (let i = 0; i < a.length; i += 4) if (a[i] !== b[i] || a[i + 1] !== b[i + 1] || a[i + 2] !== b[i + 2]) n++; return n; };
    const nothing = { s: 0, weapon: null, robe: null, pet: null };
    result.nothing = differ(draw(null), draw(nothing));
    result.all = differ(draw(null), draw(look));
    // A pup as large as the screen: everybody in the fight is still painted over it.
    const paint = color => ({ ...nothing, pet: g => { g.fillStyle = color; g.fillRect(0, 0, 640, 360); } });
    const pink = draw(paint('#ff00ff')), lime = draw(paint('#00ff00'));
    result.pup = differ(pink, lime);
    result.over = snap.players.filter(p => p.c !== 'none').map(p => {
      let kept = 0;
      for (let dy = -40; dy < -8; dy++) for (let dx = -12; dx < 12; dx++) { const i = Math.round(S.FLOOR_TOP + p.y + dy) * 640 + Math.round(p.x - snap.camX + dx) << 2; if (pink[i] === lime[i] && pink[i + 1] === lime[i + 1]) kept++; }
      return kept;
    });
    // The Gavel ends where the weapon it stands for ends, or closer than that weapon hits.
    const tip = fn => { const g = canvas(); g.translate(300, 180); fn(g); const d = g.getImageData(0, 0, 640, 360).data; let far = -1; for (let i = 3; i < d.length; i += 4) if (d[i] > 60) far = Math.max(far, (i >> 2) % 640 - 300); return far; };
    result.tips = S.WEAPONS.map(w => { const a = look.weapon(w.id, w); return { id: w.id, reach: w.reach, own: tip(g => window.RenderFx.gear(g, { cl: w.classId || 'fighter', st: 'idle', t: 0 }, w.id, { ang: 0, phase: 0 }, [3, 0], 1, w)), gavel: tip(g => g.drawImage(a.c, -a.gx, -a.gy)) }; });
    return result;
  });
  assert.ok(seen.plain && seen.plain.length > 10000, 'the run was played');
  assert.equal(seen.worn, seen.plain, 'the same inputs give the same fight');
  assert.equal(seen.nothing, 0, 'a look with nothing in it is the same picture');
  assert.ok(seen.all > 200, 'the looks are on the picture: ' + seen.all);
  assert.ok(seen.pup > 100000, 'the pup is drawn: ' + seen.pup);
  assert.ok(seen.over.every(n => n > 150), 'the pup is under every fighter: ' + seen.over);
  for (const w of seen.tips) assert.ok(w.gavel <= Math.max(w.own + 1, 29) && w.gavel <= w.reach, JSON.stringify(w));
  assert.ok(me.items.includes('pb_gavel'));
  step('the same fight with and without looks');
  await done();
}

// No session: ITEMS offers SIGN IN. A hub from before the items: no ITEMS at all.
async function older(browser, base, hub) {
  let { page, done } = await open(browser, base, hub);
  await until(page, () => window.SprotoApp && window.SprotoApp.screen === 'title' && window.SprotoApp.menuItems().includes('SIGN IN'));
  await openItems(page);
  await button(page, 'SIGN IN');
  await page.keyboard.press('Enter', { delay: 80 });
  await hubMock.answerSignIn(page, base, hub);
  await signedIn(page);
  await done();
  const old = hubMock.load().HubSDKMock.createMockHub({ features: [], player: { name: 'kenji' } });
  ({ page, done } = await open(browser, base, old, await old.enter(GAME)));
  await signedIn(page);
  assert.ok(!(await app(page, () => window.SprotoApp.menuItems())).includes('ITEMS'));
  step('SIGN IN from ITEMS, and no ITEMS on an older hub');
  await done();
}

async function phone(browser, base, hub) {
  hub.player().give('fighter_duelist_title');
  for (const [name, size] of Object.entries(PHONES)) {
    const { page } = await openPhone(browser, base + '/' + await hub.enter(GAME), size, { before: p => hubMock.onMock(p, hub) });
    const press = async label => { await button(page, label); await page.getByRole('button', { name: label, exact: true }).tap(); };
    await signedIn(page);
    await press('ITEMS');
    for (const item of NAMES) await button(page, item + ': put on');
    await press('Kennel Pup: put on');
    await button(page, 'Kennel Pup: take off');
    await frames(page, 3);
    await shot(page, 'items-' + name);
    for (const box of await page.locator('#pier-actions button').evaluateAll(all => all.map(b => { const r = b.getBoundingClientRect(); return { text: b.textContent, w: r.width, h: r.height, in: r.left >= 0 && r.right <= innerWidth + 0.5 }; }))) assert.ok(box.w >= 40 && box.h >= 40 && box.in, name + ' button ' + JSON.stringify(box));
    await press('Kennel Pup: take off');
    await button(page, 'Kennel Pup: put on');
    await press('DONE');
    await until(page, () => !window.SprotoApp.items);
    step('ITEMS by touch: ' + name);
    await page.context().close();
  }
}

async function main() {
  if (!hubMock.ok('browser items')) return;
  const parts = { keys, late, same, older, phone }, want = process.argv.slice(2);
  const server = await startServer(), browser = await launch();
  try {
    for (const [name, part] of Object.entries(parts)) {
      if (want.length && !want.includes(name)) continue;
      const hub = hubMock.load().HubSDKMock.createMockHub({ player: { name: 'kenji' } }), me = hub.player();
      me.matureOk = true;
      ['pet_kennel_pup', 'duel_warlock_robe', 'pb_gavel'].forEach(id => me.give(id));
      await part(browser, server.url, hub);
    }
  } finally {
    await browser.close();
    server.stop();
  }
  console.log('browser items ok');
}
main().then(() => process.exit(0), err => { console.error(err); process.exit(1); });
