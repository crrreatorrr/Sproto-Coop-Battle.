// Sign-in from the game, the way back, the import question and the end of a session, played with the
// real hub-link.js and progress.js on the hub SDK 0.17 and its mock hub (tests/hub-mock.cjs).
'use strict';
const assert = require('assert');
const hubMock = require('./hub-mock.cjs');
const { open, visit, settle, same } = require('./fixtures/hub-page.cjs');
const P = require('../public/js/progress.js');

const GAME = 'sproto-coop-battle';
const run = (stage, score, ticks, victory = false) => ({ stage, score, ticks, victory });
const clear = (store, ...stages) => stages.forEach(n => store.update(d => P.clearStage(d, n).data));

/** Alone, then SIGN IN, then the way back: the same place, the account, the question. */
async function signInAndImport() {
  const sdk = hubMock.load(), hub = sdk.HubSDKMock.createMockHub({ player: { name: 'kenji' } });
  const alone = await visit(sdk, hub.page(GAME, { search: '?room=ABCD', hash: '#x=1' }));
  assert.strictEqual(alone.state.kind, 'offline');
  assert.strictEqual(alone.link.canSignIn(), true);
  same(alone.seen, [], 'a page without a hub visit does not load the SDK');
  clear(alone.progress, 1, 2, 3, 4);
  alone.progress.update(d => P.recordRun(d, run(5, 1234, 9000)).data);
  same(hub.calls(), []);

  alone.fire('pageshow', { persisted: true });
  assert.strictEqual(alone.reloads.length, 0, 'a run on a page without the hub goes on');
  assert.strictEqual(await alone.link.signIn(), true);
  alone.fire('pageshow', { persisted: true });
  assert.strictEqual(alone.reloads.length, 1, 'Back from the sign-in: somebody may be signed in by now');
  const url = alone.page.left();
  assert.match(url, /^https:\/\/hub\.test\/hub\/#signin=sproto-coop-battle&state=[\w-]{43}$/, 'the sign-in page of our own hub');
  assert.strictEqual(alone.state.navigated, false, 'RETURN TO BAR still works when the player comes back with Back');

  const back = await visit(sdk, alone.page.reload(await hub.signIn(url)));
  assert.strictEqual(back.state.start, 'signed_in');
  same(back.seen, [['signed_in', `/${GAME}/?room=ABCD#x=1`]], 'the address is back, without the ticket, before the game reads it');
  assert.strictEqual(back.page.address(), `/${GAME}/?room=ABCD#x=1`);
  same([back.state.kind, back.state.label, back.link.canSignIn()], ['account', 'kenji', false]);
  // Nothing moves before the answer.
  same(back.progress.get(), P.blank());
  same(back.state.offer.summary, ['4 stages', 'your best run']);
  assert.strictEqual(back.state.offer.accountName, 'kenji');
  assert.strictEqual(hub.player().save(GAME).data, null);

  assert.strictEqual(await back.link.answerImport(true), 'imported');
  assert.strictEqual(back.state.offer, null);
  same(hub.player().save(GAME).data, { unlocked: 5, best: run(5, 1234, 9000) });
  assert.strictEqual(back.progress.get().unlocked, 5);
  assert.strictEqual(JSON.parse(back.page.env.local.getItem(P.KEY)).unlocked, 5, 'the device keeps its copy');
  for (const rpc of ['session.event', 'tickets.earn', 'score.submit']) assert.strictEqual(hub.calls(rpc).length, 0, 'an import sends no ' + rpc);

  const later = await visit(sdk, hub.page(GAME, { hash: await hub.enter(GAME) }));
  assert.strictEqual(later.state.offer, null, 'it asks once');
}

/** Something is saved while the store still reads the account: it goes up first, and then the question comes. */
async function savedWhileReading() {
  const sdk = hubMock.load(), hub = sdk.HubSDKMock.createMockHub();
  clear((await visit(sdk, hub.page(GAME))).progress, 1, 2);
  const game = open(sdk, hub.page(GAME, { hash: await hub.enter(GAME) }));
  const attach = game.progress.attach;
  game.progress.attach = (...args) => { const job = attach(...args); clear(game.progress, 3); return job; };
  await game.link.connect();
  await settle();
  assert.strictEqual(hub.player().save(GAME).data.unlocked, 4);
  assert.ok(game.state.offer, 'the question');
}

/** Closing the question asks again, "Not mine" does not, and a guest is never asked. */
async function otherAnswers() {
  const sdk = hubMock.load(), hub = sdk.HubSDKMock.createMockHub();
  clear((await visit(sdk, hub.page(GAME))).progress, 1);
  const enter = async player => visit(sdk, hub.page(GAME, { hash: await hub.enter(GAME, { player }) }));
  const first = await enter();
  same(first.state.offer.summary, ['1 stage']);
  await first.link.answerImport(null);
  assert.strictEqual(first.state.offer, null);
  const second = await enter();
  assert.ok(second.state.offer, 'closed without an answer: the next visit asks again');
  await second.link.answerImport(false);
  assert.strictEqual((await enter()).state.offer, null, 'Not mine is remembered on this device');
  same(second.progress.get(), P.blank());

  hub.player('visitor').guest = true;
  const guest = await enter('visitor');
  same([guest.state.kind, guest.state.label, guest.state.offer, guest.link.canSignIn()], ['guest', 'GUEST', null, true]);

  // The save could not be read: the account only looks empty.
  hub.fail('save.get', 'offline', 9);
  hub.player('late').name = 'late';
  assert.strictEqual((await enter('late')).state.offer, null);
}

/** Cancelled, refused, a stray state, and a hub that is not there. */
async function otherWaysBack() {
  const sdk = hubMock.load(), hub = sdk.HubSDKMock.createMockHub();
  const alone = await visit(sdk, hub.page(GAME, { search: '?room=WXYZ' }));
  clear(alone.progress, 2);
  await alone.link.signIn();
  const back = await visit(sdk, alone.page.reload(await hub.signIn(alone.page.left(), { cancel: true })));
  same([back.state.start, back.state.kind, back.state.message, back.page.address()], ['cancelled', 'offline', '', `/${GAME}/?room=WXYZ`]);
  same(back.progress.owner(), { kind: 'device' });
  assert.strictEqual(back.progress.get().unlocked, 3, 'the device copy is on screen again');

  const ticket = await hub.enter(GAME), used = hub.calls('authenticateCustom').length;
  const refused = await visit(sdk, hub.page(GAME, { hash: ticket, referrer: 'https://evil.example/' }));
  same([refused.state.start, refused.state.kind, refused.page.address()], ['refused', 'offline', `/${GAME}/`]);
  assert.match(refused.state.message, /did not come from the hub/);
  assert.strictEqual(hub.calls('authenticateCustom').length, used, 'nobody redeems it');

  const stray = await visit(sdk, hub.page(GAME, { hash: '#state=abc&x=1' }));
  same([stray.state.kind, stray.page.address()], ['offline', `/${GAME}/#x=1`]);

  // Whatever address the SDK would open, only the sign-in page of our own hub is followed.
  for (const url of ['https://evil.example/hub/#signin=sproto-coop-battle&state=x', 'https://hub.test.evil.example/hub/#signin=sproto-coop-battle&state=x', 'https://hub.test/hub/#signin=sproto-arcade&state=x', 'https://hub.test/hub/#from=sproto-coop-battle']) {
    const page = hub.page(GAME);
    await (await visit(sdk, page, { goTo: url })).link.signIn();
    assert.match(page.left(), /^https:\/\/hub\.test\/hub\/(#from=sproto-coop-battle)?$/, url);
  }

  // No SDK to clean up after the hub: the address is still the player's own.
  const alone2 = await visit(sdk, hub.page(GAME, { hash: '#signin=cancelled&state=abc&x=1' }), { noSdk: true });
  assert.strictEqual(alone2.page.address(), `/${GAME}/#x=1`);

  const dark = await visit(sdk, hub.page(GAME), { noSdk: true });
  assert.strictEqual(await dark.link.signIn(), false);
  same([dark.state.message, dark.page.left()], ['Hub unavailable', null]);
}

/** Every ending. After a sign-out nothing more goes to the hub, and what is played waits for the same player. */
async function endings() {
  for (const how of ['expired', 'superseded', 'signed_out']) {
    const sdk = hubMock.load(), hub = sdk.HubSDKMock.createMockHub();
    const game = await visit(sdk, hub.page(GAME, { hash: await hub.enter(GAME) }));
    clear(game.progress, 1);
    await game.progress.flush();
    if (how === 'expired') hub.advance(6 * 3600000 + 60000);
    if (how === 'superseded') await hub.enter('sproto-arcade');
    if (how === 'signed_out') await hub.plaza().rpc('account.sign_out', {});
    game.states.length = 0;
    await game.link.reportStageClear(0, false, 'run-' + how); // the call that finds out
    await settle();
    const over = how === 'signed_out';
    assert.strictEqual(game.state.ended, over ? 'device' : 'saved', how);
    assert.strictEqual(game.states.filter((s, i, all) => s.ended && !(all[i - 1] || {}).ended).length, 1, how + ': said once');
    assert.strictEqual(game.link.canSignIn(), true);
    // At once and for good, not only when the session watch looks again.
    same(game.states.filter(s => s.kind !== (over ? 'offline' : 'account') && s.ended), [], how);
    same([game.state.kind, game.progress.owner().kind], [over ? 'offline' : 'account', 'account'], how);
    game.link.checkSession();
    assert.strictEqual(game.state.kind, over ? 'offline' : 'account', how);
    assert.strictEqual(game.state.playerId, over ? null : hub.player().id, how + ': a server match goes on under the same player');
    clear(game.progress, 2);
    await game.progress.flush();
    same(game.progress.owner().kind, 'account', how);
    assert.strictEqual(game.progress.get().unlocked, 3, how + ': the screen keeps it');
    assert.strictEqual(hub.player().save(GAME).data.unlocked, over ? 2 : 3, how + (over ? ': nothing more is saved to the account' : ': saves go on'));

    // SIGN IN from here, and the session counts again.
    await game.link.signIn();
    const back = await visit(sdk, game.page.reload(await hub.signIn(game.page.left())));
    same([back.state.kind, back.state.ended], ['account', ''], how);
    await settle();
    same([back.progress.get().unlocked, hub.player().save(GAME).data.unlocked, back.state.offer], [3, 3, null], how + ': it is the account\'s again');
  }
  // A page that loads after the sign-out: said once, and the page is this device's.
  const sdk = hubMock.load(), hub = sdk.HubSDKMock.createMockHub();
  const game = await visit(sdk, hub.page(GAME, { hash: await hub.enter(GAME) }));
  await hub.plaza().rpc('account.sign_out', {});
  const late = await visit(sdk, game.page.reload());
  same([late.state.ended, late.state.kind, late.progress.owner().kind], ['loaded', 'offline', 'device']);
}

/** An older hub, without any of the new features: today's visit, and no question. */
async function olderHub() {
  const sdk = hubMock.load(), hub = sdk.HubSDKMock.createMockHub({ features: [] });
  clear((await visit(sdk, hub.page(GAME))).progress, 3);
  const game = await visit(sdk, hub.page(GAME, { hash: await hub.enter(GAME) }));
  same([game.state.playerId, game.state.offer, game.state.ended], [hub.player().id, null, '']);
  same(game.progress.get(), P.blank());
}

async function main() {
  if (!hubMock.ok('hub sign-in')) return;
  await signInAndImport();
  await savedWhileReading();
  await otherAnswers();
  await otherWaysBack();
  await endings();
  await olderHub();
  console.log('hub sign-in ok');
}
main().then(() => process.exit(0), err => { console.error(err); process.exit(1); });
