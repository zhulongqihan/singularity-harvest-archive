// node experiments/lantern/test/sailing.mjs
// Reuse the original in-memory bundler so field.mjs runs its real TS simulation.
import assert from 'node:assert/strict';
import { logic, clean } from '../../last-ferry/tools/module.mjs';

const { p, scene, preview, guides, fleet, MAX_POINTS, landingStroke, Trip,
  normalize, empty, fresh, readLedger, rawLines } =
  await logic('../../lantern/sailing', '../../lantern/trip', 'ledger');
const point = (x, y) => ({x, y});
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const clone = obj => JSON.parse(JSON.stringify(obj));
const close = (a, b) => assert.ok(Math.abs(a - b) < .001, a + ' ≠ ' + b);
let checked = 0;

function trip(s, points, role = s.defaultRole) {
  const r = preview(s, points, role);
  assert.ok(r.ok, r.reason);
  assert.deepEqual(r.stops.map(q => q.id), r.line.ids);
  assert.equal(r.dest, r.line.ids.at(-1));
  assert.ok(s.targets.includes(r.dest));
  assert.equal(r.line.role, role);
  close(dist(r.track.pts[0], p.docks[s.origin]), 0);
  close(dist(r.track.pts.at(-1), p.docks[r.dest]), 0);
  for (const [x, y, radius] of p.reefs) {
    assert.ok(p.closest(r.track, point(x, y)).off > radius - .001);
  }
  // A second measurement independent of the continuous contact solver.
  for (const [i, star] of s.stars.entries()) {
    const hit = r.hits.indexOf(i);
    assert.equal(hit >= 0, p.closest(r.track, star).off <= s.radius);
    if (hit < 0) continue;
    const d = r.hitAt[hit];
    close(dist(p.at(r.track, d), star), s.radius);
    assert.ok(dist(p.at(r.track, d - .01), star) > s.radius);
    if (hit) assert.ok(d >= r.hitAt[hit - 1]);
  }
  const line = normalize(p, {...empty(), home: r.dest, lines: [clone(r.line)]}).lines[0];
  assert.deepEqual(line, r.line);
  assert.ok(p.revive(line));
  checked++;
  return {...r, points};
}

function reject(s, points, why, role) {
  const result = preview(s, points, role);
  assert.equal(result.ok, false);
  assert.equal(result.line, null);
  assert.equal(result.dest, null);
  assert.equal(result.why, why);
  assert.ok(result.reason);
  return result;
}

function hydrate(history) {
  const data = fresh();
  data.active = 'river';
  const lines = fleet(clone(history));
  assert.deepEqual(lines, history.slice(-2).map(r => r.line));
  data.river.now = {...empty(), lines, night: 3};
  const restored = readLedger(JSON.stringify(data)).river.now;
  assert.deepEqual(restored.lines, lines);
  return rawLines(p, restored);
}

// Same mouse input in the actual fourth night. No manual adjustment of draft,
// crystal counts, steering, vessel positions or remaining turns.
function fourth(lines) {
  const g = new p.Game(0, lines, 0);
  const next = k => {
    const x = 342 + k * 9;
    return point(x, 353 - (x - 133) * 75 / 836);
  };
  const start = next(0);
  Object.assign(g.sim, start);
  g.sim.setPointer(start.x, start.y);
  for (let k = 0; k < 40; k++) g.tick({...next(k), on: true});
  for (let k = 0; k < 140; k++) g.tick({...next(39), on: false});
  assert.equal(g.record.length, 1);
  const {n, draft, plan} = g.record[0];
  return [n, draft, plan.range, g.origin];
}

// Vary endpoints, hand speed, sampling density and intermediate tremor.
let seed = 98765;
function random() {
  seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
  return seed / 2 ** 32;
}
function jitter(q, radius) {
  const theta = random() * Math.PI * 2, r = radius * Math.sqrt(random());
  return point(q.x + Math.cos(theta) * r, q.y + Math.sin(theta) * r);
}
function hand(path) {
  const step = 1 + random() * 24;
  const points = path.map(q => jitter(q, 18));
  const gesture = [points[0]];
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1], b = points[i], n = Math.ceil(dist(a, b) / step);
    for (let j = 1; j < n; j++) {
      gesture.push(jitter(point(a.x + (b.x - a.x) * j/n, a.y + (b.y - a.y) * j/n), 3));
    }
    gesture.push(b);
  }
  return gesture;
}

function drag(path, steps = 6) {
  const points = [path[0]];
  for (let i = 1; i < path.length; i++) {
    const a = path[i - 1], b = path[i];
    for (let j = 1; j <= steps; j++) {
      const axis = k => +(a[k] + (b[k] - a[k]) * j / steps).toFixed(2);
      const q = point(axis('x'), axis('y'));
      if (dist(q, points.at(-1)) >= 5 || (j === steps && i === path.length - 1)) points.push(q);
    }
  }
  return points;
}

function checkWake(one, old) {
  const s = scene([one, old]);
  const light = s.stars[2];
  close(p.closest(s.wakes[0].track, light).off, 0);
  for (const other of [s.stars[0], s.stars[1], s.stars[3]]) assert.ok(dist(light, other) >= 90);
  for (const [x, y, r] of p.reefs) assert.ok(dist(light, point(x,y)) >= r + 22);
  const path = guides(s).adventure;
  for (const points of [path, drag(path), hand(path)]) {
    const r = trip(s, points, 1);
    assert.deepEqual([r.dest, r.hits], [5, [0, 2, 1, 3]]);
  }
  return s;
}

function edgeCases(one) {
  const s1 = scene(), s2 = scene([one]);
  const [o, a, b, end] = guides(s2).stable;
  const high = trip(s2, drag([o, point(266,343), point(366,92), point(530,321), end]));
  const low = trip(s2, drag([o, point(266,343), point(473,387), b, end]));
  const top = checkWake(one, high), bottom = checkWake(one, low);
  const stage = point(787,482), market = point(658,306), last = point(695,390);
  const clipped = [o, a, point(435.15,188.55), b, market, last, stage, end];
  // The old unsafe hint still hits rock. The new one actually steers around it.
  reject(top, drag(clipped), 'shoal', 1);
  const warning = reject(s2, [o, a, s2.stars[2], end], 'shoal');
  assert.match(warning.reason, /澡堂/);
  trip(s2, [o, a, s2.stars[2], p.docks[1], b, end]);
  for (const vertical of [false, true]) {
    const tower = vertical ? point(895,289) : point(958,204);
    const roof = vertical ? point(712,487) : point(782,407);
    const first = trip(s1, landingStroke(s1, drag([o, tower]), vertical));
    const stroke = drag([o, point(268,342), b, market, point(697,392), roof]);
    const show = trip(bottom, landingStroke(bottom, stroke, vertical), 1);
    assert.deepEqual([first.dest, show.dest], [3, 5]);
    assert.deepEqual(stroke.at(-1), roof, 'temporary snap altered the hand');
    const db = {raw: null, getItem() {return this.raw}, setItem(_, value) {this.raw = value}};
    const saved = new Trip(db);
    assert.ok(saved.land([first]) && saved.advance());
    assert.ok(saved.land([first, low]) && saved.advance());
    assert.ok(saved.land([first, low, show]));
    const restored = new Trip(db);
    assert.deepEqual(restored.history, saved.history);
    assert.equal(restored.issue, '');
  }
  const passed = drag([o, a, b, market, last, point(782,407), point(727,292), end]);
  assert.equal(landingStroke(bottom, passed, false), passed);
  assert.equal(trip(bottom, passed, 1).dest, 3);
  for (const off of [point(932,204), point(960,158), point(782,370)]) {
    const away = [o, off];
    assert.equal(landingStroke(bottom, away, false), away);
  }

  // Draw new, independently perturbed second nights, not just repetitions of
  // the two examples. Only a genuinely successful second crossing has a wake.
  const counts = {stable: 0, adventure: 0, turn: 0};
  for (let i = 0; i < 500; i++) {
    const at = (l, h) => l + (h - l) * random();
    const apex = point(at(280, 515), at(97, 556));
    const middle = [
      [apex], [apex, point(at(348, 479), at(253, 375))],
      [point(at(309, 394), at(105, 184))], [point(at(300, 471), at(342, 453))],
      [point(at(295, 340), at(220, 403)), apex, point(at(443, 490), at(266, 365))],
    ][i % 5];
    const points = hand([o, a, ...middle, b, end]);
    const old = preview(s2, points);
    if (!old.ok) continue;
    const s = checkWake(one, old);
    counts[old.route]++;
    if (guides(s).adventure.length > 8) counts.turn++;
  }
  assert.ok(counts.stable >= 200 && counts.adventure >= 30 && counts.turn >= 18);
  return counts;
}

function run() {
  assert.equal(p.id, 'river');
  const s1 = scene(), first = guides(s1).stable;
  const one = trip(s1, first);
  assert.deepEqual(one.hits, [0, 1]);
  assert.deepEqual(one.line.ids, [1, 2, 3]);
  const s2 = scene([one]), {stable, adventure} = guides(s2);
  const [o, a, school, b, light] = adventure;
  const calm = trip(s2, stable), detour = trip(s2, adventure);
  assert.deepEqual([calm.route, calm.hits, calm.line.ids], ['stable', [0, 1], [1, 2, 3]]);
  assert.deepEqual([detour.route, detour.hits, detour.line.ids], ['adventure', [0, 2, 1], [4, 2, 3]]);
  assert.ok(detour.track.len > calm.track.len + 140);
  assert.equal(s2.wakes[0].track.len, p.revive(one.line).track.len);

  reject(s1, [o], 'aim');
  reject(s1, [o, a], 'aim');
  reject(s1, [a, light], 'start');
  reject(s1, [light], 'start');
  reject(s1, [point(o.x, o.y + s1.startRadius + 1), light], 'start');
  trip(s1, [point(o.x + s1.startRadius, o.y), light]);
  reject(s1, [o, point(NaN, 1), light], 'start');
  reject(s1, [o, point(0, Infinity), light], 'start');
  reject(s1, [o, null, light], 'start');
  reject(s1, Array(MAX_POINTS + 1).fill(o), 'start');
  trip(s1, [...Array(MAX_POINTS - 1).fill(o), light]);
  reject(s2, [o, a, light, o, light], 'turn');
  reject(s2, Array.from({length: 500}, (_, i) => i % 2 ? light : o), 'turn');
  reject(s2, [o, a, point(360, 65), b, light], 'bank');
  const reef = reject(s2, [o, a, school, light], 'shoal');
  close(dist(reef.track.pts.at(-1), point(...p.reefs[0])), p.reefs[0][2]);
  const short = reject(s2, [o, a, school, point(348, 298), point(430, 386), b,
    point(660, 215), point(850, 244), light], 'short');
  close(short.track.len, s2.range);
  assert.equal(short.hits.length, 3);
  reject(s2, [o, school, b, light], 'stars');
  // A finger passing through a relocated star does not count if Lu misses it.
  const shifted = {...s1, stars: [point(265, 218), b]};
  const crossing = [o, ...shifted.stars, light];
  assert.deepEqual(reject(shifted, crossing, 'stars', 0).hits, [1]);
  assert.deepEqual(trip(shifted, crossing, 1).hits, [0, 1]);

  const h = [one, calm], j = [one, detour], low = scene(h), high = scene(j);
  assert.ok(dist(low.stars[2], high.stars[2]) > 100);
  for (const s of [low, high]) close(p.closest(s.wakes[0].track, s.stars[2]).off, 0);
  const alternate = trip(s2, [o, a, point(415, 292), b, light]);
  assert.deepEqual(alternate.line.ids, calm.line.ids);
  assert.ok(dist(scene([one, alternate]).stars[2], low.stars[2]) > 25);
  assert.deepEqual(scene([one, {...calm, route: 'adventure', hits: [2]}]).stars, low.stars);

  const same = guides(low).adventure;
  const straight = trip(low, same, 0), stage = trip(low, same, 1);
  const straightHigh = trip(high, same, 0), stageHigh = trip(high, same, 1);
  assert.deepEqual([straight, stage, straightHigh, stageHigh].map(r => [r.dest, r.hits.length]),
    [[3, 3], [5, 4], [3, 2], [5, 3]]);
  const lifted = trip(high, guides(high).adventure, 1);
  assert.deepEqual(lifted.hits, [0, 2, 1, 3]);
  assert.equal(trip(low, same.slice(0, -1), 1).dest, 5);
  assert.equal(trip(low, [o, light], 1).dest, 3);
  reject(low, [o, p.docks[5]], 'shoal', 0);
  reject(low, [o, p.docks[5]], 'shoal', 1);

  const twice = hydrate([...h, straight]), via = hydrate([...h, stage]);
  const nightSchool = hydrate([...j, straightHigh]), both = hydrate([...j, stageHigh]);
  assert.deepEqual(twice[0].track, twice[1].track);
  assert.deepEqual(p.reachable(twice), [0, 1, 2, 3]);
  assert.deepEqual(p.reachable(via), [0, 1, 2, 3, 5]);
  assert.deepEqual(p.reachable(nightSchool), [0, 1, 2, 3, 4]);
  assert.deepEqual(p.reachable(both), [0, 1, 2, 3, 4, 5]);
  assert.deepEqual(p.reachable(hydrate([...j, lifted])), [0, 2, 3, 4, 5]);
  const directGame = new p.Game(0, twice, 0), transferGame = new p.Game(0, via, 0);
  assert.equal(directGame.lamp, null);
  assert.deepEqual(transferGame.lamp, {id: 2, x: 595, y: 248, transfer: true});
  assert.equal(transferGame.moths.length, 4);
  assert.ok(transferGame.moths.every(m => dist(m, transferGame.lamp) <= 36.01));
  assert.equal(directGame.sim.crystals.length, transferGame.sim.crystals.length);
  assert.deepEqual(fourth([]), [11, 0, 534, 2]);
  assert.deepEqual(fourth(twice.slice(0, 1)), [11, 181, 715, 2]);
  assert.deepEqual(fourth(twice), [11, 362, 896, 3]);

  const samples = [
    [s1, first, 0, 3, 2], [s2, stable, 1, 3, 2], [s2, adventure, 1, 3, 3],
    [low, same, 0, 3, 3], [low, same, 1, 5, 4],
    [high, same, 0, 3, 2], [high, same, 1, 5, 3], [high, guides(high).adventure, 1, 5, 4],
  ];
  for (const [s, path, role, dest, n] of samples) {
    for (let k = 0; k < 50; k++) {
      const actual = trip(s, hand(path), role);
      assert.deepEqual([actual.dest, actual.hits.length], [dest, n]);
    }
  }
  const wakes = edgeCases(one);
  console.log('PASS', { routes: checked, perturbed: samples.length * 50, wakes, fourthNight: [534, 715, 896] });
}

try { run(); } catch (error) { clean(error); }
