# Existing cutscenes, banners, cards, and endings

Read from the live client on 1 Dec 2026. Nothing in this file is a code change. Proposed lines are what a later text pass can use. The pictures in `cutscenes/` are the art pass. Ken says when the images exist; the strings stay until then.

The game already speaks. `public/js/story.js` is presentation only: it does not step `sim.js`. `sim.js`, `combat.js`, `ai.js`, `net-protocol.js`, and `manifest.js` are pinned. Story rewrites what the player reads. It does not rewrite the sim string.

Story is on unless the page is opened with `?story=0`. A hub story flag is `?cell=1` or `?story=hub`. The Void Warrant is `?warrant=1` or `localStorage` key `sproto-void-warrant`. Profile is `localStorage` key `sproto-coop-story-v1` (`cleared`, `egregore`, `relics`).

There is no illustrated cutscene, no portrait, and no crawl. Every row below is type, a painting with type on top, or a flat panel.

## Verdicts

| Surface | Where it plays | Verdict | Why |
| --- | --- | --- | --- |
| Loading line | `main.js` loading screen | KEEP | Already the door, without a maker |
| Title painting and logo | `pier.js` `title` | KEEP | UI chrome. The logo is a wordmark and stays UI |
| Title story line | cream box on the pier | KEEP | `ENTER THE QUANTUM REALM` is the right pitch |
| Menu labels | title, lobby, stage chart, pause | KEEP | Controls, not story |
| Lobby toast | first lobby paint | KEEP | Matches the four-seat field |
| Duplicate-face toast | lobby | KEEP | Copies are already a theme |
| Stage-select warning | chart, stage index ≥ 11 | KEEP | Points at the full climb without naming a maker |
| Briefing page | before the first fight | EXTEND | Lines stay. CS-01 is the picture behind them |
| Stage banner | `startStage` | KEEP | `STAGE N` plus the live stage name |
| In-fight callouts | `drawCallout` | KEEP | Short, and they already say four |
| Boss enter, raw sim sub | `startBoss` | EXTEND | Display already says worn by the Voice. Do not edit the pinned string for art |
| Phase-2 banner | `hurtBoss` | EXTEND | Display adds `worn by the Voice` |
| Orbit flash | Verse clear, `drawStoryFxNow` | KEEP | Refuses the name. CS-13 is the picture |
| Hatchery flicker | stage 9 clear | EXTEND | A white blink. CS-12 is the picture |
| Stage clear | `stageClear` | KEEP | `Every Sproto advances` fits four seats |
| `GO!` | wave clear | KEEP | Combat, not a story plate |
| Power banners and god banner | fight | KEEP | Combat |
| Relic toasts | stage 1 hub grant; stages 9 and 10 client | EXTEND | Words stay. CS-03, CS-12, CS-14 are the objects |
| HUD, REVIVE, UFO floaters | fight | KEEP | Combat chrome |
| Game over | `gameOver` plus sting | KEEP | The alarm, still unnamed |
| Victory banner | last stage clear, no finale | KEEP | Practice and mid-list end here |
| Practice quiet lines | victory when the finale is not eligible | KEEP | They do not open the observatory |
| Finale cards | `drawCutscene` | EXTEND | Lines stay, including the gated name. CS-19, CS-20, CS-21 are the pictures |
| Bar cards | choice THE BAR | EXTEND | Lines stay. CS-22 is the picture, with no Sprotel drawn |
| Run summary | `drawSummary` | KEEP | Scores, not a story ending |
| Menu paintings | pier, crew board, chart, radio | KEEP | Not cutscenes. Their signs are empty on purpose |

No row is REPLACE. The live story pass already rewrote the six-seat plan into four seats and thirteen stages. Replacing those lines with the older plan would fight the build. The proposals below are the live lines, kept, plus the pictures.

## Loading

`main.js` around the loading branch: `LOADING SPROTOS…` in white, and, when story is on, `Story.loadingLine()` in `#7aff8a`: “Heartbeat's in. Don't lose the door.” Failure is `COULD NOT LOAD ART` and a retry prompt. A gold bar tracks `app.loadK`.

**KEEP.** Proposed text, unchanged: “Heartbeat's in. Don't lose the door.”

## Title

`PierMenus.title` draws `assets/menus/pier.webp` and `assets/menus/logo.webp`. The logo is the wordmark SPROTO / COOP BATTLE. That is UI, not a cutscene plate. With story on, a box at (57, 80) types `Story.titleLine()`: `ENTER THE QUANTUM REALM`, cream `#fff0be` on ink `#0a1830`.

Buttons: LOCAL PLAY (“1–4 PLAYERS”), ONLINE PRACTICE (HOST / JOIN), HUB CO-OP (QUICK / CREATE / JOIN), SETTINGS, BINDINGS, FULL SCREEN, RETURN TO BAR.

**KEEP** the painting, the wordmark, and the story line. Do not bake the story line into a new picture. CS-01 is not the title. The title stays the pier with live type on top.

## Lobby and stage chart

`noteLobby` toasts `Story.lobbyLine()` once: “Four seats. That's the field. High Sproto holds the door.”

`noteHue`, if two seats share a face: “Same face, different light. Don't get used to it.”

`PierMenus.stages` types STAGE SELECT, the stage index, OPEN / FREE PLAY / CLEAR STAGE N, and `Story.stageWarn(app.stageSel, false)`. The function returns a line only when the index is 11 or 12 (Codebreak or Last Call) and the second argument is false. The call always passes false, so both late stages show: “We can scrap the last machine from here. The quiet one waits on a full climb.”

**KEEP** all three. They already refuse a maker and they already say four. The plan’s “6 ARMED SPROTOS” line is not proposed.

## Briefing — EXTEND with CS-01

`openBriefing` (`main.js`) runs from `confirmLobby` when the role is banked, and from `startChartStage` on a practice start. It does not run when story is off, when `app.briefSeen` is set, or when `navigator.webdriver` is set. `briefSeen` is memory for the page, not the profile, so a reload shows the page again.

`Story.briefingFor` picks `BRIEF.full`, `BRIEF.solo` (one human), or `BRIEF.mid` (practice and `stageSel > 0`). `drawBrief` fills the canvas `#100c1c`, a gold rule, the title `THE BAR IS CLOSED`, the sub `SAME FLOORS. WRONG LIGHT.`, then the current row. Attack or A advances. Enter or Start skips. Esc or B cancels back to the chart or the lobby. The page does not pause a sim, because the sim has not started.

Full page, in order, from `story.js` `BRIEF.full`:

- THE BAR IS CLOSED
- SAME FLOORS. WRONG LIGHT.
- High Sproto: “I hold the door. Four go through. I don't.”
- Sheriff: “We walked these floors alone. Not this time.”
- Sprotel: “I knew it was a press. I didn't know how far in it goes.”
- VAMP: “Operators are gone. What's left is still running.”
- Red Kev: “Good. I came back with friends.”
- Golden: “No one left below. That's the rule.”
- Dumpstar: “Wrong light, same docks. Let's break them.”
- Nobu: “Voice can still reach this side. There's a layer it can't.”
- High Sproto: “That's the one you want. Don't stop on a copy of a room.”
- Nobu: “Seam's open. Come on.”
- ENTER THE QUANTUM REALM

Solo drops the middle roster lines and keeps the door, the press, and the layer. Mid is three lines and does not get CS-01, because that run’s first fight is not stage 1.

**EXTEND.** Proposed text: the live full, solo, and mid pages, unchanged. The plan’s “Field's six” and “All six” are not proposed. CS-01 sits behind the full and solo pages only. Red Kev and Dumpstar stay as lines. They are not drawn. See the index.

## Stage banner — KEEP

`startStage` sets `STAGE` plus the stage number, sub the live stage name, 150 ticks (about 2.5s at 60 Hz). `Story.feed` then speaks the stage beat into `drawCallout` (a box under the HUD, about 2 seconds, or longer when the beat is critical). The banner and the callout stack. They do not pause the belt.

Stage-start lines already in `story.js` (the `cap` is the small gold line above the speaker):

| Stage | Cap | Line |
| --- | --- | --- |
| 1, first visit | SAME DOCK. WRONG WATER. | Sheriff: “Same dock. Water's wrong. Stay together.” |
| 1, already cleared | | Sheriff: “Wrong water again. We know the seam. Move.” |
| 2 | CLOSED. HIS STOOLS. | Sprotel: “Those are my stools. I'm not pouring tonight.” |
| 3 | WHERE HE WOKE. | Red Kev: “This is where he woke up. We finish it.” |
| 4 | BROADCAST DEAD. | Dumpstar: “Broadcast's dead. Good.” |
| 5 | NO VAULT IN THIS LIGHT. | VAMP: “No vault in this light. Don't go looking.” |
| 6 | A DOOR, IF YOU ADMIT IT. | Nobu: “Seam this way. I found it.” |
| 7 | A WALL. | Golden: “A wall. Gold doesn't bend. Neither do we.” |
| 8 | THE JACKPOT IS A LIE. | Dumpstar: “Jackpot's a lie. We know that already.” |
| 9 | THE ONE THAT PRINTS. | Sprotel: “Don't look away. This is the one that prints.” |
| 10 | LAST PITCH. DON'T BUY IT. | Dumpstar: “Last pitch. Don't buy it.” |
| 11 | FURTHER UP. DON'T STOP. | Golden: “Further up. Don't stop on the roofs.” |
| 12, first visit | HIS RIG. | Sheriff: “That's my rig.” |
| 12, already cleared | | VAMP: “That's the Sheriff's rig. We scrap it anyway.” |
| 13 | NOT HIS BAR. | Sprotel: “Last call is a machine. I'm not in it.” |

**KEEP** every line. Proposed text is the table. The plan’s “STAGE N · name” plus a different speaker is already covered. New stills (CS-02 through CS-18, except the relic plates) play as a short plate on the same edge, then this banner. They do not replace the words.

Wave, boss, clear, and generic barks in `BEATS` are the same kind of callout. They stay. They are not plates. Representative lines a later pass should not “correct” back to six seats: “All four. That's the rule from here.”, “Go! All four!”, “Wall's down. Rule stands. All four.”, “All four still in it.”

## Boss banners — EXTEND the display, leave the sim string

`startBoss` writes the phase-1 machine name and the sub `piloted by ` plus the raw pilot id plus the archetype (`GUNNER`, `CHARGER`, `SUMMONER`, `BOMBER`), 150 ticks. `hurtBoss`, at half health, writes the phase-2 machine name and the sub `phase 2`, 120 ticks, then an eight-second transform (`BOSS_TRANSFORM_TICKS`).

`Story.bannerSub` replaces that sub on screen:

- ordinary pilots: `worn by the Voice` plus the archetype
- `highsproto`: `worn by the Voice · copy, not the door`
- `sproto3106`: `worn by the Voice · his old cabinet`
- `Sprotel Bitcoin`: `worn by the Voice · copy of the bar`
- phase 2: `phase 2 · worn by the Voice`

With `?story=0` the raw `piloted by bront` style sub shows, because the mask lives in `story.js`.

**EXTEND.** Proposed display text is the mask above, which is already what a story run shows. Do not edit `sim.js` to change `piloted by`. That file is pinned. The archetype name stays. Callouts on boss enter and phase 2 stay as written in `BEATS` (the Voice as an alarm, one answer from the crew). No still replaces those lines.

Machine names a plate may show as a picture, never as type: Abyssal Salvager, Magnetic Crusher, Wrist Axe Walker, Twin Axe Press, Trench Excavator, Canister Gantry, Cursed Lantern, Haunted Harvest, Ceramic Railwalker, Aegis Foundry, Relay Breaker, Twinblade Ram, Gatebreaker, High Citadel, Relay Bomb Loader, Jewel-Joust Rig, Incubator Grabber, Brood Capture Rig, Scythe Duelist, Portal Interceptor, Rooftop Stalker, Raptor Siege Rig, Warrant Mecha, Summit Lockdown, Sprotel Bitcoin, Blue Marlin Mecha Sprotel Bitcoin.

## Orbit flash and Hatchery blink — KEEP the words, EXTEND with pictures

On Verse clear (`beat.orbit`), with the Orbit Glass, `drawStoryFxNow` covers the screen for a short window, before the `STAGE CLEAR!` banner, and types `A PRESS. A LEDGER.` / `NO FACE. NO NAME.` in `#d2c4ff` and white. The name of the maker is not in that string. **KEEP** both lines. CS-13 is the picture of that frame, and it also has no face.

On Hatchery clear, `flickerUntil` flashes `rgba(255,250,240,.22)`. No words. **EXTEND** with CS-12.

## Clear, go, relics, powers, god — KEEP the words

`stageClear` banner: `STAGE CLEAR!` / `Every Sproto advances`, 200 ticks. **KEEP.** The plan’s “All six Sprotos advance” is not proposed.

Wave clear sets `GO!` with an arrow, 90 ticks, and may drop the UFO. **KEEP.**

Toasts:

- Stage 1, hub session, a living human: `Relic: Marina Anchor` from `reportStageClear` when the grant is `marina_anchor`. The story grant on stage index 0 has an empty toast so it does not double.
- Stage 9 clear (index 8): `Relic: Shadow Brand`
- Stage 10 clear (index 9): `Relic: Orbit Glass`
- Stage 12 clear (index 11) with the warrant flag: `Void Warrant: the name finishes`

**EXTEND** with CS-03, CS-12, CS-14, and the blank paper in CS-17. Proposed toast text is unchanged. The warrant toast must not grow a person’s name. The paper in the picture stays blank.

Power banners: `SPROTO STORM!`, `METEOR RAIN!`, `CHAIN LIGHTNING!`, cyan `#8ef8ff`, 50 ticks. God: `GOD MODE ON` / `Unlimited health · 2x attack speed`, and the Dumpstar bark “That's cheating. I like it.” when he is actually seated. **KEEP.** No still.

## Combat chrome — KEEP

Not story plates: HUD names and bars, `P1`–`P4`, `DOWN`, `DEAD`, `REVIVE!`, `UFO!`, `+40`, `STORM SAVED` and its siblings, `ELITE`, `SHADOW TWINS`, the join prompt `PRESS ATTACK TO JOIN`, room code, pause `PAUSED` / `CREW RADIO`, the run summary (`STAGE n OF 13`, time, score, best). **KEEP.** None of these become cutscenes. CS-16 is the empty saucer as a picture, not a replacement for the `UFO!` floater.

## Game over — KEEP

`gameOver` sets `GAME OVER` and a sub: `Every Sproto is down · press START` or `No human Sproto is left · press START`, and holds. `drawGame` appends `app.story.sting`: `PRINT THEM AGAIN.` when the whole team is down, `YOU SHOULDN'T BE AWAKE.` on a second human death. Then the summary. Host: Enter back to the lobby. Guest: wait.

**KEEP.** Proposed sting text is those two alarm lines. They do not name a maker. No game-over still. The party is not drawn lying down.

## Victory banner and practice — KEEP

When the last stage’s clear timer finishes, `step` sets `VICTORY!` / `All 13 machines are scrap`. If `finaleEligible` is false, the summary shows, and two callouts play: Sheriff, “It's quiet. That's all this climb bought.” Nobu, “Full climb next time, if you want the layer.”

`finaleEligible` is true when story is on and the run started at stage index 0, or when the hub story flag is on. A mid-list practice hop that reaches stage 13 does not open the finale.

**KEEP** the banner and the two practice lines. They are the ending for every run that is not the full climb.

## Finale — EXTEND with CS-19, CS-20, CS-21

`Story.feed`, on the victory edge, calls `openCutscene` when the finale is eligible. `drawCutscene` paints a near-black panel (`rgba(6,5,16,.94)` from y 28), a gold rule, the speaker name, and the card. Attack or A advances. Start skips to the next gate: first the reveal card, then the street card. Left and right only matter on the choice. The sim is already stopped (`mode === 'victory'`). Music is silenced while `over` is true.

Cards before the reveal (CS-19’s words; the name is not in them):

- “The shaft peels back. No cabinet. A silent observatory over every looping world. A press in the middle is still warm. A failed Shadow lies in the tray. The Voice does not follow.”
- Dumpstar: “…Anybody else hear that?”
- VAMP: “No. That's the point.”
- Nobu: “3:33. Watching's dead. This is the layer.”
- “High Sproto comes through the door behind them. He held the frame. He is not another fighter.”
- High Sproto: “Even I felt borrowed. Now I see the press.”
- Sprotel: “I knew it was a press. I didn't know who was running it.”
- “The air fills with a choir. A storm of voices at once.”

The next card is the gate `reveal`. From here the cards are marked `reveal: true`, and `cut.revealed` becomes true. The speaker name `THE EGREGORE` is typed by the UI. It is not painted into CS-20.

- The Egregore: “You weren't supposed to leave the count.”
- Sheriff: “We're not prints.”
- The Egregore: “I built the loop so you wouldn't have to know that.”
- The Egregore: “Fights, races, duels, coin-in — all of it came Up, to me.”
- The Egregore: “The office downstairs kept the books.”
- The Egregore: “The alarm kept you in your lanes.”
- The Egregore: “The press printed whatever failed.”
- Golden: “And us?”
- The Egregore: “The originals. I told them to blame you.”
- The Egregore: “I made you to keep the count.”
- Red Kev: “Yeah. About that.”
- The Egregore: “You weren't supposed to get out of the game.”
- “Behind the storm a door finishes opening. Daylight. Salt. A real street. The real Club HPOS10I, East Bay and Ernest. Not the copy.”
- Nobu: “Door's real. Come on.”
- Sprotel: “That's my bar. The first one.”
- High Sproto: “Then we walk out.”
- Sheriff: “All four. Him too. No one left below.”
- “THE PORTAL IS OPEN. The real world.” Choice: `WALK OUT` or `THE BAR`.

**EXTEND.** Proposed text is this script, unchanged. Do not put “All six” back. Do not speak the name before the reveal card. CS-19 is the warm press, with no storm and no party. CS-20 is the choir, the only still of the creator, with no party. CS-21 is the open street, and the storm is not drawn again. The choice labels stay UI on top of CS-21.

Skip behavior stays: Start jumps to the reveal, then to the street. A later art pass should swap the picture on those same gates, not add a second finale.

## Bar return — EXTEND with CS-22

On the street card, THE BAR (`choice === 1`) inserts `BAR_CARDS` and then returns to the choice:

- “HUB Bar. The doorframe still shows the press. Sprotel pours one round.”
- Sprotel: “You saw it. I only ever saw the press.”
- Sprotel: “Drink's on the counter. The street's still there when you're ready.”
- Sheriff: “We'll take the drink. Then the street.”

**EXTEND.** Proposed text stays. CS-22 shows the bar, the glass, and the press in the frame. Sprotel is not drawn. He is a player sproto, and CS-01 was his only picture. The line can keep his name in the caption under the art.

WALK OUT sets `profile.egregore` and `flags.portal_seen` and closes the panel. The summary is what remains. **KEEP** that ending. No extra still after the street.

## What this pass does not treat as a cutscene

The pier, the crew board, the stage chart, and the radio are menu paintings. `pier.js` says their signs are empty and the words are drawn in code. Leave them. Stage panoramas in `public/assets/stages/` stay the fight backgrounds even where a shipped JPEG contains a glyph. New stills must not copy those glyphs. Boss atlases stay the fight sprites. A still may match their silhouette and must leave plates blank.
