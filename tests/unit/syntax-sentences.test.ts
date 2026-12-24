import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { syntaxReadout, type LemmaCounts } from '../../src/lib/readout';
import type { SyntaxContextExample } from '../../src/lib/syntax-context';
import { groupBySentence, LONG_SENTENCE_WORDS, sentenceParts, type SentencePart } from '../../src/lib/syntax-sentences';

const views = 'static/data-products/rimkute-2019-alksnis-syntactic-context/views';

/** Every published record of a view, straight from the reviewed product. */
function publishedRows<T>(view: string): T[] {
  const index = JSON.parse(readFileSync(`${views}/${view}/index.json`, 'utf8'));
  return index.chunks.flatMap((chunk: { file: string }) =>
    JSON.parse(readFileSync(`${views}/${view}/${chunk.file}`, 'utf8')).records.map((record: unknown[]) =>
      Object.fromEntries(index.fields.map((field: { id: string }, position: number) => [field.id, record[position]]))));
}

function example(values: Partial<SyntaxContextExample>): SyntaxContextExample {
  return {
    lemma: 'a', direction: 'dependent', relation: 'Atr', dependentLemma: 'a', dependentForm: 'a',
    headLemma: 'b', headForm: 'b', genreId: 'g', genre: 'G', document: 'd.conllu',
    sourceSentenceId: 's1', sentenceText: 'a b .', ...values
  };
}

const parts = (values: Partial<SyntaxContextExample>) => sentenceParts(groupBySentence([example(values)])[0]);
const marked = (list: SentencePart[]) => list.flatMap((part) => (!part.gap && part.related ? [part.text] : []));
const numbered = (count: number) => Array.from({ length: count }, (_, index) => `ž${index}`);

describe('syntax headline', () => {
  const counts = (tokenCount: number, rootEdgeCount: number, headEdgeCount: number): LemmaCounts =>
    ({ lemma: 'x', tokenCount, dependentEdgeCount: tokenCount, rootEdgeCount, headEdgeCount });

  it('words every combination of roles without a zero count', () => {
    expect(syntaxReadout(counts(5, 2, 7))).toEqual({
      figure: '5',
      text: 'Lema „x“ ALKSNIS medyne pavartota 5 kartus: 3 kartus kaip priklausomasis žodis ir 2 kartus kaip sakinio šaknis. Kiti žodžiai nuo jos priklauso 7 kartus.'
    });
    expect(syntaxReadout(counts(10, 0, 1)).text).toBe('Lema „x“ ALKSNIS medyne pavartota 10 kartų, visada kaip priklausomasis žodis. Kitas žodis nuo jos priklauso 1 kartą.');
    expect(syntaxReadout(counts(1, 0, 0)).text).toBe('Lema „x“ ALKSNIS medyne pavartota 1 kartą, kaip priklausomasis žodis. Nuo jos priklausančių žodžių neaptikta.');
    expect(syntaxReadout(counts(1, 1, 0)).text).toContain('pavartota 1 kartą, kaip sakinio šaknis.');
  });

  it('holds for every published lemma: roots are counted among the dependents, and both add up to the occurrences', () => {
    const lemmas = publishedRows<LemmaCounts>('lemmas-by-source-order');
    expect(lemmas.length).toBeGreaterThan(8000);
    expect(lemmas.filter((row) => row.dependentEdgeCount !== row.tokenCount || row.rootEdgeCount > row.tokenCount)).toEqual([]);
    // The index covers the complete treebank: its totals are the source's own totals.
    const { overview } = JSON.parse(readFileSync(`${views}/../manifest.json`, 'utf8')).syntaxContext;
    const total = (field: 'tokenCount' | 'rootEdgeCount') => lemmas.reduce((sum, row) => sum + row[field], 0);
    expect(total('tokenCount')).toBe(overview.nonPunctuationRows);
    expect(total('rootEdgeCount')).toBe(overview.nonPunctuationRootRows);
    const word = lemmas.find((row) => row.lemma === 'žmogus');
    expect(word).toEqual({ lemma: 'žmogus', tokenCount: 145, headEdgeCount: 90, dependentEdgeCount: 145, rootEdgeCount: 1 });
  });
});

describe('sentence blocks', () => {
  it('groups relations by sentence ID and keeps equal texts of different sentences apart', () => {
    const grouped = groupBySentence([
      example({ relation: 'Sub' }), example({ sourceSentenceId: 's2' }), example({ relation: 'Obj' })
    ]);
    expect(grouped.map((sentence) => [sentence.sourceSentenceId, sentence.relations.map((row) => row.relation)]))
      .toEqual([['s1', ['Sub', 'Obj']], ['s2', ['Atr']]]);
  });

  it('clips only sentences over the limit', () => {
    const short = numbered(LONG_SENTENCE_WORDS);
    expect(parts({ sentenceText: [...short, '.'].join(' '), dependentForm: 'ž0', headForm: 'ž1' }).clipped).toBeNull();
    expect(parts({ sentenceText: [...short, 'dar', '.'].join(' '), dependentForm: 'ž0', headForm: 'ž1' }).clipped).not.toBeNull();
  });

  it('keeps both words of a distant pair, every repeat of a form, and forms with spaces', () => {
    const words = numbered(100);
    words[50] = 'ž2';
    words.splice(97, 1, '51', '-', '1893');
    const { clipped } = parts({ sentenceText: words.join(' '), dependentForm: 'ž2', headForm: '51 - 1893' });
    expect(marked(clipped ?? [])).toEqual(['ž2', 'ž2', '51', '-', '1893']);
    expect(clipped?.filter((part) => part.gap)).toHaveLength(2);
  });

  it('marks no head word for a source root, and does not clip when a form is missing from the text', () => {
    expect(marked(parts({ sentenceText: 'ROOT a', direction: 'root', headForm: 'ROOT' }).full)).toEqual(['a']);
    expect(parts({ sentenceText: numbered(90).join(' '), dependentForm: 'ž1', headForm: 'nėra' }).clipped).toBeNull();
  });

  it('never hides a highlighted word in any published example', () => {
    const byLemma = new Map<string, SyntaxContextExample[]>();
    for (const row of publishedRows<SyntaxContextExample>('sentence-contexts-by-lemma')) {
      byLemma.set(row.lemma, [...(byLemma.get(row.lemma) ?? []), row]);
    }
    let clippedCount = 0;
    const broken: string[] = [];
    for (const rows of byLemma.values()) {
      for (const sentence of groupBySentence(rows)) {
        const { full, clipped } = sentenceParts(sentence);
        const highlighted = marked(full).join(' ');
        const forms = sentence.relations.flatMap((row) => row.direction === 'root' ? [row.dependentForm] : [row.dependentForm, row.headForm]);
        if (forms.some((form) => !form.split(' ').every((word) => marked(full).includes(word)))) broken.push(sentence.key);
        if (!clipped) continue;
        clippedCount += 1;
        if (marked(clipped).join(' ') !== highlighted) broken.push(sentence.key);
      }
    }
    expect(broken).toEqual([]);
    expect(clippedCount).toBeGreaterThan(1000);
  });
});
