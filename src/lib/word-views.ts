export interface WordView {
  /** The source's own part-of-speech code. */
  type: string;
  label: string;
}

const viewLabels = { noun: 'Daiktavardžiai', verb: 'Veiksmažodžiai', adjective: 'Būdvardžiai' } as const;

// Each source has its own tagset, so every source names its own codes; they are
// never merged. Proper nouns have separate codes in both sources and stay out.
const viewCodes: Record<string, Record<keyof typeof viewLabels, string>> = {
  'utka-2018-lemmatized-totals': { noun: 'dkt', verb: 'vksm', adjective: 'bdv' },
  'dadurkevicius-2020-jcl-lemmas': { noun: 'N', verb: 'V', adjective: 'A' }
};

/** One-click part-of-speech views of a source; empty when it has no part of speech. */
export function wordViews(datasetId: string): WordView[] {
  const codes = viewCodes[datasetId];
  if (!codes) return [];
  return (Object.keys(viewLabels) as (keyof typeof viewLabels)[])
    .map((view) => ({ type: codes[view], label: viewLabels[view] }));
}
