import { expect, it } from 'vitest';
import type { BlktWordformResult } from '../../src/lib/blkt-wordform-profile';
import { blktCorpusReadout, dictionaryReadout } from '../../src/lib/source-readouts';
import { cardWord, outcomeSummary, wordCards } from '../../src/lib/word-cards';
import { placeReadout, tiedPlaces } from '../../src/lib/word-place';

it('keeps the cards in one order and says what each one searches', () => {
  expect(wordCards.map(({ id, unit }) => [id, unit])).toEqual([
    ['utka-2018-lemmatized-totals', 'lema'],
    ['dadurkevicius-2020-jcl-lemmas', 'lema'],
    ['petkevicius-2025-ccll-lemmas', 'lema'],
    ['utka-ccll-wordforms', 'žodžio forma'],
    ['vssa-2026-blkt-wordform-profile', 'žodžio forma'],
    ['utka-ccll2-war-ukraine-comparison', 'žodžio forma'],
    ['rimkute-2019-alksnis-syntactic-context', 'lema'],
    ['dadurkevicius-dml6-vs-jcl-comparison', 'žodžio forma']
  ]);
});

it('links each card to its source, opened at the word when the page takes one', () => {
  expect(wordCards.map((card) => card.link('meilė'))).toEqual([
    '/?q=meil%C4%97&source=utka-2018-lemmatized-totals',
    '/?q=meil%C4%97&source=dadurkevicius-2020-jcl-lemmas',
    '/?q=meil%C4%97&source=petkevicius-2025-ccll-lemmas',
    '/zanru-profilis?q=meil%C4%97',
    '/blkt-profilis?q=meil%C4%97',
    '/karo-zodziu-palyginimas?q=meil%C4%97',
    '/sintakse?q=meil%C4%97',
    '/zodyno-apreptis'
  ]);
});

it('lowercases a word only for sources of forms', () => {
  expect(cardWord({ unit: 'žodžio forma' }, 'Lietuva')).toBe('lietuva');
  expect(cardWord({ unit: 'lema' }, 'Lietuva')).toBe('Lietuva');
});

it('sums the cards up without their numbers', () => {
  expect(outcomeSummary('namo', ['found', 'absent', 'found'])).toBe('„namo“ rasta: 2 iš 3 duomenų rinkinių.');
  expect(outcomeSummary('antra vertus', ['found', 'absent', 'skipped'])).toBe('„antra vertus“ rasta: 1 iš 2 duomenų rinkinių.');
  expect(outcomeSummary('x', ['absent', 'failed'])).toBe('„x“ rasta: 0 iš 2 duomenų rinkinių. Nepavyko įkelti: 1.');
  expect(outcomeSummary('x', ['absent', 'absent'])).toBe('„x“ neaptikta nė viename iš 2 duomenų rinkinių. Tai nereiškia, kad žodžio nėra lietuvių kalboje.');
});

it('gives tied words one range of places and no verdict across the half-coverage edge', () => {
  const words = [{ frequency: 9 }, { frequency: 5 }, { frequency: 5 }, { frequency: 1 }];
  expect(tiedPlaces(words, 5)).toEqual({ first: 2, last: 3 });
  expect(placeReadout('a', { first: 2, last: 3 }, 4, 2)).toBe('„a“ – vieta pagal dažnumą: 2–3 iš 4.');
  expect(placeReadout('a', { first: 1, last: 1 }, 4, 2)).toContain('Patenka į pusę');
  expect(placeReadout('a', { first: 4, last: 4 }, 4, 2)).toContain('nepatenka');
});

it('states the dictionary category without calling a missing form a mistake', () => {
  expect(dictionaryReadout('vilnius', 615845, 'geographic name')).toEqual({
    figure: 'Yra', text: 'Forma „vilnius“ turi DML6 įrašą (kategorija – vietovardis). JCL tekstyne ji pavartota 615845 kartus.', note: ''
  });
  expect(dictionaryReadout('nr', 1, 'not in DML6')).toMatchObject({ figure: 'Nėra', text: 'Forma „nr“ DML6 įrašo neturi. JCL tekstyne ji pavartota 1 kartą.' });
});

it('states the whole-corpus rate of a BLKT form whose slices are all withheld', () => {
  const result = { word: 'okupantai', corpus: { tokenCount: 101, ratePerMillion: 0.0254 }, documentTypes: null, periods: null } as BlktWordformResult;
  expect(blktCorpusReadout(result)).toEqual({ figure: '0,03', text: 'Visame BLKT forma „okupantai“ pavartota 101 kartą: 0,03 milijonui žodžių.', note: '' });
});
