import assert from 'node:assert/strict';
import { mkdir, readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { chromium, expect } from '@playwright/test';
import { sampleProject } from './src/tour/model.js';
import { renderTourHtml } from './src/tour/render-html.js';
import { placePopup } from './src/tour/geometry.js';

const base = process.argv[2] || 'http://127.0.0.1:5174/';
const browser = await chromium.launch({ channel: 'msedge' });
const failures = [];
await mkdir('test-results', { recursive: true });

async function settle(page) {
  await page.evaluate(async () => {
    await Promise.all(document.getAnimations().map(a => a.finished.catch(() => {})));
    await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
  });
}
async function assertPosition(page, editor = false) {
  const geometry = await page.evaluate(editor => {
    const frame = document.querySelector(editor ? '.canvas-frame' : '.active');
    const target = frame.querySelector(editor ? '.canvas-target' : '.hotspot').getBoundingClientRect();
    const note = frame.querySelector(editor ? '.canvas-popup' : '.popup'), popup = note.getBoundingClientRect();
    const origin = editor ? frame.getBoundingClientRect() : { left: 0, top: 0 };
    return { target: { left: target.left - origin.left, top: target.top - origin.top, width: target.width, height: target.height }, size: { width: popup.width, height: popup.height }, viewport: { width: editor ? frame.clientWidth : innerWidth, height: editor ? frame.clientHeight : innerHeight }, actual: { x: popup.left - origin.left, y: popup.top - origin.top }, preferred: editor ? document.querySelector('[aria-label="Placement"]').value : note.dataset.placement };
  }, editor);
  const expected = placePopup(geometry.target, geometry.size, geometry.viewport, geometry.preferred);
  assert.ok(Math.abs(geometry.actual.x - expected.x) <= 1 && Math.abs(geometry.actual.y - expected.y) <= 1, `Popup must match its current target without pointer movement: ${JSON.stringify({ geometry, expected })}`);
}

try {
  // A ResizeObserver used to read the animated highlight's previous-step transform.
  // No mouse action occurs in this regression: both rectangle and point targets move.
  for (const point of [false, true]) {
    const project = sampleProject(); project.steps = project.steps.slice(0, 2);
    for (const [i, s] of project.steps.entries()) {
      s.assetId = 'dashboard'; s.target = point ? { kind: 'point', x: i ? .75 : .15, y: i ? .7 : .3 } : { kind: 'rect', x: i ? .7 : .1, y: i ? .7 : .3, w: .1, h: .05 };
    }
    const assets = new Map([['dashboard', `data:image/png;base64,${(await readFile('helloleads-demo/public/screens/dashboard.png')).toString('base64')}`]]);
    const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
    page.on('pageerror', e => failures.push(e.message));
    await page.setContent(renderTourHtml(project, assets));
    await page.evaluate(() => { window.pointerMoves = 0; addEventListener('pointermove', () => window.pointerMoves++); });
    for (let i = 0; i < 3; i++) {
      await page.keyboard.press('ArrowRight'); await settle(page); await assertPosition(page);
      await page.keyboard.press('ArrowLeft');
      await expect(page.locator('.active')).toHaveAttribute('id', 'dashboard'); await settle(page); await assertPosition(page);
    }
    assert.equal(await page.evaluate(() => window.pointerMoves), 0);
    await page.close();
  }

  // A long offline tour keeps branch navigation, title filtering and click-to-reveal steps.
  {
    const project = sampleProject(), original = project.steps[0];
    project.steps = Array.from({ length: 12 }, (_, i) => ({
      ...original, id: 'step-' + i, showDetailsAfterClick: i === 10,
      popup: { ...original.popup, title: i === 10 ? 'Calendar <review>' : 'Dashboard ' + (i + 1) }
    }));
    project.entryStepId = project.steps[0].id;
    project.steps[10].hotspot = { kind: 'finish' };
    project.steps[10].next = { kind: 'step', stepId: 'step-2' };
    const assets = new Map([['dashboard', 'data:image/png;base64,' + (await readFile('helloleads-demo/public/screens/dashboard.png')).toString('base64')]]);
    const page = await browser.newPage({ viewport: { width: 390, height: 667 }, offline: true });
    page.on('pageerror', e => failures.push(e.message));
    await page.setContent(renderTourHtml(project, assets));
    await page.locator('.active .browse').click();
    const list = page.getByRole('dialog', { name: 'Tour steps' }), filter = list.getByRole('searchbox');
    await expect(filter).toBeFocused();
    await filter.fill('no such title');
    await expect(list.getByText('No matching titles')).toBeVisible();
    await filter.fill('CALENDAR');
    await list.getByRole('button', { name: /Calendar <review>/ }).click();
    await expect(page.locator('.active')).toHaveAttribute('id', 'step-10');
    await expect(page.locator('.active .popup')).toBeHidden();
    await page.keyboard.press('ArrowRight');
    await expect(page.locator('.active .popup')).toBeVisible();
    await page.keyboard.press('ArrowRight');
    await expect(page.locator('.active')).toHaveAttribute('id', 'step-2');
    await page.locator('.active .back').click();
    await expect(page.locator('.active')).toHaveAttribute('id', 'step-10');
    await page.keyboard.press('ArrowLeft');
    await expect(page.locator('.active')).toHaveAttribute('id', 'step-0');
    await page.close();
  }

  const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, acceptDownloads: true });
  const page = await context.newPage(); page.on('pageerror', e => failures.push(e.message));
  await page.goto(new URL('admin.html', base).href);
  await page.getByRole('button', { name: 'Edit sample tour', exact: true }).click();
  await page.getByLabel('Instruction', { exact: true }).waitFor();
  const title = page.getByLabel('Pop-up title', { exact: true });
  await title.focus(); await title.evaluate(e => e.setSelectionRange(0, 3)); await page.keyboard.press('Control+i');
  await expect(page.locator('.canvas-popup>strong em')).toHaveText('See');
  const text = 'Bold italic underlined struck <script>literal</script>\nNext line';
  const body = page.getByLabel('Instruction', { exact: true }); await body.fill(text);
  async function selectWord(word) { await body.focus(); await body.evaluate((e, selection) => e.setSelectionRange(selection[0], selection[1]), [text.indexOf(word), text.indexOf(word) + word.length]); }
  await selectWord('Bold'); await page.getByRole('group', { name: 'Instruction formatting' }).getByRole('button', { name: 'Bold', exact: true }).click();
  await selectWord('italic'); await page.keyboard.press('Control+i');
  await selectWord('underlined'); await page.getByRole('group', { name: 'Instruction formatting' }).getByRole('button', { name: 'Underline', exact: true }).click();
  await selectWord('struck'); await page.getByRole('group', { name: 'Instruction formatting' }).getByRole('button', { name: 'Strikethrough', exact: true }).click();
  await expect(page.locator('.canvas-popup p strong')).toHaveText('Bold');
  await expect(page.locator('.canvas-popup p em')).toHaveText('italic');
  await expect(page.locator('.canvas-popup p u')).toHaveText('underlined');
  await expect(page.locator('.canvas-popup p s')).toHaveText('struck');
  await page.getByRole('group', { name: 'Instruction formatting' }).getByRole('button', { name: 'Clear formatting', exact: true }).click();
  await expect(page.locator('.canvas-popup p s')).toHaveCount(0);
  await page.keyboard.press('Control+u');
  await expect(page.locator('.canvas-popup p u')).toHaveCount(2);
  await body.focus(); await body.evaluate(e => e.setSelectionRange(0, 0)); await page.keyboard.type('Intro: ');
  await expect(page.locator('.canvas-popup p strong')).toHaveText('Bold');
  await expect(page.locator('.canvas-popup p')).toHaveText(`Intro: ${text}`);
  for (const index of [1, 0, 1, 0]) {
    await page.locator('.step-select').nth(index).evaluate(e => e.click());
    await settle(page); await assertPosition(page, true);
  }
  await expect(page.getByRole('status').first()).toHaveText('Saved');
  await page.reload(); await page.locator('.draft-row').filter({ hasText: 'Tour Studio sample tour' }).click();
  await expect(page.locator('.canvas-popup p strong')).toHaveText('Bold');
  await expect(page.locator('.canvas-popup p em')).toHaveText('italic');
  await page.screenshot({ path: 'test-results/formatting-desktop.png', fullPage: true });
  await page.getByRole('button', { name: 'Preview', exact: true }).click();
  await expect(page.frameLocator('iframe').locator('.active .body strong')).toHaveText('Bold');
  await page.getByRole('button', { name: 'End preview' }).click();
  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByRole('button', { name: 'Properties', exact: true }).click();
  await expect(page.getByRole('group', { name: 'Instruction formatting' })).toBeVisible();
  await page.screenshot({ path: 'test-results/formatting-phone.png', fullPage: true });
  const downloadPromise = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Download HTML', exact: true }).click();
  await page.getByRole('button', { name: 'Download file', exact: true }).click();
  const download = await downloadPromise, path = resolve('test-results/formatted-tour.html');
  await download.saveAs(path);
  const html = await readFile(path, 'utf8'); assert.ok(html.includes('&lt;script&gt;literal&lt;/script&gt;')); assert.ok(!html.includes('<script>literal'));
  await context.close();
  for (const javaScriptEnabled of [true, false]) {
    const offline = await browser.newContext({ offline: true, javaScriptEnabled });
    const visitor = await offline.newPage(); visitor.on('pageerror', e => failures.push(e.message));
    await visitor.goto(pathToFileURL(path).href);
    await expect(visitor.locator('.tour-step:visible .body strong')).toHaveText('Bold');
    await expect(visitor.locator('.tour-step:visible .body em')).toHaveText('italic');
    await expect(visitor.locator('.tour-step:visible .body u')).toHaveCount(2);
    await expect(visitor.locator('.tour-step:visible h2 em')).toHaveText('See');
    await visitor.locator('.tour-step:visible .next').click();
    await expect(visitor.locator('.tour-step:visible h2')).toHaveText('Organize leads into lists');
    await offline.close();
  }
  assert.deepEqual(failures, []);
  console.log('Popup positioning without pointer movement, selected-text formatting, keyboard shortcuts, persistence, responsive controls, preview and offline downloads passed.');
} finally { await browser.close(); }
