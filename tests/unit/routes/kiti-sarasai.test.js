import { readFile } from 'node:fs/promises';
import { render, waitFor, within } from '@testing-library/svelte/svelte5';
import userEvent from '@testing-library/user-event';
import axe from 'axe-core';
import { vi } from 'vitest';

vi.mock('../../../src/lib/download', () => ({ saveCsv: vi.fn(), saveJson: vi.fn() }));

import Page from '../../../src/routes/kiti-sarasai/+page.svelte';
import { saveCsv, saveJson } from '../../../src/lib/download';

beforeEach(() => {
  vi.clearAllMocks();
  vi.stubGlobal('fetch', vi.fn(async (url) => new Response(await readFile(`static${url}`, 'utf8'))));
});
afterEach(() => {
  vi.unstubAllGlobals();
  window.history.replaceState(null, '', '/');
});

it('shows one source at a time with its unit, complete totals, source and licence', async () => {
  const user = userEvent.setup();
  const { container, getByRole, getByText, findByRole } = render(Page);
  await findByRole('heading', { name: 'Dažniausios Seimo kalbų lemos' });
  expect(getByText('23332097')).toBeInTheDocument();
  expect(getByText('84640')).toBeInTheDocument();
  expect(getByText(/^Kapočiūtė-Dzikienė, Jurgita/)).toBeInTheDocument();
  expect(getByText('Licencija: CC BY 4.0')).toBeInTheDocument();
  expect(getByRole('list', { name: 'Pavartojimai' }).children).toHaveLength(20);
  expect(container.querySelectorAll('tbody tr')).toHaveLength(50);
  const status = container.querySelector('.sr-only[role="status"]');
  expect(status).toHaveTextContent('Seimo kalbų tekstyne 50 dažniausių lemų tenka 37,4 % visų pavartojimų.');

  await user.click(getByRole('radio', { name: 'Delfi.lt' }));
  await findByRole('heading', { name: 'Dažniausi Delfi.lt žetonai' });
  expect(status).toHaveTextContent(/^Delfi\.lt tekstyne 50 dažniausių žetonų/);
  expect(getByRole('radio', { name: 'Delfi.lt' })).toHaveFocus();
  expect(container.querySelector('tbody')).toHaveTextContent('m.');
});

it('opens the source of a link and labels the part of speech of each MATAS lemma', async () => {
  window.history.replaceState(null, '', '/kiti-sarasai?source=matas');
  const user = userEvent.setup();
  const { getByRole, findByRole } = render(Page);
  await findByRole('heading', { name: 'Dažniausios MATAS lemos' });
  expect(getByRole('radio', { name: 'MATAS' })).toBeChecked();
  expect(fetch).toHaveBeenCalledTimes(1);
  expect(within(getByRole('list', { name: 'Pavartojimai' })).getByRole('listitem', { name: 'ir (dalelytė): 9409' })).toBeInTheDocument();

  await user.click(getByRole('button', { name: 'Atsisiųsti CSV' }));
  const [metadata, fields, rows, filename] = vi.mocked(saveCsv).mock.calls[0];
  expect(metadata).toContain('Visi pavartojimai: 1694814');
  expect(fields).toEqual(['Vieta', 'Lema', 'Kalbos dalis', 'Pavartojimai']);
  expect(rows).toHaveLength(50);
  expect(rows[0]).toEqual([1, 'ir', 'CCONJ', 52341]);
  expect(filename).toBe('dazniausi-zodziai-matas.csv');
  await user.click(getByRole('button', { name: 'Atsisiųsti JSON' }));
  expect(vi.mocked(saveJson).mock.calls[0][0]).toMatchObject({ id: 'matas', total: { uses: 1694814 } });
});

it('is accessible', async () => {
  const { container, findByRole } = render(Page);
  await findByRole('heading', { name: 'Dažniausios Seimo kalbų lemos' });
  container.querySelectorAll('details').forEach((details) => { details.open = true; });
  await waitFor(() => expect(container.querySelector('table')).toBeInTheDocument());
  const result = await axe.run(container, { rules: { 'color-contrast': { enabled: false } } });
  expect(result.violations).toEqual([]);
});
