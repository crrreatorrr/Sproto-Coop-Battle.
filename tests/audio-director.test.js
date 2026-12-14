// Music director (public/js/audio-engine.js, AUDIO_SPEC §8) with a fake clock: menu -> stage ->
// boss_intro -> boss_p1 -> boss_p2 (same place, next bar) -> clear -> victory, the low-health,
// enrage, pause and stage-13 modifiers, game over, mute, and the synth fallback for files that are
// missing or still loading. Uses the fake WebAudio world of audio-engine.test.js.
'use strict';

const assert = require('assert');
const fs = require('fs');
const path = require('path');
const { world, up, flush, S, F } = require('./audio-engine.test.js');

const dB = d => Math.pow(10, d / 20);
const near = (a, b, msg, eps) => assert.ok(Math.abs(a - b) < (eps || 1e-6), (msg || '') + ': ' + a + ' vs ' + b);
const M = (id, o) => S(id, Object.assign({ bus: 'music', group: 'music', files: F('music', id), loop: true, priority: 95, pitchJitter: 0, scope: 'level:0' }, o));
function manifest() {
  const stg = (key, id) => S(id, { bus: 'music', group: 'stinger', files: F('music', id), scope: 'boot', triggers: ['music:stinger:' + key], fallback: key === 'gameover' ? 'bossdown' : key.replace('stage_', '') });
  return { version: 1, formats: ['ogg', 'm4a'], base: 'audio/', sounds: [
    M('mus_menu', { scope: 'menu', triggers: ['music:menu'], fallback: 'music:menu', tempo: { bpm: 100, beatsPerBar: 4 } }),
    M('mus_stage_0', { triggers: ['music:stage:0'], fallback: 'music:stage', tempo: { bpm: 120, beatsPerBar: 4 } }),
    M('mus_stage_1', { scope: 'level:1', triggers: ['music:stage:1'], fallback: 'music:stage' }),
    M('mus_stage_2', { scope: 'level:2', triggers: ['music:stage:2'], fallback: 'music:stage', present: false }),
    M('mus_bar', { scope: ['level:3', 'level:12'], triggers: ['music:stage:3', 'music:stage:12'], fallback: 'music:stage' }),
    M('mus_p1', { scope: 'boss:mecha', family: 'mecha', triggers: ['music:boss_p1:0'], fallback: 'music:boss', tempo: { bpm: 120, beatsPerBar: 4, bars: 8, loopSeconds: 16 } }),
    M('mus_p2', { scope: 'boss:mecha', family: 'mecha', triggers: ['music:boss_p2:0'], fallback: 'music:boss', tempo: { bpm: 120, beatsPerBar: 4, bars: 9, loopSeconds: 18 } }),
    M('mus_finale', { scope: 'finale', triggers: ['music:finale'], fallback: 'music:boss' }),
    stg('stage_start', 'stg_stage_start'), stg('stage_clear', 'stg_stage_clear'), stg('victory', 'stg_victory'), stg('gameover', 'stg_gameover'),
    S('amb_0', { bus: 'ambience', group: 'ambience', files: F('ambience', 'amb_0'), loop: true, pitchJitter: 0, scope: 'level:0', triggers: ['music:ambience:0'] }),
    S('amb_1', { bus: 'ambience', group: 'ambience', files: F('ambience', 'amb_1'), loop: true, scope: 'level:1', triggers: ['music:ambience:1'], present: false }),
    S('sfx_heartbeat_loop', { loop: true, pitchJitter: 0, priority: 95, triggers: ['derive:low_health'] }),
    S('sfx_boss_phase_riser', { group: 'boss', scope: 'boss:shared', triggers: ['ev:transform:boss'], fallback: 'transform' }),
    S('sfx_boss_enrage', { group: 'boss', scope: 'boss:shared' }),
  ] };
}
const durations = { mus_menu: 30, mus_stage_0: 32, mus_stage_1: 30, mus_bar: 30, mus_p1: 16, mus_p2: 18, mus_finale: 40, stg_stage_start: 1.2, stg_stage_clear: 2, stg_victory: 3, stg_gameover: 2.5, amb_0: 20, sfx_heartbeat_loop: 1, sfx_boss_phase_riser: 2 };
function make(opts) {
  const env = world(Object.assign({ manifest: manifest() }, opts));
  for (const id in durations) for (const dir of ['music', 'sfx', 'ambience']) env.dur['audio/' + dir + '/' + id + '.ogg'] = durations[id];
  return env;
}

(async () => {
  const env = make({ search: '?audiolog=1' });
  const B = await up(env), E = env.E, D = E.director;
  ['menu', 'level:0', 'boss:0', 'finale'].forEach(sc => E.preload(sc));
  await flush();
  let t = 1;
  const go = (d, at) => { if (at !== undefined) t = at; env.clock = t; D.update(d); };
  const cur = () => D.debug.cur;
  const last = id => env.srcs(id).pop();
  const stopAt = id => last(id).src.stopAt;

  // ---- menu: the pier theme from its file, no stinger on the first frame the director sees ----
  go({ state: 'menu' }, 1);
  assert.strictEqual(D.state, 'menu');
  assert.strictEqual(cur().id, 'mus_menu');
  assert.strictEqual(env.srcs('stg_').length, 0);
  assert.deepStrictEqual(env.music.pop(), { k: '', si: 0 }, 'the synth loop stops once a file plays');

  // ---- menu -> stage: stinger, then the theme from bar 1 after it; the bed fades in ----
  const stg = id => ({ id }); // stingers come only from direct().stinger
  go({ state: 'stage', stage: 0, mods: {}, stinger: stg('stg_stage_start') }, 5);
  assert.strictEqual(D.state, 'stage');
  assert.strictEqual(last('stg_stage_start').when, 5, 'stage-start stinger');
  near(last('mus_stage_0').when, 6.2, 'theme starts when the stinger ends');
  assert.strictEqual(last('mus_stage_0').off, 0, 'from bar 1');
  near(stopAt('mus_menu'), 6.05, 'menu fades over 1 s');
  near(B.duck.gain.at(5.5), dB(-8), 'the stinger ducks the music -8 dB');
  assert.strictEqual(last('amb_0').src.loop, true, 'ambience bed');
  near(last('amb_0').src.to.gain.at(8), 1, 'bed faded in');
  await flush(); // the menu frame unloaded the run scopes; their small sfx stream back in

  // ---- boss_intro: -18 dB dip, next stage starts streaming ----
  go({ state: 'boss_intro', stage: 0, mods: {} }, 20);
  near(B.duck.gain.at(20.4), dB(-18), 'intro dip');
  assert.ok(!E._.scopes()['level:1'] && !E._.scopes()['boss:1'], 'stage 1 waits until p1 has gone (decoded memory)');
  assert.strictEqual(cur().id, 'mus_stage_0', 'the stage theme plays under the walk-in');

  // ---- boss_p1: family take from its downbeat, on the stage theme's next bar >= 0.1 s ahead ----
  // (stage theme from 6.2, bar 2 s: 22.2 is a bar line, too close, so the next one, 24.2)
  go({ state: 'boss_p1', stage: 0, family: 'mecha', take: 'a', mods: {} }, 22.2);
  assert.strictEqual(cur().id, 'mus_p1');
  near(last('mus_p1').when, 24.2, 'next bar at least 0.1 s ahead'); assert.strictEqual(last('mus_p1').off, 0);
  near(stopAt('mus_stage_0'), 24.35, 'stage theme crossfades out from that bar');
  near(B.duck.gain.at(22.6), 1, 'dip released');

  // ---- boss_p2: riser (its own length, 2 s), then p2 at the same place, on the next bar ----
  go({ state: 'boss_p2', stage: 0, family: 'mecha', take: 'a', mods: {} }, 41.3);
  // p1 started at 24.2; bar = 2 s; riser ends 43.3 -> next bar 44.2; 20 s in, 16 s loop -> 4 s
  const p2 = last('mus_p2');
  near(p2.when, 44.2, 'quantised to the next bar after the riser');
  near((p2.when - 24.2) % 2, 0, 'on a bar line of p1');
  near(p2.off, 4, 'same place in the loop, modulo the decoded loop length');
  assert.strictEqual(p2.src.loopEnd, undefined, 'loops the whole decoded buffer');
  near(p2.src.to.gain.at(44.4), Math.SQRT1_2, 'equal-power crossfade: p2 at -3 dB halfway');
  near(last('mus_p1').src.to.gain.at(44.4), Math.SQRT1_2, 'and p1 too');
  near(stopAt('mus_p1'), 44.65, 'p1 crossfades out over 400 ms');
  near(B.duck.gain.at(41.5), dB(-4), 'music ducked -4 dB under the riser');
  assert.strictEqual(cur().id, 'mus_p2');
  assert.ok(E._.scopes()['level:1'] && !E._.scopes()['boss:1'], 'level:1 streams in at p2; its boss with stage 1');

  // ---- enrage and low health ----
  go({ state: 'boss_p2', stage: 0, mods: { enrage: true, lowHealth: true } }, 46);
  near(B.hs.gain.at(46.5), 4, 'enrage: high-shelf +4 dB');
  assert.strictEqual(env.srcs('sfx_boss_enrage').length, 1, 'enrage one-shot');
  near(B.lp.frequency.at(46.5), 1200, 'low health: low-pass 1.2 kHz');
  const hb = last('sfx_heartbeat_loop');
  assert.ok(hb && hb.src.loop, 'heartbeat loop');
  go({ state: 'boss_p2', stage: 0, mods: { enrage: true, lowHealth: false } }, 48);
  near(B.lp.frequency.at(48.5), 20000, 'released');
  assert.ok(hb.src.stopAt !== null, 'heartbeat stops');
  assert.strictEqual(env.srcs('sfx_boss_enrage').length, 1, 'enrage plays once');

  // ---- final blow -> clear: 220 ms near-silence, boss music fades, stinger once clear comes ----
  go({ state: 'clear', stage: 0, mods: {} }, 50);
  near(B.duck.gain.at(50.1), dB(-30), 'near-silence');
  near(E._.loops().amb.v.gain.gain.value, 1, 'bed before the dip');
  near(B.hs.gain.at(50.5), 0, 'enrage ends with the fight');
  near(stopAt('mus_p2'), 50.22 + 1.2 + 0.05, 'boss music fades over 1.2 s after the silence');
  assert.strictEqual(env.srcs('stg_stage_clear').length, 0);
  go({ state: 'clear', stage: 0, mods: {}, stinger: null }, 51);
  assert.strictEqual(env.srcs('stg_stage_clear').length, 0, 'not before the stage is clear');
  go({ state: 'clear', stage: 0, mods: {}, stinger: stg('stg_stage_clear') }, 52.6);
  assert.strictEqual(env.srcs('stg_stage_clear').length, 1, 'stage-clear stinger');
  go({ state: 'clear', stage: 0, mods: {}, stinger: null }, 53);
  assert.strictEqual(env.srcs('stg_stage_clear').length, 1, 'once');

  // ---- victory: stinger, then the finale theme at -6 dB ----
  go({ state: 'victory', stage: 0, mods: {}, stinger: stg('stg_victory') }, 60);
  assert.strictEqual(last('stg_victory').when, 60);
  near(last('mus_finale').when, 63, 'finale after the stinger');
  near(last('mus_finale').src.to.gain.at(65), dB(-6), 'quiet');
  go({ state: 'finale', stage: 0, mods: {} }, 70);
  assert.strictEqual(env.srcs('mus_finale').length, 1, 'the cutscene keeps the same track');

  // ---- game over -> defeat: music out, stinger, ambience at -6 dB ----
  go({ state: 'stage', stage: 0, mods: {}, stinger: stg('stg_stage_start') }, 80);
  assert.strictEqual(env.srcs('stg_stage_start').length, 2);
  assert.ok(!E._.cache().mus_stage_0, 'the stage theme was released once boss p1 took over');
  await flush();
  assert.strictEqual(cur().id, 'mus_stage_0', 'and streams back when a stage asks for it');
  go({ state: 'defeat', stage: 0, mods: {}, stinger: stg('stg_gameover') }, 90);
  near(stopAt('mus_stage_0'), 90.65, 'music fades over 600 ms');
  assert.strictEqual(last('stg_gameover').when, 90);
  assert.strictEqual(cur(), null);
  near(E._.loops().amb.v ? E._.B().ambience.gain.value * 0 + E._.loops().amb.v.src.to.to.gain.at(90.5) : 0, dB(-6), 'bed stays at -6 dB');

  // ---- pause: music -8 dB + 900 Hz, ambience -10 dB; menus too ----
  go({ state: 'menu', mods: {} }, 100);
  assert.ok(!E._.loops().amb, 'run end stops the bed');
  assert.ok(!E._.scopes()['level:0'] && !E._.scopes()['boss:0'], 'run end unloads level and boss scopes');
  go({ state: 'menu', mods: { pause: true } }, 101);
  near(B.duck.gain.at(101.5), dB(-8), 'paused: -8 dB');
  near(B.lp.frequency.at(101.5), 900, 'paused: 900 Hz');
  near(E._.ducks().ambience.p.at(101.5), dB(-10), 'paused: ambience -10 dB');
  go({ state: 'menu', mods: { pause: false } }, 103);
  near(B.duck.gain.at(103.5), 1); near(B.lp.frequency.at(103.5), 20000);

  // ---- muted: the director waits, then resumes from the current state ----
  env.A.toggle();
  go({ state: 'stage', stage: 0, mods: {} }, 110);
  assert.strictEqual(D.state, 'menu', 'no transitions while muted');
  env.A.toggle();
  go({ state: 'stage', stage: 0, mods: {} }, 111);
  assert.strictEqual(D.state, 'stage');

  // ---- stage 13 is the bar 'wrong': slower and darker ----
  E.preload('level:12'); await flush();
  go({ state: 'stage', stage: 12, mods: { wrong: true } }, 120);
  assert.strictEqual(cur().id, 'mus_bar'); assert.strictEqual(cur().rate, 0.97);
  near(B.lp.frequency.at(120.5), 2400, 'wrong: 2.4 kHz');
  near(B.alp.frequency.at(120.5), 1800, 'wrong: the bed through a 1.8 kHz low-pass');
  go({ state: 'stage', stage: 12, mods: { wrong: false } }, 125);
  near(B.alp.frequency.at(125.5), 20000, 'and open again');

  // ---- a stage whose file is missing plays the legacy synth loop ----
  env.music.length = 0;
  go({ state: 'stage', stage: 2, mods: {} }, 130);
  assert.strictEqual(cur(), null);
  assert.deepStrictEqual(env.music.pop(), { k: 'stage', si: 2 }, 'synth stage loop for stage 2');
  assert.ok(!env.fetches.some(p => /mus_stage_2/.test(p)), 'never fetched');
  go({ state: 'boss_p1', stage: 2, mods: {} }, 140);
  assert.deepStrictEqual(env.music.pop(), { k: '', si: 2 }, 'no boss take for stage 2 in this manifest: silence, not a stale loop');

  // ---- the director log (?audiolog=1) ----
  const lines = env.logs.filter(l => l[0] === 'log').map(l => l[1]);
  ['menu -> stage', 'stage -> boss_intro', 'boss_intro -> boss_p1', 'boss_p1 -> boss_p2', 'boss_p2 -> clear', 'clear -> victory', 'stage -> defeat']
    .forEach(s => assert.ok(lines.some(l => l.indexOf(s) >= 0), 'logged: ' + s));

  // ---- a file still loading: synth first, crossfade to the file when it arrives ----
  {
    const late = make();
    await up(late);
    late.hold = true;
    late.clock = 5; late.E.director.update({ state: 'menu', mods: {} });
    assert.deepStrictEqual(late.music.pop(), { k: 'menu', si: 0 }, 'legacy menu loop while the file streams');
    for (let i = 0; i < 10; i++) { late.release(); await flush(2); }
    await flush();
    assert.strictEqual(late.E.director.debug.cur.id, 'mus_menu', 'the file takes over');
    assert.deepStrictEqual(late.music.pop(), { k: '', si: 0 }, 'and the synth loop stops');
    near(late.srcs('mus_menu').pop().src.to.gain.at(6.5), 1, 'faded in');
  }

  // ---- through the facade with the real router (audio-events.js), when it is in the tree ----
  const events = path.join(__dirname, '..', 'public', 'js', 'audio-events.js');
  if (fs.existsSync(events)) {
    const live = make();
    const win = live.win;
    require('vm').runInContext(fs.readFileSync(events, 'utf8'), require('vm').createContext(Object.assign({ window: win }, { Set, Map, Math, Number, Array, Object, JSON, String })));
    await up(live);
    ['menu', 'level:0', 'boss:0'].forEach(sc => live.E.preload(sc));
    await flush();
    const snap = (t, o) => Object.assign({ t, si: 0, mode: 'play', camX: 0, players: [{ s: 0, hp: 100, mh: 100, st: 'idle', x: 100 }], enemies: [], projs: [], items: [], fx: [], boss: null, hz: [] }, o);
    live.clock = 1; live.A.scene({ screen: 'title', paused: false });
    assert.strictEqual(live.E.director.state, 'menu', 'title screen: menu music');
    live.clock = 2; live.A.scene({ screen: 'game', snap: snap(100), mine: [0] });
    assert.strictEqual(live.E.director.state, 'stage');
    assert.strictEqual(live.srcs('stg_stage_start').length, 1, "the router's stage-start stinger");
    live.clock = 3; live.A.scene({ screen: 'game', snap: snap(160), mine: [0], paused: true });
    near(live.E._.B().duck.gain.at(3.9), dB(-8), 'pause from the view (after the stinger duck)');
    live.clock = 4; live.A.scene({ screen: 'game', snap: snap(170, { boss: { bi: 0, ph: 0, hp: 900, mh: 900, st: 'enter', t: 1, x: 500, y: 60 } }), mine: [0] });
    assert.strictEqual(live.E.director.state, 'boss_intro');
    live.clock = 5; live.A.scene({ screen: 'game', snap: snap(180, { players: [{ s: 0, hp: 10, mh: 100, st: 'idle', x: 100 }], boss: { bi: 0, ph: 0, hp: 900, mh: 900, st: 'enter', t: 11, x: 500, y: 60 } }), mine: [0] });
    near(live.E._.B().lp.frequency.at(5.5), 1200, 'low health from the seats this device plays');
    assert.ok(live.E._.loops()['dl:low_health'], "the router's heartbeat loop");
    const boss = (t, o) => snap(t, { boss: Object.assign({ bi: 0, ph: 0, hp: 900, mh: 900, st: 'idle', t: 50, x: 500, y: 60 }, o) });
    live.clock = 8; live.A.scene({ screen: 'game', snap: boss(400), mine: [0] });
    assert.strictEqual(live.E.director.state, 'boss_p1');
    assert.ok(!live.E._.loops()['dl:low_health'], 'heartbeat stops when the seat recovers');
    assert.strictEqual(live.E.director.debug.cur.id, 'mus_p1');
    live.clock = 20; live.A.scene({ screen: 'game', snap: boss(1100, { ph: 1, st: 'transform', t: 1 }), mine: [0] });
    assert.strictEqual(live.E.director.state, 'boss_p2');
    const p2 = live.srcs('mus_p2').pop();
    const p1w = live.srcs('mus_p1').pop().when;
    near((p2.when - p1w) % 2, 0, 'p2 lands on a bar line of p1'); assert.ok(p2.when >= 22);
    live.clock = 30; live.A.scene({ screen: 'game', snap: boss(1700, { ph: 1, st: 'dead', hp: 0, t: 1 }), mine: [0] });
    assert.strictEqual(live.E.director.state, 'clear');
    near(live.E._.B().duck.gain.at(30.1), dB(-30), 'final blow near-silence');
    live.clock = 32.5; live.A.scene({ screen: 'game', snap: snap(1850, { mode: 'clear' }), mine: [0] });
    assert.strictEqual(live.srcs('stg_stage_clear').length, 1, 'stage-clear stinger when the stage is clear');
    live.clock = 40; live.A.scene({ screen: 'game', snap: snap(2300, { mode: 'gameover' }), mine: [0] });
    assert.strictEqual(live.E.director.state, 'defeat');
    assert.strictEqual(live.srcs('stg_gameover').length, 1);
    live.clock = 41; live.A.scene({ screen: 'loading' });
    assert.strictEqual(live.E.director.state, 'silent');
  }

  // ================= director: bar grid, phase 2 entry, low health, final blow, stingers =================
  // Boss takes whose p1 and p2 differ in bar count (uncanny 24 vs 26, bar 22 vs 24, 26 vs 24), in
  // bpm (140 vs 120) and in loop length. The decoded length is the grid's truth (a pass is
  // bars x bar + 7 ms, as the real Opus files are); the first pair uses the AUDIO_SPEC §9 `music` field.
  const T = (bpm, bars) => ({ bpm, beatsPerBar: 4, bars, loopSeconds: bars * 240 / bpm + 0.007 });
  const pairs = [[T(140, 24), T(140, 26)], [T(128, 22), T(128, 24)], [T(140, 26), T(140, 24)], [T(140, 24), T(120, 22)]];
  function bossWorld() {
    const m = manifest();
    pairs.forEach((p, i) => {
      const si = i + 5, tf = i === 0 ? 'music' : 'tempo';
      m.sounds.push(
        M('mus_q1_' + si, { scope: 'level:' + si, triggers: ['music:boss_p1:' + si], fallback: 'synth:music:boss', [tf]: p[0] }),
        M('mus_q2_' + si, { scope: 'level:' + si, triggers: ['music:boss_p2:' + si], fallback: 'legacy:music:boss', [tf]: p[1] }));
    });
    const w = make({ manifest: m });
    pairs.forEach((p, i) => { w.dur['audio/music/mus_q1_' + (i + 5) + '.ogg'] = p[0].loopSeconds; w.dur['audio/music/mus_q2_' + (i + 5) + '.ogg'] = p[1].loopSeconds; });
    return w;
  }
  const bar = tp => 60 / tp.bpm * 4;
  async function phase2(si, p1Start, transformAt) {
    const w = bossWorld();
    await up(w); [5, 6, 7, 8].forEach(i => w.E.preload('level:' + i)); w.E.preload('boot'); w.E.preload('boss:0'); await flush();
    w.clock = p1Start; w.E.director.update({ state: 'boss_p1', stage: si, mods: {} });
    w.clock = transformAt; w.E.director.update({ state: 'boss_p2', stage: si, mods: {} });
    return { w, p1: w.srcs('mus_q1_' + si).pop(), p2: w.srcs('mus_q2_' + si).pop() };
  }
  {
    // uncanny: the riser (2 s) starts 20.3 bars into p1's second pass; p2 enters on bar 22 of p1,
    // at bar 22 of its own 26, on p1's real grid (each pass is 41.150 s, not 24 x 1.714 s)
    const [a, b] = pairs[0], bA = bar(a), t1 = 10 + a.loopSeconds + 20.3 * bA;
    const { w, p1, p2 } = await phase2(5, 10, t1);
    near(p1.when, 10, 'p1 from its downbeat (nothing was playing)');
    near(p2.when, 10 + a.loopSeconds + 22 * bA, 'next bar of p1 after the riser, on the decoded loop grid');
    near(p2.off, 22 * bar(b), 'the same bar of p2');
    near(p2.off, (p2.when - p1.when) % a.loopSeconds % b.loopSeconds, 'which is the play offset modulo the p2 loop length');
    const naive = (p2.when - 10) / bA;
    assert.ok(Math.abs(naive - Math.round(naive)) > 0.002, 'and not on the drifting bars x bar grid');
    assert.strictEqual(p2.src.loopEnd, undefined, 'p2 loops its whole decoded buffer');
    near(p1.src.stopAt, p2.when + w.E.K.P2_FADE + w.E.K.STOP_PAD, 'p1 crossfades out over 400 ms from the bar line');
    near(p2.src.to.gain.at(p2.when), 0, 'p2 starts silent'); near(p2.src.to.gain.at(p2.when + 0.4), 1, 'and is in after 400 ms');
    near(p2.src.to.gain.at(p2.when + 0.2) ** 2 + p1.src.to.gain.at(p2.when + 0.2) ** 2, 1, 'equal power through the crossfade', 1e-3);
    near(w.E._.B().duck.gain.at(t1 + 0.5), dB(-4), 'the music sits -4 dB under the riser');
  }
  {
    // bar boss: p1 has 22 bars; past its last bar line the next one is the top of the loop -> p2 bar 0
    const [a] = pairs[1], t0 = 5, t1 = t0 + 21.5 * bar(a) - 2;
    const { p2 } = await phase2(6, t0, t1);
    near(p2.when, t0 + a.loopSeconds, 'the top of the next pass (the decoded loop end)');
    near(p2.off, 0, 'p2 from its first bar');
  }
  {
    // 26 -> 24 bars: p1 bar 25 is past p2's end, so it wraps to p2 bar 1 (on p2's grid, not 7 ms early)
    const [a, b] = pairs[2], t0 = 3, t1 = t0 + 24.2 * bar(a) - 2;
    const { p2 } = await phase2(7, t0, t1);
    near(p2.when, t0 + 25 * bar(a), 'bar 25 of p1'); near(p2.off, 1 * bar(b), 'bar 25 mod 24 = bar 1 of p2');
  }
  {
    // bpm differs (140 -> 120) and so does the loop length: p2 enters at the same bar, on its own grid
    const [a, b] = pairs[3], t0 = 2, t1 = t0 + 19.3 * bar(a);
    const { p2 } = await phase2(8, t0, t1);
    near(p2.when, t0 + 21 * bar(a), 'p1 bar 21'); near(p2.off, 21 * bar(b), 'p2 bar 21 (42 s at 120 bpm, not 36 s)');
    assert.ok(p2.off < b.loopSeconds);
  }

  // ---- every transition is quantised: next bar >= 0.1 s ahead, else the next beat, else 1.5 s ----
  {
    const m = manifest();
    m.sounds.find(x => x.id === 'mus_menu').tempo = { bpm: 20, beatsPerBar: 4 }; // 12 s bars, 3 s beats
    const w = make({ manifest: m }); await up(w); ['menu', 'level:0', 'level:1'].forEach(sc => w.E.preload(sc)); await flush();
    w.clock = 1; w.E.director.update({ state: 'menu', mods: {} });
    w.clock = 2; w.E.director.update({ state: 'stage', stage: 0, mods: {} }); // no stinger: a crossfade from the menu
    near(w.srcs('mus_stage_0').pop().when, 4, 'the bar (13 s) is > 2.5 s away: the next beat (4 s)');
    w.clock = 10.95; w.E.director.update({ state: 'stage', stage: 1, mods: {} });
    near(w.srcs('mus_stage_1').pop().when, 12, 'next bar of the stage theme, 0.1 s ahead at least (11.05 -> 12)');
    const s0 = w.srcs('mus_stage_0').pop().src;
    near(s0.to.gain.at(12.75) ** 2 + w.srcs('mus_stage_1').pop().src.to.gain.at(12.75) ** 2, 1, 'equal power', 1e-3);
    w.clock = 20; w.E.director.update({ state: 'menu', mods: {} }); // mus_stage_1 has no tempo
    const mn = w.srcs('mus_menu').pop();
    near(mn.when, 20, 'no tempo: at once'); near(mn.src.to.gain.at(21.5), 1, 'over a 1.5 s crossfade');
    near(w.srcs('mus_stage_1').pop().src.stopAt, 21.5 + w.E.K.STOP_PAD);
    near(mn.src.to.gain.at(20.75), Math.SQRT1_2, 'equal power', 1e-3);
  }

  // ---- holds and dips together: the deepest wins and the next deepest comes back ----
  {
    const w = make(); await up(w); w.E.preload('level:0'); await flush();
    const g = w.E._.B().duck.gain, at = s => { w.clock = s; };
    at(1); w.E.director.update({ state: 'stage', stage: 0, mods: {} });
    at(10); w.E.director.update({ state: 'boss_intro', stage: 0, mods: {} });
    near(g.at(10.3), dB(-18), 'boss intro dip over 300 ms'); assert.ok(g.at(10.1) > dB(-18) + 0.05, 'not a step');
    at(10.5); w.E.duck(-4, 250);
    near(g.at(10.6), dB(-18), 'a heavy impact under the intro dip does not add (-18, not -22)');
    at(11); w.E.director.update({ state: 'boss_intro', stage: 0, mods: { pause: true } });
    near(g.at(11.4), dB(-18), 'pause under the intro: still -18');
    at(12); w.E.director.update({ state: 'boss_p1', stage: 0, mods: { pause: true } });
    near(g.at(12.4), dB(-8), 'the intro dip ends: back to the pause hold, the next deepest');
    at(13); w.E.director.update({ state: 'boss_p1', stage: 0, mods: {} });
    near(g.at(13.4), 1, 'and up when nothing holds it');
  }

  // ---- low health: 1.2 kHz low-pass over 400 ms, the heartbeat loop at -8 dB once, released on
  // recovery; a heartbeat with no file (present: false today) is silent, not a one-shot per frame ----
  for (const present of [true, false]) {
    const m = manifest();
    Object.assign(m.sounds.find(x => x.id === 'sfx_heartbeat_loop'), { present, gainDb: -8 }); // as the shared pack ships it
    const w = make({ manifest: m }); await up(w); w.E.preload('level:0'); w.E.preload('boot'); await flush();
    const lp = w.E._.B().lp.frequency, hbLoop = [{ key: 'low_health', id: 'sfx_heartbeat_loop' }];
    w.clock = 1; w.E.director.update({ state: 'stage', stage: 0, mods: {}, loops: [] });
    w.synth.length = 0;
    for (let i = 0; i < 300; i++) { w.clock = 5 + i / 60; w.E.director.update({ state: 'stage', stage: 0, mods: { lowHealth: true }, loops: hbLoop }); }
    near(lp.at(5.4), 1200, 'low-pass reaches 1.2 kHz in 400 ms');
    assert.ok(lp.at(5.2) > 1300 && lp.at(5.2) < 20000, 'gliding, not jumping');
    assert.strictEqual(lp.calls.filter(x => x.k === 'exp' || x.k === 'lin').length, 1, 'scheduled once (1.2 kHz), not per frame; the first frame schedules nothing because the filter starts open');
    assert.strictEqual(w.srcs('sfx_heartbeat_loop').length, present ? 1 : 0, present ? 'the heartbeat starts once' : 'no file: silence');
    if (present) near(w.srcs('sfx_heartbeat_loop')[0].src.to.gain.at(6), dB(-8), 'heartbeat at -8 dB');
    assert.strictEqual(w.synth.length, 0, 'never a synth one-shot per frame');
    assert.ok(w.E._.loops()['dl:low_health'], 'one loop record');
    w.clock = 12; w.E.director.update({ state: 'stage', stage: 0, mods: {}, loops: [] });
    near(lp.at(12.4), 20000, 'released on recovery');
    assert.ok(!w.E._.loops()['dl:low_health'], 'heartbeat stops');
    if (present) assert.ok(w.srcs('sfx_heartbeat_loop')[0].src.stopAt !== null);
  }

  // ---- update() every frame on a steady state allocates nothing that grows and schedules nothing ----
  {
    const w = make(); await up(w); ['level:0', 'boot', 'boss:0'].forEach(sc => w.E.preload(sc)); await flush();
    const Bq = w.E._.B(), d = { state: 'boss_p2', stage: 0, mods: { lowHealth: true, enrage: true }, ambience: { id: 'amb_0' }, stinger: null, loops: [{ key: 'low_health', id: 'sfx_heartbeat_loop' }] };
    w.clock = 1; w.E.director.update({ state: 'boss_p1', stage: 0, mods: {} });
    w.clock = 2; w.E.director.update(d); w.clock = 3; w.E.director.update(d);
    w.clock = 9; w.E.director.update(d); // the riser, p2's bar and p1's release are behind us
    const snap = () => [w.started.length, w.gains, w.E._.voices().length, w.E._.pool().length, Object.keys(w.E._.loops()).join(), w.E.director.debug.shed.length,
      w.E._.ducks().music.on.length, w.E._.ducks().ambience.on.length, Bq.duck.gain.calls.length, Bq.lp.frequency.calls.length, Bq.hs.gain.calls.length, Bq.alp.frequency.calls.length];
    const before = snap();
    for (let i = 0; i < 1000; i++) { w.clock = 10 + i / 60; w.E.director.update(d); }
    assert.deepStrictEqual(snap(), before, 'no new sources, nodes, voices, loops, ducks or automation over 1000 frames');
  }

  // ---- final blow: 220 ms near-silence (music + ambience -30 dB, enemy + world sfx -12 dB, player and
  // boss sfx untouched), the explode after it, then the boss music fades over 1.2 s ----
  {
    const m = manifest();
    m.sounds.push(S('sfx_boss_explode', { group: 'boss', priority: 90, scope: 'boss:shared', triggers: ['ev:bossdown:boss'], fallback: 'bossdown' }));
    const w = make({ manifest: m }); await up(w); ['level:0', 'boot', 'boss:0'].forEach(sc => w.E.preload(sc)); await flush();
    const Bq = w.E._.B(), md = Bq.duck.gain, ad = w.E._.ducks().ambience.p, K = w.E.K;
    w.clock = 1; w.E.director.update({ state: 'stage', stage: 0, mods: {}, ambience: { id: 'amb_0' } });
    w.clock = 2; w.E.director.update({ state: 'boss_p1', stage: 0, mods: {}, ambience: { id: 'amb_0' } });
    const p1 = w.srcs('mus_p1').pop();
    const sfxCalls = ['sfx', 'boss', 'player'].map(k => Bq[k].gain.calls.length);
    w.clock = 30;
    w.E.play('sfx_boss_explode', {}); // the router's explode, on the same frame as the director's clear
    w.E.director.update({ state: 'clear', stage: 0, mods: {}, ambience: { id: 'amb_0' } });
    for (const [p, name, lo] of [[md, 'music', -30], [ad, 'ambience', -30], [Bq.npc.gain, 'enemy + world sfx', -12]]) {
      near(p.at(30.01), dB(lo), name + ' at ' + lo + ' dB within 10 ms');
      near(p.at(30.219), dB(lo), name + ' held through 220 ms');
      assert.ok(p.at(30.37) > dB(lo) + 0.05, name + ' releasing after 220 ms');
      near(p.at(30.52), 1, name + ' back after the 300 ms release');
    }
    assert.strictEqual(Bq.enemy.to, Bq.npc); assert.strictEqual(Bq.world.to, Bq.npc); assert.strictEqual(Bq.boss.to, Bq.sfx);
    assert.deepStrictEqual(['sfx', 'boss', 'player'].map(k => Bq[k].gain.calls.length), sfxCalls, 'player and boss sfx untouched');
    const ex = w.srcs('sfx_boss_explode').pop();
    near(ex.when, 30 + K.FINAL_MS / 1000, 'the explode plays when the near-silence ends');
    assert.strictEqual(ex.src.to.to, Bq.boss, 'on the boss bus');
    assert.strictEqual(w.E._.ducks().music.on.filter(x => x.k === 'final').length, 1, 'one blow, though both asked');
    near(p1.src.to.gain.at(30.22), 1, 'boss music still up when the silence ends');
    near(p1.src.to.gain.at(30.22 + 0.6), 0.5, 'then fades');
    near(p1.src.to.gain.at(30.22 + K.CLEAR_FADE), 0, 'over 1.2 s');
    assert.strictEqual(w.srcs('stg_stage_clear').length, 0, 'no stage-clear stinger by itself');
    w.clock = 32; w.E.director.update({ state: 'clear', stage: 0, mods: {}, stinger: { id: 'stg_stage_clear' } });
    assert.strictEqual(w.srcs('stg_stage_clear').length, 1, 'stage clear when direct() asks');
  }

  // ---- victory and defeat: stingers only from direct().stinger ----
  {
    const w = make(); await up(w); ['level:0', 'boot', 'finale'].forEach(sc => w.E.preload(sc)); await flush();
    const Bq = w.E._.B();
    w.clock = 1; w.E.director.update({ state: 'stage', stage: 0, mods: {} });
    w.clock = 5; w.E.director.update({ state: 'victory', stage: 0, mods: {}, stinger: null });
    assert.strictEqual(w.srcs('stg_').length, 0, 'no stinger the router did not ask for');
    assert.ok(w.srcs('mus_finale').pop().when <= 7.6, 'the finale on the next bar or beat without one');
    w.clock = 10; w.E.director.update({ state: 'stage', stage: 0, mods: {} });
    w.clock = 20; w.E.director.update({ state: 'victory', stage: 0, mods: {}, stinger: { id: 'stg_victory' } });
    const fin = w.srcs('mus_finale').pop();
    assert.strictEqual(w.srcs('stg_victory').pop().src.to.to, Bq.music, 'the stinger plays on the music bus, past the duck');
    near(fin.when, 23, 'stg_victory (3 s), then mus_finale'); near(fin.src.to.gain.at(25), dB(-6), 'at -6 dB');
    near(Bq.duck.gain.at(20.05), dB(-8), 'the stinger ducks the music -8 dB in 50 ms');
    assert.ok(Bq.duck.gain.at(20.025) > dB(-8) + 0.05, 'not faster');
    near(Bq.duck.gain.at(22.9), dB(-8), 'held for the stinger');
    near(Bq.duck.gain.at(23.25), (1 + dB(-8)) / 2, 'released over 500 ms'); near(Bq.duck.gain.at(23.5), 1);
    w.clock = 30; w.E.director.update({ state: 'stage', stage: 0, mods: {} });
    const st = w.srcs('mus_stage_0').pop();
    w.clock = 40; w.E.director.update({ state: 'defeat', stage: 0, mods: {}, stinger: { id: 'stg_gameover' } });
    near(st.src.stopAt, 40 + 0.6 + w.E.K.STOP_PAD, 'music stopped over 600 ms'); near(st.src.to.gain.at(40.6), 0);
    assert.strictEqual(w.srcs('stg_gameover').length, 1, 'stg_gameover');
    near(w.E._.ducks().ambience.p.at(40.5), dB(-6), 'ambience at -6 dB');
    assert.strictEqual(w.E.director.debug.cur, null);
  }

  // ---- decoded memory: real manifest, real decoded lengths, menu -> stage -> boss_p2 -> next stage ----
  {
    const REAL = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'public', 'audio', 'sound_manifest.json'), 'utf8'));
    const w = world({ manifest: REAL });
    const decoded = { mus_menu_pier: 74.4, mus_boss_uncanny_p1: 44.58, mus_boss_bar_p1: 45.0 }; // where tempo.loopSeconds is stale
    for (const s of REAL.sounds) {
      const sec = decoded[s.id] || (s.tempo || s.music || {}).loopSeconds || 0;
      if (sec) for (const f of s.files) w.dur[f] = sec;
    }
    await up(w); await flush(); if (process.env.MEMDBG) w.E.log = true;
    let peak = 0;
    const measure = async () => { await flush(); let b = 0; for (const id in w.E._.cache()) b += w.E._.cache()[id].bytes; if (b > peak && process.env.MEMDBG) console.log(t, Object.keys(w.E._.cache()).filter(id => w.E._.cache()[id].big).map(id => id + ':' + (w.E._.cache()[id].bytes / 1048576).toFixed(1)).join(' '), (b / 1048576).toFixed(1)); peak = Math.max(peak, b); };
    const steps = [['menu'], ['stage', 0], ['boss_intro', 0], ['boss_p1', 0], ['boss_p2', 0], ['clear', 0], ['stage', 1], ['boss_intro', 1], ['boss_p1', 1], ['boss_p2', 1], ['clear', 1], ['stage', 2]];
    let t = 1;
    for (const [state, stage] of steps) {
      for (let i = 0; i < 4; i++) { w.clock = t; w.E.director.update({ state, stage, mods: {} }); await measure(); t += 3; }
    }
    const MiB = 1048576;
    if (process.env.MEMDBG) console.log(w.logs.filter(l => l[0] === 'log').map(l => l[1]).filter(l => /marina|track|released|music/.test(l)).join('\n'));
    assert.ok(peak <= w.E.budget, 'peak decoded bytes ' + (peak / MiB).toFixed(1) + ' MiB within the ' + w.E.budget / MiB + ' MiB budget');
    console.log('audio director: peak decoded ' + (peak / MiB).toFixed(1) + ' MiB through two boss fights');
  }

  // ---- every state change is logged with ?audiolog=1 (or CoopAudioEngine.log): console and window.__audioLog ----
  {
    const m = manifest(); m.sounds.push(S('sfx_gone', { present: false, fallback: 'synth:hurt' }));
    const w = make({ manifest: m }); await up(w); w.E.log = true; ['level:0', 'boot'].forEach(sc => w.E.preload(sc)); await flush();
    w.clock = 1; w.E.director.update({ state: 'menu', mods: {} });
    w.clock = 2; w.E.director.update({ state: 'stage', stage: 0, mods: {}, stinger: { id: 'stg_stage_start' }, loops: [] });
    w.clock = 9; w.E.director.update({ state: 'stage', stage: 0, mods: { lowHealth: true, pause: true }, loops: [{ key: 'low_health', id: 'sfx_heartbeat_loop' }] });
    w.clock = 10; w.E.director.update({ state: 'stage', stage: 0, mods: {}, loops: [] });
    w.clock = 11; w.synth.length = 0; w.E.play('sfx_gone', {}); w.clock = 12; w.E.play('sfx_gone', {});
    assert.deepStrictEqual(w.synth.map(x => x.k), ['hurt', 'hurt'], '"synth:<key>" fallbacks lose their prefix');
    const lines = w.logs.filter(l => l[0] === 'log').map(l => l[1]);
    ['menu -> stage', 'stinger: - -> stg_stage_start', '-> mus_stage_0', 'mod: lowHealth off -> lowHealth on', 'mod: pause off -> pause on',
      'loop dl:low_health: off -> sfx_heartbeat_loop', 'mod: lowHealth on -> lowHealth off', 'loop dl:low_health: sfx_heartbeat_loop -> off', 'not present: sfx_gone -> fallback']
      .forEach(x => assert.ok(lines.some(l => l.indexOf(x) >= 0), 'logged: ' + x));
    assert.strictEqual(lines.filter(l => l.indexOf('sfx_gone') >= 0).length, 1, 'a missing id is logged once');
    const L = w.win.__audioLog;
    assert.ok(Array.isArray(L) && L.length > 5 && L.every(e => typeof e.t === 'number' && 'from' in e && 'to' in e && typeof e.reason === 'string'), 'window.__audioLog holds {t, from, to, reason}');
    assert.ok(L.some(e => e.from === 'menu' && e.to === 'stage' && e.t === 2));
    const quiet = make({ manifest: m }); await up(quiet); quiet.clock = 1; quiet.E.director.update({ state: 'menu', mods: {} }); quiet.E.play('sfx_gone', {});
    assert.strictEqual(quiet.logs.length, 0, 'silent without the flag'); assert.strictEqual(quiet.win.__audioLog, undefined);
  }

  console.log('audio director ok');
})().catch(e => { console.error(e); process.exit(1); });
