// Host + guest practice-relay smoke, the four-seat CPU party lobby, and ignored ?demo links.
// Starts the practice server when nothing is already healthy on :8080.
// Usage: node tests/browser-online.cjs [outDir]
'use strict';

const { spawn } = require('child_process');
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');

const out = path.resolve(process.argv[2] || path.join(__dirname, 'artifacts'));
const root = path.join(__dirname, '..');

function delay(ms) { return new Promise(resolve => setTimeout(resolve, ms)); }

async function probe(url, timeoutMs) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    try {
      const res = await fetch(url, { signal: AbortSignal.timeout(500) });
      if (res.ok && (await res.text()) === 'ok') return true;
    } catch (err) { /* not up yet */ }
    await delay(100);
  }
  return false;
}

function startServer() {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [path.join(root, 'server', 'server.js')], {
      cwd: root,
      env: { ...process.env, PORT: '0' },
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    let buf = '';
    let settled = false;
    const timer = setTimeout(() => {
      if (settled) return;
      settled = true;
      child.kill('SIGKILL');
      reject(new Error('server start timeout\n' + buf));
    }, 10000);
    const onData = chunk => {
      buf += chunk.toString();
      const match = buf.match(/http:\/\/localhost:(\d+)/);
      if (match && !settled) {
        settled = true;
        clearTimeout(timer);
        resolve({ child, port: Number(match[1]) });
      }
    };
    child.stdout.on('data', onData);
    child.stderr.on('data', onData);
    child.on('exit', code => {
      if (!settled) {
        settled = true;
        clearTimeout(timer);
        reject(new Error('server exited ' + code + '\n' + buf));
      }
    });
  });
}

async function stopServer(child) {
  if (!child || child.killed || child.exitCode != null) return;
  child.kill('SIGTERM');
  await Promise.race([
    new Promise(resolve => child.once('exit', resolve)),
    delay(2000).then(() => { child.kill('SIGKILL'); }),
  ]);
}

async function acquire() {
  if (process.env.URL) {
    const health = new URL('/healthz', process.env.URL).toString();
    if (!await probe(health, 8000)) throw new Error('URL is set but /healthz did not become ok: ' + health);
    return { url: process.env.URL.endsWith('/') ? process.env.URL : process.env.URL + '/', child: null };
  }
  if (await probe('http://127.0.0.1:8080/healthz', 400)) {
    return { url: 'http://127.0.0.1:8080/', child: null };
  }
  const started = await startServer();
  const url = 'http://127.0.0.1:' + started.port + '/';
  if (!await probe(url + 'healthz', 8000)) {
    await stopServer(started.child);
    throw new Error('spawned server did not pass /healthz');
  }
  return { url, child: started.child };
}

async function main() {
  fs.mkdirSync(out, { recursive: true });
  const acquired = await acquire();
  const errs = [];
  let browser;
  const summary = { url: acquired.url, ownedServer: !!acquired.child, screenshots: [], practice: true, economy: 'none' };
  try {
    browser = await chromium.launch({ headless: true, args: ['--no-sandbox', '--disable-dev-shm-usage'] });
    const mk = async target => {
      const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
      page.setDefaultTimeout(20000);
      page.on('pageerror', err => errs.push(err.message));
      await page.goto(target, { waitUntil: 'domcontentloaded', timeout: 30000 });
      return page;
    };

    const title = await mk(acquired.url);
    await title.waitForFunction(() => window.SprotoApp && window.SprotoApp.screen === 'title', null, { timeout: 45000 });
    await title.screenshot({ path: path.join(out, 'title.png') });
    summary.screenshots.push('title.png');

    const local = await mk(acquired.url);
    await local.waitForFunction(() => window.SprotoApp.screen === 'title', null, { timeout: 45000 });
    await local.keyboard.press('KeyF');
    await local.waitForFunction(() => window.SprotoApp.screen === 'lobby', null, { timeout: 10000 });
    const localSlots = await local.evaluate(() => window.SprotoApp.slots.map(slot => slot.ctrl));
    summary.localSlots = localSlots;
    if (localSlots.length !== 4 || localSlots.filter(ctrl => ctrl === 'local').length !== 1 || localSlots.filter(ctrl => ctrl === 'cpu').length !== 3) {
      throw new Error('local lobby is not one human plus three CPU teammates: ' + localSlots.join(','));
    }
    await local.screenshot({ path: path.join(out, 'local-lobby-four-slots.png') });
    summary.screenshots.push('local-lobby-four-slots.png');
    await local.waitForFunction(() => window.PartyPicker);
    await local.keyboard.press('KeyH');
    await local.waitForFunction(() => window.SprotoApp.roster?.slot === 0);
    await local.keyboard.press('KeyH');
    await local.waitForFunction(() => window.SprotoApp.roster?.slot === 1);
    // The lobby's list and the server match client's follow the same rule. Local play does not load that client.
    if (await local.evaluate(() => typeof window.NetHub) !== 'undefined') throw Error('local play loaded the server match client');
    await local.addScriptTag({ url: '/js/net-hub.js' });
    const roster = await local.evaluate(() => NetHub.playableFids());
    const labels = await local.evaluate(() => MANIFEST.fighters.map(f => f.name));
    const expected = await local.evaluate(() => MANIFEST.fighters.flatMap((f, i) => ['aktree','solanadelray'].includes(f.id) ? [] : [i]));
    if (String(roster) !== String(expected)) throw Error('unexpected crew roster');
    const pages = Math.ceil(roster.length / 12);
    for (let page = 1; page < pages; page++) {
      await local.getByRole('button', { name: 'NEXT >', exact: true }).click();
      await local.getByRole('button', { name: labels[roster[page * 12]], exact: true }).waitFor();
    }
    await local.getByRole('button', { name: labels[roster.at(-1)], exact: true }).click();
    await local.waitForFunction(fid => SprotoApp.slots[1].fid === fid, roster.at(-1));
    // Return to the original CPU slot and exercise the controller grid across Ak Tree's reserved wire index.
    for (let page = pages - 1; page > 0; page--) await local.getByRole('button', { name: '< PREV', exact: true }).click();
    await local.getByRole('button', { name: labels[1], exact: true }).click();
    const picked = roster[9];
    for (const fid of [roster[5], picked]) {
      await local.keyboard.press('KeyS');
      await local.waitForFunction(index => window.SprotoApp.roster?.fid === index, fid);
    }
    await local.keyboard.press('KeyF');
    await local.keyboard.press('KeyR');
    await local.waitForFunction(fid => {
      const { slots } = window.SprotoApp;
      return slots[1].ctrl === 'cpu' && slots[1].fid === fid && slots[1].classId === 'healer' && slots[0].fid === 0;
    }, picked);
    await local.screenshot({ path: path.join(out, 'cpu-roster.png') });
    summary.screenshots.push('cpu-roster.png');
    await local.keyboard.press('Escape');
    await local.waitForFunction(() => !window.SprotoApp.roster);
    const equipped = page => page.evaluate(() => {
      const slot = window.SprotoApp.slots[0];
      return { classId: slot.classId, tier: Sim.WEAPONS[slot.weapon].tier };
    });
    await local.keyboard.press('KeyS');
    if ((await equipped(local)).tier !== 1) throw new Error('a fresh local lobby can equip a locked tier');
    await local.keyboard.press('Enter');
    await local.waitForFunction(() => window.SprotoApp.screen === 'stages');
    await local.keyboard.press('KeyF');
    await local.waitForFunction(() => window.SprotoApp.screen === 'game' && window.SprotoApp.sim);
    const cpuLoaded = await local.evaluate(fid => {
      const p = window.SprotoApp.sim.players[1];
      return p.ctrl === 'cpu' && p.fid === fid && p.classId === 'healer';
    }, picked);
    if (!cpuLoaded) throw new Error('the configured CPU did not enter the battle with its loadout');
    summary.cpuLoadoutInBattle = true;
    await local.evaluate(() => { window.SprotoApp.sim.mode = 'clear'; });
    await local.waitForFunction(() => Progress.weaponTier(window.SprotoApp.progress.get()) === 2);
    await local.evaluate(() => { window.SprotoApp.sim.mode = 'gameover'; });
    await local.keyboard.press('Enter');
    await local.waitForFunction(() => window.SprotoApp.screen === 'lobby');
    for (const [i, id] of ['fighter', 'mage', 'healer', 'ranged'].entries()) {
      if (i) await local.keyboard.press('KeyR');
      await local.waitForFunction(role => window.SprotoApp.slots[0].classId === role, id);
      await local.keyboard.press('KeyS');
      await local.waitForFunction(() => Sim.WEAPONS[window.SprotoApp.slots[0].weapon].tier === 2);
    }
    summary.universalWeaponUnlock = true;

    // The removed attract-mode link must not start a run or eagerly fetch its AI script.
    const demo = await mk(acquired.url + '?demo=1');
    await demo.waitForFunction(() => window.SprotoApp.screen === 'title', null, { timeout: 45000 });
    await demo.waitForTimeout(800);
    const demoState = await demo.evaluate(() => ({ screen: window.SprotoApp.screen, sim: !!window.SprotoApp.sim, aiLoaded: !!window.SproAI }));
    summary.demoState = demoState;
    if (demoState.screen !== 'title' || demoState.sim || demoState.aiLoaded) throw new Error('?demo=1 still starts or preloads a run: ' + JSON.stringify(demoState));

    const host = await mk(acquired.url);
    const guest = await mk(acquired.url);
    await host.waitForFunction(() => window.SprotoApp.screen === 'title', null, { timeout: 45000 });
    await guest.waitForFunction(() => window.SprotoApp.screen === 'title', null, { timeout: 45000 });
    await host.keyboard.press('ArrowDown');
    await host.waitForTimeout(150);
    await host.keyboard.press('KeyF');
    await host.waitForFunction(() => window.SprotoApp.code, null, { timeout: 10000 });
    const code = await host.evaluate(() => window.SprotoApp.code);
    summary.room = code;
    for (const key of ['ArrowDown', 'ArrowDown', 'KeyF']) {
      await guest.keyboard.press(key);
      await guest.waitForTimeout(150);
    }
    await guest.fill('#code', code);
    await guest.fill('#name', 'Tester');
    await guest.click('#joinForm button[type=submit]');
    await guest.waitForFunction(() => window.SprotoApp.myId > 0, null, { timeout: 10000 });
    await guest.waitForTimeout(300);
    await guest.keyboard.press('Comma');
    await host.waitForFunction(() => window.SprotoApp.slots.some(slot => slot.ctrl === 'remote'), null, { timeout: 10000 });
    // The host sees the claim before its lobby broadcast reaches the guest. Wait for
    // the guest's owned keyboard seat before sending class-selection input.
    await guest.waitForFunction(() => window.SprotoApp.slots.some(slot => slot.ctrl === 'remote' && slot.owner === window.SprotoApp.myId && slot.dev === 'k2'), null, { timeout: 10000 });
    const onlineSlots = await host.evaluate(() => window.SprotoApp.slots.map(slot => slot.ctrl));
    summary.onlineSlots = onlineSlots;
    if (onlineSlots.length !== 4) throw new Error('online room lost a seat');
    await guest.keyboard.press('Slash');
    await guest.waitForFunction(() => window.SprotoApp.roster?.slot === 1);
    for (let page = 1; page < pages; page++) {
      await guest.getByRole('button', { name: 'NEXT >', exact: true }).click();
      await guest.getByRole('button', { name: labels[roster[page * 12]], exact: true }).waitFor();
    }
    const lastTeam = roster.at(-1);
    await guest.getByRole('button', { name: labels[lastTeam], exact: true }).click();
    await host.waitForFunction(fid => SprotoApp.slots.some(slot => slot.ctrl === 'remote' && slot.fid === fid), lastTeam);
    await guest.getByRole('button', { name: 'DONE', exact: true }).click();
    await guest.waitForFunction(() => !window.SprotoApp.roster);
    const remoteClass = () => host.evaluate(() => window.SprotoApp.slots.find(slot => slot.ctrl === 'remote').classId);
    for (let i = 0; i < 4 && await remoteClass() !== 'healer'; i++) {
      const role = await remoteClass();
      await guest.keyboard.press('Quote');
      await host.waitForFunction(previous => window.SprotoApp.slots.some(slot => slot.ctrl === 'remote' && slot.classId !== previous), role);
    }
    if (await remoteClass() !== 'healer') throw new Error('the remote player could not choose Healer');
    await guest.waitForTimeout(400);
    await guest.screenshot({ path: path.join(out, 'online-lobby-guest.png') });
    summary.screenshots.push('online-lobby-guest.png');
    await host.keyboard.press('Enter');
    await host.waitForFunction(() => window.SprotoApp.screen === 'stages', null, { timeout: 5000 });
    await host.keyboard.press('KeyF');
    await guest.waitForFunction(() => window.SprotoApp.screen === 'game' && window.SprotoApp.snap, null, { timeout: 10000 });
    await guest.waitForFunction(fid => SprotoApp.snap.players[1].f === fid, lastTeam);
    await host.waitForFunction(fid => SprotoApp.sim.players[1].fid === fid, lastTeam);
    summary.remoteTeamInBattle = labels[lastTeam];
    await host.evaluate(() => {
      const sim = window.SprotoApp.sim;
      sim.players[0].hp = 30;
      sim.players[1].x = sim.players[0].x + 12;
      sim.players[1].y = sim.players[0].y;
      for (const p of sim.players) if (p.ctrl === 'cpu') p.abilityCd = 300;
    });
    await guest.keyboard.down('Quote');
    await guest.waitForFunction(() => {
      const snap = window.SprotoApp.snap;
      return snap.players[0].hp > 30 && snap.players[1].ac > 0 && snap.fx.some(f => f.k === 'class-heal');
    }, null, { timeout: 5000 });
    await guest.keyboard.up('Quote');
    summary.relayHeal = true;
    await guest.keyboard.down('ArrowRight');
    await guest.waitForTimeout(1200);
    await guest.keyboard.up('ArrowRight');
    const moved = await host.evaluate(() => {
      const app = window.SprotoApp;
      const i = app.slots.findIndex(slot => slot.ctrl === 'remote');
      return { slot: i, x: app.sim.players[i].x, ctrl: app.sim.players[i].ctrl, start: 60 + i * 16, players: app.sim.players.length };
    });
    summary.remote = moved;
    console.log('remote player', moved);
    if (moved.players !== 4) throw new Error('host sim does not have four players');
    if (!(moved.x > moved.start + 20)) throw new Error('guest input did not move the remote Sproto');
    await guest.waitForTimeout(800);
    await guest.screenshot({ path: path.join(out, 'online-game-guest.png') });
    await host.screenshot({ path: path.join(out, 'online-game-host.png') });
    summary.screenshots.push('online-game-guest.png', 'online-game-host.png');
    // The host loses the relay while the guest holds a direction: the guest's Sproto goes to a CPU
    // instead of walking on the last input it got, and the dead room code leaves the screen.
    await guest.keyboard.down('ArrowRight');
    const remoteSlot = moved.slot;
    await host.waitForFunction(i => window.SprotoApp.sim.players[i].in.r === 1, remoteSlot, { timeout: 5000 });
    await host.evaluate(() => window.SprotoApp.net.ws.close());
    await host.waitForFunction(() => window.SprotoApp.role === 'local', null, { timeout: 5000 });
    await guest.keyboard.up('ArrowRight');
    const dropped = await host.evaluate(i => {
      const app = window.SprotoApp;
      return { ctrl: app.slots[i].ctrl, simCtrl: app.sim.players[i].ctrl, code: app.code };
    }, remoteSlot);
    summary.hostDrop = dropped;
    if (dropped.ctrl !== 'cpu' || dropped.simCtrl !== 'cpu') throw new Error('after the host lost the relay the guest seat kept replaying its last input: ' + JSON.stringify(dropped));
    if (dropped.code) throw new Error('the host still shows the closed room code');
    const health = await fetch(acquired.url + 'healthz');
    summary.health = { status: health.status, body: await health.text(), relay: health.headers.get('x-sproto-relay') };
    if (summary.health.status !== 200 || summary.health.body !== 'ok') throw new Error('healthz failed during the smoke');
    console.log('page errors:', errs.length ? errs : 'none');
    if (errs.length) throw new Error('page errors: ' + errs.join(' | '));
    fs.writeFileSync(path.join(out, 'browser-summary.json'), JSON.stringify(summary, null, 2) + '\n');
    console.log('browser smoke ok', summary.screenshots.join(', '));
  } finally {
    if (browser) await browser.close().catch(() => {});
    await stopServer(acquired.child);
  }
}

main().catch(err => {
  console.error(err);
  process.exit(1);
});
