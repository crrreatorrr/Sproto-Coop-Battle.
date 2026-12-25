// Authoritative Nakama client for Sproto Coop Battle.
// Practice relay stays in net.js. This file never calls earn, score, or session.event.
// Snapshots are render views. acceptClientState is ignored. A drop does not become a local host.
(function (root) {
  'use strict';
  var PROTOCOL = 1;
  var GAME_ID = 'sproto-coop-battle';
  var FINGERPRINT = '215e37dfc3dde16f03aecea79e3180a340b057d10c1e8ac5dd5fa1e2bb7ea98f';
  // Earlier hub pins share these leading wire slots; the host owns the newer roster.
  var LEGACY_ROSTER_SLOTS = new Map([
    ['3699a75333ca158af854c9b68ab2ed8817823958833a24642ff3440a05fe08b5', 26],
    ['658a844079162287e6343e114becf24bf00df9f02b3243327d15bd971e952e17', 237],
  ]);
  var OP = {
    HELLO: 1, WELCOME: 2, READY: 3, START: 4, INPUT: 10, SNAPSHOT: 11, SEATS: 12,
    REJECT: 13, RESUME: 14, END: 15, RELEASE: 16, PING: 17, PONG: 18, COMMAND: 19, RECEIPT: 20,
  };
  var DEVICES = ['k1', 'k2', 'gp0', 'gp1', 'gp2', 'gp3'];
  var SEATS = 4; // Sim.SLOTS: up to four Sprotos; a seat nobody holds stays empty
  // The server makes a group of two or three only after two rounds of 15 s, a full one sooner.
  var SEARCH_MS = 35000;
  var BANNED = { god: 1, stage: 1, state: 1, seed: 1, earn: 1, score: 1, pause: 1, snapshot: 1, result: 1 };
  var RPC_OK = { 'coop.version': 1, 'coop.room_create': 1, 'coop.room_join': 1, 'coop.queue_cancel': 1, 'coop.resume': 1, 'coop.metrics': 1 };
  // The server steps 3 frames every 50 ms and takes input only for the next step's 3 frames, so
  // a message counts only if it arrives in the 50 ms before that step. Rejected copies are harmless.
  var LOOP_MS = 50;
  var LOOP_FRAMES = 3;
  // Each step's input is sent twice, aimed this long before the deadline. Two copies and one ping
  // stay under the server's 16 messages per account per step even with +/-30 ms of jitter.
  var SEND_WAITS = [33, 17];
  var PHASE_SAMPLES = 16;
  var BOUND_SAMPLES = 40;
  var STEADY_FIT = 0.85; // at least this share of pings agree on the timing: steps are not being missed
  var STALL_MS = 1500; // the server speaks at least 10 times a second during a run
  var PUMP_GAP_MS = 500; // a longer gap between pumps means this tab was asleep
  var RECONNECT_MS = 15000;
  // The SDK stops reconnecting once the server's seat hold is over (SDK 0.12 giveUpAfterMs).
  // Its pauses between tries grow up to 15 s by default, which could sleep through the rest of the hold.
  var REALTIME_OPTIONS = { reconnect: { giveUpAfterMs: RECONNECT_MS, maxDelayMs: 1000 } };
  // After a server restart, coop.resume is retried with backoff for this long. A
  // maintenance answer with retryAt can stretch the window, up to RESUME_MAINT_MAX_MS.
  var RESUME_WINDOW_MS = 180000;
  var RESUME_BASE_MS = 1000;
  var RESUME_CAP_MS = 15000;
  var RESUME_MAINT_MAX_MS = 20 * 60000;
  // coop.resume answers that will not change on a retry.
  var RESUME_FINAL = {
    checkpoint_missing: 1, match_finished: 1, not_in_roster: 1, version_mismatch: 1,
    rejected: 1, capacity_dark: 1, wrong_scope: 1, bad_json: 1, blocked: 1,
  };
  var SEAT_MS = 8000; // the server answers a HELLO on its next step; after this long the connection is not there
  var RESUME_FAILED = 'Server checkpoint could not resume. This tab did not become host.';
  var RESTARTING = 'Server restarting — reconnecting…';
  var ALPHABET = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';

  function fighterId(fid) {
    var list = root.MANIFEST && root.MANIFEST.fighters;
    var row = list && list[fid];
    return row && row.id ? row.id : '';
  }
  function weaponId(index) {
    var list = root.Sim && root.Sim.WEAPONS;
    var row = list && list[index];
    return row && row.id ? row.id : '';
  }
  function fighterCount() {
    var list = root.MANIFEST && root.MANIFEST.fighters;
    return list && list.length ? list.length : 6;
  }
  // A retired selection keeps its slot in the wire manifest, saved runs and portrait sheet.
  function playableFids(limit) {
    var ids = [];
    var count = limit === undefined ? fighterCount() : Math.min(fighterCount(), limit);
    for (var i = 0; i < count; i++) {
      var id = fighterId(i);
      if (id !== 'aktree' && id !== 'solanadelray') ids.push(i);
    }
    return ids;
  }
  // Can this page play on a server with these versions?
  function speaks(protocol, fingerprint) {
    return Number(protocol) === PROTOCOL && (fingerprint === FINGERPRINT || LEGACY_ROSTER_SLOTS.has(fingerprint));
  }
  function normalizeCode(input) {
    var code = String(input || '').toUpperCase().replace(/[\s-]/g, '');
    if (code.length !== 12) return '';
    for (var i = 0; i < code.length; i++) if (ALPHABET.indexOf(code.charAt(i)) < 0) return '';
    return code;
  }
  // The server names a seat after its Nakama username. A hub guest's is ten random letters of both
  // cases, which no account can have (hub-link.js isGuestName), so every player sees Guest instead.
  function shownName(name) {
    return /^[A-Za-z]{10}$/.test(name) && /[A-Z]/.test(name) ? 'Guest' : name;
  }
  // The snapshot to draw. The one the server sent stays as it is, because deltas build on it.
  function shownSnapshot(render) {
    var guests = render.players.filter(function (p) { return p && shownName(p.n) !== p.n; });
    if (!guests.length) return render;
    return Object.assign({}, render, {
      players: render.players.map(function (p) { return guests.indexOf(p) < 0 ? p : Object.assign({}, p, { n: 'Guest' }); }),
      // 'NAME DIED' and 'NAME IS BACK' are written by the server.
      fx: Array.isArray(render.fx) ? render.fx.map(function (f) {
        var by = f && typeof f.tx === 'string' && guests.find(function (p) { return f.tx.indexOf(p.n + ' ') === 0; });
        return by ? Object.assign({}, f, { tx: 'Guest' + f.tx.slice(by.n.length) }) : f;
      }) : render.fx,
    });
  }
  function copySeat(seat) {
    return {
      slot: seat.slot | 0,
      accountId: seat.accountId || '',
      device: seat.device || '',
      generation: seat.generation | 0,
      human: seat.human ? 1 : 0,
      ctrl: seat.ctrl || 'none',
      lives: seat.lives,
      hp: seat.hp,
      fighter: seat.fighter | 0,
      weapon: seat.weapon | 0,
      classId: seat.classId || 'fighter',
      weaponTier: seat.weaponTier | 0 || 1,
      name: shownName(seat.name || ''),
    };
  }
  function createState() {
    return {
      phase: 'idle',
      banked: false,
      practiceFallback: false,
      rewards: 0,
      receipt: null,
      hostTakeover: 0,
      acceptClientState: 0,
      importedRestart: 0,
      sawFull: false,
      code: '',
      matchId: '',
      accountId: '',
      generation: 0,
      seq: 0,
      serverTick: 0,
      serverTickAt: 0,
      timing: createTiming(),
      pads: {},
      lastSentFrame: 0,
      lastPing: 0,
      pings: 0,
      lastPump: 0,
      pumpGap: 1000 / 60,
      heardAt: 0,
      quietFrom: 0,
      seats: [],
      yours: [],
      wanted: [],
      fingerprint: FINGERPRINT,
      playableFids: playableFids(),
      picks: {},
      cpuPicks: {},
      snapshot: null, // as the server sent it
      shown: null, // the same with guests named Guest, for the screen
      snapshotLoop: null,
      snapshotTick: null,
      snapshotMatch: '',
      deltaMisses: 0,
      inputBatch: false,
      snapshotDelta: false,
      prevSnapshot: null,
      snapAt: 0,
      snapGap: 100,
      message: '',
      rejects: [],
      held: false,
      background: false,
      replaced: false,
      endReason: '',
      resume: '',
      rtt: null,
      rttSamples: [],
      ledgerCalls: 0,
      livesAtDrop: null,
      enabled: null,
      reconnectUntil: 0,
      dropPhase: '',
      restarting: false,
      resumeAt: 0,
      stageIndex: 0,
    };
  }
  function resumeDelay(attempt) {
    return Math.min(RESUME_CAP_MS, RESUME_BASE_MS * Math.pow(2, Math.max(0, attempt | 0)));
  }
  function errorCode(err) {
    if (!err) return '';
    return String(err.code || err.error || err.message || '');
  }
  // What the player reads when the hub says no. A refusal at the socket arrives as
  // "Error: already_in_match at noteAdd (index.js:…)", and that is for the console.
  var UNREACHED = 'Could not reach the hub. Try again.';
  var REFUSALS = {
    // The server keeps the seats of a run for a moment after somebody has left it.
    already_in_match: 'Your last match is still ending. Try again in a few seconds.',
    already_queued: 'You are already looking for players in another tab or on another device.',
    maintenance: 'The hub is restarting. Try again in a minute.',
    capacity_dark: 'Server matches are closed just now.',
    version_mismatch: 'This page is out of date. Reload it to play on the server.',
    match_full: 'That room is full.',
    match_ended: 'That room is closed now.',
    match_not_found: 'That room is closed now.',
    not_in_roster: 'That room is not open to you.',
    rate_limited: 'That was too often. Wait a moment, then try again.',
    room_failed: 'Could not open a room. Try again.',
    timeout: UNREACHED, rt_timeout: UNREACHED, rt_connect_failed: UNREACHED, rt_disconnected: UNREACHED, rt_closed: UNREACHED,
  };
  function reasonText(err, fallback) {
    var code = errorCode(err).replace(/^match_rejected:/, ''), said = String(err && err.message || '');
    if (Object.prototype.hasOwnProperty.call(REFUSALS, code)) return REFUSALS[code];
    // A sentence of the hub or of this file goes through. A bare code or a line of a program does not.
    if (/^[A-Z][^\n]* /.test(said) && !/^\w*Error\b|\.js:\d| at \S+ \(/.test(said)) return said;
    try { if (root.console) root.console.warn('[hub] match refused', code || said); } catch (e) { /* no console */ }
    return fallback;
  }
  // A refusal with its reason, as the hub SDK's own error where that is loaded.
  function coded(code) {
    var Kind = root.HubSDK && root.HubSDK.HubSdkError;
    return Kind ? new Kind(code, code) : Object.assign(new Error(code), { code: code });
  }
  // retryAt from a maintenance error, as unix ms. Accepts ms, seconds or an ISO date,
  // on the error itself, its details, or as "retryAt=<n>" in the message.
  function retryAtMs(err) {
    if (!err) return 0;
    var raw = err.retryAt;
    if (raw == null && err.details) raw = err.details.retryAt;
    if (raw == null && err.data) raw = err.data.retryAt;
    if (raw == null) {
      var m = /retryAt["=:\s]+([0-9TZ:.+-]+)/.exec(String(err.message || ''));
      if (m) raw = m[1];
    }
    if (raw == null || raw === '') return 0;
    var n = typeof raw === 'number' ? raw : /^\d+(\.\d+)?$/.test(String(raw)) ? Number(raw) : Date.parse(String(raw));
    if (!isFinite(n) || n <= 0) return 0;
    return n < 1e12 ? n * 1000 : n;
  }
  // ---- input timing ----
  // A pong names the server step that read its ping, so every ping bounds the latest moment a
  // message can leave and still make a given step. No clocks are compared and no trip is halved.
  // Snapshots and pongs also leave at a step: their arrival times tie ticks to step numbers and
  // show at once when the server loses a step.
  function createTiming() {
    return { phases: [], level: null, last: null, snap: null, pong: null, low: null, high: null, offset: null, bounds: [], cutoff: null, fit: 1, loop: null, sends: 0 };
  }
  function median(list) {
    var sorted = list.slice().sort(function (a, b) { return a - b; });
    var mid = sorted.length >> 1;
    return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
  }
  // Adds the arrival of one server step (counted as tick / 3). A few in a row far off the usual
  // phase (two on a steady link, five on a jittery one) mean the server lost a step, so every later
  // step comes a whole LOOP_MS later. When this tab hangs, messages wait and are then read together:
  // they are late too, but the server lost nothing. Steps leave LOOP_MS apart, so of steps read
  // closer together than half of that only the newest counts.
  function addPhase(state, step, now) {
    var timing = state.timing;
    var list = timing.phases;
    var last = timing.last;
    if (last && step === last.step) return; // a pong and a snapshot from one step
    if (last && step > last.step && now - last.at < (step - last.step) * LOOP_MS / 2) list.pop();
    timing.last = { step: step, at: now };
    list.push({ step: step, at: now - step * LOOP_MS });
    if (list.length > PHASE_SAMPLES) list.shift();
    var steady = timing.fit >= STEADY_FIT && timing.bounds.length >= 10;
    var need = steady ? 2 : 5;
    // Right after a jump the list is short, so the level it jumped to stands in: a jump that was
    // wrong is taken back as soon as steps arrive on time again.
    if (list.length >= need + 3) timing.level = phaseOf(list.slice(0, -need));
    if (timing.level == null || list.length < need) return;
    var recent = list.slice(-need);
    var was = timing.level;
    var jump = phaseOf(recent) - was;
    if (Math.abs(jump) < 38) return;
    if (steady && Math.abs(recent[0].at - recent[1].at) >= 25) return; // one of the two was held up here
    for (var i = 0; i < need; i++) if (Math.abs(recent[i].at - was) < 25 || recent[i].at > was !== jump > 0) return;
    var start = list.length - need; // where the run of late steps began
    while (start > 0 && Math.abs(list[start - 1].at - was) >= 25 && list[start - 1].at > was === jump > 0) start -= 1;
    list.splice(0, start);
    var lost = Math.round(jump / LOOP_MS) * LOOP_MS;
    timing.level = was + lost; // what is corrected now, so that a remainder still shows
    if (steady) timing.bounds = timing.bounds.slice(-8);
    // Bounds measured since the jump already include it.
    for (i = 0; i < timing.bounds.length; i++) {
      if (timing.bounds[i].step - timing.offset < list[0].step) timing.bounds[i].at += lost;
    }
    timing.loop = null;
    fitCutoff(timing);
  }
  function phaseOf(list) { return median(list.map(function (row) { return row.at; })); }
  // Each bound says the cutoff lies in [bound, bound + LOOP_MS). The weighted median of all those
  // ends is the middle of the range they share, or the best balance when jitter makes them
  // disagree. Recent ones count more. `fit` is the share that agrees with the result.
  function fitCutoff(timing) {
    var bounds = timing.bounds.map(function (row) { return row.at; });
    var ends = [];
    var half = 0; // the ends weigh twice this together
    var i;
    timing.cutoff = null;
    if (!bounds.length) return;
    for (i = 0; i < bounds.length; i++) {
      var weight = i + bounds.length;
      ends.push([bounds[i], weight], [bounds[i] + LOOP_MS, weight]);
      half += weight;
    }
    ends.sort(function (a, b) { return a[0] - b[0]; });
    var sum = 0;
    for (i = 0; sum + ends[i][1] < half; i++) sum += ends[i][1];
    timing.cutoff = sum + ends[i][1] === half ? (ends[i][0] + ends[i + 1][0]) / 2 : ends[i][0];
    var agree = 0;
    for (i = 0; i < bounds.length; i++) {
      if (timing.cutoff >= bounds[i] && timing.cutoff <= bounds[i] + LOOP_MS) agree += i + bounds.length;
    }
    timing.fit = agree / half;
  }
  function notePong(state, msg, now) {
    var timing = state.timing;
    if (typeof msg.s !== 'number' || !isFinite(msg.s)) return;
    if (timing.snap != null) {
      boundOffset(timing, null, msg.s - timing.snap - 1);
      if (timing.low !== timing.high && timing.phases.length) {
        // Not settled yet: the arrival times pick one of the numbers the order allows.
        var guess = Math.round((phaseOf(timing.phases) - now) / LOOP_MS) + msg.s;
        timing.offset = Math.max(timing.low == null ? timing.high - 1 : timing.low, Math.min(timing.high, guess));
      }
      timing.pong = msg.s;
      if (timing.offset != null && timing.low === timing.high) addPhase(state, msg.s - timing.offset, now);
    }
    // Pings that waited for the same step (the server hung): only the last one is near the cutoff.
    var newest = timing.bounds[timing.bounds.length - 1];
    if (newest && newest.step === msg.s) timing.bounds.pop();
    timing.bounds.push({ step: msg.s, at: msg.c - msg.s * LOOP_MS });
    if (timing.bounds.length > BOUND_SAMPLES) timing.bounds.shift();
    fitCutoff(timing);
  }
  function noteTick(state, tick, now) {
    var timing = state.timing;
    var step = Math.floor(tick / LOOP_FRAMES);
    if (timing.pong != null) boundOffset(timing, timing.pong - step, null);
    timing.snap = step;
    timing.pong = null;
    addPhase(state, step, now);
  }
  // `offset` is how far the server's step number runs ahead of tick / 3: fixed for the run. It comes
  // from the order of messages, never from their timing, which a hang on either side upsets: a pong
  // read between the snapshots of steps j and k left in one of the steps j + 1 to k.
  function boundOffset(timing, low, high) {
    if (low != null) timing.low = timing.low == null ? low : Math.max(timing.low, low);
    if (high != null) timing.high = timing.high == null ? high : Math.min(timing.high, high);
    if (timing.low != null && timing.high != null && timing.low > timing.high) { // the numbering changed
      timing.low = low;
      timing.high = high;
    }
    if (timing.low !== timing.high) return;
    var offset = timing.low;
    if (offset !== timing.offset) timing.loop = null;
    timing.offset = offset;
  }
  // The server step a message sent now would arrive for (counted as tick / 3 after that step), and
  // how long before its cutoff.
  function nextLoop(state, now) {
    var timing = state.timing;
    var cutoff;
    if (timing.cutoff != null && timing.offset != null) {
      cutoff = timing.cutoff + timing.offset * LOOP_MS;
    } else if (state.serverTickAt) {
      // No pong yet: a guess, sent anyway because a miss costs nothing.
      cutoff = state.serverTickAt - Math.floor(state.serverTick / LOOP_FRAMES) * LOOP_MS - (state.rtt || 0);
    } else return null;
    var loop = Math.floor((now - cutoff) / LOOP_MS) + 1;
    return { loop: loop, wait: cutoff + loop * LOOP_MS - now };
  }
  // The frames to send now, or none. All copies for one step carry the same three frames.
  function planFrames(state, now) {
    if (state.phase !== 'playing') return [];
    var next = nextLoop(state, now);
    var timing = state.timing;
    if (!next || (timing.loop != null && next.loop < timing.loop)) return [];
    var fresh = next.loop !== timing.loop;
    var sends = fresh ? 0 : timing.sends;
    // Half a frame early on average, because pump only runs once per drawn frame.
    var slack = state.pumpGap / 2;
    // One copy a step until the first pong, while pings go out faster.
    var copies = timing.cutoff == null ? 1 : SEND_WAITS.length;
    while (sends < copies && next.wait <= SEND_WAITS[sends] + slack) sends += 1;
    if (sends === (fresh ? 0 : timing.sends)) return [];
    if (fresh) for (var dev in state.pads) settlePad(state.pads[dev]);
    timing.loop = next.loop;
    timing.sends = sends;
    var base = (next.loop - 1) * LOOP_FRAMES + state.serverTick % LOOP_FRAMES;
    return [base + 1, base + 2, base + 3];
  }
  function resetTiming(state) {
    state.timing = createTiming();
    state.pads = {};
    state.lastPing = 0;
    state.pings = 0;
  }
  // ---- presses ----
  // The keys are read on every pump. A press that starts and ends between two sends still goes
  // out, for one whole step, and two presses always have a released frame between them.
  function createPad() {
    return { mask: 0, rises: [0, 0, 0, 0, 0, 0, 0, 0], end: 0, left: [0, 0, 0, 0, 0, 0, 0, 0], next: null };
  }
  function readPad(pad, mask) {
    for (var b = 0; b < 8; b++) if ((mask >> b & 1) && !(pad.mask >> b & 1)) pad.rises[b] += 1;
    pad.mask = mask;
  }
  // Masks for the three frames of the step being sent. `steps` is the shortest press, in steps.
  function padFrames(pad, steps) {
    var out = [0, 0, 0];
    var next = { frames: out, used: pad.rises.slice(), left: [0, 0, 0, 0, 0, 0, 0, 0] };
    for (var b = 0; b < 8; b++) {
      var was = pad.end >> b & 1;
      var on = pad.mask >> b & 1;
      var rises = pad.rises[b];
      var shape = 0; // bit n = frame n
      if (rises) {
        shape = was ? 6 : rises > 1 ? 5 : 7;
        next.left[b] = steps - 1;
      } else if (on || (was && pad.left[b] > 0)) {
        shape = 7;
        next.left[b] = Math.max(0, pad.left[b] - 1);
      }
      for (var f = 0; f < 3; f++) if (shape >> f & 1) out[f] |= 1 << b;
    }
    pad.next = next;
    return out;
  }
  // The step before is out for good: the next one continues from its last frame.
  function settlePad(pad) {
    if (!pad.next) return;
    pad.end = pad.next.frames[2];
    pad.left = pad.next.left;
    for (var b = 0; b < 8; b++) pad.rises[b] -= pad.next.used[b];
    pad.next = null;
  }
  function slotsOf(state) {
    var n = fighterCount();
    var slots = [];
    for (var i = 0; i < SEATS; i++) {
      slots.push({ ctrl: 'cpu', owner: 0, dev: '', fid: i % n, weapon: 0, classId: 'fighter', label: 'CPU', lives: null, hp: null, grace: false });
    }
    for (var s = 0; s < state.seats.length; s++) {
      var seat = state.seats[s];
      var index = seat.slot | 0;
      if (index < 0 || index >= SEATS) continue;
      var human = !!seat.human;
      var mine = !!(state.accountId && seat.accountId === state.accountId);
      // During the reconnect grace the server keeps the seat and the Sproto stands idle ('away').
      var grace = human && seat.ctrl === 'away';
      slots[index] = {
        ctrl: human ? (mine ? 'local' : 'remote') : seat.ctrl,
        owner: human ? seat.accountId : 0,
        dev: human ? seat.device : '',
        fid: seat.fighter | 0,
        weapon: seat.weapon | 0,
        classId: seat.classId,
        weaponTier: human ? seat.weaponTier : ((state.seats.find(function (row) { return row.human; }) || {}).weaponTier || 1),
        label: (seat.name || (human ? 'P' + (index + 1) : '')) + (grace ? ' AWAY' : ''),
        lives: seat.lives,
        hp: seat.hp,
        grace: grace,
      };
    }
    return slots;
  }
  function canEditCpu(state) {
    var host = state.seats.find(function (seat) { return seat.human; });
    return state.phase === 'lobby' && !!host && host.accountId === state.accountId;
  }
  function learnAccount(state) {
    if (state.accountId) return;
    for (var i = 0; i < state.seats.length; i++) {
      var seat = state.seats[i];
      if (seat.device && state.yours.indexOf(seat.device) >= 0 && seat.accountId) {
        state.accountId = seat.accountId;
        return;
      }
    }
  }
  function lifeRows(state) {
    var rows = [];
    for (var i = 0; i < state.seats.length; i++) {
      var seat = state.seats[i];
      rows.push({ slot: seat.slot, lives: seat.lives, hp: seat.hp, device: seat.device, accountId: seat.accountId });
    }
    return rows;
  }
  // Apply a snapshot delta (net-protocol.js snapshotDelta) to a copy of the previous render state.
  // Returns null for a malformed patch. tests/snapshot-delta.test.js checks it against the bundle.
  function plainCopy(v) {
    if (typeof v !== 'object' || v === null) return v;
    if (Array.isArray(v)) return v.map(plainCopy);
    var out = {};
    var keys = Object.keys(v);
    for (var i = 0; i < keys.length; i++) {
      if (keys[i] === '__proto__') throw new Error('delta'); // would set the prototype, not a key
      out[keys[i]] = plainCopy(v[keys[i]]);
    }
    return out;
  }
  function patch(a, d) {
    if (!d || typeof d !== 'object') throw new Error('delta');
    if (Object.prototype.hasOwnProperty.call(d, 'r')) return plainCopy(d.r);
    var keys, i, out;
    if (d.a) {
      if (!Array.isArray(a)) throw new Error('delta');
      var n = d.n === undefined ? a.length : d.n;
      if (!Number.isInteger(n) || n < 0) throw new Error('delta');
      out = a.slice(0, n);
      keys = Object.keys(d.a);
      for (i = 0; i < keys.length; i++) {
        var at = Number(keys[i]);
        if (!Number.isInteger(at) || at < 0 || at >= n) throw new Error('delta');
        out[at] = patch(out[at], d.a[keys[i]]);
      }
      return out;
    }
    if (d.o) {
      if (typeof a !== 'object' || a === null || Array.isArray(a)) throw new Error('delta');
      out = {};
      var gone = Array.isArray(d.d) ? d.d : [];
      keys = Object.keys(a);
      for (i = 0; i < keys.length; i++) if (gone.indexOf(keys[i]) < 0) out[keys[i]] = a[keys[i]];
      keys = Object.keys(d.o);
      for (i = 0; i < keys.length; i++) {
        if (keys[i] === '__proto__') throw new Error('delta');
        out[keys[i]] = patch(out[keys[i]], d.o[keys[i]]);
      }
      if (!Array.isArray(d.k)) return out;
      var ordered = {};
      for (i = 0; i < d.k.length; i++) {
        if (typeof d.k[i] !== 'string' || !Object.prototype.hasOwnProperty.call(out, d.k[i]) || d.k[i] === '__proto__') throw new Error('delta');
        ordered[d.k[i]] = out[d.k[i]];
      }
      if (Object.keys(ordered).length !== Object.keys(out).length) throw new Error('delta');
      return ordered;
    }
    throw new Error('delta');
  }
  function applySnapshotDelta(baseState, d) {
    try { return d === null ? plainCopy(baseState) : patch(plainCopy(baseState), d); }
    catch (err) { return null; }
  }
  function takeRender(state, envelope, now) {
    if (!envelope) return;
    if (envelope.restart) {
      state.importedRestart += 1;
      return;
    }
    var render;
    if (envelope.kind === 'sproto-coop-battle-snapshot-delta') {
      // Only on top of the exact snapshot it was made from; otherwise wait for the next full one.
      if (!state.snapshot || envelope.base !== state.snapshotLoop || envelope.baseTick !== state.snapshotTick ||
          envelope.matchId !== state.snapshotMatch) { state.deltaMisses += 1; return; }
      render = applySnapshotDelta(state.snapshot, envelope.d);
      if (!render) { state.deltaMisses += 1; return; }
    } else render = envelope.state || null;
    if (!render || !Array.isArray(render.players)) return;
    state.snapshotLoop = typeof envelope.loop === 'number' ? envelope.loop : null;
    state.snapshotTick = typeof envelope.tick === 'number' ? envelope.tick : null;
    state.snapshotMatch = typeof envelope.matchId === 'string' ? envelope.matchId : '';
    state.prevSnapshot = state.shown;
    state.snapshot = render;
    state.shown = shownSnapshot(render);
    state.snapGap = state.snapAt ? Math.min(200, Math.max(16, now - state.snapAt)) : 100;
    state.snapAt = now;
    if (typeof envelope.tick === 'number') {
      state.serverTick = envelope.tick;
      state.serverTickAt = now;
    }
    if (typeof render.si === 'number') state.stageIndex = render.si;
  }
  function noteReject(state, reason) {
    state.rejects.push(reason);
    if (state.rejects.length > 32) state.rejects.shift();
  }
  // Null for anything but a list of seat rows: one bad row drops the whole list.
  function readSeats(raw) {
    if (!Array.isArray(raw)) return null;
    for (var i = 0; i < raw.length; i++) if (!raw[i] || typeof raw[i] !== 'object') return null;
    return raw.map(copySeat);
  }
  // The match opcode rewards field stays 0 and is not a receipt. A message that
  // claims rewards cannot become a displayed award. The hub's RECEIPT (opcode 20,
  // one per account after its boss clear settles) is the only receipt: its status
  // names the line, and the balance on screen still comes from tickets.balance.
  var RECEIPT_STATUS = { paid: 1, already_claimed: 1, capped: 1, not_paid: 1 };
  function takeReceipt(msg) {
    if (!msg || msg.t !== 'receipt' || !RECEIPT_STATUS[msg.status]) return null;
    var tickets = typeof msg.tickets === 'number' && isFinite(msg.tickets) ? msg.tickets : 0;
    return { boss: String(msg.boss || ''), status: String(msg.status), tickets: tickets, reason: String(msg.reason || '') };
  }
  function payoutCopy(receipt) {
    if (!receipt || typeof receipt !== 'object' || Array.isArray(receipt)) return 'TICKETS PAID BY SERVER, SEE BALANCE';
    if (receipt.status) {
      if (receipt.status === 'paid') return receipt.tickets === 20 ? '+20 TICKETS' : 'TICKETS PAID BY SERVER, SEE BALANCE';
      if (receipt.status === 'already_claimed') return 'ALREADY CLAIMED TODAY';
      if (receipt.status === 'capped') return 'TICKET CAP REACHED, 0 TICKETS';
      if (receipt.status === 'not_paid') return '0 TICKETS';
      return 'TICKETS PAID BY SERVER, SEE BALANCE';
    }
    var reason = String(receipt.reason || '');
    if (reason === 'already_paid') return 'ALREADY CLAIMED TODAY';
    if (receipt.paid === true && receipt.tickets === 20 && reason === 'clear') return '+20 TICKETS';
    if (receipt.paid === false) return '0 TICKETS';
    return 'TICKETS PAID BY SERVER, SEE BALANCE';
  }
  function applyMessage(state, op, msg, now) {
    if (!msg || typeof msg !== 'object') msg = {};
    state.heardAt = now;
    if (msg.rewards) state.rewards = 0;
    if (msg.receipt) state.receipt = null;
    if (msg.hostTakeover) state.hostTakeover = 0;
    // A match that has ended stays ended. A late WELCOME, RESUME or START from it
    // (a socket that rejoined after END) is dropped. A resume joins a new match and
    // leaves 'ended' before its messages arrive.
    if ((op === OP.WELCOME || op === OP.RESUME || op === OP.START) && state.phase === 'ended') return;
    if (op === OP.WELCOME || op === OP.RESUME) {
      state.generation = msg.generation | 0;
      state.yours = Array.isArray(msg.yours) ? msg.yours.slice() : [];
      state.seats = readSeats(msg.seats) || [];
      // The answer to a release and a claim in the same server step has the seat, but no device in `yours`.
      if (!state.yours.length && state.accountId) state.yours = state.seats.filter(function (row) { return row.human && row.accountId === state.accountId; }).map(function (row) { return row.device; });
      learnAccount(state);
      // A new socket or a new run has its own timing; claiming a device mid-run does not.
      if (op === OP.RESUME || state.phase !== 'playing') resetTiming(state);
      state.seq = 0;
      state.lastSentFrame = typeof msg.tick === 'number' ? msg.tick : 0;
      state.phase = msg.phase === 'playing' ? 'playing' : 'lobby';
      state.banked = true;
      state.replaced = false;
      state.acceptClientState = 0;
      if (msg.full) state.sawFull = true;
      if (msg.acceptClientState) state.importedRestart += 1;
      takeRender(state, msg.snapshot, now);
      state.message = op === OP.RESUME ? 'Rejoined. Lives and items stayed on the server.' : '';
      return;
    }
    if (op === OP.RECEIPT) {
      var receipt = takeReceipt(msg);
      if (receipt) state.receipt = receipt;
      return;
    }
    if (op === OP.START) {
      if (msg.stageIndex) state.importedRestart += 1;
      state.receipt = null;
      state.phase = 'playing';
      state.banked = true;
      state.stageIndex = 0;
      state.seats = readSeats(msg.seats) || state.seats;
      resetTiming(state);
      state.seq = 0;
      state.lastSentFrame = typeof msg.tick === 'number' ? msg.tick : 0;
      takeRender(state, msg.snapshot, now);
      state.message = 'Server run, stage 1. TICKETS PAID BY SERVER, SEE BALANCE.';
      return;
    }
    if (op === OP.SNAPSHOT) {
      // Not WELCOME or START: those carry the tick from before their step.
      if (typeof msg.tick === 'number' && isFinite(msg.tick)) noteTick(state, msg.tick, now);
      takeRender(state, msg, now);
      return;
    }
    if (op === OP.SEATS) {
      state.seats = readSeats(msg.seats) || state.seats;
      learnAccount(state);
      return;
    }
    if (op === OP.REJECT) {
      noteReject(state, String(msg.reason || 'rejected'));
      if (msg.reason === 'version_mismatch') state.message = 'Sim version does not match the server';
      else if (msg.reason === 'rejected') state.message = 'The server rejected that command';
      else if (msg.reason === 'match_full') state.message = 'No place is free for that device now';
      return;
    }
    if (op === OP.END) {
      state.phase = 'ended';
      state.endReason = String(msg.reason || '');
      state.resume = msg.resume === 'server' ? 'server' : '';
      state.matchId = msg.matchId || state.matchId;
      state.hostTakeover = 0;
      state.rewards = 0;
      state.message = state.resume === 'server'
        ? 'Server restart. Rejoining from the server checkpoint.'
        : state.endReason === 'room_expired' ? 'The room closed: not everybody was ready in time.'
        : 'Match ended (' + (state.endReason || 'done') + '). TICKETS PAID BY SERVER, SEE BALANCE.';
      return;
    }
    if (op === OP.PONG) {
      if (typeof msg.c === 'number') {
        var rtt = now - msg.c;
        if (rtt >= 0 && rtt < 5000) {
          state.rtt = rtt;
          state.rttSamples.push(rtt);
          if (state.rttSamples.length > 40) state.rttSamples.shift();
          notePong(state, msg, now);
        }
      }
    }
  }
  function buildInput(state, frame, masks) {
    var seats = [];
    var seen = {};
    for (var i = 0; i < state.seats.length; i++) {
      var seat = state.seats[i];
      if (!seat.human || !seat.device) continue;
      if (state.yours.indexOf(seat.device) < 0) continue;
      if (state.accountId && seat.accountId && seat.accountId !== state.accountId) continue;
      if (seen[seat.slot]) continue;
      seen[seat.slot] = 1;
      var mask = masks && masks[seat.device] != null ? masks[seat.device] : 0;
      mask = mask | 0;
      if (mask < 0 || mask > 255) mask = 0;
      seats.push({ slot: seat.slot, device: seat.device, mask: mask });
    }
    if (!seats.length) return null;
    state.seq += 1;
    return { t: 'input', frame: frame, seq: state.seq, seats: seats };
  }
  // How long a run has had no server message, or 0 while that is normal: up to STALL_MS, outside
  // a run, in the background, and until this tab has been awake that long again.
  function stalledFor(state, now) {
    if (!now || state.phase !== 'playing' || state.background || !state.heardAt) return 0;
    if (state.lastPump && now - state.lastPump > PUMP_GAP_MS) return 0;
    var quiet = now - Math.max(state.heardAt, state.quietFrom);
    return quiet > STALL_MS ? Math.round(quiet) : 0;
  }
  function viewOf(state, now) {
    var samples = state.rttSamples.slice().sort(function (a, b) { return a - b; });
    var mid = samples.length ? samples[Math.floor(samples.length / 2)] : null;
    var jitter = 0;
    if (samples.length > 1) {
      var mean = 0;
      for (var i = 0; i < samples.length; i++) mean += samples[i];
      mean /= samples.length;
      var acc = 0;
      for (var j = 0; j < samples.length; j++) acc += Math.abs(samples[j] - mean);
      jitter = Math.round(acc / samples.length);
    }
    return {
      phase: state.phase,
      banked: state.banked && !state.practiceFallback && !state.replaced,
      practiceFallback: state.practiceFallback,
      rewards: 0,
      receipt: state.receipt ? Object.assign({}, state.receipt) : null,
      payout: payoutCopy(state.receipt),
      hostTakeover: 0,
      acceptClientState: 0,
      importedRestart: state.importedRestart,
      sawFull: state.sawFull,
      code: state.code,
      matchId: state.matchId,
      accountId: state.accountId,
      generation: state.generation,
      seats: state.seats,
      yours: state.yours.slice(),
      slots: slotsOf(state),
      playableFids: state.playableFids,
      canEditCpu: canEditCpu(state),
      snapshot: state.shown,
      prevSnapshot: state.prevSnapshot,
      snapAt: state.snapAt,
      snapGap: state.snapGap,
      message: state.message,
      rejects: state.rejects.slice(),
      held: state.held,
      background: state.background,
      replaced: state.replaced,
      endReason: state.endReason,
      resume: state.resume,
      rtt: mid,
      jitter: jitter,
      stalledMs: stalledFor(state, now),
      ledgerCalls: state.ledgerCalls,
      livesAtDrop: state.livesAtDrop,
      enabled: state.enabled,
      reconnectMs: state.reconnectUntil && now ? Math.max(0, state.reconnectUntil - now) : 0,
      restarting: state.restarting,
      resumeMs: state.restarting && state.resumeAt ? Math.max(0, state.resumeAt - now) : 0,
      stageIndex: state.stageIndex,
      offerPractice: state.phase === 'reconnecting' || state.phase === 'replaced' || state.phase === 'ended' || state.phase === 'dark',
    };
  }

  function create(opts) {
    opts = opts || {};
    var state = createState();
    if (opts.accountId) state.accountId = String(opts.accountId);
    var match = null;
    var transport = null;
    var ticket = '';
    var searchTimer = null;
    var subs = [];
    var leaving = false;
    var retry = null;
    var expiryTimer = null;
    var saidReady = false; // this player has pressed READY
    var readyDue = false; // the line was lost since: the server frees the place, and READY with it
    function now() { return opts.now ? opts.now() : Date.now(); }
    function wallNow() { return opts.wallNow ? opts.wallNow() : Date.now(); }
    function later(fn, ms) {
      var set = opts.setTimeout || root.setTimeout;
      return set ? set(fn, ms) : null;
    }
    function cancel(timer) {
      var clear = opts.clearTimeout || root.clearTimeout;
      if (timer != null && clear) clear(timer);
    }
    function subscribe(fn) { subs.push(fn); return function () { subs = subs.filter(function (item) { return item !== fn; }); }; }
    function emit() {
      var view = viewOf(state, now());
      subs.slice().forEach(function (fn) { fn(view); });
    }
    function send(op, body) {
      if (opts.onSend) opts.onSend(op, body, state);
      if (match && match.send) match.send(op, body);
    }
    function allowRpc(id, body) {
      if (!RPC_OK[id]) { state.ledgerCalls += 1; return false; }
      if (body && (body.earn != null || body.score != null || body.god != null || body.state != null || body.stage != null || body.seed != null)) {
        state.ledgerCalls += 1;
        return false;
      }
      return true;
    }
    function rpc(id, body) {
      if (!allowRpc(id, body)) return Promise.reject(new Error('blocked'));
      if (!transport || !transport.rpc) return Promise.reject(new Error('no hub session'));
      return transport.rpc(id, body || {});
    }
    function helloBody() {
      var body = { t: 'hello', protocol: PROTOCOL, fingerprint: state.fingerprint, devices: state.wanted.slice() };
      // These are lobby selections, never live state. Each device keeps its own pick.
      if (state.serverPhase === 'lobby' && state.wanted.length) {
        var picks = {};
        for (var i = 0; i < state.wanted.length; i++) {
          var dev = state.wanted[i], pick = state.picks[dev];
          if (!pick) continue;
          picks[dev] = { classId: pick.classId, fighter: fighterId(pick.fid), weapon: weaponId(pick.weapon) };
        }
        if (Object.keys(picks).length) body.loadouts = picks;
        if (canEditCpu(state)) {
          var cpu = {};
          Object.keys(state.cpuPicks).forEach(function (slot) {
            var seat = state.seats.find(function (row) { return row.slot === Number(slot); });
            var pick = state.cpuPicks[slot];
            if (seat && !seat.human && seat.ctrl === 'cpu') {
              cpu[slot] = { classId: pick.classId, fighter: fighterId(pick.fid), weapon: weaponId(pick.weapon) };
            }
          });
          if (Object.keys(cpu).length) body.cpuLoadouts = cpu;
        }
      }
      return body;
    }
    function sendHello() {
      if (!state.wanted.length) return;
      send(OP.HELLO, helloBody());
    }
    function onMatchMessage(msg) {
      var body = {};
      try { body = msg.json ? msg.json() : msg; }
      catch (err) { body = {}; }
      var op = msg.opCode != null ? msg.opCode : msg.op;
      applyMessage(state, op, body, now());
      if (body && (body.phase === 'playing' || body.phase === 'lobby')) state.serverPhase = body.phase;
      if (op === OP.START) {
        state.serverPhase = 'playing';
        saidReady = readyDue = false;
      }
      if (readyDue && (op === OP.WELCOME || op === OP.RESUME)) {
        readyDue = false;
        if (state.yours.length) ready();
      }
      if (op === OP.END && state.resume === 'server' && !leaving) {
        // The server that sent this is shutting down. Do not ask it; retry the restarted one.
        match = null;
        startResume(state.matchId);
      }
      emit();
    }
    // Retry coop.resume with backoff (1, 2, 4, 8, 15, 15 … s) until it places us, the
    // server gives a final answer, the player leaves, or the window closes.
    function startResume(matchId) {
      if (!matchId || leaving || retry) return;
      var t = now();
      retry = { matchId: matchId, started: t, until: t + RESUME_WINDOW_MS, attempt: 0, timer: null };
      cancel(expiryTimer);
      expiryTimer = null;
      state.phase = 'reconnecting';
      state.restarting = true;
      state.reconnectUntil = 0;
      state.resume = 'server';
      state.message = RESTARTING;
      scheduleResume(retry, resumeDelay(0));
    }
    function scheduleResume(job, ms) {
      state.resumeAt = now() + ms;
      job.timer = later(function () {
        job.timer = null;
        attemptResume(job);
      }, ms);
    }
    function stopResume() {
      if (!retry) return;
      cancel(retry.timer);
      retry = null;
      state.restarting = false;
      state.resumeAt = 0;
    }
    function giveUpResume(job) {
      if (retry !== job) return;
      stopResume();
      state.phase = 'ended';
      state.resume = '';
      state.endReason = state.endReason || 'resume_failed';
      state.message = RESUME_FAILED;
      emit();
    }
    function attemptResume(job) {
      if (retry !== job || leaving) return;
      job.attempt += 1;
      state.resumeAt = 0;
      emit();
      resume(job.matchId).then(function (handle) {
        if (retry !== job) return;
        if (!handle) { giveUpResume(job); return; }
        stopResume();
        emit();
      }, function (err) {
        if (retry !== job || leaving) return;
        var code = errorCode(err);
        if (RESUME_FINAL[code]) { giveUpResume(job); return; }
        var t = now();
        var wait = resumeDelay(job.attempt);
        if (code === 'maintenance') {
          var at = retryAtMs(err);
          if (at) {
            wait = Math.max(RESUME_BASE_MS, at - wallNow());
            job.until = Math.max(job.until, Math.min(job.started + RESUME_MAINT_MAX_MS, t + wait + RESUME_CAP_MS));
          }
        }
        if (t >= job.until) { giveUpResume(job); return; }
        if (t + wait > job.until) wait = job.until - t;
        scheduleResume(job, wait);
        emit();
      });
    }
    // A plain drop: the server holds the seats for RECONNECT_MS. After that this tab is out.
    function holdSeats() {
      state.livesAtDrop = lifeRows(state);
      state.dropPhase = state.phase === 'lobby' ? 'lobby' : 'playing';
      state.phase = 'reconnecting';
      state.reconnectUntil = now() + RECONNECT_MS;
      state.banked = true;
      state.message = 'Reconnecting. The server holds your seats for 15s. This is not a local host.';
      cancel(expiryTimer);
      expiryTimer = later(function () { expiryTimer = null; expireReconnect(now()); }, RECONNECT_MS);
    }
    // The SDK (0.12) keeps the match joined through a socket drop and reports it on the realtime
    // state: 'reconnecting' while the socket is down, 'open' once every match has re-joined. It
    // gives up after RECONNECT_MS (reconnect.giveUpAfterMs) and closes the match with rejoin_failed.
    function onTransportState(next) {
      if (leaving || retry || !match) return;
      if (next === 'reconnecting' && (state.phase === 'playing' || state.phase === 'lobby')) {
        holdSeats();
        emit();
      } else if (next === 'open' && state.phase === 'reconnecting' && state.reconnectUntil) {
        cancel(expiryTimer);
        expiryTimer = null;
        state.phase = state.dropPhase || 'playing';
        state.reconnectUntil = 0;
        state.heardAt = now();
        state.message = 'Reconnected. The server kept your seats.';
        emit();
      }
    }
    function expireReconnect(t) {
      if (state.phase !== 'reconnecting' || retry || !state.reconnectUntil || t < state.reconnectUntil) return false;
      cancel(expiryTimer);
      expiryTimer = null;
      // The SDK may still be retrying the socket: stop it from re-joining a run this tab has left.
      var gone = match;
      match = null;
      if (gone && gone.leave) {
        try { var left = gone.leave(); if (left && left.catch) left.catch(function () {}); } catch (err) { /* already closed */ }
      }
      state.phase = 'ended';
      state.endReason = 'reconnect_timeout';
      state.reconnectUntil = 0;
      state.message = 'Reconnect timed out. The server gave your seats up.';
      emit();
      return true;
    }
    function bind(handle) {
      match = handle;
      // Only the current match handle speaks. A stale one (the match before a resume)
      // can still close or deliver late; that must not touch the new match.
      if (handle.onMessage) handle.onMessage(function (msg) { if (match === handle) onMatchMessage(msg); });
      if (handle.onClose) handle.onClose(function (reason) { if (match === handle) onClose(reason); });
      if (handle.onRejoin) handle.onRejoin(function () { readyDue = saidReady; sendHello(); });
      if (handle.self && handle.self.userId && !state.accountId) state.accountId = handle.self.userId;
      sendHello();
    }
    function onClose(reason) {
      match = null;
      if (leaving) return;
      var live = state.phase === 'playing' || state.phase === 'lobby' || state.phase === 'reconnecting';
      if (reason === 'kicked' || reason === 'replaced') {
        stopResume();
        state.replaced = true;
        state.banked = false;
        state.phase = 'replaced';
        state.message = 'Another tab took this account. This tab cannot host the banked run.';
      } else if (retry) {
        // A resume is in progress and owns the phase.
      } else if (state.phase === 'reconnecting' && state.reconnectUntil && now() >= state.reconnectUntil) {
        // The SDK gave up after the seat hold (reconnect.giveUpAfterMs): the server let the seats go.
        expireReconnect(now());
        return;
      } else if ((reason === 'rejoin_failed' || reason === 'ended') && live && state.matchId) {
        // The socket came back but the match did not (match_not_found): the server restarted.
        state.livesAtDrop = lifeRows(state);
        startResume(state.matchId);
      } else if (live) {
        if (state.phase !== 'reconnecting' || !state.reconnectUntil) holdSeats();
      }
      emit();
    }
    async function openTransport() {
      if (transport) return transport;
      if (opts.transport) transport = opts.transport;
      else if (opts.openTransport) transport = await opts.openTransport();
      else if (typeof root.SPROTO_COOP_REALTIME === 'function') transport = wrapSdk(root.SPROTO_COOP_REALTIME(REALTIME_OPTIONS));
      else {
        var session = root.CoopHub && root.CoopHub.session;
        if (!session || !session.openRealtime) throw new Error('Hub session required');
        var rt = session.openRealtime(REALTIME_OPTIONS);
        if (!rt) throw new Error('Hub session required');
        transport = wrapSdk(rt);
      }
      if (transport && transport.onState) transport.onState(onTransportState);
      return transport;
    }
    function wrapSdk(rt) {
      var matched = [];
      if (rt.onMatchmakerMatched) rt.onMatchmakerMatched(function (found) { matched.forEach(function (fn) { fn(found); }); });
      return {
        rpc: function (id, body) { return rt.rpc(id, body); },
        joinMatch: async function (matchId, metadata) {
          if (rt.connect) await rt.connect();
          return rt.joinMatch({ matchId: matchId }, metadata);
        },
        addMatchmaker: async function (req) {
          if (rt.connect) await rt.connect();
          return rt.addMatchmaker(req);
        },
        removeMatchmaker: function (id) { return rt.removeMatchmaker(id); },
        onMatched: function (fn) { matched.push(fn); },
        connect: function () { return rt.connect ? rt.connect() : Promise.resolve(); },
        onState: function (fn) { return rt.onState ? rt.onState(fn) : null; },
        disconnect: function () { if (rt.disconnect) rt.disconnect(); },
      };
    }
    async function checkVersion() {
      var version = await rpc('coop.version', {});
      state.enabled = !!(version && version.enabled === true);
      if (!version || version.enabled !== true) {
        state.phase = 'dark';
        state.banked = false;
        state.message = version && version.enabled === false ? 'Authoritative coop is dark' : 'Hub version unavailable';
        emit();
        return false;
      }
      if (!speaks(version.protocol, version.fingerprint)) {
        state.phase = 'dark';
        state.banked = false;
        state.message = 'Sim version does not match this client';
        emit();
        return false;
      }
      state.fingerprint = version.fingerprint;
      state.playableFids = playableFids(LEGACY_ROSTER_SLOTS.get(version.fingerprint));
      // A controller can visit different hub versions during the same client session.
      [state.picks, state.cpuPicks].forEach(function (picks) {
        Object.keys(picks).forEach(function (key) {
          if (state.playableFids.indexOf(picks[key].fid) < 0) delete picks[key];
        });
      });
      if (version.rewards) state.rewards = 0;
      // Opt-in wire savings: only a hub that says it understands them gets them.
      var features = version.features && typeof version.features === 'object' ? version.features : {};
      state.inputBatch = features.inputBatch === true;
      state.snapshotDelta = features.snapshotDelta === true;
      return true;
    }
    function meta() {
      var out = { protocol: String(PROTOCOL), fingerprint: state.fingerprint, v: String(PROTOCOL), sim: state.fingerprint };
      if (state.snapshotDelta) out.snapDelta = '1'; // this client can apply snapshot deltas
      return out;
    }
    async function join(matchId) {
      var opened = await openTransport();
      state.serverPhase = '';
      var handle = await opened.joinMatch(matchId, meta());
      if (leaving) {
        // The player left while this join was in flight: do not take a seat they will never drive.
        try { var gone = handle && handle.leave && handle.leave(); if (gone && gone.catch) gone.catch(function () {}); } catch (err) { /* already gone */ }
        if (opened.disconnect && !opts.keepSocket) { try { opened.disconnect(); } catch (err) { /* already closed */ } }
        return null;
      }
      if (state.matchId !== matchId) {
        // READY pressed during the search counts in the room it finds, as soon as there is a place. One for an earlier room does not.
        saidReady = readyDue = saidReady && state.phase === 'queue';
      }
      state.matchId = matchId;
      state.banked = true;
      if (state.phase !== 'playing') state.phase = 'lobby';
      bind(handle);
      emit();
      return handle;
    }
    // Waits for the server's answer to a HELLO: done() tells when it is there. Throws when it is a refusal.
    function answered(done) {
      var before = state.rejects.length;
      return new Promise(function (resolve, reject) {
        var off = null, timer = null;
        function check() {
          var why = leaving ? 'left' : state.rejects.length > before ? state.rejects[before] : state.replaced ? 'replaced' : state.phase === 'ended' ? 'match_ended' : '';
          if (!why && !done()) return;
          off();
          cancel(timer);
          if (why) reject(coded(why)); else resolve();
        }
        off = subscribe(check);
        timer = later(function () { off(); reject(coded('rt_timeout')); }, SEAT_MS);
        check();
      });
    }
    // The room that the hub opened for this account's party (party.js): no code, only its match id.
    // Resolves once this account has a place there, else throws with the server's reason in err.code.
    // After a reload the account still has the devices it had, so `dev` is claimed only when it has
    // none. True when it was.
    async function joinMatch(matchId, dev) {
      state.banked = true;
      state.phase = 'queue';
      emit();
      var opened = await openTransport();
      if (leaving) {
        if (opened.disconnect) opened.disconnect();
        throw coded('left');
      }
      if (!await checkVersion()) throw coded(state.enabled ? 'version_mismatch' : 'capacity_dark');
      if (!await join(matchId)) throw coded('left');
      send(OP.HELLO, helloBody());
      await answered(function () { return state.generation > 0; });
      var fresh = !state.yours.length;
      if (fresh) {
        claim(dev);
        await answered(function () { return state.yours.length > 0; });
      }
      state.wanted = state.yours.slice();
      return fresh;
    }
    async function openRoom() {
      var created = await rpc('coop.room_create', { v: PROTOCOL, sim: state.fingerprint });
      state.code = created.code || '';
      state.rewards = 0;
      state.hostTakeover = 0;
      await join(created.matchId);
      state.message = 'Room ' + state.code + ' — TICKETS PAID BY SERVER, SEE BALANCE';
      emit();
    }
    async function resume(matchId) {
      if (!matchId || leaving) return null;
      await openTransport();
      // An error answer (maintenance, match_finished, ...) never comes back as a value: the SDK's
      // rpc throws HubSdkError, which carries retryAt on details / err.retryAt since 0.12.
      var placed = await rpc('coop.resume', { matchId: matchId });
      if (!placed || !placed.matchId) throw new Error('checkpoint');
      if (placed.hostTakeover) state.hostTakeover = 0;
      return join(placed.matchId);
    }
    function claim(dev) {
      if (DEVICES.indexOf(dev) < 0) return;
      if (state.wanted.indexOf(dev) < 0) state.wanted.push(dev);
      if (state.phase === 'playing' || state.phase === 'lobby') sendHello();
    }
    function release(dev) {
      if (DEVICES.indexOf(dev) < 0) return;
      var left = [];
      for (var i = 0; i < state.wanted.length; i++) if (state.wanted[i] !== dev) left.push(state.wanted[i]);
      state.wanted = left;
      if (!left.length) saidReady = false;
      if (state.yours.indexOf(dev) >= 0) send(OP.RELEASE, { t: 'release', device: dev });
    }
    function ready() {
      if (state.phase === 'queue') saidReady = true; // there is no room yet: join() passes it on
      if (state.phase !== 'lobby') return;
      saidReady = true;
      send(OP.READY, { t: 'ready' });
    }
    // The place goes from one device to another. For the server a player without a device is not ready any more.
    function move(from, to) {
      var again = saidReady;
      release(from);
      claim(to);
      if (again) ready();
    }
    function draft(seat, store, id) {
      var pick = store[id];
      return pick ? Object.assign({}, pick) : { fid: seat.fighter, weapon: seat.weapon, classId: seat.classId };
    }
    function setPick(pick, key, value, tier) {
      var sim = root.Sim;
      if (key === 'fid' && state.playableFids.indexOf(value) >= 0) pick.fid = value;
      else if (key === 'classId' && sim.CLASSES.some(function (row) { return row.id === value; })) {
        pick.classId = value;
        pick.weapon = sim.weaponFor(value, pick.weapon, tier);
      } else if (key === 'weapon' && sim.weaponChoices(pick.classId, tier).indexOf(value) >= 0) pick.weapon = value;
      else return false;
      return true;
    }
    function ownSeat(dev) {
      if (state.phase !== 'lobby' || state.yours.indexOf(dev) < 0) return;
      return state.seats.find(function (row) { return row.device === dev && row.accountId === state.accountId; });
    }
    function pickSeat(dev, key, value) {
      var seat = ownSeat(dev);
      if (!seat || !root.Sim) return;
      var pick = draft(seat, state.picks, dev);
      if (!setPick(pick, key, value, seat.weaponTier)) return;
      state.picks[dev] = pick;
      sendHello();
    }
    function pickCpu(slot, key, value) {
      if (!canEditCpu(state) || !root.Sim) return;
      var seat = state.seats.find(function (row) { return row.slot === slot && !row.human && row.ctrl === 'cpu'; });
      if (!seat) return;
      var host = state.seats.find(function (row) { return row.human; });
      var pick = draft(seat, state.cpuPicks, slot);
      if (!setPick(pick, key, value, host.weaponTier)) return;
      state.cpuPicks[slot] = pick;
      sendHello();
    }
    function cycle(dev, key, dir) {
      var seat = ownSeat(dev);
      var sim = root.Sim;
      if (!seat || !sim || !sim.weaponChoices) return;
      var pick = draft(seat, state.picks, dev);
      var value;
      if (key === 'fid') {
        var fighters = state.playableFids;
        value = fighters[(Math.max(0, fighters.indexOf(pick.fid)) + dir + fighters.length) % fighters.length];
      }
      else if (key === 'classId') {
        var ci = sim.CLASSES.findIndex(function (row) { return row.id === pick.classId; });
        value = sim.CLASSES[(ci + dir + sim.CLASSES.length) % sim.CLASSES.length].id;
      } else if (key === 'weapon') {
        var choices = sim.weaponChoices(pick.classId, seat.weaponTier);
        var wi = choices.indexOf(pick.weapon);
        value = choices[(wi + dir + choices.length) % choices.length];
      } else return;
      pickSeat(dev, key, value);
    }
    function pump(t) {
      if (t - state.lastPump > PUMP_GAP_MS) state.quietFrom = t;
      else state.pumpGap += (Math.min(LOOP_MS, Math.max(1, t - state.lastPump)) - state.pumpGap) * 0.1;
      state.lastPump = t;
      if (state.phase === 'reconnecting') expireReconnect(t);
      if (state.phase !== 'playing' || state.replaced || leaving) return;
      if (!state.yours.length) return;
      var quiet = state.held || state.background;
      for (var i = 0; i < state.yours.length; i++) {
        var dev = state.yours[i];
        if (quiet || !state.pads[dev]) state.pads[dev] = createPad();
        readPad(state.pads[dev], quiet ? 0 : ((opts.readMask ? opts.readMask(dev) : 0) | 0) & 255);
      }
      sendPing(t);
      var frames = planFrames(state, t);
      if (!frames.length) return;
      // When the link drops steps, a press lasts two of them so that one loss cannot swallow it.
      // The second copy alone may carry a press, so there a little jitter is reason enough.
      var steps = state.timing.fit < (state.timing.sends > 1 ? 0.97 : STEADY_FIT) ? 2 : 1;
      var rows = {};
      for (var y = 0; y < state.yours.length; y++) rows[state.yours[y]] = padFrames(state.pads[state.yours[y]], steps);
      var bodies = [];
      for (var f = 0; f < frames.length; f++) {
        var masks = {};
        for (var own in rows) masks[own] = rows[own][f];
        var body = buildInput(state, frames[f], masks);
        if (!body) return;
        // The server wants seq to rise with the frame and reads only the last copy of a frame. The
        // frame number is the one seq that holds for every copy.
        body.seq = state.seq = frames[f];
        bodies.push(body);
        state.lastSentFrame = frames[f];
      }
      // One message for the step when the hub accepts batches; otherwise one per frame.
      if (state.inputBatch) send(OP.INPUT, { t: 'inputs', batch: bodies });
      else for (var b = 0; b < bodies.length; b++) send(OP.INPUT, bodies[b]);
    }
    // Pings go out at changing points of the server's step, which is what narrows the trip.
    function sendPing(t) {
      var gap = state.timing.cutoff == null ? 40 : 111 + state.pings * 19 % 50;
      if (state.lastPing && t - state.lastPing < gap) return;
      state.lastPing = t;
      state.pings += 1;
      send(OP.PING, { t: 'ping', c: t });
    }
    async function leave() {
      leaving = true;
      state.banked = false;
      if (retry || state.phase === 'reconnecting') {
        stopResume();
        state.phase = 'ended';
        state.endReason = state.endReason || 'left';
        state.reconnectUntil = 0;
      }
      cancel(expiryTimer);
      expiryTimer = null;
      cancel(searchTimer);
      searchTimer = null;
      var opened = transport;
      if (ticket && opened && opened.removeMatchmaker) {
        try { await opened.removeMatchmaker(ticket); } catch (err) { /* already gone */ }
        ticket = '';
      }
      try { await rpc('coop.queue_cancel', {}); } catch (err) { /* not queued */ }
      if (match && match.leave) {
        try { await match.leave(); } catch (err) { /* socket already down */ }
      }
      match = null;
      if (opened && opened.disconnect && !opts.keepSocket) {
        try { opened.disconnect(); } catch (err) { /* already closed */ }
      }
      state.phase = state.practiceFallback ? 'idle' : state.phase;
      emit();
    }
    return {
      state: state,
      view: function () { return viewOf(state, now()); },
      accountId: function () { return state.accountId; },
      subscribe: subscribe,
      claim: claim,
      release: release,
      cycle: cycle,
      pick: pickSeat,
      pickCpu: pickCpu,
      move: move,
      ready: ready,
      toggleHold: function () {
        state.held = !state.held;
        state.message = state.held ? 'Your inputs are held. The match continues.' : '';
        emit();
      },
      setBackground: function (on) { state.background = !!on; },
      setConfirming: function (on) {
        if (on && !state.confirmingHold) { state.heldBefore = state.held; state.confirmingHold = true; state.held = true; }
        if (!on && state.confirmingHold) { state.held = !!state.heldBefore; state.confirmingHold = false; }
      },
      pump: pump,
      leave: leave,
      command: function (type) {
        if (!BANNED[type]) return;
        state.message = type === 'god' ? 'God Mode is practice only' : type === 'stage' ? 'Stage select is practice only' : 'Rejected';
        send(OP.COMMAND, { t: type });
        emit();
      },
      sendRaw: function (op, body) { send(op, body); },
      apply: function (op, msg, t) { applyMessage(state, op, msg, t == null ? now() : t); emit(); },
      abandonToPractice: function () {
        state.practiceFallback = true;
        state.banked = false;
        state.phase = 'idle';
        state.message = 'New practice run. The server match was not taken over.';
        leave();
      },
      quickQueue: async function () {
        leaving = saidReady = readyDue = false;
        state.banked = true;
        state.phase = 'queue';
        state.message = 'Looking for players… Your own room opens if nobody comes within ' + SEARCH_MS / 1000 + ' seconds.';
        emit();
        var opened = await openTransport();
        if (!await checkVersion()) return state;
        var found = false;
        opened.onMatched(function (match) {
          var id = match && (match.matchId || match.match_id);
          if (!id || leaving) return;
          found = true;
          ticket = '';
          cancel(searchTimer);
          state.message = 'Players found. You are in one room now.';
          emit();
          join(id).catch(failed);
        });
        var queued = await opened.addMatchmaker({
          query: '+properties.game:' + GAME_ID + ' +properties.sim:' + state.fingerprint,
          minCount: 2, // the server refuses less
          maxCount: SEATS, // one account per seat at most; the 6-seat build used 6
          stringProperties: { game: GAME_ID, v: '1', sim: state.fingerprint },
        });
        if (found) return state;
        ticket = queued && queued.ticket || '';
        if (!leaving) searchTimer = later(alone, SEARCH_MS);
        return state;

        // Nobody came. A match can still be made until the hub has taken the search back.
        async function alone() {
          var id = ticket;
          ticket = '';
          try { if (id) await opened.removeMatchmaker(id); } catch (err) { /* already gone */ }
          try { await rpc('coop.queue_cancel', {}); } catch (err) { /* not queued */ }
          if (found || leaving) return;
          state.message = 'Nobody else is looking right now. Opening your own room…';
          emit();
          try { await openRoom(); } catch (err) { if (!found && !leaving) failed(err); }
        }
        function failed(err) {
          state.phase = 'dark';
          state.banked = false;
          state.message = reasonText(err, 'Could not find a match. Try again.');
          emit();
        }
      },
      createRoom: async function () {
        leaving = saidReady = readyDue = false;
        state.banked = true;
        state.phase = 'queue';
        state.message = 'Creating a server room…';
        emit();
        await openTransport();
        if (await checkVersion()) await openRoom();
        return state;
      },
      joinCode: async function (code) {
        leaving = saidReady = readyDue = false;
        var normalized = normalizeCode(code);
        if (!normalized) {
          state.message = 'Room codes are 12 characters';
          emit();
          throw new Error('room code');
        }
        state.banked = true;
        state.phase = 'queue';
        emit();
        await openTransport();
        if (!await checkVersion()) throw new Error(state.message || 'dark');
        var found = await rpc('coop.room_join', { code: normalized, v: PROTOCOL, sim: state.fingerprint });
        state.code = normalized;
        await join(found.matchId);
        state.message = 'Joined ' + normalized + ' — the code is not a login';
        emit();
        return state;
      },
      joinMatch: joinMatch,
      cancel: async function () { await leave(); },
      rejoin: async function () {
        if (!state.matchId) throw new Error('no match');
        leaving = false;
        var opened = await openTransport();
        if (opened.connect) await opened.connect();
        return join(state.matchId);
      },
      resume: resume,
    };
  }

  function readMask(dev) {
    if (!root.Input) return 0;
    return root.Input.pack(root.Input.read(dev)) | 0;
  }
  function attach(app, hooks) {
    hooks = hooks || {};
    var ctl = create({
      now: function () { return root.performance && root.performance.now ? root.performance.now() : Date.now(); },
      readMask: readMask,
      accountId: hooks.accountId || '',
    });
    var lastStage = -1;
    var paidMode = '', endedRead = false;
    function show(view) {
      // main.js let go of this controller (MAIN MENU, Esc, a new practice run, an account change).
      // leave() still emits a round trip later; that must not pull the app back into the match.
      if (app.authority !== ctl) return;
      // The server settles a boss clear in the same tick the sim enters 'clear' or 'victory',
      // before that tick's snapshot, and sends no receipt. Read the balance again once per clear
      // and once at the end, so the TICKETS figure beside SEE BALANCE is what the server paid.
      var mode = view.snapshot && view.snapshot.mode || '';
      var paying = mode === 'clear' || mode === 'victory';
      if (paying && paidMode !== mode && hooks.refreshBalance) {
        try { hooks.refreshBalance(); } catch (err) { /* the balance stays as it was */ }
      }
      paidMode = paying ? mode : '';
      if (view.phase === 'ended' && !endedRead && hooks.refreshBalance) {
        endedRead = true;
        try { hooks.refreshBalance(); } catch (err) { /* the balance stays as it was */ }
      }
      app.code = view.code || app.code;
      app.snap = view.snapshot;
      app.prevSnap = view.prevSnapshot;
      app.snapAt = view.snapAt;
      app.snapGap = view.snapGap || 100;
      if (view.slots && view.slots.length === SEATS) app.slots = view.slots;
      if (view.message && view.message !== app._authMsg) {
        app._authMsg = view.message;
        if (hooks.toast) hooks.toast(view.message);
      }
      if (view.phase === 'dark') {
        // Let go of the controller too, so its realtime socket closes instead of reconnecting.
        app.authority = null; app.role = 'local'; app.screen = 'title'; app.sim = null;
        ctl.leave();
        return;
      }
      if (view.phase === 'playing' || view.phase === 'reconnecting' || view.phase === 'ended') {
        app.screen = 'game';
        if (root.Render && view.snapshot && view.stageIndex !== lastStage) {
          lastStage = view.stageIndex;
          root.Render.enterStage(view.stageIndex || 0); // also prefetches the next stage when allowed
        }
      } else if (view.phase === 'lobby' || view.phase === 'queue') app.screen = 'lobby';
    }
    ctl.subscribe(show);
    // hooks.offScreen: a room on the way (party.js). enter() brings it on, as it stands by then.
    ctl.enter = function () { app.authority = ctl; show(ctl.view()); };
    if (!hooks.offScreen) app.authority = ctl;
    return ctl;
  }

  var NetHub = {
    PROTOCOL: PROTOCOL,
    SEARCH_MS: SEARCH_MS,
    GAME_ID: GAME_ID,
    FINGERPRINT: FINGERPRINT,
    OP: OP,
    DEVICES: DEVICES,
    RECONNECT_MS: RECONNECT_MS,
    RESUME_WINDOW_MS: RESUME_WINDOW_MS,
    resumeDelay: resumeDelay,
    retryAtMs: retryAtMs,
    reasonText: reasonText,
    speaks: speaks,
    normalizeCode: normalizeCode,
    payoutCopy: payoutCopy,
    createState: createState,
    applyMessage: applyMessage,
    buildInput: buildInput,
    applySnapshotDelta: applySnapshotDelta,
    planFrames: planFrames,
    slotsOf: slotsOf,
    playableFids: playableFids,
    viewOf: viewOf,
    create: create,
    attach: attach,
  };
  root.NetHub = NetHub;
  if (typeof module !== 'undefined' && module.exports) module.exports = NetHub;
})(typeof window !== 'undefined' ? window : globalThis);
