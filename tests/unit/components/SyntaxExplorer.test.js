import { render, waitFor } from '@testing-library/svelte/svelte5';
import userEvent from '@testing-library/user-event';
import { vi, beforeEach } from 'vitest';

vi.mock('../../../src/lib/syntax-context', () => ({ loadSyntaxOverview: vi.fn(), loadSyntaxContexts: vi.fn(), searchSyntaxLemmas: vi.fn() }));
import { loadSyntaxOverview, loadSyntaxContexts, searchSyntaxLemmas } from '../../../src/lib/syntax-context';
import SyntaxExplorer from '../../../src/components/SyntaxExplorer.svelte';
const lemma = name => ({ lemma: name, tokenCount: 2, headEdgeCount: 3, dependentEdgeCount: 2, rootEdgeCount: 1 });
const context = text => ({ relation: 'Atr', direction: 'head', dependentForm: 'a', dependentLemma: 'a', headForm: 'b', headLemma: 'b', sentenceText: text, genre: 'Periodika', document: 'fixture.conllu', sourceSentenceId: 's1' });

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(loadSyntaxOverview).mockResolvedValue({
    manifest: { provenance: { sourceUrl: 'https://example.test', licence: 'CC BY 4.0', citation: 'Citata' }, syntaxContext: {
      overview: { documents: 2, deliveredSentenceIds: 3, nonPunctuationRows: 10, nonPunctuationRelationLabels: 1, repositorySentenceClaim: 3 },
      exampleSelection: { maxExamplesPerLemma: 12, omittedRows: 0 }, exclusions: []
    } }, relations: [{ relation: 'Atr', count: 2 }], genres: [{ genre: 'Periodika', documents: 2, sentences: 3 }]
  });
  vi.mocked(searchSyntaxLemmas).mockResolvedValue({ matches: [lemma('kalba'), lemma('kalbėti')], total: 2 });
});

it('keeps the initial page quiet, then searches and shows only the selected lemma contexts', async () => {
  const user = userEvent.setup();
  const { getByRole, getByLabelText, queryByText } = render(SyntaxExplorer);
  await waitFor(() => expect(getByRole('button', { name: 'Ieškoti' })).toBeInTheDocument());
  expect(queryByText(/nerasta\./)).not.toBeInTheDocument();
  await user.type(getByLabelText('Lemos pradžia'), 'kalb');
  await user.click(getByRole('button', { name: 'Ieškoti' }));
  await waitFor(() => expect(getByRole('button', { name: 'kalba 2' })).toBeInTheDocument());
  expect(loadSyntaxContexts).not.toHaveBeenCalled();
  let resolveFirst;
  vi.mocked(loadSyntaxContexts).mockReturnValueOnce(new Promise(resolve => { resolveFirst = resolve; })).mockResolvedValueOnce([context('Naujas sakinys.')]);
  await user.click(getByRole('button', { name: 'kalba 2' }));
  await user.click(getByRole('button', { name: 'kalbėti 2' }));
  await waitFor(() => expect(queryByText('Naujas sakinys.')).toBeInTheDocument());
  resolveFirst([context('Pasenęs sakinys.')]);
  await waitFor(() => expect(getByRole('heading', { name: 'Sakinių kontekstai: kalbėti' })).toBeInTheDocument());
  expect(queryByText('Pasenęs sakinys.')).not.toBeInTheDocument();
});

it('reports empty searches and context failures without inventing examples', async () => {
  const user = userEvent.setup();
  vi.mocked(searchSyntaxLemmas).mockResolvedValueOnce({ matches: [], total: 0 });
  const { getByRole, getByLabelText, getByText } = render(SyntaxExplorer);
  await waitFor(() => expect(getByRole('button', { name: 'Ieškoti' })).toBeInTheDocument());
  await user.click(getByRole('button', { name: 'Ieškoti' }));
  expect(getByRole('alert')).toHaveTextContent('Įveskite bent vieną lemos raidę.');
  await user.type(getByLabelText('Lemos pradžia'), 'kalb');
  await user.click(getByRole('button', { name: 'Ieškoti' }));
  await waitFor(() => expect(getByText('Lemų, prasidedančių „kalb“, nerasta.')).toBeInTheDocument());
  await user.click(getByRole('button', { name: 'Ieškoti' }));
  await waitFor(() => expect(getByRole('button', { name: 'kalba 2' })).toBeInTheDocument());
  vi.mocked(loadSyntaxContexts).mockRejectedValueOnce(new Error('Nepavyko įkelti sakinių.'));
  await user.click(getByRole('button', { name: 'kalba 2' }));
  await waitFor(() => expect(getByRole('alert')).toHaveTextContent('Nepavyko įkelti sakinių.'));
  vi.mocked(loadSyntaxContexts).mockResolvedValueOnce([context('Pavykęs sakinys.')]);
  await user.click(getByRole('button', { name: 'Bandyti dar kartą' }));
  await waitFor(() => expect(getByText('Pavykęs sakinys.')).toBeInTheDocument());
});

it('repeats a failed lemma search on request', async () => {
  const user = userEvent.setup();
  vi.mocked(searchSyntaxLemmas).mockRejectedValueOnce(new Error('Failed to fetch'));
  const { getByRole, getByLabelText, queryByRole } = render(SyntaxExplorer);
  await waitFor(() => expect(getByRole('button', { name: 'Ieškoti' })).toBeInTheDocument());
  await user.type(getByLabelText('Lemos pradžia'), 'kalb');
  await user.click(getByRole('button', { name: 'Ieškoti' }));
  await waitFor(() => expect(getByRole('alert')).toHaveTextContent('Nepavyko įkelti lemų, prasidedančių „kalb“.'));
  await user.click(getByRole('button', { name: 'Bandyti dar kartą' }));
  await waitFor(() => expect(getByRole('button', { name: 'kalba 2' })).toBeInTheDocument());
  expect(queryByRole('alert')).not.toBeInTheDocument();
});

it('opens contexts straight away when the query is an exact lemma', async () => {
  const user = userEvent.setup();
  vi.mocked(loadSyntaxContexts).mockResolvedValueOnce([{ ...context('Lietuvių kalba gyvuoja ( dar ) .'), headForm: 'kalba' }]);
  const { container, getByRole, getByText } = render(SyntaxExplorer);
  await waitFor(() => expect(getByRole('button', { name: 'Ieškoti' })).toBeInTheDocument());
  await user.click(getByRole('button', { name: 'darbas' }));
  expect(searchSyntaxLemmas).toHaveBeenCalledWith(expect.anything(), 'darbas');
  vi.mocked(searchSyntaxLemmas).mockResolvedValueOnce({ matches: [lemma('kalba'), lemma('kalbėti')], total: 2 });
  await user.clear(getByRole('textbox', { name: 'Lemos pradžia' }));
  await user.type(getByRole('textbox', { name: 'Lemos pradžia' }), 'Kalba');
  await user.click(getByRole('button', { name: 'Ieškoti' }));
  await waitFor(() => expect(getByRole('heading', { name: 'Sakinių kontekstai: kalba' })).toBeInTheDocument());
  expect(loadSyntaxContexts).toHaveBeenCalledWith(expect.anything(), 'kalba');
  expect(getByRole('button', { name: 'kalba 2' })).toHaveAttribute('aria-pressed', 'true');
  expect(getByText('kalba', { selector: 'mark' })).toBeInTheDocument();
  expect(container.querySelector('blockquote')).toHaveTextContent(/^Lietuvių kalba gyvuoja \(dar\)\.$/);
});

it('runs the lookup from a shared ?q= link and opens an exact lemma', async () => {
  vi.mocked(loadSyntaxContexts).mockResolvedValueOnce([context('Lietuvių kalba gyvuoja .')]);
  window.history.replaceState(null, '', '/sintakse?q=kalba');
  const { getByRole } = render(SyntaxExplorer);

  await waitFor(() => expect(getByRole('heading', { name: 'Sakinių kontekstai: kalba' })).toBeInTheDocument());
  expect(searchSyntaxLemmas).toHaveBeenCalledOnce();
  expect(searchSyntaxLemmas).toHaveBeenCalledWith(expect.anything(), 'kalba');
  expect(getByRole('textbox', { name: 'Lemos pradžia' })).toHaveValue('kalba');
});

it('keeps each lookup in ?q= so it can be shared', async () => {
  const user = userEvent.setup();
  const { getByRole, getByLabelText } = render(SyntaxExplorer);

  await waitFor(() => expect(getByRole('button', { name: 'Ieškoti' })).toBeInTheDocument());
  await user.type(getByLabelText('Lemos pradžia'), 'kalb');
  await user.click(getByRole('button', { name: 'Ieškoti' }));

  expect(window.location.search).toBe('?q=kalb');
});

it('answers with whole-treebank counts that do not depend on the examples', async () => {
  const user = userEvent.setup();
  vi.mocked(searchSyntaxLemmas).mockResolvedValue({ matches: [{ lemma: 'žmogus', tokenCount: 145, headEdgeCount: 90, dependentEdgeCount: 145, rootEdgeCount: 1 }], total: 1 });
  vi.mocked(loadSyntaxContexts).mockResolvedValue([context('Vienas pavyzdys .')]);
  const { container, getByRole, queryByRole } = render(SyntaxExplorer);
  await waitFor(() => expect(getByRole('button', { name: 'žmogus' })).toBeInTheDocument());
  const status = container.querySelector('.sr-only[role="status"]');
  expect(status).toHaveTextContent('');
  await user.click(getByRole('button', { name: 'žmogus' }));
  await waitFor(() => expect(getByRole('heading', { name: 'žmogus' })).toBeInTheDocument());

  const text = 'Lema „žmogus“ ALKSNIS medyne pavartota 145 kartus: 144 kartus kaip priklausomasis žodis ir 1 kartą kaip sakinio šaknis. Kiti žodžiai nuo jos priklauso 90 kartų.';
  expect(container.querySelector('.headline-figure')).toHaveTextContent(/^145$/);
  expect(container.querySelector('.headline-text')).toHaveTextContent(text);
  expect(status).toHaveTextContent(text);
  expect(queryByRole('list', { name: 'Rastos lemos' })).not.toBeInTheDocument();
});

it('shows each sentence once with its relations, and opens a clipped one from the keyboard', async () => {
  const user = userEvent.setup();
  const words = Array.from({ length: 60 }, (_, index) => `ž${index}`);
  const long = { ...context(words.join(' ')), dependentForm: 'ž30', headForm: 'ž31' };
  vi.mocked(loadSyntaxContexts).mockResolvedValue([long, { ...long, relation: 'Sub' }, { ...context('a ir b .'), sourceSentenceId: 's2' }]);
  const { container, getByRole, getAllByRole } = render(SyntaxExplorer);
  await waitFor(() => expect(getByRole('button', { name: 'Ieškoti' })).toBeInTheDocument());
  await user.type(getByRole('textbox'), 'kalba{Enter}');
  await waitFor(() => expect(container.querySelectorAll('blockquote')).toHaveLength(2));
  expect(getByRole('list', { name: 'Ryšiai, 1 sakinys' }).children).toHaveLength(2);

  const quote = container.querySelector('blockquote');
  expect(quote).toHaveTextContent(/^\[…\] ž22 .* ž39 \[…\]$/);
  expect([...quote.querySelectorAll('mark')].map((mark) => mark.textContent)).toEqual(['ž30', 'ž31']);
  expect(getAllByRole('button', { name: /^rodyti/ })).toHaveLength(1);
  const toggle = getByRole('button', { name: 'rodyti visą (1 sakinys)' });
  toggle.focus();
  await user.keyboard('{Enter}');
  expect(quote).toHaveTextContent(words.join(' '));
  expect(toggle).toHaveFocus();
  expect(toggle).toHaveTextContent('rodyti trumpiau');
  await user.keyboard(' ');
  expect(quote).toHaveTextContent('[…]');
});
