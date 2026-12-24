import { createHash } from 'node:crypto';
import { cp, mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { buildTopWordList, serializeTopWordList, topWordLists, verifyTopWords } from '../../scripts/top-words.mjs';

const list = { id: 'test', productId: 'test-product', viewId: 'by-frequency' };
let root;

/** A small product in the published layout, with two chunks. */
async function writeProduct(chunks, { ordering = { field: 'count', direction: 'descending' }, recordCount } = {}) {
  const productRoot = path.join(root, list.productId);
  const viewRoot = path.join(productRoot, 'views/by-frequency');
  await mkdir(path.join(viewRoot, 'chunks'), { recursive: true });
  const descriptors = await Promise.all(chunks.map(async (records, chunk) => {
    const file = `chunks/${chunk}.json`;
    const content = JSON.stringify({ chunk, records });
    await writeFile(path.join(viewRoot, file), content);
    return { file, sha256: createHash('sha256').update(content).digest('hex') };
  }));
  const rows = chunks.flat();
  await writeFile(path.join(viewRoot, 'index.json'), JSON.stringify({
    productId: list.productId,
    viewId: list.viewId,
    recordEncoding: 'array',
    fields: [{ id: 'word', type: 'string' }, { id: 'count', type: 'raw-token-count' }],
    ordering,
    summary: { recordCount: recordCount ?? rows.length, numericTotals: { count: rows.reduce((sum, row) => sum + row[1], 0) } },
    chunks: descriptors
  }));
  await writeFile(path.join(productRoot, 'manifest.json'), JSON.stringify({
    publication: { status: 'published' },
    provenance: { sourceUrl: 'https://example.test/', licence: 'CC BY 4.0', citation: 'Citata.', files: [] },
    views: [{ id: list.viewId, index: 'views/by-frequency/index.json' }]
  }));
}

beforeEach(async () => { root = await mkdtemp(path.join(os.tmpdir(), 'top-words-')); });
afterEach(() => rm(root, { recursive: true, force: true }));

describe('top-word list files', () => {
  it('keeps the rows as published and counts the totals over every row', async () => {
    await writeProduct([[['ir', 9], ['1', 7]], [['m.', 5], ['&', 2], ['žodis', 1]]]);
    await expect(buildTopWordList(list, root, 2)).resolves.toMatchObject({
      total: { entries: 5, uses: 24, entriesWithoutLetters: 2, punctuationEntries: 1 },
      fields: ['word', 'count'],
      records: [['ir', 9], ['1', 7]]
    });
  });

  it('rejects a view that is not in frequency order, whatever it declares', async () => {
    await writeProduct([[['a', 2], ['b', 9]]]);
    await expect(buildTopWordList(list, root, 1)).rejects.toThrow(/not ordered by falling count at row 1/);
    await writeProduct([[['a', 9], ['b', 2]]], { ordering: { field: 'word', direction: 'ascending' } });
    await expect(buildTopWordList(list, root, 1)).rejects.toThrow(/not ordered by falling count/);
  });

  it('rejects a cut between equal counts and rows that miss the published totals', async () => {
    await writeProduct([[['a', 3], ['b', 2], ['c', 2]]]);
    await expect(buildTopWordList(list, root, 2)).rejects.toThrow(/equal counts/);
    await writeProduct([[['a', 3], ['b', 2]]], { recordCount: 9 });
    await expect(buildTopWordList(list, root, 1)).rejects.toThrow(/do not add up/);
  });

  it('writes each file as valid JSON', () => {
    const value = { id: 'x', total: { entries: 1 }, records: [['„ir“', 2], ['į', 1]] };
    expect(JSON.parse(serializeTopWordList(value))).toEqual(value);
  });

  it('checks every committed file against the complete products', async () => {
    await expect(verifyTopWords()).resolves.toBe(topWordLists.length);

    await cp('static/top-words', path.join(root, 'top-words'), { recursive: true });
    const filename = path.join(root, 'top-words/seimas.json');
    await writeFile(filename, (await readFile(filename, 'utf8')).replace('816307', '816308'));
    await expect(verifyTopWords({ staticRoot: root, productsRoot: 'static/data-products' })).rejects.toThrow(/seimas\.json does not match/);
  }, 60_000);
});
