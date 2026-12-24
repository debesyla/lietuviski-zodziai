import { expect, test } from '@playwright/test';

const query = (page) => new URL(page.url()).searchParams.get('q');
const fits = (page) => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);

// Playwright's page.reload() adds a history entry in Firefox; the browser's own reload does not.
const reload = (page) => Promise.all([
  page.waitForEvent('load'),
  page.evaluate(() => { setTimeout(() => location.reload()); })
]);

let errors;
let requests;
test.beforeEach(({ page }) => {
  errors = [];
  requests = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => { if (message.type() === 'error') errors.push(message.text()); });
  page.on('request', (request) => { if (/\/(lookups|data-products)\//.test(request.url())) requests.push(request.url()); });
});
test.afterEach(() => expect(errors, 'page and console errors').toEqual([]));

const pages = [
  {
    path: 'homoformos', card: 'Kuo skiriasi vienodai parašyti žodžiai?', example: 'mano', next: 'kalba',
    result: (page, term) => page.getByRole('article', { name: term, exact: true }), prefix: 'ka', bound: /Rodomos tik pirmosios 100 homoformų/
  },
  {
    path: 'morfemika', card: 'Iš kokių dalių sudarytas žodis?', example: 'įsipareigojimas', next: 'rasti',
    result: (page, term) => page.getByRole('article', { name: term, exact: true }), prefix: 'ne', bound: /Rodomos tik pirmosios 100 formų/
  },
  {
    path: 'vardai', card: 'Kaip įvairiai užrašomi užsienio vardai?', example: 'Shakespeare', next: 'Angela Merkel',
    result: (page, term) => page.getByRole('heading', { name: `Poros su „${term}“` }), prefix: 'ma', bound: /Rodomos tik pirmosios 100 porų/
  }
];

for (const { path, card, example, next, result, prefix, bound } of pages) {
  test(`${path} is reached from the homepage and the catalogue, and stays out of the research menu`, async ({ page }) => {
    await page.goto('');
    const item = page.getByRole('listitem').filter({ hasText: card });
    await item.getByRole('link', { name: example }).click();
    await expect(result(page, example)).toBeVisible();
    const menu = page.getByRole('navigation', { name: 'Žodžių tyrimai' });
    await expect(menu.getByRole('link')).toHaveCount(5);
    await expect(menu.locator('[aria-current]')).toHaveCount(0);

    await page.goto('duomenu-katalogas');
    await page.getByRole('link', { name: card }).click();
    await expect(page).toHaveURL(new RegExp(`/${path}$`));
    await expect(page.getByRole('textbox')).toHaveValue('');
  });

  test(`${path} loads one small file per lookup and restores shared words`, async ({ page }) => {
    await page.goto(path);
    await expect(page.getByRole('textbox')).toBeVisible();
    await page.waitForLoadState('networkidle');
    expect(requests.map((url) => url.split('/').at(-1))).toEqual(['index.json']);
    expect(await fits(page)).toBe(true);

    await page.getByRole('textbox').fill(example);
    await page.keyboard.press('Enter');
    await expect(result(page, example)).toBeVisible();
    expect(query(page)).toBe(example);
    const buckets = requests.filter((url) => url.includes('/buckets/'));
    expect(buckets.length).toBeGreaterThan(0);
    expect(buckets.length).toBeLessThanOrEqual(2);
    expect(await fits(page)).toBe(true);

    await page.getByRole('button', { name: next, exact: true }).click();
    await expect(result(page, next)).toBeVisible();
    await reload(page);
    await expect(result(page, next)).toBeVisible();
    await expect(page.getByRole('textbox')).toHaveValue(next);
    await page.goBack();
    await expect(result(page, example)).toBeVisible();
    await expect(page.getByRole('textbox')).toHaveValue(example);
    await page.goBack();
    await expect(page.getByRole('textbox')).toHaveValue('');
    await expect(result(page, example)).toHaveCount(0);
  });

  test(`${path} bounds a short prefix, pages it from the keyboard and opens an entry`, async ({ page }) => {
    await page.goto(`${path}?q=${prefix}`);
    await expect(page.getByText(bound)).toBeVisible();
    const region = page.getByRole('region').filter({ hasText: bound }).first();
    for (let number = 2; number <= 5; number += 1) {
      await region.getByRole('button', { name: 'Kitas' }).press('Enter');
      await expect(region.getByText(`${number} iš 5`, { exact: true })).toBeVisible();
    }
    await expect(region.getByRole('button', { name: 'Ankstesnis' })).toBeFocused();
    expect(await fits(page)).toBe(true);

    const link = region.getByRole('listitem').or(region.getByRole('cell')).getByRole('link').last();
    if (page.viewportSize().width <= 640) expect((await link.boundingBox()).height).toBeGreaterThanOrEqual(44);
    const name = await link.textContent();
    await link.click();
    await expect(page.getByRole('textbox')).toHaveValue(name);
    await expect(result(page, name)).toBeVisible();
    expect(query(page)).toBe(name);
  });

  test(`${path} explains an empty result and keeps a long one inside the page`, async ({ page }) => {
    await page.goto(path);
    await page.getByRole('textbox').fill('ž'.repeat(80));
    await page.keyboard.press('Enter');
    await expect(page.getByText(/„ž+“ (žodyne )?nerast/)).toBeVisible();
    expect(await fits(page)).toBe(true);
    await page.getByText('Kaip skaityti', { exact: true }).click();
    await page.getByText('Šaltinis ir licencija', { exact: true }).click();
    await expect(page.getByRole('link', { name: 'Visas rinkinys JSON formatu' })).toHaveAttribute('href', /data-products\/.+\/manifest\.json$/);
    expect(await fits(page)).toBe(true);
  });
}

test('downloads a dictionary entry with the rights notices', async ({ page }) => {
  await page.goto('morfemika?q=rasti');
  await expect(page.getByText('Skelbiama autorių teisių turėtojų leidimu.')).toBeVisible();
  const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Atsisiųsti CSV' }).first().click()]);
  expect(download.suggestedFilename()).toBe('morfemika-rasti.csv');
  const chunks = [];
  for await (const chunk of await download.createReadStream()) chunks.push(chunk);
  const text = Buffer.concat(chunks).toString('utf8');
  expect(text).toContain('MODIFIED FILE');
  expect(text).toContain('# Leidimas (2026-08-13)');
  expect(text.trim().split('\r\n').filter((line) => line.startsWith('rasti,'))).toHaveLength(3);
});

test('the longest analyses wrap on a narrow phone', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 700 });
  for (const path of ['morfemika?q=fibroezofagogastroduodenoskopija', 'morfemika?q=įsipareigojusi', 'homoformos?q=balta', 'vardai?q=Britanija']) {
    await page.goto(path);
    await expect(page.getByRole('button', { name: 'Atsisiųsti CSV' }).first()).toBeVisible();
    expect(await fits(page), path).toBe(true);
  }
});
