import { render, waitFor } from '@testing-library/svelte/svelte5';
import userEvent from '@testing-library/user-event';
import { vi } from 'vitest';

vi.mock('../../../src/lib/publication', () => ({ loadPublicDataProducts: vi.fn(() => Promise.reject(new Error('Failed to fetch'))) }));
vi.mock('../../../src/lib/dml6-coverage', () => ({ coverageCategoryDefinitions: vi.fn(), loadDml6CoverageDrilldown: vi.fn(), loadDml6CoverageProfile: vi.fn(() => Promise.reject(new Error('Failed to fetch'))) }));
vi.mock('../../../src/lib/war-contrast', () => ({ contrastPair: vi.fn(), logRatioForPair: vi.fn(), lookupWarContrastWord: vi.fn(), loadWarContrastProfile: vi.fn(() => Promise.reject(new Error('Failed to fetch'))) }));
vi.mock('../../../src/lib/ccll-genre-profile', () => ({ lookupCcllGenreWord: vi.fn(), ratePerMillion: vi.fn(), loadCcllGenreProfile: vi.fn(() => Promise.reject(new Error('Failed to fetch'))) }));
vi.mock('../../../src/lib/blkt-wordform-profile', () => ({ loadBlktLicenceTexts: vi.fn(), lookupBlktWordform: vi.fn(), loadBlktWordformProfile: vi.fn(() => Promise.reject(new Error('Failed to fetch'))) }));
vi.mock('../../../src/lib/syntax-context', () => ({ loadSyntaxContexts: vi.fn(), searchSyntaxLemmas: vi.fn(), loadSyntaxOverview: vi.fn(() => Promise.reject(new Error('Failed to fetch'))) }));
vi.mock('../../../src/lib/basketball-slang', () => ({ searchSlang: vi.fn(), slangCsvFields: [], slangCsvRows: vi.fn(), loadBasketballSlang: vi.fn(() => Promise.reject(new Error('Failed to fetch'))) }));
vi.mock('../../../src/lib/top-words', async (original) => ({ ...await original(), loadTopWordList: vi.fn(() => Promise.reject(new Error('Failed to fetch'))) }));

import Catalogue from '../../../src/routes/duomenu-katalogas/+page.svelte';
import Coverage from '../../../src/routes/zodyno-apreptis/+page.svelte';
import War from '../../../src/routes/karo-zodziu-palyginimas/+page.svelte';
import Genre from '../../../src/routes/zanru-profilis/+page.svelte';
import Blkt from '../../../src/routes/blkt-profilis/+page.svelte';
import Syntax from '../../../src/routes/sintakse/+page.svelte';
import Slang from '../../../src/routes/krepsinio-zargonas/+page.svelte';
import TopLists from '../../../src/routes/kiti-sarasai/+page.svelte';

import { loadPublicDataProducts } from '../../../src/lib/publication';
import { loadDml6CoverageProfile } from '../../../src/lib/dml6-coverage';
import { loadWarContrastProfile } from '../../../src/lib/war-contrast';
import { loadCcllGenreProfile } from '../../../src/lib/ccll-genre-profile';
import { loadBlktWordformProfile } from '../../../src/lib/blkt-wordform-profile';
import { loadSyntaxOverview } from '../../../src/lib/syntax-context';
import { loadBasketballSlang } from '../../../src/lib/basketball-slang';
import { loadTopWordList } from '../../../src/lib/top-words';

it.each([
  ['katalogas', Catalogue, loadPublicDataProducts], ['aprėptis', Coverage, loadDml6CoverageProfile], ['karo palyginimas', War, loadWarContrastProfile],
  ['žanrai', Genre, loadCcllGenreProfile], ['BLKT', Blkt, loadBlktWordformProfile], ['sintaksė', Syntax, loadSyntaxOverview],
  ['krepšinio žargonas', Slang, loadBasketballSlang], ['kiti sąrašai', TopLists, loadTopWordList]
])('%s says in Lithuanian what failed and repeats the load on request', async (_name, component, load) => {
  const user = userEvent.setup();
  const { getByRole, getByText, queryByRole } = render(component);
  await waitFor(() => expect(getByRole('alert')).toHaveTextContent(/^Nepavyko įkelti .+\. Patikrinkite interneto ryšį ir bandykite dar kartą\.$/));
  // The technical message is kept for bug reports, inside a closed disclosure.
  expect(getByText('Failed to fetch').closest('details')).not.toHaveAttribute('open');

  expect(load).toHaveBeenCalledTimes(1);
  let failAgain;
  vi.mocked(load).mockReturnValueOnce(new Promise((_resolve, reject) => { failAgain = reject; }));
  await user.click(getByRole('button', { name: 'Bandyti dar kartą' }));
  expect(load).toHaveBeenCalledTimes(2);
  expect(queryByRole('alert')).not.toBeInTheDocument();
  failAgain(new Error('Still offline'));
  await waitFor(() => expect(getByRole('alert')).toBeInTheDocument());
  expect(getByText('Still offline')).toBeInTheDocument();
});
