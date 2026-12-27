import { W, H } from '../last-ferry/src/field.mjs';

// App.attach already supplies the elapsed rAF time in seconds. Never change it,
// schedule a second loop or involve the user's saved light setting.
export function adaptive(app) {
  const { crossing, passage } = app.views;
  let cap = Infinity, elapsed = 0, frames = 0, slow = 0, good = 0;
  let scene, skip = 0;
  function reset() { elapsed = frames = slow = 0; }
  function sample(view, dt, scale) {
    const next = view.f || view.g;
    if (next !== scene || dt >= .08 || dt <= 0) {
      scene = next;
      reset();
      good = 0;
      skip = 2;
      return;
    }
    if (skip) { skip--; return; }
    elapsed += Math.min(dt, .035);
    frames++;
    if (dt > .018) slow++;
    if (elapsed < .6) return;

    // A single late paint cannot drop quality. Recovery needs eight seconds
    // of headroom and an idle hand, so a marginal device won't oscillate.
    if (slow >= 4 && elapsed > frames * .018) {
      cap = Math.max(1, scale - .25);
      good = 0;
    } else {
      good = elapsed < frames * .0171 ? good + elapsed : 0;
      if (good >= 8 && view.hold == null && !view.on) {
        cap += .25;
        good = 0;
      }
    }
    reset();
  }

  // The two views use different background caches. Only the backing store
  // changes. The CSS box, the HUD, the camera zoom and pointer capture stay put.
  let original, reduced;
  const render = crossing.render;
  crossing.render = function () {
    if (this.base !== reduced) original = this.base;
    if (!this.stopped && !app.options.light) {
      const native = Math.max(original.width, original.height) / W;
      const scale = Math.min(native, cap);
      const w = Math.round((this.vertical ? H : W) * scale);
      const h = Math.round((this.vertical ? W : H) * scale);
      if (this.canvas.width !== w || this.canvas.height !== h) {
        if (scale === native) this.base = original;
        else {
          reduced ??= this.canvas.ownerDocument.createElement('canvas');
          reduced.width = w;
          reduced.height = h;
          reduced.getContext('2d', { alpha: false }).drawImage(original, 0, 0, w, h);
          this.base = reduced;
        }
        this.canvas.width = w;
        this.canvas.height = h;
        this.c.setTransform(scale, 0, 0, scale, 0, 0);
        if (this.vertical) { this.c.translate(H, 0); this.c.rotate(Math.PI / 2); }
        skip = 2;
      }
    }
    return render.call(this);
  };

  let native, applied, width, vertical;
  function tuneRiver(view) {
    const { river, canvas } = view;
    if (river.scale !== applied || canvas.style.width !== width || vertical !== river.vertical) {
      native = river.scale;
      width = canvas.style.width;
      vertical = river.vertical;
    }
    applied = Math.min(native, cap);
    if (river.scale === applied) return;
    river.scale = applied;
    canvas.width = Math.round((vertical ? H : W) * applied);
    canvas.height = Math.round((vertical ? W : H) * applied);
    // River.water supplies its own transform and repaints the necessary
    // background once at the new size, including the sunrise if mid-voyage.
    river.backgrounds = null;
    skip = 2;
  }

  for (const view of [passage, crossing]) {
    const frame = view.frame;
    view.frame = function (dt) {
      if (app.options.light) {
        cap = Infinity;
        scene = null;
      } else if (this === passage ? this.f && this.f.phase !== 'dawn' : this.g && !this.stopped) {
        sample(this, dt, Math.max(this.canvas.width, this.canvas.height) / W);
        if (this === passage) tuneRiver(this);
      }
      return frame.call(this, dt);
    };
  }
}
