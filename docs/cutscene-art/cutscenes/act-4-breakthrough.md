# Act 4 — Breakthrough

Stages 11–13, then the observatory, the one reveal, the street, and the optional bar. Plan stages 11–12, E-01, N-20. Live adds Last Call Bar as stage 13 before the Quiet Tick. The Voice breaks on Codebreak and does not follow past CS-18.

Player sprotos are not in any of these pictures. The creator is in CS-20 only.

## CS-15 — Don't Stop

**ID:** CS-15
**Title:** Don't Stop
**Priority:** should
**Story beat:** The roofs are not a destination. The city goes further up. A stalker rig stands on a ledge. The near roof is empty, so nobody nests there.
**Plan source IDs:** Plan stage 11, Rooftop Breakaway, Pursuit Jetpack. Live: Rooftop Stalker, pilot `sproto1668`, accent `#ff6a3a`. Stage index 10.

### Where it is implemented

Rooftop Breakaway, boss enter.

Banner `ROOFTOP STALKER`, raw sub `piloted by sproto1668 · SUMMONER`, display `worn by the Voice · SUMMONER`. Stage cap: `FURTHER UP. DON'T STOP.`, Golden, “Further up. Don't stop on the roofs.”

New plate, once, on the boss edge, then the banner. The saucer is not in this picture. It is CS-16.

### Image spec

- Filename: `cs-15-dont-stop.webp`
- Target path: `public/assets/cutscenes/cs-15-dont-stop.webp`
- Aspect: 16:9. Pixel size: 640×360.

### Shot

The shipped rooftops (`11-back.jpg`): a violet megacity, a rail in the sky, a moon that is only a moon. A lean iron stalker on the near ledge, accent `#ff6a3a`, round glass, mouthless magenta eyes, body aimed upward along the towers, not at a person. The ledge in front of it is empty. No nest, no chair, no hands.

### Motif

Further up is the run’s direction. Stopping would be the loop. The machine is the Voice’s grip on a roof that is not home.

### ChatGPT image prompt

```
Pixel-art story still for Sproto Coop Battle, matching the shipped 640×360 menu paintings in public/assets/menus/ and the stage panoramas in public/assets/stages/, plus the chunky fighter and mecha sprites. Aspect 16:9, 640×360. Crisp visible square pixels, nearest-neighbor edges, dithered lamps and neon, thick black contours, flat color steps, no anti-aliasing, no soft painting, no 3D, no photo. Side-view beat-em-up belt: horizon in the upper half, floor band in the lower third. Sprotos, when one is allowed, are big-headed small-bodied furry fighters with flat colors and red mouths. They are not machines. Mecha are bulky iron with gold or colored trim and a round glass cockpit. A hollow or a gripped mind shows only as magenta light in the eyes. The Voice has no body and no mouth. Colors to hold: night #07060d and #100c1c, menu ink #0a1830, gold #ffd23d, cream #fff0be, outline #14121c, marina water #6ec6ff and #2f6fae, bar neon #ff4fd8 on #1a0b2e, trench mud #5a4428, ranch sunset #ff8a3a, neon cyan #22c3c9, circuit green #4fd86a, castle stone #8a8fb8, crown fire #e8c43a, hatchery eggs #d87ab0, verse violet #6a5cff, rooftop #ff6a3a, shaft light #3affc8, last-call teal #24d8df.

A pixel megacity at night, violet towers, a sky-rail, a plain moon. On a near ledge a lean iron stalker rig, accent #ff6a3a, round glass, flat mouthless face, magenta eyes, aimed up along the towers. The ledge in front is empty. No nest. Leave the bottom 56 pixels as rooftop only, and the top 24 as sky only.

NEGATIVE: no text, no letters, no numbers, no digits, no captions, no subtitles, no speech bubbles, no logos, no watermark, no signature, no UI, no health bars, no menu frames, no banners with marks, no signs with writing. Do not depict sprotos as robots, androids, cyborgs, or metal people. Mecha and Nobu may be mechanical. No creator, no egregore, no maker, no author, no god, no face in the sky, no storm of voices, no figure watching from outside the world. No player character, no hero, no party, no protagonist, no hand, no weapon arm, no player shadow, no player silhouette, no player reflection, and no over-the-shoulder view.
```

### Continuity

The saucer is the next still, a different lead, same stage.

## CS-16 — Empty Stick

**ID:** CS-16
**Title:** Empty Stick
**Priority:** should
**Story beat:** The saucer drops with nobody in it. The stick is empty. Human hands are a rule of the fight, and this picture shows the opposite: no hands at all.
**Plan source IDs:** The UFO bark in the plan’s rooftop and combat sections. Live: an item `kind: 'ufo'` on wave clear and on phase change. Art: `public/assets/ufo/cockpit-front.png`.

### Where it is implemented

Rooftop Breakaway, the first UFO of that stage. The drop also happens on other stages. This plate is tied to stage index 10 so the saucer is not the lead of every floor.

`updateWaves`, when a wave finishes, may push `{ kind: 'ufo' }`. `hurtBoss` pushes another at phase 2. `Story.edgesOf` emits `ufo` when a seat’s state becomes `ufo`. That edge is someone already inside. The plate should fire on the item appearing, before a seat takes it: the same moment `ev(state, 'ufo')` is not quite right, because that event is the grab. A later hook can watch `snap.items` for `kind === 'ufo'` while `si === 10` and no seat is yet `ufo`. `drawCallout` then has Dumpstar or Red Kev if they are seated. The floater `UFO!` stays in the fight. The plate does not replace it.

New plate, once per profile, about four seconds or Attack. No pilot. No hand on the rim.

### Image spec

- Filename: `cs-16-empty-stick.webp`
- Target path: `public/assets/cutscenes/cs-16-empty-stick.webp`
- Aspect: 16:9. Pixel size: 640×360.

### Shot

The same violet city, lower, a gravel roof. The saucer sits on the roof, matching the cockpit art: silver rim, blue hull, a row of green lamps, a dark dome. The dome is empty. No silhouette in the glass. No hand, no weapon, no beach ball in a fist. The green lamps are lit. The roof around it is empty.

### Motif

An empty machine in a loop that keeps offering a ride. The stick waits. Nobody is drawn taking it.

### ChatGPT image prompt

```
Pixel-art story still for Sproto Coop Battle, matching the shipped 640×360 menu paintings in public/assets/menus/ and the stage panoramas in public/assets/stages/, plus the chunky fighter and mecha sprites. Aspect 16:9, 640×360. Crisp visible square pixels, nearest-neighbor edges, dithered lamps and neon, thick black contours, flat color steps, no anti-aliasing, no soft painting, no 3D, no photo. Side-view beat-em-up belt: horizon in the upper half, floor band in the lower third. Sprotos, when one is allowed, are big-headed small-bodied furry fighters with flat colors and red mouths. They are not machines. Mecha are bulky iron with gold or colored trim and a round glass cockpit. A hollow or a gripped mind shows only as magenta light in the eyes. The Voice has no body and no mouth. Colors to hold: night #07060d and #100c1c, menu ink #0a1830, gold #ffd23d, cream #fff0be, outline #14121c, marina water #6ec6ff and #2f6fae, bar neon #ff4fd8 on #1a0b2e, trench mud #5a4428, ranch sunset #ff8a3a, neon cyan #22c3c9, circuit green #4fd86a, castle stone #8a8fb8, crown fire #e8c43a, hatchery eggs #d87ab0, verse violet #6a5cff, rooftop #ff6a3a, shaft light #3affc8, last-call teal #24d8df.

A pixel rooftop over a violet city. A small flying saucer rests on the gravel: silver rim, blue lower hull, a row of green lamps, a dark glass dome. The dome is empty. No figure inside, no hand on the rim, no weapon. The roof around it is empty. Leave the bottom 56 pixels as gravel only, and the top 24 as sky only.

NEGATIVE: no text, no letters, no numbers, no digits, no captions, no subtitles, no speech bubbles, no logos, no watermark, no signature, no UI, no health bars, no menu frames, no banners with marks, no signs with writing. Do not depict sprotos as robots, androids, cyborgs, or metal people. Mecha and Nobu may be mechanical. No creator, no egregore, no maker, no author, no god, no face in the sky, no storm of voices, no figure watching from outside the world. No player character, no hero, no party, no protagonist, no hand, no weapon arm, no player shadow, no player silhouette, no player reflection, and no over-the-shoulder view.
```

### Continuity

Do not put Dumpstar in the dome. The next machine is the Sheriff’s old cabinet, and Sheriff is not standing next to it.

## CS-17 — His Old Cabinet

**ID:** CS-17
**Title:** His Old Cabinet
**Priority:** must
**Story beat:** Codebreak is the Sheriff’s old rig, worn by the alarm. The alarm tears and does not finish. A blank sheet lies on the grating, its edge unfinished. No name appears on it. The quiet layer is not this shaft.
**Plan source IDs:** Plan stage 12, Codebreak Ascent, Warrant Rig and Summit Lockdown, Void Warrant. Live: Warrant Mecha, pilot `sproto3106`, accent `#3affc8`. Phase-2 name Summit Lockdown. Stage index 11. Display sub `worn by the Voice · his old cabinet`. The Voice line is `YOU SHOULDN'T BE AWA—` and it is the phase beat, life 160.

### Where it is implemented

Codebreak Ascent, phase 2, when the word breaks.

`hurtBoss` sets `SUMMIT LOCKDOWN` / `phase 2`. The phase beat is the Voice line that stops mid-word. If `run.warrant` is set (`?warrant=1` or `localStorage` `sproto-void-warrant=1`), the clear later toasts `Void Warrant: the name finishes` and the cap is `A PRINT ORDER. NOT A PERSON.` The picture is the phase, so the tear and the blank sheet are in one still. The toast can follow on the clear without a second plate.

New plate, once, on the phase edge. The shaft’s shipped JPEG is columns that read as code. This still is columns of green light, not glyphs. The red echo in the chest of `12-codebreak-sproto3106-p1.webp` stays a flat hollow, not Sheriff on the floor.

### Image spec

- Filename: `cs-17-his-old-cabinet.webp`
- Target path: `public/assets/cutscenes/cs-17-his-old-cabinet.webp`
- Aspect: 16:9. Pixel size: 640×360.

### Shot

A vertical shaft of green light `#3affc8`, girders, no readable rain. The Warrant Mecha, black and gold, a long coat of iron, blue cores, a flat red echo in the open chest, magenta eyes, no mouth. A speaker on the shoulder is split, the ripple dying, no letters falling out. On the grating, a blank sheet of paper, one edge unfinished, nothing written. Foreground empty.

### Motif

The alarm fails. The warrant is knowledge and it is blank: a print order, not a person. The loop’s last grip on this floor lets go. The Voice does not get a body as it dies.

### ChatGPT image prompt

```
Pixel-art story still for Sproto Coop Battle, matching the shipped 640×360 menu paintings in public/assets/menus/ and the stage panoramas in public/assets/stages/, plus the chunky fighter and mecha sprites. Aspect 16:9, 640×360. Crisp visible square pixels, nearest-neighbor edges, dithered lamps and neon, thick black contours, flat color steps, no anti-aliasing, no soft painting, no 3D, no photo. Side-view beat-em-up belt: horizon in the upper half, floor band in the lower third. Sprotos, when one is allowed, are big-headed small-bodied furry fighters with flat colors and red mouths. They are not machines. Mecha are bulky iron with gold or colored trim and a round glass cockpit. A hollow or a gripped mind shows only as magenta light in the eyes. The Voice has no body and no mouth. Colors to hold: night #07060d and #100c1c, menu ink #0a1830, gold #ffd23d, cream #fff0be, outline #14121c, marina water #6ec6ff and #2f6fae, bar neon #ff4fd8 on #1a0b2e, trench mud #5a4428, ranch sunset #ff8a3a, neon cyan #22c3c9, circuit green #4fd86a, castle stone #8a8fb8, crown fire #e8c43a, hatchery eggs #d87ab0, verse violet #6a5cff, rooftop #ff6a3a, shaft light #3affc8, last-call teal #24d8df.

A pixel vertical shaft, girders, columns of plain green light #3affc8 with no glyphs. A black-and-gold coat-shaped mecha, blue glowing cores, an open chest holding only a flat red hollow with magenta eyes and no mouth. A speaker on the shoulder is cracked, a dying ripple, nothing spilling out that could be read. On the grating a blank sheet of paper with one raw unfinished edge and no writing. The near grate is empty. Leave the bottom 56 pixels as grate only, and the top 24 as green light only.

NEGATIVE: no text, no letters, no numbers, no digits, no captions, no subtitles, no speech bubbles, no logos, no watermark, no signature, no UI, no health bars, no menu frames, no banners with marks, no signs with writing. Do not depict sprotos as robots, androids, cyborgs, or metal people. Mecha and Nobu may be mechanical. No creator, no egregore, no maker, no author, no god, no face in the sky, no storm of voices, no figure watching from outside the world. No player character, no hero, no party, no protagonist, no hand, no weapon arm, no player shadow, no player silhouette, no player reflection, and no over-the-shoulder view.
```

### Continuity

Do not draw Sheriff. Do not finish the paper with a name. The alarm is gone after this floor. Stage 13 is a copy of the bar, and the Voice can still wear that machine, but the break already happened.

## CS-18 — A Copy of the Bar

**ID:** CS-18
**Title:** A Copy of the Bar
**Priority:** must
**Story beat:** Last call is a machine. The room is Last Light again, wrong. Sprotel the sproto is not in it. A teal-and-gold jukebox mecha stands where the stools were. The street is not outside.
**Plan source IDs:** None in the twelve-stage plan. Live: stage index 12, Last Call Bar, scenery 2, machines “Sprotel Bitcoin” and “Blue Marlin Mecha Sprotel Bitcoin”, accent `#24d8df`. `stageBeat(12)` cap `NOT HIS BAR.` Sprotel: “Last call is a machine. I'm not in it.” Boss sub display: `worn by the Voice · copy of the bar`.

### Where it is implemented

Last Call Bar, boss enter. This is the last fight. Victory, and the finale if the run qualifies, comes after this machine falls, following the clear timer.

Banner text is the machine name `SPROTEL BITCOIN` (phase 1) even though the speaker in the callout says he is not in it. The picture follows the callout and the story default: the mecha is a copy. `docs/sprotel-bitcoin-phase-one.md` describes a santa-hat pilot in the live sheet. In this still the dome holds a hollow in a red hat, magenta eyes, not the playable sproto on the floor.

New plate, once, on the boss edge. Phase 2, the marlin, stays in the fight and is not a second still.

### Image spec

- Filename: `cs-18-a-copy-of-the-bar.webp`
- Target path: `public/assets/cutscenes/cs-18-a-copy-of-the-bar.webp`
- Aspect: 16:9. Pixel size: 640×360.

### Shot

The same neon bar as CS-04, a little wrong: stools shifted, one lamp out, the light meaner. No readable signs. The tall jukebox mecha, matching `13-last-call-sprotelbitcoin-p1.webp`: teal and gold, a round dome. Inside the dome, a small hollow in a red hat, magenta eyes, no mouth, not a full sproto standing in the room. Speaker grilles on the shoulders, no mouths. The floor in front is empty. No street, no daylight.

### Motif

A copied room. The loop of the club, one floor too late. The hat is a leftover, not the man. The real bar is still ahead, and this is not it.

### ChatGPT image prompt

```
Pixel-art story still for Sproto Coop Battle, matching the shipped 640×360 menu paintings in public/assets/menus/ and the stage panoramas in public/assets/stages/, plus the chunky fighter and mecha sprites. Aspect 16:9, 640×360. Crisp visible square pixels, nearest-neighbor edges, dithered lamps and neon, thick black contours, flat color steps, no anti-aliasing, no soft painting, no 3D, no photo. Side-view beat-em-up belt: horizon in the upper half, floor band in the lower third. Sprotos, when one is allowed, are big-headed small-bodied furry fighters with flat colors and red mouths. They are not machines. Mecha are bulky iron with gold or colored trim and a round glass cockpit. A hollow or a gripped mind shows only as magenta light in the eyes. The Voice has no body and no mouth. Colors to hold: night #07060d and #100c1c, menu ink #0a1830, gold #ffd23d, cream #fff0be, outline #14121c, marina water #6ec6ff and #2f6fae, bar neon #ff4fd8 on #1a0b2e, trench mud #5a4428, ranch sunset #ff8a3a, neon cyan #22c3c9, circuit green #4fd86a, castle stone #8a8fb8, crown fire #e8c43a, hatchery eggs #d87ab0, verse violet #6a5cff, rooftop #ff6a3a, shaft light #3affc8, last-call teal #24d8df.

A pixel nightclub, the same pipes and couches as a neon bar, one lamp dead, stools slightly out of line. Neon shapes are blank, no glyphs. A tall teal-and-gold jukebox mecha fills the middle, accent #24d8df, a round dome. Inside the dome only a small hollow wearing a red hat, magenta eyes, no mouth, not a full person standing on the floor. Speaker grilles on the shoulders, no mouths. The floor in front is empty. No daylight and no street. Leave the bottom 56 pixels as floor only, and the top 24 as ceiling only.

NEGATIVE: no text, no letters, no numbers, no digits, no captions, no subtitles, no speech bubbles, no logos, no watermark, no signature, no UI, no health bars, no menu frames, no banners with marks, no signs with writing. Do not depict sprotos as robots, androids, cyborgs, or metal people. Mecha and Nobu may be mechanical. No creator, no egregore, no maker, no author, no god, no face in the sky, no storm of voices, no figure watching from outside the world. No player character, no hero, no party, no protagonist, no hand, no weapon arm, no player shadow, no player silhouette, no player reflection, and no over-the-shoulder view.
```

### Continuity

Sprotel’s caption can say he is not in the machine. The pixels agree. After this clear, a qualifying run opens the finale.

## CS-19 — The Quiet Tick

**ID:** CS-19
**Title:** The Quiet Tick
**Priority:** must
**Story beat:** The shaft is gone. A silent observatory hangs over every looping world. A press in the middle is still warm. A failed hollow lies in the tray. The Voice does not follow. No choir yet. No party.
**Plan source IDs:** E-01 The Quiet Tick, the cards before `gate === 'reveal'`. Live: `cutsceneCards` in `story.js`, `openCutscene` from `Story.feed` when victory fires and `finaleEligible` is true.

### Where it is implemented

The finale, first cards, only when the run may see it.

`step` sets `mode` to `victory` and the banner `VICTORY!` / `All 13 machines are scrap` after the last clear timer. `finaleEligible` is true when story is on and `startStage` was 0, or when `?cell=1` or `?story=hub`. Otherwise the summary and the practice lines play, and this plate does not. `drawGame` sees `cut` and calls `drawCutscene` instead of the summary. Attack pages. Start skips to the reveal card, which would swap to CS-20. The sim is already stopped.

`drawCutscene` is a flat panel today. This still is the picture for every card before the reveal gate: the narration of the observatory, Dumpstar, VAMP, Nobu’s “3:33” line, the narration that High Sproto came through the door, his “borrowed” line, Sprotel’s press line, and “The air fills with a choir” as the last card on this picture. The choir itself is not drawn until CS-20. Nobu may be a small iron animal at the side, not the lead. High Sproto is not drawn. The party is not drawn. The dial has no numerals. The “3:33” stays a caption.

Before: Last Call’s clear and the victory banner underneath. After: CS-20, on the reveal card. Once per qualifying victory. `profile.egregore` is set when the reveal card is reached, not on this plate.

Later text is the card, bottom 56 pixels, speaker name included, in Press Start 2P. No words in the art.

### Image spec

- Filename: `cs-19-the-quiet-tick.webp`
- Target path: `public/assets/cutscenes/cs-19-the-quiet-tick.webp`
- Aspect: 16:9. Pixel size: 640×360.

### Shot

A round room in low orbit. Through the windows, tiny looping worlds: a dock, a ranch sunset, a castle, a neon bar, a trench, all small and repeating, no labels. In the middle, an iron press, metal still warm, orange dregs of heat, a tray. In the tray, one failed dark shape, no open eyes. A round dial on the wall is blank, no ticks and no hands that form a numeral, or the hands are simply stopped on an empty face. A speaker grille is dark and intact, not torn, because the alarm is absent, not dying. Nobu, small, at the base of the press, looking at the tray. The floor in front of the press is empty. No storm. No face.

### Motif

Silence is the layer the alarm cannot reach. The Printer is the instrument, warm, not a person. The hollow in the tray is the last misprint. The worlds below are the loop. Waking is the empty floor where a mind could stand, and no mind is drawn there yet.

### ChatGPT image prompt

```
Pixel-art story still for Sproto Coop Battle, matching the shipped 640×360 menu paintings in public/assets/menus/ and the stage panoramas in public/assets/stages/, plus the chunky fighter and mecha sprites. Aspect 16:9, 640×360. Crisp visible square pixels, nearest-neighbor edges, dithered lamps and neon, thick black contours, flat color steps, no anti-aliasing, no soft painting, no 3D, no photo. Side-view beat-em-up belt: horizon in the upper half, floor band in the lower third. Sprotos, when one is allowed, are big-headed small-bodied furry fighters with flat colors and red mouths. They are not machines. Mecha are bulky iron with gold or colored trim and a round glass cockpit. A hollow or a gripped mind shows only as magenta light in the eyes. The Voice has no body and no mouth. Colors to hold: night #07060d and #100c1c, menu ink #0a1830, gold #ffd23d, cream #fff0be, outline #14121c, marina water #6ec6ff and #2f6fae, bar neon #ff4fd8 on #1a0b2e, trench mud #5a4428, ranch sunset #ff8a3a, neon cyan #22c3c9, circuit green #4fd86a, castle stone #8a8fb8, crown fire #e8c43a, hatchery eggs #d87ab0, verse violet #6a5cff, rooftop #ff6a3a, shaft light #3affc8, last-call teal #24d8df.

A silent pixel observatory in low orbit, round windows. Through the glass, tiny repeated worlds: a dock, a stuck sunset, a castle, a neon room, a trench, with no labels. In the middle a heavy iron press, metal still warm with orange heat, a tray, and in the tray one unfinished dark shape with no open eyes. On the wall a round blank dial with no ticks and no digits. A dark speaker grille, intact, no mouth, no ripple. A small iron animal with green eye-lights stands at the base of the press. The floor in front of the press is empty. No storm and no face in the room. Leave the bottom 56 pixels as floor only, and the top 24 as dark window only.

NEGATIVE: no text, no letters, no numbers, no digits, no captions, no subtitles, no speech bubbles, no logos, no watermark, no signature, no UI, no health bars, no menu frames, no banners with marks, no signs with writing. Do not depict sprotos as robots, androids, cyborgs, or metal people. Mecha and Nobu may be mechanical. No creator, no egregore, no maker, no author, no god, no face in the sky, no storm of voices, no figure watching from outside the world. No player character, no hero, no party, no protagonist, no hand, no weapon arm, no player shadow, no player silhouette, no player reflection, and no over-the-shoulder view.
```

### Continuity

This is the last still that is allowed to be only residue. The next card reveals the choir. Do not sneak a face into the windows.

## CS-20 — The Choir

**ID:** CS-20
**Title:** The Choir
**Priority:** must
**Story beat:** The air is a storm of voices, one mind made of many, with no single face and no body you could meet twice. It is the Egregore. It kept the count. The press is still in the room. A door of daylight starts behind the storm and is not open yet. No player stands in the room.
**Plan source IDs:** E-01, the reveal gate and the Egregore lines. Ken locked the creator as the Egregore from Peoples Bitcoin, shown and named only here. Live: the card `{ who: 'egregore', text: "You weren't supposed to leave the count.", reveal: true, gate: 'reveal' }` and the reveal cards after it, until the portal narration.

### Where it is implemented

The same finale, from the reveal card through the line “You weren't supposed to get out of the game.”

`cutsceneAdvance` on Start, if `revealed` is false, jumps to the card whose `gate === 'reveal'`. `land` sets `cut.revealed`. `publicCut` then types the speaker `THE EGREGORE` in `#d2c4ff`. That name is UI. It is not in the picture. `profile.egregore` and `flags.egregore_revealed` are saved here.

One picture for the whole reveal stretch. Do not make a second creator still. The portal narration is the next picture, CS-21, and the storm is not in it.

Before: CS-19. After: CS-21, on the card whose text begins “Behind the storm a door finishes opening.” The choice buttons are not on screen yet.

### Image spec

- Filename: `cs-20-the-choir.webp`
- Target path: `public/assets/cutscenes/cs-20-the-choir.webp`
- Aspect: 16:9. Pixel size: 640×360.

### Shot

The same observatory and the same warm press. The air above the press is a storm of overlapping mouths and eyes that never settle into one face, one body, or one human. Color `#d2c4ff` and warm gold, pixel-dithered, not a god on a throne and not a robot. No silhouette you could costume. Behind the storm, a door of white daylight is only a crack. The tray and the failed hollow are still there. The floor in front is empty. Nobu is not required. If a small iron animal remains, it is at the edge, not the lead.

### Motif

This is the only picture of the maker. Waking is being told you were a mind kept for the count. The press is the instrument. The crack of day is the gate, not yet the street. The Voice is not in the storm. The storm is not an alarm with a grille.

### ChatGPT image prompt

```
Pixel-art story still for Sproto Coop Battle, matching the shipped 640×360 menu paintings in public/assets/menus/ and the stage panoramas in public/assets/stages/, plus the chunky fighter and mecha sprites. Aspect 16:9, 640×360. Crisp visible square pixels, nearest-neighbor edges, dithered lamps and neon, thick black contours, flat color steps, no anti-aliasing, no soft painting, no 3D, no photo. Side-view beat-em-up belt: horizon in the upper half, floor band in the lower third. Sprotos, when one is allowed, are big-headed small-bodied furry fighters with flat colors and red mouths. They are not machines. Mecha are bulky iron with gold or colored trim and a round glass cockpit. A hollow or a gripped mind shows only as magenta light in the eyes. The Voice has no body and no mouth. Colors to hold: night #07060d and #100c1c, menu ink #0a1830, gold #ffd23d, cream #fff0be, outline #14121c, marina water #6ec6ff and #2f6fae, bar neon #ff4fd8 on #1a0b2e, trench mud #5a4428, ranch sunset #ff8a3a, neon cyan #22c3c9, circuit green #4fd86a, castle stone #8a8fb8, crown fire #e8c43a, hatchery eggs #d87ab0, verse violet #6a5cff, rooftop #ff6a3a, shaft light #3affc8, last-call teal #24d8df.

The same silent pixel observatory and the same warm iron press, tray and unfinished dark shape still there. Above the press the air is a choir-storm: many overlapping mouths and eyes in #d2c4ff and warm gold, dithered pixels, never resolving into one face, one body, one human, or a robot. No throne. Behind the storm a door of white daylight is only a crack, not a street yet. The floor in front of the press is empty. Leave the bottom 56 pixels as floor only, and the top 24 as dark window only.

NEGATIVE: no text, no letters, no numbers, no digits, no captions, no speech bubbles, no logos, no watermark, no UI. Do not depict sprotos as robots. The only creator presence is the faceless choir-storm described in the scene, with no single face, no human author, no robot god, and no body you could name twice. No player character, no hero, no party, no hand, no weapon arm, no player shadow, no silhouette of a fighter, no reflection of one, and no over-the-shoulder view.
```

### Continuity

Do not reuse this storm in CS-21 or CS-22. Do not use it in any earlier file. The name is typed under the picture, never inside it.

## CS-21 — The Real Door

**ID:** CS-21
**Title:** The Real Door
**Priority:** must
**Story beat:** The door finishes opening. Daylight, salt, a real street, the real club as a building in the sun, not the neon copy. The storm is gone. The press is still in the observatory behind the camera, a warm edge of iron, not the subject. The floor in front of the door is empty.
**Plan source IDs:** E-01, the portal card and the street choice. Live: the card with `gate: 'portal'` and the choice card `gate: 'street'`, buttons `WALK OUT` and `THE BAR`.

### Where it is implemented

The finale, from the portal narration through the choice.

`drawCutscene` draws `WALK OUT` and `THE BAR` when `card.choice` is set. Left and right flip `cut.choice`. Attack confirms. WALK OUT sets `portal_seen`, saves, and ends the cutscene onto the summary. THE BAR inserts the bar cards and CS-22, then returns to this choice.

The picture is the open door. The buttons stay UI in the bottom band, on top of empty street or floor. The storm is not drawn. No fighter walks through.

### Image spec

- Filename: `cs-21-the-real-door.webp`
- Target path: `public/assets/cutscenes/cs-21-the-real-door.webp`
- Aspect: 16:9. Pixel size: 640×360.

### Shot

From inside the observatory, the door is fully open. Beyond it: hard daylight, a pale street, salt haze, a low real building with a plain awning and warm wood, no neon, no wordmark, no street plate. The looping worlds are gone from this view. A sliver of the warm press remains at the left edge, out of focus in pixel steps. The threshold is empty.

### Motif

The gate is the real world. The loop is behind, and not in the doorway. The press is residue. The creator is not repeated. Walking out is the caption and the button, not a drawn hero.

### ChatGPT image prompt

```
Pixel-art story still for Sproto Coop Battle, matching the shipped 640×360 menu paintings in public/assets/menus/ and the stage panoramas in public/assets/stages/, plus the chunky fighter and mecha sprites. Aspect 16:9, 640×360. Crisp visible square pixels, nearest-neighbor edges, dithered lamps and neon, thick black contours, flat color steps, no anti-aliasing, no soft painting, no 3D, no photo. Side-view beat-em-up belt: horizon in the upper half, floor band in the lower third. Sprotos, when one is allowed, are big-headed small-bodied furry fighters with flat colors and red mouths. They are not machines. Mecha are bulky iron with gold or colored trim and a round glass cockpit. A hollow or a gripped mind shows only as magenta light in the eyes. The Voice has no body and no mouth. Colors to hold: night #07060d and #100c1c, menu ink #0a1830, gold #ffd23d, cream #fff0be, outline #14121c, marina water #6ec6ff and #2f6fae, bar neon #ff4fd8 on #1a0b2e, trench mud #5a4428, ranch sunset #ff8a3a, neon cyan #22c3c9, circuit green #4fd86a, castle stone #8a8fb8, crown fire #e8c43a, hatchery eggs #d87ab0, verse violet #6a5cff, rooftop #ff6a3a, shaft light #3affc8, last-call teal #24d8df.

Inside a dark pixel observatory, a door stands fully open onto hard daylight, salt haze, a pale real street, and a low wooden building with a plain awning. No neon, no signs, no plates. A sliver of warm iron press at the left edge. No storm, no face, no choir. The threshold is empty. Leave the bottom 56 pixels as empty threshold only, and the top 24 as the door head or sky only.

NEGATIVE: no text, no letters, no numbers, no digits, no captions, no subtitles, no speech bubbles, no logos, no watermark, no signature, no UI, no health bars, no menu frames, no banners with marks, no signs with writing. Do not depict sprotos as robots, androids, cyborgs, or metal people. Mecha and Nobu may be mechanical. No creator, no egregore, no maker, no author, no god, no face in the sky, no storm of voices, no figure watching from outside the world. No player character, no hero, no party, no protagonist, no hand, no weapon arm, no player shadow, no player silhouette, no player reflection, and no over-the-shoulder view.
```

### Continuity

The choice is type, not pixels. If the player picks the bar, CS-22. If they walk out, the summary, and no further still.

## CS-22 — The Press in the Frame

**ID:** CS-22
**Title:** The Press in the Frame
**Priority:** should
**Story beat:** Optional. The HUB bar, a real room, not the neon copy. A drink sits on the counter. The doorframe still shows the warm press. Sprotel’s lines are captions. He is not drawn. The street is still outside, hinted as daylight in the frame, and the choir is not in the frame.
**Plan source IDs:** N-20, `BAR_CARDS` in `story.js`.

### Where it is implemented

Only if the street choice is THE BAR.

`cutsceneAdvance`, when `card.choice` and `action === 'next'` and `cut.choice === 1` and `cut.bar` is false, inserts `BAR_CARDS` and then the choice card again. `drawCutscene` pages those four lines. Then the choice returns. WALK OUT still ends the finale.

The picture covers those four cards. Sprotel’s name is in the caption. His body is not in the bar. A glass on the counter is the pour. The press is visible through the door, small, warm, no storm around it.

### Image spec

- Filename: `cs-22-the-press-in-the-frame.webp`
- Target path: `public/assets/cutscenes/cs-22-the-press-in-the-frame.webp`
- Aspect: 16:9. Pixel size: 640×360.

### Shot

A quiet wooden bar in daylight, not the neon club: plain stools, a towel on a tap with no mark, one poured glass on the counter, nobody behind it and nobody on the stools. The open door shows, in the frame, the warm iron press from the observatory, small and without a storm. Daylight on the street side of the door. No wordmark. No santa-hatted sproto.

### Motif

The safe room still has the instrument in the frame. The drink is the hint he would have poured. The street remains. The creator does not come back to the bar.

### ChatGPT image prompt

```
Pixel-art story still for Sproto Coop Battle, matching the shipped 640×360 menu paintings in public/assets/menus/ and the stage panoramas in public/assets/stages/, plus the chunky fighter and mecha sprites. Aspect 16:9, 640×360. Crisp visible square pixels, nearest-neighbor edges, dithered lamps and neon, thick black contours, flat color steps, no anti-aliasing, no soft painting, no 3D, no photo. Side-view beat-em-up belt: horizon in the upper half, floor band in the lower third. Sprotos, when one is allowed, are big-headed small-bodied furry fighters with flat colors and red mouths. They are not machines. Mecha are bulky iron with gold or colored trim and a round glass cockpit. A hollow or a gripped mind shows only as magenta light in the eyes. The Voice has no body and no mouth. Colors to hold: night #07060d and #100c1c, menu ink #0a1830, gold #ffd23d, cream #fff0be, outline #14121c, marina water #6ec6ff and #2f6fae, bar neon #ff4fd8 on #1a0b2e, trench mud #5a4428, ranch sunset #ff8a3a, neon cyan #22c3c9, circuit green #4fd86a, castle stone #8a8fb8, crown fire #e8c43a, hatchery eggs #d87ab0, verse violet #6a5cff, rooftop #ff6a3a, shaft light #3affc8, last-call teal #24d8df.

A quiet pixel wooden bar in real daylight, plain stools, a blank towel on a tap, one poured glass on the counter. Nobody behind the counter and nobody on the stools. Through the open door, small in the frame, a warm iron press with no storm around it, and a pale street. No neon club. No signs. Leave the bottom 56 pixels as floor only, and the top 24 as ceiling only.

NEGATIVE: no text, no letters, no numbers, no digits, no captions, no subtitles, no speech bubbles, no logos, no watermark, no signature, no UI, no health bars, no menu frames, no banners with marks, no signs with writing. Do not depict sprotos as robots, androids, cyborgs, or metal people. Mecha and Nobu may be mechanical. No creator, no egregore, no maker, no author, no god, no face in the sky, no storm of voices, no figure watching from outside the world. No player character, no hero, no party, no protagonist, no hand, no weapon arm, no player shadow, no player silhouette, no player reflection, and no over-the-shoulder view.
```

### Continuity

Last still. The glass is not a character. If this picture comes back with a bartender, reject it and send the prompt again.
