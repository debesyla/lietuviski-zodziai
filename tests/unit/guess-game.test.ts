import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { Word } from '../../src/lib/data';
import { rankWords } from '../../src/lib/analysis';
import { wordViews } from '../../src/lib/word-views';
import {
  canPlay, correctAnswers, drawPairs, GAME_LAST_RANK, GAME_ROUNDS, gameWords, isFairPair, moreFrequent, startGame
} from '../../src/lib/guess-game';

/** A small repeatable generator (mulberry32). */
function seeded(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let value = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    value = (value + Math.imul(value ^ (value >>> 7), 61 | value)) ^ value;
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  };
}

const word = (text: string, frequency: number, type?: string): Word => ({ word: text, frequency, type });
/** 49 more frequent words, so the given ones start at place 50. */
const inBand = (words: Word[]) => [...Array.from({ length: 49 }, (_, index) => word(`dažnas${index}`, 1000, 'dkt')), ...words];

describe('gameWords', () => {
  it('keeps plain lowercase words and leaves out non-words and names', () => {
    const list = inBand([
      word('žemė', 90), word('1994', 89), word('a', 88), word('nr.', 87), word('ES', 86), word('Vilnius', 85),
      word('km', 84), word('1-as', 83), word('namas', 82)
    ]);
    expect(gameWords(list).map((item) => item.word)).toEqual(['žemė', 'namas']);
  });

  it('leaves out words with several entries, also outside the band and in another case', () => {
    const list = [word('jau', 2000), ...inBand([]).slice(1), word('jau', 90), word('rūta', 80), word('aukštas', 70), word('namas', 60), word('Rūta', 5), word('aukštas', 4)];
    expect(gameWords(list).map((item) => item.word)).toEqual(['namas']);
  });

  it('keeps only the given parts of speech', () => {
    const list = inBand([word('žemė', 90, 'dkt'), word('xix', 80, 'rom. sk'), word('imti', 70, 'vksm'), word('kažkas', 60)]);
    expect(gameWords(list, ['dkt', 'vksm']).map((item) => item.word)).toEqual(['žemė', 'imti']);
  });

  it('uses places 50 to 5000 only', () => {
    // Letters only, so every entry is a plain word.
    const name = (index: number) => `žod${[...String(index)].map((digit) => 'abcdefghij'[Number(digit)]).join('')}`;
    const list = Array.from({ length: 5100 }, (_, index) => word(name(index + 1), 6000 - index));
    const words = gameWords(list);
    expect(words[0].word).toBe(name(50));
    expect(words.at(-1)?.word).toBe(name(5000));
    expect(canPlay(list)).toBe(true);
    expect(canPlay(list.slice(0, GAME_LAST_RANK - 1))).toBe(false);
  });
});

it('accepts only a clear but not obvious difference within one part of speech', () => {
  const base = word('namas', 100, 'dkt');
  expect(isFairPair(base, word('kelias', 100, 'dkt'))).toBe(false);
  expect(isFairPair(base, word('kelias', 67, 'dkt'))).toBe(false);
  expect(isFairPair(base, word('kelias', 150, 'dkt'))).toBe(true);
  expect(isFairPair(base, word('kelias', 25, 'dkt'))).toBe(true);
  expect(isFairPair(base, word('kelias', 24, 'dkt'))).toBe(false);
  expect(isFairPair(base, word('imti', 50, 'vksm'))).toBe(false);
  expect(isFairPair(base, word('Namas', 50, 'dkt'))).toBe(false);
});

it('draws with the given random source and stops when no fair pair is left', () => {
  const words = [word('a', 100), word('b', 50), word('c', 99), word('d', 40), word('e', 1)];
  expect(drawPairs(words, () => 0).map((pair) => pair.map((item) => item.word))).toEqual([['a', 'b'], ['c', 'd']]);
  expect(drawPairs(words, () => 0.99, 1).map((pair) => pair.map((item) => item.word))).toEqual([['c', 'd']]);
  expect(words).toHaveLength(5);
  expect(drawPairs([word('a', 5), word('b', 5)], () => 0)).toEqual([]);
});

it('counts the rounds in which the more frequent word was picked', () => {
  const pairs: [Word, Word][] = [[word('a', 2), word('b', 1)], [word('c', 1), word('d', 2)]];
  expect(pairs.map(moreFrequent)).toEqual([0, 1]);
  expect(correctAnswers({ pairs, answers: [0, 0], round: 2 })).toBe(1);
  expect(correctAnswers({ pairs, answers: [], round: 0 })).toBe(0);
});

it.each([
  'utka-2018-lemmatized-totals', 'dadurkevicius-2020-jcl-lemmas', 'petkevicius-2025-ccll-lemmas'
])('always finds ten fair pairs in %s', (id) => {
  const ranked = rankWords(JSON.parse(readFileSync(`static/datasets/${id}.json`, 'utf8')).words as Word[]);
  const types = wordViews(id).map((view) => view.type);
  const pool = gameWords(ranked, types);
  expect(pool.length).toBeGreaterThan(2000);
  for (let seed = 1; seed <= 50; seed += 1) {
    const pairs = drawPairs(pool, seeded(seed));
    expect(pairs).toHaveLength(GAME_ROUNDS);
    expect(new Set(pairs.flat().map((item) => item.word)).size).toBe(GAME_ROUNDS * 2);
    for (const [first, second] of pairs) {
      expect(isFairPair(first, second)).toBe(true);
      expect(`${first.word} ${second.word}`).toMatch(/^[a-ząčęėįšųūž]{3,} [a-ząčęėįšųūž]{3,}$/);
      if (types.length > 0) expect(types).toContain(first.type);
    }
  }
  expect(startGame(ranked, types, seeded(1))).toEqual({ pairs: drawPairs(pool, seeded(1)), answers: [], round: 0 });
}, 30_000);
