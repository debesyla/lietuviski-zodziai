// The headline sentence and the slices of one source's result, shared by its
// research page and its card on the word page.
import type { BlktScopeResult, BlktWordformResult } from './blkt-wordform-profile';
import { ratePerMillion, type CcllGenreProfile, type GenreProfileLookupResult } from './ccll-genre-profile';
import { namedPairSentence, pairReadout, spreadReadout, timesPhrase, unobservedReferenceReadout, type Readout } from './readout';
import { logRatioForPair, type ContrastPair, type WarContrastLookupResult, type WarContrastProfile } from './war-contrast';
import { formatNumber } from './utils';

export type NotedReadout = Readout & { note: string };

// The genre page asks "romanuose ar laikraščiuose?", so those two genres get their own sentence.
const QUESTION_GENRES = ['fiction', 'periodicals'];

export function genreRates(profile: CcllGenreProfile, result: GenreProfileLookupResult) {
  return profile.sources.map((source) => ({ label: source.label, value: ratePerMillion(profile, result, source.id) }));
}

export function genreReadout(profile: CcllGenreProfile, result: GenreProfileLookupResult): Readout | null {
  const place = (label: string) => `žanre „${label}“`;
  const rows = genreRates(profile, result);
  const spread = spreadReadout(result.word, rows, place, 'vartojama');
  const [first, second] = QUESTION_GENRES.map((id) => profile.sources.find((source) => source.id === id)?.label ?? '');
  const pair = namedPairSentence(rows, first, second, place);
  return spread && pair ? { ...spread, text: `${spread.text} ${pair}` } : spread;
}

export type BlktSlice = { id: string; title: string; column: string; items: BlktScopeResult[] | null; withheld: string };

export function blktSlices(result: BlktWordformResult): BlktSlice[] {
  return [
    { id: 'types', title: 'Pagal teksto tipą', column: 'Teksto tipas', items: result.documentTypes, withheld: 'Šio žodžio teksto tipų pjūvis neskelbiamas. Atskiros saugos ribos nepasiekusios reikšmės neatskleidžiamos.' },
    { id: 'periods', title: 'Pagal laikotarpį', column: 'Laikotarpis', items: result.periods, withheld: 'Šio žodžio laikotarpių pjūvis neskelbiamas. Atskiros saugos ribos nepasiekusios reikšmės neatskleidžiamos.' }
  ];
}

export function blktRates(items: BlktScopeResult[]) {
  return items.map((item) => ({ label: item.label, value: item.ratePerMillion }));
}

/** Periods answer the page's question; text types stand in when periods are withheld. */
export function blktReadout(result: BlktWordformResult): NotedReadout | null {
  if (result.periods) {
    const byPeriod = spreadReadout(result.word, blktRates(result.periods), (label) => `${label} m.`, 'vartota');
    if (byPeriod) return { ...byPeriod, note: 'Laikotarpių tekstų rinkiniai skiriasi, todėl skirtumas nebūtinai rodo kalbos pokytį.' };
  }
  if (result.documentTypes) {
    const byType = spreadReadout(result.word, blktRates(result.documentTypes), (label) => `teksto tipe „${label}“`, 'vartojama');
    if (byType) return { ...byType, note: '' };
  }
  return null;
}

/** The whole-corpus rate, for a card whose form has every slice withheld, as most BLKT forms do. */
export function blktCorpusReadout({ word, corpus }: BlktWordformResult): NotedReadout {
  const rate = formatNumber(corpus.ratePerMillion, { maximumFractionDigits: 2 });
  return { figure: rate, text: `Visame BLKT forma „${word}“ pavartota ${timesPhrase(corpus.tokenCount)}: ${rate} milijonui žodžių.`, note: '' };
}

export type WarContrast = { pair: ContrastPair; logRatio: number | null };

export function warContrasts(profile: WarContrastProfile, result: WarContrastLookupResult): WarContrast[] {
  return profile.contrast.pairs.map((pair) => ({ pair, logRatio: logRatioForPair(profile, result, pair.id) }));
}

export function warRates(profile: WarContrastProfile, result: WarContrastLookupResult) {
  return profile.sources.map((source) => ({ label: source.label, value: result.metrics[source.id]?.tokenCount ?? null }));
}

/** The source stores forms in capitals; they are shown like on the other pages. */
export function warWord(result: WarContrastLookupResult) {
  return result.word.toLocaleLowerCase('lt-LT');
}

/** The ordinary corpus is the source the wartime ones are measured against. */
function warReference(profile: WarContrastProfile) {
  const counts = new Map<string, number>();
  for (const pair of profile.contrast.pairs) counts.set(pair.denominatorSource, (counts.get(pair.denominatorSource) ?? 0) + 1);
  return [...counts].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null;
}

/**
 * The largest contrast against the ordinary corpus first. If the form was not
 * observed there, the sentence says so rather than stating a ratio; only then
 * does a wartime-only pair stand in.
 */
export function warReadout(profile: WarContrastProfile, result: WarContrastLookupResult): Readout | null {
  const word = warWord(result);
  const referenceId = warReference(profile);
  const label = (id: string) => profile.sources.find((source) => source.id === id)?.label ?? id;
  const computed = warContrasts(profile, result)
    .filter((contrast): contrast is { pair: ContrastPair; logRatio: number } => contrast.logRatio !== null)
    .sort((a, b) => Math.abs(b.logRatio) - Math.abs(a.logRatio));
  const strongest = computed.find((contrast) => contrast.pair.denominatorSource === referenceId) ?? null;
  if (strongest) return pairReadout(word, label(strongest.pair.numeratorSource), label(strongest.pair.denominatorSource), strongest.logRatio);
  if (referenceId && (result.metrics[referenceId]?.tokenCount ?? null) === null) {
    const others = profile.sources.filter((source) => source.id !== referenceId)
      .map((source) => ({ label: source.label, value: result.metrics[source.id]?.tokenCount ?? null }));
    const unobserved = unobservedReferenceReadout(word, label(referenceId), others, '100 mln. žodžių');
    if (unobserved) return unobserved;
  }
  const fallback = computed[0];
  return fallback ? pairReadout(word, label(fallback.pair.numeratorSource), label(fallback.pair.denominatorSource), fallback.logRatio) : null;
}

/** Lithuanian names of the DML6 coverage categories, by their name in the source. */
export const coverageCategoryNames: Record<string, string> = {
  'not in DML6': 'Nerasta DML6',
  'main entry': 'Pagrindinis įrašas',
  'geographic name': 'Vietovardis',
  abbreviation: 'Santrumpa'
};

/** Whether the dictionary covers one JCL form. */
export function dictionaryReadout(word: string, jclTokenCount: number, category: string): NotedReadout {
  const uses = `JCL tekstyne ji pavartota ${timesPhrase(jclTokenCount)}.`;
  if (category === 'not in DML6') {
    return { figure: 'Nėra', text: `Forma „${word}“ DML6 įrašo neturi. ${uses}`, note: 'Žodyne nerasta forma nebūtinai yra klaida, naujadaras ar nelietuviškas žodis.' };
  }
  const name = coverageCategoryNames[category] ?? category;
  return { figure: 'Yra', text: `Forma „${word}“ turi DML6 įrašą (kategorija – ${name.toLocaleLowerCase('lt-LT')}). ${uses}`, note: '' };
}
