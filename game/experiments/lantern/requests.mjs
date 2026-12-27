import { $, btn, face, ico } from '../last-ferry/src/ui.mjs';
import { quality, sailing, toPier } from '../last-ferry/src/passengers.mjs';
import { proposed, rawLines } from '../last-ferry/src/ledger.mjs';
import { cast, circle, stroke } from '../last-ferry/src/harbour.mjs';

// A passenger belongs to just this crossing, never to a save or an old ticket.
const passengers = new WeakMap();
const numbers = ['一', '二', '三'];
const wishes = ['去泡澡', '去买葱', '去上课', '去看戏', '去厂里', '赶早市'];
const tripName = n => '第' + numbers[n] + '趟';
const ride = (p, lines, i) => p.connection(lines, i, toPier[i]);
const crossing = (p, i) => p.docks[i].name + ' → ' + p.docks[toPier[i]].name;
const label = (p, path) => !path ? '没船' : path.length === 1 ? '直达' : p.docks[path[0].to].name + '换船';
const status = path => ['没船', '换船', '直达'][quality(path)];

// Use precisely the two choices offered at dawn, including rounding the track
// and checking the saved stop order. Passing both piers on different candidate
// trips does not make a connection. Only one new trip can be scheduled.
export function alternatives(p, now, trip, i) {
  if (!trip) return [];
  const slots = now.lines.length < 2 ? [now.lines.length] : [0, 1];
  return slots.flatMap(slot => {
    try {
      const lines = rawLines(p, proposed(p, now, trip, slot));
      return [{ slot, path: ride(p, lines, i), lines }];
    } catch {
      // A hand-drawn loop can become invalid after rounding. Do not promise
      // service for a route that cannot be stored.
      return [];
    }
  });
}

const best = list => list.reduce((a, b) => quality(b.path) > quality(a?.path) ? b : a, list[0]);

// Take just the ride phase of a direct journey, using the same clock as the
// passenger film. A shorter walk or missing boat never counts as a shortcut.
function aboard(p, lines, i, path) {
  if (path?.length !== 1) return null;
  return sailing({ p, lines, path: { [i]: path } }, i).phases.find(q => q.name === 'ride').duration;
}

const seconds = n => n.toFixed(1) + ' 秒';
const improvement = (old, next) => next != null && old - next >= .1 && seconds(old) !== seconds(next);
function fastest(p, choices, i) {
  let winner;
  for (const c of choices) {
    const time = aboard(p, c.lines, i, c.path);
    if (time != null && (!winner || time < winner.time)) winner = { ...c, time };
  }
  return winner ?? best(choices);
}

// Once all six people have a one-boat ride, look only for clear detours that
// can be shortened by holding still on the actual opening field. Test both
// directions, since the same patch can be on the wrong side of a reef.
export function fullService(p, now, lines, game) {
  const paths = toPier.map((to, i) => p.connection(lines, i, to));
  if (!paths.every(path => path?.length === 1)) return null;
  const time = paths.map((path, i) => aboard(p, lines, i, path));
  const { sim } = game ?? new p.Game(now.role, lines, now.home);
  const options = [];
  for (const i of p.residents.keys()) {
    const from = i, to = toPier[i], a = p.docks[from], b = p.docks[to];
    const dx = b.x - a.x, dy = b.y - a.y, distance = Math.hypot(dx, dy);
    // A half-second detour is visible in the film. Don't chase tiny gains
    // from a line that merely clips the edge of a pier.
    if (paths[i][0].len - distance < .5 * 155) continue;
    for (const pilot of [now.role, 1 - now.role]) for (const start of [from, to]) {
      const end = start === from ? to : from;
      const limit = p.maxLeg(pilot, 22);
      if (distance > limit + p.PIER) continue;
      let found;
      for (const u of [.5, .4, .6, .45, .55, .3, .7, .35, .65]) {
        for (const shift of [0, -6, 6, -12, 12]) {
          const patch = { x: Math.round(a.x + u * dx - shift * dy / distance),
            y: Math.round(a.y + u * dy + shift * dx / distance) };
          const count = sim.crystals.filter(s => s.hp > 0 &&
            Math.hypot(s.x - patch.x, s.y - patch.y) <= sim.stats.captureRadius).length;
          const range = p.maxLeg(pilot, count);
          if (range + p.PIER < distance) continue;
          const aim = p.course(pilot, start, patch, [], range);
          if (!aim.stops.some(s => s.id === end)) continue;
          const trip = p.detach(aim, start, pilot);
          const choice = fastest(p, alternatives(p, now, trip, i), i);
          if (choice?.time == null || time[i] - choice.time < .5) continue;
          found = { i, from: start, to: end, pilot, patch, will: 2, gain: time[i] - choice.time };
          options.push(found);
          break;
        }
        if (found) break;
      }
    }
  }
  options.sort((a, b) => Math.round(b.gain * 10) - Math.round(a.gain * 10) ||
    Number(b.from === now.home) - Number(a.from === now.home));
  return { time, plans: time.map((_, i) => options.find(c => c.i === i)), preferred: options[0]?.i ?? now.guest };
}

export function choosePassenger(p, now, lines, chosen, full = fullService(p, now, lines)) {
  if (p.residents[chosen]) return chosen;
  if (full) return full.preferred;
  const open = p.reachable(lines);
  const waiting = p.residents.map((_, i) => {
    const reachable = open.includes(i) || open.includes(toPier[i]);
    return { i, reachable, level: quality(ride(p, lines, i)) };
  });
  if (!p.snowy && now.night === 3 && !waiting[3].level && open.includes(3)) return 3;
  // Rotate ties between equally underserved neighbours as the timetable changes.
  const turn = i => (i + waiting.length - now.night % waiting.length) % waiting.length;
  return waiting.sort((a, b) => a.level - b.level || b.reachable - a.reachable || turn(a.i) - turn(b.i))[0].i;
}

// Look for short, clear approaches from an actual departure pier. A detour
// through a named pier is suggested only if Yun's real curved course gets there.
// This is a direction to try, never a substitute for the moving gold line.
export function approach(p, now, lines, i, full = fullService(p, now, lines)) {
  const was = quality(ride(p, lines, i));
  if (was === 2) return full?.plans[i] ?? null;
  const ends = [i, toPier[i]], open = p.reachable(lines), options = [];
  const offer = (from, to, pilot, bend) => {
    const via = bend == null ? [] : [p.docks[bend]];
    const plan = p.course(pilot, from, p.docks[to], via, p.maxLeg(pilot, 22));
    const at = plan.stops.findIndex(s => s.id === to);
    if (at < 0) return;
    const trip = p.detach({ ...plan, stops: plan.stops.slice(0, at + 1) }, from, pilot);
    const choices = alternatives(p, now, trip, i);
    const will = quality(best(choices)?.path);
    if (will <= was && (was || open.includes(to) || !choices.some(c => p.reachable(c.lines).includes(to)))) return;
    const cost = trip.track.len + (from === now.home ? 0 : 100) + (pilot === now.role ? 0 : 170)
      + (bend == null ? 0 : 120) - (will === 2 ? 100 : 0);
    options.push({ from, to, pilot, bend, will, cost });
  };
  for (const from of open) for (const to of ends) {
    if (from === to) continue;
    offer(from, to, now.role);
    if (now.role) offer(from, to, 0);
    if (ends.includes(from)) {
      for (const k of p.docks.keys()) if (!ends.includes(k)) offer(from, to, 1, k);
    }
  }
  return options.sort((a, b) => Number(!a.will) - Number(!b.will) || a.cost - b.cost)[0];
}

// Only mark a starting patch if the stars already within reach there would
// carry this boat to the suggested pier without a wake or a lucky spawn.
function startingPatch(p, g, plan) {
  if (!g.lines.length || plan?.from !== g.home || plan.pilot !== g.role || plan.bend != null) return;
  const a = p.docks[g.home], b = p.docks[plan.to];
  for (const u of [.5, .4, .6, .3, .7]) {
    const pt = { x: a.x + (b.x - a.x) * u, y: a.y + (b.y - a.y) * u };
    const count = g.sim.crystals.filter(s => s.hp > 0 &&
      Math.hypot(s.x - pt.x, s.y - pt.y) <= g.sim.stats.captureRadius).length;
    const route = p.course(g.role, g.home, pt, [], p.maxLeg(g.role, count));
    if (route.stops.some(s => s.id === plan.to)) return pt;
  }
}

function guidance(p, now, request) {
  const { i, plan, current } = request;
  const who = p.residents[i], pier = k => p.docks[k].name;
  if (request.full) {
    if (!plan) return '点乘客头像可以收灯，或继续自由开船';
    if (plan.pilot !== now.role) return '想抄近路？左上换' + p.people[plan.pilot].name + '，从' + pier(plan.from) + '开';
    if (plan.from !== now.home) return '想抄近路？右下选' + pier(plan.from) + '，开往' + pier(plan.to);
    return '想抄近路？按住蓝圈，等金线接上' + pier(plan.to);
  }
  if (current === 2) return who + '已直达，试试换线也保住这趟';
  if (!plan) return who + '想' + wishes[i] + '，试试沿绿浪借力';
  const { from, to, pilot, bend, will } = plan;
  const start = from === now.home ? '' : '右下选' + pier(from) + '，';
  if (pilot !== now.role) return '左上换' + p.people[pilot].name + '，从' + pier(from) +
    (bend == null ? '往' : '经' + pier(bend) + '去') + pier(to);
  const steer = bend == null ? '瞄准' : '经' + pier(bend) + '拐向';
  if (!will) return start + '先接通' + pier(to) + '，下晚再续一程';
  return start + steer + pier(to) + '，让' + who + (will === 2 ? '直达' : '换船');
}

export function withRequests(Night) {
  return class extends Night {
    readyHud() {
      this.request = null;
      if (!this.study) {
        const { a: { now }, g, p } = this;
        const pin = this.pin;
        if (pin && (pin.p !== p || pin.night !== now.night)) this.pin = null;
        const full = fullService(p, now, g.lines, g);
        const i = choosePassenger(p, now, g.lines, this.pin?.i, full);
        const plan = approach(p, now, g.lines, i, full);
        this.request = { i, full, current: quality(ride(p, g.lines, i)), plan };
        this.request.patch = full ? (plan?.from === g.home && plan.pilot === g.role ? plan.patch : null)
          : startingPatch(p, g, plan);
        if (this.request.patch) this.hint = this.request.patch;
        passengers.set(g, this.request);
        this.settled = [];
        this.steady = null;
      }
      super.readyHud();
    }

    render() {
      super.render();
      if (this.playing || this.study || !this.request || !this.a.options.hints) return;
      const { c, p, request: { i, patch, current } } = this;
      if (current === 2 && !patch) return;
      const dock = p.docks[i], sign = dock.x > 890 ? -1 : 1;
      const q = { x: dock.x + 75 * sign, y: dock.y - (dock.y < 160 ? 36 : 61) };
      stroke(c, [{ x: dock.x + 30 * sign, y: dock.y - 16 }, q], '#ffe5b8', 2);
      cast(c, i, q.x, q.y, this.scale < .71 ? 26 : 21, this.ang);
      if (patch && !this.keyboard) {
        circle(c, this.hint.x, this.hint.y, 24, '#a5f3f9', 2);
        circle(c, this.hint.x, this.hint.y, 29, '#a5f3f95c', 2);
      }
    }

    act(id) {
      if (this.request && !this.playing && !this.study) {
        const { p, g, request: { i, full } } = this;
        if (id === 'requests') {
          const choices = p.residents.map((name, k) => btn('follow.' + k,
            '<span class="row">' + face(k) + '<b>' + name + ' · ' + wishes[k] +
            '<small>' + crossing(p, k) + '</small></b></span><i>' +
            (full ? '船上 ' + seconds(full.time[k]) : label(p, ride(p, g.lines, k))) + '</i>',
            'option' + (i === k ? ' picked' : ''), 'aria-pressed="' + (i === k) + '"')).join('');
          this.a.panel('requests', full ? '六人都能直达了' : '等船的人', '<div class="request-list">' + choices + '</div>' +
            (full ? '<div class="endrow">' + btn('close', '再开一夜', 'secondary') +
              btn('ending', ico('moon') + '收灯', 'cta') + '</div>' :
              '<p>选一位，看看哪趟能载上他。今晚最多开三趟，只挑一趟排进早班。</p>'));
          return;
        }
        if (/^follow\.[0-5]$/.test(id) && this.a.sheet === 'requests') {
          this.pin = { i: +id.at(-1), p, night: this.a.now.night };
          this.a.close();
          this.begin();
          $('stage').focus({ preventScroll: true });
          return;
        }
      }
      super.act(id);
    }

    hudUpdate() {
      if (this.study || !this.request || this.stopped) return super.hudUpdate();
      const { request: { i }, a: { now, options }, p, g } = this;
      const tip = $('tip');
      if (!tip) return;
      if (!this.playing) {
        if (!$('request-person')) {
          const label = '<span><b>' + p.residents[i] + ico('down') + '</b><small>' + crossing(p, i) + '</small></span>';
          tip.parentElement.classList.add('with-request');
          tip.insertAdjacentHTML('beforebegin', btn('requests', face(i) + label, 'request-person',
            'id="request-person" title="等船的人 · 点这里换一位"'));
          const { plan, full } = this.request;
          const change = plan && (plan.pilot !== g.role ? 'swap' : plan.from !== g.home ? 'origin' : null);
          if (change) $('hud').querySelector('[data-a="' + change + '"]')?.classList.add('request-change');
          const fourth = !p.snowy && now.night === 3 ? '第四夜 · ' : '';
          const how = g.role ? '按住蓝星画弯，渡口亮了松手' : '按住蓝星拖动，渡口亮了松手';
          const headline = !full ? fourth + how : plan ? '六人直达 · ' + p.residents[i] + '船上 ' + seconds(full.time[i])
            : '六个人都能直达了，随时可以收灯';
          tip.innerHTML = '<span>' + headline + '<small>' + guidance(p, now, this.request) + '</small></span>';
        }
        tip.hidden = !options.hints;
        tip.parentElement.classList.toggle('no-guidance', !options.hints);
        return;
      }
      super.hudUpdate();
      let line = $('request-line');
      if (!line) {
        tip.parentElement.classList.add('with-request');
        tip.insertAdjacentHTML('beforebegin', '<div class="request-person">' + face(i) +
          '<span><b>' + p.residents[i] + ' · ' + p.docks[toPier[i]].name +
          '</b><small id="request-line"></small></span></div>');
        line = $('request-line');
      }
      const word = this.nextStep();
      if (line.textContent !== word) line.textContent = word;
      line.classList.toggle('mint', this.encourage);
    }

    nextStep() {
      const { g, p, a: { now, options }, request: { i, plan, current, full } } = this;
      const evaluate = trip => {
        const choices = alternatives(p, now, trip, i);
        return full ? fastest(p, choices, i) : best(choices);
      };
      this.encourage = false;
      // Wait for a steady opening, then withdraw it on the first invalid frame.
      // In particular, never invite another release while a boat is in flight.
      const aim = options.hints && this.on && !g.fuse && !g.voyage && g.mass >= 2 && this.activeAim();
      const pick = aim?.stops?.length && evaluate(p.detach(aim, g.origin, g.role));
      if (full ? plan && improvement(full.time[i], pick?.time) : quality(pick?.path) > current) {
        const key = status(pick.path);
        if (this.steady?.key !== key) this.steady = { key, t: g.t };
        if (g.t - this.steady.t >= 5) {
          this.encourage = true;
          return full ? '松手可省' + seconds(full.time[i] - pick.time) : '松手可' + key;
        }
      } else this.steady = null;

      while (this.settled.length < g.routes.length) this.settled.push(evaluate(g.routes[this.settled.length]));
      if (full) {
        const quickest = this.settled.reduce((n, candidate, j) => candidate?.time != null &&
          (n < 0 || candidate.time < this.settled[n].time) ? j : n, -1);
        if (quickest >= 0 && improvement(full.time[i], this.settled[quickest].time)) {
          this.encourage = true;
          return tripName(quickest) + '省' + seconds(full.time[i] - this.settled[quickest].time);
        }
        return '船上 ' + seconds(full.time[i]);
      }
      const saved = this.settled.findIndex(c => quality(c?.path) > current || quality(c?.path) === 2);
      if (saved >= 0) {
        const direct = this.settled.findIndex(c => quality(c?.path) === 2);
        const n = direct < 0 ? saved : direct;
        this.encourage = true;
        return tripName(n) + (current === 2 ? '仍' : '可') + status(this.settled[n].path);
      }
      if (!options.hints || !plan || !g.free || plan.pilot !== g.role) return crossing(p, i);
      if (g.origin === plan.from) return (plan.bend == null ? '瞄准' : '经' + p.docks[plan.bend].name + '去') + p.docks[plan.to].name;
      if (g.free > 1 && p.course(g.role, g.origin, p.docks[plan.from], [], p.maxLeg(g.role, 22))
        .stops.some(s => s.id === plan.from)) return '先靠' + p.docks[plan.from].name;
      return crossing(p, i);
    }
  };
}

// The stock shorthand hides intermediate stops on a long route. When two
// boats share both termini, identify the branch and who would lose a ride.
export function branchName(p, lines, n, after, passenger) {
  const a = lines[n], b = lines[1 - n];
  if (!a || !b || a.origin !== b.origin || a.ids.at(-1) !== b.ids.at(-1)) return;
  const pilot = p.people[a.role].name;
  if (a.ids.join() === b.ids.join()) {
    return pilot + '·' + (a.role === b.role ? Math.round(a.track.len) + '米' :
      p.docks[a.origin].name + '→' + p.docks[a.ids.at(-1)].name);
  }
  const special = a.ids.find(k => !b.ids.includes(k));
  const omitted = b.ids.find(k => !a.ids.includes(k));
  const branch = special != null ? '经' + p.docks[special].name : omitted != null ? '不经' + p.docks[omitted].name
    : '先到' + p.docks[a.ids.find((k, j) => k !== b.ids[j])].name;
  const losses = p.residents.flatMap((name, k) => {
    if (!after || k === passenger) return [];
    const next = ride(p, after, k);
    const loss = quality(ride(p, lines, k)) - quality(next);
    return loss > 0 ? [{ name, next, loss, waitsHere: k === special }] : [];
  }).sort((a, b) => b.loss - a.loss || quality(a.next) - quality(b.next) || b.waitsHere - a.waitsHere);
  const person = losses[0];
  return branch + '·' + (person ? person.name + status(person.next) : pilot);
}

export function withDispatch(Morning) {
  return class extends Morning {
    describe() {
      super.describe();
      const { p, run, trial, pick, a: { now } } = this;
      if (!run && !this.incoming && this.day.path.every(path => path?.length === 1)) {
        const time = aboard(p, this.day.lines, this.guest, this.day.path[this.guest]);
        $('beat').querySelector('em').textContent = '直达 · 船上 ' + seconds(time);
      }
      const { i, full } = passengers.get(run) ?? {};
      if (trial || i == null) return;
      // Keep the original recommended line and the first guest affected by a
      // loss. The passenger button takes the viewer back to tonight's rider.
      const choices = run.routes.map(trip => alternatives(p, now, trip, i));
      const trip = choices[pick];
      const outcome = (lines, path) => full && path?.length === 1
        ? seconds(aboard(p, lines, i, path)) : label(p, path);
      let title = p.residents[i];
      if (run.routes.length === 1) {
        title += ' · ' + (full ? '船上 ' : '') + outcome(this.before.lines, this.before.path[i]) +
          ' → ' + outcome(this.after.lines, this.after.path[i]);
      } else if (full) title = '<span>' + title + '<br><small>船上 ' + seconds(full.time[i]) + '</small></span>';
      const row = $('pencil').querySelector('.pick-label');
      row.querySelector('.ribbon')?.remove();
      row.classList.add('with-passenger');
      row.insertAdjacentHTML('afterbegin', btn('watchPassenger', face(i) + title + ico('right'), 'watch-passenger',
        'title="跟' + p.residents[i] + '上船，按住看明早"'));
      row.querySelectorAll('.tab').forEach((button, n) => {
        const next = full ? fastest(p, choices[n], i) : best(choices[n]);
        const text = next?.time != null ? seconds(next.time) : next?.path ? '可' + status(next.path) : '没船';
        button.insertAdjacentHTML('beforeend', '<small>' + text + '</small>');
      });
      $('slots').querySelectorAll('.slot span').forEach((span, n) => {
        const choice = trip.find(q => q.slot === n);
        const name = branchName(p, this.before.lines, n, choice?.lines, i);
        if (name) {
          const short = span.parentElement.querySelector('small');
          short.textContent = name;
          short.classList.add('branch-name');
          const full = p.lineName(this.before.lines[n]);
          span.parentElement.title = full;
          span.parentElement.setAttribute('aria-label', '停' + numbers[n] + '班，' + full + '，' + name +
            '，' + p.residents[i] + label(p, choice?.path));
        }
        span.classList.add('with-ride');
        span.insertAdjacentHTML('beforeend', '<b class="slot-ride">' + outcome(choice?.lines, choice?.path) + '</b>');
      });
    }

    act(id) {
      if (id !== 'watchPassenger') return super.act(id);
      const i = passengers.get(this.run)?.i;
      if (i != null && !this.trial && this.hold == null && !this.pausedAt) this.chooseGuest(i);
    }
  };
}
