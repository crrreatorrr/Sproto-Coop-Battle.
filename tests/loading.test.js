// Loader contracts: concurrency, retry, base path, and a bounded stage/boss cache.
'use strict';

const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

function loadApi(registry) {
  const sandbox = { window: {}, URL, performance, setTimeout, clearTimeout };
  sandbox.window.CoopBossTransformations = registry;
  vm.runInNewContext(fs.readFileSync(path.join(__dirname, '..', 'public', 'js', 'asset-loader.js'), 'utf8'), sandbox, { filename: 'asset-loader.js' });
  vm.runInNewContext(fs.readFileSync(path.join(__dirname, '..', 'public', 'js', 'manifest.js'), 'utf8'), sandbox, { filename: 'manifest.js' });
  return { AssetLoader: sandbox.window.AssetLoader, manifest: sandbox.window.MANIFEST };
}

function sizeFor(src) {
  if (src.includes('/bosses/')) return [1024, 1024];
  // The added roster's 64 px-cell atlases are 512x576; the classic 128 px atlases are 1024x640.
  if (/\/fighters\/(aktree|corn|forchaneth|lilgoldied|pilgrim|seph0x|solanadelray|sprotocius|spunow|tradertimmy)\/atlas\./.test(src)) return [512, 576];
  if (src.includes('/atlas.webp')) return [1024, 640];
  if (src.includes('-floor')) return [512, 150];
  return [640, 226];
}

function harness(registry) {
  const pending = [];
  class FakeImage {
    constructor() {
      this.complete = false;
      this.naturalWidth = 0;
      this.naturalHeight = 0;
      this.onload = null;
      this.onerror = null;
      this._src = '';
      this.hold = null;
    }
    set src(value) {
      this._src = value || '';
      if (!this._src) { this.complete = false; this.naturalWidth = 0; return; }
      pending.push(this);
    }
    get src() { return this._src; }
    decode() { return Promise.resolve(); }
    succeed() {
      const [w, h] = sizeFor(this._src);
      this.naturalWidth = w;
      this.naturalHeight = h;
      this.complete = true;
      if (this.onload) this.onload();
    }
  }
  const timers = [];
  const { AssetLoader, manifest } = loadApi(registry);
  const loader = AssetLoader.create({
    Image: FakeImage,
    schedule: fn => { timers.push(fn); },
    now: () => 0,
  });
  async function drain() {
    for (let guard = 0; guard < 500; guard++) {
      const batch = pending.splice(0);
      batch.forEach(img => img.succeed());
      await Promise.resolve();
      const debug = loader.debug();
      if (!batch.length && !pending.length && !debug.queued && !debug.loadSlots && !debug.decodeSlots) break;
    }
  }
  return { AssetLoader, manifest, loader, pending, timers, drain, flush() { timers.splice(0).forEach(fn => fn()); } };
}

function testIndependentNativeDrawing(api, compactReady) {
  const sheet = (ready, size) => ({ complete: ready, naturalWidth: ready ? size : 0, naturalHeight: size });
  const compact = sheet(compactReady,512), original = sheet(!compactReady,128);
  const fighter = { id:'native-demo', native:true, nativePages:1, cell:64, box:[30,40,94,110], foot:[64,110], hands:[[78,70]] };
  const meta = { facing:1, frames:[[0,0,0,100,100,31,42,64,64]], hands:[[78,70]], clips:{} };
  const loader = { fighterAtlas:()=>compact, nativePage:()=>original, nativeMeta:()=>meta };
  const canvas = () => {
    const images = [], target = { images, drawImage:(source)=>images.push(source) };
    const context = new Proxy(target,{get:(obj,key)=>obj[key] || (()=>{})});
    return { getContext:()=>context };
  };
  const scope = { document:{createElement:canvas}, Sim:{}, MANIFEST:{fighters:[fighter]},
    AssetLoader:{...api,shared:()=>loader}, RenderFx:{pose:()=>({pose:0,ang:0}),gear:()=>false} };
  scope.window = scope;
  vm.runInNewContext(fs.readFileSync(path.join(__dirname,'../public/js/render.js'),'utf8'),scope);
  const g = canvas().getContext();
  scope.Render.drawFighter(g,{f:0,st:'idle',t:0,fc:1},0,0,0);
  if (compactReady) assert.equal(g.images[0].getContext().images[0],compact,'compact remains visible after a native failure');
  else assert.equal(g.images[0],original,'native is visible after a compact failure');
  assert.equal(scope.Render.drawNativeHead(g,fighter,0,32,30,32,30,0,0,32,30),!compactReady);
}

async function main() {
  const { AssetLoader } = loadApi();
  testIndependentNativeDrawing(AssetLoader, true);
  testIndependentNativeDrawing(AssetLoader, false);
  assert.strictEqual(AssetLoader.poseIndex(0), 0);
  assert.strictEqual(AssetLoader.poseIndex(31), 31);
  assert.strictEqual(AssetLoader.poseIndex('w00'), 32);
  assert.strictEqual(AssetLoader.poseIndex('w07'), 39);
  assert.strictEqual(AssetLoader.poseIndex('nope'), -1);
  const rect = AssetLoader.frameRect('w00');
  assert.deepStrictEqual({ x: rect.x, y: rect.y, w: rect.w, h: rect.h }, { x: 0, y: 512, w: 128, h: 128 });
  const base = 'https://play.example/sproto-coop-battle/';
  assert.strictEqual(AssetLoader.resolve('assets/fighters/vamp/atlas.png', base), base + 'assets/fighters/vamp/atlas.png');
  assert.strictEqual(
    AssetLoader.resolve('assets/fighters/vamp/atlas.png', 'https://play.example/sproto-coop-battle/index.html'),
    base + 'assets/fighters/vamp/atlas.png',
  );
  assert.strictEqual(AssetLoader.resolve('assets/a.png'), 'assets/a.png');

  const cache = AssetLoader.lru(3);
  cache.set('a', 1); cache.set('b', 2); cache.set('c', 3); cache.set('d', 4);
  assert.strictEqual(cache.size, 3);
  assert.strictEqual(cache.get('a'), undefined);
  cache.get('b');
  cache.set('e', 5);
  assert.strictEqual(cache.get('c'), undefined);
  assert.strictEqual(cache.get('b'), 2);

  const limited = harness();
  const jobs = [];
  for (let i = 0; i < 20; i++) jobs.push(limited.loader.request('assets/stages/batch-' + i + '.png').promise);
  assert.strictEqual(limited.loader.debug().peakLoad, limited.AssetLoader.LOAD_SLOTS);
  assert.strictEqual(limited.loader.debug().loadSlots, limited.AssetLoader.LOAD_SLOTS);
  assert.strictEqual(limited.pending.length, limited.AssetLoader.LOAD_SLOTS);
  const first = limited.pending.splice(0, limited.AssetLoader.LOAD_SLOTS);
  first.forEach(img => img.succeed());
  assert.strictEqual(limited.loader.debug().peakDecode, limited.AssetLoader.DECODE_SLOTS);
  assert.strictEqual(limited.loader.debug().decodeSlots, limited.AssetLoader.DECODE_SLOTS);
  await limited.drain();
  await Promise.all(jobs);

  const flaky = harness();
  let tries = 0;
  class Flaky {
    constructor() { this.onload = null; this.onerror = null; this.naturalWidth = 0; this.naturalHeight = 0; this.complete = false; }
    set src(_value) {
      tries++;
      if (tries < 3) { if (this.onerror) this.onerror(); return; }
      this.naturalWidth = 4; this.naturalHeight = 4; this.complete = true;
      if (this.onload) this.onload();
    }
    get src() { return 'x'; }
    decode() { return Promise.resolve(); }
  }
  const flakyLoader = flaky.AssetLoader.create({ Image: Flaky, schedule: fn => { flaky.timers.push(fn); }, now: () => 0 });
  const recovered = flakyLoader.preload(['assets/stages/01-back.jpg']);
  assert.strictEqual(tries, 1);
  flaky.flush();
  assert.strictEqual(tries, 2);
  flaky.flush();
  assert.strictEqual(tries, 3);
  await recovered;

  const broken = harness();
  let fails = 0;
  class Boom {
    constructor() { this.onload = null; this.onerror = null; this.naturalWidth = 0; this.complete = false; }
    set src(_value) { fails++; if (this.onerror) this.onerror(); }
    get src() { return ''; }
  }
  const boom = broken.AssetLoader.create({ Image: Boom, schedule: fn => { broken.timers.push(fn); }, attempts: 3 });
  let rejected = null;
  const failing = boom.preload(['assets/bosses/missing.png']).catch(err => { rejected = err; });
  broken.flush();
  broken.flush();
  await failing;
  assert.strictEqual(fails, 3);
  assert.ok(rejected && /asset failed/.test(rejected.message));
  assert.strictEqual(boom.status().error, 1);

  let time = 0, downloads = 0;
  class Unavailable {
    set src(url) { if (url) { downloads++; this.onerror(); } }
  }
  const recoverable = AssetLoader.create({ Image:Unavailable, attempts:1, now:()=>time });
  const missingPage = {id:'recovery-test',native:true,nativePages:1};
  const beforeRetry = recoverable.nativePage(missingPage,0);
  assert.equal(recoverable.nativePage(missingPage,0),beforeRetry);
  assert.equal(downloads,1,'a failed frame cannot retry on every draw');
  time = 5000;
  assert.notEqual(recoverable.nativePage(missingPage,0),beforeRetry);
  assert.equal(downloads,2,'a temporary failure can recover without evicting the fighter');

  const detail = harness(), dl = detail.loader;
  // Switching moves retains all visited rows for the current team, including the HUD/idle row.
  const open = dl.fighterDetail('vamp', 0);
  for (const id of ['vamp', 'guest09', 'guest10', 'rivet', 'dumpstar']) {
    for (let row = 0; row < 5; row++) dl.fighterDetail(id, row);
  }
  await detail.drain();
  assert.strictEqual(dl.fighterDetail('vamp', 0), open);
  dl.fighterDetail('sproto3106', 0);
  await detail.drain();
  assert.strictEqual(dl.fighterDetail('vamp', 0), open, 'the in-use row survives a picker change');
  assert.equal(dl.loaded('assets/fighters/guest09/detail-2.webp'), null, 'old owner releases every row');
  assert.equal(dl.status().resident.fighterDetail, 21);
  assert.equal(dl.status().error, 0);
  const source = { id: 'native-test', native: true, nativePages: 15 };
  const active = dl.nativePage(source, 0);
  for (let page = 1; page < 15; page++) {
    dl.nativePage(source, page);
    assert.strictEqual(dl.nativePage(source, 0), active);
  }
  await detail.drain();
  assert.equal(dl.status().resident.fighterNative, detail.AssetLoader.NATIVE_PAGE_LIMIT);
  assert.equal(dl.loaded('assets/fighters/native-test/native-1.webp'), null);
  assert.equal(dl.loaded('assets/fighters/native-test/native-0.webp'), active);
  assert.equal(dl.nativePage(source, 15), null);
  const compact = detail.manifest.fighters.filter(f => f.cell === 64);
  const body = dl.fighterAtlas(compact[0]);
  for (const f of compact.slice(1, 5)) dl.fighterAtlas(f);
  dl.fighterAtlas(compact[0]);
  dl.fighterAtlas(compact[5]);
  await detail.drain();
  assert.equal(dl.loaded(detail.AssetLoader.atlasPath(compact[1])), null);
  assert.equal(dl.fighterAtlas(compact[0]), body);
  assert.equal(dl.fighterDetail('vamp', 0), open, 'compact fallback requests do not displace active HD art');

  const memory = harness();
  const plan = memory.AssetLoader.groups(memory.manifest);
  assert.strictEqual(Array.from(plan.startup).join(), "assets/menus/pier.webp,assets/menus/logo.webp");
  assert.strictEqual(plan.firstBoss.length, 4);
  assert.strictEqual(plan.ufo.length, 8);
  assert.ok(plan.all.includes('assets/fighters/vamp/atlas.webp'));
  assert.strictEqual(plan.atlas.length, memory.manifest.fighters.length);
  assert.ok(plan.atlas.slice(4).every(src => !plan.startup.includes(src)), 'title defers unshown bodies');
  assert.ok(plan.all.includes(memory.AssetLoader.portraits) && !plan.startup.includes(memory.AssetLoader.portraits));
  assert.ok(!plan.all.some(src => /\/fighters\/[^/]+\/(?:\d\d|w0\d)\.png$/.test(src)));
  assert.strictEqual(plan.shadows.length, 12);
  assert.ok(plan.shadows.every(src => plan.all.includes(src) && !plan.startup.includes(src)));
  const startup = memory.loader.preload(plan.startup);
  await memory.drain();
  await startup;
  assert.strictEqual(memory.loader.status().resident.fighter, 0);
  for (let i = 0; i < memory.manifest.bosses.length; i++) {
    memory.loader.enterStage(i, memory.manifest);
    await memory.drain();
  }
  for (const [key, bankCount] of [['12-codebreak-sproto3106', 4], ['13-last-call-sprotelbitcoin', 6]]) {
    const late = harness();
    const index = late.manifest.bosses.findIndex(boss => boss.key === key);
    assert.ok(index > 0);
    const banks = late.AssetLoader.groups(late.manifest).boss(index);
    assert.strictEqual(banks.length, bankCount, 'only Last Call uses lower-page atlases');
    late.loader.enterStage(index - 1, late.manifest);
    await late.drain();
    assert.ok(banks.every(src => !late.loader.loaded(src)), key + ' banks wait until arrival');
    late.loader.enterStage(index, late.manifest);
    await late.drain();
    assert.ok(banks.every(src => late.loader.loaded(src)), key + ' loads its banks on entry');
    const joining = harness();
    joining.loader.enterStage(index, joining.manifest);
    await joining.drain();
    assert.ok(banks.every(src => joining.loader.loaded(src)), key + ' loads its banks on direct join');
  }
  const stat = memory.loader.status();
  assert.ok(stat.resident.boss <= 8, 'boss resident ' + stat.resident.boss);
  assert.ok(stat.decoded.boss <= 8 * 1024 * 1024 * 4, 'boss decoded ' + stat.decoded.boss);
  assert.ok(stat.resident.stage <= plan.startup.filter(src => src.includes('/stages/')).length + 2 + memory.AssetLoader.STAGE_EXTRA);
  assert.ok((stat.resident.shadow || 0) <= 2, 'shadow resident ' + stat.resident.shadow);
  assert.strictEqual(stat.resident.fighter, 0);
  assert.strictEqual(stat.error, 0);

  // A late join gets a separate authored FX bank with its stage; repeated
  // references to the normal projectile bank do not add requests or residency.
  const { manifest: fxManifest } = loadApi();
  const ordinaryBank = fxManifest.bosses[0].phases[0].proj;
  const extraBank = 'assets/bosses/99-qa-p2-fx.webp';
  const fxClip = src => ({ pages: [{ src }] });
  const withFx = harness({ animations: { bosses: { [fxManifest.bosses[0].key]: { phases: [
    { fx: { lane: fxClip(ordinaryBank), spread: fxClip(ordinaryBank) } },
    { fx: { signature: fxClip(extraBank), special: fxClip(extraBank),
      hurt: fxClip('assets/bosses/actions/stream-owned.webp'),
      death: fxClip('assets/bosses/../wrong-bank.webp'),
      impact: { pages: [null, {}, { src: 'assets/bosses/./actions/stream-owned.webp' },
        { src: 'assets/bosses//transformations/stream-owned.webp' }] }, homing: { pages: true } } },
  ] } } } });
  const fxGroups = withFx.AssetLoader.groups(withFx.manifest);
  assert.deepStrictEqual(Array.from(fxGroups.startup), Array.from(plan.startup), 'FX remains deferred from title');
  assert.strictEqual(fxGroups.firstBoss.filter(src => src === ordinaryBank).length, 1);
  assert.strictEqual(fxGroups.firstBoss.filter(src => src === extraBank).length, 1);
  assert.strictEqual(fxGroups.firstBoss.length, plan.firstBoss.length + 1, 'invalid FX sources cannot acquire stage pins');
  withFx.loader.enterStage(0, withFx.manifest);
  await withFx.drain();
  assert.ok(withFx.loader.loaded(extraBank), 'authored effects available on direct stage entry');
  for (let i = 1; i < 12; i++) {
    withFx.loader.enterStage(i, withFx.manifest);
    await withFx.drain();
  }
  assert.strictEqual(withFx.loader.loaded(extraBank), null, 'old stage effect bank released');
  assert.strictEqual(withFx.loader.status().error, 0);
  // SCB-H2: art that failed during a network drop is asked for again, with a growing delay, and at
  // once when a stage is entered. An address that stays broken must not turn into a retry storm.
  {
    const api = loadApi();
    const clock = { t: 0 }, wire = { down: true, only: null }, hits = new Map();
    class Net {
      constructor() { this.naturalWidth = 0; this.naturalHeight = 0; this.complete = false; }
      set src(url) {
        if (!url) return;
        hits.set(url, (hits.get(url) || 0) + 1);
        if (wire.down || (wire.only && url.includes(wire.only))) { this.onerror(); return; }
        const [w, h] = sizeFor(url);
        this.naturalWidth = w; this.naturalHeight = h; this.complete = true;
        this.onload();
      }
      decode() { return Promise.resolve(); }
    }
    const net = api.AssetLoader.create({ Image: Net, attempts: 1, now: () => clock.t, schedule: () => {} });
    const settle = async () => { for (let i = 0; i < 200; i++) await Promise.resolve(); };
    const total = () => [...hits.values()].reduce((a, b) => a + b, 0);
    const extras = api.AssetLoader.groups(api.manifest).ufo;
    const M = api.manifest;
    net.enterStage(0, M);
    net.prefetch(extras);
    await settle();
    const files = net.status().error;
    assert.ok(files > extras.length + 4, 'the drop hit stage, boss, Shadow and effect art');
    const first = total();
    for (let i = 0; i < 100; i++) net.enterStage(0, M);
    assert.strictEqual(total(), first, 'drawing every frame does not ask again before the delay');
    wire.down = false;
    clock.t = 5000;
    net.enterStage(0, M);
    await settle();
    assert.strictEqual(net.status().error, 0, 'everything comes back once the network does');
    assert.strictEqual(net.status().ready, files);
    assert.ok(net.status().resident.boss <= 8);

    // One file that never exists: the gap between tries grows to a minute.
    hits.clear();
    wire.only = '02-back';
    const lost = api.AssetLoader.create({ Image: Net, attempts: 1, now: () => clock.t, schedule: () => {} });
    const start = clock.t;
    for (; clock.t <= start + 600000; clock.t += 100) lost.enterStage(1, M);
    await settle();
    const tries = [...hits].find(([url]) => url.includes('02-back'))[1];
    assert.ok(tries >= 5 && tries <= 15, 'tries in ten minutes: ' + tries);
    assert.strictEqual(lost.status().error, 1);

    // Leaving and coming back, or starting the same stage again, does not wait for the delay.
    wire.only = null;
    lost.enterStage(1, M, true);
    await settle();
    assert.strictEqual(lost.status().error, 0, 'a new run on the same stage asks at once');
    wire.down = true;
    lost.enterStage(5, M);
    await settle();
    assert.ok(lost.status().error > 0);
    wire.down = false;
    lost.enterStage(4, M);
    await settle();
    assert.strictEqual(lost.status().error, 0, 'entering another stage asks at once');
    // Scenery kept from stages far behind is not fetched again.
    wire.down = true;
    lost.enterStage(8, M);
    await settle();
    wire.down = false;
    hits.clear();
    lost.enterStage(0, M);
    clock.t += 100000;
    lost.enterStage(0, M);
    await settle();
    assert.ok(![...hits.keys()].some(url => /stages\/(09|10)-/.test(url)), 'old stages stay unloaded');
  }

  // SCB-L9: a startup image that never answers gives up, but a slow start that moves on does not.
  {
    const api = loadApi();
    const clock = { t: 0 }, timers = [], images = [];
    class Hung {
      constructor() { this.naturalWidth = 0; this.naturalHeight = 0; this.complete = false; }
      set src(url) { if (url) images.push(this); }
      decode() { return Promise.resolve(); }
      done() { this.naturalWidth = this.naturalHeight = 4; this.complete = true; this.onload(); }
    }
    const boot = api.AssetLoader.create({ Image: Hung, now: () => clock.t, schedule: (fn, ms) => timers.push({ fn, at: clock.t + ms }) });
    const until = t => {
      for (;;) {
        timers.sort((a, b) => a.at - b.at);
        if (!timers.length || timers[0].at > t) break;
        const next = timers.shift(); clock.t = next.at; next.fn();
      }
      clock.t = t;
    };
    let failed = null, ready = false;
    const list = ['assets/menus/pier.webp', 'assets/menus/logo.webp'];
    boot.preload(list).then(() => { ready = true; }, err => { failed = err; });
    until(15000);
    images[0].done();
    until(34000);
    await Promise.resolve(); await Promise.resolve();
    assert.strictEqual(failed, null, 'another startup file arriving counts as progress');
    until(36000);
    for (let i = 0; i < 10; i++) await Promise.resolve();
    assert.ok(failed && /asset failed/.test(failed.message), 'a hung startup image reaches the error panel');
    assert.strictEqual(boot.debug().loadSlots, 0, 'the hung request gives its slot back');
    // The panel's RETRY calls preload again.
    boot.preload(list).then(() => { ready = true; });
    assert.strictEqual(images.length, 3, 'only the hung file is requested again');
    images[2].done();
    for (let i = 0; i < 20; i++) await Promise.resolve();
    assert.ok(ready, 'retry works');
  }
  await testGraphicsLevels();
  await testRevive();
  console.log('loading ok');
}

// A loader whose downloads finish one at a time, with the order they were asked for.
function wire(level) {
  const api = loadApi(), clock = { t: 0 }, asked = [], open = [];
  class Slow {
    constructor() { this.naturalWidth = 0; this.naturalHeight = 0; this.complete = false; }
    set src(url) {
      this.url = url;
      if (!url) { this.naturalWidth = 0; this.complete = false; return; }
      asked.push(url); open.push(this);
    }
    get src() { return this.url; }
    decode() { return Promise.resolve(); }
    done() { if (this.url) this.arrive(); } // an evicted picture is not wanted any more
    arrive() { [this.naturalWidth, this.naturalHeight] = sizeFor(this.url); this.complete = true; this.onload(); }
  }
  const loader = api.AssetLoader.create({ Image: Slow, attempts: 1, now: () => clock.t, schedule: () => {} });
  if (level) loader.setLevel(level);
  const settle = async () => { for (let i = 0; i < 10; i++) await Promise.resolve(); };
  const finish = async (every = () => {}) => { while (open.length) { open.shift().done(); await settle(); every(); } };
  return { ...api, clock, asked, open, loader, settle, finish };
}

async function testGraphicsLevels() {
  const names = list => Array.from(list);
  const { AssetLoader, manifest } = loadApi();
  const opening = names(AssetLoader.openingPaths(manifest, 0)), banks = names(AssetLoader.groups(manifest).boss(0));
  const next = names(AssetLoader.groups(manifest).boss(1)), nextOpening = names(AssetLoader.openingPaths(manifest, 1));
  assert.strictEqual(opening.length, 3, 'two pictures of scenery and a Shadow sheet');

  // HIGH, which every desktop uses, asks for a stage and the next one at once, in the same order as before levels.
  for (const level of [undefined, 'high', 'nonsense']) {
    const high = wire(level);
    high.loader.enterStage(0, high.manifest);
    await high.finish();
    const [scene, shadow] = [opening.slice(0, 2), opening.slice(2)];
    assert.deepStrictEqual(high.asked, [...scene, ...banks, ...shadow, ...nextOpening.slice(0, 2), ...next, ...nextOpening.slice(2)]);
  }

  for (const level of ['medium', 'low']) {
    const lean = wire(level), L = lean.loader, M = lean.manifest;
    const fighter = M.fighters.find(f => f.cell === 64), sheet = lean.AssetLoader.atlasPath(fighter);
    const draw = () => { L.enterStage(0, M); L.fighterAtlas(fighter); };
    draw();
    const effects = names(AssetLoader.groups(manifest).ufo);
    L.prefetch(effects);
    assert.ok(L.openingProgress() < 1);
    await lean.finish(draw);
    assert.strictEqual(L.openingProgress(), 1);
    assert.deepStrictEqual(lean.asked, [...opening, sheet, ...effects, ...banks], level + ': what the first seconds show comes first');
    lean.asked.length = 0;
    lean.clock.t = lean.AssetLoader.NEXT_STAGE_MS - 1; draw();
    assert.deepStrictEqual(lean.asked, [], 'the next stage waits');
    lean.clock.t++; draw(); await lean.finish(draw);
    const later = level === 'medium' ? [...nextOpening.slice(0, 2), ...next, ...nextOpening.slice(2)] : nextOpening;
    assert.deepStrictEqual(lean.asked, later, level + ' next stage');
    // A boss that streams its own pages keeps the next one out, but not the next scenery.
    const busy = wire(level);
    busy.loader.enterStage(0, M);
    busy.loader.setTransformPages(['assets/bosses/transformations/test-0.webp']);
    busy.clock.t = busy.AssetLoader.NEXT_STAGE_MS;
    busy.loader.enterStage(0, M); await busy.finish(() => busy.loader.enterStage(0, M));
    assert.ok(nextOpening.every(src => busy.loader.loaded(src)));
    assert.ok(next.every(src => !busy.asked.includes(src)));
    // The boss may arrive before the queue gets to it: drawing it puts it first.
    const early = wire(level);
    early.loader.enterStage(0, M);
    early.loader.image(banks[0]);
    assert.ok(early.asked.includes(banks[0]));
  }

  // High-resolution pages: ten at HIGH, four at MEDIUM, none at LOW; a change applies at once.
  const pages = wire('high'), P = pages.loader, big = { id: 'level-test', native: true, nativePages: 12 };
  const resident = async () => { await pages.finish(); return P.status().resident.fighterNative || 0; };
  for (let i = 0; i < 12; i++) P.nativePage(big, i);
  assert.strictEqual(await resident(), 10);
  P.fighterDetail('vamp', 0); await pages.finish();
  P.setLevel('medium');
  assert.strictEqual(await resident(), 0, 'the pages are given back');
  assert.strictEqual(P.status().resident.fighterDetail || 0, 0);
  for (let i = 0; i < 12; i++) P.nativePage(big, i);
  assert.strictEqual(await resident(), 4);
  P.setLevel('low');
  assert.strictEqual(P.nativePage(big, 0), null);
  assert.strictEqual(await resident(), 0);
  P.setLevel('high');
  assert.ok(P.nativePage(big, 0));
  assert.strictEqual(await resident(), 1);
}

async function testRevive() {
  const w = wire('medium'), L = w.loader, M = w.manifest;
  const fail = async () => { while (w.open.length) { w.open.shift().onerror(); await w.settle(); } };
  for (let i = 0; i < 2; i++) { L.enterStage(0, M); await fail(); } // the opening, then the boss
  const failed = L.status().error;
  assert.strictEqual(failed, 7);
  w.asked.length = 0;
  L.enterStage(0, M);
  assert.deepStrictEqual(w.asked, [], 'before the delay is over nothing is asked again');
  L.revive();
  await w.finish(() => L.enterStage(0, M));
  assert.strictEqual(L.status().error, 0, 'back online, failed art comes at once');
  assert.ok(w.asked.length >= failed);

  // A download that hung while the phone slept starts again; a young one is left alone.
  const native = { id: 'sleepy', native: true, nativePages: 2 };
  const page = L.nativePage(native, 0);
  w.asked.length = 0;
  w.clock.t += 5000; L.revive();
  assert.deepStrictEqual(w.asked, []);
  w.open.length = 0; // it will never answer
  w.clock.t += 20000; L.revive();
  assert.strictEqual(w.asked.length, 1);
  await w.finish();
  assert.strictEqual(L.nativePage(native, 0), page, 'the same picture, now complete');
  assert.strictEqual(L.debug().loadSlots, 0);

  // Pictures the browser threw away while the page was hidden load again with the next draw.
  const floor = w.AssetLoader.openingPaths(M, 0)[1];
  page.naturalWidth = 0; L.loaded(floor).naturalWidth = 0;
  w.asked.length = 0;
  L.revive();
  const fresh = L.nativePage(native, 0);
  L.enterStage(0, M);
  await w.finish();
  assert.ok(fresh !== page && fresh.naturalWidth > 0);
  assert.ok(L.loaded(floor).naturalWidth > 0);
  assert.deepStrictEqual(w.asked.filter(src => src === floor || /sleepy/.test(src)).sort(), ['assets/fighters/sleepy/native-0.webp', floor].sort());
}

const hung = setTimeout(() => {
  console.error('loading test hung');
  process.exit(1);
}, 5000);
main().then(() => { clearTimeout(hung); }, err => {
  clearTimeout(hung);
  console.error(err);
  process.exit(1);
});
