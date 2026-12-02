import assert from 'node:assert/strict';
import { mkdir, readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { chromium, expect } from '@playwright/test';

const base = process.argv[2] || 'http://127.0.0.1:5174/';
const browser = await chromium.launch({ channel: 'msedge' });
await mkdir('test-results', { recursive: true });
const errors = [];
let page;
try {
  const context = await browser.newContext({ viewport: { width: 1440, height: 1000 }, acceptDownloads: true });
  page = await context.newPage(); page.on('pageerror', e => errors.push(e.message));
  await page.goto(new URL('admin.html', base).href);
  await page.getByRole('button', { name: 'Edit sample tour', exact: true }).click();
  await page.getByRole('tab', { name: 'Tour editor', exact: true }).focus(); await page.keyboard.press('ArrowRight');
  await expect(page.getByRole('tab', { name: 'Animation', exact: true })).toBeFocused();
  await page.getByRole('button', { name: 'Create from steps', exact: true }).click();
  await page.getByLabel('Animation resolution', { exact: true }).selectOption('720');
  await expect(page.locator('.scene-select')).toHaveCount(6);
  await expect(page.getByRole('img', { name: 'Animation preview', exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Export video', exact: true })).toBeEnabled({ timeout: 30000 });
  await page.getByRole('button', { name: 'Play animation', exact: true }).click();
  await expect.poll(() => page.getByLabel('Animation time', { exact: true }).inputValue()).not.toBe('0');
  await page.getByRole('button', { name: 'Pause animation', exact: true }).click();
  await page.getByLabel('Animation time', { exact: true }).fill('2100');
  const frame = await page.locator('.animation-stage canvas').evaluate(c => c.toDataURL());
  await page.getByLabel('Animation time', { exact: true }).fill('12000');
  await page.getByLabel('Animation time', { exact: true }).fill('2100');
  await expect.poll(() => page.locator('.animation-stage canvas').evaluate(c => c.toDataURL())).toBe(frame);
  await page.getByRole('button', { name: 'Duplicate scene', exact: true }).click();
  await expect(page.locator('.scene-select')).toHaveCount(7);
  await page.getByRole('button', { name: 'Move scene down', exact: true }).click();
  await page.getByRole('button', { name: 'Remove scene', exact: true }).click();
  await expect(page.locator('.scene-select')).toHaveCount(6);
  for (let count = 6; count > 2; count--) { await page.locator('.scene-select').last().click(); await page.getByRole('button', { name: 'Remove scene', exact: true }).click(); }
  for (let i = 0; i < 2; i++) {
    await page.locator('.scene-select').nth(i).click();
    await page.getByLabel('Cursor travel (s)', { exact: true }).fill('0.6');
    await page.getByLabel('Scene duration (s)', { exact: true }).fill('1.6');
  }
  await page.getByRole('checkbox', { name: 'Automatic cursor destination', exact: true }).uncheck();
  await page.getByLabel('Cursor X (%)', { exact: true }).fill('60');
  await page.getByRole('checkbox', { name: 'Automatic cursor destination', exact: true }).check();
  await page.getByRole('checkbox', { name: 'Show instructions', exact: true }).check();
  await expect(page.getByRole('button', { name: 'Export video', exact: true })).toBeEnabled();
  await page.getByLabel('Animation time', { exact: true }).fill('2500');
  await page.screenshot({ path: 'test-results/animation-desktop.png', fullPage: true });
  for (const [width, aspect] of [[768, '1:1'], [390, '9:16']]) {
    await page.setViewportSize({ width, height: width === 390 ? 844 : 1000 });
    await page.getByRole('button', { name: 'Settings', exact: true }).click();
    await page.getByLabel('Animation aspect ratio', { exact: true }).selectOption(aspect);
    await page.screenshot({ path: `test-results/animation-settings-${width}.png`, fullPage: true });
    await page.getByRole('button', { name: 'Player', exact: true }).click();
    await expect(page.getByRole('img', { name: 'Animation preview', exact: true })).toBeVisible();
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false);
    await page.screenshot({ path: `test-results/animation-${width}.png`, fullPage: true });
  }
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.getByLabel('Animation aspect ratio', { exact: true }).selectOption('16:9');
  await expect(page.getByRole('status').first()).toHaveText('Saved');
  await page.reload(); await page.locator('.draft-row').filter({ hasText: 'Tour Studio sample tour' }).click();
  await page.getByRole('tab', { name: 'Animation', exact: true }).click();
  await expect(page.locator('.scene-select')).toHaveCount(2);
  await expect(page.locator('.animation-heading')).toContainText('4.1 seconds');
  await expect(page.getByRole('button', { name: 'Export video', exact: true })).toBeEnabled();
  // Reordering the original steps must not silently change the movie's scene order.
  const order = await page.locator('.scene-select').allTextContents();
  await page.getByRole('tab', { name: 'Tour editor', exact: true }).click();
  await page.getByRole('button', { name: 'Move down', exact: true }).click();
  await page.getByRole('tab', { name: 'Animation', exact: true }).click();
  assert.deepEqual(await page.locator('.scene-select').allTextContents(), order);
  const htmlDownload = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Download animation HTML', exact: true }).click();
  await page.getByRole('button', { name: 'Download file', exact: true }).click();
  const html = await htmlDownload, htmlPath = resolve('test-results/animation-offline.html'); await html.saveAs(htmlPath);
  const htmlText = await readFile(htmlPath, 'utf8');
  assert.equal((htmlText.match(/data:image\/png;base64,/g) || []).length, 2);
  for (const format of ['mp4', 'webm']) {
    await page.getByLabel('Video format', { exact: true }).selectOption(format);
    const downloadPromise = page.waitForEvent('download', { timeout: 120000 });
    await page.getByRole('button', { name: 'Export video', exact: true }).click();
    const download = await downloadPromise, path = resolve(`test-results/animation-test.${format}`); await download.saveAs(path);
    assert.ok((await readFile(path)).length > 1000);
    const metadata = await page.evaluate(async ({ bytes, type }) => {
      const video = document.createElement('video'), url = URL.createObjectURL(new Blob([new Uint8Array(bytes)], { type })); video.src = url;
      await new Promise((resolve, reject) => { video.onloadeddata = resolve; video.onerror = () => reject(new Error('Downloaded video could not decode')); });
      const result = { duration: video.duration, width: video.videoWidth, height: video.videoHeight };
      video.currentTime = video.duration - .05; await new Promise(resolve => { video.onseeked = resolve; });
      const c = document.createElement('canvas'); c.width = 1280; c.height = 720; c.getContext('2d').drawImage(video, 0, 0); result.finalFrame = c.toDataURL(); URL.revokeObjectURL(url); return result;
    }, { bytes: [...await readFile(path)], type: `video/${format}` });
    assert.ok(Math.abs(metadata.duration - 4.1) < .05, `Correct ${format} duration`); assert.equal(metadata.width, 1280); assert.equal(metadata.height, 720);
    assert.ok(metadata.finalFrame.length > 5000, 'Final encoded frame contains the screenshot');
  }
  await page.getByLabel('Animation aspect ratio', { exact: true }).selectOption('9:16');
  await page.getByLabel('Animation resolution', { exact: true }).selectOption('1080');
  await page.getByLabel('Animation frame rate', { exact: true }).selectOption('24');
  await expect(page.getByRole('button', { name: 'Export video', exact: true })).toBeEnabled();
  await page.getByLabel('Video format', { exact: true }).selectOption('mp4');
  const portraitDownload = page.waitForEvent('download', { timeout: 120000 });
  await page.getByRole('button', { name: 'Export video', exact: true }).click();
  const portrait = await portraitDownload; await portrait.saveAs(resolve('test-results/animation-portrait-1080.mp4'));
  const portraitMetadata = await page.evaluate(async bytes => {
    const video = document.createElement('video'), url = URL.createObjectURL(new Blob([new Uint8Array(bytes)], { type: 'video/mp4' })); video.src = url;
    await new Promise((resolve, reject) => { video.onloadeddata = resolve; video.onerror = reject; });
    const result = [video.videoWidth, video.videoHeight, video.duration]; URL.revokeObjectURL(url); return result;
  }, [...await readFile('test-results/animation-portrait-1080.mp4')]);
  assert.equal(portraitMetadata[0], 1080); assert.equal(portraitMetadata[1], 1920); assert.ok(Math.abs(portraitMetadata[2] - 4.1) < .05);
  await page.getByRole('button', { name: 'Export video', exact: true }).click();
  await page.getByRole('button', { name: 'Cancel export', exact: true }).click();
  await expect(page.getByText('Export canceled. Your scenes are unchanged.', { exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Export video', exact: true })).toBeEnabled();
  // A deleted source remains an intelligible, repairable scene in the saved movie.
  await page.getByRole('tab', { name: 'Tour editor', exact: true }).click();
  await page.locator('.step-select').filter({ hasText: 'See where your leads stand' }).click();
  await page.getByRole('button', { name: 'Delete', exact: true }).click(); await page.getByRole('button', { name: 'Delete step', exact: true }).click();
  await page.getByRole('tab', { name: 'Animation', exact: true }).click();
  await expect(page.getByRole('alert')).toContainText('source step was deleted');
  await expect(page.getByRole('button', { name: 'Export video', exact: true })).toBeDisabled();
  await page.locator('.scene-select').filter({ hasText: 'Missing step' }).click();
  await page.getByLabel('Scene source step', { exact: true }).selectOption('leads');
  await expect(page.getByRole('button', { name: 'Export video', exact: true })).toBeEnabled();
  await context.close();
  const offline = await browser.newContext({ offline: true, viewport: { width: 390, height: 844 } });
  const visitor = await offline.newPage(), network = []; visitor.on('pageerror', e => errors.push(e.message)); visitor.on('request', r => { if (/^https?:/.test(r.url())) network.push(r.url()); });
  await visitor.goto(pathToFileURL(htmlPath).href);
  await expect(visitor.getByRole('button', { name: 'Play', exact: true })).toBeEnabled();
  await visitor.getByRole('button', { name: 'Play', exact: true }).click();
  await visitor.getByRole('button', { name: 'Scenes', exact: true }).click();
  const chapters = visitor.getByRole('dialog', { name: 'Animation scenes' });
  await expect(chapters.locator('[aria-current=step]')).toContainText('See where your leads stand');
  await chapters.getByRole('button', { name: /Organize leads into lists/ }).click();
  await expect(visitor.locator('#seek')).toHaveValue('1600');
  await expect(visitor.getByRole('button', { name: 'Play', exact: true })).toBeFocused();
  await visitor.getByRole('slider', { name: 'Animation time' }).fill('4100');
  await expect(visitor.getByRole('status')).toContainText('2 of 2');
  await visitor.getByRole('button', { name: 'Restart', exact: true }).click();
  await expect(visitor.getByRole('slider', { name: 'Animation time' })).toHaveValue('0');
  await visitor.getByRole('checkbox', { name: 'Reduced motion', exact: true }).check();
  await visitor.getByRole('button', { name: 'Play', exact: true }).click();
  await expect(visitor.getByRole('button', { name: 'Pause', exact: true })).toBeVisible();
  await visitor.screenshot({ path: 'test-results/animation-offline-phone.png' });
  assert.deepEqual(network, []); await offline.close();
  const noEncoder = await browser.newContext(); await noEncoder.addInitScript(() => { window.VideoEncoder = undefined; });
  const fallback = await noEncoder.newPage(); await fallback.goto(new URL('admin.html', base).href);
  await fallback.getByRole('button', { name: 'Edit sample tour', exact: true }).click();
  await fallback.getByRole('tab', { name: 'Animation', exact: true }).click(); await fallback.getByRole('button', { name: 'Create from steps', exact: true }).click();
  await expect(fallback.getByText('Video encoding is unavailable in this browser. Animation HTML is available.', { exact: true })).toBeVisible();
  await expect(fallback.getByRole('button', { name: 'Export video', exact: true })).toBeDisabled();
  await expect(fallback.getByRole('button', { name: 'Download animation HTML', exact: true })).toBeEnabled(); await noEncoder.close();
  assert.deepEqual(errors, []);
  console.log('Animation scenes, camera/cursor scrubbing, captions, responsive controls, persistence, source repair, MP4/WebM downloads, cancellation and standalone offline playback passed.');
} catch (error) {
  if (page && !page.isClosed()) { await page.screenshot({ path: 'test-results/animation-failure.png', fullPage: true }); console.error((await page.locator('body').ariaSnapshot()).slice(-16000)); }
  console.error('Browser errors:', errors); throw error;
} finally { await browser.close(); }
