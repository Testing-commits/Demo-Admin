import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';
import { expect } from '@playwright/test';

const extension = fileURLToPath(new URL('./public/', import.meta.url));
const context = await chromium.launchPersistentContext('', {
  channel: 'msedge',
  ignoreDefaultArgs: ['--disable-extensions'],
  args: ['--disable-extensions-except=' + extension, '--load-extension=' + extension],
});
try {
  // Exercise the installed content script on an offline application page in a fresh profile.
  await context.route('**/*', route => route.fulfill({
    contentType: 'text/html',
    body: '<main><h1>Reports</h1><button>New report</button></main>',
  }));
  const page = await context.newPage();
  await page.goto('https://app.helloleads.io/#/new-reports-screen');
  const button = name => page.getByRole('button', { name, exact: true });
  await button('Tour').click({ timeout: 8000 });
  await expect(button('Tour this screen')).toBeDisabled();
  await button('Add a step here').click();
  await button('Pick').click();
  const box = await button('New report').boundingBox();
  await page.mouse.click(box.x + 14, box.y + 8);
  await page.getByLabel('Title', { exact: true }).fill('Create a report');
  await page.getByLabel('Instruction', { exact: true }).fill('Choose New report.');
  await button('Save step').click();
  await page.reload();
  await button('Tour').click();
  await button('Tour this screen').click();
  await expect(page.getByRole('heading', { name: 'Create a report' })).toBeVisible();
  await expect(page.locator('.spot')).toBeVisible();
  await button('Finish').click();
  await page.goto('https://example.org/');
  assert.equal(await button('Tour').count(), 0);
  console.log('The unpacked Edge extension authored and replayed a step on a new HelloLeads route in an offline fixture.');
} finally {
  await context.close();
}
