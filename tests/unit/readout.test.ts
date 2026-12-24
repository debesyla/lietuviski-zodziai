import { describe, expect, it } from 'vitest';
import { coverageReadout, formatPercent, namedPairSentence, pairReadout, shareText, spreadReadout, timesPhrase, unobservedReferenceReadout } from '../../src/lib/readout';

const genre = (label: string) => `žanre „${label}“`;

describe('pairReadout', () => {
  it('states the multiplier and direction between two named sources', () => {
    expect(pairReadout('karas', 'Karo meto socialiniai tinklai', 'CCLL2', Math.log2(83_682 / 5_201))).toEqual({
      figure: '16,1×',
      text: 'Šaltinyje „Karo meto socialiniai tinklai“ forma „karas“ pavartota 16,1 karto dažniau nei šaltinyje „CCLL2“.'
    });
    expect(pairReadout('meilė', 'Karo meto socialiniai tinklai', 'CCLL2', Math.log2(2_113 / 9_315)).text).toContain('4,4 karto rečiau');
  });

  it('calls a near-equal pair about the same', () => {
    expect(pairReadout('ir', 'A', 'B', 0.01).figure).toBe('≈1×');
  });
});

describe('spreadReadout', () => {
  it('names the most and least frequent slice and a near tie', () => {
    const readout = spreadReadout('meilė', [
      { label: 'Grožinė literatūra', value: 132.79 },
      { label: 'Negrožinė literatūra', value: 132.25 },
      { label: 'Administraciniai tekstai', value: 38.78 },
      { label: 'Sakytinė kalba', value: 36.73 }
    ], genre, 'vartojama');

    expect(readout).toEqual({
      figure: '3,6×',
      text: 'Forma „meilė“ dažniausiai vartojama žanre „Grožinė literatūra“ (132,79 milijonui žodžių) – 3,6 karto dažniau nei žanre „Sakytinė kalba“. Beveik tiek pat – žanre „Negrožinė literatūra“.'
    });
  });

  it('does not double the full stop after a place ending in "m."', () => {
    const readout = spreadReadout('meilė', [
      { label: '1922–1940', value: 140.94 },
      { label: '1990–2004', value: 17.56 }
    ], (label) => `${label} m.`, 'vartota');

    expect(readout?.text).toBe('Forma „meilė“ dažniausiai vartota 1922–1940 m. (140,94 milijonui žodžių) – 8 kartus dažniau nei 1990–2004 m.');
  });

  it('skips slices where the form was not observed instead of reading them as zero', () => {
    const readout = spreadReadout('x', [
      { label: 'A', value: 4 },
      { label: 'B', value: null },
      { label: 'C', value: 2 }
    ], genre, 'vartojama');

    expect(readout?.text).toContain('2 kartus dažniau nei žanre „C“');
    expect(spreadReadout('x', [{ label: 'A', value: 4 }, { label: 'B', value: null }], genre, 'vartojama')?.text)
      .toBe('Forma „x“ aptikta tik žanre „A“: 4 milijonui žodžių.');
    expect(spreadReadout('x', [{ label: 'A', value: null }], genre, 'vartojama')).toBeNull();
  });
});

describe('unobservedReferenceReadout', () => {
  it('names the missing reference instead of a ratio and gives the highest rate elsewhere', () => {
    expect(unobservedReferenceReadout('dronas', 'CCLL2', [
      { label: 'Karo meto žiniasklaida', value: 2548 },
      { label: 'Karo meto socialiniai tinklai', value: 3813 }
    ], '100 mln. žodžių')).toEqual({
      figure: '3813',
      text: 'Šaltinyje „CCLL2“ forma „dronas“ neaptikta, o šaltinyje „Karo meto socialiniai tinklai“ – 3813 pavartojimų 100 mln. žodžių.'
    });
  });

  it('agrees the noun with the number and gives nothing when no source has a value', () => {
    expect(unobservedReferenceReadout('x', 'A', [{ label: 'B', value: 21 }], 'u')?.text).toContain('21 pavartojimas u.');
    expect(unobservedReferenceReadout('x', 'A', [{ label: 'B', value: 2.5 }], 'u')?.text).toContain('2,5 pavartojimo u.');
    expect(unobservedReferenceReadout('x', 'A', [{ label: 'B', value: null }], 'u')).toBeNull();
  });
});

describe('namedPairSentence', () => {
  const rows = [
    { label: 'Grožinė literatūra', value: 132.79 },
    { label: 'Negrožinė literatūra', value: 132.25 },
    { label: 'Periodika', value: 88.72 },
    { label: 'Sakytinė kalba', value: 36.73 }
  ];

  it('compares the two slices a question names', () => {
    expect(namedPairSentence(rows, 'Grožinė literatūra', 'Periodika', genre))
      .toBe('Žanre „Grožinė literatūra“ – 1,5 karto dažniau nei žanre „Periodika“.');
    expect(namedPairSentence(rows, 'Periodika', 'Grožinė literatūra', genre))
      .toBe('Žanre „Grožinė literatūra“ – 1,5 karto dažniau nei žanre „Periodika“.');
  });

  it('calls a near-equal pair about the same', () => {
    expect(namedPairSentence(rows, 'Grožinė literatūra', 'Negrožinė literatūra', genre))
      .toBe('Žanre „Grožinė literatūra“ ir žanre „Negrožinė literatūra“ – maždaug vienodai.');
  });

  it('leaves out a pair the spread readout already states, and unobserved slices', () => {
    expect(namedPairSentence(rows, 'Grožinė literatūra', 'Sakytinė kalba', genre)).toBeNull();
    expect(namedPairSentence([...rows, { label: 'Administraciniai tekstai', value: null }], 'Administraciniai tekstai', 'Periodika', genre)).toBeNull();
    expect(namedPairSentence(rows, 'Nėra', 'Periodika', genre)).toBeNull();
  });
});

describe('timesPhrase', () => {
  it('agrees the noun with the number', () => {
    expect(timesPhrase(16.08)).toBe('16,1 karto');
    expect(timesPhrase(2)).toBe('2 kartus');
    expect(timesPhrase(8.01)).toBe('8 kartus');
    expect(timesPhrase(10)).toBe('10 kartų');
    expect(timesPhrase(15)).toBe('15 kartų');
    expect(timesPhrase(21)).toBe('21 kartą');
    expect(timesPhrase(1068.4)).toBe('1068 kartus');
  });
});

describe('coverageReadout', () => {
  // Intl puts a no-break space before the percent sign.
  const plain = (text?: string) => text?.replaceAll('\u00a0', ' ');

  it('contrasts the most and least frequent bands for different forms', () => {
    const readout = coverageReadout([
      { minimum: 1, maximum: 1, value: 0.13778 },
      { minimum: 2, maximum: 999, value: 0.42 },
      { minimum: 1000, maximum: null, value: 0.80531 }
    ], 'types');
    expect(plain(readout?.figure)).toBe('80,5 %');
    expect(plain(readout?.text)).toBe('Iš skirtingų žodžių formų, kurios JCL pavartotos bent 1000 kartų, DML6 įrašą turi 80,5 %, o iš pavartotų 1 kartą – 13,8 %.');
  });

  it('names uses as the counted unit in the other mode', () => {
    const readout = coverageReadout([
      { minimum: 1, maximum: 1, value: 0.13778 },
      { minimum: 1000, maximum: null, value: 0.91933 }
    ], 'tokens');
    expect(plain(readout?.figure)).toBe('91,9 %');
    expect(plain(readout?.text)).toBe('Tarp žodžių formų, kurios JCL pavartotos bent 1000 kartų, turinčioms DML6 įrašą tenka 91,9 % šios grupės pavartojimų, o tarp pavartotų 1 kartą – 13,8 %.');
  });

  it('follows the band limits and makes no contrast with a single band', () => {
    expect(coverageReadout([
      { minimum: 2, maximum: 4, value: 0.2 },
      { minimum: 21, maximum: null, value: 0.5 }
    ], 'types')?.text).toMatch(/bent 21 kartą, .* o iš pavartotų 2–4 kartus – /);
    expect(plain(coverageReadout([{ minimum: 1, maximum: null, value: 0.5 }], 'types')?.text))
      .toBe('Iš skirtingų žodžių formų, kurios JCL pavartotos bent 1 kartą, DML6 įrašą turi 50 %.');
    expect(coverageReadout([], 'types')).toBeNull();
  });

  it('does not round a tiny share to zero', () => {
    expect(formatPercent(0.0001)).toBe('<0,1 %');
    expect(plain(formatPercent(0))).toBe('0 %');
  });
});

describe('shareText', () => {
  const page = { question: 'Kaip žodžio vartosena keitėsi nuo 1922 metų?', source: 'BLKT' };

  it('names the source once and never invents a value', () => {
    expect(shareText('ponas', page, 'Forma „ponas“ dažniausiai vartota 1922–1940 m.')).toBe('Forma „ponas“ dažniausiai vartota 1922–1940 m. Šaltinis – BLKT.');
    expect(shareText('ponas', page, 'Tekstyne BLKT aptikta.')).toBe('Tekstyne BLKT aptikta.');
    expect(shareText('', { ...page, source: 'JCL + DML6' }, 'JCL pavartotos formos, DML6 įrašą turi.')).toBe('JCL pavartotos formos, DML6 įrašą turi.');
    expect(shareText('ponas', page, 'Be taško gale')).toBe('Be taško gale. Šaltinis – BLKT.');
    expect(shareText('ponas', page)).toBe('„ponas“. Kaip žodžio vartosena keitėsi nuo 1922 metų?');
  });
});
