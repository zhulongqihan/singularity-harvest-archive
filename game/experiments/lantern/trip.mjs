import { MAX_POINTS, p, preview, scene } from './sailing.mjs';

const KEY = 'singularity:lantern:crossings:1';
const LIMIT = 1024 * 1024;
const fresh = () => ({ history: Object.freeze([]), dawn: false, finished: false, role: 0 });
const record = ({ points, role, line, dest, route, hits }) => ({ points, role, line, dest, route, hits });
const conflict = '另一窗口已改过存档';

// Walk the known, bounded result. Object key order is irrelevant, array order matters.
function matches(value, expected) {
  if (value === expected) return true;
  if (!value || !expected || typeof value !== 'object' || typeof expected !== 'object' ||
      Array.isArray(value) !== Array.isArray(expected)) return false;
  const keys = Object.keys(expected);
  return keys.length === Object.keys(value).length &&
    keys.every(k => Object.hasOwn(value, k) && matches(value[k], expected[k]));
}

function freeze(value) {
  if (value && typeof value === 'object') {
    for (const item of Object.values(value)) freeze(item);
    Object.freeze(value);
  }
  return value;
}

function validRole(s, role) {
  return role === s.defaultRole || (s.night === 3 && (role === 0 || role === 1));
}

// Always play each stroke against the actual preceding wake. Only keep preview's
// own output in memory, so a stored hit count or a caller's track cannot win a night.
function replay(history, run) {
  const s = scene(history);
  if (!validRole(s, run.role) || !Array.isArray(run.points) ||
      run.points.length < 2 || run.points.length > MAX_POINTS) throw Error();
  const points = Array.from(run.points, ({ x, y }) => ({ x, y }));
  const result = { ...preview(s, points, run.role), points };
  if (!result.ok || !matches(run, record(result)) || !p.revive(result.line)) throw Error();
  return freeze(result);
}

function restore(data) {
  const { runs, dawn, finished, role } = data;
  if (Object.keys(data).length !== 5 || !Array.isArray(runs) || runs.length > 3 ||
      typeof dawn !== 'boolean' || typeof finished !== 'boolean' ||
      (dawn ? !runs.length || finished : finished !== (runs.length === 3))) throw Error();
  const history = [];
  for (const run of runs) history.push(replay(history, run));
  if (dawn || finished ? role !== history.at(-1).role : !validRole(scene(history), role)) throw Error();
  return { history: Object.freeze(history), dawn, finished, role };
}

export class Trip {
  #data = fresh();
  #storage;
  #base;
  issue = '';

  constructor(storage = () => globalThis.localStorage) {
    try {
      this.#storage = typeof storage === 'function' ? storage() : storage;
      this.#base = this.#storage.getItem(KEY);
    } catch {
      this.#disable('无法读取存档');
      return;
    }
    if (this.#base === null) return;
    try {
      if (typeof this.#base !== 'string' || this.#base.length > LIMIT) throw Error();
      const data = JSON.parse(this.#base);
      if (data?.v !== 1) this.#disable('存档版本不符');
      else this.#data = restore(data);
    } catch {
      this.#disable('存档损坏，已保留原件');
    }
  }

  get history() { return this.#data.history; }
  get dawn() { return this.#data.dawn; }
  get finished() { return this.#data.finished; }
  get role() { return this.#data.role; }

  #disable(reason) {
    this.#storage = null;
    this.#base = null;
    this.issue = reason + '，进度仅在此窗口有效。';
  }

  // Check again before a handoff changes the separate free-sailing ledger.
  canSave() {
    if (!this.#storage) return false;
    try {
      if (this.#storage.getItem(KEY) !== this.#base) this.#disable(conflict);
    } catch {
      this.#disable('无法读取存档');
    }
    return !!this.#storage;
  }

  // A successful move still counts in this window when storage is unavailable.
  #commit(next) {
    this.#data = next;
    if (!this.#storage) return true;
    const { history, dawn, finished, role } = next;
    const raw = JSON.stringify({ v: 1, runs: history.map(record), dawn, finished, role });
    if (!this.canSave()) return true;
    try {
      if (raw !== this.#base) {
        this.#storage.setItem(KEY, raw);
        if (this.#storage.getItem(KEY) !== raw) this.#disable('未能保存进度');
        else this.#base = raw;
      }
    } catch {
      this.#disable('无法写入存档');
    }
    return true;
  }

  land(history) {
    // On a retry the old landing remains recoverable until a new stroke succeeds.
    const count = this.history.length - Number(this.dawn);
    if (this.finished || !Array.isArray(history) || history.length !== count + 1) return false;
    const prior = this.history.slice(0, count);
    try {
      if (history.at(-1)?.ok !== true || !prior.every((r, i) =>
        history[i]?.ok === true && matches(record(history[i]), record(r)))) return false;
      const run = replay(prior, record(history.at(-1)));
      return this.#commit({ history: Object.freeze([...prior, run]), dawn: true, finished: false, role: run.role });
    } catch {
      return false;
    }
  }

  advance() {
    if (!this.dawn || this.history.length >= 3) return false;
    return this.#commit({ ...this.#data, dawn: false, role: scene(this.history).defaultRole });
  }

  setRole(role) {
    if (this.finished || this.dawn || role === this.role || !validRole(scene(this.history), role)) return false;
    return this.#commit({ ...this.#data, role });
  }

  finish(saved = true) {
    if (!this.dawn || this.history.length !== 3) return false;
    if (!saved && !this.issue) this.#disable('临江班次未保存');
    return this.#commit({ ...this.#data, dawn: false, finished: true });
  }

  restart() {
    if (!this.history.length) return false;
    return this.#commit(fresh());
  }
}
