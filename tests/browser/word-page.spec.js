import { expect, test } from '@playwright/test';
import { createRequire } from 'node:module';

const axePath = createRequire(import.meta.url).resolve('axe-core/axe.min.js');
const query = (page) => new URL(page.url()).searchParams.get('q');
const card = (page, name) => page.getByRole('article', { name, exact: true });
const word = (page, name) => page.getByRole('heading', { name, exact: true, level: 2 });
const summary = (page) => page.locator('.result > [role="status"]');
const overflow = (page) => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);

// Playwright's page.reload() adds a history entry in Firefox; the browser's own reload does not.
const reload = (page) => Promise.all([
  page.waitForEvent('load'),
  page.evaluate(() => { setTimeout(() => location.reload()); })
]);

function collectErrors(page) {
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => { if (message.type() === 'error') errors.push(message.text()); });
  return errors;
}

function collectData(page) {
  const requests = [];
  page.on('request', (request) => { if (/\/(datasets|data-products|word-lookup)\//.test(request.url())) requests.push(request.url()); });
  return requests;
}

test('without a word the page only offers the lookup and examples', async ({ page }) => {
  const requests = collectData(page);
  await page.goto('zodis');
  await expect(page.getByRole('button', { name: 'meilė' })).toBeVisible();
  await page.waitForLoadState('networkidle');
  expect(requests).toEqual([]);
  await expect(page.getByRole('article')).toHaveCount(0);
});

test('a word found everywhere has one card per source, from bounded files', async ({ page }) => {
  const errors = collectErrors(page);
  const requests = collectData(page);
  await page.goto(`zodis?q=${encodeURIComponent('meilė')}`);
  await expect(summary(page)).toHaveText('„meilė“ rasta: 8 iš 8 duomenų rinkinių.');
  await expect(page.getByRole('article').getByRole('heading')).toHaveText([
    '1 mln. tekstyno lemos (2018)', 'JCL lemos (2020)', 'CCLL lemos (2025)', 'CCLL žanrų profilis',
    'BLKT žodžio profilis', 'Karo meto vartosena', 'ALKSNIS sintaksė', 'DML6 žodyno aprėptis'
  ]);
  await expect(card(page, '1 mln. tekstyno lemos (2018)')).toContainText('„meilė“ – vieta pagal dažnumą: 484–485 iš 41977.');
  await expect(card(page, 'BLKT žodžio profilis')).toContainText('dažniausiai vartota 1922–1940 m.');
  await expect(card(page, 'DML6 žodyno aprėptis')).toContainText('turi DML6 įrašą');
  // No whole homepage list, and nothing larger than the published chunks.
  expect(requests.filter((url) => url.includes('/datasets/'))).toEqual([]);
  expect(requests.length).toBeLessThanOrEqual(30);
  expect(await overflow(page)).toBe(0);
  // Before axe, which itself requests the dago.lt stylesheets and logs a CORS error.
  expect(errors).toEqual([]);
  await page.addScriptTag({ path: axePath });
  expect(await page.evaluate(async () => (await window.axe.run(document, { rules: { 'color-contrast': { enabled: false } } })).violations.map(({ id, nodes }) => [id, nodes[0].html]))).toEqual([]);
});

test('a word some sources lack, and one that none has, say so in each card', async ({ page }) => {
  await page.goto('zodis?q=dronas');
  await expect(summary(page)).toHaveText(/^„dronas“ rasta: [1-7] iš 8 duomenų rinkinių\.$/);
  await expect(card(page, 'DML6 žodyno aprėptis')).toContainText('Neaptikta tarp formų, JCL pavartotų bent 100 kartų.');
  await expect(card(page, 'Karo meto vartosena').getByRole('listitem', { name: 'CCLL2: Neaptikta' })).toBeVisible();

  await page.getByLabel('Žodis', { exact: true }).fill('kvailiojimasx');
  await page.keyboard.press('Enter');
  await expect(summary(page)).toHaveText(/^„kvailiojimasx“ neaptikta nė viename iš 8/);
  await expect(page.getByRole('article')).toHaveCount(8);
  await expect(page.getByText('Neaptikta šiame šaltinyje.')).toHaveCount(7);

  await page.goto(`zodis?q=${'ž'.repeat(64)}`);
  await expect(summary(page)).toHaveText(/neaptikta/);
  expect(await overflow(page)).toBe(0);
});

test('a form with every BLKT slice withheld still opens with a finding, and letter case is explained truthfully', async ({ page }) => {
  await page.goto('zodis?q=Okupantai');
  await expect(card(page, 'BLKT žodžio profilis')).toContainText(/Visame BLKT forma „okupantai“ pavartota \d+ kart\S+: [\d,]+ milijonui žodžių\./);
  await expect(card(page, 'BLKT žodžio profilis')).toContainText('laikotarpių pjūvis neskelbiamas');
  // This source stores capitals, so the note must not claim lowercase.
  await expect(card(page, 'Karo meto vartosena')).toContainText('Šaltinis didžiųjų ir mažųjų raidžių neskiria, todėl ieškota „okupantai“.');
});

test('reload, back and forward reproduce the page', async ({ page }) => {
  await page.goto('zodis');
  await page.getByRole('button', { name: 'karas' }).click();
  await expect(word(page, 'karas')).toBeVisible();
  await page.getByRole('button', { name: 'kalba' }).click();
  await expect(summary(page)).toHaveText(/^„kalba“ rasta/);
  await reload(page);
  await expect(summary(page)).toHaveText(/^„kalba“ rasta/);
  await expect(page.getByLabel('Žodis', { exact: true })).toHaveValue('kalba');
  await page.goBack();
  await expect(word(page, 'karas')).toBeVisible();
  await page.goBack();
  await expect(page.getByRole('article')).toHaveCount(0);
  await page.goForward();
  await expect(summary(page)).toHaveText(/^„karas“ rasta/);
  await card(page, 'CCLL žanrų profilis').getByRole('link').click();
  await expect(page).toHaveURL(/zanru-profilis\?q=karas$/);
  await page.getByRole('navigation', { name: '„karas“ kituose šaltiniuose' }).getByRole('link', { name: 'visi šaltiniai' }).click();
  await expect(summary(page)).toHaveText(/^„karas“ rasta/);
});

test('a failed source keeps its own error and retry', async ({ page }) => {
  const files = '**/data-products/vssa-2026-blkt-wordform-profile/**';
  await page.route(files, (route) => route.abort());
  await page.goto('zodis?q=kalba');
  await expect(summary(page)).toHaveText('„kalba“ rasta: 7 iš 8 duomenų rinkinių. Nepavyko įkelti: 1.');
  await expect(card(page, 'BLKT žodžio profilis').getByRole('alert')).toContainText('Nepavyko įkelti kortelės');
  await page.unroute(files);
  await page.getByRole('button', { name: 'Bandyti dar kartą' }).press('Enter');
  await expect(summary(page)).toHaveText('„kalba“ rasta: 8 iš 8 duomenų rinkinių.');
  await expect(card(page, 'BLKT žodžio profilis').getByRole('heading')).toBeFocused();
});

test('words in the homepage table and bars open the word page', async ({ page }, testInfo) => {
  await page.goto('.');
  const bar = page.getByRole('list', { name: 'Dažniausi žodžiai' }).getByRole('link', { name: 'būti', exact: true });
  const row = page.getByRole('table').getByRole('link', { name: 'būti', exact: true });
  await expect(row).toBeVisible();
  if (testInfo.project.name.endsWith('-mobile')) {
    for (const link of [bar, row]) {
      const box = await link.boundingBox();
      expect(box.width).toBeGreaterThanOrEqual(44);
      expect(box.height).toBeGreaterThanOrEqual(44);
    }
  }
  expect(await overflow(page)).toBe(0);
  await bar.click();
  await expect(word(page, 'būti')).toBeVisible();
  expect(query(page)).toBe('būti');
  await page.goBack();
  await row.click();
  await expect(word(page, 'būti')).toBeVisible();
});
