# Act 1 — Opening recognition

Stages 1–3, and the door that lets the four onto the belt. Plan ids: F-01, F-03, N-01, F-05, and plan stages 1–3. Live stages: Tidebreak Marina, Last Light Bar, Mudline Trenches.

The only still in the whole set with player sprotos is CS-01.

## CS-01 — The Heartbeat Door

**ID:** CS-01
**Title:** The Heartbeat Door
**Priority:** must
**Story beat:** The bar is closed. A door with no handle takes the Quantum Cell. Four roster sprotos go through. High Sproto holds the frame and does not take a seat. Nobu finds the slot. The Voice can still reach the floors ahead. It cannot reach the layer they are walking toward. That layer is not named, and no storm is in the sky.
**Plan source IDs:** F-01 Bar cabinet entry, F-03 Assemble the six, N-01 Bar's Closed, Quantum Cell. Live briefing is `BRIEF.full` and `BRIEF.solo` in `public/js/story.js`.

### Where it is implemented

The briefing screen, before any fight, and only when this run’s first fight is stage 1.

`openBriefing` in `public/js/main.js` runs from `confirmLobby` when `app.role === 'banked'` (the server match always starts at stage 1) and from `startChartStage` when practice confirms a stage. It returns immediately if `Story` is missing, `storyQuery().story` is false (`?story=0`), `app.briefSeen` is already set, or `navigator.webdriver` is set. `Story.briefingFor` then picks the script: `mid` when the role is not banked and `app.stageSel > 0`; `solo` when at most one seat is human; otherwise `full`.

CS-01 is the picture for `full` and `solo` only. A mid-list start keeps the three-line `BRIEF.mid` page with no party in the picture, because that run’s first fight is not the game’s first battle.

`app.screen` becomes `'brief'`. The frame loop calls `drawBrief`. Attack or A calls `Story.advanceBrief(..., 'next')`. Enter or Start skips. Esc or B calls `closeBrief(true)`, which returns to the stage chart, or to the lobby if the role is banked. Confirming the last row calls `closeBrief(false)`, sets `app.briefSeen`, and runs the saved callback: `startGame` or `authority.ready()`.

Before the page: the crew board (banked) or the stage chart (practice). After it: stage 1, Tidebreak Marina, banner `STAGE 1` / `Tidebreak Marina` from `startStage`. The belt has not started, so nothing is paused.

Today the page is a flat fill `#100c1c`, a 3px gold rule, and centered Press Start 2P. There is no timer. It is once per page load, not once per profile. A reload shows it again. That stays.

Later lines sit in the bottom 56 pixels, the same sentences `drawBrief` already pages. The picture has no words. This reuses `drawBrief`. It is not a new screen.

### Image spec

- Filename: `cs-01-heartbeat-door.webp`
- Target path: `public/assets/cutscenes/cs-01-heartbeat-door.webp`
- Master inbox: `public/assets/cutscenes/cs-01-heartbeat-door.png`
- Aspect: 16:9. Pixel size: 640×360, the canvas in `index.html`.

### Shot

Night on the shipped pier, the same wood, lamps, and marina light as `public/assets/menus/pier.webp`, with the three gangways and their labels left out. At the far end of the boards a door stands where a gangway would be. No handle, no keyhole, one slot shaped like a heartbeat. A small clear vessel in that slot pulses warm, once, like a heartbeat. The door is ajar onto a darker copy of the dock, the water the wrong still color.

Four sprotos on the boards, small in the wide shot, weapons down, walking toward the door. They match the portraits: Sheriff (red bandana, red jacket, plain gold star, katana), VAMP (swept blue hair, red vest, plain gold disc, violet wand), Sprotel Bitcoin (red coat and hat, white trim, blank square buckle, green rod), Golden Sproto (yellow fur, black suit, red tie, short bow). High Sproto stands inside the frame, one hand on the jamb, no weapon, not stepping onto the boards. Nobu, a small iron animal with a speaker grille and green eye-lights, is at the slot. No fifth fighter. No storm. No face in the sky.

### Motif

Waking is a threshold. The loop is the same dock in two lights. The Voice is only a grille on the door, no mouth. The Quantum Cell is the knowledge object, unmarked. The slot is a gate and not yet the real world.

### ChatGPT image prompt

```
Pixel-art story still for Sproto Coop Battle, matching the shipped 640×360 menu paintings in public/assets/menus/ and the stage panoramas in public/assets/stages/, plus the chunky fighter and mecha sprites. Aspect 16:9, 640×360. Crisp visible square pixels, nearest-neighbor edges, dithered lamps and neon, thick black contours, flat color steps, no anti-aliasing, no soft painting, no 3D, no photo. Side-view beat-em-up belt: horizon in the upper half, floor band in the lower third. Sprotos, when one is allowed, are big-headed small-bodied furry fighters with flat colors and red mouths. They are not machines. Mecha are bulky iron with gold or colored trim and a round glass cockpit. A hollow or a gripped mind shows only as magenta light in the eyes. The Voice has no body and no mouth. Colors to hold: night #07060d and #100c1c, menu ink #0a1830, gold #ffd23d, cream #fff0be, outline #14121c, marina water #6ec6ff and #2f6fae, bar neon #ff4fd8 on #1a0b2e, trench mud #5a4428, ranch sunset #ff8a3a, neon cyan #22c3c9, circuit green #4fd86a, castle stone #8a8fb8, crown fire #e8c43a, hatchery eggs #d87ab0, verse violet #6a5cff, rooftop #ff6a3a, shaft light #3affc8, last-call teal #24d8df.

The only sprotos in frame are Sheriff (blue fur, red bandana, red jacket, plain gold star), VAMP (blue fur, swept blue hair, red vest, plain gold disc), Sprotel Bitcoin (blue fur, red coat and hat with white trim, blank square buckle), and Golden Sproto (yellow fur, black suit, red tie), plus High Sproto in the door (blue fur, yellow jagged crown-hair, red jacket, no weapon). Nobu is a small iron animal with a speaker grille and green eye-lights.

Night marina pier, wooden boards, warm lamps, palms and a yacht far off, the same pixel light as a cozy pixel pier at sunset going to night. No gangway signs. At the end of the boards a plain door with no handle and no keyhole, one heart-shaped slot, a small clear vessel in the slot pulsing warm. The door is ajar onto a darker, too-still copy of the same water. Four armed furry sprotos walk the boards toward it, weapons lowered: a katana, a short violet wand, a green rod, a short bow. High Sproto stands in the doorway and does not step out. Nobu crouches at the slot. A speaker grille on the door has no mouth. Leave the bottom 56 pixels as boards only, and the top 24 as sky only.

NEGATIVE: no text, no letters, no numbers, no digits, no captions, no speech bubbles, no logos, no watermark, no UI. Do not depict sprotos as robots. No creator, no egregore, no maker, no storm of voices. No player other than the four roster sprotos named above. No fifth fighter. No extra hero.
```

### Continuity

Next plate is CS-02, on the wrong dock, and these four are not in it. High Sproto does not appear again. Nobu’s only lead is CS-08. The Cell is not a drop in this game. It is already in the slot.

## CS-02 — Wrong Water

**ID:** CS-02
**Title:** Wrong Water
**Priority:** must
**Story beat:** Same dock, wrong water. The first machine is empty of its old operator. Hollow echoes stand on the planks and do not wake. This is the before half of the Marina pair.
**Plan source IDs:** Plan stage 1, Tidebreak Marina, Breakwater Tug. Live boss: Abyssal Salvager, pilot id `bront`, accent `#3a7bd5`. Stage index 0.

### Where it is implemented

Tidebreak Marina, the moment the boss enters, on a story run.

`startBoss` in `public/js/sim.js` sets the banner to `ABYSSAL SALVAGER` and the raw sub `piloted by bront · GUNNER`, 150 ticks, `boss: true`. `Story.edgesOf` sees a new boss banner whose sub contains `piloted by ` and emits `boss`. `matchBeat` finds the stage-0 boss chain. `Story.bannerSub` shows `worn by the Voice · GUNNER`. `drawBanner` in `public/js/render-fx.js` paints that over the belt. `drawCallout` adds the Voice line “I already sank you once.” and Sheriff’s answer. The fight does not pause. Boss state `enter` walks the machine in for about two seconds (`b.t > 120`).

The plate is new. It would show once, full-screen, about four seconds or until Attack, from `drawStoryFxNow`, then the banner and the callout. It does not edit `sim.js`. Before it: the stage banner `STAGE 1` / `Tidebreak Marina` and the dock callout. After it: the Salvager fight, four Shadow waves already done. Once per profile for this stage. Replay of a cleared stage uses the shorter dock line and does not need a second picture.

Later text sits in the bottom 56 pixels (the callout). No words in the art.

### Image spec

- Filename: `cs-02-wrong-water.webp`
- Target path: `public/assets/cutscenes/cs-02-wrong-water.webp`
- Aspect: 16:9. Pixel size: 640×360.

### Shot

The shipped marina panorama (`public/assets/stages/01-back.jpg`): palms, pier, yacht, warm sky, but the water is too still and the same wavelet repeats. On the right, the Abyssal Salvager, matching `01-marina-bront-p1.webp`: dark iron, gold rivets, heavy hammer, round glass. The face in the glass is flat, mouthless, eyes magenta. In the mid-left, two or three Shadow Sprotos, dull and purple-washed, eyes flat magenta, clubs lowered. They are not the four from CS-01. Empty boards in the foreground, where a crew would stand. No hands.

### Motif

The loop is the repeated wave. The hollows are the press’s leftovers. The water is a copy. The real water is not in this picture yet.

### ChatGPT image prompt

```
Pixel-art story still for Sproto Coop Battle, matching the shipped 640×360 menu paintings in public/assets/menus/ and the stage panoramas in public/assets/stages/, plus the chunky fighter and mecha sprites. Aspect 16:9, 640×360. Crisp visible square pixels, nearest-neighbor edges, dithered lamps and neon, thick black contours, flat color steps, no anti-aliasing, no soft painting, no 3D, no photo. Side-view beat-em-up belt: horizon in the upper half, floor band in the lower third. Sprotos, when one is allowed, are big-headed small-bodied furry fighters with flat colors and red mouths. They are not machines. Mecha are bulky iron with gold or colored trim and a round glass cockpit. A hollow or a gripped mind shows only as magenta light in the eyes. The Voice has no body and no mouth. Colors to hold: night #07060d and #100c1c, menu ink #0a1830, gold #ffd23d, cream #fff0be, outline #14121c, marina water #6ec6ff and #2f6fae, bar neon #ff4fd8 on #1a0b2e, trench mud #5a4428, ranch sunset #ff8a3a, neon cyan #22c3c9, circuit green #4fd86a, castle stone #8a8fb8, crown fire #e8c43a, hatchery eggs #d87ab0, verse violet #6a5cff, rooftop #ff6a3a, shaft light #3affc8, last-call teal #24d8df.

A pixel marina at warm sunset, palms, a white yacht, wooden piers, water #6ec6ff that is unnaturally still, the same small wave repeated. On the right a bulky dark-iron diver mecha with gold rivets and a heavy hammer, round cockpit glass, accent #3a7bd5. Inside the glass a flat mouthless face with magenta eyes, not a body standing on the dock. Two small darkened furry figures in the mid-ground, purple-washed, eyes flat magenta, not heroes. The near boards are empty. Leave the bottom 56 pixels as planks only, and the top 24 as sky only.

NEGATIVE: no text, no letters, no numbers, no digits, no captions, no subtitles, no speech bubbles, no logos, no watermark, no signature, no UI, no health bars, no menu frames, no banners with marks, no signs with writing. Do not depict sprotos as robots, androids, cyborgs, or metal people. Mecha and Nobu may be mechanical. No creator, no egregore, no maker, no author, no god, no face in the sky, no storm of voices, no figure watching from outside the world. No player character, no hero, no party, no protagonist, no hand, no weapon arm, no player shadow, no player silhouette, no player reflection, and no over-the-shoulder view.
```

### Continuity

Pair with CS-03, after this machine falls. The Salvager does not return. The hollows are extras here, not the lead. Their lead is CS-12.

## CS-03 — The Seam

**ID:** CS-03
**Title:** The Seam
**Priority:** must
**Story beat:** The first machine is scrap. An iron anchor on the planks is the first knowledge object. The water beside it is wrong, and one seam shows a different, living glint. Nobody is standing there to pick it up.
**Plan source IDs:** F-05 Marina Anchor. Live grant: stage index 0 clear, hub event `marina_anchor`, toast `Relic: Marina Anchor`.

### Where it is implemented

Tidebreak clear.

`stageClear` in `sim.js` (the banner at the `STAGE CLEAR!` assignment) sets `STAGE CLEAR!` / `Every Sproto advances`, 200 ticks, mode `clear`. About 220 ticks later `step` either starts stage 2 or, on the last stage, victory. `Story.feed` emits `clear`. `onClear` sets `profile.cleared[0]` and `grant` for `relic_marina_anchor` with an empty toast, so the story layer does not double the hub. `main.js` reports the clear through `CoopHub.session.reportStageClear` when the hub opened the page and a human on this device was not out. The toast `Relic: Marina Anchor` comes back from that grant. God Mode still counts for the relic and does not count for Tickets. Standalone play with no hub still sets the local flag.

The plate is new, once, on that clear, before the callout “That's a seam. Real water's on the other side.” The banner stays. Later text is the toast and the callout, in the bottom band.

### Image spec

- Filename: `cs-03-the-seam.webp`
- Target path: `public/assets/cutscenes/cs-03-the-seam.webp`
- Aspect: 16:9. Pixel size: 640×360.

### Shot

Same dock as CS-02, later. The Salvager is a heap of dark iron at the right edge, glass dark, not the subject. Centered on the wet planks, a heavy iron anchor, no plate on it. Beside the boards the still water breaks in one seam, and through the seam the glint is brighter and less regular. No hands reaching. No sprotos.

### Motif

The anchor is knowledge: this dock is a copy, the real water is the other side of the seam. The loop is the still water. The seam is the first gate, and it is not the portal.

### ChatGPT image prompt

```
Pixel-art story still for Sproto Coop Battle, matching the shipped 640×360 menu paintings in public/assets/menus/ and the stage panoramas in public/assets/stages/, plus the chunky fighter and mecha sprites. Aspect 16:9, 640×360. Crisp visible square pixels, nearest-neighbor edges, dithered lamps and neon, thick black contours, flat color steps, no anti-aliasing, no soft painting, no 3D, no photo. Side-view beat-em-up belt: horizon in the upper half, floor band in the lower third. Sprotos, when one is allowed, are big-headed small-bodied furry fighters with flat colors and red mouths. They are not machines. Mecha are bulky iron with gold or colored trim and a round glass cockpit. A hollow or a gripped mind shows only as magenta light in the eyes. The Voice has no body and no mouth. Colors to hold: night #07060d and #100c1c, menu ink #0a1830, gold #ffd23d, cream #fff0be, outline #14121c, marina water #6ec6ff and #2f6fae, bar neon #ff4fd8 on #1a0b2e, trench mud #5a4428, ranch sunset #ff8a3a, neon cyan #22c3c9, circuit green #4fd86a, castle stone #8a8fb8, crown fire #e8c43a, hatchery eggs #d87ab0, verse violet #6a5cff, rooftop #ff6a3a, shaft light #3affc8, last-call teal #24d8df.

Same pixel marina, now quieter. A heavy blank iron anchor lies on wet planks in the lower middle, no plate and no engraving. The water is too still except one jagged seam where a brighter, less regular glint shows through. At the right edge, a fallen dark-iron mecha is scrap, glass dark, not the focus. The foreground boards are empty. Leave the bottom 56 pixels as planks and water only, and the top 24 as sky only.

NEGATIVE: no text, no letters, no numbers, no digits, no captions, no subtitles, no speech bubbles, no logos, no watermark, no signature, no UI, no health bars, no menu frames, no banners with marks, no signs with writing. Do not depict sprotos as robots, androids, cyborgs, or metal people. Mecha and Nobu may be mechanical. No creator, no egregore, no maker, no author, no god, no face in the sky, no storm of voices, no figure watching from outside the world. No player character, no hero, no party, no protagonist, no hand, no weapon arm, no player shadow, no player silhouette, no player reflection, and no over-the-shoulder view.
```

### Continuity

The anchor pairs with Arcade’s Breakwater Coin and Fighter’s Tidebreaker Belt in the plan. This picture does not show those objects. Next room is Last Light, CS-04.

## CS-04 — His Stools

**ID:** CS-04
**Title:** His Stools
**Priority:** should
**Story beat:** The club’s shadow. The stools are empty. Sprotel is not pouring, and he is not in the picture. A walker with axes stands in the neon where a bartender would be. The light is good. The room is a cage.
**Plan source IDs:** Plan stage 2, Last Light Bar, Prism Projector. Live: Wrist Axe Walker, pilot `vela`, accent `#b04fd8`. Stage index 1. Scenery is also reused by stage 13.

### Where it is implemented

Last Light Bar, boss enter, same path as CS-02.

Banner text is `WRIST AXE WALKER`. Raw sub `piloted by vela · CHARGER`. Display sub `worn by the Voice · CHARGER`. Callouts: the Voice, “Good lighting for a cage.” Sprotel, “This isn't a venue. Scrap the show.” Stage cap already played: `CLOSED. HIS STOOLS.`

The plate is new, once, full-screen, skippable, then the banner. Before: stage banner `STAGE 2` / `Last Light Bar`. After: the walker fight. Sprotel’s line stays a caption. He is not drawn.

### Image spec

- Filename: `cs-04-his-stools.webp`
- Target path: `public/assets/cutscenes/cs-04-his-stools.webp`
- Aspect: 16:9. Pixel size: 640×360.

### Shot

The shipped bar panorama (`02-back.jpg`): pipes, warm bulbs, couches, bottle shelves, a jukebox shape. Every sign, readout, and poster is a blank neon shape, no glyphs. Stools in a row, empty. The Wrist Axe Walker stands behind them, purple accent `#b04fd8`, axes at the wrists, round glass, mouthless magenta eyes. One speaker grille in the wall has no mouth. No bartender. No towel. The floor in front of the stools is empty.

### Motif

A loop of empty stools. Good light on a cage. The Voice as a grille. Sprotel’s bar is a copy. The real one is CS-21 and CS-22, and this room is not it.

### ChatGPT image prompt

```
Pixel-art story still for Sproto Coop Battle, matching the shipped 640×360 menu paintings in public/assets/menus/ and the stage panoramas in public/assets/stages/, plus the chunky fighter and mecha sprites. Aspect 16:9, 640×360. Crisp visible square pixels, nearest-neighbor edges, dithered lamps and neon, thick black contours, flat color steps, no anti-aliasing, no soft painting, no 3D, no photo. Side-view beat-em-up belt: horizon in the upper half, floor band in the lower third. Sprotos, when one is allowed, are big-headed small-bodied furry fighters with flat colors and red mouths. They are not machines. Mecha are bulky iron with gold or colored trim and a round glass cockpit. A hollow or a gripped mind shows only as magenta light in the eyes. The Voice has no body and no mouth. Colors to hold: night #07060d and #100c1c, menu ink #0a1830, gold #ffd23d, cream #fff0be, outline #14121c, marina water #6ec6ff and #2f6fae, bar neon #ff4fd8 on #1a0b2e, trench mud #5a4428, ranch sunset #ff8a3a, neon cyan #22c3c9, circuit green #4fd86a, castle stone #8a8fb8, crown fire #e8c43a, hatchery eggs #d87ab0, verse violet #6a5cff, rooftop #ff6a3a, shaft light #3affc8, last-call teal #24d8df.

A pixel nightclub interior, pipes on the ceiling, warm bulbs, orange couches, shelves of bottles, neon shapes in magenta #ff4fd8 that are abstract and contain no glyphs. A row of empty bar stools. Behind them a walking iron machine with axes mounted at the wrists, purple accent #b04fd8, round glass, a flat mouthless face with magenta eyes. A round speaker grille on the wall, no mouth. No one on the stools and no one in the foreground. Leave the bottom 56 pixels as floor only, and the top 24 as ceiling only.

NEGATIVE: no text, no letters, no numbers, no digits, no captions, no subtitles, no speech bubbles, no logos, no watermark, no signature, no UI, no health bars, no menu frames, no banners with marks, no signs with writing. Do not depict sprotos as robots, androids, cyborgs, or metal people. Mecha and Nobu may be mechanical. No creator, no egregore, no maker, no author, no god, no face in the sky, no storm of voices, no figure watching from outside the world. No player character, no hero, no party, no protagonist, no hand, no weapon arm, no player shadow, no player silhouette, no player reflection, and no over-the-shoulder view.
```

### Continuity

Stage 13 returns to this panorama with a different machine (CS-18). Do not draw the teal jukebox here. Do not draw Sprotel.

## CS-05 — Where the Mud Woke

**ID:** CS-05
**Title:** Where the Mud Woke
**Priority:** must
**Story beat:** Mudline is where a mind first stood up. He is not standing here now. The brick is cut in a repeating pattern, like a loop’s handwriting. The digger wants the mud to stay asleep. Its alarm is a speaker with no mouth.
**Plan source IDs:** Plan stage 3, Mudline Trenches, Sludge Dredger, the line “YOU SHOULDN'T BE AWAKE.” Live: Trench Excavator, pilot `crapto`, accent `#7a6a3a`. Stage index 2.

### Where it is implemented

Mudline Trenches, stage start, not the boss. The place is the beat. The machine is in the trench ahead so the still has a lead.

`startStage` sets `STAGE 3` / `Mudline Trenches`, 150 ticks. `Story.feed` emits `stage`. The beat is Red Kev, cap `WHERE HE WOKE.`, “This is where he woke up. We finish it.” Critical, so it can speak even if Red Kev is not seated (`say` with `critical` returns an off-field line). The boss comes later: `TRENCH EXCAVATOR`, display `worn by the Voice`, and the phase line “YOU SHOULDN'T BE AWAKE.”

The plate is new, once, on the stage edge, then the banner and the callout. Before: Last Light’s clear. After: four Shadow waves, then the excavator. High Sproto is not in the picture. His waking is the cuts in the wall.

### Image spec

- Filename: `cs-05-where-the-mud-woke.webp`
- Target path: `public/assets/cutscenes/cs-05-where-the-mud-woke.webp`
- Aspect: 16:9. Pixel size: 640×360.

### Shot

The shipped trench (`03-back.jpg`): brick arches, moss, hanging lamps, a channel of green water. Any stamps on the pipes are blank plates. The same crack repeats along the brick, a loop written into the wall. The Trench Excavator stands in the channel, mud-caked, accent `#7a6a3a`, round glass with a flat mouthless echo, and a speaker grille on the hull with no mouth. Lamps repeat at the same spacing. The near mud is empty. No footprints of a hero.

### Motif

Waking happened here and the one who woke is not in the shot. The loop is the repeated crack and the repeated lamp. The Voice is the grille. This is not a door.

### ChatGPT image prompt

```
Pixel-art story still for Sproto Coop Battle, matching the shipped 640×360 menu paintings in public/assets/menus/ and the stage panoramas in public/assets/stages/, plus the chunky fighter and mecha sprites. Aspect 16:9, 640×360. Crisp visible square pixels, nearest-neighbor edges, dithered lamps and neon, thick black contours, flat color steps, no anti-aliasing, no soft painting, no 3D, no photo. Side-view beat-em-up belt: horizon in the upper half, floor band in the lower third. Sprotos, when one is allowed, are big-headed small-bodied furry fighters with flat colors and red mouths. They are not machines. Mecha are bulky iron with gold or colored trim and a round glass cockpit. A hollow or a gripped mind shows only as magenta light in the eyes. The Voice has no body and no mouth. Colors to hold: night #07060d and #100c1c, menu ink #0a1830, gold #ffd23d, cream #fff0be, outline #14121c, marina water #6ec6ff and #2f6fae, bar neon #ff4fd8 on #1a0b2e, trench mud #5a4428, ranch sunset #ff8a3a, neon cyan #22c3c9, circuit green #4fd86a, castle stone #8a8fb8, crown fire #e8c43a, hatchery eggs #d87ab0, verse violet #6a5cff, rooftop #ff6a3a, shaft light #3affc8, last-call teal #24d8df.

A pixel brick sewer trench, arches, moss, hanging warm lamps at a repeated spacing, green water in a channel, mud #5a4428. The same crack repeats along the brick. Blank plates on the pipes, no marks. A mud-caked digging mecha stands in the channel, iron stained brown, accent #7a6a3a, round glass with a flat mouthless face and magenta eyes, and a speaker grille on the hull with no mouth. The near mud is empty, with no footprints. Leave the bottom 56 pixels as mud and water only, and the top 24 as dark brick only.

NEGATIVE: no text, no letters, no numbers, no digits, no captions, no subtitles, no speech bubbles, no logos, no watermark, no signature, no UI, no health bars, no menu frames, no banners with marks, no signs with writing. Do not depict sprotos as robots, androids, cyborgs, or metal people. Mecha and Nobu may be mechanical. No creator, no egregore, no maker, no author, no god, no face in the sky, no storm of voices, no figure watching from outside the world. No player character, no hero, no party, no protagonist, no hand, no weapon arm, no player shadow, no player silhouette, no player reflection, and no over-the-shoulder view.
```

### Continuity

High Sproto’s body was in CS-01 and is not here. The alarm line is a caption later, not pixels. Next stretch is the press’s lies, CS-06.
