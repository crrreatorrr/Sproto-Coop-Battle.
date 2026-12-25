# Sproto Coop Battle hub session (C1)

Game id `sproto-coop-battle` (no trailing dot). The GitHub repo name still ends with a dot. Coop Battle is a Bar cabinet game, the same kind of entry as Sproto Fighter and Sproto Arcade. There is no plaza portal. Return goes to the hub Bar at `#from=sproto-coop-battle`.

This phase is session init, Ticket balance, and return only. It does not award Tickets, submit scores, or report earn events. The one event report, added later, is the Marina Anchor Relic (see below).

## SDK pin

| Item | Value |
|---|---|
| Package | `@metaverse/hub-sdk` 0.17.3 |
| Hub commit | `ed8c85a3` (hub pull request 309) |
| Classic script | `vendor/hub-sdk/dist/hub-sdk.iife.js` |
| Global | `HubSDK` |
| IIFE sha256 | `43c02d4e36587cf20ed51416d7f19d64da4025467a963808dd23948475d8172c` |
| Pin | `vendor/hub-sdk/SOURCE.pin.json` |

Vendored with the hub repo's `npm run vendor:sdk -- <this repo> --with-mock` at that commit. The mock hub (`dist/hub-mock.iife.js`) is for the tests and never gets into `dist/`. The page loads the file from the game origin (`vendor/hub-sdk/dist/hub-sdk.iife.js` in `dist/`). It is not loaded from a CDN. `npm run build` copies that file into `dist/` and refuses to build if the hash or pin drifts, or if the script contains an HTTP key.

What this page does since 0.13 (`tests/hub-visit.test.js` plays whole visits against a stand-in hub):

- **A ticket without an answer** (no connection, a 5xx, a timeout) comes back into the address. The page tries it once more, except after a timeout, then plays on alone and says "Reload to try again". A refused ticket is dropped. Only the SDK decides whether this tab's earlier session goes on, so a refused ticket never continues as another player.
- **Session renewal.** The SDK renews the two hour token on a timer. A computer that slept past it renews on the next focus (`checkSession`). If the hub refuses, the player was signed out: see [When the session ends](#sign-in-from-the-game-sdk-017). Hub messages are shown as toasts.
- **Saves** name the cloud version they were merged with, so an old tab cannot overwrite newer progress. This needs a hub server from 0.13 or later. RETURN TO BAR and closing the page send one last save.
- **Rewards** are kept in memory and sent when IndexedDB is blocked or silent.
- **Realtime heartbeat.** After 10 s without a message the SDK sends `ping`. A dead socket now reconnects like any other lost one.

What this page uses from 0.10 to 0.12 (all backward compatible, and it still works against a hub that runs the older server):

- **Request timeouts.** Every Nakama HTTP call gives up after 15 s with a retryable `HubSdkError` code `timeout`. A hung `init` with a `#t=` ticket now rejects instead of holding the title forever; the page goes on standalone with the message "Hub did not answer".
- **Reconnect state and cap.** `openRealtime` sets `reconnect.giveUpAfterMs` to the server's 15 s seat hold (`NetHub.RECONNECT_MS`). A socket drop turns the realtime `'reconnecting'` (the SDK's `onState`) while the match stays joined, and a banked run shows "RECONNECTING Ns — NOT A LOCAL HOST"; when every match has re-joined and the state is `'open'` again, the run goes back to playing. If the hold runs out first, the run ends as `reconnect_timeout`, the tab leaves the match and the SDK stops trying (a late `rejoin_failed` after the hold is not taken for a server restart). Before 0.12 an unlimited reconnect never closed the match, so the countdown never appeared. `tests/reconnect-sdk.test.js` drives the vendored IIFE over a fake socket.
- **Error details.** `HubSdkError.details` and `err.retryAt` (epoch ms) carry the server's `retryAt`, so a `maintenance` answer from `coop.resume` waits until then. Older SDKs dropped it, and `net-hub.js` read `retryAt` from an error body the SDK never returns as a value (that dead branch is gone), so the resume fell back to its 1/2/4/8/15 s backoff.
- **`MatchHandle.send`** returns `false` while reconnecting. Inputs are not queued: they are stamped for frames the server will have passed, and the server holds the seat while the socket is down. `onRejoin` sends HELLO again.
- Not used: `earnTickets` (this page never earns), the `godMode` option, the send queue. The rest of 0.10 and 0.11 only adds game ids.

0.9.0 added `ProgressStore.flushKeepalive()`, `writeSave(data, { keepalive })`, `InitResult.otherRelics` and `EventResult.grantedOther`, plus ESM entry points under `dist/entry/` that this page does not load. The hub also answers `coop.version` with `features: { inputBatch: true, snapshotDelta: true }`; `tests/browser-hub-online.cjs` runs its stand-in the same way (`COOP_STANDIN_FEATURES=0` turns that off) and fails unless batches and deltas were both used.

Nakama's HTTP key is not in this repo.

## Client server key

The hub's client server key is public in the built page, but it is never committed.

| Build | Command | Key in `dist/` |
|---|---|---|
| Release (default) | `NAKAMA_SERVER_KEY=… npm run build` | The given key. The build stops without one, or if it is a dev credential, has whitespace, or equals `NAKAMA_HTTP_KEY`. |
| Development, CI | `COOP_ALLOW_DEV_KEY=1 npm run build` | None, or `NAKAMA_SERVER_KEY` if set. On loopback the page falls back to the public dev key. Do not deploy it. |

`NAKAMA_SERVER_KEY` is the value the hub server has in `deploy/.env`. Set it on the machine that builds, for every command that writes `dist/`: `npm run check:budgets` rebuilds `dist/`, so it needs the same variables. `scripts/build.mjs` writes the key into the built `js/hub-config.js` and the startup bundle, and a new key gives a new release version for the cache. A release `dist/` contains no dev credential, which the hub's `deploy/scripts/check-dist-secrets.sh` requires. A page may still set `window.SPROTO_COOP_HUB.serverKey` before `hub-config.js`, and that wins.

## Session

`CoopHub.boot` runs once at startup, before the title is required to be interactive.

- `#t=` is redeemed with `init('sproto-coop-battle')` and then removed with `history.replaceState`, including when redeem fails.
- A second `init` after a failed ticket does not send the ticket again. It only resumes a saved session or stays standalone.
- `getSession()` decides the chip. A standalone profile (device id, no session) is **Offline**, not an account.
- A session token with a username (`usn`) is **Account**. A session without one, or with the ten random letters of both cases that Nakama gives a device login, is **Guest**. In a hub match every player sees such a player as Guest.
- A saved session whose profile did not load (`serverTime === 0`) is **Hub error**, not connected.
- Account swap, expiry, logout, and another tab taking the hub tab key clear the balance and the displayed identity. An in-flight balance for the previous player is dropped.
- At most one `getTicketBalance` read is in flight. The number on screen is that result. There is no local cash balance.
- The balance is read at sign-in, and in a banked match again when a stage clear or the final boss shows in a snapshot (the server has settled that clear by then) and once when the match ends. The client never adds +20 itself.

Offline, a failed init, and a rejected ticket still reach local play.

## Sign in from the game (SDK 0.17)

SIGN IN is in the title menu and the pause menu for everyone but an account whose session still counts. A guest whose session is on reads CREATE ACCOUNT there. A run or a room asks first, because it ends. It is the one time a page without a hub visit loads the SDK.

It is offered only on a built page whose vendored SDK can do it: `scripts/build.mjs` looks for `beginHubVisit` in the SDK and then sets `CoopHubSignIn` in the page, which `hub-config.js` hands to `canSignIn()`. With an SDK before 0.17, and with `npm start`, which serves no SDK, the menus stay as they were.

- `CoopHub.session.signIn()` goes to `<hub>/#signin=sproto-coop-battle&state=…`. The hub sends the player back with a ticket, or with `signin=cancelled`. The SDK's address is followed only when it is that page of the trusted hub; every other exit still uses the page's own hub address.
- **The way back.** `hub-link.js` keeps one copy of the address the page was opened with, takes `t`, `state` and `signin` off the address bar, loads the SDK and hands the copy to `beginHubVisit` and `createHubSdk` (`visit`). The SDK puts the player's own query and fragment back. `main.js` then reads the address again: a `?room=` link opens the join dialog, and so does a room this tab was in.
- **A ticket from another site** is dropped before anyone redeems it, and the title says so.
- **The browser's Back** shows a page as it was, with the player of that moment. A page that left through SIGN IN or RETURN TO BAR, or that has a hub visit, loads again then (`pageshow` with `persisted`).
- The account's name and whether it is a guest come from `init().account`. An older hub does not send it, and the rule for `usn` above applies.

`net-hub.js` (the client of the server match) is fetched on the title once the hub is ready, or by the first hub button, and is no startup script any more: this feature's code took its place in the size budget. A JOIN that comes before it, as after a reload, keeps the join dialog open with "Opening the server room…" until the file is there; CANCEL ends it.

**When the session ends** (`onSessionState`), the title, the crew board or the stage select shows the hub's own words and SIGN IN, never a run. A new server match asks for the sign-in first, because it could pay nothing. The words are `SESSION_ENDED_TEXT[state.ended]`: `saved`, `device`, or `loaded` for a page that loaded after the sign-out. For `saved` the panel first waits for the player's last save (`progress.flush()`), and it says `device` when that did not arrive (`progress.sync()` is not `synced`).

| Reason | Progress | Server match |
|---|---|---|
| `expired`, `superseded`, `closed` | stays attached to the player, and saves go on | goes on under the same player |
| `signed_out` | nothing more goes to the hub. What is played stays on this device under the same player, and their next sign-in brings it to the hub. A page that loads after the sign-out is this browser's own | goes on until its connection is lost |

## Items (SDK 0.17)

ITEMS is in the title menu and the pause menu on a hub with `items.v1`, and for a player without a session, whom it asks to sign in. `public/js/items-panel.js` has the screen and the looks. It loads late: by the menu, or by itself for a player who already wears something. A player who went back into the fight before it was there is not interrupted. Only the player who opened the screen drives it.

| Item | Slot | What this game draws |
|---|---|---|
| Kennel Pup (`pet_kennel_pup`) | `pet` | a small dog that runs after the Sproto, drawn on the floor before everything else |
| Warlock Robe (`duel_warlock_robe`) | `outfit` | the fighter's own picture, dyed purple from the shoulders to the ankles; a pair has no room for it and shows none |
| The Gavel (`pb_gavel`, 18+) | `weapon` | a gavel in place of the weapon in hand, not longer than that weapon |
| Duelist (`fighter_duelist_title`) | `title` | text after the account's name, and on the ITEMS screen; it is chosen in the plaza |

- **Only the picture changes.** The simulation, the weapon id that picks poses and swing arcs, the camera and what is sent to other players never see an item. Only the first seat of this device wears them, on this screen alone. Looks stay on in a server match.
- **What is worn** comes with `init().worn`, so a run never waits for the inventory. Names, texts and "how to get it" come from the hub's catalog (`getInventory`). Nothing of it is stored in this game's progress.
- **18+.** Without the account's yes (`matureOk`, from the start of the session and again with every inventory answer) an 18+ item is neither listed nor drawn.
- **Failures.** The screen says when the hub did not answer and keeps the last list. It never shows an empty one for a failure. After the session ended it offers SIGN IN.
- All of it is drawn in code. No picture was added.
- Tests: `tests/items.test.js` and `tests/browser-items.cjs`, on the SDK's mock hub.

## Friends and party trips (SDK 0.17)

`public/js/party.js` does this for a signed-in player. It loads late: at once on a hub that lists `party.v1`, else after the title is up. A page without a hub visit, a guest and an offline page load nothing and ask nothing. The rules of a trip are the hub's and the SDK's (`socialFromSdk`, `runPartyArrival`); this page adds what the player sees.

- **Friends see "in Coop Battle"** by the SDK's heartbeat (every 45 s). It stops with the session, when the page leaves, and by itself on a hub without friends.
- **Coming with a party.** On a hub with `party.v1` the title does not listen until the hub has said whether there is a trip, for 6 s at most. After half a second a panel says what it waits for, with PLAY ALONE (Enter, Esc, controller or touch). On every other hub the title listens at once. The page sends `protocol` and `fingerprint` of `net-hub.js`, gets a match id, and goes in with `joinMatch(matchId, device)`: a new connection each try, no code. It counts as there once the server has given it a place. Then the crew board is the normal one. It comes up unasked, so it listens after half a second: a press meant for the title is no READY.
- **An older hub.** When the hub refuses the versions and names its own, and `net-hub.js` can play on those (`speaks`), the page asks once more with them, as a hub room does. Otherwise the title says that this page is out of date.
- **The first device.** The place goes to the keyboard, or to the controller that was used last. The first press of another device takes it over, and a player who was ready stays ready.
- **PLAY ALONE** tells the hub, so nobody waits for this player. A room that answers after that is left again. A player who has begun a run by themselves counts as playing alone. A menu that is open is not closed: the page goes in when it is.
- **When it fails** the title is there with one line that says why (`WORDS` in `party.js`), and no code. Without a trip nothing is said.
- **A reload** goes back to the same places. A room that the player has left is remembered in `sessionStorage` (`sproto-coop-battle.party.v1`), and a reload does not go in again; "Rejoin" in the plaza does.
- **A connection that was lost for more than 15 s** ends the place in the room. The panel offers REJOIN, PRACTICE RUN and MAIN MENU, to touch, keys and controllers. REJOIN asks the hub for the way again, as a reload does, and takes the same devices. The other two leave the room.
- **The party goes to another game.** A strip on the title, the crew board and the stage select has GO and STAY HERE, and both are the last rows of the menus there. In a run only the pause menu has them. The strip never takes the focus or the selection, and a press in its first half second answers nothing. GO is RETURN TO BAR: it asks in a run, saves, and the plaza takes the player along. STAY HERE tells the hub.
- Questions about older rooms or progress on this device come after the arrival, never over it.
- Tests: `tests/party.test.js` and `tests/browser-party.cjs`, on the SDK's mock hub with rooms that run the game's own simulation.

## Return

Title, lobby, stage select, and a finished run (`gameover` / `victory`) return immediately. RETURN TO BAR is in every menu: the title, the pause menu, and the menu on the lobby and stage select (Tab, a pad's View, or the MENU box). A live run asks once. Attack, Enter or a second `B` confirms. Jump or Esc cancels. On a pad, A or Start confirms and B cancels. Pads reach the return from RETURN TO BAR on the title and in the pause menu (Start). The destination is the trusted hub URL plus `#from=sproto-coop-battle`:

- `play.<domain>` returns to `https://<domain>/hub/#from=sproto-coop-battle` (cross-origin, same site).
- Any other host returns to same-origin `/hub/#from=sproto-coop-battle`.
- A loopback page may use another loopback hub, such as `http://127.0.0.1:5173/hub/`.
- `?return=`, `javascript:`, and any other host are ignored.

Exit closes the practice socket, the audio context, and the page listeners, then calls `sdk.exit('return')`.

## Practice

Local play and the old relay are practice. The lobby says `PRACTICE — NO TICKETS`. Room messages stay `economy: "none"`. This client does not call `earnTickets` or `submitScore`, and its only `reportEvent` is the Marina Anchor report below. Banked writes from this page are 0.

## Marina Anchor Relic (SDK 0.6.4, told and kept since 0.17)

Clearing stage 1 (Tidebreak Marina, boss `01-marina-bront`, `stageIdx` 0) grants the `marina_anchor` Relic. God Mode counts, and so does a run started on stage 1 from stage select. It pays no Tickets and does not count toward the Four Lights.

- Banked runs (the hub's `sproto_coop` match) are granted on the server. `net-hub.js` reports nothing.
- Local, hosted and relay-guest runs report from the page. When the sim's `'clear'` event fires with `stageIdx` 0, `main.js` calls `CoopHub.session.reportStageClear(stageIdx, godMode, runId)`, which sends `reportEvent('coop.stage_clear', { stage: 1, godMode }, 'coop.stage_clear:1:<runId>')` once per run. The host and local roles watch `sim.events` in `hostStep`. A relay guest watches the snapshot's `ev` list with `si` 0 and `god` from the same snapshot, so each hub account on its own device earns its own Relic.
- Nothing is sent unless the hub opened the page (a redeemed `#t=` ticket or the saved hub session) and this device has a human in the run, so standalone play and runs without a human on this device report nothing. The run id is new for each `startGame` (local, host) and each run a guest enters (the relay passes on the host's run number, so this also holds for a guest that was away between two runs), so the key is unique per run and its body never changes.
- The report never throws into the game loop. What the player reads comes after the message already on the screen (`toastNext`), so "stage unlocked" stays:

| What happened | `reportStageClear` resolves | The player reads |
|---|---|---|
| The hub gave the Relic | `{ granted: 'marina_anchor' }` | The hub's "You earned Marina Anchor. Use it in …" (`announceEarned`). An older hub: `Relic: Marina Anchor` |
| Owned before | the answer without `granted` | Nothing |
| No answer: lost connection, timeout, HTTP error | `{ waits, had }` | "The hub did not answer. Your Marina Anchor is saved and will be sent again." Where the browser refuses storage: only "The hub did not answer." |
| The hub did answer, but not now (`rate_limited`, `too_soon`, `maintenance`) | `{ waits, had }` | "Your Marina Anchor is saved and will be sent again." With an SDK before 0.17: "The hub could not take your Marina Anchor yet. It is saved and will be sent again." Where the browser refuses storage: only the first sentence of that |
| The session is over (`session_closed`) | `{ waits, had }` | "Your Marina Anchor is saved. Sign in to receive it." Where the browser refuses storage: "Sign in to earn the Marina Anchor." |
| A final no from the hub | `null` | Nothing; it is logged |
| Opened on its own, or loaded after a sign-out | `null`; nothing is sent or stored | "Sign in to earn the Marina Anchor." |

- `had` is true when the player owns the Relic already; then nothing is said about waiting. The SDK's outbox keeps what waits, under the same key, and sends it when the player's next session starts. The game stores nothing itself, and a stage 1 clear from before the sign-in does not give the Relic.
- `waits` is the line for the player, in the words of `HubSDK.waitingText` once the SDK has it; `HubSDK.rewardWaits` says whether anything waits. It says "saved" only when the report is really in the SDK's outbox in IndexedDB (`isStored` looks for its key there). A browser that refuses storage leaves the SDK only this page's memory, and what waits there is gone with the page.
- In a banked run the page only reads: at the clear of stage 1 it calls `announceEarned` without a list, which asks the hub 2 and 6 seconds later what the account got. Guests win nothing there, so nothing is asked for them.
- Tests: `tests/anchor.test.js` (what is sent and kept) and `tests/browser-anchor.cjs` (what the player reads).

## Feedback window (SDK 0.7.0, screenshot fixed in 0.7.2)

Pressing **N twice** opens the hub's feedback window (`HubSDK.installFeedback`; behaviour in metaverse-hub `docs/feedback.md`). `public/js/feedback-link.js` is the game's adapter. `main.js` hands it the promise from `CoopHub.boot`, and it installs the window once, with `feedbackTransportFromSdk(CoopHub.session.sdk())`, only when the SDK loaded. Standalone play (no ticket, no saved hub session) never loads the SDK, so nothing is installed and N does nothing. Only signed-in hub accounts can send.

- **Pause.** Local play freezes: the adapter sets `app.frozen`, and while it is set `main.js` runs no sim step and reads no menu or pad input. `app.paused`, the pause menu and the screen are not touched, so closing the window restores exactly what was there (still paused, still in the menu, or playing). Host, guest and server (banked) play return `false`: the match keeps running, the window says so, and no server hold is taken.
- **Keys.** The SDK swallows key events in a window capture listener while the window is open, and the N key always. The game has no capture listeners of its own. Held keys are dropped (`Input.keys.clear()`) when the window opens and closes. Typing N in the join dialog's fields works as usual.
- **Context.** Stage (`01 Tidebreak Marina`), mode and role, the local player's position, character, weapon, health, lives, score and combo, the stage clock (`snap.t / 60`), and extras: screen, section (`play` / `clear` / ...), camera progress, waves done (local and host only, where this page runs the sim), boss name, phase and health, player and human counts, God Mode, and the content fingerprint. It reads the snapshot `drawGame` last drew (`app.view`), so every role reports the same way.
- **Version.** `0.1.0+<first 8 of the content fingerprint>`, read for each note, because `net-hub.js`, which has the fingerprint, loads after the window is installed. A note sent before that says `0.1.0`.
- **Screenshot.** The whole page as the player sees it, taken before the window appears. The adapter names the `#game` canvas, which the SDK copies directly; the title, lobby, HUD and pause menu are drawn on that canvas. Since SDK 0.7.2 the SDK also draws the page's HTML over it, which here is the JOIN ONLINE dialog and the crash panel. Before 0.7.2 only the canvas was copied, so a report sent with the join dialog open showed only the game behind it. The Google Fonts `<link>` in `index.html` carries `crossorigin="anonymous"` so Press Start 2P is drawn in the screenshot instead of a system font. `overlay` is left at its default (on). SDK 0.7.1's additive `tickets` field on `reportEvent` is not used here (the Marina Anchor pays no Tickets).
- **Errors.** The crash guard's distinct errors (`CrashGuard.onCrash`), newest last, up to ten.
- **Breadcrumbs.** `role_change`, `stage_start`, `wave_start`, `boss_start`, `boss_phase`, `player_down`, `stage_clear` and `run_end`, noted by `main.js` from the snapshot being drawn.
- **Pause menu.** Signed-in accounts get a SEND FEEDBACK item. It closes the menu for the screenshot and reopens it when the window closes.

The window uses the join dialog's look: Press Start 2P, `#14112a` panel, `#ffd23d` frame and accent, square corners.

## Progress per account (SDK 0.8.0)

Stage unlocks and the best run belong to whoever earned them. `Progress.createStore` (`public/js/progress.js`) is the game's one progress store, and every change goes through its `update`. The model: `unlocked` merges by max; `best` keeps the better run by an explicit order (a win, then the furthest stage, then the higher score, then the faster run; all four equal means the same record), so merging is commutative, associative and idempotent.

- **Owners.** `device` is play outside a hub session, under `sproto-coop-progress-v1` (the same key as before, so a browser's existing progress simply stays its device progress). `account` is the live hub player, account or guest: `sproto-coop-progress-v1@<playerId>` in the browser plus the player's cloud save (`save.get` / `save.put`). `pending` holds a hub visit's progress in memory until the player is known.
- **Startup.** `main.js` creates the store with `hubVisit: CoopHub.visitStarting()` (a `#t=` ticket or the saved hub session, the same test as the SDK's `hubVisitStarting`), so a hub visit shows empty progress until it resolves, never the device's.
- **The SDK loads only on a hub visit or on SIGN IN** (239 KB, and the page is at 30 startup requests). Until it loads, and on every visit without the hub, the store keeps the device copy and the pending hold itself, with the same key, model and merge as the SDK store's `device` owner. `hub-link.js` calls `progress.useSdk(HubSDK)` once the SDK has loaded; from then on `HubSDK.createProgressStore` does everything, taking over any progress held so far.
- **Lifecycle (hub-link.js).** A live session attaches the store to `live.playerId` (also when the profile did not load: the session is still that player's, and the cloud push retries). An account change in this tab (`checkSession`, swap) releases and re-attaches to the new player. A sign-out found on an open page keeps the player's own copy attached (see the table above). A page that loads after one, an expiry the SDK cannot explain (before 0.17), a takeover by another tab, a failed SDK load, a failed `init` and a visit with no session release the store to the device; pending progress then goes to the device. `leave` and `pagehide` send an account's unsynced progress as one keepalive save, but only after this tab has read the cloud copy once; anything not saved is merged again on the next visit. A failed or blocked `CoopHub.boot` resolves to `null` and the game starts on its own.
- **Slow SDK script.** `hub-link.js` takes the `#t=` ticket off the address bar before it loads the SDK, and hands it to the SDK once. If the script has not loaded after 10 s the visit goes on without the hub, with any progress kept in this browser.
- **Tabs.** `main.js` passes `storage` events through `progress.watches(key)` and `refresh()`.
- **Free play** is a setting (it can be switched off again), so it is not progress. It stays on this device under `sproto-coop-settings-v1`. A browser from before this change had it inside the progress record; `Progress.loadSettings` copies it from there once.
- **Import (SDK 0.17).** Until 0.17 device progress never reached an account. Now the game asks once, after a sign-in on the hub: "Add progress from this device to kenji? 4 stages, your best run." ADD IT merges the device's stages, cleared stages (`weaponClears`) and best run into the account, says "Adding your progress…" meanwhile and then how it went (`IMPORT_TEXT`); NOT MINE is remembered on this device; LATER asks again on the next visit, and it is chosen first. The question comes unasked, so it hears no key, button or tap for its first half second. The SDK decides when there is anything to ask (`progress.importOffer`): never for a guest, never when the cloud save could not be read, never for progress that another account took. Settings, story memory, Relics, items and Tickets never come along, an import reports nothing, and the device keeps its copy. The rules are `Progress.fromDevice`.
- The cloud save is under 100 bytes at its largest, far below `SAVE_MAX_BYTES` (16384). Saves never grant Relics, Tickets or items.
- Tests: `tests/account-progress.test.js` (account isolation, device progress never reaching an account by itself, 3,000 generated imports, a second device, pending wins, legacy data, save size, tabs, and the hub-link wiring against the real vendored SDK) and `tests/progress.test.js` (model and device store). `tests/hub-signin.test.js` and `tests/browser-hub-signin.cjs` play sign-in, import and every ending on the SDK's mock hub; `COOP_HUB_SDK` and `COOP_HUB_MOCK` name other files, to try the next SDK (`tests/hub-mock.cjs`).

## Hub status (updated 2026-11-08)

This page described phase C1. Since then:

- The hub's Bar cabinet lists Coop Battle next to Sproto Fighter and Sproto Arcade (metaverse-hub `apps/hub/src/realms/plaza/config.ts`), so the hub menu launches it.
- Banked play in the hub's `sproto_coop` match landed in C4 (`docs/coop-online.md`). Verified boss clears there pay 20 Tickets on the server (hub H3-C, migration `0041_coop_boss_receipt`; see `docs/coop-release.md`).

- The hub (from its `claude/fix-all-1201` release) sends each account a RECEIPT (opcode 20, `{t:'receipt', boss, status, tickets, reason, rewards:0}`) after its boss clear settles. `net-hub.js` shows it on the banked pay line: `paid` with 20 is `+20 TICKETS`, `already_claimed` is `ALREADY CLAIMED TODAY`, `capped` is `TICKET CAP REACHED, 0 TICKETS`, `not_paid` is `0 TICKETS`; anything else, and every run until a receipt arrives (or an older hub that sends none), stays on `TICKETS PAID BY SERVER, SEE BALANCE`. A new run clears it. The receipt is never added to anything: the number on screen is still `tickets.balance`, read again at the clear. A `receipt` or `rewards` field on any other message is still ignored.

Practice play on this page still pays nothing.
