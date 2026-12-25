// The pier paintings have empty signs and instruments. Their text, focus and hit regions follow
// the current game state and never form part of the image.
(function (root) {
  'use strict';
  const R = root.Render;
  const ink = '#0a1830',
    cream = '#fff0be',
    brass = '#ffbf39';
  const art = {
    pier: 'assets/menus/pier.webp',
    crew: 'assets/menus/crew-board.webp',
    chart: 'assets/menus/chart.webp',
    radio: 'assets/menus/radio.webp',
    logo: 'assets/menus/logo.webp'
  };
  const stops = [
    [94, 250],
    [74, 209],
    [89, 160],
    [114, 142],
    [144, 121],
    [183, 137],
    [211, 153],
    [238, 121],
    [280, 126],
    [323, 145],
    [354, 179],
    [342, 219],
    [290, 247]
  ];
  function picture(g, src, x, y, w, h) {
    const im = R.img(src);
    if (!R.ready(im)) return false;
    g.drawImage(im, x, y, w, h);
    return true;
  }
  function plate(g, name) {
    g.fillStyle = ink;
    g.fillRect(0, 0, 640, 360);
    if (!picture(g, art[name], 0, 0, 640, 360) && name !== 'pier') {
      picture(g, art.pier, 0, 0, 640, 360);
    }
    picture(g, art.logo, name === 'pier' ? 42 : 32, 5, name === 'pier' ? 278 : 139, name === 'pier' ? 75 : 38);
  }
  function box(g, x, y, w, h, fill, edge) {
    g.fillStyle = ink;
    g.fillRect(x, y + 2, w, h - 2);
    g.fillRect(x + 2, y, w - 4, h);
    g.fillStyle = edge || '#8a6a4c';
    g.fillRect(x + 2, y + 1, w - 4, h - 3);
    g.fillStyle = fill;
    g.fillRect(x + 4, y + 3, w - 8, h - 7);
  }
  // Low rows have no room for the thick frame: text would run through it.
  function thinBox(g, x, y, w, h, fill, edge) {
    g.fillStyle = edge;
    g.fillRect(x, y, w, h);
    g.fillStyle = fill;
    g.fillRect(x + 1, y + 1, w - 2, h - 2);
  }
  function button(g, ui, x, y, w, h, text, act, opts = {}) {
    const on = opts.on,
      disabled = !act,
      frame = h < 18 ? thinBox : box;
    frame(g, x, y, w, h, disabled ? '#3d4653' : on ? '#ffd24a' : opts.fill || '#463222', on ? '#fff2b1' : '#ca9950');
    R.text(
      g,
      (on ? '› ' : '') + text,
      x + w / 2,
      y + h / 2,
      opts.size || 7,
      disabled ? '#a4abb8' : on ? ink : cream,
      'center',
      w - (h < 18 ? 4 : 9)
    );
    if (act) ui.hit(x, y, w, h, act, opts.hover, opts.label || text);
  }
  function title(g, ui, app, items, select) {
    if (compact()) return titlePhone(g, ui, app, items, select);
    plate(g, 'pier');
    if (ui.storyLine) {
      box(g, 57, 80, 211, 16, ink, '#a0865f');
      R.text(g, ui.storyLine, 163, 88, 7, cream, 'center', 203);
    }
    const group = (x, w, heading, keys, labels, color) => {
      const active = keys.includes(items[app.menu]);
      const launch = (key) => {
        const i = items.indexOf(key);
        if (i >= 0) {
          app.menu = i;
          select(i, 'k1');
        }
      };
      const primary = keys[0];
      if (heading === 'ONLINE PRACTICE') {
        R.text(g, 'ONLINE', x + w / 2, 256, 10, color, 'center');
        R.text(g, 'PRACTICE', x + w / 2, 268, 10, color, 'center');
      } else R.text(g, heading, x + w / 2, 262, 11, color, 'center', w - 3);
      if (items.includes(primary))
        ui.hit(
          x,
          196,
          w,
          82,
          () => launch(primary),
          () => {
            app.menu = items.indexOf(primary);
          },
          heading
        );
      if (active) {
        g.fillStyle = ink;
        g.beginPath();
        g.moveTo(x + w / 2 - 10, 222);
        g.lineTo(x + w / 2 + 10, 222);
        g.lineTo(x + w / 2, 235);
        g.fill();
        g.fillStyle = brass;
        g.beginPath();
        g.moveTo(x + w / 2 - 7, 224);
        g.lineTo(x + w / 2 + 7, 224);
        g.lineTo(x + w / 2, 232);
        g.fill();
      }
      if (keys.length === 1) {
        box(g, x + 12, 278, w - 24, 17, '#16263b', '#ab8750');
        R.text(g, '1–4 PLAYERS', x + w / 2, 286, 6, cream, 'center');
        return;
      }
      const bw = Math.floor((w - 2) / keys.length);
      keys.forEach((key, i) =>
        button(g, ui, x + i * bw, 279, bw, 23, labels[i], items.includes(key) ? () => launch(key) : null, {
          on: items[app.menu] === key,
          hover: () => {
            app.menu = items.indexOf(key);
          },
          label: key,
          size: 6.4
        })
      );
    };
    group(77, 142, 'LOCAL PLAY', ['LOCAL PLAY'], [], ink);
    group(243, 150, 'ONLINE PRACTICE', ['HOST ONLINE', 'JOIN ONLINE'], ['HOST', 'JOIN'], '#b0ffed');
    group(420, 156, 'HUB CO-OP', ['HUB QUICK', 'HUB ROOM', 'JOIN HUB'], ['QUICK', 'CREATE', 'JOIN'], '#fff0aa');
    const tools = [
      ['SETTINGS', 12, 92],
      ['CONTROLLER SETTINGS', 109, 94],
      ['FULL SCREEN', 208, 106],
      ['ITEMS', 318, 60],
      ['SIGN IN', 382, 125],
      ['CREATE ACCOUNT', 382, 125], // for a guest, in its place
      ['RETURN TO BAR', 511, 117]
    ];
    for (const [key, x, w] of tools) {
      const i = items.findIndex((s) => s.startsWith(key));
      if (i < 0) continue;
      button(g, ui, x, 329, w, 25, key === 'CONTROLLER SETTINGS' ? 'BINDINGS' : key, () => select(i, 'k1'), {
        on: app.menu === i,
        hover: () => {
          app.menu = i;
        },
        label: items[i]
      });
    }
  }
  const devicePixels = {
    cpu: [
      '..#.#.#..',
      '.#######.',
      '##.....##',
      '.#.###.#.',
      '##.#.#.##',
      '.#.###.#.',
      '##.....##',
      '.#######.',
      '..#.#.#..'
    ],
    keys: ['#############', '#...........#', '#.#.#.#.#.#.#', '#...........#', '#..#######..#', '#############'],
    pad: [
      '..###...###..',
      '.###########.',
      '##.#.#####.##',
      '###.#####.#.#',
      '##.#.#####.##',
      '####.....####',
      '###.......###'
    ]
  };
  function deviceIcon(g, name, cx, y) {
    const pixels = devicePixels[name],
      px = 2;
    g.fillStyle = ink;
    pixels.forEach((row, i) => {
      for (let j = 0; j < row.length; j++)
        if (row[j] === '#') g.fillRect(cx - row.length + j * px, y + i * px, px, px);
    });
  }
  function crew(g, app, ui) {
    if (compact()) return crewPhone(g, app, ui);
    plate(g, 'crew');
    R.text(g, 'CREW BOARD', 334, 110, 18, cream, 'center', 290);
    const network = app.code
      ? 'ROOM ' + app.code
      : app.role === 'banked'
        ? 'HUB CO-OP'
        : app.role === 'local'
          ? 'LOCAL PARTY'
          : 'ONLINE PRACTICE';
    box(g, 362, 8, 260, 25, '#18293c', brass);
    R.text(g, network, 492, 21, 9, cream, 'center', 244);
    const waiting = app.role === 'guest' && app.hostChoosing != null;
    const first = waiting ? -1 : app.slots.findIndex(ui.canEditSeat);
    app.slots.forEach((seat, i) => {
      const x = 181 + i * 96,
        c = x + 39,
        cpu = ui.cpuSeat(seat),
        own = ui.canEditSeat(seat),
        editable = own && !waiting;
      const who = cpu
        ? 'CPU'
        : app.role === 'guest' && seat.ctrl === 'local'
          ? 'HOST'
          : !own
            ? 'ONLINE'
            : i === 0
              ? 'HOST'
              : 'PLAYER';
      const device = cpu ? 'AUTO' : root.Input.DEVICE_NAMES[seat.dev] || 'ONLINE';
      // The painted tabs have their own colours; cover them with the ones the seats have in a run.
      g.fillStyle = root.Sim.SLOT_COLORS[i];
      g.fillRect(x + 2, 155, 74, 23);
      g.fillRect(x + 3, 154, 72, 25);
      // Dark text without R.text's dark shadow, which blurs it on a light ground.
      const label = (s, tx, ty, size, align, width) => {
        g.save();
        g.font = size + 'px ' + R.FONT;
        g.textAlign = align;
        g.textBaseline = 'middle';
        g.fillStyle = ink;
        if (g.measureText(s).width > width) g.font = '5px ' + R.FONT;
        if (g.measureText(s).width > width) {
          const letters = Array.from(s);
          while (letters.length && g.measureText(letters.join('') + '…').width > width) letters.pop();
          s = letters.join('') + '…';
        }
        g.fillText(s, tx, ty);
        g.restore();
      };
      const fighter = root.MANIFEST.fighters[seat.fid],
        role = root.Sim.classOf(seat),
        weapon = root.Sim.WEAPONS[root.Sim.weaponFor(role.id, seat.weapon)];
      label('P' + (i + 1), x + 6, 167, 12, 'left', 26);
      label(who, x + 73, 167, 6, 'right', 37);
      label(String(device).toUpperCase(), c, 184, 6, 'center', 74);
      deviceIcon(g, cpu ? 'cpu' : root.Input.isPad(seat.dev) ? 'pad' : 'keys', x + 55, 190);
      if (fighter && seat.ctrl !== 'none') {
        R.drawPortrait(g, seat.fid, x + 18, 203, 28);
        label(role.name.toUpperCase(), x + 54, 213, 6, 'center', 44);
        label(fighter.name, c, 222, 6, 'center', 74);
        label(weapon.name.toUpperCase(), c, 230, 6, 'center', 74);
      }
      if (editable)
        button(g, ui, x + 2, 235, cpu ? 75 : 37, 14, 'EDIT', () => ui.openRoster(i), {
          label: 'Edit loadout P' + (i + 1),
          size: 6
        });
      if (!cpu && editable)
        button(g, ui, x + 40, 235, 37, 14, 'LEAVE', () => ui.release(i), {
          label: 'Release P' + (i + 1) + ' · ' + device,
          size: 6
        });
    });
    // A finger plays the WASD side only: with that seat taken there is nobody to offer the next one to.
    const touch = !!root.Phone && root.Phone.touch(),
      free = ui.nextDevice(),
      claim = touch && free !== 'k1' ? null : free;
    let hint = ui.padUI() ? 'A TO CLAIM A CPU SEAT' : touch ? 'TAP EDIT TO CHANGE A SPROTO' : 'PRESS ATTACK TO CLAIM A CPU SEAT';
    if (waiting) hint = 'HOST CHOOSING · ' + (root.MANIFEST.bosses[app.hostChoosing]?.stage || '');
    else if (claim) {
      hint = touch ? 'TAP HERE TO TAKE A SEAT' : 'JOIN CREW + ' + root.Input.DEVICE_NAMES[claim].toUpperCase();
      ui.hit(153, 269, 329, 27, () => ui.claim(claim), null, 'Claim seat · ' + root.Input.DEVICE_NAMES[claim]);
    }
    R.text(g, hint.toUpperCase(), 329, 284, 7, cream, 'center', 330);
    const banked = app.role === 'banked',
      practiceOffered = banked && app.authority?.view().offerPractice;
    const pay = banked ? ui.bankedPayLine() : ui.practiceTag;
    box(g, 171, 302, 298, 16, ink, '#83705b');
    R.text(g, pay, 320, 310, 6, cream, 'center', 285);
    const next =
      app.role === 'guest'
        ? 'WAITING FOR HOST'
        : practiceOffered
          ? 'LOCAL PRACTICE'
          : banked
            ? 'READY'
            : 'CHOOSE STAGE';
    button(g, ui, 13, 323, 94, 32, 'BACK', ui.leave, { size: 11 });
    button(g, ui, 156, 323, 173, 32, 'EDIT LOADOUT', first < 0 ? null : () => ui.openRoster(first), { size: 11 });
    button(
      g,
      ui,
      401,
      323,
      224,
      32,
      next,
      app.role === 'guest' ? null : practiceOffered ? ui.practice : ui.confirmLobby,
      {
        on: app.role !== 'guest',
        size: app.role === 'guest' ? 9 : 14
      }
    );
  }
  function stages(g, app, ui) {
    if (compact()) return stagesPhone(g, app, ui);
    plate(g, 'chart');
    const bosses = root.MANIFEST.bosses,
      idx = app.stageSel,
      boss = bosses[idx],
      progress = app.progress.get();
    R.text(g, 'STAGE SELECT', 318, 87, 19, ink, 'center', 284);
    g.save();
    g.setLineDash([4, 3]);
    g.strokeStyle = '#1d2430';
    g.lineWidth = 4;
    for (const color of ['#112132', '#ffd778']) {
      g.strokeStyle = color;
      g.beginPath();
      stops.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
      g.stroke();
      g.lineWidth = 2;
    }
    g.restore();
    stops.forEach(([x, y], i) => {
      const chosen = i === idx,
        open = ui.isOpen(i),
        radius = chosen ? 12 : 8;
      g.beginPath();
      g.arc(x, y, radius, 0, 2 * Math.PI);
      g.fillStyle = chosen ? brass : open ? cream : '#8898a4';
      g.fill();
      g.strokeStyle = ink;
      g.lineWidth = 2;
      g.stroke();
      R.text(g, '' + (i + 1), x, y + 1, chosen ? 8 : 6, ink, 'center');
      ui.hit(
        x - 12,
        y - 12,
        24,
        24,
        () => ui.select(i),
        null,
        'Stage ' + (i + 1) + ' · ' + bosses[i].stage + (open ? '' : ' · locked')
      );
    });
    const scene = String(boss.scenery || idx + 1).padStart(2, '0');
    picture(g, 'assets/stages/' + scene + '-back.jpg', 424, 121, 136, 57);
    button(g, ui, 408, 138, 25, 28, '‹', () => ui.select((idx + bosses.length - 1) % bosses.length), {
      label: 'Previous stage',
      size: 10
    });
    button(g, ui, 553, 138, 25, 28, '›', () => ui.select((idx + 1) % bosses.length), {
      label: 'Next stage',
      size: 10
    });
    const words = boss.stage.toUpperCase().split(' ');
    const half = Math.ceil(words.length / 2);
    [words.slice(0, half).join(' '), words.slice(half).join(' ')].forEach((line, i) =>
      R.text(g, line, 492, 192 + i * 16, 10, ink, 'center', 158)
    );
    const open = ui.isOpen(idx);
    R.text(g, 'STAGE ' + (idx + 1) + ' / ' + bosses.length, 492, 236, 8, ink, 'center');
    const status = open ? (app.settings.freePlay ? 'FREE PLAY' : 'OPEN') : 'CLEAR STAGE ' + idx;
    R.text(g, status, 492, 259, 7, open ? '#154533' : '#701f26', 'center', 156);
    if (ui.storyWarn) R.text(g, ui.storyWarn, 321, 306, 6, cream, 'center', 570);
    button(g, ui, 12, 322, 158, 33, 'BACK TO CREW', ui.back, { size: 10 });
    button(g, ui, 183, 325, 200, 29, 'FREE PLAY: ' + (app.settings.freePlay ? 'ON' : 'OFF'), ui.toggle, {
      size: 10
    });
    button(g, ui, 414, 323, 211, 31, open ? 'START STAGE' : 'LOCKED', open ? ui.start : null, {
      on: open,
      size: 14
    });
  }
  function radio(g, app, ui, head, rows, sel, pick, hover, back) {
    if (compact()) return radioPhone(g, app, ui, head, rows, pick, back);
    plate(g, 'radio');
    R.text(g, head, 326, 119, 23, cream, 'center', 294);
    const mode =
      app.role === 'local' ? 'LOCAL PLAY' : app.role === 'banked' ? 'HUB CO-OP · LIVE' : 'ONLINE PRACTICE · LIVE';
    R.text(g, mode, 326, 142, 7, '#eac995', 'center', 273);
    const settings = !!app.radio;
    const entries = rows
      .map((row, i) => ({ row, i }))
      .filter(
        ({ row }) => row !== 'BACK' && (settings || (!row.startsWith('FULL SCREEN') && row !== 'RETURN TO BAR'))
      );
    const rh = Math.min(30, Math.floor(130 / entries.length));
    entries.forEach(({ row, i }, j) => {
      const text =
        row === 'CONTROLLER SETTINGS'
          ? 'DEVICE BINDINGS'
          : row === 'MAIN MENU'
            ? app.screen === 'game'
              ? 'LEAVE RUN'
              : 'MAIN MENU'
            : row === 'RESUME'
              ? 'RESUME RUN'
              : row;
      const y = 153 + j * rh;
      button(g, ui, 168, y, 311, rh - 1, text, () => pick(i), {
        on: sel === i,
        hover: () => hover(i),
        label: row,
        fill: ink,
        size: rh < 12 ? 6 : rh < 24 ? 7 : 9
      });
      // A percentage row (volume, dead zone) also steps down / up from arrows at its ends.
      if (ui.nudge && /\d+%$/.test(row))
        [[-1, 172, '‹'], [1, 451, '›']].forEach(([dir, x, mark]) => {
          R.text(g, mark, x + 12, y + rh / 2 - 1, 9, sel === i ? ink : cream, 'center');
          const act = () => (hover(i), ui.nudge(i, dir, false));
          ui.hit(x, y, 24, rh - 1, act, null, (dir < 0 ? 'Lower ' : 'Raise ') + row.replace(/: .*/, '').toLowerCase());
        });
    });
    const backIndex = rows.indexOf('BACK');
    button(g, ui, 89, 299, 88, 25, 'BACK', back, {
      on: sel === backIndex,
      hover: backIndex >= 0 ? () => hover(backIndex) : undefined
    });
    if (!settings) {
      const wide = rows.findIndex((s) => s.startsWith('FULL SCREEN')),
        bar = rows.indexOf('RETURN TO BAR');
      if (wide >= 0)
        button(g, ui, 182, 299, 134, 25, 'FULL SCREEN', () => pick(wide), {
          on: sel === wide,
          hover: () => hover(wide),
          label: rows[wide]
        });
      if (bar >= 0)
        button(g, ui, 320, 299, 125, 25, 'RETURN TO BAR', () => pick(bar), {
          on: sel === bar,
          hover: () => hover(bar)
        });
    }
    const stage =
      app.screen === 'game' ? root.MANIFEST.bosses[app.sim?.stageIdx ?? app.snap?.si ?? app.stageSel]?.stage : '';
    if (stage && settings) R.text(g, stage.toUpperCase(), 478, 311, 6.5, cream, 'center', 135);
  }
  // ---------- phones ----------
  // The same screens with text of 10 px and up and targets of 46 px and up, for a picture a finger
  // drives on a phone or tablet (Phone.compact()): 46 is still 40 CSS pixels on a
  // screen of 568x320. In narrow portrait index.html
  // shows the named actions as a button grid under the canvas: tap() then only names them, and the
  // canvas keeps the picture and the larger text.
  const compact = () => !!root.Phone && root.Phone.compact();
  const narrow = root.matchMedia ? root.matchMedia('(orientation: portrait) and (max-width: 720px)') : { matches: false };
  const stacked = () => narrow.matches && !!root.Phone && root.Phone.touch();
  function width(g, s, size) {
    g.font = size + 'px ' + R.FONT;
    return g.measureText(s).width;
  }
  // s in at most `max` lines of w pixels. A word longer than a line breaks; what is left over ends in …
  function wrap(g, s, size, w, max) {
    const out = [];
    let line = '';
    for (let word of String(s).split(' ')) {
      const next = line ? line + ' ' + word : word;
      if (width(g, next, size) <= w) {
        line = next;
        continue;
      }
      if (line) out.push(line);
      while (width(g, word, size) > w) {
        const letters = Array.from(word);
        while (letters.length > 1 && width(g, letters.join(''), size) > w) letters.pop();
        out.push(letters.join(''));
        word = Array.from(word).slice(letters.length).join('');
      }
      line = word;
    }
    if (line) out.push(line);
    if (out.length <= max) return out;
    const kept = out.slice(0, max),
      last = Array.from(kept[max - 1]);
    while (last.length && width(g, last.join('') + '…', size) > w) last.pop();
    kept[max - 1] = last.join('') + '…';
    return kept;
  }
  // Text centred on x, y in up to `max` lines. It gets smaller (never under 8) rather than lose or
  // break a word.
  function words(g, s, x, y, size, color, w, max = 1, align = 'center', flat = false) {
    if (!s) return 0;
    let lines = wrap(g, s, size, w, max);
    const long = String(s).split(' ').sort((a, b) => b.length - a.length)[0];
    while (size > 8 && ((lines[lines.length - 1] || '').endsWith('…') || width(g, long, size) > w)) lines = wrap(g, s, --size, w, max);
    const step = Math.round(size * 1.3);
    lines.forEach((line, i) => {
      const ty = y + (i - (lines.length - 1) / 2) * step;
      if (!flat) return R.text(g, line, x, ty, size, color, align);
      // Dark on light: without R.text's dark shadow, which blurs it.
      g.save();
      g.font = size + 'px ' + R.FONT;
      g.textAlign = align;
      g.textBaseline = 'middle';
      g.fillStyle = color;
      g.fillText(line, x, Math.round(ty));
      g.restore();
    });
    return lines.length;
  }
  // One button. opts: main (the action that moves on), label (its name when the text is shorter),
  // size, lines, off (drawn, not tappable).
  function tap(g, ui, x, y, w, h, text, act, opts = {}) {
    const label = opts.label || text,
      go = opts.off ? null : act;
    if (stacked()) {
      if (go) ui.hit(0, 0, 0, 0, go, null, label);
      return;
    }
    box(g, x, y, w, h, !go ? '#3d4653' : opts.main ? '#ffd24a' : '#463222', opts.main && go ? '#fff2b1' : '#ca9950');
    const color = !go ? '#a4abb8' : opts.main ? ink : cream;
    words(g, text, x + w / 2, y + h / 2, opts.size || 10, color, w - 12, opts.lines || 1, 'center', !!(opts.main && go));
    if (go) ui.hit(x, y, w, h, go, null, label);
  }
  // A painting without the logo, whose corner holds a button here.
  const scene = (g, name) => {
    g.fillStyle = ink;
    g.fillRect(0, 0, 640, 360);
    if (!picture(g, art[name], 0, 0, 640, 360)) picture(g, art.pier, 0, 0, 640, 360);
  };
  const shade = (g, x, y, w, h, a) => {
    g.fillStyle = 'rgba(10,24,48,' + a + ')';
    g.fillRect(x, y, w, h);
  };
  // Where the MENU button goes on the crew board, the stage select and the end of a run.
  const MENU_BOX = [562, 4, 70, 46];
  const menuButton = (g, ui, open) => tap(g, ui, ...MENU_BOX, 'MENU', open, { label: 'Open crew radio' });
  // A message strip: up to three lines, inside `w` pixels.
  function message(g, s, y, w = 640) {
    const size = stacked() ? 16 : 10,
      span = stacked() ? 640 : w,
      lines = wrap(g, s, size, span - 16, 3),
      h = 10 + Math.round(lines.length * size * 1.3),
      top = Math.min(y, 354 - h);
    shade(g, 320 - span / 2, top, span, h, 0.93);
    words(g, s, 320, top + h / 2 + 1, size, '#fff', span - 16, 3);
  }

  function titlePhone(g, ui, app, items, select) {
    g.fillStyle = ink;
    g.fillRect(0, 0, 640, 360);
    picture(g, art.pier, 0, 0, 640, 360);
    picture(g, art.logo, 8, 5, 244, 66);
    if (ui.storyLine) {
      shade(g, 8, 74, 244, 18, 0.85);
      words(g, ui.storyLine, 130, 84, 10, cream, 236);
    }
    const at = (key) => items.findIndex((s) => s.startsWith(key));
    const pick = (key) => (at(key) < 0 ? null : () => ((app.menu = at(key)), select(at(key), 'k1')));
    const sign = (x, w, a, b, color) => {
      words(g, a, x + w / 2, b ? 256 : 262, stacked() ? 14 : 11, color, w - 4);
      if (b) words(g, b, x + w / 2, 269, 10, color, w - 4);
    };
    sign(77, 142, 'LOCAL PLAY', '', ink);
    sign(243, 150, 'ONLINE', 'PRACTICE', '#b0ffed');
    sign(420, 156, 'HUB CO-OP', '', '#fff0aa');
    // The painted gate is part of its first button. In portrait only the picture has it.
    const gate = (x, w, key) => {
      if (pick(key)) ui.hit(x, 196, w, 84, pick(key), null, stacked() ? '' : key + ' gate');
    };
    gate(77, 142, 'LOCAL PLAY');
    gate(243, 150, 'HOST ONLINE');
    gate(420, 156, 'HUB QUICK');
    tap(g, ui, 77, 286, 142, 48, 'PLAY', pick('LOCAL PLAY'), { label: 'LOCAL PLAY', main: true, size: 14 });
    tap(g, ui, 243, 286, 73, 48, 'HOST', pick('HOST ONLINE'), { label: 'HOST ONLINE', size: 12 });
    // Two buttons join something, so each says what.
    tap(g, ui, 320, 286, 73, 48, 'JOIN ONLINE', pick('JOIN ONLINE'), { lines: 2 });
    tap(g, ui, 404, 286, 64, 48, 'QUICK', pick('HUB QUICK'), { label: 'HUB QUICK' });
    tap(g, ui, 472, 286, 64, 48, 'ROOM', pick('HUB ROOM'), { label: 'HUB ROOM' });
    tap(g, ui, 540, 286, 64, 48, 'JOIN HUB', pick('JOIN HUB'), { lines: 2 });
    // CONTROLLER SETTINGS is a row of SETTINGS here.
    const tools = ['SETTINGS', 'ITEMS', 'SIGN IN', 'CREATE ACCOUNT', 'FULL SCREEN', 'RETURN TO BAR'].filter((key) => at(key) >= 0),
      w = Math.floor(376 / tools.length);
    let x = 262;
    for (const key of tools) {
      // Of five in the row, SETTINGS is one word too long for its share, and ITEMS has room to spare.
      const own = w + (tools.length < 5 ? 0 : { SETTINGS: 8, ITEMS: -8 }[key] || 0);
      tap(g, ui, x, 6, own - 4, 46, key, pick(key), { label: items[at(key)], lines: 2 });
      x += own;
    }
  }

  function crewPhone(g, app, ui) {
    scene(g, 'crew');
    const tall = stacked(),
      role = app.role,
      code = app.code || '';
    shade(g, 0, 0, 640, 53, 0.72);
    if (code) {
      words(g, 'ROOM', tall ? 320 : 264, tall ? 8 : 13, tall ? 12 : 10, '#eac995', 200);
      words(g, code, tall ? 320 : 264, 33, tall ? 30 : 22, '#fff', tall ? 600 : 330);
    } else {
      const mode = role === 'banked' ? 'HUB CO-OP' : role === 'local' ? 'LOCAL PARTY' : 'ONLINE PRACTICE';
      words(g, 'CREW BOARD', 320, tall ? 16 : 17, 18, cream, 440);
      words(g, mode, 320, tall ? 40 : 38, tall ? 16 : 10, '#eac995', 440);
    }
    const waiting = role === 'guest' && app.hostChoosing != null;
    const claim = ui.nextDevice() === 'k1', // the seat a finger plays; a second keyboard side is no use here
      offered = role === 'banked' && app.authority?.view().offerPractice;
    const next =
      role === 'guest' ? 'WAITING FOR HOST' : offered ? 'LOCAL PRACTICE' : role === 'banked' ? 'READY' : 'CHOOSE STAGE';
    const go = role === 'guest' ? null : offered ? ui.practice : ui.confirmLobby;
    if (claim && !waiting) tap(g, ui, 8, 304, 190, 52, 'TAKE A SEAT', () => ui.claim('k1'), { label: 'Claim seat', main: true, size: 14 });
    tap(g, ui, 420, 304, 212, 52, next, go, { main: !claim, size: go ? 14 : 10 });
    if (code) tap(g, ui, 438, 4, 120, 46, 'SHARE CODE', ui.shareCode, {});
    tap(g, ui, 8, 4, 84, 46, 'BACK', ui.leave, { size: 12 });

    app.slots.forEach((seat, i) => {
      const x = 7 + i * 158,
        w = 152,
        y = 54,
        h = tall ? 200 : 184,
        cpu = ui.cpuSeat(seat),
        own = ui.canEditSeat(seat) && !cpu,
        editable = ui.canEditSeat(seat) && !waiting;
      const who = cpu ? 'CPU' : own ? 'YOU' : role === 'guest' && seat.ctrl === 'local' ? 'HOST' : 'ONLINE';
      box(g, x, y, w, h, '#f3dfb4', '#8a6a4c');
      g.fillStyle = root.Sim.SLOT_COLORS[i];
      g.fillRect(x + 4, y + 3, w - 8, 25);
      words(g, 'P' + (i + 1), x + 10, y + 16, 14, ink, 40, 1, 'left', true);
      words(g, who, x + w - 9, y + 16, tall ? 14 : 10, ink, 96, 1, 'right', true);
      const fighter = root.MANIFEST.fighters[seat.fid],
        job = root.Sim.classOf(seat),
        weapon = root.Sim.WEAPONS[root.Sim.weaponFor(job.id, seat.weapon)];
      if (fighter && seat.ctrl !== 'none') {
        const size = tall ? 14 : 10;
        R.drawPortrait(g, seat.fid, x + (tall ? w / 2 : 35), y + (tall ? 68 : 60), tall ? 72 : 56);
        words(g, fighter.name, x + w / 2, y + (tall ? 124 : 106), size, ink, w - 14, 2, 'center', true);
        if (tall) {
          words(g, job.name.toUpperCase(), x + w / 2, y + 154, size, '#6b3a14', w - 14, 1, 'center', true);
          words(g, weapon.name.toUpperCase(), x + w / 2, y + 180, 12, '#6b3a14', w - 14, 2, 'center', true);
        } else {
          words(g, job.name.toUpperCase(), x + 105, y + 46, 10, '#6b3a14', 82, 1, 'center', true);
          words(g, weapon.name.toUpperCase(), x + 105, y + 70, 10, '#6b3a14', 82, 2, 'center', true);
        }
      }
      if (tall && editable) ui.hit(x, y, w, h, () => ui.openRoster(i)); // the drawn card itself
      const by = y + h - 53;
      if (editable) tap(g, ui, x + 5, by, own ? 64 : w - 10, 46, 'EDIT', () => ui.openRoster(i), { label: 'Edit loadout P' + (i + 1), size: 12 });
      if (own && editable) tap(g, ui, x + 73, by, 74, 46, 'LEAVE', () => ui.release(i), { label: 'Release P' + (i + 1) });
    });

    const stage = waiting ? root.MANIFEST.bosses[app.hostChoosing]?.stage || '' : '';
    const hint = waiting
      ? 'THE HOST IS CHOOSING · ' + stage.toUpperCase()
      : claim
        ? tall
          ? 'TAP CLAIM SEAT TO PLAY'
          : 'TAP TAKE A SEAT TO PLAY'
        : app.slots.some((s) => ui.canEditSeat(s) && !ui.cpuSeat(s))
          ? role === 'guest'
            ? 'YOU ARE IN. THE HOST STARTS THE RUN'
            : 'TAP EDIT TO CHANGE A SPROTO'
          : 'ALL SEATS ARE TAKEN';
    shade(g, 0, tall ? 262 : 242, 640, tall ? 90 : 54, 0.72);
    words(g, hint, 320, tall ? 286 : 256, tall ? 16 : 10, cream, 624, tall ? 2 : 1);
    words(g, role === 'banked' ? ui.bankedPayLine() : ui.practiceTag, 320, tall ? 330 : 280, tall ? 16 : 10, '#eac995', 624);
  }

  // Thirteen stops with room for a finger on each.
  const wideStops = [
    [82, 252],
    [82, 204],
    [88, 156],
    [135, 134],
    [182, 134],
    [229, 146],
    [186, 194],
    [138, 220],
    [186, 252],
    [234, 240],
    [283, 194],
    [316, 147],
    [366, 164]
  ];
  function stagesPhone(g, app, ui) {
    plate(g, 'chart');
    const bosses = root.MANIFEST.bosses,
      idx = app.stageSel,
      open = ui.isOpen(idx),
      tall = stacked(),
      step = (d) => () => ui.select((idx + d + bosses.length) % bosses.length);
    words(g, 'STAGE SELECT', 318, 87, 19, ink, 284, 1, 'center', true);
    tap(g, ui, 414, 308, 218, 48, open ? 'START STAGE' : 'LOCKED', ui.start, { main: true, size: 14, off: !open });
    g.save();
    g.setLineDash([4, 3]);
    for (const [color, wide] of [
      ['#112132', 5],
      ['#ffd778', 2]
    ]) {
      g.strokeStyle = color;
      g.lineWidth = wide;
      g.beginPath();
      wideStops.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
      g.stroke();
    }
    g.restore();
    const view = String(bosses[idx].scenery || idx + 1).padStart(2, '0');
    picture(g, 'assets/stages/' + view + '-back.jpg', 452, 122, 88, 57);
    tap(g, ui, 403, 118, 46, 66, '‹', step(-1), { label: 'Previous stage', size: 18 });
    tap(g, ui, 543, 118, 46, 66, '›', step(1), { label: 'Next stage', size: 18 });
    wideStops.forEach(([x, y], i) => {
      const chosen = i === idx,
        free = ui.isOpen(i);
      g.beginPath();
      g.arc(x, y, chosen ? 19 : 16, 0, 2 * Math.PI);
      g.fillStyle = chosen ? brass : free ? cream : '#8898a4';
      g.fill();
      g.strokeStyle = ink;
      g.lineWidth = 2;
      g.stroke();
      words(g, '' + (i + 1), x + 1, y + 1, chosen ? 14 : 11, ink, 34, 1, 'center', true);
      ui.hit(x - 23, y - 23, 46, 46, () => ui.select(i), null, 'Stage ' + (i + 1) + ' · ' + bosses[i].stage + (free ? '' : ' · locked'));
    });
    words(g, bosses[idx].stage.toUpperCase(), 496, 207, tall ? 16 : 13, ink, 172, 2, 'center', true);
    words(g, 'STAGE ' + (idx + 1) + ' / ' + bosses.length, 496, 238, tall ? 12 : 10, ink, 172, 1, 'center', true);
    const status = open ? (app.settings.freePlay ? 'FREE PLAY' : 'OPEN') : 'CLEAR STAGE ' + idx;
    words(g, status, 496, 260, tall ? 12 : 10, open ? '#154533' : '#701f26', 172, 1, 'center', true);
    if (ui.storyWarn) {
      shade(g, 0, tall ? 286 : 278, 640, tall ? 70 : 28, 0.8);
      words(g, ui.storyWarn, 320, tall ? 321 : 292, tall ? 16 : 10, cream, 620, tall ? 3 : 2);
    }
    tap(g, ui, 8, 308, 110, 48, 'BACK', ui.back, { label: 'BACK TO CREW', size: 12 });
    tap(g, ui, 122, 308, 220, 48, 'FREE PLAY: ' + (app.settings.freePlay ? 'ON' : 'OFF'), ui.toggle, { size: 12 });
  }

  // Rows in two columns; a third set of six gets its own page (portrait lists them all in the grid).
  const ROWS = 6;
  function radioPhone(g, app, ui, head, rows, pick, back) {
    scene(g, 'radio');
    const settings = !!app.radio,
      tall = stacked(),
      first = settings ? 'BACK' : rows[0]; // BACK, or RESUME in a run
    const mode =
      app.role === 'local' ? 'LOCAL PLAY' : app.role === 'banked' ? 'HUB CO-OP · LIVE' : 'ONLINE PRACTICE · LIVE';
    const entries = rows
      .map((row, i) => ({ row, i }))
      .filter(({ row }) => row !== first && row !== 'BACK' && (settings || row !== 'CONTROLLER SETTINGS'));
    const pages = tall ? 1 : Math.ceil(entries.length / (ROWS * 2)),
      page = Math.min(app.radio?.page || 0, pages - 1),
      shown = tall ? entries : entries.slice(page * ROWS * 2, (page + 1) * ROWS * 2);
    shade(g, 0, 0, 640, 360, 0.55);
    words(g, head, 320, tall ? 150 : settings ? 20 : 16, tall ? 34 : 18, cream, tall ? 600 : 300);
    words(g, mode, 320, tall ? 200 : settings ? 42 : 36, tall ? 16 : 10, '#eac995', 300);
    const bh = settings || shown.length > ROWS + 2 ? 46 : 56,
      top = settings ? 56 : 48,
      wide = 310,
      per = Math.max(settings ? ROWS : 0, Math.ceil(shown.length / 2));
    const resume = first === 'RESUME';
    // The way back comes first: in portrait the list may be longer than the screen.
    if (settings) tap(g, ui, 7, 4, 150, 46, 'BACK', back, { size: 12 });
    if (!settings) tap(g, ui, 165, 306, 310, 50, resume ? 'RESUME RUN' : 'BACK', back, { label: first, main: true, size: 14 });
    shown.forEach(({ row, i }, j) => {
      const x = 7 + Math.floor(j / per) * 316,
        y = top + (j % per) * (bh + 4),
        value = /\d+%$/.test(row) && ui.nudge,
        name = row.replace(/: .*/, '').toLowerCase(),
        nudge = (dir) => () => ui.nudge(i, dir, false);
      const text =
        row === 'CONTROLLER SETTINGS'
          ? 'DEVICE BINDINGS'
          : row === 'MAIN MENU' && app.screen === 'game'
            ? 'LEAVE RUN'
            : row.replace(' VOLUME: ', ' ').replace(/GAMEPAD (\d) DEAD ZONE: /, 'PAD $1 DEAD ZONE ');
      if (value) tap(g, ui, x, y, 48, bh, '-', nudge(-1), { label: 'Lower ' + name, size: 16 });
      tap(g, ui, value ? x + 51 : x, y, value ? wide - 102 : wide, bh, text, () => pick(i), { label: row, size: settings ? 10 : 12 });
      if (value) tap(g, ui, x + wide - 48, y, 48, bh, '+', nudge(1), { label: 'Raise ' + name, size: 16 });
    });
    if (pages > 1)
      tap(g, ui, 483, 4, 150, 46, 'MORE ' + (page + 1) + '/' + pages, () => (app.radio.page = (page + 1) % pages), {
        label: 'More settings',
        size: 12
      });
  }

  // Key and button bindings, for a phone with a keyboard or pad attached.
  // v: tabs [{ name, live, on, pick }], rows [{ name, keys, act, nudge, capping }], note, info, back
  function bindings(g, ui, v) {
    scene(g, 'radio');
    shade(g, 0, 0, 640, 360, 0.85);
    const tall = stacked();
    if (tall) words(g, 'DEVICE BINDINGS', 320, 60, 24, cream, 620);
    if (tall) words(g, v.tabs.find((t) => t.on).name, 320, 100, 20, brass, 620);
    const back = v.rows[v.rows.length - 1];
    if (tall) tap(g, ui, 0, 0, 0, 0, '', back.act, { label: back.label });
    v.tabs.forEach((t, i) => tap(g, ui, 6 + i * 105, 2, 101, 46, t.name, t.pick, { label: t.name + ' bindings', main: t.on, lines: 2 }));
    v.rows.forEach((r, i) => {
      if (tall && r === back) return;
      const x = 6 + Math.floor(i / 6) * 316,
        y = 51 + (i % 6) * 48,
        w = r.nudge ? 208 : 310;
      if (r.nudge) tap(g, ui, x, y, 48, 46, '-', () => r.nudge(-1), { label: 'Lower dead zone', size: 16 });
      tap(g, ui, r.nudge ? x + 51 : x, y, w, 46, r.name + (r.keys ? ': ' + r.keys : ''), r.act, { label: tall && r.keys ? r.label + ': ' + r.keys : r.label, lines: 2, main: r.capping });
      if (r.nudge) tap(g, ui, x + 262, y, 48, 46, '+', () => r.nudge(1), { label: 'Raise dead zone', size: 16 });
    });
    words(g, v.note || v.info, 320, tall ? 180 : 349, tall ? 18 : 10, v.note ? '#7aff8a' : cream, 632, tall ? 6 : 1);
  }

  // A question over the screen it is about.
  function ask(g, ui, title, yes, no) {
    shade(g, 0, 0, 640, 360, 0.6);
    box(g, 60, 96, 520, 168, ink, brass);
    words(g, title, 320, stacked() ? 180 : 138, stacked() ? 24 : 16, brass, 480, 3);
    tap(g, ui, 90, 184, 220, 60, 'NO', no, { size: 16 });
    tap(g, ui, 330, 184, 220, 60, 'YES', yes, { main: true, size: 16 });
  }

  // One page of story text. v: head, sub, name, color, text, foot, choices [[text, act]],
  // next, skip, back: [text, act, label]
  function page(g, ui, v) {
    const tall = stacked();
    g.fillStyle = '#0a0816';
    g.fillRect(0, 0, 640, 360);
    g.fillStyle = '#ffd23d';
    g.fillRect(0, 0, 640, 3);
    if (v.head) words(g, v.head, 320, 32, tall ? 20 : 16, '#ffd23d', 620);
    if (v.sub) words(g, v.sub, 320, 58, tall ? 16 : 10, '#fff', 620);
    if (v.name) words(g, v.name.toUpperCase(), 320, 96, tall ? 20 : 14, v.color || '#fff', 620);
    const size = tall ? 20 : 14;
    words(g, v.text, 320, v.choices ? 150 : 176, size, '#fff', 590, 6);
    if (v.foot) words(g, v.foot, 320, 274, tall ? 16 : 10, '#c8c6e0', 200);
    (v.choices || []).forEach(([text, act], i) => tap(g, ui, 100 + i * 224, 206, 216, 60, text, act, { main: true, size: 14 }));
    if (v.next) tap(g, ui, 424, 298, 208, 56, v.next[0], v.next[1], { main: true, size: 16, label: v.next[2] });
    if (v.skip) tap(g, ui, v.next ? 216 : 424, 298, v.next ? 204 : 208, 56, v.skip[0], v.skip[1], { size: 12, label: v.skip[2] });
    if (v.back) tap(g, ui, 8, 298, 204, 56, v.back[0], v.back[1], { size: 12, label: v.back[2] });
  }

  // The end of a run. info: why, local, best, newBest, god, wait (a line instead of a button),
  // lobby / practice (what the button does)
  function summary(g, ui, sum, info) {
    const tall = stacked(),
      small = tall ? 16 : 10,
      tone = sum.victory ? '#7aff8a' : '#ff5a5a';
    g.fillStyle = 'rgba(10,8,22,.93)';
    g.fillRect(0, 0, 640, 360);
    g.fillStyle = tone;
    g.fillRect(0, 0, 640, 3);
    words(g, sum.victory ? 'VICTORY!' : 'GAME OVER', tall ? 320 : 280, 27, 24, tone, 540);
    words(g, info.why, 320, 66, small, '#e8e6f8', 620, 2);
    const clock = root.Progress.clock(sum.ticks);
    words(g, 'STAGE ' + sum.stage + '/' + root.MANIFEST.bosses.length + '  TIME ' + clock + '  TEAM ' + sum.score, 320, 98, tall ? 16 : 12, '#ffd23d', 630);
    const cols = (tall ? [[626, 'SCORE', 'score']] : [[408, 'SCORE', 'score'], [460, 'KOS', 'kills'], [544, 'REVIVES', 'revives'], [632, 'PARRIES', 'parries']]);
    for (const [x, name] of cols) words(g, name, x, 122, small, '#c8c6e0', 90, 1, 'right');
    sum.rows.forEach((r, i) => {
      const y = 144 + i * 26,
        here = (info.local || []).includes(r.slot);
      if (here) {
        g.fillStyle = 'rgba(255,255,255,.12)';
        g.fillRect(4, y - 12, 632, 24);
      }
      words(g, 'P' + (r.slot + 1), 10, y, small, root.Sim.SLOT_COLORS[r.slot], 40, 1, 'left');
      words(g, r.name, tall ? 52 : 42, y, small, '#fff', tall ? 380 : 230, 1, 'left');
      words(g, r.cpu ? 'CPU' : here ? 'YOU' : '', tall ? 510 : 312, y, small, r.cpu ? '#c8c6e0' : '#7aff8a', 60, 1, 'right');
      for (const [x, , key] of cols) words(g, String(r[key] ?? '-'), x, y, small, '#e8e6f8', 100, 1, 'right');
    });
    const b = info.best;
    const line = info.god
      ? 'GOD MODE RUNS ARE NOT RECORDED'
      : info.newBest
        ? 'NEW BEST RUN!'
        : b
          ? 'BEST: ' + (b.victory ? 'VICTORY' : 'STAGE ' + b.stage) + ' · ' + b.score + ' · ' + root.Progress.clock(b.ticks)
          : '';
    words(g, line, 320, 262, small, info.newBest && !info.god ? '#7aff8a' : '#c8c6e0', 620);
    if (info.wait) words(g, info.wait, 320, 324, tall ? 20 : 14, '#fff', 620);
    if (info.lobby) tap(g, ui, 150, 294, 340, 58, 'BACK TO THE LOBBY', info.lobby, { main: true, size: 16 });
    if (info.practice) tap(g, ui, 150, 294, 340, 58, 'NEW PRACTICE RUN', info.practice, { main: true, size: 16 });
  }
  root.PierMenus = {
    title,
    crew,
    stages,
    radio,
    plate,
    button,
    // The rest is for touch: main.js and party-picker.js draw with the same parts.
    phone: { compact, stacked, tap, words, shade, menuButton, message, bindings, ask, page, summary }
  };
})(window);
