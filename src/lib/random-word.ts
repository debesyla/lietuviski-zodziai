import type { Word } from './data';
import { normalizeWordQuery } from './word-query';

/** Entries used less often are left out of the random pick; the button's hint says so. */
export const RANDOM_WORD_MIN_FREQUENCY = 5;

// Lithuanian lowercasing only differs for a capital I, J or Į (it can keep their
// dot) and is many times slower, which shows on a list of 170 thousand entries.
export const matchKey = (value: string) => /[IJĮÌÍĨ]/.test(value) ? value.toLocaleLowerCase('lt-LT') : value.toLowerCase();

/** The first entry that is the whole query, ignoring case. */
export function findExactMatch<T extends Word>(words: T[], query: string): T | undefined {
  const key = matchKey(query);
  return key ? words.find((word) => matchKey(word.word) === key) : undefined;
}

/**
 * Entries a random pick may land on: used often enough, and the very entry that
 * `findExactMatch` returns for their word. Entries that differ only by case or
 * part of speech share one search, which opens the first, most frequent one.
 */
export function randomWordCandidates<T extends Word>(rankedWords: T[], minimumFrequency = RANDOM_WORD_MIN_FREQUENCY): T[] {
  const seen = new Set<string>();
  return rankedWords.filter((word) => {
    const key = matchKey(word.word);
    if (seen.has(key)) return false;
    seen.add(key);
    return word.frequency >= minimumFrequency && normalizeWordQuery(word.word) === word.word;
  });
}

/** Every candidate is equally likely; the word already open is not picked again. */
export function pickRandomWord<T extends Word>(candidates: T[], random: () => number = Math.random, currentWord = ''): T | undefined {
  const current = matchKey(currentWord);
  const others = candidates.filter((word) => matchKey(word.word) !== current);
  const pool = others.length > 0 ? others : candidates;
  return pool[Math.floor(random() * pool.length)];
}
