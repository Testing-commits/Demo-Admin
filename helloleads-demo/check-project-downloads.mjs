import assert from 'node:assert/strict';
import { mkdir, readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { chromium, expect } from '@playwright/test';
import { unzipSync, zipSync, strFromU8 } from 'fflate';

const base = new URL('admin.html', process.argv[2] || 'http://127.0.0.1:5174/').href;
const directory = resolve('test-results/project-downloads');
await mkdir(directory, { recursive: true });
const browser = await chromium.launch({ channel: 'msedge' });
const errors = [];
function watch(page) { page.on('pageerror', error => errors.push(error.message)); }
const button = (page, name) => page.getByRole('button', { name, exact: true });
async function save(page, name, filename) {
  const result = page.waitForEvent('download');
  await button(page, name).click();
  const path = resolve(directory, filename);
  await (await result).saveAs(path);
  return path;
}
try {
  const author = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  watch(author); await author.goto(base);
  await button(author, 'Edit sample tour').click();
  await author.getByLabel('Show details after click').check();
  await button(author, 'Download HTML').click();
  const dialog = author.getByRole('dialog', { name: 'Download HTML' });
  await expect(dialog.getByRole('radio')).toHaveCount(4);
  await author.setViewportSize({ width: 390, height: 667 });
  await expect(dialog.getByRole('button', { name: 'Download file' })).toBeInViewport();
  assert.equal(await author.evaluate(() => document.documentElement.scrollWidth > innerWidth), false);
  await author.setViewportSize({ width: 1440, height: 900 });
  await author.keyboard.press('Escape'); await expect(dialog).toHaveCount(0);
  // A tour with no authored animation can generate one at download time.
  await button(author, 'Download HTML').click();
  await dialog.getByRole('radio', { name: /Full-screen animation/ }).check();
  const minimal = await save(author, 'Download file', 'minimal.html');
  await author.getByRole('tab', { name: 'Animation', exact: true }).click();
  await button(author, 'Create from steps').click();
  await button(author, 'Download animation HTML').click();
  await expect(dialog.getByRole('radio')).toHaveCount(3);
  const description = 'A guided first visit <with notes> & next steps.';
  await dialog.getByLabel('Description (optional)').fill(description);
  const standard = await save(author, 'Download file', 'standard.html');
  await button(author, 'Download animation HTML').click();
  await dialog.getByRole('radio', { name: /Animation only/ }).check();
  const only = await save(author, 'Download file', 'only.html');
  const offline = await browser.newContext({ offline: true, viewport: { width: 390, height: 667 } });
  const visitor = await offline.newPage(); watch(visitor);
  await visitor.goto(pathToFileURL(minimal).href);
  await expect(visitor.locator('nav button:visible')).toHaveCount(2);
  await button(visitor, 'Full screen').click();
  await expect(button(visitor, 'Exit full screen')).toBeVisible();
  await button(visitor, 'Exit full screen').click();
  await expect(button(visitor, 'Resume').last()).toBeVisible();
  await visitor.locator('#resume').click(); await expect(visitor.locator('#details')).toBeHidden();
  await visitor.goto(pathToFileURL(standard).href);
  await expect(visitor.getByRole('heading', { level: 1 })).toHaveText('Tour Studio sample tour');
  await expect(visitor.locator('.description')).toHaveText(description);
  await button(visitor, 'Scenes').click(); await expect(visitor.getByRole('dialog', { name: 'Animation scenes' })).toBeVisible();
  await visitor.goto(pathToFileURL(only).href);
  await expect(visitor.locator('nav')).toBeHidden();
  await expect.poll(() => visitor.locator('#seek').inputValue().then(Number), { timeout: 7000 }).toBeGreaterThan(2000);
  await expect(visitor.locator('#details')).toBeHidden();
  await expect(visitor.locator('button:visible')).toHaveCount(0);
  assert.equal(await visitor.evaluate(() => document.documentElement.scrollHeight > innerHeight), false);
  await offline.close();

  // Include an unreferenced screenshot with the same filename as an existing one.
  await author.getByRole('tab', { name: 'Tour editor' }).click();
  await author.getByLabel('Upload screenshot files').setInputFiles(resolve('helloleads-demo/public/screens/dashboard.png'));
  await expect(author.locator('.asset-list>button')).toHaveCount(5);
  const zip = await save(author, 'Export project', 'sample.tour.zip');
  const files = unzipSync(await readFile(zip));
  const manifest = JSON.parse(strFromU8(files['project.json']));
  assert.equal(manifest.project.description, description);
  assert.equal(manifest.project.animation.scenes.length, 6);
  const images = Object.keys(files).filter(name => name.startsWith('screenshots/'));
  assert.equal(images.length, 5);
  assert.deepEqual(Buffer.from(files[images[0]]), await readFile('helloleads-demo/public/screens/dashboard.png'));
  const fresh = await browser.newPage(); watch(fresh); await fresh.goto(base);
  for (let i = 0; i < 2; i++) {
    await fresh.getByLabel('Import project ZIP').setInputFiles(zip);
    await expect(fresh.getByLabel('Tour title', { exact: true })).toHaveValue(manifest.project.title);
    await expect(fresh.locator('.asset-list>button')).toHaveCount(5);
    await expect(fresh.getByLabel('Show details after click')).toBeChecked();
    await fresh.getByRole('tab', { name: 'Animation', exact: true }).click();
    await expect(fresh.locator('.scene-select')).toHaveCount(6);
    const roundTrip = unzipSync(await readFile(await save(fresh, 'Export project', 'roundtrip.tour.zip')));
    for (const name of images) assert.deepEqual(roundTrip[name], files[name]);
    const { id, revision, updatedAt, ...restored } = JSON.parse(strFromU8(roundTrip['project.json'])).project;
    const { id: prior, revision: oldRevision, updatedAt: oldDate, ...original } = manifest.project;
    assert.notEqual(id, prior); assert.deepEqual(restored, original);
    await button(fresh, 'Back to projects').click();
  }
  await fresh.reload(); await expect(fresh.locator('.draft-row')).toHaveCount(2);
  delete files[images[0]];
  await fresh.getByLabel('Import project ZIP').setInputFiles({ name: 'incomplete.zip', mimeType: 'application/zip', buffer: Buffer.from(zipSync(files, { level: 0 })) });
  await expect(fresh.getByRole('alert')).toContainText('Missing screenshot');
  await expect(fresh.locator('.draft-row')).toHaveCount(2);
  // Incomplete drafts are portable before they are ready for HTML export.
  await button(author, 'Back to projects').click();
  await button(author, 'New tour').click();
  const unfinished = await save(author, 'Export project', 'empty.tour.zip');
  await fresh.getByLabel('Import project ZIP').setInputFiles(unfinished);
  await expect(fresh.getByLabel('Tour title', { exact: true })).toHaveValue('Untitled tour');
  await fresh.getByLabel('Tour title', { exact: true }).fill('Restored draft');
  await button(fresh, 'Back to projects').click();
  await expect(fresh.locator('.draft-row').filter({ hasText: 'Restored draft' })).toHaveCount(1);
  assert.deepEqual(errors, []);
  console.log('Offline HTML layouts, full screen, Resume, descriptions, ZIP round trips and incomplete archive handling passed.');
} finally { await browser.close(); }
