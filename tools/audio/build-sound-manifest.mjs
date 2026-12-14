#!/usr/bin/env node
// Builds docs/audio/prompts.json and public/audio/sound_manifest.json from
// tools/audio/sound-defs.mjs, docs/audio/prompts.music.json, docs/audio/pilot-sources.json and
// docs/audio/generation-results.json (generation ids + credits per generated node; no URLs).
//
//   node tools/audio/build-sound-manifest.mjs            write both files
//   node tools/audio/build-sound-manifest.mjs --prompts  print the generation queue (new nodes only)
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { SOUNDS, GROUP_DEFAULTS, STYLE_TAG, UI_TAG } from './sound-defs.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const rd = f => JSON.parse(fs.readFileSync(path.join(root, f), 'utf8'));
const FLOW = '3jOmPvrjWMphsQEldbTm';
const SFX_MODEL = 'eleven_text_to_sound_v3', MUSIC_MODEL = 'eleven_music_v2_5';
const music = rd('docs/audio/prompts.music.json');
const pilot = rd('docs/audio/pilot-sources.json').sounds;
const resultsFile = path.join(root, 'docs/audio/generation-results.json');
const results = fs.existsSync(resultsFile) ? JSON.parse(fs.readFileSync(resultsFile, 'utf8')) : {};
const queueFile = path.join(root, 'docs/audio/flow-queue.json');
const queued = fs.existsSync(queueFile) ? JSON.parse(fs.readFileSync(queueFile, 'utf8')).nodes : {};
const pad = n => String(n).padStart(2, '0');
const est = d => Math.max(1, Math.round(1.7 * d * 10) / 10);
const folder = g => (g === 'ui' ? 'ui' : g === 'ambience' ? 'ambience' : 'sfx');
const filesOf = (dir, id) => [`audio/${dir}/${id}.ogg`, `audio/${dir}/${id}.m4a`];
const exists = rel => fs.existsSync(path.join(root, 'public', rel));

function fullPrompt(group, prompt, o) {
  if (group === 'ambience' || o.tag === false) return prompt;
  return prompt + ', ' + (group === 'ui' ? UI_TAG : STYLE_TAG);
}

// ---- generation queue (prompts.json) ----
const nodes = [];
const manifest = [];
for (const [id, group, dur, prompt, triggers, o = {}] of SOUNDS) {
  const d = { ...GROUP_DEFAULTS[group], ...o };
  const dir = folder(group);
  const variants = o.addVariants ? 1 + o.addVariants : (o.variants || 1);
  const params = { duration_seconds: dur, prompt_influence: d.influence, loop: !!o.loop };
  const nodeIds = [];
  const alt = o.alt || {};
  if (prompt) {
    const text = fullPrompt(group, prompt, o);
    if (variants > 1 && !o.addVariants) for (let v = 1; v <= variants; v++) nodeIds.push({ node: `${id}_${pad(v)}`, prompt: alt[v] ? fullPrompt(group, alt[v], o) : text });
    else nodeIds.push({ node: id, prompt: text });
  }
  if (o.addVariants) {
    const vp = [].concat(o.variantPrompt);
    for (let v = 2; v <= variants; v++) nodeIds.push({ node: `${id}_${pad(v)}`, prompt: fullPrompt(group, vp[v - 2], o) });
  }
  for (const n of nodeIds) {
    const r = results[n.node];
    const state = r ? (exists(filesOf(dir, n.node)[0]) ? 'generated' : 'generated_unprocessed') : queued[n.node] ? 'queued' : 'pending';
    const node = { id: n.node, sound: id, group, kind: d.kind, node_type: 'sfx', model_id: SFX_MODEL, prompt: n.prompt, model_parameters: params, takes: 1, estimated_credits: est(dur), state };
    if (r) { node.generation_id = r.generation_id; node.credits = r.credits; }
    if (queued[n.node]) node.flow_node_id = queued[n.node];
    nodes.push(node);
  }

  // ---- manifest entry ----
  const plannedIds = variants > 1 ? (o.addVariants && !prompt ? [id, ...nodeIds.map(n => n.node)] : nodeIds.map(n => n.node)) : [id];
  // Ship only the takes whose files exist; the rest stay listed under pendingVariants until generated.
  const haveIds = plannedIds.filter(v => filesOf(dir, v).every(exists));
  const variantIds = haveIds.length ? haveIds : plannedIds;
  const pendingIds = plannedIds.filter(v => !haveIds.includes(v));
  const shipped = variantIds.length;
  const variantFiles = variantIds.map(v => filesOf(dir, v));
  const srcOf = v => {
    if (o.source && v === id) return o.source;
    if (pilot[v]) return { generator: 'elevenlabs', model: pilot[v].model, prompt: pilot[v].prompt, settings: pilot[v].settings, flow_id: FLOW, generation_id: pilot[v].generation_id, credits: pilot[v].credits, ledger: 'phase0' };
    const n = nodes.find(x => x.id === v); const r = results[v] || {};
    return { generator: 'elevenlabs', model: SFX_MODEL, prompt: n ? n.prompt : null, settings: params, flow_id: FLOW, generation_id: r.generation_id || null, credits: r.credits ?? null };
  };
  const entry = {
    id, bus: d.bus, group: d.group, files: variantFiles[0], variants: shipped, loop: !!o.loop,
    priority: d.priority, maxInstances: d.maxInstances, gainDb: o.gainDb || 0, pitchJitter: d.pitchJitter,
    scope: d.scope === 'level' ? undefined : d.scope, triggers,
    status: o.status || 'new', fallback: o.fallback || null,
  };
  if (shipped > 1) entry.variantFiles = variantFiles;
  if (variants > 1) entry.plannedVariants = variants;
  if (haveIds.length && pendingIds.length) entry.pendingVariants = pendingIds;
  if (o.notes) entry.notes = o.notes;
  entry.source = shipped > 1 ? { generator: 'elevenlabs', flow_id: FLOW, variants: variantIds.map(srcOf) } : srcOf(variantIds[0]);
  if (haveIds.length && pendingIds.length) entry.source.pending = pendingIds.map(srcOf);
  entry.present = haveIds.length > 0;
  manifest.push(entry);
}

// ---- music + stingers ----
const fam = music.families;
const bossesFor = id => {
  for (const [name, f] of Object.entries(fam)) {
    const m = id.match(new RegExp(`^mus_boss_${name}_(p[12])(b|_alt)?$`));
    if (m) return { family: name, phase: m[1], take: m[2] === 'b' ? 'b' : 'a', bosses: m[2] === '_alt' ? [] : (f.takes[m[2] === 'b' ? 'b' : 'a'] || []), bpm: f.bpm };
  }
  return null;
};
const musicEntries = [];
const musicResultsFile = path.join(root, 'docs/audio/music-results.json');
const musicResults = fs.existsSync(musicResultsFile) ? JSON.parse(fs.readFileSync(musicResultsFile, 'utf8')).tracks || {} : {};
const pushMusic = (id, e, src) => {
  const b = bossesFor(id);
  let scope, triggers;
  if (id === 'mus_menu_pier') { scope = 'menu'; triggers = ['music:menu']; }
  else if (id === 'mus_finale') { scope = 'finale'; triggers = ['music:finale']; }
  else if (id.startsWith('mus_stage_')) {
    const stages = Object.entries(music.stage_music).filter(([, v]) => v.startsWith(id)).map(([k]) => Number(k));
    scope = stages.map(s => 'level:' + s); if (scope.length === 1) scope = scope[0];
    triggers = stages.map(s => 'music:stage:' + s);
  } else if (b) {
    scope = 'boss:' + b.family;
    triggers = b.bosses.map(i => `music:boss_${b.phase}:${i}`);
  } else { scope = 'boot'; triggers = ['music:' + id.replace(/^stg_/, 'stinger:')]; }
  const stinger = e.kind === 'stinger';
  const entry = {
    id, bus: 'music', group: stinger ? 'stinger' : 'music', files: filesOf('music', id), variants: 1, loop: !stinger,
    priority: 100, maxInstances: 1, gainDb: 0, pitchJitter: 0, scope, triggers, status: src.status || 'new',
    fallback: stinger ? ({ stg_victory: 'victory', stg_stage_clear: 'clear', stg_stage_start: 'stage', stg_gameover: 'bossdown' }[id] || null)
      : id === 'mus_menu_pier' ? 'music:menu' : id.startsWith('mus_stage') ? 'music:stage' : 'music:boss',
  };
  entry.source = src.source;
  const mr = musicResults[id] || {};
  if (!stinger) {
    entry.music = { bpm: mr.bpm || e.bpm || (b && b.bpm), beatsPerBar: 4, bars: mr.bars ?? src.bars ?? null };
    if (mr.loop_seconds) entry.music.loopSeconds = Math.round(mr.loop_seconds * 1000) / 1000;
  }
  if (mr.generation_id && entry.source && !entry.source.generation_id) entry.source = { ...entry.source, generation_id: mr.generation_id, credits: mr.credits ?? entry.source.credits };
  if (b) { entry.family = b.family; entry.phase = b.phase === 'p1' ? 1 : 2; }
  if (id === 'mus_stage_02_bar') entry.notes = 'stage 13 (Last Call Bar) plays this with playbackRate 0.97 and a 2.4 kHz lowpass';
  entry.present = entry.files.every(exists);
  musicEntries.push(entry);
};
// pilot mecha p1 + lead's p2
pushMusic('mus_boss_mecha_p1', { bpm: 160 }, { status: 'existing', bars: 31, source: { generator: 'elevenlabs', model: MUSIC_MODEL, prompt: pilot.mus_boss_mecha_p1.prompt, settings: pilot.mus_boss_mecha_p1.settings, flow_id: FLOW, generation_id: pilot.mus_boss_mecha_p1.generation_id, credits: pilot.mus_boss_mecha_p1.credits, ledger: 'phase0' } });
pushMusic('mus_boss_mecha_p2', { bpm: 160 }, { status: 'new', bars: 31, source: { generator: 'elevenlabs', model: MUSIC_MODEL, prompt: 'Dark retro synth-metal boss battle music, phase two: same palette as the reference, distorted chiptune lead, chugging palm-muted bass, driving double-kick drums, 160 BPM in E minor, faster and more frantic sixteenth-note riffs, added choir-like synth pads and alarm-like arpeggios, maximum intensity throughout, seamless loop, no intro fade, no ending.', settings: { duration_seconds: 48, instrumental: true }, reference: 'mus_boss_mecha_p1', flow_id: FLOW, generation_id: 'Wf82QDY2adh5xZdVpuUd', credits: 359.92, failed_takes: [{ generation_id: 'eXBUZiLqDDGqheEVVo4G', credits: 359.92, note: 'generation failed on the server' }] } });
for (const e of music.entries) {
  const ids = e.take_ids || [e.id];
  for (const id of ids) {
    if (id.endsWith('_alt')) continue; // second take of a single-boss theme: not shipped
    const r = results[id] || {};
    pushMusic(id, e, { status: 'new', bars: r.bars, source: { generator: 'elevenlabs', model: MUSIC_MODEL, prompt: e.prompt, settings: { duration_seconds: e.duration_seconds, instrumental: true }, reference: e.reference, flow_id: FLOW, generation_id: r.generation_id || null, credits: r.credits ?? null } });
  }
}

if (process.argv.includes('--prompts')) { console.log(JSON.stringify(nodes, null, 1)); process.exit(0); }

const groupsOrder = ['ui', 'player', 'world', 'enemy', 'boss', 'bar', 'ambience'];
const byGroup = {};
for (const g of groupsOrder) {
  const list = nodes.filter(n => n.group === g);
  byGroup[g] = { count: list.length, estimated_credits: Math.round(list.reduce((a, n) => a + n.estimated_credits, 0) * 10) / 10, nodes: list };
}
const total = Math.round(nodes.reduce((a, n) => a + n.estimated_credits, 0) * 10) / 10;
fs.writeFileSync(path.join(root, 'docs/audio/prompts.json'), JSON.stringify({
  note: 'New non-music sounds for Sproto-Coop-Battle. Generated by tools/audio/build-sound-manifest.mjs from tools/audio/sound-defs.mjs. Music and stingers: docs/audio/prompts.music.json. Estimates are ~1.7 credits/s (min 1) per take; ElevenLabs estimate_only overstates ~2x.',
  flow_id: FLOW, game_cap: 24827, total_nodes: nodes.length, total_estimated_credits: total,
  states: Object.fromEntries(['generated', 'generated_unprocessed', 'queued', 'pending'].map(k => [k, nodes.filter(n => n.state === k).length])),
  credits_spent: Math.round(nodes.reduce((a, n) => a + (n.credits || 0), 0) * 100) / 100,
  music_estimated_credits: Math.round(music.entries.reduce((a, e) => a + e.duration_seconds * 7.5 * e.takes, 0)),
  groups: byGroup,
}, null, 1) + '\n');
const all = [...manifest, ...musicEntries];
// AUDIO_SPEC §9: fallback is "synth:<legacy key>" (music fallbacks "synth:music:<state>").
for (const e of all) {
  if (e.fallback && !/^(synth|legacy):/.test(e.fallback)) e.fallback = 'synth:' + e.fallback;
}
fs.writeFileSync(path.join(root, 'public/audio/sound_manifest.json'), JSON.stringify({
  version: 1, formats: ['ogg', 'm4a'], base: 'audio/',
  note: 'Runtime sound manifest (AUDIO_SPEC §7). Built by tools/audio/build-sound-manifest.mjs. files are relative to public/. variants counts the takes on disk and variantFiles lists them when variants > 1; plannedVariants is the target count and pendingVariants names takes not generated yet. present is false when no take exists (the fallback plays). fallback is "synth:<legacy key>" or null (AUDIO_SPEC §9). Looping music carries music {bpm, beatsPerBar, bars, loopSeconds}; the decoded length is the source of truth for the bar grid. scope may be a string or a list of scopes.',
  sounds: all,
}, null, 1) + '\n');
// ---- docs/audio/SOUND_MAP.md (event -> sound id tables, regenerated with the manifest) ----
const esc = t => String(t).replace(/\|/g, '\\|');
const scopeTxt = sc => sc === undefined ? 'level' : [].concat(sc).join(', ');
const take = e => e.plannedVariants ? `${e.variants}/${e.plannedVariants}` : String(e.variants);
const groupTitles = { ui: 'UI', player: 'Player', world: 'World and pickups', enemy: 'Enemies', boss: 'Bosses (shared, per family, bar)', ambience: 'Ambience', music: 'Music', stinger: 'Stingers' };
const rowsFor = g => all.filter(e => e.group === g);
let md = `# Sound map: Sproto-Coop-Battle

Generated by \`tools/audio/build-sound-manifest.mjs\` with \`public/audio/sound_manifest.json\`; edit
\`tools/audio/sound-defs.mjs\` (or \`docs/audio/prompts.music.json\`) and re-run the builder instead of editing this file.
Generation records (prompt, settings, generation id, flow id, credits) live in the manifest's \`source\` blocks,
\`docs/audio/generation-results.json\`, \`docs/audio/music-results.json\` and \`docs/audio/pilot-sources.json\`. No signed URLs are stored.

Status at the last build: ${all.filter(e => e.present).length} of ${all.length} manifest ids have files; ${all.filter(e => !e.present).length} are \`present: false\` and play their \`fallback\` synth key (or nothing).
SFX/UI/ambience generation nodes: ${nodes.filter(n => n.state === 'generated').length} generated, ${nodes.filter(n => n.state === 'queued').length} queued on the flow (\`docs/audio/flow-queue.json\`), ${nodes.filter(n => n.state === 'pending').length} not yet added.

## Trigger namespaces

| Prefix | Meaning | Source |
|---|---|---|
| \`ev:<name>\` | a sim event (\`ev(...)\` in \`sim.js\`), or the deriver's synthesis of one in banked play | \`events\` array of a snapshot |
| \`ev:<name>:<qualifier>\` | the same event disambiguated by state at emit time (see below) | deriver |
| \`derive:<name>\` | a client-derived moment from snapshot diffs (footsteps, landings, parries, boss states) | \`audio-events.js\` |
| \`ui:<name>\` | menu / lobby / hub UI action | UI code |
| \`music:<slot>\` | the music director's slot (menu, stage, boss phase, stinger) | director |

### Overloaded events

- \`transform\`: \`ev:transform:boss\` when \`snap.boss.st === 'transform'\` and \`snap.boss.t < 10\` (boss phase change →
  \`sfx_boss_phase_riser\`, music crossfade p1→p2). Otherwise it is a player power-up use, emitted as \`derive:power_use\`
  (→ \`sfx_power_activate\`).
- \`bossdown\`: \`ev:bossdown:boss\` is the final blow on a live boss (→ \`sfx_boss_explode\` after a 220 ms near-silence).
  When \`snap.mode === 'gameover'\` or no boss is alive it is the game-over path (→ \`stg_gameover\`, \`music:stinger:gameover\`).
- \`bossfire\`: \`ev:bossfire:<family>\` for the four regular families (mecha, blade, artillery, uncanny), chosen from the
  boss index \`bi\`. The stage-12 bar boss uses \`ev:bossfire:bar:<n>\` with \`n = boss.ba\` (0 snack, 1 mug, 2 cocktail,
  3 cup, 4 fish) and, after its transform into the Blue Marlin, \`ev:bossfire:marlin:<n>\` (0 bill laser, 1 missile launcher, 2 bubbles).

## Scopes

A scope decides when a sound's buffers are loaded. \`boot\` loads at start; \`level\` (the default for ambience, written as
\`level:<stage index>\`) loads with a stage; \`boss:shared\` loads with any boss fight; \`boss:<family>\` with that family's
bosses; \`boss:12\` with the bar boss; \`menu\` and \`finale\` with those screens. A scope may be a list
(\`["level:1","level:12"]\` loads for stages 2 and 13).

## Variants

\`variants\` is the number of takes on disk and \`variantFiles\` lists them in order when it is above 1 (the engine picks
one at random, never the same twice in a row, plus \`pitchJitter\`). \`plannedVariants\` is the target count;
\`pendingVariants\` names takes not generated yet. In \`sound-defs.mjs\`:

- \`variants: N\` → takes \`<id>_01..<id>_0N\`; take n uses \`alt[n]\` when given, else the row prompt.
- \`addVariants: K\` → \`<id>\` (a pilot or earlier sound) stays take 1 and \`<id>_02..\` are added from \`variantPrompt\`.

Every new take has its own prompt wording; no prompt is generated twice.

## Stage 13 ("Last Call Bar", the \`wrong\` modifier)

Stage 13 (\`si === 12\`) reuses stage 2's bar on purpose, slightly wrong: \`mus_stage_02_bar\` at \`playbackRate 0.97\` through a
2.4 kHz low-pass, and \`amb_bar\` at \`playbackRate 0.94\` through a 1.8 kHz low-pass. No separate files exist for it.

## Music families

| Family | Bosses (index) | Take a | Take b | BPM | Key | Concept |
|---|---|---|---|---|---|---|
${Object.entries(fam).map(([n, f]) => `| ${n} | ${f.bosses.join(', ')} | ${(f.takes.a || []).join(', ')} | ${(f.takes.b || []).join(', ') || '—'} | ${f.bpm} | ${f.key} | ${esc(f.concept)} |`).join('\n')}

Each boss plays its family theme, phase 1 then phase 2 (\`mus_boss_<family>_p1\`/\`_p2\`, suffix \`b\` for take b), same BPM and
bar count so the p1→p2 crossfade lands on the same loop offset.

`;
for (const g of ['ui', 'player', 'world', 'enemy', 'boss', 'ambience', 'music', 'stinger']) {
  const rows = rowsFor(g);
  if (!rows.length) continue;
  md += `## ${groupTitles[g]}\n\n| Trigger(s) | Sound id | Takes | Scope | Fallback | Present | Notes |\n|---|---|---|---|---|---|---|\n`;
  for (const e of rows) md += `| ${(e.triggers || []).map(t => '`' + t + '`').join('<br>') || '—'} | \`${e.id}\` | ${take(e)} | ${esc(scopeTxt(e.scope))} | ${e.fallback ? '`' + e.fallback + '`' : '—'} | ${e.present ? 'yes' : '**no**'} | ${esc(e.notes || '')} |\n`;
  md += '\n';
}
fs.writeFileSync(path.join(root, 'docs/audio/SOUND_MAP.md'), md);
console.log(JSON.stringify({ nodes: nodes.length, estimate: total, manifest: all.length, missing: all.filter(e => !e.present).map(e => e.id).length }));
