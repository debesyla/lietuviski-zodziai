/** Loader and search for the Lithuanian basketball-slang collection. */

import { base } from '$app/paths';
import type { CsvCell } from './download';

const PRODUCT_ID = 'birvinskaite-2026-lithuanian-basketball-slang';
const VIEW_ID = 'lexical-entries';
const productRoot = `${base}/data-products/${PRODUCT_ID}/`;

type JsonObject = Record<string, unknown>;

export interface SlangSense {
  label: string | null;
  definitions: string[];
  examples: string[];
}

export interface SlangEntry {
  /** Position in the source file; entry names are not guaranteed to be unique. */
  id: number;
  entry: string;
  variants: string[];
  senses: SlangSense[];
  userGroups: string[];
  source: { name: string | null; date: string | null; url: string | null };
  entryCompilers: string[];
}

export interface SlangCollection {
  productId: typeof PRODUCT_ID;
  manifestUrl: string;
  provenance: { sourceUrl: string; licence: string; citation: string };
  /** The entry count claimed on the source record page, which differs from the stored file. */
  recordPageEntryCount: number;
  /** Every entry, in Lithuanian alphabetical order. */
  entries: SlangEntry[];
}

export interface SlangSearchResult {
  /** Entries named exactly by the query, or else those with exactly that variant. */
  exact: SlangEntry[];
  /** Entries that only contain the query: name matches first, then variants, then definitions. */
  other: SlangEntry[];
}

function isObject(value: unknown): value is JsonObject {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isText(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0;
}

function httpUrl(value: unknown): string | null {
  if (!isText(value)) return null;
  try {
    return ['http:', 'https:'].includes(new URL(value).protocol) ? value : null;
  } catch {
    return null;
  }
}

/** Replaces a line break the source spells out as a literal backslash-n. The wording is never touched. */
export function cleanSourceText(value: string) {
  return value.replace(/\s*\\+n\s*/g, ' ').trim();
}

function optionalText(value: unknown): string | null {
  return isText(value) ? cleanSourceText(value) : null;
}

/** Empty source fields are dropped, and a text repeated word for word is kept once. */
function texts(value: unknown): string[] {
  if (!Array.isArray(value)) throw new Error('Netinkamas krepšinio žargono įrašas.');
  return [...new Set(value.filter(isText).map(cleanSourceText))];
}

function parseEntry(record: unknown, id: number): SlangEntry {
  const [entry, details] = Array.isArray(record) ? record : [];
  if (!isText(entry) || !isObject(details) || !Array.isArray(details.senses)) throw new Error('Netinkamas krepšinio žargono įrašas.');
  const source = isObject(details.source) ? details.source : {};
  return {
    id,
    entry: cleanSourceText(entry),
    variants: texts(details.variants),
    senses: details.senses.map((sense) => {
      if (!isObject(sense)) throw new Error('Netinkamas krepšinio žargono įrašas.');
      return { label: optionalText(sense.label), definitions: texts(sense.definitions), examples: texts(sense.examples) };
    }),
    userGroups: texts(details.userGroups),
    source: { name: optionalText(source.name), date: optionalText(source.date), url: httpUrl(source.url) },
    entryCompilers: texts(details.entryCompilers)
  };
}

async function fetchJson(path: string): Promise<JsonObject> {
  const response = await fetch(`${productRoot}${path}`);
  if (!response.ok) throw new Error(`Nepavyko įkelti duomenų (${response.status}).`);
  const value: unknown = await response.json();
  if (!isObject(value)) throw new Error('Netinkamas krepšinio žargono duomenų failas.');
  return value;
}

export async function loadBasketballSlang(): Promise<SlangCollection> {
  const viewRoot = `views/${VIEW_ID}/`;
  const [manifest, index] = await Promise.all([fetchJson('manifest.json'), fetchJson(`${viewRoot}index.json`)]);
  const { provenance } = manifest;
  if (manifest.id !== PRODUCT_ID || !isObject(provenance) || !httpUrl(provenance.sourceUrl)
    || !isText(provenance.licence) || !isText(provenance.citation)) {
    throw new Error('Netinkamas krepšinio žargono rinkinio aprašas.');
  }
  if (!isObject(index.derivation) || typeof index.derivation.recordPageEntryCount !== 'number'
    || !isObject(index.summary) || !Array.isArray(index.chunks)
    || index.chunks.some((chunk) => !isObject(chunk) || typeof chunk.file !== 'string' || !/^chunks\/\d+\.json$/.test(chunk.file))) {
    throw new Error('Netinkama krepšinio žargono duomenų rodyklė.');
  }
  const chunks = await Promise.all(index.chunks.map((chunk) => fetchJson(`${viewRoot}${chunk.file}`)));
  const records = chunks.flatMap((chunk) => {
    if (!Array.isArray(chunk.records)) throw new Error('Netinkamas krepšinio žargono duomenų failas.');
    return chunk.records;
  });
  // The page states how many entries the file holds, so a partial load is an error.
  if (records.length !== index.summary.recordCount) throw new Error('Įkelti ne visi krepšinio žargono įrašai.');

  const collator = new Intl.Collator('lt');
  return {
    productId: PRODUCT_ID,
    manifestUrl: `${productRoot}manifest.json`,
    provenance: { sourceUrl: provenance.sourceUrl as string, licence: provenance.licence, citation: provenance.citation },
    recordPageEntryCount: index.derivation.recordPageEntryCount,
    entries: records.map(parseEntry).sort((a, b) => collator.compare(a.entry, b.entry) || a.id - b.id)
  };
}

function searchKey(value: string) {
  return value.normalize('NFC').trim().replace(/\s+/g, ' ').toLocaleLowerCase('lt');
}

/** Keeps the alphabetical order of `entries` inside every group of matches. */
export function searchSlang(entries: SlangEntry[], query: string): SlangSearchResult {
  const term = searchKey(query);
  if (!term) return { exact: [], other: [] };
  const contains = (value: string) => searchKey(value).includes(term);

  const named = entries.filter((entry) => searchKey(entry.entry) === term);
  const exact = named.length > 0 ? named : entries.filter((entry) => entry.variants.some((variant) => searchKey(variant) === term));

  const ranked = entries.filter((entry) => !exact.includes(entry)).map((entry) => {
    if (contains(entry.entry)) return { entry, rank: 0 };
    if (entry.variants.some(contains)) return { entry, rank: 1 };
    if (entry.senses.some((sense) => sense.definitions.some(contains))) return { entry, rank: 2 };
    return { entry, rank: -1 };
  });
  return { exact, other: [0, 1, 2].flatMap((rank) => ranked.filter((match) => match.rank === rank).map((match) => match.entry)) };
}

export const slangCsvFields = [
  'Įrašas', 'Variantai', 'Reikšmės nr.', 'Apibrėžimai', 'Pavyzdžiai', 'Vartoja', 'Šaltinis', 'Šaltinio data', 'Šaltinio nuoroda', 'Parengė (inicialai)'
];

/** One row per sense, so an entry with two meanings takes two rows. */
export function slangCsvRows(entries: SlangEntry[]): CsvCell[][] {
  const join = (values: string[]) => values.join(' | ') || null;
  return entries.flatMap(({ entry, variants, senses, userGroups, source, entryCompilers }) => senses.map((sense) => [
    entry, join(variants), sense.label, join(sense.definitions), join(sense.examples), join(userGroups),
    source.name, source.date, source.url, join(entryCompilers)
  ]));
}
