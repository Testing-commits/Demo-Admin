import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { sampleProject, reorderStep } from '../src/tour/model.js';
import { newAnimation, moveScene, compileTimeline, outputSize, validateAnimation } from '../src/animation/model.js';
import { cameraFor, destination, cursorCurve, evaluateTimeline, popupPauseBetween, popupSceneAt, detailContent } from '../src/animation/timeline.js';
import { animationView, detailPosition } from '../src/animation/renderer.js';
import { renderAnimationHtml, assembleAnimationRuntime } from '../src/animation/render-html.js';

test('scene identities, repeated steps and movie order are independent of tour order', () => {
  const p = sampleProject(), a = newAnimation(p);
  assert.equal(a.scenes.length, 6); assert.equal(new Set(a.scenes.map(s => s.id)).size, 6);
  const moved = moveScene(a, a.scenes[0].id, 5);
  assert.equal(moved.scenes[5].stepId, 'dashboard'); assert.equal(a.scenes[0].stepId, 'dashboard');
  const reorderedTour = reorderStep(p, 'dashboard', 5);
  assert.equal(compileTimeline(reorderedTour, a).scenes[0].step.id, 'dashboard');
  a.scenes.push({ ...a.scenes[0], id: 'repeat-scene' });
  assert.equal(validateAnimation(p, a, new Set(p.assets.map(a => a.id))).length, 0);
});
test('timeline evaluation can seek in any order without drift and ends on the last scene', () => {
  const p = sampleProject(), a = newAnimation(p), compiled = compileTimeline(p, a), view = animationView(1280, 720, false);
  assert.equal(compiled.durationMs, 21900);
  const sample = evaluateTimeline(compiled, 4500, view);
  for (const time of [19000, 100, 12000, 0]) evaluateTimeline(compiled, time, view);
  assert.deepEqual(evaluateTimeline(compiled, 4500, view), sample);
  assert.equal(evaluateTimeline(compiled, 21900, view).index, 5);
  const dest = destination(compiled.scenes[0]);
  assert.deepEqual(evaluateTimeline(compiled, 2500, view).cursor, dest);
  assert.deepEqual(cursorCurve({ x: 0, y: 0 }, { x: 1, y: 1 }, 1), { x: 1, y: 1 });
});
test('camera preserves image proportions, clamps corners and supports portrait/square output', () => {
  const p = sampleProject(), a = newAnimation(p), s = compileTimeline(p, a).scenes[0];
  assert.deepEqual(outputSize('16:9', 720), { width: 1280, height: 720 });
  assert.deepEqual(outputSize('9:16', 1080), { width: 1080, height: 1920 });
  assert.deepEqual(outputSize('1:1', 720), { width: 720, height: 720 });
  for (const focus of [{ x: 0, y: 0 }, { x: 1, y: 1 }]) {
    s.focus = focus; const v = animationView(1280, 720, false), c = cameraFor(s, v);
    assert.ok(c.x <= v.x && c.x + s.asset.width * c.scale >= v.x + v.width - .0001);
    assert.ok(c.y <= v.y && c.y + s.asset.height * c.scale >= v.y + v.height - .0001);
  }
  s.step.target = null; s.focus = null; s.cursor = null;
  const v = animationView(720, 1280, false), c = cameraFor(s, v);
  assert.equal(c.scale, Math.min(v.width / s.asset.width, v.height / s.asset.height));
});
test('missing scenes, invalid timing and coordinates block export without changing the draft', () => {
  const p = sampleProject(), a = newAnimation(p), available = new Set(p.assets.map(a => a.id));
  a.scenes[0].stepId = 'deleted-step'; a.scenes[1].durationMs = 100; a.scenes[2].cursor = { x: 2, y: .5 };
  const snapshot = structuredClone(a), issues = validateAnimation(p, a, available);
  assert.ok(issues.some(i => i.message.includes('deleted'))); assert.ok(issues.some(i => i.message.includes('duration'))); assert.ok(issues.some(i => i.message.includes('cursor')));
  assert.deepEqual(a, snapshot);
});
test('HTML animation embeds used images once and escapes literal script-like text', async () => {
  const p = sampleProject(), a = newAnimation(p); p.title = '</script><script>bad()</script>';
  p.steps[0].popup.body = '<img onerror=bad()> literal';
  const assets = new Map(await Promise.all(p.assets.map(async asset => [asset.id, `data:image/png;base64,${(await readFile(new URL(`../public/screens/${asset.filename}`, import.meta.url))).toString('base64')}`])));
  const files = ['../src/tour/text.js', '../src/tour/effects.js', '../src/tour/geometry.js', '../src/animation/timeline.js', '../src/animation/renderer.js', '../src/animation/standalone-player.js'];
  const runtime = assembleAnimationRuntime(await Promise.all(files.map(file => readFile(new URL(file, import.meta.url), 'utf8'))));
  assert.ok(!runtime.includes('import {'));
  assert.doesNotThrow(() => new Function(runtime));
  const html = renderAnimationHtml(p, a, assets, runtime);
  assert.equal((html.match(/data:image\/png;base64,/g) || []).length, 4);
  assert.ok(!html.includes('<script>bad()')); assert.ok(html.includes('\\u003cimg onerror=bad()>'));
  assert.ok(html.includes('aria-label="Animation time"')); assert.ok(html.includes('Reduced motion'));
});
test('click details insert a reading hold, freeze the pose and detect pauses across skipped frames', () => {
  const p = sampleProject(), a = newAnimation(p), view = animationView(1280, 720, false);
  a.scenes[0].clickPopup.enabled = a.scenes[1].clickPopup.enabled = true;
  const c = compileTimeline(p, a), first = c.scenes[0], second = c.scenes[1];
  assert.equal(c.durationMs, 27900); assert.equal(first.popupStartMs, 1430); assert.equal(first.popupEndMs, 4430);
  assert.equal(second.startMs, 6200); assert.equal(first.baseDurationMs, 3200);
  assert.equal(popupPauseBetween(c, 0, 20000).id, first.id);
  assert.equal(popupPauseBetween(c, first.popupEndMs, 20000).id, second.id);
  assert.equal(popupPauseBetween(c, first.popupStartMs, first.popupEndMs), null);
  assert.equal(popupSceneAt(c, first.popupStartMs).id, first.id); assert.equal(popupSceneAt(c, first.popupEndMs), null);
  const frozen = evaluateTimeline(c, first.popupStartMs, view), held = evaluateTimeline(c, first.popupStartMs + 2500, view), after = evaluateTimeline(c, first.popupEndMs, view);
  for (const key of ['camera', 'cursor', 'effectTimeMs', 'clickProgress']) { assert.deepEqual(held[key], frozen[key]); assert.deepEqual(after[key], frozen[key]); }
  assert.equal(held.popupVisible, true); assert.equal(after.popupVisible, false);
  a.scenes[0].clickPopup.enabled = a.scenes[1].clickPopup.enabled = false;
  assert.equal(compileTimeline(p, a).durationMs, 21900);
});
test('different pictures zoom out before blending, settle, then start the new cursor and focus', () => {
  const p = sampleProject(), a = newAnimation(p), c = compileTimeline(p, a), view = animationView(1280, 720, false), scene = c.scenes[1];
  assert.equal(scene.transitionMs, 900); assert.equal(scene.durationMs, scene.baseDurationMs + 900);
  const at = offset => evaluateTimeline(c, scene.startMs + offset, view);
  const before = evaluateTimeline(c, scene.startMs - .001, view), start = at(0), midway = at(225), overview = at(450), blend = at(600), settle = at(800), focus = at(900), moving = at(1300);
  assert.deepEqual(start.previousCamera, before.camera); assert.equal(start.phase, 'zoom-out'); assert.equal(start.fade, 0);
  assert.ok(midway.previousCamera.scale < start.previousCamera.scale && midway.previousCamera.scale > overview.previousCamera.scale);
  assert.deepEqual(overview.previousCamera, cameraFor(c.scenes[0], view, true));
  assert.equal(overview.fade, 0); assert.equal(blend.fade, .5); assert.equal(blend.phase, 'blend'); assert.equal(blend.outgoingOpacity, 0);
  assert.equal(settle.phase, 'settle'); assert.equal(settle.fade, 1); assert.equal(settle.overlayOpacity, 0);
  for (const pose of [start, midway, overview, blend, settle, focus]) {
    assert.deepEqual(pose.camera, cameraFor(scene, view, true)); assert.equal(pose.progress, 0); assert.ok(pose.clickProgress < 0);
  }
  assert.equal(focus.phase, 'focus'); assert.equal(focus.transitioning, false);
  assert.ok(moving.progress > 0 && moving.camera.scale > focus.camera.scale);
  for (const t of [scene.startMs + 600, 0, c.durationMs]) evaluateTimeline(c, t, view);
  assert.deepEqual(at(225), midway, 'Seeking back into a zoom-out reproduces the same pose');
});
test('same-picture scenes keep their direct movement and popups wait for a completed handoff', () => {
  const p = sampleProject(), a = newAnimation(p); a.scenes[1].clickPopup.enabled = true;
  const c = compileTimeline(p, a), view = animationView(1280, 720, false), scene = c.scenes[1];
  assert.deepEqual(c.scenes.map(s => s.transitionMs), [0, 900, 900, 0, 900, 0]);
  assert.equal(scene.popupStartMs, scene.startMs + 900 + scene.travelMs + 180);
  const clicked = evaluateTimeline(c, scene.popupStartMs, view), held = evaluateTimeline(c, scene.popupEndMs - 1, view);
  assert.equal(clicked.phase, 'focus'); assert.equal(clicked.progress, 1); assert.deepEqual(clicked.camera, held.camera); assert.deepEqual(clicked.cursor, held.cursor);
  const same = c.scenes[3], boundary = evaluateTimeline(c, same.startMs, view);
  assert.equal(boundary.transitioning, false); assert.deepEqual(boundary.camera, cameraFor(c.scenes[2], view));
  assert.deepEqual(boundary.cursor, destination(c.scenes[2]));
  a.reducedMotion = true;
  const reduced = compileTimeline(p, a), cut = evaluateTimeline(reduced, reduced.scenes[1].startMs, view);
  assert.equal(reduced.durationMs, c.durationMs); assert.equal(cut.transitioning, false); assert.equal(cut.fade, 1);
  assert.deepEqual(cut.camera, cameraFor(reduced.scenes[1], view)); assert.deepEqual(cut.cursor, destination(reduced.scenes[1]));
});
test('click details reuse source text or custom formatting and validate only enabled popups', () => {
  const p = sampleProject(), a = newAnimation(p), s = a.scenes[0], available = new Set(p.assets.map(a => a.id));
  delete a.scenes[1].clickPopup;
  s.clickPopup.enabled = true;
  assert.equal(detailContent(compileTimeline(p, a).scenes[0]).body, p.steps[0].popup.body);
  s.clickPopup.content = { title: 'Click details', body: 'Read this', bodyMarks: [{ start: 0, end: 4, type: 'bold' }] };
  assert.equal(validateAnimation(p, a, available).length, 0);
  assert.deepEqual(detailContent(compileTimeline(p, a).scenes[0]).bodyMarks, s.clickPopup.content.bodyMarks);
  assert.deepEqual(detailContent(compileTimeline(p, a).scenes[0]).style, p.steps[0].popup.style);
  s.click = false; s.clickPopup.holdMs = 10; s.clickPopup.content.body = '';
  const errors = validateAnimation(p, a, available);
  assert.ok(errors.some(e => e.message.includes('simulated click'))); assert.ok(errors.some(e => e.message.includes('reading time'))); assert.ok(errors.some(e => e.message.includes('title and details')));
  s.clickPopup.enabled = false; assert.equal(validateAnimation(p, a, available).length, 0);
  assert.equal(compileTimeline(p, a).scenes[0].popupStartMs, null);
});
test('popup appearance inherits existing steps while animation overrides stay independent', () => {
  const p = sampleProject(), a = newAnimation(p), popup = a.scenes[0].clickPopup, available = new Set(p.assets.map(a => a.id));
  popup.enabled = true; delete popup.placement; delete popup.backdrop;
  let content = detailContent(compileTimeline(p, a).scenes[0]);
  assert.equal(content.placement, 'above'); assert.equal(content.backdrop, true);
  p.steps[0].popup.kind = 'dialog';
  assert.equal(detailContent(compileTimeline(p, a).scenes[0]).placement, 'center');
  popup.placement = 'bottom-right'; popup.backdrop = false;
  content = detailContent(compileTimeline(p, a).scenes[0]);
  assert.equal(content.placement, 'bottom-right'); assert.equal(content.backdrop, false);
  assert.equal(p.steps[0].popup.placement, 'above'); assert.equal(validateAnimation(p, a, available).length, 0);
  popup.placement = 'outside'; popup.backdrop = 'yes';
  const errors = validateAnimation(p, a, available);
  assert.ok(errors.some(e => e.message.includes('popup position'))); assert.ok(errors.some(e => e.message.includes('backdrop')));
});
test('popup positions use the output frame and keep every preset inside each aspect ratio', () => {
  const size = { width: 480, height: 200 }, anchor = { left: 640, top: 360, width: 0, height: 0 };
  for (const [width, height] of [[1280, 720], [720, 1280], [720, 720]]) {
    const frame = { width, height };
    for (const placement of ['auto', 'above', 'below', 'left', 'right', 'center', 'top-left', 'top-right', 'bottom-left', 'bottom-right']) {
      const p = detailPosition(anchor, size, frame, placement);
      assert.ok(p.x >= 8 && p.y >= 8 && p.x + size.width <= width - 8 && p.y + size.height <= height - 8, `${placement} fits ${width}x${height}`);
    }
  }
  assert.deepEqual(detailPosition(anchor, size, { width: 1280, height: 720 }, 'center'), { x: 400, y: 260 });
  assert.deepEqual(detailPosition(anchor, size, { width: 1280, height: 720 }, 'bottom-right'), { x: 776, y: 496 });
  const above = detailPosition(anchor, size, { width: 1280, height: 720 }, 'above');
  assert.ok(above.y + size.height < anchor.top, 'Near-button placement clears the clicked point');
});

test('source-size output, slide details and animation zoom honor scene overrides', () => {
  const p = sampleProject(), a = newAnimation(p);
  p.steps[0].showDetailsAfterClick = true;
  a.zoom = 2.2;
  a.scenes[1].zoom = 1.3;
  let c = compileTimeline(p, a);
  assert.equal(a.resolution, 'source');
  assert.deepEqual(outputSize(a.aspect, a.resolution, c.scenes.map(s => s.asset)), { width: 1600, height: 900 });
  assert.deepEqual(outputSize('9:16', 'source', [{ width: 1080, height: 1920 }]), { width: 1080, height: 1920 });
  assert.equal(c.scenes[0].zoom, 2.2);
  assert.equal(c.scenes[1].zoom, 1.3);
  assert.ok(c.scenes[0].popupStartMs > 0);
  assert.equal(c.scenes[1].popupStartMs, null);
  a.scenes[0].clickPopup.enabled = false;
  a.scenes[1].clickPopup.enabled = true;
  c = compileTimeline(p, a);
  assert.equal(c.scenes[0].popupStartMs, null);
  assert.equal(popupPauseBetween(c, 0, c.durationMs).id, a.scenes[1].id);
});
