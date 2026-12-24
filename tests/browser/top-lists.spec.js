import { expect, test } from '@playwright/test';

const fits = (page) => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);

let errors;
test.beforeEach(({ page }) => {
  errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => { if (message.type() === 'error') errors.push(message.text()); });
});
test.afterEach(() => expect(errors, 'page and console errors').toEqual([]));

test('shows each list from one small file and keeps the source in the address', async ({ page }) => {
  const requests = [];
  page.on('request', (request) => { if (/\/(top-words|data-products|datasets)\//.test(request.url())) requests.push(request.url()); });
  await page.goto('kiti-sarasai');
  await expect(page.getByRole('heading', { name: 'Dažniausios Seimo kalbų lemos' })).toBeVisible();
  await expect(page.getByRole('listitem', { name: 'įstatymas: 247803' })).toBeVisible();

  for (const [label, heading, id] of [
    ['Delfi.lt', 'Dažniausi Delfi.lt žetonai', 'delfi'],
    ['MATAS', 'Dažniausios MATAS lemos', 'matas'],
    ['CCLL', 'Dažniausios CCLL žodžių formos', 'ccll']
  ]) {
    const option = page.getByRole('radio', { name: label });
    await page.getByText(label, { exact: true }).click();
    await expect(option).toBeChecked();
    await expect(page.getByRole('heading', { name: heading })).toBeVisible();
    expect(new URL(page.url()).searchParams.get('source')).toBe(id);
    await page.getByText('Lentelė', { exact: true }).click();
    await expect(page.locator('tbody tr')).toHaveCount(50);
    expect(await fits(page)).toBe(true);
  }
  expect(requests).toHaveLength(4);

  // The browser's own reload; page.reload() adds a history entry in Firefox.
  await Promise.all([page.waitForEvent('load'), page.evaluate(() => { setTimeout(() => location.reload()); })]);
  await expect(page.getByRole('heading', { name: 'Dažniausios CCLL žodžių formos' })).toBeVisible();
  await expect(page.getByRole('radio', { name: 'CCLL' })).toBeChecked();
});

test('switches the source from the keyboard and offers full touch targets', async ({ page, isMobile }) => {
  await page.goto('kiti-sarasai');
  await expect(page.getByRole('heading', { name: 'Dažniausios Seimo kalbų lemos' })).toBeVisible();
  await page.getByRole('radio', { name: 'Seimo kalbos' }).focus();
  await page.keyboard.press('ArrowDown');
  await expect(page.getByRole('heading', { name: 'Dažniausi Delfi.lt žetonai' })).toBeVisible();
  await expect(page.getByRole('radio', { name: 'Delfi.lt' })).toBeFocused();
  if (isMobile) {
    for (const label of await page.locator('.sources label').all()) expect((await label.boundingBox()).height).toBeGreaterThanOrEqual(44);
  }
});

test('downloads the open list as CSV', async ({ page }) => {
  await page.goto('kiti-sarasai?source=delfi');
  const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Atsisiųsti CSV' }).click()]);
  expect(download.suggestedFilename()).toBe('dazniausi-zodziai-delfi.csv');
});

test('is reached from a homepage card and the catalogue, and stays out of the research menu', async ({ page }) => {
  await page.goto('');
  await page.getByRole('link', { name: 'Kokie žodžiai dažniausi Seime, Delfi.lt ir kitur?' }).click();
  await expect(page.getByRole('heading', { name: 'Dažniausios Seimo kalbų lemos' })).toBeVisible();
  const menu = page.getByRole('navigation', { name: 'Žodžių tyrimai' });
  await expect(menu.getByRole('link')).toHaveCount(5);
  await expect(menu.locator('[aria-current]')).toHaveCount(0);

  await page.goto('duomenu-katalogas');
  await page.getByRole('link', { name: 'MATAS v3.0 dažniai' }).click();
  await expect(page.getByRole('heading', { name: 'Dažniausios MATAS lemos' })).toBeVisible();
});
