import assert from 'node:assert/strict';
import { mkdir, readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { chromium, expect } from '@playwright/test';

const base = process.argv[2];
if (!base) throw new Error('Usage: node helloleads-demo/check-lan.mjs http://YOUR-WIFI-IP:8080/');
const browser = await chromium.launch({ channel: 'msedge' });
await mkdir('test-results', { recursive: true });
const errors = [];
try {
  const context = await browser.newContext({ acceptDownloads: true });
  const page = await context.newPage();
  page.on('pageerror', error => errors.push(error.message));
  await page.goto(new URL('admin.html', base).href);
  assert.equal(await page.evaluate(() => isSecureContext), false, 'Use a LAN HTTP address to test the real insecure-context path.');
  assert.equal(await page.evaluate(() => typeof crypto.randomUUID), 'undefined');
  await page.getByRole('button', { name: 'New tour', exact: true }).click();
  await expect(page.getByRole('status').first()).toHaveText('Saved');
  await page.getByRole('button', { name: 'Back to projects' }).click();
  await page.getByRole('button', { name: 'Edit sample tour', exact: true }).click();
  await page.getByLabel('Tour title', { exact: true }).fill('LAN shared tour check');
  await page.getByRole('button', { name: 'Duplicate', exact: true }).click();
  await expect(page.locator('.step-select')).toHaveCount(7);
  await page.getByLabel('Upload screenshot files').setInputFiles(resolve('helloleads-demo/public/screens/dashboard.png'));
  await expect(page.locator('.asset-list>button')).toHaveCount(5);
  await expect(page.getByRole('status').first()).toHaveText('Saved');
  await page.reload();
  await page.locator('.draft-row').filter({ hasText: 'LAN shared tour check' }).click();
  await expect(page.locator('.step-select')).toHaveCount(7);

  const tourDownload = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Download HTML', exact: true }).click();
  await page.getByRole('button', { name: 'Download file', exact: true }).click();
  const tourPath = resolve('test-results/lan-tour.html');
  await (await tourDownload).saveAs(tourPath);
  assert.match(await readFile(tourPath, 'utf8'), /<title>LAN shared tour check<\/title>/);

  await page.getByRole('tab', { name: 'Animation', exact: true }).click();
  await page.getByRole('button', { name: 'Create from steps', exact: true }).click();
  await expect(page.locator('.scene-select')).toHaveCount(7);
  await expect(page.getByRole('img', { name: 'Animation preview', exact: true })).toBeVisible();
  await expect(page.getByText('Video export requires HTTPS or localhost. Preview and animation HTML downloads are available on this Wi-Fi address.', { exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Export video', exact: true })).toBeDisabled();
  const animationDownload = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Download animation HTML', exact: true }).click();
  await page.getByRole('button', { name: 'Download file', exact: true }).click();
  const animationPath = resolve('test-results/lan-animation.html');
  await (await animationDownload).saveAs(animationPath);
  await expect(page.getByRole('status').first()).toHaveText('Saved');
  await page.reload();
  await page.locator('.draft-row').filter({ hasText: 'LAN shared tour check' }).click();
  await page.getByRole('tab', { name: 'Animation', exact: true }).click();
  await expect(page.locator('.scene-select')).toHaveCount(7);

  const otherDevice = await browser.newContext();
  const otherPage = await otherDevice.newPage();
  await otherPage.goto(new URL('admin.html', base).href);
  await expect(otherPage.locator('.draft-row')).toHaveCount(0);
  await otherDevice.close();

  const offline = await browser.newContext({ offline: true });
  const visitor = await offline.newPage();
  visitor.on('pageerror', error => errors.push(error.message));
  await visitor.goto(pathToFileURL(tourPath).href);
  await expect(visitor).toHaveTitle('LAN shared tour check');
  await expect(visitor.locator('.tour-step.active')).toBeVisible();
  await visitor.goto(pathToFileURL(animationPath).href);
  await expect(visitor.getByRole('button', { name: 'Play', exact: true })).toBeEnabled();
  await offline.close();
  assert.deepEqual(errors, []);
  console.log('LAN HTTP passed: drafts, uploads, duplicated steps, persistence, animation scenes, HTML downloads, offline playback, and separate browser draft libraries.');
} finally { await browser.close(); }
