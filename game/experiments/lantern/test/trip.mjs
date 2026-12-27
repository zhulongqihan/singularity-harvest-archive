import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';

// Bundle the game's TypeScript dependencies entirely in memory.
const built = await build({
  stdin: { contents: "export * from './trip.mjs'; export * from './sailing.mjs';",
    resolveDir: fileURLToPath(new URL('../', import.meta.url)) },
  write: false, bundle: true, platform: 'node', format: 'esm', target: 'node20',
});
const { Trip, scene, guides, preview, fleet, MAX_POINTS } = await import(
  'data:text/javascript;base64,' + Buffer.from(built.outputFiles[0].contents).toString('base64'));
const key = 'singularity:lantern:crossings:1';
const stringify = JSON.stringify;
function store(raw = null) {
  return {
    raw, writes: 0, other: [],
    getItem(k) { if (k !== key) this.other.push(k); return this.raw; },
    setItem(k, v) { if (k !== key) this.other.push(k); this.raw = v; this.writes++; },
  };
}
function stroke(old, route = 'stable', role = scene(old).defaultRole, points = guides(scene(old))[route]) {
  const run = { ...preview(scene(old), points, role), points };
  assert.ok(run.ok);
  return [...old, run];
}
function reload(trip, db) {
  const count = db.writes, next = new Trip(() => db);
  for (const k of ['history', 'dawn', 'finished', 'role', 'issue']) assert.deepEqual(next[k], trip[k], k);
  assert.equal(db.writes, count);
  assert.deepEqual(db.other, []);
  return next;
}

const db = store();
let t = new Trip(db);
assert.deepEqual([t.history, t.dawn, t.finished, t.role, t.issue], [[], false, false, 0, '']);
for (const attempt of [t.restart(), t.advance(), t.finish(), t.setRole(1), t.land([]),
  t.land(stroke([], 'stable', 1)), t.land(stroke(stroke([])))]) assert.equal(attempt, false);
assert.equal(db.writes, 0);
const first = stroke([]);
assert.ok(t.land(first));
first[0].points[0].x = 0;
assert.deepEqual(t.history, stroke([]));
assert.equal(t.setRole(1), false);
assert.equal(t.finish(), false);
assert.equal(t.land(stroke(t.history)), false);
t = reload(t, db);
assert.ok(t.advance());
assert.equal(t.advance(), false);
assert.equal(t.role, 1);
assert.equal(t.setRole(0), false);
assert.equal(t.land(stroke(t.history, 'stable', 0)), false);
t = reload(t, db);
const prior = t.history;
const stable = stroke(prior);
assert.ok(t.land(stable));
const stableRun = JSON.parse(db.raw).runs[1];
const same = db.writes;
assert.ok(t.land(stable));
assert.equal(db.writes, same);
const adventure = stroke(prior, 'adventure');
assert.ok(t.land(adventure));
assert.deepEqual(t.history, adventure);
assert.ok(t.advance());
assert.equal(t.role, 0);
assert.ok(t.setRole(1));
assert.equal(t.setRole('0'), false);
t = reload(t, db);
const third = stroke(adventure, 'adventure', 0, guides(scene(stable)).adventure);
const altered = structuredClone(third);
altered[0].points[1].x++;
assert.equal(t.land(altered), false, 'Cannot replace an earlier night when landing');
assert.ok(t.land(third), 'Pilot switched during the held stroke');
assert.equal(t.advance(), false);
assert.equal(t.setRole(1), false);
assert.equal(t.role, 0);
assert.deepEqual(fleet(t.history), third.slice(1).map(r => r.line));
t = reload(t, db);
const dawn = db.raw;
assert.ok(t.finish());
assert.equal(t.finish(), false);
assert.equal(t.land(third), false);
t = reload(t, db);
assert.ok(t.restart());
assert.deepEqual(JSON.parse(db.raw), { v: 1, runs: [], dawn: false, finished: false, role: 0 });
reload(t, db);

// A syntactically valid third night copied from a different wake must not restore.
const tampered = [
  d => d.v++, d => d.extra = true, d => d.runs.push(d.runs[2]),
  d => d.role = 1, d => d.dawn = false, d => d.finished = true,
  d => d.runs[2].points.pop(), d => d.runs[2].role = 2,
  d => d.runs[1] = stableRun,
  d => d.runs[0].line.points[0][0] += .01, d => d.runs[1].line.ids.reverse(),
  d => d.runs[2].line.fliers = 1, d => d.runs[0].hits.reverse(), d => d.runs[0].hits.push(2),
  d => d.runs[2].points[0].x = '133', d => d.runs[0].points[0].x = null,
  d => d.runs[0].points[1].x = 1121, d => d.runs[0].points[0].extra = 1,
  d => d.runs[1].route = 'stable', d => d.runs[0].dest = 4, d => d.runs[1].extra = 1,
  d => d.runs[0].points.unshift(...Array(MAX_POINTS).fill({ x: 133, y: 353 })),
];
const damaged = ['', 'null', '[1]', '{', ' '.repeat(1024 * 1024) + dawn, ...tampered.map(change => {
  const d = JSON.parse(dawn);
  change(d);
  return stringify(d);
})];
for (const raw of damaged) {
  const bytes = store(raw), a = new Trip(bytes);
  assert.match(a.issue, /仅在此窗口/, 'Broken save ' + damaged.indexOf(raw));
  assert.equal(a.history.length, 0);
  assert.ok(a.land(stroke([])));
  a.advance();
  a.restart();
  assert.deepEqual([bytes.raw, bytes.writes, bytes.other], [raw, 0, []]);
}
const max = guides(scene([])).stable;
max.unshift(...Array(MAX_POINTS - max.length).fill(max[0]));
const long = store(), ok = new Trip(long);
assert.ok(ok.land(stroke([], 'stable', 0, max)));
reload(ok, long);

const shared = store(dawn), one = new Trip(shared), two = new Trip(shared);
assert.ok(one.finish());
const committed = shared.raw;
assert.ok(two.restart());
assert.match(two.issue, /另一窗口/);
assert.ok(two.land(stroke([])));
assert.equal(shared.raw, committed);
assert.equal(shared.writes, 1);
const offline = store(dawn), last = new Trip(offline);
assert.ok(last.finish(false), 'Main ledger failed, keep night three recoverable after reload');
assert.equal(offline.raw, dawn);
assert.ok(new Trip(offline).dawn);
const denied = () => { throw Error('storage denied'); };
for (const storage of [null, denied, { getItem: denied }, { getItem: () => null, setItem: denied },
  { getItem: () => null, setItem: () => {} }]) {
  const a = new Trip(storage);
  for (let i = 0; i < 3; i++) {
    assert.ok(a.land(stroke(a.history)));
    if (i < 2) assert.ok(a.advance());
  }
  assert.match(a.issue, /仅在此窗口/);
  assert.ok(a.finish());
}
console.log('trip PASS', { damaged: damaged.length, max: max.length, coldReload: true,
  replay: true, redo: true, conflict: true, offline: true });
