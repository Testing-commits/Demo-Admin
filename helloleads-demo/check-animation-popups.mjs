import assert from 'node:assert/strict';
import { mkdir, readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { chromium, expect } from '@playwright/test';

const base = process.argv[2] || 'http://127.0.0.1:5175/';
const browser = await chromium.launch({ channel: 'msedge' });
const errors = []; let page;
await mkdir('test-results', { recursive: true });
try {
  const context = await browser.newContext({ viewport: { width: 1440, height: 1000 }, acceptDownloads: true });
  page = await context.newPage(); page.on('pageerror', e => errors.push(e.message));
  await page.goto(new URL('admin.html', base).href);
  await page.getByRole('button', { name: 'Edit sample tour', exact: true }).click();
  await page.getByRole('tab', { name: 'Animation', exact: true }).click();
  await page.getByRole('button', { name: 'Create from steps', exact: true }).click();
  await page.getByLabel('Animation resolution', { exact: true }).selectOption('720');
  for (let count = 6; count > 2; count--) { await page.locator('.scene-select').last().click(); await page.getByRole('button', { name: 'Remove scene', exact: true }).click(); }
  for (let i = 0; i < 2; i++) {
    await page.locator('.scene-select').nth(i).click();
    await page.getByLabel('Cursor travel (s)', { exact: true }).fill('0.6');
    await page.getByLabel('Scene duration (s)', { exact: true }).fill('1.6');
    await page.getByRole('checkbox', { name: 'Show details after click', exact: true }).check();
    await page.getByLabel('Popup reading time (s)', { exact: true }).fill('1');
  }
  await page.locator('.scene-select').first().click();
  await page.getByRole('checkbox', { name: 'Use source step text', exact: true }).uncheck();
  await page.getByLabel('Detail title', { exact: true }).fill('Search details');
  const detailText = page.getByLabel('Detail text', { exact: true });
  await detailText.fill('Read this before continuing. <img onerror=bad()> is literal text.');
  await detailText.evaluate(e => { e.focus(); e.setSelectionRange(0, 4); });
  await detailText.press('Control+b');
  await page.getByRole('checkbox', { name: 'Simulate click', exact: true }).uncheck();
  await expect(page.getByRole('checkbox', { name: 'Show details after click', exact: true })).not.toBeChecked();
  await expect(page.getByRole('checkbox', { name: 'Show details after click', exact: true })).toBeDisabled();
  await page.getByRole('checkbox', { name: 'Simulate click', exact: true }).check();
  await page.getByRole('checkbox', { name: 'Show details after click', exact: true }).check();
  await expect(detailText).toHaveValue('Read this before continuing. <img onerror=bad()> is literal text.');
  await detailText.fill('Details '.repeat(1800));
  await expect(page.getByRole('alert')).toContainText('too long for a video frame');
  await expect(page.getByRole('button', { name: 'Export video', exact: true })).toBeDisabled();
  await detailText.fill('Read this before continuing. <img onerror=bad()> is literal text.');
  await detailText.evaluate(e => { e.focus(); e.setSelectionRange(0, 4); }); await detailText.press('Control+b');
  await page.getByRole('checkbox', { name: 'Show instructions', exact: true }).check();
  await expect(page.locator('.animation-heading')).toContainText('6.1 seconds');
  await expect(page.getByRole('button', { name: 'Export video', exact: true })).toBeEnabled({ timeout: 30000 });
  const slider = page.getByLabel('Animation time', { exact: true }), dialog = page.getByRole('dialog');
  await page.getByRole('button', { name: 'Play animation', exact: true }).click();
  await expect(dialog).toHaveAccessibleName('Search details');
  await expect(dialog.getByRole('button', { name: 'Resume', exact: true })).toBeFocused();
  await expect(slider).toHaveValue('1130');
  await expect(dialog.locator('strong')).toHaveText('Read');
  await expect(dialog.locator('img')).toHaveCount(0);
  const frozen = await page.locator('.animation-stage canvas').evaluate(c => c.toDataURL());
  await page.waitForTimeout(1400);
  await expect(slider).toHaveValue('1130');
  assert.equal(await page.locator('.animation-stage canvas').evaluate(c => c.toDataURL()), frozen);
  for (const width of [1440, 768, 390]) {
    await page.setViewportSize({ width, height: width === 390 ? 844 : 1000 });
    await expect(dialog).toBeVisible();
    const inside = await dialog.evaluate(e => { const d = e.getBoundingClientRect(), s = e.parentElement.getBoundingClientRect(); return d.left >= s.left && d.top >= s.top && d.right <= s.right + 1 && d.bottom <= s.bottom + 1; });
    assert.ok(inside, `Popup remains in the ${width}px stage`);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false);
    await page.screenshot({ path: `test-results/animation-details-${width}.png`, fullPage: true });
  }
  await page.setViewportSize({ width: 1440, height: 1000 });
  await dialog.getByRole('button', { name: 'Resume', exact: true }).click();
  await expect(dialog).not.toBeVisible();
  await expect(dialog).toBeVisible();
  await expect(slider).toHaveValue('4280');
  await expect(dialog).not.toHaveAccessibleName('Search details');
  await dialog.press('Escape');
  await expect(dialog).not.toBeVisible(); await expect(slider).toHaveValue('5280');
  await expect(page.getByRole('button', { name: 'Play animation', exact: true })).toBeFocused();
  await page.waitForTimeout(150); await expect(slider).toHaveValue('5280');
  await page.getByRole('button', { name: 'Restart animation', exact: true }).click();
  await expect(slider).toHaveValue('0');
  await slider.focus(); await slider.fill('1450');
  await expect(dialog).toBeVisible(); await expect(slider).toBeFocused();
  await page.getByRole('button', { name: 'Play animation', exact: true }).click();
  await expect(slider).toHaveValue('4280');
  await dialog.getByRole('button', { name: 'Resume', exact: true }).click();
  await expect(slider).toHaveValue('6100');
  await page.getByRole('button', { name: 'Restart animation', exact: true }).click();
  await page.getByRole('checkbox', { name: 'Reduced motion', exact: true }).check();
  await page.getByRole('button', { name: 'Play animation', exact: true }).click();
  await expect(dialog).toHaveAccessibleName('Search details'); await expect(slider).toHaveValue('1130');
  await dialog.getByRole('button', { name: 'Close details and stay paused', exact: true }).click();
  await page.getByRole('checkbox', { name: 'Reduced motion', exact: true }).uncheck();
  // Long readable details scroll inside a short phone frame, keeping Resume reachable.
  await page.getByLabel('Detail title', { exact: true }).fill('Before opening the lead stage, review the information available in the dashboard and choose the next action that matches your workflow.');
  await detailText.fill('Review your current leads, then continue to the next action. '.repeat(12));
  await page.setViewportSize({ width: 390, height: 667 }); await page.getByRole('button', { name: 'Player', exact: true }).click();
  await slider.fill('1130'); await expect(dialog.getByRole('button', { name: 'Resume', exact: true })).toBeInViewport();
  assert.ok(await dialog.locator('.animation-detail-body').evaluate(e => e.scrollHeight > e.clientHeight), 'Long details scroll within the popup');
  assert.ok(await dialog.evaluate(e => e.scrollHeight <= e.clientHeight + 1), 'The footer stays within the popup');
  await page.screenshot({ path: 'test-results/animation-details-long-390.png', fullPage: true });
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.getByLabel('Detail title', { exact: true }).fill('Search details');
  await detailText.fill('Read this before continuing. <img onerror=bad()> is literal text.');
  await detailText.evaluate(e => { e.focus(); e.setSelectionRange(0, 4); }); await detailText.press('Control+b');
  await page.getByRole('button', { name: 'Restart animation', exact: true }).click();
  await expect(page.getByRole('status').first()).toHaveText('Saved');
  await page.reload(); await page.locator('.draft-row').filter({ hasText: 'Tour Studio sample tour' }).click();
  await page.getByRole('tab', { name: 'Animation', exact: true }).click();
  await expect(page.locator('.animation-heading')).toContainText('6.1 seconds');
  await expect(page.getByRole('checkbox', { name: 'Show details after click', exact: true })).toBeChecked();
  await expect(page.getByLabel('Detail title', { exact: true })).toHaveValue('Search details');
  await expect(page.getByRole('button', { name: 'Export video', exact: true })).toBeEnabled();
  const htmlDownload = page.waitForEvent('download'); await page.getByRole('button', { name: 'Download animation HTML', exact: true }).click();
  await page.getByRole('button', { name: 'Download file', exact: true }).click();
  const htmlPath = resolve('test-results/animation-details-offline.html'); await (await htmlDownload).saveAs(htmlPath);
  for (const format of ['mp4', 'webm']) {
    await page.getByLabel('Video format', { exact: true }).selectOption(format);
    const download = page.waitForEvent('download', { timeout: 120000 }); await page.getByRole('button', { name: 'Export video', exact: true }).click();
    const path = resolve(`test-results/animation-details.${format}`); await (await download).saveAs(path);
    const result = await page.evaluate(async ({ bytes, format }) => {
      const video = document.createElement('video'), url = URL.createObjectURL(new Blob([new Uint8Array(bytes)], { type: `video/${format}` })); video.src = url;
      await new Promise((resolve, reject) => { video.onloadeddata = resolve; video.onerror = reject; });
      const canvas = document.createElement('canvas'); canvas.width = video.videoWidth; canvas.height = video.videoHeight; const ctx = canvas.getContext('2d');
      const frames = [];
      for (const t of [.9, 1.3, 1.9, 2.3]) { video.currentTime = t; await new Promise(resolve => { video.onseeked = resolve; }); ctx.drawImage(video, 0, 0); frames.push(ctx.getImageData(0, 0, canvas.width, canvas.height).data); }
      const difference = (a, b) => { let sum = 0; for (let i = 0; i < a.length; i++) sum += Math.abs(a[i] - b[i]); return sum / a.length; };
      const result = { duration: video.duration, width: canvas.width, height: canvas.height, heldDifference: difference(frames[1], frames[2]), appears: difference(frames[0], frames[1]), disappears: difference(frames[2], frames[3]) };
      URL.revokeObjectURL(url); return result;
    }, { bytes: [...await readFile(path)], format });
    assert.ok(Math.abs(result.duration - 6.1) < .05); assert.equal(result.width, 1280); assert.equal(result.height, 720);
    assert.ok(result.heldDifference < .5, `${format} freezes the details frame: ${result.heldDifference}`);
    assert.ok(result.appears > 1 && result.disappears > 1, `${format} includes and clears the detail card`);
    console.log(`${format} timed popup verified:`, result);
  }
  await context.close();
  const offline = await browser.newContext({ offline: true, viewport: { width: 390, height: 844 } });
  const visitor = await offline.newPage(), network = []; visitor.on('pageerror', e => errors.push(e.message)); visitor.on('request', r => { if (/^https?:/.test(r.url())) network.push(r.url()); });
  await visitor.goto(pathToFileURL(htmlPath).href);
  await expect(visitor.locator('#play')).toBeEnabled(); await visitor.locator('#play').click();
  const details = visitor.getByRole('dialog'), offlineSlider = visitor.getByRole('slider', { name: 'Animation time' });
  await expect(details).toHaveAccessibleName('Search details'); await expect(details.getByRole('button', { name: 'Resume', exact: true })).toBeFocused();
  await expect(offlineSlider).toHaveValue('1130'); await visitor.waitForTimeout(1400); await expect(offlineSlider).toHaveValue('1130');
  await expect(details.locator('strong')).toHaveText('Read'); await expect(details.locator('img')).toHaveCount(0);
  await visitor.screenshot({ path: 'test-results/animation-details-offline-390.png', fullPage: true });
  assert.equal(await visitor.evaluate(() => document.documentElement.scrollWidth > innerWidth), false);
  await details.getByRole('button', { name: 'Resume', exact: true }).click();
  await expect(offlineSlider).toHaveValue('4280'); await details.press('Escape');
  await expect(details).toBeHidden(); await expect(offlineSlider).toHaveValue('5280'); await expect(visitor.locator('#play')).toBeFocused();
  await visitor.locator('#restart').click(); await offlineSlider.focus(); await offlineSlider.fill('1500'); await expect(offlineSlider).toBeFocused();
  await expect(details).toBeVisible(); await visitor.locator('#play').click(); await expect(offlineSlider).toHaveValue('4280');
  await details.getByRole('button', { name: 'Resume', exact: true }).click(); await expect(offlineSlider).toHaveValue('6100');
  await visitor.locator('#reduced').check(); await visitor.locator('#restart').click(); await visitor.locator('#play').click();
  await expect(offlineSlider).toHaveValue('1130');
  assert.deepEqual(network, []); await offline.close(); assert.deepEqual(errors, []);
  console.log('Click details authoring, formatting, persistence, exact pause/resume, replay, seeking, reduced motion, responsive dialogs, timed MP4/WebM and offline HTML passed.');
} catch (error) {
  if (page && !page.isClosed()) { await page.screenshot({ path: 'test-results/animation-details-failure.png', fullPage: true }); console.error((await page.locator('body').ariaSnapshot()).slice(-14000)); }
  console.error('Browser errors:', errors); throw error;
} finally { await browser.close(); }
