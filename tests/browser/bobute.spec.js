import { expect, test } from '@playwright/test';

test('bobutė answers on the 404 page and fits a 320 px screen', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 700 });
  await page.goto('404.html');

  const lines = page.locator('main header').getByRole('listitem');
  await expect(lines).toHaveCount(7);
  await expect(lines.last()).toContainText('404, vaikeli. Tokio puslapio nėra. Bet gal valgysi?');
  await expect(page.getByRole('navigation', { name: 'Svetainės puslapiai' })).toContainText('Va, visko yra. Dar šilta.');

  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  // Every speaker's name stays on one line inside its narrow column, also when
  // the reader has set a larger default font size.
  for (const rootFontSize of ['16px', '20px']) {
    const wrapped = await lines.locator('.who').evaluateAll((all, size) => {
      document.documentElement.style.fontSize = size;
      return all.filter((name) => {
        const range = document.createRange();
        range.selectNodeContents(name);
        return range.getClientRects().length !== 1;
      }).map((name) => name.textContent);
    }, rootFontSize);
    expect(wrapped, `root font size ${rootFontSize}`).toEqual([]);
  }
});
