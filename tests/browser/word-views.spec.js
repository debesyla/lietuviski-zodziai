import { expect, test } from '@playwright/test';

const query = (page) => new URL(page.url()).searchParams.get('q');
const firstBar = (page) => page.getByRole('list', { name: 'Dažniausi žodžiai' }).getByRole('listitem').first();
const place = (page) => page.getByRole('status').filter({ hasText: /^„.+“ – vieta pagal dažnumą: / });

async function open(page) {
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => { if (message.type() === 'error') errors.push(message.text()); });
  await page.goto('.');
  await expect(page.getByText(/^Rodomi 1–20 iš 41977/)).toBeVisible();
  return errors;
}

async function expectTouchTarget(locator, testInfo) {
  if (!testInfo.project.name.endsWith('-mobile')) return;
  const box = await locator.boundingBox();
  expect(box.width).toBeGreaterThanOrEqual(44);
  expect(box.height).toBeGreaterThanOrEqual(44);
}

test('part-of-speech views show the top words of each source in one click', async ({ page }, testInfo) => {
  const errors = await open(page);
  const view = (name) => page.getByRole('button', { name, exact: true });
  const headline = await page.locator('.headline').innerText();
  await expect(firstBar(page)).toContainText('ir');

  await view('Daiktavardžiai').focus();
  await page.keyboard.press('Enter');
  await expect(firstBar(page)).toContainText('darbas');
  await expect(view('Daiktavardžiai')).toHaveAttribute('aria-pressed', 'true');
  await expect(view('Daiktavardžiai')).toBeFocused();
  await expect(page.locator('.totals')).toContainText('Įrašai: 15457');
  expect(await page.locator('.headline').innerText()).toBe(headline);
  await view('Būdvardžiai').click();
  await expect(firstBar(page)).toContainText('didelis');
  await page.locator('details.type-filter > summary').click();
  await expect(page.getByRole('checkbox', { name: 'Būdvardis (bdv)' })).toBeChecked();
  await page.getByRole('checkbox', { name: 'Būdvardis (bdv)' }).uncheck();
  await expect(view('Būdvardžiai')).toHaveAttribute('aria-pressed', 'false');
  await page.locator('details.type-filter > summary').click();
  await view('Veiksmažodžiai').click();
  await expect(firstBar(page)).toContainText('būti');
  for (const name of ['Daiktavardžiai', 'Veiksmažodžiai', 'Būdvardžiai']) await expectTouchTarget(view(name), testInfo);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);

  await page.getByLabel('Šaltinis').selectOption('dadurkevicius-2020-jcl-lemmas');
  await expect(page.getByText(/^Rodomi 1–20 iš 169787/)).toBeVisible({ timeout: 20_000 });
  await expect(view('Veiksmažodžiai')).toHaveAttribute('aria-pressed', 'false');
  await view('Daiktavardžiai').click();
  await expect(firstBar(page)).toContainText('metai');

  await page.getByLabel('Šaltinis').selectOption('petkevicius-2025-ccll-lemmas');
  await expect(page.getByText(/^Rodomi 1–20 iš 142228/)).toBeVisible({ timeout: 20_000 });
  await expect(view('Daiktavardžiai')).toHaveCount(0);
  expect(errors).toEqual([]);
});

test('the random word opens like a searched word, also after a source change', async ({ page }, testInfo) => {
  // The first candidate that is not open yet: "ir", then the runner-up of the source.
  await page.addInitScript(() => { Math.random = () => 0; });
  const errors = await open(page);
  const input = page.getByLabel('Ieškoti žodžių');
  const random = page.getByRole('button', { name: 'Atsitiktinis žodis' });
  await expectTouchTarget(random, testInfo);
  await page.getByRole('button', { name: 'Daiktavardžiai' }).click();
  await expect(firstBar(page)).toContainText('darbas');

  const requests = [];
  page.on('request', (request) => requests.push(request.url()));
  await random.focus();
  await page.keyboard.press('Enter');
  await expect(place(page)).toHaveText(/^„ir“ – vieta pagal dažnumą: 1 iš 41977\./);
  await expect(input).toHaveValue('ir');
  expect(query(page)).toBe('ir');
  await expect(random).toBeFocused();
  await expect(page.getByRole('button', { name: 'Daiktavardžiai' })).toHaveAttribute('aria-pressed', 'false');
  await expect(page.getByRole('navigation', { name: '„ir“ kituose šaltiniuose' })).toBeVisible();
  expect(requests.filter((url) => url.includes('/datasets/'))).toEqual([]);

  await page.getByLabel('Šaltinis').selectOption('petkevicius-2025-ccll-lemmas');
  await expect(place(page)).toHaveText(/ iš 142228\./, { timeout: 20_000 });
  await random.click();
  await expect(place(page)).toHaveText(/^„jis“ – vieta pagal dažnumą: 2 iš 142228\./);
  expect(query(page)).toBe('jis');
  expect(errors).toEqual([]);
});
