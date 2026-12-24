import { render, waitFor, within } from '@testing-library/svelte/svelte5';
import userEvent from '@testing-library/user-event';
import axe from 'axe-core';
import { beforeEach, expect, it, vi } from 'vitest';

vi.mock('../../../src/lib/word-cards', async (importOriginal) => {
  const actual = await importOriginal();
  return { ...actual, wordCards: actual.wordCards.map((card) => ({ ...card, load: vi.fn() })) };
});
import { WordQueryError } from '../../../src/lib/utils';
import { wordCards } from '../../../src/lib/word-cards';
import Page from '../../../src/routes/zodis/+page.svelte';

const found = (text) => ({ readout: { figure: '1', text }, slices: [{ rows: [{ label: 'Periodika', value: 1 }, { label: 'Sakytinė kalba', value: null }] }] });
const summary = (screen) => screen.getByText((_, element) => element.matches('.result > [role="status"]'));

beforeEach(() => {
  window.history.replaceState(null, '', '/zodis');
  for (const card of wordCards) card.load.mockReset().mockResolvedValue(found(`Radinys: ${card.id}`));
});

it('asks for a word and loads nothing without ?q=', async () => {
  const screen = render(Page);
  expect(screen.getByRole('button', { name: 'meilė' })).toBeInTheDocument();
  expect(screen.queryByRole('article')).not.toBeInTheDocument();
  expect(summary(screen)).toHaveTextContent(/^$/);
  for (const card of wordCards) expect(card.load).not.toHaveBeenCalled();
});

it('shows a card per source without waiting for the slowest, and sums up at the end', async () => {
  window.history.replaceState(null, '', '/zodis?q=Lietuva');
  let finish;
  wordCards[3].load.mockReturnValueOnce(new Promise((resolve) => { finish = resolve; }));
  wordCards[1].load.mockResolvedValueOnce(null);
  const screen = render(Page);

  await waitFor(() => expect(screen.getByText(`Radinys: ${wordCards[7].id}`)).toBeInTheDocument());
  expect(screen.getAllByRole('article')).toHaveLength(8);
  expect(summary(screen)).toHaveTextContent('Ieškoma „Lietuva“…');
  const absent = screen.getByRole('article', { name: 'JCL lemos (2020)' });
  expect(absent).toHaveTextContent('Neaptikta šiame šaltinyje.');
  expect(absent).toHaveTextContent('ieškoma: lema');
  expect(within(absent).getByRole('link')).toBeInTheDocument();

  finish(found('Pavėlavęs'));
  await waitFor(() => expect(summary(screen)).toHaveTextContent('„Lietuva“ rasta: 7 iš 8 duomenų rinkinių.'));
  expect(wordCards[0].load).toHaveBeenCalledWith('Lietuva');
  expect(wordCards[3].load).toHaveBeenCalledWith('lietuva');
  expect(screen.getByRole('article', { name: 'CCLL žanrų profilis' })).toHaveTextContent('ieškota „lietuva“');
  expect((await axe.run(document.body, { rules: { 'color-contrast': { enabled: false } } })).violations).toEqual([]);
});

it('retries one failed card and keeps the keyboard focus on it', async () => {
  window.history.replaceState(null, '', '/zodis?q=meil%C4%97');
  wordCards[4].load.mockRejectedValueOnce(new Error('500'));
  const user = userEvent.setup();
  const screen = render(Page);

  await waitFor(() => expect(summary(screen)).toHaveTextContent('„meilė“ rasta: 7 iš 8 duomenų rinkinių. Nepavyko įkelti: 1.'));
  await user.click(screen.getByRole('button', { name: 'Bandyti dar kartą' }));
  await waitFor(() => expect(summary(screen)).toHaveTextContent('„meilė“ rasta: 8 iš 8 duomenų rinkinių.'));
  expect(document.activeElement).toHaveTextContent('BLKT žodžio profilis');
  expect(wordCards[4].load).toHaveBeenCalledTimes(2);
  expect(wordCards[0].load).toHaveBeenCalledTimes(1);
});

it('says when a source cannot hold the word, instead of offering a retry', async () => {
  window.history.replaceState(null, '', '/zodis?q=e-knyga');
  wordCards[4].load.mockRejectedValueOnce(new WordQueryError('Įveskite vieną žodį.'));
  const screen = render(Page);
  await waitFor(() => expect(summary(screen)).toHaveTextContent('rasta: 7 iš 7'));
  expect(screen.getByRole('article', { name: 'BLKT žodžio profilis' })).toHaveTextContent('Įveskite vieną žodį.');
  expect(screen.queryByRole('button', { name: 'Bandyti dar kartą' })).not.toBeInTheDocument();
});

it('looks a phrase up only where phrases can be', async () => {
  window.history.replaceState(null, '', '/zodis?q=antra+vertus');
  const screen = render(Page);
  await waitFor(() => expect(summary(screen)).toHaveTextContent('rasta: 4 iš 4'));
  expect(wordCards[3].load).not.toHaveBeenCalled();
  expect(screen.getByRole('article', { name: 'CCLL žanrų profilis' })).toHaveTextContent('ieškoma vieno žodžio, o įvesti keli');
});

it('keeps an explicit lookup in ?q= and clears with an empty one', async () => {
  const user = userEvent.setup();
  const screen = render(Page);
  await user.click(screen.getByRole('button', { name: 'karas' }));
  expect(new URLSearchParams(window.location.search).get('q')).toBe('karas');
  await waitFor(() => expect(screen.getByRole('heading', { name: 'karas', level: 2 })).toBeInTheDocument());
  await user.clear(screen.getByLabelText('Žodis'));
  await user.click(screen.getByRole('button', { name: 'Ieškoti' }));
  expect(window.location.search).toBe('');
  expect(screen.queryByRole('article')).not.toBeInTheDocument();
});
