import { readFile } from 'node:fs/promises';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { topWordLists } from '../../scripts/top-words.mjs';
import { loadTopWordList, parseTopWordList, partOfSpeechNames, topListSource, topListSources, topWordPlace, topWordsReadout } from '../../src/lib/top-words';

const committed = async (id: string) => JSON.parse(await readFile(`static/top-words/${id}.json`, 'utf8'));
const listOf = async (id: string) => parseTopWordList(await committed(id), topListSource(id));

afterEach(() => vi.unstubAllGlobals());

describe('top-word lists', () => {
  it('describes exactly the generated files', () => {
    expect(topListSources.map(({ id, productId }) => ({ id, productId }))).toEqual(topWordLists.map(({ id, productId }) => ({ id, productId })));
    expect(topListSource('nera').id).toBe('seimas');
  });

  it('gives shares of the complete list, never of the shown rows', async () => {
    const list = await listOf('seimas');
    expect(list.words).toHaveLength(50);
    expect(list.total.uses).toBe(23332097);
    expect(topWordsReadout(list, topListSource('seimas'))).toEqual({
      figure: '37,4\u00a0%',
      text: 'Seimo kalbų tekstyne 50 dažniausių lemų tenka 37,4\u00a0% visų pavartojimų.'
    });
  });

  it('keeps the numbers and abbreviations of Delfi.lt, and its notes match the data', async () => {
    const list = await listOf('delfi');
    const entries = list.words.map((word) => word.entry);
    expect(entries).toEqual(expect.arrayContaining(['1', 'm.']));
    expect(topListSource('delfi').notes(list).join(' ')).toContain('33417 iš 1030562 įrašų');
  });

  it('names every part of speech of the MATAS list, where one lemma can take two rows', async () => {
    const { words } = await listOf('matas');
    for (const { partOfSpeech } of words) expect(partOfSpeechNames).toHaveProperty(partOfSpeech!);
    expect(words.filter((word) => word.entry === 'ir').map((word) => word.partOfSpeech)).toEqual(['CCONJ', 'PART']);
  });

  it('shares the best place between equal counts', () => {
    const words = [5, 3, 3, 1].map((count) => ({ entry: String(count), partOfSpeech: null, count }));
    expect(words.map((word) => topWordPlace(words, word))).toEqual([1, 2, 2, 4]);
  });

  it('rejects a damaged file, and asks again after a failed load', async () => {
    const value = await committed('ccll');
    expect(() => parseTopWordList(value, topListSource('delfi'))).toThrow('Netinkamas');
    expect(() => parseTopWordList({ ...value, records: [['ir']] }, topListSource('ccll'))).toThrow('Netinkamas');

    const fetch = vi.fn().mockResolvedValueOnce(new Response('', { status: 503 })).mockResolvedValue(new Response(JSON.stringify(value)));
    vi.stubGlobal('fetch', fetch);
    await expect(loadTopWordList(topListSource('ccll'))).rejects.toThrow('503');
    await expect(loadTopWordList(topListSource('ccll'))).resolves.toMatchObject({ id: 'ccll' });
    await loadTopWordList(topListSource('ccll'));
    expect(fetch).toHaveBeenCalledTimes(2);
  });
});
