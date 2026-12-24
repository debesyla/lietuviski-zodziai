/** The short top lists of collections that are too large to browse here. */

import { base } from '$app/paths';
import { formatPercent, type Readout } from './readout';
import { formatNumber } from './utils';

export type TopListId = 'seimas' | 'delfi' | 'matas' | 'ccll';

export interface TopListSource {
  id: TopListId;
  productId: string;
  /** The name in the source switch. */
  label: string;
  title: string;
  /** What one row counts. */
  unit: string;
  /** Column name of that unit. */
  column: string;
  /** Genitive plural, for "50 dažniausių lemų". */
  units: string;
  /** Where the uses were counted, in the locative. */
  place: string;
  description: string;
  notes: (list: TopWordList) => string[];
}

export interface TopWord {
  entry: string;
  /** The source's own part-of-speech code; null when the source gives none. */
  partOfSpeech: string | null;
  count: number;
}

export interface TopWordList {
  id: TopListId;
  productId: string;
  viewId: string;
  provenance: { sourceUrl: string; licence: string; citation: string };
  /** Counted over the whole published list, not over `words`. */
  total: { entries: number; uses: number; entriesWithoutLetters: number; punctuationEntries: number };
  words: TopWord[];
}

export const topListSources: TopListSource[] = [
  {
    id: 'seimas',
    productId: 'kapociute-dzikiene-2017-parliament-frequency-aggregates',
    label: 'Seimo kalbos',
    title: 'Dažniausios Seimo kalbų lemos',
    unit: 'lema',
    column: 'Lema',
    units: 'lemų',
    place: 'Seimo kalbų tekstyne',
    description: 'Skaičiuojamos lemos, pagrindinės žodžių formos, visame Seimo kalbų tekstyne.',
    notes: () => ['Skelbiamos tik viso Seimo kalbų tekstyno sumos: be kalbėtojų, autorių, citatų ir datų.']
  },
  {
    id: 'delfi',
    productId: 'bielinskiene-2019-delfi-1grams',
    label: 'Delfi.lt',
    title: 'Dažniausi Delfi.lt žetonai',
    unit: 'žetonas',
    column: 'Žetonas',
    units: 'žetonų',
    place: 'Delfi.lt tekstyne',
    description: 'Skaičiuojami žetonai: žodžių formos, skaičiai ir santrumpos su tašku, kaip juos suskaidė šaltinis.',
    notes: ({ total }) => [
      `Nieko neišmetėme, todėl tarp žodžių yra „1“, „m.“ ar „proc.“. Visame sąraše raidžių neturi ${formatNumber(total.entriesWithoutLetters)} iš ${formatNumber(total.entries)} įrašų, daugiausia skaičiai.`,
      `Vien iš skyrybos ar kitų ženklų sudarytų įrašų šaltinio sąraše yra tik ${formatNumber(total.punctuationEntries)}; taško ir kablelio tarp jų nėra.`
    ]
  },
  {
    id: 'matas',
    productId: 'rimkute-2024-matas-v3-frequencies',
    label: 'MATAS',
    title: 'Dažniausios MATAS lemos',
    unit: 'lema ir jos kalbos dalis',
    column: 'Lema',
    units: 'lemų su kalbos dalimi',
    place: 'MATAS tekstyne',
    description: 'Skaičiuojamos lemos, atskirai kiekvienai kalbos daliai, morfologiškai anotuotame lietuvių kalbos tekstyne.',
    notes: () => [
      'Ta pati lema su kita kalbos dalimi yra atskiras įrašas, todėl „ir“ sąraše yra du kartus: kaip jungtukas ir kaip dalelytė.',
      'Skyrybos ženklai į šį sąrašą neįtraukti, o skaičiai įtraukti.'
    ]
  },
  {
    id: 'ccll',
    productId: 'utka-ccll-wordforms',
    label: 'CCLL',
    title: 'Dažniausios CCLL žodžių formos',
    unit: 'žodžio forma',
    column: 'Žodžio forma',
    units: 'žodžių formų',
    place: 'Dabartinės lietuvių kalbos tekstyne',
    description: 'Skaičiuojamos žodžių formos visame Dabartinės lietuvių kalbos tekstyne (CCLL): „buvo“ ir „yra“ čia yra du įrašai.',
    notes: () => [
      'Tai viso tekstyno sąrašas. Penkių jo žanrų sąrašai prie jo nepridedami.',
      'Šaltinio sąraše yra ir pavienių raidžių, pavyzdžiui, „m“ ir „d“.'
    ]
  }
];

/** MATAS marks parts of speech with Universal Dependencies codes; only those in its top list are named. */
export const partOfSpeechNames: Record<string, string> = {
  ADP: 'prielinksnis',
  ADV: 'prieveiksmis',
  CCONJ: 'jungtukas',
  NOUN: 'daiktavardis',
  NUM: 'skaitvardis',
  PART: 'dalelytė',
  PRON: 'įvardis',
  PROPN: 'tikrinis daiktavardis',
  SCONJ: 'jungtukas',
  VERB: 'veiksmažodis'
};

export function topListSource(id: string) {
  return topListSources.find((source) => source.id === id) ?? topListSources[0];
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isCount(value: unknown): value is number {
  return Number.isSafeInteger(value) && (value as number) >= 0;
}

export function parseTopWordList(value: unknown, source: TopListSource): TopWordList {
  const invalid = () => new Error('Netinkamas dažniausių žodžių failas.');
  if (!isObject(value) || value.id !== source.id || value.productId !== source.productId || typeof value.viewId !== 'string'
    || !isObject(value.total) || !isObject(value.provenance) || !Array.isArray(value.fields) || !Array.isArray(value.records)
    || value.records.length === 0) throw invalid();
  const { total, provenance, fields } = value;
  if (![total.entries, total.uses, total.entriesWithoutLetters, total.punctuationEntries].every(isCount)
    || ![provenance.licence, provenance.citation].every((text) => typeof text === 'string' && text)
    || !/^https?:\/\//.test(String(provenance.sourceUrl))) throw invalid();
  const countIndex = fields.indexOf('count');
  const partIndex = fields.indexOf('universalPos');
  const words = value.records.map((record): TopWord => {
    if (!Array.isArray(record) || typeof record[0] !== 'string' || !isCount(record[countIndex])) throw invalid();
    return { entry: record[0], partOfSpeech: partIndex < 0 ? null : String(record[partIndex]), count: record[countIndex] };
  });
  return {
    id: source.id,
    productId: source.productId,
    viewId: value.viewId,
    provenance: provenance as TopWordList['provenance'],
    total: total as TopWordList['total'],
    words
  };
}

const lists = new Map<TopListId, Promise<TopWordList>>();

async function fetchTopWordList(source: TopListSource) {
  const response = await fetch(`${base}/top-words/${source.id}.json`);
  if (!response.ok) throw new Error(`Nepavyko įkelti duomenų (${response.status}).`);
  return parseTopWordList(await response.json(), source);
}

export function loadTopWordList(source: TopListSource): Promise<TopWordList> {
  let list = lists.get(source.id);
  if (!list) {
    list = fetchTopWordList(source);
    lists.set(source.id, list);
    // A failed load is not kept, so a retry asks again.
    list.catch(() => lists.delete(source.id));
  }
  return list;
}

/** What part of all uses the listed entries make up. The total is of the whole list. */
export function topWordsReadout({ words, total }: TopWordList, { place, units }: TopListSource): Readout {
  const figure = formatPercent(words.reduce((sum, word) => sum + word.count, 0) / total.uses);
  return { figure, text: `${place.charAt(0).toLocaleUpperCase('lt-LT')}${place.slice(1)} ${formatNumber(words.length)} dažniausių ${units} tenka ${figure} visų pavartojimų.` };
}

/** Place by frequency; equal counts share the best place. */
export function topWordPlace(words: TopWord[], word: TopWord) {
  return words.findIndex((candidate) => candidate.count === word.count) + 1;
}
