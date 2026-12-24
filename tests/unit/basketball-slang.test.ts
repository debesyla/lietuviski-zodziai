import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, expect, it, vi } from 'vitest';
import { cleanSourceText, loadBasketballSlang, searchSlang, slangCsvFields, slangCsvRows, type SlangEntry } from '../../src/lib/basketball-slang';

const staticRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../static');

/** Serves the published product, with `patch` applied to the parsed file whose path ends so. */
function serveProduct(patch: Record<string, (value: any) => void> = {}) {
  const fetcher = vi.fn(async (url: string) => {
    const value = JSON.parse(await readFile(path.join(staticRoot, url), 'utf8'));
    for (const [ending, change] of Object.entries(patch)) if (url.endsWith(ending)) change(value);
    return new Response(JSON.stringify(value));
  });
  vi.stubGlobal('fetch', fetcher);
  return fetcher;
}

function entry(name: string, details: Partial<SlangEntry> = {}): SlangEntry {
  return {
    id: 0, entry: name, variants: [], senses: [{ label: null, definitions: ['Reikšmė.'], examples: [] }],
    userGroups: [], source: { name: null, date: null, url: null }, entryCompilers: [], ...details
  };
}

const names = (entries: SlangEntry[]) => entries.map((item) => item.entry);

afterEach(() => vi.unstubAllGlobals());

it('loads all 223 published entries once, alphabetically, with their nested source fields', async () => {
  const fetcher = serveProduct();
  const { entries, recordPageEntryCount, provenance } = await loadBasketballSlang();

  expect(entries).toHaveLength(223);
  expect(recordPageEntryCount).toBe(233);
  expect(provenance.licence).toBe('CC BY 4.0');
  expect(fetcher.mock.calls.filter(([url]) => url.includes('/chunks/'))).toHaveLength(1);
  expect(names(entries)).toEqual([...names(entries)].sort(new Intl.Collator('lt').compare));
  expect(names(entries).indexOf('čardža')).toBeGreaterThan(names(entries).indexOf('Cisko'));

  const find = (name: string) => entries.find((item) => item.entry === name)!;
  expect(find('sukrapštyti').senses.map((sense) => sense.label)).toEqual(['1', '2']);
  expect(find('reboundas').variants).toEqual(['rebaundas']);
  expect(find('grajus')).toMatchObject({ userGroups: ['treneriai'], entryCompilers: ['EK'], source: { date: '2022-10-23' } });
  expect(find('Denveris').source).toEqual({ name: null, date: null, url: null });
  // The source has an empty example here; it is dropped, not shown as text.
  expect(find('sutraukta gynyba').senses[0].examples).toEqual([]);
  // The same definition is given twice in the source.
  expect(find('bekapas').senses[0].definitions).toEqual(['Atsarginis žaidėjas']);

  expect(find('pikenrolas').source.name).toBe('Interviu su Šarūnu Jasikevičiumi');
  expect(JSON.stringify(entries)).not.toContain('\\\\n');
});

it('finds every published entry by its own name', async () => {
  serveProduct();
  const { entries } = await loadBasketballSlang();
  for (const item of entries) expect(searchSlang(entries, item.entry).exact).toContain(item);
});

it('accepts only http(s) source links', async () => {
  const urls = ['javascript:alert(1)', 'data:text/html,x', 'www.example.test', 'https://example.test/a', 'http://example.test/b'];
  serveProduct({ '/chunks/000001.json': (chunk) => urls.forEach((url, index) => { chunk.records[index][1].source.url = url; }) });
  const { entries } = await loadBasketballSlang();
  const byId = (id: number) => entries.find((item) => item.id === id)!.source.url;
  expect(urls.map((_, id) => byId(id))).toEqual([null, null, null, 'https://example.test/a', 'http://example.test/b']);
});

it('rejects a partial or malformed collection', async () => {
  serveProduct({ '/chunks/000001.json': (chunk) => chunk.records.pop() });
  await expect(loadBasketballSlang()).rejects.toThrow('Įkelti ne visi krepšinio žargono įrašai.');
  serveProduct({ '/index.json': (index) => { index.chunks[0].file = '../../manifest.json'; } });
  await expect(loadBasketballSlang()).rejects.toThrow('Netinkama krepšinio žargono duomenų rodyklė.');
  vi.stubGlobal('fetch', vi.fn(async () => new Response('', { status: 404 })));
  await expect(loadBasketballSlang()).rejects.toThrow('Nepavyko įkelti duomenų (404).');
});

it('cleans only a literal line-break mark', () => {
  expect(cleanSourceText('Interviu su\\\\n Šarūnu')).toBe('Interviu su Šarūnu');
  expect(cleanSourceText('rungtynių\\n startiniame')).toBe('rungtynių startiniame');
  expect(cleanSourceText('iš(si)dėstymas – „nori“')).toBe('iš(si)dėstymas – „nori“');
});

it('opens every entry with the searched name and lists the rest by where they match', () => {
  const entries = [
    entry('blokas', { id: 1 }), entry('Blokas', { id: 2 }), entry('gynyba', { id: 3, senses: [{ label: null, definitions: ['Kai statomas blokas.'], examples: [] }] }),
    entry('įsirašyti bloką', { id: 4 }), entry('siena', { id: 5, variants: ['didelis blokas'] }), entry('superblokas', { id: 6 })
  ];
  const found = searchSlang(entries, '  BLOKAS ');
  expect(found.exact.map((item) => item.id)).toEqual([1, 2]);
  expect(found.other.map((item) => item.id)).toEqual([6, 5, 3]);
  expect(names(searchSlang(entries, 'Įsirašyti  bloką').exact)).toEqual(['įsirašyti bloką']);
  expect(names(searchSlang(entries, 'didelis blokas').exact)).toEqual(['siena']);
  expect(searchSlang(entries, 'krepšys')).toEqual({ exact: [], other: [] });
  expect(searchSlang(entries, ' ')).toEqual({ exact: [], other: [] });
});

it('exports one CSV row per sense and leaves missing fields empty', () => {
  const rows = slangCsvRows([entry('sukrapštyti', {
    variants: ['krapštyti'], senses: [{ label: '1', definitions: ['Pelnyti.'], examples: ['A.', 'B.'] }, { label: '2', definitions: ['Atimti.'], examples: [] }]
  })]);
  expect(rows).toEqual([
    ['sukrapštyti', 'krapštyti', '1', 'Pelnyti.', 'A. | B.', null, null, null, null, null],
    ['sukrapštyti', 'krapštyti', '2', 'Atimti.', null, null, null, null, null, null]
  ]);
  expect(rows.every((row) => row.length === slangCsvFields.length)).toBe(true);
});
