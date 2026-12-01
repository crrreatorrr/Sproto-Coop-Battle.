# Sproto Coop Battle style guide

Measured from this repo on 1 Dec 2026. Every ChatGPT prompt in `cutscenes/` pastes the style anchor from the bottom of this file, unchanged, so a new chat still matches the game.

The look to match is the **shipped pixel art**, not a new style. Title and menus are 640×360 paintings (`public/assets/menus/`). Fights use wide stage panoramas (`public/assets/stages/`, 602×226 backs over a scrolling floor) and chunky sprites: 128px fighter cells, ~220px boss cells, nearest-neighbor, `imageSmoothingEnabled = false`. There are no story stills in the game today. These briefs are the first ones, and they have to sit on that same belt.

## Frame

| Fact | Value | Source |
| --- | --- | --- |
| Fight canvas | 640 × 360, 16:9 | `public/index.html` canvas `#game`; `public/js/sim.js` `W = 640`, `H = 360` |
| Floor line | y = 218. Belt depth 120, drawn from y 218 downward | `sim.js` `FLOOR_TOP = 218`, `DEPTH = 120`; `render.js` `drawBackground` paints the floor from `FLOOR_TOP - 6` |
| Stage source | 602 × 226 JPEG backs, WebP floors, mirrored so they loop | `public/assets/stages/01-back.jpg` through `12-back.jpg`; `render.js` `mirrorTile` |
| Menu paintings | 640 × 360 WebP. Signs on the paintings are empty; the words are drawn on top in code | `public/js/pier.js` (`plate`, comment at the top of the file); `public/assets/menus/pier.webp` |
| Fighter cell | 128 × 128 for the original six, drawn at scale 0.92 (about 118px tall). Ten later roster sprotos use 64px cells | `render.js` `FS = 0.92`; `manifest.js` `foot` near `[56–66, 105]` on the 128px sheets; `cell: 64` on the extra ten |
| Boss cell | About 220px on the original twelve, scale 0.95. Last Call Bar uses 176px cells | `README.md` art sources; `sim.js` `BOSS_SCALE = 0.95`; `docs/sprotel-bitcoin-phase-one.md` |
| Camera | Side view. Horizon in the upper half. Floor band in the lower third. A sproto is roughly a third of the 360 height. A mecha is larger and owns the right side of a wide shot | `render-fx.js` `drawWorld` |
| Type in the UI (never inside the picture) | Press Start 2P | `index.html` preload `fonts/press-start-2p-latin-400.woff2`; `render.js` `FONT` |
| Where later text sits | Under or over the picture, never inside it. The briefing is a full-screen page (`drawBrief`). The finale is a panel from y 28 to near the bottom (`drawCutscene`). In-fight lines are a box from y 96 (`drawCallout`) | `public/js/main.js` |

Generate masters at **640×360**. If a generator returns a larger 16:9 raster, the pixels must still be chunky enough to nearest-neighbor down to 640×360 without becoming a painting. Drop PNG masters in `art/cutscenes/`. The brief’s target path is the WebP a later change would load from `public/assets/cutscenes/`. This PR does not add those WebPs and does not point the game at them. A file under `public/assets/` that nothing loads fails `tests/asset-manifest.test.js`.

**Safe area.** Faces, hands, cockpit glass, and the one important prop stay out of the bottom 56 pixels (about y 304–360) and out of the top 24 pixels. Those bands are sky, ceiling, or floor only. Later lines will be drawn there in Press Start 2P. Do not paint a title, a name, a numeral, or a letter anywhere in the picture.

## Palette pulled from code

UI and night:

| Hex | Role | Where |
| --- | --- | --- |
| `#07060d` | Page background | `index.html` `body` |
| `#000000` | Canvas clear, join field | `main.js` frame clear; `index.html` canvas |
| `#14112a` | Join and crash panels | `index.html` `#join form`, `#crash .panel` |
| `#100c1c` | Briefing page fill | `main.js` `drawBrief` |
| `#0a1830` | Menu ink | `pier.js` `ink` |
| `#ffd23d` | Gold rule, banner title, confirm buttons | `drawBrief`, `drawBanner`, `index.html` |
| `#fff0be` | Menu cream | `pier.js` `cream` |
| `#ffbf39` | Menu brass | `pier.js` `brass` |
| `#c8c6e0` | Dim UI note | briefing page count; crash note |
| `#ff8a8a` | Error and Voice-adjacent red | crash pre; `story.js` Voice color `#ff8a8a` |
| `#7aff8a` | Join prompt, Nobu’s line color | `main.js` join floater; `story.js` Nobu |
| `#e8e6f8` | High Sproto’s line color | `story.js` |
| `#d2c4ff` | Egregore’s line color. Use it only in CS-20 | `story.js`; orbit flash in `drawStoryFxNow` |
| `#ff4d4d` `#3da5ff` `#4dff7a` `#ffd23d` | Seat colors P1–P4. Accent lights, not body paint | `sim.js` `SLOT_COLORS` |
| `#14121c` | Sprite outline ink | `render.js` weapon `ol` |
| `#221b37` / `#352b36` | Fallback sky / floor when a panorama is missing | `render.js` `drawBackground` |
| `#0a0814` | Text drop shadow | `render.js` `text` |

Roster accent (health and name color, not a license to repaint the fur). From `manifest.js` and `story.js` `CAST`:

| Sproto | Hex |
| --- | --- |
| Sproto Sheriff | `#ff655e` |
| VAMP | `#5b83f4` |
| Red Kev | `#ff5a5a` |
| Sprotel Bitcoin | `#d9ccaa` |
| Golden Sproto | `#ffda55` |
| Dumpstar | `#77a9ff` |

Stage fallback paints in `render-fx.js` `THEMES` are the local color when you cannot open the JPEG. The shipped JPEG is the authority for the room. Use both: the JPEG for the place, the hex for the light.

| Stage | Sky | Far / mid | Floor | Boss accent (`manifest.js`) |
| --- | --- | --- | --- | --- |
| 1 Tidebreak Marina | `#6ec6ff` → `#d8f2ff` | waves `#2f6fae`, cranes `#24476e` | planks `#8a5a32` / `#6e4426` | `#3a7bd5` |
| 2 Last Light Bar (also stage 13) | `#1a0b2e` → `#4a1a5e` | buildings `#2a1640`, neon `#ff4fd8` | checker `#2a2238` / `#3a2f4e` | `#b04fd8` (stage 13 machine `#24d8df`) |
| 3 Mudline Trenches | `#5a4a32` → `#9a845a` | hills `#4a3a26`, trench `#3a2c1c` | mud `#5a4428` / `#4a3820` | `#7a6a3a` |
| 4 Sproto Ranch | `#ff8a3a` → `#ffd27a` | hills `#b05a2a`, fence `#5a2e1a` | dirt `#a8743a` / `#8a6230` | `#e07a26` |
| 5 Neon Tomorrow | `#0a0a2a` → `#2a1a5a` | buildings `#1a1a40`, neon `#22e3e9` | road `#2a2a34` / `#34343e` | `#22c3c9` |
| 6 Circuit Gate | `#03140a` → `#0a3a1e` | circuit `#1a6a3a`, pillars `#0e2a18` | grid `#2a3a32` / `#34463c` | `#4fd86a` |
| 7 Moonkeep Castle | `#0a0e2a` → `#3a3a6a` | moon `#e8e8d0`, castle `#1e2036` | bricks `#4a4a5a` / `#3c3c4a` | `#8a8fb8` |
| 8 Crown Relay Chamber | `#3a1a08` → `#7a4a10` | pillars `#a8842a`, banners `#a8202a` | carpet `#7a1a20` / `#d8b04a` | `#e8c43a` |
| 9 The Hatchery | `#3a0e2a` → `#8a2a5a` | eggs `#d87ab0`, pipes `#4a1a3a` | tiles `#c8b8c8` / `#a898a8` | `#d85a8a` |
| 10 Verse Gate | `#02020a` → `#10103a` | stars `#ffffff`, planets `#6a5cff` | rock `#4a4252` / `#3a3442` | `#6a5cff` |
| 11 Rooftop Breakaway | `#2a1a4a` → `#ff7a5a` | buildings `#3a2a5a`, vents `#2a2236` | gravel `#5a5a62` / `#4c4c54` | `#ff6a3a` |
| 12 Codebreak Ascent | `#020c0a` → `#0a2a24` | shaft `#1a4a40`, circuit `#3affc8` | grid `#2a3432` / `#3a4644` | `#3affc8` |

Shadow wash, applied in `render.js` when a fighter is drawn as a Shadow: `saturate(0.35) brightness(0.55)` plus `rgba(110, 30, 140, 0.35)`. That purple, kept to the eyes and pushed a step brighter than the wash, means a mind is gripped or a hollow is echoing. It is not a light on the whole body. There is no separate eye hex in the code.

Weapon pixels that may appear on the one party still (procedural, `render.js` `makeWeapon`): katana blade `#eef4ff` / `#9fb2c8`, wrap `#7a2a2a`, guard `#d8b04a`, outline `#14121c`. Bo staff wood `#a86a32` / `#d89a52`. Hammer head `#8a92a8`. Spear head `#dfe6f2`. Starter caster and bow tints in `sim.js`: apprentice wand `#b38dff`, mending rod `#9cf2ae`, shortbow `#f7c171`.

## Line, light, mood

- Outlines on sprotos and mecha are black and a few pixels thick. Backgrounds use darker pixel clusters, not a second ink line around every brick.
- Shading is two or three steps per material. Dither does the lamps, the water, and the neon bloom.
- Light is local: a pier lamp, a neon tube, a warm press, an egg, a cockpit glass. No soft studio key.
- The world is a place that is also a loop. Water repeats the same wave. A sunset does not move. A reel points inward. Show the repetition. Do not label it.
- Shipped panoramas and a few boss plates contain glyphs (a bar readout, trench stamps, castle banners, a hatchery plate, green columns that read as code). **Do not copy those glyphs into a new still.** Neon is a shape. A banner is plain cloth. A plate is blank. A shaft is columns of green light, not characters.
- Glitch, when a prompt asks for it, is a one-pixel shift in the masonry or a repeated ripple. It is not a HUD scanline and it contains no glyphs.

## What a sproto is, in the picture

Sprotos are consciousnesses trapped in a digital world. Draw them as the furry, big-headed fighters already in `public/assets/fighters/portraits.png` and the atlases under `public/assets/fighters/`. Big head, small body, flat color, red mouth, thick contour. No metal joints, no visors, no antennae, no panel lines, no robot teeth, no powered armor as their body.

These are machines, and they look mechanical when a prompt names them:

- **Mecha bosses** are iron. The shipped sheets put a small cartoon face behind round glass or in an open chest. In new stills that face is a hollow leftover: flat, mouthless, eyes magenta or empty. It is not a waking sproto and not a player. Operators are gone. The Voice wears the machine and has no body of its own.
- **Nobu** is a talking mechanical pet. This repo has no Nobu sprite. Draw a small iron animal, four short legs, a speaker grille and no mouth, eye-lights `#7aff8a`. Not a cone. Not a sproto in a suit of armor.
- **The Printer** is a press: heavy iron, a warm tray, wet blank ink. It casts minds and hollow echoes. It is not a person and not a robot factory with a face.
- **The UFO** is the empty saucer in `public/assets/ufo/cockpit-front.png`: silver rim, blue lower hull, a row of green lamps, a dark glass dome with nobody inside. No hands on it.
- **Shadow Sprotos** are hollow echoes. Darken a sproto the way `render.js` does (dull, purple wash) and leave the eyes flat magenta or shut. They do not wake. They are not a second player party.
- **The Voice** is an alarm. A speaker grille with no mouth, or a ripple with no source. It never gets a body, a mask, or a silhouette. It cannot appear inside the quantum realm (CS-19 onward).
- **The Egregore** is a choir, a storm of voices, not one throat and not a robot. It is drawn in **CS-20 only**. No earlier still shows a storm, a watching face, a maker, or a god.

## Who may be in the picture

**CS-01 only.** It plays on the briefing, before the first fight of a run that starts at stage 1. The four seated roster sprotos may be in that one still: Sproto Sheriff, VAMP, Sprotel Bitcoin, Golden Sproto, armed, walking the pier toward the door. High Sproto stands in the doorframe and does not step onto the belt. Nobu is at the slot. Red Kev and Dumpstar are also on the roster and also speak in the briefing; they are not drawn, because the live field is four seats (`sim.js` `SLOTS = 4`) and `coverOriginals` only pins Sheriff and Sprotel. The negative line on CS-01 is “no player other than those four roster sprotos.”

**Every other still.** Enemies, mecha, Nobu, the Printer, hollow echoes, objects, and rooms. From CS-19 the Printer and, only in CS-20, the Egregore. The camera can sit where the party would stand: empty boards, a machine looking toward the lens. Do not draw a player sproto, a stand-in, a hand, a weapon arm, a shadow, a silhouette, an over-the-shoulder view, or a reflection of one. Do not draw Sheriff, VAMP, Sprotel, Golden, Red Kev, Dumpstar, or any of the other ten roster faces as a body in the room. A santa hat or a red bandana on a **machine** is the hollow leftover in the cockpit, not the playable sproto standing on the floor.

A beat that was the party’s action is redrawn as the machine, the object, or the room.

## Character and machine sheets

Generate a sheet only if a later prompt in that chat needs the body. One chat per sheet, then one chat per still. Plain backdrop `#100c1c`. No names, no arrows, no numbers.

### CS-01 roster (this still only)

Match `public/assets/fighters/portraits.png` and the idle cell of each atlas. All four are blue- or gold-furred sprotos, not machines.

- **Sproto Sheriff** (`sproto3106`), accent `#ff655e`. Blue fur, red bandana, red jacket, black pants, red shoes, red eyes, a plain gold star on the chest with no letter.
- **VAMP** (`vamp`), accent `#5b83f4`. Blue fur, swept blue hair, red eyes, red vest, a plain gold disc at the chest, black pants, red shoes.
- **Sprotel Bitcoin** (`guest10`), accent `#d9ccaa`. Blue fur, red coat with white trim, red hat with a white pom, black belt with a blank square gold buckle, black shoes. A sproto who woke earlier. Not the builder. Not the mecha on stage 13.
- **Golden Sproto** (`rivet`), accent `#ffda55`. Yellow fur and swept hair, green eyes, black suit, red tie.

Weapons on this still only: Sheriff a katana, VAMP a short violet wand (`#b38dff`), Sprotel a green rod (`#9cf2ae`), Golden a short bow (`#f7c171`). Those are the four starter tools in `sim.js`. No scabbard text.

### High Sproto — CS-01 only, and not as a fighter

He is not in `manifest.js` fighters. `story.js` marks him `off: true`. Blue fur, yellow jagged crown-hair, half-lidded yellow eyes with red pupils, wide red mouth, red jacket, white cuffs, dark shoes. He holds the door. He does not carry a weapon in this still. Do not attach this description to any later chat. The Hatchery machine is not him.

### Nobu — CS-01 (small) and CS-08 (the lead)

No sprite in this repo. Small iron animal, speaker grille, no mouth, green eye-lights `#7aff8a`. Mechanical on purpose. He is not a sproto and not a cone.

### Mecha (one each; do not reuse a lead)

Cockpit face stays a flat hollow. Mouthless. Magenta or empty eyes. Match the phase-1 sheet named here, and leave every plate blank.

| Still | Machine | Sheet | What to hold |
| --- | --- | --- | --- |
| CS-02 | Abyssal Salvager | `public/assets/bosses/01-marina-bront-p1.webp` | Dark iron diver, gold rivets, a heavy hammer, round glass, accent `#3a7bd5` |
| CS-04 | Wrist Axe Walker | `public/assets/bosses/02-last-light-vela-p1.webp` | Walker with axes at the wrists, purple accent `#b04fd8`, round glass |
| CS-05 | Trench Excavator | `public/assets/bosses/03-mudline-crapto-p1.webp` | Mud-caked digger, accent `#7a6a3a`, a speaker grille on the hull |
| CS-06 | Cursed Lantern | `public/assets/bosses/04-ranch-zephyr-p1.webp` | Purple-grey chassis, orange lantern, blue hollow in the glass, accent `#e07a26` |
| CS-07 | Ceramic Railwalker | `public/assets/bosses/05-neon-sproto102-p1.webp` | Pale ceramic and cyan rail machine, accent `#22c3c9` |
| CS-09 | Gatebreaker | `public/assets/bosses/07-moonkeep-bigswole-p1.webp` | Grey castle-iron, a huge striped shield, a hammer, blue glass, accent `#8a8fb8` |
| CS-10 | Relay Bomb Loader | `public/assets/bosses/08-crown-alpha777-p1.webp` | Gold-trim loader under the throne, accent `#e8c43a` |
| CS-11 | Incubator Grabber | `public/assets/bosses/09-hatchery-highsproto-p1.webp` | Cream and teal claws, blank tanks, accent `#d85a8a`. Not High Sproto |
| CS-13 | Scythe Duelist | `public/assets/bosses/10-verse-sprotosales-p1.webp` | Red armor, gold joints, a crescent scythe, accent `#6a5cff` |
| CS-15 | Rooftop Stalker | `public/assets/bosses/11-rooftop-sproto1668-p1.webp` | Lean rooftop rig, accent `#ff6a3a` |
| CS-17 | Warrant Mecha | `public/assets/bosses/12-codebreak-sproto3106-p1.webp` | Black and gold coat-mecha, blue cores, a flat red echo in the chest, accent `#3affc8`. The echo is not Sheriff on the floor |
| CS-18 | Last Call jukebox | `public/assets/bosses/13-last-call-sprotelbitcoin-p1.webp` | Tall teal and gold jukebox mecha, round dome, accent `#24d8df`. A hollow in a red hat may sit in the dome. Sprotel the sproto is not in the room |

Phase-2 forms are not separate stills. CS-18 may show the jukebox only. The cobalt marlin (`13-last-call-sprotelbitcoin-p2.webp`) stays in the fight.

### Objects

- **Quantum Cell:** a small clear vessel, a pulse of warm light inside, no marks. It fits a slot shaped like a heartbeat. The door has no handle and no keyhole.
- **Marina Anchor:** a heavy iron anchor on wet planks. No nameplate.
- **Shadow Brand:** a blank dent pressed into a hollow echo. No glyph.
- **Orbit Glass:** a shard of verse crystal. Inside it, a warm room and a press, no face.
- **Void Warrant:** a blank sheet, the last edge unfinished. No writing.
- **Printer:** iron press, tray, heat still in the metal, one failed hollow in the tray (a dark unfinished sproto shape with no open eyes).

## Style anchor (paste into every prompt)

```
Pixel-art story still for Sproto Coop Battle, matching the shipped 640×360 menu paintings in public/assets/menus/ and the stage panoramas in public/assets/stages/, plus the chunky fighter and mecha sprites. Aspect 16:9, 640×360. Crisp visible square pixels, nearest-neighbor edges, dithered lamps and neon, thick black contours, flat color steps, no anti-aliasing, no soft painting, no 3D, no photo. Side-view beat-em-up belt: horizon in the upper half, floor band in the lower third. Sprotos, when one is allowed, are big-headed small-bodied furry fighters with flat colors and red mouths. They are not machines. Mecha are bulky iron with gold or colored trim and a round glass cockpit. A hollow or a gripped mind shows only as magenta light in the eyes. The Voice has no body and no mouth. Colors to hold: night #07060d and #100c1c, menu ink #0a1830, gold #ffd23d, cream #fff0be, outline #14121c, marina water #6ec6ff and #2f6fae, bar neon #ff4fd8 on #1a0b2e, trench mud #5a4428, ranch sunset #ff8a3a, neon cyan #22c3c9, circuit green #4fd86a, castle stone #8a8fb8, crown fire #e8c43a, hatchery eggs #d87ab0, verse violet #6a5cff, rooftop #ff6a3a, shaft light #3affc8, last-call teal #24d8df.
```

Add this sentence only inside the CS-01 prompt, after the anchor: “The only sprotos in frame are Sheriff (blue fur, red bandana, red jacket, plain gold star), VAMP (blue fur, swept blue hair, red vest, plain gold disc), Sprotel Bitcoin (blue fur, red coat and hat with white trim, blank square buckle), and Golden Sproto (yellow fur, black suit, red tie), plus High Sproto in the door (blue fur, yellow jagged crown-hair, red jacket, no weapon). Nobu is a small iron animal with a speaker grille and green eye-lights.”

## Negative block

Every prompt except CS-01 and CS-20 ends with:

```
NEGATIVE: no text, no letters, no numbers, no digits, no captions, no subtitles, no speech bubbles, no logos, no watermark, no signature, no UI, no health bars, no menu frames, no banners with marks, no signs with writing. Do not depict sprotos as robots, androids, cyborgs, or metal people. Mecha and Nobu may be mechanical. No creator, no egregore, no maker, no author, no god, no face in the sky, no storm of voices, no figure watching from outside the world. No player character, no hero, no party, no protagonist, no hand, no weapon arm, no player shadow, no player silhouette, no player reflection, and no over-the-shoulder view.
```

CS-01 ends with: “NEGATIVE: no text, no letters, no numbers, no digits, no captions, no speech bubbles, no logos, no watermark, no UI. Do not depict sprotos as robots. No creator, no egregore, no maker, no storm of voices. No player other than the four roster sprotos named above. No fifth fighter. No extra hero.”

CS-20 ends with: “NEGATIVE: no text, no letters, no numbers, no digits, no captions, no speech bubbles, no logos, no watermark, no UI. Do not depict sprotos as robots. The only creator presence is the faceless choir-storm described in the scene, with no single face, no human author, no robot god, and no body you could name twice. No player character, no hero, no party, no hand, no weapon arm, no player shadow, no silhouette of a fighter, no reflection of one, and no over-the-shoulder view.”
