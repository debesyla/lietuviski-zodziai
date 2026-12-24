import { expect, test } from '@playwright/test';

function observePageHealth(page) {
  const consoleErrors = [];
  const pageErrors = [];
  const failedRequests = [];
  page.on('console', (message) => {
    if (message.type() === 'error') consoleErrors.push(message.text());
  });
  page.on('pageerror', (error) => pageErrors.push(error.message));
  page.on('requestfailed', (request) => {
    failedRequests.push(`${request.url()} (${request.failure()?.errorText ?? 'unknown failure'})`);
  });
  return () => {
    expect(consoleErrors, 'browser console errors').toEqual([]);
    expect(pageErrors, 'uncaught page errors').toEqual([]);
    expect(failedRequests, 'failed browser requests').toEqual([]);
  };
}

test('makes every public data product discoverable with scope, limits, and a safe access path', async ({ page }) => {
  const assertHealthy = observePageHealth(page);

  await page.goto('duomenu-katalogas');
  await expect(page.getByRole('heading', { name: 'duomenų katalogas' })).toHaveCount(0);
  await expect(page.locator('article.catalogue-entry')).toHaveCount(15);
  await expect(page.getByRole('heading', { name: 'Tyrinėti naršyklėje' })).toBeVisible();
  // A product with a research page is named by that page's question.
  await expect(page.getByRole('link', { name: 'Kaip žodžio vartosena keitėsi nuo 1922 metų?' })).toHaveAttribute('href', /blkt-profilis$/);
  // The research row belongs to the "Žodžiai" section only.
  await expect(page.getByRole('navigation', { name: 'Žodžių tyrimai' })).toHaveCount(0);

  // Every product can be explored in the browser, so the other groups are not shown.
  await expect(page.locator('article.catalogue-entry').getByRole('link', { name: 'JSON' })).toHaveCount(15);
  await expect(page.getByRole('heading', { name: 'Rinkiniai JSON formatu' })).toHaveCount(0);
  await expect(page.getByRole('heading', { name: 'Tik šaltinių aprašai' })).toHaveCount(0);

  const parliament = page.getByRole('article', { name: 'Parlamento kalbų dažniai' });
  await expect(parliament.getByText('Licencija: CC BY 4.0')).toBeVisible();
  await parliament.locator('summary').click();
  await expect(parliament.getByText('CC BY 4.0', { exact: true })).toBeVisible();
  await expect(parliament.getByText(/tai nėra autorystės nustatymo, politikų reitingavimo, citatų ar kalendorinės analizės priemonė/i)).toBeVisible();
  await expect(parliament.getByRole('link', { name: 'Parlamento kalbų dažniai' })).toHaveAttribute(
    'href',
    /kiti-sarasai\?source=seimas$/
  );

  const morphemicDictionary = page.getByRole('article', { name: 'Iš kokių dalių sudarytas žodis?' });
  await morphemicDictionary.locator('summary').click();
  await expect(morphemicDictionary.getByText('Rightsholder permission', { exact: true })).toBeVisible();
  await expect(morphemicDictionary.getByText(/72325 įrašai/i)).toBeVisible();
  await expect(morphemicDictionary.getByText(/61 eilute daugiau.*tik kontekstui.*ne kaip išgavimo tikslas/i)).toBeVisible();
  await expect(morphemicDictionary.getByRole('link', { name: 'Iš kokių dalių sudarytas žodis?' })).toHaveAttribute('href', /morfemika$/);
  await expect(morphemicDictionary.getByRole('link', { name: 'JSON' })).toHaveAttribute(
    'href',
    /data-products\/rimkute-morphemic-dictionary\/manifest\.json$/
  );
  await expect(morphemicDictionary.getByRole('link', { name: 'Peržiūrėti viešą sprendimo aprašą' })).toHaveCount(0);

  await expect(page.getByRole('table')).toHaveCount(0);
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);

  assertHealthy();
});

test('keeps one valid dataset description in the head and follows its links to an entry', async ({ page }) => {
  const assertHealthy = observePageHealth(page);

  await page.goto('duomenu-katalogas#product-rimkute-morphemic-dictionary');
  await expect(page.locator('article.catalogue-entry')).toHaveCount(15);
  await expect(page.locator('#product-rimkute-morphemic-dictionary')).toBeInViewport();

  const markup = page.locator('head script[type="application/ld+json"]');
  await expect(markup).toHaveCount(1);
  const datasets = JSON.parse(await markup.textContent())['@graph'];
  expect(datasets).toHaveLength(15);
  // Every catalogue anchor used in the markup exists on the page.
  for (const dataset of datasets) {
    await expect(page.locator(new URL(dataset['@id']).hash)).toHaveCount(1);
  }

  assertHealthy();
});
