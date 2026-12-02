import assert from 'node:assert/strict';
import { chromium, expect } from '@playwright/test';
import { pathToFileURL } from 'node:url';
import { mkdir, readFile } from 'node:fs/promises';
import { resolve } from 'node:path';

const browser = await chromium.launch({ channel: 'msedge' });
try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 });
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  const click = name => page.getByRole('button', { name, exact: true }).click();
  await page.goto(new URL('admin.html', process.argv[2] || 'http://127.0.0.1:5174/').href);
  await click('Edit sample tour');
  await page.getByLabel('Show details after click').check();
  await page.getByLabel('Step playback zoom').fill('2');
  await page.getByLabel('Placement', { exact: true }).selectOption('top-center');
  await page.getByLabel('Pop-up width').selectOption('compact');
  await page.locator('.step-select').nth(1).click();
  await page.getByLabel('Image for this step').selectOption('dashboard');
  await page.getByLabel('Target shape').selectOption('point');
  await page.locator('.step-select').first().click();
  await click('Preview');
  const tour = page.frameLocator('iframe');
  await expect(tour.locator('.active .popup')).toBeHidden();
  await tour.locator('.active .hotspot').click();
  await expect(tour.locator('.active .popup')).toBeVisible();
  const frame = await tour.locator('.active .screen').boundingBox();
  assert.ok(frame.width > 1440, 'Step playback zoom enlarges the screenshot around the target');
  await tour.locator('.active .browse').click();
  await tour.getByRole('dialog', { name: 'Tour steps' }).getByRole('button', { name: /Find a lead/ }).click();
  await expect(tour.locator('.active .popup h2')).toHaveText('Find a lead');
  await tour.locator('.active .back').click();
  await expect(tour.locator('.active')).toHaveAttribute('id', 'dashboard');
  await tour.locator('.active .hotspot').press('ArrowRight');
  await expect(tour.locator('.active .popup')).toBeVisible();
  const pointKeyframes = await tour.locator('.active .next').evaluate(link => {
    link.click();
    const point = document.querySelector('.active .hotspot.point');
    return point.getAnimations().flatMap(a => a.effect.getKeyframes().map(frame => frame.transform));
  });
  assert.ok(pointKeyframes.length >= 2 && pointKeyframes.every(transform => !transform.includes('scale')), 'A point translates at its own aspect ratio');
  await expect(tour.locator('.active .popup')).toBeVisible();
  await click('End preview');

  await page.getByRole('tab', { name: 'Animation', exact: true }).click();
  await click('Create from steps');
  await expect(page.getByLabel('Show details after click')).toBeChecked();
  await expect(page.getByLabel('Animation resolution')).toHaveValue('source');
  await page.getByLabel('Default camera zoom').fill('2.3');
  await expect(page.getByLabel('Camera zoom', { exact: true })).toHaveValue('2.3');
  await page.getByLabel('Camera zoom', { exact: true }).fill('1.4');
  await page.getByLabel('Cursor style').selectOption('hand');
  await click('Full-Screen Preview');
  await page.locator('.full-preview').getByRole('button', { name: 'Scenes', exact: true }).click();
  const sceneList = page.getByRole('dialog', { name: 'Animation scenes', exact: true });
  await sceneList.getByRole('button', { name: /Find a lead/ }).click();
  await expect(page.locator('.scene-select[aria-current=true]')).toContainText('Find a lead');
  await click('Exit preview');
  await page.locator('.scene-select').first().click();
  await page.getByLabel('Video only (hide playback controls)').check();
  await click('Full-Screen Preview');
  await expect(page.locator('.full-preview')).toBeVisible();
  await expect(page.locator('.playback-controls')).toBeHidden();
  const canvas = page.locator('.animation-stage canvas');
  await expect.poll(() => canvas.evaluate(c => c.width >= Math.floor(c.clientWidth * devicePixelRatio))).toBe(true);
  await click('Play video');
  const dialog = page.getByRole('dialog', {name: /See where your leads stand/});
  await expect(dialog.getByText('Resume')).toBeVisible();
  const pausedTime = await page.getByLabel('Animation time').inputValue();
  await page.waitForTimeout(3300);
  await expect(page.getByLabel('Animation time')).toHaveValue(pausedTime);
  await dialog.getByText('Resume').click();
  await expect(dialog).toBeHidden();
  await click('Exit preview');
  await expect(page.locator('.full-preview')).toHaveCount(0);
  const download = page.waitForEvent('download');
  await click('Download animation HTML');
  await expect(page.getByRole('radio', { name: /Animation only/ })).toBeChecked();
  await page.getByRole('radio', { name: /Full-screen animation/ }).check();
  await page.getByRole('button', { name: 'Download file', exact: true }).click();
  await mkdir('test-results', { recursive: true });
  const path = resolve('test-results/video-only-preview.html');
  await (await download).saveAs(path);
  const offline = await browser.newContext({ offline: true, viewport: {width: 390, height: 667} });
  const visitor = await offline.newPage();
  visitor.on('pageerror', e => errors.push(e.message));
  await visitor.goto(pathToFileURL(path).href);
  await expect(visitor.locator('#play')).toBeVisible();
  await expect(visitor.locator('#seek')).toBeHidden();
  await expect(visitor.locator('#resume')).toBeVisible();
  await expect(visitor.locator('#resume')).toBeInViewport();
  const stop = await visitor.locator('#seek').inputValue();
  await visitor.waitForTimeout(3300);
  await expect(visitor.locator('#seek')).toHaveValue(stop);
  await visitor.locator('#resume').click();
  await expect(visitor.locator('#details')).toBeHidden();
  await expect.poll(() => visitor.locator('#seek').inputValue()).not.toBe(stop);
  // Verify the native-size preset reaches the encoder as well as both preview players.
  while (await page.locator('.scene-select').count() > 1) {
    await page.locator('.scene-select').last().click(); await click('Remove scene');
  }
  await page.getByLabel('Video format').selectOption('mp4');
  const movie = page.waitForEvent('download');
  await click('Export video');
  const moviePath = resolve('test-results/source-size.mp4'); await (await movie).saveAs(moviePath);
  const dimensions = await page.evaluate(async bytes => {
    const video = document.createElement('video'), url = URL.createObjectURL(new Blob([new Uint8Array(bytes)], { type: 'video/mp4' }));
    try {
      await new Promise((resolve, reject) => { video.onloadedmetadata = resolve; video.onerror = reject; video.src = url; });
      return [video.videoWidth, video.videoHeight];
    } finally { URL.revokeObjectURL(url); }
  }, [...await readFile(moviePath)]);
  assert.deepEqual(dimensions, [1600, 900]);
  assert.deepEqual(errors, []);
  console.log('Step-specific settings, inherited zoom and details, full-screen HiDPI preview and offline minimal-control playback passed.');
} finally { await browser.close(); }
