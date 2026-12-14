# Playable fighters (audit rows 9-12)

Back to the [index](../2D-ART-PROMPTS.md). Paste the **sprite lock** (index section 1.3) first in every
message. Per-fighter values are in [fighter-variables.md](fighter-variables.md).

## Before you start

- **Pipeline.** The 211 native single fighters and the 20 paired teams are imported, pixel for pixel,
  from Sproto Fighter (`tools/import-native-fighters.py`, `tools/import-paired-fighters.py`, both read a
  Fighter checkout, default `../Sproto-Fighter`; then `tools/build-native-roster.py`,
  `tools/build-manifest.py`). I checked Fighter's `public/fighters/pose-atlas.json` at its `origin/main`
  (3ec67bce): **none of the clips Coop is missing exists there either.** So the new frames are drawn as
  Fighter source frames, registered in Fighter's pose atlas, and imported. Sproto Fighter has the same
  gaps in its own audit; make each frame once and use it in both games.
- **Source frame format (Fighter):** 256x256 transparent PNG, feet anchor **`[112,210]`**, facing
  **right**, the guard pose about 128 px tall (for example `nick` bounds `[83,82,167,210]`). Clip frames
  sit beside the existing ones (Fighter keeps clip frames under `public/fighters/events/<id>/`).
- **Legacy (row 10) frame format:** 128x128 cells, facing right, the foot point from the manifest
  (`[56..66,105]` for the six originals, `[64,108]` for the others), packed into `detail-N.webp` pages.
- **In a 512 px ChatGPT cell both formats work out the same:** feet on the line **420 px from the top**,
  about **224 px from the left** (legacy: 4 x the foot x), guard height about **256 px**. Shrink 2:1
  (native) or 4:1 (legacy) with nearest-neighbour.
- **No weapon, no projectile, no effect in fighter frames.** The game draws the weapon at the hand grip
  it measures from the art (`hands[]` in `native.json`, `coop.grip`), and draws shots and hit sparks
  itself. The leading hand is a closed fist that could hold a grip.
- **Clip lengths** (Fighter contract, and what Coop's `native.json` stores as `clips{name:[first,count]}`):
  `dash` 6, `jump` 6, `airKick` 6, `heavy` 8, `ranged` 8, `cast` 4, `recoil` 4, `special` 8. Play timing
  is Coop's (`render-fx.js authoredPose`: dash 14 ticks, jump 24, air attack 20, hit 17, special 36).

## Template F1: T-pose reference sheet (every humanoid subject)

One per fighter (or per body of a paired team). It is a model sheet only; the game never shows it.

```text
Character reference sheet for {FIGHTER_NAME} ({FIGHTER_ID}), a playable sproto in Sproto Coop Battle. Match the attached sprites exactly: same character, same proportions, same colors, same pixel density.
Pose: T-pose, standing straight, facing the viewer (front view), arms held straight out to the sides at shoulder height with open hands, legs straight and slightly apart, feet flat. Neutral face as in the attached frames.
Body: a sproto, a furry consciousness, not a robot: big head, small body, flat colors, red mouth, thick #14121c contour, no metal joints, visors, antennae or panel lines. Keep every identifying detail visible in the attached frames (hair, ears, clothing, accessories, markings).
Canvas: one 1024x1536 portrait image, the full body centred, head near the top third, feet on a line about 1350 px from the top, generous empty margin all around. No weapon, no props.
Background: plain flat #100c1c, no floor, no shadow, no text, no labels, no arrows, no color swatches.
```

- **Attach:** `public/assets/fighters/{FIGHTER_ID}/native-0.webp` (or a crop of its guard frame),
  `public/assets/fighters/{FIGHTER_ID}/atlas.webp`, `public/assets/fighters/portraits.png` (crop the
  fighter's portrait if you know its cell); legacy: `art/fighter-poses/{FIGHTER_ID}/00.png` when it exists.
- **Output:** `art/fighters/{FIGHTER_ID}/tpose.png` (reference only; never under `public/`).
- **Accept:** [ ] arms straight out, front view; [ ] identity matches the in-game frames side by side;
  [ ] sproto anatomy, no robot parts; [ ] plain `#100c1c`, no text.

## Template F2/F3/F4: clip sheet

```text
Subject: {FIGHTER_NAME} ({FIGHTER_ID}), a playable sproto in Sproto Coop Battle, exactly as in the attached frames and reference sheet: same character, colors, outline and pixel density.
View: side view of a 2D beat-em-up, the fighter faces RIGHT, the same three-quarter angle as the attached guard frame.
Sheet: {GRID}. One complete figure per cell, frames in reading order (left to right, top to bottom). In every cell the feet rest on the same line 420 px from the top of the cell and the body is centred about 224 px from the left (jump and air frames rise above that line instead; their landing frame returns to it). The body is as large as the attached guard frame scaled up, about 256 px tall standing. Nothing touches a cell edge.
Action: {CLIP} ({FRAMES} frames).
{FRAME_LIST}
Hands empty, leading hand a closed fist (the game attaches the weapon); no weapon, no projectile, no impact effect, no speed lines.
```

| Template | `{GRID}` | Used for |
| --- | --- | --- |
| F2 | `one 1024x1024 image, an invisible 2x2 grid of four 512x512 cells` | 4-frame clips (`cast`, `recoil`; legacy `cast`, `special`, `jump`, `airKick`, and `recoil` 3 / `dash` 3 using the first three cells) |
| F3 | `one 1536x1024 image, an invisible grid of 3 columns by 2 rows of 512x512 cells` | 6-frame clips (`dash`, `jump`, `airKick`; legacy `heavy` 5 using the first five cells) |
| F4 | F2 grid, twice: sheet A frames 1-4, sheet B frames 5-8 (attach accepted sheet A to sheet B and say "continue exactly from the attached frame 4") | 8-frame clips (`heavy`, `ranged`, `special`) |

`{FRAME_LIST}` per clip (**proposed** breakdowns; the repo fixes only the counts; the pose names are
Fighter's `POSE_NAMES` in `tools/import-playable-roster.py`):

| Clip | Frames | `{FRAME_LIST}` |
| --- | --- | --- |
| `dash` | 6 | 1 lean forward from guard, weight on the front foot. 2 push off the back foot, body low. 3 full forward dash, body stretched and low, legs wide. 4 mid-dash, legs swapping, arms trailing. 5 braking, front heel down, body upright. 6 back to the guard pose. |
| `jump` | 6 | 1 anticipation crouch, knees bent, arms down. 2 take-off, legs extending, arms swinging up. 3 rising, knees tucked. 4 apex, body compact, arms out for balance. 5 falling, legs reaching down. 6 crouched landing on the ground line. |
| `airKick` | 6 | 1 airborne, knee chambered to the chest. 2 kick extending forward and down. 3 full flying kick, leg straight, foot leading toward lower right. 4 the same kick held, body tilted. 5 leg retracting. 6 airborne recovery, ready to land. |
| `heavy` | 8 | 1 big wind-up, arm drawn far back. 2 deeper wind-up, weight on the back foot. 3 lunge, stepping forward. 4 contact, the striking fist fully extended at shoulder height. 5 follow-through past the target. 6 overextended, off balance. 7 recovering. 8 back to the guard pose. |
| `ranged` | 8 | 1 ready stance. 2 raises the throwing or aiming arm. 3 draws back or charges, shoulder turned. 4 aim held, arm level. 5 release, arm snapping forward (no projectile drawn). 6 follow-through. 7 settling. 8 guard. |
| `cast` | 4 | 1 gather: both hands drawn back to the chest. 2 charge: hands together, a small glow of {ACCENT} between them. 3 release: both palms thrust forward. 4 recover toward guard. |
| `recoil` | 4 | 1 hit: head snapped back, eyes squeezed. 2 maximum recoil, body bent backward, one foot lifted. 3 stagger, regaining footing. 4 back to guard. |
| `special` | 8 | 1 power crouch. 2 energy gathering, a soft {ACCENT} aura outline. 3 rising, arms spreading. 4 full release pose, arms wide, aura at its brightest. 5 hold. 6 aftershock, aura fading. 7 settle. 8 guard. |

- **Attach:** the fighter's `native-0.webp` (or crops of its guard and closest existing action frames:
  `punchWindup`, `kickFull`, `airRise`, `powerRelease`), its `atlas.webp`, its accepted T-pose sheet, and
  any accepted clip of the same fighter.
- **Output spec (row 9):** frames 256x256, anchor `[112,210]`, facing right, transparent, as Fighter
  source PNGs (proposed path `public/fighters/events/{SOURCE_ID}/{clip}-NN.png` in Sproto Fighter) plus a
  `clips.{clip}` entry in Fighter's `public/fighters/pose-atlas.json`. Then in Coop: run
  `tools/import-native-fighters.py` for those ids, `tools/build-native-roster.py`, `tools/build-manifest.py`.
  New frames are appended to `public/assets/fighters/{FIGHTER_ID}/native-N.webp` and `native.json`
  (`frames`, `hands`, `clips`). Raw ChatGPT sheets: `art/fighters/{FIGHTER_ID}/{clip}-sheet.png`.
- **Code (row 9):** none in Coop (`authoredPose` already plays these clips). `manifest.js` is pinned;
  regenerating it only matters if a fighter's bounds change, and then it needs a re-pin (`AGENTS.md`).
- **Accept:**
  - [ ] Every frame is the same character as the guard frame (overlay at 50%).
  - [ ] Feet on the anchor in ground frames; air frames clearly above it; the landing returns to it.
  - [ ] Facing right; same pixel density; outline `#14121c`; no anti-aliased edges after shrinking.
  - [ ] No weapon, shot or effect drawn; hands readable as grips.
  - [ ] The clip reads at game size (about 118 px tall) in motion.

## Row 9: native single fighters missing state clips

- **Scope:** 183 of 211 native singles lack at least one clip: 101 lack `dash`, `jump`, `airKick` and
  `heavy`; 114 lack `ranged` (cast stands in); 8 lack `cast`, `recoil` and `special` (`guest07` Juicy,
  `guest08` Yoyo, `guest11` Chode Adoration, `guest12` $Bitcoin Obama, `guest14` Virtuagram, `mandela`,
  `bigswole`, `nate`). The audit's summary table says "119 of 211"; its own appendix adds up to 183 with
  at least one gap, 82 of them missing only `ranged`.
- **Variables:** [fighter-variables.md](fighter-variables.md), row 9 table (id, Fighter source id, name,
  accent, missing clips, image count).
- **Images:** 948 (183 T-pose sheets, 765 clip sheets).
- **Suggested order:** the 8 fighters with no cast/recoil/special first (they show a held frame for
  their core moves), then `dash`/`jump`/`airKick`/`heavy` (movement), then `ranged` (cast already stands in).

## Row 10: returning (legacy) fighters

- **Scope:** 16 fighters, 85 clips (table in [fighter-variables.md](fighter-variables.md)): no cast,
  recoil or special for `dumpstar`, `zephyr`, `bront`, `crapto`, `alpha777`, `rune`, `guest13`; no dash,
  jump, air kick or heavy for `sproto3106`, `vamp`, `guest09`, `guest10`, `rivet`, `dumpstar`, `zephyr`,
  `vela`, `bront`, `crapto`, `alpha777`, `rune`, `anni`, `cyberviber`, `guest13`, `thesprotowholivedeth`.
- **Prompts:** F1, then F2/F3 with the legacy lengths (**proposed**, copied from the legacy fighters that
  have these clips in the pinned manifest): `cast` 4, `recoil` 3, `special` 4, `dash` 3, `jump` 4,
  `heavy` 5, `airKick` 4. Use the first frames of each `{FRAME_LIST}` row, compressed: dash = 1 lean,
  3 full dash, 6 guard; jump = 1, 3, 5, 6; heavy = 1, 3, 4, 5, 8; airKick = 1, 3, 4, 6; recoil = 1, 2, 4;
  special = 1, 2, 4, 8.
- **Attach:** `public/assets/fighters/{FIGHTER_ID}/detail-0.webp` (crop the guard cel), `atlas.webp`,
  and for the six originals `art/fighter-poses/{FIGHTER_ID}/00.png` plus the pose closest to the action.
- **Output spec:** 128x128 cels, facing right, feet on the manifest foot point, transparent; masters
  `art/fighter-poses/{FIGHTER_ID}/{clip}-NN.png` (**proposed**; the existing files are `00`-`31` and
  `w00`-`w07`), packed into new `detail-N.webp` cells.
- **Code change needed (not made):** clips for these fighters live in the pinned
  `public/js/manifest.js` (`M.fighters[id].clips`). Adding them changes a pinned file: rebuild the
  server sim and pin (`npm run build:server-sim`), refresh goldens and fingerprints, and hand the pin to
  metaverse-hub (`AGENTS.md`). `tools/pack-fighter-atlases.py` packs only the 40 base poses, so the
  extra cells need a packing step too.
- **Code-only fix, no art:** ten returning fighters (`zephyr`, `vela`, `bront`, `crapto`, `alpha777`,
  `rune`, `guest13`, `thesprotowholivedeth`, `anni`, `cyberviber`) already have death or defeat frames
  that are never played: `authoredPose` returns the base pose for non-native `down`/`dead`
  (`render-fx.js:244-245`). `render-fx.js` is not pinned.

## Row 11: paired fighters

- **Code-only for 19 teams:** `pairLayout` (`render-fx.js:317-347`) sets `action = null` for dash, jump
  and air kick, so the `dash`, `jump` and `airKick` clips the 19 teams already carry in `native.json` are
  never read. Map those states to the member's clip. No art.
- **New art for `duo`** ("candles" in Fighter): two bodies, `duo` (red) and `duo-blue` (blue), each
  needs `dash` 6, `jump` 6, `airKick` 6. Images: 1 T-pose pair sheet + 6 F3 sheets = 7.
- **T-pose pair prompt (F1 variant):**

```text
Character reference sheet for the two bodies of the paired fighter "candles" (duo) in Sproto Coop Battle: a red sproto and a blue sproto who fight together. Match the attached frames exactly: same two characters, colors, proportions and pixel density.
Both stand side by side, a body's width apart, both in a T-pose facing the viewer: arms straight out at shoulder height, open hands, legs straight and slightly apart, feet flat on the same line. The red body on the left, the blue body on the right, the same size as each other as in the game.
Sprotos are furry consciousnesses, not robots: big heads, small bodies, flat colors, red mouths, thick #14121c contour.
Canvas: one 1536x1024 landscape image, both full bodies with generous margin. No weapon, no props.
Background: plain flat #100c1c, no floor, no shadow, no text, no labels.
```

- **Attach:** `public/assets/fighters/duo/native-0.webp`, `native-1.webp`, `atlas.webp` (body `duo` uses
  frames 0-103, `duo-blue` frames 104-207 in `native.json` `pair`).
- **Clip prompts:** F3 once per body and clip, `{FIGHTER_NAME}` = "the red candle body of duo" or "the
  blue candle body of duo". Each body is drawn alone in its frames.
- **Output spec:** Fighter source frames for `duo` (256x256, anchor `[112,210]`), re-imported with
  `python3 tools/import-paired-fighters.py --source <Fighter checkout> --staging <dir>`; clips land in
  `public/assets/fighters/duo/native.json` (`pair[i].clips` and `actions`).
- **Code:** the same `pairLayout` change as above.
- **Solana Del Ray duo defeat:** uses upright reaction frames that the code tilts (`render-fx.js:328-330`,
  `389`); the code calls it the "approved down animation". Owner decision; no prompt unless the owner
  asks (then F4-style `defeat` 12 frames per body).

## Row 12a: four distinct walk frames only

- **Who:** `sproto1815` ("Jessica"), `sproto2616` ("sun god"), `sproto2789` ("retainer"), `gluttony`,
  and both `duo` bodies. Walk slots 32-39 hold poses 2-5 each twice (`walkNear`, `passNear`, `walkFar`,
  `passFar`), so the cycle has four distinct frames. Sproto Fighter's own audit calls this acceptable;
  this is polish.
- **Images:** one 2x2 sheet per body: 6.
- **Prompt (walk in-betweens):**

```text
Subject: {FIGHTER_NAME} ({FIGHTER_ID}), a playable sproto in Sproto Coop Battle, exactly as in the attached frames.
The attached four walk frames are, in order: A walkNear (contact), B passNear (passing), C walkFar (contact), D passFar (passing). Draw the four in-between frames that make it an eight-frame walk cycle: AB halfway from A to B, BC halfway from B to C, CD halfway from C to D, DA halfway from D back to A.
Sheet: one 1024x1024 image, an invisible 2x2 grid of 512x512 cells, in the order AB, BC, CD, DA. Facing RIGHT, side view, feet on the line 420 px from the top of each cell, body centred about 224 px from the left, exactly as large as the attached frames scaled up. Only the legs, arms and a small body bob change; the head, outfit and colors stay identical.
No weapon, no effects, nothing touching a cell edge.
```

- **Attach:** crops of the fighter's frames 2, 3, 4, 5 (from `native-N.webp` via `native.json`, or Fighter's
  `walkFrames`), and its guard frame.
- **Output spec:** four 256x256 Fighter source frames; Fighter `walkFrames` becomes eight entries in the
  order A, AB, B, BC, C, CD, D, DA; re-import fills Coop slots 32-39 (`import-native-fighters.py` accepts 4 or
  8 walk frames). No Coop code change.
- **Accept:** [ ] the eight-frame loop plays without a pop at game speed; [ ] feet on the line in
  contact frames; [ ] identity unchanged.

## Row 12b: `sproto3181` idle pose 1

- **Who:** `sproto3181`, the "10 Inu" lead (a paired-source body: blue body with a small dark creature
  attached to its stomach, yellow legs, light shoes). Idle pose 1 (`breathe`) is a byte copy of pose 0.
- **Images:** 1. Attach its guard frame (pose 0) and its T-pose sheet if made.

```text
Subject: the lead body of the fighter "10 Inu" (sproto3181) in Sproto Coop Battle, exactly as in the attached guard frame: blue body, the small dark creature attached to its stomach, yellow legs, light shoes.
Draw ONE frame: the breathe pose of its idle loop: identical to the attached guard pose except the chest and shoulders rise slightly (about 2 percent of the body height), the head lifts by the same amount, arms drift a few pixels outward, and the small creature on the stomach shifts with the breath. Feet do not move.
Canvas: one 1024x1024 image, the figure facing RIGHT, feet on the line 840 px from the top, the same size as the attached frame scaled 4x, centred about 448 px from the left. Transparent background, no shadow, no text.
```

- **Output spec:** one 256x256 source frame (shrink 4:1 from 1024, 2:1 from a 512 crop), anchor
  `[112,210]`; becomes Fighter pose `01-breathe` for `sproto3181`; re-import.
- **Accept:** [ ] differs from pose 0 by a readable breath; [ ] feet identical; [ ] loops with pose 0.

## Row 12c: `guest14` Virtuagram pose 23

- **Who:** `guest14` Virtuagram: blue spiky feline head, yellow pointed ears and spectacle-like yellow eye
  surrounds, **four** pupils, white muzzle, thin red smile, white neck wrap, black jacket. Pose 23
  (`airKickFull`) is identical to pose 18 (`kickFull`).
- **Images:** 1. Attach poses 18 (`kickFull`) and 22 (`airKickChamber`) and the guard frame.

```text
Subject: Virtuagram (guest14), a playable sproto in Sproto Coop Battle, exactly as in the attached frames: blue spiky feline head, yellow pointed ears, spectacle-like yellow eye surrounds with four pupils, white muzzle, thin red smile, white neck wrap, black jacket.
Draw ONE frame: airKickFull, the full flying kick in the air: body airborne and tilted forward, the kicking leg straight and pointing forward-down toward the lower right, the other leg tucked, arms back for balance. It follows the attached airKickChamber pose and must not look like the attached standing kickFull: no foot on the ground.
Canvas: one 1024x1024 image, facing RIGHT, the figure the same size as the attached frames scaled 4x, its hips about 640 px from the top (airborne), fully inside the canvas with margin. Transparent background, no speed lines, no text.
```

- **Output spec:** one 256x256 source frame for Fighter pose 23 of `guest14`; re-import.
- **Accept:** [ ] clearly airborne and different from pose 18; [ ] four pupils kept; [ ] facing right.
