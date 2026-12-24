import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { bucketFile, lookupKey, recordKeys } from '../src/lib/lookup-keys.js';

const repositoryRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const defaultStaticRoot = path.join(repositoryRoot, 'static');
export const BUCKET_MAX_BYTES = 65536;

/**
 * The published chunks of these products follow the source order, so finding one
 * word would take the whole collection. Each lookup files the same records by
 * search key instead. `dictionary` names a field with few distinct values, which
 * the index stores once; the records then hold its position.
 */
export const lookupConfigs = [
  { productId: 'rimkute-morphemic-dictionary', viewId: 'entries-by-source-order', keyRule: 'form', keyFields: ['wordform'] },
  { productId: 'raskinis-2025-foreign-name-transliterations', viewId: 'source-name-pairs', keyRule: 'name', keyFields: ['sourceLeftName', 'sourceParenthesizedName'] },
  { productId: 'zemriete-2025-lithuanian-homoforms', viewId: 'homoform-analyses', keyRule: 'form', keyFields: ['homoform'], dictionary: 'homoformType', overview: homoformTypes }
];

const readJson = async (file) => JSON.parse(await readFile(file, 'utf8'));

export async function readProduct(staticRoot, { productId, viewId }) {
  const productRoot = path.join(staticRoot, 'data-products', productId);
  const viewRoot = path.join(productRoot, 'views', viewId);
  const [manifest, view] = await Promise.all([readJson(path.join(productRoot, 'manifest.json')), readJson(path.join(viewRoot, 'index.json'))]);
  const chunks = await Promise.all(view.chunks.map((chunk) => readJson(path.join(viewRoot, chunk.file))));
  return { manifest, view, records: chunks.flatMap((chunk) => chunk.records) };
}

/**
 * Homoforms and analyses per source type. The source writes one type in several
 * ways (stray spaces, once with the name doubled), so the leading number, such as
 * "1.3.", identifies it and its most frequent spelling names it. A homoform whose
 * analyses carry different types counts under each of them.
 */
export function homoformTypes(records, fields) {
  const formField = fields.indexOf('homoform');
  const typeField = fields.indexOf('homoformType');
  const types = new Map();
  const typesOfForm = new Map();
  for (const record of records) {
    const label = record[typeField].trim();
    const code = label.match(/^\d+\.\d+\./)?.[0];
    if (!code) throw new Error(`Homoform type without a number: ${label}`);
    const type = types.get(code) ?? { forms: new Set(), analyses: 0, labels: new Map() };
    types.set(code, type);
    type.forms.add(record[formField]);
    type.analyses += 1;
    type.labels.set(label, (type.labels.get(label) ?? 0) + 1);
    typesOfForm.set(record[formField], (typesOfForm.get(record[formField]) ?? new Set()).add(code));
  }
  const order = (code) => code.split('.').slice(0, 2).map(Number);
  return {
    types: [...types]
      .sort(([left], [right]) => order(left)[0] - order(right)[0] || order(left)[1] - order(right)[1])
      .map(([code, { forms, analyses, labels }]) => ({
        code,
        label: [...labels].sort((left, right) => right[1] - left[1] || (left[0] < right[0] ? -1 : 1))[0][0],
        homoforms: forms.size,
        analyses
      })),
    homoformsWithSeveralTypes: [...typesOfForm.values()].filter((codes) => codes.size > 1).length
  };
}

/** Files every record under each of its keys. Returns the exact text of each file. */
export function buildLookup(config, { manifest, view, records }) {
  const fields = view.fields.map((field) => field.id);
  const keyPositions = config.keyFields.map((field) => fields.indexOf(field));
  const dictionaryPosition = fields.indexOf(config.dictionary);
  if (keyPositions.includes(-1) || (config.dictionary && dictionaryPosition < 0)) throw new Error(`${config.productId}: a configured field is missing`);
  const dictionary = [...new Set(dictionaryPosition < 0 ? [] : records.map((record) => record[dictionaryPosition]))].sort();
  const dictionaryIndex = new Map(dictionary.map((value, index) => [value, index]));

  // The first number is the record's place in the published source order, from 1.
  const stored = records.map((record, index) => JSON.stringify([
    index + 1,
    ...record.map((value, position) => position === dictionaryPosition ? dictionaryIndex.get(value) : value)
  ]));
  const recordsByKey = new Map();
  records.forEach((record, index) => {
    for (const key of recordKeys(config.keyRule, keyPositions.map((position) => record[position]))) {
      if (!recordsByKey.has(key)) recordsByKey.set(key, []);
      recordsByKey.get(key).push(index);
    }
  });

  // Rights notices travel with every file of a permission-based product.
  const head = { schemaVersion: 1, productId: config.productId, ...(manifest.notice && { notice: manifest.notice }) };
  const bucketText = (bucket) => {
    const text = JSON.stringify({ ...head, firstKey: bucket.firstKey, records: [] });
    return `${text.slice(0, -2)}${[...bucket.records].sort((a, b) => a - b).map((index) => stored[index]).join(',')}]}\n`;
  };
  const sizeOf = (index) => Buffer.byteLength(stored[index]) + 1;

  // All records of one key stay in one bucket, so an exact lookup reads one file.
  const buckets = [];
  let bucket = null;
  for (const key of [...recordsByKey.keys()].sort()) {
    const added = recordsByKey.get(key).filter((index) => !bucket?.records.has(index));
    const bytes = added.reduce((total, index) => total + sizeOf(index), 0);
    if (!bucket || bucket.bytes + bytes > BUCKET_MAX_BYTES) {
      const empty = { firstKey: key, records: new Set(), bytes: 0 };
      empty.bytes = Buffer.byteLength(bucketText(empty));
      bucket = empty;
      buckets.push(bucket);
      for (const index of recordsByKey.get(key)) { bucket.records.add(index); bucket.bytes += sizeOf(index); }
    } else {
      for (const index of added) bucket.records.add(index);
      bucket.bytes += bytes;
    }
    if (bucket.bytes > BUCKET_MAX_BYTES) throw new Error(`${config.productId}: the records of "${key}" exceed ${BUCKET_MAX_BYTES} bytes`);
  }

  const { files, permission, extraction, ...provenance } = manifest.provenance;
  const index = {
    ...head,
    title: manifest.title,
    description: 'The published records filed by search key for lookups on the site; every value is unchanged. The complete product is in data-products.',
    provenance: { ...provenance, ...(permission && { permission }) },
    source: { viewId: config.viewId, records: records.length },
    keyRule: config.keyRule,
    keyFields: config.keyFields,
    fields,
    ...(dictionary.length > 0 && { dictionary: { field: config.dictionary, values: dictionary } }),
    summary: {
      distinctStrings: new Set(records.flatMap((record) => keyPositions.map((position) => lookupKey(record[position])))).size,
      numericTotals: manifest.views.find((candidate) => candidate.id === config.viewId).summary.numericTotals
    },
    ...(config.overview && { overview: config.overview(records, fields) }),
    bucketMaxBytes: BUCKET_MAX_BYTES,
    buckets: buckets.map((candidate) => candidate.firstKey)
  };
  return new Map([
    ['index.json', `${JSON.stringify(index)}\n`],
    ...buckets.map((candidate, number) => [bucketFile(number), bucketText(candidate)])
  ]);
}

export async function writeLookups({ staticRoot = defaultStaticRoot, outputRoot = path.join(staticRoot, 'lookups') } = {}) {
  const result = {};
  for (const config of lookupConfigs) {
    const files = buildLookup(config, await readProduct(staticRoot, config));
    const directory = path.join(outputRoot, config.productId);
    await rm(directory, { recursive: true, force: true });
    await mkdir(path.join(directory, 'buckets'), { recursive: true });
    await Promise.all([...files].map(([name, text]) => writeFile(path.join(directory, name), text)));
    result[config.productId] = { files: files.size, bytes: [...files.values()].reduce((total, text) => total + Buffer.byteLength(text), 0) };
  }
  return result;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  console.log(JSON.stringify(await writeLookups(), null, 2));
}
