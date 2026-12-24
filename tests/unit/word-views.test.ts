import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import type { Dataset, DatasetCatalog } from '../../src/lib/data';
import { rankWords } from '../../src/lib/analysis';
import { wordViews } from '../../src/lib/word-views';

const read = (file: string) => JSON.parse(readFileSync(`static/datasets/${file}`, 'utf8'));
const catalog: DatasetCatalog = read('catalog.json');

// The most frequent words of every published source, per view.
const expected: Record<string, Record<string, string[]>> = {
  'utka-2018-lemmatized-totals': {
    Daiktavardžiai: ['darbas', 'žmogus', 'metai', 'laikas', 'sistema'],
    Veiksmažodžiai: ['būti', 'galėti', 'turėti', 'reikėti', 'nebūti'],
    Būdvardžiai: ['didelis', 'naujas', 'svarbus', 'geras', 'įvairus']
  },
  'dadurkevicius-2020-jcl-lemmas': {
    Daiktavardžiai: ['metai', 'straipsnis', 'įstatymas', 'respublika', 'valstybė'],
    Veiksmažodžiai: ['būti', 'galėti', 'turėti', 'nustatyti', 'nebūti'],
    Būdvardžiai: ['naujas', 'didis', 'valstybinis', 'geras', 'bendras']
  },
  'petkevicius-2025-ccll-lemmas': {}
};
const labels: Record<string, string> = { Daiktavardžiai: 'Daiktavardis', Veiksmažodžiai: 'Veiksmažodis', Būdvardžiai: 'Būdvardis' };

it.each(catalog.datasets.map((entry) => [entry.id, entry] as const))('maps the views to the tagset of %s', (id, entry) => {
  const dataset: Dataset = read(entry.file);
  const views = wordViews(id);
  expect(views.length > 0).toBe(entry.hasPartOfSpeech);
  for (const view of views) expect(dataset.provenance.partOfSpeech?.labels[view.type]).toBe(labels[view.label]);
  expect(Object.fromEntries(views.map((view) => [
    view.label,
    rankWords(dataset.words.filter((word) => word.type === view.type)).slice(0, 5).map((word) => word.word)
  ]))).toEqual(expected[id]);
});

it('has no views for an unknown source', () => {
  expect(wordViews('kitas')).toEqual([]);
});
