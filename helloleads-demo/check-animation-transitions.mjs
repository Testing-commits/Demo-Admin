import assert from 'node:assert/strict';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { chromium, expect } from '@playwright/test';
import { compileTimeline } from './src/animation/model.js';

const base = process.argv[2] || 'http://127.0.0.1:5175/';
const browser = await chromium.launch({ channel: 'msedge' }), errors = [];
let page;
await mkdir('test-results', { recursive: true });
try {
  const context = await browser.newContext({ viewport: { width: 1440, height: 1000 }, acceptDownloads: true });
  page = await context.newPage(); page.on('pageerror', e => errors.push(e.message));
  await page.goto(new URL('admin.html', base).href); await page.getByRole('button', { name: 'Edit sample tour', exact: true }).click();
  await page.getByRole('tab', { name: 'Animation', exact: true }).click(); await page.getByRole('button', { name: 'Create from steps', exact: true }).click();
  await page.getByLabel('Animation resolution', { exact: true }).selectOption('720');
  for (let count = 6; count > 2; count--) { await page.locator('.scene-select').last().click(); await page.getByRole('button', { name: 'Remove scene', exact: true }).click(); }
  for (let i = 0; i < 2; i++) { await page.locator('.scene-select').nth(i).click(); await page.getByLabel('Cursor travel (s)', { exact: true }).fill('0.6'); await page.getByLabel('Scene duration (s)', { exact: true }).fill('1.6'); }
  await page.getByRole('checkbox', { name: 'Show instructions', exact: true }).check();
  await expect(page.getByText('A new screenshot adds 0.9 seconds', { exact: false })).toBeVisible();
  await expect(page.locator('.animation-heading')).toContainText('4.1 seconds');
  await expect(page.getByRole('button', { name: 'Export video', exact: true })).toBeEnabled({ timeout: 30000 });
  const slider = page.getByRole('slider', { name: 'Animation time' }), canvas = page.locator('.animation-stage canvas'), frames = [];
  for (const [time, label] of [[1599, 'Before handoff'], [1600, 'Zoom-out starts'], [1800, 'Zooming out'], [2000, 'Nearly full image'], [2200, 'Blending pictures'], [2400, 'New picture settles'], [2500, 'Cursor starts'], [2800, 'Cursor and focus move'], [3800, 'New focus settled']]) {
    await slider.fill(String(time)); const data = await canvas.evaluate(c => c.toDataURL()); frames.push({ time, label, data });
    await writeFile(`test-results/transition-frame-${time}.png`, Buffer.from(data.split(',')[1], 'base64'));
  }
  assert.equal(frames[0].data, frames[1].data, 'No jump at the old-to-new scene boundary');
  await slider.fill('2200'); await slider.fill('1800'); assert.equal(await canvas.evaluate(c => c.toDataURL()), frames[2].data, 'Seeking backward into a zoom-out is deterministic');
  await slider.fill('1600'); await page.getByRole('button', { name: 'Play animation', exact: true }).click(); await expect.poll(async () => Number(await slider.inputValue())).toBeGreaterThan(2800);
  await page.getByRole('button', { name: 'Pause animation', exact: true }).click();
  const gallery = await context.newPage();
  await gallery.setViewportSize({ width: 1440, height: 1050 });
  await gallery.setContent(`<style>*{box-sizing:border-box}body{margin:16px;background:#edf2ef;font:16px 'Segoe UI',sans-serif;color:#24332f}main{display:grid;grid-template-columns:repeat(3,1fr);gap:16px}figure{margin:0}img{width:100%;display:block}figcaption{padding:6px 0}</style><main>${frames.map(f => `<figure><img src="${f.data}"><figcaption>${f.time} ms · ${f.label}</figcaption></figure>`).join('')}</main>`);
  await gallery.screenshot({ path: 'test-results/animation-transitions-contact.png', fullPage: true }); await gallery.close();
  for (const width of [1440, 768, 390]) { await page.setViewportSize({ width, height: width === 390 ? 844 : 1000 }); await slider.fill('2200'); assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false); await page.screenshot({ path: `test-results/animation-transition-${width}.png`, fullPage: true }); }
  await page.setViewportSize({ width: 1440, height: 1000 });
  await expect(page.getByRole('status').first()).toHaveText('Saved');
  const project = await page.evaluate(async () => {
    const db = await new Promise((resolve, reject) => { const r = indexedDB.open('helloleads-tour-studio', 1); r.onsuccess = () => resolve(r.result); r.onerror = reject; });
    return await new Promise((resolve, reject) => { const r = db.transaction('projects').objectStore('projects').getAll(); r.onsuccess = () => resolve(r.result[0]); r.onerror = reject; });
  });
  const compiled = compileTimeline(project, project.animation);
  const htmlDownload = page.waitForEvent('download'); await page.getByRole('button', { name: 'Download animation HTML', exact: true }).click();
  await page.getByRole('button', { name: 'Download file', exact: true }).click();
  const htmlPath = resolve('test-results/animation-transitions-offline.html'); await (await htmlDownload).saveAs(htmlPath);
  for (const format of ['mp4', 'webm']) {
    await page.getByLabel('Video format', { exact: true }).selectOption(format);
    const download = page.waitForEvent('download', { timeout: 120000 }); await page.getByRole('button', { name: 'Export video', exact: true }).click();
    const path = resolve(`test-results/animation-transitions.${format}`); await (await download).saveAs(path);
    const result = await page.evaluate(async ({ bytes, format, frames }) => {
      const video = document.createElement('video'), url = URL.createObjectURL(new Blob([new Uint8Array(bytes)], { type: `video/${format}` })); video.src = url;
      await new Promise((resolve, reject) => { video.onloadeddata = resolve; video.onerror = reject; });
      const c = document.createElement('canvas'); c.width = video.videoWidth; c.height = video.videoHeight; const ctx = c.getContext('2d'), differences = [];
      for (const frame of frames) {
        const image = new Image(); image.src = frame.data; await image.decode(); ctx.drawImage(image, 0, 0); const expected = ctx.getImageData(0, 0, c.width, c.height).data;
        video.currentTime = frame.time / 1000; await new Promise(resolve => { video.onseeked = resolve; }); ctx.drawImage(video, 0, 0); const actual = ctx.getImageData(0, 0, c.width, c.height).data;
        let sum = 0; for (let i = 0; i < actual.length; i++) sum += Math.abs(actual[i] - expected[i]); differences.push({ time: frame.time, mean: sum / actual.length });
      }
      const result = { duration: video.duration, width: c.width, height: c.height, differences }; URL.revokeObjectURL(url); return result;
    }, { bytes: [...await readFile(path)], format, frames: frames.filter(f => [1600, 1800, 2200, 2400, 2800].includes(f.time)) });
    assert.ok(Math.abs(result.duration - 4.1) < .05); assert.equal(result.width, 1280); assert.equal(result.height, 720);
    for (const diff of result.differences) assert.ok(diff.mean < 8, `${format} at ${diff.time}ms matches preview: ${diff.mean}`);
    console.log(`${format} transition preview/encoded frame differences:`, result.differences);
  }
  await context.close();
  const offline = await browser.newContext({ offline: true, viewport: { width: 390, height: 844 } }), visitor = await offline.newPage(), network = [];
  visitor.on('pageerror', e => errors.push(e.message)); visitor.on('request', r => { if (/^https?:/.test(r.url())) network.push(r.url()); });
  await visitor.goto(pathToFileURL(htmlPath).href); await expect(visitor.locator('#play')).toBeEnabled();
  for (const frame of frames.filter(f => f.time >= 1600)) {
    await visitor.locator('#seek').fill(String(frame.time));
    const maxDifference = await visitor.locator('#animation').evaluate(async (canvas, data) => {
      const copy = document.createElement('canvas'); copy.width = canvas.width; copy.height = canvas.height;
      const ctx = copy.getContext('2d', { willReadFrequently: true });
      async function readPng(url) {
        const image = new Image(); image.src = url; await image.decode();
        ctx.drawImage(image, 0, 0);
        return ctx.getImageData(0, 0, copy.width, copy.height).data;
      }
      const expected = await readPng(data), actual = await readPng(canvas.toDataURL());
      let max = 0;
      for (let i = 0; i < actual.length; i++) max = Math.max(max, Math.abs(actual[i] - expected[i]));
      return max;
    }, frame.data);
    // High-quality resampling rounds slightly differently on GPU and software canvases.
    assert.ok(maxDifference <= 2, `Offline frame ${frame.time} differs by at most two channel levels (got ${maxDifference})`);
  }
  await visitor.locator('#reduced').check(); await visitor.locator('#seek').fill('1600'); assert.equal(await visitor.locator('#animation').evaluate(c => c.toDataURL()), frames.at(-1).data, 'Reduced motion cuts directly to the new focused still');
  const mixed = await visitor.evaluate(compiled => {
    const fixture = structuredClone(compiled); fixture.settings.showInstructions = false; fixture.settings.showCursor = false; fixture.settings.reducedMotion = false;
    for (const [i, s] of fixture.scenes.entries()) { s.asset = { id: `fixture-${i}`, width: i ? 100 : 200, height: i ? 200 : 100 }; s.step.target = null; s.focus = s.cursor = null; s.click = false; }
    const images = new Map();
    for (const [i, s] of fixture.scenes.entries()) { const c = document.createElement('canvas'); c.width = s.asset.width; c.height = s.asset.height; const ctx = c.getContext('2d'); ctx.fillStyle = i ? 'rgb(20,60,220)' : 'rgb(200,40,20)'; ctx.fillRect(0, 0, c.width, c.height); if (i) ctx.clearRect(40, 90, 20, 20); images.set(s.asset.id, c); }
    const c = document.createElement('canvas'); c.width = c.height = 400; const ctx = c.getContext('2d'), samples = [];
    for (const t of [2200, 2400, 2499]) { drawAnimationFrame(c, fixture, t, images); samples.push([[50, 200], [200, 200], [200, 50]].map(([x, y]) => [...ctx.getImageData(x, y, 1, 1).data])); }
    return samples;
  }, compiled);
  const near = (a, b) => a.slice(0, 3).every((n, i) => Math.abs(n - b[i]) <= 2);
  assert.ok(near(mixed[0][0], [216, 140, 128]) && near(mixed[0][1], [216, 140, 128]) && near(mixed[0][2], [126, 150, 228]), 'Crossfade includes the new letterbox and transparent pixels');
  assert.ok(near(mixed[1][0], [232, 239, 235]) && near(mixed[1][1], [232, 239, 235]) && near(mixed[1][2], [20, 60, 220]), 'Different image proportions and transparency leave no outgoing ghosts');
  assert.deepEqual(mixed[1], mixed[2], 'The settled overview is still while waiting for cursor movement');
  assert.deepEqual(network, []); assert.deepEqual(errors, []); await offline.close();
  console.log('Zoom-out continuity, ordered blend/settle/focus, deterministic scrubbing, responsive playback, actual MP4/WebM frames, offline parity, reduced motion and mixed-aspect transparent images passed.');
} catch (error) {
  if (page && !page.isClosed()) { await page.screenshot({ path: 'test-results/animation-transitions-failure.png', fullPage: true }); console.error((await page.locator('body').ariaSnapshot()).slice(-10000)); }
  console.error('Browser errors:', errors); throw error;
} finally { await browser.close(); }
