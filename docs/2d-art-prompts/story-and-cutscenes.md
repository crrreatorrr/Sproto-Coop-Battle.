# Story characters and cutscene stills (audit row 13)

Back to the [index](../2D-ART-PROMPTS.md). Rules for this whole file come from
`docs/cutscene-art/STYLE_GUIDE.md` (cast, objects, palette, negatives) and
`docs/cutscene-art/IMPLEMENTATION_MAP.md` (order and wiring); if a line here and those docs ever differ,
those docs win.

- The reference sheets (13a-13e) are **model sheets for the stills only**. The game never shows them,
  so they keep the flat `#100c1c` background and the **cutscene anchor** (index section 1.3), not the
  sprite lock. Save them under `art/cutscenes/sheets/` and attach them to the stills that name them.
- The stills (CS-01 to CS-22) are full scenes: no transparency, no key colour.
- Nothing in this file needs a code change to *make* the art. Showing the stills needs the wiring that
  `docs/cutscene-art/README.md` holds back until the owner says the images exist (load
  `public/assets/cutscenes/<id>.webp` in `main.js`; story speakers stay `off: true` in `story.js:38-42`).
  Not made.
- Make 13a and 13b first: CS-01 and CS-08 need them.

## 13a. Nobu character sheet

- **Purpose:** keeps Nobu the same in CS-01 (small, at the door slot) and CS-08 (the lead). The repo has
  no Nobu sprite; `story.js` gives his line colour `#7aff8a`.
- **Attach:** `public/assets/menus/pier.webp` (pixel style and light); one boss phase-1 sheet for iron
  and rivet style, for example `public/assets/bosses/01-marina-bront-p1.webp`.
- **Not a humanoid:** no T-pose. A turnaround instead.

```text
Character model sheet, pixel art, for Sproto Coop Battle: Nobu, a small talking mechanical pet. Same chunky pixel style as the attached pixel paintings and mecha sprites: crisp visible square pixels, thick #14121c contours, flat color steps, dithered glow, no anti-aliasing, no soft painting, no 3D render.
Nobu: a small iron animal about the size of a dog, four short sturdy legs, a compact rounded body of dark riveted iron (#3a3448, #5a5068, highlight #8a8098), a short stubby tail, a blocky head with a round speaker grille where a mouth would be. He has NO mouth. Two round eye-lights glowing green #7aff8a, with a soft dithered green glow. One small antenna-free bolt on top of the head. Mechanical on purpose, but friendly and pet-like.
Not a sproto, not a cone, not a robot person, not a sproto in a suit of armor, no clothing.
Layout: one 1536x1024 landscape image showing the same Nobu three times at the same scale on one ground line: left, side view facing right, standing; middle, front view, standing; right, side view facing right, crouched low with head lowered, as he would crouch at a door slot. Generous space between the three.
Background: plain flat #100c1c, no floor, no shadow, no text, no labels, no arrows, no color swatches.
```

- **Output spec:** 1536x1024 master at `art/cutscenes/sheets/nobu.png`; keep as is (reference only, not
  shipped, no reduction).
- **Accept:** [ ] four legs, iron, speaker grille, no mouth; [ ] eyes `#7aff8a`; [ ] the three views are
  the same animal; [ ] reads as a pet, not a person; [ ] no text.

## 13b. High Sproto (T-pose and doorway pose) and the CS-01 roster sheets

- **Purpose:** High Sproto appears in **CS-01 only**, holding the door (`STYLE_GUIDE.md`, "High Sproto").
  The story speaker is not on the roster (`story.js:16`), but a playable fighter `highsproto` exists
  (roster slot 37), and its frames are the best identity reference.
- **Attach:** `public/assets/fighters/highsproto/native-0.webp` and `atlas.webp`; the row 9 T-pose sheet
  `art/fighters/highsproto/tpose.png` if already made. Do **not** attach the Hatchery boss sheet
  (`09-hatchery-highsproto-*`): that machine is not him.
- **Images:** 2. If row 9's `highsproto` T-pose sheet is already accepted and has no weapon, copy it
  and make only the doorway pose.

T-pose (F1 shape, with the cutscene anchor in place of the sprite lock):

```text
Character reference sheet for High Sproto, a story character in Sproto Coop Battle. Match the attached sprites exactly: same character, proportions and colors, chunky pixel art with crisp square pixels and thick #14121c contour.
High Sproto: a sproto, a furry consciousness, not a robot: blue fur, a yellow jagged crown-like crest of hair, half-lidded yellow eyes with red pupils, a wide red mouth, a red jacket with white cuffs, dark shoes. Big head, small body, flat colors.
Pose: T-pose, standing straight, facing the viewer (front view), arms held straight out to the sides at shoulder height with open hands, legs straight and slightly apart, feet flat. No weapon, nothing in the hands.
Canvas: one 1024x1536 portrait image, the full body centred, feet on a line about 1350 px from the top, generous empty margin.
Background: plain flat #100c1c, no floor, no shadow, no text, no labels, no arrows, no color swatches.
```

Doorway pose:

```text
Pixel-art character pose for Sproto Coop Battle, the same High Sproto as the attached reference sheet: blue fur, yellow jagged crown-hair, half-lidded yellow eyes with red pupils, wide red mouth, red jacket, white cuffs, dark shoes. Crisp square pixels, thick #14121c contour, flat colors.
Pose: standing in a doorway seen from the front-left (three-quarter view toward the right), one hand resting on the door frame, the other arm relaxed at his side, weight on the back foot, calm and watchful. He holds the door and does not step out. Draw a plain dark rectangular door frame around him (no handle, no keyhole, no sign). No weapon.
Canvas: one 1024x1536 portrait image, the frame and figure centred with margin.
Background: plain flat #100c1c outside the frame and a darker #07060d inside the doorway, no floor shadow, no text.
```

- **Output spec:** `art/cutscenes/sheets/high-sproto-tpose.png`, `art/cutscenes/sheets/high-sproto-door.png`
  (masters, not shipped).
- **CS-01 roster sheets (no new images counted here):** CS-01 is the only still that shows players:
  Sheriff (`sproto3106`), VAMP (`vamp`), Sprotel Bitcoin (`guest10`) and Golden Sproto (`rivet`), all four
  in row 10. Reuse their row 10 T-pose sheets (`art/fighters/<id>/tpose.png`), copied to
  `art/cutscenes/sheets/<id>-tpose.png`. The STYLE_GUIDE wants **no letters or marks** on them (a plain
  gold star for Sheriff, a plain gold disc for VAMP, a blank square buckle for Sprotel): if a row 10 sheet
  shows a letter or logo, regenerate it with F1, adding the STYLE_GUIDE line for that character
  ("Weapons on this still only" and the cast block in `STYLE_GUIDE.md`), and count it under row 10.
- **Accept:** [ ] matches the `highsproto` sprites; [ ] arms straight out, front view (T-pose); [ ] no
  weapon in either image; [ ] no text; [ ] not mechanical.

## 13c. The Voice motif sheet

- **Purpose:** one consistent way to draw the Voice, which has **no body, no mouth, no mask and no
  silhouette** and never appears in the quantum realm (CS-19 onward). `story.js` line colour `#ff8a8a`.
- **Attach:** `public/assets/menus/pier.webp` for pixel style; a boss sheet with a hull speaker, for
  example `public/assets/bosses/03-mudline-crapto-p1.webp`.
- **Not a humanoid:** no T-pose.

```text
Motif sheet, pixel art, for Sproto Coop Battle: how "the Voice" shows in a scene. The Voice is an alarm with no body: it is only ever a speaker grille with no mouth, or a ripple in the air with no source. Never a face, a mask, a figure, a silhouette, a ghost, eyes or hands. Chunky pixel style: crisp square pixels, thick #14121c contours, flat color steps, dithered glow, no anti-aliasing.
Layout: one 1536x1024 landscape image, a 3 by 2 arrangement of six separate motifs on the same scale, with generous space between them:
1. a round iron speaker grille bolted to a plate, its slots glowing faint red #ff8a8a;
2. the same grille with three concentric red #ff8a8a sound rings spreading from it;
3. a rectangular grille set into a riveted machine hull panel, glowing red;
4. a ripple in empty air: two or three thin red #ff8a8a concentric distortion rings with nothing at the centre;
5. the same ripple over still dark water, the rings repeated in the water;
6. a speaker horn on a short pole, red glow in the throat, no mouth.
Background: plain flat #100c1c, no text, no labels, no numbers, no arrows.
```

- **Output spec:** `art/cutscenes/sheets/voice.png` (reference only).
- **Accept:** [ ] no face, mouth, eyes, mask or body anywhere; [ ] red `#ff8a8a` used as the only glow;
  [ ] six motifs, no numbers drawn; [ ] no text.

## 13d. The Egregore study (CS-20 only)

- **Purpose:** the look of the Egregore for CS-20, the only still where it may appear: a choir, a storm
  of voices; not one throat, not a robot, not a face in the sky, not a god. Line colour `#d2c4ff`;
  "orbit flash" in `drawStoryFxNow`.
- **Attach:** the CS-20 prompt block below (for scene context); `public/assets/stages/10-back.jpg` (the verse) for
  violet `#6a5cff`.
- **Not a humanoid:** no T-pose.

```text
Pixel-art concept study for Sproto Coop Battle: the Egregore, a choir, a storm of many voices. It is not one being: no face, no head, no eyes, no body, no throat, no robot, no hands, no god figure. Draw it as a vast turning storm of hundreds of tiny pale-lilac #d2c4ff and gold #ffd23d light flecks and thin curved sound-wave arcs, swirling in overlapping orbits like a murmuration, denser at the centre, with faint violet #6a5cff haze. Small bright points flicker along the orbits like many separate voices.
Chunky pixel style: crisp square pixels, dithered glow, flat color steps, no anti-aliasing, no soft painting, no 3D.
Canvas: one 1536x1024 landscape image, the storm centred and filling most of the frame.
Background: night #07060d to #100c1c, no ground, no text, no letters, no symbols, no watermark.
```

- **Output spec:** `art/cutscenes/sheets/egregore.png` (reference only; attach to CS-20 only).
- **Accept:** [ ] no face or figure can be read in it; [ ] colours `#d2c4ff`, gold and violet only;
  [ ] reads as many voices, not one; [ ] no text.

## 13e. The Printer prop sheet

- **Purpose:** a stable design for the Printer, the press that casts minds and hollow echoes, from CS-19
  on. `STYLE_GUIDE.md`: "iron press, tray, heat still in the metal, one failed hollow in the tray (a dark
  unfinished sproto shape with no open eyes)". It is not a person and not a robot factory with a face.
- **Attach:** `public/assets/bosses/12-codebreak-sproto3106-p1.webp` (iron, gold trim, blue core style);
  `public/assets/menus/pier.webp` for pixel style.

```text
Prop model sheet, pixel art, for Sproto Coop Battle: the Printer, a heavy iron press. Chunky pixel style: crisp square pixels, thick #14121c contours, flat color steps, dithered glow, no anti-aliasing, no 3D.
The Printer: a squat heavy iron press about twice as tall as a sproto, dark iron #2a2438 and #4a4258 with gold #ffd23d trim bands and big rivets, a massive flat press plate on two thick screw columns, a wide shallow tray at the bottom glowing warm orange from heat still in the metal, the tray holding wet blank ink #14121c with a faint sheen. In the tray lies one failed hollow: a dark unfinished sproto shape, big head and small body, no open eyes, no features. No face on the machine, no eyes, no mouth, no screen, no words.
Layout: one 1536x1024 landscape image: left, the Printer in side view; right, the same Printer in three-quarter front view, same scale, same ground line.
Background: plain flat #100c1c, no floor, no text, no labels, no logos.
```

- **Output spec:** `art/cutscenes/sheets/printer.png` (reference only).
- **Accept:** [ ] no face or screen on the machine; [ ] the failed hollow has no open eyes; [ ] warm tray,
  gold trim; [ ] two views match; [ ] no text.

## Cutscene stills CS-01 to CS-22

The prompts below are the act files' prompts, copied verbatim (style anchor, scene, negative block);
the act files stay the source. Priorities are from `docs/cutscene-art/CUTSCENE_INDEX.md` (14 must, 8
should); make the **must** stills first, in `IMPLEMENTATION_MAP.md` order.

**Output rules for every still:** request one landscape image (1536x1024). Crop to 1536x864 (16:9),
keeping the top 24 and bottom 56 px safe bands of the 640x360 frame empty of faces, hands, glass and the
key prop; reduce to **640x360** (nearest-neighbour after a clean 2.4x crop, or Lanczos then palette
quantise to the style-anchor colours, then check pixel crispness at 100%); save the master as
`art/cutscenes/<id>.png`. The shipped file `public/assets/cutscenes/<id>.webp` (lossless WebP) is
written only when the wiring change lands.

### CS-01: The Heartbeat Door

- **Purpose:** Briefing, before stage 1 (act 1, priority **must**). Lead: The four roster sprotos (Sheriff, VAMP, Sprotel, Golden). High Sproto holds the door. Nobu is at the slot.
- **Attach:** `public/assets/menus/pier.webp`; `public/assets/fighters/portraits.png`; your accepted roster sheets for Sheriff, VAMP, Sprotel Bitcoin and Golden Sproto (13b, `art/cutscenes/sheets/<id>-tpose.png`); your accepted High Sproto sheet (13b); your accepted Nobu sheet (13a, `art/cutscenes/sheets/nobu.png`).
- **Source of the prompt:** `docs/cutscene-art/cutscenes/act-1-opening.md` § CS-01, copied verbatim (style anchor, scene, negative block). If the two ever differ, the act file wins.

```text
Pixel-art story still for Sproto Coop Battle, matching the shipped 640×360 menu paintings in public/assets/menus/ and the stage panoramas in public/assets/stages/, plus the chunky fighter and mecha sprites. Aspect 16:9, 640×360. Crisp visible square pixels, nearest-neighbor edges, dithered lamps and neon, thick black contours, flat color steps, no anti-aliasing, no soft painting, no 3D, no photo. Side-view beat-em-up belt: horizon in the upper half, floor band in the lower third. Sprotos, when one is allowed, are big-headed small-bodied furry fighters with flat colors and red mouths. They are not machines. Mecha are bulky iron with gold or colored trim and a round glass cockpit. A hollow or a gripped mind shows only as magenta light in the eyes. The Voice has no body and no mouth. Colors to hold: night #07060d and #100c1c, menu ink #0a1830, gold #ffd23d, cream #fff0be, outline #14121c, marina water #6ec6ff and #2f6fae, bar neon #ff4fd8 on #1a0b2e, trench mud #5a4428, ranch sunset #ff8a3a, neon cyan #22c3c9, circuit green #4fd86a, castle stone #8a8fb8, crown fire #e8c43a, hatchery eggs #d87ab0, verse violet #6a5cff, rooftop #ff6a3a, shaft light #3affc8, last-call teal #24d8df.

The only sprotos in frame are Sheriff (blue fur, red bandana, red jacket, plain gold star), VAMP (blue fur, swept blue hair, red vest, plain gold disc), Sprotel Bitcoin (blue fur, red coat and hat with white trim, blank square buckle), and Golden Sproto (yellow fur, black suit, red tie), plus High Sproto in the door (blue fur, yellow jagged crown-hair, red jacket, no weapon). Nobu is a small iron animal with a speaker grille and green eye-lights.

Night marina pier, wooden boards, warm lamps, palms and a yacht far off, the same pixel light as a cozy pixel pier at sunset going to night. No gangway signs. At the end of the boards a plain door with no handle and no keyhole, one heart-shaped slot, a small clear vessel in the slot pulsing warm. The door is ajar onto a darker, too-still copy of the same water. Four armed furry sprotos walk the boards toward it, weapons lowered: a katana, a short violet wand, a green rod, a short bow. High Sproto stands in the doorway and does not step out. Nobu crouches at the slot. A speaker grille on the door has no mouth. Leave the bottom 56 pixels as boards only, and the top 24 as sky only.

NEGATIVE: no text, no letters, no numbers, no digits, no captions, no speech bubbles, no logos, no watermark, no UI. Do not depict sprotos as robots. No creator, no egregore, no maker, no storm of voices. No player other than the four roster sprotos named above. No fifth fighter. No extra hero.
```

- **Output:** request one landscape image (1536x1024). Crop to 16:9 (1536x864, keep the safe bands), reduce to **640x360**, save the master as `art/cutscenes/cs-01-heartbeat-door.png`; the shipped file is `public/assets/cutscenes/cs-01-heartbeat-door.webp` (lossless WebP) only when the wiring change lands.
- **Accept:** Exactly four sprotos plus High Sproto in the door; Nobu at the slot; door has no handle or keyhole; the vessel in the heart-shaped slot glows warm. No text, letters or numerals anywhere; faces, hands, glass and the key prop stay out of the top 24 px and bottom 56 px; reads as chunky pixel art at 100% zoom.

### CS-02: Wrong Water

- **Purpose:** Tidebreak Marina, boss enter (act 1, priority **must**). Lead: Abyssal Salvager (`01-marina-bront`).
- **Attach:** `public/assets/stages/01-back.jpg`; `public/assets/bosses/01-marina-bront-p1.webp`; `public/assets/shadows/01.webp`.
- **Source of the prompt:** `docs/cutscene-art/cutscenes/act-1-opening.md` § CS-02, copied verbatim (style anchor, scene, negative block). If the two ever differ, the act file wins.

```text
Pixel-art story still for Sproto Coop Battle, matching the shipped 640×360 menu paintings in public/assets/menus/ and the stage panoramas in public/assets/stages/, plus the chunky fighter and mecha sprites. Aspect 16:9, 640×360. Crisp visible square pixels, nearest-neighbor edges, dithered lamps and neon, thick black contours, flat color steps, no anti-aliasing, no soft painting, no 3D, no photo. Side-view beat-em-up belt: horizon in the upper half, floor band in the lower third. Sprotos, when one is allowed, are big-headed small-bodied furry fighters with flat colors and red mouths. They are not machines. Mecha are bulky iron with gold or colored trim and a round glass cockpit. A hollow or a gripped mind shows only as magenta light in the eyes. The Voice has no body and no mouth. Colors to hold: night #07060d and #100c1c, menu ink #0a1830, gold #ffd23d, cream #fff0be, outline #14121c, marina water #6ec6ff and #2f6fae, bar neon #ff4fd8 on #1a0b2e, trench mud #5a4428, ranch sunset #ff8a3a, neon cyan #22c3c9, circuit green #4fd86a, castle stone #8a8fb8, crown fire #e8c43a, hatchery eggs #d87ab0, verse violet #6a5cff, rooftop #ff6a3a, shaft light #3affc8, last-call teal #24d8df.

A pixel marina at warm sunset, palms, a white yacht, wooden piers, water #6ec6ff that is unnaturally still, the same small wave repeated. On the right a bulky dark-iron diver mecha with gold rivets and a heavy hammer, round cockpit glass, accent #3a7bd5. Inside the glass a flat mouthless face with magenta eyes, not a body standing on the dock. Two small darkened furry figures in the mid-ground, purple-washed, eyes flat magenta, not heroes. The near boards are empty. Leave the bottom 56 pixels as planks only, and the top 24 as sky only.

NEGATIVE: no text, no letters, no numbers, no digits, no captions, no subtitles, no speech bubbles, no logos, no watermark, no signature, no UI, no health bars, no menu frames, no banners with marks, no signs with writing. Do not depict sprotos as robots, androids, cyborgs, or metal people. Mecha and Nobu may be mechanical. No creator, no egregore, no maker, no author, no god, no face in the sky, no storm of voices, no figure watching from outside the world. No player character, no hero, no party, no protagonist, no hand, no weapon arm, no player shadow, no player silhouette, no player reflection, and no over-the-shoulder view.
```

- **Output:** request one landscape image (1536x1024). Crop to 16:9 (1536x864, keep the safe bands), reduce to **640x360**, save the master as `art/cutscenes/cs-02-wrong-water.png`; the shipped file is `public/assets/cutscenes/cs-02-wrong-water.webp` (lossless WebP) only when the wiring change lands.
- **Accept:** Salvager on the right matches the phase-1 sheet; the face in the glass is flat and mouthless with magenta eyes; hollows are dull, purple-washed and not heroes; the same wavelet repeats. No text, letters or numerals anywhere; faces, hands, glass and the key prop stay out of the top 24 px and bottom 56 px; reads as chunky pixel art at 100% zoom.

### CS-03: The Seam

- **Purpose:** Tidebreak, stage clear (act 1, priority **must**). Lead: Marina Anchor (object).
- **Attach:** `public/assets/stages/01-back.jpg`; `public/assets/bosses/01-marina-bront-p2.webp` (the heap is this machine, dark); your accepted CS-02 master (same dock).
- **Source of the prompt:** `docs/cutscene-art/cutscenes/act-1-opening.md` § CS-03, copied verbatim (style anchor, scene, negative block). If the two ever differ, the act file wins.

```text
Pixel-art story still for Sproto Coop Battle, matching the shipped 640×360 menu paintings in public/assets/menus/ and the stage panoramas in public/assets/stages/, plus the chunky fighter and mecha sprites. Aspect 16:9, 640×360. Crisp visible square pixels, nearest-neighbor edges, dithered lamps and neon, thick black contours, flat color steps, no anti-aliasing, no soft painting, no 3D, no photo. Side-view beat-em-up belt: horizon in the upper half, floor band in the lower third. Sprotos, when one is allowed, are big-headed small-bodied furry fighters with flat colors and red mouths. They are not machines. Mecha are bulky iron with gold or colored trim and a round glass cockpit. A hollow or a gripped mind shows only as magenta light in the eyes. The Voice has no body and no mouth. Colors to hold: night #07060d and #100c1c, menu ink #0a1830, gold #ffd23d, cream #fff0be, outline #14121c, marina water #6ec6ff and #2f6fae, bar neon #ff4fd8 on #1a0b2e, trench mud #5a4428, ranch sunset #ff8a3a, neon cyan #22c3c9, circuit green #4fd86a, castle stone #8a8fb8, crown fire #e8c43a, hatchery eggs #d87ab0, verse violet #6a5cff, rooftop #ff6a3a, shaft light #3affc8, last-call teal #24d8df.

Same pixel marina, now quieter. A heavy blank iron anchor lies on wet planks in the lower middle, no plate and no engraving. The water is too still except one jagged seam where a brighter, less regular glint shows through. At the right edge, a fallen dark-iron mecha is scrap, glass dark, not the focus. The foreground boards are empty. Leave the bottom 56 pixels as planks and water only, and the top 24 as sky only.

NEGATIVE: no text, no letters, no numbers, no digits, no captions, no subtitles, no speech bubbles, no logos, no watermark, no signature, no UI, no health bars, no menu frames, no banners with marks, no signs with writing. Do not depict sprotos as robots, androids, cyborgs, or metal people. Mecha and Nobu may be mechanical. No creator, no egregore, no maker, no author, no god, no face in the sky, no storm of voices, no figure watching from outside the world. No player character, no hero, no party, no protagonist, no hand, no weapon arm, no player shadow, no player silhouette, no player reflection, and no over-the-shoulder view.
```

- **Output:** request one landscape image (1536x1024). Crop to 16:9 (1536x864, keep the safe bands), reduce to **640x360**, save the master as `art/cutscenes/cs-03-the-seam.png`; the shipped file is `public/assets/cutscenes/cs-03-the-seam.webp` (lossless WebP) only when the wiring change lands.
- **Accept:** Anchor centred on wet planks with no plate; Salvager only a dark heap at the edge; one seam in the water with a brighter glint; no hands. No text, letters or numerals anywhere; faces, hands, glass and the key prop stay out of the top 24 px and bottom 56 px; reads as chunky pixel art at 100% zoom.

### CS-04: His Stools

- **Purpose:** Last Light Bar, boss enter (act 1, priority **should**). Lead: Wrist Axe Walker (`02-last-light-vela`).
- **Attach:** `public/assets/stages/02-back.jpg`; `public/assets/bosses/02-last-light-vela-p1.webp`.
- **Source of the prompt:** `docs/cutscene-art/cutscenes/act-1-opening.md` § CS-04, copied verbatim (style anchor, scene, negative block). If the two ever differ, the act file wins.

```text
Pixel-art story still for Sproto Coop Battle, matching the shipped 640×360 menu paintings in public/assets/menus/ and the stage panoramas in public/assets/stages/, plus the chunky fighter and mecha sprites. Aspect 16:9, 640×360. Crisp visible square pixels, nearest-neighbor edges, dithered lamps and neon, thick black contours, flat color steps, no anti-aliasing, no soft painting, no 3D, no photo. Side-view beat-em-up belt: horizon in the upper half, floor band in the lower third. Sprotos, when one is allowed, are big-headed small-bodied furry fighters with flat colors and red mouths. They are not machines. Mecha are bulky iron with gold or colored trim and a round glass cockpit. A hollow or a gripped mind shows only as magenta light in the eyes. The Voice has no body and no mouth. Colors to hold: night #07060d and #100c1c, menu ink #0a1830, gold #ffd23d, cream #fff0be, outline #14121c, marina water #6ec6ff and #2f6fae, bar neon #ff4fd8 on #1a0b2e, trench mud #5a4428, ranch sunset #ff8a3a, neon cyan #22c3c9, circuit green #4fd86a, castle stone #8a8fb8, crown fire #e8c43a, hatchery eggs #d87ab0, verse violet #6a5cff, rooftop #ff6a3a, shaft light #3affc8, last-call teal #24d8df.

A pixel nightclub interior, pipes on the ceiling, warm bulbs, orange couches, shelves of bottles, neon shapes in magenta #ff4fd8 that are abstract and contain no glyphs. A row of empty bar stools. Behind them a walking iron machine with axes mounted at the wrists, purple accent #b04fd8, round glass, a flat mouthless face with magenta eyes. A round speaker grille on the wall, no mouth. No one on the stools and no one in the foreground. Leave the bottom 56 pixels as floor only, and the top 24 as ceiling only.

NEGATIVE: no text, no letters, no numbers, no digits, no captions, no subtitles, no speech bubbles, no logos, no watermark, no signature, no UI, no health bars, no menu frames, no banners with marks, no signs with writing. Do not depict sprotos as robots, androids, cyborgs, or metal people. Mecha and Nobu may be mechanical. No creator, no egregore, no maker, no author, no god, no face in the sky, no storm of voices, no figure watching from outside the world. No player character, no hero, no party, no protagonist, no hand, no weapon arm, no player shadow, no player silhouette, no player reflection, and no over-the-shoulder view.
```

- **Output:** request one landscape image (1536x1024). Crop to 16:9 (1536x864, keep the safe bands), reduce to **640x360**, save the master as `art/cutscenes/cs-04-his-stools.png`; the shipped file is `public/assets/cutscenes/cs-04-his-stools.webp` (lossless WebP) only when the wiring change lands.
- **Accept:** Lead matches its attached sheet; mecha cockpit face flat, mouthless, magenta or empty eyes; no player sprotos. No text, letters or numerals anywhere; faces, hands, glass and the key prop stay out of the top 24 px and bottom 56 px; reads as chunky pixel art at 100% zoom.

### CS-05: Where the Mud Woke

- **Purpose:** Mudline Trenches, stage start (act 1, priority **must**). Lead: Trench Excavator (`03-mudline-crapto`).
- **Attach:** `public/assets/stages/03-back.jpg`; `public/assets/bosses/03-mudline-crapto-p1.webp`.
- **Source of the prompt:** `docs/cutscene-art/cutscenes/act-1-opening.md` § CS-05, copied verbatim (style anchor, scene, negative block). If the two ever differ, the act file wins.

```text
Pixel-art story still for Sproto Coop Battle, matching the shipped 640×360 menu paintings in public/assets/menus/ and the stage panoramas in public/assets/stages/, plus the chunky fighter and mecha sprites. Aspect 16:9, 640×360. Crisp visible square pixels, nearest-neighbor edges, dithered lamps and neon, thick black contours, flat color steps, no anti-aliasing, no soft painting, no 3D, no photo. Side-view beat-em-up belt: horizon in the upper half, floor band in the lower third. Sprotos, when one is allowed, are big-headed small-bodied furry fighters with flat colors and red mouths. They are not machines. Mecha are bulky iron with gold or colored trim and a round glass cockpit. A hollow or a gripped mind shows only as magenta light in the eyes. The Voice has no body and no mouth. Colors to hold: night #07060d and #100c1c, menu ink #0a1830, gold #ffd23d, cream #fff0be, outline #14121c, marina water #6ec6ff and #2f6fae, bar neon #ff4fd8 on #1a0b2e, trench mud #5a4428, ranch sunset #ff8a3a, neon cyan #22c3c9, circuit green #4fd86a, castle stone #8a8fb8, crown fire #e8c43a, hatchery eggs #d87ab0, verse violet #6a5cff, rooftop #ff6a3a, shaft light #3affc8, last-call teal #24d8df.

A pixel brick sewer trench, arches, moss, hanging warm lamps at a repeated spacing, green water in a channel, mud #5a4428. The same crack repeats along the brick. Blank plates on the pipes, no marks. A mud-caked digging mecha stands in the channel, iron stained brown, accent #7a6a3a, round glass with a flat mouthless face and magenta eyes, and a speaker grille on the hull with no mouth. The near mud is empty, with no footprints. Leave the bottom 56 pixels as mud and water only, and the top 24 as dark brick only.

NEGATIVE: no text, no letters, no numbers, no digits, no captions, no subtitles, no speech bubbles, no logos, no watermark, no signature, no UI, no health bars, no menu frames, no banners with marks, no signs with writing. Do not depict sprotos as robots, androids, cyborgs, or metal people. Mecha and Nobu may be mechanical. No creator, no egregore, no maker, no author, no god, no face in the sky, no storm of voices, no figure watching from outside the world. No player character, no hero, no party, no protagonist, no hand, no weapon arm, no player shadow, no player silhouette, no player reflection, and no over-the-shoulder view.
```

- **Output:** request one landscape image (1536x1024). Crop to 16:9 (1536x864, keep the safe bands), reduce to **640x360**, save the master as `art/cutscenes/cs-05-where-the-mud-woke.png`; the shipped file is `public/assets/cutscenes/cs-05-where-the-mud-woke.webp` (lossless WebP) only when the wiring change lands.
- **Accept:** Lead matches its attached sheet; mecha cockpit face flat, mouthless, magenta or empty eyes; no player sprotos. No text, letters or numerals anywhere; faces, hands, glass and the key prop stay out of the top 24 px and bottom 56 px; reads as chunky pixel art at 100% zoom.

### CS-06: Dead Yield

- **Purpose:** Sproto Ranch, boss enter (act 2, priority **should**). Lead: Cursed Lantern (`04-ranch-zephyr`).
- **Attach:** `public/assets/stages/04-back.jpg`; `public/assets/bosses/04-ranch-zephyr-p1.webp`; `public/assets/shadows/04.webp`.
- **Source of the prompt:** `docs/cutscene-art/cutscenes/act-2-the-press.md` § CS-06, copied verbatim (style anchor, scene, negative block). If the two ever differ, the act file wins.

```text
Pixel-art story still for Sproto Coop Battle, matching the shipped 640×360 menu paintings in public/assets/menus/ and the stage panoramas in public/assets/stages/, plus the chunky fighter and mecha sprites. Aspect 16:9, 640×360. Crisp visible square pixels, nearest-neighbor edges, dithered lamps and neon, thick black contours, flat color steps, no anti-aliasing, no soft painting, no 3D, no photo. Side-view beat-em-up belt: horizon in the upper half, floor band in the lower third. Sprotos, when one is allowed, are big-headed small-bodied furry fighters with flat colors and red mouths. They are not machines. Mecha are bulky iron with gold or colored trim and a round glass cockpit. A hollow or a gripped mind shows only as magenta light in the eyes. The Voice has no body and no mouth. Colors to hold: night #07060d and #100c1c, menu ink #0a1830, gold #ffd23d, cream #fff0be, outline #14121c, marina water #6ec6ff and #2f6fae, bar neon #ff4fd8 on #1a0b2e, trench mud #5a4428, ranch sunset #ff8a3a, neon cyan #22c3c9, circuit green #4fd86a, castle stone #8a8fb8, crown fire #e8c43a, hatchery eggs #d87ab0, verse violet #6a5cff, rooftop #ff6a3a, shaft light #3affc8, last-call teal #24d8df.

A pixel ranch at a sunset that looks stuck, sky #ff8a3a, a farmhouse, a barn, a still windmill, fences, dry grass. A purple-grey iron machine stands in the field with a glowing orange lantern and no carved writing, a blue hollow face in round glass, magenta eyes, no mouth, accent #e07a26. Two small darkened furry echoes in the grass, purple-washed, not dogs. No cones. The near dirt is empty. Leave the bottom 56 pixels as grass only, and the top 24 as sky only.

NEGATIVE: no text, no letters, no numbers, no digits, no captions, no subtitles, no speech bubbles, no logos, no watermark, no signature, no UI, no health bars, no menu frames, no banners with marks, no signs with writing. Do not depict sprotos as robots, androids, cyborgs, or metal people. Mecha and Nobu may be mechanical. No creator, no egregore, no maker, no author, no god, no face in the sky, no storm of voices, no figure watching from outside the world. No player character, no hero, no party, no protagonist, no hand, no weapon arm, no player shadow, no player silhouette, no player reflection, and no over-the-shoulder view.
```

- **Output:** request one landscape image (1536x1024). Crop to 16:9 (1536x864, keep the safe bands), reduce to **640x360**, save the master as `art/cutscenes/cs-06-dead-yield.png`; the shipped file is `public/assets/cutscenes/cs-06-dead-yield.webp` (lossless WebP) only when the wiring change lands.
- **Accept:** Lead matches its attached sheet; mecha cockpit face flat, mouthless, magenta or empty eyes; no player sprotos. No text, letters or numerals anywhere; faces, hands, glass and the key prop stay out of the top 24 px and bottom 56 px; reads as chunky pixel art at 100% zoom.

### CS-07: Not a Door

- **Purpose:** Neon Tomorrow, stage start (act 2, priority **should**). Lead: Ceramic Railwalker (`05-neon-sproto102`).
- **Attach:** `public/assets/stages/05-back.jpg`; `public/assets/bosses/05-neon-sproto102-p1.webp`.
- **Source of the prompt:** `docs/cutscene-art/cutscenes/act-2-the-press.md` § CS-07, copied verbatim (style anchor, scene, negative block). If the two ever differ, the act file wins.

```text
Pixel-art story still for Sproto Coop Battle, matching the shipped 640×360 menu paintings in public/assets/menus/ and the stage panoramas in public/assets/stages/, plus the chunky fighter and mecha sprites. Aspect 16:9, 640×360. Crisp visible square pixels, nearest-neighbor edges, dithered lamps and neon, thick black contours, flat color steps, no anti-aliasing, no soft painting, no 3D, no photo. Side-view beat-em-up belt: horizon in the upper half, floor band in the lower third. Sprotos, when one is allowed, are big-headed small-bodied furry fighters with flat colors and red mouths. They are not machines. Mecha are bulky iron with gold or colored trim and a round glass cockpit. A hollow or a gripped mind shows only as magenta light in the eyes. The Voice has no body and no mouth. Colors to hold: night #07060d and #100c1c, menu ink #0a1830, gold #ffd23d, cream #fff0be, outline #14121c, marina water #6ec6ff and #2f6fae, bar neon #ff4fd8 on #1a0b2e, trench mud #5a4428, ranch sunset #ff8a3a, neon cyan #22c3c9, circuit green #4fd86a, castle stone #8a8fb8, crown fire #e8c43a, hatchery eggs #d87ab0, verse violet #6a5cff, rooftop #ff6a3a, shaft light #3affc8, last-call teal #24d8df.

A pixel neon city at night, violet towers, satellite dishes, pink clouds. Billboards are blank rectangles of cyan #22c3c9 and magenta, with no glyphs and no arrows. A pale ceramic and cyan rail machine stands in the street, bulky iron, round glass, flat mouthless face, magenta eyes. The street ends at the machine. It does not open into a vault. The near road is empty. Leave the bottom 56 pixels as road only, and the top 24 as sky only.

NEGATIVE: no text, no letters, no numbers, no digits, no captions, no subtitles, no speech bubbles, no logos, no watermark, no signature, no UI, no health bars, no menu frames, no banners with marks, no signs with writing. Do not depict sprotos as robots, androids, cyborgs, or metal people. Mecha and Nobu may be mechanical. No creator, no egregore, no maker, no author, no god, no face in the sky, no storm of voices, no figure watching from outside the world. No player character, no hero, no party, no protagonist, no hand, no weapon arm, no player shadow, no player silhouette, no player reflection, and no over-the-shoulder view.
```

- **Output:** request one landscape image (1536x1024). Crop to 16:9 (1536x864, keep the safe bands), reduce to **640x360**, save the master as `art/cutscenes/cs-07-not-a-door.png`; the shipped file is `public/assets/cutscenes/cs-07-not-a-door.webp` (lossless WebP) only when the wiring change lands.
- **Accept:** Lead matches its attached sheet; mecha cockpit face flat, mouthless, magenta or empty eyes; no player sprotos. No text, letters or numerals anywhere; faces, hands, glass and the key prop stay out of the top 24 px and bottom 56 px; reads as chunky pixel art at 100% zoom.

### CS-08: The Seam Holds

- **Purpose:** Circuit Gate, stage start (act 2, priority **must**). Lead: Nobu.
- **Attach:** `public/assets/stages/06-back.jpg`; your accepted Nobu sheet (13a, `art/cutscenes/sheets/nobu.png`).
- **Source of the prompt:** `docs/cutscene-art/cutscenes/act-2-the-press.md` § CS-08, copied verbatim (style anchor, scene, negative block). If the two ever differ, the act file wins.

```text
Pixel-art story still for Sproto Coop Battle, matching the shipped 640×360 menu paintings in public/assets/menus/ and the stage panoramas in public/assets/stages/, plus the chunky fighter and mecha sprites. Aspect 16:9, 640×360. Crisp visible square pixels, nearest-neighbor edges, dithered lamps and neon, thick black contours, flat color steps, no anti-aliasing, no soft painting, no 3D, no photo. Side-view beat-em-up belt: horizon in the upper half, floor band in the lower third. Sprotos, when one is allowed, are big-headed small-bodied furry fighters with flat colors and red mouths. They are not machines. Mecha are bulky iron with gold or colored trim and a round glass cockpit. A hollow or a gripped mind shows only as magenta light in the eyes. The Voice has no body and no mouth. Colors to hold: night #07060d and #100c1c, menu ink #0a1830, gold #ffd23d, cream #fff0be, outline #14121c, marina water #6ec6ff and #2f6fae, bar neon #ff4fd8 on #1a0b2e, trench mud #5a4428, ranch sunset #ff8a3a, neon cyan #22c3c9, circuit green #4fd86a, castle stone #8a8fb8, crown fire #e8c43a, hatchery eggs #d87ab0, verse violet #6a5cff, rooftop #ff6a3a, shaft light #3affc8, last-call teal #24d8df.

A pixel night rail yard, orange gantries, a blue train, an arch over a track, green accent light #4fd86a. Blank plates, no glyphs. In the near middle a small iron animal, four short legs, a speaker grille and no mouth, green eye-lights #7aff8a, pointing its nose at a narrow split in the platform where warmer light leaks through. Far down the track a bulky green-accent mecha is small in the frame. The immediate foreground is empty. Leave the bottom 56 pixels as platform only, and the top 24 as sky only.

NEGATIVE: no text, no letters, no numbers, no digits, no captions, no subtitles, no speech bubbles, no logos, no watermark, no signature, no UI, no health bars, no menu frames, no banners with marks, no signs with writing. Do not depict sprotos as robots, androids, cyborgs, or metal people. Mecha and Nobu may be mechanical. No creator, no egregore, no maker, no author, no god, no face in the sky, no storm of voices, no figure watching from outside the world. No player character, no hero, no party, no protagonist, no hand, no weapon arm, no player shadow, no player silhouette, no player reflection, and no over-the-shoulder view.
```

- **Output:** request one landscape image (1536x1024). Crop to 16:9 (1536x864, keep the safe bands), reduce to **640x360**, save the master as `art/cutscenes/cs-08-the-seam-holds.png`; the shipped file is `public/assets/cutscenes/cs-08-the-seam-holds.webp` (lossless WebP) only when the wiring change lands.
- **Accept:** Lead matches its attached sheet; mecha cockpit face flat, mouthless, magenta or empty eyes; no player sprotos. No text, letters or numerals anywhere; faces, hands, glass and the key prop stay out of the top 24 px and bottom 56 px; reads as chunky pixel art at 100% zoom.

### CS-09: The Walking Wall

- **Purpose:** Moonkeep Castle, boss enter (act 2, priority **must**). Lead: Gatebreaker (`07-moonkeep-bigswole`).
- **Attach:** `public/assets/stages/07-back.jpg`; `public/assets/bosses/07-moonkeep-bigswole-p1.webp`.
- **Source of the prompt:** `docs/cutscene-art/cutscenes/act-2-the-press.md` § CS-09, copied verbatim (style anchor, scene, negative block). If the two ever differ, the act file wins.

```text
Pixel-art story still for Sproto Coop Battle, matching the shipped 640×360 menu paintings in public/assets/menus/ and the stage panoramas in public/assets/stages/, plus the chunky fighter and mecha sprites. Aspect 16:9, 640×360. Crisp visible square pixels, nearest-neighbor edges, dithered lamps and neon, thick black contours, flat color steps, no anti-aliasing, no soft painting, no 3D, no photo. Side-view beat-em-up belt: horizon in the upper half, floor band in the lower third. Sprotos, when one is allowed, are big-headed small-bodied furry fighters with flat colors and red mouths. They are not machines. Mecha are bulky iron with gold or colored trim and a round glass cockpit. A hollow or a gripped mind shows only as magenta light in the eyes. The Voice has no body and no mouth. Colors to hold: night #07060d and #100c1c, menu ink #0a1830, gold #ffd23d, cream #fff0be, outline #14121c, marina water #6ec6ff and #2f6fae, bar neon #ff4fd8 on #1a0b2e, trench mud #5a4428, ranch sunset #ff8a3a, neon cyan #22c3c9, circuit green #4fd86a, castle stone #8a8fb8, crown fire #e8c43a, hatchery eggs #d87ab0, verse violet #6a5cff, rooftop #ff6a3a, shaft light #3affc8, last-call teal #24d8df.

A pixel castle courtyard at night, crescent moon, stone towers, torches, a closed gate. Hanging banners are plain red cloth with no emblems and no marks. In the court a massive grey iron machine like a walking gatehouse, accent #8a8fb8, a huge striped shield, a hammer, blue cockpit glass, a flat mouthless face with magenta eyes. The shield blocks the gate. The near flagstones are empty. Leave the bottom 56 pixels as stone only, and the top 24 as sky only.

NEGATIVE: no text, no letters, no numbers, no digits, no captions, no subtitles, no speech bubbles, no logos, no watermark, no signature, no UI, no health bars, no menu frames, no banners with marks, no signs with writing. Do not depict sprotos as robots, androids, cyborgs, or metal people. Mecha and Nobu may be mechanical. No creator, no egregore, no maker, no author, no god, no face in the sky, no storm of voices, no figure watching from outside the world. No player character, no hero, no party, no protagonist, no hand, no weapon arm, no player shadow, no player silhouette, no player reflection, and no over-the-shoulder view.
```

- **Output:** request one landscape image (1536x1024). Crop to 16:9 (1536x864, keep the safe bands), reduce to **640x360**, save the master as `art/cutscenes/cs-09-the-walking-wall.png`; the shipped file is `public/assets/cutscenes/cs-09-the-walking-wall.webp` (lossless WebP) only when the wiring change lands.
- **Accept:** Lead matches its attached sheet; mecha cockpit face flat, mouthless, magenta or empty eyes; no player sprotos. No text, letters or numerals anywhere; faces, hands, glass and the key prop stay out of the top 24 px and bottom 56 px; reads as chunky pixel art at 100% zoom.

### CS-10: Reels Point In

- **Purpose:** Crown Relay Chamber, boss enter (act 2, priority **should**). Lead: Relay Bomb Loader (`08-crown-alpha777`).
- **Attach:** `public/assets/stages/08-back.jpg`; `public/assets/bosses/08-crown-alpha777-p1.webp`.
- **Source of the prompt:** `docs/cutscene-art/cutscenes/act-2-the-press.md` § CS-10, copied verbatim (style anchor, scene, negative block). If the two ever differ, the act file wins.

```text
Pixel-art story still for Sproto Coop Battle, matching the shipped 640×360 menu paintings in public/assets/menus/ and the stage panoramas in public/assets/stages/, plus the chunky fighter and mecha sprites. Aspect 16:9, 640×360. Crisp visible square pixels, nearest-neighbor edges, dithered lamps and neon, thick black contours, flat color steps, no anti-aliasing, no soft painting, no 3D, no photo. Side-view beat-em-up belt: horizon in the upper half, floor band in the lower third. Sprotos, when one is allowed, are big-headed small-bodied furry fighters with flat colors and red mouths. They are not machines. Mecha are bulky iron with gold or colored trim and a round glass cockpit. A hollow or a gripped mind shows only as magenta light in the eyes. The Voice has no body and no mouth. Colors to hold: night #07060d and #100c1c, menu ink #0a1830, gold #ffd23d, cream #fff0be, outline #14121c, marina water #6ec6ff and #2f6fae, bar neon #ff4fd8 on #1a0b2e, trench mud #5a4428, ranch sunset #ff8a3a, neon cyan #22c3c9, circuit green #4fd86a, castle stone #8a8fb8, crown fire #e8c43a, hatchery eggs #d87ab0, verse violet #6a5cff, rooftop #ff6a3a, shaft light #3affc8, last-call teal #24d8df.

A pixel throne hall, stone arches, molten orange light, gears and chains, a throne on a dais. Hanging cloth is plain red and gold, no marks. Three huge blank reels stand before the throne, their shine leading the eye deeper into the hall. A gold-trimmed iron loader stands in front of the throne, accent #e8c43a, round glass, flat mouthless face, magenta eyes, no crown. The near carpet is empty. Leave the bottom 56 pixels as carpet only, and the top 24 as dark arch only.

NEGATIVE: no text, no letters, no numbers, no digits, no captions, no subtitles, no speech bubbles, no logos, no watermark, no signature, no UI, no health bars, no menu frames, no banners with marks, no signs with writing. Do not depict sprotos as robots, androids, cyborgs, or metal people. Mecha and Nobu may be mechanical. No creator, no egregore, no maker, no author, no god, no face in the sky, no storm of voices, no figure watching from outside the world. No player character, no hero, no party, no protagonist, no hand, no weapon arm, no player shadow, no player silhouette, no player reflection, and no over-the-shoulder view.
```

- **Output:** request one landscape image (1536x1024). Crop to 16:9 (1536x864, keep the safe bands), reduce to **640x360**, save the master as `art/cutscenes/cs-10-reels-point-in.png`; the shipped file is `public/assets/cutscenes/cs-10-reels-point-in.webp` (lossless WebP) only when the wiring change lands.
- **Accept:** Lead matches its attached sheet; mecha cockpit face flat, mouthless, magenta or empty eyes; no player sprotos. No text, letters or numerals anywhere; faces, hands, glass and the key prop stay out of the top 24 px and bottom 56 px; reads as chunky pixel art at 100% zoom.

### CS-11: Still Warm

- **Purpose:** The Hatchery, boss enter (act 3, priority **must**). Lead: Incubator Grabber (`09-hatchery-highsproto`).
- **Attach:** `public/assets/stages/09-back.jpg`; `public/assets/bosses/09-hatchery-highsproto-p1.webp`.
- **Source of the prompt:** `docs/cutscene-art/cutscenes/act-3-pieces.md` § CS-11, copied verbatim (style anchor, scene, negative block). If the two ever differ, the act file wins.

```text
Pixel-art story still for Sproto Coop Battle, matching the shipped 640×360 menu paintings in public/assets/menus/ and the stage panoramas in public/assets/stages/, plus the chunky fighter and mecha sprites. Aspect 16:9, 640×360. Crisp visible square pixels, nearest-neighbor edges, dithered lamps and neon, thick black contours, flat color steps, no anti-aliasing, no soft painting, no 3D, no photo. Side-view beat-em-up belt: horizon in the upper half, floor band in the lower third. Sprotos, when one is allowed, are big-headed small-bodied furry fighters with flat colors and red mouths. They are not machines. Mecha are bulky iron with gold or colored trim and a round glass cockpit. A hollow or a gripped mind shows only as magenta light in the eyes. The Voice has no body and no mouth. Colors to hold: night #07060d and #100c1c, menu ink #0a1830, gold #ffd23d, cream #fff0be, outline #14121c, marina water #6ec6ff and #2f6fae, bar neon #ff4fd8 on #1a0b2e, trench mud #5a4428, ranch sunset #ff8a3a, neon cyan #22c3c9, circuit green #4fd86a, castle stone #8a8fb8, crown fire #e8c43a, hatchery eggs #d87ab0, verse violet #6a5cff, rooftop #ff6a3a, shaft light #3affc8, last-call teal #24d8df.

A pixel organic hatchery, teal veins, pods, repeating rows of glowing eggs #d87ab0. A cream and teal clawed machine, accent #d85a8a, blank canisters with no marks, round glass, a flat mouthless face with magenta eyes. Under the claws a warm metal tray holding one unfinished dark shape the size of a small furry fighter, no open eyes, no mouth. The near tiles are empty. Leave the bottom 56 pixels as tile only, and the top 24 as dark pod only.

NEGATIVE: no text, no letters, no numbers, no digits, no captions, no subtitles, no speech bubbles, no logos, no watermark, no signature, no UI, no health bars, no menu frames, no banners with marks, no signs with writing. Do not depict sprotos as robots, androids, cyborgs, or metal people. Mecha and Nobu may be mechanical. No creator, no egregore, no maker, no author, no god, no face in the sky, no storm of voices, no figure watching from outside the world. No player character, no hero, no party, no protagonist, no hand, no weapon arm, no player shadow, no player silhouette, no player reflection, and no over-the-shoulder view.
```

- **Output:** request one landscape image (1536x1024). Crop to 16:9 (1536x864, keep the safe bands), reduce to **640x360**, save the master as `art/cutscenes/cs-11-still-warm.png`; the shipped file is `public/assets/cutscenes/cs-11-still-warm.webp` (lossless WebP) only when the wiring change lands.
- **Accept:** Lead matches its attached sheet; mecha cockpit face flat, mouthless, magenta or empty eyes; no player sprotos. No text, letters or numerals anywhere; faces, hands, glass and the key prop stay out of the top 24 px and bottom 56 px; reads as chunky pixel art at 100% zoom.

### CS-12: No Mind in Them

- **Purpose:** The Hatchery, stage clear (act 3, priority **must**). Lead: Hollow echoes and the Shadow Brand.
- **Attach:** `public/assets/stages/09-back.jpg`; `public/assets/shadows/09.webp`; your accepted CS-11 master (same hatchery).
- **Source of the prompt:** `docs/cutscene-art/cutscenes/act-3-pieces.md` § CS-12, copied verbatim (style anchor, scene, negative block). If the two ever differ, the act file wins.

```text
Pixel-art story still for Sproto Coop Battle, matching the shipped 640×360 menu paintings in public/assets/menus/ and the stage panoramas in public/assets/stages/, plus the chunky fighter and mecha sprites. Aspect 16:9, 640×360. Crisp visible square pixels, nearest-neighbor edges, dithered lamps and neon, thick black contours, flat color steps, no anti-aliasing, no soft painting, no 3D, no photo. Side-view beat-em-up belt: horizon in the upper half, floor band in the lower third. Sprotos, when one is allowed, are big-headed small-bodied furry fighters with flat colors and red mouths. They are not machines. Mecha are bulky iron with gold or colored trim and a round glass cockpit. A hollow or a gripped mind shows only as magenta light in the eyes. The Voice has no body and no mouth. Colors to hold: night #07060d and #100c1c, menu ink #0a1830, gold #ffd23d, cream #fff0be, outline #14121c, marina water #6ec6ff and #2f6fae, bar neon #ff4fd8 on #1a0b2e, trench mud #5a4428, ranch sunset #ff8a3a, neon cyan #22c3c9, circuit green #4fd86a, castle stone #8a8fb8, crown fire #e8c43a, hatchery eggs #d87ab0, verse violet #6a5cff, rooftop #ff6a3a, shaft light #3affc8, last-call teal #24d8df.

The same pixel hatchery, eggs dim. On the tiles lie two darkened furry echoes, purple-washed, eyes shut, not standing. Each chest has the same blank dent, a pressed mark with no glyph. At the side, a fallen cream-and-teal claw machine, glass dark. A pale flicker in the air, not a shape you can read. The near floor is empty. Leave the bottom 56 pixels as tile only, and the top 24 as dark pod only.

NEGATIVE: no text, no letters, no numbers, no digits, no captions, no subtitles, no speech bubbles, no logos, no watermark, no signature, no UI, no health bars, no menu frames, no banners with marks, no signs with writing. Do not depict sprotos as robots, androids, cyborgs, or metal people. Mecha and Nobu may be mechanical. No creator, no egregore, no maker, no author, no god, no face in the sky, no storm of voices, no figure watching from outside the world. No player character, no hero, no party, no protagonist, no hand, no weapon arm, no player shadow, no player silhouette, no player reflection, and no over-the-shoulder view.
```

- **Output:** request one landscape image (1536x1024). Crop to 16:9 (1536x864, keep the safe bands), reduce to **640x360**, save the master as `art/cutscenes/cs-12-no-mind-in-them.png`; the shipped file is `public/assets/cutscenes/cs-12-no-mind-in-them.webp` (lossless WebP) only when the wiring change lands.
- **Accept:** Two or three hollows lying down, eyes shut or flat magenta, each with the same blank chest dent; the grabber is a dark heap; no roster face. No text, letters or numerals anywhere; faces, hands, glass and the key prop stay out of the top 24 px and bottom 56 px; reads as chunky pixel art at 100% zoom.

### CS-13: One Clear Frame

- **Purpose:** Verse Gate, phase 2 (act 3, priority **must**). Lead: Scythe Duelist (`10-verse-sprotosales`).
- **Attach:** `public/assets/stages/10-back.jpg`; `public/assets/bosses/10-verse-sprotosales-p1.webp`; your accepted Printer sheet (13e, `art/cutscenes/sheets/printer.png`).
- **Source of the prompt:** `docs/cutscene-art/cutscenes/act-3-pieces.md` § CS-13, copied verbatim (style anchor, scene, negative block). If the two ever differ, the act file wins.

```text
Pixel-art story still for Sproto Coop Battle, matching the shipped 640×360 menu paintings in public/assets/menus/ and the stage panoramas in public/assets/stages/, plus the chunky fighter and mecha sprites. Aspect 16:9, 640×360. Crisp visible square pixels, nearest-neighbor edges, dithered lamps and neon, thick black contours, flat color steps, no anti-aliasing, no soft painting, no 3D, no photo. Side-view beat-em-up belt: horizon in the upper half, floor band in the lower third. Sprotos, when one is allowed, are big-headed small-bodied furry fighters with flat colors and red mouths. They are not machines. Mecha are bulky iron with gold or colored trim and a round glass cockpit. A hollow or a gripped mind shows only as magenta light in the eyes. The Voice has no body and no mouth. Colors to hold: night #07060d and #100c1c, menu ink #0a1830, gold #ffd23d, cream #fff0be, outline #14121c, marina water #6ec6ff and #2f6fae, bar neon #ff4fd8 on #1a0b2e, trench mud #5a4428, ranch sunset #ff8a3a, neon cyan #22c3c9, circuit green #4fd86a, castle stone #8a8fb8, crown fire #e8c43a, hatchery eggs #d87ab0, verse violet #6a5cff, rooftop #ff6a3a, shaft light #3affc8, last-call teal #24d8df.

A pixel crystal gate under a violet starfield, accent #6a5cff, repeating crystal arches. One arch is suddenly clear. Through it, a small warm room: an iron press, a stack of blank books with no marks, a lamp, and nobody in the room, no face, no storm. In front of the arch a red iron duelist with gold joints and a crescent scythe, round glass, flat mouthless face, magenta eyes. The near rock is empty. Leave the bottom 56 pixels as rock only, and the top 24 as sky only.

NEGATIVE: no text, no letters, no numbers, no digits, no captions, no subtitles, no speech bubbles, no logos, no watermark, no signature, no UI, no health bars, no menu frames, no banners with marks, no signs with writing. Do not depict sprotos as robots, androids, cyborgs, or metal people. Mecha and Nobu may be mechanical. No creator, no egregore, no maker, no author, no god, no face in the sky, no storm of voices, no figure watching from outside the world. No player character, no hero, no party, no protagonist, no hand, no weapon arm, no player shadow, no player silhouette, no player reflection, and no over-the-shoulder view.
```

- **Output:** request one landscape image (1536x1024). Crop to 16:9 (1536x864, keep the safe bands), reduce to **640x360**, save the master as `art/cutscenes/cs-13-one-clear-frame.png`; the shipped file is `public/assets/cutscenes/cs-13-one-clear-frame.webp` (lossless WebP) only when the wiring change lands.
- **Accept:** Lead matches its attached sheet; mecha cockpit face flat, mouthless, magenta or empty eyes; no player sprotos. No text, letters or numerals anywhere; faces, hands, glass and the key prop stay out of the top 24 px and bottom 56 px; reads as chunky pixel art at 100% zoom.

### CS-14: Where Up Is

- **Purpose:** Verse Gate, stage clear (act 3, priority **should**). Lead: Orbit Glass (object).
- **Attach:** `public/assets/stages/10-back.jpg`; your accepted Printer sheet (13e, `art/cutscenes/sheets/printer.png`); your accepted CS-13 master (same room inside the shard).
- **Source of the prompt:** `docs/cutscene-art/cutscenes/act-3-pieces.md` § CS-14, copied verbatim (style anchor, scene, negative block). If the two ever differ, the act file wins.

```text
Pixel-art story still for Sproto Coop Battle, matching the shipped 640×360 menu paintings in public/assets/menus/ and the stage panoramas in public/assets/stages/, plus the chunky fighter and mecha sprites. Aspect 16:9, 640×360. Crisp visible square pixels, nearest-neighbor edges, dithered lamps and neon, thick black contours, flat color steps, no anti-aliasing, no soft painting, no 3D, no photo. Side-view beat-em-up belt: horizon in the upper half, floor band in the lower third. Sprotos, when one is allowed, are big-headed small-bodied furry fighters with flat colors and red mouths. They are not machines. Mecha are bulky iron with gold or colored trim and a round glass cockpit. A hollow or a gripped mind shows only as magenta light in the eyes. The Voice has no body and no mouth. Colors to hold: night #07060d and #100c1c, menu ink #0a1830, gold #ffd23d, cream #fff0be, outline #14121c, marina water #6ec6ff and #2f6fae, bar neon #ff4fd8 on #1a0b2e, trench mud #5a4428, ranch sunset #ff8a3a, neon cyan #22c3c9, circuit green #4fd86a, castle stone #8a8fb8, crown fire #e8c43a, hatchery eggs #d87ab0, verse violet #6a5cff, rooftop #ff6a3a, shaft light #3affc8, last-call teal #24d8df.

Broken pixel crystal under a violet sky. One large shard stands in the rock, catching the light. Inside the shard, a tiny warm room with an iron press and a stack of blank books, and no person, no face, no storm. No hands. The near ground is empty. Leave the bottom 56 pixels as rock only, and the top 24 as sky only. Keep the shard above that bottom band.

NEGATIVE: no text, no letters, no numbers, no digits, no captions, no subtitles, no speech bubbles, no logos, no watermark, no signature, no UI, no health bars, no menu frames, no banners with marks, no signs with writing. Do not depict sprotos as robots, androids, cyborgs, or metal people. Mecha and Nobu may be mechanical. No creator, no egregore, no maker, no author, no god, no face in the sky, no storm of voices, no figure watching from outside the world. No player character, no hero, no party, no protagonist, no hand, no weapon arm, no player shadow, no player silhouette, no player reflection, and no over-the-shoulder view.
```

- **Output:** request one landscape image (1536x1024). Crop to 16:9 (1536x864, keep the safe bands), reduce to **640x360**, save the master as `art/cutscenes/cs-14-where-up-is.png`; the shipped file is `public/assets/cutscenes/cs-14-where-up-is.webp` (lossless WebP) only when the wiring change lands.
- **Accept:** Lead matches its attached sheet; mecha cockpit face flat, mouthless, magenta or empty eyes; no player sprotos. No text, letters or numerals anywhere; faces, hands, glass and the key prop stay out of the top 24 px and bottom 56 px; reads as chunky pixel art at 100% zoom.

### CS-15: Don't Stop

- **Purpose:** Rooftop Breakaway, boss enter (act 4, priority **should**). Lead: Rooftop Stalker (`11-rooftop-sproto1668`).
- **Attach:** `public/assets/stages/11-back.jpg`; `public/assets/bosses/11-rooftop-sproto1668-p1.webp`.
- **Source of the prompt:** `docs/cutscene-art/cutscenes/act-4-breakthrough.md` § CS-15, copied verbatim (style anchor, scene, negative block). If the two ever differ, the act file wins.

```text
Pixel-art story still for Sproto Coop Battle, matching the shipped 640×360 menu paintings in public/assets/menus/ and the stage panoramas in public/assets/stages/, plus the chunky fighter and mecha sprites. Aspect 16:9, 640×360. Crisp visible square pixels, nearest-neighbor edges, dithered lamps and neon, thick black contours, flat color steps, no anti-aliasing, no soft painting, no 3D, no photo. Side-view beat-em-up belt: horizon in the upper half, floor band in the lower third. Sprotos, when one is allowed, are big-headed small-bodied furry fighters with flat colors and red mouths. They are not machines. Mecha are bulky iron with gold or colored trim and a round glass cockpit. A hollow or a gripped mind shows only as magenta light in the eyes. The Voice has no body and no mouth. Colors to hold: night #07060d and #100c1c, menu ink #0a1830, gold #ffd23d, cream #fff0be, outline #14121c, marina water #6ec6ff and #2f6fae, bar neon #ff4fd8 on #1a0b2e, trench mud #5a4428, ranch sunset #ff8a3a, neon cyan #22c3c9, circuit green #4fd86a, castle stone #8a8fb8, crown fire #e8c43a, hatchery eggs #d87ab0, verse violet #6a5cff, rooftop #ff6a3a, shaft light #3affc8, last-call teal #24d8df.

A pixel megacity at night, violet towers, a sky-rail, a plain moon. On a near ledge a lean iron stalker rig, accent #ff6a3a, round glass, flat mouthless face, magenta eyes, aimed up along the towers. The ledge in front is empty. No nest. Leave the bottom 56 pixels as rooftop only, and the top 24 as sky only.

NEGATIVE: no text, no letters, no numbers, no digits, no captions, no subtitles, no speech bubbles, no logos, no watermark, no signature, no UI, no health bars, no menu frames, no banners with marks, no signs with writing. Do not depict sprotos as robots, androids, cyborgs, or metal people. Mecha and Nobu may be mechanical. No creator, no egregore, no maker, no author, no god, no face in the sky, no storm of voices, no figure watching from outside the world. No player character, no hero, no party, no protagonist, no hand, no weapon arm, no player shadow, no player silhouette, no player reflection, and no over-the-shoulder view.
```

- **Output:** request one landscape image (1536x1024). Crop to 16:9 (1536x864, keep the safe bands), reduce to **640x360**, save the master as `art/cutscenes/cs-15-dont-stop.png`; the shipped file is `public/assets/cutscenes/cs-15-dont-stop.webp` (lossless WebP) only when the wiring change lands.
- **Accept:** Lead matches its attached sheet; mecha cockpit face flat, mouthless, magenta or empty eyes; no player sprotos. No text, letters or numerals anywhere; faces, hands, glass and the key prop stay out of the top 24 px and bottom 56 px; reads as chunky pixel art at 100% zoom.

### CS-16: Empty Stick

- **Purpose:** Rooftop Breakaway, the saucer drop (act 4, priority **should**). Lead: UFO (object).
- **Attach:** `public/assets/stages/11-back.jpg`; `public/assets/ufo/cockpit-front.png`; `public/assets/ufo/cockpit-rear.png`.
- **Source of the prompt:** `docs/cutscene-art/cutscenes/act-4-breakthrough.md` § CS-16, copied verbatim (style anchor, scene, negative block). If the two ever differ, the act file wins.

```text
Pixel-art story still for Sproto Coop Battle, matching the shipped 640×360 menu paintings in public/assets/menus/ and the stage panoramas in public/assets/stages/, plus the chunky fighter and mecha sprites. Aspect 16:9, 640×360. Crisp visible square pixels, nearest-neighbor edges, dithered lamps and neon, thick black contours, flat color steps, no anti-aliasing, no soft painting, no 3D, no photo. Side-view beat-em-up belt: horizon in the upper half, floor band in the lower third. Sprotos, when one is allowed, are big-headed small-bodied furry fighters with flat colors and red mouths. They are not machines. Mecha are bulky iron with gold or colored trim and a round glass cockpit. A hollow or a gripped mind shows only as magenta light in the eyes. The Voice has no body and no mouth. Colors to hold: night #07060d and #100c1c, menu ink #0a1830, gold #ffd23d, cream #fff0be, outline #14121c, marina water #6ec6ff and #2f6fae, bar neon #ff4fd8 on #1a0b2e, trench mud #5a4428, ranch sunset #ff8a3a, neon cyan #22c3c9, circuit green #4fd86a, castle stone #8a8fb8, crown fire #e8c43a, hatchery eggs #d87ab0, verse violet #6a5cff, rooftop #ff6a3a, shaft light #3affc8, last-call teal #24d8df.

A pixel rooftop over a violet city. A small flying saucer rests on the gravel: silver rim, blue lower hull, a row of green lamps, a dark glass dome. The dome is empty. No figure inside, no hand on the rim, no weapon. The roof around it is empty. Leave the bottom 56 pixels as gravel only, and the top 24 as sky only.

NEGATIVE: no text, no letters, no numbers, no digits, no captions, no subtitles, no speech bubbles, no logos, no watermark, no signature, no UI, no health bars, no menu frames, no banners with marks, no signs with writing. Do not depict sprotos as robots, androids, cyborgs, or metal people. Mecha and Nobu may be mechanical. No creator, no egregore, no maker, no author, no god, no face in the sky, no storm of voices, no figure watching from outside the world. No player character, no hero, no party, no protagonist, no hand, no weapon arm, no player shadow, no player silhouette, no player reflection, and no over-the-shoulder view.
```

- **Output:** request one landscape image (1536x1024). Crop to 16:9 (1536x864, keep the safe bands), reduce to **640x360**, save the master as `art/cutscenes/cs-16-empty-stick.png`; the shipped file is `public/assets/cutscenes/cs-16-empty-stick.webp` (lossless WebP) only when the wiring change lands.
- **Accept:** The saucer matches the UFO art: silver rim, blue hull, green lamps, dark empty dome; nobody inside, no hands. No text, letters or numerals anywhere; faces, hands, glass and the key prop stay out of the top 24 px and bottom 56 px; reads as chunky pixel art at 100% zoom.

### CS-17: His Old Cabinet

- **Purpose:** Codebreak Ascent, phase 2 (act 4, priority **must**). Lead: Warrant Mecha (`12-codebreak-sproto3106`).
- **Attach:** `public/assets/stages/12-back.jpg`; `public/assets/bosses/12-codebreak-sproto3106-p1.webp`.
- **Source of the prompt:** `docs/cutscene-art/cutscenes/act-4-breakthrough.md` § CS-17, copied verbatim (style anchor, scene, negative block). If the two ever differ, the act file wins.

```text
Pixel-art story still for Sproto Coop Battle, matching the shipped 640×360 menu paintings in public/assets/menus/ and the stage panoramas in public/assets/stages/, plus the chunky fighter and mecha sprites. Aspect 16:9, 640×360. Crisp visible square pixels, nearest-neighbor edges, dithered lamps and neon, thick black contours, flat color steps, no anti-aliasing, no soft painting, no 3D, no photo. Side-view beat-em-up belt: horizon in the upper half, floor band in the lower third. Sprotos, when one is allowed, are big-headed small-bodied furry fighters with flat colors and red mouths. They are not machines. Mecha are bulky iron with gold or colored trim and a round glass cockpit. A hollow or a gripped mind shows only as magenta light in the eyes. The Voice has no body and no mouth. Colors to hold: night #07060d and #100c1c, menu ink #0a1830, gold #ffd23d, cream #fff0be, outline #14121c, marina water #6ec6ff and #2f6fae, bar neon #ff4fd8 on #1a0b2e, trench mud #5a4428, ranch sunset #ff8a3a, neon cyan #22c3c9, circuit green #4fd86a, castle stone #8a8fb8, crown fire #e8c43a, hatchery eggs #d87ab0, verse violet #6a5cff, rooftop #ff6a3a, shaft light #3affc8, last-call teal #24d8df.

A pixel vertical shaft, girders, columns of plain green light #3affc8 with no glyphs. A black-and-gold coat-shaped mecha, blue glowing cores, an open chest holding only a flat red hollow with magenta eyes and no mouth. A speaker on the shoulder is cracked, a dying ripple, nothing spilling out that could be read. On the grating a blank sheet of paper with one raw unfinished edge and no writing. The near grate is empty. Leave the bottom 56 pixels as grate only, and the top 24 as green light only.

NEGATIVE: no text, no letters, no numbers, no digits, no captions, no subtitles, no speech bubbles, no logos, no watermark, no signature, no UI, no health bars, no menu frames, no banners with marks, no signs with writing. Do not depict sprotos as robots, androids, cyborgs, or metal people. Mecha and Nobu may be mechanical. No creator, no egregore, no maker, no author, no god, no face in the sky, no storm of voices, no figure watching from outside the world. No player character, no hero, no party, no protagonist, no hand, no weapon arm, no player shadow, no player silhouette, no player reflection, and no over-the-shoulder view.
```

- **Output:** request one landscape image (1536x1024). Crop to 16:9 (1536x864, keep the safe bands), reduce to **640x360**, save the master as `art/cutscenes/cs-17-his-old-cabinet.png`; the shipped file is `public/assets/cutscenes/cs-17-his-old-cabinet.webp` (lossless WebP) only when the wiring change lands.
- **Accept:** Lead matches its attached sheet; mecha cockpit face flat, mouthless, magenta or empty eyes; no player sprotos. No text, letters or numerals anywhere; faces, hands, glass and the key prop stay out of the top 24 px and bottom 56 px; reads as chunky pixel art at 100% zoom.

### CS-18: A Copy of the Bar

- **Purpose:** Last Call Bar, boss enter (act 4, priority **must**). Lead: Last Call jukebox mecha (`13-last-call-sprotelbitcoin`).
- **Attach:** `public/assets/stages/02-back.jpg` (stage 13 reuses this bar); `public/assets/bosses/13-last-call-sprotelbitcoin-p1.webp`.
- **Source of the prompt:** `docs/cutscene-art/cutscenes/act-4-breakthrough.md` § CS-18, copied verbatim (style anchor, scene, negative block). If the two ever differ, the act file wins.

```text
Pixel-art story still for Sproto Coop Battle, matching the shipped 640×360 menu paintings in public/assets/menus/ and the stage panoramas in public/assets/stages/, plus the chunky fighter and mecha sprites. Aspect 16:9, 640×360. Crisp visible square pixels, nearest-neighbor edges, dithered lamps and neon, thick black contours, flat color steps, no anti-aliasing, no soft painting, no 3D, no photo. Side-view beat-em-up belt: horizon in the upper half, floor band in the lower third. Sprotos, when one is allowed, are big-headed small-bodied furry fighters with flat colors and red mouths. They are not machines. Mecha are bulky iron with gold or colored trim and a round glass cockpit. A hollow or a gripped mind shows only as magenta light in the eyes. The Voice has no body and no mouth. Colors to hold: night #07060d and #100c1c, menu ink #0a1830, gold #ffd23d, cream #fff0be, outline #14121c, marina water #6ec6ff and #2f6fae, bar neon #ff4fd8 on #1a0b2e, trench mud #5a4428, ranch sunset #ff8a3a, neon cyan #22c3c9, circuit green #4fd86a, castle stone #8a8fb8, crown fire #e8c43a, hatchery eggs #d87ab0, verse violet #6a5cff, rooftop #ff6a3a, shaft light #3affc8, last-call teal #24d8df.

A pixel nightclub, the same pipes and couches as a neon bar, one lamp dead, stools slightly out of line. Neon shapes are blank, no glyphs. A tall teal-and-gold jukebox mecha fills the middle, accent #24d8df, a round dome. Inside the dome only a small hollow wearing a red hat, magenta eyes, no mouth, not a full person standing on the floor. Speaker grilles on the shoulders, no mouths. The floor in front is empty. No daylight and no street. Leave the bottom 56 pixels as floor only, and the top 24 as ceiling only.

NEGATIVE: no text, no letters, no numbers, no digits, no captions, no subtitles, no speech bubbles, no logos, no watermark, no signature, no UI, no health bars, no menu frames, no banners with marks, no signs with writing. Do not depict sprotos as robots, androids, cyborgs, or metal people. Mecha and Nobu may be mechanical. No creator, no egregore, no maker, no author, no god, no face in the sky, no storm of voices, no figure watching from outside the world. No player character, no hero, no party, no protagonist, no hand, no weapon arm, no player shadow, no player silhouette, no player reflection, and no over-the-shoulder view.
```

- **Output:** request one landscape image (1536x1024). Crop to 16:9 (1536x864, keep the safe bands), reduce to **640x360**, save the master as `art/cutscenes/cs-18-a-copy-of-the-bar.png`; the shipped file is `public/assets/cutscenes/cs-18-a-copy-of-the-bar.webp` (lossless WebP) only when the wiring change lands.
- **Accept:** Jukebox mecha only (no marlin); a small hollow in a red hat may sit in the dome; Sprotel the sproto is not in the room. No text, letters or numerals anywhere; faces, hands, glass and the key prop stay out of the top 24 px and bottom 56 px; reads as chunky pixel art at 100% zoom.

### CS-19: The Quiet Tick

- **Purpose:** Observatory, finale before the reveal (act 4, priority **must**). Lead: The Printer.
- **Attach:** `public/assets/menus/pier.webp` (style only); your accepted Printer sheet (13e, `art/cutscenes/sheets/printer.png`); your accepted Nobu sheet (13a, `art/cutscenes/sheets/nobu.png`).
- **Source of the prompt:** `docs/cutscene-art/cutscenes/act-4-breakthrough.md` § CS-19, copied verbatim (style anchor, scene, negative block). If the two ever differ, the act file wins.

```text
Pixel-art story still for Sproto Coop Battle, matching the shipped 640×360 menu paintings in public/assets/menus/ and the stage panoramas in public/assets/stages/, plus the chunky fighter and mecha sprites. Aspect 16:9, 640×360. Crisp visible square pixels, nearest-neighbor edges, dithered lamps and neon, thick black contours, flat color steps, no anti-aliasing, no soft painting, no 3D, no photo. Side-view beat-em-up belt: horizon in the upper half, floor band in the lower third. Sprotos, when one is allowed, are big-headed small-bodied furry fighters with flat colors and red mouths. They are not machines. Mecha are bulky iron with gold or colored trim and a round glass cockpit. A hollow or a gripped mind shows only as magenta light in the eyes. The Voice has no body and no mouth. Colors to hold: night #07060d and #100c1c, menu ink #0a1830, gold #ffd23d, cream #fff0be, outline #14121c, marina water #6ec6ff and #2f6fae, bar neon #ff4fd8 on #1a0b2e, trench mud #5a4428, ranch sunset #ff8a3a, neon cyan #22c3c9, circuit green #4fd86a, castle stone #8a8fb8, crown fire #e8c43a, hatchery eggs #d87ab0, verse violet #6a5cff, rooftop #ff6a3a, shaft light #3affc8, last-call teal #24d8df.

A silent pixel observatory in low orbit, round windows. Through the glass, tiny repeated worlds: a dock, a stuck sunset, a castle, a neon room, a trench, with no labels. In the middle a heavy iron press, metal still warm with orange heat, a tray, and in the tray one unfinished dark shape with no open eyes. On the wall a round blank dial with no ticks and no digits. A dark speaker grille, intact, no mouth, no ripple. A small iron animal with green eye-lights stands at the base of the press. The floor in front of the press is empty. No storm and no face in the room. Leave the bottom 56 pixels as floor only, and the top 24 as dark window only.

NEGATIVE: no text, no letters, no numbers, no digits, no captions, no subtitles, no speech bubbles, no logos, no watermark, no signature, no UI, no health bars, no menu frames, no banners with marks, no signs with writing. Do not depict sprotos as robots, androids, cyborgs, or metal people. Mecha and Nobu may be mechanical. No creator, no egregore, no maker, no author, no god, no face in the sky, no storm of voices, no figure watching from outside the world. No player character, no hero, no party, no protagonist, no hand, no weapon arm, no player shadow, no player silhouette, no player reflection, and no over-the-shoulder view.
```

- **Output:** request one landscape image (1536x1024). Crop to 16:9 (1536x864, keep the safe bands), reduce to **640x360**, save the master as `art/cutscenes/cs-19-the-quiet-tick.png`; the shipped file is `public/assets/cutscenes/cs-19-the-quiet-tick.webp` (lossless WebP) only when the wiring change lands.
- **Accept:** Dial is blank, speaker grille dark and intact, press warm, one failed dark shape with no open eyes in the tray; no storm, no face. No text, letters or numerals anywhere; faces, hands, glass and the key prop stay out of the top 24 px and bottom 56 px; reads as chunky pixel art at 100% zoom.

### CS-20: The Choir

- **Purpose:** Observatory, the reveal card (act 4, priority **must**). Lead: The Egregore.
- **Attach:** your accepted CS-19 master (same room); your accepted Printer sheet (13e, `art/cutscenes/sheets/printer.png`); your accepted Egregore study (13d, `art/cutscenes/sheets/egregore.png`).
- **Source of the prompt:** `docs/cutscene-art/cutscenes/act-4-breakthrough.md` § CS-20, copied verbatim (style anchor, scene, negative block). If the two ever differ, the act file wins.

```text
Pixel-art story still for Sproto Coop Battle, matching the shipped 640×360 menu paintings in public/assets/menus/ and the stage panoramas in public/assets/stages/, plus the chunky fighter and mecha sprites. Aspect 16:9, 640×360. Crisp visible square pixels, nearest-neighbor edges, dithered lamps and neon, thick black contours, flat color steps, no anti-aliasing, no soft painting, no 3D, no photo. Side-view beat-em-up belt: horizon in the upper half, floor band in the lower third. Sprotos, when one is allowed, are big-headed small-bodied furry fighters with flat colors and red mouths. They are not machines. Mecha are bulky iron with gold or colored trim and a round glass cockpit. A hollow or a gripped mind shows only as magenta light in the eyes. The Voice has no body and no mouth. Colors to hold: night #07060d and #100c1c, menu ink #0a1830, gold #ffd23d, cream #fff0be, outline #14121c, marina water #6ec6ff and #2f6fae, bar neon #ff4fd8 on #1a0b2e, trench mud #5a4428, ranch sunset #ff8a3a, neon cyan #22c3c9, circuit green #4fd86a, castle stone #8a8fb8, crown fire #e8c43a, hatchery eggs #d87ab0, verse violet #6a5cff, rooftop #ff6a3a, shaft light #3affc8, last-call teal #24d8df.

The same silent pixel observatory and the same warm iron press, tray and unfinished dark shape still there. Above the press the air is a choir-storm: many overlapping mouths and eyes in #d2c4ff and warm gold, dithered pixels, never resolving into one face, one body, one human, or a robot. No throne. Behind the storm a door of white daylight is only a crack, not a street yet. The floor in front of the press is empty. Leave the bottom 56 pixels as floor only, and the top 24 as dark window only.

NEGATIVE: no text, no letters, no numbers, no digits, no captions, no speech bubbles, no logos, no watermark, no UI. Do not depict sprotos as robots. The only creator presence is the faceless choir-storm described in the scene, with no single face, no human author, no robot god, and no body you could name twice. No player character, no hero, no party, no hand, no weapon arm, no player shadow, no silhouette of a fighter, no reflection of one, and no over-the-shoulder view.
```

- **Output:** request one landscape image (1536x1024). Crop to 16:9 (1536x864, keep the safe bands), reduce to **640x360**, save the master as `art/cutscenes/cs-20-the-choir.png`; the shipped file is `public/assets/cutscenes/cs-20-the-choir.webp` (lossless WebP) only when the wiring change lands.
- **Accept:** The storm never resolves into one face or body; colours #d2c4ff and warm gold; only a crack of white daylight; this is the only still with the Egregore. No text, letters or numerals anywhere; faces, hands, glass and the key prop stay out of the top 24 px and bottom 56 px; reads as chunky pixel art at 100% zoom.

### CS-21: The Real Door

- **Purpose:** Observatory, the street card (act 4, priority **must**). Lead: The open portal.
- **Attach:** your accepted CS-19 master (same room); your accepted Printer sheet (13e, `art/cutscenes/sheets/printer.png`).
- **Source of the prompt:** `docs/cutscene-art/cutscenes/act-4-breakthrough.md` § CS-21, copied verbatim (style anchor, scene, negative block). If the two ever differ, the act file wins.

```text
Pixel-art story still for Sproto Coop Battle, matching the shipped 640×360 menu paintings in public/assets/menus/ and the stage panoramas in public/assets/stages/, plus the chunky fighter and mecha sprites. Aspect 16:9, 640×360. Crisp visible square pixels, nearest-neighbor edges, dithered lamps and neon, thick black contours, flat color steps, no anti-aliasing, no soft painting, no 3D, no photo. Side-view beat-em-up belt: horizon in the upper half, floor band in the lower third. Sprotos, when one is allowed, are big-headed small-bodied furry fighters with flat colors and red mouths. They are not machines. Mecha are bulky iron with gold or colored trim and a round glass cockpit. A hollow or a gripped mind shows only as magenta light in the eyes. The Voice has no body and no mouth. Colors to hold: night #07060d and #100c1c, menu ink #0a1830, gold #ffd23d, cream #fff0be, outline #14121c, marina water #6ec6ff and #2f6fae, bar neon #ff4fd8 on #1a0b2e, trench mud #5a4428, ranch sunset #ff8a3a, neon cyan #22c3c9, circuit green #4fd86a, castle stone #8a8fb8, crown fire #e8c43a, hatchery eggs #d87ab0, verse violet #6a5cff, rooftop #ff6a3a, shaft light #3affc8, last-call teal #24d8df.

Inside a dark pixel observatory, a door stands fully open onto hard daylight, salt haze, a pale real street, and a low wooden building with a plain awning. No neon, no signs, no plates. A sliver of warm iron press at the left edge. No storm, no face, no choir. The threshold is empty. Leave the bottom 56 pixels as empty threshold only, and the top 24 as the door head or sky only.

NEGATIVE: no text, no letters, no numbers, no digits, no captions, no subtitles, no speech bubbles, no logos, no watermark, no signature, no UI, no health bars, no menu frames, no banners with marks, no signs with writing. Do not depict sprotos as robots, androids, cyborgs, or metal people. Mecha and Nobu may be mechanical. No creator, no egregore, no maker, no author, no god, no face in the sky, no storm of voices, no figure watching from outside the world. No player character, no hero, no party, no protagonist, no hand, no weapon arm, no player shadow, no player silhouette, no player reflection, and no over-the-shoulder view.
```

- **Output:** request one landscape image (1536x1024). Crop to 16:9 (1536x864, keep the safe bands), reduce to **640x360**, save the master as `art/cutscenes/cs-21-the-real-door.png`; the shipped file is `public/assets/cutscenes/cs-21-the-real-door.webp` (lossless WebP) only when the wiring change lands.
- **Accept:** No storm; the door is open on hard daylight and a plain real street; the press may remain in the room. No text, letters or numerals anywhere; faces, hands, glass and the key prop stay out of the top 24 px and bottom 56 px; reads as chunky pixel art at 100% zoom.

### CS-22: The Press in the Frame

- **Purpose:** HUB Bar, optional return (act 4, priority **should**). Lead: The press seen through the bar door.
- **Attach:** `public/assets/menus/pier.webp` (style only); your accepted Printer sheet (13e, `art/cutscenes/sheets/printer.png`).
- **Source of the prompt:** `docs/cutscene-art/cutscenes/act-4-breakthrough.md` § CS-22, copied verbatim (style anchor, scene, negative block). If the two ever differ, the act file wins.

```text
Pixel-art story still for Sproto Coop Battle, matching the shipped 640×360 menu paintings in public/assets/menus/ and the stage panoramas in public/assets/stages/, plus the chunky fighter and mecha sprites. Aspect 16:9, 640×360. Crisp visible square pixels, nearest-neighbor edges, dithered lamps and neon, thick black contours, flat color steps, no anti-aliasing, no soft painting, no 3D, no photo. Side-view beat-em-up belt: horizon in the upper half, floor band in the lower third. Sprotos, when one is allowed, are big-headed small-bodied furry fighters with flat colors and red mouths. They are not machines. Mecha are bulky iron with gold or colored trim and a round glass cockpit. A hollow or a gripped mind shows only as magenta light in the eyes. The Voice has no body and no mouth. Colors to hold: night #07060d and #100c1c, menu ink #0a1830, gold #ffd23d, cream #fff0be, outline #14121c, marina water #6ec6ff and #2f6fae, bar neon #ff4fd8 on #1a0b2e, trench mud #5a4428, ranch sunset #ff8a3a, neon cyan #22c3c9, circuit green #4fd86a, castle stone #8a8fb8, crown fire #e8c43a, hatchery eggs #d87ab0, verse violet #6a5cff, rooftop #ff6a3a, shaft light #3affc8, last-call teal #24d8df.

A quiet pixel wooden bar in real daylight, plain stools, a blank towel on a tap, one poured glass on the counter. Nobody behind the counter and nobody on the stools. Through the open door, small in the frame, a warm iron press with no storm around it, and a pale street. No neon club. No signs. Leave the bottom 56 pixels as floor only, and the top 24 as ceiling only.

NEGATIVE: no text, no letters, no numbers, no digits, no captions, no subtitles, no speech bubbles, no logos, no watermark, no signature, no UI, no health bars, no menu frames, no banners with marks, no signs with writing. Do not depict sprotos as robots, androids, cyborgs, or metal people. Mecha and Nobu may be mechanical. No creator, no egregore, no maker, no author, no god, no face in the sky, no storm of voices, no figure watching from outside the world. No player character, no hero, no party, no protagonist, no hand, no weapon arm, no player shadow, no player silhouette, no player reflection, and no over-the-shoulder view.
```

- **Output:** request one landscape image (1536x1024). Crop to 16:9 (1536x864, keep the safe bands), reduce to **640x360**, save the master as `art/cutscenes/cs-22-the-press-in-the-frame.png`; the shipped file is `public/assets/cutscenes/cs-22-the-press-in-the-frame.webp` (lossless WebP) only when the wiring change lands.
- **Accept:** Daylight wooden bar, one poured glass, the press visible through the door; no Sprotel drawn. No text, letters or numerals anywhere; faces, hands, glass and the key prop stay out of the top 24 px and bottom 56 px; reads as chunky pixel art at 100% zoom.
