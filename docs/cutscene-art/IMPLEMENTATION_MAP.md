# Implementation map

Every still, the moment it would play, the function that already owns that moment, and the file a later change would load. Nothing here is wired. `sim.js` is pinned and is not the hook. The client reads sim banners in `Story.feed` and draws in `main.js`.

Profile today: `localStorage` `sproto-coop-story-v1`. A later pass can store `stills` on that same object. This PR does not add the key.

Story off (`?story=0`): no briefing, no callouts, no finale, no stills. Practice mid-list (`stageSel > 0`): briefing is `BRIEF.mid`, CS-01 does not play, and the finale does not play unless `?cell=1` or `?story=hub`.

| ID | Trigger | Hook | Asset | Neighbour | New or re-art |
| --- | --- | --- | --- | --- | --- |
| CS-01 | Briefing opens, and the row set is `full` or `solo` | `openBriefing` → `Story.briefingFor` → `drawBrief` | `public/assets/cutscenes/cs-01-heartbeat-door.webp` | `BRIEF.full` / `BRIEF.solo` | Re-art the flat page. Same screen |
| CS-02 | Story run, stage index 0, boss edge | `Story.feed` edge `boss` → `consider` → `drawCallout`; plate before the callout | `public/assets/cutscenes/cs-02-wrong-water.webp` | Sheriff dock line; `bannerSub` Abyssal Salvager | New plate. Banner stays |
| CS-03 | Stage index 0, mode `clear` | `onClear` grant `relic_marina_anchor`; hub toast in `main.js` `reportStageClear` | `public/assets/cutscenes/cs-03-the-seam.webp` | “That's a seam…”; toast `Relic: Marina Anchor` | New plate on the clear |
| CS-04 | Stage index 1, boss edge | same boss path as CS-02 | `public/assets/cutscenes/cs-04-his-stools.webp` | Sprotel stools line | New plate |
| CS-05 | Stage index 2, stage edge | `feed` edge `stage` | `public/assets/cutscenes/cs-05-where-the-mud-woke.webp` | Red Kev “where he woke up” | New plate |
| CS-06 | Stage index 3, boss edge | boss path | `public/assets/cutscenes/cs-06-dead-yield.webp` | Dumpstar “Broadcast's dead” | New plate |
| CS-07 | Stage index 4, stage edge | stage path | `public/assets/cutscenes/cs-07-not-a-door.webp` | VAMP “No vault in this light” | New plate |
| CS-08 | Stage index 5, stage edge | stage path | `public/assets/cutscenes/cs-08-the-seam-holds.webp` | Nobu “Seam this way” | New plate |
| CS-09 | Stage index 6, boss edge | boss path | `public/assets/cutscenes/cs-09-the-walking-wall.webp` | Golden “A wall” | New plate |
| CS-10 | Stage index 7, boss edge | boss path | `public/assets/cutscenes/cs-10-reels-point-in.webp` | Dumpstar “Jackpot's a lie” | New plate |
| CS-11 | Stage index 8, boss edge | boss path | `public/assets/cutscenes/cs-11-still-warm.webp` | Sprotel “the one that prints”; sub `copy, not the door` | New plate |
| CS-12 | Stage index 8, mode `clear` | `onClear` `relic_shadow_brand`; `flickerUntil` | `public/assets/cutscenes/cs-12-no-mind-in-them.webp` | VAMP “They're us. Failed.”; toast `Relic: Shadow Brand` | New plate |
| CS-13 | Stage index 9, `clear` edge with `orbit` (moved from the phase edge) | `consider` sets `orbitUntil`; `drawStoryFxNow` | `public/assets/cutscenes/cs-13-one-clear-frame.webp` | “A PRESS. A LEDGER.” / “NO FACE. NO NAME.” | New plate under that flash |
| CS-14 | Stage index 9, mode `clear` | `onClear` `relic_orbit_glass` | `public/assets/cutscenes/cs-14-where-up-is.webp` | Sprotel “where Up is”; toast `Relic: Orbit Glass` | New plate |
| CS-15 | Stage index 10, boss edge | boss path | `public/assets/cutscenes/cs-15-dont-stop.webp` | Golden “Don't stop on the roofs” | New plate |
| CS-16 | Stage index 10, first UFO item of that stage | `feed` edge `ufo` | `public/assets/cutscenes/cs-16-empty-stick.webp` | UFO barks; floater `UFO!` | New plate. Floater stays |
| CS-17 | Stage index 11, phase edge | phase path; Voice line cuts off | `public/assets/cutscenes/cs-17-his-old-cabinet.webp` | “YOU SHOULDN'T BE AWA—”; warrant toast if flagged | New plate |
| CS-18 | Stage index 12, boss edge | boss path; sub `copy of the bar` | `public/assets/cutscenes/cs-18-a-copy-of-the-bar.webp` | Sprotel “I'm not in it” | New plate |
| CS-19 | Victory, finale eligible, cards before `gate === 'reveal'` | `feed` opens `openCutscene`; `drawCutscene` | `public/assets/cutscenes/cs-19-the-quiet-tick.webp` | Observatory narration, Dumpstar, VAMP, Nobu, High, Sprotel | Re-art those cards |
| CS-20 | Same cutscene, the reveal card and the cards after it, until the portal card | `cutsceneAdvance` sets `revealed` | `public/assets/cutscenes/cs-20-the-choir.webp` | Egregore lines. Name is UI type, not pixels | Re-art. Only creator still |
| CS-21 | Card `gate === 'street'` | choice `WALK OUT` / `THE BAR` | `public/assets/cutscenes/cs-21-the-real-door.webp` | “THE PORTAL IS OPEN.” Choice stays UI | Re-art. No storm |
| CS-22 | Choice THE BAR inserts `BAR_CARDS` | `cutsceneAdvance` when `choice === 1` | `public/assets/cutscenes/cs-22-the-press-in-the-frame.webp` | Sprotel’s pour lines, as captions only | Re-art. No Sprotel drawn |

## How a new plate would play

Not built. The shape, so a later change has one place to look:

- `Story.feed` already notices `stage`, `boss`, `phase`, `clear`, `ufo`, and `victory` in `edgesOf`.
- A plate is a field on the view (`view.plate`), drawn by `drawStoryFxNow` full-screen, 240 ticks (about 4 seconds) or until Attack, the same skip idea as the briefing. It does not call `step`. It does not edit pinned state.
- Once: `run.fired['plate:' + id]` for the session, and `profile.stills[id]` if it should survive a reload. Boss-enter plates fire once per profile per stage. CS-01 stays once per page, as `app.briefSeen` already is.
- Then the existing banner and callout play, unchanged.
- Safe area for the callout is the bottom 56 pixels. The plate does not include the words.

## How the finale would take art

`publicCut` already exposes `who`, `gate` is internal. A later change can expose `gate` (`reveal`, `portal`, `street`) and pick CS-19, CS-20, or CS-21. Bar cards pick CS-22. `drawCutscene` draws the WebP full-bleed and keeps the speaker, the line, and the choice buttons in the bottom band. Skip behavior stays: Start jumps to the reveal, then to the street.

## Files a later change touches

| File | What |
| --- | --- |
| `public/js/story.js` | Plate id on the existing edges. Not a new plot |
| `public/js/main.js` | `drawBrief` and `drawCutscene` paint a WebP. `drawStoryFxNow` paints a short plate |
| `public/js/asset-loader.js` | Optional preload of `assets/cutscenes/`. Only after the files exist |
| `public/js/sim.js` | No change |

Neighbour dialogue for each stage is the row in [EXISTING_CUTSCENES.md](EXISTING_CUTSCENES.md). Quest ids from the writer plan, kept as labels only: F-01 and N-01 (CS-01), F-05 (CS-03), stages 1–12 of that plan (CS-02 through CS-17), E-01 (CS-19 to CS-21), N-20 (CS-22). Stage 13 is live-only and has no plan id; its neighbour is `stageBeat(12)` in `story.js`.
