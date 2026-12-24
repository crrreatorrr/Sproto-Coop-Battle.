// A page of the game on the mock hub of tests/hub-mock.cjs, without a browser: the real hub-link.js and
// progress.js.
'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const P = require('../../public/js/progress.js');

const linkSource = ['hub-config.js', 'hub-link.js'].map(f => fs.readFileSync(path.join(__dirname, '../../public/js', f), 'utf8'));
const settle = async () => { for (let i = 0; i < 60; i++) await new Promise(resolve => setImmediate(resolve)); };
// Another realm's arrays and objects are never deepStrictEqual to ours.
const same = (a, b, message) => assert.deepStrictEqual(a === undefined ? a : JSON.parse(JSON.stringify(a)), b, message);

/** A page of the game on the mock hub's site, as a browser gives it to hub-link.js. */
function open(sdk, page, opts = {}) {
  const at = page.visit.location, seen = [], states = [], reloads = [], context = { console, URL, URLSearchParams, TextDecoder, atob, setTimeout, clearTimeout };
  context.window = context;
  vm.createContext(context);
  linkSource.forEach(code => vm.runInContext(code, context));
  const listeners = {};
  const progress = P.createStore({ storage: page.env.local, hubVisit: context.CoopHub.visitStarting(at.hash, page.env.session) });
  const own = {
    get protocol() { return 'https:'; }, hostname: at.host, get host() { return at.host; }, get pathname() { return at.pathname; },
    get search() { return at.search; }, get hash() { return at.hash; },
  };
  const loaded = {
    ...sdk.HubSDK,
    beginHubVisit: (game, env) => sdk.HubSDK.beginHubVisit(game, { ...env, session: page.env.session, now: page.env.now, referrer: page.visit.referrer }),
    createHubSdk: env => {
      const made = sdk.HubSDK.createHubSdk({ ...page.env, ...env, visit: { ...env.visit, referrer: page.visit.referrer } });
      if (opts.goTo) made.signIn = () => env.assign(opts.goTo);
      return made;
    },
  };
  const link = context.CoopHub.createSession({
    progress, location: own, config: { signIn: opts.signIn !== false }, local: page.env.local, session: page.env.session, tabId: 'tab',
    events: { addEventListener: (type, fn) => { (listeners[type] = listeners[type] || []).push(fn); }, removeEventListener() {} },
    readHash: () => at.hash, writeHash: hash => { at.hash = hash; },
    writeUrl: url => { const next = new URL(url, 'https://x'); at.pathname = next.pathname; at.search = next.search; at.hash = next.hash; },
    assign: url => page.env.assign(url), reload: () => reloads.push(1),
    onStart: kind => seen.push([kind, page.address()]),
    onChange: state => states.push({ kind: state.kind, ended: state.ended, message: state.message }),
    loadSdk: async () => (opts.noSdk ? null : loaded),
    release() {},
  });
  const fire = (type, event) => (listeners[type] || []).forEach(fn => fn(event));
  return { link, progress, page, seen, states, reloads, fire, state: link.state };
}
async function visit(sdk, page, opts) {
  const game = open(sdk, page, opts);
  await game.link.connect();
  await settle();
  return game;
}

module.exports = { open, visit, settle, same };
