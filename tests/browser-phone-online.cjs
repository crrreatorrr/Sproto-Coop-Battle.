// Four phones in one room, played by touch alone: create, join by code, take a seat, ready, fight
// with several fingers each, revive a teammate, leave and drop back in.
// Usage: node tests/browser-phone-online.cjs [relay] [server]   (default both; SHOTS_DIR saves pictures)
// relay: the practice relay, one phone is the host. server: the hub match, on the test stand-in.
'use strict';

const assert = require('assert/strict');
const fs = require('fs');
const path = require('path');
const { PHONES, startServer, launch, openPhone } = require('./fixtures/phone-browser.cjs');
const { createStandin, tokenFor } = require('./browser-hub-online.cjs');

const root = path.join(__dirname, '..');
const SHOTS = process.env.SHOTS_DIR || '';
const shot = async (phone, name) => { if (SHOTS) { fs.mkdirSync(SHOTS, { recursive: true }); await phone.page.screenshot({ path: path.join(SHOTS, name + '.png') }); } };
const until = (page, fn, arg, ms = 30000) => page.waitForFunction(fn, arg, { timeout: ms });
const pause = ms => new Promise(resolve => setTimeout(resolve, ms));
async function poll(test, label, ms = 30000, seen) {
  for (const end = Date.now() + ms; Date.now() < end; await pause(50)) if (await test()) return;
  assert.fail('timed out: ' + label + (seen ? ' ' + JSON.stringify(await seen()) : ''));
}

// A finger on a menu button: they lie over the picture they belong to.
async function tap(phone, label) {
  const spot = await phone.page.waitForFunction(name => {
    const b = Array.from(document.querySelectorAll('#pier-actions button')).find(x => !x.disabled && x.textContent.trim().toUpperCase().startsWith(name));
    if (!b) return null;
    b.scrollIntoView({ block: 'nearest' });
    const r = b.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2;
    return r.width && document.elementFromPoint(x, y) === b ? { x, y } : null;
  }, label, { timeout: 30000 }).then(h => h.jsonValue(), () => null);
  if (!spot) assert.fail('no button ' + label + ' on ' + await phone.page.evaluate(() => window.SprotoApp.screen + ': ' + Array.from(document.querySelectorAll('#pier-actions button')).map(b => b.textContent).join(', ')));
  await phone.fingers.down(9, spot.x, spot.y);
  await phone.fingers.up(9);
}
// The middle of a battle button, and of the stick at rest.
async function control(phone, name) {
  return phone.page.waitForFunction(cls => {
    const el = document.querySelector('#touch:not([hidden]) .tc-' + cls);
    if (!el || el.hidden) return null;
    const r = el.getBoundingClientRect();
    return r.width ? { x: r.left + r.width / 2, y: r.top + r.height / 2 } : null;
  }, name, { timeout: 30000 }).then(h => h.jsonValue());
}
// Walk right by stick until the Sproto has moved, then keep the stick there and tap ATTACK with a
// second finger until the sim has seen both at once.
async function fight(phone, mine, label) {
  const stick = await control(phone, 'stick'), attack = await control(phone, 'attack'), from = (await mine()).x;
  await phone.fingers.down(1, stick.x, stick.y);
  await phone.fingers.move(1, stick.x + 44, stick.y);
  const seen = async () => ({ from, sim: await mine(), phone: await phone.page.evaluate(() => {
    const a = window.SprotoApp, v = a.authority && a.authority.view();
    return { frames: a.t, screen: a.screen, input: window.Input.read('k1'), message: a.msg, phase: v && v.phase, held: v && v.held, stalled: v && Math.round(v.stalledMs) };
  }) });
  await poll(async () => (await mine()).x > from + 25, label + ' walks by stick', 30000, seen);
  let both = false;
  const tapping = (async () => { while (!both) { await phone.fingers.down(2, attack.x, attack.y); await pause(120); await phone.fingers.up(2); await pause(60); } })();
  try { await poll(async () => { const p = await mine(); return p.r && p.a && p.hits > 0; }, label + ' attacks with the stick held', 30000, seen); } finally { both = true; await tapping; }
  await phone.fingers.up(1);
}
async function typeCode(phone, code) {
  await until(phone.page, () => !document.getElementById('join').hidden);
  await phone.page.fill('#code', code);
  if (await phone.page.isVisible('#name')) await phone.page.fill('#name', phone.name);
  const at = await phone.page.evaluate(() => { const r = document.querySelector('#joinForm button[type=submit]').getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; });
  await phone.fingers.down(9, at.x, at.y); await phone.fingers.up(9);
}

// kind says how a room is made and read. players(): the sim's four players, wherever it runs.
async function play(kind, phones, players, change) {
  const [first, ...others] = phones;
  await tap(first, kind === 'relay' ? 'HOST ONLINE' : 'HUB ROOM');
  const length = kind === 'relay' ? 4 : 12;
  await until(first.page, n => window.SprotoApp.screen === 'lobby' && window.SprotoApp.code.length === n, length);
  const code = await first.page.evaluate(() => window.SprotoApp.code);
  await Promise.all(others.map(async phone => {
    await tap(phone, kind === 'relay' ? 'JOIN ONLINE' : 'JOIN HUB');
    await typeCode(phone, code);
    if (kind === 'relay') await tap(phone, 'CLAIM SEAT'); // a server room gives a seat with the join
  }));
  const seated = phone => phone.page.evaluate(relay => {
    const a = window.SprotoApp;
    return relay ? a.slots.filter(s => s.ctrl !== 'cpu' && s.ctrl !== 'none').length : a.authority.view().seats.filter(s => s.human).length;
  }, kind === 'relay');
  await poll(async () => (await Promise.all(phones.map(seated))).every(n => n === 4), kind + ': four seats taken on every phone');
  await shot(first, kind + '-crew'); await shot(others[0], kind + '-crew-guest');
  console.log('  ' + kind + ': four phones joined room ' + code + ' by touch');

  if (kind === 'relay') { await tap(first, 'CHOOSE STAGE'); await until(first.page, () => window.SprotoApp.screen === 'stages'); await tap(first, 'START STAGE'); }
  else await Promise.all(phones.map(phone => tap(phone, 'READY')));
  await Promise.all(phones.map(phone => until(phone.page, () => window.SprotoApp.screen === 'game' && !!window.SprotoApp.view)));
  for (const phone of phones) phone.seat = await phone.page.evaluate(() => {
    const a = window.SprotoApp;
    return a.role === 'banked' ? a.authority.view().seats.find(s => s.accountId === a._hubPlayer).slot : a.slots.findIndex(s => s.dev === 'k1' && (a.role === 'guest' ? s.ctrl === 'remote' && s.owner === a.myId : s.ctrl === 'local'));
  });
  assert.deepEqual(phones.map(p => p.seat).sort(), [0, 1, 2, 3], 'one seat each');

  // Everybody walks and hits at the same time, each with two fingers.
  // The street's crew cannot knock them over meanwhile.
  await change(list => { for (const p of list) Object.assign(p, { x: 200, y: 40 + 25 * p.slot, st: 'idle', t: 0, inv: 3600 }); });
  await Promise.all(phones.map(phone => fight(phone, async () => (await players())[phone.seat], kind + ': P' + (phone.seat + 1))));
  await shot(first, kind + '-fight'); await shot(others[1], kind + '-fight-guest');
  // Everything is let go: nobody walks on.
  await poll(async () => (await players()).every(p => !p.l && !p.r && !p.a), kind + ': all inputs released');
  console.log('  ' + kind + ': four players walked and attacked at once, then let go');

  // One goes down; a teammate walks over by stick and revives them.
  const down = others[0], medic = others[1];
  await change((list, [d, m]) => {
    list.forEach(p => { if (p.slot !== d && p.slot !== m) p.x = 460; });
    Object.assign(list[d], { x: 330, y: 60, z: 0, hp: 0, st: 'down', t: 0, downT: 600, revive: 0 });
    Object.assign(list[m], { x: 230, y: 60, hp: 100 });
  }, [down.seat, medic.seat]);
  await poll(async () => (await players())[down.seat].st === 'down', kind + ': down');
  const stick = await control(medic, 'stick');
  await medic.fingers.down(1, stick.x, stick.y);
  await medic.fingers.move(1, stick.x + 44, stick.y);
  await poll(async () => { const list = await players(); return list[medic.seat].x > list[down.seat].x - 14 || list[down.seat].st !== 'down'; }, kind + ': the medic arrived');
  await medic.fingers.up(1);
  await shot(medic, kind + '-revive');
  await poll(async () => (await players())[down.seat].st !== 'down', kind + ': revived');
  assert.ok((await players())[down.seat].hp > 0 && (await players())[medic.seat].rev >= 1, 'a revive, not a spare life');
  console.log('  ' + kind + ': a teammate was revived by touch');

  // The pause menu leaves the match; the others play on, and the seat can be taken again.
  const leaver = others[2], menu = await control(leaver, 'menu');
  await leaver.fingers.down(3, menu.x, menu.y); await leaver.fingers.up(3);
  await until(leaver.page, () => window.SprotoApp.pauseMenu);
  await shot(leaver, kind + '-menu');
  await tap(leaver, 'MAIN MENU');
  await shot(leaver, kind + '-leave');
  await tap(leaver, 'YES');
  await until(leaver.page, () => window.SprotoApp.screen === 'title');
  await poll(async () => { const list = await players(); return list[leaver.seat].ctrl === 'cpu' && list.filter(SEATED).length === 3; }, kind + ': the CPU has the seat', 30000, players);
  if (kind === 'relay') {
    const enter = async () => {
      await tap(leaver, 'JOIN ONLINE');
      await typeCode(leaver, code);
      await until(leaver.page, () => window.SprotoApp.screen === 'game' && !!window.SprotoApp.view);
    };
    await enter();
    await poll(async () => (await players()).filter(SEATED).length === 4, 'its own seat again', 30000, players);
    console.log('  relay: a player left by the menu and is back in its seat without another tap');

    // Somebody the room does not know, in the middle of the run.
    await leaver.page.evaluate(() => { localStorage.clear(); sessionStorage.clear(); });
    await leaver.page.reload();
    await until(leaver.page, () => window.SprotoApp && window.SprotoApp.screen === 'title');
    await poll(async () => (await players()).filter(SEATED).length === 3, 'the CPU plays on', 30000, players);
    await enter();
    const attack = await control(leaver, 'attack');
    assert.match(await leaver.page.textContent('#touch .tc-attack'), /JOIN/);
    await leaver.fingers.down(2, attack.x, attack.y); await leaver.fingers.up(2);
    await poll(async () => (await players()).filter(SEATED).length === 4, 'dropped back in', 30000, players);
    console.log('  relay: a new player dropped in mid-run');
  } else console.log('  server: a player left by the menu');
  assert.deepEqual(phones.flatMap(p => p.errors), []);
}

const NAMES = ['Ada', 'Bea', 'Cid', 'Dot'];
const SEATED = p => p.ctrl === 'local' || p.ctrl === 'remote'; // by a player, on the host's device or another
// Small windows and the plain picture: four pages share one machine here.
const EASY = 'localStorage.setItem("sproto-coop-battle.graphics.v1", "low");';
const ROW = p => ({ slot: p.slot, x: p.x, y: p.y, st: p.st, hp: p.hp, ctrl: p.ctrl, rev: p.revs | 0, l: p.in && p.in.l, r: p.in && p.in.r, a: p.in && p.in.a, hits: /attack|atk|combo|cast|shoot|air/.test(p.st) ? 1 : 0 });

async function relayPart(browser, url) {
  const phones = await Promise.all(NAMES.map(name => openPhone(browser, url, PHONES.landscape, { dpr: 1, init: EASY }).then(p => Object.assign(p, { name }))));
  const host = phones[0].page;
  await play('relay', phones, () => host.evaluate('window.SprotoApp.sim.players.map(' + ROW + ')'),
    (fn, arg) => host.evaluate('(' + fn + ')(window.SprotoApp.sim.players, ' + JSON.stringify(arg || null) + ')'));
  await Promise.all(phones.map(p => p.context.close()));
}
async function serverPart(browser, url) {
  const standin = createStandin({ features: true });
  const nakama = 'http://127.0.0.1:' + await standin.listen();
  const sdk = fs.readFileSync(path.join(root, 'vendor/hub-sdk/dist/hub-sdk.iife.js'), 'utf8');
  try {
    const phones = await Promise.all(NAMES.map(async name => {
      const id = 'acct-' + name.toLowerCase();
      const init = EASY + sdk + '\n;window.HubSDK = HubSDK; window.SPROTO_COOP_REALTIME = () => window.HubSDK.createRealtime({ serverUrl: ' + JSON.stringify(nakama) + ', getToken: async () => ' + JSON.stringify(tokenFor(id, name)) + ' });';
      const phone = Object.assign(await openPhone(browser, url, PHONES.landscape, { dpr: 1, init }), { name });
      await phone.page.evaluate(user => {
        const state = window.CoopHub && window.CoopHub.session && window.CoopHub.session.state;
        if (state) Object.assign(state, { kind: 'account', label: user.name, playerId: user.id, bankedWrites: 0 });
        Object.assign(window.SprotoApp.hub, { kind: 'account', label: user.name });
        window.SprotoApp._hubPlayer = user.id;
      }, { id, name });
      return phone;
    }));
    const list = () => Array.from(standin.matches.values())[0].state.session.state.players;
    await play('server', phones, async () => list().map(ROW), async (fn, arg) => fn(list(), arg));
    await Promise.all(phones.map(p => p.context.close()));
  } finally { await standin.close(); }
}

(async () => {
  const wanted = process.argv.slice(2), parts = { relay: relayPart, server: serverPart };
  const server = await startServer(), browser = await launch();
  try {
    for (const name of Object.keys(parts)) if (!wanted.length || wanted.includes(name)) await parts[name](browser, server.url);
    console.log('Four phones online passed.');
  } finally { await browser.close(); server.stop(); }
})().catch(err => { console.error(err); process.exit(1); });
