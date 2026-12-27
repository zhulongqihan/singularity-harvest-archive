// node experiments/lantern/test/seasons.mjs
// No browser or persistent user storage. Every offered line has actually
// finished sailing in a Game, including the two control strategies.
import assert from 'node:assert/strict';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
import { createHash } from 'node:crypto';
import { logic, clean } from '../../last-ferry/tools/module.mjs';

const out = fileURLToPath(new URL('../../../output/lantern/qa/seasons/', import.meta.url));
mkdirSync(out, {recursive: true});
for (const key of ['TEMP', 'TMP', 'TMPDIR', 'USERPROFILE', 'HOME', 'APPDATA', 'LOCALAPPDATA',
  'XDG_CACHE_HOME', 'XDG_CONFIG_HOME', 'XDG_DATA_HOME']) process.env[key] = out;
// Only the art registry is read by ui.mjs at import. No drawing or UI hooks.
globalThis.document = { getElementById(id) {
  assert.equal(id, 'media');
  return {textContent: '{}', remove() {}};
} };
const { ports, Ledger, KEY, rawLines, proposed, readPassage, passageFile, getDay, toPier,
  sailing, quality, launchAt, inputs, choosePassenger, approach, alternatives } =
  await logic('rules', 'ledger', 'passengers', 'lesson', '../../lantern/requests');
delete globalThis.document;

const source = new URL('../../last-ferry/data/gestures.json', import.meta.url);
const {cases, hz} = JSON.parse(readFileSync(source));
const NIGHTS = 50;
const hash = x => createHash('sha256').update(JSON.stringify(x)).digest('hex').slice(0, 16);
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const tally = (data, key) => {data[key] = (data[key] || 0) + 1};
const sum = a => a.reduce((v, n) => v + n, 0);
const level = d => d.path.map(quality);
const signature = d => level(d).join('');
const topology = (p, lines) => lines.map(l => p.routeStops(l).join('')).join('/');
const graph = d => d.p.docks.flatMap((_, a) => d.p.docks.slice(a + 1).map((_, i) =>
  quality(d.p.connection(d.lines, a, a + 1 + i)))).join('');
const riding = (d, i) => quality(d.path[i]) === 2 ?
  sailing(d, i).phases.find(f => f.name === 'ride').duration : null;
const seconds = value => value == null ? null : +value.toFixed(3);
const motion = (from, role, pts, hold = 27, v = 5) => ({
  from, role, strokes: [{pts, v, hold, settle: 7, gap: 145, lead: 0}],
});

// Reuse only the recorded touches, never the fixture's previous ledger, pick
// or desired outcome. These two additional strokes are ordinary freehand play.
const hands = Object.fromEntries(Object.entries(cases).map(([key, {from, role, strokes}]) =>
  [key, {from, role, strokes}]));
hands.schoolMarket = motion(0, 1, [[330,336],[408,330],[352,148],[426,303],[658,306]]);
hands.keeperStage = motion(3, 1, [[773,298],[647,311],[772,474]]);
const straight = p => p.snowy ? 'first' : 'riverFirst';
const varied = {
  river: ['bath','market','eastbound','loop','back','near','riverTiny','riverRetire',
    'schoolMarket','keeperStage','bathEast','riverFirst'],
  snow: ['stage','bridge','branchStage','curveSchool','school','duet','shortcut',
    'pair','basin','snowMarket','return20','first','twice','switch','all'],
};

function play(p, lines, hand) {
  assert.ok(p.reachable(lines).includes(hand.from), 'unreachable departure');
  const game = new p.Game(hand.role, lines, hand.from);
  assert.equal(game.home, hand.from);
  const frames = inputs(hand);
  launchAt(game, frames[0]); // Same pointer placement as Night.start on first press.
  for (const frame of frames) {
    game.tick(frame);
    if (game.phase === 'done') break;
  }
  const idle = {...frames.at(-1), on: false};
  while (game.phase === 'active' && (game.voyage || game.fuse || game.whistle >= 0)) {
    assert.ok(game.t < p.TIDE + 400);
    game.tick(idle);
  }
  if (game.canWrap) assert.ok(game.wrap());
  assert.equal(game.out, game.routes.length);
  if (game.routes.length) assert.equal(game.phase, 'done');
  assert.ok(game.used <= p.STEAM);
  assert.equal(game.record.length, game.used);
  return game;
}

// Cross-check the game's connection and animated trip against an independent
// two-line graph. A dock on either line is not necessarily reachable from 0.
function verify(p, now) {
  const d = getDay(p, now);
  assert.deepEqual(d.lines.map(p.storeLine), now.lines);
  const stops = d.lines.map(l => new Set([l.origin, ...l.ids]));
  const ride = (a, b) => {
    if (a === b || stops.some(s => s.has(a) && s.has(b))) return 2;
    const shared = stops.length === 2 && [...stops[0]].some(i => stops[1].has(i));
    return shared && stops.some(s => s.has(a)) && stops.some(s => s.has(b)) ? 1 : 0;
  };
  const ids = p.docks.map((_, i) => i);
  assert.deepEqual(d.ports, ids.filter(i => ride(0, i)));
  assert.ok(d.ports.includes(now.home));
  for (const a of ids) for (const b of ids.slice(a + 1)) {
    assert.equal(quality(p.connection(d.lines, a, b)), ride(a, b));
  }
  for (const i of ids) {
    const journey = sailing(d, i), q = ride(i, toPier[i]);
    assert.equal(quality(journey.path), q);
    assert.equal(journey.sample(journey.length).arrived, q !== 0);
    assert.equal(journey.phases.some(f => f.name === 'change'), q === 1);
    if (q === 1) assert.equal(journey.path[0].to, journey.path[1].from);
    for (const f of journey.phases) {
      const pos = journey.sample((f.begin + f.end) / 2).passenger;
      assert.ok(Number.isFinite(pos.x) && Number.isFinite(pos.y));
    }
  }
  return d;
}

// Try the in-game request from a reachable departure, then two other hands
// and a different pilot. Each retry starts from the identical saved night.
function explore(p, now, day, guest, n) {
  const plans = new Map();
  const add = (key, hand = hands[key]) => {
    if (day.ports.includes(hand.from)) plans.set(key, hand);
  };
  const hint = approach(p, now, day.lines, guest);
  if (hint) {
    const {from, to, bend, pilot} = hint;
    const a = p.docks[from], b = p.docks[bend ?? to];
    const pts = hint.patch ? [[hint.patch.x, hint.patch.y]]
      : [[Math.round((a.x + b.x)/2), Math.round((a.y + b.y)/2)]];
    if (bend != null) pts.push([b.x, b.y], [p.docks[to].x, p.docks[to].y]);
    add('hint', motion(from, pilot, pts));
    add('swap', motion(from, 1 - pilot, pts));
  }
  const pool = varied[p.id].filter(k => day.ports.includes(hands[k].from));
  for (let i = 0; i < Math.min(3, pool.length); i++) add(pool[(n + i) % pool.length]);
  if (n === 10 || n === 50) {
    const bend = p.snowy ? 'curveSchool' : 'schoolMarket';
    add(bend);
    add('contrast', {...hands[bend], role: 0});
    add(straight(p));
  }
  return plans;
}

function control(p, mode, n) {
  if (mode === 'fixed') return [straight(p), (n - 1) % 2];
  if (p.snowy) return n === 2 ? ['twice', 1] : n === 3 ? ['all', 1] : ['first', 0];
  if (n < 3) return ['riverFirst', n - 1];
  return n === 3 ? ['schoolMarket', 0] : ['keeperStage', 1];
}

// Independent branch from the protected service: can this night's suggested
// straight hold save time, and who would lose service in each replacement?
function shortcut(p, now, day, guest) {
  const plan = approach(p, now, day.lines, guest);
  assert.ok(plan?.patch, 'no shorter direct route offered after full coverage');
  const {from, pilot, patch} = plan;
  const g = play(p, day.lines, motion(from, pilot, [[patch.x, patch.y]]));
  const before = riding(day, guest);
  const options = g.routes.flatMap(trip => [0, 1].map(slot => {
    const next = proposed(p, {...now, home:from, role:pilot}, trip, slot, guest);
    const after = verify(p, next), time = riding(after, guest);
    return {slot, shape:topology(p, after.lines), quality:signature(after), seconds:seconds(time),
      saved:time == null ? null : seconds(before - time)};
  }));
  assert.equal(options.length, 2);
  assert.ok(options.every(o => o.saved >= .5 && Math.abs(o.saved - plan.gain) < .01));
  assert.equal(options.filter(o => o.quality === '222222').length, p.snowy ? 1 : 0);
  return {guest, from, pilot, patch, priorSeconds:seconds(before),
    predictedGain:seconds(plan.gain), misses:g.mistakes, options};
}

function choices(p, start, before, guest, n, mode, stats, seen) {
  const [fixed, slot] = mode === 'explore' ? [] : control(p, mode, n);
  const plans = fixed ? new Map([[fixed, hands[fixed]]]) : explore(p, start, before, guest, n);
  const options = [], tested = [];
  const was = level(before);
  function attempt(key, hand) {
    const g = play(p, before.lines, hand);
    const now = {...start, role: hand.role, home: hand.from};
    stats.attempts++;
    if (g.routes.length === 0) stats.noLanding++;
    stats.failedReleases += g.mistakes.length;
    for (const reason of g.mistakes) tally(stats.reasons, reason);
    const trial = {key, from: hand.from, role: hand.role, choices: []};
    if (g.mistakes.length) trial.misses = g.mistakes;
    if (key === 'hint' || key === 'swap') trial.pts = hand.strokes[0].pts;
    tested.push(trial);
    for (const [index, line] of g.routes.entries()) {
      const legal = alternatives(p, now, line, guest);
      assert.equal(legal.length, now.lines.length === 2 ? 2 : 1, 'unserializable arrival');
      for (const choice of legal) {
        const next = proposed(p, now, line, choice.slot, guest);
        assert.deepEqual(next.lines, choice.lines.map(p.storeLine));
        assert.deepEqual(next.lines[choice.slot], p.storeLine(line));
        const v = toPier.map((to, i) => quality(p.connection(choice.lines, i, to)));
        assert.equal(v[guest], quality(choice.path));
        const shape = topology(p, choice.lines);
        const gain = was.every(q => q === 2) && v[guest] === 2
          ? riding(before, guest) - riding(getDay(p, next), guest) : 0;
        const score = (v[guest] - was[guest]) * 50 + (gain >= .1 ? 30 + gain : 0) + sum(v) +
          (same(v, was) ? 0 : 15) + (seen.has(shape) ? 0 : 7) + (hand.role !== start.role ? 1 : 0);
        trial.choices.push({trip: index, slot: choice.slot, shape, quality: v.join('')});
        if (slot == null || slot === choice.slot) {
          options.push({hand, key, line, g, index, slot: choice.slot, next, score});
        }
      }
    }
  }
  for (const [key, hand] of plans) attempt(key, hand);
  if (!options.length && !fixed) {
    stats.rescues++;
    attempt(straight(p), hands[straight(p)]);
  }
  assert.ok(options.length, p.id + '/' + n + ' no legal route after attempts');
  const chosen = options.sort((a, b) => b.score - a.score)[0];
  if (tested.some(t => t.misses)) stats.misses.push({night:n, failed:tested.filter(t => t.misses)
    .map(t => [t.key, t.misses, t.choices.length === 0])});
  if (n === 10 || n === 50) {
    const outcomes = new Set(options.map(o => signature(getDay(p, o.next))));
    stats.checkpoints[n] = {prior:signature(before), guest, outcomes:[...outcomes], tested};
    if (mode === 'protected') stats.checkpoints[n].shortcut = shortcut(p, start, before, guest);
    if (!fixed) {
      assert.ok(outcomes.size > 1, 'no alternative passenger outcome in round ' + n);
      const key = p.snowy ? 'curveSchool' : 'schoolMarket';
      const effects = k => tested.find(t => t.key === k).choices.map(c => c.quality);
      assert.deepEqual(plans.get(key).strokes, plans.get('contrast').strokes);
      assert.notDeepEqual(effects(key), effects('contrast'), 'pilot had no effect on the identical stroke');
    }
  }
  return chosen;
}

function statsFor(p) {
  return {port:p.id, attempts:0, noLanding:0, failedReleases:0, rescues:0, reasons:{}, misses:[],
    crew:[0,0], homes:[0,0,0,0,0,0], slots:[0,0], crewChanges:0, homeChanges:0, forcedHome:0,
    changed:0, upgraded:0, downgraded:0, requestImproved:0, requestFaster:0, requestLost:0, lampChanges:0,
    withTransfer:0, allDirect:0, allPairsDirect:0, bookedWings:0, bonuses:0,
    residents:p.residents.map((name, i) => ({name, to:p.docks[toPier[i]].name, requested:0, levels:[0,0,0]})),
    checkpoints:{}, nights:[]};
}

// Break the fully connected snow service on a fork at night 50. The three
// recordings move two pairs of real moths; old tickets are never imported.
function snowBranch(store) {
  const db = {...store}, p = ports.snow, trace = [];
  for (const [key, index, slot] of [['switch',0,1], ['school',1,0], ['duet',1,1]]) {
    const b = new Ledger(() => db), hand = hands[key];
    assert.equal(b.port, p);
    assert.ok(b.update({home: hand.from, role: hand.role}));
    const day = verify(p, b.now);
    const g = play(p, day.lines, hand);
    assert.ok(g.routes[index]);
    const next = proposed(p, b.now, g.routes[index], slot);
    assert.ok(b.setRoute(p, next));
    const restored = new Ledger(() => db);
    assert.deepEqual(restored.now, next);
    const morning = verify(p, restored.now);
    trace.push({key, index, slot, quality:signature(morning), stars:morning.moths.map(m => m.dock)});
  }
  assert.deepEqual(trace.at(-1).stars, [4,4,2,2]);
  assert.notEqual(store.value, db.value);
  return trace;
}

function season(mode, checks) {
  const store = {
    value:null,
    getItem(key) {assert.equal(key, KEY);return this.value},
    setItem(key, value) {assert.equal(key, KEY);this.value = value},
  };
  const load = () => {
    const book = new Ledger(() => store);
    assert.ok(book.active, book.issue);
    return book;
  };
  const seen = {river:new Set(), snow:new Set()};
  const stats = {river:statsFor(ports.river), snow:statsFor(ports.snow)};
  for (let n = 1; n <= NIGHTS; n++) for (const p of [ports.river, ports.snow]) {
    const b = load(), s = stats[p.id];
    const other = p.snowy ? 'river' : 'snow', untouched = b.data[other];
    assert.ok(b.choose(p.id));
    const start = b.now, before = verify(p, start);
    assert.equal(start.night, n - 1);
    const guest = choosePassenger(p, start, before.lines);
    s.residents[guest].requested++;
    const choice = choices(p, start, before, guest, n, mode, s, seen[p.id]);
    const {hand, key, line, g, index, slot, next} = choice;
    // Selecting a reachable pier and pilot is a normal pre-launch UI action.
    // Replay the winner from this exact ledger, not an imported candidate.
    assert.ok(b.update({home:hand.from, role:hand.role}));
    const prior = b.now, actual = play(p, rawLines(p, prior), hand);
    checks.replays++;
    assert.deepEqual(actual.routes.map(p.storeLine), g.routes.map(p.storeLine));
    assert.deepEqual(actual.mistakes, g.mistakes);
    assert.deepEqual(proposed(p, prior, actual.routes[index], slot, guest), next);
    assert.ok(b.setRoute(p, next));
    checks.installations++;
    const restored = load();
    checks.coldStartsAfterInstall++;
    assert.deepEqual(restored.slot.prev, prior);
    assert.deepEqual(restored.now, next);
    assert.deepEqual(restored.data[other], untouched);
    assert.equal(next.night, n);
    assert.equal(next.lines.length, Math.min(2, n));
    const after = verify(p, restored.now);
    assert.equal(next.home, after.ports.includes(hand.from) ? hand.from : 0);
    assert.equal(next.guest, guest);
    const backup = readPassage(passageFile(p, next));
    assert.equal(backup.p, p);
    assert.deepEqual(backup.now, next);
    checks.voyageRoundTrips++;
    if (n % 10 === 0) {
      assert.ok(restored.undo());
      const check = load();
      assert.deepEqual(check.now, prior);
      assert.equal(check.slot.prev, null);
      assert.ok(check.setRoute(p, backup.now));
      assert.deepEqual(load().data, b.data);
      checks.undoAndReinstall++;
    }
    const was = level(before), will = level(after);
    s.crew[hand.role]++; s.homes[hand.from]++; s.slots[slot]++;
    s.crewChanges += +(hand.role !== start.role);
    s.homeChanges += +(hand.from !== start.home);
    s.forcedHome += +(next.home !== hand.from);
    s.changed += +!same(was, will);
    s.requestImproved += +(will[guest] > was[guest]);
    const gain = was[guest] === 2 && will[guest] === 2 ? riding(before, guest) - riding(after, guest) : 0;
    s.requestFaster += +(gain >= .1);
    s.requestLost += +(will[guest] < was[guest]);
    s.lampChanges += +(before.light?.id !== after.light?.id);
    s.withTransfer += +will.includes(1);
    s.allDirect += +will.every(l => l === 2);
    s.allPairsDirect += +(after.direct === 15);
    s.bookedWings += p.wings(line).length;
    s.bonuses += g.log.filter(e => e[0] === 'along').length;
    for (const [i, q] of will.entries()) {
      s.residents[i].levels[q]++;
      s.upgraded += +(q > was[i]);
      s.downgraded += +(q < was[i]);
    }
    const shape = topology(p, after.lines);
    seen[p.id].add(shape);
    const row = {n, guest, key, from:hand.from, role:hand.role, index, slot, shape,
      quality:signature(after), graph:graph(after), open:after.ports.join(''), directPairs:after.direct,
      sent:g.record.map(r => [r.n, r.draft]), hash:hash(next.lines)};
    if (key === 'hint' || key === 'swap') row.pts = hand.strokes[0].pts;
    if (gain >= .1) row.shorterSeconds = seconds(gain);
    s.nights.push(row);
    if (mode === 'protected' && n === (p.snowy ? 3 : 4)) {
      s.firstComplete = next;
      assert.equal(row.quality, '222222');
    }
  }
  if (mode === 'protected') stats.snow.mothFork = snowBranch(store);
  for (const s of Object.values(stats)) {
    s.distinctOrderedStops = seen[s.port].size;
    s.distinctNetworks = new Set(s.nights.map(n => n.graph)).size;
    s.distinctTimetables = new Set(s.nights.map(n => n.hash)).size;
    s.distinctPassengerStates = new Set(s.nights.map(n => n.quality)).size;
    if (mode === 'fixed') assert.ok(s.nights.every(row => row.quality === '220000'));
    if (mode === 'protected') {
      assert.equal(s.allDirect, NIGHTS - (s.port === 'snow' ? 2 : 3));
      assert.ok(s.nights.slice(s.firstComplete.night - 1).every(n => n.hash === hash(s.firstComplete.lines)));
    }
    if (mode === 'explore') {
      assert.ok(s.crew.every(Boolean) && s.slots.every(Boolean) && s.crewChanges > 0);
      assert.ok(s.homeChanges > 0 && s.withTransfer > 0 && s.upgraded > 0 && s.downgraded > 0);
    }
  }
  return stats;
}

function run() {
  const report = {
    nightsPerPort:NIGHTS, hz, ports:['river','snow'],
    order:ports.river.docks.map((q, i) => [q.name, ports.river.residents[i], toPier[i]]),
    legend:{
      quality:'0 没船，1 换乘，2 直达。六位乘客按渡口编号排列。',
      shape:'按两班的停靠顺序列渡口编号，斜杠分班。线路几何另以 hash 区分。',
      graph:'15 对渡口按编号 i < j 依次列没船、换乘或直达。相同网络允许班次顺序和航迹不同。',
      shortcut:'保全组第 10、50 夜另行试开推荐短程，计直达乘船秒数，不含步行和等候，未改写主排班。',
      mothFork:'雪港保全组第 50 夜后复制存档，另开三夜并复核星蛾实际去向。旁路另计。',
      sent:'依发船顺序列收星数和尾流增减航程。index 从 0 开始，指成功靠岸的趟次。',
      attempts:'从同一存档试开的候选局数，含未靠岸。胜出方案重新实开一次做一致性校验，另计。',
      failedReleases:'按游戏的 mistakes 计数。一局可松手多次，某一次没靠岸仍可能在本局排出其他班次。',
      requestFaster:'推荐乘客保持直达且乘船时间缩短至少 0.1 秒。requestImproved 仅计等级上升。',
      explore:'优先改善系统推荐乘客，全员直达后比较乘船时间，再偏好不同乘车结果、覆盖质量和未试过的班次。含主动换线。',
      fixed:'两岸都从空档起步，反复同一笔陆师傅厂门直航，轮流覆盖一班。',
      protected:'以固定的真实手势接通六人，随后保留关键班次，重复另一笔并替换原槽。',
      scope:'仅检验模型内能否持续排班及换线后果。非穷举，不能估计真人留存或操作成功率。',
    },
    controls:{fixtures:'experiments/last-ferry/data/gestures.json', schoolMarket:hands.schoolMarket,
      keeperStage:hands.keeperStage, hint:'按记录的 pts，hold 27，v 5，settle 7，gap 145，lead 0',
      contrast:'第 10、50 夜在同一起点用陆师傅重画云姨的临江 schoolMarket 或雪港 curveSchool。'},
    scenarios:{},
    verification:{installations:0, replays:0, coldStartsAfterInstall:0,
      voyageRoundTrips:0, undoAndReinstall:0, independentPairChecksPerNight:15},
  };
  for (const mode of ['explore','fixed','protected']) {
    const group = report.scenarios[mode] = season(mode, report.verification);
    for (const s of Object.values(group)) {
      console.log(mode, s.port, 'nights', s.nights.length, 'attempts', s.attempts, 'empty', s.noLanding,
        'networks', s.distinctNetworks, 'states', s.distinctPassengerStates, 'allDirect', s.allDirect);
    }
  }
  const dest = join(out, 'report.json');
  writeFileSync(dest, JSON.stringify({...report, ok:true}, null, 2) + '\n');
  assert.ok(JSON.parse(readFileSync(dest, 'utf8')).ok);
}
try {run()} catch (error) {clean(error)}
