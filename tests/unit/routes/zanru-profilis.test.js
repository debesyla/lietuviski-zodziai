import { render, waitFor } from '@testing-library/svelte/svelte5';
import userEvent from '@testing-library/user-event';
import axe from 'axe-core';
import { beforeEach, vi } from 'vitest';

const profile = {
  rate: { targetTokens: 1000000, unit: 'tokens per million source tokens' },
  sources: [
    { id: 'fiction', label: 'Grožinė literatūra', sourceTokens: 100 },
    { id: 'non-fiction', label: 'Negrožinė literatūra', sourceTokens: 200 },
    { id: 'administrative', label: 'Administraciniai tekstai', sourceTokens: 50 },
    { id: 'periodicals', label: 'Periodika', sourceTokens: 500 },
    { id: 'speech', label: 'Sakytinė kalba', sourceTokens: 10 }
  ],
  summary: { joinedWordforms: 1733157 },
  provenance: { licence: 'CC BY 4.0', sourceUrl: 'https://example.test/ccll', citation: 'Fixture citation' }
};

vi.mock('../../../src/lib/ccll-genre-profile', () => ({
  loadCcllGenreProfile: vi.fn(),
  lookupCcllGenreWord: vi.fn(),
  ratePerMillion: (loaded, result, sourceId) => {
    const source = loaded.sources.find((candidate) => candidate.id === sourceId);
    const rawCount = result.rawCounts[sourceId];
    return rawCount === null ? null : rawCount * loaded.rate.targetTokens / source.sourceTokens;
  }
}));

import { loadCcllGenreProfile, lookupCcllGenreWord } from '../../../src/lib/ccll-genre-profile';
import Page from '../../../src/routes/zanru-profilis/+page.svelte';

beforeEach(() => {
  vi.mocked(loadCcllGenreProfile).mockResolvedValue(profile);
  vi.mocked(lookupCcllGenreWord).mockResolvedValue({
    word: 'karas',
    rawCounts: { fiction: 2, 'non-fiction': null, administrative: 3, periodicals: 4, speech: 5 },
    observedGenres: 4
  });
});

it('loads only profile metadata initially and exposes a keyboard-operable, denominator-aware genre table', async () => {
  const user = userEvent.setup();
  const { getAllByRole, getByText, getByLabelText, getByRole, getAllByText } = render(Page);

  expect(getByText('Kraunama žanrų profilio suvestinė…')).toBeInTheDocument();
  await waitFor(() => expect(getByRole('button', { name: 'Ieškoti' })).toBeInTheDocument());
  expect(loadCcllGenreProfile).toHaveBeenCalledTimes(1);
  expect(lookupCcllGenreWord).not.toHaveBeenCalled();

  await user.type(getByLabelText('Tiksli žodžio forma'), 'karas');
  await user.keyboard('{Enter}');

  await waitFor(() => expect(getByRole('heading', { name: 'karas' })).toBeInTheDocument());
  expect(lookupCcllGenreWord).toHaveBeenCalledWith(profile, 'karas');
  expect(getByRole('table')).toBeInTheDocument();
  expect(getAllByText('Neaptikta')).toHaveLength(3);
  expect(getByText('100')).toBeInTheDocument();
  expect(getByRole('button', { name: 'Atsisiųsti JSON' })).toBeInTheDocument();
  expect(getByRole('button', { name: 'Atsisiųsti CSV' })).toBeInTheDocument();
  // The page asks about novels and newspapers, so the readout compares those two as well.
  expect(getAllByRole('status')[0]).toHaveTextContent('Žanre „Grožinė literatūra“ – 2,5 karto dažniau nei žanre „Periodika“.');
  expect(getByRole('heading', { name: 'karas' }).closest('section')).not.toHaveAttribute('aria-live');
  expect((await axe.run(document.body, { rules: { 'color-contrast': { enabled: false } } })).violations).toEqual([]);
});

it('makes a no-result lookup explicit instead of inventing a zero', async () => {
  vi.mocked(lookupCcllGenreWord).mockResolvedValueOnce(null);
  const user = userEvent.setup();
  const { getByLabelText, getByRole, getByText } = render(Page);

  await waitFor(() => expect(getByRole('button', { name: 'Ieškoti' })).toBeInTheDocument());
  await user.type(getByLabelText('Tiksli žodžio forma'), 'nerasta');
  await user.click(getByRole('button', { name: 'Ieškoti' }));

  await waitFor(() => expect(getByText('Forma „nerasta“ nerasta.')).toBeInTheDocument());
  expect(getByText(/nereiškia, kad jos nėra lietuvių kalboje/i)).toBeInTheDocument();
  // Another source may still have the form.
  expect(getByRole('navigation', { name: '„nerasta“ kituose šaltiniuose' })).toBeInTheDocument();
});

it('runs the lookup from a shared ?q= link', async () => {
  window.history.replaceState(null, '', '/zanru-profilis?q=karas');
  const { getByLabelText, getByRole } = render(Page);

  await waitFor(() => expect(getByRole('heading', { name: 'karas' })).toBeInTheDocument());
  expect(lookupCcllGenreWord).toHaveBeenLastCalledWith(profile, 'karas');
  expect(getByLabelText('Tiksli žodžio forma')).toHaveValue('karas');
});

it('keeps each lookup in ?q= so it can be shared', async () => {
  const user = userEvent.setup();
  const { getByRole } = render(Page);

  await waitFor(() => expect(getByRole('button', { name: 'Ieškoti' })).toBeInTheDocument());
  await user.click(getByRole('button', { name: 'meilė' }));

  expect(new URLSearchParams(window.location.search).get('q')).toBe('meilė');
});

it('asks for one word instead of looking up several', async () => {
  window.history.replaceState(null, '', '/zanru-profilis?q=Meilė+ir');
  vi.mocked(lookupCcllGenreWord).mockClear();
  const { getByLabelText, getByText, queryByRole } = render(Page);

  await waitFor(() => expect(getByText('Įveskite vieną žodį.')).toBeInTheDocument());
  expect(getByText(/„Meilė ir“ – keli žodžiai/)).toBeInTheDocument();
  expect(getByLabelText('Tiksli žodžio forma')).toHaveValue('Meilė ir');
  expect(lookupCcllGenreWord).not.toHaveBeenCalled();
  expect(queryByRole('navigation')).not.toBeInTheDocument();
});

it('forgets the lookup and ?q= when an empty query is submitted', async () => {
  window.history.replaceState(null, '', '/zanru-profilis?q=karas');
  const user = userEvent.setup();
  const { getByLabelText, getByRole, queryByRole } = render(Page);

  await waitFor(() => expect(queryByRole('heading', { name: 'karas' })).toBeInTheDocument());
  await user.clear(getByLabelText('Tiksli žodžio forma'));
  await user.click(getByRole('button', { name: 'Ieškoti' }));

  expect(window.location.search).toBe('');
  expect(queryByRole('heading', { name: 'karas' })).not.toBeInTheDocument();
});
