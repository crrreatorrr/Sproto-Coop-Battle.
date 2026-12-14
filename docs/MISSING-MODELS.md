# Missing models and sprites: Sproto Coop Battle

- **Date:** 2026-12-10
- **`main` commit checked:** `8bbf42596d62e8a71554816b5cc840f9dffe60ee` (merge of pull request #59, 2026-12-07)
- **2D or 3D:** **2D sprites.** The game draws on one Canvas 2D context (`public/index.html:42`
  `<canvas id="game" width="640" height="360">`, `public/js/main.js:5` `getContext('2d')`). `public/`
  holds no 3D library or model file: it has 1,579 WebP, 88 PNG and 12 JPG images, and a search for
  `three`, `webgl`, `.glb`, `.gltf`, `.obj` and `.fbx` finds nothing. Every "model" below is a sprite
  sheet cell, an animation clip of cells, or shapes that the code draws.
- **Art prompts:** ChatGPT image prompts for every row are in [2D-ART-PROMPTS.md](2D-ART-PROMPTS.md).

## How I searched

I read the repo's `AGENTS.md`, the loader (`public/js/asset-loader.js`), the renderers
(`public/js/render.js`, `public/js/render-fx.js`), the boss presentation files
(`boss-transformations.js`, `boss-action-selection.js`, `boss-fx-selection.js`, `boss-morph.js`) and
the parts of `sim.js` and `story.js` that decide what is drawn. I ran `node scripts/check-assets.mjs`
to find referenced files that do not exist. I exported `window.MANIFEST` and the clip registries with
Node, then scanned every sheet with Python and Pillow: shadow sheets, boss actor and projectile
sheets, transformation, action and effect pages, every native fighter frame, every compact atlas and
detail sheet, portraits, `fx/combat.png` and `fx/enemy-projectiles.png`. A cell counts as empty when
its alpha channel has no pixels. For every selectable fighter I listed which animation states have
their own clip, using the same rules as `authoredPose` and `pairLayout` in `render-fx.js`. Finally I
checked each claim about missing or pending art in `README.md`, `docs/`, the handoff files,
`provenance/` and `tools/*.json` against the code. I did not open the game in a browser (see "Not
checked").

## Summary

No file that the code references is missing: `check-assets` reports 1,910 asset files, "missing
dynamic 0, missing literals 0, unreadable 0". All gaps are art that is drawn by code, reused, or
present only for some states.

| # | Item | Kind | Status | Where it appears |
| --- | --- | --- | --- | --- |
| 1 | Boss death animation, stages 1-12 | Boss (phase 2) | placeholder | Every boss defeat on stages 1-12 |
| 2 | Authored boss action clips (walk, lane, spread, homing, charge, sweep, summon) | Boss (both phases) | partial | Every boss fight on stages 1-12 |
| 3 | Boss hurt, death and homing effect clips | Boss effects | partial | Boss hit flashes, boss death, homing shots |
| 4 | Sprotel Bitcoin transformation clip (stage 13) | Boss (phase change) | partial | Last Call Bar, at half health |
| 5 | Enemy knife and "twin" projectile rows | Projectile | partial | Shadow Sprotos that throw knives or fire twin bolts |
| 6 | Pickups: crate, snack, power-up, gem | Prop and pickup | placeholder | Every stage |
| 7 | Fighter-class melee weapons: katana, bo, hammer, spear, axe, flail (and the enemy club, knife and pike before load) | Prop (weapon) | placeholder | Players and Shadow Sprotos holding them |
| 8 | Caster, healer and bow weapon tiers | Prop (weapon) | partial | Mage, healer and ranged fighters |
| 9 | Native single fighters missing state clips (dash, jump, air kick, heavy, ranged, cast, recoil, special) | Playable fighter | partial | 119 of 211 native singles |
| 10 | Returning (legacy) fighters missing state clips, and down/dead never using their death frames | Playable fighter | partial | All 24 returning fighters |
| 11 | Paired fighters: no dash, jump or air-kick animation; Solana Del Ray duo falls with tilted upright frames | Playable fighter | partial | All 20 two-body teams |
| 12 | Fighters with only four distinct walk frames, or a repeated idle or hit frame | Playable fighter | partial | 7 fighters |
| 13 | Story characters and the 22 planned cutscene stills | NPC and cutscene art | file missing (planned, not wired) | Story callouts and the finale |

Counts by status: **file missing 1, placeholder 3, partial 9.**

## 1. Boss death animation, stages 1-12 (placeholder)

- **Expected:** a `dead` action clip per boss in phase 2, in the registry
  `CoopBossTransformations.animations` (`public/js/boss-transformations.js`). The selector asks for it
  whenever the boss state is `dead` (`public/js/boss-action-selection.js:21-22`). The spec for the
  clip: "death has 151 simulation ticks" (`docs/authored-sprite-playback.md:7`). A boss can only die
  in phase 2, because the first half of its health ends in the transformation
  (`public/js/sim.js:1266-1290`, death at `sim.js:1284`).
- **Drawn instead:** none of the 12 registered bosses has a `dead` clip. With no clip, `bossPose`
  returns column 0 of row 0, the standing idle cel (`public/js/render-fx.js:1053`). `drawBossCel`
  blinks it between 50% and full opacity (`render-fx.js:1106`), `drawBoss` sinks it by `t * 0.15`
  pixels (`render-fx.js:1174`), and the simulation throws generic `boom` effects every 7 ticks
  (`sim.js:1310`).
- **How to see it:** beat any boss on stages 1-12. Free play (Power on the stage screen) opens every
  stage; god mode (9 twice) makes it quick (`README.md:60-62`, `README.md:99`).
- **Evidence:** this lists every registered action and effect clip per boss phase; no phase has `dead`:

  ```bash
  node -e 'require("./public/js/boss-transformations.js");const B=globalThis.CoopBossTransformations.animations.bosses;for(const k in B)console.log(k,B[k].phases.map((p,i)=>"P"+(i+1)+": "+Object.keys(p.actions||{}).join(",")+" | fx "+Object.keys(p.fx||{}).join(",")).join("  "))'
  ```

- Stage 13 is not affected: Sprotel's own sheets carry dead frames and `bossPose` uses them for the
  bar boss (`render-fx.js:1020`).

## 2. Authored boss action clips, stages 1-12 (partial)

- **Expected:** one action clip per state the boss can reach. From `boss-action-selection.js:4-29`
  and `sim.js:1326-1373`: every phase can `walk`, fire `lane` (row 1), `spread` (row 2) and `homing`
  (row 3, missile), `charge-windup`, `charge-rush`, `charge-brake` and `sweep`; summoner bosses
  (stages 3, 7 and 11, `sim.js:234`, `sim.js:1260`) also `summon`; phase 2 adds `signature` and
  `special` (`sim.js:1198-1199`) and `dead` (item 1). That is 234 clips for the 12 bosses. 53 exist.
  `docs/authored-boss-effects.md:5-7` says the old four-row projectile sheets "remain the fallback
  until provider-generated art passes import and visual review", and
  `docs/authored-boss-transformations.md:59` says "the full provider combat set is still pending".
- **Present today:**

  | Boss | Phase 1 clips | Phase 2 clips |
  | --- | --- | --- |
  | 01 Marina (Bront) | lane | walk, signature, special |
  | 02 Last Light (Vela) | sweep | walk, signature, special |
  | 03 Mudline (Crapto) | sweep | walk, signature, special |
  | 04 Ranch (Zephyr) | walk, lane | walk, signature, special |
  | 05 Neon (Collector) | sweep | walk, signature, special |
  | 06 Circuit Gate (Rune) | sweep | walk, signature, special |
  | 07 Moonkeep (Big Swole) | sweep | walk, signature, special |
  | 08 Crown (Alpha777) | lane | walk, signature, special |
  | 09 Hatchery (High Sproto) | charge-windup, charge-rush, charge-brake | walk, signature, special |
  | 10 Verse Gate (Sprotosales) | charge-windup, charge-rush, charge-brake | walk, signature, special |
  | 11 Rooftop (sproto1668) | sweep | walk, signature, special |
  | 12 Codebreak (Sproto Sheriff) | sweep | walk, signature, special |

  Missing everywhere: `spread`, `homing`, `summon` (stages 3, 7, 11, both phases) and phase 2 `dead`.
- **Drawn instead:** the legacy phase sheets (`assets/bosses/<key>-p1.webp`, `-p2.webp`, 220-pixel
  cells) through `bossPose` (`render-fx.js:1017-1054`). These sheets are complete (every cell holds a
  unique drawing), so the boss is never blank; it plays the older, shorter row instead of an authored
  clip.
- **How to see it:** fight any boss on stages 1-12 and watch spread and homing volleys, charges on
  bosses other than 09 and 10, and adds being summoned on stages 3, 7 and 11.
- **Evidence:** the command in item 1.

## 3. Boss hurt, death and homing effect clips (partial)

- **Expected:** effect rows `lane`, `spread`, `homing`, `impact`, `signature`, `special`, `hurt`,
  `death` per phase (`public/js/boss-fx-selection.js:4-5`), with hurt and death attached as overlays
  (`boss-fx-selection.js:90-100`; spec table in `docs/authored-boss-effects.md:43-44`).
- **Missing:** 31 of 156 expected clips. `hurt` is missing in phase 1 of all 12 bosses and in phase 2
  of bosses 02, 03, 05, 07, 08, 09, 10 and 11; `death` is missing in phase 2 of the same eight; `homing`
  is missing in phase 1 of bosses 02, 06 and 10. Bosses 01, 04, 06 and 12 have phase 2 hurt and death.
- **Drawn instead:** a missing hurt or death clip adds no overlay (`docs/authored-boss-effects.md:87`).
  A missing homing clip falls back to the legacy projectile sheet row (`render-fx.js:1276-1278`); only
  if that sheet has not loaded is an 8-pixel yellow square drawn (`render-fx.js:1281`).
- **How to see it:** hit a stage 2 boss in phase 1 (no hurt overlay), or beat the stage 2 boss (no
  death overlay).
- **Evidence:** the command in item 1 (the `fx` list of each phase).

## 4. Sprotel Bitcoin transformation, stage 13 (partial)

- **Expected:** the other 12 bosses each have an authored transformation clip in
  `CoopBossTransformations.clips` (160 frames, 480 ticks, 4 pages; `docs/authored-boss-transformations.md:3`).
  There is no entry for `13-last-call-sprotelbitcoin`.
- **Drawn instead:** `drawBossTransform` builds the in-between frames in code for the bar boss
  (`render-fx.js:1114-1157`): `CoopBossMorph.sprotel` warps between 16 key poses taken from rows 9-10
  of the phase 1 sheet with a displacement field (`public/js/boss-morph.js:180-188`). The design is
  described in `docs/sprotel-bitcoin-phase-one.md:13-15`. Every other Sprotel state has its own frames.
- **How to see it:** reach half health on the Last Call Bar boss (stage 13).
- **Evidence:** `grep -c "13-last-call" public/js/boss-transformations.js` prints 0.

## 5. Enemy knife and twin projectiles (partial)

- **Expected:** `public/assets/fx/enemy-projectiles.png` (256 x 256, four rows of four 64-pixel
  frames) with rows for `knife` (0), `enemyArrow` (1), `enemyBolt` (2) and `enemyTwin` (3)
  (`render-fx.js:29-34`). The loader only uses rows the registry selects (`asset-loader.js:154-159`),
  and the registry selects `[1, 2]`.
- **Missing:** rows 0 and 3 are fully transparent in the file. The test calls the knife row
  "unapproved" (`tests/enemy-ranged.test.js:306`).
- **Drawn instead:** knives use the old `fx/combat.png` knife row with a spin (`render-fx.js:543-570`).
  Twin bolts draw column 13 of the shooter's Shadow sheet cell with code-drawn "warm motion ticks"
  (`render-fx.js:558-566`).
- **How to see it:** stages with Shadow Sprotos that throw knives, or the twin-bolt shooter
  (`sim.js:123`).
- **Evidence:** a Pillow alpha scan of `public/assets/fx/enemy-projectiles.png`, rows 0 and 3.

## 6. Pickups: crate, snack, power-up, gem (placeholder)

- **Expected:** no sheet path or spec exists in the repo for these. The items are created in
  `sim.js:331` (crates), `sim.js:886` (power-ups) and `sim.js:934` (snacks and gems), and listed in
  `README.md:88`.
- **Drawn instead:** `drawItem` and `powerIcon` draw them with `fillRect` and `arc`
  (`render-fx.js:905-945`). The UFO pickup reuses the UFO cockpit layers (`render-fx.js:938`), which is
  real art.
- **How to see it:** break any crate on stage 1.

## 7. Melee weapons drawn in code (placeholder)

- **Expected:** weapons drawn from `fx/combat.png` rows like the others. `WEAPON_ROWS` has rows only
  for bow, scimitar, mace, rapier, greatsword, cudgel, halberd and twin blades (`render-fx.js:27`).
  The Fighter class's 13 tiers are listed in `sim.js:20-34`.
- **Drawn instead:** katana, bo, hammer and spear come from `makeWeapon` in `render.js:203-230`
  (comment: "pixel weapons (procedural; every Sproto is armed)"). Axe and flail come from
  `makeStageWeapon` (`render-fx.js:52-76`). The enemy club, knife and pike are also code-drawn there.
  Shadow Sprotos normally show the weapon painted into their Shadow sheet (item "Checked and fine"),
  so those three appear only before that sheet loads.
- **How to see it:** pick a Fighter-class Sproto and look at its first-tier katana.
- **Evidence:** `docs/test-lab-plan.md:13` also lists "the procedural weapons" as their own category.

## 8. Caster, healer and bow weapon tiers (partial)

- **Expected:** `sim.js:36-96` gives the mage, healer and ranged classes 13 tiers each.
- **Drawn instead:** the 39 tiers share six gear sprites, told apart by a 32% colour tint
  (`render-fx.js:78-102`, `combatCell`). This may be intended; nothing in the repo asks for one sprite
  per tier. I list it because a tinted copy standing in for a separate item matches the brief's
  definition of a placeholder.
- **How to see it:** compare two tiers of the same caster class.

## 9. Native single fighters missing state clips (partial)

- **Expected:** `authoredPose` plays a clip for `cast`, `shoot` (ranged), `hit` (recoil), `dash`,
  `jump`, `jumpatk` (air kick), `special`, heavy attacks and `down`/`dead` (death or defeat)
  (`render-fx.js:237-289`). The clip list is in each `public/assets/fighters/<id>/native.json`.
- **Drawn instead:** when a clip is missing, the fighter shows its base pose for that state, chosen by
  `fighterPose` (`render-fx.js:843-871`). That pose is the fighter's own art, but a single held frame
  instead of an animation. A missing ranged clip falls back to the cast clip (`render-fx.js:253`).
- **Totals (211 native singles):** 28 have every clip; 101 have no dash, jump, air-kick or heavy clip;
  114 have no ranged clip (cast stands in, or nothing); 8 have no cast, recoil or special clip:
  `guest07` Juicy, `guest08` Yoyo, `guest11` Chode Adoration, `guest12` $Bitcoin Obama, `guest14`
  Virtuagram, `mandela`, `bigswole` and `nate`.
- **How to see it:** pick `mandela` and cast, or pick `nick` and dash or jump.
- **Evidence:** the per-fighter table in the appendix.

## 10. Returning (legacy) fighters (partial)

- **Expected:** the same states, from `f.clips` in the manifest and the detail sheets.
- **Missing:** no cast, recoil or special clip: `dumpstar`, `zephyr`, `bront`, `crapto`, `alpha777`,
  `rune`, `guest13`. No dash, jump, air-kick or heavy clip: `sproto3106`, `vamp`, `guest09`, `guest10`,
  `rivet`, `dumpstar`, `zephyr`, `vela`, `bront`, `crapto`, `alpha777`, `rune`, `anni`, `cyberviber`,
  `guest13`, `thesprotowholivedeth`.
- **Down and dead:** for non-native fighters `authoredPose` returns the base pose for `down` and
  `dead` (`render-fx.js:244-245`), which is the hit pose 24 laid on its side (`render-fx.js:857`). Ten
  returning fighters have death or defeat frames in their detail sheets that are never played:
  `zephyr`, `vela`, `bront`, `crapto`, `alpha777`, `rune`, `guest13`, `thesprotowholivedeth`, `anni`,
  `cyberviber`.
- **How to see it:** pick `dumpstar` and cast; let `vela` be knocked down.
- **Evidence:** the appendix table (`u` in the down column).

## 11. Paired fighters (partial)

- **Expected:** `pairLayout` animates each partner with its own `idle`, `walk`, `jab`, `heavy`,
  `cast`, `ranged`, `special`, `recoil` and `defeat` actions (`render-fx.js:317-347`). All 20 teams have
  all nine.
- **Drawn instead:** every other state (dash, jump, air kick) sets `action = null`
  (`render-fx.js:347`) and shows each partner's base pose. Nineteen teams carry `dash`, `jump` and
  `airKick` clips in `native.json` that this path never reads; `duo` has none.
- **Solana Del Ray duo:** its `defeat` action uses upright reaction frames that the code tilts and
  pivots (`render-fx.js:328-330`, `render-fx.js:389`). The code comment calls this the "approved down
  animation"; `provenance/paired-fighters/solanadelray-duo.json` records corrected guard frames. I
  list it so the owner can decide; it is not marked as pending anywhere.
- **How to see it:** pick any team and jump.

## 12. Repeated frames (partial)

- `sproto1815`, `sproto2616`, `sproto2789`, `gluttony` and the `duo` team: walk poses 32-39 are poses
  2-5 each shown twice, so the walk has four distinct frames instead of eight.
- `sproto3181`: idle pose 1 is identical to pose 0.
- `guest14` Virtuagram: pose 23 is identical to pose 18.
- **Evidence:** compare the frame rectangles in `public/assets/fighters/<id>/native.json` (`frames`
  32-39 against 2-5).

## 13. Story characters and cutscene stills (file missing, planned)

- **Expected:** `docs/cutscene-art/README.md` and `docs/cutscene-art/IMPLEMENTATION_MAP.md:9-32` plan
  22 stills (CS-01 to CS-22) at `public/assets/cutscenes/cs-NN-*.webp`. The inbox `art/cutscenes/`
  holds only `.gitkeep` (`docs/cutscene-art/README.md:17`), and that doc says not to wire the path
  into `main.js` until the owner says the images exist.
- **Drawn instead:** Nobu, High Sproto, The Voice, The Egregore and the Printer screen are text-only
  speakers marked `off: true` (`public/js/story.js:38-42`). Callouts and cutscenes are text panels
  (`public/js/main.js:1292-1345`). `story.js:16` says High Sproto "stays off the roster". (A playable
  fighter with the id `highsproto` exists, roster slot 37; the story speaker does not use it.)
- **How to see it:** play from stage 1 with story on.
- **Evidence:** `ls public/assets/cutscenes` fails; `git ls-files art/cutscenes` lists only
  `.gitkeep`. No code references the stills, so `check-assets` does not report them.

## Outdated statements in the docs

- `docs/authored-sprite-playback.md:7` says "The registry remains empty until reviewed art is
  installed." The registry now holds 53 action clips and 125 effect clips.
- `docs/authored-boss-transformations.md:59` says only Zephyr phase 2 has the signature, special, hurt
  and death effect rows. Bosses 01, 04, 06 and 12 now have phase 2 hurt and death, and all 12 have
  phase 2 signature and special. Its last part, "the full provider combat set is still pending", is
  still true (items 1-3).
- `docs/authored-boss-transformations.md:46` says the old transformation code stays loaded "because
  unregistered bosses still need it". Stage 13 is the one boss without a registered clip (item 4).

## Checked and fine

- **Stages:** 12 background and floor sets load; stage 13 reuses stage 2's scenery and Shadow roster
  by design (`tools/sprotel-bitcoin.json`, `"scenery": 2, "shadowStage": 1`;
  `docs/sprotel-bitcoin-phase-one.md:3`). `drawFallbackBackground` (`render-fx.js:830`) and the solid
  fills in `render.js:351-363` only run while images load.
- **Shadow Sprotos (enemies):** 12 sheets, 14 columns of 64-pixel cells, one row per roster entry
  (22, 22 and ten of 21); no empty cell. The darkened `'shadow'` fighter variant
  (`render.js:115-126`, `render-fx.js:1378-1380`) is only a fallback before the sheet loads. In 12
  rows column 10 is identical to column 7; I did not find what column 10 is meant to show.
- **Bosses, legacy sheets:** all 13 bosses, both phases, every actor and projectile cell filled and
  unique. Sprotel phase 2 has an empty upper row 4 and lower row 0; phase 2 has three attacks, so these
  rows are unused.
- **Boss transformation clips 01-12:** 160 frames each, none empty. Every registered action and
  effect frame has pixels.
- **Fighters:** 27,174 native frames, every compact atlas cell and every legacy detail cell hold
  pixels; every fighter has a portrait. Hue variants for repeated picks are deliberate.
- **Fighter projectiles:** 255 entries in `public/js/fighter-projectiles.js`, one per selectable
  fighter (asserted in `tests/enemy-ranged.test.js:229-310`). Shapes are shared between fighters as in
  their source games.
- **Effects, UFO and UI:** `fx/combat.png` has all 36 logical rows filled; `burst`, `flame`, `spikes`
  and `lights` exist; the UFO art exists. Elite shields, markers, warnings and menus are deliberate UI
  drawing (`render-fx.js:1386-1390`).
- **Unused clips:** `intro`, `entrance`, `victory` and `assist` clips exist for some fighters but no
  state plays them. Nothing asks for them.
- **Handoff files:** `CLAUDE_HANDOFF_STATUS.md`, `CLAUDE_SESSION_BRIEF.md` and
  `CLAUDE_HANDOFF_OPTIMIZATION.md` make no claim about missing art.

## Not checked

- I did not open the game in a browser, so nothing here judges how the art looks or whether every
  state is reached in play. Statements about what is drawn come from the code paths cited.
- I did not compare against the source games (Sproto Fighter, Sproto Arcade) to learn whether the
  missing fighter clips exist upstream.
- I did not judge art quality or whether accepted art matches its review notes.
- The `expected` count for boss clips (234) is my reading of which states the simulation can enter;
  the repo does not state that number.

## Appendix: fighter-by-state table

Columns follow the states in `authoredPose` and `pairLayout`. `Y` = own clip; `c` = the cast clip
stands in for ranged; `u` = frames or clips exist but the renderer does not play them (base pose
shown); `-` = no clip, base pose shown; walk = number of distinct walk frames. Retired `aktree` and
`solanadelray` are left out (`README.md:116`: 255 selectable).

Summary by pattern (cast, shoot, hit, dash, jump, air kick, special, heavy, down, walk):

| Fighters | Kind | Pattern | Ids or note |
| --- | --- | --- | --- |
| 82 | native | `YcYYYYYYY8` | all clips except ranged |
| 65 | native | `YYY---Y-Y8` | no dash, jump, air kick or heavy |
| 27 | native | `YYYYYYYYY8` | every clip |
| 25 | native | `YcY---Y-Y8` | no ranged, dash, jump, air kick or heavy |
| 19 | pair | `YYYuuuYYY8` | dash, jump and air kick clips unused |
| 7 | legacy | `YcYYYYYY-8` | forchaneth lilgoldied spunow sprotocius seph0x tradertimmy pilgrim |
| 6 | native | `--------Y8` | guest07 guest11 guest12 mandela bigswole nate |
| 5 | legacy | `--------u8` | zephyr bront crapto alpha777 guest13 |
| 3 | legacy | `YcY---Y--8` | sproto3106 vamp guest10 |
| 3 | legacy | `YcY---Y-u8` | vela anni cyberviber |
| 2 | legacy | `YYY---Y--8` | guest09 rivet |
| 2 | native | `-Y------Y8` | guest08 guest14 |
| 2 | native | `YYY---Y-Y4` | sproto1815 sproto2789 |
| 1 | legacy | `---------8` | dumpstar |
| 1 | legacy | `YYYYYYYY-8` | corn |
| 1 | legacy | `-Y------u8` | rune |
| 1 | legacy | `YYY---Y-u8` | thesprotowholivedeth |
| 1 | native | `YcY---Y-Y4` | sproto2616 |
| 1 | native | `YYYYYYYYY4` | gluttony |
| 1 | pair | `YYY---YYY4` | duo |

Every fighter, by roster index:

<details>
<summary>255 rows</summary>

| # | Id | Name | Kind | cast | shoot | hit | dash | jump | air kick | special | heavy | down | walk |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 0 | `sproto3106` | Sproto Sheriff | legacy | Y | c | Y | - | - | - | Y | - | - | 8 |
| 1 | `vamp` | VAMP | legacy | Y | c | Y | - | - | - | Y | - | - | 8 |
| 2 | `guest09` | Red Kev | legacy | Y | Y | Y | - | - | - | Y | - | - | 8 |
| 3 | `guest10` | Sprotel Bitcoin | legacy | Y | c | Y | - | - | - | Y | - | - | 8 |
| 4 | `rivet` | Golden Sproto | legacy | Y | Y | Y | - | - | - | Y | - | - | 8 |
| 5 | `dumpstar` | Dumpstar | legacy | - | - | - | - | - | - | - | - | - | 8 |
| 6 | `forchaneth` | Forchan.eth | legacy | Y | c | Y | Y | Y | Y | Y | Y | - | 8 |
| 8 | `lilgoldied` | LilGoldieD | legacy | Y | c | Y | Y | Y | Y | Y | Y | - | 8 |
| 10 | `spunow` | spunow habichuelas | legacy | Y | c | Y | Y | Y | Y | Y | Y | - | 8 |
| 11 | `sprotocius` | sprotocius | legacy | Y | c | Y | Y | Y | Y | Y | Y | - | 8 |
| 12 | `seph0x` | Seph0x | legacy | Y | c | Y | Y | Y | Y | Y | Y | - | 8 |
| 13 | `tradertimmy` | TraderTimmy | legacy | Y | c | Y | Y | Y | Y | Y | Y | - | 8 |
| 14 | `pilgrim` | pilgrim | legacy | Y | c | Y | Y | Y | Y | Y | Y | - | 8 |
| 15 | `corn` | CORN | legacy | Y | Y | Y | Y | Y | Y | Y | Y | - | 8 |
| 16 | `zephyr` | Halloween 2008 | legacy | - | - | - | - | - | - | - | - | u | 8 |
| 17 | `vela` | Morelight | legacy | Y | c | Y | - | - | - | Y | - | u | 8 |
| 18 | `bront` | Fat Head Dave | legacy | - | - | - | - | - | - | - | - | u | 8 |
| 19 | `crapto` | Crapto | legacy | - | - | - | - | - | - | - | - | u | 8 |
| 20 | `alpha777` | Alpha 777 | legacy | - | - | - | - | - | - | - | - | u | 8 |
| 21 | `rune` | Bongraker | legacy | - | Y | - | - | - | - | - | - | u | 8 |
| 22 | `anni` | ANNI niM.A.T. | legacy | Y | c | Y | - | - | - | Y | - | u | 8 |
| 23 | `cyberviber` | cyberviber | legacy | Y | c | Y | - | - | - | Y | - | u | 8 |
| 24 | `guest13` | Jahon | legacy | - | - | - | - | - | - | - | - | u | 8 |
| 25 | `thesprotowholivedeth` | thesprotowholived.eth | legacy | Y | Y | Y | - | - | - | Y | - | u | 8 |
| 26 | `mox` | Yannix | native | Y | c | Y | Y | Y | Y | Y | Y | Y | 8 |
| 27 | `guest07` | Juicy | native | - | - | - | - | - | - | - | - | Y | 8 |
| 28 | `guest08` | Yoyo | native | - | Y | - | - | - | - | - | - | Y | 8 |
| 29 | `guest11` | Chode Adoration | native | - | - | - | - | - | - | - | - | Y | 8 |
| 30 | `guest12` | $Bitcoin Obama | native | - | - | - | - | - | - | - | - | Y | 8 |
| 31 | `guest14` | Virtuagram | native | - | Y | - | - | - | - | - | - | Y | 8 |
| 32 | `mandela` | Bitcoin Mandela | native | - | - | - | - | - | - | - | - | Y | 8 |
| 33 | `bigswole` | Big Swole | native | - | - | - | - | - | - | - | - | Y | 8 |
| 34 | `nate` | Little Foot Nate | native | - | - | - | - | - | - | - | - | Y | 8 |
| 35 | `nick` | Nick | native | Y | Y | Y | - | - | - | Y | - | Y | 8 |
| 36 | `captain` | Yelnacio Globulous | native | Y | c | Y | - | - | - | Y | - | Y | 8 |
| 37 | `highsproto` | High Sproto | native | Y | c | Y | - | - | - | Y | - | Y | 8 |
| 38 | `erik` | Erik Stevens | native | Y | Y | Y | - | - | - | Y | - | Y | 8 |
| 39 | `bimba` | BIMBA | native | Y | Y | Y | - | - | - | Y | - | Y | 8 |
| 40 | `gpm` | GPM | native | Y | Y | Y | - | - | - | Y | - | Y | 8 |
| 41 | `leviosa` | Bitcoinium Leviosa | native | Y | Y | Y | - | - | - | Y | - | Y | 8 |
| 42 | `lifeisameme` | Lifeisameme | native | Y | Y | Y | - | - | - | Y | - | Y | 8 |
| 43 | `thxobama` | thxObama | native | Y | c | Y | - | - | - | Y | - | Y | 8 |
| 44 | `rlarsson` | rlarsson.eth | native | Y | Y | Y | - | - | - | Y | - | Y | 8 |
| 45 | `blorfo` | Blorfo | native | Y | Y | Y | - | - | - | Y | - | Y | 8 |
| 46 | `michael` | Michael D. Sproto - Chad Dev | native | Y | c | Y | - | - | - | Y | - | Y | 8 |
| 47 | `freshprince` | FreshPrinceOfBellend | native | Y | Y | Y | - | - | - | Y | - | Y | 8 |
| 48 | `mlk` | Bitcoin MLK | native | Y | Y | Y | - | - | - | Y | - | Y | 8 |
| 49 | `sproto102` | Collector | native | Y | Y | Y | - | - | - | Y | - | Y | 8 |
| 50 | `sproto215` | Muzzle | native | Y | Y | Y | - | - | - | Y | - | Y | 8 |
| 51 | `sproto313` | duality | native | Y | Y | Y | - | - | - | Y | - | Y | 8 |
| 52 | `sproto651` | Sproto Picasso | native | Y | Y | Y | - | - | - | Y | - | Y | 8 |
| 53 | `sproto763` | Snarf | native | Y | Y | Y | - | - | - | Y | - | Y | 8 |
| 54 | `sproto818` | lab experiment | native | Y | Y | Y | - | - | - | Y | - | Y | 8 |
| 55 | `sproto831` | The Villain | native | Y | Y | Y | - | - | - | Y | - | Y | 8 |
| 56 | `sproto834` | Sproto #834 | native | Y | Y | Y | - | - | - | Y | - | Y | 8 |
| 57 | `sproto837` | Bitcoin Robin Williams | native | Y | Y | Y | - | - | - | Y | - | Y | 8 |
| 58 | `sproto865` | Artdude | native | Y | Y | Y | - | - | - | Y | - | Y | 8 |
| 59 | `sproto943` | Artchick | native | Y | Y | Y | - | - | - | Y | - | Y | 8 |
| 60 | `sproto999` | 999 | native | Y | Y | Y | - | - | - | Y | - | Y | 8 |
| 61 | `sproto1011` | Sir Sproto | native | Y | Y | Y | - | - | - | Y | - | Y | 8 |
| 62 | `sproto1093` | GodsSon | native | Y | Y | Y | - | - | - | Y | - | Y | 8 |
| 63 | `sproto1187` | Dad | native | Y | Y | Y | - | - | - | Y | - | Y | 8 |
| 64 | `sproto1335` | Crackhead | native | Y | Y | Y | - | - | - | Y | - | Y | 8 |
| 65 | `sproto1345` | whale head | native | Y | Y | Y | - | - | - | Y | - | Y | 8 |
| 66 | `sproto1414` | Chiller | native | Y | Y | Y | - | - | - | Y | - | Y | 8 |
| 67 | `sproto1477` | Stalker | native | Y | Y | Y | - | - | - | Y | - | Y | 8 |
| 68 | `sproto1601` | 888 | native | Y | Y | Y | - | - | - | Y | - | Y | 8 |
| 69 | `sproto1668` | Goldie | native | Y | Y | Y | - | - | - | Y | - | Y | 8 |
| 70 | `sproto1815` | Jessica | native | Y | Y | Y | - | - | - | Y | - | Y | 4 |
| 71 | `sproto1870` | Error 333 | native | Y | Y | Y | Y | Y | Y | Y | Y | Y | 8 |
| 72 | `sproto2101` | The Jay | native | Y | Y | Y | - | - | - | Y | - | Y | 8 |
| 73 | `sproto2177` | Spronic | native | Y | Y | Y | - | - | - | Y | - | Y | 8 |
| 74 | `sproto2322` | Whitey | native | Y | Y | Y | - | - | - | Y | - | Y | 8 |
| 75 | `sproto2381` | 𝒮𝗉𝗋𝗈𝗋𝖺𝖾𝗆𝗈𝗇 | native | Y | Y | Y | - | - | - | Y | - | Y | 8 |
| 76 | `sproto2531` | Sproto Gremlin | native | Y | c | Y | - | - | - | Y | - | Y | 8 |
| 77 | `sproto2569` | Clownie | native | Y | Y | Y | - | - | - | Y | - | Y | 8 |
| 78 | `sproto2616` | sun god | native | Y | c | Y | - | - | - | Y | - | Y | 4 |
| 79 | `sproto2789` | retainer | native | Y | Y | Y | - | - | - | Y | - | Y | 4 |
| 80 | `sproto2884` | Sprite | native | Y | Y | Y | - | - | - | Y | - | Y | 8 |
| 81 | `sproto3152` | Pissing Sproto | native | Y | c | Y | - | - | - | Y | - | Y | 8 |
| 82 | `sproto3215` | Captain Green | native | Y | Y | Y | - | - | - | Y | - | Y | 8 |
| 83 | `vaudream` | ᐯᕬᑌᗞᖇᕮᗋᕬ | native | Y | Y | Y | Y | Y | Y | Y | Y | Y | 8 |
| 84 | `uncmasterflex` | UNC Master Flex | native | Y | Y | Y | - | - | - | Y | - | Y | 8 |
| 85 | `vitaliketh` | vitalik.eth | native | Y | Y | Y | - | - | - | Y | - | Y | 8 |
| 86 | `urmometh` | urmom.eth | native | Y | Y | Y | - | - | - | Y | - | Y | 8 |
| 87 | `chaton` | Chaton von Sproto | native | Y | Y | Y | - | - | - | Y | - | Y | 8 |
| 88 | `loadthebags` | LoadTheBags | native | Y | Y | Y | - | - | - | Y | - | Y | 8 |
| 89 | `sisma` | SISMA | native | Y | c | Y | - | - | - | Y | - | Y | 8 |
| 90 | `captainhowdy` | Captain Howdy | native | Y | Y | Y | - | - | - | Y | - | Y | 8 |
| 91 | `sprotosales` | Sproto Sales | native | Y | Y | Y | - | - | - | Y | - | Y | 8 |
| 92 | `sprog` | Sprog | native | Y | Y | Y | - | - | - | Y | - | Y | 8 |
| 93 | `jasper` | Jasper | native | Y | Y | Y | - | - | - | Y | - | Y | 8 |
| 94 | `aaron` | Aaron | native | Y | Y | Y | - | - | - | Y | - | Y | 8 |
| 95 | `brainsprot` | Brain Sprot | native | Y | Y | Y | - | - | - | Y | - | Y | 8 |
| 96 | `sober` | Sober | native | Y | Y | Y | - | - | - | Y | - | Y | 8 |
| 97 | `olnoname` | ol’ no name | native | Y | Y | Y | - | - | - | Y | - | Y | 8 |
| 98 | `greatcharly` | Great Charly.eth | native | Y | Y | Y | - | - | - | Y | - | Y | 8 |
| 99 | `satoshi` | Satoshi Sprototo | native | Y | Y | Y | - | - | - | Y | - | Y | 8 |
| 100 | `xalt` | Xalt | native | Y | Y | Y | - | - | - | Y | - | Y | 8 |
| 101 | `potocaicai` | Poto Cai Cai | native | Y | Y | Y | - | - | - | Y | - | Y | 8 |
| 102 | `reverend` | Reverend Cloud | native | Y | c | Y | - | - | - | Y | - | Y | 8 |
| 103 | `sprotopotamus` | Sprotopotamus | native | Y | c | Y | - | - | - | Y | - | Y | 8 |
| 104 | `willuminati` | WILLUMINATI | native | Y | c | Y | - | - | - | Y | - | Y | 8 |
| 105 | `pirate` | P/ RATΞ | native | Y | c | Y | - | - | - | Y | - | Y | 8 |
| 106 | `prim` | prim | native | Y | c | Y | - | - | - | Y | - | Y | 8 |
| 107 | `benjamin` | Benjamin Button | native | Y | c | Y | - | - | - | Y | - | Y | 8 |
| 108 | `maxbiggums` | Max Biggums | native | Y | c | Y | - | - | - | Y | - | Y | 8 |
| 109 | `xav` | Xav | native | Y | c | Y | - | - | - | Y | - | Y | 8 |
| 110 | `emix` | 0xEmix0 | native | Y | c | Y | - | - | - | Y | - | Y | 8 |
| 111 | `pinewaffle` | pinewaffle | native | Y | c | Y | - | - | - | Y | - | Y | 8 |
| 112 | `rainman` | Rainman_four20 | native | Y | c | Y | - | - | - | Y | - | Y | 8 |
| 113 | `wifebeater` | wifebeater.eth | native | Y | c | Y | - | - | - | Y | - | Y | 8 |
| 114 | `fiatfudder` | FIAT FUDDER | native | Y | c | Y | - | - | - | Y | - | Y | 8 |
| 115 | `moonshiller` | MoonShiller | native | Y | c | Y | - | - | - | Y | - | Y | 8 |
| 116 | `godether` | GodEther.eth | native | Y | c | Y | - | - | - | Y | - | Y | 8 |
| 117 | `aleksander` | Aleksander | native | Y | c | Y | - | - | - | Y | - | Y | 8 |
| 118 | `realityarchitect` | RealityArchitect.eth | native | Y | c | Y | - | - | - | Y | - | Y | 8 |
| 119 | `mrgoldrobe` | MrGoldRobe.eth | native | Y | c | Y | - | - | - | Y | - | Y | 8 |
| 120 | `sproteth` | sprot.eth | native | Y | Y | Y | - | - | - | Y | - | Y | 8 |
| 121 | `danocrypto` | Dano Crypto | native | Y | Y | Y | - | - | - | Y | - | Y | 8 |
| 122 | `buddhashadow` | SPROTO BUDDHA (Shadow Mode) | native | Y | Y | Y | - | - | - | Y | - | Y | 8 |
| 123 | `theo` | Theo | native | Y | Y | Y | Y | Y | Y | Y | Y | Y | 8 |
| 124 | `nomis` | nomis | native | Y | Y | Y | - | - | - | Y | - | Y | 8 |
| 125 | `clobrwn` | CloBrwn | native | Y | Y | Y | - | - | - | Y | - | Y | 8 |
| 126 | `sirbitcoin` | sir bitcoin | native | Y | Y | Y | - | - | - | Y | - | Y | 8 |
| 127 | `saburdo` | saburdo | native | Y | Y | Y | - | - | - | Y | - | Y | 8 |
| 128 | `hermionemichelleamyrose` | HermioneMichelleAmyRose | native | Y | Y | Y | - | - | - | Y | - | Y | 8 |
| 129 | `pongohpos10i` | Pongo HPOS10I | native | Y | Y | Y | - | - | - | Y | - | Y | 8 |
| 130 | `julian` | JULIAN | native | Y | Y | Y | - | - | - | Y | - | Y | 8 |
| 131 | `stoto` | stoto | native | Y | c | Y | Y | Y | Y | Y | Y | Y | 8 |
| 132 | `herbpowell` | Herb Powell | native | Y | c | Y | Y | Y | Y | Y | Y | Y | 8 |
| 133 | `sirdidit` | sirdidit | native | Y | c | Y | Y | Y | Y | Y | Y | Y | 8 |
| 134 | `ceo` | CEO | native | Y | c | Y | Y | Y | Y | Y | Y | Y | 8 |
| 135 | `ciphersproto` | Cipher Sproto | native | Y | c | Y | Y | Y | Y | Y | Y | Y | 8 |
| 136 | `rmacpdx` | RMacPDX | native | Y | c | Y | Y | Y | Y | Y | Y | Y | 8 |
| 137 | `azkarah` | Azkarah | native | Y | c | Y | Y | Y | Y | Y | Y | Y | 8 |
| 138 | `mrhorsemeat` | Mr. Horse Meat | native | Y | c | Y | Y | Y | Y | Y | Y | Y | 8 |
| 139 | `wyrmblvnt` | wyrmblvnt | native | Y | c | Y | Y | Y | Y | Y | Y | Y | 8 |
| 140 | `aktree-reborn` | Ak Tree | native | Y | c | Y | Y | Y | Y | Y | Y | Y | 8 |
| 141 | `fplgremlin` | FPL Gremlin | native | Y | c | Y | Y | Y | Y | Y | Y | Y | 8 |
| 142 | `chrisfowler` | Chris Fowler | native | Y | c | Y | Y | Y | Y | Y | Y | Y | 8 |
| 143 | `spruto` | Spruto | native | Y | c | Y | Y | Y | Y | Y | Y | Y | 8 |
| 144 | `ghostsprotocol` | ghost sprotocol | native | Y | c | Y | Y | Y | Y | Y | Y | Y | 8 |
| 145 | `tdeth` | TD.eth | native | Y | c | Y | Y | Y | Y | Y | Y | Y | 8 |
| 146 | `vicoo` | sprotolicious | native | Y | c | Y | Y | Y | Y | Y | Y | Y | 8 |
| 147 | `chonky` | Chonky | native | Y | c | Y | Y | Y | Y | Y | Y | Y | 8 |
| 148 | `degenpress` | degenpress.base.eth | native | Y | c | Y | Y | Y | Y | Y | Y | Y | 8 |
| 149 | `giavannykitchens` | Giavanny Kitchens | native | Y | c | Y | Y | Y | Y | Y | Y | Y | 8 |
| 150 | `rektina` | rektina | native | Y | c | Y | Y | Y | Y | Y | Y | Y | 8 |
| 151 | `melo` | melo | native | Y | c | Y | Y | Y | Y | Y | Y | Y | 8 |
| 152 | `kern` | Kern | native | Y | c | Y | Y | Y | Y | Y | Y | Y | 8 |
| 153 | `bs9090eth` | bs9090.eth | native | Y | c | Y | Y | Y | Y | Y | Y | Y | 8 |
| 154 | `renzo` | RENZO | native | Y | c | Y | Y | Y | Y | Y | Y | Y | 8 |
| 155 | `micsash` | Micsash __/acc | native | Y | c | Y | Y | Y | Y | Y | Y | Y | 8 |
| 156 | `davidcd` | (Da,vid) DC | native | Y | c | Y | Y | Y | Y | Y | Y | Y | 8 |
| 157 | `samixsproto` | samiXsproto | native | Y | c | Y | Y | Y | Y | Y | Y | Y | 8 |
| 158 | `wireitwell` | _wireitwell_ | native | Y | c | Y | Y | Y | Y | Y | Y | Y | 8 |
| 159 | `cryptoboy` | CryptoBoy | native | Y | c | Y | Y | Y | Y | Y | Y | Y | 8 |
| 160 | `osho` | Osho | native | Y | c | Y | Y | Y | Y | Y | Y | Y | 8 |
| 161 | `pr0lificeth` | Pr0lific.eth | native | Y | c | Y | Y | Y | Y | Y | Y | Y | 8 |
| 162 | `bidnehhh` | Bidnehhh | native | Y | c | Y | Y | Y | Y | Y | Y | Y | 8 |
| 163 | `jayquant` | JayQuant | native | Y | c | Y | Y | Y | Y | Y | Y | Y | 8 |
| 164 | `infinitysplitter` | infinitysplitter | native | Y | c | Y | Y | Y | Y | Y | Y | Y | 8 |
| 165 | `hdizzy` | HDIZZY ~ 197 IQ | native | Y | c | Y | Y | Y | Y | Y | Y | Y | 8 |
| 166 | `cryptoviking420` | 420cryptoviking | native | Y | c | Y | Y | Y | Y | Y | Y | Y | 8 |
| 167 | `sweatpantstrust` | in sweatpants we trust | native | Y | c | Y | Y | Y | Y | Y | Y | Y | 8 |
| 168 | `sprotomichaelsaylor` | SprotoMichaelSaylor | native | Y | c | Y | Y | Y | Y | Y | Y | Y | 8 |
| 169 | `zippy` | zippy | native | Y | c | Y | Y | Y | Y | Y | Y | Y | 8 |
| 170 | `bitcoind1rk` | BITCOIN D1RK D1GGLER | native | Y | c | Y | Y | Y | Y | Y | Y | Y | 8 |
| 171 | `felixsprotoarc` | felix (sproto arc) | native | Y | c | Y | Y | Y | Y | Y | Y | Y | 8 |
| 172 | `onememeaday` | 1 meme a day til $10 | native | Y | c | Y | Y | Y | Y | Y | Y | Y | 8 |
| 173 | `zudi` | Zudi | native | Y | c | Y | Y | Y | Y | Y | Y | Y | 8 |
| 174 | `frej` | FREJ | native | Y | c | Y | Y | Y | Y | Y | Y | Y | 8 |
| 175 | `crippledlover` | Crippled lover | native | Y | c | Y | Y | Y | Y | Y | Y | Y | 8 |
| 176 | `usedtowels` | usedtowels | native | Y | c | Y | Y | Y | Y | Y | Y | Y | 8 |
| 177 | `drzmoody` | DrZMoody | native | Y | c | Y | Y | Y | Y | Y | Y | Y | 8 |
| 178 | `cam` | Cam | native | Y | c | Y | Y | Y | Y | Y | Y | Y | 8 |
| 179 | `croy` | Croy | native | Y | c | Y | Y | Y | Y | Y | Y | Y | 8 |
| 180 | `stonkyleg69` | StonkyLeg69 | native | Y | c | Y | Y | Y | Y | Y | Y | Y | 8 |
| 181 | `janitor` | Janitor | native | Y | c | Y | Y | Y | Y | Y | Y | Y | 8 |
| 182 | `indiapolice` | IndiaPolice | native | Y | c | Y | Y | Y | Y | Y | Y | Y | 8 |
| 183 | `veryseriousinvestor` | veryseriousinvestor | native | Y | c | Y | Y | Y | Y | Y | Y | Y | 8 |
| 184 | `agentsproto` | Agent SPROTO | native | Y | c | Y | Y | Y | Y | Y | Y | Y | 8 |
| 185 | `glow` | glow | native | Y | c | Y | Y | Y | Y | Y | Y | Y | 8 |
| 186 | `tingsmol` | tingsmol | native | Y | c | Y | Y | Y | Y | Y | Y | Y | 8 |
| 187 | `johnson` | Johnson | native | Y | c | Y | Y | Y | Y | Y | Y | Y | 8 |
| 188 | `loqi` | loqi | native | Y | c | Y | Y | Y | Y | Y | Y | Y | 8 |
| 189 | `marfrog` | MarFrog | native | Y | c | Y | Y | Y | Y | Y | Y | Y | 8 |
| 190 | `familywagon` | familywagon.eth | native | Y | c | Y | Y | Y | Y | Y | Y | Y | 8 |
| 191 | `otorps` | Otorps | native | Y | c | Y | Y | Y | Y | Y | Y | Y | 8 |
| 192 | `berserk` | 𝔅𝔢𝔯𝔰𝔢𝔯𝔎 | native | Y | c | Y | Y | Y | Y | Y | Y | Y | 8 |
| 193 | `crumpleii` | c𝘙𝘶𝘮ple 𝐈𝐈 | native | Y | c | Y | Y | Y | Y | Y | Y | Y | 8 |
| 194 | `feistyboi` | Feisty boi | native | Y | c | Y | Y | Y | Y | Y | Y | Y | 8 |
| 195 | `isaac` | Isaac | native | Y | c | Y | Y | Y | Y | Y | Y | Y | 8 |
| 196 | `mikemike` | Mike Mike | native | Y | c | Y | Y | Y | Y | Y | Y | Y | 8 |
| 197 | `godsson` | GodsSon | native | Y | c | Y | Y | Y | Y | Y | Y | Y | 8 |
| 198 | `durlan` | Durlan | native | Y | c | Y | Y | Y | Y | Y | Y | Y | 8 |
| 199 | `dollarbitcoin` | $Bitcoin | native | Y | c | Y | Y | Y | Y | Y | Y | Y | 8 |
| 200 | `lowernipple` | SPROTO | native | Y | c | Y | Y | Y | Y | Y | Y | Y | 8 |
| 201 | `obamasega420` | YES_WE_CAN_OBAMASEGA_420 | native | Y | c | Y | Y | Y | Y | Y | Y | Y | 8 |
| 202 | `bigal` | Big al | native | Y | c | Y | Y | Y | Y | Y | Y | Y | 8 |
| 203 | `cryptorizzler` | CryptoRizzler | native | Y | c | Y | Y | Y | Y | Y | Y | Y | 8 |
| 204 | `cryptomonger` | Crypto Monger | native | Y | c | Y | Y | Y | Y | Y | Y | Y | 8 |
| 205 | `teahupoo` | 0xTeahupoo | native | Y | c | Y | Y | Y | Y | Y | Y | Y | 8 |
| 206 | `homosproto` | I Am Homo Sproto | native | Y | c | Y | Y | Y | Y | Y | Y | Y | 8 |
| 207 | `pars` | PARS SPRO TOTO | native | Y | c | Y | Y | Y | Y | Y | Y | Y | 8 |
| 208 | `accidentallyrich` | AccidentallyRich.eth | native | Y | c | Y | Y | Y | Y | Y | Y | Y | 8 |
| 209 | `np` | NP | native | Y | c | Y | Y | Y | Y | Y | Y | Y | 8 |
| 210 | `slabcorn` | Slabcorn | native | Y | c | Y | Y | Y | Y | Y | Y | Y | 8 |
| 211 | `sprotopia` | Sprotopia | native | Y | Y | Y | Y | Y | Y | Y | Y | Y | 8 |
| 212 | `lestrange` | LeStrange | native | Y | Y | Y | Y | Y | Y | Y | Y | Y | 8 |
| 213 | `cryptobartender` | CryptoBARTENDER | native | Y | Y | Y | Y | Y | Y | Y | Y | Y | 8 |
| 214 | `razz` | Razz | native | Y | Y | Y | Y | Y | Y | Y | Y | Y | 8 |
| 215 | `laserbach` | Laserbach | native | Y | Y | Y | Y | Y | Y | Y | Y | Y | 8 |
| 216 | `freedfrida` | Freed Frida | native | Y | Y | Y | Y | Y | Y | Y | Y | Y | 8 |
| 217 | `contresens` | Contre-Sens | native | Y | Y | Y | Y | Y | Y | Y | Y | Y | 8 |
| 218 | `sprotomidnightfx` | SprotoMidnightFX | native | Y | Y | Y | Y | Y | Y | Y | Y | Y | 8 |
| 219 | `mildtacos` | mildtacos | native | Y | Y | Y | Y | Y | Y | Y | Y | Y | 8 |
| 220 | `sprotosurvivor` | Sproto Survivor | native | Y | Y | Y | Y | Y | Y | Y | Y | Y | 8 |
| 221 | `d86` | D86 | native | Y | Y | Y | Y | Y | Y | Y | Y | Y | 8 |
| 222 | `cantankerous` | Can Tankerous | native | Y | Y | Y | Y | Y | Y | Y | Y | Y | 8 |
| 223 | `autistophrenicsprotagonist` | Autistophrenic Sprotagonist | native | Y | Y | Y | Y | Y | Y | Y | Y | Y | 8 |
| 224 | `sprotolg` | Sproto LG | native | Y | Y | Y | Y | Y | Y | Y | Y | Y | 8 |
| 225 | `kerrieanne` | Kerrie Anne | native | Y | Y | Y | Y | Y | Y | Y | Y | Y | 8 |
| 226 | `yusuf` | Yusuf | native | Y | Y | Y | Y | Y | Y | Y | Y | Y | 8 |
| 227 | `bobdobbs` | Bob Dobbs | native | Y | Y | Y | Y | Y | Y | Y | Y | Y | 8 |
| 228 | `gluttony` | GLUTTONY | native | Y | Y | Y | Y | Y | Y | Y | Y | Y | 4 |
| 229 | `slakesly` | Slakesly | native | Y | Y | Y | Y | Y | Y | Y | Y | Y | 8 |
| 230 | `jameskaminski` | James Kaminski | native | Y | Y | Y | Y | Y | Y | Y | Y | Y | 8 |
| 231 | `86gwei` | 86.gwei | native | Y | Y | Y | Y | Y | Y | Y | Y | Y | 8 |
| 232 | `sidelinereferee` | The Sideline Referee | native | Y | Y | Y | Y | Y | Y | Y | Y | Y | 8 |
| 233 | `zebracorn` | Zebracorn | native | Y | Y | Y | Y | Y | Y | Y | Y | Y | 8 |
| 234 | `zakarum` | Zakarum | native | Y | Y | Y | Y | Y | Y | Y | Y | Y | 8 |
| 235 | `bgbadger` | BGBadger | native | Y | Y | Y | Y | Y | Y | Y | Y | Y | 8 |
| 236 | `stonedalabamahuman` | StonedAlabamaHuman | native | Y | c | Y | Y | Y | Y | Y | Y | Y | 8 |
| 237 | `duo` | candles | pair | Y | Y | Y | - | - | - | Y | Y | Y | 4 |
| 238 | `sproto282` | hly3 | pair | Y | Y | Y | u | u | u | Y | Y | Y | 8 |
| 239 | `sproto704` | bill and John | pair | Y | Y | Y | u | u | u | Y | Y | Y | 8 |
| 240 | `sproto832` | Frog and Tonic | pair | Y | Y | Y | u | u | u | Y | Y | Y | 8 |
| 241 | `sproto1499` | Dancing Partners | pair | Y | Y | Y | u | u | u | Y | Y | Y | 8 |
| 242 | `sproto1625` | schizos | pair | Y | Y | Y | u | u | u | Y | Y | Y | 8 |
| 243 | `sproto2010` | Tartarian Soldiers | pair | Y | Y | Y | u | u | u | Y | Y | Y | 8 |
| 244 | `sproto2075` | Twinners | pair | Y | Y | Y | u | u | u | Y | Y | Y | 8 |
| 245 | `sproto2210` | Suburban Couple | pair | Y | Y | Y | u | u | u | Y | Y | Y | 8 |
| 246 | `sproto2344` | Sproto #2344 | pair | Y | Y | Y | u | u | u | Y | Y | Y | 8 |
| 247 | `sproto3181` | 10 Inu | pair | Y | Y | Y | u | u | u | Y | Y | Y | 8 |
| 248 | `sproto3224` | Comedy Club | pair | Y | Y | Y | u | u | u | Y | Y | Y | 8 |
| 249 | `sproto3235` | Cyclops and Joey | pair | Y | Y | Y | u | u | u | Y | Y | Y | 8 |
| 250 | `gryph` | gryph | pair | Y | Y | Y | u | u | u | Y | Y | Y | 8 |
| 251 | `godmod3d` | GodMod3D.eth | pair | Y | Y | Y | u | u | u | Y | Y | Y | 8 |
| 252 | `nosmileclown` | 𝕹𝖔𝖘𝖒𝖎𝖑𝖊𝖈𝖑𝖔𝖜𝖓 | pair | Y | Y | Y | u | u | u | Y | Y | Y | 8 |
| 253 | `zepump` | H.E. ZEPUMP | pair | Y | Y | Y | u | u | u | Y | Y | Y | 8 |
| 254 | `peterpan` | 0xPeterPan | pair | Y | Y | Y | u | u | u | Y | Y | Y | 8 |
| 255 | `solanadelray-duo` | Solana Del Ray | pair | Y | Y | Y | u | u | u | Y | Y | Y | 8 |
| 256 | `twinnyneutron` | twinny neutron | pair | Y | Y | Y | u | u | u | Y | Y | Y | 8 |

</details>

The table was produced from `window.MANIFEST` and each fighter's `native.json`: a state counts as `Y` when the clip named in `authoredPose` (or the pair action in `pairLayout`) exists, and walk counts distinct frame rectangles among frames 32-39 (returning fighters were not counted this way and are shown as 8).
