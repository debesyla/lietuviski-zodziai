import { readFile } from 'node:fs/promises';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { searchForeignNames, FOREIGN_NAMES_ID } from '../../src/lib/foreign-names';
import { HOMOFORMS_ID, homoformCsvRows, morphologyInWords, searchHomoforms } from '../../src/lib/homoforms';
import { abbreviationsIn, MORPHEMIC_DICTIONARY_ID, morphemes, searchMorphemicDictionary } from '../../src/lib/morphemic-dictionary';
import { recordKeys } from '../../src/lib/lookup-keys';
import { specialistCollections } from '../../src/lib/research-tools';
import { clearLookupCache, groupByKey, loadLookupIndex, searchLookup, sourceLines } from '../../src/lib/source-lookup';

// The committed lookup files, read the way the browser gets them.
let requests: string[];
const fromDisk = async (url: string) => {
  requests.push(url);
  return new Response(await readFile(`static${url}`, 'utf8'));
};

beforeEach(() => {
  requests = [];
  clearLookupCache();
  vi.stubGlobal('fetch', vi.fn(fromDisk));
});
afterEach(() => vi.unstubAllGlobals());

const buckets = () => requests.filter((url) => url.includes('/buckets/'));

it('returns every analysis of a homoform in source order, with both frequencies', async () => {
  const index = await loadLookupIndex(HOMOFORMS_ID);
  expect(buckets()).toEqual([]);
  const { exact } = await searchHomoforms(index, ' MANO ');
  expect(exact.map(({ lemma, morphology, matasFrequency, componentFrequency }) => [lemma, morphology, matasFrequency, componentFrequency])).toEqual([
    ['aš', 'įv.savyb.vns.K.', 1890, 1632],
    ['manyti', 'vksm.asm.tiesiog.es.3.', 1890, 219],
    ['Manas', 'dkt.tikr.pvrd.vyr.vns.K.', 1890, 39],
    ['manas', 'įv.vyr.vns.K.', 1890, 0]
  ]);
  expect(buckets()).toHaveLength(1);
});

it('keeps the one missing morphology empty', async () => {
  const { exact } = await searchHomoforms(await loadLookupIndex(HOMOFORMS_ID), 'pasklisti');
  expect(exact.length).toBeGreaterThan(1);
  const missing = exact.filter((analysis) => analysis.morphology === null);
  expect(missing).toHaveLength(1);
  expect(homoformCsvRows(missing)[0][2]).toBeNull();
});

it('explains only the abbreviations it is sure of', () => {
  expect(morphologyInWords('dkt.mot.vns.V.')).toBe('daiktavardis, moteriškoji giminė, vienaskaita, vardininkas');
  expect(morphologyInWords('vksm.asm.tiesiog.būt-k.3.')).toBe('veiksmažodis, asmenuojamoji forma, tiesioginė nuosaka, būtasis kartinis laikas, 3 asmuo');
  expect(morphologyInWords('prv.aukšč.trump.vrnt.')).toBe('prieveiksmis, aukščiausiasis laipsnis, trump., vrnt.');
});

it('keeps repeated dictionary entries, in source order', async () => {
  const index = await loadLookupIndex(MORPHEMIC_DICTIONARY_ID);
  const { exact } = await searchMorphemicDictionary(index, 'matyti');
  expect(exact.map(({ frequency, analysis, volume, page }) => [frequency, analysis, volume, page])).toEqual([
    [85, 'mat-y-ti', 'III', '5'], [1, 'mat-y-ti', 'III', '53'], [3, 'mat-y-t-i', 'III', '470']
  ]);
  // Two entries equal in every field.
  expect((await searchMorphemicDictionary(index, 'įsilieti')).exact).toHaveLength(2);
  expect(abbreviationsIn(exact).map(([short]) => short)).toEqual(['vksm.', 'bendr.', 'dlv.', 'vyr. g.', 'dgs.', 'vard.', 'šauksm.', 'būt. l.', 'neveik. r.']);
});

it('splits every published analysis reversibly, or not at all', async () => {
  const root = `static/data-products/${MORPHEMIC_DICTIONARY_ID}/views/entries-by-source-order`;
  const { chunks } = JSON.parse(await readFile(`${root}/index.json`, 'utf8'));
  const literal: string[] = [];
  for (const { file } of chunks) for (const record of JSON.parse(await readFile(`${root}/${file}`, 'utf8')).records) literal.push(record[2]);
  expect(literal).toHaveLength(72325);
  const split = literal.map((analysis) => [analysis, morphemes(analysis)] as const);
  expect(split.filter(([analysis, parts]) => parts && parts.join('-') !== analysis)).toEqual([]);
  expect(split.filter(([, parts]) => parts === null).map(([analysis]) => analysis)).toEqual(['eil--in-ę', 'su-gul-dy--tų']);
});

it('finds a pair by either string and by the surname alone, without turning it round', async () => {
  const index = await loadLookupIndex(FOREIGN_NAMES_ID);
  const strings = ({ exact }: Awaited<ReturnType<typeof searchForeignNames>>) => exact.map((pair) => [pair.first, pair.parenthesized, pair.matchCount]);
  const shakespeare = strings(await searchForeignNames(index, 'shakespeare'));
  expect(shakespeare).toContainEqual(['Viljamas Šekspyras', 'William Shakespeare', 14]);
  expect(shakespeare).toContainEqual(['William Shakespeare', 'Viljamas Šekspyras', 6]);
  expect(strings(await searchForeignNames(index, 'Viljamas Šekspyras'))).toEqual([
    ['Viljamas Šekspyras', 'William Shakespeare', 14], ["Williamas Shakespeare'as", 'Viljamas Šekspyras', 1], ['William Shakespeare', 'Viljamas Šekspyras', 6]
  ]);
});

it('puts whole strings first and keeps each group in source order', async () => {
  const { exact } = await searchForeignNames(await loadLookupIndex(FOREIGN_NAMES_ID), 'Didžioji Britanija');
  expect(exact.length).toBeGreaterThan(300);
  const whole = exact.map((pair) => [pair.first, pair.parenthesized].some((name) => name.toLowerCase() === 'didžioji britanija'));
  expect(whole).toEqual([...whole].sort((a, b) => Number(b) - Number(a)));
  const numbers = exact.filter((_pair, position) => whole[position]).map((pair) => pair.number);
  expect(numbers).toEqual([...numbers].sort((a, b) => a - b));
});

it('stops a short prefix at the limit after a few files and says so', async () => {
  for (const id of [HOMOFORMS_ID, MORPHEMIC_DICTIONARY_ID, FOREIGN_NAMES_ID]) {
    requests = [];
    const index = await loadLookupIndex(id);
    const result = await searchLookup(index, 'a', index.keyRule === 'name' ? 'record' : 'key');
    expect(result.truncated).toBe(true);
    expect(index.keyRule === 'name' ? result.prefix.length : groupByKey(result.prefix).length).toBe(100);
    expect(buckets().length).toBeLessThanOrEqual(2);
  }
});

it('reads on into the next files when a prefix crosses them', async () => {
  const index = await loadLookupIndex(HOMOFORMS_ID);
  const boundary = index.buckets.find((key) => key.length > 6) as string;
  const prefix = boundary.slice(0, 4);
  const { exact, prefix: matches, truncated } = await searchLookup(index, prefix, 'key', 10_000);
  expect(truncated).toBe(false);
  const root = `static/data-products/${HOMOFORMS_ID}/views/homoform-analyses`;
  const { chunks } = JSON.parse(await readFile(`${root}/index.json`, 'utf8'));
  let expected = 0;
  for (const { file } of chunks) for (const [form] of JSON.parse(await readFile(`${root}/${file}`, 'utf8')).records) if (form.toLowerCase().startsWith(prefix)) expected += 1;
  expect(exact.length + matches.length).toBe(expected);
  expect(buckets().length).toBeGreaterThan(1);
});

it('stops at the first name pairs by key, also where a pair is filed in a later file too', async () => {
  const index = await loadLookupIndex(FOREIGN_NAMES_ID);
  const root = `static/data-products/${FOREIGN_NAMES_ID}/views/source-name-pairs`;
  const { chunks } = JSON.parse(await readFile(`${root}/index.json`, 'utf8'));
  const pairs: [string, string, number][] = [];
  for (const { file } of chunks) pairs.push(...JSON.parse(await readFile(`${root}/${file}`, 'utf8')).records);
  for (const term of ['br', 'di', 'cam']) {
    const expected = pairs.flatMap(([first, second], position) => {
      const key = recordKeys('name', [first, second]).filter((candidate) => candidate.startsWith(term)).sort()[0];
      return key && key !== term ? [{ key, number: position + 1 }] : [];
    }).sort((left, right) => left.key === right.key ? left.number - right.number : left.key < right.key ? -1 : 1);
    const { prefix, truncated } = await searchLookup(index, term, 'record');
    expect(prefix.map(({ key, number }) => ({ key, number })), term).toEqual(expected.slice(0, 100));
    expect(truncated).toBe(expected.length > 100);
  }
});

it('finds nothing for an unknown or empty query', async () => {
  const index = await loadLookupIndex(HOMOFORMS_ID);
  expect(await searchLookup(index, '  ', 'key')).toEqual({ exact: [], prefix: [], truncated: false });
  expect(buckets()).toEqual([]);
  for (const word of ['žžžžž', '\u0000', 'aaaaa']) expect(await searchLookup(index, word, 'key')).toEqual({ exact: [], prefix: [], truncated: false });
});

it('loads a failed or damaged file again on the next try', async () => {
  vi.mocked(fetch).mockResolvedValueOnce(new Response('', { status: 503 }));
  await expect(loadLookupIndex(HOMOFORMS_ID)).rejects.toThrow('503');
  const index = await loadLookupIndex(HOMOFORMS_ID);
  vi.mocked(fetch).mockResolvedValueOnce(new Response('{"records":[]}'));
  await expect(searchHomoforms(index, 'mano')).rejects.toThrow('Netinkamas paieškos failas');
  expect((await searchHomoforms(index, 'mano')).exact).toHaveLength(4);
});

it('names the permission, the authors and the changes in every download of the dictionary', async () => {
  const lines = sourceLines(await loadLookupIndex(MORPHEMIC_DICTIONARY_ID), 'darbo').join('\n');
  for (const text of ['Leidimas (2026-08-13)', 'Priskyrimas: Rimkutė, Erika; Kazlauskienė, Asta; Raškinis, Gailius', 'Pakeitimai: MODIFIED FILE', 'Naudojimo sąlyga: Retain the attribution notice', 'Užklausa: darbo']) {
    expect(lines).toContain(text);
  }
});

it('shows totals and examples on the homepage cards that match the data', async () => {
  const card = (id: string) => specialistCollections.find((page) => page.productId === id)!;
  const [homoforms, dictionary, names] = await Promise.all([HOMOFORMS_ID, MORPHEMIC_DICTIONARY_ID, FOREIGN_NAMES_ID].map(loadLookupIndex));
  expect(card(HOMOFORMS_ID).description).toContain(`${homoforms.summary.distinctStrings} formos`);
  expect(card(MORPHEMIC_DICTIONARY_ID).description).toContain(`${dictionary.source.records} žodyno įrašai`);
  expect(card(FOREIGN_NAMES_ID).description).toContain(`${names.source.records} užrašų poros`);

  expect(new Set((await searchHomoforms(homoforms, card(HOMOFORMS_ID).example!)).exact.map((analysis) => analysis.lemma)).size).toBe(4);
  expect((await searchMorphemicDictionary(dictionary, card(MORPHEMIC_DICTIONARY_ID).example!)).exact[0].analysis).toBe('į-si-par-ei-g-oj-im-as');
  expect((await searchForeignNames(names, card(FOREIGN_NAMES_ID).example!)).exact.length).toBeGreaterThan(5);
});
