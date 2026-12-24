// Splits the published word lists into small files, so the word page can look
// one word up without loading a whole list. Everything here is derived from
// files that are already published; the raw sources are not needed.
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const repositoryRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const LOOKUP_ROOT = path.join(repositoryRoot, 'static', 'word-lookup');
export const MAX_CHUNK_BYTES = 65_536;
/** Rarer JCL forms are left out: with them the lookup would be as large as the whole 5 million form list. */
export const COVERAGE_MINIMUM_TOKENS = 100;

const LIST_IDS = ['utka-2018-lemmatized-totals', 'dadurkevicius-2020-jcl-lemmas', 'petkevicius-2025-ccll-lemmas'];
const COVERAGE_ID = 'dadurkevicius-dml6-vs-jcl-comparison';
const COVERAGE_VIEW = path.join('data-products', COVERAGE_ID, 'views', 'jcl-types-dml6-coverage');

const lookupKey = (word) => word.toLocaleLowerCase('lt-LT');
const compareKeys = (left, right) => (left < right ? -1 : left > right ? 1 : 0);

async function readStatic(filename) {
  return JSON.parse(await readFile(path.join(repositoryRoot, 'static', filename), 'utf8'));
}

/**
 * Sorts records by their lowercase word and cuts them into files. The index
 * names the first key of each file; one key is never split between two files.
 */
function chunkRecords(id, records, metadata) {
  const keyed = records.map((record) => ({ key: lookupKey(record[0]), json: JSON.stringify(record) }));
  // The sort is stable, so entries that share a key keep their order in the list.
  keyed.sort((left, right) => compareKeys(left.key, right.key));

  const groups = [];
  for (const { key, json } of keyed) {
    const last = groups[groups.length - 1];
    if (last?.key === key) last.records.push(json);
    else groups.push({ key, records: [json] });
  }

  const chunks = [];
  let bytes = 0;
  for (const group of groups) {
    const size = Buffer.byteLength(group.records.join(',')) + 1;
    if (chunks.length === 0 || bytes + size + 2 > MAX_CHUNK_BYTES) {
      chunks.push({ first: group.key, records: [] });
      bytes = 0;
    }
    chunks[chunks.length - 1].records.push(...group.records);
    bytes += size;
  }

  const files = new Map();
  const index = {
    schemaVersion: 1,
    id,
    ...metadata,
    chunks: chunks.map((chunk, position) => {
      const file = `${String(position + 1).padStart(4, '0')}.json`;
      files.set(`${id}/${file}`, `[${chunk.records.join(',')}]\n`);
      return { file, first: chunk.first };
    })
  };
  files.set(`${id}/index.json`, `${JSON.stringify(index)}\n`);
  return files;
}

/** Records are [word, part of speech or null, uses, first place, last place]; tied words share their places. */
function listLookup(dataset) {
  const words = [...dataset.words].sort((left, right) => right.frequency - left.frequency);
  const total = words.reduce((sum, word) => sum + word.frequency, 0);
  let cumulative = 0;
  let halfCoverageEntries = null;
  const records = [];
  for (let start = 0; start < words.length;) {
    let end = start;
    while (end < words.length && words[end].frequency === words[start].frequency) end += 1;
    for (const { word, type, frequency } of words.slice(start, end)) {
      records.push([word, type ?? null, frequency, start + 1, end]);
      cumulative += frequency;
      if (halfCoverageEntries === null && cumulative / total >= 0.5) halfCoverageEntries = records.length;
    }
    start = end;
  }
  return chunkRecords(dataset.id, records, {
    entryKind: dataset.entryKind,
    entryCount: words.length,
    halfCoverageEntries,
    partOfSpeechLabels: dataset.provenance.partOfSpeech?.labels ?? null,
    provenance: { licence: dataset.provenance.licence, citation: dataset.provenance.citation, sourceUrl: dataset.provenance.sourceUrl }
  });
}

/** Records are [word form, uses in JCL, DML6 coverage code]. The published view is ordered by uses, so only its start is read. */
async function coverageLookup() {
  const [manifest, view] = await Promise.all([
    readStatic(path.join('data-products', COVERAGE_ID, 'manifest.json')),
    readStatic(path.join(COVERAGE_VIEW, 'index.json'))
  ]);
  const records = [];
  for (const { file } of view.chunks) {
    const chunk = await readStatic(path.join(COVERAGE_VIEW, file));
    const frequent = chunk.records.filter(([, tokens]) => tokens >= COVERAGE_MINIMUM_TOKENS);
    records.push(...frequent);
    if (frequent.length < chunk.records.length) break;
  }
  const { licence, citation, sourceUrl } = manifest.provenance;
  return chunkRecords(COVERAGE_ID, records, {
    entryKind: 'wordform',
    entryCount: records.length,
    minimumTokenCount: COVERAGE_MINIMUM_TOKENS,
    categories: view.fields.find((field) => field.id === 'dml6CoverageCode').values,
    provenance: { licence, citation, sourceUrl }
  });
}

/** Every lookup file by its path below static/word-lookup, exactly as published. */
export async function buildWordLookup() {
  const files = new Map(await coverageLookup());
  for (const id of LIST_IDS) {
    for (const [file, content] of listLookup(await readStatic(path.join('datasets', `${id}.json`)))) files.set(file, content);
  }
  return files;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const files = await buildWordLookup();
  await rm(LOOKUP_ROOT, { recursive: true, force: true });
  for (const [file, content] of files) {
    await mkdir(path.dirname(path.join(LOOKUP_ROOT, file)), { recursive: true });
    await writeFile(path.join(LOOKUP_ROOT, file), content);
  }
  const bytes = [...files.values()].reduce((sum, content) => sum + Buffer.byteLength(content), 0);
  console.log(`Wrote ${files.size} word lookup files, ${(bytes / 1_000_000).toFixed(1)} MB.`);
}
