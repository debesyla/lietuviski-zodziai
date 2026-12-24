import { readFile } from 'node:fs/promises';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { loadBlktWordformProfile, lookupBlktWordform } from '../../src/lib/blkt-wordform-profile';
import { timesPhrase } from '../../src/lib/readout';
import { researchPages, researchTool } from '../../src/lib/research-tools';
import { loadWarContrastProfile, logRatioForPair, lookupWarContrastWord } from '../../src/lib/war-contrast';

// The page modules read the published files exactly as a browser would.
beforeEach(() => vi.stubGlobal('fetch', async (url: string) => new Response(await readFile(`static${url}`, 'utf8'))));
afterEach(() => vi.unstubAllGlobals());

const numbers = (text: string) => text.match(/\d+(?:,\d+)?/g);

it('recomputes the BLKT fact from the published counts', async () => {
  const { example, fact } = researchTool('blkt-profilis');
  const result = await lookupBlktWordform(await loadBlktWordformProfile(), example!);
  const rate = (id: string) => result!.periods!.find((period) => period.id === id)!.ratePerMillion;
  const times = timesPhrase(rate('1922-1940') / rate('2008-2026'));

  expect(fact!.text).toBe(`forma „${example}“ 1922–1940 m. tekstuose pavartota ${times} dažniau nei 2008–2026 m.`);
  expect(fact!.note).toContain('Laikotarpių tekstų rinkiniai skiriasi, todėl skirtumas nebūtinai rodo kalbos pokytį.');
});

it('recomputes the wartime fact from the published rates', async () => {
  const { example, fact } = researchTool('karo-zodziu-palyginimas');
  const profile = await loadWarContrastProfile();
  const result = await lookupWarContrastWord(profile, example!);
  const pair = profile.contrast.pairs.find((candidate) => candidate.numeratorSource === 'wartime-social' && candidate.denominatorSource === 'ccll2')!;
  const times = timesPhrase(2 ** logRatioForPair(profile, result!, pair.id)!);

  expect(fact!.text).toBe(`forma „${example}“ karo meto socialiniuose tinkluose pavartota ${times} dažniau nei CCLL2 tekstyne.`);
  expect(numbers(fact!.note)).toContain(String(profile.contrast.targetTokens / 1_000_000));
});

it('covers every fact shown, and each names its source', () => {
  const pages = researchPages.filter((page) => page.fact);
  expect(pages.map((page) => page.id)).toEqual(['blkt-profilis', 'karo-zodziu-palyginimas']);
  for (const page of pages) {
    expect(page.fact!.note).toMatch(/^Šaltinis: /);
    expect(page.fact!.note).toContain(page.source);
  }
});
