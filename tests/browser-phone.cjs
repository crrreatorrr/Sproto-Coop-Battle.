// Browser check for phones: the canvas fits every phone size without a page scroll and stays out of
// the safe areas, a run survives turning the phone, fingers cannot zoom a run, and the GRAPHICS
// setting changes the canvas and the requested art at once and is kept. The menus before a run fetch
// its first art.
// Usage: node tests/browser-phone.cjs [sizes|graphics|menus|desktop] [screenshot dir]
'use strict';

const assert = require('assert');
const fs = require('fs');
const path = require('path');
const { PHONES, startServer, launch, openPhone, frames, startRun } = require('./fixtures/phone-browser.cjs');

const PARTS = { sizes: checkSizes, graphics: checkGraphics, menus: checkMenus, desktop: checkDesktop };
const only = process.argv.slice(2).filter(arg => PARTS[arg]), dir = process.argv.slice(2).find(arg => !PARTS[arg]);
const out = dir && path.resolve(dir);
const SIZES = [PHONES.landscape, PHONES.small, { width: 568, height: 320 }, PHONES.portrait];
const shot = (page, name) => (out ? page.screenshot({ path: path.join(out, name + '.png') }) : null);

const look = page => page.evaluate(() => {
  const cv = document.getElementById('game'), r = cv.getBoundingClientRect(), el = document.scrollingElement;
  return {
    menu: (({ left, top, width, height }) => [left, top, width, height])(document.getElementById('pier-actions').getBoundingClientRect()),
    x: r.left, y: r.top, right: r.right, bottom: r.bottom, w: r.width, h: r.height, pixels: cv.width,
    inner: { w: innerWidth, h: innerHeight }, page: { w: el.scrollWidth, h: el.scrollHeight, x: scrollX, y: scrollY },
    zoom: visualViewport.scale, classes: document.body.className.split(' '), screen: SprotoApp.screen, t: SprotoApp.view ? SprotoApp.view.t : 0,
  };
});
function inside(at, size, name, edge = {}) {
  const { top = 0, right = 0, bottom = 0, left = 0 } = edge;
  assert.deepStrictEqual(at.inner, { w: size.width, h: size.height }, name + ': the page did not widen');
  assert.ok(at.x >= left - 0.5 && at.y >= top - 0.5 && at.right <= size.width - right + 0.5 && at.bottom <= size.height - bottom + 0.5, name + ' canvas ' + JSON.stringify(at));
  const k = Math.min((size.width - left - right) / 640, (size.height - top - bottom) / 360);
  assert.ok(Math.abs(at.w - 640 * k) <= 1 && Math.abs(at.h - 360 * k) <= 1, name + ' fills the room: ' + at.w + 'x' + at.h);
  // The named menu buttons lie on what the canvas shows. (Upright they are a list below it.)
  if (at.menu[2] && size.width > size.height) at.menu.forEach((n, i) => assert.ok(Math.abs(n - [at.x, at.y, at.w, at.h][i]) < 0.6, name + ' menu ' + at.menu));
  assert.ok(at.page.w <= size.width && at.page.h <= size.height && !at.page.x && !at.page.y, name + ' does not scroll');
}
// Two fingers moving apart over the canvas, and two quick taps on one spot.
async function pinch(fingers, x, y) {
  await fingers.down(1, x - 20, y); await fingers.down(2, x + 20, y);
  for (let d = 30; d <= 130; d += 20) { await fingers.move(1, x - d, y); await fingers.move(2, x + d, y); }
  await fingers.up(1); await fingers.up(2);
}
async function doubleTap(fingers, x, y) {
  for (let i = 0; i < 2; i++) { await fingers.down(1, x, y); await fingers.up(1); }
}
const setLevel = (page, name) => page.evaluate(want => {
  for (let i = 0; i < 4 && !Phone.settingsItems()[0].startsWith('GRAPHICS: ' + want); i++) Phone.choose('GRAPHICS:', 1);
  return Phone.settingsItems()[0];
}, name);

async function checkSizes(browser, url) {
  const { page, context, errors, fingers } = await openPhone(browser, url, SIZES[0]);
  const turn = async size => {
    await page.setViewportSize(size);
    await page.waitForFunction(w => innerWidth === w, size.width);
    await page.waitForTimeout(350); // past the late second fit
    await frames(page, 2);
  };
  for (const size of SIZES) { await turn(size); inside(await look(page), size, 'title ' + size.width); }

  // The menus may be zoomed; this also shows that the fingers below can zoom a page at all.
  await turn(SIZES[0]);
  await pinch(fingers, 420, 200);
  await page.waitForFunction(() => visualViewport.scale > 1.2, null, { timeout: 5000 });
  const zoomed = await look(page);
  assert.ok(Math.abs(zoomed.w - 693) <= 2, 'zooming does not refit the canvas: ' + zoomed.w);
  assert.ok(zoomed.classes.includes('zoomed'));
  const cdp = await context.newCDPSession(page);
  await cdp.send('Emulation.setPageScaleFactor', { pageScaleFactor: 1 });
  await page.waitForFunction(() => visualViewport.scale === 1);

  await startRun(page);
  await page.waitForFunction(() => document.body.classList.contains('live'));
  const before = await look(page);
  for (const size of [SIZES[0], SIZES[3], SIZES[2], SIZES[1], SIZES[0]]) {
    await turn(size);
    const at = await look(page), name = 'run ' + size.width;
    inside(at, size, name);
    assert.strictEqual(at.screen, 'game');
    const upright = size.height > size.width;
    assert.strictEqual(at.classes.includes('portrait'), upright);
    if (upright) {
      assert.ok(at.y < 1, 'upright, the run is at the top: ' + at.y);
      await shot(page, 'run-portrait');
    }
    assert.strictEqual(await page.evaluate(() => !!document.getElementById('turn-hint')), upright, name + ' hint');
  }
  assert.ok((await look(page)).t > before.t, 'the run went on');
  await pinch(fingers, 420, 160);
  await doubleTap(fingers, 420, 160);
  await page.waitForTimeout(400);
  const after = await look(page);
  assert.strictEqual(after.zoom, 1, 'a live run cannot be zoomed');
  assert.deepStrictEqual([after.page.x, after.page.y], [0, 0]);

  // A notch on both sides and a home bar.
  const edge = { top: 0, left: 47, right: 47, bottom: 21 };
  await cdp.send('Emulation.setSafeAreaInsetsOverride', { insets: edge });
  await turn(SIZES[1]); await turn(SIZES[0]);
  inside(await look(page), SIZES[0], 'landscape notch', edge);
  await shot(page, 'run-notch');
  const upright = { top: 47, bottom: 34, left: 0, right: 0 };
  await cdp.send('Emulation.setSafeAreaInsetsOverride', { insets: upright });
  await turn(SIZES[3]);
  inside(await look(page), SIZES[3], 'portrait notch', upright);
  assert.ok(Math.abs((await look(page)).y - 47) < 1, 'right below the notch');
  assert.deepStrictEqual(errors, []);
  await context.close();
}

async function checkGraphics(browser, url) {
  const { page, context, errors } = await openPhone(browser, url, PHONES.landscape);
  const asked = [];
  page.on('request', r => asked.push(new URL(r.url()).pathname));
  const big = () => asked.filter(p => /\/(native-\d+|detail-\d+)\.webp$/.test(p));
  const owners = () => [...new Set(big().map(p => p.split('/').at(-2)))];
  assert.strictEqual(await page.evaluate(() => Phone.settingsItems()[0]), 'GRAPHICS: AUTO (' + (await page.evaluate(() => Phone.quality())).toUpperCase() + ')');

  assert.strictEqual(await setLevel(page, 'LOW'), 'GRAPHICS: LOW');
  await startRun(page);
  const settled = () => page.waitForFunction(() => {
    const L = AssetLoader.shared(), s = L.status();
    return SprotoApp.view && SprotoApp.view.t > 60 && !s.pending && L.openingProgress() === 1;
  }, null, { timeout: 60000 });
  await settled();
  assert.strictEqual((await look(page)).pixels, 640, 'LOW draws one canvas pixel per game pixel');
  assert.deepStrictEqual(big(), [], 'LOW asks for no high-resolution art');
  assert.ok(await page.evaluate(() => SprotoApp.view.players.every(p => p.c === 'none' || !!Render.frameCanvas(p.f, 0, 0))), 'every fighter is drawn');
  await shot(page, 'low');

  // The party: each seat its own Sproto, so files tell whose art was asked for.
  const party = await page.evaluate(() => SprotoApp.view.players.filter(p => p.c !== 'none').map(p => ({ id: MANIFEST.fighters[p.f].id, mine: p.c === 'human' })));
  assert.ok(party.length > 1);
  await setLevel(page, 'MEDIUM');
  await page.waitForFunction(() => document.getElementById('game').width === 1280, null, { timeout: 5000 });
  await page.waitForFunction(() => performance.getEntriesByType('resource').some(r => /(native|detail)-\d+\.webp/.test(r.name)), null, { timeout: 30000 });
  await frames(page, 30);
  await settled();
  const mine = await page.evaluate(() => { const v = SprotoApp.view, s = SprotoApp.slots.findIndex(x => x.dev === 'k1'); return MANIFEST.fighters[v.players.find(p => p.s === s).f].id; });
  assert.deepStrictEqual(owners(), [mine], 'MEDIUM asks for it for this player only');
  await shot(page, 'medium');

  await setLevel(page, 'HIGH');
  await page.waitForFunction(n => new Set(performance.getEntriesByType('resource').map(r => (r.name.match(/fighters\/([^/]+)\/(?:native|detail)-/) || [])[1]).filter(Boolean)).size >= n,
    new Set(party.map(p => p.id)).size, { timeout: 30000 });
  await settled();
  assert.deepStrictEqual(owners().sort(), [...new Set(party.map(p => p.id))].sort(), 'HIGH asks for it for everybody');
  await shot(page, 'high');

  await setLevel(page, 'LOW');
  await page.waitForFunction(() => document.getElementById('game').width === 640, null, { timeout: 5000 });
  await frames(page, 3);
  const left = await page.evaluate(() => { const r = AssetLoader.shared().status().resident; return (r.fighterNative || 0) + (r.fighterDetail || 0); });
  assert.strictEqual(left, 0, 'LOW gives the memory back');
  await page.reload();
  await page.waitForFunction(() => window.SprotoApp && SprotoApp.screen === 'title', null, { timeout: 60000 });
  assert.strictEqual(await page.evaluate(() => Phone.settingsItems()[0]), 'GRAPHICS: LOW', 'the setting survives a reload');
  assert.strictEqual((await look(page)).pixels, 640);
  assert.deepStrictEqual(errors, []);
  await context.close();
}

// main.js tells phone.js the party and the stage while the player is still in the menus, so their art
// is there before the run starts. Nothing here calls Phone.sync.
async function checkMenus(browser, url) {
  const { page, context, errors } = await openPhone(browser, url, PHONES.landscape);
  const press = (label, screen) => page.waitForFunction(([want, to]) => {
    const b = Array.from(document.querySelectorAll('#pier-actions button')).find(x => x.textContent.includes(want));
    if (b && SprotoApp.screen !== to) b.click();
    return SprotoApp.screen === to;
  }, [label, screen], { timeout: 30000 });
  const missing = (stage, screen) => page.evaluate(([i, at]) => {
    if (SprotoApp.screen !== at) throw new Error('on ' + SprotoApp.screen);
    const fighters = SprotoApp.slots.map(s => AssetLoader.atlasPath(MANIFEST.fighters[s.fid]));
    return [...fighters, ...AssetLoader.openingPaths(MANIFEST, i)].filter(src => !AssetLoader.shared().loaded(src));
  }, [stage, screen]);
  const arrived = async (stage, screen, name) => {
    const until = Date.now() + 20000;
    let left = await missing(stage, screen);
    while (left.length && Date.now() < until) { await page.waitForTimeout(200); left = await missing(stage, screen); }
    assert.deepStrictEqual(left, [], name);
  };
  assert.ok((await missing(0, 'title')).length >= 4, 'the title does without that art');
  await press('LOCAL PLAY', 'lobby');
  await arrived(0, 'lobby', 'the crew board fetches the party and the first stage');
  await press('CHOOSE STAGE', 'stages');
  await page.keyboard.press('ArrowRight');
  await page.waitForFunction(() => SprotoApp.stageSel === 1, null, { timeout: 5000 });
  await arrived(1, 'stages', 'the stage list fetches the chosen stage');
  assert.deepStrictEqual(errors, []);
  await context.close();
}

// A desktop at the default setting: the window as before, no phone layout, and the art of the first
// stage and the next scenery asked for at once, in the order the loader always had.
async function checkDesktop(browser, url) {
  const context = await browser.newContext({ viewport: { width: 1280, height: 720 } }), page = await context.newPage();
  const asked = [], errors = [];
  page.on('request', r => asked.push(new URL(r.url()).pathname.slice(1)));
  page.on('pageerror', err => errors.push(err.message));
  await page.goto(url);
  await page.waitForFunction(() => window.SprotoApp && SprotoApp.screen === 'title', null, { timeout: 60000 });
  await startRun(page);
  await page.waitForFunction(() => document.body.classList.contains('live') && AssetLoader.shared().status().pending === 0, null, { timeout: 60000 });
  const at = await look(page);
  assert.deepStrictEqual([at.x, at.y, at.w, at.h, at.pixels], [0, 0, 1280, 720, 1280]);
  assert.ok(!at.classes.includes('phone') && !at.classes.includes('zoomed'), at.classes.join(' '));
  assert.deepStrictEqual(await page.evaluate(() => [Phone.handheld, Phone.quality(), Phone.settingsItems()[0], getComputedStyle(document.body).position, getComputedStyle(document.body).padding]),
    [false, 'high', 'GRAPHICS: AUTO (HIGH)', 'static', '0px']);
  const [stage, next] = await page.evaluate(() => {
    const g = AssetLoader.groups(MANIFEST), of = i => AssetLoader.openingPaths(MANIFEST, i);
    return [[...g.scenery(0), ...g.boss(0), ...of(0).slice(2)], of(1)];
  });
  const once = asked.filter((src, i) => asked.indexOf(src) === i);
  assert.deepStrictEqual(once.filter(src => stage.includes(src)), stage, 'the stage art keeps its order');
  assert.deepStrictEqual(once.filter(src => next.includes(src)), next, 'the next stage comes at once, not after a while');
  assert.deepStrictEqual(errors, []);
  await context.close();
}

(async () => {
  if (out) fs.mkdirSync(out, { recursive: true });
  const server = await startServer(), browser = await launch();
  try {
    const runs = await Promise.allSettled((only.length ? only : Object.keys(PARTS)).map(name => PARTS[name](browser, server.url)));
    const failed = runs.filter(run => run.reason).map(run => run.reason);
    if (failed.length) { failed.slice(1).forEach(err => console.error(err)); throw failed[0]; }
    console.log('phone browser ok');
  } finally { await browser.close(); server.stop(); }
})().catch(err => { console.error(err); process.exit(1); });
