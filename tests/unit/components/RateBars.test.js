import { render } from '@testing-library/svelte/svelte5';
import RateBars from '../../../src/components/RateBars.svelte';

it('uses comparable rates for bar lengths and keeps missing data distinct from zero', () => {
  const { container, getByRole } = render(RateBars, { rows: [
    { label: 'A', value: 20 }, { label: 'B', value: 10 }, { label: 'C', value: null }, { label: 'D', value: 0 }
  ], unit: 'Milijonui' });
  expect([...container.querySelectorAll('.bar')].map(bar => bar.style.width)).toEqual(['100%', '50%', '0%', '0%']);
  expect(getByRole('listitem', { name: 'C: Neaptikta' })).toBeInTheDocument();
  expect(getByRole('listitem', { name: 'D: 0' })).toBeInTheDocument();
});

it('does not label a positive rate as zero when it is below display precision', () => {
  const { getByRole } = render(RateBars, { rows: [{ label: 'Retas', value: .001 }], unit: 'Milijonui' });
  expect(getByRole('listitem', { name: 'Retas: <0,01' })).toBeInTheDocument();
});

it('links a label only when the row has an address', () => {
  const { getAllByRole, getByRole } = render(RateBars, { rows: [
    { label: 'meilė', value: 2, href: '/zodis?q=meil%C4%97' }, { label: 'karas', value: 1 }
  ], unit: 'Dažniausi žodžiai' });
  expect(getAllByRole('link')).toHaveLength(1);
  expect(getByRole('link', { name: 'meilė' })).toHaveAttribute('href', '/zodis?q=meil%C4%97');
  expect(getByRole('listitem', { name: 'meilė: 2' })).toBeInTheDocument();
});
