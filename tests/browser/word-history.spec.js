import { expect, test } from '@playwright/test';

const query = (page) => new URL(page.url()).searchParams.get('q');

// Playwright's page.reload() adds a history entry in Firefox; the browser's own reload does not.
const reload = (page) => Promise.all([
  page.waitForEvent('load'),
  page.evaluate(() => { setTimeout(() => location.reload()); })
]);

test('back and forward restore research lookups, also after a reload and from another page', async ({ page }) => {
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => { if (message.type() === 'error') errors.push(message.text()); });
  const input = page.getByLabel('Tiksli žodžio forma');
  const submit = page.getByRole('button', { name: 'Ieškoti' });
  const result = (word) => page.getByRole('heading', { name: word, exact: true });

  await page.goto('zanru-profilis');
  await input.fill('mama');
  await submit.click();
  await expect(result('mama')).toBeVisible();
  await input.fill('meilė');
  await submit.click();
  await expect(result('meilė')).toBeVisible();

  await page.goBack();
  await expect(result('mama')).toBeVisible();
  await expect(input).toHaveValue('mama');
  expect(query(page)).toBe('mama');
  await page.goBack();
  await expect(result('mama')).toHaveCount(0);
  await expect(input).toHaveValue('');
  expect(query(page)).toBeNull();
  await page.goForward();
  await expect(result('mama')).toBeVisible();
  await page.goForward();
  await expect(result('meilė')).toBeVisible();

  await reload(page);
  await expect(result('meilė')).toBeVisible();
  await page.goBack();
  await expect(result('mama')).toBeVisible();
  await page.goForward();
  await expect(result('meilė')).toBeVisible();

  // To the list with the same word, and back to the lookup.
  await page.getByRole('navigation', { name: '„meilė“ kituose šaltiniuose' }).getByRole('link', { name: 'sąrašas' }).click();
  await expect(page.getByLabel('Ieškoti žodžių')).toHaveValue('meilė');
  await expect(page.getByText(/^„meilė“ – vieta pagal dažnumą/)).toBeVisible();
  await page.goBack();
  await expect(result('meilė')).toBeVisible();
  await expect(input).toHaveValue('meilė');

  // The menu link to the page itself opens it without a word.
  await page.getByRole('navigation', { name: 'Žodžių tyrimai' }).getByRole('link', { name: 'Žanrai' }).click();
  await expect(result('meilė')).toHaveCount(0);
  await expect(input).toHaveValue('');
  expect(query(page)).toBeNull();
  await page.goBack();
  await expect(result('meilė')).toBeVisible();
  expect(errors).toEqual([]);
});

test('the homepage search is shareable, survives a source change and leaves one history entry', async ({ page }) => {
  await page.goto('apie');
  await page.getByRole('navigation', { name: 'Pagrindinė navigacija' }).getByRole('link', { name: 'Žodžiai' }).click();
  const input = page.getByLabel('Ieškoti žodžių');
  await expect(page.getByText(/^Rodomi 1–20 iš/)).toBeVisible();
  expect(new URL(page.url()).search).toBe('');

  await input.pressSequentially('meilė', { delay: 200 });
  await expect(page.getByText(/^„meilė“ – vieta pagal dažnumą/)).toBeVisible();
  await expect.poll(() => query(page)).toBe('meilė');

  await page.getByLabel('Šaltinis').selectOption('petkevicius-2025-ccll-lemmas');
  await expect(page.getByText(/^„meilė“ – vieta pagal dažnumą: .* iš 142228\./)).toBeVisible();
  await expect(input).toHaveValue('meilė');
  expect(new URL(page.url()).searchParams.get('source')).toBe('petkevicius-2025-ccll-lemmas');

  await reload(page);
  await expect(page.getByText(/^„meilė“ – vieta pagal dažnumą: .* iš 142228\./)).toBeVisible();

  await input.fill('kvailiojimasx');
  await expect(page.getByText('Žodis „kvailiojimasx“ šiame sąraše nerastas.')).toBeVisible();
  await page.getByRole('navigation', { name: '„kvailiojimasx“ kituose šaltiniuose' }).getByRole('link', { name: 'žanrai' }).click();
  await expect(page.getByText('Forma „kvailiojimasx“ nerasta.')).toBeVisible();
  await page.goBack();
  await expect(input).toHaveValue('kvailiojimasx');

  await page.getByRole('button', { name: 'Išvalyti paiešką' }).click();
  await expect.poll(() => query(page)).toBeNull();
  await page.goBack();
  await expect(page).toHaveURL(/\/apie\/?$/);
});

const lookups = [
  { path: 'zanru-profilis', product: 'utka-ccll-wordforms' },
  { path: 'blkt-profilis', product: 'vssa-2026-blkt-wordform-profile' },
  { path: 'karo-zodziu-palyginimas', product: 'utka-ccll2-war-ukraine-comparison' }
];

for (const { path, product } of lookups) {
  test(`${path} asks for one word without requesting any lookup data`, async ({ page }) => {
    const requests = [];
    page.on('request', (request) => { if (request.url().includes(`/data-products/${product}/`)) requests.push(request.url()); });
    await page.goto(path);
    await expect(page.getByRole('textbox')).toBeVisible();
    await page.waitForLoadState('networkidle');
    const initial = [...requests].sort();

    requests.length = 0;
    await page.goto(`${path}?q=${encodeURIComponent('Meilė ir')}`);
    await expect(page.getByText('Įveskite vieną žodį.')).toBeVisible();
    await page.waitForLoadState('networkidle');
    expect(requests.sort()).toEqual(initial);

    const long = 'ž'.repeat(64);
    await page.getByRole('textbox').fill(long);
    await page.keyboard.press('Enter');
    await expect(page.getByRole('navigation', { name: `„${long}“ kituose šaltiniuose` })).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  });
}
