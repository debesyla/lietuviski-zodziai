import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { buildWordLookup, COVERAGE_MINIMUM_TOKENS, LOOKUP_ROOT, MAX_CHUNK_BYTES } from '../../scripts/prepare-word-lookup.mjs';
import { entriesToCoverage, rankWords } from '../../src/lib/analysis';
import { matchKey } from '../../src/lib/random-word';
import { clearWordLookupCache, lookupCoverageWord, lookupListWord } from '../../src/lib/word-lookup';

const staticRoot = path.dirname(LOOKUP_ROOT);
const readJson = async (file: string) => JSON.parse(await readFile(path.join(staticRoot, file), 'utf8'));
const lists = ['utka-2018-lemmatized-totals', 'dadurkevicius-2020-jcl-lemmas', 'petkevicius-2025-ccll-lemmas'];
const coverageId = 'dadurkevicius-dml6-vs-jcl-comparison';

async function readRecords(id: string) {
  const index = await readJson(`word-lookup/${id}/index.json`);
  const chunks = await Promise.all(index.chunks.map(({ file }: { file: string }) => readJson(`word-lookup/${id}/${file}`)));
  return { index, chunks: chunks as [string, ...unknown[]][][] };
}

describe('published word lookup files', () => {
  it('match a fresh build byte for byte, and nothing else is published', async () => {
    const files = await buildWordLookup();
    const published = (await readdir(LOOKUP_ROOT, { recursive: true })).filter((file) => file.endsWith('.json'));
    expect(published.sort()).toEqual([...files.keys()].sort());
    for (const [file, content] of files) {
      expect(Buffer.byteLength(content), file).toBeLessThanOrEqual(MAX_CHUNK_BYTES);
      expect(await readFile(path.join(LOOKUP_ROOT, file), 'utf8') === content, file).toBe(true);
    }
  }, 60_000);

  it.each(lists)('%s holds every entry of the full list with the places the homepage gives', async (id) => {
    const [{ index, chunks }, dataset] = await Promise.all([readRecords(id), readJson(`datasets/${id}.json`)]);
    const ranked = rankWords(dataset.words as { word: string; type?: string; frequency: number }[]);
    const places = new Map<number, { first: number; last: number }>();
    for (const { frequency, rank } of ranked) {
      const tie = places.get(frequency);
      if (tie) tie.last = rank;
      else places.set(frequency, { first: rank, last: rank });
    }
    const expected = ranked.map(({ word, type, frequency }) => JSON.stringify([word, type ?? null, frequency, places.get(frequency)!.first, places.get(frequency)!.last]));
    const actual = chunks.flat().map((record) => JSON.stringify(record));
    expect(actual.sort().join('\n') === expected.sort().join('\n')).toBe(true);
    expect(index.entryCount).toBe(ranked.length);
    expect(index.halfCoverageEntries).toBe(entriesToCoverage(ranked, 0.5));
  }, 60_000);

  it.each([...lists, coverageId])('%s routes every word to the file that has it', async (id) => {
    const { index, chunks } = await readRecords(id);
    let misplaced = 0;
    chunks.forEach((records, position) => {
      const next = index.chunks[position + 1]?.first;
      for (const [word] of records) {
        const key = matchKey(word);
        if (key < index.chunks[position].first || (next !== undefined && key >= next)) misplaced += 1;
      }
    });
    expect(misplaced).toBe(0);
  }, 60_000);

  it('hold exactly the JCL forms of the profile bands from 100 uses up', async () => {
    const [{ index, chunks }, profile] = await Promise.all([
      readRecords(coverageId),
      readJson(`data-products/${coverageId}/analysis/dml6-jcl-coverage-by-frequency-band/manifest.json`)
    ]);
    const bands = profile.summary.bands.filter((band: { minimum: number }) => band.minimum >= COVERAGE_MINIMUM_TOKENS);
    const records = chunks.flat() as [string, number, number][];
    expect(records.length).toBe(bands.reduce((sum: number, band: { typeCount: number }) => sum + band.typeCount, 0));
    expect(index.minimumTokenCount).toBe(COVERAGE_MINIMUM_TOKENS);
    for (const code of [0, 1, 2, 3]) {
      const expected = bands.flatMap((band: { categories: { coverageCode: number; typeCount: number }[] }) => band.categories)
        .filter((category: { coverageCode: number }) => category.coverageCode === code)
        .reduce((sum: number, category: { typeCount: number }) => sum + category.typeCount, 0);
      expect(records.filter((record) => record[2] === code).length, `code ${code}`).toBe(expected);
    }
  }, 60_000);
});

describe('word lookups', () => {
  const requests: string[] = [];
  let fail = false;

  beforeAll(() => {
    vi.stubGlobal('fetch', async (url: string) => {
      requests.push(url);
      if (fail) return new Response('', { status: 500 });
      return new Response(await readFile(path.join(staticRoot, url)));
    });
    return () => vi.unstubAllGlobals();
  });
  beforeEach(() => {
    clearWordLookupCache();
    requests.length = 0;
    fail = false;
  });

  it('reads an index and one file, and gives every entry of the word, the most frequent first', async () => {
    const found = await lookupListWord('utka-2018-lemmatized-totals', 'lietuva');
    expect(found?.entries.map(({ word, type, frequency }) => [word, type, frequency])).toEqual([
      ['Lietuva', 'Tikrinis daiktavardis', 3394],
      ['lietuva', 'Daiktavardis', 9]
    ]);
    expect(found?.entryCount).toBe(41977);
    expect(requests).toHaveLength(2);
  });

  it('gives null for a word that is not in the list, also outside its alphabet', async () => {
    for (const word of ['kvailiojimasx', '!', 'žžžžž', '']) {
      expect(await lookupListWord('petkevicius-2025-ccll-lemmas', word)).toBeNull();
    }
  });

  it('gives the dictionary category of a frequent JCL form', async () => {
    expect(await lookupCoverageWord('vilnius')).toEqual({ word: 'vilnius', jclTokenCount: 615845, category: 'geographic name' });
    expect(await lookupCoverageWord('dronas')).toBeNull();
  });

  it('asks again after a failed load', async () => {
    fail = true;
    await expect(lookupCoverageWord('meilė')).rejects.toThrow('500');
    fail = false;
    expect((await lookupCoverageWord('meilė'))?.word).toBe('meilė');
  });
});
