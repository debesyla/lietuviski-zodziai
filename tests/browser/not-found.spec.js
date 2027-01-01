import { expect, test } from '@playwright/test';

// The preview server does not read .htaccess, so the test hands 404.html to
// unknown addresses the way Apache does. The preview's own answer is +error.svelte.
async function serveNotFoundPage(page, address) {
  await page.route((url) => url.pathname.endsWith(`/${address}`), async (route) => {
    const response = await page.request.get('404.html');
    await route.fulfill({ status: 404, contentType: 'text/html; charset=utf-8', body: await response.text() });
  });
}

const chain = (page) => page.locator('#bobute-chain > li');
const dish = (page) => page.locator('#bobute-dish');

for (const address of ['nera-tokio-puslapio', 'a/b/c']) {
  test(`404.html works at ${address}`, async ({ page, baseURL }) => {
    const failed = [];
    page.on('response', (response) => { if (response.status() >= 400 && !response.url().endsWith(address)) failed.push(response.url()); });
    const pageErrors = [];
    page.on('pageerror', (error) => pageErrors.push(error.message));
    await serveNotFoundPage(page, address);

    const response = await page.goto(address);
    expect(response.status()).toBe(404);
    await expect(page).toHaveTitle('Tokio puslapio nėra // dažniausi lietuviški žodžiai // dago');
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', 'noindex');
    // The first line names the address that was asked for.
    await expect(chain(page).first()).toContainText(`kur gyvena ${new URL(address, baseURL).pathname}?`);
    await expect(chain(page)).toHaveCount(7);
    await expect(dish(page)).toBeHidden();

    await page.getByRole('button', { name: 'Taip, valgysiu' }).click();
    await expect(chain(page).last()).toContainText('Va, skaniausi. Dar šilti.');
    await expect(dish(page)).toBeFocused();
    await expect(page.getByRole('button')).toHaveCount(0);
    await expect(dish(page).getByRole('link')).toHaveCount(3);
    expect(failed).toEqual([]);
    expect(pageErrors).toEqual([]);

    const links = page.locator('main').getByRole('link').filter({ hasNotText: '// dago' });
    await expect(links).toHaveCount(6);
    for (const href of await links.evaluateAll((all) => all.map((link) => link.href))) {
      expect(href.startsWith(baseURL)).toBe(true);
      expect((await page.request.get(href)).status()).toBe(200);
    }
    await page.getByRole('link', { name: 'Duomenys', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'Tyrinėti naršyklėje' })).toBeVisible();
  });
}

test('bobutė serves the food after four refusals', async ({ page }) => {
  await page.goto('404.html');
  for (const line of ['Kaip tai nenori?', 'Toks sulysęs', 'Tai nors sriubos.', 'Jau įdėjau.']) {
    await expect(dish(page)).toBeHidden();
    await page.getByRole('button', { name: 'Ačiū, nenoriu' }).click();
    await expect(chain(page).last()).toContainText(line);
  }
  await expect(dish(page)).toBeVisible();
  await expect(page.getByRole('button')).toHaveCount(0);
});

test('an address with markup in it is shown as text', async ({ page }) => {
  const address = '%3Cimg%20src=x%20id=injected%3E';
  await page.route((url) => url.pathname.includes('injected'), async (route) => {
    const response = await page.request.get('404.html');
    await route.fulfill({ status: 404, contentType: 'text/html; charset=utf-8', body: await response.text() });
  });
  await page.goto(address);
  await expect(chain(page).first()).toContainText('<img src=x id=injected>');
  await expect(page.locator('#injected')).toHaveCount(0);
});

test('404.html fits a 320 px screen and keeps every name on one line', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 700 });
  await page.goto('404.html');
  await page.getByRole('button', { name: 'Taip, valgysiu' }).click();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  const wrapped = await page.locator('.bobute-who').evaluateAll((all) => all.filter((name) => {
    const range = document.createRange();
    range.selectNodeContents(name);
    return range.getClientRects().length !== 1;
  }).map((name) => name.textContent));
  expect(wrapped).toEqual([]);
});

test.describe('without JavaScript', () => {
  test.use({ javaScriptEnabled: false });
  test('404.html shows the whole conversation and the food at once', async ({ page }) => {
    await page.goto('404.html');
    await expect(chain(page)).toHaveCount(8);
    await expect(dish(page).getByRole('link')).toHaveCount(3);
    await expect(page.getByRole('button')).toHaveCount(0);
  });
});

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
