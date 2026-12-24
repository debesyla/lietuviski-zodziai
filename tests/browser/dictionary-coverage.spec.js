import { expect, test } from '@playwright/test';

test('the dictionary headline restates the bars in both modes', async ({ page }) => {
  const errors = [];
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text());
  });
  page.on('pageerror', (error) => errors.push(error.message));

  await page.goto('zodyno-apreptis');
  const figure = page.locator('.headline-figure');
  const sentence = page.locator('.headline-text');
  const values = page.getByRole('list', { name: 'Rasta DML6 pagal dažnumą' }).locator('.value');

  async function expectHeadlineToMatchBars(unit) {
    const highest = await values.last().innerText();
    const lowest = await values.first().innerText();
    await expect(figure).toHaveText(highest);
    await expect(sentence).toContainText(unit);
    await expect(sentence).toContainText(highest);
    await expect(sentence).toContainText(`– ${lowest}.`);
    await expect(page.getByRole('status').filter({ hasText: await sentence.innerText() })).toHaveCount(1);
  }

  await expect(figure).toBeVisible();
  await expectHeadlineToMatchBars('Iš skirtingų žodžių formų');
  const formsFigure = await figure.innerText();

  await page.getByLabel('visus pavartojimus').check();
  await expect(figure).not.toHaveText(formsFigure);
  await expectHeadlineToMatchBars('šios grupės pavartojimų');

  expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
  expect(errors).toEqual([]);
});
