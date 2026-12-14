# Sound architecture — Sproto Coop Battle

Step B of the audio overhaul. Inputs: [SOUND_QA.md](SOUND_QA.md) (audit), `~/games/audio-overhaul/AUDIO_SPEC.md`
§3–§5, [prompts.music.json](prompts.music.json) (music families and takes). The concrete sound ids and
triggers live in `public/audio/sound_manifest.json` and [SOUND_MAP.md](SOUND_MAP.md) (sound-map owner).

## 1. Current state (short)

`public/js/audio.js` (`window.Audio2`) synthesises 35 SFX keyed by sim event name and three music loops
(menu / stage / boss). One context, one master gain at 0.22, no buses, no limiter, no files, no variation,
instant track switches, no boss phases, no stingers. Events arrive from `sim.events` (host/local) and
`m.ev` (relay guest); **banked hub play receives no events**. Details and line numbers: SOUND_QA §1–§4.

## 2. Problems to solve

1. Placeholder synth SFX with no variation, no per-class/weapon/enemy/boss identity.
2. Banked play is silent; many moments have no event; several events are overloaded.
3. No mix structure (buses, limiter, ducking, sliders), no panning, no voice management.
4. No music direction: no per-stage or per-boss themes, no intro, no phase change, no stingers, no
   low-health or pause treatment, silence on victory / defeat / finale.
5. Robustness: closed context after `releaseForHub`, timer running while muted, no `visibilitychange`.
6. Delivery: `.ogg`/`.m4a` MIME types missing in `server/server.js`; `audio/` URLs not release-versioned;
   audio bytes would blow the 10 MiB base budget (18 KB headroom).

## 3. Hard constraints

- Pinned files (`combat.js`, `sim.js`, `ai.js`, `net-protocol.js`, `manifest.js`) are not touched.
  Everything hooks around them (event strings, snapshots, the free render modules).
- Audio is never authoritative: no sim or net code waits on or branches on audio; every audio call is
  wrapped so an exception can never reach gameplay (`try/catch` at the facade boundary).
- The startup bundle keeps **19** app sources (`tests/asset-manifest.test.js:65`): no new `<script>` tag.
- Title and first-stage loading never wait on audio; audio streams in afterwards.
- The existing synth stays as the fallback layer: any id with no decoded buffer (not loaded yet, failed,
  or no file) plays the legacy `SFX[...]` recipe for its event, or nothing.

## 4. Target architecture

### 4.1 Files and loading (decision)

| File | Role | Loaded |
|---|---|---|
| `public/js/audio.js` (existing, grows ≤ ~4 KB) | **Facade** `window.Audio2` + synth fallback. Owns the AudioContext, the bus graph, mute/volumes, `visibilitychange`, and lazily injects the two scripts below. Forwards calls to the engine/router once present; before that, plays synth | startup bundle (unchanged tag count) |
| `public/js/audio-engine.js` (new) | `window.CoopAudioEngine`: manifest, buffer cache, scopes, voices, variation, spatial, ducking, music director | lazily, by the facade on the first `ensure()` after boot, via `AssetLoader.resolve('js/audio-engine.js')` (release-versioned) |
| `public/js/audio-events.js` (new) | `window.CoopAudioEvents`: event router (sim event → sound ids with snapshot disambiguation) + snapshot deriver + director state from the view | lazily, same as above |
| `public/audio/sound_manifest.json` | AUDIO_SPEC §7 manifest (+ music tempo metadata) | fetched by the engine after it loads |
| `public/audio/{music,ambience,sfx,ui}/*.{ogg,m4a}` | assets | fetched per scope |

**Recommendation: lazy scripts, not "everything inside audio.js".** Putting the engine in `audio.js`
would add its source to `basePublicBytes` *and* its minified copy to `app.bundle.js`, i.e. count it
twice in the 18 KB base headroom and also grow `titleBytes` / `firstStageBytes` (75 KB headroom). A lazy
script counts once (source in `public/js/`), is outside the title and first-stage sets (it is not in
`runtimeBudget`'s deferred list), and is only fetched after the user's first gesture. The facade injects it
itself (a 10-line `loadScript` using `AssetLoader.resolve`), so `main.js`'s `loadGameScript` is not needed.

### 4.2 Asset delivery

- Format: `.ogg` (Opus) when `new Audio().canPlayType('audio/ogg; codecs=opus')` is non-empty, else
  `.m4a` (AAC). Decided once per session; the manifest lists both files.
- `fetch(AssetLoader.resolve('audio/...'))` → `arrayBuffer` → `ctx.decodeAudioData`; at most 4 concurrent
  fetches; one retry after 400 ms; a failed id is marked and falls back to synth for the session.
- `AssetLoader.resolve` versions `audio/` too: regex `^(?:assets|js|vendor|audio)\//`.
- `server/server.js` TYPES gains `'.ogg': 'audio/ogg'`, `'.m4a': 'audio/mp4'` (`.json` already exists).
  Audio stays out of `GZIP_TYPES`. No Range support is needed because nothing uses `<audio>` streaming.
- `scripts/build.mjs` already copies all of `public/` into `dist/`; no change.

### 4.3 Loading scopes (AUDIO_SPEC §4)

| Scope | Contents | When | Unload |
|---|---|---|---|
| `boot` | manifest, all `ui_*`, core player + enemy + pickup SFX, stingers | engine load (after first gesture) | never |
| `menu` | `mus_menu_pier` | on entering any menu screen | when a run starts (keep if memory allows) |
| `level:<si>` | that stage's music theme, ambience bed, stage-specific SFX | `stage` event / run start for stage `si`; preloading `level:<si+1>` starts when the boss of `si` enters | on the next stage's `stage`, or run end |
| `boss:<si>` | that boss's family + take: `p1`, `p2`, family SFX (stomp, charge, sweep, signature, special, explode), `sfx_boss_*` intro/riser | requested together with `level:<si>` (waves give 60–120 s to stream it) | with its level |
| `finale` | `mus_finale`, `stg_victory` | stage 13 `bossin` | run end |

Decoded PCM is large (a 46 s stereo 48 kHz loop ≈ 17.7 MB as float32). The engine keeps a **decoded music
budget of 96 MB** with LRU eviction of music not in the active scopes (SFX are tiny). Typical level working
set: stage theme + p1 + p2 + ambience ≈ 70 MB. If mobile memory turns out to be a problem, the fallback is
to stream only the menu and stage themes through `MediaElementAudioSourceNode` (non-critical crossfades).

### 4.4 Mixer (AUDIO_SPEC §3)

```
destination ← limiter (DynamicsCompressor: threshold −6 dB, knee 0, ratio 8, attack 3 ms, release 120 ms)
            ← master gain (slider × mute)
                ├─ music     (slider) ← duck gain ← lowpass (low health / pause / bar 'wrong') ← highshelf (enrage) ← track gains A/B
                ├─ ambience  (fixed 0.8 × master; follows the music slider at 60 %)
                ├─ sfx       (slider) ← groups: player, enemy, boss, world
                └─ ui        (follows sfx slider; never ducked)
```

- Sliders: master, music, sfx (0–1, default 1, 0.8, 1), persisted in `localStorage` key
  `sproto-coop-audio-v1` = `{"master":1,"music":0.8,"sfx":1}` next to the existing
  `sproto-coop-muted-v1` (kept, still toggled by M and the SOUND row).
- Base trims so synth fallback and files sit together: synth `master` contribution stays ≈ 0.22 of full scale.
- Ducking: music duck gain −4 dB for 250 ms (30 ms attack, 300 ms release) on heavy impacts
  (boss slams/specials, boss charge wall hit, bomber bombs, power-up use, player down); −18 dB for the boss
  intro; −24 dB "near-silence" for the final blow; −8 dB + 800 Hz low-pass while paused.

### 4.5 Voices and variation

| Group | Bus cap | Default per-id cap | Priority |
|---|---|---|---|
| boss | 6 | 2 | 90 |
| player | 12 | 4 | 70 |
| enemy | 12 | 3 (`hit` 4) | 50 |
| world | 8 | 3 | 40 |
| ui | 4 | 2 (repeat ticks 1) | 20 |

- When full: steal the oldest voice of the same id, else the oldest lower-priority voice in the bus; if
  none, drop. A same-id retrigger within 30 ms is merged (protects against 6 swing events in one frame).
- `variants > 1` round-robin without an immediate repeat; every play gets pitch jitter (default ±3 %,
  impacts and footsteps ±6 %) via `playbackRate` and gain jitter ±1.5 dB. Manifest fields win.
- Spatial (2D): `StereoPannerNode`, `pan = clamp((x − camX) / 640 × 2 − 1, −1, 1) × 0.6`. `x` comes from
  the event's `:x` suffix or from the snapshot entity that the deriver used; UI and music are centred.
- Synth fallback voices count against the same caps.

### 4.6 Event pipeline (one pipeline, three sources)

Trigger namespace shared with the manifest:

| Prefix | Meaning | Example |
|---|---|---|
| `ev:<simEvent>` | a raw sim event string, after disambiguation | `ev:bosshit`, `ev:hit` |
| `derive:<name>` | a client-derived moment from snapshot diffs | `derive:parry`, `derive:land`, `derive:boss_charge` |
| `ui:<name>` | a menu / HUD interaction | `ui:move`, `ui:confirm`, `ui:back`, `ui:error` |
| `music:<state>` | a director state | `music:boss_p2` |

Flow per rendered frame / step:

1. **Sim events** (host/local `sim.events` in `hostStep`; relay guest `m.ev`) →
   `Audio2.event(name, snap)` → router: split `name:x`, look at the snapshot to disambiguate overloads,
   return `[{id, x}]` → engine plays (or synth fallback by the raw name).
2. **Snapshot deriver** `Audio2.snapshot(snap, {events})` once per drawn frame with the view snapshot
   (`drawGame`, all modes). It diffs against the previous snapshot it saw (model: `story.js:400-454`
   `stampOf`/`edgesOf`) and emits `derive:*` triggers in every mode. When `events === false` (banked play),
   it also synthesises the `ev:*` equivalents from diffs (enemy hp drop → `ev:hit`, boss `fl` rising →
   `ev:bosshit`, new `boss` projectile ids → `ev:bossfire`, player `st` → `jump`/`dash`, mode edges →
   `ev:stage/clear/victory`, banner edges → `ev:wave/go/bossin`, etc.). With `events === true` those
   `ev:*` synths are skipped (**dedup**). The banked flag comes from `app.authority` being the hub.
3. **UI** `Audio2.ui(name)` from menus.
4. **Director** `Audio2.scene(view)` once per frame with `{screen, mode, paused, snap, mine, cut}` →
   router computes the director state → engine transitions.

Disambiguation rules (router):

| Raw | Rule | Result |
|---|---|---|
| `bossdown` | `snap.mode === 'gameover'` or no live boss | game over sting (director → defeat) |
| `bossdown` | otherwise | final blow → boss death sequence |
| `transform` | `snap.boss && snap.boss.st === 'transform' && snap.boss.t < 10` | boss phase riser |
| `transform` | otherwise | player power-up use |
| `shield` | a mine/any player's `pa` rose this frame | parry |
| `shield` | player in `ufo` state | UFO shield hit |
| `shield` | otherwise | block / guard clank |
| `ko` | a player's `st` became `dead` | player death |
| `ko` | otherwise | Shadow body thud |
| `jump` | player `st === 'dash'` | dash |
| `heal` / `coin` / `ufo` | item kind / `snap.god` edge | snack vs Mend; gem vs power saved; pickup vs god mode |
| `throw` | has `:x` | enemy shot release; else player throw |
| `charge` | next `boss.st` = `charge` / `sweep` / `signature` / `special` | boss telegraph (finally audible) |
| `boom` | nearest fresh fx (`bossImpact`, `bossSpecialImpact`, `nova`, `meteor`, boss `dead`) | the specific impact; else generic |
| `bossfire` | `boss.bi`, `boss.ba`, projectile `r`/`mi` | family/bar-specific shot |

### 4.7 Music director (THIS game)

States: `silent`, `menu`, `stage`, `boss_intro`, `boss_p1`, `boss_p2`, `clear`, `victory`, `defeat`,
`finale`; modifiers: `low_health`, `enrage`, `pause`, `wrong` (stage 13).

| From → to | Trigger | Treatment |
|---|---|---|
| any → `menu` | screen ≠ game (≠ loading) | crossfade 1.5 s to `mus_menu_pier` |
| `menu` → `stage` | run starts / `ev:stage` | `stg_stage_start` stinger, then stage theme from bar 1 (crossfade 1 s) + ambience bed in |
| `stage` → `stage` | next stage | crossfade 1.5 s to the new theme |
| `stage` → `boss_intro` | `ev:bossin` | music duck to −18 dB over 300 ms; `sfx_boss_intro_sting` + family impact; 2 s walk-in |
| `boss_intro` → `boss_p1` | walk-in ends (`boss.st` leaves `enter`) or 2.2 s | stop stage theme; start family `p1` (take per boss) at its downbeat; restore duck |
| `boss_p1` → `boss_p2` | boss `transform` (ph 0→1) | `sfx_boss_phase_riser` (2.5 s, music ducked −4 dB); at the riser's hit, crossfade (400 ms) to `p2` at the **same loop offset** (same BPM and bar count ⇒ bar-aligned), quantised to the next bar when tempo metadata exists |
| `boss_p*` → `clear` | final blow (`bossdown`, not game over) | 220 ms near-silence (music −24 dB, ambience −24 dB, SFX untouched), then boss explode SFX; boss music fades over 1.2 s; on `ev:clear` → `stg_stage_clear` |
| `clear` → `stage` | next `ev:stage` | as above |
| any → `victory` | `ev:victory` | `stg_victory`, then `mus_finale` (quiet, −6 dB) through the summary / finale cutscene |
| any → `defeat` | game over | stop music (600 ms fade), `stg_gameover`, ambience stays at −6 dB |
| `pause` modifier | pause/radio menu open | music −8 dB + low-pass 800 Hz; ambience −6 dB |
| `low_health` modifier | any alive seat this device owns (`mine`) with `hp/mh < 0.25` | music low-pass to 1.2 kHz over 400 ms + `sfx_heartbeat_loop` on the sfx bus; released when all such seats recover, go down (then the down-countdown cue takes over) or the run ends |
| `enrage` modifier | `boss.hp/boss.mh < 0.25` | music high-shelf +4 dB at 3 kHz and an `sfx_boss_enrage` one-shot on entry |
| `wrong` modifier | stage 13 (`si === 12`) stage music | `mus_stage_02_bar` at `playbackRate 0.97` + low-pass 2.4 kHz; bar ambience at `playbackRate 0.94` |

- Tempo metadata (bpm, beats per bar, bars, loop length) is read from the manifest; quantisation uses the
  current track's start time on the audio clock. Without metadata: plain 1.5 s crossfade.
- Two music voices (A/B) only; a third request replaces the fading one.
- Stingers play on the music bus and duck the current track −8 dB for their length.
- Boss family and take per boss come from `prompts.music.json`: `mecha` (bosses 1/7 take a, 3/12 take b),
  `blade` (2/10 a, 6/11 b), `artillery` (5 a, 8 b), `uncanny` (4 a, 9 b), `bar` (13).
- Fallback: if a file id has no buffer when its state starts, the director uses the legacy synth loop
  (`menu`/`stage`/`boss`) for that state and switches to the file when it arrives (crossfade).

### 4.8 Boss tension plan

| Beat | All bosses | Family colour |
|---|---|---|
| Intro | −18 dB dip, intro sting + impact, theme on the downbeat | mecha: hydraulic stomp; blade: blade scrape; artillery: rail charge whine; uncanny: creak + heartbeat; bar: jukebox needle drop |
| Walk / stomp | `derive:boss_step` every 9 ticks while walking (gain −6 dB) | family footstep |
| Fire wind-up | `derive:boss_fire_windup` when `st→fire` with lanes `wl` | family charge-up |
| Shot | `ev:bossfire` | family shot; bar: per `ba` (snack, mug, cocktail, cup, fish); marlin: bill laser, missile, bubbles |
| Charge rush / sweep | `derive:boss_charge` / `derive:boss_sweep` (from `boss.st`) | rush rumble / sweep whoosh; wall hit → heavy impact + duck |
| P2 signature / special | `derive:boss_signature` / `derive:boss_special` wind-up alarm; zone `boom` → signature/special impact + duck | per family |
| Summon / bombs | `derive:boss_summon` (`su` reset); fx `mark` → target lock beep; bomb `boom` | |
| Phase change | riser → hit → crossfade p1→p2; transform key ticks → servo clanks; 8 s transform drone under it | |
| Enrage | high-shelf push + one-shot alarm | |
| Death | 220 ms near-silence → explode → booms every 7 ticks thinned to every 21 ticks (max 6) → stage-clear stinger | |

### 4.9 Ambience

One stereo bed per stage (13 ids, stage 13 reuses the bar bed "wrong"), on the ambience bus at
−24 LUFS, started with the stage theme, 2 s crossfade between stages, stopped on run end. The menu
(pier) has its own harbour-night bed under `mus_menu_pier`.

### 4.10 Robustness

- `ensure()` recreates the context when `ctx.state === 'closed'` (after `releaseForHub`), rebuilds the bus
  graph and asks the engine to re-decode on demand (buffers decoded on a closed context stay usable only in
  the same context, so the cache is dropped).
- Music timer and director pause while muted; unmuting resumes from the current state without a burst.
- `visibilitychange`: hidden → `ctx.suspend()`; visible → `resume()` (only if a gesture already happened).
- Every facade method is wrapped in `try/catch`; errors are logged once per kind in dev.

## 5. Budget and delivery changes (old → new)

| Item | File | Old | New |
|---|---|---|---|
| Audio as its own streamed class | `scripts/streamed-media-budget.mjs` | `public/audio/**` counted in `basePublicBytes` | every `audio/**` file is optional streamed media of kind `audio`; report gains `audioBytes`, `audioCount` |
| Audio allowance | `MEDIA_LIMITS.audioBytes` | — | **64 MiB** (67,108,864); error `streamed audio exceeds 64 MiB` |
| Art optional cap | `streamed-media-budget.mjs:425` | `optionalBytes − nativeLibraryBytes ≤ 64 MiB` | `optionalBytes − nativeLibraryBytes − audioBytes ≤ 64 MiB` (art cap unchanged) |
| Base static | `scripts/check-budgets.mjs` `STATIC_BUDGET_BYTES`, `tests/budgets.test.js:16`, `tests/asset-manifest.test.js:20` | 10 MiB (10,485,760) | **10.25 MiB (10,747,904)** — only for the two lazy audio scripts + facade growth (projected +45–60 KB); keep if measured need < 18 KB |
| Title / first stage / critical requests | `check-budgets.mjs` | 1.5 MiB / 3 MiB / 30 | unchanged (audio is outside both sets) |
| Fixture | `tests/fixtures/asset-baseline.json` | — | regenerate: `UPDATE_BASELINE=1 node scripts/check-budgets.mjs` |
| Optional identity tests | `tests/budgets.test.js:18-20`, `tests/asset-manifest.test.js:21` | art cap / `publicBytes === base + optional` | identities still hold (audio is inside `optionalMediaBytes`); art-cap assertion subtracts `audioBytes`; add `audioBytes ≤ 64 MiB` |
| Syntax list | `check-budgets.mjs` `SYNTAX` | — | add `public/js/audio-engine.js`, `public/js/audio-events.js`, new tests |
| Versioned URLs | `public/js/asset-loader.js:215`, `tests/asset-version.test.js` | `assets|js|vendor` | `assets|js|vendor|audio` + an assertion for `audio/sfx/x.ogg` |
| MIME | `server/server.js` TYPES | no audio types | `.ogg audio/ogg`, `.m4a audio/mp4` |
| Docs | `docs/streamed-media-budgets.md` | — | add the audio class and its limit |

Projected audio payload: ~45 MB of music (both formats) + ~3–4 MB of SFX/ambience/UI ≈ 50 MB on disk;
a player downloads one format only, per scope (a stage ≈ 1.5–2.5 MB of Opus).

## 6. Prioritised code changes and work split

Four areas; **each owns its files exclusively**. Interfaces between them are fixed here.

### Interfaces (contract)

```js
// audio.js facade (Area 1) — the only API main.js calls
Audio2.play(name)                 // legacy: raw sim event / legacy key (kept for tests + compatibility)
Audio2.event(name, snap)          // sim event string (may carry :x) + the latest snapshot
Audio2.snapshot(snap, {events})   // once per drawn frame; events=false in banked play
Audio2.ui(name)                   // 'move' | 'confirm' | 'back' | 'error' | 'open' | 'close' | 'join' | 'leave' | 'toggle' | 'page' | 'tick' | 'connect' | 'disconnect' | 'reward' | 'unlock' | 'story'
Audio2.scene(view)                // {screen, mode, paused, snap, mine:[seat], cut, finale}
Audio2.volume(bus, v?)            // 'master' | 'music' | 'sfx' -> get/set 0..1 (persisted)
Audio2.ensure(), toggle(), isMuted(), padNeedsGesture(), music(name, stage)  // unchanged
// audio-events.js (Area 2) — pure, no WebAudio
CoopAudioEvents.route(name, snap, prevSnap) -> [{id, x}]
CoopAudioEvents.derive(prevSnap, snap, {events}) -> [{id, x}]
CoopAudioEvents.ui(name) -> [{id}]
CoopAudioEvents.direct(view, prevState) -> {state, stage, family, take, phase, mods:{lowHealth, enrage, pause, wrong}}
// audio-engine.js (Area 1)
CoopAudioEngine.init(ctx, buses), .load(manifestUrl), .preload(scope), .unload(scope),
  .play(id, {x, camX}), .startLoop(key, id), .stopLoop(key), .duck(db, ms), .director.update(state, now)
```

### Area 1 — engine, mixer, director (owner: worker 1)

Files: `public/js/audio.js`, `public/js/audio-engine.js` (new), `tests/audio.test.js` (keep green; extend),
`tests/audio-engine.test.js` (new: voices, variation, fallback, scopes with a fake context),
`tests/audio-director.test.js` (new: AUDIO_SPEC §8 director test with a fake clock:
explore → boss_intro → boss_p1 → boss_p2 → victory; low_health; pause; game over).
1. Bus graph + limiter + sliders + mute persistence; `ensure()` recreation after close; `visibilitychange`; music timer stops while muted. (P0)
2. Lazy injection of `audio-engine.js` / `audio-events.js` via `AssetLoader.resolve`; manifest fetch; format pick. (P0)
3. Buffer cache, scopes, voice caps/priority/steal, variants + jitter, pan. (P0)
4. Director state machine with crossfades, quantisation, stingers, ducking, modifiers, synth fallback per state. (P0)

### Area 2 — event router + snapshot deriver (owner: worker 2)

Files: `public/js/audio-events.js` (new), `tests/audio-events.test.js` (new: disambiguation table above,
deriver edges, banked dedup), `tests/audio-coverage.test.js` (new: AUDIO_SPEC §8 coverage — every manifest id
resolves to existing files; every `ev:` name emitted by sim.js (scan `ev(` calls) and every `derive:`/`ui:`/`music:`
trigger the router can return maps to a manifest id or an explicit ignore list).
1. Routing table from the manifest's `triggers` (no hard-coded ids where the manifest can say it). (P0)
2. Disambiguation of overloaded events (§4.6). (P0)
3. Deriver: banked-mode `ev:*` synthesis + `derive:*` moments (SOUND_QA §4), robust to 100 ms snapshot gaps. (P0)
4. `direct(view)`: director state from screen/mode/boss/players (family + take from the manifest music map). (P0)

### Area 3 — game integration + UI (owner: worker 3, the only one editing `main.js`)

Files: `public/js/main.js`, `public/js/pier.js` (radio rows for sliders), `public/js/party-picker.js`
(cursor/page sounds), `public/js/story.js` only if a callout blip hook is needed (else skip),
`tests/browser-menus.cjs` (only if labels change).
1. Replace `A.play(e)` in `hostStep` and `onGuestMessage` with `A.event(e, snap)`; call
   `A.snapshot(view, {events: !banked})` and `A.scene({...})` from `drawGame`; `A.scene({screen})` on menu
   screens instead of `A.music(...)` (keep `A.music` working as fallback). (P0)
2. UI: replace `A.play('menu')`/`'hurt'` with `A.ui('move'|'confirm'|'back'|'error'|...)`; add the silent UI
   moments from SOUND_QA (title confirm, join dialog, lobby leave/ready, stage start, pause close, confirm
   dialogs, online connect/leave, unlock toasts, new best, story page). (P1)
3. SETTINGS radio: `MASTER`, `MUSIC`, `SFX` rows (left/right = −/+ 10 %), next to `SOUND: ON|OFF`; keep M. (P1)
4. `releaseForHub` stays as is (Area 1 makes `ensure()` robust). (—)

### Area 4 — delivery, budgets, server, tests wiring (owner: worker 4)

Files: `scripts/streamed-media-budget.mjs`, `scripts/check-budgets.mjs`, `tests/fixtures/asset-baseline.json`,
`tests/budgets.test.js`, `tests/asset-manifest.test.js`, `tests/streamed-media-budget.test.js`,
`public/js/asset-loader.js` (resolve regex only), `tests/asset-version.test.js`, `server/server.js`,
`package.json` (`test` script: add the new tests), `docs/streamed-media-budgets.md`.
1. Audio class + 64 MiB allowance + art-cap subtraction; base cap 10.25 MiB (only if measured need). (P0)
2. MIME types; `audio/` versioning. (P0)
3. Regenerate the fixture **last**, after all audio files and scripts are in (it locks bytes and tree sha). (P0)

Order: Areas 1, 2, 4 in parallel; Area 3 after the facade signatures land (it can start against the
contract above, since the facade keeps the old API). Final step (test worker): `npm test`, build +
`check:assets` + `check:budgets`, `test:browser`, `test:e2e`, `bench:goja` unaffected (no pinned change),
and a browser playtest menu → stage 1 → boss with the director log (`?audiolog=1` prints state changes).
