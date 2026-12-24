// A whole hub visit with the vendored SDK's live client (not its mock) against a small stand-in for
// the hub's Nakama: sign-in, guest, a ticket without an answer, a refused ticket, a visit that ends,
// one Relic per clear without IndexedDB, and the save on exit.
'use strict';

const assert = require('assert');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const { createIndexedDb } = require('./fixtures/indexed-db.cjs');
const { files } = require('./hub-mock.cjs'); // the vendored SDK, or the one of COOP_HUB_SDK

const root = path.join(__dirname, '..');
const P = require(path.join(root, 'public', 'js', 'progress.js'));
vm.runInThisContext(fs.readFileSync(path.join(root, 'public/js/hub-link.js'), 'utf8'), { filename: 'hub-link.js' });
const CoopHub = globalThis.CoopHub;
const HOUR = 3600000;

function memory() {
  const map = new Map();
  return { getItem: k => (map.has(k) ? map.get(k) : null), setItem: (k, v) => { map.set(k, String(v)); }, removeItem: k => { map.delete(k); } };
}
function pageEvents() {
  const map = new Map();
  return {
    addEventListener(type, fn) { map.set(type, (map.get(type) || []).concat(fn)); },
    removeEventListener(type, fn) { map.set(type, (map.get(type) || []).filter(f => f !== fn)); },
    fire(type, more) { (map.get(type) || []).forEach(fn => fn({ type, ...more })); },
  };
}

function createHub() {
  const hub = { now: Date.now(), tickets: new Map(), saves: new Map(), events: new Map(), relics: new Map(), calls: [], fault: null, refresh: 'ok' };
  let serial = 0;
  const token = (uid, usn) => 'h.' + Buffer.from(JSON.stringify({ uid, usn, exp: Math.floor((hub.now + 2 * HOUR) / 1000), n: ++serial, vrs: { sid: 'sid-' + uid, game: CoopHub.GAME_ID, ranked: '1' } })).toString('base64url') + '.s';
  const answer = (status, body) => ({ ok: status < 300, status, text: async () => (body === '' ? '' : JSON.stringify(body)) });
  hub.ticket = (id, uid, usn) => { hub.tickets.set(id, { uid, usn }); return '#t=' + id; };
  hub.count = id => hub.calls.filter(c => c.id === id).length;
  hub.fetch = async (url, init) => {
    const { pathname } = new URL(url);
    const body = JSON.parse(init.body || '{}');
    const id = pathname.replace(/^\/v2\/(rpc\/)?/, '');
    hub.calls.push({ id, body, keepalive: !!init.keepalive });
    const fault = hub.fault && hub.fault(id);
    if (fault === 'offline') throw new TypeError('fetch failed');
    if (fault && fault.error) return answer(200, fault);
    if (fault) return answer(fault, fault === 200 ? '' : { message: 'down' });
    if (id === 'account/authenticate/custom') {
      const row = hub.tickets.get(body.id.slice(2));
      if (!row || row.used) return answer(401, { message: 'refused' });
      row.used = true;
      return answer(200, { token: token(row.uid, row.usn), refresh_token: 'r.' + row.uid + '.' + (row.usn || '') });
    }
    if (id === 'account/session/refresh') {
      if (hub.refresh !== 'ok') return answer(401, { message: 'refused' });
      const [, uid, usn] = body.token.split('.');
      return answer(200, { token: token(uid, usn), refresh_token: body.token });
    }
    const who = JSON.parse(Buffer.from(init.headers.Authorization.split('.')[1], 'base64url').toString());
    if (who.exp * 1000 <= hub.now) return answer(401, { message: 'expired' });
    const save = hub.saves.get(who.uid);
    if (id === 'profile.get') return answer(200, { playerId: who.uid, ranked: true, relics: hub.relics.get(who.uid) || [], effects: {}, ticketsCapLeft: 0, serverTime: hub.now });
    if (id === 'save.get') return answer(200, save ? { data: save.data, updatedAt: 1, version: save.version } : { data: null, updatedAt: 0 });
    if (id === 'save.put') {
      if (body.ifVersion !== undefined && body.ifVersion !== (save ? save.version : '')) return answer(200, { error: 'save_conflict', message: 'changed', data: save && save.data, version: save && save.version });
      const next = { data: body.data, version: 'v' + (++serial) };
      hub.saves.set(who.uid, next);
      return answer(200, { data: next.data, updatedAt: 1, version: next.version });
    }
    if (id === 'session.event') {
      const key = who.uid + ':' + body.key;
      if (!hub.events.has(key)) {
        hub.events.set(key, body);
        hub.relics.set(who.uid, ['marina_anchor']);
      }
      return answer(200, { granted: 'marina_anchor' });
    }
    return answer(200, id === 'tickets.balance' ? { balance: 12 } : {});
  };
  return hub;
}

// One tab. `tab` keeps the storage and the address between page loads; `idb` is the browser's IndexedDB,
// and `sdkIdb` what the SDK gets of it when that is not the same.
function openTab() { return { local: memory(), session: memory(), hash: '' }; }
async function load(hub, tab, quiet) {
  const context = { console: quiet ? { warn() {}, log() {}, error() {} } : console, crypto, TextEncoder, TextDecoder, URL, URLSearchParams, atob, btoa, performance, setTimeout, clearTimeout, queueMicrotask, AbortController, fetch: hub.fetch };
  context.window = context.self = context.globalThis = context;
  globalThis.indexedDB = tab.idb;
  context.indexedDB = 'sdkIdb' in tab ? tab.sdkIdb : tab.idb;
  vm.createContext(context);
  vm.runInContext(fs.readFileSync(files.sdk, 'utf8'), context, { filename: 'hub-sdk.iife.js' });
  const progress = P.createStore({ storage: tab.local, hubVisit: CoopHub.visitStarting(tab.hash, tab.session) });
  const events = pageEvents(), assigned = [], reloads = [];
  const link = CoopHub.createSession({
    progress, events, local: tab.local, session: tab.session, now: () => hub.now,
    location: { protocol: 'https:', hostname: 'play.example.com', hash: tab.hash }, config: {},
    readHash: () => tab.hash, writeHash: h => { tab.hash = h; }, assign: url => assigned.push(url), reload: () => reloads.push(1),
    loadSdk: async () => ({
      HUB_OUTBOX_DB_SCOPED: context.HubSDK.HUB_OUTBOX_DB_SCOPED,
      rewardWaits: context.HubSDK.rewardWaits, // from 0.17 on, as the next one
      waitingText: context.HubSDK.waitingText,
      createProgressStore: context.HubSDK.createProgressStore,
      createHubSdk: env => context.HubSDK.createHubSdk(Object.assign({}, env, { useMock: false, serverUrl: 'http://hub.test', serverKey: 'k', local: tab.local, session: tab.session, now: () => hub.now, requestTimeoutMs: 40, releasePointer() {} })),
    }),
  });
  await link.connect();
  return { link, progress, events, assigned, reloads, state: link.state };
}
const until = async (what, done) => { for (let i = 0; i < 400; i++) { if (done()) return; await new Promise(r => setTimeout(r, 5)); } throw new Error('never: ' + what); };
const AUTH = 'account/authenticate/custom', REFRESH = 'account/session/refresh';

async function main() {
  { // An account and a guest sign in; the ticket is spent once and leaves the address.
    for (const [usn, kind, label] of [['ken', 'account', 'ken'], ['QwErTyUiOp', 'guest', 'GUEST']]) {
      const hub = createHub(), tab = openTab();
      tab.hash = hub.ticket('one', 'p1', usn);
      const page = await load(hub, tab);
      assert.deepStrictEqual([page.state.kind, page.state.label, page.state.message, tab.hash], [kind, label, '', '']);
      await until('the balance', () => page.state.balance === 12);
      assert.strictEqual(hub.count(AUTH), 1);
      const reloaded = await load(hub, tab);
      assert.deepStrictEqual([reloaded.state.kind, reloaded.state.playerId], [kind, 'p1'], 'a reload goes on with the visit');
      page.link.leave(); reloaded.link.leave();
    }
  }
  { // The first try gets no answer or a 503: the ticket is tried once more, and the visit starts.
    for (const how of ['offline', 503]) {
      const hub = createHub(), tab = openTab();
      tab.hash = hub.ticket('one', 'p1', 'ken');
      let failed = 0;
      hub.fault = id => (id === AUTH && !failed++ ? how : null);
      const page = await load(hub, tab);
      assert.deepStrictEqual([page.state.kind, page.state.ticketError, page.state.message, tab.hash], ['account', '', '', '']);
      page.link.leave();
    }
  }
  { // The hub stays away: play goes on alone, the ticket stays in the address, a reload uses it.
    for (const how of ['offline', 503]) {
      const hub = createHub(), tab = openTab();
      tab.hash = hub.ticket('one', 'p1', 'ken');
      hub.fault = () => how;
      const page = await load(hub, tab);
      assert.deepStrictEqual([page.state.kind, page.state.playable, page.state.message, tab.hash], ['offline', true, 'Hub unavailable. Reload to try again', '#t=one']);
      assert.strictEqual(hub.count(AUTH), 2);
      hub.fault = null;
      const again = await load(hub, tab);
      assert.deepStrictEqual([again.state.kind, again.state.playerId, tab.hash], ['account', 'p1', '']);
      again.link.leave();
    }
  }
  { // A hub that hangs holds the start for one time limit, not two.
    const hub = createHub(), tab = openTab(), real = hub.fetch;
    tab.hash = hub.ticket('one', 'p1', 'ken');
    hub.fetch = (url, init) => (url.includes('authenticate') ? (hub.calls.push({ id: AUTH }), new Promise(() => {})) : real(url, init));
    const page = await load(hub, tab);
    assert.strictEqual(hub.count(AUTH), 1);
    assert.deepStrictEqual([page.state.kind, page.state.message, tab.hash], ['offline', 'Hub did not answer. Reload to try again', '#t=one']);
  }
  { // A refused ticket that may be another player's does not go on as the player this tab held.
    const hub = createHub(), tab = openTab();
    tab.hash = hub.ticket('one', 'p1', 'ken');
    await load(hub, tab);
    tab.hash = '#t=refused';
    const page = await load(hub, tab);
    assert.deepStrictEqual([page.state.kind, page.state.playerId, page.state.message, tab.hash], ['offline', null, 'Hub ticket was not accepted', '']);
  }
  { // The computer slept past the token: the visit is renewed. Refused, it ends and says so.
    const hub = createHub(), tab = openTab();
    tab.hash = hub.ticket('one', 'p1', 'ken');
    const page = await load(hub, tab, true);
    await until('the first sync', () => page.progress.sync() === 'synced');
    hub.now += 3 * HOUR;
    hub.fault = () => 'offline';
    page.events.fire('focus');
    await new Promise(r => setTimeout(r, 20));
    assert.strictEqual(page.state.kind, 'account', 'no connection yet: the visit stays');
    hub.fault = null;
    page.events.fire('focus');
    await until('the renewal', () => page.link.sdk().getSession().expiresAt > hub.now);
    await new Promise(r => setTimeout(r, 5));
    assert.strictEqual(page.state.kind, 'account');
    hub.now += 3 * HOUR;
    hub.refresh = 'refused';
    page.progress.update(d => P.clearStage(d, 4).data);
    page.progress.flush();
    await until('the end of the visit', () => page.state.kind === 'offline');
    // Its clear is this account's, and the next visit brings it to the cloud. SDK 0.17 knows that the player
    // was signed out: the game shows its words, and the page stays on the player's own copy. Before, the
    // page said it itself and went back to this device's progress, which the clear is not mixed into.
    assert.deepStrictEqual([page.state.message, page.state.ended, page.progress.owner().kind, page.progress.get().unlocked],
      page.link.sdk().onSessionState ? ['', 'device', 'account', 5] : ['Hub visit ended. Re-enter from the hub to save', '', 'device', 1]);
    hub.refresh = 'ok';
    tab.hash = hub.ticket('two', 'p1', 'ken');
    const next = await load(hub, tab);
    await until('the merge', () => (hub.saves.get('p1') || { data: {} }).data.unlocked === 5);
    next.link.leave();
  }
  { // Back at the tab after that sleep, and the hub refuses the renewal: the visit is over and the page says so
    // now, not after the next stage. A hub that is only busy has refused nothing.
    for (const [status, over] of [[401, true], [403, true], [400, true], [429, false], [503, false]]) {
      const hub = createHub(), tab = openTab();
      tab.hash = hub.ticket('one', 'p1', 'ken');
      const page = await load(hub, tab, true);
      await until('the balance', () => page.state.balance === 12);
      hub.now += 3 * HOUR;
      hub.fault = id => (id === REFRESH ? status : null);
      page.events.fire('focus');
      await until('the renewal is asked for', () => hub.count(REFRESH) === 1);
      await new Promise(r => setTimeout(r, 20));
      assert.deepStrictEqual([page.state.kind, page.state.label, page.state.playerId, page.state.balance, page.state.message],
        over ? ['offline', 'OFFLINE', null, null, 'Hub session expired'] : ['account', 'ken', 'p1', 12, ''], 'renewal answered ' + status);
      page.link.leave();
    }
  }
  { // Without IndexedDB (none exists here) a clear still pays its Relic, once, over lost and empty answers.
    const hub = createHub(), tab = openTab();
    tab.hash = hub.ticket('one', 'p1', 'ken');
    const page = await load(hub, tab, true);
    let bad = 0;
    hub.fault = id => (id === 'session.event' && !bad++ ? 200 : null); // an empty 200 is no receipt
    const warn = console.warn; console.warn = () => {};
    try { await page.link.reportStageClear(0, false, 'run-1'); } finally { console.warn = warn; }
    await page.link.reportStageClear(0, false, 'run-1');
    assert.strictEqual(hub.events.size, 0);
    await page.link.sdk().init(CoopHub.GAME_ID); // the page's next init sends what was kept
    assert.strictEqual(hub.events.size, 1);
    assert.deepStrictEqual([...new Set(hub.calls.filter(c => c.id === 'session.event').map(c => c.body.key))], ['coop.stage_clear:1:run-1']);
    await page.link.sdk().init(CoopHub.GAME_ID);
    assert.strictEqual(hub.count('session.event'), 2, 'delivered: not sent again');
    page.link.leave();
  }
  { // A clear without an answer is called saved only when the next page really finds it. Where the browser
    // refuses IndexedDB the SDK has it in this page's memory alone.
    const blocked = { open() { throw new Error('SecurityError'); } }, unused = createIndexedDb(), used = createIndexedDb();
    const otherRow = idb => new Promise(done => { const ask = idb.open('hub-outbox-scoped'); ask.onsuccess = () => { ask.result.transaction('writes').objectStore('writes').put({ key: 'coop.stage_clear:1:run-0' }).onsuccess = done; ask.result.close(); }; });
    for (const [name, storage, stored] of [['kept', { idb: used }, true], ['another report waits', { idb: used, sdkIdb: undefined }, false], ['none', {}, false], ['blocked', { idb: blocked }, false], ['not by the SDK', { idb: unused, sdkIdb: undefined }, false]]) {
      const hub = createHub(), tab = Object.assign(openTab(), storage);
      tab.hash = hub.ticket('one', 'p1', 'ken');
      if (name === 'another report waits') await otherRow(used);
      const page = await load(hub, tab, true);
      hub.fault = id => (id === 'session.event' ? 'offline' : null);
      const warn = console.warn; console.warn = () => {};
      let told;
      try { told = await page.link.reportStageClear(0, false, 'run-1'); } finally { console.warn = warn; }
      assert.deepStrictEqual({ ...told }, { waits: 'The hub did not answer.' + (stored ? ' Your Marina Anchor is saved and will be sent again.' : ''), had: false }, name);
      hub.fault = null;
      page.link.leave();
      tab.hash = hub.ticket('two', 'p1', 'ken');
      const next = await load(hub, tab, true);
      assert.strictEqual(hub.events.size, stored ? 1 : 0, name + ': what the next page sends');
      next.link.leave();
    }
    // A connection that stays open would block the SDK's next change to its database.
    const broken = createIndexedDb();
    await new Promise(done => { const ask = broken.open('hub-outbox-scoped'); ask.onupgradeneeded = () => {}; ask.onsuccess = () => { ask.result.close(); done(); }; });
    for (const [idb, reads] of [[broken, 'a database without the store'], [used, 'a read']]) {
      const hub = createHub(), tab = Object.assign(openTab(), { idb, sdkIdb: undefined });
      tab.hash = hub.ticket('one', 'p1', 'ken');
      const page = await load(hub, tab, true), before = idb.connections;
      hub.fault = id => (id === 'session.event' ? 'offline' : null);
      const warn = console.warn; console.warn = () => {};
      try { await page.link.reportStageClear(0, false, 'run-1'); } finally { console.warn = warn; }
      assert.strictEqual(idb.connections, before, reads + ' leaves nothing open');
      page.link.leave();
    }
    assert.deepStrictEqual(unused.names(), [], 'looking for the report makes no database: the SDK would find it without its store');
  }
  { // The hub did answer, but not now: the clear waits all the same. From SDK 0.17 on the line does not blame the connection.
    for (const idb of [createIndexedDb(), undefined]) {
      const hub = createHub(), tab = Object.assign(openTab(), { idb });
      tab.hash = hub.ticket('one', 'p1', 'ken');
      const page = await load(hub, tab, true);
      hub.fault = id => (id === 'session.event' ? { error: 'rate_limited', message: 'later' } : null);
      const warn = console.warn; console.warn = () => {};
      let told;
      try { told = await page.link.reportStageClear(0, false, 'run-1'); } finally { console.warn = warn; }
      const notYet = 'The hub could not take your Marina Anchor yet.';
      assert.deepStrictEqual({ ...told }, { waits: !idb ? notYet : page.link.sdk().onSessionState ? 'Your Marina Anchor is saved and will be sent again.' : notYet + ' It is saved and will be sent again.', had: false });
      page.link.leave();
    }
  }
  { // The browser's Back shows the page as it was, with a player who may have gone: it loads again. A page
    // that never had to do with the hub is as it was, and its run goes on.
    for (const [name, ticket, leaves, reloads] of [['a visit', true, false, 1], ['after RETURN TO BAR', true, true, 1], ['on its own', false, false, 0]]) {
      const hub = createHub(), tab = openTab();
      if (ticket) tab.hash = hub.ticket('one', 'p1', 'ken');
      const page = await load(hub, tab, true);
      if (leaves) page.link.leave();
      page.events.fire('pageshow', { persisted: false });
      assert.strictEqual(page.reloads.length, 0, name + ': an ordinary load');
      page.events.fire('pageshow', { persisted: true });
      assert.strictEqual(page.reloads.length, reloads, name);
      page.link.leave();
    }
  }
  { // RETURN TO BAR right after a clear: one save, before the session closes, then the hub.
    const hub = createHub(), tab = openTab();
    tab.hash = hub.ticket('one', 'p1', 'ken');
    const page = await load(hub, tab);
    await until('the first sync', () => page.progress.sync() === 'synced');
    hub.calls.length = 0;
    page.progress.update(d => P.clearStage(d, 6).data);
    page.link.leave();
    page.events.fire('pagehide');
    await until('the save', () => hub.saves.has('p1') && hub.count('session.close') === 1);
    assert.deepStrictEqual(hub.calls.map(c => [c.id, c.keepalive]), [['save.put', true], ['session.close', true]]);
    assert.strictEqual(hub.saves.get('p1').data.unlocked, 7);
    assert.deepStrictEqual(page.assigned, ['https://example.com/hub/#from=sproto-coop-battle']);
  }
  { // No hub at all: nothing is asked of it, and progress stays in this browser.
    const hub = createHub(), tab = openTab();
    const page = await load(hub, tab);
    page.progress.update(d => P.clearStage(d, 2).data);
    assert.deepStrictEqual([page.state.kind, page.state.message, hub.calls.length], ['offline', '', 0]);
    assert.strictEqual(JSON.parse(tab.local.getItem(P.KEY)).unlocked, 3);
  }
  console.log('hub visit ok');
  process.exit(0); // the SDK's renewal timers are hours away
}
main().catch(err => { console.error(err); process.exit(1); });
