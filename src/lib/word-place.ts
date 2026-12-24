import { formatNumber } from './utils';

/** Words used equally often share their places, so a place can be a range. */
export type Places = { first: number; last: number };

export function tiedPlaces(words: { frequency: number }[], frequency: number): Places {
  let first = 1;
  let last = 0;
  for (const word of words) {
    if (word.frequency > frequency) first++;
    if (word.frequency >= frequency) last++;
  }
  return { first, last };
}

/** "523", or "25398–41977" for a tie. */
export function formatPlaces({ first, last }: Places) {
  return first === last ? formatNumber(first) : `${formatNumber(first)}–${formatNumber(last)}`;
}

/**
 * A word's place in one frequency list. `halfCoverageEntries` is how many top
 * words make up half of that list's uses; a tie across that edge gets no verdict.
 */
export function placeReadout(word: string, places: Places, entryCount: number, halfCoverageEntries: number | null) {
  let text = `„${word}“ – vieta pagal dažnumą: ${formatPlaces(places)} iš ${formatNumber(entryCount)}.`;
  if (halfCoverageEntries !== null) {
    if (places.last <= halfCoverageEntries) text += ' Patenka į pusę pavartojimų sudarančių žodžių sąrašą.';
    else if (places.first > halfCoverageEntries) text += ' Į pusę pavartojimų sudarančių žodžių sąrašą nepatenka.';
  }
  return text;
}
