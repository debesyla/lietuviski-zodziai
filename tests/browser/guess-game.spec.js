import { expect, test } from '@playwright/test';

const game = (page) => page.getByRole('region', { name: 'Kuris dažnesnis?' });
const question = (page, round) => game(page).getByText(`Pora ${round} iš 10: kuris žodis dažnesnis?`);
const start = (page) => game(page).getByRole('button', { name: 'Pradėti žaidimą' });

async function open(page) {
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => { if (message.type() === 'error') errors.push(message.text()); });
  await page.goto('.');
  await expect(page.getByText(/^Rodomi 1–20 iš 41977/)).toBeVisible();
  return errors;
}

async function expectTouchTarget(locator, testInfo) {
  if (!testInfo.project.name.endsWith('-mobile')) return;
  const box = await locator.boundingBox();
  expect(box.width).toBeGreaterThanOrEqual(44);
  expect(box.height).toBeGreaterThanOrEqual(44);
}

const overflow = (page) => page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);

test('ten rounds can be played with the keyboard alone, without requests or a new address', async ({ page }, testInfo) => {
  const errors = await open(page);
  // The share button of the final result has a status of its own, after this one.
  const status = game(page).getByRole('status').first();
  await expect(game(page).getByRole('group')).toHaveCount(0);
  await expect(status).toHaveText('');
  const address = page.url();
  const requests = [];
  page.on('request', (request) => requests.push(request.url()));

  await expectTouchTarget(start(page), testInfo);
  await start(page).focus();
  await page.keyboard.press('Enter');
  let correct = 0;
  for (let round = 1; round <= 10; round += 1) {
    await expect(question(page, round)).toBeFocused();
    const choices = game(page).getByRole('group').getByRole('button');
    await expect(choices).toHaveCount(2);
    const picked = await choices.first().innerText();
    for (const choice of await choices.all()) await expectTouchTarget(choice, testInfo);
    // Safari tabs to buttons only when the system setting allows it.
    if (testInfo.project.name.startsWith('webkit')) await choices.first().focus();
    else await page.keyboard.press('Tab');
    await expect(choices.first()).toBeFocused();
    await page.keyboard.press('Enter');

    await expect(status).toHaveText(/^(Taip|Ne), dažnesnis žodis – „.+“\. Pavartojimai: „.+“ – \d+, „.+“ – \d+\. Šaltinis – 1 mln\. tekstyno lemos \(2018\)\.$/);
    const [, verdict, winner, more, less] = (await status.innerText()).match(/^(Taip|Ne), dažnesnis žodis – „(.+?)“\. .+? – (\d+), .+? – (\d+)\./);
    expect(Number(more)).toBeGreaterThan(Number(less));
    expect(verdict === 'Taip').toBe(winner === picked);
    if (verdict === 'Taip') correct += 1;
    await expect(game(page).getByRole('list', { name: 'Pavartojimai' }).getByRole('listitem')).toHaveCount(2);
    const action = game(page).getByRole('button', { name: round < 10 ? 'Kita pora' : 'Rodyti rezultatą' });
    await expect(action).toBeFocused();
    await expectTouchTarget(action, testInfo);
    expect(await overflow(page)).toBeLessThanOrEqual(0);
    await page.keyboard.press('Enter');
  }
  await expect(status).toHaveText(`Atspėjote ${correct} iš 10 šiame šaltinyje.`);
  await expect(game(page).getByRole('button', { name: 'Dar kartą' })).toBeFocused();
  expect(page.url()).toBe(address);
  expect(requests).toEqual([]);

  await page.keyboard.press('Enter');
  await expect(question(page, 1)).toBeFocused();
  await expect(status).toHaveText('');
  expect(errors).toEqual([]);
});

test('a search keeps the game and a source change resets it', async ({ page }) => {
  const errors = await open(page);
  await start(page).click();
  const choices = game(page).getByRole('group').getByRole('button');
  const pair = await choices.allInnerTexts();

  // Neither one match nor none disturbs the pair on screen.
  await page.getByLabel('Ieškoti žodžių').fill('namas');
  await expect(page.locator('.totals')).toBeVisible();
  expect(await choices.allInnerTexts()).toEqual(pair);
  await page.getByLabel('Ieškoti žodžių').fill('qqqq');
  await expect(page.getByText('Žodis „qqqq“ šiame sąraše nerastas.')).toBeVisible();
  expect(await choices.allInnerTexts()).toEqual(pair);

  await page.getByLabel('Ieškoti žodžių').fill('');
  await page.getByLabel('Šaltinis').selectOption('petkevicius-2025-ccll-lemmas');
  await expect(page.getByText(/^Rodomi 1–20 iš 142228/)).toBeVisible({ timeout: 20_000 });
  await expect(choices).toHaveCount(0);
  await start(page).click();
  await expect(question(page, 1)).toBeFocused();
  await choices.first().click();
  await expect(game(page).getByRole('status')).toHaveText(/ Šaltinis – CCLL lemos \(2025\)\.$/);
  expect(errors).toEqual([]);
});

test('a double tap on the start button does not answer the first pair', async ({ page }) => {
  // On a narrow phone the choices appear where the start button was.
  await page.setViewportSize({ width: 375, height: 812 });
  const errors = await open(page);
  await start(page).dblclick();
  await expect(question(page, 1)).toBeVisible();
  await expect(game(page).getByRole('group').getByRole('button')).toHaveCount(2);
  await expect(game(page).getByRole('status')).toHaveText('');
  // A plain click still answers.
  await game(page).getByRole('group').getByRole('button').first().click();
  await expect(game(page).getByRole('status')).toHaveText(/^(Taip|Ne), /);
  expect(errors).toEqual([]);
});
