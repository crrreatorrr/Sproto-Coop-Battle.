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

const stick = [130, 260];
async function quietRun(browser, url) {
  const phone = await openPhone(browser, url, { width: 844, height: 390 });
  await startRun(phone.page);
  await phone.page.evaluate(calm);
  await phone.page.waitForFunction(() => { const b = document.getElementById('touch'); return b && !b.hidden; }, null, { timeout: 15000 });
  await settle(phone.page);
  return phone;
}
// Runs a part's steps one after another. A failed step lets go of every finger and the rest still
// run, so one run names everything that is wrong.
async function runSteps(phone, steps) {
  const failed = [];
  for (const [name, fn] of Object.entries(steps)) {
    try { await fn(); } catch (err) {
      failed.push(name + ': ' + String(err.message).split('\n')[0]);
      await phone.fingers.cancel().catch(() => {}); // it fails when no finger is down
      await settle(phone.page).catch(() => {});
    }
  }
  assert.deepStrictEqual(failed.concat(phone.errors), []);
  await phone.context.close();
}
async function moves(browser, url) {
  const phone = await quietRun(browser, url), { page, fingers } = phone;
  let r = await rects(page), n;
  const at = name => mid(r.buttons[name]), ticks = k => page.waitForFunction(m => window.__log.length > m, n + k);
  const push = async (id, x, y) => { await fingers.down(id, ...stick); await fingers.move(id, stick[0] + x, stick[1] + y); };
  await runSteps(phone, {
    'three fingers': async () => {
      n = await mark(page); await push(1, 40, 0); await fingers.down(2, ...at('attack')); await fingers.down(3, ...at('jump'));
      await seen(page, n, 'r.in === "raj"', 'stick, ATTACK and JUMP'); await shot(page, 'three-fingers');
      await fingers.move(1, stick[0] + 30, stick[1] + 34); await seen(page, n, 'r.in === "rdaj"', 'a diagonal');
      n = await mark(page); await fingers.up(3); await fingers.up(2); await seen(page, n, 'r.in === "rd"', 'the stick stays when the others lift');
      await fingers.up(1); await settle(page);
    },
    'a thumb slides from JUMP over ATTACK to BLOCK': async () => {
      n = await mark(page); await fingers.down(1, ...at('jump')); await seen(page, n, 'r.in === "j"', 'JUMP');
      await fingers.move(1, ...at('attack')); await seen(page, n, 'r.in === "a"', 'slid to ATTACK');
      await fingers.move(1, ...at('block')); await seen(page, n, 'r.in === "s"', 'slid to BLOCK');
      await fingers.up(1); await settle(page);
    },
    'BLOCK tapped and held': async () => {
      n = await mark(page); await fingers.down(1, ...at('block')); await fingers.up(1); await seen(page, n, 'r.st === "special"', 'a tap spins'); await settle(page);
      n = await mark(page); await fingers.down(1, ...at('block')); await seen(page, n, 'r.st === "block"', 'a hold blocks');
      await ticks(30); await fingers.up(1); await settle(page); await never(page, n, 'r.st === "special"', 'a hold does not spin');
    },
    'DASH while the stick is held': async () => {
      n = await mark(page); await push(1, -40, 0); await seen(page, n, 'r.st === "walk" && r.face < 0', 'walks left'); await ticks(30);
      await fingers.down(2, ...at('dash')); await seen(page, n, 'r.st === "dash" && r.face < 0', 'dashes left'); await fingers.up(2);
      n = await mark(page); await seen(page, n, 'r.st === "walk"', 'and it walks on'); await fingers.up(1); await settle(page);
    },
    'Up and ATTACK launches': async () => {
      n = await mark(page); await push(1, 0, -40); await fingers.down(2, ...at('attack'));
      await seen(page, n, 'r.st === "attack" && r.launch', 'the launcher'); await fingers.up(2); await fingers.up(1); await settle(page);
    },
    'Down and ATTACK in the air slams': async () => {
      n = await mark(page); await push(1, 0, 40); await fingers.down(2, ...at('jump')); await fingers.up(2); await seen(page, n, 'r.st === "jump"', 'JUMP');
      await page.waitForFunction(() => { const p = window.SprotoApp.sim.players[0]; return p.z > 25 || p.st !== 'jump'; }); await fingers.down(2, ...at('attack'));
      await seen(page, n, 'r.st === "slam"', 'the slam'); await fingers.up(2); await fingers.up(1); await settle(page);
    },
    // ITEM shows up with a saved power-up, uses it, and goes away.
    'ITEM': async () => {
      assert.ok(!r.buttons.item, 'no ITEM without one');
      await page.evaluate(() => { window.SprotoApp.sim.players[0].powers = [1]; }); await frames(page, 2);
      r = await rects(page); assert.ok(/x1/.test(r.buttons.item.text)); await shot(page, 'item');
      n = await mark(page); await fingers.down(1, ...at('item')); await fingers.up(1); await seen(page, n, 'r.powers === 0', 'ITEM'); await frames(page, 2);
      assert.ok(!(await rects(page)).buttons.item, 'used up'); await settle(page);
    },
  });
}
async function letsGo(browser, url) {
  const phone = await quietRun(browser, url), { page, fingers } = phone;
  let r = await rects(page), n;
  const at = name => mid(r.buttons[name]);
  const hold = async () => { n = await mark(page); await fingers.down(1, ...stick); await fingers.move(1, stick[0] + 40, stick[1]); await fingers.down(2, ...at('block')); await seen(page, n, 'r.in === "rs"', 'held'); };
  const silent = async () => { await settle(page); n = await mark(page); await fingers.move(1, stick[0] - 40, stick[1]); await fingers.move(2, ...at('attack')); await page.waitForFunction(k => window.__log.length > k + 6, n); await never(page, n, 'r.in !== ""', 'the same fingers stay silent'); await fingers.up(1); await fingers.up(2); };
  const wide = async () => { await page.setViewportSize({ width: 844, height: 390 }); await frames(page, 3); r = await rects(page); };
  await runSteps(phone, {
    'a touch the system takes back': async () => { await hold(); await fingers.cancel(); await settle(page); },
    'blur': async () => { await hold(); await page.evaluate(() => window.dispatchEvent(new Event('blur'))); await silent(); },
    'a turned phone': async () => {
      // Chromium itself forgets the fingers when the emulated size changes, so none is moved here.
      await hold(); await page.setViewportSize({ width: 390, height: 844 }); await settle(page); await fingers.cancel().catch(() => {}); await frames(page, 3); r = await rects(page);
      try { assert.ok(r.buttons.attack.x + r.buttons.attack.w <= 390 && r.buttons.attack.y > r.canvas.y + r.canvas.h, 'the controls moved under the picture'); } finally { await wide(); }
    },
    'the menu': async () => {
      await wide(); await hold(); await fingers.down(3, ...at('menu')); await fingers.up(3);
      await page.waitForFunction(() => window.SprotoApp.pauseMenu && document.getElementById('touch').hidden, null, { timeout: 15000 });
      await fingers.move(1, stick[0] - 40, stick[1]); // still down while the menu closes
      await page.evaluate(() => { const b = Array.from(document.querySelectorAll('#pier-actions button')).find(x => /RESUME/i.test(x.textContent)); b.click(); });
      await page.waitForFunction(() => !window.SprotoApp.pauseMenu && !document.getElementById('touch').hidden, null, { timeout: 15000 });
      await silent();
      n = await mark(page); await fingers.down(1, ...at('jump')); await seen(page, n, 'r.st === "jump"', 'and the next press counts'); await fingers.up(1); await settle(page);
    },
    // Without a seat ATTACK says JOIN and takes one, and that press does not also swing.
    'JOIN': async () => {
      await page.evaluate(() => { window.SprotoApp.slots[0].dev = 'k2'; }); await frames(page, 3); // a run needs one player, so P1 goes to the arrow keys
      r = await rects(page); assert.deepStrictEqual(Object.keys(r.buttons).sort(), ['attack', 'menu']); assert.strictEqual(r.buttons.attack.text, 'JOIN'); await shot(page, 'join');
      await fingers.down(1, ...at('attack')); await page.waitForFunction(() => window.SprotoApp.slots.some(s => s.dev === 'k1'), null, { timeout: 15000 });
      await page.evaluate(() => { window.__me = window.SprotoApp.slots.findIndex(s => s.dev === 'k1'); }); n = await mark(page); await frames(page, 4);
      await never(page, n, 'r.in !== ""', 'the join press does not swing'); await fingers.up(1);
    },
  });
}

// A page zoomed in the menus can be pinched back during a run; a run cannot zoom it.
async function zoom(browser, url) {
  const phone = await openPhone(browser, url, { width: 844, height: 390 }), { page, context, fingers } = phone;
  const cdp = await context.newCDPSession(page), scale = () => page.evaluate(() => visualViewport.scale);
  const zoomTo = async k => {
    await cdp.send('Emulation.setPageScaleFactor', { pageScaleFactor: k });
    await page.waitForFunction(want => Math.abs(visualViewport.scale - want) < 0.02 && document.body.classList.contains('zoomed'), k, { timeout: 15000 });
  };
  await zoomTo(2);
  await startRun(page); await page.evaluate(calm);
  await page.waitForFunction(() => { const b = document.getElementById('touch'); return b && !b.hidden && document.body.classList.contains('live'); }, null, { timeout: 30000 });
  await settle(page);
  const r = await rects(page); let n;
  // Two fingers on one height, from one distance to another around the middle of what is visible.
  const pinch = async (from, to) => {
    const v = await page.evaluate(() => ({ w: visualViewport.width, h: visualViewport.height })), x = v.w * 0.4, y = v.h * 0.6;
    await fingers.down(1, x - from, y); await fingers.down(2, x + from, y);
    for (let i = 1; i <= 8; i++) { const d = from + (to - from) * i / 8; await fingers.move(1, x - d, y); await fingers.move(2, x + d, y); }
    await fingers.cancel(); await frames(page, 3);
  };
  await runSteps(phone, {
    'pinched back out': async () => {
      assert.ok(await scale() > 1.9, 'the run began zoomed');
      for (let i = 0; i < 4 && await scale() > 1.01; i++) await pinch(120, 15);
      assert.ok(await scale() <= 1.01, 'still at ' + await scale());
      await page.waitForFunction(() => !document.body.classList.contains('zoomed'), null, { timeout: 15000 });
    },
    'and not in again': async () => { await settle(page); await pinch(15, 120); assert.strictEqual(await scale(), 1); await settle(page); },
    'stick and button are play on a zoomed page': async () => {
      await zoomTo(1.1); n = await mark(page);
      const k = await scale(), at = await page.evaluate(() => [visualViewport.offsetLeft, visualViewport.offsetTop]), [x, y] = mid(r.buttons.jump);
      await fingers.down(1, stick[0] - at[0], stick[1] - at[1]); await fingers.move(1, stick[0] + 40 - at[0], stick[1] - at[1]); await fingers.down(2, x - at[0], y - at[1]);
      await seen(page, n, 'r.in === "rj"', 'stick and JUMP');
      for (let i = 1; i <= 6; i++) await fingers.move(1, stick[0] + 40 - at[0], stick[1] - at[1] + i * 10);
      assert.strictEqual(await scale(), k); await fingers.cancel(); await settle(page);
    },
  });
}

// Every size: big enough, inside the page and its safe area, no overlap, HUD and boss bar free.
async function sizes(browser, url) {
  const { page, context, errors } = await openPhone(browser, url, { width: 844, height: 390 });
  await page.evaluate(() => { for (const s of window.SprotoApp.slots) s.classId = 'mage'; });
  await startRun(page);
  // A full screen: the boss, a caster on cooldown with three saved power-ups, a hurt party.
  await page.evaluate(() => {
    const S = window.Sim, sim = window.SprotoApp.sim, step = S.step;
    sim.players.forEach((p, i) => { S.setClass(p, ['mage', 'fighter', 'healer', 'ranged'][i]); });
    for (const w of sim.stage.waves) { w.done = true; w.active = false; }
    sim.camX = sim.stage.len - S.W + 150; sim.lockX = null;
    sim.players.forEach((p, i) => { p.x = sim.camX + 160 + i * 70; });
    S.step = s => {
      const out = step(s), me = s.players[0];
      me.abilityCd = Math.max(me.abilityCd, 130); me.powers = [0, 1, 2];
      s.players.forEach((p, i) => { p.hp = [60, 24, 40, 90][i]; });
      if (s.boss) s.boss.hp = s.boss.maxHp * 0.7;
      return out;
    };
  });
  await page.waitForFunction(() => { const s = window.SprotoApp.sim; return s.boss && s.boss.st !== 'enter' && !s.banner; }, null, { timeout: 60000 });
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
  if (SHOTS) { // for the eye: the boss's entrance and the GO! arrow
    await page.evaluate(() => { window.TouchControls.choose('TOUCH SIDES: SWAPPED', 1); window.TouchControls.choose('TOUCH BUTTONS: LARGE', -1); });
    await page.evaluate(() => { window.SprotoApp.sim.banner = { text: 'GATEBREAKER', sub: 'piloted by bigswole · SUMMONER', t: 9999, boss: true }; }); await frames(page, 3); await shot(page, 'banner');
    await page.evaluate(() => { window.SprotoApp.sim.banner = { text: 'GO!', arrow: true, t: 9999 }; });
    await page.waitForFunction(() => { const s = window.SprotoApp.sim; if (Math.floor(s.t / 12) % 2) { window.SprotoApp.acc = -5000; return true; } return false; }); await frames(page, 2); await shot(page, 'go');
  }
  assert.deepStrictEqual(errors, []);
  await context.close();
}

// node tests/browser-touch.cjs [moves|letgo|zoom|sizes ...]: only those parts, so they can run side by side.
const PARTS = { moves, letgo: letsGo, zoom, sizes };
(async () => {
  const picked = process.argv.slice(2), server = await startServer(), browser = await launch();
  try {
    for (const name of picked.length ? picked : Object.keys(PARTS)) {
      const from = Date.now();
      await PARTS[name](browser, server.url);
      console.log('touch ' + name + ' ok (' + Math.round((Date.now() - from) / 1000) + ' s)');
    }
  } finally { await browser.close().catch(() => {}); server.stop(); }
})().catch(err => { console.error(err); process.exit(1); });
