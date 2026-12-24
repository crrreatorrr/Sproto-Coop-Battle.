// A browser page on the mock hub of tests/hub-mock.cjs. The mock lives in this process, so it stays
// while the page goes to the hub and comes back; the page's SDK reaches it through one exposed function.
'use strict';
const fs = require('fs');
const hubMock = require('../hub-mock.cjs');

// Runs in the page right after the SDK: its Nakama client asks the mock.
function glue() {
  const sdk = window.HubSDK, Err = sdk.HubSdkError;
  const ask = method => async (...args) => {
    const { error: e, value } = await window.__hub(method, JSON.stringify(args));
    if (!e) return value;
    throw e.code ? new Err(e.code, e.message, e.status, undefined, undefined, undefined, e.details) : new TypeError(e.message);
  };
  const client = {};
  for (const method of ['authenticateDevice', 'authenticateCustom', 'sessionRefresh', 'rpc']) client[method] = ask(method);
  window.HubSDK = { ...sdk, createHubSdk: env => sdk.createHubSdk({ ...env, client }) };
}

/** Routes the page's SDK to the mock. The hub's own page is an empty one at /hub/. */
async function onMock(page, hub) {
  await page.addInitScript(() => { window.CoopHubSignIn = true; }); // as the built page says it
  await page.exposeFunction('__hub', async (method, args) => {
    try {
      const value = await hub.client[method](...JSON.parse(args));
      return { value: value === undefined ? null : value };
    } catch (e) {
      return { error: { code: e.code, message: e.message, status: e.status, details: e.details && JSON.parse(JSON.stringify(e.details)) } };
    }
  });
  await page.route('**/vendor/hub-sdk/dist/hub-sdk.iife.js*', route => route.fulfill({ contentType: 'text/javascript', body: fs.readFileSync(hubMock.files.sdk, 'utf8') + '\n;(' + glue + ')();' }));
  await page.route(url => url.pathname === '/hub/', route => route.fulfill({ contentType: 'text/html', body: '<title>hub</title>' }));
}

/** The player is on the hub's sign-in page: answers it, and the hub sends them back to the game. */
async function answerSignIn(page, base, hub, opts) {
  await page.waitForURL(url => url.pathname === '/hub/' && url.hash.startsWith('#signin='));
  await page.goto(base + '/' + await hub.signIn(page.url(), opts));
}

module.exports = { ...hubMock, onMock, answerSignIn };
