import { render, waitFor, within } from '@testing-library/svelte/svelte5';
import userEvent from '@testing-library/user-event';
import axe from 'axe-core';
import { vi } from 'vitest';

const { entries } = vi.hoisted(() => {
  const make = (id, entry, details = {}) => ({
    id, entry, variants: [], senses: [{ label: null, definitions: [`Apibrėžimas ${entry}`], examples: [] }],
    userGroups: [], source: { name: null, date: null, url: null }, entryCompilers: [], ...details
  });
  return { entries: [
    make(1, 'blokas', { senses: [{ label: '1', definitions: ['Pirma reikšmė'], examples: ['Koks blokas!'] }, { label: '2', definitions: ['Antra reikšmė'], examples: [] }] }),
    make(2, 'blokas', { userGroups: ['treneriai'], variants: ['blokelis'], entryCompilers: ['EK'], source: { name: 'Interviu', date: '2025-01-02', url: 'https://example.test/interviu' } }),
    make(3, 'statyti bloką', { source: { name: 'Podkastas', date: null, url: null } }),
    ...Array.from({ length: 21 }, (_, index) => make(10 + index, `žodis ${String(index + 1).padStart(2, '0')}`))
  ] };
});

vi.mock('../../../src/lib/basketball-slang', async (original) => ({
  ...await original(),
  loadBasketballSlang: vi.fn(() => Promise.resolve({
    productId: 'birvinskaite-2026-lithuanian-basketball-slang', manifestUrl: '/data-products/slang/manifest.json',
    provenance: { sourceUrl: 'https://example.test/slang', licence: 'CC BY 4.0', citation: 'Citata.' },
    recordPageEntryCount: 233, entries
  }))
}));
vi.mock('../../../src/lib/download', () => ({ saveCsv: vi.fn(), saveJson: vi.fn() }));

import Page from '../../../src/routes/krepsinio-zargonas/+page.svelte';
import { saveCsv, saveJson } from '../../../src/lib/download';

async function open(search = '') {
  window.history.replaceState(null, '', `/krepsinio-zargonas${search}`);
  const view = render(Page);
  await waitFor(() => expect(view.getByLabelText('Žodis ar posakis')).toBeInTheDocument());
  return view;
}

/** What the status regions say; each result should be announced by one of them only. */
const announced = (container) => [...container.querySelectorAll('[role="status"]')].map((region) => region.textContent).filter(Boolean);

beforeEach(() => vi.clearAllMocks());
afterEach(() => window.history.replaceState(null, '', '/'));

it('lists the collection in bounded pages, with a shareable link for each entry', async () => {
  const user = userEvent.setup();
  const { getByRole, getByText } = await open();
  const list = getByRole('list', { name: 'Visi įrašai' });
  expect(within(list).getAllByRole('listitem')).toHaveLength(20);
  expect(getByText(/Rodomi 1–20 iš 24\./)).toBeInTheDocument();
  expect(within(list).getByRole('link', { name: 'statyti bloką' })).toHaveAttribute('href', '/krepsinio-zargonas?q=statyti%20blok%C4%85');
  await user.click(getByRole('button', { name: 'Kitas' }));
  expect(getByText(/Rodomi 21–24 iš 24\./, { selector: '.note' })).toBeInTheDocument();
  expect(getByRole('button', { name: 'Kitas' })).toBeDisabled();
  // The button just used is disabled now, so the focus moves to the other one instead of getting lost.
  await waitFor(() => expect(getByRole('button', { name: 'Ankstesnis' })).toHaveFocus());
  await user.keyboard('{Enter}');
  await waitFor(() => expect(getByRole('button', { name: 'Kitas' })).toHaveFocus());
});

it('opens every entry with a repeated name and shows only the fields the source gives', async () => {
  const { getAllByRole, getByRole, queryByRole, container } = await open('?q=Blokas');
  const [first, second] = getAllByRole('article', { name: 'blokas' });
  expect(within(first).getByText('Pirma reikšmė')).toBeInTheDocument();
  expect(within(first).getByText('Antra reikšmė')).toBeInTheDocument();
  expect(within(first).getByText('Koks blokas!')).toBeInTheDocument();
  expect(first.querySelector('dl')).toBeNull();
  expect(first).not.toHaveTextContent(/Vartoja|Šaltinis|Variant|Parengė/);
  expect(second).toHaveTextContent('Variantas: blokelis');
  expect(second).toHaveTextContent('Interviu, 2025-01-02');
  expect(within(second).getByRole('link', { name: 'Interviu' })).toHaveAttribute('href', 'https://example.test/interviu');
  expect(second).not.toHaveTextContent('Pavyzd');
  expect(queryByRole('list', { name: 'Visi įrašai' })).not.toBeInTheDocument();
  expect(getByRole('link', { name: 'Visi krepšinio žargono įrašai' })).toHaveAttribute('href', '/krepsinio-zargonas');

  const audit = await axe.run(container, { rules: { 'color-contrast': { enabled: false } } });
  expect(audit.violations).toEqual([]);
});

it('opens an entry of several words, without a link for a source that has no address', async () => {
  const { getByRole, queryByRole } = await open('?q=statyti%20blok%C4%85');
  const entry = getByRole('article', { name: 'statyti bloką' });
  expect(entry).toHaveTextContent('Podkastas');
  expect(within(entry).queryByRole('link')).not.toBeInTheDocument();
  expect(queryByRole('navigation', { name: /kituose šaltiniuose/ })).not.toBeInTheDocument();
});

it('announces a shared link, a page turn and a return to the list once each', async () => {
  const user = userEvent.setup();
  window.history.replaceState(null, '', '/krepsinio-zargonas?q=statyti%20blok%C4%85');
  const { container, getByLabelText, getByRole } = render(Page);
  // The region exists before the data arrives; one inserted with its text may stay silent.
  const region = container.querySelector('.sr-only[role="status"]');
  expect(region.textContent).toBe('');
  await waitFor(() => expect(region).toHaveTextContent('statyti bloką: Apibrėžimas statyti bloką'));
  expect(region).toBeInTheDocument();

  await user.clear(getByLabelText('Žodis ar posakis'));
  await user.click(getByRole('button', { name: 'Ieškoti' }));
  expect(announced(container)).toEqual(['Visi įrašai: 24.']);
  await user.click(getByRole('button', { name: 'Kitas' }));
  expect(announced(container)).toEqual(['Visi įrašai: 24.', 'Rodomi 21–24 iš 24.']);
});

it('lists partial matches and explains an empty result, also for several words', async () => {
  const user = userEvent.setup();
  const { container, getByRole, getByLabelText, getByText, queryByText } = await open();
  await user.type(getByLabelText('Žodis ar posakis'), 'blok');
  await user.click(getByRole('button', { name: 'Ieškoti' }));
  expect(within(getByRole('list', { name: 'Rasti įrašai' })).getAllByRole('link')).toHaveLength(3);
  expect(announced(container)).toEqual(['Rasta: 3 įrašai.']);

  await user.clear(getByLabelText('Žodis ar posakis'));
  await user.type(getByLabelText('Žodis ar posakis'), 'nėra tokio');
  await user.click(getByRole('button', { name: 'Ieškoti' }));
  expect(getByText('Įrašų su „nėra tokio“ nerasta.')).toBeInTheDocument();
  expect(queryByText('Įveskite vieną žodį.')).not.toBeInTheDocument();
});

it('states the 223/233 kind of discrepancy and downloads what is shown with its provenance', async () => {
  const user = userEvent.setup();
  const { getByRole, getByText } = await open('?q=statyti%20blok%C4%85');
  expect(getByText(/Pagal šaltinio aprašą rinkinyje yra 233 įrašai, bet paskelbtame faile jų yra 24\./)).toBeInTheDocument();

  await user.click(getByRole('button', { name: 'Atsisiųsti CSV' }));
  const [metadata, , rows, filename, emptyCell] = saveCsv.mock.calls[0];
  expect(metadata).toContain('Licencija: CC BY 4.0');
  expect(rows).toHaveLength(1);
  expect(filename).toBe('krepsinio-zargonas-statyti-blok%C4%85.csv');
  expect(emptyCell).toBe('šaltinyje nenurodyta');
  await user.click(getByRole('button', { name: 'Atsisiųsti JSON' }));
  expect(saveJson.mock.calls[0][0]).toMatchObject({ query: 'statyti bloką', entryCount: 1, provenance: { citation: 'Citata.' } });
});
