import { render, waitFor } from '@testing-library/svelte/svelte5';
import { vi } from 'vitest';
import { loadDataset } from '../../../src/lib/data';
import DataLoader from '../../../src/components/DataLoader.svelte';

// Mock dependencies
vi.mock('../../../src/lib/data', () => ({
  loadDataset: vi.fn()
}));

vi.mock('../../../src/lib/translations', () => ({
  t: vi.fn((key, parameters) => parameters
    ? `${key}:${Object.values(parameters).join('/')}`
    : key)
}));

vi.mock('../../../src/components/SearchBar.svelte', () => ({
  default: vi.fn(() => ({ render: () => ({ html: '<input />', css: '' }) }))
}));

vi.mock('../../../src/components/DataTable.svelte', () => ({
  default: vi.fn(() => ({ render: () => ({ html: '<table></table>', css: '' }) }))
}));

vi.mock('../../../src/components/DownloadButton.svelte', () => ({
  default: vi.fn(() => ({ render: () => ({ html: '<button></button>', css: '' }) }))
}));

describe('DataLoader', () => {
  const mockDataset = {
    schemaVersion: 1,
    id: 'test-dataset',
    title: 'Test dataset',
    author: 'Test Author',
    year: 2023,
    entryKind: 'lemma',
    provenance: {},
    summary: { sourceRows: 2, entryCount: 2, totalFrequency: 15, duplicateEntries: 0 },
    words: [
      { word: 'test', type: 'noun', frequency: 10 },
      { word: 'word', frequency: 5 }
    ]
  };

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('shows loading state initially', () => {
    loadDataset.mockImplementation(() => new Promise(() => {})); // Never resolves

    const { getByText } = render(DataLoader, { filename: 'test.json' });

    expect(getByText('loading')).toBeInTheDocument();
  });

  it('shows data on successful load', async () => {
    loadDataset.mockResolvedValue(mockDataset);

    const { queryByText } = render(DataLoader, { filename: 'test.json' });

    await waitFor(() => {
      expect(queryByText('loading')).not.toBeInTheDocument();
    });

    expect(loadDataset).toHaveBeenCalledWith('test.json');
  });

  it('shows error on load failure', async () => {
    loadDataset.mockRejectedValue(new Error('Load failed'));

    const { getByText, queryByText } = render(DataLoader, { filename: 'test.json' });

    await waitFor(() => {
      expect(queryByText('loading')).not.toBeInTheDocument();
    });

    expect(getByText('errorLoadingData.')).toBeInTheDocument();
    expect(getByText('Load failed').closest('details')).toBeInTheDocument();
  });

  it('repeats a failed load on request', async () => {
    loadDataset.mockRejectedValueOnce(new Error('Load failed')).mockResolvedValueOnce(mockDataset);
    const { getByRole, getByText, queryByRole } = render(DataLoader, { filename: 'test.json' });

    await waitFor(() => expect(getByRole('alert')).toBeInTheDocument());
    getByRole('button', { name: 'Bandyti dar kartą' }).click();

    await waitFor(() => expect(getByText('Test Author')).toBeInTheDocument());
    expect(queryByRole('alert')).not.toBeInTheDocument();
    expect(loadDataset).toHaveBeenCalledTimes(2);
  });

  it('ignores an older dataset response after the filename changes', async () => {
    const deferred = {};
    const firstDataset = { ...mockDataset, author: 'First Author' };
    const secondDataset = { ...mockDataset, author: 'Second Author' };
    loadDataset.mockImplementation((filename) => new Promise((resolve) => {
      deferred[filename] = resolve;
    }));

    const { getByText, rerender } = render(DataLoader, { filename: 'first.json' });
    await rerender({ filename: 'second.json' });

    deferred['second.json'](secondDataset);
    await waitFor(() => {
      expect(getByText('Second Author')).toBeInTheDocument();
    });

    deferred['first.json'](firstDataset);
    await Promise.resolve();
    expect(getByText('Second Author')).toBeInTheDocument();
  });

  it('clears filters when clear button is clicked', async () => {
    loadDataset.mockResolvedValue(mockDataset);

    const { getByText, getByLabelText, queryByText } = render(DataLoader, { filename: 'test.json' });

    await waitFor(() => {
      expect(queryByText('loading')).not.toBeInTheDocument();
    });

    // Set a filter by checking the type checkbox
    const nounCheckbox = getByLabelText('noun');
    nounCheckbox.click();

    // Wait for the clear button to appear
    await waitFor(() => {
      expect(getByText('clearFilters')).toBeInTheDocument();
    });

    const clearButton = getByText('clearFilters');
    clearButton.click();

    await waitFor(() => {
      expect(nounCheckbox).not.toBeChecked();
      expect(queryByText('clearFilters')).not.toBeInTheDocument();
    });
  });

  it('resets dataset-specific filters when the filename changes', async () => {
    const secondDataset = {
      ...mockDataset,
      id: 'second-dataset',
      title: 'Second dataset',
      author: 'Second Author',
      year: 2024,
      words: [{ word: 'other', type: 'verb', frequency: 20 }]
    };
    loadDataset.mockImplementation((filename) => Promise.resolve(
      filename === 'second.json' ? secondDataset : mockDataset
    ));

    const { getByLabelText, getByText, queryByText, rerender } = render(DataLoader, { filename: 'first.json' });

    await waitFor(() => {
      expect(queryByText('loading')).not.toBeInTheDocument();
    });

    getByLabelText('noun').click();
    await waitFor(() => {
      expect(getByText('clearFilters')).toBeInTheDocument();
    });

    await rerender({ filename: 'second.json' });

    await waitFor(() => {
      expect(getByText('Second Author')).toBeInTheDocument();
      expect(loadDataset).toHaveBeenCalledWith('second.json');
      expect(getByLabelText('verb')).not.toBeChecked();
    });
    expect(queryByText('clearFilters')).not.toBeInTheDocument();
  });

  it('shows bounded pagination when there is more than one page of words', async () => {
    const largeDataset = {
      ...mockDataset,
      words: Array.from({ length: 51 }, (_, i) => ({ word: `word${i}`, frequency: 100 - i }))
    };
    loadDataset.mockResolvedValue(largeDataset);

    const { getByText, queryByText } = render(DataLoader, { filename: 'test.json' });

    await waitFor(() => {
      expect(queryByText('loading')).not.toBeInTheDocument();
    });

    expect(getByText('nextPage')).toBeInTheDocument();
    expect(getByText('pageOf:1/3')).toBeInTheDocument();
  });

  it('does not show pagination when the words fit on one page', async () => {
    loadDataset.mockResolvedValue(mockDataset); // 2 words

    const { queryByText } = render(DataLoader, { filename: 'test.json' });

    await waitFor(() => {
      expect(queryByText('loading')).not.toBeInTheDocument();
    });

    expect(queryByText('nextPage')).not.toBeInTheDocument();
  });

  it('shows a table empty state when no active results remain', async () => {
    loadDataset.mockResolvedValue({ ...mockDataset, words: [] });

    const { container, queryByText } = render(DataLoader, { filename: 'test.json' });

    await waitFor(() => {
      expect(queryByText('loading')).not.toBeInTheDocument();
    });

    expect(container.querySelector('.empty-state')).toHaveTextContent('noMatchingWords');
  });

  it('moves to the next bounded result page', async () => {
    const largeDataset = {
      ...mockDataset,
      words: Array.from({ length: 51 }, (_, i) => ({ word: `word${i}`, frequency: 100 - i }))
    };
    loadDataset.mockResolvedValue(largeDataset);

    const { getByText, queryByText } = render(DataLoader, { filename: 'test.json' });

    await waitFor(() => {
      expect(queryByText('loading')).not.toBeInTheDocument();
    });

    const nextButton = getByText('nextPage');
    nextButton.click();

    await waitFor(() => {
      expect(getByText('pageOf:2/3')).toBeInTheDocument();
      expect(getByText('previousPage')).toBeInTheDocument();
    });
  });

  describe('views and the random word', () => {
    const source = {
      ...mockDataset,
      id: 'utka-2018-lemmatized-totals',
      provenance: { partOfSpeech: { name: 'Test', labels: { bdv: 'Būdvardis', dkt: 'Daiktavardis', vksm: 'Veiksmažodis' } } },
      words: [
        { word: 'būti', type: 'vksm', frequency: 50 },
        { word: 'darbas', type: 'dkt', frequency: 20 },
        { word: 'naujas', type: 'bdv', frequency: 10 },
        { word: 'retas', type: 'bdv', frequency: 4 }
      ]
    };
    const topWords = (container) => [...container.querySelectorAll('[role="listitem"]')].map((item) => item.getAttribute('aria-label') ?? item.textContent);

    it('keeps the view buttons and the part-of-speech checkboxes in step', async () => {
      loadDataset.mockResolvedValue(source);
      const { container, findByRole, getByRole, getByLabelText } = render(DataLoader, { filename: 'test.json' });
      const nouns = await findByRole('button', { name: 'Daiktavardžiai' });
      const verbs = getByRole('button', { name: 'Veiksmažodžiai' });
      const nounBox = getByLabelText('Daiktavardis (dkt)');
      const verbBox = getByLabelText('Veiksmažodis (vksm)');
      const pressed = () => [nouns, verbs].map((button) => button.getAttribute('aria-pressed'));
      expect(pressed()).toEqual(['false', 'false']);

      nouns.click();
      await waitFor(() => expect(pressed()).toEqual(['true', 'false']));
      expect(nounBox).toBeChecked();
      expect(topWords(container)[0]).toContain('darbas');

      verbs.click();
      await waitFor(() => expect(pressed()).toEqual(['false', 'true']));
      expect(nounBox).not.toBeChecked();
      expect(verbBox).toBeChecked();

      // Two parts of speech are no single view.
      nounBox.click();
      await waitFor(() => expect(pressed()).toEqual(['false', 'false']));
      verbBox.click();
      await waitFor(() => expect(pressed()).toEqual(['true', 'false']));

      nouns.click();
      await waitFor(() => expect(pressed()).toEqual(['false', 'false']));
      expect(nounBox).not.toBeChecked();
    });

    it('resets the view with the source and hides the buttons without parts of speech', async () => {
      loadDataset.mockImplementation((filename) => Promise.resolve(filename === 'plain.json'
        ? { ...mockDataset, id: 'petkevicius-2025-ccll-lemmas', words: [{ word: 'ir', frequency: 9 }] }
        : source));
      const { findByRole, queryByRole, getByText, rerender } = render(DataLoader, { filename: 'test.json' });
      (await findByRole('button', { name: 'Daiktavardžiai' })).click();
      await rerender({ filename: 'plain.json' });
      await waitFor(() => expect(getByText('showingResults:1/1/1')).toBeInTheDocument());
      expect(queryByRole('button', { name: 'Daiktavardžiai' })).toBeNull();
      await rerender({ filename: 'test.json' });
      expect(await findByRole('button', { name: 'Daiktavardžiai' })).toHaveAttribute('aria-pressed', 'false');
    });

    it('keeps the pressed view reachable when it hides every match', async () => {
      loadDataset.mockResolvedValue(source);
      const { findByRole, getByRole, container } = render(DataLoader, { filename: 'test.json', searchQuery: 'darbas' });
      const verbs = await findByRole('button', { name: 'Veiksmažodžiai' });
      verbs.click();
      await waitFor(() => expect(container.querySelector('.empty-state')).toBeInTheDocument());
      expect(getByRole('button', { name: 'Veiksmažodžiai' })).toBe(verbs);
      expect(container.querySelector('svg')).toBeNull();
      verbs.click();
      await waitFor(() => expect(container.querySelector('.empty-state')).toBeNull());
    });

    it('searches for a random word, announces it and drops a filter that would hide it', async () => {
      loadDataset.mockResolvedValue(source);
      const onsearch = vi.fn();
      let value = 0.99;
      const { findByRole, getByRole, getByText, getByLabelText } = render(DataLoader, { filename: 'test.json', onsearch, random: () => value });
      const nouns = await findByRole('button', { name: 'Daiktavardžiai' });
      const button = getByRole('button', { name: 'Atsitiktinis žodis' });
      expect(button).toHaveAccessibleDescription('iš pavartotų bent 5 kartus');
      nouns.click();
      await waitFor(() => expect(nouns).toHaveAttribute('aria-pressed', 'true'));

      // "retas" has 4 uses, so the last candidate is "naujas".
      button.click();
      expect(onsearch).toHaveBeenLastCalledWith('naujas');
      await waitFor(() => expect(getByText(/^„naujas“ – vieta pagal dažnumą: 3 iš 4\./)).toHaveAttribute('role', 'status'));
      expect(getByLabelText('Daiktavardis (dkt)')).not.toBeChecked();

      // A filter that already shows the word stays.
      getByRole('button', { name: 'Veiksmažodžiai' }).click();
      value = 0;
      await waitFor(() => expect(getByLabelText('Veiksmažodis (vksm)')).toBeChecked());
      button.click();
      await waitFor(() => expect(getByText(/^„būti“ – vieta/)).toBeInTheDocument());
      expect(getByLabelText('Veiksmažodis (vksm)')).toBeChecked();
      expect(onsearch).toHaveBeenCalledTimes(2);
    });

    it('offers no random word when no entry is used often enough', async () => {
      loadDataset.mockResolvedValue({ ...source, words: [{ word: 'retas', type: 'bdv', frequency: 4 }] });
      const { findByRole, getByRole } = render(DataLoader, { filename: 'test.json' });
      await findByRole('button', { name: 'Daiktavardžiai' });
      expect(getByRole('button', { name: 'Atsitiktinis žodis' })).toBeDisabled();
    });
  });
});
