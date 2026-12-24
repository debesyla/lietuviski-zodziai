import type { Word } from './data';
import { matchKey } from './random-word';

/*
 * The rule for a fair „Kuris dažnesnis?“ pair. Both words come from one source and
 * therefore share its unit and denominator; a pair never crosses sources.
 *
 * - Places 50–5000 of the whole source: below the function words everybody
 *   guesses, above the words too rare to have a feel for.
 * - Only plain lowercase words of three or more letters. This leaves out numbers,
 *   single letters, abbreviations, acronyms and proper names.
 * - Only words with a single entry in the source. „aukštas“ is both a noun and an
 *   adjective with separate counts, and the game shows no way to tell them apart.
 * - Where the source has parts of speech, both words share one of the given codes.
 * - The more frequent word is used 1.5 to 4 times as often: never a tie, seldom a
 *   coin toss, seldom obvious.
 * - A word appears once per game.
 */
export const GAME_ROUNDS = 10;
export const GAME_FIRST_RANK = 50;
export const GAME_LAST_RANK = 5000;
export const GAME_MIN_RATIO = 1.5;
export const GAME_MAX_RATIO = 4;

export type GamePair = [Word, Word];

export interface GuessGame {
  pairs: GamePair[];
  /** The word picked in each answered round, by its index in the pair. */
  answers: number[];
  /** The round on screen; equal to the number of pairs once the summary shows. */
  round: number;
}

const plainWord = /^\p{Ll}{3,}$/u;

/** Whether the source reaches the last place of the game's band. */
export function canPlay(rankedWords: Word[]): boolean {
  return rankedWords.length >= GAME_LAST_RANK;
}

/**
 * The words a game may use. `types` are the part-of-speech codes to keep; a source
 * without parts of speech passes none.
 */
export function gameWords(rankedWords: Word[], types: string[] = []): Word[] {
  const band = rankedWords.slice(GAME_FIRST_RANK - 1, GAME_LAST_RANK).filter((word) =>
    plainWord.test(word.word) && (types.length === 0 || (word.type !== undefined && types.includes(word.type))));
  const entries = new Map(band.map((word) => [word.word, 0]));
  for (const word of rankedWords) {
    const key = matchKey(word.word);
    const count = entries.get(key);
    if (count !== undefined) entries.set(key, count + 1);
  }
  return band.filter((word) => entries.get(word.word) === 1);
}

export function isFairPair(a: Word, b: Word): boolean {
  if (a.type !== b.type || matchKey(a.word) === matchKey(b.word)) return false;
  const ratio = Math.max(a.frequency, b.frequency) / Math.min(a.frequency, b.frequency);
  return ratio >= GAME_MIN_RATIO && ratio <= GAME_MAX_RATIO;
}

/** Draws the pairs of one game; fewer than `rounds` only when the words run out. */
export function drawPairs(words: Word[], random: () => number = Math.random, rounds = GAME_ROUNDS): GamePair[] {
  const pool = [...words];
  const take = (word: Word) => pool.splice(pool.indexOf(word), 1);
  const pick = (from: Word[]) => from[Math.floor(random() * from.length)];
  const pairs: GamePair[] = [];
  while (pairs.length < rounds && pool.length > 1) {
    const word = pick(pool);
    take(word);
    const partner = pick(pool.filter((other) => isFairPair(word, other)));
    if (!partner) continue;
    take(partner);
    pairs.push(random() < 0.5 ? [word, partner] : [partner, word]);
  }
  return pairs;
}

export function startGame(rankedWords: Word[], types: string[] = [], random: () => number = Math.random): GuessGame {
  return { pairs: drawPairs(gameWords(rankedWords, types), random), answers: [], round: 0 };
}

/** The index of the pair's more frequent word. */
export function moreFrequent([first, second]: GamePair): number {
  return first.frequency > second.frequency ? 0 : 1;
}

export function correctAnswers(game: GuessGame): number {
  return game.answers.filter((answer, round) => answer === moreFrequent(game.pairs[round])).length;
}
