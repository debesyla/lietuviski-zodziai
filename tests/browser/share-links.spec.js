import { expect, test } from '@playwright/test';

const SITE = 'dažniausi lietuviški žodžiai';

// Playwright's page.reload() adds a history entry in Firefox; the browser's own reload does not.
const reload = (page) => Promise.all([
  page.waitForEvent('load'),
  page.evaluate(() => { setTimeout(() => location.reload()); })
]);

/** Records what is shared or copied; `fail` lists the ways that do not work. */
const recordSharing = (page, { sheet, fail = [] }) => page.addInitScript(({ sheet, fail }) => {
  window.shared = [];
  const way = (name) => async (value) => {
    if (fail.includes(name)) throw new DOMException('fail', 'NotAllowedError');
    window.shared.push(value);
  };
  Object.defineProperty(navigator, 'share', { configurable: true, value: sheet ? way('sheet') : undefined });
  Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: way('clipboard') } });
}, { sheet, fail });

const examples = [
  { path: 'zanru-profilis', example: 'meilė', title: 'žodis pagal žanrą' },
  { path: 'blkt-profilis', example: 'ponas', title: 'žodis nuo 1922 metų' },
  { path: 'karo-zodziu-palyginimas', example: 'okupantai', title: 'karo meto vartosena' },
  { path: 'sintakse', example: 'žmogus', title: 'žodžio ryšiai sakinyje' },
  { path: 'zodyno-apreptis', title: 'ar dažni žodžiai yra žodyne' }
];

for (const { path, example, title } of examples) {
  test(`${path} shares the sentence on screen, which is also the one on its preview image`, async ({ page, request }) => {
    const errors = [];
    page.on('pageerror', (error) => errors.push(error.message));
    page.on('console', (message) => { if (message.type() === 'error') errors.push(message.text()); });
    await recordSharing(page, { sheet: false });
    await page.goto(example ? `${path}?q=${encodeURIComponent(example)}` : path);
    const headline = page.locator('.headline');
    await expect(headline).toBeVisible();
    await expect(page).toHaveTitle(`${example ? `${example} – ` : ''}${title} // ${SITE}`);

    const button = page.getByRole('button', { name: 'Dalintis' });
    await button.focus();
    await page.keyboard.press('Enter');
    await expect(page.getByRole('status').filter({ hasText: 'Nukopijuota.' })).toBeVisible();
    await expect(button).toBeFocused();
    const sentence = await headline.locator('.headline-text').innerText();
    const [text] = await page.evaluate(() => window.shared);
    expect(text.startsWith(sentence)).toBe(true);
    const address = new URL(text.split(' ').at(-1));
    expect(address.pathname).toBe(new URL(page.url()).pathname);
    expect(address.searchParams.get('q')).toBe(example ?? null);
    if (page.viewportSize().width <= 640) {
      const box = await button.boundingBox();
      expect(Math.min(box.width, box.height)).toBeGreaterThanOrEqual(44);
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);

    const meta = (property) => page.locator(`meta[property="${property}"]`).getAttribute('content');
    const question = await page.locator('main h2').first().innerText();
    expect(question).toContain((await meta('og:title')).replace(` // ${SITE}`, ''));
    const alt = await meta('og:image:alt');
    // The page may add one more sentence to the readout; the image has it too.
    for (const part of sentence.split(/(?<=\.) (?=[A-ZŽŠ])/)) expect(alt).toContain(part);
    const image = await request.get((await meta('og:image')).split('/').at(-1));
    expect(image.headers()['content-type']).toBe('image/png');
    expect(errors).toEqual([]);
  });
}

test('the title follows the word through lookups, back, forward, a reload and clearing', async ({ page }) => {
  const base = `žodis pagal žanrą // ${SITE}`;
  const input = page.getByLabel('Tiksli žodžio forma');
  const look = async (word) => {
    // The form takes no new word while one is being looked up.
    await expect(page.getByRole('button', { name: 'Ieškoti' })).toBeEnabled();
    await input.fill(word);
    await page.keyboard.press('Enter');
  };
  await page.goto('zanru-profilis');
  await expect(input).toBeVisible();
  await expect(page).toHaveTitle(base);
  await look('mama');
  await expect(page).toHaveTitle(`mama – ${base}`);
  await look('meilė');
  await expect(page).toHaveTitle(`meilė – ${base}`);
  await page.goBack();
  await expect(page).toHaveTitle(`mama – ${base}`);
  await page.goBack();
  await expect(page).toHaveTitle(base);
  await page.goForward();
  await expect(page).toHaveTitle(`mama – ${base}`);
  await reload(page);
  await expect(page).toHaveTitle(`mama – ${base}`);
  await look('');
  await expect(page).toHaveTitle(base);
  await page.goBack();
  await expect(page).toHaveTitle(`mama – ${base}`);

  await page.getByRole('navigation', { name: 'Žodžių tyrimai' }).getByRole('link', { name: 'Žodynas' }).click();
  await expect(page).toHaveTitle(`ar dažni žodžiai yra žodyne // ${SITE}`);
  await page.goBack();
  await expect(page).toHaveTitle(`mama – ${base}`);
});

test('the homepage title carries the settled search and resets with it', async ({ page }) => {
  await page.goto('?q=namas');
  await expect(page).toHaveTitle(`namas – ${SITE} // dago`);
  // The list is still loading; until it is drawn, the button moves away from under the pointer.
  await expect(page.getByText(/„namas“ – vieta pagal dažnumą/)).toBeVisible();
  await page.getByRole('button', { name: 'Išvalyti paiešką' }).click();
  await expect(page).toHaveTitle(`${SITE} // dago`);
});

test('a lemma picked from a list is shared by its own address', async ({ page }) => {
  await recordSharing(page, { sheet: true });
  await page.goto('sintakse?q=kalb');
  await page.getByRole('list', { name: 'Rastos lemos' }).getByRole('button', { name: /^kalbėti / }).click();
  await expect(page).toHaveTitle(`kalbėti – žodžio ryšiai sakinyje // ${SITE}`);
  await page.getByRole('button', { name: 'Dalintis' }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Pasidalinta.' })).toBeVisible();
  const [{ text, url }] = await page.evaluate(() => window.shared);
  expect(text).toContain('Lema „kalbėti“ ALKSNIS medyne');
  expect(new URL(url).searchParams.get('q')).toBe('kalbėti');
});

test('a slang entry is shared with its meaning, and selected text stays when nothing else works', async ({ page }) => {
  await recordSharing(page, { sheet: true, fail: ['sheet', 'clipboard'] });
  await page.goto(`krepsinio-zargonas?q=${encodeURIComponent('plytų vakarėlis')}`);
  await expect(page).toHaveTitle(`plytų vakarėlis – krepšinio žargonas // ${SITE}`);
  await page.getByRole('button', { name: 'Dalintis' }).click();
  const field = page.getByRole('textbox', { name: 'Nepavyko nukopijuoti. Nukopijuokite patys:' });
  await expect(field).toBeFocused();
  await expect(field).toHaveValue(/^„plytų vakarėlis“ krepšinio žargone: Vartojama .+ lentą\. Šaltinis – Krepšinio žargono duomenų bazė\. http\S+krepsinio-zargonas\?q=plyt%C5%B3%20vakar%C4%97lis$/);
  expect(await field.evaluate((element) => element.selectionEnd - element.selectionStart === element.value.length)).toBe(true);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await page.getByRole('link', { name: 'Visi krepšinio žargono įrašai' }).click();
  await expect(page).toHaveTitle(`krepšinio žargonas // ${SITE}`);
});

// The word page and the lookup collections follow the same rule for titles.
for (const { path, word, question, title } of [
  { path: 'zodis', word: 'meilė', question: 'Ką šaltiniai sako apie žodį?', title: 'žodis visuose šaltiniuose' },
  { path: 'homoformos', word: 'mano', question: 'Kuo skiriasi vienodai parašyti žodžiai?', title: 'homoformos' },
  { path: 'morfemika', word: 'rasti', question: 'Iš kokių dalių sudarytas žodis?', title: 'žodžio morfemos' },
  { path: 'vardai', word: 'Shakespeare', question: 'Kaip įvairiai užrašomi užsienio vardai?', title: 'užsienio vardų užrašymai' }
]) {
  test(`${path} has its question as the shared title and the word in the browser title`, async ({ page }) => {
    await page.goto(path);
    await expect(page).toHaveTitle(`${title} // ${SITE}`);
    await expect(page.locator('meta[property="og:title"]')).toHaveAttribute('content', `${question} // ${SITE}`);
    await page.getByRole('textbox').fill(word);
    await page.keyboard.press('Enter');
    await expect(page).toHaveTitle(`${word} – ${title} // ${SITE}`);
    await page.goBack();
    await expect(page).toHaveTitle(`${title} // ${SITE}`);
  });
}

test('a finished game is shared as its result, with a link to the source it was played on', async ({ page }, testInfo) => {
  await recordSharing(page, { sheet: false });
  await page.goto('.?source=petkevicius-2025-ccll-lemmas');
  const game = page.getByRole('region', { name: 'Kuris dažnesnis?' });
  await game.getByRole('button', { name: 'Pradėti žaidimą' }).click({ timeout: 20_000 });
  for (let round = 1; round <= 10; round += 1) {
    await game.getByRole('group').getByRole('button').first().click();
    await game.getByRole('button', { name: round < 10 ? 'Kita pora' : 'Rodyti rezultatą' }).click();
  }
  const correct = (await game.getByText(/^Atspėjote \d+ iš 10/).innerText()).match(/\d+/)[0];
  const share = game.getByRole('button', { name: 'Dalintis' });
  const box = await share.boundingBox();
  // Only as wide as its word, so the rest of the row is not a button.
  expect(box.width).toBeLessThan(200);
  if (testInfo.project.name.endsWith('-mobile')) expect(box.height).toBeGreaterThanOrEqual(44);
  await share.click();
  await expect(game.getByText('Nukopijuota.')).toBeVisible();
  const [copied] = await page.evaluate(() => window.shared);
  expect(copied).toContain(`„Kuris dažnesnis?“ Atspėjau ${correct} iš 10. Šaltinis – CCLL lemos (2025).`);
  await page.goto(copied.match(/https?:\S+/)[0]);
  await expect(page.getByLabel('Šaltinis')).toHaveValue('petkevicius-2025-ccll-lemmas');
});
