import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { sampleProject, newProject, newStep, uid, resolveDestination, reorderStep, deleteStep, validateProject, incomingLinks } from '../src/tour/model.js';
import { rectFromPoints, boundTarget, placePopup } from '../src/tour/geometry.js';
import { renderTourHtml, fragmentIds } from '../src/tour/render-html.js';
import { steps } from '../src/screens.js';

const available = new Set(['dashboard', 'lists', 'leads', 'calendar']);
test('LAN HTTP can create drafts and steps without crypto.randomUUID', () => {
  const original = crypto.randomUUID;
  crypto.randomUUID = undefined;
  try {
    const ids = [newProject().id, newStep().id, ...Array.from({ length: 100 }, () => uid())];
    assert.equal(new Set(ids).size, ids.length);
    for (const id of ids) assert.match(id, /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
    assert.deepEqual(validateProject(sampleProject(), available), []);
  } finally { crypto.randomUUID = original; }
});

test('sample retains all pixel targets, IDs and a finish path', () => {
  const p = sampleProject();
  assert.equal(p.steps.length, 6); assert.equal(p.assets.length, 4);
  for (const [i, s] of p.steps.entries()) {
    assert.equal(s.id, steps[i].id);
    [s.target.x * 1440, s.target.y * 900, s.target.w * 1440, s.target.h * 900].forEach((v, n) => assert.ok(Math.abs(v - steps[i].target[n]) < .000001));
  }
  assert.deepEqual(validateProject(p, available), []);
  assert.ok(validateProject(newProject(), new Set()).some(i => i.message.includes('at least one')));
});
test('reorder, entry and deletion repair preserve identities', () => {
  let p = sampleProject(); p.entryStepId = 'search-leads'; p.steps[0].hotspot = { kind: 'step', stepId: 'search-leads' };
  p = reorderStep(p, 'search-leads', 0);
  assert.equal(resolveDestination(p, 'dashboard', 'hotspot'), 'search-leads');
  assert.equal(p.entryStepId, 'search-leads');
  assert.equal(incomingLinks(p, 'search-leads').length, 1);
  p = deleteStep(p, 'search-leads', { kind: 'step', stepId: 'follow-ups' });
  assert.equal(resolveDestination(p, 'dashboard', 'hotspot'), 'follow-ups');
  assert.equal(p.entryStepId, p.steps[0].id);
  for (const s of [...p.steps]) p = deleteStep(p, s.id);
  assert.equal(p.entryStepId, null); assert.equal(p.steps.length, 0);
});
test('graph detects traps, warns on unreachable steps and accepts loops with exits', () => {
  const p = sampleProject();
  p.steps[0].next = { kind: 'step', stepId: 'dashboard' }; p.steps[0].hotspot = { kind: 'next' };
  let issues = validateProject(p, available);
  assert.ok(issues.some(i => i.severity === 'error' && i.message.includes('trapped')));
  assert.ok(issues.some(i => i.severity === 'warning' && i.message.includes('unreachable')));
  p.steps[0].hotspot = { kind: 'finish' };
  assert.ok(!validateProject(p, available).some(i => i.severity === 'error'));
  p.steps[0].next = { kind: 'step', stepId: 'missing' };
  assert.ok(validateProject(p, available).some(i => i.message.includes('destination')));
});
test('geometry handles reverse drag, edges and contained long popups', () => {
  assert.deepEqual(rectFromPoints({ x: .9, y: .8 }, { x: .1, y: .2 }), { kind: 'rect', x: .1, y: .2, w: .8, h: .6000000000000001 });
  const t = boundTarget({ kind: 'rect', x: .9, y: -1, w: .3, h: .2 });
  assert.equal(t.x, .7); assert.equal(t.y, 0);
  for (const side of ['auto', 'above', 'below', 'left', 'right']) {
    const p = placePopup({ left: 0, top: 0, width: 24, height: 24 }, { width: 374, height: 500 }, { width: 390, height: 844 }, side);
    assert.ok(p.x >= 8 && p.x + 374 <= 382); assert.ok(p.y >= 8 && p.y + 500 <= 836);
  }
});
test('renderer embeds each used image once and escapes every authored context', async () => {
  const p = sampleProject(); p.title = '<title> " &';
  p.steps[0].popup.body = 'Quotes " < & </script><script>bad()</script>\nsecond line';
  p.steps[0].id = '"><script>bad()</script>'; p.entryStepId = p.steps[0].id;
  const assets = new Map(await Promise.all(p.assets.map(async a => [a.id, `data:image/png;base64,${(await readFile(new URL(`../public/screens/${a.filename}`, import.meta.url))).toString('base64')}`])));
  const html = renderTourHtml(p, assets);
  assert.equal((html.match(/data:image\/png;base64,/g) || []).length, 4);
  assert.ok(html.includes('&lt;/script&gt;')); assert.ok(!html.includes('<script>bad()'));
  assert.equal(fragmentIds(p).get('search-leads'), 'search-leads');
  p.steps[0].popup.style.background = 'red; background:url(https://bad)';
  assert.throws(() => renderTourHtml(p, assets), /style is invalid/);
});
