# Bosses and boss effects (audit rows 1-4)

Back to the [index](../2D-ART-PROMPTS.md). Paste the **sprite lock** from the index (section 1.3) first in
every message, then the prompt below with its `{VARIABLES}` filled from the boss table.

## Boss variable table

Machine names, pilots and accents are from `public/js/manifest.js`; archetype is `stage index % 4` over
`['gunner','charger','summoner','bomber']` (`sim.js` `BOSS_ARCHETYPES`). Looks were read from the shipped
idle cels (row 0, column 0 of each sheet); palettes were measured from those cels (median-cut, darkest
ink dropped) and are approximate: **the attached sheet wins**. All boss art faces **left**.

| # | `{KEY}` | `{MACHINE}` P1 / P2 | Arch. | `{PILOT}` (cockpit face, keep exactly) | `{LOOK_P1}` | `{LOOK_P2}` | `{PALETTE}` P1 / P2 (measured) | Accent | `{KEY_COLOUR}` |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 01 | `01-marina-bront` | Abyssal Salvager / Magnetic Crusher | gunner | Bront: blue sproto face, red head and cheeks, yellow eyes | Round dark-navy iron diving hull, brass rivets and pipes on the back, lifting ring on top, big round porthole cockpit, blue-lit joints, stubby legs, front arm ends in a heavy grapple-hammer | Same diving hull, bulkier, extra pipe cage, front arm carries two big round magnet discs with yellow stripes, square back pack | `#16172a #27273d #53557e #43394a #877787 #cdb788` / `#2e304c #555372 #483e4e #b0a07d` | `#3a7bd5` | `#FF00FF` |
| 02 | `02-last-light-vela` | Wrist Axe Walker / Twin Axe Press | charger | Vela: small blue sproto, red mouth | Upright steel-blue and racing-green walker, tall vented back box, octagonal glass cockpit, double-bladed axe heads fixed at both wrists | Low four-legged green and steel press, cockpit slung low in front, two axe arms raised, one high over the hull | `#012e29 #b2cfcf #55a0a6 #375b78 #0b5c4b #4e7490` / `#90b9d2 #076549 #476c89 #012d29 #ccdfc6` | `#b04fd8` | `#FF00FF` |
| 03 | `03-mudline-crapto` | Trench Excavator / Canister Gantry | summoner | Crapto: blue sproto, yellow eyes | Low, wide plum-grey gunmetal digger, yellow-black hazard stripes, excavator blade at ground level in front, maroon canister drums with gold caps on the back, octagonal cockpit | Tall gantry walker on long legs, six maroon canisters racked on top, a grabber claw holding one canister | `#6f6184 #32162d #3c314a #534055 #e9cf88 #c39e7d` / `#3b1736 #4a3850 #565788 #ad9598 #e6c876` | `#7a6a3a` | `#00FF00` |
| 04 | `04-ranch-zephyr` | Cursed Lantern / Haunted Harvest | bomber | Zephyr: blue sproto, red mouth | Thin purple-iron walker, toxic-green fluid tank on the back, a small jack-o'-lantern hanging from the front hand | Bulkier purple machine, green-barrelled cannon arm, a big carved pumpkin with green eyes held at the hip | `#5a1c45 #6c4168 #372d39 #2d1a2c #899843 #3c4c8e` / `#49204b #564374 #321930 #966f3f #8c3442` | `#e07a26` | `#00FFFF` |
| 05 | `05-neon-sproto102` | Ceramic Railwalker / Aegis Foundry | gunner | The Collector: fuzzy blue sproto, big red grin, yellow face | Crimson and cream ceramic armour, black joints, large octagonal cockpit on top, long rail cannon arm pointing forward, small yellow lamps | Wide four-legged crimson and cream tank, twin rail cannons stacked forward, cockpit centred | `#8c0d23 #1f2a43 #eecfa3 #aaa1a0 #894c51 #fbecad` / `#252f46 #960f25 #f6e4d1 #a39a99 #f2d76e` | `#22c3c9` | `#FF00FF` |
| 06 | `06-circuit-rune` | Relay Breaker / Twinblade Ram | charger | Rune: blue sproto, red mouth | Navy and white knight mecha, red chevron marks, a long straight sword in the front hand, tall red-striped rectangular shield on the rear arm | Bulkier navy and white with huge shoulder plates, a sword in each hand | `#3a496c #b9b3bf #13213c #6b7599 #eeeae7` / `#3d5380 #202b47 #b9b3c0 #807b8b #eeeaea` | `#4fd86a` | `#FF00FF` |
| 07 | `07-moonkeep-bigswole` | Gatebreaker / High Citadel | summoner | Big Swole: spiky blue sproto, red mouth | Lavender-grey castle-stone iron, ribbed tower shield on the rear arm, square hammer fist in front, violet glow slits | Castle-turret shoulders with spikes and violet crystal spires, two hammer fists, violet glow slits | `#79669c #252245 #b9a1bd #5d4b7c #343267` / `#816a9c #362254 #b9a0bd #5f4c7e #45396a` | `#8a8fb8` | `#00FF00` |
| 08 | `08-crown-alpha777` | Relay Bomb Loader / Jewel-Joust Rig | bomber | Alpha 777: green-haired sproto, red mouth | Grey-black box hull with pale lime-yellow hazard trim, three cone-nosed warheads racked on the back, claw arm holding a bomb, tall bent legs | Same hull, a long lance-drill arm with a lime collar instead of the claw | `#b5a185 #675c64 #eadea4 #2c2e4b` / `#231e3d #dccab0 #454855 #b5a693 #f2f497` | `#e8c43a` | `#FF00FF` |
| 09 | `09-hatchery-highsproto` | Incubator Grabber / Brood Capture Rig | gunner | High Sproto: blue face, yellow crown-hair, red mouth | Cream and teal armour with orange-red vents, two orange glass incubator tanks on the back, big C-shaped grabber claw in front, a small hanging claw tool | Twin big pincer claws, wing-like cream shell plates, orange tanks | `#013335 #fae0c2 #cec4b1 #1b7983 #6b7979 #a32e20` / `#3a7b81 #013f40 #b59581 #fae8d3 #f4d1ac` | `#d85a8a` | `#FF00FF` |
| 10 | `10-verse-sprotosales` | Scythe Duelist / Portal Interceptor | charger | Sprotosales: yellow-haired sproto, blue face, red mouth, white shirt | Dark crimson armour, brass joints and amber lights, an arched pipe loop over the cockpit, one curved scythe blade arm | Larger crimson frame, two scythe arms raised high | `#51102a #832333 #523d4b #352532 #ad7661 #ecc983` / `#342836 #460f29 #762e3b #7e525f #ebc88b` | `#6a5cff` | `#00FF00` |
| 11 | `11-rooftop-sproto1668` | Rooftop Stalker / Raptor Siege Rig | summoner | Goldie: yellow spiky hair, blue face | Lean insectoid raptor rig, sage-green shell plates with plum mechanics and spikes, magenta-violet glow joints, thin clawed digitigrade legs, a claw hanging on a chain | Crouched, wider spiked shell, bigger claws | `#d9dfa7 #9d5f7d #441a36 #603d52 #a596a2 #801877` / `#9a597a #d1daad #5c4051 #451836 #781b6b` | `#ff6a3a` | `#00FFFF` |
| 12 | `12-codebreak-sproto3106` | Warrant Mecha / Summit Lockdown | bomber | Sheriff: red face, red bandana | Slim black and gold coat-mecha, long coat tails, blue glowing core tubes, yellow crested head, raised fist | Heavy black and gold frame, twin exhaust stacks, huge fists, blue core tubes | `#373245 #745443 #fec83f #cb9045 #c1c682` / `#5b5365 #fdaf08 #4e242b #af7532 #fdcc4f` | `#3affc8` | `#FF00FF` |
| 13 | `13-last-call-sprotelbitcoin` | Sprotel Bitcoin jukebox / Blue Marlin Mecha | bar | Sprotel: smiling blue pilot, yellow eyes, red nose and lips, Santa hat, yellow shirt, red seat and joysticks (`art/sprotel-bitcoin/standing-transformation.json`) | Tall lean turquoise and gold jukebox mecha, open round cockpit | Cobalt-blue and silver upright marlin: long bill, dorsal sail, pectoral fin, segmented crescent tail | `#0c6179 #5f5759 #e8a60d #613925 #66959b #eacc73` / `#0e245b #a099a5 #1056c6 #5c5862 #d6cccb` | `#24d8df` | `#FF00FF` |

Note: `docs/cutscene-art/STYLE_GUIDE.md` describes the Ceramic Railwalker (05) as "pale ceramic and cyan";
the shipped sheet is crimson and cream. Sprite prompts follow the sheet.

## Shared geometry (rows 1 and 2)

Every registered action clip today uses the reviewed padded layout from
`docs/authored-sprite-playback.md`: **330x330 cel, anchor `[165,261]`, `coreRect` `[55,55,220,220]`**.
The core holds the body at exactly the scale of the 220 px legacy cel (feet at y 206 of the core); the
padding is room for long weapon strokes, flashes and debris. Two 330 cels per row would not fit; the
packer writes pages of at most 24 unique cels, 8 columns.

In a 512 px ChatGPT cell this is: core square x 85-426, y 85-426; **feet line y 405, centred x 256**.

## Template T1: boss action sheet

Used by row 1 (`dead`) and row 2 (every other action). Fill `{ACTION}` and `{FRAME_1}`..`{FRAME_4}`
from the action blocks below.

```text
Subject: {MACHINE}, the phase {PHASE} form of the stage {NN} boss in Sproto Coop Battle, drawn exactly as in the attached sheet: {LOOK}. The cockpit shows {PILOT}, drawn exactly as on the sheet, same size and same place in the glass in every frame.
View: strict side view, the machine faces LEFT: its front, cockpit window and weapon arm toward the left edge, the same three-quarter tilt and camera as the attached standing cel.
Sheet: one 1024x1024 image, an invisible 2x2 grid of four 512x512 cells, four frames of ONE continuous action in reading order (top left, top right, bottom left, bottom right). In every cell the body stays inside the central 340x340 square, centred, with the feet planted on the same horizontal line 405 px from the top of the cell, exactly as large as the attached standing cel scaled up. Only a weapon, a muzzle flash, smoke or a thrown part may reach into the outer margin, and nothing touches a cell edge.
Action: {ACTION}.
Frame 1: {FRAME_1}
Frame 2: {FRAME_2}
Frame 3: {FRAME_3}
Frame 4: {FRAME_4}
Mechanical motion only: rigid armour plates, visible hinges and pistons, no rubbery bending, no liquid morph, no motion blur.
Colors to hold: {PALETTE}, outline #14121c, accent glow {ACCENT}.
```

Attach for every T1 chat: the phase sheet `public/assets/bosses/{KEY}-p{PHASE}.webp`, cropped to the
standing cel (row 0, column 0) plus the legacy row for the same action (table in row 2); the other
phase's standing cel only if the action happens during the change; any already accepted clip of the same
boss phase.

## Row 1: boss death animation, stages 1-12

- **Purpose:** every boss defeat on stages 1-12. Phase 2 has no `dead` action; today the standing cel
  blinks and sinks (`render-fx.js:1053`, `1106`, `1174`) while `sim.js` throws generic booms.
- **Images:** 2 per boss (frames 1-4, then 5-8), 24 in all. Phase 2 only (a boss dies in phase 2).
- **Attach:** `public/assets/bosses/{KEY}-p2.webp` (standing cel and row 6/7 special cels); for the
  explosion look `public/assets/bosses/01-marina-bront-p2-projectiles.png` rows 6-7 (accepted death FX).
- **Prompt:** T1 with `{PHASE}` = 2, `{LOOK}` = `{LOOK_P2}` and these blocks. Sheet A:

```text
Action: the machine is destroyed and collapses where it stands; it does not walk or fly.
Frame 1: the final hit lands: the whole frame jolts backward a little, a bright {ACCENT} crack flash at the chest seam, cockpit glass cracks, the pilot face unchanged.
Frame 2: buckle: the front leg's knee joint gives, the weapon arm drops and swings down, two armour plates spring loose on short arcs, sparks and thin dark smoke from the joints.
Frame 3: the hull sags forward and down toward the left, one knee touching the ground line, small orange-and-{ACCENT} explosions at the shoulder and hip, a loose plate falling.
Frame 4: the machine leans further, both knees on the ground line, the weapon arm lying flat in front, the cockpit glass dark and cracked, heavier smoke.
```

Sheet B (attach sheet A's accepted frames as well):

```text
Action: continuation of the same collapse; start exactly where the attached frame 4 ends.
Frame 5: the hull tips over onto its front, a final larger explosion burst behind it in orange and {ACCENT}, plates and bolts thrown out.
Frame 6: the burst fades into dark smoke, the hull now low and spread out on the ground line, one leg sticking up.
Frame 7: settling: the wreck slumps flatter, last sparks, thin smoke rising.
Frame 8: final held frame: a heap of dark iron and loose plates on the ground line, cockpit glass dark, no fire, a few wisps of smoke; every part still recognisably this machine's armour and colors.
```

- **Per-frame timing (proposed):** `ticks [6,6,8,10,12,14,16,79]` (sum 151, `docs/authored-sprite-playback.md`:
  "death has 151 simulation ticks"; the last cel holds until the owner is removed). The repo gives no
  frame count; 8 is proposed so the fall reads at 60 Hz.
- **Output spec:** eight 330x330 cels, anchor `[165,261]`, `coreRect` `[55,55,220,220]`, facing left,
  transparent. Raw sheets: `art/bosses/{KEY}/p2/dead-sheet-a.png`, `-b.png`; cels
  `art/bosses/{KEY}/p2/dead-01.png`..`-08.png`. Pack with
  `python3 tools/pack-sprite-clips.py <spec.json> public/assets/bosses/actions/{KEY}/phase-2 <provenance.json>`
  (spec: `id`, `assetPrefix`, `cell` `[330,330]`, `anchor` `[165,261]`, `coreRect`, `clips.dead.frames`),
  then merge the clip into `CoopBossTransformations.animations.bosses['{KEY}'].phases[1].actions.dead`.
- **Code:** none (the selector already asks for `dead`, `boss-action-selection.js:21-22`). The generic
  `boom` effects keep playing on top.
- **Accept:**
  - [ ] Frame 1 matches the phase-2 standing cel in size, parts and pilot; feet on the anchor.
  - [ ] Collapse stays in place (no sliding), falls toward the left (the front).
  - [ ] Frame 8 is a wreck of this machine, dark glass, readable as "dead" when held.
  - [ ] Nothing touches the 330 cel edge; transparent background; no ground, shadow or text.
  - [ ] Looks right mirrored (right-facing boss).

## Row 2: authored boss action clips

- **Purpose:** every boss fight, stages 1-12. 169 clips are missing; the legacy rows play instead
  (`bossPose`, complete but short), so this is polish, not a blocker. The audit's safer first batch is
  `spread`, `homing` and `summon` (missing everywhere). Charge clips may never be reached by non-charger
  bosses (only 02, 06 and 10 charge regularly); confirm with the owner before making them.
- **Images:** one T1 sheet per clip, except the three charge clips, which share one sheet: 125 images.
- **Code:** none. Missing clips keep falling back to the legacy rows.

### Missing clips (audit, N1)

| Boss | Phase 1 missing | Phase 2 missing |
| --- | --- | --- |
| 01 | walk, spread, homing, charge*, sweep | lane, spread, homing, charge*, sweep |
| 02 | walk, lane, spread, homing, charge* | lane, spread, homing, charge*, sweep |
| 03 | walk, lane, spread, homing, charge*, summon | lane, spread, homing, charge*, sweep, summon |
| 04 | spread, homing, charge*, sweep | lane, spread, homing, charge*, sweep |
| 05 | walk, lane, spread, homing, charge* | lane, spread, homing, charge*, sweep |
| 06 | walk, lane, spread, homing, charge* | lane, spread, homing, charge*, sweep |
| 07 | walk, lane, spread, homing, charge*, summon | lane, spread, homing, charge*, sweep, summon |
| 08 | walk, spread, homing, charge*, sweep | lane, spread, homing, charge*, sweep |
| 09 | walk, lane, spread, homing, sweep | lane, spread, homing, charge*, sweep |
| 10 | walk, lane, spread, homing, sweep | lane, spread, homing, charge*, sweep |
| 11 | walk, lane, spread, homing, charge*, summon | lane, spread, homing, charge*, sweep, summon |
| 12 | walk, lane, spread, homing, charge* | lane, spread, homing, charge*, sweep |

`charge*` = `charge-windup`, `charge-rush`, `charge-brake` (one sheet). Phase 2 `walk`, `signature` and
`special` already exist for every boss.

### Action blocks, legacy reference row and timing

Legacy rows are from `render-fx.js` `bossPose`; attach that row of the phase sheet (220 px cels, 4
columns). Ticks are **proposed** from the accepted clips (walk `[9,9,9,9]`, lane `[30,8,6,19]` and
`[30,8,8,9]`, sweep `[36,6,8,11]`, charge windup `[24]`/`[36]`, rush `[7,7]`, brake `[5]`). Fire actions
release at ticks 30, 38 and 46 (`docs/authored-sprite-playback.md`), so frame 1 must hold until 30.

| Action (clip name) | Legacy row to attach | Loop | Ticks (proposed) | Block for T1 |
| --- | --- | --- | --- | --- |
| `walk` | row 0, columns 0-2 | yes | `[9,9,9,9]` | **Action:** heavy mechanical walk cycle, moving left, loops seamlessly. **F1:** contact, front (left) foot planted forward, rear foot back. **F2:** passing, weight over the rear leg, front leg lifted and swinging forward, hull 4 px lower. **F3:** contact, rear foot now forward and planted, other foot back. **F4:** passing, the other leg lifted, hull 4 px lower. Arms and weapon swing slightly opposite to the legs. |
| `lane` (row 1) | row 1, columns 0-2 | no | `[30,8,8,13]` | **Action:** aimed straight shot along the floor lane with the main weapon. **F1:** wind-up: weapon arm raised level, aimed left, braced stance, a small {ACCENT} charge glow at the muzzle. **F2:** first shot: bright muzzle flash at the weapon tip, arm kicked back by recoil. **F3:** second shot: same aim, a smaller flash, smoke curl. **F4:** recovery: arm lowering, smoke fading, back toward the standing pose. |
| `spread` (row 2) | row 2, columns 0-2 | no | `[30,6,8,15]` | **Action:** fan volley: the machine fires a spread of shots in a fan toward the left. **F1:** wind-up: hull turned slightly up, launcher or arm raised at 20 degrees, ports glowing {ACCENT}. **F2:** release: wide fan-shaped muzzle flash from several ports at once, hull jolted back. **F3:** follow-through: ports smoking, arm sweeping down through the fan. **F4:** recovery to standing. |
| `homing` (row 3, missile) | row 3, columns 0-2 | no | `[30,6,8,15]` | **Action:** missile launch: a homing missile leaves a pod or the weapon arm and climbs left. **F1:** pod or hatch on the shoulder or back opens, missile nose visible, warning glow {ACCENT}. **F2:** launch: exhaust flash and smoke puff at the pod, the missile just clear of it heading up-left (missile small, inside the cell). **F3:** pod smoking, hatch starting to close, missile gone. **F4:** hatch shut, back to standing. |
| `charge-windup`, `charge-rush`, `charge-brake` (one sheet) | row 4, columns 0-2 | rush only | windup `[24]` (`[36]` for chargers 02, 06, 10), rush `[7,7]`, brake `[5]` | **Action:** charge attack, three clips on one sheet. **F1 (windup):** crouched low, braced, weapon forward, exhaust vents glowing, ready to dash left. **F2 (rush A):** full-speed lunge left, body tilted forward, front foot reaching, speed-line dust at the feet. **F3 (rush B):** same lunge, other leg forward, so F2 and F3 loop as a run. **F4 (brake):** skidding stop, rear leg dragged, body leaning back, sparks at the feet. |
| `sweep` | row 5, columns 0-2 | no | `[36,6,8,11]` | **Action:** rear sweep: the machine attacks the space behind it. **F1:** warning: twists at the waist, weapon arm drawn back to the right side, hull leaning forward. **F2:** strike: the arm or tail sweeps fast across the rear (right side) in a wide arc, a {ACCENT} arc flash. **F3:** follow-through past the back, debris kicked up. **F4:** recovery, turning back to face left. |
| `summon` (03, 07, 11) | row 7, columns 1-2 | no | `[4,4,4,15]` (window is `su` 0-26) | **Action:** summon call: the machine calls two Shadow Sprotos. **F1:** straightens and raises the weapon arm high. **F2:** a pulse of purple-magenta light rings out from the cockpit and the hull speaker. **F3:** the arm slams down, the ring widens and fades. **F4:** settles back into a guarded standing pose. No Shadow Sprotos drawn in the frame. |

- **Output spec:** four 330x330 cels per clip (charge: 1 + 2 + 1), anchor `[165,261]`, `coreRect`
  `[55,55,220,220]`, left-facing, transparent. Raw: `art/bosses/{KEY}/p{PHASE}/{ACTION}-sheet.png`;
  cels `{ACTION}-01.png`... Pack with `tools/pack-sprite-clips.py` into
  `public/assets/bosses/actions/{KEY}/` (phase 1) or `.../{KEY}/phase-2/` (phase 2), as the existing
  `bront-p1-pressure-lane-*.webp` and `phase-2/bront-p2-magnet-crush-*.webp`. Registry:
  `phases[PHASE-1].actions['{ACTION}']`, `loop: true` for `walk` and `charge-rush`.
- **Accept:**
  - [ ] Frame 1 overlays the legacy standing cel at 50% with matching body size, cockpit and feet.
  - [ ] Feet on the anchor in every frame (rush frames may lift one foot).
  - [ ] Weapon, pilot and colours match the phase sheet; nothing invented (no extra guns or limbs).
  - [ ] Fire frame 1 is a clear wind-up that can be held for 30 ticks.
  - [ ] `walk` and the rush pair loop without a pop.
  - [ ] Transparent, no ground, no shadow, nothing touches the 330 cel edge; reads mirrored.

## Row 3: boss hurt, death and homing effect clips

- **Purpose:** hit-flash overlay on the boss (`hurt`), the boss explosion overlay (`death`) and the
  homing missile (`homing`), from `public/js/boss-fx-selection.js`.
- **Missing (31):** `hurt` P1 on all 12 bosses; `hurt` and `death` P2 on 02, 03, 05, 07, 08, 09, 10,
  11; `homing` P1 on 02, 06, 10.
- **Images:** one 2x2 sheet per clip, 31.
- **Attach:** the boss's phase sheet (standing cel); its current projectile sheet
  (`public/assets/bosses/{KEY}-p{PHASE}-projectiles.png` or its `effects/` page); as the house example of
  hurt and death, `public/assets/bosses/01-marina-bront-p2-projectiles.png` cropped to rows 6-7 (96 px
  rows; hurt = cracked armour disc, accent starburst, ring swipe, settle; death = small core, big
  accent burst, scattering plates, last debris).

### Template T2: boss FX sheet

```text
Subject: a small combat effect for {MACHINE} (stage {NN} boss, phase {PHASE}) in Sproto Coop Battle, built from this machine's own armour shapes and its accent color {ACCENT}, in the same pixel style as the attached effect sheet.
Sheet: one 1024x1024 image, an invisible 2x2 grid of four 512x512 cells, four frames in reading order. Each effect is centred in its cell and fits inside the central 440x440 area; nothing touches a cell edge. Same scale across all four frames.
Effect: {EFFECT}.
Frame 1: {FRAME_1}
Frame 2: {FRAME_2}
Frame 3: {FRAME_3}
Frame 4: {FRAME_4}
Colors to hold: {PALETTE}, accent {ACCENT}, outline #14121c, one hot white #ffffff core at most.
```

| Clip | Ticks (repo) | Block |
| --- | --- | --- |
| `hurt` | `[2,1,1,2]` (as every accepted hurt clip) | **Effect:** hit flash overlay drawn on the boss's chest when it is struck. **F1:** a round armour plate or hatch of this machine, cracked, thin {ACCENT} cracks glowing. **F2:** a spiky {ACCENT} starburst flash around the plate, white-hot centre. **F3:** a curved {ACCENT} swipe ring around the plate, flash gone. **F4:** the plate alone, one faint {ACCENT} crack line, settling. |
| `death` | `[38,38,38,37]` (sum 151) | **Effect:** the boss's final explosion overlay. **F1:** a small armour core glowing with {ACCENT} lines, about one third of the cell. **F2:** a big cloud-shaped burst of {ACCENT} and pale yellow, the core at its centre, filling most of the cell. **F3:** the core split into four armour pieces flying outward with {ACCENT} edges. **F4:** three or four small dark debris chunks, nearly gone. |
| `homing` (P1 02, 06, 10) | `[4,4,4,4]` loop | **Effect:** this machine's homing missile in flight, travelling LEFT (nose on the left, exhaust on the right). **F1:** missile body in this machine's armour colors, a {ACCENT} glowing nose or eye, short exhaust flame. **F2:** same missile, exhaust longer, small smoke puffs trailing right. **F3:** missile, flickering {ACCENT} energy arcs along the body. **F4:** same as F2 with the smoke shifted. Same missile size and position in all four frames. |

- **Output spec:** 96x96 cels, anchor `[48,48]`, transparent, at most 64 frames per clip, pages at
  most 2048 px and 8 MiB decoded (`docs/authored-boss-effects.md`). **Proposed** pages: P1
  `public/assets/bosses/effects/{KEY}-p1-hurt.png` (384x96) or `-p1-hurt-homing.png` (384x192, hurt row 0,
  homing row 1) for 02, 06, 10; P2 `public/assets/bosses/effects/{KEY}-p2-hurt-death.png` (384x192, hurt
  row 0, death row 1). Add a content hash to the name the way the existing `effects/` files do. Registry
  entries `phases[i].fx.hurt|death|homing` with `cell [96,96]`, `anchor [48,48]`, `frameTicks`, `pages`
  (`src`, `columns 4`, `rows`, `frames 4`, `firstCell`). Raw: `art/bosses/{KEY}/p{PHASE}/fx-{clip}-sheet.png`.
- **Code:** none (registry data only). A missing hurt or death clip adds no overlay today.
- **Accept:**
  - [ ] Reads at 96 px and at game size (homing draws at 68 px).
  - [ ] Uses the boss's own armour shapes and accent, not a generic explosion.
  - [ ] Homing missile points left, same size in every frame, loops.
  - [ ] Transparent; centred; no text.

## Row 4: Sprotel Bitcoin transformation clip (stage 13)

- **Purpose:** the eight-second jukebox-to-marlin change at half health on the Last Call Bar. Today
  `CoopBossMorph.sprotel` warps between 16 keys taken from the phase-1 sheet (rows 9-10) with a
  displacement field (`boss-morph.js:180-188`).
- **Approach (proposed):** keep the 16 accepted mechanical keys that already exist as source art
  (`art/sprotel-bitcoin/p1/hf-standing-master.png`, `hf-standing-a.png`, `-b.png`, `-c.png`, four keys each,
  order in `tools/pack-sprotel-bitcoin.py` `STANDING_KEYS`) and have ChatGPT draw only the in-betweens.
  Sequence: the shipped P1 standing cel, the 16 keys, the shipped P2 standing cel = 18 keys, 17 gaps,
  4 in-betweens per gap = 68 generated frames, **86 frames** in all.
- **Images:** 17 (one 2x2 sheet per gap).
- **Attach per chat:** the two keys that bound the gap, each as its own cropped image (key cells are
  2048 px in the 4096 sources; the endpoints are row 0, column 0 of
  `public/assets/bosses/13-last-call-sprotelbitcoin-p1.webp` and `-p2.webp`, which face left: mirror them
  horizontally before attaching so every reference faces right like the keys); the P1 and P2 standing
  cels for identity.
- **Prompt (T3), modelled on the accepted `hf-standing-c` prompt:**

```text
Subject: Sprotel Bitcoin's boss mecha in Sproto Coop Battle during its standing transformation from a tall turquoise and gold jukebox robot into a cobalt-blue and silver upright marlin robot. Reference 1 is the START pose of this step. Reference 2 is the END pose of this step.
Sheet: one 1024x1024 image, an invisible 2x2 grid of four 512x512 cells, reading order top left, top right, bottom left, bottom right. Draw only four evenly spaced intermediate stages at 20%, 40%, 60% and 80% between the two references. Do not repeat either reference and do not jump ahead.
Locked in every cell: the camera, the scale, the facing (exactly as the references), the whole actor visible with generous margin (bill, fins, tail and feet included), feet or tail base on the same line 480 px from the top of the cell, and the OPEN cockpit at the same point with the same smiling blue pilot: yellow eyes, red nose and lips, Santa hat, yellow shirt, red seat and joysticks, identical and unobscured.
Motion: {STEP} Each cell differs from the previous one by a small progressive movement of rigid hinged plates, telescoping joints and interlocking segments. Tall and lean proportions, never chunky. No magical liquid morph, dissolve, shrink, smoke, explosion, motion blur or horizontal swimming.
Colors to hold: turquoise #0c6179 and #66959b, gold #e8a60d and #eacc73, cobalt #0e245b #1056c6 #042fa5, silver #a099a5 #d6cccb, dark metal #5f5759, outline #14121c.
```

`{STEP}` per gap (keys in `STANDING_KEYS` order; the accepted source prompts describe each stage):

| Gap | From key | To key | `{STEP}` |
| --- | --- | --- | --- |
| 1 | P1 standing cel | master 0 | Settle from the in-game idle into the reference standing pose; legs planted, arms relaxing. Almost no change. |
| 2-6 | master 0, a0, a1, a2, a3 | a0, a1, a2, a3, master 1 | Shoulder covers hinge open and rotate back to reveal folded silver-blue fin panels; forearms telescope up beside the cockpit; knees bend inward; shin covers slide away; the two lower legs curl back and interlock into one segmented tail. |
| 7-11 | master 1, b0, b1, b2, b3 | b0, b1, b2, b3, master 2 | Helmet side covers hinge back; a silver snout telescopes upward into a narrow marlin bill; cobalt head armour emerges; silver side armour wraps around the cockpit; dorsal blades open one by one; gold shoulder plates fold away. |
| 12-16 | master 2, c0, c1, c2, c3 | c0, c1, c2, c3, master 3 | Already a marlin: tail joints rotate one at a time, opening the tail loop into the final crescent fork; dorsal sail and pectoral fin slide a few degrees and lock flush; bill stays upright. |
| 17 | master 3 | P2 standing cel | Final lock-in to the in-game marlin idle: fins and sail settle, tail crescent aligns, nothing new appears. |

Key cells: `master` = `art/sprotel-bitcoin/p1/hf-standing-master.png` cells 0-3, `a`/`b`/`c` =
`hf-standing-a.png`, `-b.png`, `-c.png` cells 0-3 (2x2, reading order). The keys are drawn facing
**right**; the packer mirrors them. Generate the in-betweens facing right too, so they match the
references, and mirror them the same way.

- **Cell size conflict.** `docs/authored-boss-transformations.md` and `tools/pack-boss-transform.py`
  default to 220x220 with anchor `[110,206]`, but Sprotel's actor cels are **176 px** with foot `[88,165]`
  (`manifest.js` `actorCell 176`, `actorFoot 165`; `tools/pack-sprotel-bitcoin.py` `CELL, FOOT = 176, 165`).
  The packer requires the first and last frame to equal the accepted standing cels byte for byte, and
  those are 176 px. **Picked: 176x176, anchor `[88,165]`.** The packer accepts any `cell`/`anchor`; the
  transform player scales a cel by `extent / max(w, h)`, so a 176 cel draws at the same 243 px as the
  standing actor.
- **Frame count conflict.** The twelve other clips use 160 frames x 3 ticks; the tool only requires
  durations that total 480 ticks. **Picked (proposed): 86 frames**, 50 frames of 6 ticks and 36 of 5
  (480). Parity with the others (160 x 3) would need about 36 more in-betweens (9 more sheets).
- **Output spec:** 86 cels, 176x176, anchor `[88,165]`, facing left after mirroring, transparent
  padding at every edge. Place each in-between with the same cockpit-anchored fit that
  `actor_frame()` in `tools/pack-sprotel-bitcoin.py` uses for the keys, so pilot and feet do not jump. Frame 1 =
  P1 sheet row 0 column 0, frame 86 = P2 sheet row 0 column 0, copied, not generated. Raw sheets:
  `art/sprotel-bitcoin/p1/transform-gap-NN.png`. Pack:
  `python3 tools/pack-boss-transform.py <spec.json> public/assets/bosses/transformations --registry public/js/boss-transformations.js`
  with `"cell": [176,176]`, `"anchor": [88,165]`, `"columns": 8`, `"pageFrames": 40`, both `endpoints`.
- **Code change needed (not made):** `drawBossTransform` in `public/js/render-fx.js` (about lines
  1114-1131) handles the bar boss (`attacks === 'bar'`) first and returns before it looks at
  `CoopBossTransformations.clips`, so a registered Sprotel clip would never play. The registered-clip
  branch has to run before the bar branch (or the bar branch has to check for a clip). Then refresh the
  byte budgets and run `tests/browser-sprotel-bitcoin.cjs`. The audit and inventory expected "likely no
  code change"; reading the draw path says otherwise.
- **Accept:**
  - [ ] Cockpit and pilot fixed in place across all 86 frames.
  - [ ] No frame repeats a key; motion between neighbours is small and mechanical.
  - [ ] Feet, then tail base, stay on one ground line; nothing touches the cel edge.
  - [ ] First and last frames are byte-identical to the standing cels (the packer checks).
  - [ ] Reviewed in both facings at native and game size (`docs/authored-boss-transformations.md`).
