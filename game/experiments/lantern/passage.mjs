import { $, toast } from '../last-ferry/src/ui.mjs';
import { W, H, clamp, copy, distance, point, smooth } from '../last-ferry/src/field.mjs';
import { p, scene, guides, preview, landingStroke, MAX_POINTS } from './sailing.mjs';
import { River } from './river.mjs';
import { PassageUI } from './passage-ui.mjs';

const directions = {
  ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1],
  KeyA: [-1, 0], KeyD: [1, 0], KeyW: [0, -1], KeyS: [0, 1],
};
const keyboard = Symbol('keyboard');
const focus = () => $('stage').focus({ preventScroll: true });
const position = (x, y) => point(+clamp(x, 0, W).toFixed(2), +clamp(y, 0, H).toFixed(2));

export class Passage {
  constructor(app) {
    this.a = app;
    this.ui = new PassageUI(app);
    this.canvas = this.ui.canvas;
    this.keys = new Set();
    this.hold = null;
    const events = {
      pointerdown: 'down', pointermove: 'move', pointerup: 'up',
      pointercancel: 'lost', lostpointercapture: 'lost',
    };
    for (const [event, method] of Object.entries(events)) {
      this.canvas.addEventListener(event, e => this[method](e));
    }
    // A second tap on the old morning button may now land on open water.
    // Record just the pointer click, not keyboard or assistive activation.
    for (const id of ['advance', 'redo']) {
      $(id).addEventListener('click', e => {
        this.lastButton = e.detail ? {x: e.clientX, y: e.clientY, time: e.timeStamp} : null;
      });
    }
  }

  get active() { return this.a.view === this && !this.a.sheet && !!this.f; }

  begin() {
    this.river ??= new River(this.canvas);
    const { history, dawn, role } = this.a.trip;
    this.setup(dawn ? history.slice(0, -1) : history, role, dawn ? history.at(-1) : null);
  }

  setup(history, role, landed = null) {
    this.release();
    const s = scene(history);
    this.f = {
      scene: s, history, phase: landed ? 'dawn' : 'ready', t: 0, age: 0,
      role: landed?.role ?? (s.night === 3 ? role : s.defaultRole),
      plan: landed, points: landed?.points ?? [], other: null, guest: null,
      progress: landed ? 1 : 0, ship: null, cursor: null, guide: null, guideName: null,
      reviewing: false, reason: '', light: this.a.options.light, still: this.a.options.still,
    };
    if (landed) this.compare();
    this.refresh(true);
    focus();
  }

  refresh(layout = false) {
    this.ui.show(this.f);
    if (layout) {
      this.vertical = this.ui.resize();
      this.river.resize(this.vertical, this.f.light);
      this.river.paint(this.f);
    }
  }

  audioIcon() { this.ui.audioIcon(); }

  options() {
    if (!this.f) return;
    this.f.light = this.a.options.light;
    this.f.still = this.a.options.still;
    this.refresh(true);
  }

  resize() {
    if (!this.f) return;
    // Never join a portrait stroke to the same pointer in landscape.
    if (this.hold !== null) this.suspend();
    this.refresh(true);
  }

  release() {
    const id = this.hold;
    this.hold = null;
    this.hand = null;
    this.keys.clear();
    if (typeof id === 'number' && this.canvas.hasPointerCapture(id)) {
      this.canvas.releasePointerCapture(id);
    }
    this.a.audio.silence();
  }

  leave() {
    this.release();
    this.lastButton = null;
    this.f = null;
  }

  clearStroke() {
    Object.assign(this.f, {
      phase: 'ready', age: 0, points: [], cursor: null, plan: null, other: null,
      guest: null, reason: '',
    });
  }

  suspend() {
    this.release();
    if (this.f?.phase !== 'draw') return;
    this.clearStroke();
    this.refresh();
  }

  location(e) {
    const r = this.canvas.getBoundingClientRect();
    const x = (e.clientX - r.left) / r.width, y = (e.clientY - r.top) / r.height;
    return this.vertical ? position(y * W, (1 - x) * H) : position(x * W, y * H);
  }

  down(e) {
    if (!this.active || !e.isPrimary || e.button !== 0 || this.hold !== null) return;
    if (!['ready', 'miss'].includes(this.f.phase)) return;
    e.preventDefault();
    focus();
    const q = this.location(e);
    const prior = this.lastButton;
    this.lastButton = null;
    if (distance(q, p.docks[this.f.scene.origin]) > this.f.scene.startRadius) {
      if (prior && e.timeStamp - prior.time < 450 &&
          Math.hypot(e.clientX - prior.x, e.clientY - prior.y) <= 18) return;
      this.f.points = [q];
      this.miss(preview(this.f.scene, [q], this.f.role));
      return;
    }
    this.canvas.setPointerCapture(e.pointerId);
    this.start(e.pointerId, q);
  }

  move(e) {
    if (e.pointerId !== this.hold || !this.active) return;
    this.add(this.location(e));
  }

  up(e) {
    if (e.pointerId !== this.hold) return;
    if (!this.active) return this.suspend();
    this.finish(this.location(e));
  }

  lost(e) { if (e.pointerId === this.hold) this.suspend(); }

  start(id, q) {
    this.hold = id;
    this.hand = [q];
    Object.assign(this.f, { phase: 'draw', age: 0, points: this.hand, cursor: q, reason: '' });
    this.predict();
  }

  add(q, final = false) {
    const f = this.f;
    f.cursor = q;
    const gap = distance(this.hand.at(-1), q);
    if (gap < (final ? .001 : 5)) return;
    if (this.hand.length >= MAX_POINTS) {
      this.release();
      this.miss(null, '这一笔太长，从厂门重画。');
      return;
    }
    this.hand.push(q);
    // Retain the hand itself so leaving a roof removes the provisional snap.
    // The two previews, actual launch and cold replay all use f.points.
    f.points = landingStroke(f.scene, this.hand, this.vertical);
    this.predict();
  }

  compare() {
    const f = this.f;
    f.other = f.scene.night === 3 ? preview(f.scene, f.points, 1 - f.role) : null;
    f.guest = f.plan?.ok ? (f.scene.night === 2 && f.plan.line.ids.includes(4) ? 4 : 3) : null;
  }

  predict() {
    const f = this.f;
    f.plan = preview(f.scene, f.points, f.role);
    this.compare();
    this.sound();
    this.refresh();
  }

  sound(...events) {
    const f = this.f;
    this.a.audio.play({ events, sim: {
      charging: f.phase === 'draw', chargeTime: f.age, effectiveCaptured: f.plan?.hits.length ?? 0,
    } });
  }

  miss(plan, reason = plan.reason) {
    Object.assign(this.f, {
      phase: 'miss', age: 0, plan, other: null, guest: null, cursor: null, reason,
    });
    this.sound({ type: 'shatter', value: 1 });
    this.refresh();
  }

  finish(q) {
    this.add(q, true);
    if (this.f.phase !== 'draw') return;
    this.release();
    if (this.f.plan.ok) this.sail(false);
    else this.miss(this.f.plan);
  }

  sail(reviewing) {
    const f = this.f;
    Object.assign(f, {
      phase: 'sail', progress: 0, age: 0, reviewing, ship: null,
      cursor: f.points.at(-1), guide: null, guideName: null,
    });
    this.sound({ type: 'collapse', value: f.plan.hits.length });
    this.refresh(reviewing);
  }

  travel() {
    const f = this.f, { plan } = f, { track } = plan;
    const speed = f.role ? 365 : 445;
    const u = clamp((f.age - .19) * speed / track.len, 0, 1);
    const before = track.len * f.progress;
    f.progress = u * .62 + smooth(u) * .38;
    const d = f.progress * track.len, q = p.at(track, d);
    f.ship = { x: q.x, y: q.y, dir: q.v };
    const effects = [];
    for (const hit of plan.hitAt) if (before < hit && d >= hit) effects.push({ type: 'collect', value: 1 });
    for (const [i, stop] of plan.stops.entries()) {
      if (before < stop.d && d >= stop.d) effects.push({ type: 'dock', stop: i + 1 });
    }
    if (effects.length) this.sound(...effects);
    if (u < 1) return;
    // Commit at the dock only. A redraw holds the old morning in storage
    // until it succeeds. Replay traverses these same vertices without writing.
    if (!f.reviewing && !this.a.trip.land([...f.history, { ...plan, points: f.points }])) {
      this.begin();
      toast('未能记下这一趟，之前的航迹仍在。');
      return;
    }
    Object.assign(f, { phase: 'dawn', reviewing: false, age: 0, cursor: null });
    this.refresh(true);
  }

  frame(dt) {
    if (!this.active) return;
    const f = this.f;
    f.t += dt;
    f.age += dt;
    if (this.hold === keyboard) this.steer(dt);
    if (f.phase === 'sail') this.travel();
    if (f === this.f) this.river.paint(f);
  }

  swap() {
    const f = this.f;
    if (f.scene.night !== 3 || !['ready', 'miss', 'draw'].includes(f.phase)) return;
    f.role = 1 - f.role;
    if (f.phase === 'draw') this.predict();
    else {
      // A pilot selected while redrawing is still provisional.
      if (!this.a.trip.dawn) this.a.trip.setRole(f.role);
      this.clearStroke();
      this.refresh();
    }
    this.a.audio.ring(1);
  }

  guide() {
    const f = this.f;
    if (f.phase === 'sail' || f.phase === 'dawn') return;
    if (f.phase === 'miss') this.clearStroke();
    f.guideName = f.guideName === 'stable' ? null
      : f.scene.night === 1 || f.guideName === 'adventure' ? 'stable' : 'adventure';
    f.guide = f.guideName ? guides(f.scene)[f.guideName] : null;
    this.refresh();
  }

  act(id) {
    if (!this.active) return;
    const f = this.f;
    focus();
    if (id === 'switch-pilot') return this.swap();
    if (id === 'guide') return this.guide();
    if (f.phase !== 'dawn') return;
    if (id === 'redo') return this.setup(f.history, f.role);
    if (id === 'review') return this.sail(true);
    if (id === 'advance') {
      if (f.scene.night === 3) return this.a.handoff();
      this.a.trip.advance();
      this.begin();
    }
  }

  steer(dt) {
    let x = 0, y = 0;
    for (const code of this.keys) {
      const dir = directions[code];
      if (dir) { x += dir[0]; y += dir[1]; }
    }
    if (x === 0 && y === 0) return;
    if (this.vertical) [x, y] = [y, -x];
    const slow = this.keys.has('ShiftLeft') || this.keys.has('ShiftRight');
    const step = dt * (slow ? 115 : 330) / Math.hypot(x, y);
    const q = this.f.cursor;
    this.add(position(q.x + x * step, q.y + y * step));
  }

  key(e) {
    const k = e.code, f = this.f;
    if (directions[k] || k === 'ShiftLeft' || k === 'ShiftRight') {
      if (directions[k]) e.preventDefault();
      if (this.hold === null || this.hold === keyboard) this.keys.add(k);
      return;
    }
    if (k === 'Space') e.preventDefault();
    if (e.repeat) return;
    if (k === 'Escape') {
      if (this.hold !== null) this.suspend();
      else this.a.action('home');
      return;
    }
    if (k === 'Space' && this.hold === null && ['ready', 'miss'].includes(f.phase)) {
      focus();
      this.start(keyboard, copy(p.docks[f.scene.origin]));
      return;
    }
    const command = { KeyQ: 'switch-pilot', KeyH: 'guide', KeyR: 'redo', Enter: 'advance', Space: 'review' }[k];
    if (command) {
      e.preventDefault();
      this.act(command);
    }
  }

  upKey(e) {
    this.keys.delete(e.code);
    if (e.code !== 'Space' || this.hold !== keyboard) return;
    if (this.active) this.finish(this.f.cursor);
    else this.suspend();
  }
}
