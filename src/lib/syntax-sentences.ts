// Turns the bounded ALKSNIS example rows (one per relation) into one block per
// sentence. Nothing here counts anything about the source: the rows are a
// display subset, so whole-source numbers come only from the lemma index.
import type { SyntaxContextExample } from './syntax-context';

/** Sentences up to this many words are always shown whole. */
export const LONG_SENTENCE_WORDS = 40;
/** Tokens kept on each side of a highlighted word in a clipped sentence. */
const CONTEXT_TOKENS = 8;
/** A shorter gap reads better filled in than cut. */
const MINIMUM_GAP_WORDS = 4;

const closingPunctuation = /^[,.;:!?…)\]»“]+$/;
const openingPunctuation = /^[(\[«„]+$/;
const wordCharacter = /[\p{L}\p{N}]/u;

export interface SyntaxSentence {
  key: string;
  sourceSentenceId: string;
  genre: string;
  sentenceText: string;
  relations: SyntaxContextExample[];
}

export type SentencePart =
  | { gap: true }
  | { gap: false; text: string; space: boolean; related: boolean };

/** Groups by the sentence's own ID: different sentences can share one text. */
export function groupBySentence(contexts: SyntaxContextExample[]): SyntaxSentence[] {
  const sentences = new Map<string, SyntaxSentence>();
  for (const context of contexts) {
    const key = `${context.document}#${context.sourceSentenceId}`;
    const sentence = sentences.get(key);
    if (sentence) sentence.relations.push(context);
    else {
      sentences.set(key, {
        key,
        sourceSentenceId: context.sourceSentenceId,
        genre: context.genre,
        sentenceText: context.sentenceText,
        relations: [context]
      });
    }
  }
  return [...sentences.values()];
}

/** The forms to highlight. A source root has no head word, only the ROOT marker. */
function relatedForms(sentence: SyntaxSentence) {
  return new Set(sentence.relations.flatMap((relation) =>
    relation.direction === 'root' ? [relation.dependentForm] : [relation.dependentForm, relation.headForm]));
}

/**
 * The whole sentence, and a clipped version when it is long enough to need one.
 *
 * The data has no word positions, so a form that occurs more than once is
 * highlighted everywhere, and clipping keeps every highlighted word. If a form
 * cannot be found in the text, the sentence is not clipped at all.
 */
export function sentenceParts(sentence: SyntaxSentence): { full: SentencePart[]; clipped: SentencePart[] | null } {
  // Source sentences are tokenised with spaces around punctuation.
  const tokens = sentence.sentenceText.split(' ').filter(Boolean);
  const related = tokens.map(() => false);
  let allFound = true;
  for (const form of relatedForms(sentence)) {
    // A few source forms, such as "51 - 1893", hold spaces themselves.
    const words = form.split(' ').filter(Boolean);
    let found = false;
    for (let start = 0; start + words.length <= tokens.length; start += 1) {
      if (!words.every((word, offset) => tokens[start + offset] === word)) continue;
      found = true;
      related.fill(true, start, start + words.length);
    }
    allFound &&= found;
  }

  const full = tokens.map((text, index) => ({
    gap: false as const,
    text,
    space: index > 0 && !closingPunctuation.test(text) && !openingPunctuation.test(tokens[index - 1]),
    related: related[index]
  }));

  const isWord = tokens.map((token) => wordCharacter.test(token));
  if (!allFound || isWord.filter(Boolean).length <= LONG_SENTENCE_WORDS) return { full, clipped: null };

  const kept = tokens.map((_, index) =>
    related.slice(Math.max(0, index - CONTEXT_TOKENS), index + CONTEXT_TOKENS + 1).includes(true));
  const clipped: SentencePart[] = [];
  for (let index = 0; index < tokens.length;) {
    if (kept[index]) {
      clipped.push(full[index]);
      index += 1;
      continue;
    }
    let end = index;
    // A piece never starts with punctuation left over from the cut text.
    while (end < tokens.length && (!kept[end] || (!isWord[end] && !related[end] && !openingPunctuation.test(tokens[end])))) end += 1;
    if (isWord.slice(index, end).filter(Boolean).length < MINIMUM_GAP_WORDS) clipped.push(...full.slice(index, end));
    else clipped.push({ gap: true });
    index = end;
  }
  return { full, clipped: clipped.some((part) => part.gap) ? clipped : null };
}
