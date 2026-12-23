// The hub's client server key at build time (scripts/build.mjs, NAKAMA_SERVER_KEY). No full
// dist/ is written here: the settings, the built page's bytes and the refusal are checked directly.
'use strict';

const assert = require('node:assert/strict');
const { spawnSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const root = path.join(__dirname, '..');
const publicConfig = fs.readFileSync(path.join(root, 'public/js/hub-config.js'), 'utf8');
const FAKE = 'fake-release-key-0123456789';

function pageConfig(code, prior) {
  const window = prior ? { SPROTO_COOP_HUB: prior } : {};
  vm.runInNewContext(code, { window });
  return window.SPROTO_COOP_HUB;
}

// The key hub-link.js hands the SDK for a ticket visit from this host.
async function keyGivenToSdk(config, hostname) {
  const window = {};
  vm.runInNewContext(fs.readFileSync(path.join(root, 'public/js/hub-link.js'), 'utf8'),
    { window, console, setTimeout, clearTimeout, URL, URLSearchParams });
  let given = null;
  const session = window.CoopHub.createSession({
    location: { protocol: 'https:', hostname, search: '', hash: '#t=ticket' },
    config,
    readHash: () => '#t=ticket',
    writeHash() {},
    assign() {},
    events: { addEventListener() {}, removeEventListener() {} },
    loadSdk: async () => ({ createHubSdk(env) { given = env.serverKey; throw new Error('captured'); } }),
  });
  await session.connect().catch(() => {});
  return given;
}

async function main() {
  const build = await import('../scripts/build.mjs');
  const { buildSettings, hubConfigSource, runtimeIndex, APP_BUNDLE } = build;

  // A release is the default, and stops without a key before it touches dist/.
  for (const env of [{}, { NAKAMA_SERVER_KEY: '' }]) {
    assert.throws(() => buildSettings(env), /NAKAMA_SERVER_KEY is not set.*COOP_ALLOW_DEV_KEY=1/s);
  }
  const bare = Object.assign({}, process.env);
  delete bare.NAKAMA_SERVER_KEY;
  delete bare.COOP_ALLOW_DEV_KEY;
  for (const script of ['scripts/build.mjs', 'scripts/check-budgets.mjs']) {
    const run = spawnSync(process.execPath, [path.join(root, script)], { env: bare, encoding: 'utf8' });
    assert.equal(run.status, 1, script + ' without a key');
    assert.match(run.stderr, /NAKAMA_SERVER_KEY is not set/);
  }

  // A release refuses dev credentials, the HTTP key and broken values, and never prints them.
  const refused = {
    defaultkey: {}, defaulthttpkey: {}, localhttpkey: {},
    'the-http-key-value-0001': { NAKAMA_HTTP_KEY: 'the-http-key-value-0001' },
    'key-with-newline-000001\n': {},
    ' key-with-space-00000001': {},
  };
  for (const [key, extra] of Object.entries(refused)) {
    assert.throws(() => buildSettings(Object.assign({ NAKAMA_SERVER_KEY: key }, extra)),
      error => /NAKAMA_SERVER_KEY/.test(error.message) && !error.message.includes(key.trim()) &&
        !(error.message + error.stack).includes('the-http-key-value'), 'refuses a bad release key');
  }
  assert.deepEqual(buildSettings({ NAKAMA_SERVER_KEY: FAKE }), { release: true, serverKey: FAKE });
  assert.deepEqual(buildSettings({ COOP_ALLOW_DEV_KEY: '1' }), { release: false, serverKey: '' });
  assert.deepEqual(buildSettings({ COOP_ALLOW_DEV_KEY: '1', NAKAMA_SERVER_KEY: 'defaultkey' }),
    { release: false, serverKey: 'defaultkey' });

  // The release config carries the key, escaped, and no dev key. A page-set key still wins.
  const awkward = 'q\'uote"back\\slash</script>$&\u2028end';
  for (const key of [FAKE, awkward]) {
    const code = hubConfigSource({ release: true, serverKey: key });
    assert.equal(pageConfig(code).serverKey, key);
    assert.equal(pageConfig(code).devServerKey, '');
    assert.equal(pageConfig(code, { serverKey: 'set-by-the-page' }).serverKey, 'set-by-the-page');
    assert.ok(!code.includes('defaultkey') && !code.includes('</script>') && !code.includes('\u2028'));
  }
  assert.equal(hubConfigSource({ release: false, serverKey: '' }), publicConfig, 'a keyless dev build copies the file');

  // hub-link.js: the dev key only reaches a loopback page of an unreleased build.
  const dev = pageConfig(publicConfig);
  assert.equal(dev.serverKey, '');
  assert.equal(await keyGivenToSdk(dev, '127.0.0.1'), 'defaultkey');
  assert.equal(await keyGivenToSdk(dev, 'play.example.com'), '');
  const released = pageConfig(hubConfigSource({ release: true, serverKey: FAKE }));
  assert.equal(await keyGivenToSdk(released, 'play.example.com'), FAKE);
  assert.equal(await keyGivenToSdk(released, '127.0.0.1'), FAKE);

  // The page's startup bundle holds the key, and a new key is a new cache version.
  const report = { publicTreeSha256: 'source-release-a' };
  const devPage = runtimeIndex(report);
  const one = runtimeIndex(report, undefined, { release: true, serverKey: FAKE });
  const two = runtimeIndex(report, undefined, { release: true, serverKey: FAKE + '-rotated' });
  assert.equal(new Set([devPage.version, one.version, two.version]).size, 3);
  const app = one.bundles.find(bundle => bundle.path === APP_BUNDLE);
  assert.ok(app.code.includes(FAKE));
  assert.ok(!app.code.includes('defaultkey'), 'the hub deploy check refuses the dev key in dist/');
  assert.ok(!one.html.includes(FAKE), 'the key lives in the versioned scripts only');

  console.log('release server key ok');
}

main().catch(error => { console.error(error); process.exitCode = 1; });
