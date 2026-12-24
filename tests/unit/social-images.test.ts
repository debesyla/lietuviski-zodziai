import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterAll, beforeAll, expect, it, vi } from 'vitest';
import { researchPages } from '../../src/lib/research-tools';
import { socialImages, type SocialImage } from '../../src/lib/server/social-cards';
import published from '../../src/lib/social-images.json';

const staticRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../static');

let images: SocialImage[];
beforeAll(async () => {
  vi.stubGlobal('fetch', async (url: string) => new Response(await readFile(path.join(staticRoot, url))));
  images = await socialImages();
});
afterAll(() => vi.unstubAllGlobals());

// When this fails, run `npm run social:build` and commit the new files; a
// published image that changes also needs the next VERSION.
it('matches the published data and copy', async () => {
  expect(images.map(({ id }) => id)).toEqual(researchPages.map(({ id }) => id));
  expect(Object.fromEntries(images.map(({ id, file, alt }) => [id, { file, alt }]))).toEqual(published);
  for (const { file, svg } of images) {
    expect(await readFile(path.join(staticRoot, file.replace(/\.png$/, '.svg')), 'utf8'), file).toBe(svg);
  }
});

it('names the source in every alt text', () => {
  const sources = { 'zanru-profilis': 'CCLL', 'blkt-profilis': 'BLKT', 'karo-zodziu-palyginimas': 'CCLL2', sintakse: 'ALKSNIS', 'zodyno-apreptis': 'DML6', 'krepsinio-zargonas': 'Krepšinio žargono duomenų bazė', homoformos: 'homoformų sąrašas', morfemika: 'Rimkutė, Kazlauskienė, Raškinis 2011', vardai: 'Užsienio vardų porų sąrašas', 'kiti-sarasai': 'Seimo kalb' };
  for (const { id, alt } of images) expect(alt).toContain(sources[id as keyof typeof sources]);
});

it('shows the results the site is known for, with their units', () => {
  const svg = (id: string) => images.find((image) => image.id === id)!.svg;
  expect(svg('blkt-profilis')).toMatch(/>38,8×<[^]*pavartojimai milijonui žodžių · BLKT/);
  expect(svg('karo-zodziu-palyginimas')).toMatch(/>180×<[^]*pavartojimai 100 mln\. žodžių/);
  // The rights notice asks to name the authors and to call the data modified.
  expect(svg('morfemika')).toMatch(/>Rimkutė, Kazlauskienė, Raškinis 2011, [^]*>pakeisti duomenys/);
  expect(svg('sintakse')).toContain('lemos „žmogus“ pavartojimai · ALKSNIS');
});
