import { readFile } from 'node:fs/promises';
import { render, waitFor, within } from '@testing-library/svelte/svelte5';
import userEvent from '@testing-library/user-event';
import axe from 'axe-core';
import { vi } from 'vitest';

vi.mock('../../../src/lib/download', () => ({ saveCsv: vi.fn(), saveJson: vi.fn() }));

import Homoforms from '../../../src/routes/homoformos/+page.svelte';
import Morphemes from '../../../src/routes/morfemika/+page.svelte';
import Names from '../../../src/routes/vardai/+page.svelte';
import { saveCsv, saveJson } from '../../../src/lib/download';
import { clearLookupCache } from '../../../src/lib/source-lookup';

async function open(component, path, query = '') {
  window.history.replaceState(null, '', `/${path}${query ? `?q=${encodeURIComponent(query)}` : ''}`);
  const view = render(component);
  await waitFor(() => expect(view.getByRole('textbox')).toBeInTheDocument());
  return view;
}

/** What the status regions say; each result should be announced by one of them only. */
const announced = (container) => [...container.querySelectorAll('[role="status"]')].map((region) => region.textContent.trim()).filter(Boolean);
const facts = (item) => Object.fromEntries([...item.querySelectorAll('dl.facts > div')].map((row) => [row.querySelector('dt').textContent, row.querySelector('dd').textContent]));

beforeEach(() => {
  vi.clearAllMocks();
  clearLookupCache();
  vi.stubGlobal('fetch', vi.fn(async (url) => new Response(await readFile(`static${url}`, 'utf8'))));
});
afterEach(() => {
  vi.unstubAllGlobals();
  window.history.replaceState(null, '', '/');
});

it('homoforms: lists each analysis with its literal morphology and two separate frequencies', async () => {
  const { container, getByRole, findByRole } = await open(Homoforms, 'homoformos', 'mano');
  const result = await findByRole('article', { name: 'mano' });
  const items = [...result.querySelectorAll('.analyses > li')];
  expect(items.map((item) => item.querySelector('h3').textContent)).toEqual(['aš', 'manyti', 'Manas', 'manas']);
  expect(within(items[1]).getByText('veiksmažodis, asmenuojamoji forma, tiesioginė nuosaka, esamasis laikas, 3 asmuo')).toBeInTheDocument();
  expect(within(items[1]).getByText('Šaltinyje: vksm.asm.tiesiog.es.3.')).toBeInTheDocument();
  expect(facts(items[1])).toEqual({
    'Formos dažnumas MATAS tekstyne': '1890', 'Homoformos komponento dažnumas': '219', Tipas: '1.3. Vardažodžių ir veiksmažodžių homoformos'
  });
  expect(announced(container)).toEqual(['mano: 4 gramatinės analizės, 4 lemos.']);

  const others = getByRole('list', { name: 'Taip pat rasta' });
  expect(within(others).getAllByRole('link')[0]).toHaveAttribute('href', expect.stringMatching(/^\/homoformos\?q=mano/));
  const { violations } = await axe.run(container, { rules: { 'color-contrast': { enabled: false } } });
  expect(violations).toEqual([]);
});

it('homoforms: says when the source has no morphology', async () => {
  const { findByRole } = await open(Homoforms, 'homoformos', 'pasklisti');
  expect(within(await findByRole('article', { name: 'pasklisti' })).getAllByText('Morfologijos šaltinis nenurodo.')).toHaveLength(1);
});

it('homoforms: opens with the types of the complete source and loads no lookup data', async () => {
  const { getByRole, getByText } = await open(Homoforms, 'homoformos');
  expect(getByText(/Sąraše yra 63135 homoformos ir 177226 gramatinės analizės\./)).toBeInTheDocument();
  expect(getByRole('listitem', { name: 'Vardažodžių: 29068' })).toBeInTheDocument();
  expect(fetch).toHaveBeenCalledTimes(1);
});

it('homoforms: a bounded prefix search says how many it shows', async () => {
  const user = userEvent.setup();
  const { container, getByRole, findByText } = await open(Homoforms, 'homoformos');
  await user.type(getByRole('textbox'), 'ka{Enter}');
  await findByText(/Rodomos 1–20 iš 100\. Rodomos tik pirmosios 100 homoformų, kurių pradžia „ka“\./);
  expect(announced(container)).toEqual(['Tikslios formos „ka“ nėra. Rodomos pirmosios 100 homoformų.']);
  await user.click(getByRole('button', { name: 'Kitas' }));
  expect(announced(container)).toContain('Rodomos 21–40 iš 100.');
});

it('morphemes: shows every entry literally, the notices and a readable split', async () => {
  const user = userEvent.setup();
  const { container, getByText, findByRole } = await open(Morphemes, 'morfemika', 'matyti');
  const result = await findByRole('article', { name: 'matyti' });
  const items = [...result.querySelectorAll('.entries > li')];
  expect(items.map((item) => facts(item)['Morfeminė analizė žodyne'])).toEqual(['mat-y-ti', 'mat-y-ti', 'mat-y-t-i']);
  expect([...items[2].querySelectorAll('.morphemes span')].map((part) => part.textContent)).toEqual(['mat', 'y', 't', 'i']);
  expect(facts(items[2])).toMatchObject({ 'Dažnumas žodyno tekstyne': '3', 'Vieta žodyne': 'III tomas, 470 p.' });
  // The rights notices are in plain sight, not in a closed disclosure.
  expect(getByText(/^Šaltinis: Rimkutė, Erika/).closest('details')).toBeNull();
  expect(getByText(/^Skelbiama autorių teisių turėtojų leidimu\. Duomenys pakeisti/).closest('details')).toBeNull();
  expect(announced(container)).toEqual(['matyti: mat-y-ti, mat-y-t-i. 3 įrašai žodyne.']);

  await user.click(within(result).getByRole('button', { name: 'Atsisiųsti CSV' }));
  const [lines, fields, rows, filename] = vi.mocked(saveCsv).mock.calls[0];
  expect(lines.join('\n')).toMatch(/Leidimas[^]*Priskyrimas[^]*MODIFIED FILE/);
  expect(fields).toHaveLength(rows[0].length);
  expect(rows).toHaveLength(3);
  expect(filename).toBe('morfemika-matyti.csv');
  await user.click(within(result).getByRole('button', { name: 'Atsisiųsti JSON' }));
  expect(vi.mocked(saveJson).mock.calls[0][0]).toMatchObject({
    recordCount: 3, records: [{ morphemicAnalysis: 'mat-y-ti', volume: 'III', sourcePage: '5' }, {}, {}],
    provenance: { modificationNotice: expect.stringContaining('MODIFIED FILE'), permission: { confirmedOn: '2026-08-13' }, downstreamRequirements: [expect.any(String)] }
  });
  const { violations } = await axe.run(container, { rules: { 'color-contrast': { enabled: false } } });
  expect(violations).toEqual([]);
});

it('morphemes: a doubled hyphen in the source is shown only literally', async () => {
  const { findByRole } = await open(Morphemes, 'morfemika', 'eilinę');
  const result = await findByRole('article', { name: 'eilinę' });
  expect(within(result).getByText('eil--in-ę')).toBeInTheDocument();
  expect(result.querySelector('.morphemes')).toBeNull();
});

it('morphemes: offers no empty list of abbreviations', async () => {
  // The only abbreviation of "ego; dktv." has no certain meaning.
  const { findByRole } = await open(Morphemes, 'morfemika', 'ego');
  const result = await findByRole('article', { name: 'ego' });
  expect(within(result).getByText('ego; dktv.')).toBeInTheDocument();
  expect(within(result).queryByText('Santrumpos')).not.toBeInTheDocument();
});

it('names: labels both strings neutrally, warns about noise and links each string', async () => {
  const { container, findByRole, getByText } = await open(Names, 'vardai', 'Viljamas Šekspyras');
  const table = await findByRole('table');
  expect(within(table).getAllByRole('columnheader').map((cell) => cell.textContent)).toEqual(['Prieš skliaustus', 'Skliaustuose', 'Atitiktys šaltinyje']);
  expect(within(table).getAllByRole('row').slice(1).map((row) => [...row.cells].map((cell) => cell.textContent))).toEqual([
    ['Viljamas Šekspyras', 'William Shakespeare', '14'], ["Williamas Shakespeare'as", 'Viljamas Šekspyras', '1'], ['William Shakespeare', 'Viljamas Šekspyras', '6']
  ]);
  expect(within(table).getAllByRole('link')[1]).toHaveAttribute('href', '/vardai?q=William%20Shakespeare');
  expect(getByText('Čia yra klaidų.').closest('.notice')).toBeInTheDocument();
  expect(announced(container)).toEqual(['Viljamas Šekspyras: 3 poros.']);
  const { violations } = await axe.run(container, { rules: { 'color-contrast': { enabled: false } } });
  expect(violations).toEqual([]);
});

it.each([
  ['homoformos', Homoforms, 'Homoforma „qqq“ nerasta.'],
  ['morfemika', Morphemes, 'Forma „qqq“ žodyne nerasta.'],
  ['vardai', Names, 'Užrašas „qqq“ nerastas.']
])('%s explains an empty result once', async (path, component, title) => {
  const { container, findByText } = await open(component, path, 'qqq');
  await findByText(title);
  expect(announced(container)).toHaveLength(1);
});

it.each([
  ['homoformos', Homoforms, 'Nepavyko įkelti homoformų sąrašo.'],
  ['morfemika', Morphemes, 'Nepavyko įkelti morfemikos žodyno.'],
  ['vardai', Names, 'Nepavyko įkelti vardų porų.']
])('%s repeats a failed load on request', async (path, component, message) => {
  const user = userEvent.setup();
  vi.mocked(fetch).mockRejectedValueOnce(new Error('Failed to fetch'));
  window.history.replaceState(null, '', `/${path}`);
  const { findByRole, getByRole, queryByRole } = render(component);
  expect(await findByRole('alert')).toHaveTextContent(message);
  await user.click(getByRole('button', { name: 'Bandyti dar kartą' }));
  expect(await findByRole('textbox')).toBeInTheDocument();
  expect(queryByRole('alert')).not.toBeInTheDocument();
  // The used button is gone; the focus stays in the block instead of getting lost.
  expect(document.activeElement).toHaveClass('explorer');
});
