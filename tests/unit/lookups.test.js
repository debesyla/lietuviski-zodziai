import { describe, expect, it } from 'vitest';
import { buildLookup, homoformTypes } from '../../scripts/prepare-lookups.mjs';
import { verifyLookup, verifyLookups } from '../../scripts/verify-lookups.mjs';
import { bucketFor, lookupKey, nameKeys, recordKeys } from '../../src/lib/lookup-keys.js';

const config = { productId: 'names', viewId: 'pairs', keyRule: 'name', keyFields: ['first', 'second'], dictionary: 'kind' };
const product = {
  manifest: {
    title: 'Names', notice: { licence: 'Permission' }, provenance: { sourceUrl: 'https://example.test', licence: 'Permission', citation: 'Citation' },
    views: [{ id: 'pairs', summary: { numericTotals: { count: 6 } } }]
  },
  view: { fields: ['first', 'second', 'count', 'kind'].map((id) => ({ id })) },
  // The second and third records are the same, and the last one has the same string twice.
  records: [['Anna Berg', 'Ana Berg', 1, ' b'], ['Carl Dahl', 'Karlas Dalis', 2, 'a'], ['Carl Dahl', 'Karlas Dalis', 2, 'a'], ['Eva Eva', 'Eva Eva', 1, null]]
};

/** The files of the example with the first bucket changed by `change`. */
function changed(change) {
  const files = buildLookup(config, product);
  const bucket = JSON.parse(files.get('buckets/001.json'));
  change(bucket.records, files);
  return new Map(files).set('buckets/001.json', `${JSON.stringify(bucket)}\n`);
}

describe('lookup keys', () => {
  it('ignores case, spaces and composition, but not diacritics', () => {
    expect(lookupKey('  Žmo\u0301gus   IR ')).toBe('žmógus ir');
    expect(lookupKey('zmogus')).not.toBe(lookupKey('žmogus'));
    // The Lithuanian locale would turn "Í" into "i̇́", which nobody types.
    expect(lookupKey('Íñigo')).toBe('íñigo');
  });

  it('files a name from the start of each word', () => {
    expect(nameKeys('Jean-Paul O’Neil Smith')).toEqual(['jean-paul o’neil smith', 'paul o’neil smith', 'o’neil smith', 'smith']);
    expect(recordKeys('name', ['Barack Obama', 'Barakas Obama'])).toEqual(['barack obama', 'obama', 'barakas obama']);
    expect(recordKeys('form', ['kas nors'])).toEqual(['kas nors']);
  });

  it('routes a key to the range it falls in', () => {
    const first = ['b', 'd', 'f'];
    expect(['a', 'b', 'c', 'd', 'e', 'z'].map((key) => bucketFor(first, key))).toEqual([0, 0, 0, 1, 1, 2]);
  });
});

describe('published lookups', () => {
  it('hold every published record once under each of its keys, unchanged', async () => {
    expect(await verifyLookups()).toEqual({
      'rimkute-morphemic-dictionary': { records: 72325, keys: 72325, buckets: expect.any(Number) },
      'raskinis-2025-foreign-name-transliterations': { records: 68167, keys: 266469, buckets: expect.any(Number) },
      'zemriete-2025-lithuanian-homoforms': { records: 177226, keys: 177226, buckets: expect.any(Number) }
    });
  }, 60_000);

  it('keep repeated records and are the same on every build', () => {
    const files = buildLookup(config, product);
    expect(verifyLookup(config, product, files)).toEqual({ records: 4, keys: 13, buckets: 1 });
    expect(JSON.parse(files.get('buckets/001.json')).records.map(([number]) => number)).toEqual([1, 2, 3, 4]);
    expect([...buildLookup(config, product)]).toEqual([...files]);
  });

  it.each([
    ['a missing record', (records) => records.pop(), /holds 3 records instead of 4/],
    ['a repeated record', (records) => { records[3] = records[0]; }, /repeats record 1/],
    ['a changed value', (records) => { records[1][3] = 20; }, /changes record 2/],
    ['an unknown file', (_records, files) => files.set('buckets/009.json', '{}'), /files do not match the index/]
  ])('are rejected with %s', (_name, change, message) => {
    const files = buildLookup(config, product);
    const broken = changed(change);
    if (message.source.includes('files')) change([], broken);
    expect(files.size).toBe(2);
    expect(() => verifyLookup(config, product, broken)).toThrow(message);
  });

  it('group homoform types by their number, whatever the spelling', () => {
    const records = [['a', '1.2. X'], ['a', ' 1.2. X'], ['b', '1.2. X X'], ['b', '1.10. Y'], ['c', '1.10. Y ']];
    expect(homoformTypes(records, ['homoform', 'homoformType'])).toEqual({
      types: [{ code: '1.2.', label: '1.2. X', homoforms: 2, analyses: 3 }, { code: '1.10.', label: '1.10. Y', homoforms: 2, analyses: 2 }],
      homoformsWithSeveralTypes: 1
    });
    expect(() => homoformTypes([['a', 'X']], ['homoform', 'homoformType'])).toThrow('without a number');
  });
});
