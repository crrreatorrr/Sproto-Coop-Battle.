// Build-time validation of registered, optional boss presentation media and streamed audio.
// Every public file stays in the inventory; only valid stream pages and audio files are split out.
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const scope = {};
scope.window = scope;
for (const name of ['sprite-timeline', 'boss-transform-player', 'boss-fx-selection', 'asset-loader']) {
  vm.runInNewContext(fs.readFileSync(path.join(root, 'public/js', name + '.js'), 'utf8'), scope);
}

export const MEDIA_LIMITS = Object.freeze({
  optionalBytes: 64 * 1024 * 1024,
  nativeLibraryBytes: 384 * 1024 * 1024,
  nativeDecodedPageBytes: 2 * 1024 * 1024,
  encodedPageBytes: 1024 * 1024,
  decodedPageBytes: 8 * 1024 * 1024,
  textureSide: 2048,
  retainedPagesPerStream: 2,
  presentationBytes: 32 * 1024 * 1024,
  // public/audio/** is fetched per loading scope after the first gesture, never at startup.
  audioBytes: 64 * 1024 * 1024,
});

// These are exactly the action names reachable through boss-action-selection.js.
export const ACTION_NAMES = Object.freeze(['walk', 'lane', 'spread', 'homing',
  'charge-windup', 'charge-rush', 'charge-brake', 'sweep', 'signature', 'special', 'dead', 'summon']);
export const LOOPING_ACTION_NAMES = Object.freeze(['walk', 'charge-rush']);
export const FX_NAMES = Object.freeze(Object.keys(scope.CoopBossFxSelection.rows));

export function canonicalStreamPath(src, kind) {
  if (!['transformations', 'actions', 'effects'].includes(kind)) return false;
  const suffix = kind === 'actions' ? 'webp' : '(?:png|webp)';
  return typeof src === 'string' &&
    new RegExp('^assets/bosses/' + kind + '/[a-z0-9][a-z0-9/._-]*\\.' + suffix + '$').test(src) &&
    src.split('/').every(part => part && part !== '.' && part !== '..') &&
    path.posix.normalize(src) === src;
}

// Streamed audio: the sound manifest and the encoded clips under public/audio/, nothing else.
export function canonicalAudioPath(src) {
  return typeof src === 'string' &&
    /^audio\/(?:sound_manifest\.json|[a-z0-9][a-z0-9/._-]*\.(?:ogg|m4a))$/.test(src) &&
    src.split('/').every(part => part && part !== '.' && part !== '..') &&
    path.posix.normalize(src) === src;
}

const safe = value => Number.isSafeInteger(value) && value >= 0;
const unique = values => [...new Set(values)];
const object = value => value && typeof value === 'object' && !Array.isArray(value);
// The FX selector owns serialized phases0/1, even if loader metadata has more.
const runtimeFxPhase = phase => phase === 0 || phase === 1;
const runtimeFxSource = src => typeof src === 'string' &&
  /^assets\/bosses\/[a-z0-9/._-]+\.(png|webp)$/.test(src) &&
  src.split('/').every(part => part && part !== '.' && part !== '..') &&
  !/^assets\/bosses\/(actions|transformations)\//.test(src);
const mentionsEffects = clip => Array.isArray(clip?.pages) && clip.pages.some(page =>
  typeof page?.src === 'string' && /^assets\/bosses\/effects\//.test(page.src));

function fxPlan(clip) {
  if (!clip || typeof clip !== 'object') throw Error('FX clip must be an object');
  const plan = scope.CoopSpriteTimeline.plan(clip, {
    anchorInside: true, maxTextureSide: MEDIA_LIMITS.textureSide,
    maxPageBytes: MEDIA_LIMITS.decodedPageBytes, allowRepeatedSources: true,
    validateSource: runtimeFxSource,
  });
  if (plan.cell.some(n => n !== 96) || clip.frameTicks.length > 64 ||
      plan.coreRect.some((n, i) => n !== [0, 0, 96, 96][i]))
    throw Error('not a runtime-valid native FX plan');
  return plan;
}

export function analyzeStreamedMedia(manifest, registry, files) {
  const byPath = new Map(files.map(file => [file.path, file]));
  const bosses = new Map(manifest.bosses.map((boss, index) => [boss.key, { boss, index }]));
  const errors = [], clips = [], optional = new Map();
  const fail = (owner, message) => errors.push({ owner, message });
  if (!object(registry)) fail('registry', 'expected an object');
  const animations = registry?.animations?.bosses === undefined ? {} : registry.animations.bosses;
  if (registry?.animations !== undefined && !object(registry.animations)) fail('animations', 'expected an object');

  // The real loader retains both fallback phases and their registered FX.
  // Byte classification never changes this stage-lifetime decoded residency.
  function fallbackPaths(boss, index) {
    const paths = boss.phases.flatMap(phase => scope.AssetLoader.stageOnlyBoss(manifest, index)
      ? [phase.sheet, scope.AssetLoader.lowerBossActorPath(phase), phase.proj] : [phase.sheet, phase.proj]).filter(Boolean);
    const rawPhases = animations?.[boss.key]?.phases;
    const phases = Array.isArray(rawPhases) ? rawPhases : [];
    for (const phase of phases) for (const fx of Object.values(phase?.fx || {})) {
      for (const page of Array.isArray(fx?.pages) ? fx.pages : []) {
        const src = page?.src;
        if (runtimeFxSource(src)) paths.push(src);
      }
    }
    return unique(paths);
  }
  const fallback = manifest.bosses.map(fallbackPaths);
  // Only original manifest fallback ownership forbids optional classification.
  // Additional registered FX still appear in fallback above, even when optional.
  const alwaysBase = new Set(manifest.bosses.flatMap(boss =>
    boss.phases.flatMap(phase => [phase.sheet, phase.proj]).filter(Boolean)));
  let fxScratchDecodedBytes = 0;
  const fxScratchPlans = [], ignoredFxScratchPlans = [];
  for (const boss of manifest.bosses) {
    const phases = animations?.[boss.key]?.phases;
    if (!Array.isArray(phases) || phases.length > boss.phases.length || phases.some(phase => !object(phase))) continue;
    phases.forEach((phase, index) => {
      if (!runtimeFxPhase(index)) return;
      for (const [purpose, clip] of Object.entries(phase.fx || {})) {
        const owner = boss.key + '/' + index + '/fx/' + purpose;
        if (!Object.prototype.hasOwnProperty.call(scope.CoopBossFxSelection.rows, purpose)) continue;
        try {
          // Match drawRegisteredBossFx's runtime plan options and its strict
          // native96/full-core/64-frame checks. Reserve
          // for a valid plan even before decode, since it may allocate later.
          const plan = fxPlan(clip);
          const bytes = plan.cell[0] * plan.cell[1] * 4;
          fxScratchDecodedBytes = Math.max(fxScratchDecodedBytes, bytes);
          fxScratchPlans.push({ owner, cell: plan.cell.slice(), decodedBytes: bytes });
        } catch (error) { ignoredFxScratchPlans.push({ owner, reason: error.message }); }
      }
    });
  }

  function register(owner, kind, clip, bossIndex, phase, loop = false) {
    let plan;
    try {
      if (kind === 'transformations') plan = scope.CoopBossTransformPlayer.planClip(clip);
      else if (kind === 'effects') plan = fxPlan(clip);
      else plan = scope.CoopSpriteTimeline.plan(clip, {
        anchorInside: true, maxTextureSide: MEDIA_LIMITS.textureSide,
        maxPageBytes: MEDIA_LIMITS.decodedPageBytes, allowRepeatedSources: true,
        validateSource: src => canonicalStreamPath(src, kind),
      });
      const cell = plan.cell || clip.cell;
      for (const page of plan.pages) {
        if (kind !== 'effects' && !canonicalStreamPath(page.src, kind)) throw Error('noncanonical stream source');
        if (kind === 'effects' && /^assets\/bosses\/effects\//.test(page.src) &&
            !canonicalStreamPath(page.src, kind)) throw Error('noncanonical effects source');
        const file = byPath.get(page.src);
        if (!file) throw Error('missing registered page: ' + page.src);
        if (alwaysBase.has(page.src) && (kind !== 'effects' || canonicalStreamPath(page.src, kind)))
          throw Error('stream source is also retained manifest fallback media: ' + page.src);
        const decoded = page.width * page.height * 4;
        if (!safe(page.width) || !safe(page.height) || !safe(decoded) ||
            !page.width || !page.height || Math.max(page.width, page.height) > MEDIA_LIMITS.textureSide ||
            decoded > MEDIA_LIMITS.decodedPageBytes) throw Error('page exceeds texture/decoded limits: ' + page.src);
        if (file.width !== page.width || file.height !== page.height || file.decodedBytes !== decoded)
          throw Error('page image dimensions disagree with complete runtime grid: ' + page.src);
        if (!safe(file.bytes) || !file.bytes || file.bytes > MEDIA_LIMITS.encodedPageBytes)
          throw Error('page exceeds encoded limit: ' + page.src);
        if (!safe(cell[0] * cell[1] * 4)) throw Error('unsafe held cel size');
      }
      const record = { owner, kind, bossIndex, phase, loop, cell: cell.slice(), pages: plan.pages };
      clips.push(record);
      // A clip is atomic: no page is exempted if any of its metadata/files fail.
      for (const page of plan.pages) {
        if (kind !== 'effects' || canonicalStreamPath(page.src, kind)) optional.set(page.src, byPath.get(page.src));
      }
    } catch (error) { fail(owner, error.message); }
  }

  if (registry?.clips !== undefined && !object(registry.clips)) fail('clips', 'expected an object');
  else for (const [key, clip] of Object.entries(registry?.clips || {})) {
    const entry = bosses.get(key);
    if (!entry) fail('clips/' + key, 'unknown manifest boss');
    else register('clips/' + key, 'transformations', clip, entry.index, null);
  }
  if (!object(animations)) fail('animations/bosses', 'expected an object');
  else for (const [key, value] of Object.entries(animations)) {
    const entry = bosses.get(key), owner = 'animations/bosses/' + key;
    if (!entry) { fail(owner, 'unknown manifest boss'); continue; }
    if (!Array.isArray(value?.phases) || value.phases.length > entry.boss.phases.length) {
      fail(owner, 'invalid manifest phase registration'); continue;
    }
    let invalidPhase = false;
    // AssetLoader.actionPaths dereferences every present phase entry. Its
    // flatMap and this forEach both skip sparse holes, but not null/undefined.
    value.phases.forEach((phase, index) => {
      if (!object(phase)) { fail(owner + '/' + index, 'phase must be an object'); invalidPhase = true; }
    });
    if (invalidPhase) continue;
    value.phases.forEach((phase, index) => {
      if (phase.actions !== undefined && !object(phase.actions)) fail(owner + '/' + index, 'actions must be an object');
      for (const [name, clip] of Object.entries(object(phase.actions) ? phase.actions : {})) {
        const actionOwner = owner + '/' + index + '/actions/' + name;
        if (!ACTION_NAMES.includes(name)) fail(actionOwner, 'unreachable action name');
        else register(actionOwner, 'actions', clip, entry.index, index, LOOPING_ACTION_NAMES.includes(name));
      }
      // Legacy-only malformed FX keeps its existing fallback semantics. New
      // dedicated files qualify only through complete, recognized registrations.
      for (const [purpose, clip] of Object.entries(object(phase.fx) ? phase.fx : {})) {
        if (!mentionsEffects(clip)) continue;
        const fxOwner = owner + '/' + index + '/fx/' + purpose;
        if (!runtimeFxPhase(index)) fail(fxOwner, 'unreachable FX phase');
        else if (!FX_NAMES.includes(purpose)) fail(fxOwner, 'unreachable FX purpose');
        else register(fxOwner, 'effects', clip, entry.index, index);
      }
    });
  }

  // On-entry banks can join the optional download budget. Validate ownership
  // and exact decoded geometry atomically. They still count toward residency
  // in their own stage.
  manifest.bosses.forEach((boss, index) => {
    if (!scope.AssetLoader.deferBossBanks(manifest, index)) return;
    const split = scope.AssetLoader.stageOnlyBoss(manifest, index);
    const owner = boss.key + '/stage-only-banks';
    const banks = [];
    for (const [phaseIndex, phase] of boss.phases.entries()) {
      const stem = 'assets/bosses/' + boss.key + '-p' + (phaseIndex + 1);
      if (split) {
        const actorRows = scope.AssetLoader.barActorPageRows, width = phase.actorCell * phase.columns;
        banks.push(
          { src: phase.sheet, expectedSrc: stem + '.webp',
            width, height: phase.actorCell * actorRows },
          { src: scope.AssetLoader.lowerBossActorPath(phase), expectedSrc: stem + '-lower.webp',
            // Phase one is eleven rows: nine gameplay rows plus two standing-key rows. Phase two stays at nine.
            width, height: phase.actorCell * ((phaseIndex ? 9 : 11) - actorRows) },
          { src: phase.proj, expectedSrc: stem + '-projectiles.png',
            width: phase.fxCell * phase.fxColumns, height: phase.fxCell * (phase.impactRow + 1) });
      } else {
        banks.push(
          { src: phase.sheet, expectedSrc: stem + '.webp', width: 4 * 220, height: (phaseIndex ? 8 : 7) * 220 },
          { src: phase.proj, expectedSrc: stem + '-projectiles.png', width: 4 * 96, height: 4 * 96 });
      }
    }
    const retainedElsewhere = new Set(fallback.flatMap((paths, i) => i === index ? [] : paths));
    const entries = banks.map(({ src, expectedSrc, width, height }) => {
      const file = byPath.get(src), decodedBytes = width * height * 4;
      if (!/^assets\/bosses\/[a-z0-9-]+\.(?:webp|png)$/.test(src) ||
          src !== expectedSrc || retainedElsewhere.has(src) || optional.has(src))
        fail(owner, 'noncanonical or shared stage bank: ' + src);
      else if (!safe(width) || !safe(height) || !file ||
          !width || !height || file.width !== width || file.height !== height ||
          !safe(file.bytes) || !file.bytes || file.bytes > MEDIA_LIMITS.encodedPageBytes ||
          file.decodedBytes !== decodedBytes || decodedBytes > MEDIA_LIMITS.decodedPageBytes ||
          Math.max(width, height) > MEDIA_LIMITS.textureSide)
        fail(owner, 'invalid stage bank dimensions or byte limit: ' + src);
      else return file;
      return null;
    });
    if (entries.length !== (split ? 6 : 4)) fail(owner, 'unexpected bank count for the two stage phases');
    else if (entries.every(Boolean)) entries.forEach(file => optional.set(file.path, file));
  });

  // Each fighter uses at most one 2048×256 row for a new pose. Only visited rows of
  // the active roster participants are retained, independently of the boss page cache.
  const detailSizes = [], compactSizes = [];
  let detailPages = 0;
  let compactAtlases = 0, nativeLibraryBytes = 0, nativeFileCount = 0;
  let largestNativePage = 0, largestNativeTint = 0;
  const nativeSizes = [];
  function validateNative(fighter) {
    const [index, ...pages] = scope.AssetLoader.nativePaths(fighter);
    const metadataFile = byPath.get(index);
    const meta = metadataFile?.nativeMeta;
    if (!meta || ![-1, 1].includes(meta.facing) || !Array.isArray(meta.pages) ||
        !pages.length || pages.length !== meta.pages.length || !Array.isArray(meta.frames) ||
        meta.frames.length < 40 || meta.hands?.length !== meta.frames.length || !object(meta.clips))
      throw Error('missing or invalid native frame table');
    const files = pages.map((src, i) => {
      const page = byPath.get(src);
      if (meta.pages[i] !== path.posix.basename(src) || !page || !safe(page.width) || !safe(page.height) ||
          !page.width || !page.height || page.width > 1024 || page.height > 1024 ||
          page.decodedBytes !== 4 * page.width * page.height || page.decodedBytes > MEDIA_LIMITS.nativeDecodedPageBytes ||
          !safe(page.bytes) || !page.bytes || page.bytes > MEDIA_LIMITS.encodedPageBytes)
        throw Error('invalid native texture page: ' + src);
      return page;
    });
    if (fighter.paired) {
      if (!Array.isArray(meta.pair) || meta.pair.length !== 2 || !Number.isFinite(meta.spacing) || meta.spacing <= 0 ||
          !Array.isArray(meta.compactFrames) || meta.compactFrames.length !== meta.frames.length)
        throw Error('incomplete paired-body registration');
      let start = 0;
      for (const [i,body] of meta.pair.entries()) {
        const end = start + body.count;
        if (body.start !== start || !safe(body.count) || body.count < 40 || end > meta.frames.length ||
            body.compact !== i*40 || ![-1,1].includes(body.facing) || body.box?.length !== 4 ||
            !body.box.every(Number.isFinite) || !object(body.actions) || !object(body.contact))
          throw Error('invalid paired member range');
        if (!meta.compactFrames.slice(start,end).every(n => safe(n) && n >= i*40 && n < (i+1)*40))
          throw Error('paired fallback addresses the wrong body');
        for (const name of ['idle','walk','jab','heavy','cast','ranged','special','recoil','defeat']) {
          const action = body.actions[name], contact = body.contact[name];
          if (!Array.isArray(action) || !action.length || !action.every(n=>safe(n) && n >= start && n < end) ||
              (['jab','heavy','cast','ranged'].includes(name) && !(safe(contact) && contact < action.length)))
            throw Error('invalid paired '+name+' action');
        }
        start = end;
      }
      if (start !== meta.frames.length) throw Error('unowned paired frames');
    }
    let maxTint = 0;
    for (const [i, frame] of meta.frames.entries()) {
      if (!Array.isArray(frame) || frame.length !== 9 || !frame.every(Number.isFinite)) throw Error('invalid native frame ' + i);
      const [page, x, y, w, h, , , dw, dh] = frame;
      if (![page,x,y,w,h].every(safe) || !w || !h || !files[page] ||
          x + w > files[page].width || y + h > files[page].height || dw <= 0 || dh <= 0 ||
          !Array.isArray(meta.hands[i]) || meta.hands[i].length !== 2 || !meta.hands[i].every(Number.isFinite))
        throw Error('invalid native source rectangle or grip ' + i);
      maxTint = Math.max(maxTint, w * h * 4);
    }
    if (meta.rangedClip && !Object.hasOwn(meta.clips, meta.rangedClip)) throw Error('unregistered native ranged clip');
    if (Object.values(meta.clips).some(range => !Array.isArray(range) || range.length !== 2 ||
        !range.every(safe) || !range[1] || range[0] + range[1] > meta.frames.length)) throw Error('invalid native clip range');
    for (const file of [metadataFile, ...files]) {
      optional.set(file.path, file);
      nativeLibraryBytes += file.bytes;
      nativeFileCount++;
    }
    for (const file of files) {
      nativeSizes.push(file.decodedBytes);
      largestNativePage = Math.max(largestNativePage, file.bytes);
    }
    largestNativeTint = Math.max(largestNativeTint, maxTint);
    return fighter.paired ? 80 : meta.frames.length;
  }
  for (const fighter of manifest.fighters || []) {
    let decoded = 0, nativeFrames = 0;
    if (fighter.native) {
      try { nativeFrames = validateNative(fighter); }
      catch (error) { fail(fighter.id, error.message); }
    }
    if (fighter.cell === 64) {
      const src = scope.AssetLoader.atlasPath(fighter), file = byPath.get(src);
      const frames = Math.max(40, nativeFrames, ...Object.values(fighter.clips || {}).map(([start, count]) => start + count));
      const cols = fighter.native && frames > 128 ? 16 : 8;
      const width = cols * 64, height = Math.ceil(frames / cols) * 64;
      if (!file || file.width !== width || file.height !== height ||
          file.decodedBytes !== width * height * 4 || file.decodedBytes > MEDIA_LIMITS.decodedPageBytes ||
          !safe(file.bytes) || !file.bytes || file.bytes > MEDIA_LIMITS.encodedPageBytes) {
        fail(fighter.id, 'invalid streamed compact atlas: ' + src);
      } else {
        optional.set(src, file);
        if (fighter.native) nativeLibraryBytes += file.bytes;
        compactSizes.push(file.decodedBytes);
        compactAtlases++;
      }
    }
    for (const src of scope.AssetLoader.detailPaths(fighter)) {
      const file = byPath.get(src);
      if (!file || file.width !== 2048 || file.height !== 256 || file.decodedBytes !== 2048 * 256 * 4 ||
          !safe(file.bytes) || !file.bytes || file.bytes > MEDIA_LIMITS.encodedPageBytes) {
        fail(fighter.id, 'missing or invalid fighter detail row: ' + src);
        continue;
      }
      detailPages++;
      decoded += file.decodedBytes;
      optional.set(src, file);
    }
    detailSizes.push(decoded);
  }
  const portraitSizes = [];
  for (const src of scope.AssetLoader.nativePortraitPaths(manifest)) {
    const file = byPath.get(src);
    if (!file || file.width !== 224 || file.height !== 112 || file.decodedBytes !== 224 * 112 * 4 ||
        !safe(file.bytes) || !file.bytes || file.bytes > MEDIA_LIMITS.encodedPageBytes) {
      fail(src, 'invalid native portrait bank');
      continue;
    }
    nativeFileCount++;
    nativeLibraryBytes += file.bytes;
    optional.set(src, file);
    portraitSizes.push(file.decodedBytes);
  }
  const maxPortraitBytes = portraitSizes.slice(0, scope.AssetLoader.PORTRAIT_PAGES).reduce((a,b) => a+b, 0);
  const residentLimit = sizes => sizes.sort((a, b) => b - a)
    .slice(0, scope.AssetLoader.DETAIL_OWNERS).reduce((a, b) => a + b, 0);
  const maxNativePageBytes = nativeSizes.sort((a,b) => b-a).slice(0, scope.AssetLoader.NATIVE_PAGE_LIMIT).reduce((a,b) => a+b, 0);
  const maxFighterSheetBytes = residentLimit(detailSizes) + residentLimit(compactSizes) + maxNativePageBytes + largestNativeTint + maxPortraitBytes;
  // Audio is its own optional class: decoded by Web Audio per scope, outside every image limit.
  const audioPaths = new Set();
  let audioBytes = 0;
  for (const file of files) {
    if (!/^audio\//.test(file.path)) continue;
    if (!canonicalAudioPath(file.path) || !safe(file.bytes) || !file.bytes) {
      fail(file.path, 'noncanonical or empty streamed audio file remains base media');
      continue;
    }
    audioPaths.add(file.path);
    audioBytes += file.bytes;
    optional.set(file.path, file);
  }
  const paths = [...optional.keys()].sort();
  for (const file of files) {
    if (/^assets\/bosses\/(actions|transformations|effects)\//.test(file.path) && !optional.has(file.path))
      fail(file.path, 'unregistered or invalid stream file remains base media');
  }
  const optionalBytes = paths.reduce((sum, src) => sum + optional.get(src).bytes, 0);
  const publicBytes = files.reduce((sum, file) => sum + file.bytes, 0);
  const tree = crypto.createHash('sha256');
  for (const src of paths) {
    const file = optional.get(src);
    tree.update(src + '\0' + file.sha256 + '\0' + file.bytes + '\n');
  }

  const checkedFallback = new Set();
  function decoded(paths, owner) {
    return unique(paths).reduce((sum, src) => {
      const file = byPath.get(src);
      if (!file || !safe(file.decodedBytes) || !file.decodedBytes) {
        if (!checkedFallback.has(src)) { fail(owner, 'missing/unreadable retained image: ' + src); checkedFallback.add(src); }
        return sum;
      }
      return sum + file.decodedBytes;
    }, 0);
  }
  const scenes = [];
  function scene(bossIndex, state, phase, transformPaths, actionPaths, heldBytes, basePaths = fallback[bossIndex]) {
    const all = unique(basePaths.concat(transformPaths, actionPaths));
    scenes.push({ boss: manifest.bosses[bossIndex].key, state, phase,
      fallbackDecodedBytes: decoded(basePaths, 'retained-fallback'),
      transformDecodedBytes: decoded(transformPaths, 'transform-stream'),
      actionDecodedBytes: decoded(actionPaths, 'action-stream'), heldCelBytes: heldBytes,
      fxScratchDecodedBytes,
      retainedTransformPages: unique(transformPaths).length, retainedActionPages: unique(actionPaths).length,
      decodedBytes: decoded(all, 'presentation-scene') + heldBytes + fxScratchDecodedBytes });
  }
  for (let i = 0; i < manifest.bosses.length; i++) {
    // With neither stream pinned the existing loader warms the next boss too.
    scene(i, 'fallback-and-next-prefetch', null, [], [], 0, fallback[i].concat(scope.AssetLoader.canPrefetchNext(manifest, i) ? fallback[i + 1] : []));
    const transform = clips.find(c => c.bossIndex === i && c.kind === 'transformations');
    if (transform) {
      scene(i, 'phase-one-transform-standby', 0, [transform.pages[0].src], [], 0);
      for (let p = 0; p < transform.pages.length; p++) {
        scene(i, 'transform-page-' + p, 1, transform.pages.slice(p, p + 2).map(page => page.src), [],
          transform.cell[0] * transform.cell[1] * 4);
      }
    }
    for (const action of clips.filter(c => c.bossIndex === i && c.kind === 'actions')) {
      for (let p = 0; p < action.pages.length; p++) {
        // Action selection releases its stream during transformation. P1
        // actions coexist with just the first T page; P2 releases all T pages.
        const standby = action.phase === 0 && transform ? [transform.pages[0].src] : [];
        const next = action.pages[p + 1] || (action.loop ? action.pages[0] : null);
        scene(i, action.owner + '/page-' + p, action.phase, standby,
          [action.pages[p], next].filter(Boolean).map(page => page.src), action.cell[0] * action.cell[1] * 4);
      }
    }
  }
  const limitErrors = [];
  if (nativeLibraryBytes > MEDIA_LIMITS.nativeLibraryBytes) limitErrors.push('native fighter library exceeds 384 MiB');
  if (optionalBytes - nativeLibraryBytes - audioBytes > MEDIA_LIMITS.optionalBytes) limitErrors.push('optional encoded media exceeds 64 MiB');
  if (audioBytes > MEDIA_LIMITS.audioBytes) limitErrors.push('streamed audio exceeds 64 MiB');
  for (const row of scenes) {
    if (row.retainedTransformPages > 2 || row.retainedActionPages > 2)
      limitErrors.push(row.boss + '/' + row.state + ': more than two retained pages per stream');
    if (row.decodedBytes > MEDIA_LIMITS.presentationBytes)
      limitErrors.push(row.boss + '/' + row.state + ': retained presentation exceeds 32 MiB');
  }
  return {
    policyVersion: 1, limits: MEDIA_LIMITS, optionalPaths: paths, optionalCount: paths.length,
    optionalBytes, optionalTreeSha256: tree.digest('hex'), basePublicBytes: publicBytes - optionalBytes,
    // Page maxima describe image pages only; audio clips are not texture pages.
    maxEncodedPageBytes: paths.reduce((n, src) => audioPaths.has(src) ? n : Math.max(n, optional.get(src).bytes), 0),
    maxDecodedPageBytes: paths.reduce((n, src) => Math.max(n, (optional.get(src).decodedBytes || 0)), 0),
    audioBytes, audioCount: audioPaths.size,
    maxPresentationDecodedBytes: scenes.reduce((n, row) => Math.max(n, row.decodedBytes), 0),
    nativeFileCount, nativeLibraryBytes, maxPortraitBytes, largestNativePage, maxNativePageBytes, largestNativeTint,
    fighterDetailPageCount: detailPages, fighterCompactAtlasCount: compactAtlases, maxFighterSheetBytes,
    registeredTransformClips: clips.filter(c => c.kind === 'transformations').length,
    registeredActionClips: clips.filter(c => c.kind === 'actions').length,
    fxScratchDecodedBytes, fxScratchPlans, ignoredFxScratchPlans,
    validationErrors: errors, limitErrors, scenes,
    residencyScope: 'Retained boss fallback body/FX banks, legal stream overlap, held cel and one global maximum valid registered-FX scratch. Persistent fighter/scenery/UFO/other loader residency is reported separately, not hidden inside this envelope.',
  };
}
