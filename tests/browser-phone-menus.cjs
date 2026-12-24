// Every menu and the online room by touch alone, with real fingers on the drawn buttons: no key, no
// element.click(). On each screen every target is at least 40x40 CSS pixels, on the page and clear of
// the others, and the words are large enough and inside their button.
// Usage: node tests/browser-phone-menus.cjs [part ...]
// Parts: wide small tiny tall tablet (the menus at 844x390, 667x375, 568x320, 390x844 and 1180x820), rooms (one phone
// hosts, one joins by code) and dialog (the join dialog over an open keyboard). Default all.
// SHOTS_DIR=<folder> saves a picture of every screen there.
'use strict';

const assert = require('assert');
const fs = require('fs');
const path = require('path');
const { startServer, launch, openPhone, frames } = require('./fixtures/phone-browser.cjs');

const SIZES = { wide: [844, 390], small: [667, 375], tiny: [568, 320], tall: [390, 844], tablet: [1180, 820] };
const SHOTS = process.env.SHOTS_DIR || '';
const until = (page, fn, arg, ms = 30000) => page.waitForFunction(fn, arg, { timeout: ms, polling: 50 });

// Runs before the page's scripts. drawn() gives the words of one whole frame in 640x360 units,
// without those a later full-screen picture covers. A share is recorded instead of sent.
function init() {
  let rec = null;
  const proto = CanvasRenderingContext2D.prototype, unit = g => g.canvas.width / 640;
  const covers = (g, x, y, w, h) => { const m = g.getTransform(), k = unit(g); return (m.a * w) / k >= 639 && (m.d * h) / k >= 359 && (m.a * x + m.e) / k <= 1 && (m.d * y + m.f) / k <= 1; };
  const { fillText, fillRect, drawImage } = proto;
  proto.fillText = function (s, x, y) {
    if (rec && this.canvas.id === 'game') {
      const m = this.getTransform(), k = unit(this), w = this.measureText(s).width * m.a / k, size = parseFloat(this.font) * m.a / k, at = (m.a * x + m.e) / k;
      rec.push({ s, size, w, h: size, x: this.textAlign === 'center' ? at - w / 2 : this.textAlign === 'right' ? at - w : at, y: (m.d * y + m.f) / k - size / 2 });
    }
    return fillText.apply(this, arguments);
  };
  proto.fillRect = function (x, y, w, h) { if (rec && this.canvas.id === 'game' && covers(this, x, y, w, h)) rec.length = 0; return fillRect.apply(this, arguments); };
  proto.drawImage = function (im, x, y, w, h) { if (rec && arguments.length === 5 && this.canvas.id === 'game' && covers(this, x, y, w, h)) rec.length = 0; return drawImage.apply(this, arguments); };
  // This callback runs before or after the game's own in every frame, always on the same side of it.
  window.drawn = () => new Promise(done => requestAnimationFrame(() => { rec = []; requestAnimationFrame(() => { const all = rec; rec = null; done(all); }); }));
  window.shares = [];
  navigator.share = data => { window.shares.push({ data, inTap: navigator.userActivation.isActive }); return Promise.resolve(); };
}

const cross = (a, b) => Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x) > 0.5 && Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y) > 0.5;
// The menu buttons with their place on the page, and where the canvas has drawn them.
const targets = page => page.evaluate(() => {
  const cv = document.getElementById('game').getBoundingClientRect(), nav = document.getElementById('pier-actions'), grid = getComputedStyle(nav).display === 'grid';
  const part = (b, name) => parseFloat(b.style.getPropertyValue(name)) / 100;
  return {
    grid, inner: { w: innerWidth, h: innerHeight }, side: nav.scrollWidth - nav.clientWidth, page: document.scrollingElement.scrollHeight,
    bottom: nav.getBoundingClientRect().bottom,
    list: Array.from(nav.querySelectorAll('button')).map(b => {
      const r = b.getBoundingClientRect(), before = getComputedStyle(b, '::before');
      return {
        name: b.textContent, x: r.left, y: r.top, w: r.width, h: r.height, cut: b.scrollWidth - b.clientWidth,
        font: before.content !== 'none' && before.content !== 'normal' ? parseFloat(before.fontSize) : parseFloat(getComputedStyle(b).fontSize),
        drawn: { x: cv.left + part(b, '--x') * cv.width, y: cv.top + part(b, '--y') * cv.height, w: part(b, '--w') * cv.width, h: part(b, '--h') * cv.height },
        unit: { x: part(b, '--x') * 640, y: part(b, '--y') * 360, w: part(b, '--w') * 640, h: part(b, '--h') * 360 },
      };
    }),
  };
});

function phone(open, size) {
  const { page, context, errors, fingers } = open, seen = [], wrong = [];
  const names = () => page.evaluate(() => Array.from(document.querySelectorAll('#pier-actions button')).map(b => b.textContent));
  const match = (want, name) => (want instanceof RegExp ? want.test(name) : want === name);
  const plain = want => (want instanceof RegExp ? { re: want.source, flags: want.flags } : { is: want });
  const press = async (x, y) => { await fingers.down(1, x, y); await fingers.up(1); };
  const self = {
    page, context, errors, fingers, press, names, wrong,
    has: async want => (await names()).some(n => match(want, n)),
    async see(want, gone = false) {
      const ok = await until(page, ([w, off]) => Array.from(document.querySelectorAll('#pier-actions button')).some(b => (w.re ? new RegExp(w.re, w.flags).test(b.textContent) : b.textContent === w.is)) !== off, [plain(want), gone]).then(() => true, () => false);
      if (!ok) assert.fail((gone ? 'still there: ' : 'no button ') + want + ' in: ' + (await names()).join(' | '));
    },
    // One finger on the middle of the button.
    async tap(want) {
      await self.see(want);
      const at = await page.evaluate(w => {
        const b = Array.from(document.querySelectorAll('#pier-actions button')).find(x => (w.re ? new RegExp(w.re, w.flags).test(x.textContent) : x.textContent === w.is));
        if (getComputedStyle(b.parentNode).display === 'grid') b.scrollIntoView({ block: 'center' });
        const r = b.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2;
        return { x, y, top: document.elementFromPoint(x, y) === b };
      }, plain(want));
      assert.ok(at.top, 'something lies over ' + want);
      await press(at.x, at.y);
      await frames(page, 3);
    },
    // One finger on the picture itself, at a point of the 640x360 canvas.
    async picture(x, y) {
      const r = await page.evaluate(() => { const c = document.getElementById('game').getBoundingClientRect(); return { x: c.left, y: c.top, k: c.width / 640 }; });
      await press(r.x + x * r.k, r.y + y * r.k);
      await frames(page, 3);
    },
    shot: async name => { if (SHOTS) await page.screenshot({ path: path.join(SHOTS, size + '-' + name + '.png') }); },
    // A whole screen: its picture, its targets and its words. close() reports what is wrong, so one
    // run shows the problems of every screen.
    async check(name, opts = {}) {
      await frames(page, 2);
      const at = await targets(page), words = await page.evaluate(() => window.drawn()), bad = [];
      await self.shot(name);
      if (!at.list.length) bad.push('no targets');
      for (const [i, t] of at.list.entries()) {
        if (t.w < 40 || t.h < 40) bad.push(`"${t.name}" is ${t.w.toFixed(1)}x${t.h.toFixed(1)} px`);
        if (t.x < -0.5 || t.x + t.w > at.inner.w + 0.5 || (!at.grid && (t.y < -0.5 || t.y + t.h > at.inner.h + 0.5))) bad.push(`"${t.name}" is off the page`);
        for (const o of at.list.slice(i + 1)) if (cross(t, o)) bad.push(`"${t.name}" overlaps "${o.name}"`);
        if (at.grid && (t.font < 12 || t.cut > 0)) bad.push(`"${t.name}" has ${t.font} px letters` + (t.cut > 0 ? ', cut off' : ''));
        if (!at.grid && Math.max(...['x', 'y', 'w', 'h'].map(k => Math.abs(t[k] - t.drawn[k]))) > 1.5) bad.push(`"${t.name}" is not where it is drawn`);
      }
      if (at.grid && (at.side > 0 || at.bottom > at.inner.h + 0.5)) bad.push('the list of buttons leaves the page');
      if (at.page > at.inner.h) bad.push('the page scrolls');
      for (const w of words) {
        if (w.size < 7.9) bad.push(`"${w.s}" is drawn at ${w.size}`);
        if (w.x < -1 || w.x + w.w > 641 || w.y < -1 || w.y + w.h > 361) bad.push(`"${w.s}" leaves the picture`);
        if (!at.grid) for (const t of at.list) if (cross(w, t.unit) && (w.x < t.unit.x + 1 || w.x + w.w > t.unit.x + t.unit.w - 1 || w.y < t.unit.y - 1 || w.y + w.h > t.unit.y + t.unit.h + 1)) bad.push(`"${w.s}" runs over the edge of "${t.name}"`);
        if (/PRESS |\bESC\b|WASD|\bENTER (?!THE)|ATTACK/.test(w.s) && !opts.keys) bad.push(`"${w.s}" names a key`);
      }
      seen.push(name);
      for (const line of new Set(bad)) wrong.push(name + ': ' + line);
    },
    async close() { assert.deepStrictEqual(errors, [], size + ' page errors'); assert.deepStrictEqual(wrong, [], size + ' screens'); await context.close(); return seen.length; },
  };
  return self;
}
const app = (page, fn, arg) => page.evaluate(fn, arg);
const onScreen = (p, name) => until(p.page, n => SprotoApp.screen === n, name);
const quiet = page => page.evaluate(() => { SprotoApp.msgT = 0; });
async function openMenus(browser, url, size, opts) {
  const [width, height] = SIZES[size];
  return phone(await openPhone(browser, url, { width, height }, { init, ...opts }), size);
}

// ---------- title, settings, crew, picker, stages, run, end of a run ----------
async function menus(browser, url, size) {
  const p = await openMenus(browser, url, size), { page } = p;
  await p.check('title');
  for (const name of ['LOCAL PLAY', 'HOST ONLINE', 'JOIN ONLINE', 'HUB QUICK', 'HUB ROOM', 'JOIN HUB', 'SETTINGS', 'RETURN TO BAR']) assert.ok(await p.has(name), 'title offers ' + name);

  await p.tap('SETTINGS');
  await p.see(/^SOUND:/);
  await p.check('settings');
  const value = async row => (await p.names()).find(n => n.startsWith(row + ':'));
  const toRow = async want => { if (!await p.has(want)) await p.tap('More settings'); await p.see(want); };
  const music = await value('MUSIC VOLUME');
  await p.tap('Lower music volume');
  assert.notStrictEqual(await value('MUSIC VOLUME'), music, '- turns the music down');
  await p.tap('Raise music volume');
  assert.strictEqual(await value('MUSIC VOLUME'), music, '+ turns it up again');
  for (const row of ['SOUND', 'GRAPHICS', 'TOUCH BUTTONS', 'TOUCH SIDES']) {
    await toRow(new RegExp('^' + row + ':'));
    const before = await value(row);
    await p.tap(new RegExp('^' + row + ':'));
    assert.notStrictEqual(await value(row), before, row + ' changes');
  }
  await toRow('CONTROLLER SETTINGS');
  await p.tap('CONTROLLER SETTINGS');
  await p.see(/bindings$/);
  await p.check('bindings', { keys: true });
  await p.tap((await p.names()).filter(n => /bindings$/.test(n))[2]);
  await p.check('bindings-pad', { keys: true });
  await p.tap('Back to menu');
  if (await p.has('BACK')) await p.tap('BACK');
  await p.see('LOCAL PLAY');

  // Held upright, the picture answers too: a gate, a crew card and a fighter's card.
  if (size === 'tall') await p.picture(148, 240); else await p.tap('LOCAL PLAY');
  await onScreen(p, 'lobby');
  await p.see('CHOOSE STAGE');
  await until(page, () => window.PartyPicker);
  await quiet(page);
  await p.check('crew');
  await p.tap('Release P1');
  await until(page, () => SprotoApp.slots[0].ctrl === 'cpu');
  await p.see('Claim seat');
  await p.check('crew-no-seat');
  await p.tap('Claim seat');
  await until(page, () => SprotoApp.slots[0].ctrl === 'local' && SprotoApp.slots[0].dev === 'k1');
  await p.see('Claim seat', true); // one player has two thumbs: no second keyboard seat

  // The picker: a page by button, five pages, a page by swipe, a fighter, a class and a weapon.
  if (size === 'tall') await p.picture(83, 150); else await p.tap('Edit loadout P1');
  await p.see('DONE');
  await p.check('picker');
  if (size === 'tall') {
    await p.picture(161, 100);
    await until(page, () => SprotoApp.slots[0].fid === SprotoApp.roster.fid && MANIFEST.fighters[SprotoApp.slots[0].fid].name === 'VAMP');
  }
  const focus = () => app(page, () => SprotoApp.roster.fid), first = await focus();
  await p.tap('NEXT >');
  assert.notStrictEqual(await focus(), first, 'NEXT turns the page');
  await p.tap('Forward 5 pages');
  const seventh = await focus();
  await p.check('picker-page-7');
  const cv = await app(page, () => { const r = document.getElementById('game').getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width, h: r.height }; });
  const y = cv.y + cv.h * 0.5, x = cv.x + cv.w * 0.5;
  await p.fingers.down(1, x, y);
  for (const dx of [20, 60, 100, 130]) await p.fingers.move(1, x - dx, y + 4);
  await p.fingers.up(1);
  await until(page, fid => SprotoApp.roster && SprotoApp.roster.fid !== fid, seventh);
  await p.tap('< PREV');
  assert.strictEqual(await focus(), seventh, 'the swipe went one page on and picked nothing');
  const card = await app(page, () => Array.from(document.querySelectorAll('#pier-actions button')).map(b => b.textContent).filter(n => MANIFEST.fighters.some(f => f.name === n))[4]);
  await p.tap(card);
  await until(page, n => MANIFEST.fighters[SprotoApp.slots[0].fid].name === n, card);
  const gear = () => app(page, () => [SprotoApp.slots[0].classId, SprotoApp.slots[0].weapon]), had = await gear();
  await p.tap('Next class');
  assert.notStrictEqual((await gear())[0], had[0], 'the class changes');
  await p.tap('Previous class');
  assert.strictEqual((await gear())[0], had[0], 'and changes back');
  await p.tap('Next weapon');
  await p.tap('P2 CPU');
  await until(page, () => SprotoApp.roster && SprotoApp.roster.slot === 1);
  await p.tap('DONE');
  await until(page, () => !SprotoApp.roster);
  await p.see('CHOOSE STAGE');

  await quiet(page);
  await p.tap('Open crew radio');
  await p.see('MAIN MENU');
  await p.check('crew-menu');
  await p.tap('BACK');
  await p.see('CHOOSE STAGE');

  await p.tap('CHOOSE STAGE');
  await onScreen(p, 'stages');
  await p.see('START STAGE');
  await p.check('stages');
  await p.tap(/^Stage 13 ·/);
  await p.see('START STAGE', true);
  await p.check('stages-locked');
  await p.tap('Next stage');
  assert.strictEqual(await app(page, () => SprotoApp.stageSel), 0, 'the arrows go around');
  await p.tap('Previous stage');
  assert.strictEqual(await app(page, () => SprotoApp.stageSel), 12);
  await p.tap('FREE PLAY: OFF');
  await p.see('START STAGE');
  await p.tap('BACK TO CREW');
  await onScreen(p, 'lobby');
  await p.tap('CHOOSE STAGE');
  await onScreen(p, 'stages');
  for (const n of [1, 6, 7, 8, 11, 2]) {
    await p.tap(new RegExp('^Stage ' + n + ' ·'));
    assert.strictEqual(await app(page, () => SprotoApp.stageSel), n - 1, 'stop ' + n + ' picks its own stage');
  }

  // The story before the fight. A browser under test skips it, so it is opened by hand.
  await app(page, () => { SprotoApp.brief = Story.briefingFor({ story: true, solo: true, mid: false }); SprotoApp.briefAfter = null; SprotoApp.screen = 'brief'; });
  await p.see(/^next/i);
  await p.check('story-page');
  await p.tap(/^next/i);
  assert.strictEqual(await app(page, () => SprotoApp.brief.index), 1, 'NEXT turns the story page');
  await app(page, () => { SprotoApp.brief = null; SprotoApp.screen = 'stages'; });

  await p.tap('START STAGE');
  await onScreen(p, 'game');
  // In a run the touch controls have the MENU button.
  await until(page, () => { const b = document.getElementById('touch'); return b && !b.hidden && b.querySelector('.tc-menu'); });
  assert.ok(!await p.has('Open crew radio'), 'one MENU button in a run');
  await p.shot('run');
  const at = await app(page, () => { const r = document.querySelector('#touch .tc-menu').getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; });
  await p.press(at.x, at.y);
  await p.see('RESUME');
  await p.check('pause');
  await p.tap('GOD MODE: OFF');
  await p.see('GOD MODE: ON');
  assert.ok(await app(page, () => SprotoApp.sim.god), 'GOD MODE is on');
  await p.tap('GOD MODE: ON');
  await p.see('GOD MODE: OFF');
  await p.tap('SETTINGS');
  await p.see(/^SOUND:/);
  await p.check('pause-settings');
  const tick = await app(page, () => SprotoApp.sim.t);
  await frames(page, 6);
  assert.strictEqual(await app(page, () => SprotoApp.sim.t), tick, 'the run waits');
  await p.tap('BACK');
  // A key brings the desktop menu back. The first finger after it switches to the touch menu, whose
  // buttons are elsewhere: it still counts for the button it was put on, however slow the tap.
  await page.keyboard.press('KeyQ');
  await frames(page, 3);
  const row = await app(page, () => { const r = Array.from(document.querySelectorAll('#pier-actions button')).find(b => b.textContent === 'SETTINGS').getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; });
  await p.fingers.down(1, row.x, row.y);
  await frames(page, 6);
  await p.fingers.up(1);
  await p.see(/^SOUND:/);
  await p.tap('BACK');
  await p.tap('MAIN MENU');
  await p.see('YES');
  await p.check('ask');
  await p.tap('NO');
  await p.tap('RESUME');
  await until(page, t => SprotoApp.sim.t > t, tick);

  await app(page, () => { SprotoApp.sim.mode = 'gameover'; });
  await p.see('BACK TO THE LOBBY');
  await quiet(page);
  await p.check('game-over');
  await p.tap('Open crew radio');
  await p.see('RESUME');
  assert.ok(!await p.has(/^GOD MODE/), 'no GOD MODE after the run');
  await p.tap('RESUME');
  await p.tap('BACK TO THE LOBBY');
  await onScreen(p, 'lobby');
  await p.see('CHOOSE STAGE');

  // The finale: its pages, the choice, the bar and the end of the scene.
  if (size === 'wide' || size === 'tall') {
    await p.tap('CHOOSE STAGE');
    await p.tap('START STAGE');
    await until(page, () => SprotoApp.screen === 'game' && SprotoApp.story);
    await frames(page, 5);
    await app(page, () => { SprotoApp.story.finaleEligible = true; SprotoApp.sim.mode = 'victory'; });
    await p.see('Next');
    await p.check('cutscene');
    await p.tap('Next');
    for (let i = 0; i < 6 && !await p.has('WALK OUT'); i++) await p.tap('Skip ahead');
    await p.see('WALK OUT');
    await p.check('cutscene-choice');
    await p.tap('THE BAR');
    await p.see('WALK OUT', true);
    await p.tap('Skip ahead');
    await p.tap('Finish');
    await p.see('BACK TO THE LOBBY');
    await quiet(page);
    await p.check('victory');
    await p.tap('BACK TO THE LOBBY');
    await onScreen(p, 'lobby');
  }
  await p.tap('BACK');
  await onScreen(p, 'title');
  await p.see('LOCAL PLAY');
  return p.close();
}

// ---------- the join dialog ----------
const SUBMIT = '#joinForm button[type=submit]';
const dialogOpen = p => until(p.page, () => !document.getElementById('join').hidden);
async function tapField(p, sel) {
  const at = await app(p.page, s => { const el = document.querySelector(s), r = el.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2; return { x, y, top: el.contains(document.elementFromPoint(x, y)) }; }, sel);
  assert.ok(at.top, sel + ' can be reached');
  await p.press(at.x, at.y);
}
// A whole code put in at once, as a paste or a keyboard's suggestion does.
async function paste(p, text) {
  await tapField(p, '#code');
  await until(p.page, () => document.activeElement.id === 'code');
  await app(p.page, () => document.getElementById('code').select());
  await app(p.page, t => document.execCommand('insertText', false, t), text);
}
// Everything of the dialog lies in `view`, the part of the page above the keyboard.
async function dialogFits(p, name, view) {
  await p.page.waitForTimeout(100);
  await p.shot('dialog-' + name);
  const found = await app(p.page, () => {
    const rect = el => { const r = el.getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width, h: r.height }; };
    const parts = Object.fromEntries(['code', 'name', 'cancelJoin', 'joinTitle', 'joinError', 'joinNote'].map(id => [id, rect(document.getElementById(id))]));
    parts.join = rect(document.querySelector('#joinForm button[type=submit]'));
    const covered = [[2, 2], [innerWidth - 2, innerHeight - 2], [innerWidth / 2, innerHeight - 2]].every(([x, y]) => document.elementFromPoint(x, y).closest('#join'));
    return { parts, covered, font: parseFloat(getComputedStyle(document.getElementById('code')).fontSize), page: [document.scrollingElement.scrollWidth, innerWidth] };
  });
  const { parts } = found, shown = Object.entries(parts).filter(([, r]) => r.w && r.h);
  for (const [id, r] of shown) {
    assert.ok(r.x >= view.x - 0.5 && r.y >= view.y - 0.5 && r.x + r.w <= view.x + view.w + 0.5 && r.y + r.h <= view.y + view.h + 0.5, `${name}: ${id} is in sight, ${JSON.stringify(r)} in ${JSON.stringify(view)}`);
    for (const [other, o] of shown) if (other !== id) assert.ok(!cross(r, o), `${name}: ${id} and ${other} do not overlap`);
  }
  for (const id of ['code', 'name', 'join', 'cancelJoin']) assert.ok(parts[id].w >= 40 && parts[id].h >= 40, `${name}: ${id} is ${parts[id].w}x${parts[id].h}`);
  assert.ok(found.covered, name + ': no tap reaches the menu behind the dialog');
  assert.ok(found.font >= 16, 'iOS does not zoom into the field');
  assert.ok(found.page[0] <= found.page[1], name + ' does not scroll sideways');
}
// A keyboard that covers the page without resizing it, as on iOS and Android: only visualViewport
// changes. iOS may also move it down to the field.
function fakeKeyboard() {
  const real = window.visualViewport, fake = new EventTarget();
  let gone = 0, down = 0;
  const get = { width: () => real.width, height: () => real.height - gone, offsetTop: () => down, offsetLeft: () => 0, pageTop: () => down, pageLeft: () => 0, scale: () => 1 };
  for (const k in get) Object.defineProperty(fake, k, { get: get[k] });
  Object.defineProperty(window, 'visualViewport', { configurable: true, get: () => fake });
  window.keyboard = (height, offset) => { gone = height; down = offset || 0; fake.dispatchEvent(new Event('resize')); fake.dispatchEvent(new Event('scroll')); };
}
async function dialog(browser, url) {
  let count = 0;
  for (const size of Object.keys(SIZES)) {
    const [w, h] = SIZES[size], p = await openMenus(browser, url, size, { init: `(${init})();(${fakeKeyboard})();` }), { page } = p;
    await p.tap('JOIN ONLINE');
    await dialogOpen(p);
    await dialogFits(p, size, { x: 0, y: 0, w, h });
    assert.strictEqual(await app(page, () => document.activeElement.id), 'code', 'ready to type');
    for (const [left, offset] of h > 600 ? [[430, 0], [430, 60]] : [[190, 0], [190, 40], [170, 0], [150, 0]]) {
      const name = [size, 'keyboard', left].concat(offset ? 'moved' : []).join('-'), view = { x: 0, y: offset, w, h: left };
      await app(page, ([gone, off]) => window.keyboard(gone, off), [h - left, offset]);
      await dialogFits(p, name, view);
      // A code that is too short: the dialog says so itself, in sight.
      await paste(p, 'ab');
      await tapField(p, SUBMIT);
      await until(page, () => !document.getElementById('joinError').hidden);
      assert.match(await page.textContent('#joinError'), /all 4 characters/);
      await dialogFits(p, name + '-error', view);
      await paste(p, 'ab-c');
      assert.strictEqual(await app(page, () => document.getElementById('code').value), 'ABC');
      assert.ok(await app(page, () => document.getElementById('joinError').hidden), 'typing clears the message');
      count += 2;
    }
    // A hub code has 12 characters; the field shows all of them. The hub's dialog needs a signed-in
    // player, so only the length is changed here.
    await app(page, () => { SprotoApp.joinKind = 'hub'; });
    await paste(p, 'abcd-efgh jkmn');
    assert.strictEqual(await app(page, () => document.getElementById('code').value), 'ABCDEFGHJKMN', 'a pasted hub code is not cut');
    assert.ok(await app(page, () => { const c = document.getElementById('code'); return c.scrollWidth <= c.clientWidth; }), size + ': the whole hub code is in sight');
    await p.shot('dialog-' + size + '-hub-code');
    await app(page, () => { SprotoApp.joinKind = 'practice'; window.keyboard(0); });
    await dialogFits(p, size + '-closed', { x: 0, y: 0, w, h });
    await tapField(p, '#cancelJoin');
    await onScreen(p, 'title');
    await p.see('LOCAL PLAY');
    // A window that does get smaller with the keyboard.
    if (h < 600) {
      await p.tap('JOIN ONLINE');
      await page.setViewportSize({ width: w, height: 180 });
      await until(page, () => innerHeight === 180);
      await app(page, () => window.keyboard(0));
      await dialogFits(p, size + '-window-180', { x: 0, y: 0, w, h: 180 });
      await tapField(p, '#cancelJoin');
      await onScreen(p, 'title');
    }
    // A page the phone threw away during a server match: the dialog has the code again, and keeps it
    // when JOIN finds nobody signed in.
    await app(page, () => sessionStorage.setItem('sproto-coop-battle.room.v1', JSON.stringify({ role: 'banked', code: 'ABCDEFGHJKMN', name: '', link: '', at: Date.now() })));
    await page.reload();
    await until(page, () => window.SprotoApp && SprotoApp.screen === 'join');
    await tapField(p, SUBMIT);
    await until(page, () => !document.getElementById('joinError').hidden);
    assert.match(await page.textContent('#joinError'), /^(No hub session on this page|Not signed in to the hub yet)\./);
    assert.strictEqual(await app(page, () => SprotoApp.screen + document.getElementById('code').value), 'joinABCDEFGHJKMN', 'the dialog keeps the code');
    await dialogFits(p, size + '-hub-early', { x: 0, y: 0, w, h });
    await p.close();
  }
  return count;
}

// ---------- a room on two phones ----------
async function rooms(browser, url) {
  const a = await openMenus(browser, url, 'wide'), b = await openMenus(browser, url, 'small');
  await a.tap('HOST ONLINE');
  await until(a.page, () => /^[A-Z2-9]{4}$/.test(SprotoApp.code));
  const code = await app(a.page, () => SprotoApp.code);
  await a.see('SHARE CODE');
  await quiet(a.page);
  await a.check('host-crew');
  await a.tap('SHARE CODE');
  const shares = await app(a.page, () => window.shares);
  assert.strictEqual(shares.length, 1);
  assert.ok(shares[0].inTap, 'shared inside the tap');
  assert.ok(shares[0].data.text.includes(code) && new URL(shares[0].data.url).searchParams.get('room') === code, 'the code and a link to it: ' + JSON.stringify(shares[0].data));
  // Without a share sheet the code is copied.
  await app(a.page, () => { navigator.share = undefined; Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: t => { window.copied = t; return Promise.resolve(); } } }); });
  await a.tap('SHARE CODE');
  await until(a.page, c => window.copied === c && SprotoApp.msg.includes(c) && SprotoApp.msgT > 0, code);
  await a.check('host-crew-copied');

  // A code nobody has: told on the title.
  const wrong = code === 'ZZZZ' ? 'YYYY' : 'ZZZZ';
  await b.tap('JOIN ONLINE');
  await dialogOpen(b);
  await paste(b, wrong);
  await tapField(b, SUBMIT);
  await until(b.page, c => SprotoApp.screen === 'title' && SprotoApp.msg.includes(c), wrong);
  await b.check('guest-wrong-code');
  // A letter no code has.
  await b.tap('JOIN ONLINE');
  await dialogOpen(b);
  await paste(b, 'ABCO');
  await tapField(b, SUBMIT);
  await until(b.page, () => !document.getElementById('joinError').hidden);
  assert.match(await b.page.textContent('#joinError'), /no O/);
  await tapField(b, '#cancelJoin');
  await onScreen(b, 'title');
  // The code as people send it.
  await b.tap('JOIN ONLINE');
  await dialogOpen(b);
  await paste(b, ' ' + code.slice(0, 2).toLowerCase() + '-' + code.slice(2).toLowerCase() + ' ');
  assert.strictEqual(await app(b.page, () => document.getElementById('code').value), code, 'spaces, dashes and lower case are fine');
  await tapField(b, '#name');
  await b.page.keyboard.insertText('Bea');
  await tapField(b, SUBMIT);
  await until(b.page, c => SprotoApp.role === 'guest' && SprotoApp.inRoom && SprotoApp.screen === 'lobby' && SprotoApp.code === c, code);
  await b.see('Claim seat');
  await quiet(b.page);
  await b.check('guest-crew');
  await b.tap('Claim seat');
  await until(b.page, () => SprotoApp.slots.some(s => s.ctrl === 'remote' && s.owner === SprotoApp.myId && s.dev === 'k1'));
  await b.see(/^Release P/);
  await quiet(b.page);
  await b.check('guest-seated');
  await until(a.page, () => SprotoApp.slots.some(s => s.ctrl === 'remote'));
  await quiet(a.page);
  await a.check('host-crew-guest');
  // The guest changes its own Sproto; the host sees it.
  const seat = await app(b.page, () => SprotoApp.slots.findIndex(s => s.ctrl === 'remote' && s.owner === SprotoApp.myId)), was = await app(a.page, i => SprotoApp.slots[i].classId, seat);
  await b.tap('Edit loadout P' + (seat + 1));
  await b.tap('Next class');
  await until(a.page, ([i, c]) => SprotoApp.slots[i].classId !== c, [seat, was]);
  await b.tap('DONE');
  // The host chooses while the guest waits.
  await a.tap('CHOOSE STAGE');
  await onScreen(a, 'stages');
  await b.see(/^Edit loadout/, true);
  await quiet(b.page);
  await b.check('guest-waiting');
  await a.tap('START STAGE');
  await until(b.page, () => { const t = document.getElementById('touch'); return SprotoApp.screen === 'game' && SprotoApp.view && t && !t.hidden; });
  await b.shot('guest-run');
  await app(a.page, () => { SprotoApp.sim.mode = 'gameover'; });
  await b.see('Open crew radio');
  assert.ok(!await b.has('BACK TO THE LOBBY'), 'the host decides');
  await quiet(b.page);
  await b.check('guest-game-over');
  await a.tap('BACK TO THE LOBBY');
  await onScreen(a, 'lobby');
  await onScreen(b, 'lobby');
  await b.tap('BACK');
  await onScreen(b, 'title');
  await until(a.page, () => !SprotoApp.slots.some(s => s.ctrl === 'remote'));
  await a.tap('BACK');
  await onScreen(a, 'title');
  return await a.close() + await b.close();
}

const PARTS = { ...Object.fromEntries(Object.keys(SIZES).map(size => [size, (browser, url) => menus(browser, url, size)])), rooms, dialog };
(async () => {
  const wanted = process.argv.slice(2), parts = wanted.length ? wanted : Object.keys(PARTS);
  for (const name of parts) assert.ok(PARTS[name], 'no part ' + name + '; there are ' + Object.keys(PARTS).join(' '));
  if (SHOTS) fs.mkdirSync(SHOTS, { recursive: true });
  const server = await startServer();
  let browser;
  try {
    browser = await launch();
    for (const name of parts) {
      const from = Date.now(), n = await PARTS[name](browser, server.url);
      console.log(`phone menus: ${name} ok, ${n} screens in ${Math.round((Date.now() - from) / 1000)} s`);
    }
  } finally {
    if (browser) await browser.close();
    server.stop();
  }
})().catch(err => { console.error(err); process.exit(1); });
