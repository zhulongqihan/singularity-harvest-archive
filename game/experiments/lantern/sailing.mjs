import {ports} from '../last-ferry/src/rules.mjs';
import {distance, inside, point, copy} from '../last-ferry/src/field.mjs';

export const p = ports.river;
const FACTORY = 0, MARKET = 2, LIGHT = 3, STAGE = 5;
const dock = id => copy(p.docks[id]);
export const MAX_POINTS = 4096;

function previous(result) {
  const boat = p.revive(result.line);
  if (!boat) throw new TypeError('上一晚的航迹已经损坏。');
  return boat;
}

function wakeLight(track, first) {
  // Keep the original projection when there is room. A winding track can
  // otherwise put the light on top of the second star or beside the shoal.
  // Every ferry to the lighthouse crosses x=360. This reach lies at least
  // 22 units west of both shoals and 100 units short of the second star.
  const old = p.closest(track, point(415, 203)).q;
  const free = q => q.x >= 300 && q.x <= 430 && distance(first, q) >= 90;
  const bank = q => Math.max(0, 125 - q.y, q.y - 532);
  if (free(old) && !bank(old)) return old;
  let best, score = Infinity;
  for (let d = 0; d < track.len; d += 4) {
    const q = p.at(track, d);
    if (!free(q)) continue;
    const cost = distance(q, old) + 10 * bank(q);
    if (cost < score) {
      best = copy(q);
      score = cost;
    }
  }
  return best;
}

export function scene(history = []) {
  const night = Math.min(3, history.length + 1);
  const wakes = night === 1 ? [] : [previous(history[night - 2])];
  const stars = [point(265, 341), point(530, 317)];
  if (night === 2) stars.push(point(351, 155));
  if (night === 3) {
    // The returning light floats on the player's saved wake. Even two lines
    // with identical stop lists can put it in different places.
    stars.push(wakeLight(wakes[0].track, stars[0]), point(695, 390));
  }
  return {
    night, origin: FACTORY, targets: night === 3 ? [LIGHT, STAGE] : [LIGHT],
    stars, reefs: p.reefs, open: [0, 1, 2, 3, 4, 5].slice(0, 3 + night), wakes,
    defaultRole: night === 2 ? 1 : 0, need: 2, radius: 40, startRadius: 78,
    dockRadius: p.PIER, range: [0, 930, 1120, 1220][night],
  };
}

// Examples for the helmsman's demonstration. No example is used by preview().
export function guides(s) {
  const [one, two, wake, last] = s.stars;
  const stable = [dock(s.origin), copy(one), copy(two), dock(LIGHT)];
  const adventure = stable.map(copy);
  if (s.night >= 2) adventure.splice(2, 0, copy(wake));
  if (s.night === 3) {
    // On a bank-hugging wake, aim just inside the light's pickup circle. If
    // the chord grazes a reef, make the turn in the open water west of it.
    const aim = adventure[2];
    aim.y = Math.max(111, Math.min(546, aim.y));
    const chord = p.metric([aim, two]);
    if (s.reefs.some(([x, y, r]) => p.closest(chord, point(x, y)).off < r + 20)) {
      adventure.splice(3, 0, point(430, aim.y < two.y ? 276 : 357));
    }
    adventure.splice(-1, 0, dock(MARKET), copy(last), dock(STAGE));
  }
  return {stable, adventure};
}

// The 124-unit landing paintings face the screen even on a rotated river.
// Snap only the current release point. Passing under a painted roof does
// not widen the pier, bend an in-progress stroke, or change the hit test.
export function landingStroke(s, points, vertical) {
  const tip = points.at(-1);
  if (!tip || points.length < 2) return points;
  for (const id of s.targets) {
    const pier = p.docks[id];
    if (distance(pier, tip) <= s.dockRadius) return points;
    const x = vertical ? pier.y - tip.y : tip.x - pier.x;
    const y = vertical ? tip.x - pier.x : tip.y - pier.y;
    const painted = id === LIGHT
      ? (y >= -108 && y <= -38 && Math.abs(x + 7) <= 24) ||
        (y >= -50 && y <= 6 && Math.abs(x) <= 49)
      : y >= -96 && y <= 6 && Math.abs(x) <= 52;
    if (painted) return [...points.slice(0, -1), dock(id)];
  }
  return points;
}

// First contact along the swept segment, including sparse touch events. The
// distance is also the moment at which a star disappears under the moving hull.
function contact(track, center, radius) {
  if (distance(track.pts[0], center) <= radius) return 0;
  for (let i = 1; i < track.pts.length; i++) {
    const a = track.pts[i - 1], b = track.pts[i], len = b.d - a.d;
    const x = center.x - a.x, y = center.y - a.y;
    const along = (x * (b.x - a.x) + y * (b.y - a.y)) / len;
    const chord2 = radius * radius - (x * x + y * y - along * along);
    if (chord2 < 0) continue;
    const hit = along - Math.sqrt(chord2);
    if (hit >= 0 && hit <= len) return a.d + hit;
  }
  return Infinity;
}

// Ignore sub-finger jitter. Resampling gives a quick swipe the same rounding
// as a slow stroke, and keeps the finished route under the ledger's 220 knots.
function trace(s, points) {
  const hand = [dock(s.origin)];
  let back = 0;
  for (let i = 1; i < points.length; i++) {
    const last = hand.at(-1), q = points[i];
    if (i < points.length - 1 && distance(last, q) < (hand.length === 1 ? 42 : 9)) continue;
    back += Math.max(0, last.x - q.x);
    hand.push(q);
  }
  const raw = p.metric(hand);
  if (back > 245 || raw.len > 2 * s.range) return null;
  return raw;
}

function course(s, raw, role) {
  const aim = raw.pts.at(-1), home = p.docks[s.origin];
  const near = s.targets.find(i => distance(p.docks[i], aim) <= s.dockRadius);
  const end = near == null ? aim : p.docks[near];
  const straight = p.metric([home, end]);
  const bend = role && raw.pts.some(q => p.closest(straight, q).off > 2);
  const drawn = [];
  if (bend) {
    for (let d = 15; d < raw.len - 10; d += 15) drawn.push(p.at(raw, d));
  }
  // The full game spends all available steam past the pointer. In these three
  // nights stop at the actual release point, or earlier if we run out of river.
  const budget = Math.min(s.range, bend ? raw.len + distance(aim, end) : straight.len);
  let plan = p.course(role, s.origin, end, drawn, budget);
  const penultimate = plan.path.pts.at(-2);
  if (penultimate && distance(penultimate, end) < .02) {
    plan = p.course(role, s.origin, end, drawn, penultimate.d);
  }
  return plan;
}

function arrival(s, plan, role) {
  const target = s.targets.map(id => ({
    id, d: contact(plan.path, p.docks[id], s.dockRadius)
  })).sort((a, b) => a.d - b.d)[0];
  // The first open landing ends this shift. A reef or a second landing beyond
  // it cannot change the outcome, even when the finger keeps drawing.
  const trip = Number.isFinite(target.d)
    ? p.detach({...plan, stops: [target]}, s.origin, role) : null;
  const track = trip?.track ?? plan.path;
  const stops = s.open.filter(id => id !== s.origin).map(id => {
    const {off, d} = p.closest(track, p.docks[id]);
    return {id, off, d};
  }).filter(q => q.off <= s.dockRadius).sort((a, b) => a.d - b.d);
  if (trip) trip.ids = stops.map(q => q.id);
  return {track, stops, trip};
}

export function preview(s, points, role = s.defaultRole) {
  const result = {
    ok: false, reason: '', why: '', track: p.metric([p.docks[s.origin]]),
    hits: [], hitAt: [], stops: [], dest: null, line: null, role, route: null,
  };
  const fail = (why, reason) => ({...result, why, reason});
  if (!Array.isArray(points) || !points.length || points.length > MAX_POINTS ||
      ![0, 1].includes(role) || !points.every(q => q && Number.isFinite(q.x) &&
        Number.isFinite(q.y) && inside(q)) || distance(points[0], p.docks[s.origin]) > s.startRadius) {
    return fail('start', '从厂门的小船起笔，沿蓝星拖。');
  }
  const raw = trace(s, points);
  if (!raw) return fail('turn', '回头太多，顺着蓝星往前画。');
  if (raw.len < 12) return fail('aim', '按住船，穿过蓝星再松手。');
  const plan = course(s, raw, role);
  const {track, stops, trip} = arrival(s, plan, role);
  const caught = s.stars.map((star, i) => ({i, d: contact(track, star, s.radius)}))
    .filter(q => Number.isFinite(q.d)).sort((a, b) => a.d - b.d);
  result.track = track;
  result.stops = stops;
  result.hits = caught.map(q => q.i);
  result.hitAt = caught.map(q => q.d);
  if (!trip) {
    if (plan.why === 'shoal') {
      if (s.night === 1) return fail('shoal', '碰到浅滩，松手时对准灯塔。');
      if (s.night === 2 || (role && track.pts.at(-1).y < 250)) {
        return fail('shoal', '浅滩挡路，先往澡堂拐，再接菜场前的星。');
      }
      return fail('shoal', role ? '碰到浅滩，经菜场再弯向戏台。' : '浅滩挡路，换云姨经菜场去戏台。');
    }
    if (plan.why === 'bank') return fail('bank', '太靠岸了，在河面上画。');
    if (plan.spent >= s.range - .1) return fail('short', '航程不够，少绕一点再试。');
    return fail('aim', s.night === 3 ? '拖到灯塔或戏台再松手。' : '拖到灯塔再松手。');
  }
  if (caught.length < s.need) return fail('stars', '还没接够两颗，沿蓝星画过去。');
  if (s.night === 2 && ![0, 1].every(i => result.hits.includes(i))) {
    return fail('stars', '先接旧浪上的两颗，夜校那颗可以绕去接。');
  }
  const dest = trip.ids.at(-1);
  const route = s.night === 2 ? (result.hits.includes(2) ? 'adventure' : 'stable')
    : dest === STAGE ? 'bend' : 'direct';
  return {...result, ok: true, line: p.storeLine(trip), dest, route};
}

export function fleet(history) {
  return history.slice(-2).map(result => p.storeLine(previous(result)));
}
