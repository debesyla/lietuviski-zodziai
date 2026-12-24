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
  'homoformos',
  'morfemika',
  'vardai'
];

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

const [home, methodology, notFound, htaccess, robots, sitemap, socialImage] = await Promise.all([
  readBuildFile('index.html'),
  readBuildFile('apie.html'),
  readBuildFile('404.html'),
  readBuildFile('.htaccess'),
  readBuildFile('robots.txt'),
  readBuildFile('sitemap.xml'),
  readFile(path.join(outputRoot, 'social-preview-v3.png'))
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
function verifyNotFoundPage() {
  for (const expected of [
    '<meta name="robots" content="noindex"',
    `href="${basePath}/_app/immutable/`,
    ...publicRoutes.map((route) => `href="${basePath}/${route}"`)
  ]) {
    expectIncludes(notFound, expected, '404.html');
  }
  const addresses = [...notFound.matchAll(/\s(?:href|src)="([^"]*)"/g)].map((match) => match[1]);
  const relative = addresses.filter((address) => !/^(?:\/|#|https:\/\/)/.test(address));
  if (relative.length) throw new Error(`404.html has relative addresses: ${relative.join(', ')}`);
  if (/<script|rel="canonical"/.test(notFound)) throw new Error('404.html must have no scripts and no canonical address');
  if (sitemap.includes('/404')) throw new Error('sitemap.xml must not list the 404 page');
  expectIncludes(htaccess, 'RewriteEngine On', '.htaccess');
  expectIncludes(htaccess, `\nErrorDocument 404 ${basePath}/404.html\n`, '.htaccess');
}

verifyNotFoundPage();
expectIncludes(robots, `Sitemap: ${siteUrl}/sitemap.xml`, 'robots.txt');
for (const route of publicRoutes) {
  expectIncludes(sitemap, `<loc>${siteUrl}/${route}</loc>`, 'sitemap.xml');
}

if (!socialImage.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))) {
  throw new Error('social-preview-v3.png is not a PNG file');
}
if (socialImage.readUInt32BE(16) !== 1200 || socialImage.readUInt32BE(20) !== 630) {
  throw new Error('social-preview-v3.png must be 1200 by 630 pixels');
}

expectIncludes(home, 'href="./apie"', 'index.html');
expectIncludes(home, 'href="./duomenu-katalogas"', 'index.html');
const datasets = await verifyDatasetMarkup();

await access(path.join(outputRoot, 'social-preview.svg'));

console.log(JSON.stringify({
  entry: 'verified',
  canonical: `${siteUrl}/`,
  socialImage: '1200x630 PNG',
  sitemap: 'verified',
  notFound: `${basePath}/404.html`,
  datasets
}, null, 2));
