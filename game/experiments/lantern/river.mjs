import { makeAccretionPlate } from '../../src/render/accretion.ts';
import { W, H, TAU, clamp, distance, smooth, toward } from '../last-ferry/src/field.mjs';
import {
  backdrop, boat, cast, circle, cream, ferry, glow, ink, jade, shoreline,
  stroke, textAt
} from '../last-ferry/src/harbour.mjs';
import { p } from './sailing.mjs';

const colors = ['#ffc673', '#75f4d7'];
const blue = '#64ddff', gold = '#ffcf78', coral = '#ff946a';
const wave = Math.sin, rad = Math.PI / 2;

// Render everything in simulation coordinates. Reflections, text and figures
// share a screen-space up vector even when the river runs down a phone screen.
function upright(c, q, a) {
  c.save();
  c.translate(q.x, q.y);
  if (a) c.rotate(a);
}

function oval(c, x, y, w, h, color, line = 1.5, start = 0, end = TAU) {
  c.beginPath();
  c.ellipse(x, y, w, h, 0, start, end);
  c.strokeStyle = color;
  c.lineWidth = line;
  c.stroke();
}

function tile(w, h, paint) {
  const art = document.createElement('canvas');
  art.width = w;
  art.height = h;
  const c = art.getContext('2d');
  c.imageSmoothingQuality = 'high';
  paint(c);
  return art;
}

// Use the same relativistic disk as the arcade game. At river scale the disk
// never fills the screen, so keep only the smaller plate between frames.
let disk;
function accretion() {
  return disk ??= tile(420, 279, c => {
    const plate = makeAccretionPlate();
    c.drawImage(plate, 0, 0, 420, 279);
    c.globalCompositeOperation = 'lighter';
    c.globalAlpha = .36;
    c.filter = 'blur(2px)';
    c.drawImage(plate, 0, 0, 420, 279);
  });
}

const starArt = () => tile(288, 288, c => {
  c.scale(2, 2);
  c.translate(72, 72);
  glow(c, 0, 0, 72, '#0087ff', .86);
  glow(c, 0, 0, 41, '#40dfff', .78);
  // Five beveled points, including a brighter facet facing the town.
  const tips = Array.from({ length: 10 }, (_, i) => {
    const a = i * TAU / 10 - rad, r = i % 2 ? 9.2 : 21;
    return { x: r * Math.cos(a), y: r * wave(a) };
  });
  const outline = [...tips, tips[0]];
  stroke(c, outline, '#063c68', 4.8);
  for (let i = 0; i < 10; ++i) {
    c.beginPath();
    c.moveTo(0, 0);
    c.lineTo(tips[i].x, tips[i].y);
    c.lineTo(outline[i + 1].x, outline[i + 1].y);
    c.closePath();
    c.fillStyle = i % 2 ? '#149eff' : '#8df9ff';
    c.fill();
  }
  stroke(c, outline, '#c8fdff', 2.25);
  glow(c, 0, -1, 13, '#deffff', .94);
  circle(c, 0, -1, 3.5, '#fffef0');
});

function reflection(c, t, n, intensity) {
  c.save();
  c.globalAlpha *= intensity;
  glow(c, 0, 20, 60, '#f58535', .23);
  for (let i = 0; i < 17; i++) {
    const u = i / 17, s = t * 1.7 + 7 * i + n;
    const x = 18 * wave(s * .4) + 12 * wave(43 * i + n);
    const y = 9 + i * 4.1 + 2 * wave(s);
    c.globalAlpha = intensity * (.45 + .28 * wave(s)) * (1 - u);
    c.fillStyle = i % 3 ? '#ffc169' : '#fff3b3';
    c.fillRect(x - 8, y, 10 + 6 * wave(s) + (1 - u) * 13, 1.1 + .55 * wave(s * .8));
  }
  c.restore();
}

// A dark lens before the first landing, a sweeping beam afterwards. The
// offset refers to the painted lantern room in cell 3 of piers.webp.
function beacon(c, size, t, power, daylight) {
  c.save();
  c.translate(-.056 * size, 4 - .742 * size);
  if (power < .15) circle(c, 0, 0, size * .066, '#1e242dce');
  if (power > 0) {
    c.rotate(.08 + .145 * wave(.85 * t));
    c.globalAlpha *= power * (1 - .79 * daylight);
    const length = 285 + wave(t * .85) * 54;
    const g = c.createLinearGradient(0, 0, -length, 0);
    g.addColorStop(0, '#fff9c8dd');
    g.addColorStop(.18, '#ffe49d56');
    g.addColorStop(1, '#ffdf9000');
    c.fillStyle = g;
    c.beginPath();
    c.moveTo(0, -4);
    c.lineTo(-length, -46);
    c.lineTo(-length, 42);
    c.lineTo(0, 4);
    c.fill();
    glow(c, 0, 0, 69, '#ff962e', .95);
    glow(c, 0, 0, 29, '#ffe99a');
    circle(c, 0, 0, 5.5, '#fffbd8');
  }
  c.restore();
}

function waves(c, t, daylight, light) {
  c.save();
  for (let i = 0; i < (light ? 32 : 110); i++) {
    const phase = t * (.76 + i % 5 * .09) + i * 37.73;
    const x = (797 * i + 37) % W + 7 * wave(phase * .57);
    const y = (239 * i + 41) % H + wave(phase);
    const a = Math.max(0, wave(phase));
    if (!a) continue;
    c.globalAlpha = a * a * (.13 + daylight * .09);
    c.fillStyle = i % 7 ? '#adebf9' : '#ffdc8e';
    c.fillRect(x, y, (4 + (i % 16)) * a, 1.3);
    c.fillRect(x - 5, y + 3, 5 * a, 1);
  }
  c.restore();
}

function wake(c, line, i, t, dim) {
  const w = p.regular(line, i, t * 40);
  c.save();
  if (dim) c.globalAlpha = .5;
  stroke(c, line.track.pts, '#47ccbe32', 19);
  stroke(c, line.track.pts, '#84e8d891', 2.6, [7, 11], -t * 10);
  stroke(c, w.tail.pts, '#4cf3d244', 19);
  for (let d = 30; d < w.tail.len; d += 22) {
    const q = p.at(w.tail, d);
    c.save();
    c.translate(q.x, q.y);
    c.rotate(Math.atan2(q.v.y, q.v.x));
    c.globalAlpha *= 1 - d / 200;
    stroke(c, [{ x: 6, y: -9 }, { x: 0, y: 0 }, { x: 6, y: 9 }], '#befff1', 2.6);
    c.restore();
  }
  boat(c, w, line.role, 71, .93);
  c.restore();
}

function spray(c, track, d, t, light) {
  if (d <= 0) return;
  c.save();
  for (const side of [1, -1]) {
    const edge = [];
    for (let i = 2; i < Math.min(d, 174); i += light ? 14 : 6) {
      const q = p.at(track, d - i);
      const s = side * (7 + 2 * Math.sqrt(i) + 2 * wave(i * .08 - t * 8));
      const x = q.x + q.v.y * s, y = q.y - q.v.x * s;
      edge.push({ x, y });
      c.globalAlpha = (1 - i / 175) * .85;
      circle(c, x, y, 1.45 + wave(i * 4.7 + t * 9), '#c2f8ff');
    }
    c.globalAlpha = .48;
    stroke(c, edge, '#8be5f7', 1.8, [9, 7], t * 17);
  }
  c.restore();
}

function crossing(c, frame, t) {
  const { phase, plan, other, points, guide, role, progress } = frame;
  const draw = phase === 'draw', miss = phase === 'miss';
  const color = colors[role];
  if (guide?.length && (draw || miss || phase === 'ready')) {
    stroke(c, guide, '#05151de0', 7, [7, 12]);
    stroke(c, guide, '#edffea', 3.6, [7, 12], -t * 36);
  }
  if (!plan?.track || phase === 'ready') return;
  const tr = plan.track;
  if (draw && !role && points?.length > 1) {
    stroke(c, points, '#b9d8ed8c', 2, [2, 7]);
  }
  if (other?.track?.len && (draw || phase === 'dawn')) {
    const line = other.track.pts;
    stroke(c, line, '#031927ad', 7, [11, 9]);
    stroke(c, line, colors[other.role] + 'bc', 3.8, [11, 9], -t * 13);
    const end = line.at(-1);
    circle(c, end.x, end.y, 10, colors[other.role], 2.4);
  }
  const bad = miss || plan.why === 'shoal' || plan.why === 'bank';
  const strokeColor = bad ? coral : color;
  const live = phase === 'sail' ? p.sub(tr, 0, tr.len * progress) : tr.pts;
  if (phase === 'sail') {
    stroke(c, tr.pts, color + '8e', 3.2, [8, 9], -t * 34);
  }
  stroke(c, live, strokeColor + '38', 18);
  stroke(c, live, '#04141dbb', 8.2);
  stroke(c, live, strokeColor, 5.2);
  if (!bad) stroke(c, live, '#fff7d9', 2.1, [8, 32], -t * 65);
  if (phase === 'sail') spray(c, tr, tr.len * progress, t, frame.light);
  if (bad && tr.len > 0) {
    const end = tr.pts.at(-1);
    circle(c, end.x, end.y, 15, '#441e19');
    for (const i of [1, -1]) {
      stroke(c, [{ x: end.x - 7, y: end.y - i * 7 }, { x: end.x + 7, y: end.y + i * 7 }], '#ffd1a4', 3);
    }
  }
}

function pin(c, q, a, sprite, t, i, scale) {
  upright(c, q, a);
  const s = scale * (1 + .06 * wave(3 * t + i * 2));
  c.scale(s, s);
  oval(c, 0, 20, 28, 6, '#78ebffa1', 1.6);
  oval(c, 0, 20, 38, 10, '#64dcff70', 1.2, .06, 2.5);
  c.translate(0, -1 + 2.2 * wave(t * 2 + i));
  c.drawImage(sprite, -72, -72, 144, 144);
  c.restore();
}

function whirl(c, disk, q, a, time, count, light, radius) {
  upright(c, q, a);
  const size = 15 + Math.min(count, 4) * 1.1;
  c.scale(radius, radius);
  glow(c, 0, 0, 92, '#169ec5', .46);
  c.drawImage(disk, -size * 6.3, -size * 4.18, size * 12.6, size * 8.36);
  c.rotate(-.25);
  oval(c, 0, 0, size, size, '#fff1c4', 1.1);
  for (let i = 0; i < (light ? 8 : 25); ++i) {
    const u = (time * (.36 + i % 3 * .08) + i * .618034) % 1;
    const r = size * 1.08 + 55 * (1 - u) ** 2;
    const start = i * 2.4 + u * u * 5.1 + time * .4;
    c.globalAlpha = .22 + .67 * u;
    oval(c, 0, 0, r, r * .69 + 4, i % 5 ? blue : gold, .91 + .8 * u, start, start + .05 + u * u * .48);
  }
  c.restore();
}

function shock(c, q, t, cold, light) {
  const radius = 7 + 103 * Math.sqrt(t);
  c.save();
  c.globalAlpha = (1 - t) ** 1.2;
  glow(c, q.x, q.y, radius * 1.3, cold ? blue : gold, .42);
  circle(c, q.x, q.y, radius, cold ? blue : '#ffedb5', 4 - 2 * t);
  circle(c, q.x, q.y, radius * .8, '#dffefa', 1.3);
  for (let i = 0; i < (light ? 11 : 30); i++) {
    const phi = i * 2.4 + t * .66;
    const d = radius * (1 + .39 * wave(i * 25.3));
    const x = q.x + d * Math.cos(phi), y = q.y + d * wave(phi);
    circle(c, x, y, 2 + wave(i * 6), i % 3 || cold ? '#b2f6ff' : gold);
  }
  c.restore();
}

function shoals(c, frame, a, zoom, t) {
  const { scene, plan, phase } = frame;
  if (phase === 'dawn') return;
  const hit = plan?.why === 'shoal' && plan.track.pts.at(-1);
  for (const [i, [x, y, r]] of (scene.reefs ?? p.reefs).entries()) {
    const near = hit && distance(hit, { x, y }) < r + 5;
    c.save();
    c.setLineDash([5, 6]);
    c.lineDashOffset = -t * 4;
    circle(c, x, y, r, near ? '#ff8359' : '#ffae7869', near ? 4 : 1.5);
    c.restore();
    if (near || (!i && !hit && (scene.night === 2 || phase === 'miss'))) {
      upright(c, { x, y }, a);
      textAt(c, 0, (a ? 1 : -1) * (r + 20), '浅滩', 19 * zoom, near ? '#ffc4a0' : '#f3b692');
      c.restore();
    }
  }
}

function dock(c, frame, i, a, t, day) {
  const { scene, plan, phase, progress } = frame;
  const q = p.docks[i], origin = i === scene.origin, target = scene.targets.includes(i);
  const initial = origin || scene.wakes.some(line => line.ids.includes(i));
  const stop = plan?.stops?.find(s => s.id === i);
  const at = plan?.track?.len ? progress * plan.track.len : 0;
  const remaining = stop ? stop.d - at : Infinity;
  const arrived = phase === 'dawn' || (phase === 'sail' && remaining <= (target ? scene.dockRadius : 0));
  const served = arrived && (plan?.line?.ids.includes(i) || plan?.dest === i);
  const predicted = phase === 'draw' && plan?.ok && plan.dest === i;
  const lit = initial || served;
  const size = origin ? (a ? 95 : 119) : target ? 124 : 94;
  const k = size / (i === 3 ? 90 : 94);
  const strength = lit ? 1 : predicted ? .93 : target ? .78 : .55;
  upright(c, q, a);
  if (!frame.light) reflection(c, t, i, lit ? .78 : .23);
  if (target && phase !== 'dawn') {
    const r = scene.dockRadius ?? p.PIER;
    if (!served) {
      c.setLineDash([14, 6]);
      c.lineDashOffset = -t * 12;
      circle(c, 0, 0, r, predicted ? '#ffe8a3' : '#ffc469bf', predicted ? 3.4 : 2.2);
      c.setLineDash([]);
      circle(c, 0, 0, r, '#ffc57513');
    }
  }
  c.restore();
  shoreline(c, p, i, a, strength, !!(served || predicted || origin), k);
  upright(c, q, a);
  if (i === 3) beacon(c, size, t, lit ? 1 : predicted ? .39 : 0, day);
  if (phase === 'sail' && served && stop && !frame.still) {
    const u = clamp((at - stop.d) / 155, 0, 1);
    c.globalAlpha = 1 - u;
    oval(c, 0, 6, 46 + 65 * u, 13 + u * 23, '#fff1af', 2);
  }
  c.restore();
}

function label(c, frame, i, a, zoom) {
  const { scene, plan, phase } = frame;
  const q = p.docks[i], start = scene.origin === i, target = scene.targets.includes(i);
  const home = start && (phase === 'ready' || phase === 'miss');
  const lit = plan?.ok && plan.dest === i;
  const main = start || target;
  const size = Math.round((main ? 24 : 19) * zoom);
  const color = lit || target ? '#ffda8a' : start ? cream : '#d0e0dd';
  upright(c, q, a);
  // Leave clear water under the school star and the branch of the old wake.
  let x = 0, y = target ? 72 : start ? 57 : 32;
  if (i === 4) { x = a ? 78 : -79; y = -24; }
  if (i === 1 && a) { x = -77; y = -12; }
  if (i === 2 && !a && scene.night === 3) { x = -47; y = 35; }
  if (i === 2 && a) { x = 74; y = -16; }
  if (i === 5) y = 67;
  if (home || (lit && phase === 'draw') || (target && scene.night === 1 && phase === 'ready')) {
    const hint = home ? '按住船' : '松手';
    const gap = size * (hint.length * .5 + .48);
    textAt(c, -gap, y, q.name, size, color);
    textAt(c, size * 1.36, y, hint, size, home ? jade : cream);
    circle(c, size - gap + size * .39, y, 2.5, gold);
  } else textAt(c, x, y, q.name, size, color);
  c.restore();
}

function passenger(c, frame, a, zoom) {
  const { guest, plan, phase, progress, still, age } = frame;
  if (guest == null || !plan?.ok || plan.dest == null) return;
  const stop = plan.stops.find(s => s.id === guest);
  const port = stop?.id ?? plan.dest;
  const delta = progress - (stop ? stop.d / plan.track.len : 1);
  const alpha = phase === 'dawn' ? 1 : phase === 'sail' && !still ? smooth(1 + delta / .11) : 0;
  if (!alpha) return;
  upright(c, p.docks[port], a);
  c.globalAlpha = alpha;
  const facing = (!a && port === 3) || (a && port === 4) ? -1 : 1;
  const x = 104 * facing, y = -58 - 8 * (1 - alpha), r = 32 * Math.sqrt(zoom);
  const stem = [{ x: 40 * facing, y: 10 }, { x, y }];
  stroke(c, stem, ink, 4);
  stroke(c, stem, cream, 1.8);
  circle(c, stem[0].x, stem[0].y, 4.6, cream);
  if (!still && phase === 'dawn' && age < 1) glow(c, x, y, 78, gold, wave(Math.PI * age));
  cast(c, guest, x, y, r);
  c.restore();
}

export class River {
  constructor(canvas) {
    this.canvas = canvas;
    this.c = canvas.getContext('2d', { alpha: false });
    this.star = starArt();
    this.disk = accretion();
    this.collected = new Map();
    this.resize(false, false);
  }

  resize(vertical, light) {
    const w = vertical ? H : W, h = vertical ? W : H;
    const css = this.canvas.clientWidth || w;
    const scale = clamp(Math.ceil(css * devicePixelRatio / w * 4) / 4, 1, light ? 1 : 2);
    this.zoom = clamp((w / css) ** .65, vertical ? 1.2 : 1, 1.46);
    this.dawnZoom = clamp((w / css) ** .58, 1, 2.1);
    if (this.scale === scale && this.vertical === vertical) return;
    this.scale = scale;
    this.vertical = vertical;
    this.a = vertical ? -rad : 0;
    this.canvas.width = Math.round(w * scale);
    this.canvas.height = Math.round(h * scale);
    this.backgrounds = null;
  }

  water(frame, t) {
    const { c, scale, canvas, vertical } = this;
    const { scene, phase, light, age, still } = frame;
    const day = phase === 'dawn' ? (still ? 1 : .36 + .64 * smooth(age / .85)) :
      phase === 'sail' && !still ? .36 * smooth((frame.progress - .9) * 10) : 0;
    const reefs = scene.reefs ?? p.reefs, key = String(reefs);
    if (key !== this.backgrounds?.key) {
      this.backgrounds = { key, moon: backdrop({ reefs }, false, vertical, scale) };
    }
    c.resetTransform();
    if (day < 1) c.drawImage(this.backgrounds.moon, 0, 0);
    if (day > 0) {
      this.backgrounds.sun ??= backdrop({ reefs }, true, vertical, scale);
      c.globalAlpha = day;
      c.drawImage(this.backgrounds.sun, 0, 0);
      c.globalAlpha = 1;
    }
    c.scale(canvas.width / (vertical ? H : W), canvas.height / (vertical ? W : H));
    waves(c, t, day, light);
    if (vertical) {
      c.translate(H, 0);
      c.rotate(rad);
    }
    return day;
  }

  // Entry into the ring is visual only. The current route owns the star set.
  // A changed heading can give a star back instantly, including during a swap.
  stars(frame, t) {
    const { c, star, a, zoom, collected } = this;
    const { scene, plan, phase, still, age, points, cursor, light } = frame;
    if (phase === 'dawn') return;
    const draw = phase === 'draw', sail = phase === 'sail';
    const hand = cursor ?? points?.at(-1);
    const eye = plan?.ok ? plan.track.pts.at(-1) : hand ?? plan?.track?.pts.at(-1);
    const hits = (draw || sail) && plan ? plan.hits : [];
    const imploding = sail && !still && age < .21;
    const collapse = imploding ? 1 - smooth(age / .21) : 1;
    const orbit = (draw || imploding) && eye;
    if (draw && hand && eye && distance(hand, eye) > 53) {
      circle(c, hand.x, hand.y, 13, '#f5f8e3', 2.2);
      circle(c, hand.x, hand.y, 3.5, cream);
    }
    if (orbit && collapse > .01) {
      whirl(c, this.disk, eye, a, t, hits.length, light, collapse);
    }
    if (sail && !still && eye && age >= .18 && age < .78) {
      shock(c, eye, (age - .18) / .60, false, light);
    }
    for (const [i, q] of scene.stars.entries()) {
      const j = hits.indexOf(i);
      if (j < 0) {
        collected.delete(i);
        c.save();
        if (sail) c.globalAlpha = .48;
        pin(c, q, a, star, t, i, Math.sqrt(zoom));
        c.restore();
        continue;
      }
      if (sail && !still) {
        const delta = frame.progress * plan.track.len - plan.hitAt[j];
        if (delta >= 0 && delta < 137) shock(c, q, delta / 137, true, light);
      }
      const start = collected.get(i) ?? age;
      collected.set(i, start);
      const u = draw && !still ? smooth((age - start) / .23) : 1;
      if (draw && (!eye || distance(q, eye) > 26)) {
        circle(c, q.x, q.y, 7, '#2e8eaa');
        circle(c, q.x, q.y, 7, '#c1f7ff', 2);
        if (u < 1) shock(c, q, u, true, true);
      }
      if (!orbit || collapse <= .01) continue;
      const phi = t * 3.5 + j * TAU / hits.length;
      const r = (44 + j % 2 * 10) * collapse;
      const spot = toward(q, { x: eye.x + Math.cos(phi) * r, y: eye.y + wave(phi) * r }, u);
      const s = (1 - u * .44) * collapse;
      if (!still && !light) {
        if (u < 1) stroke(c, [toward(q, spot, .6), spot], '#8ce9ffa1', 2.8);
        else oval(c, eye.x, eye.y, r, r, '#aeecffb0', 1.9, phi - .86, phi);
      }
      upright(c, spot, a);
      c.drawImage(star, -72 * s, -72 * s, 144 * s, 144 * s);
      c.restore();
    }
  }

  paint(frame) {
    const { c, a, zoom } = this;
    const { scene, phase, progress, plan, role, still, cursor } = frame;
    const t = still ? 0 : frame.t, sail = phase === 'sail';
    const day = this.water(frame, t);
    const idle = phase === 'ready' || phase === 'miss';
    const home = p.docks[scene.origin];
    const moored = !sail || progress >= .995;
    const berth = phase === 'dawn' && plan?.dest != null ? p.docks[plan.dest] : home;
    const ship = frame.ship ?? { ...berth, dir: { x: 1, y: 0 } };
    if (phase !== 'draw' || this.lastPhase !== 'draw' || frame.age < this.lastAge) {
      this.collected.clear();
    }
    this.lastPhase = phase;
    this.lastAge = frame.age;
    shoals(c, frame, a, zoom, t);
    scene.wakes.forEach((line, i) => wake(c, line, i, t, !idle));
    scene.open.forEach(i => dock(c, frame, i, a, t, day));
    crossing(c, frame, t);
    if (idle) {
      upright(c, home, a);
      const pulse = 3 * wave(3 * t);
      oval(c, 0, 22, 84 + pulse, 23 + pulse, '#8efddd', 2.2);
      oval(c, 0, 22, 91 + pulse, 27 + pulse, '#85f5dc61', 1.4);
      c.restore();
      if (cursor) circle(c, cursor.x, cursor.y, 12, cream, 2);
    }
    const size = idle ? 172 : phase === 'dawn' ? 150 : sail ? 133 : 139;
    ferry(c, ship, role, a, t, size, moored);
    this.stars(frame, t);
    scene.open.forEach(i => label(c, frame, i, a, phase === 'dawn' ? this.dawnZoom : zoom));
    passenger(c, frame, a, zoom);
  }
}
