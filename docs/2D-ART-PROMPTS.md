# ChatGPT prompts for the missing 2D art: Sproto Coop Battle

- **Date:** 2026-12-14
- **Built from:** [MISSING-MODELS.md](MISSING-MODELS.md) (the audit, rows 1-13) and the repo at `main` 8bbf425.
- **What this is:** paste-ready ChatGPT (image generation) prompts for every missing 2D art item in the
  audit. The game is 2D only (one Canvas 2D context, 640x360, nearest-neighbour), so every deliverable
  is a sprite cel, a clip of cels, or a 640x360 story still. No 3D, no rig. A "T-pose" sheet here is a
  model-sheet reference for keeping a character on-model; the game never shows it.
- **What this is not:** no image was generated and no game file was changed. Code changes the audit
  (or this pass) found necessary are listed per row; they are separate work.

Where a value is not in the repo, it is marked **proposed**. Where the repo contradicts itself, the
conflict is stated and one value is picked.

## Files

| File | Rows |
| --- | --- |
| This file | Summary, how to use with ChatGPT (references, style locks, output rules, consistency, post-processing) |
| [2d-art-prompts/bosses.md](2d-art-prompts/bosses.md) | 1 boss death, 2 boss action clips, 3 boss hurt/death/homing effects, 4 Sprotel Bitcoin transformation |
| [2d-art-prompts/props.md](2d-art-prompts/props.md) | 5 enemy projectiles, 6 pickups, 7 melee weapons, 8 caster/healer/bow tiers |
| [2d-art-prompts/fighters.md](2d-art-prompts/fighters.md) | 9 native fighters, 10 returning fighters, 11 paired fighters, 12 repeated frames |
| [2d-art-prompts/fighter-variables.md](2d-art-prompts/fighter-variables.md) | Generated variable table for rows 9 and 10 (one line per fighter) |
| [2d-art-prompts/story-and-cutscenes.md](2d-art-prompts/story-and-cutscenes.md) | 13 story characters and objects, and the 22 cutscene stills |

## Summary

"Images" counts ChatGPT generations, one finished picture each, before retries. A "2x2 sheet" is one
1024x1024 image holding four frames; a "3x2 sheet" is one 1536x1024 image holding six.

| Row | Asset | Images to request | Destination |
| --- | --- | --- | --- |
| 1 | Boss `dead` clip, stages 1-12 (8 frames each) | 24 (two 2x2 sheets per boss) | `public/assets/bosses/actions/<key>/phase-2/` via `tools/pack-sprite-clips.py`; registry `public/js/boss-transformations.js` |
| 2 | Boss action clips: walk, lane, spread, homing, charge (windup/rush/brake), sweep, summon; 169 clips | 125 (one 2x2 sheet per clip; the three charge clips share one sheet) | `public/assets/bosses/actions/<key>/` (P1) and `.../phase-2/` (P2); same packer and registry |
| 3 | Boss FX clips: hurt (20), death (8), homing (3) | 31 (one 2x2 sheet per clip) | New pages `public/assets/bosses/effects/<key>-p<N>-<purpose>.png`; registry `phases[i].fx` |
| 4 | Sprotel Bitcoin transformation (stage 13) | 17 (2x2 in-between sheets between the 18 existing keys) | `public/assets/bosses/transformations/` via `tools/pack-boss-transform.py`; **code change needed** (see row 4) |
| 5a | Enemy knife projectile | 1 (2x2) | Row 0 of `public/assets/fx/enemy-projectiles.png`; small code and test change |
| 5b | Enemy twin bolt projectile | 1 (2x2) | Row 3 of the same file; same change |
| 6a-6f | Crate, snack, three power-ups, gem | 2 (one 2x2, one 3x2) | New `public/assets/items/items.png` (**proposed** path); code change in `render-fx.js` |
| 7a-7i | Katana, bo, war hammer, spear, battle axe, flail, enemy club, knife, pike | 9 (one 2x2 per weapon) | New logical rows in `public/assets/fx/combat.png`; code change |
| 8 | 39 caster, healer and bow tiers (owner decision first) | 39 (one 2x2 per tier) | New logical rows in `combat.png`; code change |
| 9 | Native fighters: 542 missing clips over 183 fighters | 948 (183 T-pose sheets + 765 clip sheets) | Draw for Sproto Fighter, re-import into `public/assets/fighters/<id>/native-N.webp` + `native.json` |
| 10 | Returning fighters: 85 missing clips over 16 fighters; 10 unplayed death sets (code only) | 101 (16 T-pose + 85 clip sheets) | `public/assets/fighters/<id>/detail-N.webp`; pinned `manifest.js` change and re-pin |
| 11 | Paired fighters: `duo` dash, jump, air kick (19 teams code only) | 7 (1 T-pose pair sheet + 6 clip sheets) | `public/assets/fighters/duo/` via `tools/import-paired-fighters.py`; code change in `pairLayout` |
| 12a | Four extra walk frames: `sproto1815`, `sproto2616`, `sproto2789`, `gluttony`, `duo` (two bodies) | 6 (one 2x2 per body) | Fighter `walkFrames`, re-import |
| 12b | `sproto3181` idle pose 1 | 1 | Same |
| 12c | `guest14` pose 23 (air kick) | 1 | Same |
| 13a | Nobu character sheet | 1 | `art/cutscenes/sheets/nobu.png` (reference only) |
| 13b | High Sproto (T-pose + doorway pose); CS-01 roster sheets reuse row 10's T-pose sheets | 2 | `art/cutscenes/sheets/` |
| 13c | The Voice motif sheet | 1 | `art/cutscenes/sheets/voice.png` |
| 13d | The Egregore study | 1 | `art/cutscenes/sheets/egregore.png` |
| 13e | The Printer prop sheet | 1 | `art/cutscenes/sheets/printer.png` |
| CS-01 to CS-22 | 22 planned cutscene stills | 22 | Masters `art/cutscenes/<id>.png`; shipped `public/assets/cutscenes/<id>.webp` after the wiring change |

Total: **1,341 images** (1,049 of them fighter rows 9-10, driven by the variable table).

Prompt texts: **8 templates** with marked `{VARIABLES}` and variable tables: T1 boss action sheet (with
the `dead` and seven action blocks), T2 boss FX sheet (hurt, death, homing blocks), T3 Sprotel
in-between sheet (17 gaps), T4 melee weapon row (9 weapons), T5 class gear tier (39 tiers), F1 fighter
T-pose sheet, F2-F4 fighter clip sheet (one prompt, three grid sizes, 8 per-clip frame lists) and the 12a
walk in-between sheet. Plus **13 single prompts** (5a knife, 5b twin bolt, pickups, power-ups, the `duo`
T-pose pair, 12b, 12c, 13a Nobu, 13b High Sproto T-pose and doorway pose, 13c Voice, 13d Egregore, 13e
Printer) and the **22 cutscene prompts** copied verbatim from `docs/cutscene-art/cutscenes/`.

Rows that need **only code**, no art (notes in their sections): row 10's ten unplayed death sequences,
row 11's 19 teams with unused dash/jump/air-kick clips, and the Solana Del Ray duo defeat (owner
decision).

## 1. How to use these prompts with ChatGPT

### 1.1 The routine

1. **One chat per subject.** One boss phase, one fighter, one weapon, one still. Open a new chat when the
   subject changes, so one character's colours never leak into the next.
2. **Attach the reference images first** (table 1.2 and each section's "Attach" line). Crop a big sheet
   down to the cells that matter when the section says so; ChatGPT follows a small, clear reference
   better than a 4x7 page.
3. **Paste the style lock** for the kind of image (1.3), then the section's prompt, in the **same
   message**. One prompt per message. Do not paste two subjects together.
4. **Ask for one image at the canvas the section names.** ChatGPT image generation returns 1024x1024,
   1536x1024 or 1024x1536 only. Every section says which one, and how many frames sit in its grid.
5. **Check it against the section's acceptance list before you ask for anything else.** If it fails,
   reply with the one thing to fix ("frame 3: feet must stay on the same baseline as frame 1; keep
   everything else"). After two failed fixes, start a new chat with the same attachments and prompt.
6. **Save the raw output** unchanged under `art/` (path per section) before any cleanup, then
   post-process (1.6) into the game file.

### 1.2 Reference images to attach

All paths are in this repo unless marked Sproto Fighter (`../Sproto-Fighter`, the importer's default).
Local copies of several are in the session scratchpad, but always attach the repo file.

| Use | Attach | What it fixes |
| --- | --- | --- |
| Boss look, any boss row | `public/assets/bosses/<key>-p1.webp` and `-p2.webp` (880 wide, 4 columns of 220 px cels). Crop the standing idle cel (row 0, column 0) and the legacy row for the action | Machine design, pilot face, palette, pixel density, left facing |
| Boss style anchor | `public/assets/bosses/01-marina-bront-p1.webp` | House boss style when a boss's own sheet is ambiguous |
| Boss projectiles and FX | `public/assets/bosses/<key>-p1-projectiles.png` (384x384, 4x4 of 96 px) or the boss's file in `public/assets/bosses/effects/`; for the hurt/death look `public/assets/bosses/01-marina-bront-p2-projectiles.png` rows 6-7 | FX scale, outline, accent glow |
| Sprotel Bitcoin | `public/assets/bosses/13-last-call-sprotelbitcoin-p1.webp`, `-p2.webp`; transformation keys `art/sprotel-bitcoin/p1/hf-standing-{master,a,b,c}.png` | Jukebox and marlin forms, the 16 existing mechanical keys |
| Enemy projectiles | `public/assets/fx/enemy-projectiles.png` rows 1-2; `public/assets/shadows/01.webp` column 13 | Sibling shot style |
| Weapons, pickups, class gear | `public/assets/fx/combat.png` (512x1152, 64 px cells) | Small-item pixel scale, outline, glint frames |
| Fighters | `public/assets/fighters/<id>/native-0.webp`, `atlas.webp`; `public/assets/fighters/portraits.png`; legacy: `art/fighter-poses/<id>/00.png`; Sproto Fighter `public/fighters/poses/<id>/` | Identity, pixel density, facing right |
| Shadow Sprotos (enemies in stills) | `public/assets/shadows/NN.webp` | Purple-washed hollow look |
| Stills | `public/assets/menus/pier.webp` (640x360), `public/assets/stages/NN-back.jpg` (602x226), each still's machine sheet | Painting density, palette, place |
| Story style rules | Read, do not attach: `docs/cutscene-art/STYLE_GUIDE.md`, `docs/cutscene-art/README.md` | Who may be drawn; no text |

### 1.3 Style locks

Paste the matching lock at the top of every prompt message. They reuse the wording of the repo's own
cutscene style anchor (`docs/cutscene-art/STYLE_GUIDE.md`) and of the accepted Sprotel generation
prompts (`art/sprotel-bitcoin/standing-transformation.json`).

**Sprite lock (every sprite, FX, weapon, pickup and reference sheet):**

```text
Pixel-art game sprite for Sproto Coop Battle, a side-view 2D beat-em-up drawn on a 640x360 canvas with nearest-neighbor scaling. Match the attached shipped sprites exactly: same pixel density, crisp visible square pixels, nearest-neighbor edges, no anti-aliasing, no blur, no soft painting, no 3D render, no photo. Thick near-black contour #14121c a few pixels wide around every silhouette, two or three flat color steps per material, small dithered highlights only on lamps, glass and glowing parts. Light is local (cockpit glass, lamps, glowing cores); no studio rim light. Sprotos are big-headed, small-bodied furry fighters with flat colors, red mouths and thick contours; they are never robots (no metal joints, visors, antennae or panel lines on a sproto). Mecha are bulky machines with gold or colored trim and a glass cockpit holding a small cartoon pilot face. Keep the same scale, camera, palette and baseline in every frame. Output: fully transparent background PNG; nothing outside the sprite. No floor, no cast shadow, no scenery, no grid lines, no frame borders, no labels, no text, no numbers, no watermark.
```

**Key-colour fallback.** If ChatGPT will not give transparency, ask again with this sentence appended:
`Background: one perfectly flat opaque {KEY} fill everywhere outside the sprite, including enclosed gaps; no gradient, no shadow.`
Use `#FF00FF` (the matte the repo already keys out in `tools/pack-sprotel-bitcoin.py`) unless the
subject contains magenta, pink or violet; then `#00FF00`, or `#00FFFF` if it also has green. Each
variable table gives the key per subject.

**Cutscene lock (stills only).** Use the STYLE_GUIDE anchor unchanged. The 22 still prompts in
[story-and-cutscenes.md](2d-art-prompts/story-and-cutscenes.md) already start with it and end with the
right negative block, so paste them as they are.

```text
Pixel-art story still for Sproto Coop Battle, matching the shipped 640×360 menu paintings in public/assets/menus/ and the stage panoramas in public/assets/stages/, plus the chunky fighter and mecha sprites. Aspect 16:9, 640×360. Crisp visible square pixels, nearest-neighbor edges, dithered lamps and neon, thick black contours, flat color steps, no anti-aliasing, no soft painting, no 3D, no photo. Side-view beat-em-up belt: horizon in the upper half, floor band in the lower third. Sprotos, when one is allowed, are big-headed small-bodied furry fighters with flat colors and red mouths. They are not machines. Mecha are bulky iron with gold or colored trim and a round glass cockpit. A hollow or a gripped mind shows only as magenta light in the eyes. The Voice has no body and no mouth. Colors to hold: night #07060d and #100c1c, menu ink #0a1830, gold #ffd23d, cream #fff0be, outline #14121c, marina water #6ec6ff and #2f6fae, bar neon #ff4fd8 on #1a0b2e, trench mud #5a4428, ranch sunset #ff8a3a, neon cyan #22c3c9, circuit green #4fd86a, castle stone #8a8fb8, crown fire #e8c43a, hatchery eggs #d87ab0, verse violet #6a5cff, rooftop #ff6a3a, shaft light #3affc8, last-call teal #24d8df.
```

One deliberate difference: in **gameplay sprites** the boss cockpit keeps the pilot face exactly as the
shipped sheet draws it (a small cartoon sproto), because new frames must line up with accepted idle
cels. The "flat, mouthless, magenta-eyed hollow" face applies to **stills only** (STYLE_GUIDE).

### 1.4 Output rules

| Kind | Facing | ChatGPT canvas and grid | Final cel | Anchor (pivot) | Background |
| --- | --- | --- | --- | --- | --- |
| Boss action and death frames (rows 1-2) | **Left** (renderer mirrors) | 1024x1024, 2x2, 512 px cells, frames in reading order | 330x330 padded cel, body inside the 220x220 core `[55,55,220,220]` | `[165,261]` (feet centre) | Transparent |
| Boss FX (row 3) | Travelling **left** for homing | 1024x1024, 2x2 | 96x96 | `[48,48]` | Transparent |
| Sprotel transformation (row 4) | **Right**, like the 16 existing keys; the packer mirrors to left | 1024x1024, 2x2 | 176x176 | `[88,165]` (**proposed**, see row 4) | Transparent |
| Enemy projectiles (row 5) | Pointing **right** | 1024x1024, 2x2 | 64x64 | Centre `[32,32]` | Transparent |
| Pickups (row 6) | Front or 3/4 | 1024x1024 2x2 or 1536x1024 3x2 | 32x32 (**proposed**) | Crate bottom centre `[16,31]`, floating items centre `[16,16]` (**proposed**) | Transparent |
| Weapons and class gear (rows 7-8) | Pointing **right**, horizontal | 1024x1024, 2x2 | 64x64 | Grip at `[32,32]` | Transparent |
| Native fighter frames (rows 9, 11, 12) | **Right** | 1024x1024 2x2, or 1536x1024 3x2, 512 px cells | 256x256 Sproto Fighter source frame (2:1 down from 512) | `[112,210]` (feet) | Transparent |
| Legacy fighter frames (row 10) | **Right** | Same grids | 128x128 (4:1 down from 512) | The fighter's `foot` (fighter-variables.md) | Transparent |
| Reference sheets (T-pose, Nobu, Printer) | Front (T-pose), side + front (Nobu) | 1024x1536 portrait or 1536x1024 | Not shipped | n/a | Plain flat `#100c1c` (STYLE_GUIDE sheet backdrop) |
| Cutscene stills | Scene | 1536x1024 | 640x360 | n/a | Full scene |

Grid rules for every sprite sheet, to put in the message when ChatGPT drifts:

- Equal invisible cells, one complete figure per cell, generous empty margin, nothing crossing a cell
  border. No borders, separators, numbers or arrows.
- Same size and same baseline in every cell: the feet (or the grip, or the centre for FX) sit on the
  same point of every cell.
- Reading order is left to right, top to bottom.

### 1.5 Consistency rules

- **The shipped sheet is the model.** A new frame must look like a cel cut from the attached sheet:
  same parts, same pilot, same colours, same outline weight, same number of fingers, claws, barrels.
- **Endpoints come from the repo, not from ChatGPT.** Where a clip must start or end on an accepted cel
  (row 4, walk loops), paste the accepted cel in after generation instead of using a generated copy.
- **Keep scale by measurement**, not by eye: after cutting, compare the body height of every new frame
  with the idle cel (rows 1-2: 220 px core, fighters: the guard frame) and rescale the whole sheet once,
  never frame by frame.
- **No text anywhere.** Plates, buckles, screens, shields and banners stay blank (STYLE_GUIDE).
- **Sprotos are never robots; mecha are mechanical.** Story rules in `docs/cutscene-art/README.md`
  apply to every still and every story sheet.
- **One subject per chat.** Reuse the accepted output of a subject as an extra attachment when the next
  image of the same subject is made (for example, attach accepted lane frames when making spread).

### 1.6 Post-processing and destinations

1. **Save the raw image** under `art/` (each section names the folder; **proposed** layout
   `art/<area>/<subject>/<name>-sheet.png`, after the existing `art/sprotel-bitcoin/`).
2. **Remove the background.** Transparent output: drop alpha below 100 (the threshold the repo's
   importers use, `alpha_box` in `tools/import-playable-roster.py`). Key-colour output: key the flat
   colour out, including enclosed gaps.
3. **Cut the grid** into equal cells. Trim nothing from the figure.
4. **Register** every cell to the anchor in the table above (feet, grip or centre) and **scale** to the
   final cel. Integer ratios (512 to 256 or 128) use nearest-neighbour. Other ratios (512 to 330, 220 or
   96) use one area or Lanczos reduction followed by a palette cleanup (quantize to the source sheet's
   colours, no dither, then restore the `#14121c` contour); `tools/pack-sprotel-bitcoin.py` resizes its
   generated sources with Lanczos the same way.
5. **Check at 100% and at game size** in both facings: no stray matte pixels, no soft edges, contour
   intact, no part touching the cel border (the packers reject frames that touch it).
6. **Pack with the repo tool** named in the section (`tools/pack-sprite-clips.py`,
   `tools/pack-boss-transform.py`, `tools/build-combat-sprites.py` output merge, the fighter importers).
   They verify exact RGBA, hash page names and update the registries.
7. **Run the repo checks** (`AGENTS.md`): `npm test`, then
   `npm run build && npm run check:assets && npm run check:budgets`. Every new file under
   `public/assets/` must be loaded by a script or `tests/asset-manifest.test.js` fails, so art for
   rows that still need code lands with that code change.
