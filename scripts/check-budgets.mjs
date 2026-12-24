// C2 transfer budgets. The fixture locks the measured tree; the gates below are the provisional caps.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import vm from 'node:vm';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { inventory, loadAssetLoader, loadManifest } from './check-assets.mjs';
import { buildDist, minifiedLazyScripts, runtimeIndex, FX_BUNDLE } from './build.mjs';
import { MEDIA_LIMITS } from './streamed-media-budget.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const fixturePath = path.join(root, 'tests', 'fixtures', 'asset-baseline.json');
const provenancePath = path.join(root, 'tests', 'fixtures', 'atlas-provenance.json');
const MiB = 1024 * 1024;
// 10.25 MiB: the lazy audio-engine.js / audio-events.js scripts and the audio.js facade count here.
const STATIC_BUDGET_BYTES = 10.25 * MiB;
const TITLE_BUDGET_BYTES = 1.5 * MiB;
const FIRST_STAGE_BUDGET_BYTES = 3 * MiB;
const CRITICAL_REQUESTS = 30;
const FIGHTER_META_SHA256 = 'abf8ee18e934ecf5921aa92043d7fd45015f0db56592ad0a47c07282115d9748';

const SYNTAX = [
  'server/server.js',
  'public/js/ai.js',
  'public/js/combat.js',
  'public/js/audio.js',
  'public/js/audio-engine.js',
  'public/js/audio-events.js',
  'public/js/progress.js',
  'public/js/gamepad.js',
  'public/js/input.js',
  'public/js/main.js',
  'public/js/manifest.js',
  'public/js/net.js',
  'public/js/party-picker.js',
  'public/js/items-panel.js',
  'public/js/party.js',
  'public/js/pier.js',
  'public/js/phone.js',
  'public/js/touch.js',
  'public/js/comeback.js',
  'public/js/asset-loader.js',
  'public/js/crash.js',
  'public/js/feedback-link.js',
  'public/js/render.js',
  'public/js/render-fx.js',
  'public/js/boss-transform-player.js',
  'public/js/boss-transformations.js',
  'public/js/boss-action-player.js',
  'public/js/boss-action-selection.js',
  'public/js/boss-fx-selection.js',
  'public/js/sprite-timeline.js',
  'public/js/sprite-clip-player.js',
  'public/js/boss-morph.js',
  'public/js/boss-morph-field.js',
  'public/js/sim.js',
  'public/js/story.js',
  'tests/story.test.js',
  'tests/sim.test.js',
  'tests/browser-online.cjs',
  'tests/relay-security.test.js',
  'tests/asset-manifest.test.js',
  'tests/asset-version.test.js',
  'tests/asset-version-browser.cjs',
  'tests/atlas.test.js',
  'tests/loading.test.js',
  'tests/boss-transform.test.js',
  'tests/boss-actions.test.js',
  'tests/boss-fx.test.js',
  'tests/browser-boss-fx-cell.cjs',
  'tests/boss-transform-loading.test.js',
  'tests/boss-transform-browser.cjs',
  'tests/budgets.test.js',
  'tests/snapshot-delta.test.js',
  'tests/crash-guard.test.js',
  'tests/gamepad.test.js',
  'tests/input.test.js',
  'tests/controls.test.js',
  'tests/browser-menus.cjs',
  'tests/browser-hub-signin.cjs',
  'tests/party.test.js',
  'tests/browser-party.cjs',
  'tests/fixtures/hub-browser.cjs',
  'tests/hub-mock.cjs',
  'tests/progress.test.js',
  'tests/audio.test.js',
  'tests/audio-engine.test.js',
  'tests/audio-director.test.js',
  'tests/audio-events.test.js',
  'tests/audio-coverage.test.js',
  'tests/audio-robustness.test.js',
  'tests/audio-callers.test.js',
  'tests/atlas-visual.cjs',
  'tests/browser-dist.cjs',
  'tests/release-key.test.js',
  'scripts/build.mjs',
  'scripts/check-assets.mjs',
  'scripts/check-budgets.mjs',
  'scripts/streamed-media-budget.mjs',
  'tests/streamed-media-budget.test.js',
];

export function checkSyntax() {
  const failed = [];
  for (const rel of SYNTAX) {
    const result = spawnSync(process.execPath, ['--check', path.join(root, rel)], { encoding: 'utf8' });
    if (result.status !== 0) failed.push(rel + '\n' + (result.stderr || result.stdout));
  }
  return failed;
}

function sameList(a, b) {
  return a.length === b.length && a.every((item, i) => item === b[i]);
}

export function fighterMetaSha256() {
  const sandbox = { window: {} };
  vm.runInNewContext(fs.readFileSync(path.join(root, 'public', 'js', 'manifest.js'), 'utf8'), sandbox, { filename: 'manifest.js' });
  const fighters = sandbox.window.MANIFEST.fighters.filter(f => !f.cell).map(f => ({ id: f.id, foot: f.foot, box: f.box, hands: f.hands }));
  return crypto.createHash('sha256').update(JSON.stringify(fighters)).digest('hex');
}

export function runtimeBudget(report) {
  const loader = loadAssetLoader();
  const manifest = loadManifest();
  const index = runtimeIndex(report);
  const html = index.html;
  const scripts = loader.pageScripts(html);
  const bytes = new Map(report.files.map(file => [file.path, file.bytes]));
  for (const bundle of index.bundles) bytes.set(bundle.path, bundle.bytes);
  const bundleBytes = index.bundles.reduce((n, bundle) => n + bundle.bytes, 0);
  let lazyBytes = 0; // what minifying the lazy scripts saves (negative)
  for (const script of minifiedLazyScripts()) {
    lazyBytes += script.bytes - bytes.get(script.path);
    bytes.set(script.path, script.bytes);
  }
  // After the title the built page fetches the fx bundle, then ai.js and party-picker.js. A device
  // used by touch also fetches touch.js: see touchFirstStageBytes.
  const deferred = [FX_BUNDLE, 'js/ai.js', 'js/party-picker.js'];
  const budget = loader.budgetOf(manifest, rel => {
    if (!bytes.has(rel)) throw new Error('budget missing ' + rel);
    return bytes.get(rel);
  }, scripts, index.bytes, deferred);
  const atlasFiles = report.files.filter(file => /assets\/fighters\/[^/]+\/atlas\.(png|webp)$/.test(file.path));
  const poses = path.join(root, 'art', 'fighter-poses');
  const poseCount = fs.readdirSync(poses, { withFileTypes: true })
    .filter(dir => dir.isDirectory())
    .reduce((count, dir) => count + fs.readdirSync(path.join(poses, dir.name)).filter(name => /^(?:\d\d|w0\d)\.png$/.test(name)).length, 0);
  return Object.assign(budget, {
    staticBytes: report.publicBytes + bundleBytes + lazyBytes + index.bytes - bytes.get('index.html'),
    baseStaticBytes: report.basePublicBytes + bundleBytes + lazyBytes + index.bytes - bytes.get('index.html'),
    // A phone set to GRAPHICS HIGH: the same art, and touch.js on top. Reported, not gated: by
    // default a phone runs on MEDIUM or LOW, which leaves out most high-resolution fighter art.
    touchFirstStageBytes: budget.firstStageBytes + bytes.get('js/touch.js'),
    bundleBytes,
    optionalMediaBytes: report.optionalMediaBytes,
    nativeLibraryBytes: report.streamedMedia.nativeLibraryBytes,
    audioBytes: report.streamedMedia.audioBytes,
    audioCount: report.streamedMedia.audioCount,
    optionalMediaCount: report.optionalMediaCount,
    maxPresentationDecodedBytes: report.streamedMedia.maxPresentationDecodedBytes,
    fxScratchDecodedBytes: report.fxScratchDecodedBytes,
    atlasCount: atlasFiles.length,
    atlasEdge: atlasFiles.reduce((max, file) => Math.max(max, file.width || 0, file.height || 0), 0),
    poseCount,
    fighterMetaSha256: fighterMetaSha256(),
  });
}

export function assertBudgets(report, built) {
  const expected = JSON.parse(fs.readFileSync(fixturePath, 'utf8'));
  const problems = [];
  const eq = (name, actual, want) => { if (actual !== want) problems.push(`${name}: ${actual} !== ${want}`); };
  eq('assetCount', report.assetCount, expected.assetCount);
  eq('assetBytes', report.assetBytes, expected.assetBytes);
  eq('publicFileCount', report.publicFileCount, expected.publicFileCount);
  eq('publicBytes', report.publicBytes, expected.publicBytes);
  eq('basePublicBytes', report.basePublicBytes, expected.basePublicBytes);
  eq('optionalMediaCount', report.optionalMediaCount, expected.optionalMediaCount);
  eq('nativeLibraryBytes', report.streamedMedia.nativeLibraryBytes, expected.nativeLibraryBytes);
  eq('optionalMediaBytes', report.optionalMediaBytes, expected.optionalMediaBytes);
  eq('audioBytes', report.streamedMedia.audioBytes, expected.audioBytes);
  eq('audioCount', report.streamedMedia.audioCount, expected.audioCount);
  eq('optionalMediaTreeSha256', report.optionalMediaTreeSha256, expected.optionalMediaTreeSha256);
  eq('presentationDecodedBytesMax', report.streamedMedia.maxPresentationDecodedBytes, expected.presentationDecodedBytesMax);
  eq('fxScratchDecodedBytes', report.fxScratchDecodedBytes, expected.fxScratchDecodedBytes);
  eq('optionalMediaBudgetBytes', expected.optionalMediaBudgetBytes, MEDIA_LIMITS.optionalBytes);
  eq('optionalMediaPageBudgetBytes', expected.optionalMediaPageBudgetBytes, MEDIA_LIMITS.encodedPageBytes);
  eq('presentationBudgetBytes', expected.presentationBudgetBytes, MEDIA_LIMITS.presentationBytes);
  eq('staticBudgetBytes', expected.staticBudgetBytes, STATIC_BUDGET_BYTES);
  eq('titleBudgetBytes', expected.titleBudgetBytes, TITLE_BUDGET_BYTES);
  eq('firstStageBudgetBytes', expected.firstStageBudgetBytes, FIRST_STAGE_BUDGET_BYTES);
  eq('criticalRequestBudget', expected.criticalRequestBudget, CRITICAL_REQUESTS);
  eq('assetTreeSha256', report.assetTreeSha256, expected.assetTreeSha256);
  eq('publicTreeSha256', report.publicTreeSha256, expected.publicTreeSha256);
  eq('preloadCount', report.preloadCount, expected.preloadCount);
  eq('preloadBytes', report.preloadCost.bytes, expected.preloadBytes);
  eq('preloadGzipBytes', report.preloadCost.gzipBytes, expected.preloadGzipBytes);
  eq('preloadDecodedBytes', report.preloadCost.decodedBytes, expected.preloadDecodedBytes);
  eq('dynamicRefCount', report.dynamicRefCount, expected.dynamicRefCount);
  if (!sameList(report.unused, expected.unused)) problems.push('unused list changed: ' + report.unused.join(','));
  if (report.missingDynamic.length) problems.push('missing dynamic refs: ' + report.missingDynamic.join(','));
  if (report.missingLiterals.length) problems.push('missing literal refs: ' + report.missingLiterals.join(','));
  if (report.unreadable.length) problems.push('unreadable images: ' + report.unreadable.join(','));
  let budget;
  try { budget = runtimeBudget(report); }
  catch (err) { problems.push(err.message); budget = null; }
  if (budget) {
    if (budget.titleBytes > TITLE_BUDGET_BYTES) problems.push(`title bytes ${budget.titleBytes} exceed ${TITLE_BUDGET_BYTES}`);
    if (budget.firstStageBytes > FIRST_STAGE_BUDGET_BYTES) problems.push(`first stage bytes ${budget.firstStageBytes} exceed ${FIRST_STAGE_BUDGET_BYTES}`);
    if (budget.criticalRequests > CRITICAL_REQUESTS) problems.push(`critical requests ${budget.criticalRequests} exceed ${CRITICAL_REQUESTS}`);
    if (budget.baseStaticBytes > STATIC_BUDGET_BYTES) problems.push(`base public bytes ${budget.baseStaticBytes} exceed ${STATIC_BUDGET_BYTES}`);
    if (budget.atlasCount !== report.manifestFighters) problems.push('fighter atlas count differs from roster length: ' + budget.atlasCount);
    if (budget.atlasEdge > 1024) problems.push('atlas edge ' + budget.atlasEdge);
    if (budget.poseCount !== 240) problems.push('source poses changed: ' + budget.poseCount);
    if (budget.fighterMetaSha256 !== FIGHTER_META_SHA256) problems.push('fighter foot/hand/box metadata changed');
    eq('titleBytes', budget.titleBytes, expected.titleBytes);
    eq('firstStageBytes', budget.firstStageBytes, expected.firstStageBytes);
    eq('pickerPortraitBytes', budget.pickerPortraitBytes, expected.pickerPortraitBytes);
    eq('nativeStreamBurstBytes', budget.nativeStreamBurstBytes, expected.nativeStreamBurstBytes);
    eq('criticalRequests', budget.criticalRequests, expected.criticalRequests);
  }
  if (report.basePublicBytes > STATIC_BUDGET_BYTES) problems.push(`source base public bytes ${report.basePublicBytes} exceed ${STATIC_BUDGET_BYTES}`);
  for (const issue of report.streamedMedia.validationErrors) problems.push(issue.owner + ': ' + issue.message);
  problems.push(...report.streamedMedia.limitErrors);
  const provenance = JSON.parse(fs.readFileSync(provenancePath, 'utf8'));
  if (provenance.shipped !== 'webp' || provenance.webp.shipped !== true || provenance.webp.exact !== true) {
    problems.push('classic atlas provenance is not exact lossless WebP');
  }
  for (const [name, cat] of Object.entries(expected.categories)) {
    eq(name + '.count', report.categories[name].count, cat.count);
    eq(name + '.bytes', report.categories[name].bytes, cat.bytes);
    eq(name + '.gzipBytes', report.categories[name].gzipBytes, cat.gzipBytes);
    eq(name + '.decodedBytes', report.categories[name].decodedBytes, cat.decodedBytes);
  }
  if (built) {
    eq('built asset tree', built.manifest.assetTreeSha256, expected.assetTreeSha256);
    eq('built public tree', built.manifest.publicTreeSha256, expected.publicTreeSha256);
    if (built.distFiles.includes('server/server.js') || built.distFiles.some(file => file.startsWith('tools/') || file.startsWith('tests/'))) {
      problems.push('dist contains non-runtime files');
    }
  }
  const syntax = checkSyntax();
  if (syntax.length) problems.push('syntax\n' + syntax.join('\n'));
  return { expected, problems };
}

// UPDATE_BASELINE=1 rewrites the measured fields of the fixture from the live tree. The budget caps
// (staticBudgetBytes, titleBudgetBytes, ...) and the description stay as reviewed; the gates still run.
export function updateBaseline(report) {
  const expected = JSON.parse(fs.readFileSync(fixturePath, 'utf8'));
  const live = runtimeBudget(report);
  Object.assign(expected, {
    assetCount: report.assetCount,
    assetBytes: report.assetBytes,
    assetMegabytesDecimal: Number((report.assetBytes / 1e6).toFixed(6)),
    assetMebibytes: Number((report.assetBytes / MiB).toFixed(3)),
    publicFileCount: report.publicFileCount,
    publicBytes: report.publicBytes,
    assetTreeSha256: report.assetTreeSha256,
    publicTreeSha256: report.publicTreeSha256,
    preloadCount: report.preloadCount,
    preloadBytes: report.preloadCost.bytes,
    preloadGzipBytes: report.preloadCost.gzipBytes,
    preloadDecodedBytes: report.preloadCost.decodedBytes,
    dynamicRefCount: report.dynamicRefCount,
    titleBytes: live.titleBytes,
    firstStageBytes: live.firstStageBytes,
    nativeStreamBurstBytes: live.nativeStreamBurstBytes,
    pickerPortraitBytes: live.pickerPortraitBytes,
    criticalRequests: live.criticalRequests,
    unused: report.unused.slice(),
    categories: JSON.parse(JSON.stringify(report.categories)),
    basePublicBytes: report.basePublicBytes,
    optionalMediaCount: report.optionalMediaCount,
    optionalMediaBytes: report.optionalMediaBytes,
    nativeLibraryBytes: report.streamedMedia.nativeLibraryBytes,
    audioBytes: report.streamedMedia.audioBytes,
    audioCount: report.streamedMedia.audioCount,
    optionalMediaTreeSha256: report.optionalMediaTreeSha256,
    presentationDecodedBytesMax: report.streamedMedia.maxPresentationDecodedBytes,
    fxScratchDecodedBytes: report.fxScratchDecodedBytes,
  });
  fs.writeFileSync(fixturePath, JSON.stringify(expected, null, 2) + '\n');
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const report = inventory();
  if (process.env.UPDATE_BASELINE === '1') updateBaseline(report);
  let built = null;
  try { built = buildDist(); } catch (err) {
    console.error(err.detail || err.message);
    process.exit(1);
  }
  const result = assertBudgets(report, built);
  if (result.problems.length) {
    console.error(result.problems.join('\n'));
    process.exit(1);
  }
  const live = runtimeBudget(report);
  console.log(`budgets ok: assets ${report.assetCount} (${report.assetBytes} bytes), startup images ${report.preloadCount}, title ${live.titleBytes}, first stage ${live.firstStageBytes} (with touch.js ${live.touchFirstStageBytes}), critical requests ${live.criticalRequests}, total public ${live.staticBytes}, base ${live.baseStaticBytes} <= ${STATIC_BUDGET_BYTES}, core optional ${live.optionalMediaBytes - live.nativeLibraryBytes - live.audioBytes} <= ${MEDIA_LIMITS.optionalBytes}, audio ${live.audioCount} files ${live.audioBytes} <= ${MEDIA_LIMITS.audioBytes}, native library ${live.nativeLibraryBytes} <= ${MEDIA_LIMITS.nativeLibraryBytes}, presentation decoded ${live.maxPresentationDecodedBytes} <= ${MEDIA_LIMITS.presentationBytes}, FX scratch ${live.fxScratchDecodedBytes}`);
}
