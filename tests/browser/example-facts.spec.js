import { expect, test } from '@playwright/test';

for (const { question, word, figure } of [
  { question: 'Kaip žodžio vartosena keitėsi nuo 1922 metų?', word: 'ponas', figure: '38,8' },
  { question: 'Ar žodis dažnesnis karo meto tekstuose?', word: 'okupantai', figure: '180' }
]) {
  test(`the homepage example about „${word}“ opens a result with the same number`, async ({ page }) => {
    const requests = [];
    page.on('request', (request) => { if (request.url().includes('/data-products/')) requests.push(request.url()); });
    await page.goto('');
    const card = page.getByRole('listitem').filter({ hasText: question });
    await expect(card).toContainText('Pavyzdys:');
    await expect(card).toContainText('Šaltinis:');
    await expect(page.getByRole('heading', { name: 'Visas sąrašas' })).toBeVisible();
    // The example is part of the page; only its link leads to the data.
    expect(requests).toEqual([]);

    await card.getByRole('link', { name: `„${word}“` }).click();
    await expect(page.getByRole('heading', { name: word, exact: true })).toBeVisible();
    await expect(page.locator('.headline-figure')).toHaveText(`${figure}×`);
  });
}
