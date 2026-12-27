// node experiments/lantern/test/requests.mjs [path to offline index.html]
// Model checks always run. With an HTML file also use real browser input,
// loading each timetable through the public file picker.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { logic, clean } from '../../last-ferry/tools/module.mjs';

const out = fileURLToPath(new URL('../../../output/lantern/qa/residents/', import.meta.url));
const chrome = process.env.FERRY_CHROME || process.env.CHROME_PATH || join(process.env.LOCALAPPDATA || '',
  'ms-playwright/chromium_headless_shell-1254/chrome-headless-shell-win64/chrome-headless-shell.exe');
for (const key of ['TEMP', 'TMP', 'TMPDIR', 'USERPROFILE', 'HOME', 'APPDATA', 'LOCALAPPDATA',
  'XDG_CACHE_HOME', 'XDG_CONFIG_HOME', 'XDG_DATA_HOME']) {
  process.env[key] = join(out, key);
  mkdirSync(process.env[key], { recursive: true });
}
// ui.mjs reads the embedded paintings once at module load. All simulation,
// scheduling and passenger code below is the same as the offline edition.
globalThis.document = { getElementById(id) {
  assert.equal(id, 'media');
  return { textContent: '{}', remove() {} };
} };
const { ports, scene, preview, guides, fleet, rawLines, empty, proposed, passageFile, readPassage,
  launchAt, toPier, quality, ticket, choosePassenger, approach, alternatives, branchName,
  getDay, sailing, inputs, fullService, withRequests } =
  await logic('rules', 'ledger', 'passengers', 'lesson', '../../lantern/sailing', '../../lantern/requests');
delete globalThis.document;

const river = ports.river, snow = ports.snow, history = [];
for (let n = 0; n < 3; n++) {
  const s = scene(history);
  history.push(preview(s, guides(s).stable));
}
const initial = { ...empty(), night: 3, lines: fleet(history) };
const keep = 3;
const school = river.detach(river.course(0, 0, river.docks[4], [], 312), 0, 0);
const divided = { ...initial, home: 2, lines: [initial.lines[1], river.storeLine(school)] };
const second = scene(history.slice(0, 1));
const forks = { ...initial, home: 2, lines: [preview(second, guides(second).adventure).line, initial.lines[1]] };

// Replay the same public strokes as test/seasons.mjs. Never inject a special
// completion flag or manufacture a route with arbitrary stops.
function allAboard(p) {
  const { cases } = JSON.parse(readFileSync(new URL('../../last-ferry/data/gestures.json', import.meta.url)));
  const draw = (from, pts) => ({ from, role: 1, strokes: [{ pts, hold: 27, v: 5, settle: 7, gap: 145, lead: 0 }] });
  const course = p.snowy ? [[cases.first, 0], [cases.twice, 1], [cases.all, 1]] :
    [[cases.riverFirst, 0], [cases.riverFirst, 1],
      [draw(0, [[330, 336], [408, 330], [352, 148], [426, 303], [658, 306]]), 0],
      [draw(3, [[773, 298], [647, 311], [772, 474]]), 1]];
  let now = empty();
  for (const [hand, slot] of course) {
    const g = new p.Game(hand.role, rawLines(p, now), hand.from);
    const frames = inputs(hand);
    launchAt(g, frames[0]);
    for (const frame of frames) g.tick(frame);
    now = proposed(p, { ...now, role: hand.role, home: hand.from }, g.routes[0], slot);
  }
  return now;
}

function testShortcuts(p) {
  const now = allAboard(p), day = getDay(p, now);
  assert.ok(day.path.every(path => path.length === 1));
  assert.equal(day.direct, p.snowy ? 15 : 9);
  const full = fullService(p, now, day.lines);
  const i = choosePassenger(p, now, day.lines);
  assert.equal(i, p.snowy ? 3 : 1);
  assert.equal(full.plans[0], undefined);
  const old = sailing(day, i).phases.find(s => s.name === 'ride').duration;
  assert.equal(old, full.time[i]);
  assert.equal(old.toFixed(1), p.snowy ? '6.9' : '3.5');
  assert.equal(choosePassenger(p, now, day.lines, 0), 0);
  const restored = readPassage(passageFile(p, now)).now;
  assert.deepEqual(fullService(p, restored, rawLines(p, restored)), full);
  for (const plan of full.plans.filter(Boolean)) {
    const { i: guest, from, pilot, patch } = plan;
    const start = { ...now, home: from, role: pilot };
    const g = new p.Game(pilot, day.lines, from);
    launchAt(g, patch);
    const View = withRequests(class { activeAim() { return this.g.aim; } });
    const view = Object.assign(new View(), { p, g, request: { i: guest, current: 2, plan, full },
      on: true, a: { now: start, options: { hints: true } }, settled: [] });
    if (guest === i) {
      const wrong = p.snowy ? { x: 339, y: 195 } : { x: 348, y: 145 };
      const other = new p.Game(pilot, day.lines, from);
      const offCourse = Object.assign(new View(), view, { g: other, settled: [] });
      launchAt(other, wrong);
      for (let t = 0; t < 60; t++) {
        other.tick({ ...wrong, on: true });
        assert.doesNotMatch(offCourse.nextStep(), /松手/);
      }
      assert.ok(other.aim.stops.length, 'a valid trip that does not shorten this ride');
    }
    for (let t = 0; t < 32; t++) {
      g.tick({ ...patch, on: true });
      const cue = view.nextStep();
      if (t < 5) assert.doesNotMatch(cue, /松手/);
    }
    assert.match(view.nextStep(), /松手可省/);
    view.on = false;
    for (let t = 0; t < 150; t++) g.tick({ ...patch, on: false });
    assert.match(view.nextStep(), /第一趟省/);
    assert.ok(g.routes.length);
    let preserved = false;
    for (const { slot, path } of alternatives(p, start, g.routes[0], guest)) {
      const installed = proposed(p, start, g.routes[0], slot);
      const reloaded = readPassage(passageFile(p, installed)).now;
      const next = getDay(p, reloaded);
      assert.deepEqual(next.path[guest], path);
      assert.equal(path.length, 1);
      const time = sailing(next, guest).phases.find(f => f.name === 'ride').duration;
      assert.equal(time, path[0].len / 155);
      assert.ok(full.time[guest] - time >= .5);
      if (guest === i) assert.equal(time.toFixed(1), p.snowy ? '4.9' : '1.8');
      if (next.path.every(path => path?.length === 1)) {
        preserved = true;
        const again = fullService(p, reloaded, next.lines);
        assert.equal(again.time[guest], time);
        assert.equal(again.plans[guest], undefined, 'do not keep asking for the same shortcut');
      }
    }
    if (guest === i) assert.equal(preserved, p.snowy);
  }
  console.log('PASS', p.name, p.residents[i], 'on board', old.toFixed(1), '→', (old - full.plans[i].gain).toFixed(1));
}

function model() {
  const saved = JSON.stringify(divided);
  assert.equal(choosePassenger(river, initial, rawLines(river, initial)), keep);
  assert.equal(choosePassenger(river, initial, rawLines(river, initial), 0), 0);
  const plan = approach(river, initial, rawLines(river, initial), keep);
  assert.deepEqual([plan.from, plan.to, plan.will], [2, 5, 1]);
  assert.equal(river.course(0, 3, river.docks[5], [], 886).why, 'shoal');
  for (const p of [river, snow]) assert.equal(choosePassenger(p, empty(), []), 0);

  // Release an actual charge, sail, then compare each option with the
  // serialized timetable. Keeping a stop lit is not the same as a connection.
  const g = new river.Game(0, rawLines(river, divided), 2);
  const hand = { x: 720, y: 395 };
  launchAt(g, hand);
  for (let t = 0; t < 25; t++) g.tick({ ...hand, on: true });
  const leg = river.detach(g.aim, 2, 0);
  assert.deepEqual(leg.ids, [5]);
  const predicted = alternatives(river, divided, leg, keep);
  assert.deepEqual(predicted.map(c => quality(c.path)), [0, 1]);
  assert.equal(predicted[1].path[0].to, 2);
  for (let t = 0; t < 100; t++) g.tick({ ...hand, on: false });
  assert.deepEqual(river.storeLine(g.routes[0]), river.storeLine(leg));
  assert.deepEqual(alternatives(river, divided, g.routes[0], 4).map(c => quality(c.path)), [2, 0]);
  assert.deepEqual(alternatives(river, divided, null, keep), []);
  for (const c of predicted) {
    const planned = proposed(river, divided, g.routes[0], c.slot);
    const reloaded = readPassage(passageFile(river, planned)).now;
    assert.deepEqual(river.connection(rawLines(river, reloaded), keep, 5), c.path);
  }
  assert.equal(JSON.stringify(divided), saved);
  const branch = rawLines(river, forks);
  const both = alternatives(river, forks, g.routes[0], keep);
  assert.deepEqual(both.map(c => branchName(river, branch, c.slot, c.lines, keep)),
    ['经夜校·老师没船', '经澡堂·周师傅没船']);
  const parallel = rawLines(river, initial);
  assert.match(branchName(river, parallel, 0), /云姨/);
  assert.match(branchName(river, parallel, 1), /陆师傅/);

  let checks = 0;
  for (const { p, now } of [ ...Array.from({ length: 9 }, (_, i) => ticket(i)),
    { p: river, now: initial }, { p: river, now: divided }, { p: river, now: empty() }, { p: snow, now: empty() }]) {
    const lines = rawLines(p, now);
    const levels = toPier.map((to, i) => quality(p.connection(lines, i, to)));
    assert.equal(levels[choosePassenger(p, now, lines)], Math.min(...levels));
    for (const i of p.residents.keys()) {
      const suggestion = approach(p, now, lines, i);
      if (!suggestion) continue;
      const { from, to, pilot, bend, will } = suggestion;
      assert.ok(p.reachable(lines).includes(from));
      const path = p.course(pilot, from, suggestion.patch ?? p.docks[to], bend == null ? [] : [p.docks[bend]], p.maxLeg(pilot, 22));
      const k = path.stops.findIndex(s => s.id === to);
      assert.ok(k >= 0);
      const line = p.detach({ ...path, stops: path.stops.slice(0, k + 1) }, from, pilot);
      const possible = (now.lines.length === 2 ? [0, 1] : [now.lines.length]).map(slot => {
        const next = rawLines(p, proposed(p, now, line, slot));
        return quality(p.connection(next, i, toPier[i]));
      });
      assert.equal(will, Math.max(...possible));
      checks++;
    }
  }
  assert.ok(checks > 20);
  console.log('PASS', checks, 'suggested approaches, the fourth night, both retirements and ticket round trips');
  testShortcuts(river);
  testShortcuts(snow);
}

async function browser(input) {
  const file = /^file:/i.test(input) ? fileURLToPath(input) : resolve(input);
  const digest = () => createHash('sha256').update(readFileSync(file)).digest('hex');
  const { chromium } = await import('playwright');
  const engine = await chromium.launch({
    executablePath: existsSync(chrome) ? chrome : undefined, headless: true, downloadsPath: out,
    args: ['--disable-breakpad', '--disable-crash-reporter', '--disable-component-update',
      '--disk-cache-dir=' + join(out, 'cache')]
  });
  const report = { file, sha256: digest(), version: engine.version(), shots: [], errors: [] };
  const page = await engine.newPage({ offline: true, locale: 'zh-CN', hasTouch: true, viewport: { width: 1120, height: 630 } });
  page.on('pageerror', error => report.errors.push(error.message));
  page.on('console', entry => { if (entry.type() === 'error') report.errors.push(entry.text()); });
  page.setDefaultTimeout(8000);
  const el = s => page.locator(s);
  const show = s => el(s).waitFor();
  const action = id => el('[data-a="' + id + '"]:visible');
  const click = id => action(id).click();
  const book = () => page.evaluate(() => localStorage.getItem('singularity:lantern:harbours:1'));
  const shot = async name => {
    await page.screenshot({ path: join(out, name + '.png'), animations: 'disabled' });
    report.shots.push(name);
  };
  const size = async (width, height) => {
    await page.setViewportSize({ width, height });
    await page.evaluate(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done))));
    const bad = await page.evaluate(() => [...document.querySelectorAll('button:enabled, #tip, #request-line')]
      .filter(e => e.getClientRects().length && !e.closest('dialog')).flatMap(e => {
        const b = e.getBoundingClientRect();
        const outside = b.left < -1 || b.right > innerWidth + 1 || b.top < -1 || b.bottom > innerHeight + 1;
        const covered = e.matches('button') && !e.contains(document.elementFromPoint(b.x + b.width / 2, b.y + b.height / 2));
        return outside || covered ? [e.dataset.a || e.id] : [];
      }));
    assert.deepEqual(bad, [], width + ' × ' + height);
  };
  const load = async (now, p = river) => {
    await click('settings');
    await click('backup');
    const pending = page.waitForEvent('filechooser');
    await click('chooseFile');
    await (await pending).setFiles({ name: p.id + '.json', mimeType: 'application/json',
      buffer: Buffer.from(passageFile(p, now)) });
    await show('#peek');
    assert.equal(await action('watchPassenger').count(), 0);
    await click('install');
    await show('#saved-lines');
    await click('start');
    await show('#request-person');
  };
  const hold = async (x, y, stops) => {
    const box = await el('#game').boundingBox();
    await page.mouse.move(box.x + box.width * x / 1120, box.y + box.height * y / 630);
    await page.mouse.down();
    await page.waitForFunction(word => document.querySelector('#tip')?.textContent === word, stops);
  };
  const waitForLine = word => el('#request-line').filter({ hasText: word }).waitFor();
  try {
    await page.goto(pathToFileURL(file).href);
    await load(initial);
    const raw = await book();
    for (const [w, h] of [[320, 568], [390, 844], [568, 320], [844, 390], [1120, 630]]) {
      await size(w, h);
      await shot('fourth-' + w);
      assert.match(await el('#request-person').innerText(), /守灯人/);
      assert.match(await el('#tip').innerText(), /第四夜.*按住蓝星.*松手[\s\S]*菜场.*戏台/);
    }
    await action('requests').tap();
    await shot('six-passengers');
    assert.equal(await el('.request-list button').count(), 6);
    await action('follow.4').tap();
    assert.match(await el('#request-person').innerText(), /老师/);
    await click('requests');
    await click('follow.3');
    assert.equal(await book(), raw);
    assert.equal(await el('#timer').innerText(), '20.0');
    await hold(290, 339, '澡堂 → 菜场');
    assert.doesNotMatch(await el('#request-line').innerText(), /松手/);
    await page.mouse.up();
    await show('#wrap:enabled');
    await hold(720, 395, '戏台');
    await waitForLine('松手可换船');
    await page.mouse.up();
    await waitForLine('第二趟可换船');
    await click('wrap');
    await show('.watch-passenger');
    assert.match(await action('trip.0').innerText(), /没船/);
    assert.match(await action('trip.1').innerText(), /可换船/);
    await click('trip.1');
    await size(320, 568);
    assert.match(await action('slot.0').innerText(), /云姨/);
    assert.match(await action('slot.1').innerText(), /陆师傅/);
    await shot('second-trip');
    assert.equal(await book(), raw);
    await click('backPort');
    await click('home');

    await size(1120, 630);
    await load(forks);
    await hold(720, 395, '戏台');
    await waitForLine('松手可换船');
    await page.mouse.up();
    await waitForLine('第一趟可换船');
    await click('wrap');
    await show('.watch-passenger');
    assert.match(await action('slot.0').innerText(), /经夜校·老师没船/);
    assert.match(await action('slot.1').innerText(), /经澡堂·周师傅没船/);
    for (const [w, h] of [[320, 568], [568, 320], [1120, 630]]) {
      await size(w, h);
      for (const n of [0, 1]) {
        await click('slot.' + n);
        const fits = await el('.slot').evaluateAll(buttons => buttons.every(btn =>
          [...btn.children].every(part => part.getBoundingClientRect().width <= btn.clientWidth &&
            part.getBoundingClientRect().height < 2 * parseFloat(getComputedStyle(part).fontSize))));
        assert.ok(fits, '停班文字折行 ' + w);
      }
      await shot('forks-' + w);
    }
    await click('backPort');
    await click('home');

    await size(1120, 630);
    await load(divided);
    const prior = await book();
    await hold(720, 395, '戏台');
    await waitForLine('松手可换船');
    await shot('keeper-release');
    await page.mouse.up();
    await waitForLine('第一趟可换船');
    await click('wrap');
    await show('.watch-passenger');
    assert.equal(await el('#guest').innerText(), '老师');
    assert.match(await action('slot.0').innerText(), /没船/);
    assert.match(await action('slot.1').innerText(), /菜场换船/);
    await shot('retain-teacher-or-keeper');
    await click('watchPassenger');
    await click('slot.0');
    assert.equal(await el('#beat em').innerText(), '没船 → 没船');
    await click('slot.1');
    assert.equal(await el('#beat em').innerText(), '没船 → 在菜场换船');
    for (const [w, h] of [[320, 568], [390, 844], [568, 320], [1120, 630]]) {
      await size(w, h);
      await shot('dispatch-' + w);
    }
    await action('peek').hover();
    await page.mouse.down();
    assert.equal(await el('#time-word').innerText(), '明早预演');
    await page.mouse.up();
    assert.equal(await book(), prior);
    await click('install');
    await show('#saved-lines');
    assert.equal(await el('#guest').innerText(), '守灯人');
    assert.equal(await el('#beat em').innerText(), '在菜场换船');
    await click('start');
    assert.doesNotMatch(await el('#request-person').innerText(), /守灯人/);
    await click('home');
    await click('ports');
    await click('port.snow');
    await click('start');
    assert.match(await el('#request-person').innerText(), /厂长/);
    const beforeSnow = await book();
    await hold(339, 195, '澡堂 → 菜场');
    await waitForLine('松手可直达');
    await page.mouse.up();
    await waitForLine('第一趟可直达');
    await click('wrap');
    assert.match(await el('.watch-passenger').innerText(), /厂长.*没船.*直达/);
    await click('backPort');
    await click('home');
    await click('archive');
    await click('sample.0');
    await click('demo.0');
    assert.equal(await el('#request-person, #request-line').count(), 0);
    await click('practice');
    assert.equal(await el('#request-person, #request-line').count(), 0);
    assert.equal(await book(), beforeSnow);
    await page.reload();
    for (const p of [river, snow]) {
      const all = allAboard(p);
      await load(all, p);
      const who = p.snowy ? '守灯人' : '周师傅';
      const old = p.snowy ? '6.9' : '3.5', next = p.snowy ? '4.9' : '1.8';
      assert.ok((await el('#tip').innerText()).includes('六人直达 · ' + who + '船上 ' + old + ' 秒'));
      await size(320, 568);
      await shot('short-' + p.id + '-ready');
      const [chart, instructions] = await Promise.all([el('#game').boundingBox(), el('#tip').boundingBox()]);
      // The portrait starting pier label extends 35 × 1.56 plus half a
      // compact line of type below the boat's world-space anchor.
      const labelEnd = chart.y + chart.height * (p.docks[all.home].x + 70) / 1120;
      assert.ok(labelEnd <= instructions.y, p.name + '起点被缩短航程提示遮住');
      await click('requests');
      await click('follow.0');
      assert.match(await el('#tip').innerText(), /六个人都能直达了，随时可以收灯/);
      await click('requests');
      await click(p.snowy ? 'follow.3' : 'follow.1');
      if (p.snowy) await click('swap');
      else { await click('origin'); await click('depart.1'); }
      await size(1120, 630);
      const oldBook = await book();
      await shot('short-' + p.id + '-patch');
      await hold(...(p.snowy ? [607, 345, '夜校 → 戏台'] : [519, 319, '菜场']));
      await waitForLine('松手可省');
      await shot('short-' + p.id + '-release');
      await page.mouse.up();
      await waitForLine('第一趟省');
      await click('wrap');
      await show('.watch-passenger');
      assert.ok((await el('.watch-passenger').innerText()).includes('船上 ' + old + ' 秒 → ' + next + ' 秒'));
      await click('slot.0');
      await size(568, 320);
      await shot('short-' + p.id + '-dispatch');
      await size(320, 568);
      await shot('short-' + p.id + '-mobile');
      assert.equal(await book(), oldBook);
      if (p.snowy) {
        await click('watchPassenger');
        await click('install');
        await show('#saved-lines');
        await page.reload();
        await click('morning');
        assert.equal(await el('#beat em').innerText(), '直达 · 船上 4.9 秒');
        await click('start');
        assert.doesNotMatch(await el('#request-person').innerText(), /守灯人/);
        await click('requests');
        await click('ending');
        await show('#ending');
      } else await click('backPort');
      await click('home');
      await size(1120, 630);
    }
    assert.equal(digest(), report.sha256);
    assert.deepEqual(report.errors, []);
    report.ok = true;
    console.log('PASS browser', report.sha256, report.shots.length, 'screens');
  } catch (error) {
    report.failure = String(error.stack);
    report.screen = await el('body').innerText().catch(() => '');
    await shot('failure').catch(() => {});
    throw error;
  } finally {
    await engine.close();
    writeFileSync(join(out, 'report.json'), JSON.stringify(report, null, 2));
  }
}

try {
  model();
  const html = process.argv[2] || process.env.LANTERN_HTML;
  if (html) await browser(html);
} catch (error) { clean(error); }
