import { access, readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadEnv } from 'vite';
import { normalizeBasePath, normalizeSiteUrl } from './site-config.mjs';

const repositoryRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const outputRoot = path.join(repositoryRoot, 'build');
const fileEnvironment = loadEnv(process.env.NODE_ENV ?? 'production', repositoryRoot, '');
const basePath = normalizeBasePath(process.env.BASE_PATH ?? fileEnvironment.BASE_PATH);
const siteUrl = normalizeSiteUrl(process.env.PUBLIC_SITE_URL ?? fileEnvironment.PUBLIC_SITE_URL, basePath);
const publicRoutes = [
  '',
  'apie',
  'duomenu-katalogas',
  'zodyno-apreptis',
  'karo-zodziu-palyginimas',
  'zanru-profilis',
  'blkt-profilis',
  'sintakse',
  'krepsinio-zargonas',
  'zodis',
  'kiti-sarasai',
  'homoformos',
  'morfemika',
  'vardai'
];

/** Large enough for flat bars and text; a photo-like export would be a mistake. */
const maximumImageBytes = 200_000;

async function readBuildFile(filename) {
  return readFile(path.join(outputRoot, filename), 'utf8');
}

function expectIncludes(content, expected, filename) {
  if (!content.includes(expected)) {
    throw new Error(`Expected ${filename} to include ${expected}`);
  }
}

/** The prerendered catalogue describes every published product, and nothing else, as a schema.org Dataset. */
async function verifyDatasetMarkup() {
  const filename = 'duomenu-katalogas.html';
  const [html, catalog] = await Promise.all([
    readBuildFile(filename),
    readBuildFile('data-products/catalog.json').then(JSON.parse)
  ]);
  const scripts = [...html.matchAll(/<script type="application\/ld\+json">(.*?)<\/script>/gs)].map((match) => match[1]);
  if (scripts.length !== 1) throw new Error(`Expected one JSON-LD script in ${filename}, found ${scripts.length}`);
  if (scripts[0].includes('<')) throw new Error(`The JSON-LD in ${filename} contains an unescaped "<"`);

  const markup = JSON.parse(scripts[0]);
  if (markup['@context'] !== 'https://schema.org') throw new Error(`The JSON-LD in ${filename} has the wrong @context`);
  const entries = new Map(markup['@graph'].map((entry) => [entry['@id'], entry]));
  const published = catalog.products.filter((product) => product.publicationStatus === 'published');
  if (markup['@graph'].length !== published.length) {
    throw new Error(`Expected ${published.length} JSON-LD datasets in ${filename}, found ${markup['@graph'].length}`);
  }

  for (const product of published) {
    const entry = entries.get(`${siteUrl}/duomenu-katalogas#product-${product.id}`);
    if (entry?.['@type'] !== 'Dataset') throw new Error(`${filename} has no JSON-LD dataset for ${product.id}`);
    const invalid = (reason) => new Error(`The JSON-LD dataset for ${product.id} ${reason}`);
    for (const field of ['name', 'description', 'url', 'isBasedOn', 'distribution', 'publisher']) {
      if (!entry[field]) throw invalid(`has no ${field}`);
    }
    if (!entry.license && !entry.conditionsOfAccess) throw invalid('has neither license nor conditionsOfAccess');
    if (!entry.creator?.length) throw invalid('has no creator');
    if (/dago/i.test(JSON.stringify(entry.creator))) throw invalid('names dago.lt as a creator');
    for (const { contentUrl } of entry.distribution) {
      if (!contentUrl.startsWith(`${siteUrl}/`)) throw invalid(`links to ${contentUrl} outside the site`);
      await access(path.join(outputRoot, contentUrl.slice(siteUrl.length + 1)));
    }
  }
  return published.length;
}

const [home, methodology, notFound, htaccess, robots, sitemap] = await Promise.all([
  readBuildFile('index.html'),
  readBuildFile('apie.html'),
  readBuildFile('404.html'),
  readBuildFile('.htaccess'),
  readBuildFile('robots.txt'),
  readBuildFile('sitemap.xml')
]);

for (const expected of [
  '<html lang="lt-LT">',
  '<meta name="viewport" content="width=device-width, initial-scale=1"',
  '<link rel="icon" type="image/png" href="https://dago.lt/assets/img/dago-icon.png"/>',
  '<link rel="stylesheet" href="https://dago.lt/assets/styles/reset.css?v=20260808"/>',
  '<link rel="stylesheet" href="https://dago.lt/assets/styles/dago.css?v=20260901"/>',
  '<title>dažniausi lietuviški žodžiai // dago</title>',
  `<link rel="canonical" href="${siteUrl}/"`,
  `<meta property="og:url" content="${siteUrl}/"`,
  `<meta property="og:image" content="${siteUrl}/social-preview-v3.png"`,
  '<meta name="twitter:card" content="summary_large_image"'
]) {
  expectIncludes(home, expected, 'index.html');
}

for (const expected of [
  '<title>metodika ir šaltiniai // dažniausi lietuviški žodžiai</title>',
  `<link rel="canonical" href="${siteUrl}/apie"`,
  `<meta property="og:url" content="${siteUrl}/apie"`
]) {
  expectIncludes(methodology, expected, 'apie.html');
}

/** 404.html is served at any depth, so nothing in it may depend on the address. */
async function verifyNotFoundPage() {
  for (const expected of ['<meta name="robots" content="noindex"', 'id="bobute-chain"', 'id="bobute-dish"']) {
    expectIncludes(notFound, expected, '404.html');
  }
  if (/%base%|KEISK/.test(notFound)) throw new Error('404.html has an unfilled template part');
  if (notFound.includes('rel="canonical"')) throw new Error('404.html must have no canonical address');
  const addresses = [...notFound.matchAll(/\s(?:href|src)="([^"]*)"/g)].map((match) => match[1]);
  const local = addresses.filter((address) => !address.startsWith('https://'));
  for (const address of local) {
    const route = address.startsWith(`${basePath}/`) ? address.slice(basePath.length + 1) : null;
    if (!publicRoutes.includes(route)) throw new Error(`404.html links to ${address}, which is not an absolute address of a public page`);
    await access(path.join(outputRoot, `${route || 'index'}.html`));
  }
  if (!local.length) throw new Error('404.html has no links to this site');
  if (sitemap.includes('/404')) throw new Error('sitemap.xml must not list the 404 page');
  expectIncludes(htaccess, 'RewriteEngine On', '.htaccess');
  expectIncludes(htaccess, `\nErrorDocument 404 ${basePath}/404.html\n`, '.htaccess');
}

await verifyNotFoundPage();
expectIncludes(robots, `Sitemap: ${siteUrl}/sitemap.xml`, 'robots.txt');
for (const route of publicRoutes) {
  expectIncludes(sitemap, `<loc>${siteUrl}/${route}</loc>`, 'sitemap.xml');
}

async function verifySocialImage(filename) {
  const image = await readFile(path.join(outputRoot, filename));
  if (!image.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))) {
    throw new Error(`${filename} is not a PNG file`);
  }
  if (image.readUInt32BE(16) !== 1200 || image.readUInt32BE(20) !== 630) {
    throw new Error(`${filename} must be 1200 by 630 pixels`);
  }
  if (image.length > maximumImageBytes) throw new Error(`${filename} is larger than ${maximumImageBytes} bytes`);
}

/** Every research page previews its own question and result; the other pages share one image. */
async function verifySharePreviews() {
  const images = JSON.parse(await readFile(path.join(repositoryRoot, 'src/lib/social-images.json'), 'utf8'));
  const suffix = ' // dažniausi lietuviški žodžiai';
  const titles = new Set();
  for (const [route, { file, alt }] of Object.entries(images)) {
    if (!publicRoutes.includes(route)) throw new Error(`${file} belongs to no public page`);
    const filename = `${route}.html`;
    const html = await readBuildFile(filename);
    const title = html.match(/<meta property="og:title" content="([^"]*)"/)?.[1] ?? '';
    const question = title.slice(0, -suffix.length);
    if (!title.endsWith(suffix) || !question.endsWith('?')) throw new Error(`The og:title of ${filename} is not its question: ${title}`);
    if (titles.has(title)) throw new Error(`${filename} repeats the og:title of another page`);
    titles.add(title);
    for (const expected of [
      `<meta name="twitter:title" content="${title}"`,
      `<meta name="description" content="${question} `,
      `<meta property="og:description" content="${question} `,
      `<meta property="og:image" content="${siteUrl}/${file}"`,
      `<meta name="twitter:image" content="${siteUrl}/${file}"`,
      `<meta property="og:image:alt" content="${alt}"`,
      `<meta name="twitter:image:alt" content="${alt}"`
    ]) {
      expectIncludes(html, expected, filename);
    }
    await verifySocialImage(file);
  }
  // Earlier shares still point at the older files.
  await Promise.all(['social-preview.png', 'social-preview-v2.png'].map((filename) => access(path.join(outputRoot, filename))));
  await verifySocialImage('social-preview-v3.png');
  return titles.size;
}

expectIncludes(home, 'href="./apie"', 'index.html');
expectIncludes(home, 'href="./duomenu-katalogas"', 'index.html');
const datasets = await verifyDatasetMarkup();
const sharePreviews = await verifySharePreviews();

await access(path.join(outputRoot, 'social-preview.svg'));

console.log(JSON.stringify({
  entry: 'verified',
  canonical: `${siteUrl}/`,
  socialImage: '1200x630 PNG',
  sharePreviews,
  sitemap: 'verified',
  notFound: `${basePath}/404.html`,
  datasets
}, null, 2));
