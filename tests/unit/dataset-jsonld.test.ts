import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { beforeAll, describe, expect, it } from 'vitest';
import { loadPublicDataProducts, type PublicDataProduct } from '../../src/lib/publication';
import { datasetCreators, datasetJsonLd, datasetJsonLdScript } from '../../src/lib/server/dataset-jsonld';

const staticRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../static');
const readStatic = ((url: string) => readFile(path.join(staticRoot, url), 'utf8').then((body) => new Response(body))) as typeof fetch;
// Authors of the CLARIN-LT records whose citation in the manifest names nobody or the wrong person.
const creatorsFromSourceRecord: Record<string, string[]> = {
  'utka-ccll2-war-ukraine-comparison': ['Virginijus Dadurkevičius'],
  'zemriete-2025-lithuanian-homoforms': ['Miglė Žemrietė', 'Erika Rimkutė', 'Virginijus Dadurkevičius', 'Mindaugas Petkevičius'],
  'raskinis-2025-foreign-name-transliterations': ['Gailius Raškinis'],
  'birvinskaite-2026-lithuanian-basketball-slang': [
    'Urtė Birvinskaitė', 'Viktorija Jarašiūnaitė', 'Ema Kasparavičiūtė', 'Jolanta Kovalevskaitė',
    'Ema Musneckytė', 'Kamilė Stankūnaitė', 'Mantė Sutkutė', 'Kotryna Šimkūnaitė'
  ]
};

let products: PublicDataProduct[];
const entryFor = (id: string) => datasetJsonLd(products)['@graph'].find((entry) => entry['@id'].endsWith(`#product-${id}`))!;

beforeAll(async () => {
  products = await loadPublicDataProducts(readStatic);
});

describe('schema.org markup for the data catalogue', () => {
  it('describes every published product with its rights, source and creators', () => {
    const entries = datasetJsonLd(products)['@graph'];
    expect(entries).toHaveLength(products.filter((product) => product.publication.status === 'published').length);

    for (const product of products) {
      const entry = entryFor(product.id);
      expect(entry.isBasedOn.url).toBe(product.provenance.sourceUrl);
      expect('license' in entry || 'conditionsOfAccess' in entry, product.id).toBe(true);
      // Google Dataset Search ignores descriptions shorter than 50 characters.
      expect(entry.description.length, product.id).toBeGreaterThanOrEqual(50);
      expect(entry.distribution[0].contentUrl).toBe(`http://127.0.0.1:4173/data-products/${product.id}/manifest.json`);
      expect(entry.creator.length, product.id).toBeGreaterThan(0);
    }
  });

  it('names exactly the authors of each citation, or of the source record where the citation has none', () => {
    for (const product of products) {
      const { citation } = product.provenance;
      const creators = datasetCreators[product.id];
      if (product.id in creatorsFromSourceRecord) {
        expect(creators.map((creator) => creator.name), product.id).toEqual(creatorsFromSourceRecord[product.id]);
        continue;
      }
      const names = creators.map((creator) =>
        'familyName' in creator ? `${creator.familyName}, ${creator.givenName}` : creator.name);
      // Everything before the year is the author list, once separators are normalised.
      const authors = citation.slice(0, citation.search(/ \d{4}\. /)).replace(/,? and /g, ', ').replaceAll('; ', ', ');
      expect(authors.replace(/\.$/, ''), product.id).toBe(names.join(', ').replace(/\.$/, ''));
    }
    expect(JSON.stringify(datasetCreators)).not.toMatch(/dago/i);
  });

  it('does not repeat a citation that credits the wrong author', () => {
    for (const product of products) {
      const entry = entryFor(product.id);
      if (product.id !== 'utka-ccll2-war-ukraine-comparison') {
        expect(entry).toHaveProperty('citation', product.provenance.citation);
        continue;
      }
      expect(entry).not.toHaveProperty('citation');
      // Once the source contract names the right author, drop the exception in dataset-jsonld.ts.
      expect(product.provenance.citation).toMatch(/^Utka, A\. 2024\./);
    }
  });

  it('keeps licence and permission text exact', async () => {
    expect(entryFor('utka-2018-lemmatized-totals')).toMatchObject({ license: 'https://creativecommons.org/licenses/by/4.0/' });

    const blkt = JSON.parse(await readFile(path.join(staticRoot, 'data-products/vssa-2026-blkt-wordform-profile/manifest.json'), 'utf8'));
    expect(entryFor(blkt.id)).toMatchObject({
      license: blkt.wordformProfile.sourceLicences.inventory.map((licence: { url: string }) => licence.url),
      conditionsOfAccess: blkt.provenance.licence,
      temporalCoverage: ['1922/2004', '2008/2026']
    });
    expect(blkt.wordformProfile.periods.map((period: { id: string }) => period.id))
      .toEqual(['1922-1940', '1941-1990', '1990-2004', '2008-2026']);

    const dictionary = products.find((product) => product.id === 'rimkute-morphemic-dictionary')!;
    const entry = entryFor(dictionary.id);
    expect(entry).not.toHaveProperty('license');
    expect(entry).toHaveProperty('conditionsOfAccess', `Rightsholder permission: ${dictionary.provenance.permission!.scope}`);
    expect(entry).toHaveProperty('creditText', dictionary.provenance.attributionNotice);
  });

  it('leaves out metadata-only products and refuses unreviewed ones', () => {
    const [product] = products;
    expect(datasetJsonLd([{ ...product, publication: { ...product.publication, status: 'metadata-only' } }])['@graph']).toEqual([]);
    expect(() => datasetJsonLd([{ ...product, id: 'new-product' }])).toThrow('add the creators of new-product');
    expect(() => datasetJsonLd([{ ...product, provenance: { ...product.provenance, licence: 'CC0' } }])).toThrow('No licence URL');
  });

  it('cannot be closed early by text in a manifest', () => {
    const script = datasetJsonLdScript([{ ...products[0], title: '</script><b>' }]);
    const json = script.slice('<script type="application/ld+json">'.length, -'</script>'.length);
    expect(json).not.toContain('<');
    expect(JSON.parse(json)['@graph'][0].alternateName).toBe('</script><b>');
  });
});
