import { expect, test } from '@playwright/test';

const retryButton = (page) => page.getByRole('button', { name: 'Bandyti dar kartą' });

// `profile` fails the first load of the page, `lookup` only the word lookup.
const pages = [
  { path: '?q=namas', profile: '**/datasets/catalog.json', message: 'Nepavyko įkelti duomenų sąrašo.', done: (page) => page.getByText(/^„namas“ – vieta pagal dažnumą/) },
  { path: '?q=namas', profile: /\/datasets\/(?!catalog)[^/]+\.json$/, message: 'Nepavyko įkelti duomenų.', done: (page) => page.getByText(/^„namas“ – vieta pagal dažnumą/) },
  { path: 'zanru-profilis?q=mama', profile: '**/data-products/**', lookup: '**/buckets/**', message: 'Nepavyko įkelti žanrų profilio.', done: (page) => page.getByRole('heading', { name: /^mama$/ }) },
  { path: 'blkt-profilis?q=ponas', profile: '**/data-products/**', lookup: '**/data-products/**/chunks/**', message: 'Nepavyko įkelti profilio.', done: (page) => page.getByRole('heading', { name: /^ponas$/ }) },
  { path: 'karo-zodziu-palyginimas?q=karas', profile: '**/data-products/**', lookup: '**/buckets/**', message: 'Nepavyko įkelti palyginimo duomenų.', done: (page) => page.getByRole('heading', { name: /^karas$/ }) },
  { path: 'sintakse?q=kalba', profile: '**/data-products/**', message: 'Nepavyko įkelti sintaksės duomenų.', done: (page) => page.getByRole('heading', { name: 'Sakinių kontekstai: kalba' }) },
  { path: 'zodyno-apreptis', profile: '**/data-products/**', message: 'Nepavyko įkelti aprėpties duomenų.', done: (page) => page.getByRole('heading', { name: 'Rasta DML6 pagal dažnumą' }) },
  { path: 'krepsinio-zargonas?q=trajakas', profile: '**/data-products/**', message: 'Nepavyko įkelti krepšinio žargono.', done: (page) => page.getByRole('heading', { name: 'trajakas', exact: true }) },
  { path: 'kiti-sarasai?source=matas', profile: '**/top-words/**', message: 'Nepavyko įkelti dažniausių žodžių.', done: (page) => page.getByRole('heading', { name: 'Dažniausios MATAS lemos' }) },
  { path: 'homoformos?q=mano', profile: '**/lookups/**', lookup: '**/buckets/**', message: 'Nepavyko įkelti homoformų sąrašo.', done: (page) => page.getByRole('heading', { name: 'mano', exact: true }) },
  { path: 'morfemika?q=rasti', profile: '**/lookups/**', lookup: '**/buckets/**', message: 'Nepavyko įkelti morfemikos žodyno.', done: (page) => page.getByRole('heading', { name: 'rasti', exact: true }) },
  { path: 'vardai?q=Shakespeare', profile: '**/lookups/**', lookup: '**/buckets/**', message: 'Nepavyko įkelti vardų porų.', done: (page) => page.getByRole('heading', { name: 'Poros su „Shakespeare“' }) },
  { path: 'duomenu-katalogas', profile: '**/data-products/**', message: 'Nepavyko įkelti katalogo.', done: (page) => page.getByText('Tyrinėti naršyklėje') }
];

async function retryAfter(page, { path, files, message, done }) {
  await page.route(files, (route) => route.abort());
  await page.goto(path);
  await expect(page.getByRole('alert')).toContainText(message);
  await expect(page.getByRole('alert')).toContainText('Patikrinkite interneto ryšį ir bandykite dar kartą.');
  await expect(page.locator('.load-error details')).not.toHaveAttribute('open');

  // The retry works from the keyboard, and it does not reload the page.
  await page.evaluate(() => { window.sameDocument = true; });
  await retryButton(page).focus();
  await page.keyboard.press('Enter');
  await expect(retryButton(page)).toBeVisible();

  await page.unroute(files);
  await retryButton(page).press('Enter');
  await expect(done(page)).toBeVisible();
  await expect(retryButton(page)).toHaveCount(0);
  expect(await page.evaluate(() => window.sameDocument)).toBe(true);
}

for (const { path, profile, lookup, message, done } of pages) {
  test(`${path || 'homepage'} repeats a failed load: ${message}`, async ({ page }) => {
    await retryAfter(page, { path, files: profile, message, done });
  });
  if (lookup) {
    test(`${path} repeats a failed lookup`, async ({ page }) => {
      await retryAfter(page, { path, files: lookup, message: /Nepavyko įkelti (žodžio|užklausos) „.+“ duomenų\./, done });
    });
  }
}

test('the retry button is a full touch target on phones', async ({ page, isMobile }) => {
  test.skip(!isMobile, 'phones only');
  await page.route('**/data-products/**', (route) => route.abort());
  await page.goto('zanru-profilis');
  const box = await retryButton(page).boundingBox();
  expect(box.height).toBeGreaterThanOrEqual(44);
  const summary = await page.locator('.load-error summary').boundingBox();
  expect(summary.height).toBeGreaterThanOrEqual(44);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBe(0);
});

test('a long entered word does not widen the page', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 800 });
  await page.route('**/buckets/**', (route) => route.abort());
  await page.goto(`zanru-profilis?q=${'mama'.repeat(40)}`);
  await expect(page.getByRole('alert')).toContainText('Nepavyko įkelti žodžio');
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBe(0);
});
