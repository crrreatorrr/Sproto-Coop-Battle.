// Banked HUD names a server receipt only when one is actually supplied.
// The live match does not send one, so the screen stays on the neutral line.
'use strict';

const assert = require('assert');
const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');
const NetHub = require(path.join(root, 'public/js/net-hub.js'));
const main = fs.readFileSync(path.join(root, 'public/js/main.js'), 'utf8');
const hub = fs.readFileSync(path.join(root, 'public/js/net-hub.js'), 'utf8');
const NEUTRAL = 'TICKETS PAID BY SERVER, SEE BALANCE';

assert.strictEqual(NetHub.payoutCopy(null), NEUTRAL);
assert.strictEqual(NetHub.payoutCopy(undefined), NEUTRAL);
assert.strictEqual(NetHub.payoutCopy({ paid: true, tickets: 20, reason: 'clear' }), '+20 TICKETS');
assert.strictEqual(NetHub.payoutCopy({ paid: false, tickets: 0, reason: 'already_paid' }), 'ALREADY CLAIMED TODAY');
assert.strictEqual(NetHub.payoutCopy({ paid: true, tickets: 20, reason: 'already_paid' }), 'ALREADY CLAIMED TODAY');
assert.strictEqual(NetHub.payoutCopy({ paid: false, tickets: 0, reason: 'afk' }), '0 TICKETS');
assert.strictEqual(NetHub.payoutCopy({ paid: false, tickets: 0, reason: 'god_mode' }), '0 TICKETS');
assert.strictEqual(NetHub.payoutCopy({ paid: false, tickets: 0, reason: 'practice' }), '0 TICKETS');
assert.strictEqual(NetHub.payoutCopy({ paid: true, tickets: 120, reason: 'clear' }), NEUTRAL);

const state = NetHub.createState();
state.banked = true;
NetHub.applyMessage(state, NetHub.OP.END, { t: 'end', reason: 'clear', rewards: 20, receipt: { paid: true, tickets: 20, reason: 'clear' } }, 1);
const view = NetHub.viewOf(state, 1);
assert.strictEqual(view.rewards, 0);
assert.strictEqual(view.receipt, null);
assert.strictEqual(view.payout, NEUTRAL);
assert.strictEqual(state.receipt, null);

// The hub's per-account RECEIPT (opcode 20) after a boss clear settles: shown, never added up.
assert.strictEqual(NetHub.OP.RECEIPT, 20);
const receiptLine = body => {
  const st = NetHub.createState();
  st.banked = true; st.phase = 'playing';
  NetHub.applyMessage(st, NetHub.OP.RECEIPT, body, 2);
  return { view: NetHub.viewOf(st, 2), state: st };
};
assert.strictEqual(receiptLine({ t: 'receipt', boss: '01-marina-bront', status: 'paid', tickets: 20, reason: '', rewards: 0 }).view.payout, '+20 TICKETS');
assert.strictEqual(receiptLine({ t: 'receipt', boss: '01-marina-bront', status: 'already_claimed', tickets: 0, reason: 'already_paid', rewards: 0 }).view.payout, 'ALREADY CLAIMED TODAY');
assert.strictEqual(receiptLine({ t: 'receipt', boss: '01-marina-bront', status: 'capped', tickets: 0, reason: 'daily_ticket_cap', rewards: 0 }).view.payout, 'TICKET CAP REACHED, 0 TICKETS');
assert.strictEqual(receiptLine({ t: 'receipt', boss: '01-marina-bront', status: 'not_paid', tickets: 0, reason: 'afk', rewards: 0 }).view.payout, '0 TICKETS');
// Nonsense stays on the neutral line: an unknown status, a paid amount the hub never pays, no t.
assert.strictEqual(receiptLine({ t: 'receipt', status: 'jackpot', tickets: 20 }).view.payout, NEUTRAL);
assert.strictEqual(receiptLine({ t: 'receipt', status: 'paid', tickets: 500 }).view.payout, NEUTRAL);
assert.strictEqual(receiptLine({ status: 'paid', tickets: 20 }).view.payout, NEUTRAL);
{
  const { view, state: st } = receiptLine({ t: 'receipt', boss: '01-marina-bront', status: 'paid', tickets: 20, reason: '', rewards: 20 });
  assert.strictEqual(view.rewards, 0, 'a receipt never becomes a reward to add');
  assert.deepStrictEqual(view.receipt, { boss: '01-marina-bront', status: 'paid', tickets: 20, reason: '' });
  // A new run starts on the neutral line again.
  NetHub.applyMessage(st, NetHub.OP.START, { t: 'start', seats: [] }, 3);
  assert.strictEqual(NetHub.viewOf(st, 3).payout, NEUTRAL);
}

assert.ok(main.includes('PRACTICE — NO TICKETS'));
assert.ok(!main.includes('NO HUB REWARDS'));
assert.ok(main.includes(NEUTRAL));
assert.ok(!main.includes('NO PAYOUT UNTIL H3-C'));
assert.ok(!main.includes('REWARDS 0'));
assert.ok(hub.includes('God Mode is practice only'));
assert.ok(!hub.includes('Rewards 0'));
assert.ok(!hub.includes('rewards 0'));
assert.ok(!main.includes('earnTickets') && !hub.includes('tickets.earn'));

// SCB-M11, L20, L25: the crew board shows each seat's loadout in the run's seat colours, and settings
// text fits inside its row.
{
  const vm = require('vm');
  const world = { URL, performance, setTimeout, clearTimeout };
  world.window = world.globalThis = world;
  vm.createContext(world);
  const load = file => vm.runInContext(fs.readFileSync(path.join(root, 'public/js/' + file + '.js'), 'utf8'), world);
  for (const file of ['combat', 'manifest', 'sim']) load(file);
  let words = [], rects = [], heads = [];
  const g = { save() {}, restore() {}, beginPath() {}, measureText: s => ({ width: Array.from(s).length * parseFloat(g.font) }),
    fillText: s => words.push(s), fillRect: (x, y, w, h) => rects.push({ x, y, w, h, fill: g.fillStyle }) };
  world.Render = { FONT: 'x', img: () => null, ready: () => false, drawPortrait: (_g, fid) => heads.push(fid),
    text: (_g, s, x, y, size) => words.push({ s, x, y, size }) };
  world.Input = { DEVICE_NAMES: { k1: 'Keys WASD' }, isPad: () => false };
  load('pier');
  const board = classId => {
    words = []; rects = []; heads = [];
    const seat = fid => ({ fid, classId, weapon: 0, ctrl: 'cpu', dev: '' });
    world.PierMenus.crew(g, { role: 'local', slots: [0, 1, 2, 5].map(seat) }, { canEditSeat: () => true, cpuSeat: () => true, nextDevice: () => null,
      padUI: () => false, hit() {}, openRoster() {}, practiceTag: '' });
    return words.filter(w => typeof w === 'string');
  };
  const fighter = board('fighter');
  assert.deepStrictEqual(heads, [0, 1, 2, 5], 'a portrait for every seat');
  assert.strictEqual(fighter.filter(s => s === 'FIGHTER').length, 4);
  assert.ok(fighter.includes('KATANA') && fighter.includes('VAMP'));
  for (const color of world.Sim.SLOT_COLORS) assert.ok(rects.some(r => r.fill === color && r.w > 60), 'seat colour ' + color);
  assert.notDeepStrictEqual(board('mage'), fighter, 'changing the class changes the board');
  for (const pads of [1, 4]) {
    words = []; rects = [];
    const rows = ['SOUND: ON', 'MASTER VOLUME: 100%', 'MUSIC VOLUME: 80%', 'AMBIENCE VOLUME: 100%', 'SFX VOLUME: 100%', 'UI VOLUME: 100%',
      ...Array.from({ length: pads }, (_, i) => `GAMEPAD ${i + 1} DEAD ZONE: 20%`), 'FULL SCREEN: OFF', 'CONTROLLER SETTINGS', 'BACK'];
    world.PierMenus.radio(g, { role: 'local', radio: {}, screen: 'title' }, { hit() {} }, 'SETTINGS', rows, 1, () => {}, () => {}, () => {});
    for (const label of ['SOUND: ON', 'SFX VOLUME: 100%', 'DEVICE BINDINGS']) {
      const text = words.find(w => w.s === label);
      const inside = rects.filter(r => r.fill === '#0a1830' && r.w > 290 && r.w < 312 && r.y < text.y && r.y + r.h > text.y).pop();
      assert.ok(inside.y <= text.y - text.size / 2 && inside.y + inside.h >= text.y + text.size / 2 && inside.h < 18, label + ' fits its row');
    }
  }

  // The title of a phone on its side: every button shows other words, inside its own edges.
  world.Phone = { compact: () => true, touch: () => true };
  words = []; rects = [];
  const taps = [], items = ['LOCAL PLAY', 'HOST ONLINE', 'JOIN ONLINE', 'HUB QUICK', 'HUB ROOM', 'JOIN HUB', 'RETURN TO BAR', 'SETTINGS'];
  world.PierMenus.title(g, { hit: (x, y, w, h, _go, _hover, name) => taps.push({ x, y, w, h, name }) }, { menu: 0 }, items, () => {});
  const shown = taps.filter(t => !t.name.endsWith(' gate')).map(t => ({ ...t, text: words.filter(w => w.x > t.x && w.x < t.x + t.w && w.y > t.y && w.y < t.y + t.h) }));
  assert.strictEqual(shown.length, items.length, 'every item has a button');
  const said = shown.map(t => t.text.map(w => w.s).join(' '));
  assert.strictEqual(new Set(said).size, said.length, 'two buttons show the same words: ' + said.join(', '));
  for (const t of shown) for (const w of t.text) assert.ok(w.s.length * w.size <= t.w - 8 && w.size >= 8, w.s + ' fits its button');
}

console.log('hud copy ok');

async function shot() {
  const { createStandin, startStatic, stopChild, delay, openPlayer } = require('./browser-hub-online.cjs');
  const { launch } = require('./fixtures/c5-browser.cjs');
  const { chromium } = require('playwright');
  const standin = createStandin();
  const port = await standin.listen();
  const staticServer = await startStatic();
  const browser = await launch({ chromium }, 'chromium');
  const out = path.join(root, 'tests', 'artifacts', 'hud-ticket-copy.png');
  try {
    const page = await openPlayer(browser, staticServer.url, 'http://127.0.0.1:' + port, { id: 'acct-ada', name: 'ada' }, []);
    await page.evaluate(() => { window.SprotoApp.menu = 4; });
    await page.keyboard.press('KeyF');
    await page.waitForFunction(() => window.SprotoApp.screen === 'lobby' && window.SprotoApp.role === 'banked', null, { timeout: 15000 });
    await delay(400);
    const line = await page.evaluate(() => {
      const view = window.SprotoApp.authority.view();
      return { payout: view.payout, rewards: view.rewards, receipt: view.receipt, message: view.message };
    });
    assert.strictEqual(line.payout, NEUTRAL);
    assert.strictEqual(line.rewards, 0);
    assert.strictEqual(line.receipt, null);
    fs.mkdirSync(path.dirname(out), { recursive: true });
    await page.screenshot({ path: out, animations: 'disabled' });
    console.log('hud shot', out, JSON.stringify(line));
  } finally {
    await browser.close().catch(() => {});
    await standin.close();
    await stopChild(staticServer.child);
  }
}

// The end screen shows the run summary alone: the blinking join prompt stops once the run is over.
assert.ok(/if \(free && !over && [^\n]*TO JOIN/.test(main), 'the join prompt is hidden on the end screen');
// The page carries its own icon, so no browser asks the server for /favicon.ico (a 404).
assert.ok(/<link rel="icon" href="data:image\/svg\+xml,/.test(fs.readFileSync(path.join(root, 'public/index.html'), 'utf8')));

if (process.argv.includes('--shot')) {
  shot().catch(err => {
    console.error(err);
    process.exit(1);
  });
}
