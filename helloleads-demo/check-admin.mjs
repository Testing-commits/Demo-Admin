import assert from 'node:assert/strict';
import { mkdir, readFile, copyFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { chromium, expect } from '@playwright/test';

const base = process.argv[2] || 'http://127.0.0.1:5174/';
const browser = await chromium.launch({ channel: 'msedge' });
const output = resolve('helloleads-demo/HelloLeads-Admin-Export.html');
await mkdir('test-results', { recursive: true });
const errors = [];
function track(page) { page.on('pageerror', e => errors.push(e.message)); }
const selectStep = (page, text) => page.locator('.step-select').filter({ hasText: text }).click();
const active = page => page.locator('.tour-step.active');
async function next(page, label = 'Next') { await active(page).getByRole('link', { name: label, exact: true }).click(); }
let editor;

try {
  const context = await browser.newContext({ viewport: { width: 1440, height: 1000 }, acceptDownloads: true });
  const page = await context.newPage(); editor = page; track(page);
  await page.goto(new URL('admin.html', base).href);
  await expect(page).toHaveTitle('Tour Studio');
  await expect(page.locator('.brand')).toHaveText('Tour Studio');
  await expect(page.locator('.brand img')).toBeVisible();
  await expect(page.locator('.brand img')).toHaveAttribute('src', /tour-studio-logo\.svg$/);
  await page.getByRole('button', { name: 'New tour', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Your tour starts here' })).toBeVisible();
  await expect(page.getByRole('status', { name: '' })).toHaveText('Saved');
  await page.getByRole('button', { name: 'Back to projects' }).click();
  await page.getByRole('button', { name: 'Edit sample tour' }).click();
  await expect(page.locator('.step-select')).toHaveCount(6);
  await expect(page.locator('.asset-list>button')).toHaveCount(4);
  await selectStep(page, 'Find a lead');
  await page.getByRole('button', { name: 'Draw rectangle', exact: true }).click();
  const image = await page.locator('.image-workarea').boundingBox();
  await page.mouse.move(image.x + image.width * .6, image.y + image.height * .4);
  await page.mouse.down();
  await page.mouse.move(image.x + image.width * .37, image.y + image.height * .28, { steps: 8 });
  await page.mouse.up();
  await expect(page.getByLabel('Width (%)', { exact: true })).toHaveValue(/2[23]/);
  await page.getByLabel('Placement', { exact: true }).selectOption('above');
  await page.getByLabel('Highlight color', { exact: true }).fill('#006f8b');
  const literal = 'Choose Search. Quotes " <angle> & </script> stay literal.\nThen explore the results.';
  await page.getByLabel('Instruction', { exact: true }).fill(literal);
  const beforeNudge = Number(await page.getByLabel('X (%)', { exact: true }).inputValue());
  await page.locator('.image-workarea').focus(); await page.keyboard.press('Shift+ArrowRight');
  assert.ok(Number(await page.getByLabel('X (%)', { exact: true }).inputValue()) > beforeNudge);
  await page.getByRole('button', { name: 'Add step', exact: true }).click();
  await page.getByLabel('Step name', { exact: true }).fill('Search results');
  await page.getByLabel('Pop-up title', { exact: true }).fill('Search results');
  await page.getByLabel('Instruction', { exact: true }).fill('Select a result, then continue to the calendar.');
  const png = await readFile('helloleads-demo/public/screens/leads.png');
  // A real JPEG and WebP, plus a portrait PNG, exercise browser decoders independently.
  const uploadImages = await page.evaluate(() => {
    const c = document.createElement('canvas'); c.width = 360; c.height = 640;
    const x = c.getContext('2d'); x.fillStyle = '#e9f1ed'; x.fillRect(0, 0, 360, 640); x.fillStyle = '#243343'; x.font = '24px sans-serif'; x.fillText('Search results', 30, 80);
    return ['image/png', 'image/jpeg', 'image/webp'].map(type => ({ type, data: c.toDataURL(type).split(',')[1] }));
  });
  await page.getByLabel('Upload screenshot files').setInputFiles([
    { name: 'results.png', mimeType: 'image/png', buffer: png },
    { name: 'results.png', mimeType: 'image/png', buffer: png },
    ...uploadImages.map((a, i) => ({ name: `portrait-${i}.${['png', 'jpg', 'webp'][i]}`, mimeType: a.type, buffer: Buffer.from(a.data, 'base64') })),
    { name: 'corrupt.png', mimeType: 'image/png', buffer: Buffer.from('broken image') },
  ]);
  await expect(page.locator('.asset-list>button')).toHaveCount(9);
  await expect(page.getByRole('alert').filter({ hasText: 'corrupt.png' })).toBeVisible();
  const resultsAsset = await page.getByLabel('Image for this step').locator('option').filter({ hasText: 'results.png' }).first().getAttribute('value');
  const portraitAsset = await page.getByLabel('Image for this step').locator('option').filter({ hasText: 'portrait-0.png' }).getAttribute('value');
  await page.getByLabel('Image for this step').selectOption(portraitAsset);
  await page.getByLabel('Type', { exact: true }).selectOption('card');
  await page.getByLabel('Target shape', { exact: true }).selectOption('rect');
  await page.getByRole('button', { name: 'Select / move', exact: true }).click();
  const portraitBounds = await page.locator('.image-workarea').boundingBox();
  assert.ok(Math.abs(portraitBounds.width / portraitBounds.height - 360 / 640) < .002);
  const handle = await page.locator('.handle.se').boundingBox();
  await page.mouse.move(handle.x + 5, handle.y + 5); await page.mouse.down();
  await page.mouse.move(portraitBounds.x + portraitBounds.width + 30, portraitBounds.y + portraitBounds.height + 30, { steps: 5 }); await page.mouse.up();
  assert.ok(Number(await page.getByLabel('Width (%)', { exact: true }).inputValue()) >= 69);
  await page.getByRole('button', { name: 'Place point', exact: true }).click();
  await page.locator('.image-workarea').click({ position: { x: portraitBounds.width * .98, y: portraitBounds.height * .98 } });
  await expect(page.getByLabel('Target shape', { exact: true })).toHaveValue('point');
  await page.getByLabel('Instruction', { exact: true }).fill('A long instruction near a corner. '.repeat(180));
  await page.getByLabel('Placement', { exact: true }).selectOption('right');
  await page.getByRole('button', { name: 'Preview from here', exact: true }).click();
  await page.getByRole('combobox', { name: /Viewport/ }).selectOption('390px');
  const portraitPreview = page.frameLocator('iframe');
  const popupBounds = await portraitPreview.locator('.active .popup').boundingBox();
  const iframeBounds = await page.locator('iframe').boundingBox();
  assert.ok(popupBounds.x >= iframeBounds.x && popupBounds.x + popupBounds.width <= iframeBounds.x + 390);
  assert.ok(await portraitPreview.locator('.active .body').evaluate(e => e.scrollHeight > e.clientHeight));
  await page.getByRole('button', { name: 'End preview' }).click();
  await page.getByLabel('Instruction', { exact: true }).fill('Select a result, then continue to the calendar.');
  await page.getByLabel('Image for this step').selectOption(resultsAsset);
  await page.getByRole('button', { name: 'Mark reviewed', exact: true }).click();
  await page.getByLabel('Type', { exact: true }).selectOption('dialog');
  await expect(page.getByLabel('Placement', { exact: true })).toBeDisabled();
  await page.getByLabel('Next button goes to').selectOption('step:follow-ups');
  await expect(page.getByRole('status').first()).toHaveText('Saved');
  const branchId = await page.evaluate(async () => {
    const db = await new Promise((resolve, reject) => { const r = indexedDB.open('helloleads-tour-studio'); r.onsuccess = () => resolve(r.result); r.onerror = () => reject(r.error); });
    const projects = await new Promise((resolve, reject) => { const r = db.transaction('projects').objectStore('projects').getAll(); r.onsuccess = () => resolve(r.result); r.onerror = () => reject(r.error); });
    db.close();
    return projects.find(p => p.title === 'Tour Studio sample tour').steps.find(s => s.name === 'Search results').id;
  });
  await page.getByRole('button', { name: 'Move up', exact: true }).click();
  await selectStep(page, 'Review your leads and customers');
  await page.getByLabel('Next button goes to').selectOption('step:search-leads');
  await selectStep(page, 'Find a lead');
  await page.getByLabel('Next button goes to').selectOption('step:follow-ups');
  await page.getByLabel('Clicking the highlight goes to').selectOption(`step:${branchId}`);
  // Duplicate, explicitly link to it, cancel deletion, then repair links atomically.
  await selectStep(page, 'Search results');
  await page.getByRole('button', { name: 'Duplicate', exact: true }).focus(); await page.keyboard.press('Enter');
  const duplicateChoice = await page.getByLabel('Next button goes to').locator('option').filter({ hasText: 'Search results copy' }).getAttribute('value');
  await page.getByRole('button', { name: 'Set as start', exact: true }).click();
  await selectStep(page, 'Find a lead');
  await page.getByLabel('Clicking the highlight goes to').selectOption(duplicateChoice);
  await selectStep(page, 'Search results copy');
  await page.getByRole('button', { name: 'Delete', exact: true }).click();
  await expect(page.getByRole('dialog', { name: 'Delete step' })).toContainText('Find a lead');
  await page.getByRole('button', { name: 'Cancel', exact: true }).click();
  await expect(page.locator('.step-select')).toHaveCount(8);
  await page.getByRole('button', { name: 'Delete', exact: true }).click();
  await page.getByRole('combobox', { name: /Redirect incoming links/ }).selectOption(branchId);
  await page.getByRole('button', { name: 'Delete step', exact: true }).click();
  await expect(page.locator('.step-select')).toHaveCount(7);
  await selectStep(page, 'Search results');
  const duplicateImage = await page.getByLabel('Image for this step').locator('option').filter({ hasText: 'results.png' }).last().getAttribute('value');
  assert.notEqual(duplicateImage, resultsAsset);
  await page.getByLabel('Image for this step').selectOption(duplicateImage);
  await page.getByRole('button', { name: 'Remove image from library', exact: true }).click();
  await expect(page.getByRole('dialog', { name: 'Remove screenshot' })).toContainText('Search results');
  await page.getByRole('button', { name: 'Cancel', exact: true }).click();
  await expect(page.locator('.asset-list>button')).toHaveCount(9);
  await page.getByRole('button', { name: 'Remove image from library', exact: true }).click();
  await page.getByRole('combobox', { name: /Replacement image/ }).selectOption(resultsAsset);
  await page.getByRole('button', { name: 'Remove image', exact: true }).click();
  await expect(page.locator('.asset-list>button')).toHaveCount(8);
  await page.getByRole('button', { name: 'Mark reviewed', exact: true }).click();
  await selectStep(page, 'Find a lead');
  await expect(page.getByRole('status').first()).toHaveText('Saved');
  await page.reload();
  await page.locator('.draft-row').filter({ hasText: 'Tour Studio sample tour' }).click();
  await selectStep(page, 'Find a lead');
  await expect(page.getByLabel('Instruction', { exact: true })).toHaveValue(literal);
  await expect(page.getByLabel('Clicking the highlight goes to')).toHaveValue(`step:${branchId}`);
  await page.getByRole('button', { name: 'Preview from here', exact: true }).click();
  const preview = page.frameLocator('iframe');
  await expect(preview.locator('.active h2')).toHaveText('Find a lead');
  await preview.locator('.active .hotspot').click();
  await expect(preview.locator('.active h2')).toHaveText('Search results');
  await preview.locator('.active .back').click();
  await expect(preview.locator('.active h2')).toHaveText('Find a lead');
  await page.getByRole('button', { name: 'End preview' }).click();
  for (const width of [1440, 768, 390]) {
    await page.setViewportSize({ width, height: width === 390 ? 844 : 1000 });
    if (width < 1100) await page.getByRole('button', { name: 'Canvas', exact: true }).click();
    await page.screenshot({ path: `test-results/editor-${width}.png`, fullPage: true });
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false, `No page overflow at ${width}`);
    if (width < 1100) {
      await page.getByRole('button', { name: 'Properties', exact: true }).click();
      await expect(page.getByLabel('Instruction', { exact: true })).toBeVisible();
      await page.screenshot({ path: `test-results/properties-${width}.png`, fullPage: true });
    }
  }
  await page.setViewportSize({ width: 1440, height: 1000 });
  const downloadPromise = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Download HTML', exact: true }).click();
  await page.getByRole('button', { name: 'Download file', exact: true }).click();
  const download = await downloadPromise; await download.saveAs(output);
  const html = await readFile(output, 'utf8');
  assert.equal((html.match(/data:image\/png;base64,/g) || []).length, 5, 'Only referenced image payloads, one each');
  assert.ok(html.includes('&lt;/script&gt;')); assert.ok(!html.includes('corrupt.png'));
  // Cross-tab conflict and a failed transaction preserve unsaved edits and allow export.
  const conflict = await context.newPage(); await conflict.goto(new URL('admin.html', base).href);
  await conflict.locator('.draft-row').filter({ hasText: 'Tour Studio sample tour' }).click();
  await page.getByLabel('Tour title', { exact: true }).fill('Tour Studio edited in first tab');
  await expect(page.getByRole('status').first()).toHaveText('Saved');
  await conflict.getByLabel('Tour title', { exact: true }).fill('Conflicting tab edits');
  await expect(conflict.getByText('Could not save', { exact: true })).toBeVisible();
  await expect(conflict.getByRole('button', { name: 'Save as a new draft' })).toBeVisible();
  await expect(conflict.getByLabel('Tour title', { exact: true })).toHaveValue('Conflicting tab edits');
  await conflict.getByRole('button', { name: 'Save as a new draft' }).click();
  await expect(conflict.getByRole('status').first()).toHaveText('Saved');
  await conflict.close();
  await page.evaluate(() => {
    const original = IDBDatabase.prototype.transaction;
    let aborted = false;
    IDBDatabase.prototype.transaction = function (...args) {
      const tx = original.apply(this, args);
      if (args[1] === 'readwrite' && !aborted) { aborted = true; queueMicrotask(() => tx.abort()); }
      return tx;
    };
  });
  await page.getByLabel('Instruction', { exact: true }).fill('Unsaved after an interrupted transaction.');
  await expect(page.getByText('Could not save', { exact: true })).toBeVisible();
  const unsavedDownload = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Download HTML', exact: true }).click();
  await page.getByRole('button', { name: 'Download file', exact: true }).click();
  const unsaved = await unsavedDownload; await unsaved.saveAs(resolve('test-results/unsaved.html'));
  assert.ok((await readFile('test-results/unsaved.html', 'utf8')).includes('Unsaved after an interrupted transaction.'));
  await page.getByRole('button', { name: 'Retry save' }).click();
  await expect(page.getByRole('status').first()).toHaveText('Saved');
  await page.evaluate(async () => {
    const db = await new Promise(resolve => { const r = indexedDB.open('helloleads-tour-studio'); r.onsuccess = () => resolve(r.result); });
    await new Promise((resolve, reject) => { const tx = db.transaction('projects', 'readwrite'); tx.objectStore('projects').put({ schemaVersion: 99, id: 'future-draft', title: 'Future version draft', steps: [], assets: [], revision: 0 }); tx.oncomplete = resolve; tx.onerror = () => reject(tx.error); }); db.close();
  });
  await page.getByRole('button', { name: 'Back to projects' }).click();
  await page.locator('.draft-row').filter({ hasText: 'Future version draft' }).click();
  await expect(page.getByRole('alert')).toContainText('Unknown draft version');
  await context.close();

  await mkdir('test-results/offline-only', { recursive: true });
  const isolatedFile = resolve('test-results/offline-only/tour.html');
  await copyFile(output, isolatedFile);
  assert.equal(await readFile(isolatedFile, 'utf8'), html);
  const file = pathToFileURL(isolatedFile).href;
  for (const width of [1440, 768, 390]) {
    const offline = await browser.newContext({ offline: true, viewport: { width, height: width === 390 ? 844 : 900 }, reducedMotion: 'reduce' });
    const visitor = await offline.newPage(); track(visitor); const requests = [];
    visitor.on('request', r => { if (/^https?:/.test(r.url())) requests.push(r.url()); });
    await visitor.goto(file);
    await expect(active(visitor).getByRole('heading')).toHaveText('See where your leads stand');
    await next(visitor); await expect(active(visitor).getByRole('heading')).toHaveText('Organize leads into lists');
    await next(visitor); await expect(active(visitor).getByRole('heading')).toHaveText('Review your leads and customers');
    // Reordering put results before Search; use the preserved deep link for the branch.
    await visitor.goto(file + '#search-leads');
    await expect(active(visitor).locator('.body')).toHaveText(literal);
    await active(visitor).locator('.hotspot').click();
    await expect(active(visitor).getByRole('heading')).toHaveText('Search results');
    await next(visitor); await expect(active(visitor).getByRole('heading')).toHaveText('Review your follow-up calendar');
    await active(visitor).getByRole('link', { name: 'Back', exact: true }).click();
    await expect(active(visitor).getByRole('heading')).toHaveText('Search results');
    await active(visitor).getByRole('link', { name: 'Back', exact: true }).click();
    await expect(active(visitor).getByRole('heading')).toHaveText('Find a lead');
    await next(visitor); await expect(active(visitor).getByRole('heading')).toHaveText('Review your follow-up calendar');
    await visitor.goBack(); await expect(active(visitor).getByRole('heading')).toHaveText('Find a lead');
    await visitor.goForward(); await expect(active(visitor).getByRole('heading')).toHaveText('Review your follow-up calendar');
    await next(visitor); await next(visitor, 'Finish');
    await expect(visitor.getByRole('heading', { name: 'Tour complete' })).toBeVisible();
    await visitor.getByRole('link', { name: 'Restart', exact: true }).click();
    await expect(active(visitor).getByRole('heading')).toHaveText('See where your leads stand');
    await expect(active(visitor).locator('.back')).toHaveAttribute('aria-disabled', 'true');
    await visitor.keyboard.press('Escape');
    await expect(active(visitor).getByRole('button', { name: 'Show instructions' })).toBeFocused();
    await active(visitor).getByRole('button', { name: 'Show instructions' }).click();
    await visitor.screenshot({ path: `test-results/offline-${width}.png` });
    assert.deepEqual(requests, []); assert.equal(await visitor.locator('iframe, input[type=password]').count(), 0);
    await offline.close();
  }
  for (const scripts of [false, true]) {
    const fallback = await browser.newContext({ offline: true, javaScriptEnabled: scripts });
    if (scripts) await fallback.addInitScript(() => { history.pushState = history.replaceState = () => { throw new Error('History writes disabled'); }; Element.prototype.animate = undefined; });
    const visitor = await fallback.newPage(); track(visitor); await visitor.goto(file);
    const visible = () => visitor.locator('.tour-step:visible');
    await visible().getByRole('link', { name: 'Next', exact: true }).click();
    await expect(visible().getByRole('heading')).toHaveText('Organize leads into lists');
    await visible().getByRole('link', { name: 'Back', exact: true }).click();
    await expect(visible().getByRole('heading')).toHaveText('See where your leads stand');
    await visitor.goto(file + '#search-leads');
    await visible().locator('.hotspot').click(); await expect(visible().getByRole('heading')).toHaveText('Search results');
    await visible().getByRole('link', { name: 'Next', exact: true }).click();
    await visible().getByRole('link', { name: 'Next', exact: true }).click();
    await visible().getByRole('link', { name: 'Finish', exact: true }).click();
    await visitor.getByRole('link', { name: 'Restart', exact: true }).click();
    await expect(visible().getByRole('heading')).toHaveText('See where your leads stand');
    await fallback.close();
  }
  assert.deepEqual(errors, []);
  console.log(`Admin journey, uploads, persistence, branch history, conflict recovery, responsive editor and offline UI download passed.\nArtifact: ${output}`);
} catch (error) {
  if (editor && !editor.isClosed()) { await editor.screenshot({ path: 'test-results/admin-failure.png', fullPage: true }); console.error((await editor.locator('body').ariaSnapshot()).slice(-12000)); }
  console.error('Browser errors:', errors); throw error;
} finally { await browser.close(); }
