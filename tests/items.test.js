// The ITEMS screen and what this device wears (items-panel.js), on the hub SDK 0.17 and its mock hub.
// What it looks like is in tests/browser-items.cjs.
'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const hubMock = require('./hub-mock.cjs');
const { visit, settle, same } = require('./fixtures/hub-page.cjs');

const GAME = 'sproto-coop-battle';
const source = fs.readFileSync(path.join(__dirname, '../public/js/items-panel.js'), 'utf8');
const LOOKS = ['pet_kennel_pup', 'duel_warlock_robe', 'pb_gavel'];
const PUP = 'Kennel Pup', ROBE = 'Warlock Robe', GAVEL = 'The Gavel';

/** items-panel.js on one page: what it writes, its buttons, and the keys. */
function panel(sdk, game) {
  const words = [], hits = [], toasts = [];
  const any = new Proxy(function () {}, { get: (t, k) => (k === Symbol.toPrimitive ? () => 0 : any), apply: () => any, set: () => true });
  const context = {
    console, Promise,
    Sim: { W: 640, H: 360, WEAPONS: [{ id: 'katana', reach: 46 }], classOf: () => ({ id: 'fighter' }), weaponFor: () => 0, clamp: (v, a, b) => Math.max(a, Math.min(b, v)) },
    MANIFEST: { fighters: [{ name: 'Sproto' }] }, Render: { drawFighter() {} }, HubSDK: sdk.HubSDK,
    PierMenus: { phone: { stacked: () => !!context.SprotoApp.tall, words: (g, s) => { if (s) words.push(s); }, tap: (g, ui, x, y, w, h, text, act, o = {}) => { words.push(text); if (!o.off) ui.hit(x, y, w, h, act, null, o.label || text); } } },
    CoopHub: { session: game.link }, document: { createElement: () => ({ getContext: () => any }) },
  };
  context.window = context;
  const app = context.SprotoApp = { screen: 'title', role: 'local', slots: [{ fid: 0 }], t: 0, msgT: 0, msg: '', items: null };
  const calls = [], ui = {
    hit: (x, y, w, h, act, hover, label) => hits.push({ act, label }), modal() {}, sfx() {}, toast: s => toasts.push(s), mySeats: () => [0],
    signIn: () => calls.push('sign in'), close: () => { app.items = null; },
  };
  vm.createContext(context);
  vm.runInContext(source, context);
  const I = context.CoopItems;
  const screen = () => { words.length = hits.length = 0; I.draw(any, app, ui); return words.join('\n'); };
  const press = async label => { screen(); const b = hits.find(h => h.label === label); assert.ok(b, 'no ' + label + ' in ' + hits.map(h => h.label)); b.act(); await settle(); return screen(); };
  const labels = () => { screen(); return hits.map(h => h.label); };
  const open = async () => { I.open(app, 'k1'); const first = screen(); await settle(); screen(); return first; };
  const key = async name => { I.input(app, ui, { [name]: true }); await settle(); return app.items && screen(); };
  const look = () => { const l = I.look(0); return l && { s: l.s, weapon: !!l.weapon, robe: !!l.robe, pet: !!l.pet }; };
  return { I, app, open, screen, press, labels, key, look, toasts, calls, game };
}
async function start(own = LOOKS, opts = {}) {
  const sdk = hubMock.load(), hub = sdk.HubSDKMock.createMockHub({ ...(opts.features ? { features: opts.features } : {}), player: { name: 'kenji', ...(opts.guest ? { guest: true } : {}) } }), me = hub.player();
  me.matureOk = opts.matureOk !== false;
  own.forEach(id => me.give(id));
  const again = async () => panel(sdk, await visit(sdk, hub.page(GAME, { hash: await hub.enter(GAME) })));
  return { sdk, hub, me, again, p: await again() };
}

/** On, off, and still on after the next visit. */
async function wear() {
  const { hub, p, again } = await start();
  assert.strictEqual(p.look(), null, 'nothing is worn yet');
  assert.match(await p.open(), /Loading your items/);
  const text = p.screen();
  for (const line of [PUP, 'Follows you. It does not fight.', ROBE, 'Wear the robe.', GAVEL, 'Your weapon looks like the Gavel.', 'Marina Anchor', 'NOT YOURS YET']) assert.ok(text.includes(line), line + ' in ' + text);
  assert.ok(!/Spark|Gorilla|Racing Stripes/.test(text), 'nothing that has no use here and was not won here');
  await p.press(ROBE + ': put on');
  same(p.look(), { s: 0, weapon: false, robe: true, pet: false });
  await p.press(PUP + ': put on'); await p.press(GAVEL + ': put on');
  same(p.look(), { s: 0, weapon: true, robe: true, pet: true });
  assert.strictEqual(p.I.look(undefined), null, 'nobody plays on this device: nobody wears it');
  assert.ok(p.labels().includes(ROBE + ': take off'));
  // It holds in a server match: looks are no perks.
  p.app.role = 'banked';
  same(p.look(), { s: 0, weapon: true, robe: true, pet: true });

  // The next visit wears it from the first answer, before any inventory was read.
  const reads = hub.calls('inventory.get').length, next = await again();
  same(next.look(), { s: 0, weapon: true, robe: true, pet: true });
  assert.strictEqual(hub.calls('inventory.get').length, reads);
  await next.open();
  assert.match(await next.press(ROBE + ': take off'), /PUT IT ON/);
  same(next.look(), { s: 0, weapon: true, robe: false, pet: true });
  const off = hub.calls('loadout.equip').slice(-1)[0].body;
  same([off.target, off.slot, off.itemId], [GAME, 'outfit', null], 'nothing, on purpose');
  assert.ok(!JSON.stringify(next.game.progress.get()).match(/pup|robe|gavel/i), 'items are not in the progress');

  // By keys, from the robe's card: left is the gavel. OK takes it off, back closes.
  await next.key('l'); await next.key('ok');
  same(next.look(), { s: 0, weapon: false, robe: false, pet: true });
  assert.strictEqual(await next.key('back'), null, 'closed');
}

/** A title is no item to put on here: it is named, with the place where it is chosen. */
async function titles() {
  const { p } = await start([...LOOKS, 'fighter_duelist_title']);
  await p.open();
  for (const tall of [false, true]) { // held upright there is less room
    p.app.tall = tall;
    assert.ok(p.screen().includes('Title: Duelist. Titles are chosen in the plaza.'), p.screen());
    assert.ok(!p.labels().some(label => /Duelist/.test(label)), 'no button');
  }
  const none = (await start()).p;
  await none.open();
  assert.ok(!/title/i.test(none.screen()), none.screen());
}

/** An 18+ item is neither named nor drawn before the player has said that they are 18. */
async function mature() {
  const { me, p, again } = await start();
  await p.open(); await p.press(GAVEL + ': put on');
  assert.strictEqual(p.look().weapon, true);
  me.matureOk = false;
  // Taken back somewhere else while this page is open: the newest answer counts, not the one from the start.
  await p.open();
  assert.ok(!/gavel/i.test(p.screen()), p.screen());
  assert.ok(p.screen().includes(PUP));
  const minor = await again();
  assert.strictEqual(minor.look(), null);
  // Even when an answer names it.
  minor.game.state.worn = { weapon: 'pb_gavel', pet: 'pet_kennel_pup' };
  same(minor.look(), { s: 0, weapon: false, robe: false, pet: true });
  await minor.open();
  assert.ok(!/gavel/i.test(minor.screen()), minor.screen());
  assert.ok(minor.screen().includes(PUP));
}

/** The hub does not answer: the screen says so, and never shows an empty list for it. */
async function failures() {
  const { hub, p } = await start();
  hub.fail('inventory.get', 'timeout');
  await p.open();
  assert.match(p.screen(), /Could not load your items\. They are safe\./);
  await p.press('TRY AGAIN');
  assert.ok(p.screen().includes(PUP), p.screen());
  // Later it fails again: the last list stays, and says what it is.
  hub.fail('inventory.get', 'offline');
  await p.open();
  assert.ok(p.screen().includes(PUP)); assert.match(p.screen(), /This is your last list/);
  await p.open();
  assert.ok(!/last list/.test(p.screen()));
  // An answer that is lost, a refusal, and an item that is gone change nothing on screen.
  hub.fail('loadout.equip', 'timeout');
  await p.press(PUP + ': put on');
  assert.strictEqual(p.look(), null); assert.match(p.toasts.pop(), /Could not save that\. Try again\./);
  await p.press(PUP + ': put on');
  same(p.look(), { s: 0, weapon: false, robe: false, pet: true });
  const equip = p.game.link.sdk().equipItem;
  for (const [reason, said] of [['stale_seq', /somewhere else/], ['not_owned', /not yours any more/], ['bad_slot', /does not work here/]]) {
    p.game.link.sdk().equipItem = async () => ({ ok: false, reason, slots: {}, seq: 1 });
    await p.press(ROBE + ': put on');
    assert.match(p.toasts.pop(), said); assert.strictEqual(p.look().robe, false);
  }
  p.game.link.sdk().equipItem = equip;
  // Without a session the SDK answers at once, with an empty catalog. That is no list either.
  const read = p.game.link.sdk().getInventory;
  // Nor is a catalog of which the player owns nothing: every account has the starters.
  const defs = (await read.call(p.game.link.sdk())).defs;
  for (const known of [new Map(), defs]) {
    p.game.link.sdk().getInventory = async () => ({ catalogVersion: '', defs: known, items: [], shown: {} });
    await p.open();
    assert.ok(p.screen().includes(ROBE)); assert.ok(p.labels().some(l => l.startsWith(ROBE + ': put on'))); same(p.look(), { s: 0, weapon: false, robe: false, pet: true });
  }
  p.game.link.sdk().getInventory = read;
}

/** Nothing to wear for someone else, and what is not owned says how to get it. */
async function owned() {
  const { hub, p } = await start([]);
  await p.open();
  const before = hub.calls('loadout.equip').length;
  await p.press(PUP + ': how to get it');
  assert.match(p.toasts.pop(), /Free every dog in NOBU/);
  assert.strictEqual(hub.calls('loadout.equip').length, before, 'nothing is asked for it');
  const guest = await start(['pet_kennel_pup'], { guest: true });
  await guest.p.open(); await guest.p.press(PUP + ': put on');
  same(guest.p.look(), { s: 0, weapon: false, robe: false, pet: true }, 'guests use items too');
}

/** No session, an ended one, another player, and a hub from before the items. */
async function sessions() {
  const sdk = hubMock.load(), hub = sdk.HubSDKMock.createMockHub({ player: { name: 'kenji' } });
  const alone = panel(sdk, await visit(sdk, hub.page(GAME)));
  await alone.open();
  assert.match(alone.screen(), /Sign in to use your items/);
  await alone.key('ok');
  same(alone.calls, ['sign in']); same(hub.calls(), []);

  const { hub: live, p, again } = await start();
  await p.open(); await p.press(PUP + ': put on');
  await live.enter('sproto-arcade'); // this session ends, and the next change finds out
  await p.press(PUP + ': take off');
  assert.match(p.toasts.pop(), /session has ended\. Sign in again/);
  assert.strictEqual(p.game.state.ended, 'saved');
  const reads = live.calls('inventory.get').length;
  await p.open();
  assert.match(p.screen(), /session has ended/); assert.ok(p.labels().includes('SIGN IN')); assert.ok(!p.screen().includes(ROBE));
  assert.strictEqual(live.calls('inventory.get').length, reads, 'an ended session has nothing to read');
  assert.strictEqual(p.look().pet, true, 'the pup stays for the rest of this page');

  // Another player on this page never sees the first one's list.
  const swap = await again();
  await swap.open(); assert.ok(swap.screen().includes(PUP));
  swap.game.state.playerId = 'someone-else'; swap.game.state.items = false;
  assert.ok(!swap.screen().includes(PUP));

  const old = await start(LOOKS, { features: [] });
  assert.strictEqual(old.p.game.state.items, false);
  old.p.game.state.worn = { pet: 'pet_kennel_pup' };
  assert.strictEqual(old.p.look(), null);
}

/** Looks stay on this device: nothing that talks to other players or runs the match knows them. */
function local() {
  for (const file of ['net.js', 'net-hub.js', 'net-protocol.js', 'sim.js', 'combat.js', 'ai.js', 'progress.js']) {
    const code = fs.readFileSync(path.join(__dirname, '../public/js', file), 'utf8');
    assert.ok(!/CoopItems|\.worn\b|pet_kennel_pup|pb_gavel|warlock_robe/.test(code), file);
  }
}

async function main() {
  local();
  if (!hubMock.ok('items')) return;
  for (const part of [wear, titles, mature, failures, owned, sessions]) await part();
  console.log('items ok');
}
main().catch(err => { console.error(err); process.exit(1); });
