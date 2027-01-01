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

export const handle: Handle = (input) => {
  if (input.event.route.id === '/duomenu-katalogas') return handleCatalogue(input);
  return input.resolve(input.event);
};
