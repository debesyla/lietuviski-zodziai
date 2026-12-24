import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import type { Word } from '../../src/lib/data';
import { rankWords } from '../../src/lib/analysis';
import { filterWords } from '../../src/lib/utils';
import { normalizeWordQuery } from '../../src/lib/word-query';
import { findExactMatch, pickRandomWord, randomWordCandidates } from '../../src/lib/random-word';

const words = rankWords([
  { word: 'ne', type: 'dll', frequency: 90 },
  { word: 'namas', type: 'dkt', frequency: 40 },
  { word: 'Ne', type: 'sutr', frequency: 30 },
  { word: 'ne', type: 'jst', frequency: 20 },
  { word: 'nama\u0303s', type: 'dkt', frequency: 10 },
  { word: 'medis', type: 'dkt', frequency: 5 },
  { word: 'retas', type: 'bdv', frequency: 4 },
  { word: 'kartinis', type: 'bdv', frequency: 1 }
]);

it('offers entries used at least 5 times, once per searchable word', () => {
  // The decomposed "ã" has a composed form, which the search would look for instead.
  expect(randomWordCandidates(words).map((word) => `${word.word}/${word.type}`)).toEqual(['ne/dll', 'namas/dkt', 'medis/dkt']);
  expect(randomWordCandidates(words, 91)).toEqual([]);
});

it('picks uniformly with the given random source and skips the open word', () => {
  const candidates = randomWordCandidates(words);
  expect(pickRandomWord(candidates, () => 0)?.word).toBe('ne');
  expect(pickRandomWord(candidates, () => 0.5)?.word).toBe('namas');
  expect(pickRandomWord(candidates, () => 0.999999)?.word).toBe('medis');
  expect(pickRandomWord(candidates, () => 0, 'NE')?.word).toBe('namas');
  expect(pickRandomWord(candidates.slice(0, 1), () => 0.5, 'ne')?.word).toBe('ne');
  expect(pickRandomWord([], () => 0)).toBeUndefined();
});

it.each([
  'utka-2018-lemmatized-totals', 'dadurkevicius-2020-jcl-lemmas', 'petkevicius-2025-ccll-lemmas'
])('only offers entries of %s that a search opens as an exact match', (id) => {
  const ranked = rankWords(JSON.parse(readFileSync(`static/datasets/${id}.json`, 'utf8')).words as Word[]);
  const candidates = randomWordCandidates(ranked);
  expect(candidates.length).toBeGreaterThan(10_000);
  const step = Math.floor(candidates.length / 40);
  for (let index = 0; index < candidates.length; index += step) {
    const query = normalizeWordQuery(candidates[index].word);
    expect(findExactMatch(filterWords(ranked, query), query)).toBe(candidates[index]);
  }
}, 30_000);
