import type { Handle } from '@sveltejs/kit';
import { loadPublicDataProducts } from '$lib/publication';
import { datasetJsonLdScript } from '$lib/server/dataset-jsonld';

/**
 * Adds the schema.org markup while the data catalogue is prerendered. A page
 * `load` would also ship the same data to the browser for hydration; this
 * leaves it only in the HTML that search engines read.
 */
const handleCatalogue: Handle = async ({ event, resolve }) => {
  const script = datasetJsonLdScript(await loadPublicDataProducts(event.fetch));
  return resolve(event, {
    transformPageChunk: ({ html }) => html.replace('</head>', () => `${script}\n\t</head>`)
  });
};

/**
 * Prerendered pages link to files relative to their own address. 404.html is
 * served at any address, however deep, so its links start at the site root.
 */
const handleNotFoundPage: Handle = ({ event, resolve }) => {
  const root = event.url.pathname.slice(0, -'404'.length);
  return resolve(event, {
    transformPageChunk: ({ html }) => html.replace(/(\s(?:href|src)=")\.\//g, (_match, attribute) => `${attribute}${root}`)
  });
};

export const handle: Handle = (input) => {
  if (input.event.route.id === '/duomenu-katalogas') return handleCatalogue(input);
  if (input.event.route.id === '/404') return handleNotFoundPage(input);
  return input.resolve(input.event);
};
