// Deferred lobby and roster editor. The host and the network adapters own the selections.
(function (root) {
'use strict';
const { Sim: S, MANIFEST: M, Render: R } = root;
const GOLD = '#ffd35a', TEXT = '#f8efff', MUTED = '#cfc3dd', PANEL = '#130f24';
const COLS = 4;
const PAGE_SIZE = COLS * 3;

function rect(g, x, y, w, h, color) {
  g.fillStyle = color;
  g.fillRect(x, y, w, h);
}

function trimLabel(value, max) {
  const name = String(value || '');
  return name.length > max ? name.slice(0, max - 1) + '…' : name;
}

function seatLabel(app, seat, ui) {
  if (ui.cpuSeat(seat)) return 'CPU';
  if (ui.canEditSeat(seat)) return 'YOU';
  if (app.role === 'guest' && seat.ctrl === 'local') return 'HOST';
  return 'ONLINE';
}

function preview(g, seat, fid, time, x, y, variant) {
  const role = S.classOf(seat);
  const index = S.weaponFor(role.id, seat.weapon);
  const weapon = S.WEAPONS[index];
  R.drawFighter(g, { f: fid, cl: role.id, w: index, st: 'idle', t: time, z: 0, fc: 1 },
    x, y, variant || 0, weapon.id, weapon);
  return { role, index, weapon };
}

function button(g, ui, x, y, w, h, label, action) {
  rect(g, x, y, w, h, action ? GOLD : '#4f4661');
  ui.T(g, label, x + w / 2, y + h / 2, 7, action ? '#21152d' : TEXT, 'center');
  if (action) ui.hit(x, y, w, h, action,null,label);
}

function notice(g, app, T, x, w) {
  if (app.msgT <= 0 || !app.msg) return;
  rect(g, x, 17, w, 23, '#130f24ef');
  T(g, trimLabel(app.msg, Math.floor((w - 12) / 6)), x + w / 2, 28, 6, TEXT, 'center');
}

function drawRoster(g, app, ui) {
  const { T, hit } = ui;
  const focus = app.roster;
  const seat = app.slots[focus.slot];
  if (!seat || !M.fighters[focus.fid]) return;
  T(g, 'SELECT A SPROTO', 14, 28, 12, GOLD);
  notice(g, app, T, 213, 321);
  button(g, ui, 547, 18, 79, 21, 'DONE', ui.closeRoster);
  app.slots.forEach((slot, i) => {
    const x = 14 + i * 153, current = i === focus.slot;
    const label = 'P' + (i + 1) + ' ' + seatLabel(app, slot, ui);
    rect(g, x, 45, 146, 26, current ? S.SLOT_COLORS[i] : PANEL);
    T(g, label, x + 73, 58, 8, current ? '#21152d' : MUTED, 'center');
    if (ui.canEditSeat(slot)) hit(x, 45, 146, 26, () => ui.openRoster(i, focus.dev),null,label);
  });

  const roster = ui.playableFids;
  const position = Math.max(0, roster.indexOf(focus.fid));
  const page = Math.floor(position / PAGE_SIZE);
  const pages = Math.ceil(roster.length / PAGE_SIZE);
  const start = page * PAGE_SIZE;
  roster.slice(start, start + PAGE_SIZE).forEach((fid, index) => {
    const fighter = M.fighters[fid];
    const x = 14 + index % COLS * 96, y = 81 + Math.floor(index / COLS) * 61;
    const hovered = fid === focus.fid && !focus.gear;
    const selected = seat.fid === fid;
    rect(g, x, y, 90, 55, hovered ? GOLD : selected ? S.SLOT_COLORS[focus.slot] : '#554863');
    rect(g, x + 2, y + 2, 86, 51, hovered ? '#352545' : PANEL);
    if (!R.drawPortrait || !R.drawPortrait(g, fid, x + 45, y + 21, 36)) {
      T(g, fighter.name.slice(0, 2).toUpperCase(), x + 45, y + 22, 9, fighter.color || TEXT, 'center');
    }
    if (selected) T(g, 'P' + (focus.slot + 1), x + 5, y + 8, 5.5, GOLD);
    T(g, trimLabel(fighter.name, 13), x + 45, y + 44, 6, TEXT, 'center');
    const focusPortrait = () => {
      const current = app.roster;
      if (!current) return;
      current.fid = fid; current.gear = null;
      return current;
    };
    hit(x, y, 90, 55, () => {
      const current = focusPortrait();
      if (current) ui.selectFighter(current.slot, fid);
    }, focusPortrait,fighter.name);
  });

  if (pages > 1) {
    const turn = dir => {
      const next = page + dir;
      ui.sfx('page');
      focus.fid = roster[Math.min(roster.length - 1, next * PAGE_SIZE + position % PAGE_SIZE)];
      focus.gear = null;
    };
    button(g, ui, 14, 278, 90, 29, '< PREV', page > 0 ? () => turn(-1) : null);
    T(g, 'PAGE ' + (page + 1) + ' / ' + pages, 202, 292, 8, MUTED, 'center');
    button(g, ui, 302, 278, 90, 29, 'NEXT >', page + 1 < pages ? () => turn(1) : null);
  }

  rect(g, 400, 81, 226, 238, PANEL);
  rect(g, 400, 81, 226, 3, S.SLOT_COLORS[focus.slot]);
  const fighter = M.fighters[focus.fid];
  T(g, trimLabel(fighter.name, 22).toUpperCase(), 513, 99, 9, TEXT, 'center');
  rect(g, 410, 112, 206, 88, '#271c38');
  const { role, weapon, index } = preview(g, seat, focus.fid, app.t, 506, 193);
  const passive = S.PASSIVES[focus.fid % S.PASSIVES.length];
  T(g, passive.text, 513, 211, 6.5, '#86efd4', 'center');
  const adjust = (key, y, label, detail) => {
    rect(g, 410, y, 206, 35, focus.gear === key ? '#4a3553' : '#29203c');
    T(g, trimLabel(label, 20), 513, y + 10, 8, TEXT, 'center');
    T(g, detail, 513, y + 24, 6, MUTED, 'center');
    T(g, '<', 422, y + 17, 8, GOLD, 'center');
    T(g, '>', 605, y + 17, 8, GOLD, 'center');
    for (const [x, dir] of [[410, -1], [592, 1]]) hit(x, y, 24, 35, () => {
      if (!app.roster) return;
      app.roster.gear = key;
      ui.pickLobby(app.roster.slot, key, dir);
    }, null, (dir<0?'Previous ':'Next ')+(key==='classId'?'class':'weapon'));
  };
  adjust('classId', 226, role.name, role.text);
  adjust('weapon', 267, weapon.name, 'TIER ' + weapon.tier + ' · ' + S.classShotPower(role.id, index, false) + ' DMG');
  const pad = ui.padUI();
  rect(g, 14, 326, 612, 26, '#130f24ef');
  T(g, root.Phone && root.Phone.touch() ? 'TAP A SPROTO TO PICK IT · TAP A SEAT TO CHANGE IT · DONE GOES BACK' : pad ? 'STICK / D-PAD MOVE · A PICK · LB NEXT SEAT · Y CLASS · B BACK' : 'WASD / ARROWS MOVE · ATTACK PICK · SPECIAL NEXT SEAT · POWER CLASS · ESC BACK',
    320, 334, 6.5, TEXT, 'center');
  T(g, root.Phone && root.Phone.touch() ? 'THE ARROWS CHANGE CLASS AND WEAPON' : 'MOVE BELOW THE GRID TO CHANGE CLASS AND WEAPON', 320, 346, 6, GOLD, 'center');
}

// ---------- phones ----------
// Large cards, class and weapon arrows, and pages that turn by button, by five or with a swipe.
const TAP = root.PierMenus.phone;
const JUMP = 5;
let turnPage = null; // turns the page on screen; null while the picker is not drawn for a finger
function drawRosterPhone(g, app, ui) {
  const focus = app.roster, seat = app.slots[focus.slot], roster = ui.playableFids, tall = TAP.stacked();
  const color = S.SLOT_COLORS[focus.slot];
  const at = Math.max(0, roster.indexOf(focus.fid)), page = Math.floor(at / PAGE_SIZE), pages = Math.ceil(roster.length / PAGE_SIZE);
  const go = to => {
    const next = Math.max(0, Math.min(pages - 1, to));
    if (next === page || !app.roster) return;
    ui.sfx('page');
    focus.fid = roster[Math.min(roster.length - 1, next * PAGE_SIZE + at % PAGE_SIZE)];
    focus.gear = null;
  };
  turnPage = dir => go(page + dir);
  const role = S.classOf(seat), index = S.weaponFor(role.id, seat.weapon), weapon = S.WEAPONS[index], fighter = M.fighters[focus.fid];
  const { tap, words } = TAP, target = { hit: ui.hit };

  tap(g, target, 500, 4, 132, 46, 'DONE', ui.closeRoster, { main: true, size: 14 });
  const step = (dir, y, h, x, key) => tap(g, target, x, y, 46, h, dir < 0 ? '<' : '>', () => {
    if (!app.roster) return;
    app.roster.gear = key;
    ui.pickLobby(app.roster.slot, key, dir);
  }, { label: (dir < 0 ? 'Previous ' : 'Next ') + (key === 'classId' ? 'class' : 'weapon'), size: 16 });
  const gear = [['classId', 'CHANGE CLASS', role.name, role.text, 194], ['weapon', 'CHANGE WEAPON', weapon.name, 'TIER ' + weapon.tier + ' · ' + S.classShotPower(role.id, index, false) + ' DMG', 276]];
  if (!tall) {
    rect(g, 408, 54, 224, 302, PANEL);
    rect(g, 408, 54, 224, 4, color);
    preview(g, seat, focus.fid, app.t, 512, 150);
    words(g, fighter.name, 520, 172, 10, TEXT, 212, 2);
  }
  for (const [key, , name, text, y] of gear) {
    if (!tall) {
      rect(g, 412, y, 216, 78, '#29203c');
      words(g, name.toUpperCase(), 520, y + 20, 11, TEXT, 116, 2);
      words(g, text, 520, y + 55, 8, MUTED, 116, 3);
    }
    step(-1, y + 2, 74, 414, key);
    if (tall) tap(g, target, 0, 0, 0, 0, name, () => { if (app.roster) ui.pickLobby(app.roster.slot, key, 1); }, { label: (key === 'classId' ? 'Class: ' : 'Weapon: ') + name });
    step(1, y + 2, 74, 580, key);
  }
  const flip = (x, w, text, label, to) => tap(g, target, x, 310, w, 46, text, () => go(to), { label, off: to === page || to < 0 && page === 0 || to >= pages && page === pages - 1, size: text.length > 2 ? 11 : 12 });
  flip(8, 52, '-' + JUMP, 'Back ' + JUMP + ' pages', page - JUMP);
  flip(64, 88, '< PREV', '< PREV', page - 1);
  flip(256, 88, 'NEXT >', 'NEXT >', page + 1);
  flip(348, 52, '+' + JUMP, 'Forward ' + JUMP + ' pages', page + JUMP);
  if (!tall) { words(g, 'PAGE', 204, 324, 10, MUTED, 96); words(g, (page + 1) + ' / ' + pages, 204, 342, 10, TEXT, 100); }

  app.slots.forEach((slot, i) => {
    const mine = ui.canEditSeat(slot), label = 'P' + (i + 1) + ' ' + seatLabel(app, slot, ui), x = 8 + i * 122;
    tap(g, target, x, 4, 118, 46, label, () => ui.openRoster(i, focus.dev), { off: !mine, main: i === focus.slot });
    if (!tall) rect(g, x + 5, 44, 108, 3, S.SLOT_COLORS[i]);
  });

  const cols = tall ? 6 : COLS, w = tall ? 104 : 95, h = tall ? 142 : 80;
  roster.slice(page * PAGE_SIZE, (page + 1) * PAGE_SIZE).forEach((fid, k) => {
    const one = M.fighters[fid], x = (tall ? 3 : 8) + k % cols * (w + (tall ? 2 : 4)), y = (tall ? 44 : 54) + Math.floor(k / cols) * (h + 4);
    const picked = seat.fid === fid;
    rect(g, x, y, w, h, picked ? color : fid === focus.fid ? GOLD : '#554863');
    rect(g, x + 3, y + 3, w - 6, h - 6, picked ? '#352545' : PANEL);
    if (!R.drawPortrait || !R.drawPortrait(g, fid, x + w / 2, y + (tall ? 58 : 28), tall ? 84 : 46)) words(g, one.name.slice(0, 2).toUpperCase(), x + w / 2, y + 30, 14, one.color || TEXT, w - 8);
    words(g, one.name, x + w / 2, y + (tall ? 118 : 63), tall ? 12 : 10, TEXT, w - 7, 2);
    ui.hit(x, y, w, h, () => {
      if (!app.roster) return;
      app.roster.fid = fid; app.roster.gear = null;
      ui.selectFighter(app.roster.slot, fid);
    }, null, one.name);
  });
  if (tall) {
    words(g, 'P' + (focus.slot + 1) + ' · ' + M.fighters[seat.fid].name, 320, 22, 18, color, 620);
    words(g, role.name.toUpperCase() + ' · ' + weapon.name.toUpperCase() + ' · PAGE ' + (page + 1) + '/' + pages, 320, 346, 14, TEXT, 630);
  }
  if (app.msgT > 0 && app.msg && tall) TAP.message(g, app.msg, 330);
  else if (app.msgT > 0 && app.msg) { const h = app.msg.length > 21 ? 48 : 24; TAP.shade(g, 408, 58, 224, h, 0.95); words(g, app.msg, 520, 58 + h / 2, 10, TEXT, 212, 3); }
}
// A sideways swipe over the cards turns the page. Touch events, because the browser ends a pointer
// as soon as it takes the finger for a scroll.
let swipe = null;
if (root.addEventListener) {
  root.addEventListener('touchstart', e => { const t = e.touches[0]; swipe = turnPage && e.touches.length === 1 ? { x: t.clientX, y: t.clientY } : null; }, { passive: true });
  root.addEventListener('touchend', e => {
    const t = e.changedTouches[0], from = swipe;
    swipe = null;
    if (!from || !turnPage || !t) return;
    const dx = t.clientX - from.x;
    if (Math.abs(dx) > 48 && Math.abs(dx) > 2 * Math.abs(t.clientY - from.y)) turnPage(dx < 0 ? 1 : -1);
  }, { passive: true });
}

function draw(g, app, ui) {
  turnPage = null;
  if (app.roster) {
    root.PierMenus.plate(g,'crew'); rect(g, 0, 0, S.W, S.H, '#080612dc');
    if (TAP.compact()) { if (app.slots[app.roster.slot] && M.fighters[app.roster.fid]) drawRosterPhone(g, app, ui); }
    else drawRoster(g, app, ui);
  } else root.PierMenus.crew(g, app, ui);
}

// One cursor sound per press: 'page' when the grid page turns, else 'move'.
function input(app, ui, keys) {
  const focus = app.roster, was = focus.fid, gear = focus.gear, ids = ui.playableFids;
  inputNow(app, ui, keys);
  const page = fid => Math.floor(Math.max(0, ids.indexOf(fid)) / PAGE_SIZE);
  if (app.roster === focus && (focus.fid !== was || focus.gear !== gear)) ui.sfx(page(focus.fid) !== page(was) ? 'page' : 'move');
}
function inputNow(app, ui, keys) {
  const focus = app.roster;
  if (keys.s) {
    for (let offset = 1; offset < app.slots.length; offset++) {
      const i = (focus.slot + offset) % app.slots.length;
      if (ui.canEditSeat(app.slots[i])) { ui.openRoster(i, focus.dev); return; }
    }
  }
  if (keys.p) ui.pickLobby(focus.slot, 'classId', 1);
  if (focus.gear) {
    if (keys.l || keys.r || keys.ok || keys.a) ui.pickLobby(focus.slot, focus.gear, keys.l ? -1 : 1);
    if (keys.u) focus.gear = focus.gear === 'weapon' ? 'classId' : null;
    if (keys.d) focus.gear = 'weapon';
    return;
  }
  const count = ui.playableFids.length;
  let index = Math.max(0, ui.playableFids.indexOf(focus.fid));
  if (keys.l) index = (index + count - 1) % count;
  if (keys.r) index = (index + 1) % count;
  if (keys.u && index >= COLS) index -= COLS;
  if (keys.d) {
    if (index + COLS >= count) focus.gear = 'classId';
    else index += COLS;
  }
  focus.fid = ui.playableFids[index];
  if (keys.ok || keys.a) ui.selectFighter(focus.slot, focus.fid);
}

root.PartyPicker = { draw, input };
})(window);
