import { expect, test } from '@playwright/test';

const query = (page) => new URL(page.url()).searchParams.get('q');
const fits = (page) => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);

// Playwright's page.reload() adds a history entry in Firefox; the browser's own reload does not.
const reload = (page) => Promise.all([
  page.waitForEvent('load'),
  page.evaluate(() => { setTimeout(() => location.reload()); })
]);

let errors;
test.beforeEach(({ page }) => {
  errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => { if (message.type() === 'error') errors.push(message.text()); });
});
test.afterEach(() => expect(errors, 'page and console errors').toEqual([]));

test('browses all 223 entries in pages from one data file and returns to the same page', async ({ page }) => {
  const chunks = [];
  page.on('request', (request) => { if (request.url().includes('basketball-slang/views/lexical-entries/chunks/')) chunks.push(request.url()); });
  await page.goto('krepsinio-zargonas');
  const list = page.getByRole('list', { name: 'Visi įrašai' });
  await expect(page.getByText('Rodomi 1–20 iš 223.')).toBeVisible();
  if (page.viewportSize().width <= 640) {
    for (const link of await list.getByRole('link').all()) expect((await link.boundingBox()).height).toBeGreaterThanOrEqual(44);
  }

  const names = [];
  for (let number = 1; number <= 12; number += 1) {
    if (number > 1) await page.getByRole('button', { name: 'Kitas' }).click();
    await expect(page.getByText(`${number} iš 12`, { exact: true })).toBeVisible();
    names.push(...await list.getByRole('link').allTextContents());
    expect(await fits(page)).toBe(true);
  }
  expect(names).toHaveLength(223);
  expect(new Set(names).size).toBe(223);
  await expect(page.getByRole('button', { name: 'Ankstesnis' })).toBeFocused();

  await list.getByRole('link', { name: 'Žukis' }).click();
  await expect(page.getByRole('heading', { name: 'Žukis' })).toBeVisible();
  expect(query(page)).toBe('Žukis');
  await page.goBack();
  await expect(page.getByText('12 iš 12', { exact: true })).toBeVisible();
  expect(chunks).toHaveLength(1);
});

test('shares, reloads and restores entries of one and several words', async ({ page }) => {
  await page.goto(`krepsinio-zargonas?q=${encodeURIComponent('plytų vakarėlis')}`);
  const input = page.getByLabel('Žodis ar posakis');
  const entry = (name) => page.getByRole('article', { name, exact: true });
  await expect(entry('plytų vakarėlis')).toBeVisible();
  await expect(input).toHaveValue('plytų vakarėlis');
  await expect(entry('plytų vakarėlis').getByRole('link', { name: /Augustas Šuliauskas/ })).toHaveAttribute('href', /^https:\/\//);

  // A variant opens the entry it belongs to.
  await input.fill('Rebaundas');
  await page.getByRole('button', { name: 'Ieškoti' }).click();
  await expect(entry('reboundas')).toBeVisible();
  expect(query(page)).toBe('Rebaundas');
  await page.getByRole('button', { name: 'čardža' }).click();
  await expect(entry('čardža')).toBeVisible();

  await reload(page);
  await expect(entry('čardža')).toBeVisible();
  await page.goBack();
  await expect(entry('reboundas')).toBeVisible();
  await page.goBack();
  await expect(entry('plytų vakarėlis')).toBeVisible();

  await page.getByRole('link', { name: 'Visi krepšinio žargono įrašai' }).click();
  await expect(page.getByRole('list', { name: 'Visi įrašai' })).toBeVisible();
  await expect(input).toHaveValue('');
  expect(query(page)).toBeNull();
});

test('searches definitions, explains an empty result and keeps the 223/233 note', async ({ page }) => {
  await page.goto('krepsinio-zargonas?q=pravard%C4%97');
  await expect(page.getByRole('list', { name: 'Rasti įrašai' }).getByRole('link', { name: 'Virgelis' })).toBeVisible();

  await page.getByLabel('Žodis ar posakis').fill('ž'.repeat(64));
  await page.keyboard.press('Enter');
  await expect(page.getByText(/^Įrašų su „ž+“ nerasta\.$/)).toBeVisible();
  expect(await fits(page)).toBe(true);

  await page.getByText('Kaip skaityti', { exact: true }).click();
  await expect(page.getByText(/aprašą rinkinyje yra 233 įrašai, bet paskelbtame faile jų yra 223/)).toBeVisible();
});

test('downloads the open entry as CSV', async ({ page }) => {
  await page.goto('krepsinio-zargonas?q=trajakas');
  const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Atsisiųsti CSV' }).first().click()]);
  expect(download.suggestedFilename()).toBe('krepsinio-zargonas-trajakas.csv');
});

test('is reached from a homepage card and the catalogue, and stays out of the research menu', async ({ page }) => {
  await page.goto('');
  const card = page.getByRole('listitem').filter({ hasText: 'Kaip kalba krepšinio aistruoliai?' });
  await card.getByRole('link', { name: 'plytų vakarėlis' }).click();
  await expect(page.getByRole('article', { name: 'plytų vakarėlis' })).toBeVisible();
  await expect(page.getByRole('navigation', { name: 'Pagrindinė navigacija' }).getByRole('link', { name: 'Žodžiai' })).toHaveAttribute('aria-current', 'true');
  const menu = page.getByRole('navigation', { name: 'Žodžių tyrimai' });
  await expect(menu.getByRole('link')).toHaveCount(5);
  await expect(menu.locator('[aria-current]')).toHaveCount(0);

  await page.goto('duomenu-katalogas');
  await page.getByRole('link', { name: 'Kaip kalba krepšinio aistruoliai?' }).click();
  await expect(page.getByText('Rodomi 1–20 iš 223.')).toBeVisible();
});
