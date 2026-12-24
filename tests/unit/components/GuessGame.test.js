import axe from 'axe-core';
import { fireEvent, render, waitFor } from '@testing-library/svelte/svelte5';
import { expect, it } from 'vitest';
import GuessGame from '../../../src/components/GuessGame.svelte';

const name = (index) => `žod${[...String(index)].map((digit) => 'abcdefghij'[Number(digit)]).join('')}`;
// Place 50 has 20000 uses; each next place has a little fewer.
const words = Array.from({ length: 5000 }, (_, index) => ({ word: name(index), frequency: Math.round(1_000_000 / (index + 1)), rank: index + 1 }));
const props = { words, source: 'Bandomasis šaltinis (2020)', lemmas: true, random: () => 0 };

it('plays ten rounds, announces each answer and starts again', async () => {
  const { container, getByRole, queryByRole, getByText } = render(GuessGame, props);
  const status = getByRole('status');
  expect(status).toHaveTextContent('');
  expect(getByText(/^Žodžiai čia yra lemos/)).toBeInTheDocument();
  getByRole('button', { name: 'Pradėti žaidimą' }).click();

  let correct = 0;
  for (let round = 1; round <= 10; round += 1) {
    await waitFor(() => expect(getByText(`Pora ${round} iš 10: kuris žodis dažnesnis?`)).toHaveFocus());
    expect(status).toHaveTextContent('');
    const choices = [...container.querySelectorAll('.choices button')];
    expect(choices).toHaveLength(2);
    // No count before the answer.
    expect(container.textContent).not.toContain('Pavartojimai');
    const [first, second] = choices.map((button) => words.find((word) => word.word === button.textContent));
    // Always the first word: random() = 0 shows the more frequent one first.
    choices[0].click();
    const action = await waitFor(() => getByRole('button', { name: round < 10 ? 'Kita pora' : 'Rodyti rezultatą' }));
    await waitFor(() => expect(action).toHaveFocus());
    const right = first.frequency > second.frequency;
    if (right) correct += 1;
    const [more, less] = right ? [first, second] : [second, first];
    expect(status.textContent).toBe(`${right ? 'Taip' : 'Ne'}, dažnesnis žodis – „${more.word}“. Pavartojimai: „${more.word}“ – ${more.frequency}, „${less.word}“ – ${less.frequency}. Šaltinis – Bandomasis šaltinis (2020).`);
    expect(container.querySelector('.choices')).toBeNull();
    if (round === 1) {
      const result = await axe.run(container, { rules: { 'color-contrast': { enabled: false }, region: { enabled: false } } });
      expect(result.violations).toEqual([]);
    }
    action.click();
  }

  const again = await waitFor(() => getByRole('button', { name: 'Dar kartą' }));
  await waitFor(() => expect(again).toHaveFocus());
  expect(correct).toBe(10);
  expect(status).toHaveTextContent('Atspėjote 10 iš 10 šiame šaltinyje.');
  again.click();
  await waitFor(() => expect(getByText('Pora 1 iš 10: kuris žodis dažnesnis?')).toHaveFocus());
  expect(queryByRole('button', { name: 'Dar kartą' })).toBeNull();
  expect(status).toHaveTextContent('');
});

it('says when the guess was wrong', async () => {
  const { container, getByRole } = render(GuessGame, props);
  getByRole('button', { name: 'Pradėti žaidimą' }).click();
  const second = await waitFor(() => {
    const button = container.querySelectorAll('.choices button')[1];
    expect(button).toBeDefined();
    return button;
  });
  second.click();
  await waitFor(() => expect(getByRole('status')).toHaveTextContent(/^Ne, dažnesnis žodis – /));
});

it('does not take the second click of a double click as an answer', async () => {
  const { container, getByRole } = render(GuessGame, props);
  getByRole('button', { name: 'Pradėti žaidimą' }).click();
  await waitFor(() => expect(container.querySelector('.choices button')).not.toBeNull());
  await fireEvent.click(container.querySelector('.choices button'), { detail: 2 });
  expect(getByRole('status')).toHaveTextContent('');
  await fireEvent.click(container.querySelector('.choices button'), { detail: 1 });
  expect(getByRole('status')).toHaveTextContent(/^Taip, /);
});

it('is left out when the source is too short for the band', () => {
  const { container } = render(GuessGame, { ...props, words: words.slice(0, 4999) });
  expect(container.querySelector('section')).toBeNull();
});
