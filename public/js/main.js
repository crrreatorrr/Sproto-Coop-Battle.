// Sproto Coop Battle — app shell: title, lobby (local / host / guest), game loop and netcode glue.
(function () {
'use strict';
const S = Sim, R = Render, I = Input, A = Audio2, M = MANIFEST, P = Progress, PH = Phone, CB = Comeback;
const cv = document.getElementById('game'), g = cv.getContext('2d');
g.imageSmoothingEnabled = false;
const STEP = 1000 / 60;
// A retired fighter keeps its place in the list, for saved runs. net-hub.js has the same rule for a server match.
const localFids = M.fighters.map((f, i) => i).filter(i => !['aktree', 'solanadelray'].includes(M.fighters[i].id));
function playableFids() {
  return app.role === 'banked' ? (app.authority?.view().playableFids || localFids) : localFids;
}
// crash.js (loaded first) counts uncaught errors and opens the "Something broke" panel.
const C = window.CrashGuard, crash = C.guard;
// feedback-link.js: the hub's feedback window (N twice). Absent or not installed, these do nothing.
const F = window.CoopFeedback || null;
const crumb = (type, data) => { if (F) F.breadcrumb(type, data); };

const app = {
  screen: 'loading', role: 'local', net: null, myId: 0, code: '', msg: '', msgT: 0, msgNext: [],
  slots: [], sim: null, snap: null, prevSnap: null, snapAt: 0, snapGap: 33,
  roster: null,
  menu: 0, stageSel: 0, remote: Net.remoteInputs(), guestNames: {}, guests: Net.guestBook(), lobbyDirty: true, paused: false, acc: 0, last: 0, sendTick: 0, pendingEv: [], t: 0,
  hub: { kind: 'offline', label: 'OFFLINE', balance: null, confirming: false, message: '' },
  pauseMenu: null, // pause menu while open: { dev: pad id or 'keys', sel, held }
  joinCursor: 0,
  runId: '', // one id per local/hosted run, or per relay run a guest watches; keys the Relic report
  runNo: 0, hostRun: 0, // a host counts its runs; hostRun is the one a guest last saw
  token: '', greet: 0, // how the host knows this guest again; since when it is back, until it has seen its seat
  hubRoom: { code: '', since: 0 }, // when this device first saw its server room
  leftSeat: '', // 'id:seat' that a guest of this host gave up last
  hubBack: null, // { code, devs }: the server room that was lost, and the devices that played there
  killLatch: null, // { run, si, out }: was this device's account out when the stage's boss fell
  // Stage unlocks and the best run, owned by the live hub player or by this browser (audio.js).
  // A hub visit holds them in memory until hub-link.js knows the player. Change them only through
  // progress.update. Free play is a setting and stays on this device.
  progress: P.createStore({ hubVisit: !!(window.CoopHub && window.CoopHub.visitStarting()) }),
  settings: P.loadSettings(),
  summary: null, godSeen: false, // end-of-run panel for the run on screen
  frozen: false, // the feedback window is open over local play: no sim step, no menu input
  view: null, // the snapshot drawGame last drew, for the feedback note's context
  controls: null, // controller settings while open: { dev, screen, tab, row, cap, msg }
  confirmMain: false, // "leave the run for the main menu?" over the pause menu; 'signin': to sign in
  panel: null, panelSel: 0, panelAt: 0, endedSeen: '', // the hub's question on screen (hubPanel)
  items: null, // the ITEMS screen while open: { dev, screen, sel } (items-panel.js)
  trip: null, card: null, cardAt: 0, // came with a party: { since, listed, known, over }; the party goes on: party.js card()
  autoSeat: '', // the device that a party's room gave a place by itself, until somebody presses something
  roomAt: -Infinity, // when that room came up
  fsCalls: 0, mouseAt: -Infinity,
};
function defaultSlots() {
  return S.partySlots(M).map(seat => ({ ...seat, owner: 0, dev: '', label: '' }));
}
app.slots = defaultSlots();
// Static hosts without the relay server set window.SPROTO_OFFLINE: only local play is offered.
// LOCAL / HOST / JOIN keep their original indexes. Hub items sit between them and the Bar return.
const MENU = (window.SPROTO_OFFLINE ? ['LOCAL PLAY'] : ['LOCAL PLAY', 'HOST ONLINE', 'JOIN ONLINE']).concat(['HUB QUICK', 'HUB ROOM', 'JOIN HUB', 'RETURN TO BAR']);
const fname = fid => M.fighters[fid].name;
// msgT counts 60ths of a second, whatever the screen's refresh rate.
function toast(s) { app.msg = s; app.msgT = 240; say(s); }
// After the message on screen, not in its place; its sound comes with it.
function toastNext(s, sound) { if (app.msgT > 0 && app.msg) app.msgNext.push([s, sound]); else { toast(s); if (sound) sfx(sound); } }
// Canvas text a screen reader should hear: messages, briefing pages and cutscene cards.
const liveText = document.getElementById('live');
function say(s) { if (liveText && liveText.textContent !== s) liveText.textContent = s; }
const calm = window.matchMedia ? matchMedia('(prefers-reduced-motion: reduce)') : { matches: false };
// All sound goes through snd (false when Audio2 lacks the method) and menu reads through aud: a
// throw never reaches a step or a frame, and gameplay never branches on either. sfx: Audio2.ui names.
function snd(fn, ...args) { try { if (!A[fn]) return false; A[fn](...args); } catch (err) { /* sound only */ } return true; }
function aud(fn, ...args) { try { return A[fn] ? A[fn](...args) : undefined; } catch (err) { return undefined; } }
const sfx = n => snd('ui', n);
function storyQuery() {
  if (!window.Story) return { story: false, hubStory: false, warrant: false };
  if (!app.storyQuery) app.storyQuery = window.Story.enabledFromQuery(location.search);
  return app.storyQuery;
}
function noteLobby() {
  if (!window.Story || !storyQuery().story || app.lobbyNoted) return;
  app.lobbyNoted = true;
  toast(window.Story.lobbyLine());
}
function noteHue() {
  if (!window.Story || !storyQuery().story || app.hueNoted) return;
  const ids = app.slots.map(s => s.fid);
  if (ids.some((fid, i) => ids.indexOf(fid) !== i)) { app.hueNoted = true; toast(window.Story.hueLine()); }
}
function openBriefing(done) {
  const Story = window.Story;
  // Playwright sets navigator.webdriver. Those runs start straight away; a person
  // still gets the pre-fight page, and the in-run lines play either way.
  if (!Story || !storyQuery().story || app.briefSeen || navigator.webdriver) { done(); return; }
  const humans = app.slots.filter(s => !cpuSeat(s)).length;
  app.brief = Story.briefingFor({ story: true, solo: humans <= 1, mid: app.role !== 'banked' && app.stageSel > 0 });
  if (!app.brief) { done(); return; }
  app.briefAfter = done;
  app.screen = 'brief';
}
function closeBrief(cancel) {
  const done = app.briefAfter;
  app.brief = null;
  app.briefAfter = null;
  // Back to the screen the briefing covered: the run may still have to load, or fail to and be retried.
  app.screen = app.role === 'banked' ? 'lobby' : 'stages';
  if (cancel) { sfx('back'); return; }
  app.briefSeen = true;
  if (done) done();
}
function ensureStory(startStage) {
  const Story = window.Story;
  if (!Story) return;
  if (!app.runId) app.runId = newRunId();
  if (app.story && app.story.runKey === app.runId) return;
  const q = storyQuery();
  app.story = Story.createRun({ story: q.story, hubStory: q.hubStory, startStage: startStage | 0, warrant: q.warrant, persist: true });
  app.story.runKey = app.runId;
}
function noteStory(snap) {
  try { noteStoryNow(snap); } catch (err) { console.warn('[story]', err); }
}
function noteStoryNow(snap) {
  const Story = window.Story;
  if (!Story || !snap) return;
  ensureStory(app.story && app.story.runKey === app.runId ? app.story.startStage : (snap.si | 0));
  if (!app.story) return;
  app.storyView = Story.feed(app.story, snap);
  (app.storyView.relics || []).forEach(relic => { if (relic.toast) { toast(relic.toast); sfx('reward'); } });
}
function wrapStory(text, size, width) {
  const words = String(text || '').split(' ');
  const lines = [];
  let cur = '';
  g.font = Math.round(size) + 'px ' + R.FONT;
  words.forEach(word => {
    const next = cur ? cur + ' ' + word : word;
    if (cur && g.measureText(next).width > width) { lines.push(cur); cur = word; }
    else cur = next;
  });
  if (cur) lines.push(cur);
  return lines.slice(0, 5);
}
const newRunId = () => Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 10);
// Marina Anchor Relic: a stage 1 clear in local, hosted or relay play is reported once per run
// through the hub link, only when the hub opened this page and this device has a human in the run.
// No Tickets. Banked runs never get here: the hub's server grants the Relic for them.
// A player who was out when the boss fell gets no report for that clear: the same rule as the
// sim's per-encounter `out` latch (net-protocol.js latchKill / participationFacts). At the first
// moment the boss is dead (the 'bossdown' event, or the 'clear' itself if that was missed), this
// device's account is out when none of its seats is anything but 'dead'. A downed seat is not out.
// The run is not marked reported, so a later stage 1 clear where they were not out still reports.
const mySeat = () => app.role === 'guest' ? s => s.ctrl === 'remote' && s.owner === app.myId : s => s.ctrl === 'local';
function latchKill(stageIdx, players) {
  const k = app.killLatch;
  if (k && k.run === app.runId && k.si === stageIdx) return;
  const mine = mySeat();
  const standing = (players || []).some((p, i) => {
    const slot = app.slots[p.slot != null ? p.slot : p.s != null ? p.s : i];
    return slot && mine(slot) && p.st !== 'dead';
  });
  app.killLatch = { run: app.runId, si: stageIdx, out: !standing };
}
function stageClear(stageIdx, god, players) {
  const hub = window.CoopHub && window.CoopHub.session;
  if (!hub || !hub.reportStageClear || app.role === 'banked' || !app.runId) return;
  const mine = mySeat();
  if (!app.slots.some(mine)) return;
  latchKill(stageIdx, players);
  if (app.killLatch.out) return;
  try {
    hub.reportStageClear(stageIdx, !!god, app.runId).then(r => {
      if (r && r.granted === 'marina_anchor') sayEarned(hub, ['marina_anchor']);
      else if (r && r.waits && !r.had) toastNext(r.waits);
      else if (!r && stageIdx === 0 && hub.state.kind === 'offline' && hub.canSignIn()) toastNext('Sign in to earn the Marina Anchor.');
    });
  } catch (err) { console.warn('[hub] stage clear report failed', err); }
}
// "You earned X. Use it in …" in the hub's words; an older hub has none, and the Relic's name must do.
function sayEarned(hub, granted) {
  let said = false;
  hub.announceEarned(({ text }) => { said = true; toastNext(text, 'reward'); }, granted).then(() => { if (granted && !said) toastNext('Relic: Marina Anchor', 'reward'); });
}

// ---------- canvas sizing and full screen ----------
// The 640x360 canvas fills the window at the largest scale that fits; the spare bars show the page
// background. Pixels stay square (no stretch) and nothing is cropped.
function fit() {
  const room = PH.room(), k = Math.min(room.w / S.W, room.h / S.H);
  PH.setScale(k);
  // Keep gameplay coordinates at 640×360, but show the extra source pixels on larger displays.
  const density = PH.density(k);
  if (cv.width !== S.W * density) {
    cv.width = S.W * density; cv.height = S.H * density;
  }
  cv.style.width = Math.floor(S.W * k) + 'px'; cv.style.height = Math.floor(S.H * k) + 'px';
}
addEventListener('resize', fit); fit();
// FULL SCREEN in every menu. Keys and clicks call this from their own event handler (see fsKey
// and the canvas click); a pad press comes from the frame loop, which a browser may refuse.
const fsAvail = () => !!document.fullscreenEnabled;
const fsLabel = () => 'FULL SCREEN: ' + (document.fullscreenElement ? 'ON' : 'OFF');
let fsLeftAt = -Infinity; // when the page last left full screen (Esc, F11 or the menu)
function toggleFullscreen() {
  app.fsCalls++; sfx('toggle');
  app.fsActive = navigator.userActivation ? navigator.userActivation.isActive : null;
  const refused = () => toast('Full screen was refused. Try a key, a click or F11.');
  try {
    const job = document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen();
    if (job && job.catch) job.catch(refused);
  } catch (err) { refused(); }
}
document.addEventListener('fullscreenchange', () => { if (!document.fullscreenElement) fsLeftAt = performance.now(); fit(); });
// Items every menu shares, after its own. SIGN IN comes last: it may appear while a menu is open.
const sharedItems = () => ['CONTROLLER SETTINGS'].concat(fsAvail() ? [fsLabel()] : []);
const hubSession = () => (window.CoopHub && window.CoopHub.session) || null;
// ITEMS also for a player without a session, whom it asks to sign in; not on a hub that has none.
const SIGN_INS = ['SIGN IN', 'CREATE ACCOUNT']; // the same way to the hub; a guest whose session is on has none yet
function hubItems() {
  const s = hubSession();
  if (!s || !s.state.ready) return [];
  const sign = s.canSignIn() && SIGN_INS[s.state.kind === 'guest' && !s.state.ended ? 1 : 0];
  const live = s.state.kind === 'account' || s.state.kind === 'guest';
  return [(live ? s.state.items : sign) && 'ITEMS', sign].filter(Boolean);
}
const titleItems = () => MENU.concat(['SETTINGS'], sharedItems(), hubItems(), cardItems());

// ---------- mouse ----------
// Canvas menus register clickable boxes while they draw; a dialog drawn on top clears the ones
// under it (modal), so only what is visible on top answers the mouse.
const hits = [];
const hit = (x, y, w, h, act, hover, label) => hits.push({ x, y, w, h, act, hover, label });
const modal = () => { hits.length = 0; };
function hitAt(e) {
  const r = cv.getBoundingClientRect(), x = (e.clientX - r.left) * S.W / r.width, y = (e.clientY - r.top) * S.H / r.height;
  for (let i = hits.length - 1; i >= 0; i--) { const h = hits[i]; if (x >= h.x && x < h.x + h.w && y >= h.y && y < h.y + h.h) return h; }
  return null;
}
cv.addEventListener('click', e => { if (app.frozen || roomIsNew()) return; const h = hitAt(e); if (h) { snd('ensure'); h.act(); } });
cv.addEventListener('mousemove', e => {
  app.mouseAt = performance.now();
  const h = app.frozen ? null : hitAt(e);
  if (h && h.hover) h.hover();
  cv.style.cursor = h ? 'pointer' : '';
});

// ---------- slots ----------
// Native controls mirror the visible canvas targets. The canvas owns directional navigation,
// while these controls provide named actions for assistive technology and larger portrait targets.
const actionPanel = document.getElementById('pier-actions');
let actionKey = '',
  actionHits = [];
// The buttons stay as they were pressed until the click of that press has run. The first finger after a
// key brings the touch layout, and online a menu can change at any time: both would lose the tap.
let press = null; // { screen, until }
if (actionPanel) {
  actionPanel.addEventListener('pointerdown', () => { press = { screen: app.screen, until: Infinity }; });
  addEventListener('pointerup', () => { if (press) press.until = performance.now() + 400; });
  for (const type of ['pointercancel', 'blur']) addEventListener(type, () => { press = null; });
}
function syncActions() {
  if (press && press.screen === app.screen && !app.frozen && performance.now() < press.until) return;
  press = null;
  actionHits = app.frozen || app.screen === 'join' ? [] : hits.filter((h) => h.label);
  if (!actionPanel) return;
  const key = actionHits.map((h) => h.label + ':' + [h.x, h.y, h.w, h.h].join(',')).join('|');
  if (key === actionKey) return;
  const focus = document.activeElement;
  const previous = focus?.getAttribute('aria-label');
  const sameAction = (label) => label?.split(': ')[0]; // its value may have changed

  actionKey = key;
  actionPanel.replaceChildren();
  actionPanel.hidden = !actionHits.length;
  actionHits.forEach((h, i) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.textContent = h.label;
    b.setAttribute('aria-label', h.label);
    b.style.setProperty('--x', (h.x / S.W) * 100 + '%');
    b.style.setProperty('--y', (h.y / S.H) * 100 + '%');
    b.style.setProperty('--w', (h.w / S.W) * 100 + '%');
    b.style.setProperty('--h', (h.h / S.H) * 100 + '%');
    b.addEventListener('click', (e) => {
      press = null;
      if (!app.frozen && !roomIsNew() && actionHits[i]) {
        snd('ensure');
        actionHits[i].act();
      }
      if (e.detail) b.blur();
    });
    b.addEventListener('focus', () => actionHits[i]?.hover?.());
    b.addEventListener('pointerenter', (e) => {
      if (e.pointerType === 'mouse') actionHits[i]?.hover?.();
    });
    b.addEventListener('keydown', (e) => {
      if (e.code === 'Enter' || e.code === 'Space') {
        e.preventDefault();
        e.stopPropagation();
        I.swallow(e.code);
        if (!e.repeat) b.click();
      } else if (e.code === 'Tab') e.stopPropagation();
      else if (e.code.startsWith('Arrow')) b.blur();
    });
    actionPanel.append(b);
    if (previous && sameAction(previous) === sameAction(h.label)) b.focus({ preventScroll: true });
  });
}

const cpuSeat = s => s.ctrl === 'cpu' || s.ctrl === 'none';
// The owner value of the seats played on this device.
const ownerId = () => (app.role === 'guest' ? app.myId : app.role === 'banked' && app.authority ? app.authority.accountId() : 0);
function slotOf(owner, dev) { return app.slots.findIndex(s => !cpuSeat(s) && s.owner === owner && s.dev === dev); }
const byTouch = dev => PH.touch() && dev === 'k1'; // a finger plays the WASD side: no key names for it
function claimSlot(ctrl, owner, dev) {
  if (slotOf(owner, dev) >= 0) return -1;
  // In a local run a new device first takes over the seat of a pad that went away.
  const lost = app.sim && app.role === 'local' ? app.slots.findIndex(s => s.ctrl === 'local' && padGone(s.dev)) : -1;
  if (lost >= 0) {
    Object.assign(app.slots[lost], { dev, label: I.DEVICE_NAMES[dev] });
    sfx('join'); toast(`${byTouch(dev) ? 'You' : I.DEVICE_NAMES[dev]} took over P${lost + 1}`);
    return lost;
  }
  // A living Sproto first, and a seat that no guest is still to come back to before one that is waited for.
  // Of equal ones the seat that this guest has just left, for another device.
  const free = [0, 1, 2, 3].filter(i => cpuSeat(app.slots[i])), rank = i => (!app.sim || S.alive(app.sim.players[i]) ? 0 : 2) + (owner && app.leftSeat === owner + ':' + i ? -0.5 : app.guests.awaited(i) ? 1 : 0);
  const i = free.length ? free.reduce((best, next) => (rank(next) < rank(best) ? next : best)) : -1;
  if (i < 0) return -1;
  takeSeat(i, ctrl, owner, dev);
  sfx('join');
  toast(`P${i + 1} joined` + (ctrl === 'remote' ? ` (${app.guestNames[owner] || 'online'})` : byTouch(dev) ? '' : ` (${I.DEVICE_NAMES[dev]})`));
  return i;
}
function takeSeat(i, ctrl, owner, dev) {
  Object.assign(app.slots[i], { ctrl, owner, dev, label: ctrl === 'remote' ? (app.guestNames[owner] || 'Online') + ' · ' + (I.DEVICE_NAMES[dev] || dev) : I.DEVICE_NAMES[dev] });
  // A drop-in after the stage's human count was taken grows what is left of the stage to match.
  if (app.sim) { S.seatIn(app.sim, i, { ctrl, owner }); S.rescaleHumans(app.sim); }
  app.lobbyDirty = true;
}
// A guest is back on a new link: its own seats go to its new id, unless somebody else took one.
function giveBack(id, was) {
  app.remote.drop(was.id);
  for (const { i, dev } of was.seats) {
    const s = app.slots[i];
    if (cpuSeat(s) || (s.ctrl === 'remote' && s.owner === was.id)) takeSeat(i, 'remote', id, dev);
  }
}
function nextCrewDevice() {
  if (!app.slots.some(cpuSeat) && !hiddenPads().length) return null;
  const owner = app.role === 'guest' ? app.myId : app.role === 'banked' ? app.authority?.accountId() : 0;
  return I.devices().find((d) => slotOf(owner, d) < 0) || null;
}
function claimCrewDevice(dev) {
  if (dev !== nextCrewDevice()) return;
  if (app.role === 'banked') app.authority?.claim(dev);
  else if (app.role === 'guest') wantSeat(dev);
  else claimSlot('local', 0, dev);
}
// This guest's seats on a pad that the page has not seen since a reload. It may be off for good, so
// another device of this guest takes its place: one player, one seat.
const hiddenPads = () => (app.role === 'guest' ? mySeats().map(i => app.slots[i].dev).filter(dev => I.isPad(dev) && !seenPads.has(dev)) : []);
function wantSeat(dev) {
  if (!app.net) return;
  hiddenPads().forEach(pad => app.net.send({ t: 'leave', dev: pad }));
  app.net.send({ t: 'want', dev });
}
function releaseCrewSeat(i) {
  const seat = app.slots[i];
  if (!seat || cpuSeat(seat) || !canEditSeat(seat)) return;
  sfx('leave');
  if (app.role === 'banked') app.authority?.release(seat.dev);
  else if (app.role === 'guest') app.net?.send({ t: 'leave', dev: seat.dev });
  else releaseSlot(i);
}

const padGone = dev => I.isPad(dev) && I.devices().indexOf(dev) < 0;
function releaseSlot(i) {
  Object.assign(app.slots[i], { ctrl: 'cpu', owner: 0, dev: '', label: '' });
  if (app.sim) S.seatOut(app.sim, i);
  app.lobbyDirty = true;
}
const weaponTier = () => P.weaponTier(app.progress.get());
function tierForSlot(s) {
  if (app.role !== 'banked') return weaponTier();
  const own = app.authority && app.slots.find(row => !cpuSeat(row) && row.owner === app.authority.accountId());
  return s.weaponTier || (own && own.weaponTier) || 1;
}
function canEditSeat(s) {
  if (!s) return false;
  if (cpuSeat(s)) {
    if (app.role === 'banked') return !!(app.authority && app.authority.view().canEditCpu);
    return app.role !== 'guest';
  }
  if (app.role === 'guest') return s.ctrl === 'remote' && s.owner === app.myId;
  if (app.role === 'banked') return !!(app.authority && s.owner === app.authority.accountId() && s.dev);
  return s.ctrl === 'local';
}
function applyLobbyPick(i, key, value, tier) {
  const s = app.slots[i];
  if (key === 'fid' && playableFids().includes(value)) { s.fid = value; s.picked = cpuSeat(s); } // the story cast keeps a CPU fighter the player chose
  else if (key === 'classId' && S.CLASSES.some(role => role.id === value)) {
    s.classId = value;
    s.weapon = S.weaponFor(value, s.weapon, tier);
  } else if (key === 'weapon' && S.weaponChoices(S.classOf(s).id, tier).includes(value)) s.weapon = value;
  else return;
  app.lobbyDirty = true;
}
function nextLobbyPick(s, key, d, tier) {
  const role = S.classOf(s);
  const next = (list, value) => list[(Math.max(0, list.indexOf(value)) + d + list.length) % list.length];
  if (key === 'fid') return next(playableFids(), s.fid);
  if (key === 'classId') return next(S.CLASSES, role).id;
  if (key === 'weapon') return next(S.weaponChoices(role.id, tier), s.weapon);
}
function cycle(i, key, d, tier) {
  applyLobbyPick(i, key, nextLobbyPick(app.slots[i], key, d, tier), tier);
  if (key === 'fid') noteHue();
}
function selectFighter(i, fid) {
  const s = app.slots[i];
  if (!canEditSeat(s) || !playableFids().includes(fid)) return;
  sfx('confirm');
  if (app.role === 'banked') {
    if (cpuSeat(s)) app.authority.pickCpu(i, 'fid', fid);
    else app.authority.pick(s.dev, 'fid', fid);
  } else if (app.role === 'guest') app.net?.send({ t: 'pick', dev: s.dev, key: 'fid', fid });
  else applyLobbyPick(i, 'fid', fid, tierForSlot(s));
}
function pickLobby(i, key, d) {
  const s = app.slots[i];
  if (!canEditSeat(s)) return;
  sfx('move');
  const tier = tierForSlot(s);
  if (app.role === 'banked' && app.authority) {
    if (cpuSeat(s)) app.authority.pickCpu(i, key, nextLobbyPick(s, key, d, tier));
    else app.authority.cycle(s.dev, key, d, tier);
  } else if (app.role === 'guest') app.net?.send({ t: 'pick', dev: s.dev, key, d, tier });
  else cycle(i, key, d, tier);
}

// ---------- networking ----------
// One relay connection at a time. A connection that was left can still close, fail or deliver a
// message a round trip later, so its events count only while it is the current one.
function openLink(on) {
  closeLink();
  const mine = fn => (...args) => { if (app.net === link) fn(...args); };
  const link = Net.connect({ open: mine(on.open), message: mine(on.message), error: mine(on.error), close: mine(on.close) });
  app.net = link;
}
function closeLink() {
  const link = app.net;
  app.net = null;
  if (link) link.close();
}
function dropLink() {
  closeLink();
  rejoin.stop(); lostSeats.clear();
  app.code = ''; app.hostChoosing = null; app.inRoom = false; app.heardAt = app.wakeBy = 0; app.remote.clear();
  app.guests.clear(); me.left(); app.token = ''; app.greet = 0; app.hostRun = 0;
}
// The connection is of no use: back to the title with the reason.
function linkFailed(why) {
  dropLink();
  app.role = 'local'; app.screen = 'title'; app.snap = null; app.slots = defaultSlots();
  closePauseMenu();
  toast(why); sfx('error');
}
function hostLost() {
  toast('Disconnected from server — playing locally'); sfx('disconnect');
  // No guest can reach this host any more: hand their seats to the CPU.
  app.slots.forEach((s, i) => { if (s.ctrl === 'remote') releaseSlot(i); });
  dropLink(); // the room is gone with the server
  app.role = 'local';
  // On a phone this mostly shows on coming back to it: hold the run until the player is ready.
  if (!runLive()) return;
  if (PH.touch()) openPauseMenu('keys');
  if (app.pauseMenu) { app.pauseMenu.lost = 'ROOM'; app.paused = true; } // also a menu that was open already
}
function hostOnline() {
  dropLink();
  openLink({
    open: n => n.send({ t: 'host' }),
    message: onHostMessage,
    error: linkFailed,
    close: hostLost,
  });
  app.msg = 'Connecting…'; app.msgT = 9999;
  app.role = 'host'; app.screen = 'lobby'; app.slots = defaultSlots();
}
function onHostMessage(m) {
  if (m.t === 'room') { app.code = m.code; app.myId = m.id; toast('Room ' + m.code + ' — share this code'); sfx('connect'); app.lobbyDirty = true; }
  else if (m.t === 'error') linkFailed(m.error); // no room was opened
  else if (m.t === 'peer') {
    app.guestNames[m.id] = m.name;
    const was = app.guests.arrive(m.id, m.token, app.slots);
    if (was) giveBack(m.id, was);
    toast(m.name + (was ? ' is back' : ' connected')); sfx('connect'); app.lobbyDirty = true;
  }
  else if (m.t === 'left') {
    const gone = app.guests.leave(m.id, app.slots);
    app.remote.drop(m.id);
    app.slots.forEach((s, i) => { if (s.ctrl === 'remote' && s.owner === m.id) releaseSlot(i); });
    if (!gone) return; // only the old link of a guest that is back
    toast((app.guestNames[m.id] || 'Guest') + ' left'); sfx('disconnect');
  }
  else if (m.t === 'want') claimSlot('remote', m.from, String(m.dev));
  else if (m.t === 'leave') { const i = slotOf(m.from, String(m.dev)); if (i >= 0 && (app.screen === 'lobby' || app.screen === 'game')) { releaseSlot(i); app.leftSeat = m.from + ':' + i; sfx('leave'); } }
  else if (m.t === 'pick') {
    const i = slotOf(m.from, String(m.dev));
    if (i >= 0 && app.screen === 'lobby') {
      if (m.key === 'fid' && m.fid !== undefined) applyLobbyPick(i, 'fid', m.fid, 1);
      else cycle(i, m.key, m.d, m.tier || 1);
    }
  }
  else if (m.t === 'in') app.remote.set(m.from, m.inp, performance.now());
  else if (m.t === 'god' && app.sim) S.toggleGod(app.sim);
}
function guestLink(code, name) {
  openLink({
    open: n => n.send({ t: 'join', code, name, token: app.token }),
    message: onGuestMessage,
    error: guestLinkFailed,
    close: () => guestLinkFailed('Connection closed'),
  });
}
// A guest whose link drops goes back into the same room by itself (comeback.js). The host knows it by
// its token and gives it the seats it had; they are asked for as well, in case somebody took one.
const rejoin = CB.createRejoin({ join: room => guestLink(room.code, room.name), gaveUp: noRoom });
function guestLinkFailed(why) {
  if (rejoin.room) { closeLink(); rejoin.failed(why); }
  else if (app.inRoom && why === 'Connection closed') startRejoin();
  else noRoom(why);
}
// No way in. For a reason that can pass, such as a room that still counts this guest's dead link, the
// join dialog keeps the code.
function noRoom(why) {
  const code = app.code;
  linkFailed(why);
  if (CB.RETRY.test(why || '')) tryLater('practice', code, why);
}
// Devices whose seats went with an old link. The host may be asleep, or the old link may still hold
// the seat for up to 25 s, so they are asked for until a lobby or snapshot shows them seated.
const lostSeats = new Set();
let askedAt = 0;
function askSeats(now, wait = 1500) {
  for (const dev of lostSeats) if (slotOf(app.myId, dev) >= 0) lostSeats.delete(dev);
  if (!lostSeats.size || now - askedAt < wait || !app.net) return;
  if (wait && !app.slots.some(cpuSeat)) return;
  askedAt = now;
  for (const dev of lostSeats) app.net.send({ t: 'want', dev });
}
function startRejoin() {
  if (rejoin.room) return;
  for (const seat of app.slots.filter(mySeat())) lostSeats.add(seat.dev);
  closeLink();
  app.wakeBy = 0;
  sfx('disconnect');
  rejoin.start({ code: app.code, name: app.guestName });
}
// This guest's token for each room it goes back to, also by hand (comeback.js).
const me = CB.createIdentity(Net.newToken);
function joinOnline(code, name) {
  dropLink();
  app.greet = me.knows(code) ? 1 : 0;
  app.token = me.token(code);
  guestLink(code, name);
  app.guestName = name;
  app.role = 'guest'; app.screen = 'lobby'; app.code = code; app.slots = defaultSlots(); app.msg = 'Joining ' + code + '…'; app.msgT = 9999;
  app.snap = app.prevSnap = null; app.played = null;
}
const KNOWN = { fighters: M.fighters.length, bosses: M.bosses.length, weapons: S.WEAPONS.length, foeWeapons: S.ENEMY_WEAPONS.length };
function onGuestMessage(m) {
  app.heardAt = performance.now(); app.wakeBy = 0;
  if (m.t === 'joined') {
    app.myId = m.id; app.inRoom = true; sfx('connect'); // first: the seats asked for next are this id's
    if (rejoin.done()) { app.back = true; app.greet = 1; askSeats(app.heardAt, 0); }
    me.joined(app.code, app.token);
    if (app.greet) { app.greet = app.heardAt; toast('Back in room ' + m.code); }
    else toast('Joined room ' + m.code + (PH.touch() ? '. Take a seat to play' : ' — press ATTACK to take a slot'));
  }
  else if (m.t === 'error') guestLinkFailed(m.error);
  else if (m.t === 'lobby') {
    if (!Net.slotsOk(m.slots, KNOWN)) return;
    app.slots = m.slots; app.screen = 'lobby'; app.hostChoosing = m.choosing ? m.sel : null;
    askSeats(app.heardAt);
    if (m.choosing) app.roster = null;
  }
  else if (m.t === 'snap') {
    if (!Net.snapshotOk(m.s, KNOWN) || (m.slots && !Net.slotsOk(m.slots, KNOWN))) return;
    app.prevSnap = app.snap; app.snap = m.s; const now = performance.now();
    app.snapGap = app.snapAt ? Math.min(100, Math.max(16, now - app.snapAt)) : 33; app.snapAt = now;
    // After a drop the host may be in another run already. An older relay does not pass the number
    // on: then only a clock that went back tells.
    const run = Number.isInteger(m.run) ? m.run : 0;
    const other = run && app.hostRun ? run !== app.hostRun : app.back && app.prevSnap && m.s.t < app.prevSnap.t;
    if (app.screen !== 'game' || other) app.runId = newRunId();
    app.hostRun = run;
    app.back = false;
    app.slots = m.slots || app.slots; app.screen = 'game';
    askSeats(now);
    // The CPU may have lost the Sproto's last life meanwhile. It is still this guest's own. And the
    // seat may be gone: somebody else has it, or the guest never had one.
    if (app.greet && m.s.mode !== 'gameover' && m.s.mode !== 'victory' && (mySeats().length || (now - app.greet > 3000 && !lostSeats.size && app.slots.some(cpuSeat)))) {
      app.greet = 0;
      if (!mySeats().length) { if (PH.touch()) toast('Take a seat to play'); }
      else if (mySeats().every(i => m.s.players[i].st === 'dead')) toast('Your Sproto is out. It is back at the next stage');
    }
    noteGuestPlay(m.s, now);
    for (const e of m.ev || []) { snd('event', e, m.s); if (e === 'bossdown') latchKill(m.s.si, m.s.players); if (e === 'clear' && guestEarned(m.s.si)) stageClear(m.s.si, m.s.god === 1, m.s.players); }
    noteStory(m.s);
    if (document.hidden) noteProgress(m.s, mySeats()); // no frame will draw this one
  }
}
// A guest's clears and best run are read off snapshots another player's browser sends. They count
// only for a stage this guest was seen to play: a standing seat here for a while, with its boss up.
const GUEST_PLAY_MS = 15000, MAX_STAGE_SCORE = 1e6;
function noteGuestPlay(s, now) {
  let p = app.played;
  if (!p || p.run !== app.runId || p.si !== s.si) p = app.played = { run: app.runId, si: s.si, ms: 0, at: now, boss: false };
  if (s.mode === 'play' && mySeats().some(i => s.players[i].st !== 'dead')) {
    p.ms += Math.min(200, now - p.at);
    if (s.boss && s.boss.hp > 0) p.boss = true;
  }
  p.at = now;
}
const guestPlayed = si => !!app.played && app.played.run === app.runId && app.played.si === si && app.played.ms >= GUEST_PLAY_MS;
const guestEarned = si => guestPlayed(si) && app.played.boss;
const guestRunCounts = sum => (sum.victory ? guestEarned(sum.stage - 1) : guestPlayed(sum.stage - 1)) && sum.score <= MAX_STAGE_SCORE * sum.stage;
function broadcastLobby() {
  if (app.role !== 'host' || !app.net || !app.net.open) return;
  app.net.send({ t: 'lobby', slots: app.slots, code: app.code, choosing: app.screen !== 'lobby', sel: app.stageSel });
  app.lobbyDirty = false; app.lobbySentAt = performance.now();
}

// ---------- game start / step ----------
function startGame() {
  if (!window.SproAI) {
    if (app.startPending) return;
    const { role, screen } = app;
    app.startPending = true;
    toast('Loading CPU players…');
    loadGameScript('ai', 'SproAI').then(() => {
      app.startPending = false; app.msgT = 0;
      if (app.role === role && app.screen === screen) startGame();
    }, () => { app.startPending = false; toast('Could not load CPU players. Try again.'); sfx('error'); });
    return;
  }
  const cfg = app.slots.map(s => ({ fid: s.fid, weapon: s.weapon, classId: s.classId, ctrl: s.ctrl, owner: s.owner, name: fname(s.fid), picked: s.picked }));
  if (window.Story && storyQuery().story && app.role !== 'banked') window.Story.coverOriginals(cfg);
  app.sim = S.create(cfg, (Math.random() * 2 ** 31) | 0, app.stageSel, { cpuParty: true });
  app.runId = newRunId(); app.runNo = app.runNo % 0xffff + 1;
  app.story = null;
  ensureStory(app.stageSel);
  app.screen = 'game'; app.paused = false; app.acc = 0;
  R.enterStage(app.sim.stageIdx); // C2: current stage + next, not the old eager pair
}
const IDLE = I.unpack(0);
function hostStep() {
  const sim = app.sim, now = performance.now();
  // The bar question or another tab in front: this device's players stand still, the match goes on.
  const away = app.hub.confirming || document.hidden;
  for (let i = 0; i < S.SLOTS; i++) {
    const s = app.slots[i], p = sim.players[i];
    if (s.ctrl === 'local') p.in = away ? Object.assign({}, IDLE) : I.read(s.dev);
    else if (s.ctrl === 'remote') p.in = I.unpack(app.remote.read(s.owner, s.dev, now));
  }
  S.step(sim);
  // Boss sheets load through Render.enterStage (drawWorld calls it every frame), which pins the
  // current stage and prefetches the next only when AssetLoader.canPrefetchNext allows it.
  const snap = S.snapshot(sim);
  for (const e of sim.events) { snd('event', e, snap); app.pendingEv.push(e); if (e === 'bossdown') latchKill(sim.stageIdx, sim.players); if (e === 'clear') stageClear(sim.stageIdx, sim.god, sim.players); }
  noteStory(snap);
  sim.events.length = 0;
  if (app.role === 'host' && app.net && app.net.open && ++app.sendTick % 2 === 0) {
    app.net.send({ t: 'snap', s: S.snapshot(sim), ev: app.pendingEv.splice(0), slots: app.slots, run: app.runNo });
  } else if (app.role !== 'host') app.pendingEv.length = 0;
}

// ---------- hosting from a hidden tab ----------
// A hidden tab gets no animation frames, and its own timers slow to one a second or less. Guests
// depend on the host's simulation, so while the host is hidden a worker's timer, which keeps its
// pace, drives the match and the lobby. Without workers the page's own timer does it, in bursts.
const HIDDEN_BEAT_MS = 1000 / 60;
const hiddenBeat = C.frameLoop(hiddenStep, crash, () => {});
let stopBeat = null;
function hiddenStep(now) {
  const dt = Math.min(1100, now - (app.last || now)); app.last = now; aliveAt = Date.now();
  if (app.role !== 'host') { syncHiddenHost(); return true; }
  let judged = true;
  if (app.screen === 'game' && app.sim) {
    judged = C.fixedSteps(app, STEP, dt, hostStep) > 0;
    if (judged) noteProgress(S.snapshot(app.sim), mySeats());
  } else if (app.lobbyDirty || now - app.lobbySentAt > 1000) broadcastLobby();
  return judged;
}
function syncHiddenHost() {
  const need = document.hidden && app.role === 'host';
  if (!need && stopBeat) { stopBeat(); stopBeat = null; }
  if (!need || stopBeat) return;
  app.last = performance.now();
  const beat = () => { if (document.hidden) hiddenBeat(performance.now()); };
  const ownTimer = () => { const id = setInterval(beat, HIDDEN_BEAT_MS); stopBeat = () => clearInterval(id); };
  try {
    const url = URL.createObjectURL(new Blob(['setInterval(() => postMessage(0), ' + HIDDEN_BEAT_MS + ')'], { type: 'text/javascript' }));
    const worker = new Worker(url);
    worker.onmessage = beat;
    worker.onerror = () => { worker.terminate(); if (stopBeat) ownTimer(); };
    stopBeat = () => { worker.terminate(); URL.revokeObjectURL(url); };
  } catch (err) { ownTimer(); }
}
document.addEventListener('visibilitychange', () => {
  syncHiddenHost();
  // A guest's frames stop too: let go of its keys now, so the Sproto does not walk on.
  if (document.hidden && app.role === 'guest' && app.net && app.screen === 'game') sendGuestInput(performance.now(), true);
  if (document.hidden) wentAway(); else cameBack();
});

// ---------- leaving and coming back ----------
// Locking a phone or opening another app hides the page, and most phones then stop it altogether:
// no timers, and links that are dead without a word. Date.now() counts that time; the page's own
// clock may not.
const RELAY_DEAD_MS = 25000; // the relay drops a silent client after this long
const WAKE_MS = 3500; // a host in a room speaks at least once a second
const SEARCH_AWAY_MS = 15000;
let awayAt = 0, aliveAt = 0;
function wentAway() {
  awayAt = aliveAt = Date.now();
  if (PH.touch() && app.role === 'local' && runLive()) openPauseMenu('keys'); // the run waits for the player
}
function cameBack() {
  const now = Date.now(), away = awayAt ? now - awayAt : 0;
  awayAt = 0;
  if (app.role === 'guest' && app.inRoom && away > 3000) { app.heardAt = performance.now(); app.wakeBy = app.heardAt + WAKE_MS; }
  else if (app.role === 'host' && app.net && now - aliveAt > RELAY_DEAD_MS) hostLost();
  else if (app.role === 'banked' && app.authority && PH.touch() && away > SEARCH_AWAY_MS && waiting(app.authority.view())) {
    const queued = app.queued;
    toMainMenu(true);
    toast(queued ? 'The search stopped while you were away. Search again.' : 'The room did not open while you were away. Try again.');
  }
}
const waiting = view => view.phase === 'queue' && !view.matchId; // for a match, or for a room to open
// What stands between this device and its match right now, or null. Asked once a frame.
function linkPanel(now) {
  if (app.role === 'banked') {
    if (!app.authority || lostParty()) return null;
    const view = app.authority.view(), at = Date.now();
    if (view.code && view.code !== app.hubRoom.code) app.hubRoom = { code: view.code, since: at };
    return app.screen === 'game' ? CB.serverPanel(view, PH.touch(), CB.afterLoss(view, app.hubRoom.since, at)) : null;
  }
  if (app.role !== 'guest' || (app.screen !== 'game' && app.screen !== 'lobby')) return null;
  if (app.wakeBy && now > app.wakeBy && !rejoin.room) startRejoin();
  return CB.guestPanel({ left: rejoin.room ? Math.max(1, rejoin.msLeft()) : 0, quiet: app.heardAt ? now - app.heardAt : 0, touch: PH.touch() });
}
// The seat in a server match is gone, but its room may still be open: join it again by its code, with
// the devices that played. The old controller is let go first, so nothing of the lost match is carried over.
// The party's room has no code. The hub is asked for the way again.
function rejoinServer() {
  const view = app.authority && app.authority.view(), code = (view && view.code) || app.code, devs = view ? view.slots.filter(s => s.ctrl === 'local').map(s => s.dev) : [];
  if (lostParty()) { backDevs = devs; party.again(); toMainMenu(true); return; }
  if (app.authority) app.authority.leave();
  app.authority = null;
  if (code.length !== 12) { toMainMenu(true); return; }
  app.hubBack = { code, devs };
  enterRoom({ kind: 'hub', code });
}
// What the hub has to say, while nobody fights: the session is over, or this device holds progress
// from before the sign-in. The words are the SDK's, the same in every game.
let lastSave = null; // of a session that ended
function hubPanel() {
  if (tripHolds()) return tripPanel();
  tripShown = 0;
  const lost = lostParty();
  if (lost) return menuUp() || app.confirmMain || app.hub.confirming ? null : lost;
  const s = hubSession() && hubSession().state;
  if (app.screen === 'game') lastSave = null; // a run can bring something new to save
  if (!s || app.cutOff || app.hub.confirming || app.confirmMain || menuUp() || app.roster || !['title', 'lobby', 'stages'].includes(app.screen)) return null;
  // "Your progress is saved" only when the hub really has the last of it, so the words wait for that save.
  if (s.ended === 'saved' && app.endedSeen !== s.ended && !(lastSave && lastSave.done)) {
    if (s.ready && !lastSave) { const save = lastSave = {}, done = () => { save.done = true; }; app.progress.flush().then(done, done); }
    return null;
  }
  if (s.ended && app.endedSeen !== s.ended) return { title: 'SIGN IN AGAIN?', text: window.HubSDK.SESSION_ENDED_TEXT[s.ended === 'saved' && app.progress.sync() !== 'synced' ? 'device' : s.ended], actions: ['signin', 'later'], long: true };
  if (!s.offer) return null;
  return { title: 'ADD YOUR PROGRESS?', text: window.HubSDK.IMPORT_TEXT.question(s.offer), actions: ['add', 'notmine', 'later'], first: 2, long: true };
}
// A panel comes unasked, so a press meant for the menu under it is no answer: it listens once the
// player has had time to see it. Adding progress cannot be undone, so LATER is chosen first there.
const PANEL_MS = 500;
const panelReady = () => !!app.panel && saidPanel === app.panel.title && performance.now() - app.panelAt >= PANEL_MS;
function pickPanel(key) {
  if (!panelReady() || !app.panel.actions.includes(key)) return;
  sfx(key === 'later' ? 'back' : 'confirm'); app.panelSel = 0; LINK_ACTIONS[key][1]();
}
const closePanel = () => pickPanel(app.panel.actions[app.panel.actions.length - 1]); // LATER, PLAY ALONE or MAIN MENU
function panelInput(devs) {
  if (!panelReady()) return;
  const keys = app.panel.actions, n = keys.length;
  for (const d of devs) {
    const p = I.pressed(d);
    if (p.l || p.r) { app.panelSel = (app.panelSel + (p.r ? 1 : n - 1)) % n; sfx('move'); return; }
    if (p.ok || p.start) { pickPanel(keys[app.panelSel]); return; }
    if (p.back) { closePanel(); return; }
  }
}
// The hub can take a few seconds to add it.
function answerImport(yes) {
  if (yes) { toast('Adding your progress…'); app.msgT = 9999; }
  hubSession().answerImport(yes).then(how => { if (yes && how) toast(window.HubSDK.IMPORT_TEXT[how]); else if (yes) app.msgT = 0; });
}
// SIGN IN: the hub's own page asks who it is and sends the player back here. That ends a run and
// leaves a room, so those are asked about first.
function signIn(sure) {
  if (!sure && (runLive() || app.role !== 'local')) { app.confirmMain = 'signin'; sfx('open'); return; }
  app.confirmMain = false;
  hubSession().signIn().then(gone => { if (!gone) sfx('error'); });
}
const LINK_ACTIONS = {
  signin: ['SIGN IN', () => signIn()],
  add: ['ADD IT', () => answerImport(true)],
  notmine: ['NOT MINE', () => answerImport(false)],
  alone: ['PLAY ALONE', () => { app.trip.over = true; if (party) party.alone(); }],
  later: ['LATER', () => { const s = hubSession().state; if (app.endedSeen !== s.ended) app.endedSeen = s.ended; else answerImport(null); }],
  rejoin: ['REJOIN', () => { if (app.role === 'guest') startRejoin(); else rejoinServer(); }],
  practice: ['PRACTICE RUN', () => abandonBanked()],
  menu: ['MAIN MENU', () => toMainMenu(true)],
};
let saidPanel = ''; // read out once per panel, not with every second of its countdown
function drawLinkPanel(p) {
  modal();
  if (saidPanel !== p.title) { saidPanel = p.title; app.panelSel = p.first || 0; app.panelAt = performance.now(); say(p.title + '. ' + p.text); }
  g.fillStyle = 'rgba(4,6,18,.72)'; g.fillRect(0, 0, S.W, S.H);
  const big = TAP.stacked(), y = !p.long ? 92 : big ? 16 : 48; // big: held upright, with the buttons under the picture
  g.fillStyle = '#14112a'; g.fillRect(70, y, S.W - 140, (p.long && big ? 344 : 268) - y);
  g.fillStyle = '#ffd23d'; g.fillRect(70, y, S.W - 140, 3);
  TAP.words(g, p.title, S.W / 2, y + (big ? 44 : 30), big ? 24 : 16, '#ffd23d', S.W - 170, 2);
  TAP.words(g, p.text, S.W / 2, p.long ? (big ? 204 : 148) : big ? 210 : 166, big ? 18 : 12, '#fff', S.W - 180, p.long ? 7 : 3);
  const asks = p === app.panel, n = p.actions.length, w = Math.min(210, Math.floor((S.W - 164 - (n - 1) * 10) / n)), x0 = (S.W - n * (w + 10) + 10) / 2;
  p.actions.forEach((key, i) => {
    const [label, act] = LINK_ACTIONS[key];
    TAP.tap(g, { hit }, x0 + i * (w + 10), 206, w, 46, label, () => { if (asks) pickPanel(key); else { sfx('confirm'); act(); } }, { main: i === (asks ? app.panelSel : 0) });
  });
}

// ---------- per-frame device handling ----------
// A pad that goes away in a run (flat battery, sleep, unplugged) while it holds a seat. Local play
// pauses; online the seat goes to the CPU. Either way any device can take the seat back.
// After a reload the browser hides a connected pad until one of its buttons is pressed, so only a pad
// that this page has seen can be lost.
const lostPads = new Set(), seenPads = new Set();
function watchPads() {
  I.devices().forEach(dev => seenPads.add(dev));
  if (app.screen !== 'game') { lostPads.clear(); return; }
  const account = app.role === 'banked' && app.authority ? app.authority.accountId() : null;
  const mine = app.role === 'banked' ? s => s.owner === account : mySeat();
  app.slots.forEach((s, i) => {
    if (cpuSeat(s) || !mine(s) || !seenPads.has(s.dev) || !padGone(s.dev)) { lostPads.delete(s.dev); return; }
    if (lostPads.has(s.dev)) return;
    lostPads.add(s.dev);
    const name = devName(s.dev);
    crumb('pad_lost', { role: app.role });
    if (app.role === 'local') {
      if (!runLive()) return;
      if (!app.pauseMenu) openPauseMenu('keys');
      if (app.pauseMenu) app.pauseMenu.lost = name;
    } else if (app.role === 'banked') toast(name + ' disconnected'); // the server keeps the seat, and its rewards, for the player
    else {
      if (app.role === 'guest') { if (app.net) app.net.send({ t: 'leave', dev: s.dev }); } else releaseSlot(i);
      toast(name + ' disconnected. The CPU has P' + (i + 1));
    }
  });
}
// The pad that opened the pause menu went away: keep the pause, and let the next device drive it.
function orphanPauseMenu() {
  const m = app.pauseMenu;
  m.lost = devName(m.dev);
  I.setMuted(m.dev, false);
  m.dev = 'keys';
  for (const d of KEY_DEVS) I.setMuted(d, true);
  app.controls = null; app.radio = null; app.items = null;
}
function takePauseMenu(d) {
  const m = app.pauseMenu;
  for (const k of KEY_DEVS) I.setMuted(k, false);
  I.setMuted(d, true);
  m.dev = d;
}
function runLive() {
  if (app.screen !== 'game') return false;
  const run = app.role === 'guest' || app.role === 'banked' ? app.snap : app.sim, mode = run && run.mode;
  return mode === 'play' || mode === 'boss' || (!!mode && mode !== 'gameover' && mode !== 'victory');
}
function syncHub(state) {
  app.hub.kind = state.kind;
  app.hub.label = state.label;
  app.hub.balance = state.balance;
  app.hub.ended = state.ended;
  app.hub.confirming = !!state.confirming;
  if (state.message && state.message !== app.hub.message) toast(state.message);
  app.hub.message = state.message || '';
  if (app.authority) app.authority.setConfirming(!!state.confirming);
  if (app._hubPlayer && state.playerId && app._hubPlayer !== state.playerId && app.role === 'banked') {
    if (app.authority) app.authority.leave();
    app.authority = null;
    app.role = 'local';
    app.screen = 'title';
    app.sim = null;
    toast('Hub account changed. The server kept the run.');
  }
  app._hubPlayer = state.playerId || '';
  syncParty();
}
function requestHubReturn(live) {
  const hub = window.CoopHub && window.CoopHub.session;
  if (!hub) return;
  const result = hub.requestReturn(!!live);
  app.hub.confirming = !!(result && result.confirm);
  sfx(app.hub.confirming ? 'open' : 'confirm');
}
function releaseForHub() {
  if (party) { party.stop(); party = app.card = null; }
  if (app.authority) { try { app.authority.leave(); } catch (err) { /* already leaving */ } app.authority = null; }
  dropLink();
  // release() closes sound without opening a context first; older facades: ensure() and close it.
  if (!snd('release')) try {
    const ctx = aud('ensure');
    snd('music', '');
    if (ctx && ctx.close && ctx.state !== 'closed') ctx.close();
  } catch (err) { /* audio already stopped */ }
  removeEventListener('keydown', onKeyDown);
  removeEventListener('resize', fit);
}
function hubReady() {
  const session = window.CoopHub && window.CoopHub.session && window.CoopHub.session.state;
  if (session && (session.kind === 'account' || session.kind === 'guest')) return true;
  return typeof window.SPROTO_COOP_REALTIME === 'function';
}
// A controller for a server match, in no room yet.
function makeHub(offScreen) {
  const refreshBalance = () => { const hub = window.CoopHub && window.CoopHub.session; if (hub && hub.refreshBalance) hub.refreshBalance(); };
  return NetHub.attach(app, { toast, accountId: app._hubPlayer || '', refreshBalance, offScreen });
}
// The same on the screen, with this device in a seat.
function attachHub(dev) {
  app.role = 'banked';
  app.autoSeat = '';
  app.sim = null;
  app.snap = null;
  app.slots = defaultSlots();
  app.screen = 'lobby';
  const ctl = makeHub();
  ctl.claim(dev);
  return ctl;
}
// The client for server matches (62 kB). Only a hub visit needs it: the title fetches it ahead, a button at the latest.
const loadNetHub = () => loadGameScript('net-hub', 'NetHub');
function startHub(item, dev) {
  if (!hubReady()) { toast('Hub session required — local play stays practice'); sfx('error'); return; }
  if (app.hub.ended) { // nothing would be paid: ask to sign in again
    app.endedSeen = '';
    if (!hubPanel()) toast('Checking your progress…'); // it waits for the last save
    return;
  }
  if (!window.NetHub) {
    toast('Connecting…');
    loadNetHub().then(() => { if (app.screen === 'title') startHub(item, dev); }, () => { toast('Could not load the server match. Try again.'); sfx('error'); });
    return;
  }
  sfx(item === 'JOIN HUB' ? 'open' : 'confirm');
  const ctl = attachHub(dev);
  app.queued = item === 'HUB QUICK';
  const job = item === 'HUB QUICK' ? ctl.quickQueue() : item === 'HUB ROOM' ? ctl.createRoom() : Promise.resolve();
  if (item === 'JOIN HUB') { showJoin('hub'); return; }
  job.catch(err => {
    // The player left this room, and may have opened another one since.
    if (app.role !== 'banked' || (app.authority && app.authority !== ctl)) return;
    toast(window.NetHub.reasonText(err, 'Could not start the server match. Try again.')); sfx('error');
    if (!app.authority || !app.authority.view().matchId) {
      app.role = 'local';
      app.screen = 'title';
      if (app.authority === ctl) ctl.leave(); // close the realtime socket the failed call opened
      app.authority = null;
    }
  });
}
function abandonBanked() {
  if (app.authority) app.authority.abandonToPractice();
  app.authority = null;
  app.role = 'local';
  app.sim = null;
  app.snap = null;
  app.code = '';
  app.screen = 'lobby';
  app.slots = defaultSlots();
  toast('New practice run. The server match was not taken over.');
}
// ---------- friends and party trips (party.js) ----------
// The title waits while the hub says if this player came with a party, and then for the way into its room.
// Only on a hub that has parties, and only for its signed-in players.
const TRIP_ASK_MS = 6000, TRIP_QUIET_MS = 500; // the longest wait for that; a wait this short shows nothing
let party = null, partyJob = null, tripShown = 0, comeInLater = false;
let backDevs = []; // the devices that played in a party's room that was lost
let cardSaid = '', partyRoom = null; // [controller, device] of a room that was ready before the title was
function place() {
  if (app.screen === 'game' || app.screen === 'brief' || app.startPending || (app.role !== 'local' && app.screen !== 'join')) return 'playing';
  return menuUp() || app.roster || app.confirmMain || app.hub.confirming || app.frozen || joinWait ? 'menu' : 'free';
}
function tripHolds() {
  const t = app.trip;
  if (!app.booted || !t || t.over || place() !== 'free') return false;
  return t.known || (t.listed && app.screen === 'title' && performance.now() - t.since < TRIP_ASK_MS);
}
function tripPanel() {
  const now = performance.now();
  if (!tripShown) tripShown = now;
  if (now - tripShown < TRIP_QUIET_MS) return null;
  return app.trip.known ? { title: 'JOINING YOUR PARTY', text: app.trip.back ? 'GOING BACK TO THE ROOM.' : 'YOUR PLACE IN THE ROOM IS KEPT.', actions: ['alone'] } : { title: 'ONE MOMENT', text: 'ASKING THE HUB FOR YOUR PARTY.', actions: ['alone'] };
}
// The party's room is out of reach for good. This panel answers to keys and controllers too: there is no code to type.
function lostParty() {
  if (app.screen !== 'game' || !party || !app.authority || !party.holds(app.authority)) return null;
  const view = app.authority.view();
  return CB.afterLoss(view) ? CB.serverPanel(view, true, 'party') : null;
}
// The room comes up unasked, so a press meant for what was there before is no READY.
const roomIsNew = () => app.screen === 'lobby' && performance.now() - app.roomAt < PANEL_MS;
function syncParty() {
  const hub = hubSession(), s = hub.state, sdk = hub.sdk();
  if (s.ended || !['account', 'error'].includes(s.kind) || !sdk || !sdk.getSession()) {
    if (party) party.stop();
    party = partyJob = app.card = null;
    return;
  }
  const listed = sdk.supports('party.v1');
  if (partyJob || !(listed || app.booted)) return; // a hub that lists no parties is asked once the title is up
  const trip = app.trip = { since: performance.now(), listed, known: false, over: false };
  const job = partyJob = loadGameScript('party', 'CoopParty').then(() => {
    if (partyJob !== job || s.left) { trip.over = true; return; }
    party = CoopParty.create({
      sdk, lib: window.HubSDK, trip, place, toast, get store() { return sessionStorage; }, reloaded: s.start === 'resume',
      me: () => s.playerId || sdk.getSession()?.playerId, clock: () => Date.now() + s.skew,
      load: () => loadNetHub().then(() => NetHub), room: () => makeHub(true), shown: () => (partyRoom ? partyRoom[0] : app.authority), enter: enterParty,
      device: () => (backDevs = backDevs.filter(dev => !padGone(dev)))[0] || (I.lastKind() === 'pad' && I.devices().find(I.isPad)) || 'k1',
    });
    party.start();
  }).catch(() => { trip.over = true; });
}
function enterParty(ctl, dev) {
  if (!app.booted) { partyRoom = [ctl, dev]; return; }
  partyRoom = null;
  closePauseMenu();
  dropLink();
  const more = dev ? backDevs.slice(1) : [];
  backDevs = [];
  Object.assign(app, { role: 'banked', sim: null, snap: null, prevSnap: null, code: '', queued: false, autoSeat: more.length ? '' : dev, roomAt: performance.now(), slots: defaultSlots() });
  ctl.enter();
  more.forEach(one => ctl.claim(one));
  sfx('connect');
}
// The room gave its place to a device nobody may be using. The first press from another one moves it there.
function moveAutoSeat(dev) {
  const from = app.autoSeat;
  app.autoSeat = '';
  if (from === dev || !app.authority) return false;
  app.authority.move(from, dev);
  sfx('join'); I.latch(dev);
  return true;
}
// Once a frame, before the menus read their input.
function partyFrame(now) {
  if (party) party.frame();
  if (tripHolds()) { if (app.trip.known && app.screen === 'join') { document.getElementById('cancelJoin').click(); comeInLater = true; } }
  else if (comeInLater && place() !== 'menu') { comeInLater = false; if (app.screen === 'title') comeIn(cameBackIn); }
  const card = party && party.card();
  if (card && (!app.card || app.card.id !== card.id)) app.cardAt = now;
  if (card || app.card) {
    app.card = card;
    if (app.menu >= titleItems().length) app.menu = 0;
    if (app.pauseMenu && app.pauseMenu.sel >= pauseMenuItems().length) app.pauseMenu.sel = 0;
  }
}
// The party goes to another game: a strip on the title, the crew board and the stage select, and two more
// rows in the menus. In a run only the pause menu has them.
const cardItems = () => (app.card ? [app.card.go, app.card.stay] : []);
function pickCard(item) {
  if (performance.now() - app.cardAt < PANEL_MS) return; // that press was meant for something else
  if (item === app.card.go) { closePauseMenu(); requestHubReturn(runLive()); return; }
  party.stay();
  app.card = party.card();
  closePauseMenu();
  sfx('back');
}
function drawCard() {
  if (!app.card || menuUp() || app.roster || tripHolds() || !['title', 'lobby', 'stages'].includes(app.screen)) return;
  const { id, text, go, stay } = app.card, items = titleItems(), phone = PH.compact(), big = TAP.stacked();
  if (cardSaid !== id) { cardSaid = id; say(text + '. ' + go + ', or ' + stay); }
  const [x, y, w, h] = (phone ? { title: [0, 134, 640, 58], lobby: [0, big ? 260 : 240, 640, 56], stages: [0, 0, 556, 54] } : { title: [0, 142, 640, 40], lobby: [0, 64, 640, 34], stages: [0, 0, 580, 36] })[app.screen];
  g.fillStyle = '#14112a'; g.fillRect(x, y, w, h);
  g.fillStyle = '#ffd23d'; g.fillRect(x, y, w, 2);
  if (big) TAP.words(g, text, x + w / 2, y + h / 2, 18, '#ffd23d', w - 20, 2);
  else {
    const tip = !phone && app.screen !== 'title'; // there the arrows and the stick do not reach the strip
    TAP.words(g, text, x + (w - 256) / 2, y + h / 2 + (tip ? -4 : 1), phone ? 11 : 8, '#ffd23d', w - 276, 3);
    if (tip) T(g, 'ALSO IN THE MENU: TAB, OR VIEW ON A CONTROLLER', x + (w - 256) / 2, y + h / 2 + 9, 6, '#c8c6e0', 'center', w - 276);
  }
  [['GO', go], ['STAY HERE', stay]].forEach(([label, item], i) => {
    const bx = x + w - 248 + i * 122, act = () => pickCard(item);
    if (phone) { TAP.tap(g, { hit }, bx, y + (h - 48) / 2, 116, 48, label, act, { main: !i, label: item, size: 12 }); return; }
    const at = app.screen === 'title' ? items.indexOf(item) : -1;
    PierMenus.button(g, { hit }, bx, y + 7, 116, h - 12, label, act, { on: at >= 0 && app.menu === at, hover: at < 0 ? null : () => { app.menu = at; }, label: item });
  });
}

function openRoster(slot, dev) {
  const seat = app.slots[slot];
  if (!canEditSeat(seat) || app.hostChoosing != null && app.role === 'guest') return;
  sfx(app.roster ? 'move' : 'open');
  app.roster = { slot, fid: playableFids().includes(seat.fid) ? seat.fid : playableFids()[0], dev: dev || seat.dev || 'k1', gear: null };
}
function closeRoster() { app.roster = null; sfx('back'); }
function confirmLobby() {
  if (app.role === 'banked') {
    const ready = () => { if (app.authority) { app.authority.ready(); sfx('confirm'); toast('You are ready. Waiting for the others.'); } };
    if (storyQuery().story && !app.briefSeen) { openBriefing(ready); return; }
    ready();
    return;
  }
  if (app.role === 'guest') return;
  if (app.slots.every(cpuSeat)) { toast('Take a seat before starting.'); sfx('error'); return; }
  app.screen = 'stages'; app.msgT = 0; app.lobbyDirty = true; sfx('confirm');
}
function rosterInput(devs) {
  const roster = app.roster;
  if (!devs.includes(roster.dev) || !canEditSeat(app.slots[roster.slot])) { closeRoster(); return; }
  const p = I.pressed(roster.dev);
  if (!I.isPad(roster.dev)) {
    const other = I.pressed(roster.dev === 'k1' ? 'k2' : 'k1');
    for (const key of Object.keys(p)) p[key] |= other[key];
  }
  if (p.back || p.start || p.view) return closeRoster();
  if (window.PartyPicker) PartyPicker.input(app, lobbyUI, p);
}
function localDevicesInput() {
  const devs = I.devices();
  if (app.screen === 'brief') {
    for (const d of devs) {
      const p = I.pressed(d);
      if (p.back) { closeBrief(true); return; }
      if (p.start) { sfx('confirm'); window.Story.advanceBrief(app.brief, 'skip'); if (app.brief && app.brief.done) closeBrief(false); return; }
      if (p.ok || p.a) { sfx('story'); window.Story.advanceBrief(app.brief, 'next'); if (app.brief && app.brief.done) closeBrief(false); return; }
    }
    return;
  }
  const owner = ownerId();
  // In a run these boxes read the battle keys: Space is a jump there, so it cancels like Jump does.
  const ask = app.screen === 'game' ? 'game' : 'menu';
  if (app.hub.confirming) {
    for (const d of devs) {
      const p = I.pressed(d, ask);
      if (p.ok || p.start) { requestHubReturn(true); return; }
      if (p.back) { cancelHubReturn(); return; }
    }
    return;
  }
  if (app.confirmMain) {
    // Only the player whose menu asked answers it: online the others are still fighting.
    const m = app.pauseMenu, own = m && !m.lost && (m.dev === 'keys' || devs.includes(m.dev)) ? menuDevs(m.dev) : devs;
    for (const d of devs) {
      if (!own.includes(d)) continue;
      const p = I.pressed(d, ask);
      if (p.ok || p.start) { confirmLeave(); return; }
      if (p.back) { app.confirmMain = false; sfx('back'); return; }
    }
    return;
  }
  if (app.panel) { panelInput(devs); return; }
  if (tripHolds() || roomIsNew()) return;
  const menu = app.pauseMenu;
  if (menu && app.screen !== menu.screen) closePauseMenu();
  else if (menu && menu.dev !== 'keys' && devs.indexOf(menu.dev) < 0) { if (app.paused) orphanPauseMenu(); else closePauseMenu(); }
  if (app.items && (app.screen !== app.items.screen || (app.items.dev !== 'keys' && !devs.includes(app.items.dev)))) app.items = null;
  if (app.items) { for (const d of devs) if (app.items && menuDevs(app.items.dev).includes(d)) CoopItems.input(app, itemsUI, I.pressed(d)); return; }
  if (app.controls && app.screen !== app.controls.screen) app.controls = null;
  if (app.controls) { controlsInput(devs); return; }
  if (app.radio && (app.screen!==app.radio.screen || (app.radio.dev!=='keys' && !devs.includes(app.radio.dev)))) app.radio=null;
  if (app.radio) { radioInput(devs); return; }
  if (app.roster && !app.cutOff) { rosterInput(devs); return; }
  const keysMenu = !!(app.pauseMenu && app.pauseMenu.dev === 'keys');
  if (keysMenu) {
    // Both keyboard layouts drive the menu as one device, so a shared Enter counts once.
    const a = I.pressed('k1'), b = I.pressed('k2'), p = {};
    for (const k in a) p[k] = a[k] | b[k];
    pauseMenuInput(p, true);
  }
  const ctx = app.screen === 'game' ? 'game' : 'menu';
  for (const d of devs) {
    if (keysMenu && !I.isPad(d)) continue; // the keyboard already spent this frame on the menu
    const p = I.pressed(d, ctx);
    const i = slotOf(owner, d);
    if (app.pauseMenu && app.pauseMenu.lost && app.pauseMenu.dev === 'keys' && I.isPad(d) && Object.values(p).some(Boolean)) takePauseMenu(d);
    if (app.pauseMenu && app.pauseMenu.dev === d) { pauseMenuInput(p, false); continue; }
    if (I.isPad(d) && p.view && MENU_SCREENS.indexOf(app.screen) >= 0) { openPauseMenu(d); return; }
    if (app.autoSeat && app.role === 'banked' && Object.values(p).some(Boolean) && moveAutoSeat(d)) continue;
    if (app.screen === 'title') {
      const n = titleItems().length;
      if (p.u || p.l) { app.menu = (app.menu + n - 1) % n; sfx('move'); }
      if (p.d || p.r) { app.menu = (app.menu + 1) % n; sfx('move'); }
      if (p.ok || p.start) { snd('ensure'); chooseMenu(app.menu, d); return; }
    } else if (app.screen === 'lobby') {
      if (app.cutOff) continue; // there is nobody to ask
      if (p.s && !p.back) {
        const editable = i >= 0 ? i : app.slots.findIndex(seat => cpuSeat(seat) && canEditSeat(seat));
        if (editable >= 0) { openRoster(editable, d); return; }
      }
      if (app.role === 'banked' && app.authority) {
        const view = app.authority.view();
        if (view.offerPractice && p.start) { abandonBanked(); return; }
        if (i < 0 && (p.a || p.ok)) { app.authority.claim(d); sfx('join'); continue; }
        if (i < 0 && I.isPad(d) && p.back) { leaveLobby(); return; }
        if (i >= 0) {
          if (p.l || p.r) pickLobby(i, 'fid', p.r ? 1 : -1);
          if (p.p) pickLobby(i, 'classId', 1);
          else if (p.u || p.d) pickLobby(i, 'weapon', p.d ? 1 : -1);
          if (p.back) { app.authority.release(d); sfx('leave'); }
        }
        if (p.start) { confirmLobby(); return; }
        continue;
      }
      if (app.role === 'guest') {
        if (i < 0 && (p.a || p.ok) && app.net) { wantSeat(d); sfx('join'); }
        if (i < 0 && I.isPad(d) && p.back) { leaveLobby(); return; }
        if (i >= 0) {
          if (p.l || p.r) pickLobby(i, 'fid', p.r ? 1 : -1);
          if (p.p) pickLobby(i, 'classId', 1);
          else if (p.u || p.d) pickLobby(i, 'weapon', p.d ? 1 : -1);
          if (p.back) { app.net?.send({ t: 'leave', dev: d }); sfx('leave'); }
        }
      } else {
        if (i < 0 && (p.a || p.ok)) { snd('ensure'); claimSlot('local', 0, d); continue; }
        if (i < 0 && I.isPad(d) && p.back) { leaveLobby(); return; }
        if (i >= 0) {
          if (p.l || p.r) pickLobby(i, 'fid', p.r ? 1 : -1);
          if (p.p) pickLobby(i, 'classId', 1);
          else if (p.u || p.d) pickLobby(i, 'weapon', p.d ? 1 : -1);
          if (p.back) { releaseSlot(i); sfx('leave'); }
        }
        if (p.start) { confirmLobby(); return; }
      }
    } else if (app.screen === 'stages') {
      if (app.role === 'banked') { app.screen = 'lobby'; return; }
      // Four columns; every manifest stage is selectable.
      const sel = app.stageSel;
      if (p.l) app.stageSel = (sel + M.bosses.length - 1) % M.bosses.length; if (p.r) app.stageSel = (sel + 1) % M.bosses.length;
      if (p.u) app.stageSel = (sel + M.bosses.length - 4) % M.bosses.length; if (p.d) app.stageSel = (sel + 4) % M.bosses.length;
      if (app.stageSel !== sel) { sfx('move'); app.lobbyDirty = true; }
      // Power toggles free play: every stage open, for groups that just want to pick one.
      if (p.p) toggleFreePlay();
      if (p.ok || p.start) { startChartStage(); return; }
      if (p.back) { stagesBack(); return; }
    } else if (app.screen === 'game') {
      if (app.role === 'banked' && app.authority) {
        const view = app.authority.view();
        if (view.offerPractice && p.start) { abandonBanked(); return; }
        if (I.isPad(d) && p.start) { openPauseMenu(d); return; }
        if (i < 0 && (p.a || (I.isPad(d) && p.ok)) && view.phase === 'playing') { app.authority.claim(d); sfx('join'); I.latch(d); }
        // Jump is only a jump here. It used to release the seat to the AI mid-match.
        continue;
      }
      // Drop-in: an unassigned device can replace a CPU with ATTACK.
      // A pad can also press A: a fresh pad has nothing else to do here.
      if (i < 0 && (p.a || (I.isPad(d) && p.ok))) {
        if (app.role !== 'guest') claimSlot('local', 0, d);
        else if (app.net) { wantSeat(d); sfx('join'); }
        I.latch(d); // the join press must not also swing or jump
      }
      const mode = app.role === 'guest' ? app.snap && app.snap.mode : app.sim && app.sim.mode;
      const over = mode === 'gameover' || mode === 'victory';
      const cut = over && app.story && app.story.cutscene && !app.story.cutscene.done && window.Story;
      if (cut) {
        if (p.l || p.r || p.start || p.ok || p.a) sfx('story');
        if (p.l || p.r) window.Story.cutsceneAdvance(app.story, p.l ? 'left' : 'right');
        else if (p.start) window.Story.cutsceneAdvance(app.story, 'skip');
        else if (p.ok || p.a) window.Story.cutsceneAdvance(app.story, 'next');
        return;
      }
      if (p.start && over && app.role !== 'guest') { backToLobby(); return; }
      if (I.isPad(d) && p.start) { openPauseMenu(d); return; }
    }
  }
}
// Game over or victory -> lobby, for a local run and the relay host.
function backToLobby() {
  // A lost run continues from the stage it ended on: the stage select opens there, not on
  // the stage the run began from (when that stage is open to this player).
  const reached = app.sim ? app.sim.stageIdx : -1;
  if (app.sim && app.sim.mode === 'gameover' && P.isOpen(app.progress.get(), reached, app.settings.freePlay)) app.stageSel = reached;
  app.screen = 'lobby'; app.sim = null; app.lobbyDirty = true; sfx('confirm');
}
// 9 twice on a keyboard, GOD MODE in the pause menu on touch.
function toggleGod() {
  if (app.role === 'banked' && app.authority) app.authority.command('god');
  else if (app.role === 'guest') app.net && app.net.send({ t: 'god' });
  else if (app.sim) S.toggleGod(app.sim);
}
// Lobby -> title (Esc on a keyboard, B on a pad that holds no slot).
function leaveLobby() {
  if (app.role === 'banked' && app.authority) { app.authority.leave(); app.authority = null; }
  dropLink();
  app.role = 'local'; app.screen = 'title';
  sfx('back');
}

// ---------- pause menu (and the menu on the lobby and stage screens) ----------
// Start on a pad, or Esc / P on the keyboard, during a run; View on a pad, Tab on the keyboard, or
// the MENU box with the mouse on the lobby, the stage select and in a run. Local play pauses.
// Online and server matches keep running, so the opener's inputs are held instead (both keyboard
// layouts when the keyboard opened it: it is one shared keyboard). dev is a pad id or 'keys'.
const KEY_DEVS = ['k1', 'k2'];
const MENU_SCREENS = ['lobby', 'stages', 'game'];
const menuDevs = dev => (dev === 'keys' ? KEY_DEVS : [dev]);
function pauseMenuItems() {
  const game = app.screen === 'game';
  const items = [game ? 'RESUME' : 'BACK', 'SETTINGS'];
  if (game && F && F.ready() && app.hub.kind === 'account') items.push('SEND FEEDBACK'); // signed-in hub players only
  // A keyboard presses 9 twice instead. Not in a server match: its God Mode run pays nothing.
  if (PH.touch() && app.role !== 'banked' && runLive()) items.push('GOD MODE: ' + (app.view && app.view.god ? 'ON' : 'OFF'));
  return items.concat(sharedItems(), ['MAIN MENU', 'RETURN TO BAR'], hubItems(), cardItems());
}
function openPauseMenu(dev) {
  if (app.pauseMenu || app.hub.confirming || MENU_SCREENS.indexOf(app.screen) < 0) return;
  app.roster = null;
  const m = { dev, sel: 0, held: false, screen: app.screen };
  if (app.screen === 'game') {
    if (app.role === 'local') app.paused = true;
    else if (app.role === 'banked' && app.authority && !app.authority.view().held) { app.authority.toggleHold(); m.held = true; }
  }
  for (const d of menuDevs(dev)) I.setMuted(d, true);
  app.pauseMenu = m;
  sfx('open');
}
function closePauseMenu() {
  const m = app.pauseMenu;
  if (!m) return;
  app.pauseMenu = null; app.controls = null; app.radio = null; app.items = null; app.confirmMain = false;
  if (m.screen === 'game') {
    if (app.role === 'local') app.paused = false;
    else if (m.held && app.role === 'banked' && app.authority && app.authority.view().held) app.authority.toggleHold();
  }
  for (const d of menuDevs(m.dev)) { I.setMuted(d, false); I.latch(d); } // the A that picked RESUME must not also jump
}
// The player shut the menu; closePauseMenu alone is silent.
function resumeMenu() { closePauseMenu(); sfx('close'); }
// p: one frame of menu edges. Pads: A selects, B, Start or View resumes. Keyboard: Enter / Space
// or Attack selects, Jump resumes (Esc, P and Tab resume from onKeyDown).
function pauseMenuInput(p, keyboard) {
  const m = app.pauseMenu, n = pauseMenuItems().length;
  if (p.u) { m.sel = (m.sel + n - 1) % n; sfx('move'); }
  if (p.d) { m.sel = (m.sel + 1) % n; sfx('move'); }
  if (p.back || (!keyboard && (p.start || p.view))) { resumeMenu(); return; }
  if (!(p.ok || (keyboard && p.start))) return;
  pauseMenuChoose(pauseMenuItems()[m.sel]);
}
function pauseMenuChoose(item) {
  const m = app.pauseMenu;
  if (item === 'RESUME' || item === 'BACK') resumeMenu();
  else if (item === 'SETTINGS') openRadio(m.dev);
  else if (item === 'SEND FEEDBACK') {
    // Close the menu so the screenshot shows the game, and put it back when the window closes.
    const dev = m.dev;
    closePauseMenu();
    if (!F.open(() => openPauseMenu(dev))) openPauseMenu(dev);
  }
  else if (item === 'CONTROLLER SETTINGS') openControls(m.dev);
  else if (item.startsWith('FULL SCREEN')) toggleFullscreen();
  else if (item.startsWith('GOD MODE')) { toggleGod(); sfx('toggle'); }
  else if (item === 'MAIN MENU') toMainMenu(false);
  else if (SIGN_INS.includes(item)) signIn();
  else if (item === 'ITEMS') openItems(app.pauseMenu.dev);
  else if (item === 'RETURN TO BAR') { closePauseMenu(); requestHubReturn(runLive()); }
  else if (cardItems().includes(item)) pickCard(item);
}
// YES to the question over the pause menu.
function confirmLeave() { if (app.confirmMain === 'signin') signIn(true); else toMainMenu(true); }
// MAIN MENU: back to the title. A live run asks first, like RETURN TO BAR; the pause menu stays
// open under the question, so local play stays paused until it is answered.
function toMainMenu(sure) {
  if (!sure && runLive()) { app.confirmMain = true; sfx('open'); return; }
  closePauseMenu();
  leaveLobby();
  Object.assign(app, { sim: null, snap: null, prevSnap: null, paused: false, code: '', hostChoosing: null, msgT: 0 });
  app.slots = defaultSlots();
}

// ---------- controller settings ----------
// One tab per device: both keyboard layouts and four pad slots. Every action can be rebound
// (press-to-bind), pads also have the left-stick dead zone. Saved in localStorage by input.js
// (Input.Controls) and applied at once. The game has no vibration, so there is no rumble switch.
const CC = I.Controls;
const CTRL_TABS = ['k1', 'k2', 'gp0', 'gp1', 'gp2', 'gp3'];
const ACTION_NAMES = { l: 'LEFT', r: 'RIGHT', u: 'UP', d: 'DOWN', a: 'ATTACK', j: 'JUMP', s: 'SPECIAL / BLOCK', p: 'POWER', start: 'START / CONFIRM' };
const controlsRows = () => CC.ACTIONS.concat(I.isPad(CTRL_TABS[app.controls.tab]) ? ['dz'] : [], ['reset', 'back']);
const devName = d => (I.DEVICE_NAMES[d] || d).toUpperCase();
function openControls(dev, from) {
  const tab = CTRL_TABS.indexOf(from || dev);
  app.controls = { dev, screen: app.screen, tab: tab < 0 ? 0 : tab, row: 0, cap: null, msg: '' };
  sfx('open');
}
function closeControls() { app.controls = null; sfx('back'); }
// A menu over the screen, which the touch controls, messages and the like make way for.
const menuUp = () => !!(app.pauseMenu || app.radio || app.controls || app.items);
const loadItems = () => loadGameScript('items-panel', 'CoopItems');
function openItems(dev) {
  const from = app.screen, menu = app.pauseMenu; // the player may have gone on, back into the fight too, before the script is here
  loadItems().then(() => { if (app.screen === from && app.pauseMenu === menu && !app.items && !app.radio && !app.controls && !app.confirmMain) CoopItems.open(app, dev); }, () => { toast('Could not load your items. Try again.'); sfx('error'); });
}
const itemsUI = { hit, modal, toast, sfx, mySeats: () => mySeats(), signIn: () => { app.items = null; signIn(); }, close: () => { app.items = null; sfx('back'); } };
function openRadio(dev) {
  app.radio = { dev, screen: app.screen, sel: 0, pad: I.isPad(dev) ? Number(dev.slice(2)) : 0 };
  sfx('open');
}
function closeRadio() { app.radio = null; sfx('back'); }
// Volume rows, one per bus Audio2.volume() knows, step 10 % with left / right.
const VOLUMES = [['MASTER', 'master'], ['MUSIC', 'music'], ['AMBIENCE', 'ambience'], ['SFX', 'sfx'], ['UI', 'ui']];
function radioItems() {
  const i = app.radio.pad;
  const zone = ['GAMEPAD ' + (i + 1) + ' DEAD ZONE: ' + Math.round(CC.get().dz[i] * 100) + '%'];
  const last = PH.touch() && !I.devices().some(I.isPad); // no pad is connected to a phone in use
  return ['SOUND: ' + (aud('isMuted') ? 'OFF' : 'ON')]
    .concat(VOLUMES.flatMap(([name, bus]) => { const v = aud('volume', bus); return v === undefined ? [] : [name + ' VOLUME: ' + Math.round(v * 100) + '%']; }),
      last ? [] : zone, PH.settingsItems(), window.TouchControls ? window.TouchControls.settingsItems() : [],
      fsAvail() ? [fsLabel()] : [], ['CONTROLLER SETTINGS'], last ? zone : [], ['BACK']);
}
function adjustRadioZone(dir, wrap) {
  const i = app.radio.pad,
    cfg = CC.get();
  const value = Math.round((cfg.dz[i] + dir * CC.DZ.step) * 100) / 100;
  cfg.dz[i] = value > CC.DZ.max && wrap ? CC.DZ.min : Math.max(CC.DZ.min, Math.min(CC.DZ.max, value));
  CC.apply(cfg);
  CC.save(cfg);
  sfx('tick');
}
function radioNudge(i, dir, wrap) {
  const item = radioItems()[i] || '', vol = VOLUMES.find(([name]) => item.startsWith(name + ' VOLUME'));
  if (vol) {
    const v = Math.round(aud('volume', vol[1]) * 10) + dir;
    snd('volume', vol[1], (v > 10 ? (wrap ? 0 : 10) : Math.max(0, v)) / 10);
    sfx('tick');
  } else if (item.includes('DEAD ZONE')) adjustRadioZone(dir, wrap);
  else if (PH.choose(item, dir) || (window.TouchControls && window.TouchControls.choose(item, dir))) sfx('tick');
  else return false;
  return true;
}
function chooseRadio(i) {
  const r = app.radio,
    item = radioItems()[i];
  r.sel = i;
  if (item.startsWith('SOUND')) {
    snd('toggle');
    sfx('toggle');
  } else if (radioNudge(i, 1, true)) { /* stepped */ }
  else if (item.startsWith('FULL SCREEN')) toggleFullscreen();
  else if (item === 'CONTROLLER SETTINGS') openControls(r.dev);
  else closeRadio();
}
function radioInput(devs) {
  const r = app.radio;
  for (const dev of devs) {
    if (r.dev === 'keys' ? I.isPad(dev) : r.dev !== dev) continue;
    const p = I.pressed(dev),
      n = radioItems().length;
    if (p.back || p.view || (p.start && I.isPad(dev))) {
      closeRadio();
      return;
    }
    if (p.u || p.d) {
      r.sel = (r.sel + n + (p.d ? 1 : -1)) % n;
      sfx('move');
      return;
    }
    if ((p.l || p.r) && radioNudge(r.sel, p.r ? 1 : -1, false)) return;
    if (p.ok || p.start) {
      chooseRadio(r.sel);
      return;
    }
  }
}

function setControls(cfg, msg) {
  CC.apply(cfg);
  app.controls.msg = CC.save(CC.get()) ? msg || 'SAVED' : 'APPLIED (THIS BROWSER CANNOT SAVE IT)';
  sfx('confirm');
}
const bindLabel = (d, b) => (I.isPad(d) ? CC.padLabel(b) : CC.keyLabel(b));
function bound(r, d, action, b) {
  const moved = r.moved.map(m => bindLabel(d, b) + ' LEFT ' + (m.dev === d ? '' : devName(m.dev) + ' ') + ACTION_NAMES[m.action] + (m.to === '' || m.to === -1 ? ' (NOW UNBOUND)' : ' (NOW ' + bindLabel(d, m.to) + ')'));
  setControls(r.cfg, moved.length ? moved.join(' · ') : ACTION_NAMES[action] + ' = ' + bindLabel(d, b));
  app.controls.cap = null;
}
function controlsChoose(row) {
  const c = app.controls, d = CTRL_TABS[c.tab];
  if (row === 'back') closeControls();
  else if (row === 'reset') setControls(CC.reset(CC.get(), d), 'DEFAULTS RESTORED FOR ' + (I.isPad(d) ? devName(d) : 'THE KEYBOARD'));
  else if (row === 'dz') nudgeDeadzone(1, true);
  else {
    c.cap = { action: row, t: performance.now() };
    if (I.isPad(d)) CC.rawEdge(+d.slice(2)); // what is held now does not count
    c.msg = '';
    sfx('confirm');
  }
}
function nudgeDeadzone(dir, wrap) {
  const c = app.controls, i = +CTRL_TABS[c.tab].slice(2), cfg = CC.get();
  let v = Math.round((cfg.dz[i] + dir * CC.DZ.step) * 100) / 100;
  if (v > CC.DZ.max) v = wrap ? CC.DZ.min : CC.DZ.max;
  if (v < CC.DZ.min) v = CC.DZ.min;
  cfg.dz[i] = v;
  setControls(cfg, 'DEAD ZONE ' + Math.round(v * 100) + '%');
}
function controlsInput(devs) {
  const c = app.controls, d = CTRL_TABS[c.tab];
  if (c.cap) {
    // Keys are caught in onKeyDown. Pads: the next button on the pad being set; View cancels.
    let cancel = performance.now() - c.cap.t > 8000;
    if (I.isPad(d)) {
      const b = CC.rawEdge(+d.slice(2));
      if (b === PadMap.BTN.VIEW) cancel = true;
      else if (b >= 0) { bound(CC.bindPad(CC.get(), +d.slice(2), c.cap.action, b), d, c.cap.action, b); I.latch(d); }
    }
    for (const x of devs) if (I.pressed(x).view && I.isPad(x)) cancel = true; // spends this frame's edges
    if (cancel && c.cap) { c.cap = null; c.msg = 'NOT CHANGED'; sfx('back'); }
    return;
  }
  const p = {};
  for (const x of devs) {
    if (c.dev !== 'any' && menuDevs(c.dev).indexOf(x) < 0) continue;
    const e = I.pressed(x);
    for (const k in e) p[k] = (p[k] | 0) | e[k];
  }
  const rows = controlsRows(), n = rows.length;
  if (p.u) { c.row = (c.row + n - 1) % n; sfx('move'); }
  if (p.d) { c.row = (c.row + 1) % n; sfx('move'); }
  if (rows[c.row] === 'dz' && (p.l || p.r)) nudgeDeadzone(p.r ? 1 : -1, false);
  else if (p.l || p.r) { c.tab = (c.tab + (p.r ? 1 : CTRL_TABS.length - 1)) % CTRL_TABS.length; c.row = Math.min(c.row, controlsRows().length - 1); c.msg = ''; sfx('page'); }
  if (p.back || p.view) { closeControls(); return; }
  if (p.ok || p.start) controlsChoose(controlsRows()[c.row]);
}
// Keyboard press-to-bind, from onKeyDown. Returns true when the key was spent here.
function controlsKey(e) {
  const c = app.controls;
  if (!c || !c.cap) return false;
  if (I.isShortcut(e)) return true; // Cmd+T must not bind T
  if (e.preventDefault) e.preventDefault();
  if (e.repeat) return true;
  const d = CTRL_TABS[c.tab];
  I.swallow(e.code);
  if (e.code === 'Escape') { c.cap = null; c.msg = 'NOT CHANGED'; sfx('back'); return true; }
  if (I.isPad(d)) return true; // waiting for a pad button
  const r = CC.bindKey(CC.get(), d, c.cap.action, e.code);
  if (r.error) { c.msg = r.error === 'nokey' ? 'NO FREE KEY IS LEFT FOR THE ACTION THAT USES ' + CC.keyLabel(e.code) + '. PICK ANOTHER KEY' : CC.keyLabel(e.code) + ' IS RESERVED (MENUS, SOUND, BAR, FEEDBACK, GOD MODE). PICK ANOTHER KEY'; sfx('error'); return true; }
  bound(r, d, c.cap.action, e.code);
  return true;
}

// ---------- feedback breadcrumbs ----------
// A few run events for the feedback note, read off the snapshot being drawn, so every role
// (local, host, guest, server match) reports the same way. A handful of compares per frame.
const seen = { role: 'local', run: false, si: -1, mode: '', lock: 0, boss: -1, down: false };
function noteRole() {
  if (app.role === seen.role) return;
  crumb('role_change', { from: seen.role, to: app.role });
  seen.role = app.role;
}
function noteRun(snap) {
  if (!seen.run || snap.si !== seen.si) {
    crumb('stage_start', { stage: snap.si + 1, name: M.bosses[snap.si] ? M.bosses[snap.si].stage : '', role: app.role });
    Object.assign(seen, { run: true, si: snap.si, mode: '', lock: 0, boss: -1, down: false });
  }
  if (snap.mode !== seen.mode) {
    if (snap.mode === 'clear') crumb('stage_clear', { stage: snap.si + 1 });
    else if (snap.mode === 'gameover' || snap.mode === 'victory') crumb('run_end', { result: snap.mode, stage: snap.si + 1 });
    seen.mode = snap.mode;
  }
  const boss = snap.boss ? snap.boss.ph : -1;
  if (boss !== seen.boss) {
    if (boss >= 0) crumb(seen.boss < 0 ? 'boss_start' : 'boss_phase', { stage: snap.si + 1, phase: boss + 1 });
    seen.boss = boss;
  }
  const lock = snap.lock ? 1 : 0;
  if (lock !== seen.lock) {
    if (lock && !snap.boss) crumb('wave_start', { stage: snap.si + 1, x: Math.round(snap.camX) });
    seen.lock = lock;
  }
  const acct = app.role === 'banked' && app.authority ? app.authority.accountId() : null;
  const down = snap.players.some(p => {
    const s = app.slots[p.s];
    const mine = !!s && (app.role === 'guest' ? s.ctrl === 'remote' && s.owner === app.myId : app.role === 'banked' ? !cpuSeat(s) && s.owner === acct : s.ctrl === 'local');
    return mine && p.st === 'down';
  });
  if (down !== seen.down) {
    if (down) crumb('player_down', { stage: snap.si + 1 });
    seen.down = down;
  }
}

// ---------- gamepad on the join dialog and the load-error screen ----------
const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // relay and hub room codes use the same set
function joinPadInput() {
  const code = document.getElementById('code');
  for (const d of I.devices()) {
    if (!I.isPad(d)) continue;
    const p = I.pressed(d);
    if (p.back) { document.getElementById('cancelJoin').click(); return; }
    if (joinWait) continue; // another pad may still cancel
    if (p.ok || p.start) {
      if (code.value.trim()) document.getElementById('joinForm').requestSubmit();
      else { toast('Enter the room code first'); sfx('error'); }
      return;
    }
    if (p.u || p.d || p.l || p.r || p.a) {
      const r = PadMap.editCode(code.value, app.joinCursor, { u: p.u, d: p.d, l: p.l, r: p.r, del: p.a }, CODE_ALPHABET, joinLength());
      code.value = r.value; app.joinCursor = r.cursor; sfx('type');
      code.focus();
      code.setSelectionRange(r.cursor, Math.min(r.value.length, r.cursor + 1));
    }
  }
}
function loadErrorPadInput() {
  for (const d of I.devices()) {
    if (!I.isPad(d)) continue;
    const p = I.pressed(d);
    if (p.ok || p.a || p.start) { bootAssets(); return; }
  }
}

function chooseMenu(k, dev) {
  const item = titleItems()[k];
  if (item === 'LOCAL PLAY' || item === 'HOST ONLINE' || item === 'JOIN ONLINE') sfx(item[0] === 'J' ? 'open' : 'confirm');
  if (item === 'SETTINGS') { openRadio(I.isPad(dev) ? dev : 'keys'); return; }
  if (item === 'RETURN TO BAR') { requestHubReturn(false); return; }
  if (SIGN_INS.includes(item)) { sfx('confirm'); signIn(true); return; }
  if (cardItems().includes(item)) { pickCard(item); return; }
  if (item === 'ITEMS') { sfx('confirm'); openItems(I.isPad(dev) ? dev : 'keys'); return; }
  if (item === 'CONTROLLER SETTINGS') { openControls('any', dev); return; }
  if (item && item.startsWith('FULL SCREEN')) { toggleFullscreen(); return; }
  if (item === 'LOCAL PLAY') { dropLink(); app.role = 'local'; app.screen = 'lobby'; app.slots = defaultSlots(); claimSlot('local', 0, dev); noteLobby(); }
  else if (item === 'HOST ONLINE') { hostOnline(); claimSlot('local', 0, dev); noteLobby(); }
  else if (item === 'JOIN ONLINE') showJoin('practice');
  else if (item === 'HUB QUICK' || item === 'HUB ROOM' || item === 'JOIN HUB') startHub(item, dev);
}

// ---------- entering a room by its code ----------
// The join dialog, a rejoin and any other code handed to the game all come through here; no dialog
// has to be open. kind: 'practice' (the relay, 4 characters) or 'hub' (a server match, 12).
// Resolves true when the join went out (relay) or went through (hub), and false when it failed and
// the player has been told. A player who goes back to a server room gets the same devices.
function enterRoom({ kind, code, name }) {
  if (kind === 'hub' && app.role !== 'banked' && hubReady() && !window.NetHub) {
    // Up to 15 s on a slow line: the join dialog stays and says so, and CANCEL ends it.
    const from = app.screen, wait = holdJoin('Opening the server room…'), here = () => joinWait === wait && app.screen === from;
    return loadNetHub().then(() => here() && enterRoom({ kind, code, name }), () => { if (here()) { tryLater('hub', code); sfx('error'); } return false; });
  }
  hideJoin();
  if (kind !== 'hub') {
    const asked = me.ask(code), from = app.screen, go = () => { joinOnline(code, name || 'Guest'); return true; };
    return asked ? asked.then(() => app.screen === from && go()) : Promise.resolve(go()); // unless the player went elsewhere
  }
  const back = app.hubBack && app.hubBack.code === code ? app.hubBack : null;
  if (app.role !== 'banked' || !app.authority) {
    if (!hubReady()) {
      if (app.role === 'banked' || app.screen === 'join') { app.role = 'local'; app.screen = 'title'; }
      if (back) tryLater('hub', code); else toast('Hub session required — local play stays practice');
      sfx('error');
      return Promise.resolve(false);
    }
    dropLink();
    const here = back ? back.devs.filter(dev => !padGone(dev)) : [];
    attachHub(here[0] || 'k1');
    here.slice(1).forEach(dev => app.authority.claim(dev));
  }
  app.queued = false;
  const ctl = app.authority;
  return ctl.joinCode(code).then(() => { app.hubBack = null; return true; }, err => {
    const why = window.NetHub.reasonText(err, 'Could not join that room.'), said = (err && err.code) + ' ' + (err && err.message), gone = /(room|match).(not.found|ended|expired|finished)/i.test(said); // a sign-in can end too
    const mine = app.authority === ctl && !ctl.view().matchId; // not when the player has left
    if (mine) { // close the socket the lookup opened, and leave the server role
      ctl.leave(); app.authority = null; app.role = 'local'; app.screen = 'title';
    }
    // A hub that is dark or of another version was let go before this (attach in net-hub.js).
    if (!gone && (mine || (!app.authority && app.screen === 'title' && /dark|version/i.test(said)))) tryLater('hub', code, why);
    else toast(back && gone ? 'That room is closed now' : why);
    sfx('error');
    return false;
  });
}
// Not now, for a reason that can pass (no network, a full room): the code stays in the join dialog.
function tryLater(kind, code, why = '') {
  showJoin(kind, code);
  joinError.textContent = (/full/i.test(why) ? 'That room is full.' : /dark|version|closed just now|out of date/i.test(why) ? why.replace(/\.?$/, '.') : 'Could not join just now.') + ' Your code is kept: try again in a moment.';
  joinError.hidden = false;
}

// ---------- join dialog (DOM) ----------
const joinBox = document.getElementById('join'), codeField = document.getElementById('code'), joinError = document.getElementById('joinError');
const joinLength = () => (app.joinKind === 'hub' ? 12 : 4);
// A code as people send it: spaces, dashes and lower case are fine.
const tidyCode = text => text.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, joinLength());
let codeWas = '';
// The dialog waits for something: it says for what, and CANCEL ends it. JOIN again waits for the same.
let joinWait = null;
function holdJoin(text) {
  joinError.textContent = text; joinError.hidden = false;
  return setJoinWait({});
}
function setJoinWait(wait) {
  joinWait = wait;
  joinBox.classList.toggle('waits', !!wait);
  for (const el of joinBox.querySelectorAll('input')) el.readOnly = !!wait;
  return wait;
}
function showJoin(kind, given = '') {
  app.joinKind = kind === 'hub' ? 'hub' : 'practice';
  joinBox.hidden = false; app.screen = 'join'; setJoinWait(null);
  const code = codeField, length = joinLength();
  const title = document.getElementById('joinTitle');
  const note = document.getElementById('joinNote');
  // Longer than the code, or the browser cuts a pasted ABCD-EFGH-JKLM before tidyCode sees it.
  code.maxLength = 64;
  code.minLength = length;
  code.pattern = '[A-HJ-NP-Za-hj-np-z2-9]{' + length + '}';
  code.title = 'Enter the '+length+' letters or digits from the room code.';
  code.setCustomValidity(''); joinError.hidden = true;
  code.value = codeWas = tidyCode(given || (app.joinKind !== 'hub' && linkRoom()) || '');
  // The low layout has no room for the labels.
  code.placeholder = PH.touch() ? 'ROOM CODE' : ''; document.getElementById('name').placeholder = PH.touch() ? 'NAME' : 'Guest';
  if (title) title.textContent = app.joinKind === 'hub' ? 'JOIN HUB ROOM' : 'JOIN ONLINE';
  if (note) note.textContent = app.joinKind === 'hub' ? '12-character code. It finds the match. It does not sign you in.' : 'Practice relay. No Tickets.';
  app.joinCursor = Math.min(code.value.length, length - 1);
  const padHint = document.getElementById('joinPad');
  if (padHint) padHint.hidden = !I.devices().some(I.isPad);
  placeJoin();
  code.focus();
}
// A phone's keyboard covers half of the screen without resizing the page: the dialog keeps to the
// part that is left, in one row when that is low and wide.
const inSight = window.visualViewport;
function placeJoin() {
  if (joinBox.hidden) return;
  const on = !!inSight && PH.touch(), px = n => (on ? Math.round(n) + 'px' : '');
  Object.assign(joinBox.style, on ? { top: px(inSight.offsetTop), left: px(inSight.offsetLeft), width: px(inSight.width), height: px(inSight.height), right: 'auto', bottom: 'auto' }
    : { top: '', left: '', width: '', height: '', right: '', bottom: '' });
  joinBox.classList.toggle('touch', on);
  joinBox.classList.toggle('low', on && inSight.height < 260 && inSight.width > 540);
}
if (inSight) for (const type of ['resize', 'scroll']) inSight.addEventListener(type, placeJoin);
codeField.addEventListener('input', e => {
  codeField.setCustomValidity(''); joinError.hidden = true; sfx('type');
  // One more letter in a full field is not taken, as with a maxlength of the code's size.
  const extra = e.inputType === 'insertText' && codeWas.length === joinLength() && codeField.value.length > codeWas.length;
  const want = extra ? codeWas : tidyCode(codeField.value);
  // A phone keyboard may still be composing the word: leave plain letters alone until it is done.
  if (want !== (e.isComposing ? codeField.value.toUpperCase() : codeField.value)) {
    const atEnd = codeField.selectionStart >= codeField.value.length, at = codeField.selectionStart;
    codeField.value = want;
    if (!atEnd) codeField.setSelectionRange(at, at);
  }
  codeWas = codeField.value;
});
// By touch the dialog says what is wrong itself: the browser's bubble hides behind the keyboard.
codeField.addEventListener('invalid', e => {
  if (!PH.touch()) return;
  e.preventDefault();
  const odd = Array.from(tidyCode(codeField.value)).find(ch => !CODE_ALPHABET.includes(ch));
  joinError.textContent = odd ? 'Codes have no ' + odd + '. Check the code.' : 'Enter all ' + joinLength() + ' characters of the room code.';
  joinError.hidden = false; codeField.focus(); sfx('error');
});
document.getElementById('joinForm').addEventListener('submit', e => {
  e.preventDefault();
  const code = tidyCode(codeField.value), name = document.getElementById('name').value.trim() || 'Guest';
  const len = joinLength();
  if (code.length!==len || Array.from(code).some(ch=>!CODE_ALPHABET.includes(ch))) {
    codeField.setCustomValidity('Enter the '+len+'-character room code.'); codeField.reportValidity(); codeField.focus(); sfx('error'); return;
  }
  if (app.joinKind === 'hub' && !app.authority && !hubReady()) { // after a reload the sign-in may still be on its way
    const known = hubSession() && hubSession().state.ready;
    joinError.textContent = known ? 'No hub session on this page. Reload it, or sign in to the hub.' : 'Not signed in to the hub yet. Try again in a moment.'; joinError.hidden = false; sfx('error');
    return;
  }
  snd('ensure'); sfx('confirm');
  enterRoom({ kind: app.joinKind, code, name });
});
document.getElementById('cancelJoin').addEventListener('click', () => {
  hideJoin(); app.screen = 'title'; sfx('back');
  // JOIN HUB attached an idle server controller before the dialog: cancelling drops it again.
  if (app.joinKind === 'hub' && app.role === 'banked') { if (app.authority) app.authority.leave(); app.authority = null; app.role = 'local'; }
});
// Esc backs out of the dialog. The page key handler skips text fields, so it is caught here.
// Tab stays inside it and wraps, and Enter on a button must not also press a menu item behind it.
joinBox.addEventListener('keydown', e => {
  if (e.code === 'Escape') {
    e.preventDefault();
    document.getElementById('cancelJoin').click();
  } else if (e.code === 'Tab') {
    const stops = Array.from(joinBox.querySelectorAll('input, button')), at = stops.indexOf(document.activeElement);
    e.preventDefault();
    stops[(at + (e.shiftKey ? stops.length - 1 : 1)) % stops.length].focus();
  } else if ((e.code === 'Enter' || e.code === 'Space') && e.target.tagName === 'BUTTON') {
    e.preventDefault();
    I.swallow(e.code);
    if (!e.repeat) e.target.click();
  }
});
// Give the keyboard back to the game once the dialog closes.
function hideJoin() {
  joinBox.hidden = true; setJoinWait(null);
  const el = document.activeElement;
  if (el && joinBox.contains(el) && el.blur) el.blur();
}

// God mode: press 9 twice within 0.75 s during a battle (same input as Sproto Arcade).
let lastNine = -Infinity;
// FULL SCREEN picked with a key: toggled here, inside the key's own handler, because browsers
// only grant full screen to a user gesture. The key is swallowed so the frame does not act on it.
function fsKey(e) {
  if (e.repeat || app.frozen || app.hub.confirming || app.confirmMain || app.panel || app.items || app.controls) return false;
  const m = app.pauseMenu;
  const item = app.radio ? radioItems()[app.radio.sel] : m ? (m.dev === 'keys' ? pauseMenuItems()[m.sel] : '') : app.screen === 'title' ? titleItems()[app.menu] : '';
  if (!item || !item.startsWith('FULL SCREEN')) return false;
  const L = I.LAYOUTS;
  if ([].concat(L.k1.a, L.k1.start, L.k2.a, L.k2.start).indexOf(e.code) < 0) return false;
  I.swallow(e.code);
  toggleFullscreen();
  return true;
}
function onKeyDown(e) {
  if (e.target && e.target.tagName === 'INPUT') return;
  app.keySeen = true;
  if (app.screen === 'join') return; // the dialog handles its own keys
  if (controlsKey(e)) return;
  if (I.isShortcut(e)) return; // a browser shortcut (Ctrl+P, Cmd+B), not a game key
  if (fsKey(e)) return;
  // In browser full screen Esc belongs to the browser: it leaves full screen and does nothing else.
  if (e.code === 'Escape' && (document.fullscreenElement || performance.now() - fsLeftAt < 500)) return;
  if (app.items) { if (e.code === 'Escape' && !e.repeat) itemsUI.close(); if (e.code === 'Tab') e.preventDefault(); return; }
  if (app.controls) { if (e.code === 'Escape' && !e.repeat) closeControls(); if (e.code === 'Tab') e.preventDefault(); return; }
  if (app.radio && (e.code==='Escape' || e.code==='KeyP')) { if(!e.repeat) closeRadio(); return; }
  if (app.screen==='title' && e.code==='Tab' && !app.controls) return;
  if (app.panel || roomIsNew()) { if (app.panel && e.code === 'Escape' && !e.repeat) closePanel(); if (e.code === 'Tab') e.preventDefault(); return; }
  if (app.confirmMain) { if (e.code === 'Escape') { app.confirmMain = false; sfx('back'); } return; }
  if (e.code === 'Tab') {
    if (e.preventDefault) e.preventDefault();
    if (!e.repeat && !app.hub.confirming && MENU_SCREENS.indexOf(app.screen) >= 0) { if (app.pauseMenu) resumeMenu(); else openPauseMenu('keys'); }
    return;
  }
  if (e.code === 'Escape' && app.pauseMenu && app.screen !== 'game') { resumeMenu(); return; }
  if (app.screen === 'loading' && app.loadErr && !e.repeat && (e.code === 'Enter' || e.code === 'KeyF' || e.code === 'Space')) { bootAssets(); return; }
  if (!e.repeat && e.code === 'KeyB') { requestHubReturn(runLive()); return; }
  if (app.hub.confirming && e.code === 'Escape') { cancelHubReturn(); return; }
  if ((e.code === 'Digit9' || e.code === 'Numpad9') && !e.repeat && app.screen === 'game') {
    if (e.timeStamp - lastNine <= 750) {
      lastNine = -Infinity;
      toggleGod();
    } else lastNine = e.timeStamp;
  } else if (!e.repeat) lastNine = -Infinity;
  if (e.code === 'Escape' && app.screen === 'brief') { closeBrief(true); return; }
  if (e.code === 'Escape' && app.screen === 'stages') { stagesBack(); return; }
  if (e.code === 'Escape' && app.screen === 'lobby') {
    if (app.roster) closeRoster();
    else leaveLobby();
    return;
  }
  // Esc or P opens the pause menu in a run and closes any open one. Local play pauses; online and
  // server matches keep running with the keyboard's inputs held (what P alone used to do there).
  if ((e.code === 'Escape' || e.code === 'KeyP') && !e.repeat && app.screen === 'game') {
    if (app.pauseMenu) resumeMenu(); else openPauseMenu('keys');
    return;
  }
  if (e.code === 'KeyM') { snd('toggle'); sfx('toggle'); }
}
addEventListener('keydown', onKeyDown);

// ---------- drawing screens ----------
const T = R.text;
const padUI = () => I.lastKind() === 'pad'; // the last device used picks the prompts
const TAP = PierMenus.phone; // the large buttons and texts for a finger
function drawTitle() {
  PierMenus.title(
    g,
    { hit, storyLine: storyQuery().story && window.Story.titleLine() },
    app,
    titleItems(),
    chooseMenu
  );
}
const lobbyUI = {
  get playableFids() { return playableFids(); },
  T,
  hit,
  modal,
  padUI,
  cpuSeat,
  canEditSeat,
  tierForSlot,
  leave: leaveLobby,
  practice: abandonBanked,
  nextDevice: nextCrewDevice,
  claim: claimCrewDevice,
  release: releaseCrewSeat,
  openRoster,
  closeRoster,
  confirmLobby,
  pickLobby,
  selectFighter,
  bankedPayLine,
  sfx,
  shareCode,
  practiceTag: 'PRACTICE — NO TICKETS'
};
// SHARE CODE on the crew board. A browser shares or copies only inside the tap's own handler.
function shareCode() {
  const code = app.code, nav = navigator;
  if (!code) return;
  sfx('confirm');
  const copy = () => {
    const show = () => toast('Room code: ' + code);
    try { nav.clipboard.writeText(code).then(() => toast('Code copied: ' + code), show); } catch (err) { show(); }
  };
  if (!nav.share) { copy(); return; }
  const data = { title: 'Sproto Coop Battle', text: 'Join my Sproto Coop Battle room. Code: ' + code };
  // The ?room= link opens the join dialog of the practice relay, so a hub code goes without it.
  if (code.length === 4) data.url = location.origin + location.pathname + '?room=' + code;
  try { nav.share(data).catch(err => { if (!err || err.name !== 'AbortError') copy(); }); } catch (err) { copy(); }
}

function drawLobby() {
  if (window.PartyPicker) PartyPicker.draw(g, app, lobbyUI);
  else {
    if (roomIsNew() && !app.partyLoadFailed) app.roomAt = performance.now(); // there is nothing to see yet
    T(g, 'LOADING PARTY…', S.W / 2, S.H / 2, 9, '#fff', 'center');
    if (app.partyLoadFailed) {
      const again = () => { app.partyLoadFailed = false; app.partyLoading = false; };
      if (PH.touch()) { TAP.tap(g, { hit }, 220, 200, 200, 56, 'TAP TO RETRY', again, { main: true, size: 12 }); return; }
      T(g, 'CLICK TO RETRY', S.W / 2, S.H / 2 + 26, 7, '#ffd23d', 'center');
      hit(200, 149, 240, 90, again);
    }
  }
}
function setChartStage(i) {
  app.stageSel = i;
  app.lobbyDirty = true;
  sfx('move');
}
function stagesBack() { app.screen = 'lobby'; app.lobbyDirty = true; sfx('back'); }
function toggleFreePlay() {
  app.settings.freePlay = !app.settings.freePlay;
  P.saveSettings(app.settings);
  sfx('toggle');
}
function startChartStage() {
  if (!P.isOpen(app.progress.get(), app.stageSel, app.settings.freePlay)) {
    sfx('error');
    return;
  }
  sfx('confirm');
  if (storyQuery().story && !app.briefSeen) {
    openBriefing(() => startGame());
    return;
  }
  startGame();
}
function drawStages() {
  PierMenus.stages(g, app, {
    hit,
    select: setChartStage,
    isOpen: (i) => P.isOpen(app.progress.get(), i, app.settings.freePlay),
    start: startChartStage,
    toggle: toggleFreePlay,
    back: stagesBack,
    storyWarn: window.Story && storyQuery().story ? window.Story.stageWarn(app.stageSel, false) : ''
  });
}

function lerpSnap(a, b, k) {
  return R.interpolateSnapshot(a, b, k);
}
// Sound views, reused every frame: Audio2 reads them at once and keeps nothing but `mine`.
// Seats played on this device.
const mySeats = () => { const mine = mySeat(); return app.slots.map((s, i) => (mine(s) ? i : -1)).filter(i => i >= 0); };
// The end-of-run record and the clear of a stage, once each, from the snapshot being shown.
function noteProgress(snap, mine) {
  const over = snap.mode === 'gameover' || snap.mode === 'victory';
  if (snap.god) app.godSeen = true;
  if (!over) app.summary = null;
  else if (!app.summary) {
    const sum = P.summarize(snap), god = app.godSeen || !mine.length || (app.role === 'guest' && !guestRunCounts(sum)); // watching or God Mode: not a record
    let res = P.recordRun(app.progress.get(), sum, god);
    if (res.newBest) { app.progress.update(d => (res = P.recordRun(d, sum, god)).data); sfx('new_best'); }
    app.summary = { sum, res };
  }
  // In a server match the hub's server gives the Marina Anchor. This page only asks what it gave.
  if (app.role !== 'banked' || snap.mode !== 'clear') app.askedEarned = false;
  else if (!app.askedEarned) { app.askedEarned = true; if (snap.si === 0 && hubSession()) sayEarned(hubSession()); }
  // One completed stage advances the account's weapon access for every class.
  if (snap.mode === 'clear' && !app.godSeen && (app.role !== 'guest' || guestEarned(snap.si)) && mine.some(i => snap.players[i] && snap.players[i].st !== 'dead')) {
    const clear = P.clearStage(app.progress.get(), snap.si + 1);
    if (clear.opened || clear.recorded) {
      const next = app.progress.update(d => P.clearStage(d, snap.si + 1).data);
      const line = P.clearToast(clear, next, app.role === 'banked');
      if (line) { toast(line); sfx('unlock'); }
    }
  }
}
const LIVE_SOUND = { events: true }, BANKED_SOUND = { events: false };
const GAME_VIEW = { screen: 'game', mode: '', paused: false, snap: null, mine: null, cut: false, finale: false }, MENU_VIEW = { screen: '', paused: false };
function drawGame() {
  let snap;
  let banked = null;
  if (app.role === 'banked') {
    banked = app.authority ? app.authority.view() : null;
    if (!banked || !banked.snapshot) { app.view = null; return; } // drawLinkPanel says why
    noteStory(banked.snapshot);
    snap = lerpSnap(banked.prevSnapshot, banked.snapshot, (performance.now() - banked.snapAt) / (banked.snapGap || 100));
  } else if (app.role === 'guest') {
    if (!app.snap) return;
    snap = lerpSnap(app.prevSnap, app.snap, (performance.now() - app.snapAt) / app.snapGap);
  } else snap = S.snapshot(app.sim);
  if (calm.matches && snap.sk) snap = Object.assign({}, snap, { sk: 0 }); // no screen shake
  app.view = snap;
  noteRun(snap);
  // Seats played on this device get a marker so they can be found in a crowd.
  const mine = mySeats();
  // End of run: stage reached, time, per-player totals and this browser's best run.
  const over = snap.mode === 'gameover' || snap.mode === 'victory';
  const cut = app.story && app.story.cutscene && !app.story.cutscene.done;
  // Sound reads the drawn view in every role; a banked match sends no sim events (events: false).
  snd('snapshot', snap, banked ? BANKED_SOUND : LIVE_SOUND);
  const v = GAME_VIEW;
  v.mode = snap.mode; v.paused = !!app.paused || menuUp(); v.snap = snap; v.mine = mine; v.cut = !!cut; v.finale = !!cut && snap.mode === 'victory';
  snd('scene', v);
  noteProgress(snap, mine);
  // Banked weapon tiers are the server's: name a raise when this account's seat reports one.
  if (app.role === 'banked' && app.authority) {
    const own = app.slots.find(row => !cpuSeat(row) && row.owner && row.owner === app.authority.accountId());
    const tier = own ? own.weaponTier | 0 : 0;
    const line = P.serverTierToast(app.bankedTier || 0, tier);
    if (line) { toast(line); sfx('unlock'); }
    if (tier) app.bankedTier = tier;
  } else app.bankedTier = 0;
  // The orbit card stands in for the STAGE CLEAR! banner, which shows once the card is gone.
  R.drawWorld(g, snap, { local: mine, look: window.CoopItems ? CoopItems.look(mine[0]) : null, noBanner: over || !!(app.storyView && app.storyView.orbit) });
  drawStoryFx(snap, over, cut);
  if (over && !cut) {
    let why = String((snap.banner && snap.banner.sub) || '').replace(' · press START', '');
    if (snap.mode === 'gameover' && app.story && app.story.sting) why = (why ? why + ' · ' : '') + app.story.sting;
    if (PH.touch()) TAP.summary(g, { hit }, app.summary.sum, { why, local: mine, best: app.summary.res.best, newBest: app.summary.res.newBest, god: app.godSeen,
      wait: app.role === 'guest' ? 'WAITING FOR THE HOST' : '', lobby: app.role === 'guest' || app.role === 'banked' ? null : backToLobby, practice: banked && banked.offerPractice ? abandonBanked : null });
    const menuKey = (padUI() ? 'VIEW' : 'ESC') + ': MENU';
    const prompt = app.role === 'guest' ? 'WAITING FOR THE HOST · ' + menuKey : app.role === 'banked' ? menuKey : (padUI() ? 'START' : I.Controls.startLabel('k1')) + ': BACK TO THE LOBBY · ' + menuKey;
    if (!PH.touch()) R.drawSummary(g, app.summary.sum, { why, prompt, local: mine, best: app.summary.res.best, newBest: app.summary.res.newBest, god: app.godSeen, blink: Math.floor(app.t / 30) % 2 });
  }
  if (app.role === 'banked' && banked) {
    T(g, banked.payout || bankedPayLine(), S.W / 2, 46, PH.compact() ? 8 : 6, '#ffd23d', 'center'); // under the player panels
    const note = banked.background ? 'TAB IN BACKGROUND — MATCH CONTINUES' : banked.held ? 'YOUR INPUTS ARE HELD — MATCH CONTINUES' : banked.phase === 'reconnecting' ? (banked.restarting ? 'SERVER RESTARTING — RECONNECTING' + (banked.resumeMs > 0 ? ' IN ' + Math.ceil(banked.resumeMs / 1000) + 's' : '…') : 'RECONNECTING ' + Math.ceil((banked.reconnectMs || 0) / 1000) + 's — NOT A LOCAL HOST') : banked.stalledMs > 0 ? 'NO SIGNAL FROM THE SERVER. WAITING ' + Math.floor(banked.stalledMs / 1000) + 's' : '';
    if (note) drawNote(note);
    // By touch the link panel and the end of the run have a button for it, and a party's room has its own panel.
    if (banked.offerPractice && !PH.touch() && !app.panel) T(g, 'START BEGINS A NEW PRACTICE RUN', S.W / 2, 88, 6, '#fff', 'center');
  } else if (app.paused && !app.pauseMenu) { g.fillStyle = 'rgba(0,0,0,.5)'; g.fillRect(0, 0, S.W, S.H); T(g, 'PAUSED', S.W / 2, S.H / 2, 20, '#fff', 'center'); }
  if (app.role === 'guest' && performance.now() - app.snapAt > STALL_MS) drawNote('NO SIGNAL FROM THE HOST. WAITING ' + Math.floor((performance.now() - app.snapAt) / 1000) + 's');
  const free = app.slots.some(cpuSeat);
  if (free && !over && !PH.touch() && Math.floor(app.t / 40) % 2) T(g, padUI() ? 'PRESS A TO JOIN' : 'PRESS ATTACK TO JOIN', S.W / 2, S.H - 30, 6, '#7aff8a', 'center');
  // One finger player: the offer is for the WASD side, whose attack button reads JOIN meanwhile.
  if (free && !over && PH.touch() && nextCrewDevice() === 'k1' && Math.floor(app.t / 40) % 2) T(g, 'TAP JOIN TO PLAY', S.W / 2, S.H - 26, 12, '#7aff8a', 'center');
  // The touch controls have the lower corners.
  if (app.code && !PH.touch()) T(g, 'ROOM ' + app.code, S.W - 6, S.H - 6, 6, '#7aff8a', 'right');
  else if (app.code && !over) T(g, 'ROOM ' + app.code, S.W / 2, S.H - 7, 8, '#7aff8a', 'center');
}

// A strip under the player panels for the state of the connection.
const STALL_MS = 1500;
function drawNote(note) {
  if (PH.compact()) { TAP.message(g, note, 62); return; }
  g.fillStyle = 'rgba(0,0,0,.75)'; g.fillRect(0, 64, S.W, 16); T(g, note, S.W / 2, 72, 6, '#ffd23d', 'center');
}
function drawCallout(line) {
  const big = PH.compact(), tall = TAP.stacked(), size = tall ? 14 : big ? 10 : 7, step = tall ? 19 : big ? 15 : 12;
  // In landscape the MENU button of the touch controls has the right end of the strip.
  const w = PH.touch() && !tall ? S.W - 96 : S.W - 24;
  const rows = wrapStory(line.text, size, w - 16);
  // Between the player panels and the stage banner (from y 138), clear of the boss's head.
  const head = [line.cap, line.name && line.name.toUpperCase()].filter(Boolean).join('  ·  ');
  const h = 12 + ((head ? 1 : 0) + rows.length) * step, y = 66;
  g.fillStyle = 'rgba(8,6,16,.92)'; g.fillRect(12, y, w, h);
  g.fillStyle = line.color || '#ffd23d'; g.fillRect(12, y, 3, h);
  let yy = y + 5 + step / 2;
  if (head) { T(g, head, 24, yy, big ? size : 6, line.color || '#ffd23d', 'left', w - 16); yy += step; }
  rows.forEach(row => { T(g, row, 24, yy, size, '#fff', 'left', w - 16); yy += step; });
}
function drawStoryFx(snap, over, cut) {
  try { drawStoryFxNow(snap, over, cut); } catch (err) { console.warn('[story]', err); }
}
function drawStoryFxNow(snap, over, cut) {
  const seen = app.storyView;
  if (seen && seen.flicker && !calm.matches) { g.fillStyle = 'rgba(255,250,240,.22)'; g.fillRect(0, 0, S.W, S.H); }
  if (seen && seen.orbit && !cut) {
    g.fillStyle = 'rgba(4,6,18,.78)'; g.fillRect(0, 0, S.W, S.H);
    T(g, 'A PRESS. A LEDGER.', S.W / 2, S.H / 2 - 8, PH.compact() ? 14 : 10, '#d2c4ff', 'center');
    T(g, 'NO FACE. NO NAME.', S.W / 2, S.H / 2 + 14, PH.compact() ? 12 : 8, '#fff', 'center');
  }
  if (cut) { drawCutscene(); return; }
  if (!over && seen && seen.line) drawCallout(seen.line);
}
function drawCutscene() {
  const card = window.Story && window.Story.card(app.story);
  if (!card) return;
  say((card.name ? card.name + ': ' : '') + card.text);
  const go = how => () => { sfx('story'); window.Story.cutsceneAdvance(app.story, how); };
  const take = index => () => { app.story.cutscene.choice = index; window.Story.cutsceneAdvance(app.story, 'next'); };
  if (PH.touch()) {
    TAP.page(g, { hit }, { name: card.name, color: card.color, text: card.text, choices: card.choice ? [['WALK OUT', take(0)], ['THE BAR', take(1)]] : null,
      next: card.choice ? null : ['NEXT', go('next'), 'Next'], skip: card.choice ? ['END THE SCENE', go('skip'), 'Finish'] : [card.revealed ? 'SKIP AHEAD' : 'SKIP TO THE REVEAL', go('skip'), 'Skip ahead'] });
    return;
  }
  g.fillStyle = '#0a0816'; g.fillRect(0, 0, S.W, S.H); // the whole view, so no player panel shows cut in half
  g.fillStyle = '#ffd23d'; g.fillRect(24, 28, S.W - 48, 3);
  const rows = wrapStory(card.text, 8, S.W - 80);
  let y = 58;
  if (card.name) { T(g, card.name.toUpperCase(), S.W / 2, y, 8, card.color || '#fff', 'center'); y += 22; }
  rows.forEach(row => { T(g, row, S.W / 2, y, 8, '#fff', 'center', S.W - 80); y += 16; });
  if (card.choice) {
    [['WALK OUT', 0], ['THE BAR', 1]].forEach(([label, index]) => {
      const x = S.W / 2 - 130 + index * 140;
      g.fillStyle = card.choiceAt === index ? '#ffd23d' : '#241c38';
      g.fillRect(x, 250, 120, 22);
      T(g, label, x + 60, 261, 7, card.choiceAt === index ? '#1a1208' : '#fff', 'center');
      hit(x, 250, 120, 22, take(index), null, label);
    });
    T(g, 'LEFT / RIGHT CHOOSES  ·  ATTACK CONFIRMS', S.W / 2, 292, 6, '#c8c6e0', 'center');
  }
  else hit(200, 286, 240, 40, go('next'), null, 'Next');
  hit(24, 330, S.W - 48, 24, go('skip'), null, card.choice ? 'Finish' : 'Skip ahead');
  T(g, card.choice ? 'START ENDS THE SCENE' : 'ATTACK NEXT  ·  START SKIPS ' + (card.revealed ? 'AHEAD' : 'TO THE REVEAL'), S.W / 2, S.H - 46, 6, '#ffd23d', 'center');
}
function drawBrief() {
  const brief = app.brief;
  if (!brief) return;
  const row = brief.rows[brief.index];
  if (row) say((row.name ? row.name + ': ' : '') + row.text);
  const go = how => { window.Story.advanceBrief(app.brief, how); if (app.brief && app.brief.done) closeBrief(false); };
  if (PH.touch()) {
    TAP.page(g, { hit }, { head: 'THE BAR IS CLOSED', sub: 'SAME FLOORS. WRONG LIGHT.', name: row && row.name, color: row && row.color, text: row ? row.text : '', foot: (brief.index + 1) + ' / ' + brief.rows.length,
      next: ['NEXT', () => { sfx('story'); go('next'); }, 'Next'], skip: ['SKIP', () => { sfx('confirm'); go('skip'); }, 'Skip briefing'], back: ['BACK', () => closeBrief(true), 'Back'] });
    return;
  }
  g.fillStyle = '#100c1c'; g.fillRect(0, 0, S.W, S.H);
  g.fillStyle = '#ffd23d'; g.fillRect(0, 0, S.W, 3);
  T(g, 'THE BAR IS CLOSED', S.W / 2, 36, 12, '#ffd23d', 'center');
  T(g, 'SAME FLOORS. WRONG LIGHT.', S.W / 2, 58, 7, '#fff', 'center');
  if (row && row.name) T(g, row.name.toUpperCase(), S.W / 2, 110, 8, row.color || '#fff', 'center');
  wrapStory(row ? row.text : '', 8, S.W - 80).forEach((text, i) => T(g, text, S.W / 2, 140 + i * 18, 8, '#fff', 'center', S.W - 80));
  T(g, (brief.index + 1) + ' / ' + brief.rows.length, S.W / 2, 250, 7, '#c8c6e0', 'center');
  T(g, padUI() ? 'A NEXT  ·  START SKIPS  ·  B BACK' : 'ATTACK NEXT  ·  ENTER SKIPS  ·  ESC BACK', S.W / 2, 300, 7, '#ffd23d', 'center');
  // Over the words of the line above.
  hit(165, 270, 110, 42, () => go('next'), null, 'Next');
  hit(275, 270, 110, 42, () => go('skip'), null, 'Skip briefing');
  hit(385, 270, 90, 42, () => closeBrief(true), null, 'Back');
}
function drawPauseMenu() {
  const m = app.pauseMenu,
    items = pauseMenuItems();
  if (m.sel >= items.length) m.sel = 0;
  modal();
  PierMenus.radio(
    g,
    app,
    { hit },
    m.lost ? m.lost + ' LOST' : m.screen === 'game' && app.role === 'local' ? 'PAUSED' : 'CREW RADIO',
    items,
    m.sel,
    (i) => {
      m.sel = i;
      pauseMenuChoose(items[i]);
    },
    (i) => {
      m.sel = i;
    },
    resumeMenu
  );
}
function drawRadioSettings() {
  const r = app.radio;
  modal();
  PierMenus.radio(
    g,
    app,
    { hit, nudge: radioNudge },
    'SETTINGS',
    radioItems(),
    r.sel,
    chooseRadio,
    (i) => {
      r.sel = i;
    },
    closeRadio
  );
}

// A small MENU box for the mouse (and a reminder of the keys) on the lobby, stage select and runs.
function drawMenuButton() {
  if (menuUp() || app.roster || MENU_SCREENS.indexOf(app.screen) < 0) return;
  const game = app.screen === 'game';
  if (PH.touch() && (game || PH.compact())) {
    // The touch controls have their own MENU button during a run; this one is for before and after.
    const mode = game && app.view ? app.view.mode : '', cut = app.story && app.story.cutscene && !app.story.cutscene.done;
    if (!game || !app.view || ((mode === 'gameover' || mode === 'victory') && !cut)) TAP.menuButton(g, { hit }, () => openPauseMenu('keys'));
    return;
  }
  if (game && matchMedia('(pointer: fine)').matches && performance.now() - app.mouseAt > 3000) return; // in a run only while the mouse is used
  const label = (padUI() ? 'VIEW ' : PH.touch() ? '' : game ? 'ESC ' : 'TAB ') + 'MENU', w = label.length * 5 + 10, x = S.W - w - 2, y = game ? 54 : 1;
  g.fillStyle = 'rgba(10,8,22,.85)'; g.fillRect(x, y, w, 12);
  g.strokeStyle = '#ffd23d'; g.lineWidth = 1; g.strokeRect(x + 0.5, y + 0.5, w - 1, 11);
  T(g, label, x + w / 2, y + 6, 5, '#ffd23d', 'center');
  hit(x, y, w, 12, () => openPauseMenu('keys'), null, 'Open crew radio');
}
// A yes / no question in the style of the RETURN TO THE BAR? box, with mouse buttons.
function drawConfirm(title, yes, no) {
  modal();
  if (PH.touch()) { TAP.ask(g, { hit }, title, yes, no); return; }
  g.fillStyle = 'rgba(10,8,22,.97)'; g.fillRect(48, 140, S.W - 96, 72);
  g.fillStyle = '#ffd23d'; g.fillRect(48, 140, S.W - 96, 3);
  T(g, title, S.W / 2, 156, 10, '#ffd23d', 'center');
  T(g, padUI() ? 'A CONFIRMS    B CANCELS' : 'ATTACK CONFIRMS    JUMP CANCELS', S.W / 2, 174, 6, '#fff', 'center');
  [['YES', yes, S.W / 2 - 70], ['NO', no, S.W / 2 + 10]].forEach(([s, act, bx]) => {
    g.strokeStyle = '#ffd23d'; g.lineWidth = 1; g.strokeRect(bx + 0.5, 186.5, 59, 15);
    T(g, s, bx + 30, 194, 7, '#fff', 'center');
    hit(bx, 186, 60, 16, act, null, s);
  });
}
function drawControls() {
  const c = app.controls, d = CTRL_TABS[c.tab], pad = I.isPad(d), rows = controlsRows(), cfg = CC.get();
  if (c.row >= rows.length) c.row = rows.length - 1;
  modal();
  if (PH.compact()) { drawControlsPhone(c, d, pad, rows, cfg); return; }
  g.fillStyle = '#0a0816'; g.fillRect(0, 0, S.W, S.H);
  g.fillStyle = '#ffd23d'; g.fillRect(0, 0, S.W, 3);
  T(g, 'CONTROLLER SETTINGS', 12, 16, 12, '#ffd23d');
  T(g, 'SAVED IN THIS BROWSER', S.W - 12, 16, 5, '#9a98b8', 'right');
  CTRL_TABS.forEach((t, i) => {
    const x = 12 + i * 103, on = i === c.tab, live = !I.isPad(t) || CC.padPresent(+t.slice(2));
    g.fillStyle = on ? 'rgba(255,210,61,.22)' : 'rgba(255,255,255,.08)'; g.fillRect(x, 28, 99, 14);
    if (on) { g.strokeStyle = '#ffd23d'; g.lineWidth = 1; g.strokeRect(x + 0.5, 28.5, 98, 13); }
    T(g, devName(t), x + 50, 35, 6, on ? '#ffd23d' : live ? '#fff' : '#6a6888', 'center');
    hit(x, 28, 99, 14, () => { c.tab = i; c.cap = null; c.msg = ''; },null,devName(t)+' bindings');
  });
  const list = pad ? cfg.pads[+d.slice(2)] : cfg.keys[d];
  rows.forEach((r, i) => {
    const y = 54 + i * 17, on = i === c.row, capping = on && c.cap;
    if (on) { g.fillStyle = capping ? 'rgba(255,90,90,.25)' : 'rgba(255,210,61,.14)'; g.fillRect(12, y - 8, S.W - 24, 16); }
    const col = on ? '#ffd23d' : '#e8e6f8';
    hit(12, y - 8, S.W - 24, 16, () => { c.row = i; controlsChoose(r); }, () => { if (!c.cap) c.row = i; },ACTION_NAMES[r]?'Rebind '+ACTION_NAMES[r]:r==='back'?'Back to menu':r==='reset'?'Reset bindings':'Adjust dead zone');
    if (r === 'back') { T(g, 'BACK', 24, y, 7, col); return; }
    if (r === 'reset') { T(g, 'RESET TO DEFAULTS' + (pad ? '' : ' (BOTH KEYBOARD SIDES)'), 24, y, 7, col); return; }
    if (r === 'dz') {
      T(g, 'LEFT STICK DEAD ZONE', 24, y, 7, col);
      T(g, '<  ' + Math.round(cfg.dz[+d.slice(2)] * 100) + '%  >', 260, y, 7, '#fff');
      hit(250, y - 8, 30, 16, () => { c.row = i; nudgeDeadzone(-1, false); });
      hit(300, y - 8, 30, 16, () => { c.row = i; nudgeDeadzone(1, false); });
      return;
    }
    T(g, ACTION_NAMES[r], 24, y, 7, col);
    let keys = (list[r] || []).map(b => bindLabel(d, b)).join('  ') || 'NONE';
    if (pad && 'lrud'.indexOf(r) >= 0) keys += '  + LEFT STICK';
    if (!pad && r === 'j' && I.GAME_LAYOUTS[d].j.length > list.j.length) keys += '  (+ SPACE IN BATTLE)';
    T(g, capping ? (pad ? 'PRESS A BUTTON ON ' + devName(d) + '…' : 'PRESS A KEY…') : keys, 260, y, 7, capping ? '#ff8a8a' : '#fff');
  });
  const info = pad
    ? ['MENUS: A OK, B BACK. START: PAUSE MENU. VIEW: MENU. THE LEFT STICK ALWAYS MOVES.', 'DOUBLE-TAP LEFT/RIGHT: DASH · DOWN+SPECIAL: SAVED POWER-UP · TAP SPECIAL: SPIN']
    : ['FIXED KEYS: ESC / P PAUSE · TAB MENU · M SOUND · B BAR · N N FEEDBACK · 9 9 GOD MODE', 'DOUBLE-TAP LEFT/RIGHT: DASH · DOWN+SPECIAL: SAVED POWER-UP · TAP SPECIAL: SPIN'];
  info.forEach((l, k) => T(g, l, S.W / 2, 268 + k * 11, 7, '#c8c6e0', 'center', S.W - 24));
  const msg = c.cap ? (pad ? 'PRESS THE NEW BUTTON FOR ' + ACTION_NAMES[c.cap.action] + ' · VIEW OR ESC CANCELS' : 'PRESS THE NEW KEY FOR ' + ACTION_NAMES[c.cap.action] + ' · ESC CANCELS')
    : pad && !CC.padPresent(+d.slice(2)) ? devName(d) + ' IS NOT CONNECTED. PRESS ANY BUTTON ON IT.' : c.msg;
  if (msg) T(g, msg, S.W / 2, 300, 7, c.cap ? '#ff8a8a' : '#7aff8a', 'center', S.W - 24);
  T(g, padUI() ? 'UP/DOWN CHOOSE · LEFT/RIGHT DEVICE · A CHANGE · B BACK' : 'UP/DOWN CHOOSE · LEFT/RIGHT DEVICE · ENTER / ATTACK CHANGE · ESC BACK', S.W / 2, 340, 6, '#c8c6e0', 'center');
}

// The same bindings for a finger: tap an action, then press the key or pad button to give it.
function drawControlsPhone(c, d, pad, rows, cfg) {
  const list = pad ? cfg.pads[+d.slice(2)] : cfg.keys[d], turn = (i, dir) => { c.row = i; nudgeDeadzone(dir, false); };
  TAP.bindings(g, { hit }, {
    tabs: CTRL_TABS.map((t, i) => ({ name: devName(t), on: i === c.tab, pick: () => { c.tab = i; c.row = 0; c.cap = null; c.msg = ''; } })),
    rows: rows.map((r, i) => ({
      name: r === 'back' ? 'BACK' : r === 'reset' ? 'RESET TO DEFAULTS' : r === 'dz' ? 'DEAD ZONE ' + Math.round(cfg.dz[+d.slice(2)] * 100) + '%' : ACTION_NAMES[r].replace(/ \/ .*/, ''),
      label: ACTION_NAMES[r] ? 'Rebind ' + ACTION_NAMES[r] : r === 'back' ? 'Back to menu' : r === 'reset' ? 'Reset bindings' : 'Adjust dead zone',
      keys: ACTION_NAMES[r] ? (list[r] || []).slice(0, 2).map(b => bindLabel(d, b)).join(' ') || 'NONE' : '',
      capping: !!c.cap && c.cap.action === r, act: () => { c.row = i; controlsChoose(r); }, nudge: r === 'dz' ? dir => turn(i, dir) : null,
    })),
    note: c.cap ? 'PRESS THE NEW ' + (pad ? 'BUTTON' : 'KEY') + ' FOR ' + ACTION_NAMES[c.cap.action] : pad && !CC.padPresent(+d.slice(2)) ? devName(d) + ' IS NOT CONNECTED. PRESS ANY BUTTON ON IT.' : c.msg,
    info: 'FOR A KEYBOARD OR PAD CONNECTED TO THIS PHONE',
  });
}

// ---------- main loop ----------
// Runs through the crash guard: it always reschedules, a throw ends that frame (no further fixed
// steps), and after three failing frames in a row the game pauses behind the panel.
function frameStep(now) {
  const dt = Math.min(250, now - (app.last || now)); app.last = now; app.t++;
  I.poll(now);
  // Gamepad-only players: try to start sound on a pad press, and say once if the browser wants a key or click.
  if (I.padPressed() && !app.soundHinted && aud('padNeedsGesture') && !aud('isMuted')) { app.soundHinted = true; toast('SOUND IS OFF UNTIL A KEY PRESS OR CLICK'); }
  noteRole();
  if (!app.frozen) watchPads();
  if (app.screen === 'lobby') {
    if (!window.PartyPicker && !app.partyLoading) {
      app.partyLoading = true;
      loadGameScript('party-picker', 'PartyPicker').catch(() => { app.partyLoadFailed = true; });
    }
    if (!window.SproAI && !app.partyAiLoading && (app.role === 'local' || app.role === 'host')) {
      app.partyAiLoading = true;
      loadGameScript('ai', 'SproAI').catch(() => {}); // Start retries if the prefetch failed.
    }
  } else app.roster = null;
  if (app.screen === 'title' && !window.NetHub && !app.netHubLoading && hubReady()) {
    app.netHubLoading = true;
    loadNetHub().catch(() => {}); // the hub buttons retry
  }
  if (app.booted && !app.itemsLoading && !window.CoopItems && hubSession() && Object.keys(hubSession().state.worn || {}).length) {
    app.itemsLoading = true;
    loadItems().catch(() => {}); // without it the game shows no looks
  }
  partyFrame(now);
  if (app.screen !== 'game') { seen.run = false; app.summary = null; app.godSeen = false; MENU_VIEW.screen = app.screen; MENU_VIEW.paused = menuUp(); snd('scene', MENU_VIEW); }
  // The feedback window is open over local play: the game holds still and reads no input.
  if (app.frozen) { /* frozen */ }
  else if (app.screen === 'join') joinPadInput();
  else if (app.screen === 'loading') { if (app.loadErr) loadErrorPadInput(); }
  else { app.panel = hubPanel(); localDevicesInput(); }
  I.endFrame();
  // Whether the crash guard counts this frame as good: while the host sim runs, only a frame in
  // which a fixed step ran cleanly does, so a step that always throws still trips the panel at
  // 120/144 Hz. A throwing step drops the backlog instead of rerunning on a half-applied tick.
  let judged = true;
  if (app.screen === 'game' && app.role !== 'guest' && app.role !== 'banked' && app.sim && !app.paused && !app.frozen && !(app.hub.confirming && app.role === 'local')) {
    judged = C.fixedSteps(app, STEP, dt, hostStep) > 0 || dt === 0;
  }
  if (app.role === 'banked' && app.authority) {
    app.authority.setBackground(document.visibilityState === 'hidden');
    app.authority.pump(now);
  }
  if (app.role === 'guest' && app.net && app.net.open && app.screen === 'game') sendGuestInput(now, app.hub.confirming || app.frozen);
  else guestSend.reset();
  if (HOST_SETUP.indexOf(app.screen) >= 0 && app.role === 'host' && (app.lobbyDirty || now - app.lobbySentAt > 1000)) broadcastLobby();

  hits.length = 0;
  const density = cv.width / S.W;
  g.setTransform(density, 0, 0, density, 0, 0); g.imageSmoothingEnabled = false;
  g.fillStyle = '#000'; g.fillRect(0, 0, S.W, S.H);
  if (app.screen === 'loading' && PH.touch()) {
    T(g, app.loadErr ? 'COULD NOT LOAD ART' : 'LOADING SPROTOS…', S.W / 2, S.H / 2 - 20, 18, '#fff', 'center');
    if (app.loadErr) TAP.tap(g, { hit }, 200, 200, 240, 60, 'TAP TO RETRY', bootAssets, { main: true, size: 14 });
    else { g.fillStyle = '#3a3558'; g.fillRect(120, S.H / 2 + 16, 400, 12); g.fillStyle = '#ffd23d'; g.fillRect(120, S.H / 2 + 16, 400 * (app.loadK || 0), 12); }
  }
  else if (app.screen === 'loading') {
    T(g, app.loadErr ? 'COULD NOT LOAD ART' : 'LOADING SPROTOS…', S.W / 2, S.H / 2 - 8, 10, '#fff', 'center');
    if (!app.loadErr && storyQuery().story && window.Story) T(g, window.Story.loadingLine(), S.W / 2, S.H / 2 - 26, 7, '#7aff8a', 'center', S.W - 40);
    g.fillStyle = '#3a3558'; g.fillRect(170, S.H / 2 + 16, 300, 6);
    g.fillStyle = '#ffd23d'; g.fillRect(170, S.H / 2 + 16, 300 * (app.loadK || 0), 6);
    if (app.loadErr) T(g, padUI() ? 'A RETRIES' : 'ATTACK OR ENTER RETRIES', S.W / 2, S.H / 2 + 40, 7, '#ff8a8a', 'center');
  }
  else if (app.screen === 'brief') drawBrief();
  else if (app.screen === 'title' || app.screen === 'join') drawTitle();
  else if (app.screen === 'lobby') drawLobby();
  else if (app.screen === 'stages') drawStages();
  else if (app.screen === 'game') drawGame();
  if (!app.controls && !app.items && (app.screen==='game' || app.hub.kind==='account' || app.hub.kind==='guest')) drawHubStatus();
  drawCard();
  const cut = linkPanel(now);
  app.cutOff = !!cut;
  if (cut) drawLinkPanel(cut); else { if (!app.panel) saidPanel = ''; drawMenuButton(); }
  if (app.role === 'banked' && app.authority && app.msgT < 30 && waiting(app.authority.view())) { app.msg = app.queued ? app.authority.view().message : 'Opening the server room…'; app.msgT = 30; }
  if (app.pauseMenu) drawPauseMenu();
  if (app.radio) drawRadioSettings();
  if (app.controls) drawControls();
  if (app.items) CoopItems.draw(g, app, itemsUI);
  if ((app.panel = hubPanel())) drawLinkPanel(app.panel);
  else if (tripHolds()) modal();
  if (app.confirmMain) drawConfirm(app.confirmMain === 'signin' ? 'LEAVE THIS ' + (runLive() ? 'RUN' : 'ROOM') + ' TO SIGN IN?' : 'LEAVE THE RUN FOR THE MAIN MENU?', confirmLeave, () => { app.confirmMain = false; sfx('back'); });
  if (app.msgT <= 0 && app.msgNext.length) toastNext(...app.msgNext.shift());
  if (app.msgT > 0) {
    app.msgT -= dt * 60 / 1000;
    const clear = !app.radio && !app.controls && !app.items && !app.roster; // the pause menu leaves the top edge free
    if (cut) { /* its panel says what is going on */ }
    else if (PH.compact()) {
      // Clear of the buttons on every screen; in a run between the two thumbs.
      if (clear) TAP.message(g, app.msg, app.pauseMenu ? 0 : { title: 94, join: 94, lobby: app.card ? 54 : 244, stages: 278, game: 300 }[app.screen] || 262, app.screen === 'game' ? 300 : 640);
    } else if (clear) {
      // The title menu fills the lower screen, so its messages go above the Sprotos instead of
      // over a menu item.
      const my = app.pauseMenu ? 0 : app.screen === 'title' ? 93 : app.screen==='lobby' ? 46 : S.H - 52;
      g.fillStyle = 'rgba(0,0,0,.7)'; g.fillRect(0, my, S.W, 16);
      T(g, app.msg, S.W / 2, my + 8, 6, '#fff', 'center');
    }
  }
  if (app.hub.confirming) drawConfirm('RETURN TO THE BAR?', () => requestHubReturn(true), cancelHubReturn);
  syncActions();
  syncPhone(now, dt);
  return judged;
}
// The on-screen battle controls and the phone settings follow what this frame showed. Touch plays
// the WASD side, so the sim and both online modes see an ordinary keyboard seat.
// Their script is fetched only where a finger is used: with the title on a phone, else on the first touch.
const loadTouch = () => loadGameScript('touch', 'TouchControls');
let touchRetryAt = 0;
const ABILITY = { mage: 'ORB', healer: 'MEND', ranged: 'SHOT' };
function syncPhone(now, dt) {
  const snap = app.screen === 'game' ? app.view : null;
  const over = !!snap && (snap.mode === 'gameover' || snap.mode === 'victory');
  const covered = !!(menuUp() || app.confirmMain || app.hub.confirming || app.frozen || app.cutOff || app.panel);
  const seat = snap ? slotOf(ownerId(), 'k1') : -1;
  const player = (snap && snap.players.find(p => p.s === seat)) || null;
  const choosing = app.screen === 'lobby' || app.screen === 'stages';
  PH.sync({ screen: app.screen, playing: !!snap && !over, live: !!snap && !over && !app.paused,
    waiting: app.role !== 'local' && !over, // for the others: a phone that locks itself would lose the room
    party: choosing ? app.slots.filter(s => s.ctrl !== 'none').map(s => s.fid) : null,
    stage: app.role === 'guest' ? app.hostChoosing || 0 : app.role === 'banked' ? 0 : app.stageSel });
  PH.frame(now, dt);
  CB.remember(app.role !== 'local' && ['lobby', 'stages', 'brief', 'game'].includes(app.screen) || app.screen === 'game' ? { role: app.role, code: app.code, name: app.role === 'guest' ? app.guestName : '', link: linkRoom() } : null);
  if (!window.TouchControls) {
    if (PH.touch() && now >= touchRetryAt) loadTouch().catch(() => { touchRetryAt = performance.now() + 2000; });
    return;
  }
  window.TouchControls.sync({ on: !!snap && !over && !covered && PH.touch(), player, ability: (player && ABILITY[player.cl]) || '', online: app.role === 'guest' || app.role === 'banked', menu: () => openPauseMenu('keys') });
}
function bankedPayLine() {
  const view = app.authority && app.authority.view && app.authority.view();
  if (window.NetHub && window.NetHub.payoutCopy) return window.NetHub.payoutCopy(view && view.receipt);
  return 'TICKETS PAID BY SERVER, SEE BALANCE';
}
function drawHubStatus() {
  const h = app.hub;
  const who = (h.kind === 'account' ? 'ACCOUNT ' + h.label : h.kind === 'guest' ? 'GUEST' : h.kind === 'error' ? 'HUB ERROR' : 'OFFLINE') + (h.ended === 'saved' ? ' (ENDED)' : '') + (window.CoopItems && CoopItems.title() ? ' · ' + CoopItems.title().toUpperCase() : '');
  const bal = (h.kind === 'account' || h.kind === 'guest') && typeof h.balance === 'number' ? '   TICKETS ' + h.balance : '';
  const mode = app.role === 'banked' ? '   ·   ' + bankedPayLine() : '   ·   PRACTICE';
  if (PH.compact()) {
    // The crew board and the stage select show the mode and the pay line themselves.
    if (app.screen === 'title' && who !== 'OFFLINE') T(g, who + bal, S.W - 8, 62, 10, '#f8e6c2', 'right', 370);
  } else if (app.screen === 'game') {
    // In a run the strip is a short tag under the player panels, so it never hides the P1-P6 labels.
    // The banked payout line is already drawn by drawGame.
    const line = who + bal + (app.role === 'banked' ? '' : mode);
    g.fillStyle = 'rgba(0,0,0,.55)'; g.fillRect(0, 41, line.length * 5 + 12, 10);
    T(g, line, 6, 46, 5, '#c8c6e0');
  } else {
    const line=who+bal+mode, w=Math.min(286,line.length*5+12);
    g.fillStyle='rgba(0,0,0,.75)'; g.fillRect(S.W-w-7,38,w,11);
    T(g,line,S.W-12,44,5,'#f8e6c2','right',w-8);
  }
}
function cancelHubReturn() {
  const hub = window.CoopHub && window.CoopHub.session;
  if (hub) hub.cancelReturn();
  app.hub.confirming = false;
  sfx('back');
}
const HOST_SETUP = ['lobby', 'stages', 'brief'];
const guestSend = I.sendGate();
// idle: this guest is looking at something else, so its Sprotos stand still.
function sendGuestInput(now, idle) {
  // Reading takes a short press, so read only when the result can go out.
  if (!guestSend.ready(now) && !document.hidden) return;
  const inp = {};
  for (const s of app.slots) if (s.ctrl === 'remote' && s.owner === app.myId) inp[s.dev] = idle ? 0 : I.pack(I.read(s.dev));
  if (guestSend.due(JSON.stringify(inp), now) || document.hidden) app.net.send({ t: 'in', inp });
}
const frame = C.frameLoop(frameStep, crash);
requestAnimationFrame(frame);
// The font is self-hosted; still never let a slow or failed font load hold the title screen.
const FONT_WAIT_MS = 1500;
const fontReady = document.fonts
  ? Promise.race([document.fonts.load('10px "Press Start 2P"').catch(() => {}), new Promise(resolve => setTimeout(resolve, FONT_WAIT_MS))])
  : Promise.resolve();
// C2 load boundary: title waits on lobby art; a failed critical file stays on this screen until retry.
// The room in the page's own address. Read when it is needed: after a sign-in the address comes back late.
const linkRoom = () => new URLSearchParams(location.search).get('room') || '';
const gameScripts = new Map(), SCRIPT_WAIT_MS = 15000, scriptTries = {};
function loadGameScript(file, api) {
  if (window[api]) return Promise.resolve();
  if (gameScripts.has(file)) return gameScripts.get(file);
  const job = new Promise((resolve, reject) => {
    const script = document.createElement('script');
    // A retry asks under a new address, or the browser would wait on the first request with it.
    const src = window.AssetLoader.resolve('js/' + file + '.js', document.baseURI), tries = scriptTries[file] = (scriptTries[file] || 0) + 1;
    script.src = tries > 1 ? src + (src.includes('?') ? '&' : '?') + 'retry=' + (tries - 1) : src;
    const timer = setTimeout(() => script.onerror(), SCRIPT_WAIT_MS); // a request that hangs counts as failed
    script.onload = () => { clearTimeout(timer); if (window[api]) resolve(); else script.onerror(); };
    script.onerror = () => { clearTimeout(timer); script.remove(); gameScripts.delete(file); reject(new Error('could not load ' + file)); };
    document.head.appendChild(script);
  });
  gameScripts.set(file, job);
  return job;
}
function bootAssets() {
  if (app.loadErr) C.dismiss();
  app.loadErr = '';
  app.loadK = 0;
  app.screen = 'loading';
  return Promise.all([R.preload(k => (app.loadK = k)), fontReady, PH.touch() ? loadTouch() : null]).then(() => {
    if (app.booted) return;
    app.booted = true;
    app.screen = 'title';
    left = CB.recall();
    if (hubSession()) syncParty();
    if (partyRoom) enterParty(...partyRoom);
    else if (tripHolds()) comeInLater = true;
    else comeIn(cameBackIn);
  }, err => {
    app.loadErr = (err && err.message) || 'asset failed'; app.screen = 'loading';
    crash.report(err, 'boot'); // the same panel, with Retry
  });
}
let left = null, cameBackIn = false; // the room before this page; back from a sign-in before the title was up
// Once the title is up, and again when a sign-in put the player's address back later than that.
function comeIn(back) {
  const link = linkRoom(), known = left && (back || PH.touch());
  // The same address as before the reload: the room the player was in comes before the link's.
  if (link && !(known && left.code && left.link === link)) {
    showJoin();
    if (left && left.code === link) document.getElementById('name').value = left.name;
  } else if (known) reloaded(left, back);
}
// The phone threw the page away in the background and loaded it again, or the player signed in.
function reloaded(spot, back) {
  const hub = spot.role === 'banked';
  if ((hub && spot.code.length === 12) || (spot.role === 'guest' && spot.code.length === 4)) {
    showJoin(hub ? 'hub' : 'practice', spot.code);
    if (!hub) document.getElementById('name').value = spot.name;
    document.getElementById('joinNote').textContent = (back ? '' : 'The page was reloaded. ') + 'Join again to go back to your room.';
  } else if (!back) toast(hub ? 'The page was reloaded. The server match went on.' : 'The page was reloaded. That run is over.');
}
C.setRetry(bootAssets);
P.onSaveFailed(why => { toast(why === 'full' ? 'Browser storage is full. Progress and settings will not be kept.' : 'This browser blocks storage. Progress and settings will not be kept.'); sfx('error'); });
const hubJob = window.CoopHub ? window.CoopHub.boot({ release: releaseForHub, onChange: syncHub, progress: app.progress, onStart: signedIn }) : null;
// The player is back from the hub's sign-in, with the address they left.
function signedIn(start) {
  if (start !== 'signed_in' && start !== 'cancelled') return;
  app.storyQuery = null;
  if (app.booted && app.screen === 'title') comeIn(true); else cameBackIn = true;
}
// Another tab saved this player's progress (or this browser's): take it in. Settings stay per tab
// until reload; only progress has to agree across tabs.
addEventListener('storage', e => { if (app.progress.watches(e.key)) app.progress.refresh(); });
if (F && hubJob) F.boot(app, hubJob);
bootAssets();
// The labels of the menu on screen (title or pause menu), for browser tests.
app.menuItems = () => (app.radio ? radioItems() : app.pauseMenu ? pauseMenuItems() : app.screen === 'title' ? titleItems() : []);
window.SprotoApp = app; // handy for debugging and browser tests
})();
