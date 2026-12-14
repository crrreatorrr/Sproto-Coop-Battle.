# Projectiles, pickups and weapons (audit rows 5-8)

Back to the [index](../2D-ART-PROMPTS.md). Paste the **sprite lock** (index section 1.3) first in every
message. All of these are small: ChatGPT does best when asked for a coarse pixel grid drawn as big
square blocks, which you then shrink with nearest-neighbour by a whole number.

**Block-pixel rule** (add to any prompt here when ChatGPT draws too finely):
`Draw it as true low-resolution pixel art: the sprite is {N}x{N} pixels, and every pixel is drawn as one solid {B}x{B} square block, aligned to a grid, so the cell is a grid of crisp blocks with no in-between shades.`
For a 64 px cell in a 512 px ChatGPT cell, N = 64 and B = 8; for a 32 px cell, N = 32 and B = 16.

## Row 5: enemy knife and twin projectiles

`public/assets/fx/enemy-projectiles.png` is 256x256: four rows of four 64x64 frames, `knife` row 0,
`enemyArrow` row 1, `enemyBolt` row 2, `enemyTwin` row 3 (`render-fx.js:29-34`). Rows 0 and 3 are empty.
Frames loop every 3 ticks (`Math.floor(p.t / 3) % 4`); the cel is rotated to the shot's velocity, so the
art **points right**. Draw sizes: knife 41 px, twin 59 px (`ENEMY_SHOTS`).

**Attach:** `public/assets/fx/enemy-projectiles.png` (rows 1-2 are the accepted siblings: a green
arrowhead with an orange flame trail, a dark bolt with red outline and twin orange thrusters);
`public/assets/shadows/01.webp` column 13 (the Shadow shooters' own projectile cells);
`public/assets/fx/combat.png` logical row 35 (the current throwing knife).

### 5a. Knife (row 0)

```text
Subject: a thrown combat knife fired by a Shadow Sproto enemy in Sproto Coop Battle, the same pixel style and scale as the attached enemy arrow and bolt rows.
Sheet: one 1024x1024 image, an invisible 2x2 grid of four 512x512 cells, four frames of one looping projectile, reading order. Each cell is a 64x64 pixel sprite drawn with 8x8 blocks; the knife is centred on the cell's middle, lying horizontal, point to the RIGHT, about 40 of the 64 pixels long.
The knife: straight steel blade #dfe6f2 with a cooler shade #9fb2c8 along the spine and a one-pixel white #ffffff edge highlight, a short dark grip #3a2a2a with a small steel pommel, a tiny brass guard #d8b04a, thick #14121c outline.
Frame 1: knife at rest, a short orange #ffd395 motion tick behind the pommel.
Frame 2: same knife, a white glint star on the blade near the point.
Frame 3: same knife, the glint moved to mid-blade, the motion tick longer.
Frame 4: same knife, no glint, motion tick short again.
The knife itself does not rotate between frames (the game spins it).
```

- **Output spec:** four 64x64 RGBA cels pasted into row 0 (y 0-63) of
  `public/assets/fx/enemy-projectiles.png`; keep rows 1-2 byte-identical. Raw:
  `art/fx/enemy-projectiles/knife-sheet.png`.
- **Code change needed (not made):** add 0 to `CoopBossTransformations.enemyProjectileSheet` in
  `public/js/boss-transformations.js` (currently `[1, 2]`) and update `tests/enemy-ranged.test.js`
  (about lines 300-306: "the unapproved knife row retains its original sprite and spin"). Spin: the
  renderer rotates every enemy shot by `p.t * 0.55` when `p.k === 'knife'` whichever sheet draws it
  (`render-fx.js:543-548`); these frames are drawn without rotation so that spin can stay. If the owner
  prefers drawn spin, make frames 1-4 the knife at 0, 90, 180 and 270 degrees and remove the code spin.
- **Accept:** [ ] reads as a knife at 41 px; [ ] points right, centred; [ ] matches rows 1-2 in
  outline weight and palette; [ ] transparent, no text.

### 5b. Twin bolt (row 3)

```text
Subject: the "twin" bolt fired by the Shadow Twin enemy in Sproto Coop Battle: two linked shots that travel together, the sibling of the attached dark bolt in row 2.
Sheet: one 1024x1024 image, an invisible 2x2 grid of four 512x512 cells, four frames of one looping projectile, reading order. Each cell is a 64x64 pixel sprite drawn with 8x8 blocks, centred, pointing RIGHT, about 56 of the 64 pixels long.
The shot: two small dark bolts like the attached one (near-black hull #14121c and #2a2238, red #e8332a outline glints, a sharp nose to the right), one slightly ahead and above the other, joined by a thin warm energy filament #fff1bb. Each bolt has an orange #ff9a3d thruster flame at its tail, and a short plum #4d2042 smoke streak behind.
Frame 1: thrusters short.
Frame 2: thrusters long, filament brighter.
Frame 3: thrusters short, the rear bolt one pixel lower.
Frame 4: thrusters long, filament dim.
Same position and size in all four frames.
```

- **Output spec:** four 64x64 cels into row 3 (y 192-255) of the same file. Raw:
  `art/fx/enemy-projectiles/twin-sheet.png`.
- **Code change needed:** add 3 to `enemyProjectileSheet` (with 0, `[0, 1, 2, 3]`). The shadow-sheet
  fallback with its "warm motion ticks" (`render-fx.js:558-566`) remains for when the sheet is not loaded.
- **Accept:** [ ] clearly two linked bolts, distinct from row 2 at 59 px; [ ] points right; [ ] loops;
  [ ] transparent.

## Row 6: pickups (crate, snack, power-ups, gem)

No sheet, path or size exists in the repo; all six are drawn with `fillRect`/`arc` in `drawItem` and
`powerIcon` (`render-fx.js:905-945`). The code adds bob, pulse glow and the drop shadow, so the art is
the object only.

**Proposed sheet:** `public/assets/items/items.png`, 32x32 cells, 6 columns x 2 rows (192x64). Columns:
0 crate, 1 snack, 2 Sproto Storm, 3 Meteor Rain, 4 Chain Lightning, 5 gem. Row 0 = rest; row 1 = alternate
(crate cracked for the hit, orbs and gem with a glint; snack row 1 = row 0). Anchor bottom centre
`[16,31]` for the crate, cel centre `[16,16]` for floating items (**proposed**).

**Attach:** `public/assets/fx/combat.png` (small-item scale and outline); a screenshot of the current
code-drawn items if you have one.

### 6a, 6b, 6f. Crate, snack, gem (one sheet)

```text
Subject: three pickups for Sproto Coop Battle, a side-view pixel beat-em-up, in the same chunky pixel style as the attached combat sprites.
Sheet: one 1024x1024 image, an invisible 2x2 grid of four 512x512 cells, reading order. Each cell is a 32x32 pixel sprite drawn with 16x16 blocks.
Cell 1, crate (intact): a wooden supply crate seen from the front with a slight top face, about 26 pixels wide and 24 tall, sitting on the bottom edge of the sprite. Body #b07a3a, plank seams and the cross brace #8a5a2a, top highlight #d89a52, thick #14121c outline, two small iron corner brackets.
Cell 2, crate (cracked): the same crate, same size and place, one plank split with a jagged dark crack and two splinters sticking out, for the hit flash.
Cell 3, health snack: a small red snack pack #e83a3a about 14 wide and 16 tall, a white #ffffff label band across the middle with no writing, a grey crimped lid #c8d0e0 on top, #14121c outline, floating in the middle of the sprite.
Cell 4, gem: a teal #3affc8 cut diamond about 14 wide and 16 tall, darker teal #1fa88a lower facets, a white #ffffff glint at the upper left, #14121c outline, floating in the middle.
No letters or symbols on any label.
```

### 6c, 6d, 6e. Power-ups (one sheet)

```text
Subject: three power-up orbs for Sproto Coop Battle in the same pixel style as the attached combat sprites. They float; the game adds the bob and the white glow around them.
Sheet: one 1536x1024 image, an invisible grid of 3 columns and 2 rows of 512x512 cells. Each cell is a 32x32 pixel sprite drawn with 16x16 blocks; each orb is about 18 pixels across, centred, with a 1 to 2 pixel #14121c ring around it and a small white highlight at the upper left.
Column 1, Sproto Storm: orange #ff9a3d orb, emblem a dark #14121c ring with a dot in the centre (a shockwave around you).
Column 2, Meteor Rain: red #ff5a5a orb, emblem a small dark meteor at the lower right with a straight trail to the upper left.
Column 3, Chain Lightning: cyan #5ad8ff orb, emblem a dark zigzag lightning bolt.
Row 1: the three orbs at rest. Row 2: the same three orbs, identical, plus one bright white sparkle on the rim.
No text, no letters.
```

- **Output spec:** cut to 32x32 cels, arrange as the proposed 192x64 `items.png` (PNG, palette-safe).
  Raw: `art/items/pickups-sheet.png`, `art/items/powerups-sheet.png`.
- **Code change needed (not made):** load `assets/items/items.png` (asset loader), draw it in `drawItem`
  and `powerIcon` (`render-fx.js:905-945`) with the current shapes as the not-loaded fallback; the
  asset-manifest test then sees the loader reference.
- **Accept:** [ ] each item readable at 1x on the 640x360 canvas; [ ] crate footprint about 26x24 on
  the bottom edge; [ ] orbs the same size; [ ] colours as listed; [ ] no text; transparent.

## Row 7: melee weapons drawn in code

`public/assets/fx/combat.png` (512x1152) holds 64x64 cells. A **logical row** `r` is four frames at
physical row `floor(r/2)`, x offset `(r % 2) * 4` cells (`combatCell`). Rows 0-35 are full; new weapon rows
start at **36**. In a weapon cell the **grip is at the cell centre (32,32)** and the weapon points
**right**; the frame shown is the attack pose phase 0-3, and the accepted melee rows (scimitar, mace,
rapier...) put a white sparkle on frame 3 (index 2) only. The accepted rows reach at most x 62 (`PAIR_TIP`
up to 32 px right of the grip), so long procedural weapons must be shortened to fit; lengths below are
**proposed**.

**Attach:** `public/assets/fx/combat.png` cropped to logical rows 4, 5, 30-34 (scimitar, mace, rapier,
greatsword, cudgel, halberd, twin blades: the accepted style), plus `art/fighter-poses/sproto3106/00.png`
for scale (a 128 px fighter cel).

### Template T4: weapon row

```text
Subject: {WEAPON} for a fighter in Sproto Coop Battle, the same pixel style, outline and scale as the attached weapon rows.
Sheet: one 1024x1024 image, an invisible 2x2 grid of four 512x512 cells, reading order. Each cell is a 64x64 pixel sprite drawn with 8x8 blocks. The weapon lies horizontal, pointing RIGHT. The hand grip is exactly at the centre of each cell (pixel 32,32); the weapon reaches from pixel x {LEFT} to x {RIGHT} and is at most {HEIGHT} pixels tall. Same weapon, same position in all four cells.
Look: {LOOK}
Frame 1: rest. Frame 2: rest, identical to frame 1. Frame 3: contact: the same weapon with one white #ffffff four-point sparkle at {SPARKLE}. Frame 4: rest, identical to frame 1.
No hand, no arm, no motion trail (the game draws the swing trail), no text.
```

| Row | `{WEAPON}` | Logical row (new) | `{LEFT}`-`{RIGHT}`, `{HEIGHT}` (proposed; procedural size, grip) | `{LOOK}` (colours from `render.js makeWeapon` / `render-fx.js makeStageWeapon`) | `{SPARKLE}` | Trail row (exists) |
| --- | --- | --- | --- | --- | --- | --- |
| 7a | katana (Fighter tier 1) | 36 | 27-62, 9 (was 44x9, grip 5) | Long, nearly straight single-edged blade #eef4ff with spine shade #9fb2c8, a small gold guard #d8b04a with a #e8c45a highlight, red-brown #7a2a2a wrapped handle with two gold bands, #14121c outline | the blade tip | 19 |
| 7b | bo staff (tier 4) | 37 | 2-62, 6 (was 62x6, grip 22; centred so the second hit can strike behind) | Long straight wooden staff #a86a32 with a lighter top edge #d89a52, dark iron end caps #3a3a48 at both ends, a red #c23a3a cloth grip wrap at the centre | the right end cap | 23 |
| 7c | war hammer (tier 8) | 38 | 27-62, 18 (was 40x18, grip 5) | Wooden haft #7a5a3a with a dark grip #3a2a2a at the butt, a big upright rectangular steel head #8a92a8 with a highlight #c8d0e0 along the top, a gold #d8b04a band across the head | the striking face | 20 |
| 7d | spear (tier 5) | 39 | 4-62, 9 (was 70x9, grip 24) | Straight haft #b07a42, a leaf-shaped blade #dfe6f2 with a centre ridge #8fa0b8, a red #c23a3a collar tassel just below the blade | the blade tip | 21 |
| 7e | battle axe (tier 6) | 40 | 27-62, 22 (was 40x22, grip 5) | Wooden haft #8a5a32, a broad crescent steel head #aab4c8 with a bright edge #eef4ff, a dark rivet plate #4a4a58 at the socket | the axe edge | 22 |
| 7f | chain flail (tier 7) | 41 | 28-62, 16 (was 46x16, grip 4) | Short wooden handle #7a4a2a, a chain of five links #9aa2b4, a round spiked iron ball #7a8296 with four pale spikes #c8d0e0 | the ball | 23 |
| 7g | enemy club (elite Shadow) | 42 | 28-58, 10 (was 30x10, grip 4) | Brown club #8a5a32 thickening toward the end, darker handle #6a4a2a, two metal studs #c8c8c8 | the club head | 20 |
| 7h | enemy knife (held) | 43 | 29-46, 6 (was 18x6, grip 3) | Short steel blade #dfe6f2, dark grip #3a2a2a | the blade tip | 19 |
| 7i | enemy pike (elite Shadow) | 44 | 6-62, 9 (was 58x9, grip 18) | Long dark haft #5a4a3a, narrow steel spike head #9aa2b4 | the spike tip | 21 |

- **Output spec:** four 64x64 cels per weapon, pasted into the new logical row of `combat.png`
  (the sheet grows from 512x1152 to 512x1472 for rows 36-44). Raw: `art/fx/weapons/{id}-sheet.png`.
- **Code change needed (not made):** add the ids to `WEAPON_ROWS` (`render-fx.js:27`) and `PAIR_TIP`;
  drop the `makeWeapon` (`render.js:203-230`) and `makeStageWeapon` (`render-fx.js:52-76`) paths for these
  ids; check the trail size switch (`WEAPON_ROWS[id] !== undefined ? 60 : ...`, `render-fx.js:515`).
  `tools/build-combat-sprites.py` regenerates `combat.png` from code, so it must paste the authored rows
  or it will drop them. **Flail:** the renderer swings the flail with `flail(g, o, P)`, which crops the
  ball from the procedural canvas; giving the flail a sheet row bypasses that swing. Either keep the swing
  and replace only the procedural canvas with this art at its old 46x16 layout, or accept a rigid flail.
  7g-7i only show before the Shadow sheet loads (low priority).
- **Accept:** [ ] grip on (32,32), pointing right; [ ] nothing past x 62 or past the cell; [ ] same
  outline and shading as scimitar/mace rows; [ ] frames 1, 2 and 4 identical; [ ] transparent.

## Row 8: caster, healer and bow tiers (owner decision first)

The 39 tiers share six gear sprites tinted 32% (`render-fx.js:78-102`). The audit says this may be
intended; nothing in the repo asks for one sprite per tier. **Ask the owner before generating.** If
wanted, each tier gets its own logical row (45-83 after row 7), and the tint is not applied to it.

Accepted gear rows to attach: staff 0 (mage) and 1 (healer), wand 24, rod 25/27, scepter 26/28, bow 2,
crossbow 29 (`CLASS_ROWS`). Their frames: staff, wand, rod and scepter = rest, charge sparkle, release
flare, small fading sparkle; bow and crossbow = rest, drawn with an arrow or bolt nocked pointing right,
release, recover (`tools/build-combat-sprites.py` `staff`, `bow`, `crossbow`). Cast offsets
(`CAST_POSES`) assume the same grip at (32,32) and the same overall length per gear type, so keep each
tier within the size of its gear type's accepted row.

### Template T5: class gear tier

```text
Subject: {NAME}, tier {TIER} {CLASS} weapon in Sproto Coop Battle, a {GEAR}, the same size, pixel style and outline as the attached {GEAR} row.
Sheet: one 1024x1024 image, an invisible 2x2 grid of four 512x512 cells, reading order. Each cell is a 64x64 pixel sprite drawn with 8x8 blocks, grip exactly at the centre (pixel 32,32), {ORIENTATION}. Same object in the same position in all four cells.
Look: {LOOK} The signature colour is {TINT}; use it for the gem, glow or limb accents, with one darker and one lighter step of it, and #14121c outline.
{FRAMES}
No hand, no arm, no text or runes with letters.
```

`{ORIENTATION}`: staff, wand, rod, scepter, crossbow = "lying horizontal, head pointing RIGHT"; bow =
"upright, the bow's back to the right and the string on the left, as in the attached bow row".
`{FRAMES}` for staff/wand/rod/scepter: "Frame 1: rest. Frame 2: a small sparkle of {TINT} light at the
head. Frame 3: release: a bright {TINT} flare at the head with two short rays. Frame 4: one fading
sparkle." For bow/crossbow: "Frame 1: rest, string straight. Frame 2: drawn, an arrow (bolt) nocked and
pointing right. Frame 3: release, string snapped forward, the shaft just leaving. Frame 4: recover, string
settling."

Tier data is from `sim.js:36-96` (id, gear, tint). `{LOOK}` is **proposed** (the repo has names only).

| Class | Tier | Id (`{NAME}`) | `{GEAR}` | `{TINT}` | `{LOOK}` (proposed) |
| --- | --- | --- | --- | --- | --- |
| Mage | 1 | apprentice-wand | wand | `#b38dff` | Plain pale birch wand, a small round violet crystal at the tip. |
| Mage | 2 | ember-wand | wand | `#ff996b` | Charred black wand, a glowing ember coal held in the split tip. |
| Mage | 3 | frost-staff | staff | `#a3e8ff` | Pale ash staff crowned with a cluster of ice-blue crystal shards. |
| Mage | 4 | storm-rod | rod | `#f1e98b` | Short steel rod coiled with copper wire, a pale yellow spark orb on the end. |
| Mage | 5 | glass-scepter | scepter | `#ffafde` | Clear glass scepter, a pink faceted gem in a silver cage. |
| Mage | 6 | runic-staff | staff | `#a393ff` | Dark oak staff with blank carved grooves (no glyphs), a periwinkle gem. |
| Mage | 7 | cinder-staff | staff | `#f66e56` | Blackened iron staff, a red-orange cinder gripped in a three-prong claw. |
| Mage | 8 | prism-wand | wand | `#e8b5ff` | White wand, a lilac triangular prism at the tip. |
| Mage | 9 | rift-scepter | scepter | `#f080bf` | Dark scepter whose head is a magenta crescent split open. |
| Mage | 10 | thunder-staff | staff | `#fbe87e` | Brass staff, a forked yellow bolt-shaped head. |
| Mage | 11 | astral-rod | rod | `#8bbaff` | Midnight-blue rod, a small blue star gem with a thin orbit ring. |
| Mage | 12 | void-staff | staff | `#b279fa` | Obsidian staff, a hollow ring around a dark violet orb. |
| Mage | 13 | nova-scepter | scepter | `#f7b6f8` | Gold scepter, a radiant pink-white starburst gem. |
| Healer | 1 | mending-rod | rod | `#9cf2ae` | Pale wood rod, a mint cross-shaped gem (as the healer staff). |
| Healer | 2 | field-staff | staff | `#d4e590` | Plain ash staff wrapped in a cloth bandage, a leaf-green tip. |
| Healer | 3 | mercy-scepter | scepter | `#f0d89a` | Brass scepter, a rounded soft amber gem. |
| Healer | 4 | bloom-rod | rod | `#f8a8c7` | Green stem rod, a pink flower bud head. |
| Healer | 5 | sanctuary-staff | staff | `#83d9c6` | White stone staff, a teal arch-shaped head. |
| Healer | 6 | dawn-scepter | scepter | `#ffbf8e` | Gold scepter, a peach sun disc. |
| Healer | 7 | grove-staff | staff | `#b5ed7e` | Living branch staff, a few green leaves at the top. |
| Healer | 8 | halo-rod | rod | `#f2e885` | Silver rod, a small yellow halo ring floating above the tip. |
| Healer | 9 | haven-scepter | scepter | `#83c9ee` | Silver scepter, a sky-blue droplet gem. |
| Healer | 10 | renewal-staff | staff | `#97d69a` | Spiral-grown wood staff, a green seed orb. |
| Healer | 11 | beacon-rod | rod | `#f5bfa3` | Brass rod, a small lantern head glowing apricot. |
| Healer | 12 | concord-scepter | scepter | `#d5afff` | Twin-pronged lilac scepter holding a pale orb between the prongs. |
| Healer | 13 | marina-staff | staff | `#99efdf` | Driftwood staff, a seafoam shell and pearl head. |
| Ranged | 1 | shortbow | bow | `#f7c171` | Short plain bow, amber grip wrap. |
| Ranged | 2 | recurve | bow | `#fcca8e` | Recurve bow with curled tips, tan. |
| Ranged | 3 | longbow | bow | `#bde18a` | Tall plain longbow (full cell height), green grip. |
| Ranged | 4 | hand-crossbow | crossbow | `#b5cee9` | Small steel crossbow, pale blue fittings. |
| Ranged | 5 | reflex-bow | bow | `#77dabe` | Strongly reflexed limbs, teal wrap. |
| Ranged | 6 | warbow | bow | `#fa9a76` | Thick heavy bow, coral-red wrap, iron tips. |
| Ranged | 7 | scout-crossbow | crossbow | `#e0dc95` | Light wooden crossbow, khaki fittings. |
| Ranged | 8 | compound-bow | bow | `#91cff2` | Bow with two small pulley wheels at the tips, sky-blue. |
| Ranged | 9 | greatbow | bow | `#f2ab79` | Huge reinforced bow, orange-tan. |
| Ranged | 10 | repeater | crossbow | `#f1b1d0` | Crossbow with a box magazine on top, pink accents. |
| Ranged | 11 | piercer-bow | bow | `#d3d98e` | Slim bow with a long arrow rest, olive. |
| Ranged | 12 | siege-crossbow | crossbow | `#d2b2ed` | Heavy crossbow with a winding crank, lilac. |
| Ranged | 13 | starbow | bow | `#ffdd95` | Gold bow with star-shaped tips. |

- **Output spec:** four 64x64 cels per tier, new logical rows 45-83 of `combat.png` (512x2688 with
  row 7 included). Raw: `art/fx/class-gear/{class}-{tier}-{id}-sheet.png`.
- **Code change needed (not made):** a per-tier row map alongside `CLASS_ROWS` used by `gear()`,
  `pairTipLength` and `PAIR_TIP`; skip the 32% tint for tiers with their own row; extend
  `tools/build-combat-sprites.py` to paste authored rows.
- **Accept:** [ ] each tier distinct in silhouette, not only in colour; [ ] same length as its gear
  type's accepted row; [ ] grip at (32,32); [ ] no letters or runes; [ ] transparent.
