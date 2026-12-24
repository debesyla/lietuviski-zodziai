/** Pairs of name strings extracted from texts. The source does not say which string is the original. */

import type { CsvCell } from './download';
import { lookupKey } from './lookup-keys';
import { searchLookup, type LookupIndex, type LookupMatch } from './source-lookup';

export const FOREIGN_NAMES_ID = 'raskinis-2025-foreign-name-transliterations';

export interface NamePair {
  number: number;
  /** The string before the parentheses in the source. */
  first: string;
  /** The string inside the parentheses. */
  parenthesized: string;
  matchCount: number;
}

function pair({ number, values }: LookupMatch): NamePair {
  return {
    number,
    first: values.sourceLeftName as string,
    parenthesized: values.sourceParenthesizedName as string,
    matchCount: values.sourceMatchCount as number
  };
}

/**
 * Pairs are never merged, turned round or ranked by count. Those with the query as a
 * whole string come first, then those with a string that ends in it, each in source order.
 */
export async function searchForeignNames(index: LookupIndex, query: string) {
  const { exact, prefix, truncated } = await searchLookup(index, query, 'record');
  const term = lookupKey(query);
  const pairs = exact.map(pair);
  const isWhole = ({ first, parenthesized }: NamePair) => lookupKey(first) === term || lookupKey(parenthesized) === term;
  return { exact: [...pairs.filter(isWhole), ...pairs.filter((candidate) => !isWhole(candidate))], prefix: prefix.map(pair), truncated };
}

export const namePairCsvFields = ['Prieš skliaustus', 'Skliaustuose', 'Atitiktys šaltinyje', 'Įrašo nr. rinkinyje'];

export function namePairCsvRows(pairs: NamePair[]): CsvCell[][] {
  return pairs.map((row) => [row.first, row.parenthesized, row.matchCount, row.number]);
}
