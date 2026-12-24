import { expect, test } from '@playwright/test';

// The preview server does not read .htaccess, so the test hands 404.html to
// unknown addresses the way Apache does. The preview's own answer is +error.svelte.
async function serveNotFoundPage(page, address) {
  await page.route((url) => url.pathname.endsWith(`/${address}`), async (route) => {
    const response = await page.request.get('404.html');
    await route.fulfill({ status: 404, contentType: 'text/html; charset=utf-8', body: await response.text() });
  });
}

for (const address of ['nera-tokio-puslapio', 'a/b/c']) {
  test(`404.html works at ${address}`, async ({ page, baseURL }) => {
    const failed = [];
    page.on('response', (response) => { if (response.status() >= 400 && !response.url().endsWith(address)) failed.push(response.url()); });
    const pageErrors = [];
    page.on('pageerror', (error) => pageErrors.push(error.message));
    await serveNotFoundPage(page, address);

    const response = await page.goto(address);
    expect(response.status()).toBe(404);
    await expect(page.getByRole('heading', { name: 'Puslapis nerastas' })).toBeVisible();
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', 'noindex');
    // The project stylesheet arrived: this layout rule is only there.
    await expect(page.locator('.site-navigation')).toHaveCSS('display', 'flex');
    expect(failed).toEqual([]);
    expect(pageErrors).toEqual([]);

    const links = page.getByRole('navigation', { name: 'Svetainės puslapiai' }).getByRole('link');
    // Every section is named; the exact number grows with the site.
    for (const name of ['Dažniausių žodžių sąrašai', 'Ką šaltiniai sako apie žodį?', 'Kur žodis dažnesnis: romanuose ar laikraščiuose?', 'Kaip kalba krepšinio aistruoliai?', 'Duomenų rinkiniai']) {
      await expect(links.filter({ hasText: name })).toHaveCount(1);
    }
    for (const href of await links.evaluateAll((all) => all.map((link) => link.href))) {
      expect(href.startsWith(baseURL)).toBe(true);
      expect((await page.request.get(href)).status()).toBe(200);
    }
    await links.filter({ hasText: 'Duomenų rinkiniai' }).click();
    await expect(page.getByRole('heading', { name: 'Tyrinėti naršyklėje' })).toBeVisible();
  });
}

test('a page whose code does not load says so in Lithuanian and can be retried', async ({ page, browserName }) => {
  await page.goto('apie');
  await page.waitForLoadState('networkidle');
  await page.route('**/_app/immutable/**', (route) => route.abort());
  await page.getByRole('link', { name: 'Duomenys', exact: true }).click();
  await expect(page.getByRole('alert')).toContainText('Nepavyko atverti puslapio.');

  // WebKit remembers a failed module for the life of the tab, even across reloads.
  if (browserName === 'webkit') return;
  await page.unroute('**/_app/immutable/**');
  await page.getByRole('button', { name: 'Bandyti dar kartą' }).click();
  await expect(page.getByText('Tyrinėti naršyklėje')).toBeVisible();
});
