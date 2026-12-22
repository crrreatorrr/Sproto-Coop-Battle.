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
      ['RETURN TO BAR', 505, 123]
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
    const claim = ui.nextDevice();
    let hint = ui.padUI() ? 'A TO CLAIM A CPU SEAT' : 'PRESS ATTACK TO CLAIM A CPU SEAT';
    if (waiting) hint = 'HOST CHOOSING · ' + (root.MANIFEST.bosses[app.hostChoosing]?.stage || '');
    else if (claim) {
      hint = 'JOIN CREW + ' + root.Input.DEVICE_NAMES[claim].toUpperCase();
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
  root.PierMenus = { title, crew, stages, radio, plate };
})(window);
