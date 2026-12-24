/** The homoform collection: one written form with every analysis its source lists. */

import type { CsvCell } from './download';
import { searchLookup, type LookupIndex, type LookupMatch } from './source-lookup';

export const HOMOFORMS_ID = 'zemriete-2025-lithuanian-homoforms';

export interface HomoformAnalysis {
  key: string;
  number: number;
  homoform: string;
  lemma: string;
  /** Null where the source leaves it empty. */
  morphology: string | null;
  matasFrequency: number;
  componentFrequency: number;
  type: string;
}

export interface HomoformType {
  code: string;
  label: string;
  homoforms: number;
  analyses: number;
}

export interface HomoformOverview {
  types: HomoformType[];
  homoformsWithSeveralTypes: number;
}

// Only the abbreviations of the source with a certain meaning. The rest, such as
// "trump.", "vrnt." or "substnd.", are shown as they are.
const names: Record<string, string> = {
  dkt: 'daiktavardis', bdv: 'būdvardis', vksm: 'veiksmažodis', įv: 'įvardis', sktv: 'skaitvardis', prv: 'prieveiksmis',
  dll: 'dalelytė', prl: 'prielinksnis', jng: 'jungtukas', jst: 'jaustukas', išt: 'ištiktukas',
  tikr: 'tikrinis', pvrd: 'pavardė', vrd: 'vardas', vtvrd: 'vietovardis',
  vyr: 'vyriškoji giminė', mot: 'moteriškoji giminė', bev: 'bevardė giminė', bendr: 'bendroji giminė',
  vns: 'vienaskaita', dgs: 'daugiskaita', dvisk: 'dviskaita',
  V: 'vardininkas', K: 'kilmininkas', N: 'naudininkas', G: 'galininkas', Įn: 'įnagininkas', Vt: 'vietininkas', Š: 'šauksmininkas', Il: 'iliatyvas',
  nelygin: 'nelyginamasis laipsnis', aukšt: 'aukštesnysis laipsnis', aukšč: 'aukščiausiasis laipsnis', aukštėl: 'aukštėlesnysis laipsnis',
  įvardž: 'įvardžiuotinė forma', savyb: 'savybinis',
  kiek: 'kiekinis', kelint: 'kelintinis', daugin: 'dauginis', kuopin: 'kuopinis',
  bndr: 'bendratis', asm: 'asmenuojamoji forma', dlv: 'dalyvis', pad: 'padalyvis', pusd: 'pusdalyvis', būdn: 'būdinys', siekn: 'siekinys',
  veik: 'veikiamoji rūšis', neveik: 'neveikiamoji rūšis', reik: 'reikiamybės',
  tiesiog: 'tiesioginė nuosaka', tar: 'tariamoji nuosaka', liep: 'liepiamoji nuosaka',
  es: 'esamasis laikas', būt: 'būtasis laikas', 'būt-k': 'būtasis kartinis laikas', 'būt-d': 'būtasis dažninis laikas', būs: 'būsimasis laikas',
  1: '1 asmuo', 2: '2 asmuo', 3: '3 asmuo',
  neig: 'neigiama forma', sngr: 'sangrąžinė forma'
};

/** "dkt.mot.vns.V." → "daiktavardis, moteriškoji giminė, vienaskaita, vardininkas". An unknown part stays as "trump.". */
export function morphologyInWords(morphology: string) {
  return morphology.split('.').filter(Boolean).map((part) => names[part] ?? `${part}.`).join(', ');
}

function analysis({ key, number, values }: LookupMatch): HomoformAnalysis {
  return {
    key,
    number,
    homoform: values.homoform as string,
    lemma: values.lemma as string,
    morphology: values.morphology as string | null,
    matasFrequency: values.matasFrequency as number,
    componentFrequency: values.homoformComponentFrequency as number,
    type: values.homoformType as string
  };
}

export async function searchHomoforms(index: LookupIndex, query: string) {
  const { exact, prefix, truncated } = await searchLookup(index, query, 'key');
  return { exact: exact.map(analysis), prefix: prefix.map(analysis), truncated };
}

export const homoformCsvFields = ['Homoforma', 'Lema', 'Morfologija (šaltinio žymos)', 'Formos dažnumas MATAS tekstyne', 'Homoformos komponento dažnumas', 'Tipas', 'Įrašo nr. rinkinyje'];

export function homoformCsvRows(analyses: HomoformAnalysis[]): CsvCell[][] {
  return analyses.map((row) => [row.homoform, row.lemma, row.morphology, row.matasFrequency, row.componentFrequency, row.type, row.number]);
}
