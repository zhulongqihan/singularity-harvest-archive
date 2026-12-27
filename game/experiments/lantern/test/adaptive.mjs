// node experiments/lantern/test/adaptive.mjs
import assert from 'node:assert/strict';
import { logic, clean } from '../../last-ferry/tools/module.mjs';

async function test() {
  const { adaptive, W, H } = await logic('../../lantern/adaptive', 'field');
  const dimensions = (k, portrait) => ({
    width: Math.round((portrait ? H : W) * k),
    height: Math.round((portrait ? W : H) * k),
  });
  function fixture(portrait, k) {
    const copies = [], transforms = [], deltas = [];
    const ownerDocument = {
      createElement(tag) {
        assert.equal(tag, 'canvas');
        return { getContext: () => ({ drawImage: (...args) => copies.push(args) }) };
      },
    };
    const canvas = () => ({
      ...dimensions(k, portrait), ownerDocument,
      style: Object.freeze({ width: '389.875px', height: '693.125px' }),
    });
    const crossing = {
      canvas: canvas(), base: dimensions(k, portrait), vertical: portrait, g: {},
      c: {
        setTransform: (...args) => transforms.push(args),
        translate: (...args) => transforms.push(args),
        rotate: (...args) => transforms.push(args),
      },
      render() { assert.equal(this.canvas.width, this.base.width); },
      frame(dt) { deltas.push(dt); this.render(); },
    };
    const passage = {
      canvas: canvas(), river: { scale: k, vertical: portrait, backgrounds: {} },
      f: { phase: 'draw' }, frame(dt) { deltas.push(dt); },
    };
    const options = { light: false };
    adaptive({ views: { crossing, passage }, options });
    return { crossing, passage, copies, transforms, deltas, options };
  }
  function run(view, n, dt) {
    for (let i = 0; i < n; i++) view.frame(dt);
  }
  for (const portrait of [false, true]) {
    const { crossing, copies, transforms, deltas, options } = fixture(portrait, 1.5);
    const check = k => {
      const { width, height } = dimensions(k, portrait);
      assert.equal(crossing.canvas.width, width);
      assert.equal(crossing.canvas.height, height);
      assert.equal(crossing.base.height, height);
    };
    const full = crossing.base, pointer = Object.freeze({ x: 290, y: 339 });
    crossing.pointer = pointer;
    run(crossing, 80, 1 / 60);
    crossing.frame(.06);
    run(crossing, 60, 1 / 60);
    crossing.frame(.125);
    run(crossing, 50, 1 / 120);
    check(1.5);
    assert.equal(copies.length, 0);
    assert.deepEqual(deltas.slice(80, 82), [.06, 1 / 60]);
    assert.equal(deltas.length, 192);

    crossing.hold = 7;
    crossing.on = true;
    run(crossing, 26, 1 / 30);
    check(1.25);
    const layer = crossing.base;
    run(crossing, 100, 1 / 30);
    check(1);
    assert.equal(crossing.base, layer);
    assert.equal(copies.length, 2);
    for (const copy of copies) assert.equal(copy[0], full);
    assert.equal(crossing.pointer, pointer);
    assert.equal(crossing.hold, 7);
    if (portrait) assert.deepEqual(transforms.slice(-2), [[H, 0], [Math.PI / 2]]);
    run(crossing, 580, 1 / 60);
    check(1);
    crossing.hold = null;
    crossing.on = false;
    run(crossing, 52, 1 / 60);
    check(1.25);
    run(crossing, 540, 1 / 60);
    check(1.5);
    assert.equal(crossing.base, full);
    assert.equal(options.light, false);

    const { passage, options: prefs, crossing: night } = fixture(portrait, 1.5);
    passage.hold = Symbol('keyboard');
    run(passage, 26, 1 / 30);
    assert.equal(passage.river.scale, 1.25);
    assert.equal(passage.river.backgrounds, null);
    const cache = passage.river.backgrounds = {};
    run(passage, 150, 1 / 60);
    assert.equal(passage.river.backgrounds, cache);
    passage.f.phase = 'dawn';
    run(passage, 100, 1 / 30);
    assert.equal(passage.river.scale, 1.25);
    night.frame(1 / 60);
    assert.equal(night.canvas.width, dimensions(1.25, portrait).width);
    prefs.light = true;
    Object.assign(night.canvas, dimensions(1, portrait));
    night.base = dimensions(1, portrait);
    run(night, 600, 1 / 60);
    assert.equal(night.canvas.width, dimensions(1, portrait).width);
    assert.equal(prefs.light, true);
    prefs.light = false;
    Object.assign(night.canvas, dimensions(1.5, portrait));
    night.base = dimensions(1.5, portrait);
    night.frame(1 / 60);
    assert.equal(night.canvas.width, dimensions(1.5, portrait).width);
  }
  console.log('adaptive: landscape, portrait, held input, cache, recovery and light option passed');
}
await test().catch(clean);
