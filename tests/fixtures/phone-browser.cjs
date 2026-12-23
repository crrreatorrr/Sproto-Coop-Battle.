// Shared by the phone browser checks: the practice server, a phone-size Chromium page and real
// multi-touch (CDP Input.dispatchTouchEvent, so the page gets trusted pointer and touch events).
'use strict';

const { spawn } = require('child_process');
const path = require('path');
const { chromium } = require('playwright');

const root = path.join(__dirname, '..', '..');
const PHONES = {
  landscape: { width: 844, height: 390 }, // a common phone with a notch
  small: { width: 667, height: 375 },
  portrait: { width: 390, height: 844 },
};

function startServer(env) {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [path.join(root, 'server', 'server.js')], { cwd: root, env: { ...process.env, PORT: '0', ...env }, stdio: ['ignore', 'pipe', 'pipe'] });
    let buf = '';
    const timer = setTimeout(() => { child.kill('SIGKILL'); reject(new Error('server start timeout\n' + buf)); }, 20000);
    const onData = chunk => {
      buf += chunk;
      const m = buf.match(/http:\/\/localhost:(\d+)/);
      if (m) { clearTimeout(timer); resolve({ url: 'http://127.0.0.1:' + m[1], stop: () => child.kill('SIGKILL') }); }
    };
    child.stdout.on('data', onData);
    child.stderr.on('data', onData);
  });
}

const launch = () => chromium.launch({ headless: true, args: ['--no-sandbox', '--disable-dev-shm-usage'] });

// A phone page on the title screen. errors collects its uncaught errors.
async function openPhone(browser, url, size, opts = {}) {
  const context = await browser.newContext({ viewport: size, deviceScaleFactor: opts.dpr || 2, isMobile: true, hasTouch: true });
  if (opts.init) await context.addInitScript(opts.init);
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', err => errors.push(err.message));
  if (opts.before) await opts.before(page); // e.g. its routes
  await page.goto(url);
  await page.waitForFunction(() => window.SprotoApp && window.SprotoApp.screen !== 'loading', null, { timeout: 60000 });
  return { page, context, errors, fingers: await multiTouch(page) };
}

// fingers.down(id, x, y), .move(id, x, y), .up(id), .cancel(): any number of fingers, CSS pixels.
async function multiTouch(page) {
  const cdp = await page.context().newCDPSession(page), held = new Map();
  const points = () => Array.from(held, ([id, p]) => ({ id, x: p.x, y: p.y, radiusX: 8, radiusY: 8, force: 1 }));
  const send = (type, touchPoints) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints });
  return {
    down: (id, x, y) => { held.set(id, { x, y }); return send('touchStart', points()); },
    move: (id, x, y) => { held.set(id, { x, y }); return send('touchMove', points()); },
    // Chromium lifts the points a touchEnd lists; an empty list lifts every finger.
    up: id => { const p = held.get(id); held.delete(id); return send('touchEnd', held.size && p ? [{ id, x: p.x, y: p.y, radiusX: 8, radiusY: 8, force: 1 }] : []); },
    cancel: () => { held.clear(); return send('touchCancel', []); },
  };
}

// Wait for n more drawn frames, however loaded the machine is.
async function frames(page, n = 3) {
  const t = await page.evaluate(() => window.SprotoApp.t);
  await page.waitForFunction(([from, k]) => window.SprotoApp.t >= from + k, [t, n], { timeout: 30000 });
}

// From the title into a local run with P1 on touch (skips the menus, which have their own check).
async function startRun(page) {
  // The screen changes a frame or two before its buttons are there, so each step asks until it is through.
  await page.waitForFunction(() => { const b = Array.from(document.querySelectorAll('#pier-actions button')).find(x => /LOCAL PLAY/.test(x.textContent)); if (b) b.click(); return window.SprotoApp.screen === 'lobby'; }, null, { timeout: 30000 });
  await page.waitForFunction(() => { const b = Array.from(document.querySelectorAll('#pier-actions button')).find(x => /CHOOSE STAGE/.test(x.textContent)); if (b) b.click(); return window.SprotoApp.screen === 'stages'; }, null, { timeout: 30000 });
  await page.waitForFunction(() => { const b = Array.from(document.querySelectorAll('#pier-actions button')).find(x => /START STAGE/.test(x.textContent)); if (b) b.click(); return window.SprotoApp.screen === 'game'; }, null, { timeout: 30000 });
}

module.exports = { PHONES, startServer, launch, openPhone, multiTouch, frames, startRun };
