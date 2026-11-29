import { test } from 'node:test';
import assert from 'node:assert/strict';
import { snapRectangle } from '../src/tour/snapping.js';
import { initialImageEdit, pixelCrop, transformImageTarget } from '../src/tour/image-edits.js';
import { effectCss, renderTargetEffect } from '../src/tour/effects.js';
import { sampleProject, validateProject } from '../src/tour/model.js';

function buttonImage() {
  const width = 320, height = 200, data = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    const button = x >= 80 && x < 220 && y >= 60 && y < 110;
    const color = button ? [30, 120, 210, 255] : [255, 255, 255, 255];
    data.set(color, (y * width + x) * 4);
  }
  return { width, height, data };
}
const close = (actual, expected) => { for (const key of Object.keys(expected)) typeof expected[key] === 'number' ? assert.ok(Math.abs(actual[key] - expected[key]) < 1e-10, `${key}: ${actual[key]} vs ${expected[key]}`) : assert.equal(actual[key], expected[key]); };

test('rough rectangles snap to four continuous screenshot button edges at different zooms', () => {
  const image = buttonImage(), rough = { kind: 'rect', x: 75 / 320, y: 55 / 200, w: 150 / 320, h: 60 / 200 };
  for (const scale of [1, .5, 2]) {
    const result = snapRectangle(rough, image, [], { width: 320 * scale, height: 200 * scale });
    assert.equal(result.source, 'button edges');
    close(result.target, { kind: 'rect', x: .25, y: .3, w: .4375, h: .25 });
  }
});
test('existing highlights snap exactly and unrelated areas remain freely drawable', () => {
  const target = { kind: 'rect', x: .25, y: .3, w: .4375, h: .25 }, rough = { ...target, x: .245, y: .29 };
  assert.deepEqual(snapRectangle(rough, null, [target], { width: 320, height: 200 }).target, target);
  const free = { kind: 'rect', x: .01, y: .02, w: .1, h: .1 };
  assert.deepEqual(snapRectangle(free, buttonImage(), [], { width: 320, height: 200 }), { target: free, source: null });
});
test('crop rounds to real source pixels and target geometry follows crop, rotation and flips', () => {
  const edit = initialImageEdit(); edit.crop = { x: .1, y: .2, w: .5, h: .5 };
  assert.deepEqual(pixelCrop(edit, 101, 79), { x: 10, y: 16, w: 51, h: 39 });
  const target = { kind: 'rect', x: .2, y: .3, w: .2, h: .1 };
  close(transformImageTarget(target, edit.crop, 0, false, false), { kind: 'rect', x: .2, y: .2, w: .4, h: .2 });
  close(transformImageTarget(target, edit.crop, 1, false, false), { kind: 'rect', x: .6, y: .2, w: .2, h: .4 });
  close(transformImageTarget(target, edit.crop, 1, true, false), { kind: 'rect', x: .2, y: .2, w: .2, h: .4 });
  close(transformImageTarget(target, edit.crop, 0, false, true), { kind: 'rect', x: .2, y: .6, w: .4, h: .2 });
  assert.equal(transformImageTarget({ kind: 'point', x: .9, y: .9 }, edit.crop, 0, false, false), null);
  assert.equal(transformImageTarget({ kind: 'rect', x: .8, y: .8, w: .1, h: .1 }, edit.crop, 0, false, false), null);
  close(transformImageTarget({ kind: 'rect', x: .05, y: .3, w: .15, h: .1 }, edit.crop, 0, false, false), { kind: 'rect', x: 0, y: .2, w: .2, h: .2 });
});
test('effects are limited to static trusted SVG shapes and honor reduced motion', () => {
  for (const effect of ['sparkles', 'stars', 'rings']) {
    const html = renderTargetEffect(effect);
    assert.equal((html.match(/<svg /g) || []).length, 3); assert.ok(html.includes('aria-hidden="true"'));
  }
  assert.equal(renderTargetEffect('none'), ''); assert.equal(renderTargetEffect('"><script>alert(1)</script>'), '');
  assert.ok(effectCss.includes('prefers-reduced-motion:reduce'));
  const p = sampleProject(); p.steps[0].effect = 'invalid';
  assert.ok(validateProject(p, new Set(p.assets.map(a => a.id))).some(i => i.message === 'Highlight effect is invalid.'));
});
