import assert from 'node:assert/strict';
import { mkdir, readFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { chromium, expect } from '@playwright/test';

const base = process.argv[2] || 'http://127.0.0.1:5174/';
const browser = await chromium.launch({ channel: 'msedge' });
const errors = [];
await mkdir('test-results', { recursive: true });
let page;
try {
  const context = await browser.newContext({ viewport: { width: 1440, height: 1000 }, acceptDownloads: true });
  page = await context.newPage(); page.on('pageerror', e => errors.push(e.message));
  await page.goto(new URL('admin.html', base).href);
  await page.getByRole('button', { name: 'New tour', exact: true }).click();
  const base64 = await page.evaluate(() => {
    const c = document.createElement('canvas'); c.width = 400; c.height = 240;
    const x = c.getContext('2d'); x.fillStyle = '#ffffff'; x.fillRect(0, 0, 400, 240); x.fillStyle = '#1e78d2'; x.fillRect(100, 70, 160, 50);
    x.fillStyle = '#ffffff'; x.font = '20px sans-serif'; x.fillText('Save', 160, 101);
    return c.toDataURL('image/png').split(',')[1];
  });
  const original = Buffer.from(base64, 'base64');
  await page.getByLabel('Upload screenshot files').setInputFiles({ name: 'controls.png', mimeType: 'image/png', buffer: original });
  await expect(page.locator('.asset-list>button')).toHaveCount(1);
  await page.getByLabel('Tour title', { exact: true }).fill('Image tools tour');
  await page.getByLabel('Step name', { exact: true }).fill('Source view');
  await page.getByLabel('Pop-up title', { exact: true }).fill('Save your changes');
  await page.getByLabel('Instruction', { exact: true }).fill('Choose Save to continue.');
  await page.getByRole('button', { name: 'Draw rectangle', exact: true }).click();
  async function draw() {
    const r = await page.locator('.image-workarea').boundingBox();
    await page.mouse.move(r.x + r.width * 95 / 400, r.y + r.height * 65 / 240); await page.mouse.down();
    await page.mouse.move(r.x + r.width * 265 / 400, r.y + r.height * 125 / 240, { steps: 12 }); await page.mouse.up();
  }
  await draw();
  await expect(page.locator('.canvas-target')).toHaveAttribute('data-snapped', 'button edges');
  await expect(page.getByLabel('X (%)', { exact: true })).toHaveValue('25');
  await expect(page.getByLabel('Width (%)', { exact: true })).toHaveValue('40');
  const snap = page.getByRole('checkbox', { name: /Snap to buttons/ });
  await snap.uncheck(); await draw(); await expect(page.getByLabel('X (%)', { exact: true })).toHaveValue('23.75');
  await snap.check(); await page.keyboard.down('Alt'); await draw(); await page.keyboard.up('Alt');
  await expect(page.getByLabel('X (%)', { exact: true })).toHaveValue('23.75');
  await draw(); await expect(page.getByLabel('X (%)', { exact: true })).toHaveValue('25');
  await page.getByRole('button', { name: 'Duplicate', exact: true }).click();
  await page.getByLabel('Step name', { exact: true }).fill('Edited view');
  await page.getByLabel('Highlight effect', { exact: true }).selectOption('sparkles');
  await expect(page.locator('.canvas-target .target-effect svg')).toHaveCount(3);
  await expect.poll(() => page.locator('.canvas-target .target-effect svg').first().evaluate(e => getComputedStyle(e).animationName)).toBe('tour-accent-drift');
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await expect.poll(() => page.locator('.target-effect svg').first().evaluate(e => getComputedStyle(e).animationName)).toBe('none');
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.getByRole('button', { name: 'Edit screenshot', exact: true }).click();
  const modal = page.getByRole('dialog', { name: 'Edit screenshot', exact: true });
  await expect(modal.getByRole('button', { name: 'Save edited copy', exact: true })).toBeEnabled();
  await modal.getByRole('button', { name: 'Draw crop', exact: true }).click();
  const cropBounds = await modal.locator('.crop-image').boundingBox();
  await page.mouse.move(cropBounds.x + cropBounds.width * .8, cropBounds.y + cropBounds.height * .8); await page.mouse.down();
  await page.mouse.move(cropBounds.x + cropBounds.width * .2, cropBounds.y + cropBounds.height * .2, { steps: 8 }); await page.mouse.up();
  await expect(modal.getByLabel('Crop x (%)', { exact: true })).toHaveValue('20');
  await expect(modal.getByLabel('Crop w (%)', { exact: true })).toHaveValue('60');
  await modal.getByLabel('Crop x (%)', { exact: true }).fill('20');
  await modal.getByRole('button', { name: 'Cancel', exact: true }).click();
  await expect(page.locator('.asset-list>button')).toHaveCount(1);
  await page.getByRole('button', { name: 'Edit screenshot', exact: true }).click();
  await modal.getByRole('button', { name: 'Rotate left', exact: true }).click();
  await modal.getByRole('button', { name: 'Flip vertical', exact: true }).click();
  await modal.getByLabel('Brightness', { exact: true }).fill('120');
  await modal.getByRole('button', { name: 'Reset edits', exact: true }).click();
  await expect(modal.getByLabel('Brightness', { exact: true })).toHaveValue('100');
  await expect(modal.getByRole('button', { name: 'Flip vertical', exact: true })).toHaveAttribute('aria-pressed', 'false');
  for (const [key, value] of [['w', '60'], ['h', '60'], ['x', '20'], ['y', '20']]) await modal.getByLabel(`Crop ${key} (%)`, { exact: true }).fill(value);
  await modal.getByRole('button', { name: 'Rotate right', exact: true }).click();
  await modal.getByRole('button', { name: 'Flip horizontal', exact: true }).click();
  await modal.getByLabel('Brightness', { exact: true }).fill('110');
  await modal.getByLabel('Contrast', { exact: true }).fill('120');
  await expect.poll(() => modal.locator('canvas').evaluate(e => [e.width, e.height])).toEqual([144, 240]);
  await page.screenshot({ path: 'test-results/image-editor-desktop.png', fullPage: true });
  await page.setViewportSize({ width: 390, height: 844 });
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false);
  await page.screenshot({ path: 'test-results/image-editor-phone.png', fullPage: true });
  await modal.getByRole('button', { name: 'Save edited copy', exact: true }).click();
  await expect(modal).toHaveCount(0);
  await page.setViewportSize({ width: 1440, height: 1000 });
  await expect(page.locator('.asset-list>button')).toHaveCount(2);
  await expect(page.getByLabel('X (%)', { exact: true })).toHaveValue('15.28');
  await expect(page.getByLabel('Y (%)', { exact: true })).toHaveValue('8.33');
  await page.getByRole('button', { name: 'Mark reviewed', exact: true }).click();
  await expect(page.getByRole('status').first()).toHaveText('Saved');
  const saved = await page.evaluate(async () => {
    const db = await new Promise(resolve => { const r = indexedDB.open('helloleads-tour-studio'); r.onsuccess = () => resolve(r.result); });
    const projects = await new Promise(resolve => { const r = db.transaction('projects').objectStore('projects').getAll(); r.onsuccess = () => resolve(r.result); });
    const project = projects.find(p => p.title === 'Image tools tour');
    const source = await new Promise(resolve => { const r = db.transaction('assets').objectStore('assets').get([project.id, project.steps[0].assetId]); r.onsuccess = () => resolve(r.result.blob); });
    const edited = await new Promise(resolve => { const r = db.transaction('assets').objectStore('assets').get([project.id, project.steps[1].assetId]); r.onsuccess = () => resolve(r.result.blob); });
    const bitmap = await createImageBitmap(edited), canvas = document.createElement('canvas'); canvas.width = bitmap.width; canvas.height = bitmap.height;
    const ctx = canvas.getContext('2d'); ctx.drawImage(bitmap, 0, 0); const editedPixel = [...ctx.getImageData(32, 30, 1, 1).data]; bitmap.close();
    db.close(); return { project, originalBytes: [...new Uint8Array(await source.arrayBuffer())], editedPixel };
  });
  assert.equal(createHash('sha256').update(Buffer.from(saved.originalBytes)).digest('hex'), createHash('sha256').update(original).digest('hex'));
  assert.notEqual(saved.project.steps[0].assetId, saved.project.steps[1].assetId);
  assert.equal(saved.project.assets.length, 2);
  assert.ok(saved.editedPixel[2] > 230 && saved.editedPixel[1] > 120 && saved.editedPixel[0] < 30, `Brightness/contrast must be baked into the saved pixels: ${saved.editedPixel}`);
  await page.reload(); await page.locator('.draft-row').filter({ hasText: 'Image tools tour' }).click();
  await page.locator('.step-select').filter({ hasText: 'Edited view' }).click();
  await expect(page.getByLabel('Highlight effect', { exact: true })).toHaveValue('sparkles');
  await page.getByRole('button', { name: 'Preview from here', exact: true }).click();
  await expect(page.frameLocator('iframe').locator('.active .target-effect svg')).toHaveCount(3);
  await page.getByRole('button', { name: 'End preview', exact: true }).click();
  for (const effect of ['stars', 'rings', 'sparkles']) {
    await page.getByLabel('Highlight effect', { exact: true }).selectOption(effect);
    await expect(page.locator('.canvas-target .target-effect')).toHaveAttribute('data-effect', effect);
  }
  await page.screenshot({ path: 'test-results/edited-target-effects.png', fullPage: true });
  const downloadPromise = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Download HTML', exact: true }).click();
  await page.getByRole('button', { name: 'Download file', exact: true }).click();
  const download = await downloadPromise, file = resolve('test-results/image-tools-tour.html'); await download.saveAs(file);
  assert.equal(((await readFile(file, 'utf8')).match(/data:image\/png;base64,/g) || []).length, 2);
  await context.close();
  for (const scripts of [true, false]) {
    const offline = await browser.newContext({ offline: true, javaScriptEnabled: scripts });
    const visitor = await offline.newPage(); visitor.on('pageerror', e => errors.push(e.message)); const external = [];
    visitor.on('request', r => { if (/^https?:/.test(r.url())) external.push(r.url()); });
    await visitor.goto(pathToFileURL(file).href); await visitor.locator('.tour-step:visible .next').click();
    await expect(visitor.locator('.tour-step:visible .target-effect svg')).toHaveCount(3);
    await visitor.emulateMedia({ reducedMotion: 'reduce' });
    await expect.poll(() => visitor.locator('.tour-step:visible .target-effect svg').first().evaluate(e => getComputedStyle(e).animationName)).toBe('none');
    await visitor.locator('.tour-step:visible .next').click(); await expect(visitor.getByRole('heading', { name: 'Tour complete' })).toBeVisible();
    assert.deepEqual(external, []); await offline.close();
  }
  assert.deepEqual(errors, []);
  console.log('Button-edge snapping, free-draw override, image editing/cancel/reset, target remapping, original-byte preservation, local saves, effects/reduced motion, preview and offline export passed.');
} catch (error) {
  if (page && !page.isClosed()) { await page.screenshot({ path: 'test-results/image-tools-failure.png', fullPage: true }); console.error((await page.locator('body').ariaSnapshot()).slice(-12000)); }
  throw error;
} finally { await browser.close(); }
