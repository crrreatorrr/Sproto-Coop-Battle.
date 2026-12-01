# Cutscene artwork briefs — Sproto Coop Battle

Artwork planning only. No gameplay code, no in-game text, no captions inside pictures. Ken generates the stills in ChatGPT from these prompts. A later change can point the existing story hooks at the new files. This pull request does not do that.

The game on screen is Sproto Coop Battle. The GitHub repo name ends with a dot. The hub game id is `sproto-coop-battle`.

## What this folder is

| File | Job |
| --- | --- |
| [STYLE_GUIDE.md](STYLE_GUIDE.md) | Measured look, palette, who may be drawn, the style anchor |
| [EXISTING_CUTSCENES.md](EXISTING_CUTSCENES.md) | Every banner, card, crawl, and ending the game already plays, with KEEP / EXTEND / REPLACE and proposed lines |
| [CUTSCENE_INDEX.md](CUTSCENE_INDEX.md) | The set, by stretch of this run, plus the lead of each still |
| [IMPLEMENTATION_MAP.md](IMPLEMENTATION_MAP.md) | Trigger, hook, asset path, neighbour lines, new vs re-art |
| [cutscenes/](cutscenes/) | One file per stretch. Every still has a shot, a hook, and a prompt |

`art/cutscenes/` is an empty inbox (`.gitkeep` only). Unused art stays out of `public/` until the game requests it: `tests/asset-manifest.test.js` fails on any file under `public/assets/` that no script loads. Finished WebPs belong at `public/assets/cutscenes/<id>.webp`, next to the other shipped art, and only after a later change adds the load. Do not hotlink a chat image. Do not wire the path into `main.js` until Ken says the images exist.

## How to generate

1. Read [STYLE_GUIDE.md](STYLE_GUIDE.md). One chat per body that a still needs. Generate CS-01’s four roster sprotos, High Sproto, and Nobu first, and do not attach the roster sheets or High Sproto to any later chat.
2. New chat per still. Attach only the sheet for whoever is in that frame. Paste the style anchor, then **one** scene prompt. Do not paste two scenes into the same message.
3. Ask for a single 16:9 picture, 640×360. The game canvas is that size (`index.html`, `#game`).
4. If a plate, a buckle, a screen, a banner, or a pumpkin comes back with writing, reject it and send the same prompt again with the negative block repeated. Do not paint the letters out by hand in a way that leaves a scar of text.
5. Save the PNG under `art/cutscenes/<id>.png`. The brief’s target path is the WebP under `public/assets/cutscenes/`. This PR adds neither the PNG nor the WebP.

The caption is not part of the picture. Today the briefing and the finale are text on a flat panel. Each brief keeps faces and the key prop out of the bottom 56 pixels so a later line can sit there.

## Rules that bind every prompt

- Sprotos are consciousnesses trapped in a digital world. They are not robots. Draw the furry fighters already in the game.
- Nobu, the mecha, and the Printer are mechanical. The mecha are empty operator machines the Voice is wearing. The face in the glass is a hollow leftover, mouthless, not a player.
- The Voice is an unnamed, faceless alarm: a speaker grille or a ripple. It can reach the stages. It cannot reach the quantum realm, so it is absent from CS-19 onward.
- Sprotel is on the sprotos’ side. He is a playable sproto. He appears only in CS-01. The stage 13 machine is a copy of the bar, not him standing in the room.
- The creator is the Egregore. It is shown only in CS-20, as a choir-storm with no single face. No earlier still shows a maker, a watching face, or that storm. Before CS-20 the press is only a warm machine, and “up” is only a room in a shard of glass.
- **No player character except in CS-01.** The party is four roster sprotos in that one still, because the live field is four seats and the seated faces can change. Every other still is enemies, Nobu, objects, and rooms. No hand, shadow, silhouette, reflection, or over-the-shoulder view of a fighter.
- No text, letters, numbers, captions, bubbles, logos, watermarks, or UI in the picture. Buckles, stars, screens, banners, and plates stay blank. The quiet tick is a blank dial or a dead speaker, never a numeral.

## Plan against the live game

The writer plan (the uploads: story, quest map, dialogue) describes a six-seat run through twelve Arcade floors. The repo has moved. These briefs follow the live repo and name the difference.

| Topic | Plan | Live repo, followed here |
| --- | --- | --- |
| Party | Always six originals on the field | `sim.js` `SLOTS = 4`. README: “A 4-player co-op”. Sixteen selectable sprotos. `story.js` `coverOriginals` pins Sheriff and Sprotel onto free CPU seats. Lines say “four” and “All four.” CS-01 draws those four roster bodies, not six. |
| Stages | Twelve, ending on Codebreak Ascent | Thirteen. Last Call Bar is stage 13, scenery index 2 (Last Light’s panorama), boss Sprotel Bitcoin → Blue Marlin Mecha. `manifest.js` bosses length 13. `story.js` has beats for stage index 12. |
| Boss names | Breakwater Tug, Prism Projector, and the rest of the Arcade sheet names | Live machine names: Abyssal Salvager, Wrist Axe Walker, Trench Excavator, Cursed Lantern, Ceramic Railwalker, Relay Breaker, Gatebreaker, Relay Bomb Loader, Incubator Grabber, Scythe Duelist, Rooftop Stalker, Warrant Mecha, and the Last Call jukebox. Briefs use the live names. |
| Shadows | Darkened copies of the six | A per-stage roster imported from Fighter, drawn darkened (`render.js` shadow filter) or from `public/assets/shadows/`. Hollow echoes, not the party. |
| Story layer | “No cutscenes” | `public/js/story.js` is already in the client. Briefing, callouts, banner rewrite, relic toasts, and a paged finale exist. They are text on flat panels. There is still no illustration. |
| Boss subtitle | Change `piloted by` to `worn by the Voice` | The sim string is still `piloted by`. `Story.bannerSub` rewrites the display when story is on. The stills do not depend on editing `sim.js`. That file is pinned. |
| Clear line | “All six Sprotos advance” | Shipped sub is `Every Sproto advances`. |
| Title | “6 armed Sprotos vs 12 machine bosses” | The title is the pier painting plus the logo. With story on, a cream line reads `ENTER THE QUANTUM REALM` (`Story.titleLine`). |
| Entry picture | Club HPOS10I interior, cabinet | The painted title is a marina pier (`public/assets/menus/pier.webp`). The briefing is a flat page, not a drawn club. CS-01 puts the heartbeat door at the end of that pier, in the same pixel style. The club interior is not a shipped painting. |
| High Sproto | Off the six, holds the door | Off the roster (`story.js` `off: true`). Not a fifth fighter. Drawn only in CS-01. |
| Finale gate | Full 1-through-12 clear, or a hub story flag | `createRun`: finale if the run started at stage index 0, or if `?cell=1` or `?story=hub`. Victory on a mid-list hop keeps the banner. Stage 13 is now the last machine, so a stage-1 start walks all thirteen before `mode === 'victory'`. |
| Relics | Marina Anchor in code; Shadow Brand and Orbit Glass proposed | Marina Anchor is a hub grant on stage 1 (`main.js` `reportStageClear`). Shadow Brand and Orbit Glass are client toasts in `story.js` `onClear` (stages 9 and 10). Void Warrant completes only with `?warrant=1` or `localStorage` `sproto-void-warrant=1`. |
| Last Call | Not in the twelve-stage plan | Fought before the Quiet Tick. `story.js` DEFAULTS: “Last Call Bar is fought before the Quiet Tick. The Voice still breaks mid-word on Summit Lockdown.” Summit Lockdown is the phase-2 name on Codebreak, stage 12. The alarm breaks there. Stage 13 is the copied bar. Then the observatory. |

Pinned files, not to be edited for art: `public/js/combat.js`, `sim.js`, `ai.js`, `net-protocol.js`, `manifest.js`. Presentation lives in `story.js`, `main.js`, `render.js`, and `render-fx.js`. A later art hook belongs there.

## Theme coverage

Motifs use the game’s own pixels. A loop is a repeated wave, a stuck sunset, a reel, an egg row. The Voice is a grille or a ripple. A knowledge object is a prop with no label. The gate is a real opening. The Hatchery’s hollow is an unfinished shape with no eyes that open.

Player sprotos in frame: **CS-01 only.**

| Id | Waking | Loop | Voice | Knowledge | Gate / real world | Printer, Hatchery, hollow |
| --- | --- | --- | --- | --- | --- | --- |
| CS-01 | the door, four go through | | he names a layer he cannot follow, as a grille on the door | Quantum Cell | heartbeat slot | |
| CS-02 | | the same wave | | | water that is not the real water | hollows on the dock |
| CS-03 | | | | Marina Anchor | a seam in the water | |
| CS-04 | | the same stools | | | a cage with good light | |
| CS-05 | the trench where a mind stood up | cuts in the brick | speaker on the digger | | not a door yet | |
| CS-06 | | a sunset that does not move | | | | yield is hollows, no dogs |
| CS-07 | | neon that pretends to be an exit | | | blank boards, not a door | |
| CS-08 | | | | | Nobu’s seam is a real opening | |
| CS-09 | | | | | a wall, the opposite of a way out | |
| CS-10 | | reels point inward | | | | |
| CS-11 | | egg row | the copy speaks with no mouth | | | the press, a failed cast |
| CS-12 | | | | Shadow Brand | | hollows, no mind |
| CS-13 | | | | | one clear frame of a room above | a press in that room, no face |
| CS-14 | | | | Orbit Glass | the address, still no face | the press reflected |
| CS-15 | | | | | further up, do not nest | |
| CS-16 | | | | | empty stick, no hands | |
| CS-17 | | | the alarm tears | Void Warrant, blank | | |
| CS-18 | | a copy of the bar | | | not the street yet | |
| CS-19 | | worlds looping below, silent | the alarm does not follow | | the quiet layer | Printer, warm, failed hollow |
| CS-20 | the originals were minds | | | | the count, said by the storm | the press behind the choir |
| CS-21 | | | | | real daylight, salt, a street | the press remains, the storm does not |
| CS-22 | | | | | the street is still there | the press shows in the doorframe |

Counts: Act 1, 5. Act 2, 5. Act 3, 4. Act 4, 8. 22 stills. 5 extend a hook the game already shows (the briefing, three finale gates, the bar cards). 17 are new plates beside a banner or a toast. None of the 5 is also filed as a second, new scene.
