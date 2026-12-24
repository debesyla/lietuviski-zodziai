// The cards of the word page: what each published source says about one word.
// Every card describes only its own source; nothing here adds up or ranks
// numbers from different sources.
import { loadBlktWordformProfile, lookupBlktWordform } from './blkt-wordform-profile';
import { loadCcllGenreProfile, lookupCcllGenreWord } from './ccll-genre-profile';
import { syntaxReadout, type RateRow, type Readout } from './readout';
import { researchTool, toolUrl } from './research-tools';
import { blktCorpusReadout, blktRates, blktReadout, blktSlices, dictionaryReadout, genreRates, genreReadout, warRates, warReadout, warWord } from './source-readouts';
import { loadSyntaxContexts, loadSyntaxManifest, searchSyntaxLemmas } from './syntax-context';
import { groupBySentence, type SyntaxSentence } from './syntax-sentences';
import { loadWarContrastProfile, lookupWarContrastWord } from './war-contrast';
import { lookupCoverageWord, lookupListWord, type ListEntry } from './word-lookup';
import { formatPlaces, placeReadout } from './word-place';

export interface CardFinding {
  readout: (Readout & { note?: string }) | null;
  /** The word's entries in a homepage list. */
  entries?: ListEntry[];
  /** A slice without rows was withheld by the source's privacy rule; `withheld` says so. */
  slices?: { title?: string; rows: RateRow[] | null; withheld?: string }[];
  example?: { sentence: SyntaxSentence; note: string };
}

export interface WordCard {
  /** The data product's ID; it also gives the card its title and description. */
  id: string;
  source: string;
  /** What the card searches. A form is never turned into its lemma, or the reverse. */
  unit: 'lema' | 'žodžio forma';
  /** What the numbers on the card count. */
  measure: string;
  linkLabel: string;
  /** The page with the whole source, opened at the word when it takes one. */
  link: (word: string) => string;
  absence: { title: string; text: string };
  load: (word: string) => Promise<CardFinding | null>;
}

const ABSENT = 'Neaptikta šiame šaltinyje.';
const LEMMA_ABSENCE = 'Čia yra tik lemos, t. y. pagrindinės žodžių formos, pvz., „meilė“, o ne „meilės“.';

function listCard(id: string, source: string): WordCard {
  return {
    id,
    source,
    unit: 'lema',
    measure: 'vieta sąraše ir pavartojimai',
    linkLabel: 'Rodyti visame sąraše',
    link: (word) => `${toolUrl({ path: '/' }, word)}&source=${id}`,
    absence: { title: ABSENT, text: `${LEMMA_ABSENCE} Tai nereiškia, kad žodžio nėra lietuvių kalboje.` },
    async load(word) {
      const found = await lookupListWord(id, word);
      if (!found) return null;
      const [top] = found.entries;
      return {
        readout: { figure: formatPlaces(top.places), text: placeReadout(top.word, top.places, found.entryCount, found.halfCoverageEntries) },
        entries: found.entries
      };
    }
  };
}

function researchCard(toolId: string, card: Pick<WordCard, 'measure' | 'absence' | 'load'>): WordCard {
  const tool = researchTool(toolId);
  return {
    id: tool.productId,
    source: tool.source,
    unit: tool.unit ?? 'žodžio forma',
    linkLabel: tool.question,
    link: (word) => toolUrl(tool, tool.unit ? word : undefined),
    ...card
  };
}

/** The cards in their fixed order. */
export const wordCards: WordCard[] = [
  listCard('utka-2018-lemmatized-totals', 'VDU 2018'),
  listCard('dadurkevicius-2020-jcl-lemmas', 'JCL'),
  listCard('petkevicius-2025-ccll-lemmas', 'CCLL'),
  researchCard('zanru-profilis', {
    measure: 'pavartojimai milijonui žodžių',
    absence: { title: ABSENT, text: 'Forma neaptikta nė viename iš penkių žanrų. Tai nereiškia, kad jos nėra lietuvių kalboje.' },
    async load(word) {
      const profile = await loadCcllGenreProfile();
      const result = await lookupCcllGenreWord(profile, word);
      return result && { readout: genreReadout(profile, result), slices: [{ rows: genreRates(profile, result) }] };
    }
  }),
  researchCard('blkt-profilis', {
    measure: 'pavartojimai milijonui žodžių',
    absence: { title: ABSENT, text: 'Forma galėjo būti neaptikta arba nepraeiti saugos slenksčio. Tai nereiškia, kad jos nėra BLKT.' },
    async load(word) {
      const profile = await loadBlktWordformProfile();
      const result = await lookupBlktWordform(profile, word);
      return result && {
        readout: blktReadout(result) ?? blktCorpusReadout(result),
        slices: blktSlices(result).map(({ title, items, withheld }) => ({ title, rows: items && blktRates(items), withheld }))
      };
    }
  }),
  researchCard('karo-zodziu-palyginimas', {
    measure: 'pavartojimai 100 mln. žodžių',
    absence: { title: ABSENT, text: 'Forma neaptikta nei CCLL2, nei karo meto tekstuose. Tai nereiškia, kad jos nėra lietuvių kalboje.' },
    async load(word) {
      const profile = await loadWarContrastProfile();
      const result = await lookupWarContrastWord(profile, word);
      return result && { readout: warReadout(profile, result), slices: [{ rows: warRates(profile, result) }] };
    }
  }),
  researchCard('sintakse', {
    measure: 'pavartojimai medyne',
    absence: { title: ABSENT, text: `${LEMMA_ABSENCE} Medynas nedidelis, todėl daugelio žodžių jame nėra.` },
    async load(word) {
      const manifest = await loadSyntaxManifest();
      const { matches: [lemma] } = await searchSyntaxLemmas(manifest, word, 1);
      if (!lemma || lemma.lemma.toLocaleLowerCase('lt') !== word.toLocaleLowerCase('lt')) return null;
      const [sentence] = groupBySentence(await loadSyntaxContexts(manifest, lemma.lemma));
      return {
        readout: syntaxReadout(lemma),
        example: sentence && { sentence, note: 'Pirmasis sakinys šaltinio tvarka; pažymėti susiję žodžiai.' }
      };
    }
  }),
  researchCard('zodyno-apreptis', {
    measure: 'ar forma turi žodyno įrašą',
    absence: {
      title: 'Neaptikta tarp formų, JCL pavartotų bent 100 kartų.',
      text: 'Retesnių formų ši kortelė netikrina, todėl tai nereiškia, kad žodžio nėra žodyne.'
    },
    async load(word) {
      const found = await lookupCoverageWord(word);
      return found && { readout: dictionaryReadout(found.word, found.jclTokenCount, found.category) };
    }
  })
];

/** No source of word forms here tells letter cases apart, so „Lietuva“ is looked up as „lietuva“. */
export function cardWord(card: Pick<WordCard, 'unit'>, word: string) {
  return card.unit === 'žodžio forma' ? word.toLocaleLowerCase('lt-LT') : word;
}

export type CardOutcome = 'found' | 'absent' | 'skipped' | 'failed';

/** One sentence for the whole page, once every card has an outcome. It only counts the sources that have the word. */
export function outcomeSummary(word: string, outcomes: CardOutcome[]) {
  const count = (outcome: CardOutcome) => outcomes.filter((candidate) => candidate === outcome).length;
  const searched = outcomes.length - count('skipped');
  const failed = count('failed');
  const text = count('found') === 0 && failed === 0
    ? `„${word}“ neaptikta nė viename iš ${searched} duomenų rinkinių. Tai nereiškia, kad žodžio nėra lietuvių kalboje.`
    : `„${word}“ rasta: ${count('found')} iš ${searched} duomenų rinkinių.`;
  return failed > 0 ? `${text} Nepavyko įkelti: ${failed}.` : text;
}
