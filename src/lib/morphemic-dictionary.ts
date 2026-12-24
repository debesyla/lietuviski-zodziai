/** The 2011 frequency dictionary of Lithuanian morphemics, published with the rightsholders' permission. */

import type { CsvCell } from './download';
import { searchLookup, type LookupIndex, type LookupMatch } from './source-lookup';

export const MORPHEMIC_DICTIONARY_ID = 'rimkute-morphemic-dictionary';

export interface MorphemicEntry {
  key: string;
  number: number;
  wordform: string;
  frequency: number;
  /** As printed: "darb-o". */
  analysis: string;
  lemmaAndMorphology: string;
  volume: string;
  page: string;
}

/**
 * The parts between the hyphens of a source analysis. Joining them with "-" gives
 * the literal analysis back. Null when a part would be empty (two source entries
 * have a doubled hyphen); those are shown only literally.
 */
export function morphemes(analysis: string): string[] | null {
  const parts = analysis.split('-');
  return parts.every(Boolean) ? parts : null;
}

// Only what the abbreviation stands for; the entry itself is never rewritten.
const abbreviations: [string, string][] = [
  ['dkt.', 'daiktavardis'], ['bdv.', 'būdvardis'], ['vksm.', 'veiksmažodis'], ['įv.', 'įvardis'], ['sktv.', 'skaitvardis'],
  ['bendr.', 'bendratis'], ['dlv.', 'dalyvis'], ['pad.', 'padalyvis'], ['pusd.', 'pusdalyvis'], ['reik.', 'reikiamybės'],
  ['vyr. g.', 'vyriškoji giminė'], ['mot. g.', 'moteriškoji giminė'], ['bev. g.', 'bevardė giminė'],
  ['vns.', 'vienaskaita'], ['dgs.', 'daugiskaita'], ['dvisk.', 'dviskaita'],
  ['vard.', 'vardininkas'], ['kilm.', 'kilmininkas'], ['naud.', 'naudininkas'], ['gal.', 'galininkas'], ['įnag.', 'įnagininkas'],
  ['viet.', 'vietininkas'], ['šauksm.', 'šauksmininkas'], ['iliat.', 'iliatyvas'],
  ['aukšt. l.', 'aukštesnysis laipsnis'], ['aukšč. l.', 'aukščiausiasis laipsnis'], ['įvardž.', 'įvardžiuotinė forma'],
  ['kiek.', 'kiekinis'], ['kelint.', 'kelintinis'], ['daug.', 'dauginis'], ['kuop.', 'kuopinis'],
  ['es. l.', 'esamasis laikas'], ['būt. l.', 'būtasis laikas'], ['būt. k. l.', 'būtasis kartinis laikas'], ['būt. d. l.', 'būtasis dažninis laikas'], ['būs. l.', 'būsimasis laikas'],
  ['tar. n.', 'tariamoji nuosaka'], ['liep. n.', 'liepiamoji nuosaka'], ['veik. r.', 'veikiamoji rūšis'], ['neveik. r.', 'neveikiamoji rūšis'],
  ['asm.', 'asmuo'], ['vnsk.', 'vienaskaita'], ['dgsk.', 'daugiskaita'], ['sngr.', 'sangrąžinė forma']
];

/** The abbreviations used in the entries, with their meanings, in a fixed order. */
export function abbreviationsIn(entries: Pick<MorphemicEntry, 'lemmaAndMorphology'>[]) {
  const text = entries.map((entry) => ` ${entry.lemmaAndMorphology.toLowerCase()} `.replaceAll(';', ' ;')).join(' ');
  return abbreviations.filter(([short]) => text.includes(` ${short} `));
}

function entry({ key, number, values }: LookupMatch): MorphemicEntry {
  return {
    key,
    number,
    wordform: values.wordform as string,
    frequency: values.frequency as number,
    analysis: values.morphemicAnalysis as string,
    lemmaAndMorphology: values.lemmaAndMorphology as string,
    volume: values.volume as string,
    page: values.sourcePage as string
  };
}

export async function searchMorphemicDictionary(index: LookupIndex, query: string) {
  const { exact, prefix, truncated } = await searchLookup(index, query, 'key');
  return { exact: exact.map(entry), prefix: prefix.map(entry), truncated };
}

export const morphemicCsvFields = ['Žodžio forma', 'Dažnumas žodyno tekstyne', 'Morfeminė analizė', 'Lema ir morfologija', 'Tomas', 'Puslapis', 'Įrašo nr. rinkinyje'];

export function morphemicCsvRows(entries: MorphemicEntry[]): CsvCell[][] {
  return entries.map((row) => [row.wordform, row.frequency, row.analysis, row.lemmaAndMorphology, row.volume, row.page, row.number]);
}
