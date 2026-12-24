import { datasetDescription, datasetLimitation, datasetTitle } from '$lib/dataset-labels';
import type { PublicDataProduct } from '$lib/publication';
import { researchTools } from '$lib/research-tools';
import { site } from '$lib/site';

type Creator =
  | { '@type': 'Person'; name: string; givenName: string; familyName: string }
  | { '@type': 'Organization'; name: string };

function person(familyName: string, givenName: string): Creator {
  return { '@type': 'Person', name: `${givenName} ${familyName}`, givenName, familyName };
}

/**
 * The CLARIN-LT record behind this citation (hdl.handle.net/20.500.11821/57)
 * names Virginijus Dadurkevičius as its only author, not A. Utka. Until the
 * source contract is corrected, the markup follows the record and leaves the
 * citation out.
 */
export const productsWithMisattributedCitation = new Set(['utka-ccll2-war-ukraine-comparison']);

/**
 * The authors exactly as each product's citation names them, in its order and
 * with its initials. Where the citation names nobody or the wrong person, the
 * authors come from the CLARIN-LT record at `provenance.sourceUrl` (checked
 * 2026-12-24). Never list dago.lt here; it only publishes the derivative.
 */
export const datasetCreators: Record<string, Creator[]> = {
  'utka-2018-lemmatized-totals': [person('Utka', 'Andrius')],
  'dadurkevicius-2020-jcl-lemmas': [person('Dadurkevičius', 'Virginijus')],
  'petkevicius-2025-ccll-lemmas': [person('Petkevičius', 'Mindaugas')],
  'utka-ccll-wordforms': [
    person('Rimkutė', 'E.'), person('Kovalevskaitė', 'J.'), person('Melninkaitė', 'V.'),
    person('Utka', 'A.'), person('Vitkutė-Adžgauskienė', 'D.')
  ],
  'dadurkevicius-dml6-vs-jcl-comparison': [person('Dadurkevičius', 'V.'), person('Petrauskaitė', 'R.')],
  'utka-ccll2-war-ukraine-comparison': [person('Dadurkevičius', 'Virginijus')],
  'bielinskiene-2019-delfi-1grams': [
    person('Bielinskienė', 'A.'), person('Boizou', 'L.'), person('Bumbulienė', 'I.'), person('Kovalevskaitė', 'J.'),
    person('Krilavičius', 'T.'), person('Mandravickaitė', 'J.'), person('Rimkutė', 'E.'), person('Vilkaitė-Lozdienė', 'L.')
  ],
  'rimkute-2024-matas-v3-frequencies': [
    person('Rimkutė', 'E.'), person('Bielinskienė', 'A.'), person('Dadurkevičius', 'V.'),
    person('Kovalevskaitė', 'J.'), person('Utka', 'A.'), person('Boizou', 'L.')
  ],
  'zemriete-2025-lithuanian-homoforms': [
    person('Žemrietė', 'Miglė'), person('Rimkutė', 'Erika'), person('Dadurkevičius', 'Virginijus'), person('Petkevičius', 'Mindaugas')
  ],
  'raskinis-2025-foreign-name-transliterations': [person('Raškinis', 'Gailius')],
  'birvinskaite-2026-lithuanian-basketball-slang': [
    person('Birvinskaitė', 'Urtė'), person('Jarašiūnaitė', 'Viktorija'), person('Kasparavičiūtė', 'Ema'),
    person('Kovalevskaitė', 'Jolanta'), person('Musneckytė', 'Ema'), person('Stankūnaitė', 'Kamilė'),
    person('Sutkutė', 'Mantė'), person('Šimkūnaitė', 'Kotryna')
  ],
  'rimkute-2019-alksnis-syntactic-context': [
    person('Rimkutė', 'E.'), person('Bielinskienė', 'A.'), person('Kovalevskaitė', 'J.'), person('Boizou', 'L.'),
    person('Aleksandravičiūtė', 'G.'), person('Brokaitė', 'K.'), person('Utka', 'A.')
  ],
  'kapociute-dzikiene-2017-parliament-frequency-aggregates': [
    person('Kapočiūtė-Dzikienė', 'Jurgita'), person('Šarkutė', 'Ligita'), person('Utka', 'Andrius')
  ],
  'vssa-2026-blkt-wordform-profile': [{ '@type': 'Organization', name: 'Valstybės skaitmeninių sprendimų agentūra' }],
  'rimkute-morphemic-dictionary': [
    person('Rimkutė', 'Erika'), person('Kazlauskienė', 'Asta'), person('Raškinis', 'Gailius')
  ]
};

const blktLicence = 'NewGenLTU OpenRAIL-D v1.0; CC BY-SA 4.0 for BLKT rows labelled Vikipedija';

const licenceUrls: Record<string, string | string[]> = {
  'CC BY 4.0': 'https://creativecommons.org/licenses/by/4.0/',
  [blktLicence]: ['https://sitti.vdu.lt/newgenltu-openrail-d-license/', 'https://creativecommons.org/licenses/by-sa/4.0/']
};

// Only where the manifest states the dates. The BLKT periods skip 2005–2007.
const temporalCoverage: Record<string, string[]> = {
  'vssa-2026-blkt-wordform-profile': ['1922/2004', '2008/2026']
};

/** Licence URLs, or the exact permission text when the rightsholder gave one instead of a licence. */
function rights({ id, provenance: { licence, permission } }: PublicDataProduct) {
  if (permission) return { conditionsOfAccess: `${licence}: ${permission.scope}` };
  const license = licenceUrls[licence];
  if (!license) throw new Error(`No licence URL for ${id}: ${licence}`);
  // With two licences the URLs alone do not say which rows each one covers.
  return Array.isArray(license) ? { license, conditionsOfAccess: licence } : { license };
}

function sourceRecord({ provenance: { sourceUrl } }: PublicDataProduct) {
  return {
    '@type': 'CreativeWork',
    url: sourceUrl,
    ...(new URL(sourceUrl).hostname === 'clarin-repo.lt' && {
      provider: { '@type': 'Organization', name: 'CLARIN-LT Repository', url: 'https://clarin-repo.lt/' }
    })
  };
}

function dataset(product: PublicDataProduct) {
  const creator = datasetCreators[product.id];
  if (!creator?.length) throw new Error(`Check the citation and add the creators of ${product.id}`);

  const anchor = `${site.catalogueUrl}#product-${product.id}`;
  const tool = researchTools.find((candidate) => candidate.productId === product.id);
  return {
    '@type': 'Dataset',
    '@id': anchor,
    name: datasetTitle(product.id, product.title),
    alternateName: product.title,
    description: `${datasetDescription(product.id, product.publication.scope)} ${datasetLimitation(product)}`,
    url: tool ? `${site.url}${tool.path}` : anchor,
    inLanguage: 'lt',
    ...(temporalCoverage[product.id] && { temporalCoverage: temporalCoverage[product.id] }),
    creator,
    publisher: { '@type': 'Organization', name: 'dago.lt', url: 'https://dago.lt/' },
    ...rights(product),
    ...(!productsWithMisattributedCitation.has(product.id) && { citation: product.provenance.citation }),
    ...(product.provenance.attributionNotice && { creditText: product.provenance.attributionNotice }),
    isBasedOn: sourceRecord(product),
    distribution: [{
      '@type': 'DataDownload',
      name: 'manifest.json',
      encodingFormat: 'application/json',
      contentUrl: new URL(product.manifestUrl, site.url).href
    }]
  };
}

/** One schema.org Dataset per published product; metadata-only products are left out. */
export function datasetJsonLd(products: PublicDataProduct[]) {
  return {
    '@context': 'https://schema.org',
    '@graph': products.filter((product) => product.publication.status === 'published').map(dataset)
  };
}

/** The script element for the page head. "<" is escaped so no text can close the script. */
export function datasetJsonLdScript(products: PublicDataProduct[]) {
  return `<script type="application/ld+json">${JSON.stringify(datasetJsonLd(products)).replaceAll('<', '\\u003c')}</script>`;
}
