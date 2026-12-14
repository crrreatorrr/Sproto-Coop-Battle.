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
const durations = { mus_menu: 30, mus_stage_0: 32, mus_stage_1: 30, mus_bar: 30, mus_p1: 16.4, mus_p2: 18.4, mus_finale: 40, stg_stage_start: 1.2, stg_stage_clear: 2, stg_victory: 3, stg_gameover: 2.5, amb_0: 20, sfx_heartbeat_loop: 1, sfx_boss_phase_riser: 2 };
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
  go({ state: 'stage', stage: 0, mods: {} }, 5);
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
  assert.ok(E._.scopes()['level:1'] && E._.scopes()['boss:1'], 'level:1 preloads when the boss of stage 0 enters');
  assert.strictEqual(cur().id, 'mus_stage_0', 'the stage theme plays under the walk-in');

  // ---- boss_p1: family take from its downbeat, dip restored ----
  go({ state: 'boss_p1', stage: 0, family: 'mecha', take: 'a', mods: {} }, 22.2);
  assert.strictEqual(cur().id, 'mus_p1');
  assert.strictEqual(last('mus_p1').when, 22.2); assert.strictEqual(last('mus_p1').off, 0);
  near(stopAt('mus_stage_0'), 22.35, 'stage theme stops');
  near(B.duck.gain.at(22.6), 1, 'dip released');

  // ---- boss_p2: riser (its own length, 2 s), then p2 at the same place, on the next bar ----
  go({ state: 'boss_p2', stage: 0, family: 'mecha', take: 'a', mods: {} }, 41.3);
  // p1 started at 22.2; bar = 2 s; riser ends 43.3 -> next bar 44.2; 22 s in, 16 s loop -> 6 s
  const p2 = last('mus_p2');
  near(p2.when, 44.2, 'quantised to the next bar after the riser');
  near((p2.when - 22.2) % 2, 0, 'on a bar line of p1');
  near(p2.off, 6, 'same place in the loop, modulo the measured loop length');
  assert.strictEqual(p2.src.loopEnd, 18, 'loops on loopSeconds');
  near(stopAt('mus_p1'), 44.65, 'p1 crossfades out over 400 ms');
  near(B.duck.gain.at(41.5), dB(-4), 'music ducked -4 dB under the riser');
  assert.strictEqual(cur().id, 'mus_p2');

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
  near(B.duck.gain.at(50.1), dB(-24), 'near-silence');
  near(E._.loops().amb.v.gain.gain.value, 1, 'bed before the dip');
  near(B.hs.gain.at(50.5), 0, 'enrage ends with the fight');
  near(stopAt('mus_p2'), 50.22 + 1.2 + 0.05, 'boss music fades over 1.2 s after the silence');
  assert.strictEqual(env.srcs('stg_stage_clear').length, 0);
  go({ state: 'clear', stage: 0, mods: {}, cleared: false }, 51);
  assert.strictEqual(env.srcs('stg_stage_clear').length, 0, 'not before the stage is clear');
  go({ state: 'clear', stage: 0, mods: {}, cleared: true }, 52.6);
  assert.strictEqual(env.srcs('stg_stage_clear').length, 1, 'stage-clear stinger');
  go({ state: 'clear', stage: 0, mods: {}, cleared: true }, 53);
  assert.strictEqual(env.srcs('stg_stage_clear').length, 1, 'once');

  // ---- victory: stinger, then the finale theme at -6 dB ----
  go({ state: 'victory', stage: 0, mods: {} }, 60);
  assert.strictEqual(last('stg_victory').when, 60);
  near(last('mus_finale').when, 63, 'finale after the stinger');
  near(last('mus_finale').src.to.gain.at(65), dB(-6), 'quiet');
  go({ state: 'finale', stage: 0, mods: {} }, 70);
  assert.strictEqual(env.srcs('mus_finale').length, 1, 'the cutscene keeps the same track');

  // ---- game over -> defeat: music out, stinger, ambience at -6 dB ----
  go({ state: 'stage', stage: 0, mods: {} }, 80);
  assert.strictEqual(env.srcs('stg_stage_start').length, 2);
  go({ state: 'defeat', stage: 0, mods: {} }, 90);
  near(stopAt('mus_stage_0'), 90.65, 'music fades over 600 ms');
  assert.strictEqual(last('stg_gameover').when, 90);
  assert.strictEqual(cur(), null);
  near(E._.loops().amb.v ? E._.B().ambience.gain.value * 0 + E._.loops().amb.v.src.to.to.gain.at(90.5) : 0, dB(-6), 'bed stays at -6 dB');

  // ---- pause: music -8 dB + 800 Hz, ambience -6 dB; menus too ----
  go({ state: 'menu', mods: {} }, 100);
  assert.ok(!E._.loops().amb, 'run end stops the bed');
  assert.ok(!E._.scopes()['level:0'] && !E._.scopes()['boss:0'], 'run end unloads level and boss scopes');
  go({ state: 'menu', mods: { pause: true } }, 101);
  near(B.duck.gain.at(101.5), dB(-8), 'paused: -8 dB');
  near(B.lp.frequency.at(101.5), 800, 'paused: 800 Hz');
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
    near((p2.when - 8) % 2, 0, 'p2 lands on a bar line of p1'); assert.ok(p2.when >= 22);
    live.clock = 30; live.A.scene({ screen: 'game', snap: boss(1700, { ph: 1, st: 'dead', hp: 0, t: 1 }), mine: [0] });
    assert.strictEqual(live.E.director.state, 'clear');
    near(live.E._.B().duck.gain.at(30.1), dB(-24), 'final blow near-silence');
    live.clock = 32.5; live.A.scene({ screen: 'game', snap: snap(1850, { mode: 'clear' }), mine: [0] });
    assert.strictEqual(live.srcs('stg_stage_clear').length, 1, 'stage-clear stinger when the stage is clear');
    live.clock = 40; live.A.scene({ screen: 'game', snap: snap(2300, { mode: 'gameover' }), mine: [0] });
    assert.strictEqual(live.E.director.state, 'defeat');
    assert.strictEqual(live.srcs('stg_gameover').length, 1);
    live.clock = 41; live.A.scene({ screen: 'loading' });
    assert.strictEqual(live.E.director.state, 'silent');
  }

  console.log('audio director ok');
})().catch(e => { console.error(e); process.exit(1); });
