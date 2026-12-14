# Sound architecture: Sproto Coop Battle (as built)

This document describes the audio layer as it is built, not as it was planned. It replaces the
step B design from the start of the audio overhaul. The decision record (§2) keeps the reasons
behind the design. §16 checks the build against `~/games/audio-overhaul/AUDIO_SPEC.md` item by
item, and §18 checks every AUDIO_SPEC §9 shared value.

- Code: the second round on `claude/audio-immersive-sound-512fd0` (on top of `93eaf9a`). Line
  references (`file:line`) match the code committed together with this version of the document.
- Related documents: [SOUND_QA.md](SOUND_QA.md) (audit before the build),
  [SOUND_MAP.md](SOUND_MAP.md) (every trigger → sound id, generated),
  [../streamed-media-budgets.md](../streamed-media-budgets.md) (budget classes),
  [prompts.music.json](prompts.music.json) (music families and takes).

## Contents

1. Summary
2. Decision record
3. Pipeline overview
4. Files, load order and the public API
5. The sound manifest
6. Trigger namespace and the event router
7. The snapshot deriver and banked play
8. Mixer, ducking, voices, variation and panning
9. Loading scopes, memory, formats and delivery
10. Music director
11. Robustness and gameplay isolation
12. Settings and persistence
13. Budgets
14. Testing and playtesting
15. Asset status and how to resume generation
16. Spec compliance (AUDIO_SPEC §1–§8)
17. Known issues
18. AUDIO_SPEC §9 shared values: aligned and deviations
19. Cross-game architecture review findings

---

## 1. Summary

- One facade, `window.Audio2` (`public/js/audio.js`), is in the startup bundle. It owns the
  `AudioContext`, the top-level buses, the limiter, mute, five volume sliders, the gesture unlock
  and all the legacy synth sounds and music loops.
- After the first gesture the facade injects two lazy scripts:
  - `public/js/audio-engine.js` (`window.CoopAudioEngine`): manifest, buffer cache, scopes,
    voices, keyed ducks, variation, panning and the music director.
  - `public/js/audio-events.js` (`window.CoopAudioEvents`): a pure router. It turns sim events,
    snapshot diffs, UI names and the scene into manifest sound ids and director states.
- All sound comes from `public/audio/sound_manifest.json`: 205 ids, 154 with files and 51 still
  `present: false`. A sound with no decoded buffer plays its `fallback` synth key, or nothing.
- Banked (hub) play has no sim events. The deriver rebuilds them from snapshot diffs, so banked
  play has the same sounds as local and relay play.
- The music director has 10 states and 4 modifiers. It covers 13 stage themes (12 files; stage
  13 reuses stage 2 played "wrong"), 5 boss families with 2 phases each (18 boss tracks) and 4
  stingers. Every crossfade between playing tracks lands on the outgoing track's bar grid.
- The pinned files (`combat.js`, `sim.js`, `ai.js`, `net-protocol.js`, `manifest.js`) and
  `build/` are unchanged. The server sim never loads audio. Every audio call from `main.js` goes
  through `snd()` / `aud()`, so an error cannot reach gameplay.
- Budgets: the base gate rose from 10 MiB to 10.25 MiB for the lazy scripts. Audio is its own
  streamed class with a 64 MiB cap (51,058,682 B used).

---

## 2. Decision record

### 2.1 Lazy scripts instead of growing `audio.js`

**Decision.** The engine and router live in two scripts that the facade injects after the first
gesture (`audio.js:56-68`, `:99`). They are not `<script>` tags in `index.html`.

**Why.**
- `tests/asset-manifest.test.js` locks the startup bundle at 19 app sources. A new tag breaks it.
- Code in `audio.js` counts twice: as a source file in `basePublicBytes` and again, minified, in
  `js/app.bundle.js`. It would also grow `titleBytes` and `firstStageBytes`. Before the overhaul,
  first stage had 75 KB of headroom and base static 18 KB.
- A lazy script counts once (its source under `public/js/`). It is outside the title and
  first-stage sets, and nothing downloads it before the player presses a key, clicks or taps.
- The facade injects the scripts itself through `AssetLoader.resolve`, so the URL is
  release-versioned and `main.js`'s `loadGameScript` is not involved.

**Cost.** The first sounds after the first gesture are synth (the engine is not up yet). The base
gate still had to rise by 0.25 MiB (§13).

### 2.2 A separate budget class for audio

**Decision.** Every file under `public/audio/` is optional streamed media of kind `audio`, with its
own 64 MiB cap (`scripts/streamed-media-budget.mjs`). The art cap subtracts audio.

**Why.**
- Before the change every byte under `public/` counted in the 10 MiB base. The pilot files alone
  (about 2.9 MB) broke it. The full set is about 51 MB.
- Audio is never on the critical path: it streams per scope after the first gesture, and a player
  downloads only one of the two formats.
- Sharing the 64 MiB art allowance would have taken 51 MB of art headroom. A separate class keeps
  both allowances visible in the report (`audioBytes`, `audioCount`).

### 2.3 Family themes instead of 13 per-boss themes

**Decision.** Bosses share 5 music families: `mecha`, `blade`, `artillery`, `uncanny` and `bar`.
The four big families have two takes (a and b). Every take has a phase 1 and a phase 2 loop: 18
boss tracks for 13 bosses (§10.6).

**Why.**
- Credits. Music costs about 7.5 credits per second (about 360 per 48 s loop). 13 bosses × 2
  phases is 26 loops; the family plan is 18. AUDIO_SPEC §5 asks for exactly this.
- Coherence. Each phase 2 loop was generated with its phase 1 loop as the audio reference, in the
  same key. That lets the director cross to phase 2 on a bar at the same place in the phrase.
- Identity per boss comes from cheap SFX: family shots, steps and wind-ups, and a signature and
  special impact per boss (`sfx_bossNN_signature` / `_special`).
- Takes a and b split each large family so that two bosses in a row rarely share a theme.

### 2.4 Other decisions

| Decision | Reason |
|---|---|
| `fetch` + `decodeAudioData`, not `<audio>` streaming | Sample-accurate loops on the decoded length, bar-quantised starts, no HTTP Range support needed on `server/server.js`. Cost: decoded PCM memory (§9.4). |
| The router is pure and has no WebAudio | It runs under plain Node in tests (`audio-events.test.js`, `audio-coverage.test.js`). |
| Triggers live in the manifest | The router asks for trigger keys (`ev:hit`, `derive:parry`); the manifest decides which ids answer. New sounds need no code change. |
| The synth stays as the fallback layer | The game is never silent while files load, fail or are not generated yet. |
| Snapshot deriver for banked play | `net-protocol.js` is pinned, so the banked snapshot envelope cannot gain an event list. Diffs of consecutive view snapshots recover the events. |
| Stage 13 reuses the stage 2 bar theme | The story says the bar is "a little wrong". A runtime treatment (slower, darker) does that for no credits. |
| Director states come from the view | `direct(view)` reads screen, mode, boss and players. It works the same in local, relay and banked play and never needs sim internals. |
| Per-frame code allocates nothing | `derive()`, `route()`, `direct()`, `update()` and `play()` run every frame. They reuse arrays, chains and node chains (§6.2, §8.4); a steady frame schedules nothing. |

---

## 3. Pipeline overview

```
 SOURCES (main.js, through snd())          FACADE  window.Audio2  (audio.js, startup bundle)
 ────────────────────────────────          ──────────────────────────────────────────────
 sim.events (host/local :453) ──────────┐
 m.ev (relay guest :411) ───────────────┼─► event(name, snap) ─┐
 drawn view snapshot (drawGame :1263) ──┼─► snapshot(snap, {events}) ─┤  engine up?  ──no──► synth(name)
 menu / HUD actions (sfx() :53) ────────┼─► ui(name) ──────────┤   (E.ready() && live ctx)          │
 scene, every frame (:1266, :1501) ─────┘─► scene(view) ───────┤                                    │
                                                               │yes                                 │
                                                               ▼                                    │
                    ENGINE  window.CoopAudioEngine  (audio-engine.js, lazy)                         │
                    event()/snapshot()/ui()/scene() call the router:                                │
                                                                                                    │
         ROUTER  window.CoopAudioEvents  (audio-events.js, lazy, pure)                              │
         route(name, snap, prev)  → [{id, x, heavy?}] or [{id: null, fallback, x}]                  │
         derive(prev, snap, opts) → same shape (derive:* moments; ev:* too when banked)             │
         ui(name)                 → [{id}] or [{id: null, fallback}]                                │
         direct(view, prevD)      → {state, stage, family, take, mods, combat, music,               │
                                     ambience, stinger, loops}                                      │
                    │                                                                               │
                    ▼                                                                               │
          play(id, {x, camX, heavy})   director update(d)                                           │
          ├─ decoded? ─yes─► admit → voice (variant, jitter, pan) → commit ─► group gain ─┐         │
          └─ no ─► want(id) (fetch per scope) + manifest `fallback` synth key ────────────┼─────────┤
                                                                                          │         ▼
          tracks cur/old, stingers, beds, loops, keyed ducks, filters ────────────────────┤  legacy SFX / TRACKS
                                                                                          ▼  (synth, audio.js)
                 buses: music · ambience · sfx (player · boss · npc[enemy · world]) · ui    │
                                         ▼                                                  │
                         master (slider² × mute) ─► limiter ─► AudioContext.destination ◄───┘
```

- Before the first gesture there is no `AudioContext` and nothing is fetched. Every call is a
  no-op, except that `scene()` / `music()` remember the synth loop to play once a context exists.
- From the first gesture until the engine and manifest arrive, the facade plays the legacy synth
  by raw event name.
- Once the engine is up, every source goes through the router. Its result decides between a file
  voice, the manifest's synth fallback, or silence on purpose (`[]`).

---

## 4. Files, load order and the public API

### 4.1 Files

| File | Role | Loaded |
|---|---|---|
| `public/js/audio.js` (288 lines) | Facade `window.Audio2`: context, buses, limiter, mute, sliders, gesture unlock, hidden tab, `pageshow`, synth SFX and music loops, lazy loader | Startup bundle (`index.html:61`) |
| `public/js/audio-engine.js` (675 lines) | `window.CoopAudioEngine`: manifest, cache, scopes, voices, ducks, director | Injected by the facade on the first `ensure()` |
| `public/js/audio-events.js` (506 lines) | `window.CoopAudioEvents`: router, deriver, UI mapping, director state; also `module.exports` for Node | Injected by the facade on the first `ensure()` |
| `public/audio/sound_manifest.json` | Runtime manifest (§5) | Fetched by the engine after it loads |
| `public/audio/{music,sfx,ui}/*.{ogg,m4a}` | 148 clips in each format (296 files) | Fetched per scope (§9) |
| `public/js/main.js` | The only caller of `Audio2`: `snd()` / `aud()` / `sfx()` (`:51-53`), events (`:411`, `:453`), sound views (`:1240-1241`), snapshot and scene (`:1263`, `:1266`, `:1501`), volume rows (`:815-847`), `releaseForHub` (`:491-502`) | Startup bundle |
| `public/js/pier.js` | ‹ › nudge arrows on percentage rows in the radio menu | Startup bundle |
| `public/js/party-picker.js` | `ui.sfx('move' \| 'page')` on roster cursor moves | Lazy (existing) |
| `tools/audio/sound-defs.mjs` | One row per non-music sound: id, group, duration, prompt, triggers, options | Build tool only |
| `tools/audio/build-sound-manifest.mjs` | Writes `sound_manifest.json`, `docs/audio/prompts.json` and `docs/audio/SOUND_MAP.md` | Build tool only |

`index.html` load order is unchanged. `audio.js` runs before `asset-loader.js`; it reads
`window.AssetLoader` only when `ensure()` runs.

### 4.2 Facade API (`window.Audio2`, `audio.js:282-286`)

Every method but `isMuted` is wrapped by `safe(kind, fn)` (`audio.js:17`): an exception is logged
once per kind with `console.warn('[audio] <kind>')` and the call returns `undefined`.

| Signature | Behaviour |
|---|---|
| `ensure() → AudioContext \| null` | Call inside a gesture. Clears the `release()` hold, builds a context (a new one if the old is `closed`; re-inits the engine on it), plays one silent sample (`prime()`), resumes, and on the first call injects the two lazy scripts. `null` without WebAudio or when construction throws. |
| `release()` | For the hub: stops the synth music and closes the context. Only `ensure()`, not a key or click, opens a new one. |
| `event(name, snap)` | A sim event (`name` or `name:x`) plus the newest snapshot. Routed when the engine is up, else the synth by raw name. |
| `snapshot(snap, opts)` | Once per drawn frame. `opts.events === false` in banked play (§7). Nothing until the engine is up. |
| `ui(name)` | A menu/HUD sound. Accepted: the facade's `UI` table (`audio.js:254-255`: `error, join, story, tick, new_best, type, boot, move, confirm, back, open, close, leave, toggle, page, connect, disconnect, reward, unlock`), plus, once the engine is up, any name the manifest gives a `ui:<name>` trigger. Anything else is silent. |
| `scene(view)` | Once per frame. `view = {screen, mode, paused, snap, mine, cut, finale}`. Drives the director, or picks a synth loop when the engine is not up. |
| `volume(bus, v?) → number \| undefined` | `bus` is `master`, `music`, `ambience`, `sfx` or `ui`. With `v` it sets 0..1, ramps and persists. Returns the value, or `undefined` for an unknown bus. |
| `toggle() → boolean` | Flips mute (30 ms ramp), stops or restarts the synth timer, persists, returns the new state. |
| `isMuted() → boolean` | Not wrapped. |
| `play(name)` | Legacy: the synth by raw name. |
| `music(name, stage)` | Legacy synth loop (`menu`, `stage`, `boss`, `''`). Ignored while `scene()` drives the director (a `scene()` call in the last second and the engine ready, `:242-243`). |
| `padNeedsGesture() → boolean` | Calls `ensure()`. True on the second pad press that still finds the context not running; `main.js:1489` then shows "SOUND IS OFF UNTIL A KEY PRESS OR CLICK". |

### 4.3 Engine API (`window.CoopAudioEngine`, `audio-engine.js:664-673`)

| Member | Behaviour |
|---|---|
| `init(ctx, buses)` | Binds a context and the facade's buses, adds the engine nodes (§8.1), drops every buffer, voice, pooled chain and loop, resets the director, re-requests active scopes (`:611-626`). |
| `load(path) → Promise` | Fetches and indexes the manifest (one retry after `retryMs`). Picks the format, builds the heavy and final-blow id sets, re-preloads scopes asked for earlier (`:149-174`). |
| `preload(scope)` / `unload(scope)` | Marks a scope active and fetches its present ids / drops it (§9). |
| `play(id, {x, camX, rate, db, when, heavy}) → boolean` | Plays a manifest id (§8). True when the id is known: played, inside its repeat gap, dropped by the caps, or played as its fallback. |
| `startLoop(key, id, {fade, rate, lease, abs})`, `stopLoop(key, fade)` | Keyed loops (ambience bed, heartbeat, fire lanes, leased loops). |
| `duck(db, ms, key = 'impact')` | A keyed music dip: 30 ms attack, held `ms` (default 250), 300 ms release. |
| `event`, `snapshot`, `ui`, `scene` | Router glue called by the facade (`:628-662`). `event`/`ui`/`scene` return false when the router is missing, so the facade falls back to synth. |
| `director.update(d, t?)`, `director.state`, `director.debug` | Drive the director with a `direct()` result; read its state. |
| `ready()`, `ids(trigger)`, `manifest` | Manifest loaded and a context bound; ids for a trigger; the manifest. |
| Tunables | `maxFetch: 4`, `retryMs: 400`, `budget: 96 MiB` (decoded bytes), `maxVoices: 32`, `log: false`, `rng: Math.random` (tests seed it), `K` (every mixer and director constant, `:10-20`). |
| `_` | Test and debug views: `B`, `voices`, `pool`, `cache`, `failed`, `scopes`, `loops`, `ducks`, `scopeIds`. |

### 4.4 Router API (`window.CoopAudioEvents`, `audio-events.js:498-504`)

| Signature | Behaviour |
|---|---|
| `init(manifest) → api` | Indexes `triggers` → ids. The engine calls it on first use and whenever the router object changes (`audio-engine.js:628-632`). |
| `route(name, snap, prevSnap) → Result[]` | One sim event (§6). |
| `derive(prevSnap, snap, {events, mine}) → Result[]` | Moments from two consecutive snapshots (§7). |
| `ui(name) → Result[]` | UI chain with aliases (§6.4). |
| `direct(view, prevState) → Direction` | Director state and track picks (§10). Pass the previous result back in. |
| `family(bi)`, `take(bi)`, `has(key)`, `trace(on)`, `UI_ALIAS` | Boss index → family / take; trigger has ids; test hook collecting chains; the alias table. |

`Result` is `{id, x?, heavy?}` for a manifest id, or `{id: null, fallback, x?, heavy?}` for a
legacy synth key when no manifest id answers. `[]` means silent on purpose.

**Ownership rules** (`audio-events.js:4-7`). `route()` and `derive()` each return their own reused
array, valid until their next call: consume it at once, never keep it. `direct()` returns a new
object whose `music`, `ambience`, `stinger`, `mods` and `loops` are shared and frozen. Trigger
chains are built once and shared; never mutate one. Rewriting the router this way took per-frame
allocation from about 7–8 KB to tens of bytes, with identical results over 930,844 compared calls.

### 4.5 What happens before and at the first gesture

1. Page load: `audio.js` reads mute and the five sliders from `localStorage` (`:10-15`) and adds
   capture, passive `pointerdown`, `keydown`, `touchend` and `click` listeners (`:109-111`), plus
   `visibilitychange` and `pageshow`. No context, no fetch.
2. Menus call `scene({screen})` every frame (`main.js:1501`). Without a context `scene()` only
   remembers `menu` for the synth; the synth timer runs only while a loop is picked and unmuted.
3. The first key, click or tap anywhere calls `ensure()` through the global listener. `main.js`
   also calls `snd('ensure')` at its own gesture sites (`:196`, `:233`, `:625`, `:655`, `:1064`) and
   through `padNeedsGesture()` (`:1489`).
4. `ensure()` creates the context and buses, plays one silent sample, resumes, then injects
   `js/audio-events.js` and `js/audio-engine.js`. The synth plays from this moment.
5. `audio-engine.js` loads and `engineUp()` (`audio.js:69-74`) runs `E.init(ctx, B)`,
   `E.load('audio/sound_manifest.json')`, `E.preload('boot')`.
6. When the manifest arrives, `E.ready()` turns true and every call routes through the router.
   Boot sounds decode in the background (95 ids, at most 4 fetches at once).

---

## 5. The sound manifest

### 5.1 Top level

```json
{ "version": 1, "formats": ["ogg", "m4a"], "base": "audio/", "note": "...", "sounds": [ ... ] }
```

`formats` is the order of `files`: index 0 is Opus `.ogg`, index 1 is AAC `.m4a`. The engine picks
the index once per session (§9.5). `files` are relative to `public/`.

### 5.2 Entry fields

| Field | Type | Meaning | Present on |
|---|---|---|---|
| `id` | string | `<category>_<event>[_<variant>]` | all 205 |
| `bus` | `music` \| `ambience` \| `sfx` \| `ui` | Output bus | all |
| `group` | `ui`, `player`, `enemy`, `boss`, `world`, `ambience`, `music`, `stinger` | Voice group (caps, priority) and SFX sub-bus | all |
| `files` | `[ogg, m4a]` | Take 1 | all |
| `variants` / `variantFiles` | number / `[[ogg, m4a], ...]` | Takes on disk / every take when more than one | all / 28 |
| `plannedVariants` / `pendingVariants` | number / string[] | Target take count / takes not generated yet | 32 / 4 |
| `loop` | boolean | Looping buffer | all |
| `priority`, `maxInstances` | number | Voice priority (higher steals lower); per-id cap | all |
| `gainDb` | number | Static trim | all |
| `pitchJitter` | number | ± fraction for `playbackRate` (0 for music, ambience, UI) | all |
| `scope` | string \| string[] | Loading scope(s) (§9) | all |
| `triggers` | string[] | Trigger keys that play this id (§6) | all |
| `status` | `new` \| `existing` | `existing` = pilot, earlier or shared-pack file kept (13 ids) | all |
| `fallback` | `"synth:<key>"` \| null | Legacy synth key (`synth:hit`, `synth:boom`, ...), or a synth loop `synth:music:menu` / `synth:music:stage` / `synth:music:boss`; null = silent. The engine also reads `legacy:<key>` and a bare key. | all |
| `present` | boolean | Every file of at least one take exists | all |
| `source` | object | Generation record: generator, model, prompt, settings, flow id, generation id, credits, `pack` for shared-pack files. No signed URLs. | all |
| `notes` | string | Free text | 13 |
| `music` | `{bpm, beatsPerBar, bars, loopSeconds}` | Music loops only. `loopSeconds` is the measured length from `music-results.json`; the engine uses the decoded length (§10.5). The engine still reads the older name `tempo`. | 32 |
| `family`, `phase` | string, 1 \| 2 | Boss music family and phase | 18 |
| `duck` | `"impact"` \| `"voice"` \| `{db, holdMs}` | Optional. Ducks the music under this id. Absent: the engine's `HEAVY` id list (§8.2). | 0 (engine default list in use) |
| `spatial` | `false` \| `"2d"` \| `"3d"` | Optional. Absent: SFX-bus ids pan, others do not (§8.6). | 0 |
| `minGapMs` | number | Optional repeat gap. Absent: 25 ms (stingers 2 s). | 0 |

### 5.3 How the builder makes it

`node tools/audio/build-sound-manifest.mjs` reads `tools/audio/sound-defs.mjs` (rows
`[id, group, durationSeconds, prompt|null, triggers, options]` and `GROUP_DEFAULTS`),
`docs/audio/prompts.music.json`, `pilot-sources.json`, `generation-results.json`,
`music-results.json` and `flow-queue.json`. Rules:

- Group defaults merge with row options. Ambience `scope: 'level'` becomes the row's `level:<si>`.
- `variants: N` plans takes `<id>_01..<id>_0N`; `addVariants: K` keeps `<id>` as take 1 and adds
  `<id>_02..`. Only takes whose `.ogg` **and** `.m4a` exist ship (`files`, `variantFiles`,
  `variants`); the rest go to `pendingVariants`. With no take, `files` names the planned paths and
  `present` is false.
- Music: `mus_menu_pier` → scope `menu`, trigger `music:menu`. `mus_finale` → `finale`,
  `music:finale`. `mus_stage_*` → `level:<si>` per stage that names it. `mus_boss_<family>_p1|p2[b]`
  → scope `boss:<family>`, triggers `music:boss_p<n>:<bossIndex>` for the bosses of that take.
  Stingers `stg_*` → scope `boot`, trigger `music:stinger:<name>`. `_alt` takes never ship.
- Fallbacks are written as `synth:<key>`: music `synth:music:<loop>`; stingers `synth:victory`,
  `synth:clear`, `synth:stage`, `synth:bossdown`.
- It also writes `docs/audio/prompts.json` (states `generated` / `generated_unprocessed` /
  `queued` / `pending`) and regenerates `SOUND_MAP.md`. `--prompts` prints the queue only.

### 5.4 Counts

| Bus / group | Ids | Present | Missing |
|---|---|---|---|
| ui / ui | 17 | 17 | 0 |
| sfx / player | 48 | 42 | 6 |
| sfx / world | 8 | 6 | 2 |
| sfx / enemy | 18 | 3 | 15 |
| sfx / boss (incl. bar) | 66 | 50 | 16 |
| ambience | 12 | 0 | 12 |
| music / music | 32 | 32 | 0 |
| music / stinger | 4 | 4 | 0 |
| **Total** | **205** | **154** | **51** |

Two SFX ids loop: `sfx_heartbeat_loop` (present) and `sfx_fire_lane_loop` (missing).

---

## 6. Trigger namespace and the event router

### 6.1 Namespace

| Prefix | Meaning | Produced by |
|---|---|---|
| `ev:<name>` | A sim event (`ev()` in `sim.js`), or the deriver's banked copy of one | `route()`, `derive()` |
| `ev:<name>:<qualifier>` | The same event, disambiguated (`ev:transform:boss`, `ev:bossdown:boss`, `ev:bossfire:<family>`, `ev:bossfire:bar:<n>`, `ev:bossfire:marlin:<n>`) | `route()`, `derive()` |
| `derive:<name>[:<qualifier>]` | A moment no sim event marks, or a more specific version of one | `route()`, `derive()` |
| `ui:<name>` | Menu, lobby, hub and HUD actions | `ui()`; `derive()` for god-mode toggles |
| `music:<slot>` | Director slots: `menu`, `stage:<si>`, `boss_p1:<bi>`, `boss_p2:<bi>`, `finale`, `ambience:<si>`, `stinger:<name>` | `direct()`, engine |

Distinct manifest triggers: 35 `ev:`, 112 `derive:`, 19 `ui:`, 58 `music:`.

### 6.2 Chains, fallbacks and the heavy flag

The router never names sound ids. It builds a **chain** of trigger keys, most specific first, and
`put()` / `resolve()` resolve it (`audio-events.js:81-92`):

1. The first key with manifest ids wins. All its ids play together (layering: `ev:hit` is
   `sfx_player_punch_hit` + `sfx_enemy_hurt`; `ev:bossin` is `sfx_boss_intro_sting` +
   `sfx_boss_intro_impact`).
2. If no key has ids, the result is a legacy synth key: an explicit `fb`, else `LEGACY[chain[0]]`
   (`:29`), else the name of the chain's first `ev:` key.
3. If none exists, the result is empty: silent.

A manifest id with no file still resolves; the engine then plays that id's own `fallback`.

Chains are module constants or built once per index (`:34-57`); no key is concatenated per event.
A result is marked `heavy` when its chain's first key is in `HEAVY` (`:71-72`):
`derive:boss_wall_hit`, `derive:boss_bomb_land`, `derive:bar_mug_land`, `derive:power_use`,
`ev:down`, and every `derive:boss_signature:<bi>` / `derive:boss_special:<bi>`.

### 6.3 Disambiguation table (`routeTo()`, `audio-events.js:177-281`)

`x` is the `:x` suffix of the event when present. "Fresh" means inside the freshness window: the
gap since the previous snapshot plus one tick, clamped to 3..30 ticks, and (for fx) not in the
previous snapshot (`:116-127`).

| Raw event | Condition | Chain (first key that resolves wins) |
|---|---|---|
| `jump` | a player freshly in `dash` / otherwise | `derive:dash` → `ev:jump` / `ev:jump` |
| `swing` | freshest attacker in `grab` | `derive:grab` → `ev:swing` |
| `swing` | freshest attacker in `attack` | `derive:swing_<cut\|weight\|turn\|thrust>` (fighter weapon class; non-fighter melee `turn`; ranged none) → `ev:swing` |
| `swing` | dash/jump attack, slam, none found | `ev:swing` |
| `hit` (no x) | a player has `kn` (knee) / otherwise | `derive:knee` → `ev:hit` / `derive:crate_hit` → `ev:hit` |
| `hit:x` | fresh `arrow-hit` / other `*-hit` fx within 60 px | `derive:arrow_hit` / `derive:magic_hit`, **plus** the `enemy`-group ids of `ev:hit` |
| `hit:x` | nearest attacking player within 140 px: combo step 3 / weapon class known | `derive:finisher` / `derive:hit_cut` or `derive:hit_blunt`, plus the enemy hurt layer |
| `hit:x` | none of the above, or the impact id is missing | `ev:hit` (all layers) |
| `throw` (no x) | player throws a grabbed enemy | `derive:player_throw` → `ev:throw` |
| `throw:x` | a ranged Shadow within 24 px | `derive:shot_<knife\|arrow\|bolt\|twin>` → `ev:throw` |
| `warn[:x]` | the ranged Shadow (nearest within 24 px of x) | `derive:warn_<knife\|bow\|bolt\|twin>` → `ev:warn` |
| `eswing` | freshest Shadow in `attack` | `derive:eswing_<club\|knife\|pike>` → `ev:eswing` |
| `shield` | a player's `pa` rose, or a fresh `parry` fx | `derive:parry` → `ev:shield` |
| `shield` | god mode just turned off | `derive:god_off` → `ui:toggle` → `ev:shield` |
| `shield` | fresh `shield` fx near a UFO player / on an enemy (6 px) / on a blocking or downed player | `derive:ufo_shield_hit` / `derive:guard_hit` / `derive:block_chip` → `ev:shield` |
| `shield` | a player freshly in `block` / fresh airborne `spark` / otherwise | `derive:block` / `derive:deflect` / `derive:block` → `ev:shield` |
| `boom` | first fresh impact fx (`boomOf()`, `:147-160`) | `derive:boss_special:<bi>`, `derive:boss_signature:<bi>`, `derive:bar_mug_land`, `derive:boss_bomb_land`, `derive:boss_missile_boom`, `derive:boss_sweep_hit`, `derive:slam`, `derive:ufo_eject`, `derive:meteor_hit`, `derive:ufo_ball_boom`, `derive:boss_wall_hit` (legacy `boom` if missing) |
| `boom` | boss dead: death chain | `derive:boss_death_boom` every 21 ticks up to tick 126 (the sim booms every 7); the others are silent |
| `boom` | nothing explains it | `ev:boom` |
| `heal` | fresh `+40` text fx (snack) / otherwise (Mend) | `derive:snack` / `derive:mend` → `ev:heal` |
| `coin` | fresh `... SAVED` text fx / otherwise | `derive:power_saved` / `derive:gem` → `ev:coin` |
| `ufo` | god mode just turned on / otherwise | `derive:god_on` → `ui:toggle` → `ev:ufo` / `derive:ufo_pickup` → `ev:ufo` |
| `transform` | `boss.st === 'transform' && boss.t < 10` | `ev:transform:boss` → `ev:transform`; bar boss adds `derive:bar_transform` |
| `transform` | otherwise (saved power used) | `derive:power_use` → `ev:transform`, plus `derive:power_storm` / `derive:meteor_fall` / `derive:lightning` from the banner text |
| `bossdown` | `mode === 'gameover'`, no boss, or boss not `dead` | `[]` (the director plays the game-over stinger) |
| `bossdown` | boss `dead` (final blow) | `ev:bossdown:boss` → `ev:bossdown` |
| `charge` | boss in `charge` / `sweep` / `signature` / `special`; otherwise | `derive:boss_charge_windup` / `_sweep_warn` / `_signature_warn` / `_special_warn`; `[]` |
| `bossfire` | bar boss phase 1 / phase 2 (Blue Marlin) | `ev:bossfire:bar:<ba>` / `ev:bossfire:marlin:<min(2, ba)>` → `ev:bossfire:bar` → `ev:bossfire` |
| `bossfire` | homing missile (`mi`) / bomber lob (`ar === 3 && row === 1`) / otherwise | `derive:boss_missile` / `derive:boss_bomb_lob` / — → `ev:bossfire:<family>` → `ev:bossfire` |
| `bossin` | always | `ev:bossin`; bar boss adds `derive:bar_intro` |
| `ko` | a player just became `dead` / otherwise (Shadow body lands) | `derive:player_ko` → `ev:ko` / `ev:ko` |
| `stage`, `clear`, `victory` | always | `[]` (director stingers) |
| anything else | | `ev:<name>` |

### 6.4 UI mapping (`ui()`, `audio-events.js:407-412`)

Chain `ui:<name>` → `ui:<alias>`; legacy synth `UI_LEGACY[name]`, else `menu`.

| Name | Alias | Legacy synth | Manifest id |
|---|---|---|---|
| `move`, `confirm`, `back`, `toggle`, `page`, `leave`, `join`, `error`, `connect`, `disconnect`, `unlock` | — | `menu` (`join` for join/connect, `hurt` for error, `coin` for unlock) | `ui_<name>` |
| `open` / `close` / `tick` | `pause` / `back` / `move` | `menu` | `ui_pause` / `ui_back` / `ui_move` |
| `reward` / `story` | `payout` / `dialogue` | `coin` / `menu` | `ui_payout_coin` / `ui_dialogue_blip` |
| `new_best` | `payout` | `coin` | `ui_new_best` (`main.js:1272`, a new best run) |
| `type` | `move` | `menu` | `ui_type` (join-code entry, `main.js:1008`, `:1056`) |
| `boot`, `relic`, `reconnecting` | — | — | `ui_boot`, `ui_unlock`, `ui_disconnect`; accepted, but `main.js` never sends them (§17) |

Before the engine is up the facade plays its own table: `error → hurt`, `join → join`,
`new_best → coin`, `story`/`tick`/`type`/`boot` silent, the rest `menu`, on the `ui` bus.

### 6.5 The IGNORE list (`tests/audio-coverage.test.js:25-35`)

Chains whose first key may resolve to no manifest id, on purpose: `ev:stage`, `ev:clear`,
`ev:victory` (director stingers); `ev:charge` (silent outside a telegraph state); `ev:bossdown`
(game over is a stinger, the final blow is `ev:bossdown:boss`); `ev:boom`, `ev:bossfire`,
`ev:throw`, `ev:eswing` (nothing in the snapshot explains them: legacy synth).
`KNOWN_UNREACHABLE`: `derive:launcher` (a snapshot cannot tell a launcher from combo hit 2;
`sfx_hit_finisher` is reached through `derive:finisher`).

---

## 7. The snapshot deriver and banked play

`main.js:1263` calls `snapshot(snap, banked ? {events: false} : {events: true})` once per drawn
frame in every role. The engine keeps the last two snapshots and calls
`derive(prev, snap, {events, mine})` (`audio-engine.js:647-653`). `mine` is this device's seats
from the last `scene()`.

### 7.1 Guards

- Nothing happens unless `snap.t > prev.t`.
- Entity edges need continuity: `dt ≤ 90` ticks and the same stage (`audio-events.js:291`). A long
  gap or a stage change never floods spawns or steps.
- Edges compare against the previous snapshot and state timers (`t ≤ window`), never one-tick
  equality, so 100 ms banked gaps (6 ticks) still catch them.
- Output is capped: at most 2 results per id and 14 per frame (`:283`, `:392-402`). At most one
  enemy spawn, three enemy hits and one boss shot per frame.

### 7.2 Moments derived in every mode

| Trigger | Edge |
|---|---|
| `derive:seat_join` / `derive:seat_leave` | player `c` changes between human and none/CPU |
| `derive:land` | player enters `land` (not after a slam) |
| `derive:footstep` | own seat, idle on the ground, moving, every 20 ticks |
| `derive:ability_ready` | own seat, non-fighter class, `ac` reaches 0 |
| `derive:down_countdown` | downed player, `dt ≤ 180`, every 60 ticks |
| `derive:revive_progress` | downed player, `rv` crosses a multiple of 14 |
| `derive:enemy_spawn` | new enemy id (one per frame) |
| `derive:guard_break` / `derive:enemy_knockdown` | enemy `el` 2 → 1 / enters `lying` alive |
| `derive:bar_cup_bounce` | a bar cup projectile (`ba === 3`) touches down |
| `derive:boss_mark` | fresh `mark` fx (bomber target lock) |
| `derive:boss_enter_step[:<family>]` / `derive:boss_step[:<family>]` | boss walking in, every 20 ticks / idle and moving, every 9 ticks |
| `derive:boss_fire_windup[:<family>]` | boss enters `fire` |
| `derive:boss_charge_rush` / `derive:boss_summon` | charge passes its wind-up (24 ticks, 36 for chargers) / `su` resets |
| `derive:transform_key` / `_pulse` / `_jet` | transform timer crosses `[28,96,174,258,342,442]` / `[76,442]` / `[164,248,332]` |
| `derive:boss_enrage` | boss HP falls below 25 % |

### 7.3 Banked play: the `ev:*` copies (`events === false` only)

| Copy of | Edge |
|---|---|
| `ev:shield` (parry, block, chip, UFO shield) | `pa` rises; enters `block`; HP drops while blocking; `us` drops |
| `ev:jump`, `derive:dash` | enters `jump` (low, not from UFO) / `dash` |
| `ev:swing` (+ class swings, grab), `ev:throw` (player), `ev:hit` (knee), `ev:special` | enters an attack state / `throw`; `kn` rises; enters `special` without a power banner |
| `ev:down`, `ev:ko` (player), `ev:hurt`, `ev:revive`, `ev:respawn` | enters `down`; enters `dead`; HP drop not blocking; leaves `down` alive; spare life used |
| `ev:hit:x` (enemy) | enemy HP drop, routed through `route('hit:x')` for the impact layer (3 per frame) |
| `ev:ko` (enemy), `ev:eswing`, `ev:warn` | enemy enters `lying` dead / `attack` / `ranged` |
| Class shots, Shadow shots, `ev:laser`, `ev:ball`, `ev:bossfire` | new projectile id by kind (`CLASS_SHOT`) |
| Pickups (`ev:heal`, `ev:coin`, `ev:ufo`, `ev:crate`) | item id disappears (`ITEM` by kind) |
| `ev:heal` (Mend), `derive:guard_hit`, `ev:boom` family | fresh `class-heal` fx / `shield` fx on an enemy / `boomOf()` over fresh fx |
| `ev:bosshit`, telegraphs, `ev:transform:boss`, `ev:bossdown:boss` | boss HP drop; enters a telegraph state; `ph` rises; enters `dead` |
| `ev:bossin`, `ev:wave`, `ev:go`, power use, god mode | boss appears in play; lock rises; banner with an arrow / with `power`; `god` flips (`:383-389`) |

**Dedup rule.** With sim events (local, host, relay guest) the deriver emits only §7.2. The `ev:*`
copies run only when `events === false`, so no moment plays twice. Stage start, clear, victory and
game over are never derived as SFX: the director plays them as stingers in every role. Not derived
in banked play: crate hits short of a break.

---

## 8. Mixer, ducking, voices, variation and panning

### 8.1 Graph

```
AudioContext.destination
 └─ limiter  DynamicsCompressor −6 dB, knee 0, 8:1, attack 3 ms, release 250 ms      (audio.js:38-42)
     └─ master   muted or tab hidden ? 0 : master²                                   (audio.js:22-26)
         ├─ music     music²
         │   ├─ duck    keyed ducker MD                                              (audio-engine.js:616, :623)
         │   │   └─ lp     lowpass, 20 kHz open                                      (:617)
         │   │       └─ hs    highshelf 3 kHz, 0 dB (+4 dB enrage)                   (:618)
         │   │           ├─ director tracks cur / old, music-bus loops
         │   │           └─ synth music loop  0.42 × 0.22                            (audio.js:214)
         │   └─ stingers (straight into music: not filtered, not ducked)             (audio-engine.js:243)
         ├─ ambience  0.8 × ambience²
         │   └─ alp   lowpass, 20 kHz open (1.8 kHz on stage 13)                     (:621)
         │       └─ ambG  keyed ducker AD                                            (:622)
         │           └─ bed (loop 'amb')
         ├─ sfx       sfx²
         │   ├─ player · boss               gain 1                                   (:620)
         │   ├─ npc   keyed ducker ND                                                (:619)
         │   │   └─ enemy · world           gain 1
         │   │       (each group: [StereoPanner] ← voice gain ← BufferSource)
         │   └─ synth SFX fallbacks go to the id's group gain (trim 0.22)
         └─ ui        ui²  (UI voices and UI synth)
```

- The facade builds the top layer (`build()`, `audio.js:36-47`); with no `DynamicsCompressor`
  master connects straight to `destination`. The engine adds the rest in `init()`.
- Slider gains are v² of the linear slider value; changes ramp with `setTargetAtTime` (§12).
- The synth trim `T = 0.22` keeps synth fallbacks at about the old loudness next to files
  normalised to full scale (music −16 LUFS, SFX peak-normalised).
- There is no voice bus: the game has no recorded voice lines.

### 8.2 Ducking

Three keyed duckers (`audio-engine.js:77-126`): `MD` on the music duck gain, `AD` on the ambience
gain, `ND` on the enemy + world SFX gain. Each holds named entries, either a **hold** (until
cleared) or a timed **dip**. The deepest entry wins; nothing multiplies. When the deepest ends,
the gain releases with that entry's own release to the next deepest. Everything is scheduled at
once on the audio clock.

| Situation | Depth | Attack / hold / release | Ducker | Where |
|---|---|---|---|---|
| Stinger | −8 dB | 50 ms / stinger length / 500 ms | MD | `sting()` `:474-485` |
| Heavy impact (router `heavy`, manifest `duck`, or the `HEAVY` ids: boss wall hit, bomb land, signature and special impacts, bar mug land, power activate, player down) | −4 dB | 30 ms / 250 ms / 300 ms | MD | `play()` `:348`, `:364`; `played()` `:642` |
| Boss phase riser | −4 dB | 30 ms / riser length (2.5 s if not decoded) / 300 ms | MD | `enter('boss_p2')` `:532` |
| Final blow | −30 dB | 10 ms / 220 ms / 300 ms | MD and AD | `blow()` `:118-126` |
| Final blow | −12 dB | 10 ms / 220 ms / 300 ms | ND (enemy + world) | `blow()` |
| Boss intro | −18 dB hold | 300 ms in, 300 ms out | MD | `mods()` `:566` |
| Pause (and menus with a pause, radio or controls overlay) | −8 dB hold; ambience −10 dB hold | 300 ms | MD, AD | `mods()` `:567-570` |
| Defeat | −6 dB hold | 300 ms | AD | `mods()` `:571` |
| Manifest `duck: "voice"` | −6 dB for the sound's length | 30 ms / length / 300 ms | MD | `duckOf()` `:156-161` (no voice ids exist) |

`blow()` runs once per blow (within 1 s): the router's explode and the director's `clear` share it.

### 8.3 Filters

| Filter | Value | Ramp | When |
|---|---|---|---|
| `lp` (music) | min of: 1200 Hz (low health), 900 Hz (pause), 2400 Hz (stage 13 "wrong"), else 20 kHz | 400 ms, exponential | `mods()` `:565`, `:572` |
| `alp` (ambience) | 1800 Hz on stage 13 "wrong", else 20 kHz | 400 ms | `:573` |
| `hs` high-shelf 3 kHz | +4 dB | 400 ms | enrage, boss phases only (`:574`) |

### 8.4 Voices, caps, priority, stealing and repeats

| Group | Group cap (`CAP`) | Default per-id cap (`PER`) | Default priority (`PRI`) |
|---|---|---|---|
| boss | 6 | 2 | 90 |
| player | 12 | 4 | 70 |
| enemy | 12 | 3 | 50 |
| world | 8 | 3 | 40 |
| ui | 4 | 2 | 20 |
| stinger | 3 | 1 | 95 |
| music, ambience | 8 (default) | 4 (default) | 50 |

The manifest sets `priority` and `maxInstances` on every id, so the defaults only cover gaps.
Group caps are sub-caps of the global cap `E.maxVoices = 32`.

`play()` (`:330-366`):

1. **Repeat gap.** The same one-shot id within `minGapMs` (default 25 ms; stingers 2 s) returns
   true and plays nothing.
2. **`admit()`** (`:294-309`) drops finished voices, then picks a victim without stopping it:
   at the id's cap, the oldest voice of the id; in a full group, the oldest of the id, else the
   oldest of lower priority, else the new sound is dropped; at 32 voices, the oldest voice of the
   lowest priority that is not above the newcomer's, else dropped.
3. The new source starts. **`commit()`** (`:310`) then stops the victim with a 15 ms fade. A
   source that throws leaves the victim playing.
4. **Synth fallbacks** count as voices (0.3 s records) under the same caps, and repeat per synth
   key within 25 ms. The facade adds its own guard: at most 6 synth plays per 16 ms.
5. A looping id asked for through `play()` becomes a **leased loop**: it lives 0.5 s after the last
   request and stops with a 200 ms fade (`:336`, `:400`).

**Nodes.** A voice is one record; its gain (+ panner) chain comes from a pool of up to 48 chains
(`chain()` `:253-258`). On `onended` every node is disconnected and the chain goes back to the
pool (`release()` `:274-281`). A context change (`init()`) empties the pool.

### 8.5 Variation

- Takes: `pick()` (`:312-320`) deals the variants in a shuffled order and never plays the same take
  twice in a row, across reshuffles too.
- Pitch: `playbackRate × (1 ± pitchJitter)`, uniform. `pitchJitter` comes from the manifest
  (0.03 default; 0.06 for footsteps, landings, swings, impacts, hurts; 0.08 for small death booms;
  0 for UI). Music and ambience never jitter.
- Gain: `gainDb` plus uniform ±1.5 dB, except music and ambience. Randomness comes from `E.rng`.

### 8.6 Panning

- `sfx`-bus ids pan unless the manifest says `spatial: false`; ids on other buses pan only with
  `spatial: "2d"`/`"3d"` (`:360`). Synth fallbacks are centred.
- `pan = clamp((x − camX) / 640 × 2 − 1, −1, 1) × 0.6` (`:247-251`). 640 is the sim view width.
- `x` comes from the event suffix or the snapshot entity the router used; `camX` from the snapshot
  passed with the event (the engine remembers the last one).
- A `StereoPannerNode` is used only when the context supports it.

---

## 9. Loading scopes, memory, formats and delivery

### 9.1 Scopes in the manifest

| Scope | Ids | Contents |
|---|---|---|
| `boot` | 95 | All UI, player, world and enemy SFX, the heartbeat, 4 stingers |
| `menu` | 1 | `mus_menu_pier` (no menu ambience id exists) |
| `level:<si>` | 2 each | Stage theme + ambience bed. `mus_stage_02_bar` and `amb_bar` are in `["level:1", "level:12"]` |
| `boss:shared` | 27 | Shared boss SFX: intro sting, intro impact, riser, explode, hit, steps, telegraphs, transform, fire lanes |
| `boss:<family>` | 5 each (bar 2) | The family's music takes and family SFX |
| `boss:<bi>` | 2 each (bar 11) | That boss's signature and special impacts; the bar boss's own set |
| `finale` | 1 | `mus_finale` |

`boss:<si>` (`scopeIds()`, `audio-engine.js:193-202`) is the union of ids scoped `boss:<si>`,
every `boss:shared` id, the family's SFX, and only the two music takes this boss uses.

### 9.2 When scopes load and unload (`runScopes()` `:490-497`, `enter()` `:504-558`)

| Director state | Scopes |
|---|---|
| `menu`, `silent` | Unload every `level:*`, `boss:*` and `finale`; preload `menu` |
| `stage`, `boss_intro`, `boss_p1` (stage si) | Keep `level`/`boss` for si and si+1, unload the rest; preload `level:si`, `boss:si`. `stage` also unloads `menu` |
| `boss_p2`, `clear` | As above, plus `level:si+1` (`ahead()`, `:489`); on the last stage `finale` instead. `boss:si+1` follows when stage si+1 starts |
| `victory`, `finale` | Preload `finale` |
| always | `boot` from engine start, never unloaded |

### 9.3 Fetching and caching

- `want(id)` fetches and decodes every take of a **present** id (`:176-190`). A missing id is never
  fetched.
- At most 4 fetches at once, one retry after 400 ms. A second failure marks the id failed for the
  session; it plays its synth fallback from then on.
- A decoded entry records its PCM size (`length × channels × 4` bytes). Music and ambience are
  "big".

### 9.4 Decoded memory

- **Budget.** `E.budget` is 96 MiB and counts every decoded byte (`evict()`, `:213-221`). When
  over, the least recently used big buffers that are outside the active scopes and not playing
  are dropped. Small buffers leave as soon as no active scope needs them (`unload()`).
- **Shedding.** A track that has fully handed over (the stage theme once boss p1 runs, p1 once
  p2 runs) leaves the cache after its fade, although its scope is still active (`shed()` /
  `sheds()`, `:225-234`). It is marked `gone`, so scope preloads skip it; a track that asks for
  it again streams it back (`want(id, 1)`).
- **Look-ahead.** The next stage's theme streams in at `boss_p2` or `clear`, not at the intro;
  its boss scope follows with the next stage.
- **Measured.** The director test walks menu → stage → boss_p2 → next stage with the real
  manifest and real decoded lengths: peak **95.6 MiB** of 96 MiB. Sizes at 48 kHz: a boss loop
  about 16.5 MiB, a stage theme 19–25 MiB, the menu theme 27.2 MiB, the finale 23.4 MiB, the 4
  stingers 7.5 MiB together. Ambience beds (about 8 MiB each) are not generated yet and not in that
  peak (§17).
- **New context.** `init()` bumps a generation counter. Decodes that finish for an old context
  are discarded, the cache is cleared and active scopes are fetched again.

### 9.5 Formats

| Kind | Delivered (measured) | Spec target |
|---|---|---|
| Music | Opus `.ogg` ~95–100 kbps, 48 kHz stereo; AAC `.m4a` ~133 kbps | Opus 96 / AAC 128 |
| SFX / UI | Opus mono 48 kHz + AAC | Opus 64 / AAC 96 |
| Ambience | none delivered yet | Opus 80 / AAC 96 |

The engine picks once per session: `.ogg` when `canPlayType('audio/ogg; codecs=opus')` is
non-empty, else `.m4a` (`canOgg()` `:145-148`).

### 9.6 Versioning and MIME

- `AssetLoader.resolve` adds `?v=<release>` to `audio/` paths like `assets/`, `js/` and `vendor/`.
  Lazy scripts and every clip are release-versioned.
- `server/server.js` serves `.ogg` as `audio/ogg` and `.m4a` as `audio/mp4`. Audio is not gzipped;
  the manifest is. No Range support is needed (no `<audio>`).
- `scripts/build.mjs` copies all of `public/` into `dist/`, so `dist/audio/` needs no build step.

---

## 10. Music director

The router computes the state (`direct()`, `audio-events.js:436-496`). The engine performs it
(`update()` → `sting()` → `enter()` → `mods()`, `audio-engine.js:474-602`). `scene()` runs both
every frame. A steady frame schedules nothing and allocates nothing.

### 10.1 States

| State | When (`direct()`) |
|---|---|
| `silent` | no screen, or the `loading` screen |
| `menu` | any screen other than `game` |
| `stage` | in game, no boss |
| `boss_intro` | boss present, phase 0, while it walks in (`st === 'enter'`) **or** within 132 ticks (2.2 s) of first sight. A boss first seen mid-fight (late join) skips the intro. |
| `boss_p1` / `boss_p2` | boss present, phase 0 after the intro / `ph` 1 |
| `clear` | `mode === 'clear'`, or the boss is dead / at 0 HP |
| `victory` / `defeat` | `mode === 'victory'` / `mode === 'gameover'` |
| `finale` | `view.finale`, or a cutscene during `victory` |

`direct()` also returns `combat`: true in play while the screen is locked and a live enemy is on
it. The engine does not use it yet (no combat stems exist).

### 10.2 Modifiers

| Modifier | Condition | Effect |
|---|---|---|
| `lowHealth` | in play: one of this device's seats (`view.mine`) up, `hp > 0`, below 25 %; stays on until above 30 % (`:416`, `:462-469`) | Music low-pass 1200 Hz (400 ms). `sfx_heartbeat_loop` through `direct().loops`, fixed at −8 dB, fade in 300 ms, out 400 ms. |
| `enrage` | `boss_p1`/`boss_p2`, boss `hp/mh < 0.25` | High-shelf +4 dB at 3 kHz (400 ms); one-shot `music:enrage` or `sfx_boss_enrage` (missing: synth `warn`). |
| `pause` | `view.paused` (pause menu, radio, controls, or game paused) | Music −8 dB hold + low-pass 900 Hz; ambience −10 dB. The context keeps running. |
| `wrong` | stage 13 (`si === 12`) in `stage` or `boss_intro` | Stage theme at rate 0.97, music low-pass 2400 Hz; ambience at rate 0.94 through a 1.8 kHz low-pass |
| fire lanes | in play and `snap.hz` non-empty | `sfx_fire_lane_loop` through `direct().loops` (missing file: silent) |

Modifiers are compared with the last frame (`mods()`, `:561-589`); only edges schedule anything.

### 10.3 Transition rules

Every change from a playing track to a new one is quantised on the **playing** track's grid
(`quant()`, `:423-426`): the next bar line at least 0.1 s ahead; if that bar is more than 2.5 s
away, the next beat instead. A track without `music.bpm` crossfades over 1.5 s at once.
Crossfades are equal-power (8-step cos/sin ramps, `eqRamp()` `:64-66`). A new track starts from
offset 0 (its downbeat) unless it is boss p2 (§10.5).

Only two music voices exist: `D.cur` and the fading `D.old`. A third request stops the fading one
in 30 ms (`:462`). The log shows the target time and bar index of every start.

### 10.4 Transitions

`t` is the audio clock at the frame the state changes.

| From → to | Treatment |
|---|---|
| any → `menu` | Unload run scopes, preload `menu`; `mus_menu_pier` crossfades in over 1.5 s on the grid. Ambience bed off. |
| `menu`/other → `stage`, `clear` → `stage` | `stg_stage_start` (2.7 s) at `t`, music ducked −8 dB under it; the old track fades over 1 s from `t`. The theme starts from bar 1 at `t + min(3, stinger length)`, fade-in 1 s. Ambience bed fades in over 2 s. With no decoded stinger: a 1 s crossfade on the grid. |
| `stage` → `stage` (index changes without a clear) | Crossfade 1.5 s on the grid. |
| `stage` → `boss_intro` | Music held at −18 dB (300 ms); the stage theme plays on under it. `ev:bossin` plays `sfx_boss_intro_sting` + `sfx_boss_intro_impact` (+ `sfx_bar_jukebox_glitch` on stage 13, missing). |
| `boss_intro` → `boss_p1` | The family take starts from its downbeat on the stage theme's next bar (≥ 0.1 s ahead), 0.1 s equal-power crossfade; the hold returns to 0 dB over 300 ms. The stage theme is shed after the fade. |
| `boss_p1` → `boss_p2` | Riser from the router (`ev:transform:boss`) and a −4 dB dip for its length. P2 starts at the first P1 bar line at or after the riser's end, at the same bar (§10.5), 0.4 s equal-power crossfade; P1 is shed. If P2 is not decoded, P1 keeps playing until it arrives, then a crossfade of at least 1 s. The next stage's theme starts streaming. |
| `boss_*` → `clear` (final blow) | §8.2 near-silence for 220 ms; `sfx_boss_explode` (from `ev:bossdown:boss`) is scheduled for the end of the hold; the boss music then fades over 1.2 s. `stg_stage_clear` plays when `mode` becomes `clear` (about 150 ticks later). |
| any → `victory` | `stg_victory` (7.2 s) at `t`; the old track fades over 0.6 s; `mus_finale` at −6 dB from `t + stinger length`, fade-in 1 s. No synth fallback for the finale. |
| any → `finale` | `mus_finale` at −6 dB, 1.5 s crossfade on the grid. |
| any → `defeat` | Music fades out over 0.6 s; `stg_gameover`; ambience held −6 dB. |
| any → `silent` | Music and ambience fade out over 0.6 s. |

- Stingers come only from `direct().stinger`, at most once per transition, never on the first
  frame the director sees (`D.fresh`), so a reload into a stage does not replay one.
- While muted the director does not update; on unmute it continues from the current state.

### 10.5 Loop lengths and the P1 → P2 entry

- The bar grid comes from the **decoded** buffer: a loop plays the whole buffer, a pass is its
  `duration`, and bars are counted from the top of each pass (`posAt()`, `nextLine()`,
  `:408-421`). There is no drift; the last bar of a pass may run a few ms long. `music.loopSeconds`
  is informational.
- `barLen = 60 / bpm × beatsPerBar`. Mecha 160 BPM → 1.5 s; blade 170 → 1.41 s; artillery 150 →
  1.6 s; uncanny 140 → 1.71 s; bar 128 → 1.88 s.
- P2 enters at the bar index P1 is on, modulo P2's own bar count (from its decoded length), times
  P2's bar length (`entry()`, `:429-433`). All shipped pairs now match in bpm and bars (after the
  loop-length fix: uncanny 26 / 26 bars, bar 24 / 24), so this equals the same offset; the rule
  keeps P2 on its own grid if a take ever differs (the director test covers different bars, bpm
  and lengths). Without a bpm it falls back to the same seconds modulo P2's length.

### 10.6 Boss family and take map (all 13 bosses)

From `FAMS = 'mbmuabmaubbmr'` and `TAKES = 'aabaababbabba'` (`audio-events.js:13`).

| Stage | Boss (P1 → P2) | Index | Family | Take | Phase 1 | Phase 2 | BPM |
|---|---|---|---|---|---|---|---|
| 1 Tidebreak Marina | Abyssal Salvager → Magnetic Crusher | 0 | mecha | a | `mus_boss_mecha_p1` | `mus_boss_mecha_p2` | 160 |
| 2 Last Light Bar | Wrist Axe Walker → Twin Axe Press | 1 | blade | a | `mus_boss_blade_p1` | `mus_boss_blade_p2` | 170 |
| 3 Mudline Trenches | Trench Excavator → Canister Gantry | 2 | mecha | b | `mus_boss_mecha_p1b` | `mus_boss_mecha_p2b` | 160 |
| 4 Sproto Ranch | Cursed Lantern → Haunted Harvest | 3 | uncanny | a | `mus_boss_uncanny_p1` | `mus_boss_uncanny_p2` | 140 |
| 5 Neon Tomorrow | Ceramic Railwalker → Aegis Foundry | 4 | artillery | a | `mus_boss_artillery_p1` | `mus_boss_artillery_p2` | 150 |
| 6 Circuit Gate | Relay Breaker → Twinblade Ram | 5 | blade | b | `mus_boss_blade_p1b` | `mus_boss_blade_p2b` | 170 |
| 7 Moonkeep Castle | Gatebreaker → High Citadel | 6 | mecha | a | `mus_boss_mecha_p1` | `mus_boss_mecha_p2` | 160 |
| 8 Crown Relay Chamber | Relay Bomb Loader → Jewel-Joust Rig | 7 | artillery | b | `mus_boss_artillery_p1b` | `mus_boss_artillery_p2b` | 150 |
| 9 The Hatchery | Incubator Grabber → Brood Capture Rig | 8 | uncanny | b | `mus_boss_uncanny_p1b` | `mus_boss_uncanny_p2b` | 140 |
| 10 Verse Gate | Scythe Duelist → Portal Interceptor | 9 | blade | a | `mus_boss_blade_p1` | `mus_boss_blade_p2` | 170 |
| 11 Rooftop Breakaway | Rooftop Stalker → Raptor Siege Rig | 10 | blade | b | `mus_boss_blade_p1b` | `mus_boss_blade_p2b` | 170 |
| 12 Codebreak Ascent | Warrant Mecha → Summit Lockdown | 11 | mecha | b | `mus_boss_mecha_p1b` | `mus_boss_mecha_p2b` | 160 |
| 13 Last Call Bar | Sprotel Bitcoin → Blue Marlin Mecha | 12 | bar | a | `mus_boss_bar_p1` | `mus_boss_bar_p2` | 128 |

### 10.7 Stage → theme and bed map

| Stage (si) | Theme | BPM | Ambience bed (all missing) |
|---|---|---|---|
| 1 (0) | `mus_stage_01_marina` | 120 | `amb_marina` |
| 2 (1) | `mus_stage_02_bar` | 124 | `amb_bar` |
| 3 (2) | `mus_stage_03_mudline` | 110 | `amb_mudline` |
| 4 (3) | `mus_stage_04_ranch` | 116 | `amb_ranch` |
| 5 (4) | `mus_stage_05_neon` | 132 | `amb_neon` |
| 6 (5) | `mus_stage_06_circuit` | 138 | `amb_circuit` |
| 7 (6) | `mus_stage_07_moonkeep` | 126 | `amb_moonkeep` |
| 8 (7) | `mus_stage_08_crown` | 128 | `amb_crown` |
| 9 (8) | `mus_stage_09_hatchery` | 112 | `amb_hatchery` |
| 10 (9) | `mus_stage_10_verse` | 120 | `amb_verse` |
| 11 (10) | `mus_stage_11_rooftop` | 144 | `amb_rooftop` |
| 12 (11) | `mus_stage_12_codebreak` | 140 | `amb_codebreak` |
| 13 (12) | `mus_stage_02_bar` played "wrong" (rate 0.97, 2.4 kHz low-pass) | 124 × 0.97 | `amb_bar` at rate 0.94, 1.8 kHz low-pass |
| menu | `mus_menu_pier` | 100 | none |
| victory / finale | `mus_finale` | 90 | none |

The boss on stage 13 has its own `bar` family themes at normal speed; the "wrong" treatment lifts
when `boss_p1` starts.

### 10.8 Synth fallback per state

When a state's track has no buffer, `track()` asks for the file and plays the legacy synth loop
named by its `fallback` (`synth:music:menu|stage|boss`) in the stage's key. The synth loop runs
under the engine's filters and ducks (`B.hs`). When the file arrives, `arrived()` crossfades to it
(at least 1 s, `:235-238`). Victory and finale stay silent instead (`quiet`).

### 10.9 Stingers

| Stinger | Length | When | Fallback |
|---|---|---|---|
| `stg_stage_start` | 2.7 s | entering `stage` from a non-run state, a new stage index, or `clear` | `synth:stage` |
| `stg_stage_clear` | 4.3 s | `mode` becomes `clear` | `synth:clear` |
| `stg_victory` | 7.2 s | entering `victory` (not from `finale`) | `synth:victory` |
| `stg_gameover` | 6.0 s | entering `defeat` | `synth:bossdown` |

All four play on the music bus unfiltered, duck the track −8 dB (50 ms / length / 500 ms), and
share the `stinger` group (cap 3, 2 s repeat gap).

---

## 11. Robustness and gameplay isolation

### 11.1 Unlock, iOS and context state

- Capture, passive `pointerdown`, `keydown`, `touchend` and `click` listeners are never removed.
  Each calls `ensure()` unless the context is `running` or `closed`, or `release()` holds it
  (`audio.js:109-111`). So any later gesture resumes a `suspended` or iOS `interrupted` context.
- Context construction is in try/catch inside the gesture; on failure the game runs silent and the
  next gesture tries again.
- `prime()` plays one silent 1-sample buffer per context inside the gesture (iOS unlock).
- `ctx.onstatechange` (`:50-54`) only logs once when the context stops while visible and unmuted.
  It never calls `resume()` itself (no resume loop); the next gesture does.
- `padNeedsGesture()` reports when pad presses do not count as a gesture; `main.js` shows a hint.
- `navigator.audioSession` is never set, so the iOS silent switch is respected.

### 11.2 Hidden tab and back/forward cache

- Hidden (`:116-120`): master fades to 0 over about 50 ms, then `suspend()` 60 ms later (with
  `.catch`). Visible: `back()` resumes (if a gesture happened and not muted) and fades master in
  over 150 ms.
- `pageshow` with `persisted` (restored from the back/forward cache) runs the same `back()`.
- Game pause is `scene({paused})` only (§10.2): the context keeps running for the pause menu.
- The synth scheduler never bursts after a stall: it restarts 30 ms ahead of the clock.

### 11.3 Release for the hub

`releaseForHub` (`main.js:491-502`) calls `Audio2.release()`: the synth music stops and the context
closes without creating one first. Keys and clicks leave it closed. The next `ensure()` builds a
new context and buses and re-inits the engine, which drops every buffer, discards late decodes by
generation, and fetches the active scopes again. An older facade without `release()` falls back to
`ensure()` + `close()`.

### 11.4 Failures and fallbacks

| Failure | Result |
|---|---|
| No WebAudio, or construction throws | `ensure()` returns null; everything is a no-op; logged once |
| Lazy script fails | One retry after 1.5 s; a second failure logs `load js/...: synth only` and the page stays on synth |
| Manifest fetch fails twice | Logged once (`manifest`); `E.ready()` stays false; the page stays on synth (§17) |
| A clip fails twice | Logged once (`load <id>`); the id plays its synth fallback for the session |
| Id has no file (`present: false`) | Never fetched; plays its `fallback`, or nothing. With `?audiolog=1` logged once per id |
| Router missing | `event()`/`ui()`/`scene()` return false; the facade plays the synth |
| Engine throws | The facade logs once per method (`engine <method>`) and plays the synth |
| Exception anywhere in the facade | Caught by `safe()`, logged once per kind; the call returns `undefined` |

### 11.5 No gameplay coupling

- `main.js` reaches `Audio2` only through `snd()` (calls, try/catch, `:51`) and `aud()` (menu
  reads, try/catch, `:52`). `tests/audio-callers.test.js` enforces that, and that no other page
  script creates an `AudioContext`, an `Audio` element or an `<audio>` tag.
- The pinned files and `build/` are unchanged; no re-pin. `build/coop-sim.js` is built only from
  the pinned sources and contains no audio code.
- Audio reads snapshots and events; it never writes to them. The sim, the relay and the hub never
  wait for or branch on audio. `app.pendingEv` is filled independently of audio. Gameplay never
  reads the audio clock.

---

## 12. Settings and persistence

| Key | Shape | Default | Written by |
|---|---|---|---|
| `sproto-coop-muted-v1` | `'1'` or `'0'` | not muted | `toggle()` (key **M**, `main.js:1151`; radio `SOUND: ON/OFF`, `:847`) |
| `sproto-coop-audio-v1` | JSON `{master, music, sfx, ui, ambience}`, each 0..1 | `{1, 0.8, 1, 1, 1}` | `volume(bus, v)` |

- Sliders are stored linear; the bus gain is v² (ambience 0.8 × v²). Changes ramp over about
  30 ms (`setTargetAtTime`), so a slider step never clicks. Mute is separate from master.
- A saved object without `ui` (from before the UI slider) takes `ui` from `sfx` (`audio.js:13`).
- Reads are guarded: blocked storage keeps the defaults; non-numbers keep the field's default;
  values are clamped to 0..1. A failing `setItem` keeps the value for the session.
- The radio (settings) menu shows `MASTER`, `MUSIC`, `AMBIENCE`, `SFX` and `UI VOLUME` rows
  (`main.js:815-847`). Left/right step 10 %; OK steps up and wraps 100 % → 0 %. `pier.js` adds
  ‹ › arrows for the mouse.

---

## 13. Budgets

### 13.1 Old → new limits

| Limit | Where | Old | New |
|---|---|---|---|
| Base static (`baseStaticBytes`, `basePublicBytes`) | `scripts/check-budgets.mjs:16-17`, fixture `staticBudgetBytes`, `tests/budgets.test.js`, `tests/asset-manifest.test.js` | 10 MiB (10,485,760 B) | **10.25 MiB (10,747,904 B)** |
| Streamed audio (`MEDIA_LIMITS.audioBytes`) | `scripts/streamed-media-budget.mjs` | — (would count in base) | **64 MiB (67,108,864 B)** |
| Art optional cap | `streamed-media-budget.mjs` | `optional − nativeLibrary ≤ 64 MiB` | `optional − nativeLibrary − audio ≤ 64 MiB` (art allowance unchanged) |
| Title / first stage / critical requests | `check-budgets.mjs` | 1.5 MiB / 3 MiB / 30 | unchanged |

Canonical audio paths only: `audio/sound_manifest.json` or `audio/<lowercase path>.ogg|.m4a`.
Anything else under `audio/` stays base and fails diagnostics. Audio clips are not image pages.

### 13.2 Measured values

Measured on the round 2 tree with `runtimeBudget(inventory())` from `scripts/check-budgets.mjs`.

| Measure | Before the overhaul (`8bbf425`) | Now | Limit | Headroom |
|---|---|---|---|---|
| Runtime base static (`baseStaticBytes`) | 10,467,456 | **10,554,037** | 10,747,904 | 193,867 |
| `basePublicBytes` | 10,003,022 | 10,083,396 | 10,747,904 | 664,508 |
| Title bytes | 427,660 | 433,867 | 1,572,864 | 1,138,997 |
| First-stage bytes | 3,070,398 | 3,077,063 | 3,145,728 | 68,665 |
| Critical requests | 9 | 9 | 30 | 21 |
| Streamed audio (`audioBytes`, 297 files) | 0 | **51,058,682** | 67,108,864 | 16,050,182 |
| Core optional (art) | 40,695,745 | 40,695,745 | 67,108,864 | 26,413,119 |

- The base grew by 86,581 B (the facade, the two lazy scripts, the minified facade in the bundle).
  Under the old 10 MiB gate it would be 68,277 B over, so the raise was needed.
- Title and first stage grew by 6.2 KB and 6.7 KB: the facade's growth inside `app.bundle.js`.
- The 297 audio files are 148 `.ogg`, 148 `.m4a` and the manifest. Music is about 47 MB.
- The remaining generation (about 120 SFX/UI nodes, 12 ambience beds of 22 s) is estimated at
  6–9 MB, inside the 16 MB of audio headroom.

---

## 14. Testing and playtesting

### 14.1 Audio test files (all in `npm test` and in the `check-budgets.mjs` `SYNTAX` list)

| File | What it asserts |
|---|---|
| `tests/audio.test.js` | The synth layer and the facade without the engine: look-ahead, no burst after a stall, mute, pad gesture logic, synth fallback for every method. |
| `tests/audio-robustness.test.js` (16 tests) | The facade under hostile browsers with fake WebAudio, window, document and storage: no context before a gesture and passive capture listeners never removed; construction failure; one silent sample on unlock; `interrupted` and re-suspended contexts resumed only by a gesture; hidden tab 50 ms / suspend / 150 ms; limiter values and nothing but the limiter on `destination`; game pause never suspends; a context closed for the hub stays closed for keys; lazy loader retry then synth; UI names and manifest `ui:` triggers; `pageshow`; the synth timer stops while muted; every method survives a throwing context, engine or storage; five v² sliders, persisted, clamped, migrated; mute persistence; per-frame calls allocate nothing. |
| `tests/audio-engine.test.js` | The engine behind the facade with a fake context, clock and fetch: boot, format pick, 4 fetches, bus wiring; jitter bounds; variant shuffle; pan formula; per-id, group and global caps, stealing after acceptance; synth fallback for missing, loading, failed and unknown ids; router results; leased loops; keyed ducks; scopes and the decoded budget; real-manifest boss scopes; context recreation. |
| `tests/audio-director.test.js` | The director with a fake clock: every transition in §10.4; quantisation (next bar ≥ 0.1 s, else beat, else 1.5 s); holds and dips together (deepest wins, next deepest returns); low health (1.2 kHz, heartbeat −8 dB once, hysteresis); a steady `update()` schedules and allocates nothing; final blow values and the explode after the hold; stingers only from `direct().stinger`; P1 → P2 with different bar counts, bpm and lengths; decoded memory through two boss fights with the real manifest (peak 95.6 MiB); `?audiolog=1` and `window.__audioLog`; the facade with the real router. |
| `tests/audio-events.test.js` | The router with a synthetic manifest: §6.3 table, §7.2 moments, banked dedup and edges, 100 ms gaps, output caps, UI aliases, director states and modifiers, trace hook; reused result arrays stay correct across consecutive calls; heavy flags; combat flag, hysteresis, shared frozen parts. |
| `tests/audio-coverage.test.js` | The real manifest (AUDIO_SPEC §8): every `present` id has every file of every take; every sim event routes or is on IGNORE; every chain resolves or is ignored; every trigger is reachable (except `KNOWN_UNREACHABLE`); the chain list mirrors the router. Missing ids are counted, not failed. |
| `tests/audio-callers.test.js` | Static scan (AUDIO_SPEC §9): only `public/js/audio*.js` makes sound; `main.js` names `Audio2` once and uses it only through `snd()` / `aud()`, both wrapped in try/catch. |

Related checks: `tests/asset-version.test.js`, `tests/streamed-media-budget.test.js`,
`tests/budgets.test.js`, `tests/asset-manifest.test.js`, `tests/browser-dist.cjs` (the built
page exposes `Audio2`). No browser test plays audio.

### 14.2 Playtesting with `?audiolog=1`

1. `npm start` serves `public/` with the right MIME types (`dist/` from `npm run build` works too).
2. Open `http://localhost:<port>/?audiolog=1` and press a key or click once.
3. Every director change, modifier edge, track start (with target time and bar), loop start or
   stop, final blow and first fallback per id goes to the console as `[audio] <reason>: <from> ->
   <to>` and to `window.__audioLog` as `{t, from, to, reason}` (last 500 entries).
4. Console views: `CoopAudioEngine.log = true` (log without the query),
   `CoopAudioEngine.director.state` / `.director.debug`, `CoopAudioEngine._.voices()`,
   `._.cache()`, `._.failed()`, `._.scopes()`, `._.ducks()`, and `CoopAudioEvents.trace(true)` /
   `trace()` for trigger chains.
5. Walk menu → stage 1 → boss: expect `menu`, `stage`, `boss_intro`, `boss_p1`, `boss_p2`, `clear`,
   then `stage` for stage 2. Errors appear once each as `[audio] <kind>` warnings.

---

## 15. Asset status and how to resume generation

### 15.1 Status

- 154 of 205 ids have files; 51 are `present: false` and play their synth fallback, or nothing.
- Missing: all 12 ambience beds; 16 of 66 boss SFX (step, 3 transform ticks, fire lane, and all 11
  bar boss sounds); 15 of 18 enemy SFX; 6 player SFX (revive, KO, respawn, down tick, ability ready,
  revive tick); 2 world SFX. The shared boss SFX (hits, telegraphs, projectiles, the four family
  shots, enrage, mark, summon) and the signature and special impacts of all 12 bosses are in.
- 21 missing ids are silent until generated (`fallback: null`): the 12 beds, `sfx_fire_lane_loop`,
  `sfx_revive_tick`, `sfx_enemy_spawn`, `sfx_boss_step`, the 3 transform ticks,
  `sfx_bar_jukebox_glitch`, `sfx_bar_marlin_sonar`. The boss telegraphs now have synth fallbacks
  (windups, sweep and extra warn → `warn`; rush and summon → `special`; down tick → `menu`; ability
  ready → `stage`).
- From the shared generic pack (`audio-overhaul/shared-pack`, generated by the orchestrator,
  `status: existing`): `sfx_heartbeat_loop` (6.05 s, about 70 bpm, click-free loop, −8 dB) and
  `sfx_boss_intro_impact` (2.6 s, layered on `ev:bossin`). The pack's riser and phase hit are not
  used (§19).
- Partial takes: `sfx_enemy_hurt` 1/4; `sfx_boss_intro_sting`, `sfx_boss_phase_riser`,
  `sfx_boss_explode` 1/2.
- All 32 music loops and 4 stingers are delivered at −16 LUFS (−15.9 for two), true peak −2.0 to
  −5.8 dBTP; the stage 3 `.m4a` was re-encoded under the true-peak limit. Stale loop lengths in
  the manifest were corrected (menu 31 bars / 74.41 s; uncanny p1 26 / 44.58 s; bar p1 24 /
  45.01 s). `stg_gameover` is flagged `warn` (it reads loud next to the loops). Stages 11 and 12
  use longer takes from the third turn (38 bars / 63.34 s and 39 bars / 66.86 s, up from 31 and 32);
  the first takes and a second finale take (not shipped) are recorded in `music-results.json`.
- Generation: 153 SFX/UI takes generated (206 credits; the second turn added 36 boss takes for
  55 credits, the third 17 boss takes for 33, one of them rejected as near-silent), 21 nodes queued
  in `flow-queue.json`, the rest not yet added (`prompts.json`); music 15,655 credits (the third
  turn added the two longer stage loops and the second finale take, 1,850); ledger 16,455 of the
  24,827 cap. Generation runs in the orchestrator's rotation, one game at a time; the second and
  third turns stopped at the first `429 daily_generation_limit_reached`. Next turn: the queued bar
  mug nodes, the rest of the bar group (`sfx_bar_snack_burst` needs a new prompt), the boss step,
  transform and fire lane, enemy, world, player, ambience beds last.

### 15.2 Resuming

1. Check the ledger: `node ~/games/audio-overhaul/scripts/ledger.mjs check --game <slug> --need <estimate>`.
2. Run the queued nodes in `docs/audio/flow-queue.json` on flow `3jOmPvrjWMphsQEldbTm`
   (`creative_run_flow_nodes`, batches of at most 5, `generations_count: 1`). The heartbeat node is
   gone from the queue: the shared pack replaced it.
3. Add the remaining nodes: `node tools/audio/build-sound-manifest.mjs --prompts` prints every node
   with its state, prompt and parameters; add the `pending` ones to the same flow and record their
   node ids in `flow-queue.json`.
4. Process each result right away (signed URLs expire):
   `node ~/games/audio-overhaul/scripts/process-audio.mjs --url <full_res_url> --id <node id> --kind <sfx|ambience|ui> --out public/audio/<sfx|ambience|ui> [--loop]`
   (`--loop` for the beds and the fire lane). Fix or regenerate anything that exits 1.
5. Record `generation_id` and `credits` per node in `docs/audio/generation-results.json` (no URLs)
   and log the spend with `ledger.mjs add`.
6. Rebuild: `node tools/audio/build-sound-manifest.mjs` (`present` flips per id).
7. Refresh the budget fixture last: `UPDATE_BASELINE=1 node scripts/check-budgets.mjs`.
8. Run `npm test`, `npm run build && npm run check:assets && npm run check:budgets`, then a
   playtest (§14.2). When the beds land, re-run the director memory test and check §17 item 2.

No code change is needed when files arrive: triggers already point at the ids.

---

## 16. Spec compliance (AUDIO_SPEC §1–§8)

Status: **Built**, **Partial** (works, with the gap named), **Not built**, or **N/A**. §9 is
in §18.

### §1 Goals

| Item | Status | Gap → where |
|---|---|---|
| Every meaningful action has a sound | Partial | 51 ids synth or silent, 21 of them silent (§15.1). → generation. |
| Music and mix react (explore → combat → boss → low health → end) | Partial | No `combat` music layer (§5 below). |
| Each level has its own ambience bed and music theme | Partial | 12/12 themes (stage 13 reuses 2 by design); 0/12 beds. → generation. |
| Never silent, never broken | Built | Synth fallback, `safe()`, `snd()` / `aud()`. |

### §2 Hard rules

All five **Built**: real music kept (the synth loops were placeholders and stay as the fallback);
repo rules kept and no pinned byte changed; budgets changed and documented (§13), gameplay not;
audio never authoritative (§11.5); no secrets or URLs in the manifest or results files.

### §3 Mixer and §4 Engine behaviour

**Built:** buses master, music, ambience, sfx (player/enemy/boss/world, plus `npc` for the
final-blow dip), ui; sliders for all five, persisted, mute separate (§12); music −4 dB for 250 ms
under heavy impacts (§8.2); master limiter (−6 dB, knee 0, 8:1, 3 ms, 250 ms); one context,
created and resumed on a gesture, `suspended` and `interrupted` handled (not tested on an iOS
device); decode once and cache; boot / level / boss scopes, preloaded before the intro, with an
enforced decoded budget (§9.4); per-id, per-group and global caps with priority stealing (group
defaults differ from 4, but every manifest id sets its own cap); variants without repeats, pitch
±3 % / ±6 %, gain ±1.5 dB; 2D pan by screen x ±0.6 (synth fallbacks centred); hidden tab fades
then suspends; synth or silent fallback, missing ids logged once per id with `?audiolog=1` and
errors once per kind in every build.

**N/A:** voice bus and the −6 dB voice duck (no voice lines; the manifest `duck: "voice"` path
exists); 3D `PannerNode` / HRTF (2D game).

### §5 Music director

| Item | Status | Gap → where |
|---|---|---|
| States menu, explore/stage, boss_intro, boss_p1, boss_p2, victory, defeat | Built | Plus `silent`, `clear`, `finale`. |
| `combat` state | Not built | `direct().combat` is computed but unused; no combat stems exist. Needs a design decision and assets. |
| `low_health` modifier | Built | Low-pass, heartbeat at −8 dB, hysteresis. |
| Quantise transitions to beat/bar, else 1.5 s crossfade | Built | §10.3; stinger-led starts and fades to silence are the exceptions in §18. |
| Family base + intense theme, crossfaded on phase change | Built | 5 families, 18 tracks. |
| Boss intro: −18 dB dip, intro sting, deep impact, theme on the downbeat | Built | Impact from the shared pack. No per-family intro colour (not required). |
| Phase change: riser into a hit, then crossfade | Partial | No hit at the riser's end; the pack's phase hit is not used. → a `sfx_boss_phase_hit` id on the P2 start (§19). |
| Final blow: 150–300 ms near-silence, then death SFX and a stinger | Built | 220 ms; explode after the hold; clear stinger when `mode` is `clear`. |
| Stingers: level start, checkpoint, victory, defeat, new record | Partial | Checkpoint N/A. New record plays `ui_new_best` on the UI bus: a UI sound, not a music stinger with a duck. |

### §6 File and loudness targets

| Item | Status | Gap → where |
|---|---|---|
| Music: stereo, Opus 96 + AAC 128, −16 LUFS, −1.5 dBTP | Built | Peaks ≤ −2.0 dBTP. |
| Ambience: Opus 80 + AAC 96, −24 LUFS, −3 dBTP | Not built | No beds. → generation. |
| SFX/stingers: peak-normalised | Partial | Pilot SFX −2 to −3 dBTP after Opus (accepted in SOUND_QA); `stg_gameover` flagged loud. |
| Leading silence < 5 ms | Partial | The pilot riser had 37 ms (SOUND_QA); not rechecked. → `process-audio.mjs --check`. |
| Loop seam crossfade, no click | Built | Click check passes for all loops. |
| File names and folders | Built | `public/audio/{music,ambience,sfx,ui}`. |

### §7 Manifest

| Item | Status | Note |
|---|---|---|
| One entry per id with the §7 fields | Built | Extras: `fallback`, `present`, `variantFiles`, `plannedVariants`, `pendingVariants`, `music`, `family`, `phase`, `notes`. |
| `status`: existing / new / synth | Partial | `synth` is never used; `present: false` + `fallback` carries that meaning. |

### §8 Tests

| Item | Status | Gap → where |
|---|---|---|
| Coverage test | Built | `audio-coverage.test.js`. |
| Asset QA (`process-audio.mjs --check`) | Partial | Run at processing time and recorded in `music-results.json`; no repo test re-checks the files (needs ffmpeg). |
| Director test with a fake clock | Built | `audio-director.test.js`. |
| Repo suite, type check, budget checks | Built | All audio tests in `npm test`; see §17 item 1 for the fixture. |
| Browser playtest menu → level → boss, clean console, director log | Unverified | No automated browser test plays audio. → a Playwright test that loads `?audiolog=1`, unlocks, and reads `window.__audioLog`. |

---

## 17. Known issues

1. **Budget fixture one step behind.** `tests/fixtures/asset-baseline.json` says `audioBytes`
   51,058,504; the tree holds 51,058,682 (297 files). `sound_manifest.json` was rewritten 46 s after
   the fixture. `npm run check:budgets` compares the two, so run
   `UPDATE_BASELINE=1 node scripts/check-budgets.mjs` after the last manifest build.
2. **Decoded memory is at the edge.** The director test peaks at 95.6 MiB of the 96 MiB budget
   without ambience beds. A bed is about 8 MiB and two can be active (this stage and the next).
   When the beds land: raise `E.budget`, or shed the outgoing bed like a handed-over track.
3. **No later manifest retry.** A manifest that fails twice leaves the page on synth for the
   session; `engineUp()` calls `load()` only once.
4. **`padNeedsGesture()` can reopen a released context.** It calls `ensure()`, which clears the
   `release()` hold. `main.js:1489` calls it only until the first sound hint, so the window is
   small.
5. **Unused UI ids.** `ui_boot` (`ui:boot`) and the `ui:relic` / `ui:reconnecting` triggers are
   accepted but `main.js` never sends them.
6. **`combat` is computed and unused** (§10.1).
7. **Double enrage request.** The deriver emits `derive:boss_enrage` and the director plays
   `sfx_boss_enrage` on the same edge; they fall in the same frame and merge in the 25 ms repeat
   gap. Not verified in a browser.
8. **No menu ambience id.** The pier has music only.

Fixed in round 2 (listed here because the first version of this document reported them): heavy
impact ducking, the UI whitelist, the soft decoded budget, silent telegraphs, the final-blow
order, the stage 13 bed low-pass, script load retry, the dead `setManifest` call, stale IGNORE
entries, the muted synth timer, and `releaseForHub` creating a context to close it. The engine
round also fixed loops cut two bars short by a stale `loopSeconds`, bar-grid drift, nodes never
disconnected, per-play allocations, P2 taking the stage theme's offset, preloads forcing reloads,
and a doubled heartbeat gain.

---

## 18. AUDIO_SPEC §9 shared values: aligned and deviations

AUDIO_SPEC §9 (added after the cross-game architecture review, 2026-12-14) sets shared values for
all ten games. A game may keep a deviation only with a reason written here.

### 18.1 Values

| Area | AUDIO_SPEC §9 | As built | Where | State |
|---|---|---|---|---|
| Gameplay never reads the audio clock | — | Sim and netcode never read `ctx.currentTime` | §11.5 | Aligned |
| Context in try/catch inside the first gesture; silent or synth-only on failure | — | Yes | `audio.js:88-101` | Aligned |
| Gesture listeners `pointerdown`/`keydown`/`touchend`/`click`, never removed; resume when not running | — | Yes; a `closed` context is left closed | `audio.js:109-111` | Aligned; deviation in 18.2 |
| Gamepad unlock + quiet hint | — | `padNeedsGesture()` + toast | `main.js:1489` | Aligned |
| Everything through the mixer to the limiter | — | Only the limiter reaches `destination` | `audio.js:36-47` | Aligned; deviation in 18.2 |
| Master limiter | −6 dB, knee 0, 8:1, 3 ms, 250 ms | Same | `audio.js:41` | Aligned |
| `admit()` picks victims, stops them after acceptance | — | `admit()` / `commit()` | `audio-engine.js:294-310` | Aligned |
| Global voice cap | 32, lowest-priority-oldest | 32; group caps below it | `admit()` | Aligned; deviation in 18.2 |
| Voice-steal fade | 15 ms | 15 ms | `kill()` | Aligned |
| Repeat gap | 25 ms, `minGapMs` | 25 ms default, `minGapMs` read | `play()` | Aligned |
| Keyed ducks, deepest wins, never multiply | — | Three keyed duckers | §8.2 | Aligned |
| Stinger duck | −8 dB, 50 ms, held, 500 ms | Same | `sting()` | Aligned |
| Final blow | music + ambience −30 dB, non-player sfx −12 dB, 10 / 220 / 300 ms | Same, except the boss group | `blow()` | Aligned; deviation in 18.2 |
| Pause | music −8 dB + 900 Hz, ambience −10 dB | Same | `mods()` | Aligned |
| Low health | enter < 25 %, exit > 30 %, 1.2 kHz, heartbeat −8 dB | Same | `direct()`, `mods()` | Aligned |
| Tab hidden | 50 ms fade, suspend; 150 ms fade in | Same | `audio.js:112-121` | Aligned; deviation in 18.2 |
| Back/forward cache | — | `pageshow` with `persisted` | `audio.js:121` | Aligned |
| Sliders | v², persisted, mute separate | Same, plus UI and ambience sliders | `audio.js:20-33` | Aligned; deviations in 18.2 |
| HRTF cap | — | No HRTF (2D) | — | N/A |
| iOS silent switch respected | — | `audioSession` never set | — | Aligned |
| Transitions | next bar ≥ 0.1 s ahead; next beat if the bar is > 2.5 s away; else 1.5 s equal-power | Same for every crossfade between tracks | `quant()`, `track()` | Aligned; deviation in 18.2 |
| Boss P1 → P2 | next bar, offset modulo the P2 loop, 0.4 s equal-power | Next bar, 0.4 s equal-power, same **bar** modulo P2's bars | `entry()` | Deviation (18.2) |
| Decoded loop length is the bar grid's truth | — | Whole buffer loops; grid from `duration` | `source()`, `nextLine()` | Aligned |
| Manifest names | `music`, `duck`, `spatial`, `fallback: "synth:<name>"`, `minGapMs`, camelCase | All read; `music` and `synth:` written by the builder; `duck`, `spatial`, `minGapMs` unset (engine defaults) | §5.2 | Aligned |
| Debug log | `?audiolog=1`, `window.__audioLog` `{t, from, to, reason}` | Same, capped at 500; missing ids once each | `note()` | Aligned |
| Shared generic pack | heartbeat, riser, phase hit, intro impact | Heartbeat and intro impact in; riser and phase hit not used | §15.1 | Partial (§19) |

### 18.2 Deviations and their reasons

| Deviation | Reason |
|---|---|
| A gesture does not reopen a `closed` context; only `ensure()` does | `release()` closes the context when the hub takes the page. A stray key must not reopen audio the hub closed; the page's own gesture sites call `ensure()` when it returns. |
| No limiter when `createDynamicsCompressor` is missing; master goes straight to `destination` | Only very old browsers lack it; the game still plays, unlimited, rather than going silent. |
| Global stealing may take a voice of **equal** priority (lowest priority, oldest) | Same rule as the per-id cap: among equals the newest sound is the one the player just caused. Higher-priority voices are never taken. |
| The −12 dB final-blow dip skips the `boss` group | The boss group carries the blow's own sounds (death booms, `sfx_boss_explode`). Enemy and world SFX go through the `npc` dip; player SFX stay. |
| An explode that is not decoded (still loading, or failed) plays its synth at the blow, not after the hold | The synth fallback path plays at once; only a decoded file is scheduled after the 220 ms hold. The file exists (1 of 2 takes) and is in `boss:shared`, so this applies only if it has not decoded by the blow. |
| Ambience gain is 0.8 × v² (a fixed −1.9 dB trim) | Keeps the beds under music and SFX at equal slider positions. |
| Slider and mute changes use `setTargetAtTime` (time constant r/3) rather than linear ramps | Repeated slider steps cancel cleanly with no zipper; the 50 / 150 ms tab fades reach about 95 % in their time. |
| P2 enters on the same bar index (modulo P2's bar count), not the raw seconds offset | For the shipped pairs (equal bpm and bars) the two are the same. If a take differs in bars, bpm or length, a raw offset would land between P2's bars or in another phrase. Without a bpm it uses the raw offset modulo P2's length, as §9 says. |
| A theme after a stinger starts at the stinger's end from bar 1, not on the old track's grid | The stinger replaces the crossfade: the old track fades under it, so there is no overlap to quantise. |
| Fades to silence (clear, defeat, silent) are linear and not quantised | No incoming track has a grid; the clear fade waits for the final blow's 220 ms hold instead. |
| Shared pack riser and phase hit not used | The game already has its own riser (`sfx_boss_phase_riser`, 1 of 2 takes). A phase hit needs a new id and a trigger at the P2 start (§19). |

---

## 19. Cross-game architecture review findings

From the Sproto-Coop-Battle section of `~/games/audio-overhaul/ARCHITECTURE_REVIEW.md`.

All seven findings are fixed:

1. (MED) No recovery after an iOS interruption → global gesture listeners resume any state but
   `running` / `closed`; `onstatechange` logs; `pageshow` handled (§11.1, §11.2).
2. (MED) Heartbeat missing → the shared-pack `sfx_heartbeat_loop` is in at −8 dB (§15.1).
3. (MED) No total voice cap → `maxVoices` 32, lowest-priority-oldest stealing (§8.4).
4. (LOW) `ctx.suspend()` without `.catch` → caught (§11.2).
5. (LOW) Off-standard values (near-silence, pause, ambience tie) → §9 values (§18).
6. (LOW) `room()` allocated arrays per play → `admit()` / `commit()`, pooled node chains, reused
   router arrays (§4.4, §8.4).
7. (Test) P1 → P2 with different bpm or loop length → director test with different bar counts,
   bpm and lengths (§14.1).

### Shared generic pack

| Pack sound | Coop id | State |
|---|---|---|
| Heartbeat loop | `sfx_heartbeat_loop` (`derive:low_health`) | In, `status: existing`, −8 dB |
| Intro impact | `sfx_boss_intro_impact` (`ev:bossin`, layered under the intro sting) | In, `status: existing` |
| Boss riser | `sfx_boss_phase_riser` (`ev:transform:boss`) | Not used: the game's own riser plays (1 of 2 takes); the pack file could become take 2 |
| Phase hit | none | Not used: would need a new id (e.g. `sfx_boss_phase_hit`) played at the P2 start |

To bring a pack file in: copy the `.ogg` / `.m4a` pair into `public/audio/sfx/`, add or change the
row in `tools/audio/sound-defs.mjs` with `status: 'existing'` and the pack's `source` record,
re-run the builder, then `UPDATE_BASELINE=1 node scripts/check-budgets.mjs` and `npm test`.

### Patterns from other games

The review lists Coop's rebuild of a context closed for the hub as a pattern for the other games.
Coop has taken the hub's `pageshow` handling, peoples-bitcoin's `interrupted` handling and
sproto-duel's `admit()`. Not taken: Open-World's `deviceMemory ≤ 4` fallback that streams music
instead of decoding it, relevant if the decoded budget gets tight (§17 item 2). The review also
lists Coop among engines a later shared core (`window.SprotoAudio`) could replace; that is not
planned.
