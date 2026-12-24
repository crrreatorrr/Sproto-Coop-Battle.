// The Marina Anchor through hub-link.js, on the hub SDK 0.17 and its mock hub: what is sent, what waits
// on this device, and what the game is told. What the player reads is in tests/browser-anchor.cjs.
// Node has no IndexedDB, and the mock keeps the SDK's reports itself, so no line here calls one saved.
'use strict';
const assert = require('assert');
const hubMock = require('./hub-mock.cjs');
const { visit, settle, same } = require('./fixtures/hub-page.cjs');

const GAME = 'sproto-coop-battle', ANCHOR = 'marina_anchor', KEY = 'coop.stage_clear:1:';
async function start(player = {}) {
  const sdk = hubMock.load(), hub = sdk.HubSDKMock.createMockHub({ player: { name: 'kenji', ...player } });
  const enter = async () => visit(sdk, hub.page(GAME, { hash: await hub.enter(GAME) }));
  const sent = () => Array.from(hub.calls('session.event'), c => c.body.key);
  return { sdk, hub, enter, sent, owns: () => Array.from(hub.player().relics).filter(id => id === ANCHOR).length };
}
const quiet = async run => { const warn = console.warn; console.warn = () => {}; try { return await run(); } finally { console.warn = warn; } };
const NO_ANSWER = 'The hub did not answer.', SIGN_IN = 'Sign in to earn the Marina Anchor.';
const clear = (game, run, god) => quiet(() => game.link.reportStageClear(0, !!god, run));
/** The page asks the hub again, as the next visit does. */
const reload = async game => { await quiet(() => game.link.sdk().init(GAME)); await settle(); };

/** A clear pays once, however often it is reported; a second run finds it owned. */
async function once() {
  const { hub, enter, sent, owns } = await start();
  const game = await enter();
  const [first, twice] = await Promise.all([clear(game, 'r1'), clear(game, 'r1')]);
  assert.strictEqual(first.granted, ANCHOR);
  assert.strictEqual(twice, first, 'one report for one run');
  assert.deepStrictEqual(sent(), [KEY + 'r1']);
  const words = [], say = granted => game.link.announceEarned(e => words.push(e.text), granted);
  assert.strictEqual(await say([ANCHOR]), true);
  assert.match(words.join('|'), /^You earned Marina Anchor\. Use it in [^|]*Sproto Duel[^|]*\.$/);
  const second = await clear(game, 'r2', true);
  assert.ok(second && !second.granted, 'owned already');
  assert.deepStrictEqual(sent(), [KEY + 'r1', KEY + 'r2']);
  same(Array.from(hub.calls('session.event'), c => c.body.data), [{ stage: 1, godMode: false }, { stage: 1, godMode: true }]);
  assert.strictEqual(owns(), 1);
  assert.strictEqual(hub.calls('tickets.earn').length, 0);
}

/** God Mode pays as well, and so does a guest. */
async function godAndGuest() {
  for (const player of [{}, { guest: true }]) {
    const { enter, owns } = await start(player);
    assert.strictEqual((await clear(await enter(), 'g', true)).granted, ANCHOR);
    assert.strictEqual(owns(), 1);
  }
}

/** The hub gave it, and the answer was lost: the same key goes out again, and nothing is given twice. */
async function lostAnswer() {
  for (const [how, given] of [['lost_answer', 1], ['offline', 0], ['timeout', 0], [{ error: 'rpc_failed', status: 500 }, 0]]) {
    const { hub, enter, sent, owns } = await start();
    const game = await enter();
    hub.fail('session.event', how);
    same(await clear(game, 'r1'), { waits: NO_ANSWER, had: false }, String(how));
    assert.strictEqual(owns(), given);
    await reload(game);
    assert.deepStrictEqual(sent(), [KEY + 'r1', KEY + 'r1'], 'the same key');
    assert.strictEqual(owns(), 1);
    await reload(game);
    assert.strictEqual(sent().length, 2, 'delivered: not sent again');
    same((await clear(game, 'r2')).granted, undefined);
  }
  // A final no is not "saved".
  const { hub, enter } = await start();
  const game = await enter();
  hub.fail('session.event', { error: 'invalid_event' });
  assert.strictEqual(await clear(game, 'r1'), null);
}

/** The session ends in the middle of the run. The clear waits on this device and arrives with the next sign-in. */
async function afterTheEnd() {
  const { hub, enter, owns } = await start();
  const game = await enter();
  await hub.enter('sproto-arcade'); // the player opened another game: this session is over
  same(await clear(game, 'finds-out'), { waits: SIGN_IN, had: false });
  await settle();
  assert.strictEqual(game.state.ended, 'saved');
  same(await clear(game, 'after'), { waits: SIGN_IN, had: false }, 'known to be over, and still kept');
  assert.strictEqual(owns(), 0);
  await enter();
  await settle();
  assert.strictEqual(owns(), 1, 'the next session brings it');

  // Whoever has it already is not told that it waits.
  const has = await start();
  hub.player();
  const one = await has.enter();
  assert.strictEqual((await clear(one, 'r1')).granted, ANCHOR);
  await has.hub.enter('sproto-arcade');
  same(await clear(one, 'r2'), { waits: SIGN_IN, had: true }, 'earned on this page');
  const two = await has.enter();
  await has.hub.enter('sproto-arcade');
  same(await clear(two, 'r3'), { waits: SIGN_IN, had: true }, 'earned on an earlier page');
}

/** Opened on its own: nothing is sent, and nothing is stored for a later sign-in. */
async function alone() {
  const { sdk, hub, sent, enter, owns } = await start();
  const game = await visit(sdk, hub.page(GAME, {}));
  assert.strictEqual(game.state.kind, 'offline');
  assert.strictEqual(await clear(game, 'solo'), null);
  assert.strictEqual(await game.link.announceEarned(() => assert.fail('nothing was earned'), [ANCHOR]), false);
  await enter();
  await settle();
  assert.deepStrictEqual(sent(), []);
  assert.strictEqual(owns(), 0);
}

/** A page that loads after a sign-out knows no player: nothing is kept, and the game does not say so. */
async function afterSignOut() {
  const { sdk, hub, enter, sent, owns } = await start();
  const game = await enter();
  await hub.plaza().rpc('account.sign_out', {});
  const late = await visit(sdk, game.page.reload());
  same([late.state.ended, late.state.kind, late.link.canSignIn()], ['loaded', 'offline', true]);
  assert.strictEqual(await clear(late, 'r1'), null);
  await enter();
  await settle();
  same([sent(), owns()], [[], 0]);
}

/** The session is good and only the profile did not load: the clear pays all the same. */
async function noProfile() {
  const { hub, enter, owns } = await start();
  hub.fail('profile.get', 'offline', 4);
  const game = await quiet(enter);
  assert.strictEqual(game.state.kind, 'error');
  await clear(game, 'r1');
  hub.fail('profile.get', 'offline', 0);
  await quiet(enter);
  await settle();
  assert.strictEqual(owns(), 1);
}

/** A server match: the hub's server gives the Relic, and the page only reads what it got. */
async function serverMatch() {
  const { hub, enter, sent } = await start();
  const game = await enter();
  const words = [], asked = game.link.announceEarned(e => words.push(e.def.id));
  hub.player().give(ANCHOR);
  assert.strictEqual(await asked, true);
  assert.deepStrictEqual(words, [ANCHOR]);
  assert.deepStrictEqual(sent(), []);
  await game.link.announceEarned(e => words.push(e.def.id));
  assert.deepStrictEqual(words, [ANCHOR], 'said once');
}

/** An older hub has no items: the game says it in its own words. */
async function olderHub() {
  const sdk = hubMock.load(), hub = sdk.HubSDKMock.createMockHub({ features: [], player: { name: 'kenji' } });
  const game = await visit(sdk, hub.page(GAME, { hash: await hub.enter(GAME) }));
  assert.strictEqual((await clear(game, 'r1')).granted, ANCHOR);
  assert.strictEqual(await game.link.announceEarned(() => assert.fail('no catalog'), [ANCHOR]), false);
}

if (hubMock.ok('anchor')) (async () => {
  for (const part of [once, godAndGuest, lostAnswer, afterTheEnd, afterSignOut, noProfile, alone, serverMatch, olderHub]) await part();
  console.log('anchor ok');
})().catch(err => { console.error(err); process.exit(1); });
