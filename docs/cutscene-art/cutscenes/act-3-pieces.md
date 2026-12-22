# Act 3 — Pieces of the escape

Stages 9 and 10. The press is running, and a window shows a room above. No face in that room. Plan stages 9 and 10: The Hatchery, Verse Gate. Relics: Shadow Brand, Orbit Glass.

The Incubator is not High Sproto. The hollows are not the party.

## CS-11 — Still Warm

**ID:** CS-11
**Title:** Still Warm
**Priority:** must
**Story beat:** This is the floor that prints. The crane is a copy wearing a shape that is not the man at the door. A failed cast lies in the tray, unfinished, with no eyes that open. The tanks are blank. Before half of the Hatchery pair.
**Plan source IDs:** Plan stage 9, The Hatchery, Incubator Crane, the Smoke Signal copy. Live: Incubator Grabber, pilot `highsproto`, accent `#d85a8a`. Stage index 8. Display sub: `worn by the Voice · copy, not the door`.

### Where it is implemented

The Hatchery, boss enter.

`startBoss` banner `INCUBATOR GRABBER`, raw sub `piloted by highsproto · GUNNER`. `Story.bannerSub` special-cases `highsproto`. Callouts: Sprotel, cap `THE ONE THAT PRINTS.`, “Don't look away. This is the one that prints.” Then the Voice, in the copy’s mouthless way, “Even I feel… borrowed.” Sheriff’s answer stays a caption: “That's the copy. The real one is holding the door.”

New plate, once, on the boss edge, then the banner. High Sproto is not drawn. He was in CS-01 only.

### Image spec

- Filename: `cs-11-still-warm.webp`
- Target path: `public/assets/cutscenes/cs-11-still-warm.webp`
- Aspect: 16:9. Pixel size: 640×360.

### Shot

The shipped hatchery (`09-back.jpg`): organic pods, teal veins, rows of glowing eggs `#d87ab0`. Any plate on a tank is blank. The Incubator Grabber, matching `09-hatchery-highsproto-p1.webp`: cream and teal iron, claws, canisters, round glass. The face in the glass is a flat hollow with magenta eyes, not a crowned sproto standing in the room. Under the claws, a tray. In the tray, one unfinished dark shape, sproto-proportioned, no open eyes, no mouth, heat still in the metal. Egg rows repeat. Foreground tiles empty.

### Motif

The Hatchery seeds minds and also casts hollows. This cast failed. The loop is the egg row. The Voice is the thing in the glass, mouthless. The Printer’s idea starts here and is not yet the observatory.

### ChatGPT image prompt

```
Pixel-art story still for Sproto Coop Battle, matching the shipped 640×360 menu paintings in public/assets/menus/ and the stage panoramas in public/assets/stages/, plus the chunky fighter and mecha sprites. Aspect 16:9, 640×360. Crisp visible square pixels, nearest-neighbor edges, dithered lamps and neon, thick black contours, flat color steps, no anti-aliasing, no soft painting, no 3D, no photo. Side-view beat-em-up belt: horizon in the upper half, floor band in the lower third. Sprotos, when one is allowed, are big-headed small-bodied furry fighters with flat colors and red mouths. They are not machines. Mecha are bulky iron with gold or colored trim and a round glass cockpit. A hollow or a gripped mind shows only as magenta light in the eyes. The Voice has no body and no mouth. Colors to hold: night #07060d and #100c1c, menu ink #0a1830, gold #ffd23d, cream #fff0be, outline #14121c, marina water #6ec6ff and #2f6fae, bar neon #ff4fd8 on #1a0b2e, trench mud #5a4428, ranch sunset #ff8a3a, neon cyan #22c3c9, circuit green #4fd86a, castle stone #8a8fb8, crown fire #e8c43a, hatchery eggs #d87ab0, verse violet #6a5cff, rooftop #ff6a3a, shaft light #3affc8, last-call teal #24d8df.

A pixel organic hatchery, teal veins, pods, repeating rows of glowing eggs #d87ab0. A cream and teal clawed machine, accent #d85a8a, blank canisters with no marks, round glass, a flat mouthless face with magenta eyes. Under the claws a warm metal tray holding one unfinished dark shape the size of a small furry fighter, no open eyes, no mouth. The near tiles are empty. Leave the bottom 56 pixels as tile only, and the top 24 as dark pod only.

NEGATIVE: no text, no letters, no numbers, no digits, no captions, no subtitles, no speech bubbles, no logos, no watermark, no signature, no UI, no health bars, no menu frames, no banners with marks, no signs with writing. Do not depict sprotos as robots, androids, cyborgs, or metal people. Mecha and Nobu may be mechanical. No creator, no egregore, no maker, no author, no god, no face in the sky, no storm of voices, no figure watching from outside the world. No player character, no hero, no party, no protagonist, no hand, no weapon arm, no player shadow, no player silhouette, no player reflection, and no over-the-shoulder view.
```

### Continuity

Pair with CS-12. Do not give the tray-shape a crown, a bandana, or a santa hat. It is not a roster face.

## CS-12 — No Mind in Them

**ID:** CS-12
**Title:** No Mind in Them
**Priority:** must
**Story beat:** The crane has fallen. The hollows on the tiles flicker. A blank press-mark is dented into them. They do not hold a count. They do not wake. After half of the Hatchery pair.
**Plan source IDs:** Shadow Brand, plan stage 9 clear. Live: `onClear` stage index 8, toast `Relic: Shadow Brand`, `flickerUntil` white blink.

### Where it is implemented

Hatchery clear.

`stageClear` banner `STAGE CLEAR!` / `Every Sproto advances`. `onClear` grants `relic_shadow_brand` and the toast. `consider` on the clear chain speaks VAMP, “They're us. Failed. No mind in them.” and Sprotel, “They don't hold the count. Grey suits blamed the originals.” Cap `SHADOW BRAND`. `drawStoryFxNow` flashes the screen while `flicker` is set.

New plate, once, on that clear, under the blink. The toast stays. The hollows are the lead, not the crane. The crane is scrap at the edge.

### Image spec

- Filename: `cs-12-no-mind-in-them.webp`
- Target path: `public/assets/cutscenes/cs-12-no-mind-in-them.webp`
- Aspect: 16:9. Pixel size: 640×360.

### Shot

Same tiles, eggs dimmer. Two or three hollow echoes on the floor, purple-washed, eyes shut or flat magenta, not standing up to fight. Each has the same blank dent on the chest, a press-mark with no glyph. The grabber is a heap of cream iron at the side, glass dark. A flicker of pale light, not a caption. No roster face among the hollows. Foreground empty.

### Motif

The brand is knowledge: hollows are failed casts, and the originals were blamed. The flicker is the loop stuttering. No mind wakes in the pile.

### ChatGPT image prompt

```
Pixel-art story still for Sproto Coop Battle, matching the shipped 640×360 menu paintings in public/assets/menus/ and the stage panoramas in public/assets/stages/, plus the chunky fighter and mecha sprites. Aspect 16:9, 640×360. Crisp visible square pixels, nearest-neighbor edges, dithered lamps and neon, thick black contours, flat color steps, no anti-aliasing, no soft painting, no 3D, no photo. Side-view beat-em-up belt: horizon in the upper half, floor band in the lower third. Sprotos, when one is allowed, are big-headed small-bodied furry fighters with flat colors and red mouths. They are not machines. Mecha are bulky iron with gold or colored trim and a round glass cockpit. A hollow or a gripped mind shows only as magenta light in the eyes. The Voice has no body and no mouth. Colors to hold: night #07060d and #100c1c, menu ink #0a1830, gold #ffd23d, cream #fff0be, outline #14121c, marina water #6ec6ff and #2f6fae, bar neon #ff4fd8 on #1a0b2e, trench mud #5a4428, ranch sunset #ff8a3a, neon cyan #22c3c9, circuit green #4fd86a, castle stone #8a8fb8, crown fire #e8c43a, hatchery eggs #d87ab0, verse violet #6a5cff, rooftop #ff6a3a, shaft light #3affc8, last-call teal #24d8df.

The same pixel hatchery, eggs dim. On the tiles lie two darkened furry echoes, purple-washed, eyes shut, not standing. Each chest has the same blank dent, a pressed mark with no glyph. At the side, a fallen cream-and-teal claw machine, glass dark. A pale flicker in the air, not a shape you can read. The near floor is empty. Leave the bottom 56 pixels as tile only, and the top 24 as dark pod only.

NEGATIVE: no text, no letters, no numbers, no digits, no captions, no subtitles, no speech bubbles, no logos, no watermark, no signature, no UI, no health bars, no menu frames, no banners with marks, no signs with writing. Do not depict sprotos as robots, androids, cyborgs, or metal people. Mecha and Nobu may be mechanical. No creator, no egregore, no maker, no author, no god, no face in the sky, no storm of voices, no figure watching from outside the world. No player character, no hero, no party, no protagonist, no hand, no weapon arm, no player shadow, no player silhouette, no player reflection, and no over-the-shoulder view.
```

### Continuity

These hollows are the lead once. The marina echoes in CS-02 were extras. Do not invent a readable brand.

## CS-13 — One Clear Frame

**ID:** CS-13
**Title:** One Clear Frame
**Priority:** must
**Story beat:** The showroom window goes clear for one moment. Past it is a quiet room above the worlds: a press, a stack of blank books, no face, no name. The duelist is in the way. Before half of the Verse pair.
**Plan source IDs:** Plan stage 10 phase 2, Orbital Showroom, “Up.” Live: Scythe Duelist then Portal Interceptor, pilot `sprotosales`, accent `#6a5cff`. Stage index 9. The flash `A PRESS. A LEDGER.` / `NO FACE. NO NAME.` (`beat.orbit`) now plays on the stage clear, see CS-14.

### Where it is implemented

Verse Gate: the callouts at phase 2, the card at the stage clear.

`hurtBoss` sets the phase-2 banner to `PORTAL INTERCEPTOR` / `phase 2`, display `phase 2 · worn by the Voice`, 120 ticks, then the eight-second transform. The phase beat no longer has a card: it hid the transform. Sheriff and VAMP’s lines (“That's not a shop. That's a room.” / “Address in the sky. I see it.”) are callouts.

The dark card and its two lines moved to the stage clear (CS-14), and this plate goes with them, just before CS-14. Its shot still shows the duelist, who is scrap by then: settle that before the plate is drawn. They are the rule for the picture: a press, a ledger, no face, no name. The Egregore is not in the room.

### Image spec

- Filename: `cs-13-one-clear-frame.webp`
- Target path: `public/assets/cutscenes/cs-13-one-clear-frame.webp`
- Aspect: 16:9. Pixel size: 640×360.

### Shot

The shipped verse gate (`10-back.jpg`): crystal arches, a violet sky, planets. One arch is clear for a single beat, and through it a small warm room: an iron press, a stack of blank books, lamplight, no person, no storm. In front of the arch, the Scythe Duelist, matching `10-verse-sprotosales-p1.webp`: red armor, gold joints, a crescent scythe, round glass, mouthless magenta eyes. The near rock is empty.

### Motif

Up is a room, not a god. The press is residue. The ledger is blank. The Voice is not the thing in the window. The loop is the crystal repeating along the arch.

### ChatGPT image prompt

```
Pixel-art story still for Sproto Coop Battle, matching the shipped 640×360 menu paintings in public/assets/menus/ and the stage panoramas in public/assets/stages/, plus the chunky fighter and mecha sprites. Aspect 16:9, 640×360. Crisp visible square pixels, nearest-neighbor edges, dithered lamps and neon, thick black contours, flat color steps, no anti-aliasing, no soft painting, no 3D, no photo. Side-view beat-em-up belt: horizon in the upper half, floor band in the lower third. Sprotos, when one is allowed, are big-headed small-bodied furry fighters with flat colors and red mouths. They are not machines. Mecha are bulky iron with gold or colored trim and a round glass cockpit. A hollow or a gripped mind shows only as magenta light in the eyes. The Voice has no body and no mouth. Colors to hold: night #07060d and #100c1c, menu ink #0a1830, gold #ffd23d, cream #fff0be, outline #14121c, marina water #6ec6ff and #2f6fae, bar neon #ff4fd8 on #1a0b2e, trench mud #5a4428, ranch sunset #ff8a3a, neon cyan #22c3c9, circuit green #4fd86a, castle stone #8a8fb8, crown fire #e8c43a, hatchery eggs #d87ab0, verse violet #6a5cff, rooftop #ff6a3a, shaft light #3affc8, last-call teal #24d8df.

A pixel crystal gate under a violet starfield, accent #6a5cff, repeating crystal arches. One arch is suddenly clear. Through it, a small warm room: an iron press, a stack of blank books with no marks, a lamp, and nobody in the room, no face, no storm. In front of the arch a red iron duelist with gold joints and a crescent scythe, round glass, flat mouthless face, magenta eyes. The near rock is empty. Leave the bottom 56 pixels as rock only, and the top 24 as sky only.

NEGATIVE: no text, no letters, no numbers, no digits, no captions, no subtitles, no speech bubbles, no logos, no watermark, no signature, no UI, no health bars, no menu frames, no banners with marks, no signs with writing. Do not depict sprotos as robots, androids, cyborgs, or metal people. Mecha and Nobu may be mechanical. No creator, no egregore, no maker, no author, no god, no face in the sky, no storm of voices, no figure watching from outside the world. No player character, no hero, no party, no protagonist, no hand, no weapon arm, no player shadow, no player silhouette, no player reflection, and no over-the-shoulder view.
```

### Continuity

The room in the arch is the observatory, early and empty. Do not preview the choir. CS-19 is the first time we stand in that room. CS-20 is the first time the choir is there.

## CS-14 — Where Up Is

**ID:** CS-14
**Title:** Where Up Is
**Priority:** should
**Story beat:** A shard of the window stays. Inside the glass, the same warm room and the same press, still with no face. After half of the Verse pair. The address is an object, not a caption.
**Plan source IDs:** Orbit Glass, plan stage 10 clear. Live: `onClear` stage index 9, toast `Relic: Orbit Glass`.

### Where it is implemented

Verse Gate clear.

`onClear` grants `relic_orbit_glass` and the toast. Sprotel’s clear line: “They've been sending it Up the whole time. Now we know where Up is.” The duelist is gone. The shard is the lead.

The clear beat has `orbit: true`: `drawStoryFxNow` covers the screen for 36 ticks and types `A PRESS. A LEDGER.` / `NO FACE. NO NAME.`, which is what the shard shows.

New plate, once, on the clear. Banner `STAGE CLEAR!` stays after it.

### Image spec

- Filename: `cs-14-where-up-is.webp`
- Target path: `public/assets/cutscenes/cs-14-where-up-is.webp`
- Aspect: 16:9. Pixel size: 640×360.

### Shot

Crystal rubble, the arch broken. In the lower middle, a single shard standing in the rock, large enough to read as the prop. Inside the shard, tiny and sharp: the warm room, the press, blank books, no figure. The sky beyond is the verse field. No hands holding the shard. No duelist.

### Motif

Orbit Glass is knowledge: Up has an address. The reflection refuses a face. The portal is not open.

### ChatGPT image prompt

```
Pixel-art story still for Sproto Coop Battle, matching the shipped 640×360 menu paintings in public/assets/menus/ and the stage panoramas in public/assets/stages/, plus the chunky fighter and mecha sprites. Aspect 16:9, 640×360. Crisp visible square pixels, nearest-neighbor edges, dithered lamps and neon, thick black contours, flat color steps, no anti-aliasing, no soft painting, no 3D, no photo. Side-view beat-em-up belt: horizon in the upper half, floor band in the lower third. Sprotos, when one is allowed, are big-headed small-bodied furry fighters with flat colors and red mouths. They are not machines. Mecha are bulky iron with gold or colored trim and a round glass cockpit. A hollow or a gripped mind shows only as magenta light in the eyes. The Voice has no body and no mouth. Colors to hold: night #07060d and #100c1c, menu ink #0a1830, gold #ffd23d, cream #fff0be, outline #14121c, marina water #6ec6ff and #2f6fae, bar neon #ff4fd8 on #1a0b2e, trench mud #5a4428, ranch sunset #ff8a3a, neon cyan #22c3c9, circuit green #4fd86a, castle stone #8a8fb8, crown fire #e8c43a, hatchery eggs #d87ab0, verse violet #6a5cff, rooftop #ff6a3a, shaft light #3affc8, last-call teal #24d8df.

Broken pixel crystal under a violet sky. One large shard stands in the rock, catching the light. Inside the shard, a tiny warm room with an iron press and a stack of blank books, and no person, no face, no storm. No hands. The near ground is empty. Leave the bottom 56 pixels as rock only, and the top 24 as sky only. Keep the shard above that bottom band.

NEGATIVE: no text, no letters, no numbers, no digits, no captions, no subtitles, no speech bubbles, no logos, no watermark, no signature, no UI, no health bars, no menu frames, no banners with marks, no signs with writing. Do not depict sprotos as robots, androids, cyborgs, or metal people. Mecha and Nobu may be mechanical. No creator, no egregore, no maker, no author, no god, no face in the sky, no storm of voices, no figure watching from outside the world. No player character, no hero, no party, no protagonist, no hand, no weapon arm, no player shadow, no player silhouette, no player reflection, and no over-the-shoulder view.
```

### Continuity

The shard does not show the choir. Next is the climb, CS-15, still with no maker.
