// Dialogue stays off the pinned sim: speaker rules, relic grants, and the gated reveal.
'use strict';

const assert = require('assert');
const fs = require('fs');
const path = require('path');
const Story = require('../public/js/story.js');

global.MANIFEST = {
  fighters: [
    { id: 'sproto3106', name: 'Sproto Sheriff' },
    { id: 'vamp', name: 'VAMP' },
    { id: 'guest09', name: 'Red Kev' },
    { id: 'guest10', name: 'Sprotel Bitcoin' },
    { id: 'rivet', name: 'Golden Sproto' },
    { id: 'dumpstar', name: 'Dumpstar' },
    { id: 'forchaneth', name: 'Forchan.eth' },
  ],
};

function seat(f, c, extra) {
  return Object.assign({ f: f, c: c, st: 'idle', l: 2, pa: 0, n: '' }, extra);
}
const party = () => [seat(0, 'local'), seat(1, 'cpu'), seat(2, 'cpu'), seat(3, 'cpu')];
function run(opts) {
  return Story.createRun(Object.assign({ story: true, startStage: 0, profile: {}, persist: false }, opts));
}
function feed(state, snap) {
  const view = Story.feed(state, snap);
  assert.strictEqual(view.hold, false);
  return view;
}
function base(t, extra) {
  return Object.assign({
    t: t, si: 0, mode: 'play', lock: 0, god: 0,
    banner: null, boss: null, players: party(),
  }, extra);
}

const pre = Story.corpus('pre');
const reveal = Story.corpus('reveal');
const bar = Story.corpus('bar');
const all = Story.corpus('all');
assert.ok(!/egregore/i.test(pre), 'the name stays out of every line before the finale');
assert.ok(!/egregore/i.test(bar), 'the bar pour does not say the name again');
assert.ok(/The Egregore/.test(reveal));
assert.ok(/East Bay and Ernest/.test(reveal));
assert.ok(/I made you to keep the count/.test(reveal));
assert.ok(!/\brobots?\b/i.test(all), 'sprotos are not called robots');
assert.ok(!/maker/i.test(pre));
assert.strictEqual(Story.CAST.high.off, true);
assert.ok(!Story.CAST.high.id);
assert.ok(Story.DEFAULTS.length >= 10);

assert.strictEqual(Story.enabledFromQuery('').story, true);
assert.strictEqual(Story.enabledFromQuery('?story=0').story, false);
assert.strictEqual(Story.enabledFromQuery('?cell=1').hubStory, true);
assert.strictEqual(Story.enabledFromQuery('?story=hub').hubStory, true);
assert.strictEqual(Story.lobbyLine().includes('Four seats'), true);
assert.ok(Story.stageWarn(11, false).length > 0);
assert.strictEqual(Story.stageWarn(11, true), '');
assert.ok(!/egregore/i.test(Story.stageWarn(12, false)));

assert.strictEqual(Story.bannerSub({ banner: { sub: 'piloted by bront · GUNNER' } }).includes('worn by the Voice'), true);
assert.ok(Story.bannerSub({ banner: { sub: 'piloted by highsproto · GUNNER' } }).includes('not the door'));
assert.ok(Story.bannerSub({ banner: { sub: 'piloted by sproto3106 · BOMBER' } }).includes('cabinet'));
assert.ok(!/piloted by/i.test(Story.bannerSub({ banner: { sub: 'piloted by sproto3106 · BOMBER' } })));
assert.strictEqual(Story.bannerSub({ banner: { sub: 'phase 2' } }), 'phase 2 · worn by the Voice');
assert.strictEqual(Story.bannerSub({ banner: { sub: 'Tidebreak Marina' } }), null);

assert.strictEqual(Story.gameOverSting('Sproto Sheriff (P1) died twice'), "YOU SHOULDN'T BE AWAKE.");
assert.strictEqual(Story.gameOverSting('Every Sproto is down'), 'PRINT THEM AGAIN.');

const solo = Story.briefingFor({ story: true, solo: true });
const full = Story.briefingFor({ story: true, solo: false });
const mid = Story.briefingFor({ story: true, mid: true });
assert.ok(solo.rows.length < full.rows.length);
assert.ok(solo.rows.some(row => /press/i.test(row.text)));
assert.ok(full.rows.some(row => /Voice can still reach/.test(row.text)));
assert.strictEqual(Story.briefingFor({ story: false }), null);
Story.advanceBrief(solo, 'back');
assert.strictEqual(solo.cancelled, true);
const skipped = Story.briefingFor({ story: true, solo: false });
Story.advanceBrief(skipped, 'skip');
assert.strictEqual(skipped.done, true);
assert.ok(!/egregore/i.test(mid.rows.map(row => row.text).join(' ')));

const fresh = run();
let view = feed(fresh, base(1, { banner: { text: 'STAGE 1', sub: 'Tidebreak Marina' } }));
assert.strictEqual(view.line.name, 'Sproto Sheriff');
assert.ok(/Water's wrong/.test(view.line.text));
view = feed(fresh, base(400, { lock: 1 }));
assert.strictEqual(view.line.name, 'Nobu');
view = feed(fresh, base(800, {
  banner: { text: 'ABYSSAL SALVAGER', sub: 'piloted by bront · GUNNER', boss: true },
  boss: { ph: 0, st: 'enter' },
}));
assert.strictEqual(view.line.name, 'The Voice');
assert.ok(/sank you once/.test(view.line.text));
view = feed(fresh, base(920, {
  banner: { text: 'ABYSSAL SALVAGER', sub: 'piloted by bront · GUNNER', boss: true },
  boss: { ph: 0, st: 'enter' },
}));
assert.strictEqual(view.line.name, 'Sproto Sheriff');

const brand = run();
feed(brand, base(1, { si: 8, banner: { text: 'STAGE 9', sub: 'The Hatchery' } }));
feed(brand, base(300, { si: 8, mode: 'play' }));
view = feed(brand, base(301, { si: 8, mode: 'clear', banner: { text: 'STAGE CLEAR!', sub: 'Every Sproto advances' } }));
assert.ok(view.relics.some(relic => relic.id === 'relic_shadow_brand'));
assert.ok(/hold the count/.test(view.line.text) || view.line.name === 'VAMP');
const glass = run();
view = feed(glass, base(3, { si: 9, mode: 'clear', banner: { text: 'STAGE CLEAR!', sub: 'Every Sproto advances' } }));
assert.ok(view.relics.some(relic => relic.id === 'relic_orbit_glass'));
assert.strictEqual(view.orbit, true, 'the Orbit Glass shows its card once the stage is clear');
assert.strictEqual(feed(glass, base(38, { si: 9, mode: 'clear' })).orbit, true);
assert.strictEqual(feed(glass, base(39, { si: 9, mode: 'clear' })).orbit, false, 'and then STAGE CLEAR! is readable');
const verse = run();
feed(verse, base(1, { si: 9, boss: { ph: 0, st: 'idle' } }));
view = feed(verse, base(2, { si: 9, boss: { ph: 1, st: 'transform' }, banner: { text: 'PORTAL INTERCEPTOR', sub: 'phase 2', boss: true } }));
assert.ok(/not a shop/.test(view.line.text));
assert.strictEqual(view.orbit, false, 'no card covers the boss while it transforms');
const quiet = run({ story: false });
view = feed(quiet, base(4, { si: 8, mode: 'clear' }));
assert.strictEqual(view.relics.length, 0);
assert.strictEqual(view.line, null);

const finale = run({ startStage: 0 });
view = feed(finale, base(5, { si: 12, mode: 'victory', banner: { text: 'VICTORY!', sub: 'All 13 machines are scrap' } }));
assert.ok(view.cutscene);
assert.ok(!/egregore/i.test(view.cutscene.text));
assert.strictEqual(view.finale, true);
const shown = Story.cutsceneAdvance(finale, 'skip');
assert.ok(/Egregore/.test(shown.name + shown.text));
assert.strictEqual(finale.flags.egregore_revealed, true);
let guard = 0;
let card = shown;
while (card && !card.choice && guard++ < 40) card = Story.cutsceneAdvance(finale, 'next');
assert.ok(card.choice);
assert.strictEqual(card.choiceAt, 0);
assert.ok(/East Bay and Ernest/.test(Story.corpus('reveal')));
const afterBar = Story.cutsceneAdvance(finale, 'right');
assert.strictEqual(afterBar.choiceAt, 1);
const pour = Story.cutsceneAdvance(finale, 'next');
assert.ok(/only ever saw the press/.test(pour.text));
assert.ok(!finale.cutscene.done);

const midRun = run({ startStage: 4 });
view = feed(midRun, base(6, { si: 12, mode: 'victory', banner: { text: 'VICTORY!', sub: 'All 13 machines are scrap' } }));
assert.strictEqual(view.cutscene, null);
assert.ok(/quiet/.test(view.line.text));
assert.strictEqual(view.finale, false);
const hub = run({ startStage: 4, hubStory: true });
assert.strictEqual(hub.finaleEligible, true);

const covered = Story.coverOriginals([
  { fid: 4, ctrl: 'local', name: 'Golden Sproto' },
  { fid: 1, ctrl: 'cpu', name: 'VAMP' },
  { fid: 2, ctrl: 'cpu', name: 'Red Kev' },
  { fid: 5, ctrl: 'cpu', name: 'Dumpstar' },
]);
assert.strictEqual(covered[0].fid, 4);
assert.strictEqual(covered[1].fid, 0);
assert.strictEqual(covered[2].fid, 3);
assert.strictEqual(covered[3].fid, 5);
// SCB-L19: a fighter the player chose for a CPU seat is kept; the untouched seats give way.
const chosen = Story.coverOriginals([
  { fid: 1, ctrl: 'local', name: 'VAMP' },
  { fid: 6, ctrl: 'cpu', name: 'Picked', picked: true },
  { fid: 2, ctrl: 'cpu', name: 'Red Kev' },
  { fid: 5, ctrl: 'cpu', name: 'Dumpstar', picked: true },
]);
assert.deepStrictEqual(chosen.map(row => row.fid), [1, 6, 0, 5]);
// SCB-L24: bosses have no danger stripes any more.
assert.ok(!/stripe/i.test(fs.readFileSync(path.join(__dirname, '../public/js/story.js'), 'utf8')));

const humans = [seat(0, 'local'), seat(1, 'local'), seat(5, 'cpu'), seat(4, 'cpu')];
const barks = run({ humans: 2 });
let first = '';
view = feed(barks, base(10, { players: humans.map(p => Object.assign({}, p, { st: 'idle' })) }));
view = feed(barks, base(11, {
  players: humans.map((p, i) => Object.assign({}, p, { st: i === 1 ? 'down' : 'idle' })),
}));
first = view.line && view.line.name;
view = feed(barks, base(400, {
  players: humans.map((p, i) => Object.assign({}, p, { st: i === 0 ? 'down' : 'idle' })),
}));
assert.ok(view.line);
assert.notStrictEqual(view.line.name, first);

const again = run({ profile: { cleared: { 0: 1 }, relics: {} } });
view = feed(again, base(1, { banner: { text: 'STAGE 1', sub: 'Tidebreak Marina' } }));
assert.ok(/Wrong water again/.test(view.line.text));

console.log('story dialogue ok');
