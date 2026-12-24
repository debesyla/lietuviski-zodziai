/** Search in the routed lookup files under static/lookups, built by scripts/prepare-lookups.mjs. */

import { base } from '$app/paths';
import { bucketFile, bucketFor, lookupKey, recordKeys } from './lookup-keys';

/** How many matches a search shows besides the exact ones. */
export const PREFIX_LIMIT = 100;

type JsonObject = Record<string, unknown>;
type Cell = string | number | null;

export interface LookupProvenance {
  sourceUrl: string;
  licence: string;
  citation: string;
  attributionNotice?: string;
  modificationNotice?: string;
  downstreamRequirements?: string[];
  permission?: { confirmedOn: string; scope: string };
}

export interface LookupIndex {
  productId: string;
  /** The complete published product, for the link to all of the data. */
  manifestUrl: string;
  provenance: LookupProvenance;
  source: { records: number };
  keyRule: 'form' | 'name';
  keyFields: string[];
  fields: string[];
  dictionary?: { field: string; values: string[] };
  summary: { distinctStrings: number; numericTotals: Record<string, number> };
  overview?: unknown;
  /** The first key of each bucket, in ascending order. */
  buckets: string[];
}

/** One source record: `number` is its place in the published source order, from 1. */
export interface LookupRecord {
  number: number;
  values: Record<string, Cell>;
}

export interface LookupMatch extends LookupRecord {
  /** The search key that matched: the whole string, or a name from one of its words on. */
  key: string;
}

export interface LookupResult {
  /** Every record with a key equal to the query, in source order. */
  exact: LookupMatch[];
  /** Records with a key that only starts with the query, by key and then source order. */
  prefix: LookupMatch[];
  /** The source has more prefix matches than `prefix` holds. */
  truncated: boolean;
}

const cache = new Map<string, Promise<unknown>>();

function isObject(value: unknown): value is JsonObject {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isText(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0;
}

const isTexts = (value: unknown): value is string[] => Array.isArray(value) && value.length > 0 && value.every((item) => typeof item === 'string');

/** Keeps a parsed file for the visit. A failed or damaged one is dropped, so a retry loads it again. */
function load<T>(path: string, parse: (value: unknown) => T): Promise<T> {
  const url = `${base}/lookups/${path}`;
  const cached = cache.get(url) as Promise<T> | undefined;
  if (cached) return cached;
  const loading = fetch(url).then(async (response) => {
    if (!response.ok) throw new Error(`Nepavyko įkelti ${url} (${response.status}).`);
    return parse(await response.json());
  });
  cache.set(url, loading);
  loading.catch(() => cache.delete(url));
  return loading;
}

export function clearLookupCache() {
  cache.clear();
}

export function loadLookupIndex(productId: string): Promise<LookupIndex> {
  return load(`${productId}/index.json`, (value) => {
    if (!isObject(value) || value.productId !== productId || !isObject(value.provenance) || !isText(value.provenance.licence)
      || !isText(value.provenance.citation) || !isText(value.provenance.sourceUrl) || !/^https?:/.test(value.provenance.sourceUrl)
      || !isObject(value.source) || typeof value.source.records !== 'number' || (value.keyRule !== 'form' && value.keyRule !== 'name')
      || !isTexts(value.fields) || !isTexts(value.keyFields) || !isTexts(value.buckets)
      || !isObject(value.summary) || typeof value.summary.distinctStrings !== 'number' || !isObject(value.summary.numericTotals)
      || (value.dictionary !== undefined && (!isObject(value.dictionary) || !isTexts(value.dictionary.values)))) {
      throw new Error(`Netinkama paieškos rodyklė: ${productId}.`);
    }
    return { ...value, manifestUrl: `${base}/data-products/${productId}/manifest.json` } as unknown as LookupIndex;
  });
}

function loadBucket(index: LookupIndex, bucket: number): Promise<LookupRecord[]> {
  const file = `${index.productId}/${bucketFile(bucket)}`;
  return load(file, (value) => {
    if (!isObject(value) || value.productId !== index.productId || value.firstKey !== index.buckets[bucket] || !Array.isArray(value.records)) {
      throw new Error(`Netinkamas paieškos failas: ${file}.`);
    }
    return value.records.map((record) => {
      if (!Array.isArray(record) || record.length !== index.fields.length + 1 || typeof record[0] !== 'number') throw new Error(`Netinkamas įrašas: ${file}.`);
      const values = Object.fromEntries(index.fields.map((field, position) => {
        const cell = record[position + 1];
        return [field, field === index.dictionary?.field ? index.dictionary.values[cell] : cell];
      }));
      return { number: record[0], values };
    });
  });
}

/**
 * Finds the records that equal the query or start with it. Buckets are key ranges,
 * so the matches lie in neighbouring ones; they are read in order, one at a time,
 * only until `limit` prefix matches are found. `unit` says what the limit counts:
 * distinct keys, which keeps all records of a word together, or records.
 */
export async function searchLookup(index: LookupIndex, query: string, unit: 'key' | 'record', limit = PREFIX_LIMIT): Promise<LookupResult> {
  const term = lookupKey(query);
  if (!term) return { exact: [], prefix: [], truncated: false };
  const seen = new Set<number>();
  const matches: LookupMatch[] = [];
  const unitOf = (match: LookupMatch) => unit === 'key' ? match.key : match.number;
  const units = () => new Set(matches.filter((match) => match.key !== term).map(unitOf));

  for (let bucket = bucketFor(index.buckets, term); bucket < index.buckets.length; bucket += 1) {
    if (index.buckets[bucket] > term && !index.buckets[bucket].startsWith(term)) break;
    const found: LookupMatch[] = [];
    for (const record of await loadBucket(index, bucket)) {
      // A name can match by two of its words; the first key files it once. A match
      // by a key of a later bucket waits for that bucket, or it would jump the queue.
      const key = recordKeys(index.keyRule, index.keyFields.map((field) => String(record.values[field])))
        .filter((candidate) => candidate.startsWith(term) && bucketFor(index.buckets, candidate) === bucket).sort()[0];
      if (key === undefined || seen.has(record.number)) continue;
      seen.add(record.number);
      found.push({ ...record, key });
    }
    matches.push(...found.sort((left, right) => left.key === right.key ? left.number - right.number : left.key < right.key ? -1 : 1));
    if (units().size > limit) break;
  }

  const shown = new Set([...units()].slice(0, limit));
  return {
    exact: matches.filter((match) => match.key === term),
    prefix: matches.filter((match) => match.key !== term && shown.has(unitOf(match))),
    truncated: units().size > limit
  };
}

/** Groups the records of each word form, in the order they were found. */
export function groupByKey<T extends { key: string }>(matches: T[]): { key: string; records: T[] }[] {
  const groups = new Map<string, T[]>();
  for (const match of matches) groups.set(match.key, [...(groups.get(match.key) ?? []), match]);
  return [...groups].map(([key, records]) => ({ key, records }));
}

/** The source lines every download of a lookup carries. */
export function sourceLines({ provenance }: LookupIndex, query: string, scope?: string) {
  return [
    `Šaltinis: ${provenance.citation}`,
    `Licencija: ${provenance.licence}`,
    `Pirminis įrašas: ${provenance.sourceUrl}`,
    ...(provenance.permission ? [`Leidimas (${provenance.permission.confirmedOn}): ${provenance.permission.scope}`] : []),
    ...(provenance.attributionNotice ? [`Priskyrimas: ${provenance.attributionNotice}`] : []),
    ...(provenance.modificationNotice ? [`Pakeitimai: ${provenance.modificationNotice}`] : []),
    ...(provenance.downstreamRequirements ?? []).map((requirement) => `Naudojimo sąlyga: ${requirement}`),
    `Užklausa: ${query}`,
    ...(scope ? [`Rinkinio dalis: ${scope}`] : [])
  ];
}
