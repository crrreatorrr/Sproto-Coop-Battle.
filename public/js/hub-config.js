// Hub page settings for Sproto Coop Battle. No Nakama HTTP key belongs here.
// `npm run build` writes Nakama's client server key into BUILD_SERVER_KEY in dist/ from
// NAKAMA_SERVER_KEY and empties DEV_SERVER_KEY (scripts/build.mjs rewrites those two lines).
// A page may still set window.SPROTO_COOP_HUB.serverKey before this file, and that wins.
(function (root) {
  'use strict';
  var BUILD_SERVER_KEY = '';
  var DEV_SERVER_KEY = 'defaultkey';
  var prior = root.SPROTO_COOP_HUB || {};
  root.SPROTO_COOP_HUB = {
    gameId: 'sproto-coop-battle',
    serverUrl: prior.serverUrl != null ? prior.serverUrl : '',
    serverKey: prior.serverKey != null ? prior.serverKey : BUILD_SERVER_KEY,
    devServerKey: DEV_SERVER_KEY,
    hubUrl: prior.hubUrl != null ? prior.hubUrl : '',
    signIn: root.CoopHubSignIn === true, // the built page says so when its hub SDK can (scripts/build.mjs)
  };
})(typeof window !== 'undefined' ? window : globalThis);
