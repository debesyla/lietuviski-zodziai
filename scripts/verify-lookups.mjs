import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { bucketFile, bucketFor, recordKeys } from '../src/lib/lookup-keys.js';
import { BUCKET_MAX_BYTES, buildLookup, defaultStaticRoot, lookupConfigs, readProduct } from './prepare-lookups.mjs';

/**
 * Checks the stored lookup against the published product: each record is in the
 * bucket of each of its keys exactly once, with every value intact, and nowhere else.
 */
export function verifyLookup(config, product, files) {
  const fail = (message) => { throw new Error(`${config.productId}: ${message}. Run npm run lookups:build.`); };
  const { records, view } = product;
  const index = JSON.parse(files.get('index.json') ?? fail('index.json is missing'));
  const expectedFiles = ['index.json', ...index.buckets.map((_key, number) => bucketFile(number))];
  if (expectedFiles.length !== files.size || expectedFiles.some((name) => !files.has(name))) fail('the files do not match the index');
  if (index.source.records !== records.length) fail('the record count differs');
  if (index.buckets.some((key, number) => number > 0 && index.buckets[number - 1] >= key)) fail('the bucket keys are not in ascending order');

  const fields = view.fields.map((field) => field.id);
  if (JSON.stringify(index.fields) !== JSON.stringify(fields)) fail('the fields differ');
  const keyPositions = config.keyFields.map((field) => fields.indexOf(field));
  const dictionaryPosition = fields.indexOf(index.dictionary?.field);

  // Every place a record has to be in, built from the product alone.
  const expected = index.buckets.map(() => new Set());
  let keys = 0;
  records.forEach((record, position) => {
    for (const key of recordKeys(config.keyRule, keyPositions.map((field) => record[field]))) {
      expected[bucketFor(index.buckets, key)].add(position + 1);
      keys += 1;
    }
  });

  expected.forEach((numbers, bucketNumber) => {
    const name = bucketFile(bucketNumber);
    const text = files.get(name);
    if (Buffer.byteLength(text) > BUCKET_MAX_BYTES) fail(`${name} is over ${BUCKET_MAX_BYTES} bytes`);
    const bucket = JSON.parse(text);
    if (bucket.productId !== config.productId || bucket.firstKey !== index.buckets[bucketNumber]) fail(`${name} does not belong to the index`);
    if (JSON.stringify(bucket.notice) !== JSON.stringify(product.manifest.notice)) fail(`${name} has a different rights notice`);
    if (bucket.records.length !== numbers.size) fail(`${name} holds ${bucket.records.length} records instead of ${numbers.size}`);
    const seen = new Set();
    for (const [number, ...values] of bucket.records) {
      if (seen.has(number)) fail(`${name} repeats record ${number}`);
      seen.add(number);
      if (!numbers.has(number)) fail(`${name} holds record ${number}, which has no key there`);
      const decoded = values.map((value, position) => position === dictionaryPosition ? index.dictionary.values[value] : value);
      if (JSON.stringify(decoded) !== JSON.stringify(records[number - 1])) fail(`${name} changes record ${number}`);
    }
  });

  // The totals and notices in the index, and that the build is reproducible.
  for (const [name, text] of buildLookup(config, product)) if (files.get(name) !== text) fail(`${name} is out of date`);
  return { records: records.length, keys, buckets: index.buckets.length };
}

export async function readLookup(directory) {
  const names = (await readdir(directory, { recursive: true, withFileTypes: true }))
    .filter((entry) => entry.isFile())
    .map((entry) => path.relative(directory, path.join(entry.parentPath ?? entry.path, entry.name)).split(path.sep).join('/'));
  return new Map(await Promise.all(names.map(async (name) => /** @type {[string, string]} */ ([name, await readFile(path.join(directory, name), 'utf8')]))));
}

export async function verifyLookups({ staticRoot = defaultStaticRoot, outputRoot = path.join(staticRoot, 'lookups') } = {}) {
  const folders = (await readdir(outputRoot)).sort();
  if (folders.join() !== lookupConfigs.map((config) => config.productId).sort().join()) throw new Error(`Unexpected files in ${outputRoot}: ${folders.join(', ')}`);
  const result = {};
  for (const config of lookupConfigs) {
    result[config.productId] = verifyLookup(config, await readProduct(staticRoot, config), await readLookup(path.join(outputRoot, config.productId)));
  }
  return result;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    console.log(JSON.stringify(await verifyLookups(), null, 2));
  } catch (error) {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  }
}
