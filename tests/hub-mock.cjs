// The vendored hub SDK and its mock hub for tests, as two classic scripts. The mock is part of the copy
// only with `vendor:sdk --with-mock`; without it these tests fail. COOP_HUB_SDK and COOP_HUB_MOCK name
// other files, to try the next SDK (made in metaverse-hub: node scripts/build-sdk-iife.mjs --mock-out <file>).
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const dist = path.join(__dirname, '..', 'vendor/hub-sdk/dist');
const files = {
  sdk: process.env.COOP_HUB_SDK || path.join(dist, 'hub-sdk.iife.js'),
  mock: process.env.COOP_HUB_MOCK || path.join(dist, 'hub-mock.iife.js'),
};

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

module.exports = { files, load };
