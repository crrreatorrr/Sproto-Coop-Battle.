# Phone play

How touch play is built, what a phone loads, and how it comes back after a lost link. The controls themselves are described in [README.md](../README.md#controls).

Nothing here changes a fight or a message. Touch plays device `k1` with the same eight input bits as the keyboard, so the sim, the practice relay and the hub match see an ordinary keyboard seat. The pinned files, `net-hub.js`, `server/` and `vendor/` are untouched.

## Files

| File | Does |
|---|---|
| `public/js/touch.js` | The battle controls over the canvas, and TOUCH BUTTONS and TOUCH SIDES in the settings. Fetched only where a finger is used: before the title on a phone, else on the first touch |
| `public/js/input.js` | `Input.touch` turns the controls into made-up key codes of `k1`, so the send gate, latch and mute work as for keys |
| `public/js/phone.js` | Screen room without the notch and the browser's bars, GRAPHICS, screen kept on in a run and while waiting for other players online, no zoom or scroll in a run (a page that was zoomed in a menu can still be pinched back) |
| `public/js/comeback.js` | When to rejoin a relay room, what the panels say, and which room to offer after the browser reloaded the page |
| `public/js/pier.js`, `party-picker.js` | Menus for a small screen (`PierMenus.phone`), used by touch while the picture is under 2.2 times 640×360, so on every phone and tablet |

Menu buttons are real HTML buttons over the canvas (`#pier-actions`). Held upright, they are a visible list under the picture.

## Graphics levels

| | HIGH | MEDIUM | LOW |
|---|---|---|---|
| Canvas | up to 1280×720 | up to 1280×720 | 640×360 |
| High-resolution fighter art | every fighter | your own Sproto | none |
| The stage's boss, and the next stage | with the stage | later | later |
| Loaded when the first fight starts | 2.4 MB | 1.4 MB | 1.2 MB |
| Loaded after 60 s of stage 1, with 4 MB of sound | 7.6 MB | 6.9 MB | 6.4 MB |
| Decoded images at most | 84 MB | 69 MB | 59 MB |
| First fight ready after START STAGE, nothing loaded early | 19.9 s | 8.3 s | 5.8 s |

Measured once per level for the default party, in headless Chromium at 844×390 with the practice server; the last row on a simulated slow 4G link (1.6 Mbit/s). A phone fetches the party's art and the chosen stage while the player is still in the crew board and the stage select. With that, the wait on the same link was under 0.1 s on MEDIUM and LOW. Sprotos with their own large pages look clearly coarser on LOW, and as teammates on MEDIUM.

AUTO is HIGH on a computer. On a phone it is LOW with data saver, a 2G link or 2 GB of memory, HIGH with 8 GB, 8 cores and a 4G link, else MEDIUM. iPhones report none of these and get MEDIUM. AUTO goes down one level when a run stays slow, or when the browser threw the page away in the middle of a run.

On a computer the picture stays as it was: compared with the version before, six fixed scenes were the same pixel for pixel and the art was requested in the same order.

## The first-stage limit

The phone menus are part of the startup bundle, so the build now also minifies the scripts that `main.js` and `audio.js` fetch later (`ai.js`, `party-picker.js`, `items-panel.js`, `net-hub.js`, `touch.js`, `audio-engine.js`, `audio-events.js`) and the page's own CSS. The first stage stays under its 3 MiB limit and the base files under their 10.25 MiB limit; neither limit changed. `npm run check:budgets` prints the measured bytes, without and with `touch.js`.

## Coming back

| What happened | What the player sees |
|---|---|
| Run on the phone itself, other app in front | The pause menu, waiting |
| Guest in a relay room, link lost | A panel with the seconds left. The phone asks for the same room for 45 s, longer than the 25 s after which the relay frees a silent guest's place, and the host gives it the seat it had (below). If somebody else has it, the phone asks for another one by itself, also later when a full room gets a free seat. After 45 s without the room the join dialog opens with the code filled in |
| Guest that left a relay room by the menu, a reload or a failed join, and joins it again by hand | The seat it had, on every device (below) |
| Joining a relay room fails for a reason that can pass: no network, or a full room, which may still count this guest's own dead link for up to 25 s | The join dialog, with the code filled in and the reason |
| The host left, or the room is gone | The reason, on the title |
| Host of a relay room, away for more than 25 s | The relay has closed the room: the host is told, and a run goes on alone from the pause menu |
| Hub match, link lost | RECONNECTING while the server holds the seat (15 s), then PRACTICE RUN or MAIN MENU, and REJOIN by the same code and on the same controls as long as the server finds a room by its code, 10 minutes. Without other players the server ends a run up to about 40 s after the loss (25 s to notice the dead link, 15 s hold) and a lobby up to about 55 s after it (25 s, then 30 s empty). A friend may have joined since, and the phone cannot know. So a player who was alone reads THE ROOM MAY BE CLOSED, and REJOIN finds out |
| REJOIN or JOIN HUB while the phone has no network, the room is full or the server is closed for a moment | The join dialog, with the code filled in and the reason. Only a room that is gone or a match that has ended drops the code |
| Hub match, no word from the server for 8 s | NO SIGNAL FROM THE SERVER |
| Searching for a hub match, away for a while | The search is ended and the title says so |
| MAIN MENU or RETURN TO BAR during a run, in a hub match too | A question first, while the match goes on |
| The browser reloaded the page within 10 minutes | The join dialog, relay or hub, with the last code filled in |

**A relay guest gets its own seat back.** Every connection has a new id, so a guest also sends a random token when it joins, and the same one whenever it joins that room again (`createIdentity` in `comeback.js`): by itself, after MAIN MENU, a reload, the `?room=` link or a join that failed. The browser keeps the token of the last room that let it in, in `sessionStorage` for the tab and in `localStorage` for a link that opens a new tab. Tabs tell each other over a `BroadcastChannel` which token is in use, so two tabs, or a copied one, stay two guests. A token that is in use is asked for again at JOIN: once the first tab is closed, the second one is the same guest. The relay hands it to the host in the `peer` message and to nobody else; no lobby or snapshot holds it. The host (`guestBook` in `net.js`) moves the seats of that token to the new id: a seat the relay still counts as taken is moved, not doubled, and one the CPU plays meanwhile is the same Sproto with what is left of its lives. If the CPU lost the last one, the guest still gets its own Sproto, is told that it is out, and plays again from the next stage, as everyone does. Others who join in between get another free seat as long as there is one; after 45 s the seat is as free as any other, and the guest gets it only if nobody has taken it. A controller that the browser hides after a reload, until one of its buttons is pressed, does not cost the seat. If it stays off, the next device that this guest presses ATTACK or JOIN on takes over the seat. Snapshots also carry the number of the host's run, so a guest that comes back into another run starts a new run id (`coop-hub.md`, Relic report). The relay has to be of the same version: an older one drops both fields, and a guest then gets any free seat.

Party travel can use the same entry as the menus: `enterRoom({ kind: 'hub' | 'practice', code, name })` in `main.js`. It resolves to true when the join went out (relay) or went through (hub), and to false when it failed and the player has been told.

## Tests

`npm test` has `touch.test.js`, `phone.test.js` and `comeback.test.js`. `npm run test:browser` plays with several fingers at phone sizes: `browser-touch.cjs` (battle controls), `browser-phone-menus.cjs` (every menu and the join dialog), `browser-phone.cjs` (graphics, loading, zoom, notch), `browser-comeback.cjs` (lost links) and `browser-phone-online.cjs` (four phones in one relay room and one hub room: join, fight, revive, leave). The last two take the part to run as an argument, and most save pictures to the folder in `SHOTS_DIR`.

These run in desktop Chromium with an emulated phone. A real iPhone and a real Android phone still have to be tried: Safari's own gestures, the keyboard over the room code, the notch, sound after a lock, and heat over a long run.
