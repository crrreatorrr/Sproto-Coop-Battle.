// Staged image loader. Fighter bodies come from one atlas per character.
// Lobby art blocks the title; the current stage and its boss follow; the next
// stage is prefetched. Boss sheets stay lazy. Failures retry and then reject.
(function (root) {
'use strict';

const CELL = 128;
const COLS = 8;
const POSES = 40;
const DETAIL_OWNERS = 5; // four seats and the fighter currently under the roster cursor
const DETAIL_CELL = 256;
const NATIVE_PAGE_LIMIT = 10; // Two active animation pages for each of four seats and one preview.
const ATTEMPTS = 3;
// Failed art is asked for again after 5 s, then 10, 20, 40 and at most every 60 s.
const RETRY_MS = 5000;
const RETRY_MAX_MS = 60000;
// The title waits for two small images (under 100 KB). Give up once neither has arrived for this long.
const STALL_MS = 20000;
const LOAD_SLOTS = 4;
const DECODE_SLOTS = 2;
const STAGE_EXTRA = 8;
// The graphics setting (phone.js). HIGH is the desktop's: a stage brings its boss and the next stage
// at once, before the fighters. The other levels fetch what the first seconds show, then the boss,
// and the next stage only after NEXT_STAGE_MS; LOW leaves the next boss until its stage begins.
const LEVELS = {
  high: { nativePages: NATIVE_PAGE_LIMIT, lean: false, nextBoss: true },
  medium: { nativePages: 4, lean: true, nextBoss: true },
  low: { nativePages: 0, lean: true, nextBoss: false },
};
const NEXT_STAGE_MS = 15000;
const UFO_EXTRA = 12;
const PORTRAITS = 'assets/fighters/portraits.png';
const FIGHTER_PROJECTILES = 'assets/fx/fighter-projectiles.webp';

function poseIndex(pose) {
  if (Number.isInteger(pose) && pose >= 0) return pose;
  if (typeof pose === 'string' && pose.charAt(0) === 'w') {
    const n = Number(pose.slice(2));
    if (n >= 0 && n < 8) return 32 + n;
  }
  return -1;
}

function frameRect(pose, cell = CELL, separateMotion = false, cols = COLS) {
  const i = poseIndex(pose);
  if (i < 0) return null;
  const n = separateMotion ? i - POSES : i;
  if (n < 0) return null;
  return { i: i, x: (n % cols) * cell, y: Math.floor(n / cols) * cell, w: cell, h: cell };
}

// Every fighter atlas, motion sheet, stage floor and shadow sheet ships as lossless WebP (exact,
// same pixels as the PNG it replaced).
function atlasPath(fighter) { return 'assets/fighters/' + fighter.id + '/atlas.webp'; }

function detailPath(id, row) { return 'assets/fighters/' + id + '/detail-' + row + '.webp'; }
function detailPaths(fighter) {
  if (fighter.native || fighter.id === 'aktree') return [];
  const end = Math.max(fighter.id === 'dumpstar' ? 44 : POSES,
    ...Object.values(fighter.clips || {}).map(([start, count]) => start + count));
  return Array.from({ length: Math.ceil(end / COLS) }, (_, row) => detailPath(fighter.id, row));
}

const NATIVE_PORTRAIT_SLOTS = 32;
const PORTRAIT_PAGES = 4; // the crew board shows four seats, each perhaps from another page
function nativePortraitPath(page) { return 'assets/fighters/portraits-native-' + page + '.webp'; }
function nativePortraitPaths(manifest) {
  const first = manifest.fighters.findIndex(f => f.native);
  return first < 0 ? [] : Array.from({ length: Math.ceil((manifest.fighters.length - first) / NATIVE_PORTRAIT_SLOTS) },
    (_, i) => nativePortraitPath(i));
}

function nativePaths(fighter) {
  if (!fighter.native) return [];
  const dir = 'assets/fighters/' + fighter.id + '/';
  return [dir + 'native.json', ...Array.from({ length: fighter.nativePages }, (_, i) => dir + 'native-' + i + '.webp')];
}

function motionPath(fighter) {
  return !fighter.cell && fighter.clips ? 'assets/fighters/' + fighter.id + '/motion.webp' : null;
}

// manifest.js is pinned and still names the shadow sheets .png; the shipped files are .webp.
function shadowSheet(src) {
  return typeof src === 'string' ? src.replace(/^(assets\/shadows\/[A-Za-z0-9_-]+)\.png$/, '$1.webp') : src;
}

function stageNo(i, manifest) { return String(manifest?.bosses[i]?.scenery || i + 1).padStart(2, '0'); }

function scenery(i, manifest) {
  const n = stageNo(i, manifest || root.MANIFEST);
  return ['assets/stages/' + n + '-back.jpg', 'assets/stages/' + n + '-floor.webp'];
}

function bossPaths(manifest, i) {
  const out = [];
  const phases = manifest.bosses[i].phases;
  for (const phase of phases) {
    out.push(phase.sheet, phase.proj);
    if (stageOnlyBoss(manifest, i)) out.push(lowerBossActorPath(phase));
  }
  // Authored effect clips normally reuse each phase's projectile bank. Optional
  // separate banks follow the same stage lifetime, including late-join loads.
  const art = root.CoopBossTransformations?.animations?.bosses?.[manifest.bosses[i].key]?.phases || [];
  for (const phase of art) for (const clip of Object.values(phase?.fx || {})) {
    for (const page of Array.isArray(clip?.pages) ? clip.pages : []) {
      const src = page?.src;
      if (typeof src === 'string' && /^assets\/bosses\/[a-z0-9/._-]+\.(png|webp)$/.test(src) &&
          !src.split('/').some(part => !part || part === '.' || part === '..') &&
          !/^assets\/bosses\/(actions|transformations)\//.test(src)) out.push(src);
    }
  }
  return unique(out);
}

function transformPaths(manifest, i) {
  const clip = root.CoopBossTransformations?.clips?.[manifest.bosses[i].key];
  return clip ? clip.pages.map(page => page.src) : [];
}

function actionPaths(manifest, i) {
  const phases = root.CoopBossTransformations?.animations?.bosses?.[manifest.bosses[i].key]?.phases || [];
  return unique(phases.flatMap(phase => Object.values(phase.actions || {})
    .flatMap(clip => clip.pages.map(page => page.src))));
}

// Only the bespoke Last Call actor atlases are split across two pages.
function stageOnlyBoss(manifest, i) {
  return i > 0 && manifest.bosses[i]?.attacks === 'bar';
}

// Load the late-stage boss banks on entry instead of keeping them alongside
// the previous stage. The ordinary Codebreak atlases use their usual layout.
function deferBossBanks(manifest, i) {
  return stageOnlyBoss(manifest, i) || (i > 0 && manifest.bosses[i]?.key === '12-codebreak-sproto3106');
}

const BAR_ACTOR_PAGE_ROWS = 5;

function lowerBossActorPath(phase) {
  return typeof phase.sheet === 'string' ? phase.sheet.replace(/\.webp$/, '-lower.webp') : null;
}

function bossActorFrame(manifest, i, phaseIndex, row) {
  const phase = manifest.bosses[i].phases[phaseIndex];
  return stageOnlyBoss(manifest, i) && row >= BAR_ACTOR_PAGE_ROWS
    ? { src: lowerBossActorPath(phase), row: row - BAR_ACTOR_PAGE_ROWS }
    : { src: phase.sheet, row };
}

function canPrefetchNext(manifest, i) {
  return i + 1 < manifest.bosses.length && !deferBossBanks(manifest, i + 1);
}

function shadowPaths(manifest, i) {
  const shadow = manifest.shadows?.sheets[manifest.bosses[i].shadowStage ?? i];
  return shadow ? [shadowSheet(shadow)] : [];
}

function stagePaths(manifest, i) {
  return scenery(i, manifest).concat(bossPaths(manifest, i), shadowPaths(manifest, i));
}

// What a stage shows before its boss arrives.
function openingPaths(manifest, i) { return scenery(i, manifest).concat(shadowPaths(manifest, i)); }

// Drawn by render-fx.js. The unused idle/muzzle/red-laser/thrust art lives in art/ufo-unused/.
const UFO = ['cockpit-front', 'cockpit-rear', 'laser', 'beach-ball', 'shield1', 'shield2', 'shield3', 'shield4']
  .map(function (name) { return 'assets/ufo/' + name + '.png'; });
// Combat effects and gear are prefetched with the first stage and stay resident.
function fxPath(name) { return 'assets/fx/' + name + '.png'; }
const FX = ['spikes', 'flame', 'lights', 'burst', 'combat'].map(fxPath);

function enemyProjectileSheet(row) {
  const selected = root.CoopBossTransformations?.enemyProjectileSheet;
  const allowed = selected === true || (Array.isArray(selected) &&
    (row === undefined ? selected.some(i => Number.isInteger(i) && i >= 0 && i < 4) : selected.includes(row)));
  return allowed ? fxPath('enemy-projectiles') : null;
}

function unique(list) {
  const seen = new Set();
  const out = [];
  for (let i = 0; i < list.length; i++) {
    if (seen.has(list[i])) continue;
    seen.add(list[i]);
    out.push(list[i]);
  }
  return out;
}

function groups(manifest) {
  const atlas = manifest.fighters.map(atlasPath);
  const details = manifest.fighters.flatMap(detailPaths);
  const motion = manifest.fighters.map(motionPath).filter(Boolean);
  const shadows = (manifest.shadows?.sheets || []).map(shadowSheet);
  const stages = [];
  const bosses = [], transformations = [], actions = [];
  for (let i = 0; i < manifest.bosses.length; i++) {
    stages.push.apply(stages, scenery(i, manifest));
    bosses.push.apply(bosses, bossPaths(manifest, i));
    transformations.push.apply(transformations, transformPaths(manifest, i));
    actions.push.apply(actions, actionPaths(manifest, i));
  }
  // The boarding pier is character-free; load fighters on entry to the crew or to a stage.
  const startup = ['assets/menus/pier.webp','assets/menus/logo.webp'];
  const boards = ['assets/menus/crew-board.webp','assets/menus/chart.webp','assets/menus/radio.webp'];
  const firstBoss = bossPaths(manifest, 0);
  const enemyProjectiles = enemyProjectileSheet();
  const fx = enemyProjectiles ? FX.concat(enemyProjectiles) : FX.slice();
  return {
    atlas: atlas,
    motion: motion,
    startup: startup,
    firstBoss: firstBoss,
    shadows: shadows.slice(),
    ufo: UFO.slice(),
    fx: fx,
    stages: stages,
    bosses: bosses,
    transformations: transformations,
    actions: actions,
    boards: boards,
    all: unique(startup.concat(boards, atlas, details, nativePortraitPaths(manifest), manifest.fighters.flatMap(nativePaths), motion, [PORTRAITS, FIGHTER_PROJECTILES], stages, bosses, transformations, actions, shadows, UFO, fx)),
    scenery: function (i) { return scenery(i, manifest); },
    boss: function (i) { return bossPaths(manifest, i); },
  };
}

function resolve(rel, base, version = root.CoopAssetVersion) {
  try {
    if (!base && !version) return rel;
    const url = new URL(rel, base || 'https://sproto.invalid/');
    if (version && /^(?:assets|js|vendor|audio)\//.test(rel)) url.searchParams.set('v', version);
    if (base || /^[a-z][a-z0-9+.-]*:|^\/\//i.test(rel)) return url.href;
    return (rel.startsWith('/') ? url.pathname : url.pathname.slice(1)) + url.search + url.hash;
  }
  catch (err) { return rel; }
}

function pageScripts(html) {
  const out = [];
  const re = /<script\s+src="([^"]+)"/g;
  let match;
  while ((match = re.exec(html))) out.push(match[1].replace(/[?#].*$/, ''));
  return out;
}

const DEFERRED_SCRIPTS = ['js/fighter-projectiles.js', 'js/render-fx.js', 'js/boss-transform-player.js', 'js/sprite-timeline.js', 'js/sprite-clip-player.js', 'js/boss-action-selection.js', 'js/boss-action-player.js', 'js/boss-fx-selection.js', 'js/boss-morph-field.js', 'js/boss-morph.js', 'js/ai.js', 'js/party-picker.js'];

// deferredScripts: the scripts fetched after the title (the built page fetches one fx bundle).
function budgetOf(manifest, bytesOf, scriptPaths, htmlBytes, deferredScripts) {
  const g = groups(manifest);
  const sum = function (list) {
    let n = 0;
    for (let i = 0; i < list.length; i++) n += bytesOf(list[i]);
    return n;
  };
  let scriptBytes = 0;
  for (let i = 0; i < scriptPaths.length; i++) scriptBytes += bytesOf(scriptPaths[i]);
  const titleBytes = htmlBytes + scriptBytes + sum(g.startup);
  // Account for the largest four possible selected bodies, including their motion and portraits.
  const selectable = manifest.fighters.filter(f => f.id !== 'aktree' && f.id !== 'solanadelray');
  const nativeStreamBurstBytes = selectable.filter(f => f.native).map(f => Math.max(0, ...nativePaths(f).slice(1).map(bytesOf)))
    .sort((a,b) => b-a).slice(0,4).reduce((a,b) => a+b, 0);
  const portraitPages = nativePortraitPaths(manifest).map(bytesOf);
  // Twelve contiguous cards can straddle two adjacent 32-portrait banks.
  const pickerPortraitBytes = Math.max(0, ...portraitPages.map((bytes,i) => bytes + (portraitPages[i+1] || 0)));
  const lineup = selectable.map(f => {
    const paths = [atlasPath(f), motionPath(f)].filter(path => path && !g.startup.includes(path));
    // HD rows stream independently. Count the largest possible first row for each selected fighter.
    return sum(paths) + (f.native ? bytesOf(nativePaths(f)[0]) : Math.max(0, ...detailPaths(f).map(bytesOf)));
  }).sort((a, b) => b - a).slice(0, 4).reduce((total, n) => total + n, 0);
  const deferred = (deferredScripts || DEFERRED_SCRIPTS).filter(path => !scriptPaths.includes(path));
  const firstTransform = transformPaths(manifest, 0).slice(0, 1);
  const firstStageBytes = titleBytes + sum(firstTransform) + sum(deferred) + sum(g.boards) + sum(g.scenery(0)) + lineup + bytesOf(PORTRAITS) + bytesOf(FIGHTER_PROJECTILES) + sum(g.firstBoss.concat(g.ufo, g.fx, g.shadows.slice(0, 1)));
  return {
    titleBytes: titleBytes,
    firstStageBytes: firstStageBytes,
    nativeStreamBurstBytes: nativeStreamBurstBytes,
    pickerPortraitBytes: pickerPortraitBytes,
    criticalRequests: 1 + scriptPaths.length + g.startup.length + g.firstBoss.length + firstTransform.length,
    startupImages: g.startup.length,
    firstBossImages: g.firstBoss.length,
    ufoImages: g.ufo.length,
    scriptCount: scriptPaths.length,
  };
}

function lru(cap) {
  const map = new Map();
  return {
    get: function (key) {
      if (!map.has(key)) return undefined;
      const value = map.get(key);
      map.delete(key);
      map.set(key, value);
      return value;
    },
    set: function (key, value) {
      if (map.has(key)) map.delete(key);
      map.set(key, value);
      while (map.size > cap) {
        const oldest = map.keys().next().value;
        map.delete(oldest);
      }
    },
    get size() { return map.size; },
    clear: function () { map.clear(); },
  };
}

function groupOf(src) {
  if (src.indexOf('/bosses/transformations/') >= 0) return 'transform';
  if (src.indexOf('/bosses/actions/') >= 0) return 'action';
  if (/\/fighters\/[^/]+\/native-\d+\.webp$/.test(src)) return 'fighterNative';
  if (/\/fighters\/[^/]+\/detail-\d+\.webp$/.test(src)) return 'fighterDetail';
  if (src.indexOf('/fighters/') >= 0) return 'fighter';
  if (src.indexOf('/bosses/') >= 0) return 'boss';
  if (src.indexOf('/stages/') >= 0) return 'stage';
  if (src.indexOf('/ufo/') >= 0) return 'ufo';
  if (src.indexOf('/shadows/') >= 0) return 'shadow';
  return 'other';
}

function create(opts) {
  opts = opts || {};
  const records = new Map();
  // Four active fighters plus one picker preview. Retire old masters as the selection changes.
  const fighterDetails = new Map();
  const compactBodies = new Map();
  const portraitPages = new Map();
  const nativeMetadata = new Map();
  const nativePages = new Map();
  const queue = [];
  const decodeQueue = [];
  const maxLoad = opts.loadSlots || LOAD_SLOTS;
  const maxDecode = opts.decodeSlots || DECODE_SLOTS;
  const maxAttempts = opts.attempts || ATTEMPTS;
  const base = opts.base;
  const delays = opts.delays || [150, 400];
  const schedule = opts.schedule || function (fn, ms) { setTimeout(fn, ms); };
  const now = opts.now || function () { return root.performance && root.performance.now ? root.performance.now() : Date.now(); };
  let loadSlots = 0;
  let decodeSlots = 0;
  let peakLoad = 0;
  let peakDecode = 0;
  let clock = 0;
  let startupAt = -Infinity;
  let stagePins = new Set(), transformPins = new Set(), actionPins = new Set();
  let stageIndex = -1, stageManifest, stageAt = 0;
  let level = LEVELS.high;
  let pendingStageArt = [];
  const timings = [];

  function newImage() {
    if (opts.Image) return new opts.Image();
    return new root.Image();
  }

  function enqueue(rec) {
    if (rec.priority <= 0) {
      let i = 0;
      while (i < queue.length && queue[i].priority <= 0) i++;
      queue.splice(i, 0, rec);
    } else queue.push(rec);
  }

  function pump() {
    while (loadSlots < maxLoad) {
      let idx = -1;
      for (let i = 0; i < queue.length; i++) if (queue[i].state === 'queued') { idx = i; break; }
      if (idx < 0) break;
      const rec = queue.splice(idx, 1)[0];
      startLoad(rec);
    }
    while (decodeSlots < maxDecode && decodeQueue.length) startDecode(decodeQueue.shift());
  }

  function startLoad(rec) {
    rec.state = 'loading';
    rec.began = now();
    loadSlots++;
    if (loadSlots > peakLoad) peakLoad = loadSlots;
    const token = ++rec.token;
    const img = rec.img;
    const fail = function () {
      if (rec.token !== token || rec.state !== 'loading') return;
      loadSlots = Math.max(0, loadSlots - 1);
      retry(rec);
      pump();
    };
    const ok = function () {
      if (rec.token !== token || rec.state !== 'loading') return;
      if (!(img.naturalWidth > 0)) { fail(); return; }
      rec.state = 'downloaded';
      if (rec.pin === 'startup') startupAt = now();
      loadSlots = Math.max(0, loadSlots - 1);
      decodeQueue.push(rec);
      pump();
    };
    img.onload = ok;
    img.onerror = fail;
    // On a slow link the browser sends the art of the moment before music and later art.
    if (level.lean) img.fetchPriority = rec.priority ? 'low' : 'high';
    try { img.src = resolve(rec.src, base); }
    catch (err) { fail(); return; }
    if (img.complete && img.naturalWidth > 0) ok();
    if (rec.pin === 'startup' && rec.state === 'loading') {
      const began = now();
      const watch = function () {
        if (rec.token !== token || rec.state !== 'loading') return;
        const left = Math.max(began, startupAt) + STALL_MS - now();
        if (left > 0) { schedule(watch, left); return; }
        rec.attempts = maxAttempts; // straight to the error panel, whose RETRY starts a new request
        img.onload = img.onerror = null;
        try { img.src = ''; } catch (err) { /* fake images may reject an empty src */ }
        fail();
      };
      schedule(watch, STALL_MS);
    }
  }

  function startDecode(rec) {
    rec.state = 'decoding';
    decodeSlots++;
    if (decodeSlots > peakDecode) peakDecode = decodeSlots;
    const token = rec.token;
    const finish = function () {
      if (rec.token !== token || rec.state !== 'decoding') return;
      rec.state = 'ready';
      rec.decoded = rec.img.naturalWidth * rec.img.naturalHeight * 4;
      rec.ms = now() - rec.t0;
      timings.push({ src: rec.src, ms: rec.ms });
      decodeSlots = Math.max(0, decodeSlots - 1);
      const waiters = rec.waiters.splice(0);
      for (let i = 0; i < waiters.length; i++) waiters[i].resolve();
      pump();
    };
    const bad = function () {
      if (rec.token !== token || rec.state !== 'decoding') return;
      decodeSlots = Math.max(0, decodeSlots - 1);
      retry(rec);
      pump();
    };
    let pending = null;
    try { if (typeof rec.img.decode === 'function') pending = rec.img.decode(); }
    catch (err) { pending = Promise.reject(err); }
    if (pending && typeof pending.then === 'function') pending.then(finish, bad);
    else finish();
  }

  function retry(rec) {
    rec.attempts++;
    if (rec.attempts >= maxAttempts) {
      rec.state = 'error';
      rec.retryAt = now() + Math.min(RETRY_MAX_MS, RETRY_MS * 2 ** rec.failures);
      rec.failures++;
      const waiters = rec.waiters.splice(0);
      const err = new Error('asset failed: ' + rec.src);
      err.src = rec.src;
      for (let i = 0; i < waiters.length; i++) waiters[i].reject(err);
      return;
    }
    rec.state = 'backoff';
    const delay = delays[Math.min(rec.attempts - 1, delays.length - 1)];
    schedule(function () {
      if (rec.state !== 'backoff') return;
      rec.state = 'queued';
      rec.priority = 0;
      enqueue(rec);
      pump();
    }, delay);
  }

  function request(src, opts2) {
    opts2 = opts2 || {};
    clock++;
    let rec = records.get(src), failed = null;
    if (rec && rec.state === 'error' && (opts2.retry || now() >= rec.retryAt)) {
      records.delete(src);
      failed = rec;
      rec = null;
    }
    const priority = opts2.prefetch ? 1 : 0;
    if (!rec) {
      rec = {
        src: src, group: groupOf(src), state: 'queued', attempts: 0, token: 0,
        failures: failed && !opts2.retry ? failed.failures : 0,
        waiters: [], pin: opts2.pin || failed?.pin || '', used: clock, t0: now(), img: newImage(),
        decoded: 0, priority: priority, ms: 0,
      };
      records.set(src, rec);
      enqueue(rec);
      pump();
    } else {
      rec.used = clock;
      if (opts2.pin) rec.pin = opts2.pin;
      if (rec.state === 'queued' && priority < rec.priority) {
        rec.priority = priority;
        const at = queue.indexOf(rec);
        if (at >= 0) queue.splice(at, 1);
        enqueue(rec);
        pump();
      }
    }
    let promise;
    if (rec.state === 'ready') promise = Promise.resolve();
    else if (rec.state === 'error') promise = Promise.reject(Object.assign(new Error('asset failed: ' + src), { src: src }));
    else promise = new Promise(function (resolvePromise, rejectPromise) { rec.waiters.push({ resolve: resolvePromise, reject: rejectPromise }); });
    return { promise: promise, record: rec };
  }

  function image(src, opts2) {
    const job = request(src, opts2);
    job.promise.catch(function () {});
    return job.record.img;
  }

  function retainedImage(src, prefetch) {
    const rec = records.get(src);
    return !rec || (rec.state === 'error' && now() >= rec.retryAt) ? image(src, { prefetch }) : rec.img;
  }

  function fighterImage(owners, id, src) {
    let pages = owners.get(id);
    if (pages) owners.delete(id);
    else {
      if (owners.size >= DETAIL_OWNERS) {
        const first = owners.keys().next().value;
        for (const previous of owners.get(first)) drop(records.get(previous));
        owners.delete(first);
      }
      pages = new Set();
    }
    owners.set(id, pages);
    if (pages.has(src)) return retainedImage(src, false);
    pages.add(src);
    return image(src);
  }

  function fighterDetail(id, row) { return fighterImage(fighterDetails, id, detailPath(id, row)); }
  function fighterAtlas(fighter) { return fighterImage(compactBodies, fighter.id, atlasPath(fighter)); }

  function nativePortrait(page) {
    const src = nativePortraitPath(page);
    if (portraitPages.delete(src)) {
      portraitPages.set(src, true);
      return retainedImage(src, false);
    }
    if (portraitPages.size >= PORTRAIT_PAGES) {
      const oldest = portraitPages.keys().next().value;
      drop(records.get(oldest));
      portraitPages.delete(oldest);
    }
    portraitPages.set(src,true);
    return image(src);
  }

  function nativeMeta(fighter) {
    if (!fighter.native) return null;
    let record = nativeMetadata.get(fighter.id);
    if (record) {
      nativeMetadata.delete(fighter.id);
      nativeMetadata.set(fighter.id, record);
      if (now() < record.retryAt) return record.data;
    } else if (nativeMetadata.size >= DETAIL_OWNERS) {
      const oldest = nativeMetadata.keys().next().value;
      nativeMetadata.get(oldest).controller?.abort();
      nativeMetadata.delete(oldest);
    }
    const controller = root.AbortController ? new root.AbortController() : null;
    record = { data: null, retryAt: Infinity, controller };
    nativeMetadata.set(fighter.id, record);
    const path = 'assets/fighters/' + fighter.id + '/native.json';
    const fetchMeta = opts.fetch || root.fetch;
    if (fetchMeta) fetchMeta.call(root, resolve(path, base), { signal: controller?.signal }).then(response => {
      if (!response.ok) throw Error(path);
      return response.json();
    }).then(data => { record.data = data; }).catch(() => { record.retryAt = now() + 5000; });
    return record.data;
  }

  function nativePage(fighter, index) {
    if (!level.nativePages || !Number.isInteger(index) || index < 0 || index >= fighter.nativePages) return null;
    const path = 'assets/fighters/' + fighter.id + '/native-' + index + '.webp';
    if (nativePages.delete(path)) {
      nativePages.set(path, true);
      return retainedImage(path, true);
    }
    // The compact sheet loads independently. Stage-critical downloads take precedence
    // over the higher-resolution page, including on a direct join to an active stage.
    if (pendingStageArt.length) {
      if (pendingStageArt.some(src => !loaded(src) && records.get(src)?.state !== 'error')) return null;
      pendingStageArt = [];
    }
    if (nativePages.size >= level.nativePages) {
      const oldest = nativePages.keys().next().value;
      drop(records.get(oldest));
      nativePages.delete(oldest);
    }
    nativePages.set(path, true);
    return image(path, { prefetch: true });
  }

  function preload(list, onProgress) {
    if (!list.length) {
      if (onProgress) onProgress(1);
      return Promise.resolve();
    }
    let done = 0;
    return Promise.all(list.map(function (src) {
      const pin = src.indexOf('/fighters/') >= 0 ? 'fighter' : 'startup';
      return request(src, { pin: pin, retry: true }).promise.then(function () {
        done++;
        if (onProgress) onProgress(done / list.length);
      });
    }));
  }

  function prefetch(list) {
    for (let i = 0; i < list.length; i++) request(list[i], { prefetch: true }).promise.catch(function () {});
  }

  function drop(rec) {
    if (rec.state === 'loading') loadSlots = Math.max(0, loadSlots - 1);
    if (rec.state === 'decoding') decodeSlots = Math.max(0, decodeSlots - 1);
    rec.state = 'dead';
    rec.token++;
    const at = queue.indexOf(rec);
    if (at >= 0) queue.splice(at, 1);
    const dec = decodeQueue.indexOf(rec);
    if (dec >= 0) decodeQueue.splice(dec, 1);
    if (rec.img) {
      rec.img.onload = null;
      rec.img.onerror = null;
      try { rec.img.src = ''; } catch (err) { /* fake images may reject an empty src */ }
    }
    const waiters = rec.waiters.splice(0);
    records.delete(rec.src);
    const err = new Error('evicted ' + rec.src);
    for (let i = 0; i < waiters.length; i++) waiters[i].reject(err);
  }

  function evict() {
    records.forEach(function (rec) {
      if ((rec.group === 'transform' && !transformPins.has(rec.src)) ||
          (rec.group === 'action' && !actionPins.has(rec.src)) ||
          ((transformPins.size || actionPins.size) && rec.group === 'boss' && rec.pin === 'stage' && !stagePins.has(rec.src))) drop(rec);
    });
    const extra = { boss: 0, shadow: 0, stage: STAGE_EXTRA, ufo: UFO_EXTRA };
    Object.keys(extra).forEach(function (group) {
      const loose = [];
      records.forEach(function (rec) {
        if (rec.group !== group || rec.state === 'dead') return;
        if (rec.pin === 'fighter' || rec.pin === 'startup') return;
        if (stagePins.has(rec.src)) return;
        if (rec.waiters.length && rec.state !== 'ready') return;
        loose.push(rec);
      });
      loose.sort(function (a, b) { return a.used - b.used; });
      while (loose.length > extra[group]) drop(loose.shift());
    });
    pump();
  }

  // Ask again for art that failed: when its delay is over, or at once on entering a stage.
  function retryFailed(entering) {
    const failed = [], stageArt = ['stage', 'boss', 'shadow', 'transform', 'action'];
    records.forEach(function (rec) {
      if (rec.state !== 'error' || (!entering && now() < rec.retryAt)) return;
      // Nothing to recover for a stage left behind.
      if (stageArt.includes(rec.group) && ![stagePins, transformPins, actionPins].some(pins => pins.has(rec.src))) drop(rec);
      else failed.push(rec);
    });
    const current = new Set(pendingStageArt);
    for (const rec of failed) {
      request(rec.src, { pin: rec.pin, retry: entering, prefetch: !current.has(rec.src) }).promise.catch(function () {});
    }
  }

  // Called for every drawn frame. entering: a run starts or restarts here, even on the same stage.
  function enterStage(index, manifest, entering) {
    if (index < 0 || index >= manifest.bosses.length) return;
    entering = !!entering || stageIndex !== index;
    if (entering) stageAt = now();
    if (stageIndex !== index) { transformPins = new Set(); actionPins = new Set(); }
    stageIndex = index;
    stageManifest = manifest;
    const opening = level.lean ? openingPaths(manifest, index) : null;
    const current = opening ? unique(opening.concat(stagePaths(manifest, index))) : stagePaths(manifest, index);
    pendingStageArt = current;
    // The next boss never shares memory with this one's transformation and action pages.
    const room = !transformPins.size && !actionPins.size;
    const ahead = canPrefetchNext(manifest, index) && (level.lean ? now() - stageAt >= NEXT_STAGE_MS : room);
    const next = ahead ? (room && level.nextBoss ? stagePaths : openingPaths)(manifest, index + 1) : [];
    stagePins = new Set(current.concat(next));
    retryFailed(entering);
    const bossDue = !opening || opening.every(src => loaded(src) || records.get(src)?.state === 'error');
    for (let i = 0; i < current.length; i++) {
      const later = !!opening && !opening.includes(current[i]);
      if (!later || bossDue) request(current[i], { pin: 'stage', prefetch: later }).promise.catch(function () {});
    }
    for (let i = 0; i < next.length; i++) request(next[i], { pin: 'stage', prefetch: true }).promise.catch(function () {});
    evict();
  }

  // Take on a graphics level. Going down gives the high-resolution fighter art back at once; what the
  // new level still draws is asked for again and comes from the browser's cache.
  function setLevel(name) {
    const next = LEVELS[name] || LEVELS.high;
    if (next === level) return;
    if (next.nativePages < level.nativePages) {
      for (const src of nativePages.keys()) forget(src);
      nativePages.clear();
      for (const pages of fighterDetails.values()) pages.forEach(forget);
      fighterDetails.clear();
    }
    level = next;
    pump();
  }

  function forget(src) { const rec = records.get(src); if (rec) drop(rec); }

  // Back online, or back from the background: ask for failed art now instead of after its delay,
  // start downloads again that have hung since before, and let go of images the browser emptied.
  function revive() {
    retryFailed(true);
    nativeMetadata.forEach(function (record) { if (!record.data && record.retryAt < Infinity) record.retryAt = 0; });
    records.forEach(function (rec) {
      if (rec.state === 'ready' && !(rec.img.naturalWidth > 0)) drop(rec); // the next draw asks again
      else if (rec.state === 'loading' && now() - rec.began >= STALL_MS) {
        rec.token++;
        loadSlots = Math.max(0, loadSlots - 1);
        rec.img.onload = rec.img.onerror = null;
        try { rec.img.src = ''; } catch (err) { /* fake images may reject an empty src */ }
        rec.state = 'queued';
        enqueue(rec);
      }
    });
    pump();
  }

  // How much of what a stage shows before its boss is here: its scenery, Shadows and the fighters.
  function openingProgress() {
    let done = 0, total = 0;
    const count = function (src) {
      const rec = records.get(src);
      if (!rec || rec.state === 'error') return;
      total++;
      if (rec.state === 'ready') done++;
    };
    if (stageIndex >= 0) openingPaths(stageManifest, stageIndex).forEach(count);
    records.forEach(function (rec) { if (rec.group === 'fighter' && /\/atlas\.webp$/.test(rec.src)) count(rec.src); });
    return total ? done / total : 1;
  }

  function setTransformPages(paths) {
    if (paths.length > 2 || paths.some(src => groupOf(src) !== 'transform')) {
      throw new Error('Expected at most two authored transformation pages');
    }
    if (paths.length === transformPins.size && paths.every(src => transformPins.has(src))) return;
    transformPins = new Set(paths);
    if (stageIndex >= 0) enterStage(stageIndex, stageManifest);
    for (let i = 0; i < paths.length; i++) request(paths[i], { prefetch: i > 0 }).promise.catch(function () {});
    evict();
  }

  function setActionPages(paths) {
    if (paths.length > 2 || paths.some(src => groupOf(src) !== 'action')) {
      throw new Error('Expected at most two authored action pages');
    }
    if (paths.length === actionPins.size && paths.every(src => actionPins.has(src))) return;
    actionPins = new Set(paths);
    if (stageIndex >= 0) enterStage(stageIndex, stageManifest);
    for (let i = 0; i < paths.length; i++) request(paths[i], { prefetch: i > 0 }).promise.catch(function () {});
    evict();
  }

  function loaded(src) {
    const rec = records.get(src);
    return rec?.state === 'ready' ? rec.img : null;
  }

  function status() {
    const resident = { boss: 0, transform: 0, action: 0, stage: 0, fighter: 0, ufo: 0, other: 0 };
    const decoded = { boss: 0, transform: 0, action: 0, stage: 0, fighter: 0, ufo: 0, other: 0 };
    const errors = [];
    let pending = 0;
    let ready = 0;
    records.forEach(function (rec) {
      if (rec.state === 'ready') {
        ready++;
        resident[rec.group] = (resident[rec.group] || 0) + 1;
        decoded[rec.group] = (decoded[rec.group] || 0) + rec.decoded;
      } else if (rec.state === 'error') errors.push(rec.src);
      else if (rec.state !== 'dead') pending++;
    });
    return { pending: pending, ready: ready, error: errors.length, errors: errors, resident: resident, decoded: decoded, timings: timings.slice() };
  }

  function debug() {
    return { loadSlots: loadSlots, decodeSlots: decodeSlots, peakLoad: peakLoad, peakDecode: peakDecode, queued: queue.length, records: records.size };
  }

  return { request: request, image: image, fighterAtlas: fighterAtlas, fighterDetail: fighterDetail, nativeMeta: nativeMeta, nativePortrait: nativePortrait, nativePage: nativePage, loaded: loaded, preload: preload, prefetch: prefetch,
    enterStage: enterStage, setLevel: setLevel, revive: revive, openingProgress: openingProgress, setTransformPages: setTransformPages, setActionPages: setActionPages, status: status, debug: debug };
}

let singleton = null;
function shared() {
  if (!singleton) {
    const base = root.document && root.document.baseURI ? root.document.baseURI : undefined;
    singleton = create({ base: base });
    if (root.addEventListener) root.addEventListener('online', singleton.revive);
    if (root.document && root.document.addEventListener) root.document.addEventListener('visibilitychange', function () {
      if (root.document.visibilityState !== 'hidden') singleton.revive();
    });
  }
  return singleton;
}

root.AssetLoader = {
  CELL: CELL,
  COLS: COLS,
  LOAD_SLOTS: LOAD_SLOTS,
  DECODE_SLOTS: DECODE_SLOTS,
  ATTEMPTS: ATTEMPTS,
  STAGE_EXTRA: STAGE_EXTRA,
  poseIndex: poseIndex,
  frameRect: frameRect,
  atlasPath: atlasPath,
  motionPath: motionPath,
  detailPaths: detailPaths,
  nativePaths: nativePaths,
  nativePortraitPaths: nativePortraitPaths,
  nativePortraitPath: nativePortraitPath,
  NATIVE_PORTRAIT_SLOTS: NATIVE_PORTRAIT_SLOTS,
  PORTRAIT_PAGES: PORTRAIT_PAGES,
  NATIVE_PAGE_LIMIT: NATIVE_PAGE_LIMIT,
  DETAIL_OWNERS: DETAIL_OWNERS,
  DETAIL_CELL: DETAIL_CELL,
  shadowSheet: shadowSheet,
  portraits: PORTRAITS,
  fighterProjectiles: FIGHTER_PROJECTILES,
  groups: groups,
  enemyProjectileSheet: enemyProjectileSheet,
  stageOnlyBoss: stageOnlyBoss,
  deferBossBanks: deferBossBanks,
  lowerBossActorPath: lowerBossActorPath,
  bossActorFrame: bossActorFrame,
  barActorPageRows: BAR_ACTOR_PAGE_ROWS,
  canPrefetchNext: canPrefetchNext,
  openingPaths: openingPaths,
  NEXT_STAGE_MS: NEXT_STAGE_MS,
  resolve: resolve,
  pageScripts: pageScripts,
  budgetOf: budgetOf,
  lru: lru,
  create: create,
  shared: shared,
};
})(typeof window !== 'undefined' ? window : this);
