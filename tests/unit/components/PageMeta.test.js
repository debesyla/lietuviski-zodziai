import { render } from '@testing-library/svelte/svelte5';
import { expect, it } from 'vitest';
import PageMeta from '../../../src/components/PageMeta.svelte';
import { researchPages } from '../../../src/lib/research-tools';

const content = (selector) => document.head.querySelector(selector)?.getAttribute('content');

it('previews a research page by its question and its own image', () => {
  const images = researchPages.map((tool) => {
    const { unmount } = render(PageMeta, { title: 'trumpai // dažniausi lietuviški žodžiai', description: 'Aprašymas.', url: 'https://example.test/x', tool });
    expect(document.title).toBe('trumpai // dažniausi lietuviški žodžiai');
    for (const name of ['meta[property="og:title"]', 'meta[name="twitter:title"]']) {
      expect(content(name)).toBe(`${tool.question} // dažniausi lietuviški žodžiai`);
    }
    for (const name of ['meta[name="description"]', 'meta[property="og:description"]', 'meta[name="twitter:description"]']) {
      expect(content(name)).toBe(`${tool.question} Aprašymas.`);
    }
    expect(content('meta[property="og:image:alt"]')).toContain(tool.question);
    const image = content('meta[property="og:image"]');
    unmount();
    return image;
  });
  expect(new Set(images).size).toBe(researchPages.length);
});

it('puts the open word first in the browser title only, and takes it away again', async () => {
  const { rerender } = render(PageMeta, { title: 'žodis nuo 1922 metų // dažniausi lietuviški žodžiai', url: 'https://example.test/x', word: 'ponas' });
  expect(document.title).toBe('ponas – žodis nuo 1922 metų // dažniausi lietuviški žodžiai');
  expect(content('meta[property="og:title"]')).toBe('žodis nuo 1922 metų // dažniausi lietuviški žodžiai');
  expect(content('meta[property="og:image"]')).toMatch(/\/social-preview-v3\.png$/);
  await rerender({ word: '' });
  expect(document.title).toBe('žodis nuo 1922 metų // dažniausi lietuviški žodžiai');
});
