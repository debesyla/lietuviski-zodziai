import { render, waitFor } from '@testing-library/svelte/svelte5';
import userEvent from '@testing-library/user-event';
import { beforeEach, vi } from 'vitest';
import axe from 'axe-core';

const profile = {
  contrast: {
    minimumRate: 100,
    targetTokens: 100000000,
    pairs: [{ id: 'media-vs-ccll2', label: 'Media / CCLL2', numeratorSource: 'media', denominatorSource: 'ccll2' }]
  },
  delivery: { maxSourceRowsPerWord: 2 },
  sources: [
    { id: 'ccll2', label: 'CCLL2', tokenField: { normalization: { sourceTokens: 162000000 } } },
    { id: 'media', label: 'Karo žiniasklaida', tokenField: { normalization: { sourceTokens: 36000000 } } },
    { id: 'social', label: 'Socialiniai tinklai', tokenField: { normalization: { sourceTokens: 2000000 } } }
  ],
  summary: { uniqueNormalizedWordForms: 2264668 },
  provenance: { licence: 'CC BY 4.0', sourceUrl: 'https://example.test/source', citation: 'Fixture citation' }
};

vi.mock('../../../src/lib/war-contrast', () => ({
  contrastPair: (loaded, id) => loaded.contrast.pairs.find((pair) => pair.id === id) ?? null,
  loadWarContrastProfile: vi.fn(),
  logRatioForPair: vi.fn(() => 2),
  lookupWarContrastWord: vi.fn()
}));

import { loadWarContrastProfile, logRatioForPair, lookupWarContrastWord } from '../../../src/lib/war-contrast';
import Page from '../../../src/routes/karo-zodziu-palyginimas/+page.svelte';

beforeEach(() => {
  vi.mocked(loadWarContrastProfile).mockResolvedValue(profile);
  vi.mocked(lookupWarContrastWord).mockResolvedValue({
    word: 'KARAS',
    normalizedWord: 'KARAS',
    sourceRows: [12],
    metrics: {
      ccll2: { tokenCount: 200, documentCount: 50 },
      media: { tokenCount: 800, documentCount: 200 },
      social: { tokenCount: null, documentCount: null }
    }
  });
});

it('loads only the lookup profile initially and exposes a keyboard-operable comparison table', async () => {
  const user = userEvent.setup();
  const { getByText, getByLabelText, getByRole, getAllByRole, getAllByText } = render(Page);

  expect(getByText('Kraunama paieškos suvestinė…')).toBeInTheDocument();
  await waitFor(() => expect(getByRole('button', { name: 'Palyginti' })).toBeInTheDocument());
  expect(loadWarContrastProfile).toHaveBeenCalledTimes(1);
  expect(lookupWarContrastWord).not.toHaveBeenCalled();

  await user.type(getByLabelText('Žodžio forma'), 'karas');
  await user.click(getByRole('button', { name: 'Palyginti' }));

  await waitFor(() => expect(getByRole('heading', { name: 'karas' })).toBeInTheDocument());
  expect(lookupWarContrastWord).toHaveBeenCalledWith(profile, 'karas');
  expect(getAllByRole('table')).toHaveLength(1);
  expect(getAllByText('Neaptikta')).toHaveLength(3);
  expect(getAllByText('4 kartus dažniau').length).toBeGreaterThan(0);
  // The headline restates the strongest contrast with both sources named.
  expect(getByText('4×')).toBeInTheDocument();
  // The same sentence is the short screen-reader status, so the whole result is not read out.
  const sentences = getAllByText(/^Šaltinyje „Karo žiniasklaida“ forma „karas“ pavartota 4 kartus dažniau nei šaltinyje „CCLL2“\.$/);
  expect(sentences).toHaveLength(2);
  expect(getAllByRole('status')[0]).toHaveTextContent('Šaltinyje „Karo žiniasklaida“ forma „karas“ pavartota 4 kartus dažniau nei šaltinyje „CCLL2“.');
  expect(getByRole('heading', { name: 'karas' }).closest('section')).not.toHaveAttribute('aria-live');
  expect(getByRole('button', { name: 'Atsisiųsti CSV' })).toBeInTheDocument();
  expect(getByRole('button', { name: 'Atsisiųsti JSON' })).toBeInTheDocument();
  expect(getByText('(+2 log₂)')).toBeInTheDocument();
  expect((await axe.run(document.body, { rules: { 'color-contrast': { enabled: false } } })).violations).toEqual([]);
});

it('says the form was not observed in CCLL2 instead of comparing only the wartime sources', async () => {
  vi.mocked(logRatioForPair).mockImplementation(() => null);
  vi.mocked(lookupWarContrastWord).mockResolvedValueOnce({
    word: 'DRONAS',
    normalizedWord: 'DRONAS',
    sourceRows: [3],
    metrics: {
      ccll2: { tokenCount: null, documentCount: null },
      media: { tokenCount: 2548, documentCount: 900 },
      social: { tokenCount: 3813, documentCount: 1200 }
    }
  });
  try {
    window.history.replaceState(null, '', '/karo-zodziu-palyginimas?q=dronas');
    const { getAllByRole, getByRole, getByText } = render(Page);

    await waitFor(() => expect(getByRole('heading', { name: 'dronas' })).toBeInTheDocument());
    expect(getByText('3813', { selector: '.headline-figure' })).toBeInTheDocument();
    expect(getAllByRole('status')[0]).toHaveTextContent('Šaltinyje „CCLL2“ forma „dronas“ neaptikta, o šaltinyje „Socialiniai tinklai“ – 3813 pavartojimų 100 mln. žodžių.');
  } finally {
    vi.mocked(logRatioForPair).mockImplementation(() => 2);
  }
});

it('makes the absent-data state explicit instead of presenting it as zero', async () => {
  vi.mocked(lookupWarContrastWord).mockResolvedValueOnce(null);
  const user = userEvent.setup();
  const { getByLabelText, getByRole, getByText } = render(Page);

  await waitFor(() => expect(getByRole('button', { name: 'Palyginti' })).toBeInTheDocument());
  await user.type(getByLabelText('Žodžio forma'), 'nerasta');
  await user.click(getByRole('button', { name: 'Palyginti' }));

  await waitFor(() => expect(getByText('Forma „nerasta“ nerasta.')).toBeInTheDocument());
  expect(getByText(/nereiškia, kad žodžio nėra lietuvių kalboje/i)).toBeInTheDocument();
  // Another source may still have the form.
  expect(getByRole('navigation', { name: '„nerasta“ kituose šaltiniuose' })).toBeInTheDocument();
});

it('runs the lookup from a shared ?q= link', async () => {
  window.history.replaceState(null, '', '/karo-zodziu-palyginimas?q=karas');
  const { getByLabelText, getByRole } = render(Page);

  await waitFor(() => expect(getByRole('heading', { name: 'karas' })).toBeInTheDocument());
  expect(lookupWarContrastWord).toHaveBeenLastCalledWith(profile, 'karas');
  expect(getByLabelText('Žodžio forma')).toHaveValue('karas');
});

it('keeps each lookup in ?q= under the page path', async () => {
  const user = userEvent.setup();
  window.history.replaceState(null, '', '/lietuviski-zodziai/karo-zodziu-palyginimas');
  const { getByLabelText, getByRole } = render(Page);

  await waitFor(() => expect(getByRole('button', { name: 'Palyginti' })).toBeInTheDocument());
  await user.type(getByLabelText('Žodžio forma'), ' okupantai ');
  await user.click(getByRole('button', { name: 'Palyginti' }));

  expect(window.location.pathname).toBe('/lietuviski-zodziai/karo-zodziu-palyginimas');
  expect(window.location.search).toBe('?q=okupantai');
});

it('asks for one word instead of looking up several', async () => {
  window.history.replaceState(null, '', '/karo-zodziu-palyginimas?q=Meilė+ir');
  vi.mocked(lookupWarContrastWord).mockClear();
  const { getByLabelText, getByText, queryByRole } = render(Page);

  await waitFor(() => expect(getByText('Įveskite vieną žodį.')).toBeInTheDocument());
  expect(getByText(/„Meilė ir“ – keli žodžiai/)).toBeInTheDocument();
  expect(getByLabelText('Žodžio forma')).toHaveValue('Meilė ir');
  expect(lookupWarContrastWord).not.toHaveBeenCalled();
  expect(queryByRole('navigation')).not.toBeInTheDocument();
});

it('forgets the lookup and ?q= when an empty query is submitted', async () => {
  window.history.replaceState(null, '', '/karo-zodziu-palyginimas?q=karas');
  const user = userEvent.setup();
  const { getByLabelText, getByRole, queryByRole } = render(Page);

  await waitFor(() => expect(queryByRole('heading', { name: 'karas' })).toBeInTheDocument());
  await user.clear(getByLabelText('Žodžio forma'));
  await user.click(getByRole('button', { name: 'Palyginti' }));

  expect(window.location.search).toBe('');
  expect(queryByRole('heading', { name: 'karas' })).not.toBeInTheDocument();
});
