/** Bounded lookups in the homepage lists and in the DML6 coverage of JCL forms (static/word-lookup). */

import { base } from '$app/paths';
import { matchKey } from './random-word';
import type { Places } from './word-place';

const lookupRoot = `${base}/word-lookup/`;
const COVERAGE_ID = 'dadurkevicius-dml6-vs-jcl-comparison';

interface LookupIndex {
  schemaVersion: 1;
  id: string;
  entryCount: number;
  /** Files ordered by the first lowercase word each one holds. */
  chunks: { file: string; first: string }[];
}

interface ListIndex extends LookupIndex {
  halfCoverageEntries: number;
  partOfSpeechLabels: Record<string, string> | null;
}

interface CoverageIndex extends LookupIndex {
  minimumTokenCount: number;
  categories: Record<string, string>;
}

export interface ListEntry {
  word: string;
  /** The part of speech in Lithuanian; missing in a list without them. */
  type: string | null;
  frequency: number;
  places: Places;
}

export interface ListLookupResult {
  /** Entries that are the whole word, ignoring case, the most frequent one first. */
  entries: ListEntry[];
  entryCount: number;
  halfCoverageEntries: number;
}

export interface CoverageLookupResult {
  word: string;
  jclTokenCount: number;
  category: string;
}

const files = new Map<string, Promise<unknown>>();

/** Each file is loaded once; a failed load is forgotten, so a retry asks again. */
function loadFile(file: string): Promise<unknown> {
  let loading = files.get(file);
  if (!loading) {
    loading = fetch(`${lookupRoot}${file}`).then((response) => {
      if (!response.ok) throw new Error(`Nepavyko įkelti ${file}: ${response.status} ${response.statusText}`);
      return response.json();
    });
    files.set(file, loading);
    loading.catch(() => files.delete(file));
  }
  return loading;
}

function isCount(value: unknown): value is number {
  return Number.isSafeInteger(value) && (value as number) > 0;
}

function fail(id: string): never {
  throw new Error(`Netinkami žodžio paieškos duomenys: ${id}`);
}

async function loadIndex<T extends LookupIndex>(id: string): Promise<T> {
  const index = await loadFile(`${id}/index.json`) as T;
  if (index?.schemaVersion !== 1 || index.id !== id || !isCount(index.entryCount) || !Array.isArray(index.chunks)
    || index.chunks.some(({ file, first }) => !/^\d{4}\.json$/.test(file) || typeof first !== 'string')) fail(id);
  return index;
}

/** Every record of one word, from the only file that can hold it. */
async function findRecords(index: LookupIndex, word: string): Promise<unknown[][]> {
  const key = matchKey(word);
  const before = index.chunks.filter(({ first }) => first <= key);
  const chunk = before[before.length - 1];
  if (!key || !chunk) return [];
  const records = await loadFile(`${index.id}/${chunk.file}`);
  if (!Array.isArray(records) || records.some((record) => !Array.isArray(record) || typeof record[0] !== 'string')) fail(index.id);
  return records.filter((record) => matchKey(record[0]) === key);
}

/** A word's place and uses in one homepage list, or null when the list does not have it. */
export async function lookupListWord(id: string, word: string): Promise<ListLookupResult | null> {
  const index = await loadIndex<ListIndex>(id);
  const records = await findRecords(index, word);
  if (records.length === 0) return null;
  const entries = records.map(([entry, type, frequency, first, last]) => {
    if (!isCount(frequency) || !isCount(first) || !isCount(last)) fail(id);
    return {
      word: entry as string,
      type: typeof type === 'string' ? index.partOfSpeechLabels?.[type] ?? type : null,
      frequency,
      places: { first, last }
    };
  });
  return { entries, entryCount: index.entryCount, halfCoverageEntries: index.halfCoverageEntries };
}

/** The DML6 category of one JCL form. Only forms used at least 100 times in JCL are listed. */
export async function lookupCoverageWord(word: string): Promise<CoverageLookupResult | null> {
  const index = await loadIndex<CoverageIndex>(COVERAGE_ID);
  const [record] = await findRecords(index, word);
  if (!record) return null;
  const [form, tokens, code] = record;
  const category = index.categories[String(code)];
  if (!isCount(tokens) || !category) fail(COVERAGE_ID);
  return { word: form as string, jclTokenCount: tokens, category };
}

export function clearWordLookupCache() {
  files.clear();
}
