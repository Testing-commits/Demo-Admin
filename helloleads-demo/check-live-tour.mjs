import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { expect } from '@playwright/test';
import { chromium } from 'playwright-core';

const base = process.argv[2] || 'http://127.0.0.1:5174/';
const url = new URL('tour-playground.html', base).href;
const browser = await chromium.launch({ channel: 'msedge' });
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto(url);
  const button = name => page.getByRole('button', { name, exact: true });
  const note = page.getByRole('complementary', { name: 'Tour Studio guided tour' });
  const toggle = button('Tour');
  async function choose(action) {
    if (await toggle.getAttribute('aria-expanded') !== 'true') await toggle.click();
    await button(action).click();
  }
  const box = page.getByRole('checkbox', { name: 'Send a daily summary' });
  const heading = note.getByRole('heading', { name: 'Your daily summary' });

  await choose('Edit tour');
  await button('Pick').click();
  const point = await box.boundingBox();
  await page.mouse.click(point.x + point.width / 2, point.y + point.height / 2);
  await expect(box).not.toBeChecked();
  await expect(page.getByLabel('Target selector')).toHaveValue('[data-tour=daily-summary]');
  await page.getByLabel('Title', { exact: true }).fill('Your daily summary');
  const text = 'Select this checkbox for a daily summary. <b>Plain text</b>';
  await page.getByLabel('Instruction', { exact: true }).fill(text);
  await button('Save step').click();
  await expect(page.getByRole('form', { name: 'Tour editor' })).toHaveCount(0);
  await page.reload();
  await choose('Add a step here');
  await page.getByLabel('Target selector').fill('input >>');
  await page.getByLabel('Title', { exact: true }).fill('Finish setup');
  await page.getByLabel('Instruction', { exact: true }).fill('Choose your reminder setting.');
  await button('Save step').click();
  await expect(page.getByRole('alert')).toContainText('valid CSS selector');
  await page.getByLabel('Target selector').fill('[data-tour="follow-up-reminder"]');
  await button('Save step').click();
  const download = page.waitForEvent('download');
  await choose('Download steps');
  const stream = await (await download).createReadStream();
  let json = '';
  for await (const chunk of stream) json += chunk;
  const exported = JSON.parse(json);
  assert.equal(exported.length, 4);
  assert.equal(exported[0].text, text);

  async function aligned(target) {
    await expect.poll(async () => {
      const t = await target.boundingBox();
      const h = await page.locator('.spot').boundingBox();
      if (!t || !h) return false;
      return Math.abs(h.x + 3 - t.x) < 1 && Math.abs(h.y + 3 - t.y) < 1
        && Math.abs(h.width - 6 - t.width) < 1 && Math.abs(h.height - 6 - t.height) < 1;
    }).toBe(true);
  }
  await choose('Tour this screen');
  await expect(note).toContainText('Step 1 of 3');
  await expect(heading).toBeVisible();
  await expect(note.getByText(text, { exact: true })).toBeVisible();
  await expect(note).toHaveAttribute('data-anchored', 'above');
  await aligned(box);
  await page.evaluate(() => { document.body.style.minHeight = '300vh'; window.scrollTo(0, innerHeight * 2); });
  await expect(button('Show control')).toBeVisible();
  await button('Show control').click();
  await expect(heading).toBeVisible(); await expect(box).toBeInViewport();
  await expect(box).not.toBeChecked();
  await page.evaluate(() => { document.body.style.minHeight = ''; });
  await box.check();
  await expect(box).toBeChecked();
  // Move the active label without a DOM mutation during the animation.
  const original = await box.boundingBox();
  await box.evaluate(el => el.closest('label').animate(
    [{ transform: 'translateX(0)' }, { transform: 'translateX(80px)' }], { duration: 300, fill: 'forwards' }
  ).finished.then(() => true));
  assert.ok((await box.boundingBox()).x > original.x + 70);
  await aligned(box);
  await box.evaluate(el => el.replaceWith(el.cloneNode(true)));
  await aligned(box);
  await box.evaluate(el => { el.hidden = true; });
  await expect(note.getByRole('heading')).toHaveText('Waiting for this control');
  await expect(page.locator('.spot')).toBeHidden();
  await page.locator('[data-tour=daily-summary]').evaluate(el => { el.hidden = false; });
  await expect(heading).toBeVisible();
  await aligned(box);
  await button('Next').click();
  const overdue = page.getByRole('checkbox', { name: 'Show overdue follow-ups' });
  const before = await overdue.boundingBox();
  await button('Move controls').click();
  assert.ok((await overdue.boundingBox()).y < before.y - 50);
  await aligned(overdue);
  await page.setViewportSize({ width: 390, height: 844 });
  await aligned(overdue);
  const mobileTip = await note.boundingBox();
  assert.ok(mobileTip.x >= 0 && mobileTip.x + mobileTip.width <= 390);
  await button('Back').click();
  await expect(heading).toBeVisible();
  await box.focus();
  await page.keyboard.press('Escape');
  await expect(note).toHaveCount(0);
  await expect(toggle).toBeFocused();

  // Multiple steps may share the same application route.
  await page.evaluate(config => HelloLeadsTour.start(config.map((step, i) =>
    ({ ...step, route: i < 2 ? '#/preferences' : '#/reminders' }))), exported.slice(0, 3));
  await expect(page).toHaveURL(/#\/preferences$/);
  await button('Next').click();
  await expect(note).toContainText('Step 2 of 3');
  await button('Next').click();
  await expect(page).toHaveURL(/#\/reminders$/);
  await button('Finish').click();
  await expect(note).toHaveCount(0);
  await page.goto(url);
  await choose('Play full tour');
  await button('Next').click();
  await button('Next').click();
  await expect(page).toHaveURL(/\?screen=calendar$/);
  const calendar = page.getByRole('combobox', { name: 'Calendar view' });
  await aligned(calendar);
  await expect(note).toContainText('Step 3 of 4');
  await page.reload();
  await expect(note).toContainText('Step 3 of 4');
  await button('Back').click();
  await expect(note).toContainText('Step 2 of 4');
  await aligned(overdue);
  await button('Close tour').click();
  await page.getByRole('link', { name: 'Calendar' }).click();
  await expect(note).toHaveCount(0);
  await choose('Add a step here');
  await button('Pick').click();
  const selectPoint = await calendar.boundingBox();
  await page.mouse.click(selectPoint.x + 5, selectPoint.y + 5);
  await expect(page.getByLabel('Target selector')).toHaveValue('select[name=calendar-view]');
  await expect(page.getByLabel('Screen', { exact: true })).toHaveText('/tour-playground.html?screen=calendar');
  await page.getByLabel('Title', { exact: true }).fill('Calendar settings');
  await page.getByLabel('Instruction', { exact: true }).fill('Pick the time range.');
  await button('Save step').click();
  await choose('Tour this screen');
  await expect(note).toContainText('Step 1 of 2');
  await button('Next').click();
  await expect(note.getByRole('heading')).toHaveText('Calendar settings');
  await aligned(calendar);
  await button('Finish').click();
  // A history-based router may change screens without firing hashchange or popstate.
  await page.evaluate(() => {
    const first = { route: location.pathname + location.search, target: 'select[name="calendar-view"]', title: 'First', text: 'First screen' };
    HelloLeadsTour.start([first, { ...first, route: '/reports/new', title: 'Report settings' }]);
    history.pushState({}, '', '/reports/new');
  });
  await expect(note.getByRole('heading')).toHaveText('Report settings');
  await page.evaluate(() => history.replaceState({}, '', '/unconfigured'));
  await expect(note).toHaveCount(0);
  await page.evaluate(() => {
    document.querySelector('main').insertAdjacentHTML('beforeend', '<div><button>Archive</button><button>Restore</button></div>');
  });
  await choose('Add a step here');
  await button('Pick').click();
  const restore = button('Restore');
  const action = await restore.boundingBox();
  await page.mouse.click(action.x + 6, action.y + 6);
  await expect(page.getByLabel('Target selector')).toHaveValue('button');
  await page.getByLabel('Title', { exact: true }).fill('Restore items');
  await page.getByLabel('Instruction', { exact: true }).fill('Choose Restore.');
  await button('Save step').click();
  await restore.evaluate(el => el.parentElement.prepend(el));
  await choose('Tour this screen');
  await expect(note).toContainText('Step 1 of 1');
  await aligned(restore);
  await button('Finish').click();
  assert.deepEqual(errors, []);

  // Exercise the original zero-argument preset offline at its expected origin.
  await page.route('https://app.helloleads.io/**', route => route.fulfill({
    contentType: 'text/html', body: '<main><button id="createListBtn">Create List</button></main>'
  }));
  await page.goto('https://app.helloleads.io/#/events');
  await page.addScriptTag({ path: fileURLToPath(new URL('./public/live-tour.js', import.meta.url)) });
  await page.evaluate(() => HelloLeadsTour.start());
  await expect(note.getByRole('heading')).toHaveText('Organize leads in lists');
  await aligned(button('Create List'));
  await expect(note).toHaveAttribute('data-anchored', 'below');
  await button('Close tour').click();
  console.log('Live tour passed per-screen authoring, unmarked controls, cross-page playback, reloads, history routing, mobile and the built-in preset.');
} finally {
  await browser.close();
}
