// On-screen battle controls on a phone-size page with real multi-touch: every button reaches the
// sim, several fingers at once, sliding, everything lets go when it must, layout at four sizes.
// SHOTS=<folder> also saves screenshots there.
'use strict';

const assert = require('assert');
const fs = require('fs');
const path = require('path');
const { startServer, launch, openPhone, frames, startRun } = require('./fixtures/phone-browser.cjs');

const SHOTS = process.env.SHOTS || '';
const shot = async (page, name) => { if (SHOTS) { fs.mkdirSync(SHOTS, { recursive: true }); await page.screenshot({ path: path.join(SHOTS, name + '.png') }); } };
const SIZES = [['se-landscape', 667, 375], ['landscape', 844, 390], ['small-landscape', 568, 320], ['portrait', 390, 844]];

// Runs in the page: no enemies, nobody hurt, and a record of what P1 was told and did on each tick.
function calm() {
  const step = window.Sim.step, log = window.__log = [];
  window.__me = 0;
  window.Sim.step = state => {
    if (!window.__fight) { state.enemies.length = 0; for (const p of state.players) { p.hp = window.Sim.maxHp(p); p.hs = 0; } }
    const out = step(state), me = state.players[window.__me];
    log.push({ st: me.st, face: me.face, launch: !!me.launch, powers: me.powers.length, in: 'lrudajsp'.split('').filter(k => me.in[k]).join('') });
    return out;
  };
}
const rects = page => page.evaluate(() => {
  const box = document.getElementById('touch'), rect = el => { const r = el.getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width, h: r.height }; };
  const out = { on: !!box && !box.hidden, buttons: {}, canvas: rect(document.getElementById('game')), w: innerWidth, h: innerHeight };
  if (box) for (const b of box.querySelectorAll('button')) if (!b.hidden) out.buttons[b.className.split(' ')[0].slice(3)] = Object.assign(rect(b), { text: b.textContent, name: b.getAttribute('aria-label') });
  const s = box && getComputedStyle(box.querySelector('.tc-safe'));
  out.safe = s && { t: parseFloat(s.paddingTop), r: parseFloat(s.paddingRight), b: parseFloat(s.paddingBottom), l: parseFloat(s.paddingLeft) };
  return out;
});
const mid = r => [r.x + r.w / 2, r.y + r.h / 2];
const cross = (p, q) => p.x < q.x + q.w - 0.5 && q.x < p.x + p.w - 0.5 && p.y < q.y + q.h - 0.5 && q.y < p.y + p.h - 0.5;
const mark = page => page.evaluate(() => window.__log.length);
// Waits until some tick after `from` matches; the message names what was seen instead.
async function seen(page, from, test, label) {
  const ok = await page.waitForFunction(([n, src]) => window.__log.slice(n).some(new Function('r', 'return ' + src)), [from, test], { timeout: 15000 }).then(() => true, () => false);
  if (!ok) assert.fail(label + ': never saw ' + test + ' in ' + await page.evaluate(n => JSON.stringify([...new Set(window.__log.slice(n).map(r => r.st + ':' + r.in))]), from));
}
const never = async (page, from, test, label) => assert.ok(!await page.evaluate(([n, src]) => window.__log.slice(n).some(new Function('r', 'return ' + src)), [from, test]), label);
const settle = page => page.waitForFunction(() => { const r = window.__log[window.__log.length - 1]; return r && r.in === '' && r.st === 'idle'; }, null, { timeout: 15000 });

async function controls(browser, url) {
  const { page, context, errors, fingers } = await openPhone(browser, url, { width: 844, height: 390 });
  await startRun(page);
  await page.evaluate(calm);
  await page.waitForFunction(() => { const b = document.getElementById('touch'); return b && !b.hidden; }, null, { timeout: 15000 });
  let r = await rects(page), n;
  const at = name => mid(r.buttons[name]), stick = [130, 260];
  await settle(page);

  // Three fingers: stick, ATTACK and JUMP together.
  n = await mark(page);
  await fingers.down(1, ...stick); await fingers.move(1, stick[0] + 40, stick[1]);
  await fingers.down(2, ...at('attack')); await fingers.down(3, ...at('jump'));
  await seen(page, n, 'r.in === "raj"', 'stick, ATTACK and JUMP');
  await shot(page, 'three-fingers');
  await fingers.move(1, stick[0] + 30, stick[1] + 34); await seen(page, n, 'r.in === "rdaj"', 'a diagonal');
  await fingers.up(3); await fingers.up(2); await fingers.up(1); await settle(page);

  // A thumb slides from JUMP over ATTACK to BLOCK.
  n = await mark(page);
  await fingers.down(1, ...at('jump')); await seen(page, n, 'r.in === "j"', 'JUMP');
  await fingers.move(1, ...at('attack')); await seen(page, n, 'r.in === "a"', 'slid to ATTACK');
  await fingers.move(1, ...at('block')); await seen(page, n, 'r.in === "s"', 'slid to BLOCK');
  await fingers.up(1); await settle(page);

  // Taps and holds: BLOCK, DASH (also while the stick points that way), launcher, slam.
  n = await mark(page); await fingers.down(1, ...at('block')); await fingers.up(1); await seen(page, n, 'r.st === "special"', 'a tap of BLOCK spins'); await settle(page);
  n = await mark(page); await fingers.down(1, ...at('block')); await seen(page, n, 'r.st === "block"', 'a hold blocks');
  await page.waitForFunction(k => window.__log.length > k + 30, n); await fingers.up(1); await settle(page); await never(page, n, 'r.st === "special"', 'a hold does not spin');
  n = await mark(page); await fingers.down(1, ...stick); await fingers.move(1, stick[0] - 40, stick[1]); await seen(page, n, 'r.st === "walk" && r.face < 0', 'walks left');
  await page.waitForFunction(k => window.__log.length > k + 30, n);
  await fingers.down(2, ...at('dash')); await seen(page, n, 'r.st === "dash" && r.face < 0', 'DASH with the stick held'); await fingers.up(2);
  n = await mark(page); await seen(page, n, 'r.st === "walk"', 'and it walks on'); await fingers.up(1); await settle(page);
  n = await mark(page); await fingers.down(1, ...stick); await fingers.move(1, stick[0], stick[1] - 40); await fingers.down(2, ...at('attack'));
  await seen(page, n, 'r.st === "attack" && r.launch', 'Up + ATTACK launches'); await fingers.up(2); await fingers.up(1); await settle(page);
  n = await mark(page); await fingers.down(1, ...stick); await fingers.move(1, stick[0], stick[1] + 40); await fingers.down(2, ...at('jump')); await fingers.up(2);
  await seen(page, n, 'r.st === "jump"', 'JUMP');
  await page.waitForFunction(() => { const p = window.SprotoApp.sim.players[0]; return p.z > 25 || p.st !== 'jump'; }); await fingers.down(2, ...at('attack'));
  await seen(page, n, 'r.st === "slam"', 'Down + ATTACK in the air slams'); await fingers.up(2); await fingers.up(1); await settle(page);

  // ITEM shows up with a saved power-up, uses it, and goes away.
  assert.ok(!r.buttons.item, 'no ITEM without one');
  await page.evaluate(() => { window.SprotoApp.sim.players[0].powers = [1]; }); await frames(page, 2);
  r = await rects(page); assert.ok(/x1/.test(r.buttons.item.text)); await shot(page, 'item');
  n = await mark(page); await fingers.down(1, ...at('item')); await fingers.up(1); await seen(page, n, 'r.powers === 0', 'ITEM'); await frames(page, 2);
  assert.ok(!(await rects(page)).buttons.item, 'used up');
  await settle(page);

  // Everything lets go: a touch the system takes back, blur, a turned phone, the menu.
  const hold = async () => { n = await mark(page); await fingers.down(1, ...stick); await fingers.move(1, stick[0] + 40, stick[1]); await fingers.down(2, ...at('block')); await seen(page, n, 'r.in === "rs"', 'held'); };
  const silent = async label => { await settle(page); n = await mark(page); await fingers.move(1, stick[0] - 40, stick[1]); await fingers.move(2, ...at('attack')); await page.waitForFunction(k => window.__log.length > k + 6, n); await never(page, n, 'r.in !== ""', label + ': the same fingers stay silent'); await fingers.up(1); await fingers.up(2); };
  await hold(); await fingers.cancel(); await settle(page);
  await hold(); await page.evaluate(() => window.dispatchEvent(new Event('blur'))); await silent('blur');
  await hold(); await page.setViewportSize({ width: 390, height: 844 }); await silent('turned'); await frames(page, 3);
  r = await rects(page); assert.ok(r.buttons.attack.x + r.buttons.attack.w <= 390 && r.buttons.attack.y > r.canvas.y + r.canvas.h, 'the controls moved under the picture');
  await page.setViewportSize({ width: 844, height: 390 }); await frames(page, 3); r = await rects(page);
  await hold(); await fingers.down(3, ...at('menu')); await fingers.up(3);
  await page.waitForFunction(() => window.SprotoApp.pauseMenu && document.getElementById('touch').hidden, null, { timeout: 15000 });
  await fingers.move(1, stick[0] - 40, stick[1]); // still down while the menu closes
  await page.evaluate(() => { const b = Array.from(document.querySelectorAll('#pier-actions button')).find(x => /RESUME/i.test(x.textContent)); b.click(); });
  await page.waitForFunction(() => !window.SprotoApp.pauseMenu && !document.getElementById('touch').hidden, null, { timeout: 15000 });
  await silent('menu closed');
  n = await mark(page); await fingers.down(1, ...at('jump')); await seen(page, n, 'r.st === "jump"', 'and the next press counts'); await fingers.up(1); await settle(page);

  // Without a seat ATTACK says JOIN and takes one, and that press does not also swing.
  await page.evaluate(() => { const a = window.SprotoApp; Object.assign(a.slots[0], { ctrl: 'cpu', dev: '', owner: 0 }); window.Sim.seatOut(a.sim, 0); }); await frames(page, 3);
  r = await rects(page); assert.deepStrictEqual(Object.keys(r.buttons).sort(), ['attack', 'menu']); assert.strictEqual(r.buttons.attack.text, 'JOIN'); await shot(page, 'join');
  await fingers.down(1, ...at('attack')); await page.waitForFunction(() => window.SprotoApp.slots.some(s => s.dev === 'k1'), null, { timeout: 15000 });
  await page.evaluate(() => { window.__me = window.SprotoApp.slots.findIndex(s => s.dev === 'k1'); }); n = await mark(page); await frames(page, 4);
  await never(page, n, 'r.in !== ""', 'the join press does not swing'); await fingers.up(1);
  assert.deepStrictEqual(errors, []);
  await context.close();
}

// Every size: big enough, inside the page and its safe area, no overlap, HUD and boss bar free.
async function sizes(browser, url) {
  const { page, context, errors } = await openPhone(browser, url, { width: 844, height: 390 });
  await page.evaluate(() => { for (const s of window.SprotoApp.slots) s.classId = 'mage'; });
  await startRun(page);
  await page.evaluate(() => {
    const sim = window.SprotoApp.sim;
    sim.players.forEach((p, i) => { window.Sim.setClass(p, ['mage', 'fighter', 'healer', 'ranged'][i]); p.powers = i ? [] : [0, 1, 2]; p.hp = [60, 24, 40, 90][i]; });
    sim.players[0].abilityCd = 200;
    const step = window.Sim.step; window.Sim.step = s => { step(s); s.players[0].abilityCd = Math.max(s.players[0].abilityCd, 130); s.players[0].powers = [0, 1, 2]; };
  });
  const cdp = await context.newCDPSession(page);
  for (const [name, w, h] of SIZES) for (const notch of [false, true]) {
    const tall = h > w, insets = notch ? (tall ? { top: 47, bottom: 34 } : { left: 47, right: 47, bottom: 21 }) : {};
    const safe = await cdp.send('Emulation.setSafeAreaInsetsOverride', { insets }).then(() => true, () => false);
    if (notch && !safe) continue;
    await page.setViewportSize({ width: w, height: h });
    await page.waitForFunction(([a, b]) => innerWidth === a && innerHeight === b, [w, h]);
    await page.evaluate(() => window.dispatchEvent(new Event('resize'))); await frames(page, 32);
    const r = await rects(page), k = r.canvas.w / 640, names = Object.keys(r.buttons), label = name + (notch ? ' notch' : '');
    await shot(page, 'size-' + label.replace(' ', '-'));
    assert.deepStrictEqual(names.sort(), ['attack', 'block', 'dash', 'item', 'jump', 'menu', 'power'], label);
    if (notch) assert.strictEqual(r.safe.b, insets.bottom, 'the safe area reached the page');
    const bar = { x: r.canvas.x + 120 * k, y: r.canvas.y + 338 * k, w: 400 * k, h: 20 * k }, panels = { x: r.canvas.x, y: r.canvas.y, w: r.canvas.w, h: 40 * k };
    for (const a of names) {
      const q = r.buttons[a];
      assert.ok(q.w >= 52 && q.h >= 52 && q.name, label + ' ' + a);
      assert.ok(q.x >= r.safe.l && q.y >= r.safe.t && q.x + q.w <= w - r.safe.r && q.y + q.h <= h - r.safe.b, label + ' ' + a + ' is inside');
      assert.ok(!cross(q, bar) && !cross(q, panels), label + ' ' + a + ' hides no bar');
      for (const b of names) if (a < b) assert.ok(!cross(q, r.buttons[b]), label + ' ' + a + ' / ' + b);
      if (tall) assert.ok(q.y >= r.canvas.y + r.canvas.h, label + ' ' + a + ' is under the picture');
    }
  }
  // Left-handed and large.
  await cdp.send('Emulation.setSafeAreaInsetsOverride', { insets: {} }).catch(() => {});
  await page.setViewportSize({ width: 844, height: 390 });
  await page.evaluate(() => { window.TouchControls.choose('TOUCH SIDES: NORMAL', 1); window.TouchControls.choose('TOUCH BUTTONS: MEDIUM', 1); }); await frames(page, 3);
  const r = await rects(page); assert.ok(r.buttons.attack.x < 100 && r.buttons.attack.w > 80); await shot(page, 'swapped-large');
  // The boss, a banner and the end of the run, for the eye.
  if (SHOTS) {
    await page.evaluate(() => { window.TouchControls.choose('TOUCH SIDES: SWAPPED', 1); window.TouchControls.choose('TOUCH BUTTONS: LARGE', -1); });
    const boss = () => page.evaluate(() => { const s = window.SprotoApp.sim; s.enemies.length = 0; s.players[1].st = 'down'; s.players[1].downT = 500; s.banner = { text: 'GATEBREAKER', sub: 'piloted by bigswole · SUMMONER', t: 150, boss: true }; s.boss = s.boss || null; });
    await boss(); await frames(page, 2); await shot(page, 'banner');
    await page.evaluate(() => { const s = window.SprotoApp.sim; s.banner = { text: 'GO!', arrow: true, t: 9999 }; s.t = Math.ceil(s.t / 24) * 24 + 12; window.SprotoApp.paused = true; }); await frames(page, 3); await shot(page, 'go');
    await page.evaluate(() => { window.SprotoApp.paused = false; const s = window.SprotoApp.sim; s.mode = 'gameover'; s.banner = { text: 'GAME OVER', sub: 'No human is left · press START', t: 99999 }; }); await frames(page, 40); await shot(page, 'summary');
    await page.setViewportSize({ width: 390, height: 844 }); await frames(page, 40); await shot(page, 'summary-portrait');
  }
  assert.deepStrictEqual(errors, []);
  await context.close();
}

(async () => {
  const server = await startServer(), browser = await launch(), only = process.argv[2];
  try {
    if (!only || only === 'controls') { await controls(browser, server.url); console.log('touch controls ok'); }
    if (!only || only === 'sizes') { await sizes(browser, server.url); console.log('touch sizes ok'); }
  } finally { await browser.close().catch(() => {}); server.stop(); }
})().catch(err => { console.error(err); process.exit(1); });
