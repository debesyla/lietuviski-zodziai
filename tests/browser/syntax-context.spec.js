import { expect, test } from '@playwright/test';

test('loads ALKSNIS sentence contexts only after a visitor selects a source lemma', async ({ page }) => {
  const contextChunkRequests = [];
  const consoleErrors = [];
  page.on('request', (request) => {
    if (request.url().includes('/sentence-contexts-by-lemma/chunks/')) contextChunkRequests.push(request.url());
  });
  page.on('console', (message) => {
    if (message.type() === 'error') consoleErrors.push(message.text());
  });

  await page.goto('sintakse');
  await expect(page.getByRole('heading', { name: 'Su kuo žodis jungiasi sakinyje?' })).toBeVisible();
  await page.getByText('Kaip skaityti', { exact: true }).click();
  await expect(page.getByText('Sakiniai (pagal ID)')).toBeVisible();
  await expect(page.getByText(/3.?643 sakiniai/)).toBeVisible();
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  expect(contextChunkRequests).toEqual([]);

  await page.getByLabel('Lemos pradžia').fill('kalb');
  await page.getByRole('button', { name: 'Ieškoti' }).click();
  const lemmaButton = page.getByRole('button', { name: /^kalba \d+$/ });
  await expect(lemmaButton).toBeVisible();
  expect(contextChunkRequests).toEqual([]);

  await lemmaButton.click();
  await expect(lemmaButton).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByRole('heading', { name: 'Sakinių kontekstai: kalba' })).toBeVisible();
  await expect(page.locator('blockquote').first()).toBeVisible();
  expect(contextChunkRequests).not.toEqual([]);
  expect(consoleErrors, 'browser console errors').toEqual([]);
});

test('answers with a headline and shows each sentence once', async ({ page }) => {
  const consoleErrors = [];
  page.on('console', (message) => {
    if (message.type() === 'error') consoleErrors.push(message.text());
  });

  await page.goto('sintakse?q=žmogus');
  await expect(page.getByRole('heading', { name: 'žmogus', exact: true })).toBeVisible();
  await expect(page.locator('.headline-figure')).toHaveText('145');
  const answer = 'Lema „žmogus“ ALKSNIS medyne pavartota 145 kartus: 144 kartus kaip priklausomasis žodis ir 1 kartą kaip sakinio šaknis. Kiti žodžiai nuo jos priklauso 90 kartų.';
  await expect(page.locator('.headline-text')).toHaveText(answer);
  await expect(page.locator('.sr-only[role="status"]')).toHaveText(answer);

  const sentences = page.locator('blockquote');
  await expect(sentences.first()).toBeVisible();
  const texts = await sentences.allTextContents();
  expect(new Set(texts).size).toBe(texts.length);
  // Twelve relations, grouped under fewer sentences.
  await expect(page.getByRole('list', { name: /^Ryšiai, / }).getByRole('listitem')).toHaveCount(12);
  expect(texts.length).toBeLessThan(12);
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  expect(consoleErrors, 'browser console errors').toEqual([]);
});

test('opens and closes a clipped sentence from the keyboard', async ({ page }) => {
  await page.goto('sintakse?q=valstybė');
  const item = page.locator('.context-list > li').filter({ has: page.getByRole('button', { name: /^rodyti visą/ }) }).first();
  await expect(item).toBeVisible();
  // The button's own name changes, so find the sentence again by its position.
  const position = await item.evaluate((node) => [...node.parentElement.children].indexOf(node));
  const sentence = page.locator('.context-list > li').nth(position);
  const quote = sentence.locator('blockquote');
  const toggle = sentence.getByRole('button');
  const marks = await quote.locator('mark').allTextContents();
  expect(marks.length).toBeGreaterThan(0);
  await expect(quote).toContainText('[…]');

  await toggle.focus();
  await page.keyboard.press('Enter');
  await expect(toggle).toHaveText(/^rodyti trumpiau/);
  await expect(toggle).toBeFocused();
  await expect(quote).not.toContainText('[…]');
  expect(await quote.locator('mark').allTextContents()).toEqual(marks);
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);

  await page.keyboard.press('Space');
  await expect(quote).toContainText('[…]');
});

test('opens the lemma in the letter case that was typed', async ({ page }) => {
  // The source lists the rare "Šis" before the common "šis".
  await page.goto('sintakse?q=šis');
  await expect(page.getByRole('heading', { name: 'šis', exact: true })).toBeVisible();
  await expect(page.locator('.headline-figure')).toHaveText('353');
  await expect(page.getByRole('list', { name: 'Rastos lemos' }).getByRole('button').first()).toHaveText(/^šis\s+353$/);

  await page.getByRole('textbox').fill('Šis');
  await page.getByRole('textbox').press('Enter');
  await expect(page.locator('.headline-figure')).toHaveText('1');
});
