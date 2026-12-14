# Sound QA audit — Sproto Coop Battle

Step A of the audio overhaul (`~/games/audio-overhaul/SESSION_BRIEF.md`). Audited 2026-12-14 on
branch `claude/audio-immersive-sound-512fd0` (base `8bbf425`). Feeds
[SOUND_ARCHITECTURE.md](SOUND_ARCHITECTURE.md) and [SOUND_MAP.md](SOUND_MAP.md).

## 1. What exists

### 1.1 Code — `public/js/audio.js` (132 lines, global `Audio2`)

- One `AudioContext`, one `master` gain at 0.22 (0 when muted) straight into `destination`. Music adds
  `mus.gain` 0.42 into master (effective ≈ 0.09). No buses, no compressor/limiter, no per-category volume.
- Mute: localStorage `sproto-coop-muted-v1`; `toggle()`; SETTINGS radio row `SOUND: ON|OFF`
  (`main.js:803-825`) and key **M** (`main.js:1138`). No volume sliders, no HUD indicator.
- SFX: 35 synth recipes keyed by sim event name (`audio.js:35-51`) built from `tone()` (oscillator +
  pitch slide + exp decay) and `noise()` (a fresh random buffer through a low-pass on every call).
  Multi-note cues (heal, coin, revive, go, bossin, clear, victory, warn) use `setTimeout`, not the audio clock.
- `play(name)` strips the `:x` suffix and allows at most 6 plays per 16 ms window (global, not per key).
- Music: three 32-step synth loops — `menu` 100 BPM, `stage` 132 BPM, `boss` 156 BPM — scheduled
  by `setInterval(pump, 40)` with a 120 ms look-ahead; stages/bosses transpose by `KEYS[stage % 6]`.
  `music(name, stage)` switches instantly (no crossfade), `''` = silence.
- `padNeedsGesture()` drives the toast "SOUND IS OFF UNTIL A KEY PRESS OR CLICK" (`main.js:1471`).
- Tests: `tests/audio.test.js` (scheduler look-ahead, no burst after a stall, mute, `charge` silent,
  `warn` audible, persisted mute, pad gesture).

### 1.2 Callers (only `main.js` touches `Audio2`)

| Path | Where | What reaches audio |
|---|---|---|
| Host / local | `main.js:434-450` `hostStep` | every `sim.events` string → `A.play(e)`; also queued in `app.pendingEv` for guests |
| Relay guest | `main.js:398-405` `onGuestMessage` | `m.ev` (batched every 2 ticks, ≤64 strings of 1–24 chars, `server.js:355-360`) → `A.play(e)` |
| **Banked hub** | `net-hub.js:297-403`, `main.js:1229-1233` | **nothing** — the snapshot envelope (`net-protocol.js:495-507`) has no events; only music plays |
| UI | `main.js` (≈35 call sites) | `menu` (navigation), `join` (seat claim), `hurt` reused as error buzz (`:930`, `:1199`) |
| Music | `main.js:1483` (every non-game screen: `menu`, `''` while loading); `main.js:1246` (`stage`/`boss`/`''` when over) | |
| Unlock | `A.ensure()` at `main.js:191, 228, 618, 648, 1046` (+ implicitly via `play`) | |

### 1.3 Audio files

None are shipped on `main`. The pilot files copied into `public/audio/` for this branch, checked with
`process-audio.mjs --check`:

| id | kind | dur s | LUFS | true peak dBTP | lead sil. s | seam dB | ok | problems | .ogg B | .m4a B |
|---|---|---|---|---|---|---|---|---|---|---|
| mus_boss_mecha_p1 | music loop | 46.51 | −16.0 | −3.4 | 0 | 4.42 | ✅ | — | 553,210 | 768,195 |
| mus_boss_mecha_p2 | music loop | 46.51 | −16.0 | −4.6 | 0 | 3.05 | ✅ | — | 558,274 | 762,497 |
| sfx_boss_explode | sfx | 2.54 | −17.6 | −1.8 | 0 | | ✅ | — | 23,906 | 41,803 |
| sfx_boss_intro_sting | sfx | 2.44 | −14.8 | −2.5 | 0 | | ✅ | — | 26,185 | 39,957 |
| sfx_boss_laser_charge | sfx | 1.76 | −21.0 | −2.6 | 0 | | ✅ | — | 14,180 | 22,644 |
| sfx_boss_mecha_stomp | sfx | 0.72 | −21.2 | −1.9 | 0 | | ✅ | — | 5,871 | 10,101 |
| sfx_boss_phase_riser | sfx | 2.49 | −18.9 | −2.7 | **0.037** | | ❌ | leading silence 0.037 s | 28,107 | 40,859 |
| sfx_coin_pickup | sfx | 0.36 | (−70)¹ | −2.3 | 0 | | ✅ | — | 3,171 | 5,650 |
| sfx_enemy_hurt | sfx | 0.45 | −14.6 | −2.6 | 0 | | ✅ | — | 4,374 | 6,636 |
| sfx_player_punch_hit | sfx | 0.59 | −22.8 | −2.7 | 0 | | ✅ | — | 4,134 | 8,541 |
| sfx_player_swing | sfx | 0.31 | (−70)¹ | −2.6 | 0 | | ✅ | — | 2,799 | 5,025 |
| ui_confirm | ui | 0.20 | (−70)¹ | −4.4 | 0 | | ✅ | — | 2,841 | 3,554 |

¹ EBU R128 needs a 400 ms window; clips shorter than that read −70 LUFS. They are peak-normalised, which is the SFX target.
The riser's 37 ms lead-in is a deliberate swell, but trim it to < 5 ms (or start playback with a 37 ms offset)
so the phase-change hit stays on time. The pilot sfx peak around −2 to −3 dBTP after Opus encoding, a little under the −1 dBFS
target; acceptable, the mixer limiter sets the final level. All other values are within AUDIO_SPEC §6.

## 2. Problems (broken / weak)

| # | Problem | Evidence | Severity |
|---|---|---|---|
| 1 | Every SFX is a synth placeholder: one recipe per event, no variation (pitch/gain/round-robin), no per-weapon, per-class, per-enemy or per-boss sound | `audio.js:35-51` | high |
| 2 | **Banked (hub) play is silent** apart from music: no event channel in snapshots | `net-hub.js:379-403`, `net-protocol.js:495-507` | high |
| 3 | No buses, no limiter, master at 0.22: 6 voices + music can clip; no music/SFX/UI balance or sliders | `audio.js:15`, `:102` | high |
| 4 | Music director is a name switch: no crossfade, no stingers, no boss intro, **no phase-2 change**, no enrage, no low-health, silence on victory / game over / finale, music keeps playing in pause | `main.js:1246`, `:1483` | high |
| 5 | Overloaded events: `bossdown` = boss kill **and** game over; `transform` = boss phase 2 **and** power-up use; `shield` ×8 meanings (parry, block, guard, deflect, UFO, god mode); `boom` ×12 sources; `ko` = player death and Shadow thud; `charge` ×3 (silent) | `sim.js` lines in §3 | medium |
| 6 | Boss telegraphs are silent (`charge` has no entry by design; tests assert it) — rush, sweep and phase-2 signature/special wind-ups give no audio cue | `tests/audio.test.js:78` | medium |
| 7 | Many moments have no event at all (landing, melee contact, parry vs block, guard break, enemy knockdown/get-up, summon, ability ready, down countdown, fire lanes, boss fire wind-up, footsteps) | §4 | medium |
| 8 | Throttle is a global 6-per-16 ms budget; long tails (`bossdown` 1.2 s, `boom` 0.4 s) stack across frames; `noise()` allocates a buffer per call | `audio.js:27-58` | medium |
| 9 | No `visibilitychange` handling: context keeps running in background tabs; guest snapshot SFX keep firing | `audio.js` | medium |
| 10 | `releaseForHub` closes the context (`main.js:484-488`) and `ensure()` would then return a closed context | `audio.js:14-18` | medium |
| 11 | The music `setInterval` keeps running while muted | `audio.js:115-121` | low |
| 12 | `server/server.js` TYPES has no `.ogg` / `.m4a` (served as `application/octet-stream` with `nosniff`); no HTTP Range/206 (media elements unreliable; `fetch` + `decodeAudioData` is fine) | `server.js:25-38`, `:182-190` | medium |
| 13 | `AssetLoader.resolve` only adds `?v=<release>` to `assets/`, `js/`, `vendor/`: `audio/` URLs would not be cache-busted on release | `asset-loader.js:210-219` | medium |
| 14 | Positional info (`hit:x`, `warn:x`, `throw:x`) is discarded: no panning | `audio.js:57` | low |
| 15 | Pilot asset: `sfx_boss_phase_riser` leading silence 37 ms | §1.3 | low |

## 3. Every sim event (all emitted by `ev()` at `sim.js:347`: `name` or `name:<round(x)>`)

ai.js, combat.js and fighter-projectiles.js emit nothing. Only `hit`, `warn` and the enemy `throw` carry `:x` (world x).

| Event | Sources (sim.js line) | Current synth |
|---|---|---|
| `stage` | stage start 344 | stage |
| `wave` | screen lock 1636 | wave |
| `go` | wave cleared, "GO! >>>" 1644 | go |
| `clear` | stage clear (after boss death) 1613 | clear |
| `victory` | final stage cleared 1673 | victory |
| `jump` | jump 526; **dash** 686 | jump |
| `swing` | dash attack 464; air slam start 499; air kick 500; combo/launcher windup 682; grab 707 | swing |
| `hit` / `hit:x` | crate hit by shot 653 / melee 777; knee 727; **any damage to a Shadow** 1018 (`:x`) | hit |
| `special` | spin attack 664 | special |
| `throw` / `throw:x` | player throws grabbed enemy 737; **Shadow ranged shot released** 1060 (`:x`, twins ×2) | throw |
| `shield` | god mode off 358; block raised 516; shot blocked by elite guard 644; melee blocked by elite 758; swing deflects a projectile 785; **parry** 809; chip block 814; UFO shield absorbs 820 | shield |
| `boom` | slam lands 494; missile swatted 786; meteor strike 920; UFO eject 967; P2 zone detonation 1231; boss death chain (every 7 ticks ×150) 1310; rear sweep 1413; charge hits wall 1418; bomber bomb 1483; boss missile hits player 1579 / expires 1584; UFO ball 1602 | boom |
| `bowfire` / `orbcast` / `magicbolt` | class shot release 617 (arrow / Power Shot; Arcane Orb; mage & healer bolt) | same names |
| `heal` | Mend 579; snack 868 | heal |
| `coin` | gem 869; power-up saved 872 | coin |
| `crate` | crate breaks 930 | crate |
| `ufo` | god mode on 358; UFO pickup 877 | ufo |
| `laser` / `ball` | UFO laser 957 / beach ball 961 | laser / ball |
| `transform` | **saved power used** 893; **boss phase 2** 1281 | transform |
| `hurt` | player takes an unblocked hit 826 | hurt |
| `down` | downed while blocking 815; downed 830 | down |
| `revive` | ally revived 411 | revive |
| `ko` | **player dies** 840; Shadow body lands 1092 | ko |
| `respawn` | spare life used 864 | respawn |
| `eswing` | Shadow melee wind-up 1152 | eswing |
| `warn:x` | Shadow ranged aim starts 1046 | warn |
| `charge` | P2 signature/special start 1209; rear sweep warning 1355; charge-rush wind-up 1363 | **silent** |
| `bossin` | boss spawns 1263 | bossin |
| `bosshit` | any damage to boss 1270 | bosshit |
| `bossfire` | bar boss throw 1428; marlin 1454; bomber lob 1477; gunner/summoner/charger shot 1510 | bossfire |
| `bossdown` | **game over** 854; **boss killed** 1284 | bossdown |

UI-only keys (main.js): `menu`, `join`, `hurt` as error buzz.

## 4. Moments with no event (derive from snapshot diffs)

Snapshot fields (`sim.js:1738-1752`): players `st t cb kn inv dt rv ut us pw k rvn pa hp mh l ac ab c`;
enemies `st t d el ax ay sh hp`; boss `bi st t ph hp mh fl su wl az row mi ba bo ar`; `projs` (ids),
`items`, `fx` (id, `k`, `t`, `sm`, `bi`, `ph`), `hz`, `sk`, `banner`, `mode`, `lock`, `camX`, `si`, `god`.
Snapshot rate: relay guests every 2 ticks, banked ~100 ms (16–200 ms): compare against previous values, never test equality on 1-tick edges.

| Moment | Detect |
|---|---|
| Parry (vs block) | player `pa` increases |
| Landing (jump, air kick, slam, respawn drop) | player `st` → `land` |
| Melee contact | `st==='attack'` and `t` crosses weapon startup (or `RenderFx.pose().swoosh`) |
| Footsteps | walking `st`, `floor(t/5)%4===0` (every 20 ticks, walk cycle 5 ticks/frame) |
| Guard break | enemy `el` 2→1 / fx text "GUARD BREAK!" |
| Enemy knockdown / get-up / death | enemy `st` `knock`→`lying`, `lying`→`walk`; enemy removed while `d` |
| Enemy spawn / boss summon | new enemy id; `boss.su` resets (0–26) |
| Boss charge / sweep / signature / special | `boss.st` enters `charge` / `sweep` / `signature` / `special` (the silent `charge` event) |
| Boss fire wind-up | `boss.st==='fire'`, `wl` set, `t<30` |
| Boss walk stomp | boss walking, every 9 ticks |
| Boss phase change vs power-up | `transform` with `boss.st==='transform'` and `ph` 0→1, else power-up |
| Boss kill vs game over | `bossdown` with `mode==='gameover'` → game over |
| Boss enrage | `boss.hp/boss.mh < 0.25` (no flag) |
| Transform key ticks | `boss.t` crosses `[28,96,174,258,342,442]` (generic) / Sprotel 18 keys |
| Bomber marks / meteors incoming | fx `mark` / `meteor` (`sm` = ticks to impact) |
| Fire lanes burning | `hz` non-empty; burn tick at `t%36===18` |
| Ability ready | `ac` reaches 0 |
| Low HP | `hp/mh < 0.25` for this device's seats (`mine`) |
| Down countdown / revive progress | `dt` (red under 180), `rv` rising to 70 |
| UFO timer / shield | `ut`, `us` |
| Seat join / leave | player `c` changes |
| Screen shake impact | `sk` rising edge |

## 5. Stages (13) and story

Flow per stage: `stage` banner → 4 waves (`wave` lock, `go` clear; UFO after wave 3) → `bossin` → boss →
`bossdown` → 150 ticks of booms → `clear` (220 ticks) → next stage; after stage 13 `victory` and, if eligible, the finale cutscene.

| # | Stage | Setting | Boss (P1 → P2) | Archetype |
|---|---|---|---|---|
| 1 | Tidebreak Marina | warm sunset marina, water "too still" | Abyssal Salvager → Magnetic Crusher | gunner |
| 2 | Last Light Bar | neon nightclub, stools, jukebox | Wrist Axe Walker → Twin Axe Press | charger |
| 3 | Mudline Trenches | brick sewer arches, green water | Trench Excavator → Canister Gantry | summoner |
| 4 | Sproto Ranch | stuck orange sunset, Halloween harvest farm | Cursed Lantern → Haunted Harvest | bomber |
| 5 | Neon Tomorrow | neon cyber city, billboards | Ceramic Railwalker → Aegis Foundry | gunner |
| 6 | Circuit Gate | night circuit yard, gantries, train | Relay Breaker → Twinblade Ram | charger |
| 7 | Moonkeep Castle | night castle, torches, gate | Gatebreaker → High Citadel | summoner |
| 8 | Crown Relay Chamber | casino throne hall, reels, gears | Relay Bomb Loader → Jewel-Joust Rig | bomber |
| 9 | The Hatchery | organic pods, glowing eggs, press lab | Incubator Grabber → Brood Capture Rig | gunner |
| 10 | Verse Gate | space, crystal arches, planets | Scythe Duelist → Portal Interceptor | charger |
| 11 | Rooftop Breakaway | violet megacity rooftops, sky rail | Rooftop Stalker → Raptor Siege Rig | summoner |
| 12 | Codebreak Ascent | vertical shaft of green light, girders | Warrant Mecha → Summit Lockdown | bomber |
| 13 | **Last Call Bar** | the Last Light Bar again, "a little wrong" | **Sprotel Bitcoin** (jukebox) → **Blue Marlin Mecha** | bar script |

Story: briefing before stage 1, callouts on stage/wave/boss/phase/clear (`story.js:95-217`), game-over
lines, finale cutscene after a full victory (`story.js:252-287`). Cutscene plates CS-01..22 are not wired yet.
Menus: `pier.js` (night marina pier: title, crew board lobby, chart stage select, radio/pause).

## 6. Bosses (13, all ground walkers, two phases)

Shared rules: HP ≤ 50 % → `transform` (480-tick / 8 s transformation, UFO + power drop) → phase 2;
< 25 % HP = enrage (faster, no flag); attacks: fire (lane / spread / homing missile, 30-tick wind-up with
floor lane warnings), charge rush (24/36-tick wind-up, burning lanes for chargers), rear sweep (36-tick
warning), P2 signature + special (12 named attacks, zones `az`, `boom` per zone); summoners call adds,
bombers lob bombs at marked players. Boss identity on the client: `snap.boss.bi` (= stage index).

| # | Key | P1 concept | P2 concept | P2 signature → special | Suggested family |
|---|---|---|---|---|---|
| 1 | 01-marina-bront | deep-sea pressure diver, anchor | electromagnet rams | Magnet Crush → Abyssal Collapse | heavy siege (mecha) |
| 2 | 02-last-light-vela | wrist-axe walker | twin-axe press | Twin Axe Chops → Emerald Guillotine | blade |
| 3 | 03-mudline-crapto | trench excavator | sludge canister gantry | Sludge Canister Drop → Sludge Blackout | heavy siege |
| 4 | 04-ranch-zephyr | cursed lantern mech | haunted harvest (pumpkin jaw) | Pumpkin Rack Drop → Pumpkin Cataclysm | uncanny |
| 5 | 05-neon-sproto102 | ceramic rail cannon | twin rail cannons | Alternating Cannons → Railstorm | artillery |
| 6 | 06-circuit-rune | relay knight, sword | twinblade ram | Twinblade Cut → Twinblade Quake | blade |
| 7 | 07-moonkeep-bigswole | gate-shield + maul | citadel fortress | Twin Maul Slam → Citadel Breaker | heavy siege |
| 8 | 08-crown-alpha777 | relay bomb loader | jousting lance rig | Jousting Thrust → Crownfall Barrage | artillery |
| 9 | 09-hatchery-highsproto | incubator claw | brood capture pincers | Twin Capture → Brood Clamp | uncanny |
| 10 | 10-verse-sprotosales | scythe duelist | twin scythes + portal arch | Twin Scythe Crosscut → Crescent Tempest | blade |
| 11 | 11-rooftop-sproto1668 | raptor stalker, winch chain | raptor siege, chain claw | Heavy Grapple Lunge → Chainfall | blade |
| 12 | 12-codebreak-sproto3106 | caped warrant mecha | tower boxer, cooling towers | Hammer-Fist Strike → Lockdown Shockwave | heavy siege |
| 13 | 13-last-call-sprotelbitcoin | Sprotel Bitcoin jukebox (snack burst, beer lob, cocktail fan, bouncing drinks, blue marlin wave) | Blue Marlin (bill laser, launcher missiles, deadly bubbles) | no P2 extras | bar (solo) |

Music families and take assignment: [prompts.music.json](prompts.music.json).

## 7. Size and transfer budgets

Gates in `scripts/check-budgets.mjs` (`STATIC_BUDGET_BYTES` etc.), fixture `tests/fixtures/asset-baseline.json`
(exact-match; regenerate with `UPDATE_BASELINE=1 node scripts/check-budgets.mjs`), plus
`tests/budgets.test.js` and `tests/asset-manifest.test.js` inequalities and `scripts/streamed-media-budget.mjs` `MEDIA_LIMITS`.

| Measure (committed tree, no audio) | Value | Budget | Headroom |
|---|---|---|---|
| Runtime base static (`baseStaticBytes`) | 10,467,456 | 10,485,760 (10 MiB) | **18,304** |
| basePublicBytes (fixture) | 10,003,022 | 10 MiB (`asset-manifest.test.js:20`) | 482,738 |
| titleBytes | 427,660 | 1,572,864 (1.5 MiB) | 1,145,204 |
| firstStageBytes | 3,070,398 | 3,145,728 (3 MiB) | 75,330 |
| criticalRequests | 9 | 30 | 21 |
| core optional media | 40,695,745 | 67,108,864 (64 MiB) | 26,413,119 |
| native library | 379,146,905 | 402,653,184 (384 MiB) | |

With the untracked pilot audio (1,621,743 B, + mus_boss_mecha_p2 1,320,771 B) under `public/`, basePublicBytes
already exceeds 10 MiB: every file in `public/` counts toward the base unless classified as optional
streamed media. Audio files must not live under `public/assets/` (`check-assets.mjs` sizes only images
there and would flag them as unreadable/unused). `scripts/build.mjs` copies all of `public/` to `dist/`
automatically. Any new startup `<script>` tag breaks `asset-manifest.test.js:65` (exactly 19 app sources).
