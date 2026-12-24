import { createHash } from 'node:crypto';
import { mkdir, readFile, readdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const repositoryRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const defaultStaticRoot = path.join(repositoryRoot, 'static');

export const TOP_WORDS_DIRECTORY = 'top-words';
const LIMIT = 50;

/** One published view per list. The lists are never merged, summed or ranked against each other. */
export const topWordLists = [
  { id: 'seimas', productId: 'kapociute-dzikiene-2017-parliament-frequency-aggregates', viewId: 'lemmas-by-frequency' },
  { id: 'delfi', productId: 'bielinskiene-2019-delfi-1grams', viewId: 'all-by-frequency' },
  { id: 'matas', productId: 'rimkute-2024-matas-v3-frequencies', viewId: 'lemmas-by-pos-frequency' },
  { id: 'ccll', productId: 'utka-ccll-wordforms', viewId: 'all-by-frequency' }
];

function fail(message) {
  throw new Error(`Top-word lists: ${message}`);
}

async function readJson(filename) {
  const bytes = await readFile(filename);
  return { value: JSON.parse(bytes.toString('utf8')), sha256: createHash('sha256').update(bytes).digest('hex') };
}

/**
 * The first rows of one published view, with totals counted over all of its
 * rows. The view must really be ordered by falling count: an alphabetical or
 * source-ordered view would give a wrong list without any other sign.
 */
export async function buildTopWordList({ id, productId, viewId }, productsRoot, limit = LIMIT) {
  const productRoot = path.join(productsRoot, productId);
  const { value: manifest } = await readJson(path.join(productRoot, 'manifest.json'));
  const view = manifest.views.find((candidate) => candidate.id === viewId);
  if (manifest.publication.status !== 'published' || !view) fail(`${productId}/${viewId} is not a published view`);
  const { value: index, sha256: indexSha256 } = await readJson(path.join(productRoot, view.index));

  const fields = index.fields.map((field) => field.id);
  const countIndex = fields.indexOf('count');
  if (index.productId !== productId || index.viewId !== viewId || index.recordEncoding !== 'array'
    || countIndex !== fields.length - 1 || index.fields[countIndex].type !== 'raw-token-count') {
    fail(`${productId}/${viewId} is not a list of raw counts`);
  }
  if (index.ordering?.field !== 'count' || index.ordering.direction !== 'descending') {
    fail(`${productId}/${viewId} is not ordered by falling count`);
  }

  const records = [];
  const total = { entries: 0, uses: 0, entriesWithoutLetters: 0, punctuationEntries: 0 };
  let previousCount = Infinity;
  for (const [chunkIndex, descriptor] of index.chunks.entries()) {
    const { value: chunk, sha256 } = await readJson(path.join(productRoot, path.dirname(view.index), descriptor.file));
    if (sha256 !== descriptor.sha256 || chunk.chunk !== chunkIndex) fail(`${productId}/${viewId} chunk ${chunkIndex} does not match its index`);
    for (const record of chunk.records) {
      const entry = record[0];
      const count = record[countIndex];
      if (typeof entry !== 'string' || !entry.trim() || !Number.isSafeInteger(count) || count < 1) fail(`${productId}/${viewId} has an invalid row`);
      if (count > previousCount) fail(`${productId}/${viewId} is not ordered by falling count at row ${total.entries}`);
      previousCount = count;
      // One row past the limit shows whether the cut would split equal counts.
      if (records.length <= limit) records.push(record);
      total.entries += 1;
      total.uses += count;
      if (!/\p{L}/u.test(entry)) total.entriesWithoutLetters += 1;
      if (!/[\p{L}\p{N}]/u.test(entry)) total.punctuationEntries += 1;
    }
  }
  if (total.entries !== index.summary.recordCount || total.uses !== index.summary.numericTotals.count) {
    fail(`${productId}/${viewId} rows do not add up to its published totals`);
  }
  if (records.length > limit && records[limit][countIndex] === records[limit - 1][countIndex]) {
    fail(`${productId}/${viewId} has equal counts on both sides of row ${limit}`);
  }

  const { sourceUrl, licence, citation } = manifest.provenance;
  return {
    schemaVersion: 1,
    id,
    productId,
    viewId,
    indexSha256,
    provenance: { sourceUrl, licence, citation },
    total,
    fields,
    records: records.slice(0, limit)
  };
}

/** One row per line, so a changed list is readable in a diff. */
export function serializeTopWordList({ records, ...list }) {
  const head = JSON.stringify(list, null, 2).replace(/\n}$/, '');
  return `${head},\n  "records": [\n${records.map((record) => `    ${JSON.stringify(record)}`).join(',\n')}\n  ]\n}\n`;
}

async function buildAll({ staticRoot = defaultStaticRoot, productsRoot = path.join(staticRoot, 'data-products') } = {}) {
  return Promise.all(topWordLists.map(async (list) => [`${list.id}.json`, serializeTopWordList(await buildTopWordList(list, productsRoot))]));
}

export async function writeTopWords({ staticRoot = defaultStaticRoot } = {}) {
  const directory = path.join(staticRoot, TOP_WORDS_DIRECTORY);
  const files = await buildAll({ staticRoot });
  await mkdir(directory, { recursive: true });
  await Promise.all(files.map(([name, content]) => writeFile(path.join(directory, name), content)));
  return files.map(([name]) => name);
}

/** Rebuilds every list from the complete published rows and compares it with the committed file. */
export async function verifyTopWords({ staticRoot = defaultStaticRoot, productsRoot } = {}) {
  const directory = path.join(staticRoot, TOP_WORDS_DIRECTORY);
  const files = await buildAll({ staticRoot, productsRoot });
  const expected = files.map(([name]) => name).sort();
  const actual = (await readdir(directory)).sort();
  if (actual.join() !== expected.join()) fail(`expected only ${expected.join(', ')} in ${TOP_WORDS_DIRECTORY}, found ${actual.join(', ')}`);
  for (const [name, content] of files) {
    if (await readFile(path.join(directory, name), 'utf8') !== content) {
      fail(`${name} does not match its full product; run npm run top-words:build`);
    }
  }
  return files.length;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    console.log(`Wrote ${(await writeTopWords()).join(', ')}`);
  } catch (error) {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  }
}
