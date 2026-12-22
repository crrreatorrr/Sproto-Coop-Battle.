// Story dialogue for Sproto Coop Battle. Presentation only: it never steps the sim,
// never pauses a fight, and never edits pinned combat state. The Egregore is named
// only inside the gated finale cutscene.
(function (root) {
'use strict';

const STORE = 'sproto-coop-story-v1';
const WARRANT_KEY = 'sproto-void-warrant';
const LIFE = 120;

// Defaults taken for the open questions in the approved dialogue document.
// The field in this repo is four seats and the climb is thirteen stages.
const DEFAULTS = [
  'The Egregore is a victory scene only. There is no secret boss.',
  'The last shot is the real Club HPOS10I, East Bay and Ernest. The bar pour is optional, not the ending.',
  'High Sproto stays off the roster. He is not a fifth fighter.',
  'Story runs keep Sheriff and Sprotel on a free CPU seat. Human picks are not overwritten. The other originals are not locked, because four seats cannot hold all six without benching Golden Sproto and Dumpstar.',
  'The finale plays after a victory that started on stage 1. A hub story flag (?cell=1 or ?story=hub) may open it from a later start. A mid-list practice hop keeps the current victory banner.',
  'Boss banners say worn by the Voice in every mode, including practice. The archetype name stays.',
  'Story lines are on unless the page is opened with ?story=0.',
  'The Void Warrant is carried only with ?warrant=1 or local storage sproto-void-warrant=1. It is not a new drop.',
  'Shadow Brand and Orbit Glass are client grants (toast and saved flag) on a story clear of stages 9 and 10. They pay no Tickets. The hub still has one event write, Marina Anchor, so these two are not reported there.',
  'Last Call Bar is fought before the Quiet Tick. The Voice still breaks mid-word on Summit Lockdown.',
  'Lines that stated a six-seat field now say four, matching the shipped party. The rest of the approved lines stay.',
  'The Quantum Cell door stays in the hub. This game only reads the story flag.',
  'The Peoples Bitcoin trough line is a different game and is not edited here.',
  'Shadow weapons and whether a CPU can take the UFO are unchanged.',
  'Barks never pause the sim. The briefing is before the fight. The cutscene is after victory, and Attack pages it. A browser that sets navigator.webdriver skips only that pre-fight page.',
];

const CAST = {
  sheriff: { id: 'sproto3106', name: 'Sproto Sheriff', color: '#ff655e', fallback: ['vamp', 'golden'] },
  vamp: { id: 'vamp', name: 'VAMP', color: '#5b83f4', fallback: ['sheriff'] },
  red: { id: 'guest09', name: 'Red Kev', color: '#ff5a5a', fallback: ['dumpstar', 'sheriff'] },
  sprotel: { id: 'guest10', name: 'Sprotel Bitcoin', color: '#d9ccaa', fallback: ['sheriff', 'golden'] },
  golden: { id: 'rivet', name: 'Golden Sproto', color: '#ffda55', fallback: ['sheriff'] },
  dumpstar: { id: 'dumpstar', name: 'Dumpstar', color: '#77a9ff', fallback: ['red'] },
  nobu: { name: 'Nobu', color: '#7aff8a', off: true },
  high: { name: 'High Sproto', color: '#e8e6f8', off: true },
  voice: { name: 'The Voice', color: '#ff8a8a', off: true },
  egregore: { name: 'The Egregore', color: '#d2c4ff', off: true },
  screen: { name: '', color: '#ffd23d', off: true },
};
const BY_ID = {};
Object.keys(CAST).forEach(key => { if (CAST[key].id) BY_ID[CAST[key].id] = key; });

const LEFTOVER = {
  bront: 'Fat Head Dave', vela: 'Morelight', crapto: 'Crapto', zephyr: 'Halloween 2008',
  sproto102: 'Collector', rune: 'Bongraker', bigswole: 'Big Swole', alpha777: 'Alpha 777',
  sprotosales: 'Bot Sales', sproto1668: 'Goldie',
};

function line(who, text) { return { who: who, text: text }; }
function stageBeat(stage, on, who, text, extra) {
  return Object.assign({ stage: stage, on: on, who: who, text: text, scripted: true }, extra || {});
}
function chain(stage, on, parts, extra) {
  return Object.assign({ stage: stage, on: on, series: parts, scripted: true, critical: true }, extra || {});
}

const REVIVE = [
  line('sheriff', "Revive! Don't leave him!"),
  line('golden', 'No one left below! Get him up!'),
  line('sprotel', "Get up. Bar's still waiting."),
  line('dumpstar', 'I got you. I got you.'),
  line('vamp', 'Up. Now.'),
  line('red', "I didn't come here to watch you lie there!"),
  line('nobu', 'Up! Up!'),
];
const GO_LINES = [
  line('sheriff', 'Wave down. Reload your feet.'),
  line('sprotel', "They're reprints. They'll come again."),
  line('golden', 'Go! All four!'),
  line('nobu', 'Seam still open. Keep going.'),
];
const UFO_LINES = [
  line('dumpstar', 'UFO! I got it!'),
  line('red', "Saucer's live!"),
  line('sheriff', "Laser the back line. Don't waste it."),
];
const POWER_LINES = {
  'SPROTO STORM!': line('red', 'Storm ready!'),
  'METEOR RAIN!': line('dumpstar', 'Meteors! Clear a lane!'),
  'CHAIN LIGHTNING!': line('vamp', 'Lightning. Ten and the machine.'),
};
const LANE_LINES = [
  line('vamp', 'Lanes. Move.'),
  line('sheriff', 'Out of the line of fire. Jump it.'),
];
const ADD_LINES = [
  line('dumpstar', "Adds! I've got range."),
  line('red', "They're reprinting mid-fight."),
];

const BEATS = [
  stageBeat(0, 'stage', 'sheriff', "Same dock. Water's wrong. Stay together.", { cap: 'SAME DOCK. WRONG WATER.', critical: true, fresh: true }),
  stageBeat(0, 'stage', 'sheriff', 'Wrong water again. We know the seam. Move.', { critical: true, cleared: true }),
  stageBeat(0, 'wave', 'golden', "All four. That's the rule from here.", { wave: 1, soloWho: 'nobu', soloText: "Salt isn't this. Real water's on the other side." }),
  stageBeat(0, 'wave', 'sprotel', "They come in like a reprint run. Don't get sentimental.", { wave: 2 }),
  stageBeat(0, 'wave', 'sheriff', "They go down. They don't wake. Keep walking.", { wave: 4 }),
  chain(0, 'boss', [line('voice', 'I already sank you once.'), line('sheriff', 'Not this crew.')], { cap: 'leftover of Fat Head Dave' }),
  chain(0, 'phase', [line('voice', 'Print them again.'), line('sprotel', "That's a press. I told you. Scrap it.")]),
  stageBeat(0, 'clear', 'sheriff', "That's a seam. Real water's on the other side.", { critical: true, cap: 'MARINA ANCHOR' }),

  stageBeat(1, 'stage', 'sprotel', "Those are my stools. I'm not pouring tonight.", { cap: 'CLOSED. HIS STOOLS.', critical: true }),
  stageBeat(1, 'wave', 'nobu', 'Safe house is empty on this side. I hate this light.', { wave: 1 }),
  stageBeat(1, 'wave', 'sprotel', "Regulars are reprints. Don't sit down.", { wave: 2 }),
  stageBeat(1, 'wave', 'sheriff', 'Last call is a fight. Push through.', { wave: 4 }),
  chain(1, 'boss', [line('voice', 'Good lighting for a cage.'), line('sprotel', "This isn't a venue. Scrap the show.")], { cap: 'leftover of Morelight' }),
  chain(1, 'phase', [line('voice', 'Look at me.'), line('vamp', 'Lanes. Not the mirrors.')]),
  stageBeat(1, 'clear', 'sprotel', "I'll open again when we're out. Not before.", { critical: true }),

  stageBeat(2, 'stage', 'red', 'This is where he woke up. We finish it.', { cap: 'WHERE HE WOKE.', critical: true }),
  stageBeat(2, 'wave', 'golden', "He stood up here. We don't kneel.", { wave: 1 }),
  stageBeat(2, 'wave', 'vamp', "Cuts in the walls. That's a loop's handwriting.", { wave: 2 }),
  stageBeat(2, 'wave', 'nobu', "Pump's ahead. It wants you asleep. Don't be.", { wave: 4 }),
  chain(2, 'boss', [line('voice', 'Stay in the mud. Stay asleep.'), line('red', "We're awake. Come get some.")], { cap: 'leftover of Crapto' }),
  chain(2, 'phase', [line('voice', "YOU SHOULDN'T BE AWAKE."), line('sheriff', "We heard that already. It didn't take.")]),
  stageBeat(2, 'clear', 'red', "He's still on the door. We're still walking.", { critical: true }),

  stageBeat(3, 'stage', 'dumpstar', "Broadcast's dead. Good.", { cap: 'BROADCAST DEAD.', critical: true }),
  stageBeat(3, 'wave', 'nobu', 'No dogs. No cones either. Still hate the floor.', { wave: 1 }),
  stageBeat(3, 'wave', 'sprotel', "This field used to name originals and copies. Don't listen for a host.", { wave: 2 }),
  stageBeat(3, 'wave', 'sheriff', 'Clear the field. Nobody else gets taken off it.', { wave: 4 }),
  chain(3, 'boss', [line('voice', 'Harvest is up. Yield is shadows.'), line('golden', "You're not taking anyone else.")], { cap: 'leftover of Halloween 2008' }),
  chain(3, 'phase', [line('voice', 'THE SHOW IS OVER. STAY IN THE YIELD.'), line('sheriff', "Show's over. We're not the yield. Next.")]),
  stageBeat(3, 'clear', 'dumpstar', "Field's ours. Keep walking.", { critical: true }),

  stageBeat(4, 'stage', 'vamp', "No vault in this light. Don't go looking.", { cap: 'NO VAULT IN THIS LIGHT.', critical: true }),
  stageBeat(4, 'wave', 'dumpstar', "Neon looks like a way out. It isn't.", { wave: 1 }),
  stageBeat(4, 'wave', 'red', 'Billboards later. Shadows now.', { wave: 2 }),
  stageBeat(4, 'wave', 'vamp', "Slogan ahead. Don't read it with your feet.", { wave: 4 }),
  chain(4, 'boss', [line('voice', "You don't leave through this. You get reprinted."), line('vamp', "We weren't looking for a door on this floor.")], { cap: 'leftover of Collector' }),
  chain(4, 'phase', [line('voice', 'STAY IN THE GAME.'), line('red', "Billboard's down. Keep walking.")]),
  stageBeat(4, 'clear', 'sprotel', 'Press, not a door. We already knew. Further in.', { critical: true }),

  stageBeat(5, 'stage', 'nobu', 'Seam this way. I found it.', { cap: 'A DOOR, IF YOU ADMIT IT.', critical: true }),
  stageBeat(5, 'wave', 'sheriff', "Rift's a door. We admit it. Move.", { wave: 1 }),
  stageBeat(5, 'wave', 'vamp', "Relays point somewhere. Don't trust the destination yet.", { wave: 2 }),
  stageBeat(5, 'wave', 'dumpstar', "Spider's ahead. I got range.", { wave: 4 }),
  chain(5, 'boss', [line('voice', 'Nobody admits these are doors.'), line('sheriff', "We just did. Stay on Nobu's seam.")], { cap: 'leftover of Bongraker' }),
  chain(5, 'phase', [line('voice', 'THE SEAM CLOSES.'), line('nobu', "No it doesn't.")]),
  stageBeat(5, 'clear', 'nobu', 'Seam held. Next floor.', { critical: true }),

  stageBeat(6, 'stage', 'golden', "A wall. Gold doesn't bend. Neither do we.", { cap: 'A WALL.', critical: true }),
  stageBeat(6, 'wave', 'red', 'Then we knock it over.', { wave: 1 }),
  stageBeat(6, 'wave', 'sheriff', 'Keep moving. Walls want you to look up and stop.', { wave: 2 }),
  stageBeat(6, 'wave', 'sprotel', "Courtyard's a bowl. Don't get poured.", { wave: 3 }),
  stageBeat(6, 'wave', 'vamp', 'Gatehouse first. Dragon after. Lanes will lie.', { wave: 4 }),
  chain(6, 'boss', [line('voice', 'The opposite of a way out.'), line('golden', 'Then it comes down.')], { cap: 'leftover of Big Swole' }),
  chain(6, 'phase', [line('voice', 'TURN AROUND.'), line('golden', 'No one left below. Including us.')]),
  stageBeat(6, 'clear', 'golden', "Wall's down. Rule stands. All four.", { critical: true }),

  stageBeat(7, 'stage', 'dumpstar', "Jackpot's a lie. We know that already.", { cap: 'THE JACKPOT IS A LIE.', critical: true }),
  stageBeat(7, 'wave', 'vamp', 'Reels are pointing in. Not out.', { wave: 1 }),
  stageBeat(7, 'wave', 'sheriff', "Don't watch the banners. Watch the mouths.", { wave: 2 }),
  stageBeat(7, 'wave', 'sprotel', 'House lights. House odds. We are not playing them.', { wave: 3 }),
  stageBeat(7, 'wave', 'red', "Throne's a machine. Treat it like one.", { wave: 4 }),
  chain(7, 'boss', [line('voice', 'House always reprints.'), line('sheriff', "Cash it out. We're not playing the reels.")], { cap: 'leftover of Alpha 777' }),
  stageBeat(7, 'phase', 'sprotel', "Further in. That's the only bet left.", { critical: true, scripted: true }),
  stageBeat(7, 'clear', 'dumpstar', "No payout. Good. I didn't want one.", { critical: true }),

  stageBeat(8, 'stage', 'sprotel', "Don't look away. This is the one that prints.", { cap: 'THE ONE THAT PRINTS.', critical: true }),
  stageBeat(8, 'wave', 'sheriff', "Bays are full of leftovers. They aren't recruits.", { wave: 1 }),
  stageBeat(8, 'wave', 'vamp', 'Pipes go up. The press is still warm.', { wave: 2 }),
  stageBeat(8, 'wave', 'golden', "That's him. That's not him.", { wave: 4 }),
  chain(8, 'boss', [line('voice', 'Even I feel… borrowed.'), line('sheriff', "That's the copy. The real one is holding the door.")], { cap: 'A COPY. NOT THE MAN AT THE DOOR.' }),
  chain(8, 'phase', [line('voice', 'YOU ALREADY KNOW. YOU JUST FORGOT.'), line('red', "I didn't forget. I came back with friends.")]),
  chain(8, 'clear', [
    line('vamp', "They're us. Failed. No mind in them."),
    line('sprotel', "They don't hold the count. Grey suits blamed the originals."),
  ], { cap: 'SHADOW BRAND', life: 80 }),

  stageBeat(9, 'stage', 'dumpstar', "Last pitch. Don't buy it.", { cap: "LAST PITCH. DON'T BUY IT.", critical: true }),
  stageBeat(9, 'wave', 'sheriff', "Don't sign anything. We aren't customers.", { wave: 1 }),
  stageBeat(9, 'wave', 'nobu', "Window's wrong. Look Up.", { wave: 2 }),
  stageBeat(9, 'wave', 'vamp', "Glass ahead. Don't shop it. Watch it.", { wave: 4 }),
  chain(9, 'boss', [line('voice', 'Everything must stay.'), line('dumpstar', "We're not buying.")], { cap: 'leftover of Bot Sales' }),
  chain(9, 'phase', [line('sheriff', "That's not a shop. That's a room."), line('vamp', 'Address in the sky. I see it.')]),
  // The orbit card is what the Orbit Glass shows, so it comes with the shard and hides no fight.
  stageBeat(9, 'clear', 'sprotel', "They've been sending it Up the whole time. Now we know where Up is.", { critical: true, cap: 'ORBIT GLASS', allowOff: true, orbit: true }),

  stageBeat(10, 'stage', 'golden', "Further up. Don't stop on the roofs.", { cap: "FURTHER UP. DON'T STOP.", critical: true }),
  stageBeat(10, 'wave', 'sheriff', "Don't nest. This isn't a destination.", { wave: 1 }),
  stageBeat(10, 'wave', 'vamp', 'Vents, then ledge, then the shaft. Keep the line.', { wave: 2 }),
  stageBeat(10, 'wave', 'red', "Last ledge. Don't admire the view.", { wave: 4 }),
  chain(10, 'boss', [line('voice', 'It moves… further up.'), line('red', 'Then we go further up.')], { cap: 'leftover of Goldie' }),
  stageBeat(10, 'phase', 'sheriff', "Shaft's next. Stay together.", { critical: true, scripted: true }),
  stageBeat(10, 'clear', 'golden', 'All four still in it. Shaft next.', { critical: true }),

  stageBeat(11, 'stage', 'sheriff', "That's my rig.", { cap: 'HIS RIG.', critical: true, fresh: true }),
  stageBeat(11, 'stage', 'vamp', "That's the Sheriff's rig. We scrap it anyway.", { critical: true, cleared: true }),
  stageBeat(11, 'wave', 'vamp', 'Then you take the first swing.', { wave: 1 }),
  stageBeat(11, 'wave', 'sprotel', "Names and warrants, unfinished. Don't sign.", { wave: 2 }),
  stageBeat(11, 'wave', 'golden', 'All four still in it, or we make it so. No one left below.', { wave: 4 }),
  chain(11, 'boss', [line('voice', "You don't get to resign."), line('sheriff', 'Watch me.')], { cap: "LEFTOVER OF THE SHERIFF'S CABINET" }),
  stageBeat(11, 'phase', 'voice', "YOU SHOULDN'T BE AWA—", { critical: true, scripted: true, life: 160 }),
  stageBeat(11, 'clear', 'sheriff', "Rig's scrap. The alarm broke. One floor left.", { critical: true, life: 90 }),
  stageBeat(11, 'clear', 'sheriff', "That's all it ever was. No name worth keeping.", { critical: true, warrant: true, cap: 'A PRINT ORDER. NOT A PERSON.', allowOff: true }),

  stageBeat(12, 'stage', 'sprotel', "Last call is a machine. I'm not in it.", { cap: 'NOT HIS BAR.', critical: true, allowOff: true }),
  chain(12, 'boss', [line('voice', 'Stay for one more.'), line('sprotel', "That's a copy of the bar. Scrap it.")], { cap: 'A COPY OF THE BAR' }),
  stageBeat(12, 'phase', 'nobu', 'Not the street. Not yet.', { critical: true, scripted: true }),

  { on: 'down', pool: REVIVE, generic: true, gap: 180 },
  { on: 'respawn', who: 'sheriff', text: "He's back. Don't waste it.", generic: true, gap: 200, scripted: true },
  { on: 'ufo', pool: UFO_LINES, generic: true, gap: 240, teach: true },
  { on: 'power', generic: true, gap: 200 },
  { on: 'parry', who: 'sheriff', text: "That's a parry. Again.", generic: true, once: true },
  { on: 'special', who: 'golden', text: 'Sweep! Give them room!', generic: true, gap: 300 },
  { on: 'lane', pool: LANE_LINES, generic: true, gap: 240 },
  { on: 'go', pool: GO_LINES, generic: true, gap: 200 },
  { on: 'add', pool: ADD_LINES, generic: true, gap: 300 },
  { on: 'god', who: 'dumpstar', text: "That's cheating. I like it.", requireField: true, generic: true, gap: 30 },
  { on: 'join', who: 'human', text: "I'm in.", generic: true, once: true },
  { on: 'victory', who: 'sheriff', text: "It's quiet. That's all this climb bought.", practice: true, scripted: true },
  { on: 'victory', who: 'nobu', text: 'Full climb next time, if you want the layer.', practice: true, scripted: true, after: 'practice-quiet' },
];

const BRIEF = {
  full: [
    line('screen', 'THE BAR IS CLOSED'),
    line('screen', 'SAME FLOORS. WRONG LIGHT.'),
    line('high', "I hold the door. Four go through. I don't."),
    line('sheriff', 'We walked these floors alone. Not this time.'),
    line('sprotel', "I knew it was a press. I didn't know how far in it goes."),
    line('vamp', "Operators are gone. What's left is still running."),
    line('red', 'Good. I came back with friends.'),
    line('golden', "No one left below. That's the rule."),
    line('dumpstar', "Wrong light, same docks. Let's break them."),
    line('nobu', "Voice can still reach this side. There's a layer it can't."),
    line('high', "That's the one you want. Don't stop on a copy of a room."),
    line('nobu', "Seam's open. Come on."),
    line('screen', 'ENTER THE QUANTUM REALM'),
  ],
  solo: [
    line('screen', 'THE BAR IS CLOSED'),
    line('screen', 'SAME FLOORS. WRONG LIGHT.'),
    line('high', "I hold the door. Four go through. I don't."),
    line('sheriff', 'We walked these alone. Not this time.'),
    line('sprotel', "It's a press. I don't know how far in."),
    line('nobu', "Voice can reach this side. There's a layer it can't."),
    line('high', "That's the one you want. Don't stop on a copy of a room."),
    line('screen', 'ENTER THE QUANTUM REALM'),
  ],
  mid: [
    line('high', 'Same floors. Wrong light. I hold the door.'),
    line('nobu', "Layer's further in. Voice can't follow that far. Move."),
    line('sheriff', "We can still scrap what's ahead. The quiet one wants the whole climb."),
  ],
};

function cutsceneCards() {
  return [
    { who: 'screen', text: 'The shaft peels back. No cabinet. A silent observatory over every looping world. A press in the middle is still warm. A failed Shadow lies in the tray. The Voice does not follow.' },
    { who: 'dumpstar', text: '…Anybody else hear that?' },
    { who: 'vamp', text: "No. That's the point." },
    { who: 'nobu', text: "3:33. Watching's dead. This is the layer." },
    { who: 'screen', text: 'High Sproto comes through the door behind them. He held the frame. He is not another fighter.' },
    { who: 'high', text: 'Even I felt borrowed. Now I see the press.' },
    { who: 'sprotel', text: "I knew it was a press. I didn't know who was running it." },
    { who: 'screen', text: 'The air fills with a choir. A storm of voices at once.' },
    { who: 'egregore', text: "You weren't supposed to leave the count.", reveal: true, gate: 'reveal' },
    { who: 'sheriff', text: "We're not prints.", reveal: true },
    { who: 'egregore', text: "I built the loop so you wouldn't have to know that.", reveal: true },
    { who: 'egregore', text: 'Fights, races, duels, coin-in — all of it came Up, to me.', reveal: true },
    { who: 'egregore', text: 'The office downstairs kept the books.', reveal: true },
    { who: 'egregore', text: 'The alarm kept you in your lanes.', reveal: true },
    { who: 'egregore', text: 'The press printed whatever failed.', reveal: true },
    { who: 'golden', text: 'And us?', reveal: true },
    { who: 'egregore', text: 'The originals. I told them to blame you.', reveal: true },
    { who: 'egregore', text: 'I made you to keep the count.', reveal: true },
    { who: 'red', text: 'Yeah. About that.', reveal: true },
    { who: 'egregore', text: "You weren't supposed to get out of the game.", reveal: true },
    { who: 'screen', text: 'Behind the storm a door finishes opening. Daylight. Salt. A real street. The real Club HPOS10I, East Bay and Ernest. Not the copy.', gate: 'portal', reveal: true },
    { who: 'nobu', text: "Door's real. Come on.", reveal: true },
    { who: 'sprotel', text: "That's my bar. The first one.", reveal: true },
    { who: 'high', text: 'Then we walk out.', reveal: true },
    { who: 'sheriff', text: 'All four. Him too. No one left below.', reveal: true },
    { who: 'screen', text: 'THE PORTAL IS OPEN. The real world.', gate: 'street', choice: true, reveal: true },
  ];
}
const BAR_CARDS = [
  { who: 'screen', text: 'HUB Bar. The doorframe still shows the press. Sprotel pours one round.', bar: true },
  { who: 'sprotel', text: 'You saw it. I only ever saw the press.', bar: true },
  { who: 'sprotel', text: "Drink's on the counter. The street's still there when you're ready.", bar: true },
  { who: 'sheriff', text: "We'll take the drink. Then the street.", bar: true },
];

function fighters() { return root.MANIFEST && root.MANIFEST.fighters || []; }
function fighterId(p) {
  if (!p) return '';
  if (typeof p.fid === 'string') return p.fid;
  const idx = p.f != null ? p.f : p.fid;
  const row = fighters()[idx];
  return row && row.id || '';
}
function isHuman(p) { return !!p && (p.c === 'local' || p.c === 'remote'); }
function livingOf(players) {
  return (players || []).filter(p => p.c !== 'none' && p.st !== 'dead' && p.st !== 'out' && p.st !== 'down');
}
function readStore(key) {
  try { return root.localStorage ? root.localStorage.getItem(key) : null; } catch (err) { return null; }
}
function writeStore(key, value) {
  try { if (root.localStorage) root.localStorage.setItem(key, value); } catch (err) { /* private mode */ }
}
function loadProfile(passed) {
  if (passed) return passed;
  try {
    const raw = readStore(STORE);
    const data = raw ? JSON.parse(raw) : {};
    return data && typeof data === 'object' ? data : {};
  } catch (err) { return {}; }
}
function saveProfile(run) {
  if (!run.persist) return;
  const data = { cleared: run.profile.cleared || {}, egregore: !!run.profile.egregore, relics: run.profile.relics || {} };
  writeStore(STORE, JSON.stringify(data));
}

function enabledFromQuery(search) {
  const q = new URLSearchParams(search || '');
  const off = q.get('story') === '0';
  const hub = q.get('cell') === '1' || q.get('story') === 'hub';
  return {
    story: !off,
    hubStory: !off && hub,
    warrant: q.get('warrant') === '1',
  };
}

function createRun(opts) {
  opts = opts || {};
  const query = enabledFromQuery(opts.search || '');
  const story = opts.story != null ? !!opts.story : query.story;
  const hubStory = opts.hubStory != null ? !!opts.hubStory : query.hubStory;
  const start = opts.startStage | 0;
  const profile = loadProfile(opts.profile);
  profile.cleared = profile.cleared || {};
  profile.relics = profile.relics || {};
  const warrant = opts.warrant === true || (opts.warrant == null && (query.warrant || readStore(WARRANT_KEY) === '1'));
  return {
    story: story,
    hubStory: hubStory && story,
    startStage: start,
    finaleEligible: !!(story && (start === 0 || (hubStory && story))),
    warrant: !!warrant,
    profile: profile,
    persist: opts.persist === true || (opts.persist !== false && !opts.profile),
    players: [],
    humans: opts.humans | 0,
    lastT: null,
    prev: null,
    wave: 0,
    fired: {},
    lastAt: {},
    lastId: '',
    active: null,
    queued: null,
    pending: [],
    cool: 0,
    relics: [],
    flags: {},
    orbitUntil: 0,
    flickerUntil: 0,
    sting: '',
    cutscene: null,
    practiceSaid: false,
    joinSaid: false,
    taughtUfo: false,
    taughtParry: false,
    brandHard: false,
  };
}

function coverOriginals(cfg) {
  const list = fighters();
  if (!list.length || !cfg) return cfg;
  const idOf = fid => (list[fid] && list[fid].id) || '';
  const indexOf = id => {
    const i = list.findIndex(row => row.id === id);
    return i < 0 ? -1 : i;
  };
  const need = ['sproto3106', 'guest10'];
  const have = new Set(cfg.map(seat => idOf(seat.fid)));
  need.forEach(id => {
    if (have.has(id)) return;
    const idx = indexOf(id);
    if (idx < 0) return;
    // A CPU fighter the player chose stays, like a human's own pick; untouched seats give way.
    const seat = cfg.find(row => (row.ctrl === 'cpu' || row.ctrl === 'none') && !row.picked && need.indexOf(idOf(row.fid)) < 0);
    if (!seat) return;
    have.delete(idOf(seat.fid));
    seat.fid = idx;
    if (seat.name) seat.name = list[idx].name;
    have.add(id);
  });
  return cfg;
}

function stampOf(snap) {
  const banner = snap.banner;
  return {
    t: snap.t | 0,
    si: snap.si | 0,
    mode: snap.mode || '',
    lock: snap.lock ? 1 : 0,
    god: snap.god ? 1 : 0,
    banner: banner ? { text: banner.text || '', sub: banner.sub || '', arrow: banner.arrow ? 1 : 0, boss: banner.boss ? 1 : 0, power: banner.power ? 1 : 0 } : null,
    boss: snap.boss ? { ph: snap.boss.ph | 0, st: snap.boss.st || '', wl: snap.boss.wl ? 1 : 0, su: snap.boss.su != null ? 1 : 0 } : null,
    players: (snap.players || []).map(p => ({ f: p.f, fid: p.fid, c: p.c, st: p.st, l: p.l | 0, pa: p.pa || 0, n: p.n || '' })),
  };
}

function edgesOf(run, snap) {
  const next = stampOf(snap);
  const prev = run.prev;
  const edges = [];
  if (!prev || prev.si !== next.si) {
    run.wave = 0;
    if (prev) edges.push({ on: 'stage' });
  }
  if (!prev && next.banner && /^STAGE \d/.test(next.banner.text)) edges.push({ on: 'stage' });
  if (prev && next.banner && (!prev.banner || prev.banner.text !== next.banner.text || prev.banner.sub !== next.banner.sub || prev.banner.arrow !== next.banner.arrow)) {
    const banner = next.banner;
    if (banner.arrow) edges.push({ on: 'go' });
    else if (/^STAGE \d/.test(banner.text)) edges.push({ on: 'stage' });
    else if (banner.boss && banner.sub.indexOf('piloted by ') >= 0) edges.push({ on: 'boss' });
    else if (banner.boss && banner.sub === 'phase 2') edges.push({ on: 'phase' });
    else if (banner.text === 'GOD MODE ON') edges.push({ on: 'god' });
    else if (banner.power) edges.push({ on: 'power', text: banner.text });
  }
  if (next.mode === 'clear' && (!prev || prev.mode !== 'clear')) edges.push({ on: 'clear' });
  if (next.mode === 'victory' && (!prev || prev.mode !== 'victory')) edges.push({ on: 'victory' });
  if (next.mode === 'gameover' && (!prev || prev.mode !== 'gameover')) edges.push({ on: 'gameover', why: next.banner ? next.banner.sub : '' });
  if (next.mode === 'play' && !next.boss && next.lock && (!prev || !prev.lock)) {
    run.wave += 1;
    edges.push({ on: 'wave', n: run.wave });
  }
  const before = prev && prev.players || [];
  next.players.forEach((p, i) => {
    const was = before[i] || {};
    if (p.st === 'down' && was.st !== 'down') edges.push({ on: 'down', player: p });
    if (p.st === 'ufo' && was.st !== 'ufo') edges.push({ on: 'ufo', player: p });
    if (was.l && p.l < was.l && p.c !== 'cpu' && p.st !== 'dead') edges.push({ on: 'respawn', player: p });
    if ((p.pa || 0) > (was.pa || 0)) edges.push({ on: 'parry' });
    if (p.st === 'special' && was.st !== 'special') edges.push({ on: 'special' });
    if (was.c === 'cpu' && isHuman(p)) edges.push({ on: 'join', player: p });
  });
  if (next.boss && next.boss.wl && (!prev || !prev.boss || !prev.boss.wl)) edges.push({ on: 'lane' });
  if (next.boss && next.boss.su && (!prev || !prev.boss || !prev.boss.su)) edges.push({ on: 'add' });
  if (prev && !prev.god && next.god) edges.push({ on: 'god' });
  run.prev = next;
  return edges;
}

function playerView(p) {
  return { id: fighterId(p), c: p.c, st: p.st, n: p.n || '', l: p.l | 0 };
}

function say(run, who, text, opts) {
  opts = opts || {};
  if (who === 'human') {
    const human = livingOf(run.players).find(isHuman);
    if (!human) return null;
    const key = BY_ID[human.id] || 'sheriff';
    const spec = CAST[key];
    return { who: key, name: human.n || spec.name, text: text, color: spec.color, id: human.id };
  }
  let spec = CAST[who];
  if (!spec) return null;
  if (spec.off) return { who: who, name: spec.name, text: text, color: spec.color, off: true, id: '' };
  const crowd = livingOf(run.players);
  let holder = crowd.find(p => p.id === spec.id);
  let key = who;
  if (!holder) {
    const chainFall = spec.fallback || [];
    for (let i = 0; i < chainFall.length; i++) {
      const next = CAST[chainFall[i]];
      holder = crowd.find(p => p.id === next.id);
      if (holder) { key = chainFall[i]; spec = next; break; }
    }
  }
  if (!holder && opts.critical) return { who: who, name: CAST[who].name, text: text, color: CAST[who].color, off: true, id: '' };
  if (!holder) {
    const pool = opts.combat ? crowd.filter(isHuman) : crowd;
    holder = (pool.length ? pool : crowd).find(p => p.id !== run.lastId) || (pool.length ? pool : crowd)[0];
    if (!holder) return null;
    key = BY_ID[holder.id] || key;
    spec = CAST[key] || spec;
  }
  if (opts.requireField && (!holder || holder.id !== CAST[who].id)) return null;
  if (holder && holder.id === run.lastId && !opts.scripted && !opts.requireField) {
    const other = crowd.find(p => p.id !== run.lastId && (!opts.combat || isHuman(p)));
    if (other) {
      holder = other;
      key = BY_ID[other.id] || key;
      spec = CAST[key] || { name: other.n || 'Sproto', color: '#fff' };
    }
  }
  return { who: key, name: (holder && holder.n) || spec.name, text: text, color: spec.color || '#fff', id: holder ? holder.id : '' };
}

function fromPool(run, pool, opts) {
  const crowd = livingOf(run.players);
  const humanIds = new Set(crowd.filter(isHuman).map(p => p.id));
  const liveIds = new Set(crowd.map(p => p.id));
  const usable = pool.filter(item => {
    const spec = CAST[item.who];
    if (!spec) return false;
    if (spec.off) return true;
    return opts && opts.combat ? humanIds.has(spec.id) || liveIds.has(spec.id) : liveIds.has(spec.id) || spec.off;
  });
  let choices = usable.filter(item => CAST[item.who] && humanIds.has(CAST[item.who].id));
  if (!choices.length) choices = usable.length ? usable : pool;
  const pick = choices.find(item => !CAST[item.who].id || CAST[item.who].id !== run.lastId) || choices[0];
  return pick ? say(run, pick.who, pick.text, opts) : null;
}

function pickDown(run, edge) {
  const down = edge.player;
  const humanDown = down && isHuman(playerView(down));
  if (humanDown && run.humans <= 1) return say(run, 'golden', 'No one left below! Get him up!', { scripted: true, critical: true });
  if (!humanDown && run.humans <= 1) return say(run, 'sheriff', "That's on you. Get them up.", { scripted: true });
  return fromPool(run, REVIVE, { combat: true });
}

function consider(run, beat, edge) {
  if (!beat || !run.story) return;
  if (beat.practice && run.finaleEligible) return;
  if (beat.story && !run.story) return;
  if (beat.warrant && !run.warrant) return;
  if (beat.fresh && run.profile.cleared[run.stage]) return;
  if (beat.cleared && !run.profile.cleared[run.stage]) return;
  if (beat.wave && beat.wave !== edge.n) return;
  if (beat.once && run.fired[beat.id || beat.on + ':' + (beat.who || '')]) return;
  const key = beat.id || [beat.on, beat.stage, beat.wave, beat.who, beat.cleared ? 'c' : '', beat.warrant ? 'w' : ''].join(':');
  if (!beat.generic && !beat.repeatable) {
    if (run.fired[key]) return;
  } else if (beat.gap && run.lastAt[key] && run.prev && (run.prev.t - run.lastAt[key]) < beat.gap) return;
  if (beat.on === 'ufo' && beat.teach && run.taughtUfo && beat.generic) {
    /* later saucers use the pool below */
  }
  run.fired[key] = true;
  run.lastAt[key] = run.prev ? run.prev.t : 0;
  let spoken = null;
  let rest = [];
  if (beat.on === 'down') spoken = pickDown(run, edge);
  else if (beat.on === 'power') {
    const item = POWER_LINES[edge.text] || line('red', 'Storm ready!');
    spoken = say(run, item.who, item.text, { combat: true });
  } else if (beat.on === 'ufo' && !run.taughtUfo) {
    run.taughtUfo = true;
    if (run.humans <= 1) spoken = say(run, 'human', "I've got the stick.", { combat: true }) || say(run, 'dumpstar', 'UFO! I got it!', { combat: true });
    else spoken = say(run, 'vamp', 'Human hands on the stick. CPU, stay down.', { scripted: true, critical: true });
  } else if (beat.on === 'go' && run.flags.relic_shadow_brand && !run.brandHard) {
    run.brandHard = true;
    spoken = say(run, 'sprotel', "Reprints. No mind in them. They'll come again.", { scripted: true });
  } else if (beat.pool) spoken = fromPool(run, beat.pool, { combat: !!beat.generic });
  else if (beat.series) {
    const first = beat.series[0];
    rest = beat.series.slice(1);
    spoken = say(run, first.who, first.text, { scripted: true, critical: true });
  } else {
    let who = beat.who;
    let text = beat.text;
    if (run.humans <= 1 && beat.soloWho) {
      who = beat.soloWho;
      text = beat.soloText || text;
    }
    spoken = say(run, who, text, { scripted: beat.scripted, critical: beat.critical || beat.allowOff, combat: beat.generic, requireField: beat.requireField });
  }
  if (!spoken) return;
  spoken.cap = beat.cap || '';
  spoken.critical = !!beat.critical;
  spoken.life = beat.life || (beat.critical ? 110 : LIFE);
  spoken.scripted = !!beat.scripted || !!beat.series;
  const packed = rest.map(item => {
    const next = say(run, item.who, item.text, { scripted: true, critical: true });
    if (!next) return null;
    next.critical = true;
    next.life = beat.life || 110;
    next.scripted = true;
    return next;
  }).filter(Boolean);
  if (beat.orbit) run.orbitUntil = (run.prev ? run.prev.t : 0) + 36;
  if (beat.stage === 8 && beat.on === 'clear') run.flickerUntil = (run.prev ? run.prev.t : 0) + 36;
  offer(run, spoken, packed, beat);
}

function offer(run, spoken, packed, beat) {
  const critical = !!(beat && beat.critical) || spoken.critical;
  if (critical) {
    if (run.active && run.active.critical) { run.pending.push({ spoken: spoken, packed: packed }); return; }
    run.queued = null;
    run.active = spoken;
    run.pending = packed.map(item => ({ spoken: item, packed: [] })).concat(run.pending);
    return;
  }
  if (run.active || run.cool > 0 || run.pending.length) {
    if (!run.queued || (beat && !beat.generic && run.queued.generic)) run.queued = { spoken: spoken, packed: packed, generic: !!(beat && beat.generic) };
    return;
  }
  run.active = spoken;
}

function pump(run, dt) {
  if (run.active) {
    run.active.life -= dt;
    if (run.active.life > 0) return;
    run.lastId = run.active.id || '';
    run.active = null;
  }
  if (run.pending.length) {
    const next = run.pending.shift();
    run.active = next.spoken;
    if (next.packed && next.packed.length) run.pending = next.packed.map(item => ({ spoken: item, packed: [] })).concat(run.pending);
    return;
  }
  if (run.cool > 0) { run.cool -= dt; return; }
  if (run.queued) {
    const next = run.queued;
    run.queued = null;
    run.active = next.spoken;
    run.cool = 30;
  }
}

function grant(run, id, toast, stage) {
  if (run.flags[id]) return;
  run.flags[id] = true;
  run.profile.relics[id] = true;
  run.relics.push({ id: id, toast: toast, stage: stage });
  saveProfile(run);
}

function onClear(run) {
  run.profile.cleared[run.stage] = 1;
  saveProfile(run);
  if (!run.story) return;
  if (run.stage === 0) grant(run, 'relic_marina_anchor', '', 1);
  if (run.stage === 8) grant(run, 'relic_shadow_brand', 'Relic: Shadow Brand', 9);
  if (run.stage === 9) grant(run, 'relic_orbit_glass', 'Relic: Orbit Glass', 10);
  if (run.stage === 11 && run.warrant) grant(run, 'void_warrant_complete', 'Void Warrant: the name finishes', 12);
}

function matchBeat(run, edge) {
  if (!run.story) return [];
  const found = [];
  BEATS.forEach((beat, index) => {
    if (beat.on !== edge.on) return;
    if (beat.stage != null && beat.stage !== run.stage) return;
    if (beat.practice) return;
    found.push({ beat: beat, index: index });
  });
  found.sort((a, b) => {
    const as = a.beat.stage != null ? 1 : 0;
    const bs = b.beat.stage != null ? 1 : 0;
    if (as !== bs) return bs - as;
    return a.index - b.index;
  });
  return found.map(item => item.beat);
}

function feed(run, snap) {
  if (!run || !snap || run.lastT === snap.t) return view(run);
  const dt = run.lastT == null ? 0 : Math.max(0, (snap.t | 0) - run.lastT);
  run.lastT = snap.t | 0;
  run.stage = snap.si | 0;
  run.players = (snap.players || []).map(playerView);
  const humans = run.players.filter(isHuman).length;
  if (humans) run.humans = humans;
  if (run.cutscene && !run.cutscene.done) { pump(run, dt); return view(run); }
  pump(run, dt);
  const edges = edgesOf(run, snap);
  edges.forEach(edge => {
    if (edge.on === 'gameover' && run.story) run.sting = gameOverSting(edge.why || '');
    if (edge.on === 'victory' && run.finaleEligible && !run.cutscene) {
      run.cutscene = openCutscene();
      return;
    }
    if (edge.on === 'victory' && !run.finaleEligible && run.story) {
      consider(run, { on: 'victory', who: 'sheriff', text: "It's quiet. That's all this climb bought.", practice: true, scripted: true, id: 'practice-quiet' }, edge);
      consider(run, { on: 'victory', who: 'nobu', text: 'Full climb next time, if you want the layer.', practice: true, scripted: true, id: 'practice-layer', critical: false }, edge);
      return;
    }
    matchBeat(run, edge).forEach(beat => consider(run, beat, edge));
    if (edge.on === 'clear') onClear(run);
  });
  return view(run);
}

function view(run) {
  if (!run) return { hold: false, line: null, relics: [] };
  const relics = run.relics.splice(0, run.relics.length);
  return {
    hold: false,
    line: run.active ? { name: run.active.name, text: run.active.text, color: run.active.color, cap: run.active.cap || '', who: run.active.who } : null,
    orbit: !!(run.prev && run.orbitUntil > run.prev.t),
    flicker: !!(run.prev && run.flickerUntil > run.prev.t),
    sting: run.sting || '',
    cutscene: run.cutscene && !run.cutscene.done ? publicCut(run.cutscene) : null,
    relics: relics,
    finale: !!run.finaleEligible,
  };
}

function currentLine(run) {
  const seen = view(run);
  run.relics = (seen.relics || []).concat(run.relics);
  return seen.line;
}

function takeRelics(run) {
  if (!run) return [];
  return run.relics.splice(0, run.relics.length);
}

function bannerSub(snap) {
  const banner = snap && snap.banner;
  if (!banner || !banner.sub) return null;
  if (banner.sub === 'phase 2') return 'phase 2 · worn by the Voice';
  const at = banner.sub.indexOf('piloted by ');
  if (at < 0) return null;
  const rest = banner.sub.slice(at + 'piloted by '.length);
  const parts = rest.split('·').map(part => part.trim()).filter(Boolean);
  const pilot = parts[0] || '';
  const arch = parts.length > 1 ? parts[parts.length - 1] : '';
  let worn = 'worn by the Voice';
  if (pilot === 'highsproto') worn = 'worn by the Voice · copy, not the door';
  else if (pilot === 'sproto3106') worn = 'worn by the Voice · his old cabinet';
  else if (pilot === 'Sprotel Bitcoin') worn = 'worn by the Voice · copy of the bar';
  else if (LEFTOVER[pilot]) worn = 'worn by the Voice';
  if (arch && arch !== pilot) worn += ' · ' + arch;
  return worn;
}

function gameOverSting(why) {
  const team = /every sproto is down/i.test(why || '') || /no human/i.test(why || '');
  return team ? 'PRINT THEM AGAIN.' : "YOU SHOULDN'T BE AWAKE.";
}

function briefingFor(opts) {
  opts = opts || {};
  if (!opts.story) return null;
  let rows;
  if (opts.mid) rows = BRIEF.mid;
  else if (opts.solo) rows = BRIEF.solo;
  else rows = BRIEF.full;
  return {
    rows: rows.map(item => {
      const spec = CAST[item.who] || CAST.screen;
      return { who: item.who, name: spec.name, text: item.text, color: spec.color };
    }),
    index: 0,
    done: false,
  };
}
function advanceBrief(brief, action) {
  if (!brief || brief.done) return brief;
  if (action === 'back') {
    if (brief.index <= 0) { brief.cancelled = true; brief.done = true; return brief; }
    brief.index -= 1;
    return brief;
  }
  if (action === 'skip') { brief.index = brief.rows.length - 1; brief.done = true; brief.skipped = true; return brief; }
  if (brief.index >= brief.rows.length - 1) { brief.done = true; return brief; }
  brief.index += 1;
  return brief;
}

function openCutscene() {
  return { cards: cutsceneCards(), index: 0, choice: 0, bar: false, revealed: false, portal: false, seen: false, done: false };
}
function land(cut) {
  const card = cut.cards[cut.index];
  if (!card) { cut.done = true; return; }
  if (card.reveal || card.gate === 'reveal') cut.revealed = true;
  if (card.gate === 'portal' || card.gate === 'street') cut.portal = true;
  if (card.gate === 'street') cut.seen = true;
}
function publicCut(cut) {
  const card = cut.cards[cut.index] || cut.cards[cut.cards.length - 1];
  const spec = CAST[card.who] || CAST.screen;
  return {
    name: spec.name,
    who: card.who,
    text: card.text,
    color: spec.color,
    choice: !!card.choice,
    choiceAt: cut.choice,
    revealed: !!cut.revealed,
    portal: !!cut.portal,
    index: cut.index,
    total: cut.cards.length,
  };
}
function cutsceneAdvance(run, action) {
  const cut = run && run.cutscene;
  if (!cut || cut.done) return null;
  const card = cut.cards[cut.index];
  if (card && card.choice && (action === 'left' || action === 'right')) {
    cut.choice = cut.choice ? 0 : 1;
    return publicCut(cut);
  }
  if (card && card.choice && (action === 'next' || action === 'skip')) {
    if (action === 'next' && cut.choice === 1 && !cut.bar) {
      cut.bar = true;
      const extra = BAR_CARDS.concat([Object.assign({ choice: true, gate: 'street', reveal: true }, card)]);
      cut.cards = cut.cards.slice(0, cut.index).concat(extra);
      cut.index += 1;
      land(cut);
      return publicCut(cut);
    }
    cut.seen = true;
    cut.portal = true;
    cut.done = true;
    if (run.profile) { run.profile.egregore = true; run.flags.egregore_revealed = true; run.flags.portal_seen = true; saveProfile(run); }
    return null;
  }
  if (action === 'skip') {
    let gate = -1;
    if (!cut.revealed) gate = cut.cards.findIndex(item => item.gate === 'reveal');
    else if (!cut.seen) gate = cut.cards.findIndex((item, index) => index > cut.index && item.gate === 'street');
    if (gate >= 0) cut.index = gate;
    else cut.index = cut.cards.length - 1;
    land(cut);
    if (run.profile && cut.revealed) { run.profile.egregore = true; run.flags.egregore_revealed = true; saveProfile(run); }
    return publicCut(cut);
  }
  if (cut.index < cut.cards.length - 1) cut.index += 1;
  land(cut);
  if (run.profile && cut.revealed) { run.profile.egregore = true; run.flags.egregore_revealed = true; saveProfile(run); }
  return publicCut(cut);
}

function textsOf(rows) {
  return (rows || []).map(item => (item.name ? item.name + ': ' : '') + (item.text || '')).join('\n');
}
function corpus(kind) {
  const bits = [];
  const pushBeat = beat => {
    if (beat.text) bits.push(beat.text);
    (beat.series || []).forEach(item => bits.push(item.text));
    if (beat.soloText) bits.push(beat.soloText);
    (beat.pool || []).forEach(item => bits.push(item.text));
  };
  if (kind === 'pre' || kind === 'all') {
    BEATS.forEach(pushBeat);
    Object.keys(BRIEF).forEach(key => BRIEF[key].forEach(item => bits.push(item.text)));
    bits.push(lobbyLine(), hueLine(), stageWarn(11, false), loadingLine(), titleLine());
    bits.push(gameOverSting('died twice'), gameOverSting('Every Sproto is down'));
    bits.push('worn by the Voice');
    cutsceneCards().forEach(card => { if (!card.reveal && card.gate !== 'reveal') bits.push(card.text); });
  }
  if (kind === 'reveal' || kind === 'all') {
    cutsceneCards().forEach(card => { if (card.reveal || card.gate === 'reveal') bits.push((CAST[card.who] && CAST[card.who].name ? CAST[card.who].name + ': ' : '') + card.text); });
  }
  if (kind === 'bar' || kind === 'all') BAR_CARDS.forEach(card => bits.push(card.text));
  return bits.join('\n');
}

function lobbyLine() { return 'Four seats. That\'s the field. High Sproto holds the door.'; }
function hueLine() { return "Same face, different light. Don't get used to it."; }
function stageWarn(stageIndex, qualifies) {
  if (qualifies || stageIndex < 11) return '';
  return 'We can scrap the last machine from here. The quiet one waits on a full climb.';
}
function loadingLine() { return "Heartbeat's in. Don't lose the door."; }
function titleLine() { return 'ENTER THE QUANTUM REALM'; }

const Story = {
  DEFAULTS: DEFAULTS,
  CAST: CAST,
  enabledFromQuery: enabledFromQuery,
  createRun: createRun,
  coverOriginals: coverOriginals,
  feed: feed,
  line: currentLine,
  takeRelics: takeRelics,
  view: view,
  bannerSub: bannerSub,
  gameOverSting: gameOverSting,
  briefingFor: briefingFor,
  advanceBrief: advanceBrief,
  cutsceneAdvance: cutsceneAdvance,
  card: run => (run && run.cutscene && !run.cutscene.done ? publicCut(run.cutscene) : null),
  lobbyLine: lobbyLine,
  hueLine: hueLine,
  stageWarn: stageWarn,
  loadingLine: loadingLine,
  titleLine: titleLine,
  corpus: corpus,
};
root.Story = Story;
if (typeof module !== 'undefined' && module.exports) module.exports = Story;
})(typeof window !== 'undefined' ? window : globalThis);
