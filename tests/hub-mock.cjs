// The hub SDK 0.17 and its mock hub for tests, as two classic scripts. Both are vendored with the
// 0.17.0 release. Until then a test takes them from COOP_HUB_SDK and COOP_HUB_MOCK (made in
// metaverse-hub: node scripts/build-sdk-iife.mjs --mock-out <file>), and says so when they are missing.
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const dist = path.join(__dirname, '..', 'vendor/hub-sdk/dist');
const files = {
  sdk: process.env.COOP_HUB_SDK || path.join(dist, 'hub-sdk.iife.js'),
  mock: process.env.COOP_HUB_MOCK || path.join(dist, 'hub-mock.iife.js'),
};
const sdkReady = fs.existsSync(files.sdk) && fs.readFileSync(files.sdk, 'utf8').includes('beginHubVisit');
const ready = sdkReady && fs.existsSync(files.mock);

/** True when the test can run. Prints why not, so a skipped test never looks like a passed one. */
function ok(name) {
  if (sdkReady && !ready) throw new Error(name + ': the hub SDK is here but its mock is not: ' + files.mock); // never skip in silence again
  if (!ready) console.log(name + ' SKIPPED: it needs hub SDK 0.17 and its mock (see tests/hub-mock.cjs)');
  return ready;
}

/** One browser page's own copy of both scripts. */
function load(timers = {}) {
  const context = {
    console, crypto: globalThis.crypto, TextEncoder, TextDecoder, URL, URLSearchParams, atob, btoa,
    performance, setTimeout, clearTimeout, setInterval, clearInterval, queueMicrotask, ...timers,
  };
  context.window = context.globalThis = context.self = context;
  vm.createContext(context);
  for (const file of [files.sdk, files.mock]) vm.runInContext(fs.readFileSync(file, 'utf8'), context, { filename: path.basename(file) });
  return { HubSDK: context.HubSDK, HubSDKMock: context.HubSDKMock };
}

module.exports = { files, ok, load };
