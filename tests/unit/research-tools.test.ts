import { expect, it } from 'vitest';
import { researchPage, researchPages, researchTools, specialistCollections, wordDestinations, wordPage } from '../../src/lib/research-tools';
import { publicRoutes } from '../../src/lib/site';

it('keeps specialist collections out of the section menu and the "kitur" links', () => {
  expect(researchTools).toHaveLength(5);
  expect(specialistCollections.length).toBeGreaterThan(0);
  for (const collection of specialistCollections) {
    expect(researchPages).toContain(collection);
    expect(researchTools.map((tool) => tool.id)).not.toContain(collection.id);
    expect(wordDestinations.map((tool) => tool.id)).not.toContain(collection.id);
  }
});

it('lists every research page once and publishes its route', () => {
  expect(new Set(researchPages.map((page) => page.id)).size).toBe(researchPages.length);
  // A page about several products names none, so it never renames them in the catalogue.
  const productIds = researchPages.map((page) => page.productId).filter((id) => id !== null);
  expect(new Set(productIds).size).toBe(productIds.length);
  expect(researchPage('kiti-sarasai').productId).toBeNull();
  for (const page of researchPages) expect(publicRoutes).toContain(page.path.slice(1));
  expect(() => researchPage('nera')).toThrow('Unknown research page: nera');
});

it('publishes the word page outside the section menu', () => {
  expect(publicRoutes).toContain(wordPage.path.slice(1));
  expect(researchTools.map((tool) => tool.path)).not.toContain(wordPage.path);
});
