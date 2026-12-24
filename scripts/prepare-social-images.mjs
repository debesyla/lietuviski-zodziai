// Renders the share image of every research page from the published data:
// static/social-<page>-v<n>.svg and .png, and src/lib/social-images.json with
// the alt texts. Run `npm run social:build` when the data or the copy changes.
import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';
import { createServer } from 'vite';

const repositoryRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const staticRoot = path.join(repositoryRoot, 'static');

process.env.BASE_PATH = '';
const vite = await createServer({
  root: repositoryRoot,
  appType: 'custom',
  logLevel: 'error',
  server: { middlewareMode: true, hmr: false, ws: false, watch: null }
});
// The page loaders fetch root-relative addresses; here those are files under
// static/. Set after the server starts, because SvelteKit replaces fetch too.
globalThis.fetch = async (url) => new Response(await readFile(path.join(staticRoot, String(url))));
const browser = await chromium.launch();
try {
  const { socialImages } = await vite.ssrLoadModule('/src/lib/server/social-cards.ts');
  const page = await browser.newPage({ viewport: { width: 1200, height: 630 } });
  const entries = {};
  for (const { id, file, alt, svg } of await socialImages()) {
    await page.setContent(`<style>body { margin: 0 } svg { display: block }</style>${svg}`);
    const png = await page.screenshot();
    await writeFile(path.join(staticRoot, file), png);
    await writeFile(path.join(staticRoot, file.replace(/\.png$/, '.svg')), svg);
    entries[id] = { file, alt };
    console.log(`${file}: ${Math.round(png.length / 1024)} KB`);
  }
  await writeFile(path.join(repositoryRoot, 'src/lib/social-images.json'), `${JSON.stringify(entries, null, 2)}\n`);
} finally {
  await browser.close();
  await vite.close();
}
