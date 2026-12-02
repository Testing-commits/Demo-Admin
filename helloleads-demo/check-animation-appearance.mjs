import assert from 'node:assert/strict';
import { readFile, mkdir } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { chromium, expect } from '@playwright/test';
import { compileTimeline } from './src/animation/model.js';
import { evaluateTimeline } from './src/animation/timeline.js';
import { animationView } from './src/animation/renderer.js';

const base = process.argv[2] || 'http://127.0.0.1:5175/';
const browser = await chromium.launch({ channel: 'msedge' }), errors = [];
let page;
await mkdir('test-results', { recursive: true });
const closeColor = (a, b, tolerance = 10) => a.slice(0, 3).every((v, i) => Math.abs(v - b[i]) <= tolerance);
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
    await page.getByLabel('Video popup position', { exact: true }).selectOption(i === 0 ? 'bottom-right' : 'top-left');
    await page.getByRole('checkbox', { name: 'Show backdrop behind popup', exact: true }).setChecked(i === 0);
  }
  await page.locator('.scene-select').first().click();
  await expect(page.getByRole('button', { name: 'Export video', exact: true })).toBeEnabled({ timeout: 30000 });
  await page.getByRole('button', { name: 'Preview popup in video', exact: true }).click();
  await expect(page.getByRole('slider', { name: 'Animation time' })).toHaveValue('1130');
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(page.getByText('Video frame preview:', { exact: false })).toBeVisible();
  const canvas = page.locator('.animation-stage canvas');
  const pixel = (x, y) => canvas.evaluate((c, p) => [...c.getContext('2d').getImageData(p.x, p.y, 1, 1).data], { x, y });

  assert.ok(closeColor(await pixel(1240, 680), [255, 255, 255], 0), 'Native preview pins the card at bottom right');
  await expect(page.getByRole('status').first()).toHaveText('Saved');
  const saved = await page.evaluate(async () => {
    const db = await new Promise((resolve, reject) => { const r = indexedDB.open('helloleads-tour-studio', 1); r.onsuccess = () => resolve(r.result); r.onerror = reject; });
    return await new Promise((resolve, reject) => { const r = db.transaction('projects').objectStore('projects').getAll(); r.onsuccess = () => resolve(r.result[0]); r.onerror = reject; });
  });
  const compiled = compileTimeline(saved, saved.animation), pose = evaluateTimeline(compiled, 1130, animationView(1280, 720, false)), target = pose.scene.step.target;
  const clearPoint = { x: Math.round(pose.camera.x + (target.x + target.w * .2) * pose.scene.asset.width * pose.camera.scale), y: Math.round(pose.camera.y + (target.y + target.h * .2) * pose.scene.asset.height * pose.camera.scale) };
  const clearPixel = await pixel(clearPoint.x, clearPoint.y), dimmed = await pixel(10, 10);
  await page.getByRole('checkbox', { name: 'Show backdrop behind popup', exact: true }).uncheck();
  await expect.poll(() => pixel(10, 10)).not.toEqual(dimmed);
  assert.deepEqual(await pixel(clearPoint.x, clearPoint.y), clearPixel, 'The spotlight keeps the clicked button undimmed');
  await page.getByRole('checkbox', { name: 'Show backdrop behind popup', exact: true }).check();
  await expect.poll(async () => closeColor(await pixel(10, 10), dimmed, 2)).toBe(true);
  for (const [placement, point] of [['top-left', [40, 40]], ['top-right', [1240, 40]], ['bottom-left', [40, 680]], ['bottom-right', [1240, 680]]]) {
    await page.getByLabel('Video popup position', { exact: true }).selectOption(placement);
    await expect.poll(() => pixel(...point)).toEqual([255, 255, 255, 255]);
  }
  await page.getByLabel('Video popup position', { exact: true }).selectOption('center');
  await page.screenshot({ path: 'test-results/animation-appearance-center.png', fullPage: true });
  await page.getByLabel('Video popup position', { exact: true }).selectOption('bottom-right');
  for (const width of [1440, 768, 390]) {
    await page.setViewportSize({ width, height: width === 390 ? 844 : 1000 });
    await expect(canvas).toBeVisible(); assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false);
    await page.screenshot({ path: `test-results/animation-appearance-video-${width}.png`, fullPage: true });
  }
  // The interactive player uses the same appearance and still stops at the next click.
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.getByRole('button', { name: 'Restart animation', exact: true }).click();
  await page.getByRole('button', { name: 'Play animation', exact: true }).click();
  await expect(page.getByRole('dialog')).toBeVisible();
  const card = await page.getByRole('dialog').boundingBox(), surface = await canvas.boundingBox();
  const inset = Math.min(surface.width, surface.height) / 30;
  assert.ok(Math.abs(card.x + card.width - surface.x - surface.width + inset) < 2 && Math.abs(card.y + card.height - surface.y - surface.height + inset) < 2, 'Interactive card uses bottom-right placement');
  await page.getByRole('dialog').getByRole('button', { name: 'Resume', exact: true }).click();
  await expect(page.getByRole('slider', { name: 'Animation time' })).toHaveValue('4280');
  const secondBackground = await pixel(10, 10);
  await page.getByRole('button', { name: 'Restart animation', exact: true }).click();
  await expect(page.getByRole('status').first()).toHaveText('Saved');
  await page.reload(); await page.locator('.draft-row').filter({ hasText: 'Tour Studio sample tour' }).click();
  await page.getByRole('tab', { name: 'Animation', exact: true }).click();
  await expect(page.getByLabel('Video popup position', { exact: true })).toHaveValue('bottom-right');
  await expect(page.getByRole('checkbox', { name: 'Show backdrop behind popup', exact: true })).toBeChecked();
  await page.locator('.scene-select').nth(1).click();
  await expect(page.getByLabel('Video popup position', { exact: true })).toHaveValue('top-left');
  await expect(page.getByRole('checkbox', { name: 'Show backdrop behind popup', exact: true })).not.toBeChecked();
  assert.equal(saved.steps[0].popup.placement, 'above', 'Video placement preserves the source tour');
  await expect(page.getByRole('button', { name: 'Export video', exact: true })).toBeEnabled();
  const htmlDownload = page.waitForEvent('download'); await page.getByRole('button', { name: 'Download animation HTML', exact: true }).click();
  await page.getByRole('button', { name: 'Download file', exact: true }).click();
  const htmlPath = resolve('test-results/animation-appearance-offline.html'); await (await htmlDownload).saveAs(htmlPath);
  for (const format of ['mp4', 'webm']) {
    await page.getByLabel('Video format', { exact: true }).selectOption(format);
    const download = page.waitForEvent('download', { timeout: 120000 }); await page.getByRole('button', { name: 'Export video', exact: true }).click();
    const path = resolve(`test-results/animation-appearance.${format}`); await (await download).saveAs(path);
    const frames = await page.evaluate(async ({ bytes, format, clearPoint }) => {
      const video = document.createElement('video'), url = URL.createObjectURL(new Blob([new Uint8Array(bytes)], { type: `video/${format}` })); video.src = url;
      await new Promise((resolve, reject) => { video.onloadeddata = resolve; video.onerror = reject; });
      const c = document.createElement('canvas'); c.width = video.videoWidth; c.height = video.videoHeight; const ctx = c.getContext('2d'), samples = [];
      for (const t of [1.3, 4.5]) { video.currentTime = t; await new Promise(resolve => { video.onseeked = resolve; }); ctx.drawImage(video, 0, 0); const pixel = (x, y) => [...ctx.getImageData(x, y, 1, 1).data]; samples.push({ background: pixel(10, 10), bottomRight: pixel(1240, 680), topLeft: pixel(40, 40), clear: pixel(clearPoint.x, clearPoint.y) }); }
      URL.revokeObjectURL(url); return { samples, duration: video.duration, width: c.width, height: c.height };
    }, { bytes: [...await readFile(path)], format, clearPoint });
    assert.ok(Math.abs(frames.duration - 6.1) < .05); assert.equal(frames.width, 1280); assert.equal(frames.height, 720);
    assert.ok(closeColor(frames.samples[0].background, dimmed), `${format} includes the backdrop`);
    assert.ok(closeColor(frames.samples[0].clear, clearPixel, 15), `${format} preserves the button spotlight`);
    assert.ok(closeColor(frames.samples[0].bottomRight, [255, 255, 255]), `${format} has a bottom-right popup`);
    assert.ok(closeColor(frames.samples[1].background, secondBackground), `${format} respects a scene with backdrop off`);
    assert.ok(closeColor(frames.samples[1].topLeft, [255, 255, 255]), `${format} has a top-left popup in the next scene`);
    console.log(`${format}: backdrop, spotlight and per-scene positions verified in decoded frames.`);
  }
  await context.close();
  const offline = await browser.newContext({ offline: true, viewport: { width: 1280, height: 900 } }), visitor = await offline.newPage(), network = [];
  visitor.on('pageerror', e => errors.push(e.message)); visitor.on('request', r => { if (/^https?:/.test(r.url())) network.push(r.url()); });
  await visitor.goto(pathToFileURL(htmlPath).href); await expect(visitor.locator('#play')).toBeEnabled(); await visitor.locator('#play').click();
  await expect(visitor.getByRole('dialog')).toBeVisible(); await expect(visitor.locator('#seek')).toHaveValue('1130');
  const rgb = await visitor.locator('#animation').evaluate(c => [...c.getContext('2d').getImageData(10, 10, 1, 1).data]); assert.ok(closeColor(rgb, dimmed, 2));
  const bounds = await visitor.getByRole('dialog').boundingBox(), image = await visitor.locator('#animation').boundingBox();
  assert.ok(bounds.x > image.x + image.width / 2 && bounds.y > image.y + image.height / 2);
  await visitor.setViewportSize({ width: 390, height: 844 });
  await expect.poll(() => visitor.getByRole('dialog').evaluate(e => { const a = e.getBoundingClientRect(), b = e.parentElement.getBoundingClientRect(); return a.left >= b.left && a.top >= b.top && a.right <= b.right && a.bottom <= b.bottom; })).toBe(true);
  await visitor.screenshot({ path: 'test-results/animation-appearance-offline-390.png', fullPage: true });
  await visitor.getByRole('dialog').getByRole('button', { name: 'Resume', exact: true }).click(); await expect(visitor.locator('#seek')).toHaveValue('4280');
  const clearBackground = await visitor.locator('#animation').evaluate(c => [...c.getContext('2d').getImageData(10, 10, 1, 1).data]); assert.deepEqual(clearBackground, secondBackground);
  assert.deepEqual(network, []); await offline.close(); assert.deepEqual(errors, []);
  console.log('Video-frame preview, all position presets, backdrop toggle, clear spotlight, persistence, independent scenes, native MP4/WebM output and offline HTML appearance passed.');
} catch (error) {
  if (page && !page.isClosed()) { await page.screenshot({ path: 'test-results/animation-appearance-failure.png', fullPage: true }); console.error((await page.locator('body').ariaSnapshot()).slice(-12000)); }
  console.error('Browser errors:', errors); throw error;
} finally { await browser.close(); }
