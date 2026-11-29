import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { expect } from '@playwright/test';
import { chromium } from 'playwright-core';
import { screens, steps } from './src/screens.js';

const url = process.argv[2] || 'http://127.0.0.1:5174/';
const screenshots = process.env.HELLOLEADS_QA_DIR;
const browser = await chromium.launch({ channel: 'msedge' });

try {
  for (const [width, height] of [[1440, 900], [768, 900], [390, 844]]) {
    const page = await browser.newPage({ viewport: { width, height } });
    const errors = [];
    const externalRequests = [];
    page.on('pageerror', (error) => errors.push(error.message));
    page.on('request', (request) => {
      if (new URL(request.url()).origin !== new URL(url).origin) externalRequests.push(request.url());
    });
    const guide = page.getByRole('complementary', { name: 'Tour instructions' });
    const viewer = page.getByRole('region', { name: 'Sample CRM application screenshot' });
    const image = viewer.getByRole('img');

    await page.goto(url);
    await expect(page).toHaveTitle('Tour Studio · Interactive tour');
    await expect(page.locator('link[rel="icon"]')).toHaveAttribute('href', /tour-studio-logo\.svg$/);
    await expect(viewer.locator('.capture-brand img')).toHaveAttribute('src', /tour-studio-logo\.svg$/);
    for (const [index, step] of steps.entries()) {
      await expect(guide.getByRole('heading', { name: step.title, exact: true })).toBeVisible();
      const screenshot = screens[step.screen];
      await expect(image).toHaveAttribute('src', new RegExp(`screens/${screenshot.file}$`));
      await expect.poll(() => image.evaluate((element) => element.naturalWidth)).toBe(1440);
      const hotspot = viewer.getByRole('button', { name: step.hotspot });
      await expect(guide).toHaveAttribute('data-anchored', '');
      const bounds = await image.boundingBox();
      const tip = await guide.boundingBox();
      const target = await hotspot.boundingBox();
      assert.ok(Math.abs(bounds.width / bounds.height - 1.6) < 0.002, 'Preserve the capture aspect ratio.');
      assert.ok(tip.y + tip.height < target.y, 'Place the instructions above their target.');
      assert.ok(tip.x >= 0 && tip.x + tip.width <= width);

      if (index === 0) {
        await page.keyboard.press('Escape');
        await expect(guide).toHaveCount(0);
        await expect(hotspot).toHaveCount(0);
        await expect(image).toBeVisible();
        const reveal = page.getByRole('button', { name: 'Show instructions' });
        await expect(reveal).toBeFocused();
        await reveal.click();
        if (screenshots) {
          await mkdir(screenshots, { recursive: true });
          await page.screenshot({ path: join(screenshots, `screenshot-tour-${width}.png`) });
        }
      }

      if (index === 0) await page.keyboard.press('ArrowRight');
      else if (index === 1) await hotspot.click();
      else await guide.getByRole('button', { name: index === steps.length - 1 ? 'Finish' : 'Next', exact: true }).click();
    }

    await expect(guide.getByRole('heading', { name: 'Tour complete' })).toBeVisible();
    await expect(guide.getByRole('link', { name: 'Open Tour Studio', exact: true })).toHaveAttribute('href', './admin.html');
    await guide.getByRole('button', { name: 'Restart' }).click();
    await expect(guide.getByRole('heading', { name: steps[0].title })).toBeVisible();
    const deepLink = steps.at(-1);
    await page.goto(new URL(`#${deepLink.id}`, url).href);
    await expect(guide.getByRole('heading', { name: deepLink.title })).toBeVisible();
    await page.keyboard.press('ArrowLeft');
    await expect(guide.getByRole('heading', { name: steps.at(-2).title })).toBeVisible();
    assert.deepEqual(errors, []);
    assert.deepEqual(externalRequests, []);
    await page.close();
  }
  console.log('Screenshot tour passed at 1440px, 768px, and 390px.');
} finally {
  await browser.close();
}
