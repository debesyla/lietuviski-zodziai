// The 1200×630 share image of every research page: its question and the result
// for its homepage example. Everything is computed from the published data with
// the page's own loaders and readouts, so an image cannot say what the page
// does not. `scripts/prepare-social-images.mjs` writes the files; a unit test
// recomputes them.
import { loadBasketballSlang, searchSlang } from '$lib/basketball-slang';
import { loadBlktWordformProfile, lookupBlktWordform } from '$lib/blkt-wordform-profile';
import { loadCcllGenreProfile, lookupCcllGenreWord, ratePerMillion } from '$lib/ccll-genre-profile';
import { loadDml6CoverageProfile } from '$lib/dml6-coverage';
import { searchForeignNames } from '$lib/foreign-names';
import { searchHomoforms } from '$lib/homoforms';
import { searchMorphemicDictionary } from '$lib/morphemic-dictionary';
import { coverageReadout, formatPercent, namedPairSentence, pairReadout, shareText, spreadReadout, syntaxReadout, type RateRow } from '$lib/readout';
import { researchPage, researchPages } from '$lib/research-tools';
import { loadLookupIndex } from '$lib/source-lookup';
import { loadSyntaxOverview, searchSyntaxLemmas } from '$lib/syntax-context';
import { loadTopWordList, topListSource, topWordsReadout } from '$lib/top-words';
import { formatNumber, pluralLt } from '$lib/utils';
import { loadWarContrastProfile, logRatioForPair, lookupWarContrastWord } from '$lib/war-contrast';

type Card = {
  /** The large figure of the page's headline, or the name of a slang entry. */
  figure: string;
  text: string;
  rows: RateRow[];
  format?: (value: number) => string;
  /** The end of the bar scale; the largest value when left out. */
  maximum?: number;
  /** A second sentence or a caveat that the page shows with the figure. */
  note?: string;
  /** Authors that the source's rights notice asks to name; the alt text names them as the source. */
  credit?: string;
  /** The source of this example, when the page covers several. */
  source?: string;
  /** What the bars count, and the source. */
  caption: string;
};

export type SocialImage = { id: string; file: string; alt: string; svg: string };

/** A changed image needs a new name, because social networks keep the old one by address. */
const VERSION = 1;

function found<T>(value: T | null | undefined, id: string): T {
  if (value === null || value === undefined) throw new Error(`No example result for the share image of ${id}`);
  return value;
}

const index = (id: string) => loadLookupIndex(found(researchPage(id).productId, id));
const unique = (values: string[]) => [...new Set(values)];

const cards: Record<string, (id: string, example: string) => Promise<Card>> = {
  'zanru-profilis': async (id, example) => {
    const profile = await loadCcllGenreProfile();
    const result = found(await lookupCcllGenreWord(profile, example), id);
    const rows = profile.sources.map((source) => ({ label: source.label, value: ratePerMillion(profile, result, source.id) }));
    const label = (sourceId: string) => found(profile.sources.find((source) => source.id === sourceId), id).label;
    const place = (genre: string) => `žanre „${genre}“`;
    return {
      ...found(spreadReadout(result.word, rows, place, 'vartojama'), id),
      rows,
      // The two genres that the question names.
      note: found(namedPairSentence(rows, label('fiction'), label('periodicals'), place), id),
      caption: 'pavartojimai milijonui žodžių · CCLL'
    };
  },
  'blkt-profilis': async (id, example) => {
    const result = found(await lookupBlktWordform(await loadBlktWordformProfile(), example), id);
    const rows = found(result.periods, id).map((period) => ({ label: period.label, value: period.ratePerMillion }));
    return {
      ...found(spreadReadout(result.word, rows, (label) => `${label} m.`, 'vartota'), id),
      rows,
      note: 'Laikotarpių tekstų rinkiniai skiriasi, todėl skirtumas nebūtinai rodo kalbos pokytį.',
      caption: 'pavartojimai milijonui žodžių · BLKT'
    };
  },
  'karo-zodziu-palyginimas': async (id, example) => {
    const profile = await loadWarContrastProfile();
    const result = found(await lookupWarContrastWord(profile, example), id);
    const label = (sourceId: string) => found(profile.sources.find((source) => source.id === sourceId), id).label;
    // The largest contrast against the ordinary corpus, as in the page's headline.
    const strongest = found(profile.contrast.pairs
      .filter((pair) => label(pair.denominatorSource) === 'CCLL2')
      .map((pair) => ({ pair, logRatio: found(logRatioForPair(profile, result, pair.id), id) }))
      .sort((a, b) => Math.abs(b.logRatio) - Math.abs(a.logRatio))[0], id);
    return {
      ...pairReadout(result.word.toLocaleLowerCase('lt-LT'), label(strongest.pair.numeratorSource), label(strongest.pair.denominatorSource), strongest.logRatio),
      rows: profile.sources.map((source) => ({ label: source.label, value: result.metrics[source.id]?.tokenCount ?? null })),
      caption: 'pavartojimai 100 mln. žodžių'
    };
  },
  sintakse: async (id, example) => {
    const { manifest } = await loadSyntaxOverview();
    const { matches } = await searchSyntaxLemmas(manifest, example);
    const lemma = found(matches.find((match) => match.lemma === example), id);
    return {
      ...syntaxReadout(lemma),
      // The two roles that add up to the occurrences; the words that depend on the lemma are something else.
      rows: [
        { label: 'priklausomasis žodis', value: lemma.dependentEdgeCount - lemma.rootEdgeCount },
        { label: 'sakinio šaknis', value: lemma.rootEdgeCount }
      ],
      maximum: lemma.tokenCount,
      caption: `lemos „${lemma.lemma}“ pavartojimai · ALKSNIS`
    };
  },
  'zodyno-apreptis': async (id) => {
    const { summary } = await loadDml6CoverageProfile();
    const rows = summary.bands.map((band) => ({
      minimum: band.minimum,
      maximum: band.maximum,
      label: band.maximum === null ? `${band.minimum}+` : band.minimum === band.maximum ? `${band.minimum}` : `${band.minimum}–${band.maximum}`,
      value: band.categories.filter((category) => category.coverageCode !== 0).reduce((sum, category) => sum + category.typeCount, 0) / band.typeCount
    }));
    return { ...found(coverageReadout(rows, 'types'), id), rows, format: formatPercent, maximum: 1, caption: 'DML6 įrašą turinčių formų dalis pagal dažnumą JCL' };
  },
  'krepsinio-zargonas': async (id, example) => {
    const [entry] = searchSlang((await loadBasketballSlang()).entries, example).exact;
    return { figure: found(entry, id).entry, text: entry.senses.flatMap((sense) => sense.definitions).join('; '), rows: [], caption: 'krepšinio žargono duomenų bazė' };
  },
  homoformos: async (id, example) => {
    const { exact } = await searchHomoforms(await index(id), example);
    const lemmas = unique(exact.map((analysis) => analysis.lemma));
    return {
      figure: found(exact[0], id).homoform,
      text: `${exact.length} ${pluralLt(exact.length, ['gramatinė analizė', 'gramatinės analizės', 'gramatinių analizių'])}, ${lemmas.length} ${pluralLt(lemmas.length, ['lema', 'lemos', 'lemų'])}: ${lemmas.map((lemma) => `„${lemma}“`).join(', ')}`,
      rows: [],
      caption: 'lietuvių kalbos homoformų sąrašas'
    };
  },
  morfemika: async (id, example) => {
    const { exact } = await searchMorphemicDictionary(await index(id), example);
    return {
      figure: found(exact[0], id).wordform,
      text: unique(exact.map((entry) => entry.analysis)).join(', '),
      rows: [],
      credit: 'Rimkutė, Kazlauskienė, Raškinis 2011, „Dažninis lietuvių kalbos morfemikos žodynas“',
      caption: 'pakeisti duomenys'
    };
  },
  vardai: async (id, example) => {
    const { exact } = await searchForeignNames(await index(id), example);
    // Written as in the source, first pairs first: one string, then the other in parentheses.
    const pairs = exact.slice(0, 2).map(({ first, parenthesized }) => `${first} (${parenthesized})`);
    return {
      figure: example,
      text: `${found(exact.length || null, id)} ${pluralLt(exact.length, ['pora', 'poros', 'porų'])}, pirmosios sąraše: ${pairs.join(', ')}.`,
      rows: [],
      note: 'Poros surinktos automatiškai, todėl yra klaidų. Tai ne rašybos patarimas.',
      caption: 'užsienio vardų porų sąrašas'
    };
  },
  'kiti-sarasai': async () => {
    const source = topListSource('seimas');
    const list = await loadTopWordList(source);
    return {
      ...topWordsReadout(list, source),
      rows: list.words.slice(0, 5).map((word) => ({ label: word.entry, value: word.count })),
      source: source.label,
      caption: `lemų pavartojimai · ${source.label}`
    };
  }
};

export async function socialImages(): Promise<SocialImage[]> {
  return Promise.all(researchPages.map(async ({ id, example = '' }) => {
    const card = await found(cards[id], id)(id, example);
    const page = researchPage(id);
    const { question } = page;
    const answer = card.rows.length > 0 ? card.text : `${card.figure}: ${card.text}`;
    // The image names its source in the last line, so the alt text names it too.
    const alt = `${question} ${shareText(example, { question, source: card.source ?? page.source }, [answer, card.note].filter(Boolean).join(' '))}`;
    return { id, file: `social-${id}-v${VERSION}.png`, alt, svg: cardSvg(question, alt, card) };
  }));
}

// Menlo and DejaVu Sans Mono are equally wide, so lines can be broken by counting characters.
const CHARACTER_WIDTH = 0.602;
const LEFT = 80;
const RIGHT = 1120;

function escapeXml(text: string) {
  return text.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('"', '&quot;');
}

function wrap(text: string, width: number, fontSize: number) {
  const limit = Math.floor(width / (fontSize * CHARACTER_WIDTH));
  const lines = [''];
  for (const word of text.split(' ')) {
    const line = lines[lines.length - 1];
    if (!line) lines[lines.length - 1] = word;
    else if (line.length + 1 + word.length <= limit) lines[lines.length - 1] = `${line} ${word}`;
    else lines.push(word);
  }
  return lines;
}

/** The look of `static/social-preview.svg`: amber monospace on #222, bars on a dim track. */
function cardSvg(question: string, alt: string, { figure, text, rows, format, maximum, note, credit, caption }: Card) {
  const parts: string[] = [];
  const line = (x: number, y: number, size: number, content: string, attributes = '') =>
    parts.push(`<text x="${x}" y="${y}" font-size="${size}"${attributes}>${escapeXml(content)}</text>`);

  // The question, with the dimmed `// dago` kept in one piece at its end.
  const heading = wrap(`${question} //\u00a0dago`, RIGHT - LEFT, 42);
  heading.forEach((content, index) => {
    const [words, mark] = content.split('//');
    const dimmed = mark === undefined ? '' : `<tspan fill-opacity="0.4">//${mark}</tspan>`;
    parts.push(`<text x="${LEFT}" y="${104 + index * 52}" font-size="42" font-weight="700">${escapeXml(words)}${dimmed}</text>`);
  });

  const top = 104 + (heading.length - 1) * 52;
  if (rows.length === 0) {
    // No measurement to draw: the entry and its meaning fill the image.
    line(LEFT, top + 150, 80, figure, ' font-weight="700"');
    wrap(text, RIGHT - LEFT, 34).forEach((content, index) => line(LEFT, top + 225 + index * 48, 34, content));
  } else {
    line(LEFT, top + 112, 80, figure, ' font-weight="700"');
    const textLeft = Math.round(LEFT + figure.length * 80 * CHARACTER_WIDTH + 40);
    const lines = wrap(text, RIGHT - textLeft, 24);
    lines.forEach((content, index) => line(textLeft, top + 62 + index * 30, 24, content));

    const barLeft = Math.round(LEFT + Math.max(...rows.map((row) => row.label.length)) * 24 * CHARACTER_WIDTH + 32);
    const barWidth = 960 - barLeft;
    const scale = maximum ?? Math.max(...rows.map((row) => row.value ?? 0));
    const show = format ?? ((value: number) => formatNumber(value, { maximumFractionDigits: 2 }));
    // The bars share the space between the sentence and the last lines.
    const areaTop = top + Math.max(120, 62 + (lines.length - 1) * 30) + 20;
    const areaBottom = note ? 526 : 552;
    const step = Math.min(56, (areaBottom - areaTop) / rows.length);
    const firstRow = (areaTop + areaBottom - step * rows.length) / 2 + step / 2;
    rows.forEach((row, index) => {
      const y = Math.round(firstRow + index * step);
      line(LEFT, y + 8, 24, row.label);
      parts.push(`<rect x="${barLeft}" y="${y - 12}" width="${barWidth}" height="24" fill-opacity="0.12" />`);
      if (row.value !== null) parts.push(`<rect x="${barLeft}" y="${y - 12}" width="${Math.round((row.value / scale) * barWidth)}" height="24" />`);
      line(RIGHT, y + 8, 24, row.value === null ? 'Neaptikta' : show(row.value), ' text-anchor="end"');
    });
  }
  if (note ?? credit) line(LEFT, 556, 20, (note ?? credit)!, ' fill-opacity="0.65"');
  line(LEFT, 586, 20, `${caption} · dago.lt/zodziai`, ' fill-opacity="0.65"');

  return `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630" viewBox="0 0 1200 630" role="img" aria-labelledby="title">
  <title id="title">${escapeXml(alt)}</title>
  <rect width="1200" height="630" fill="#222" />
  <g font-family="Menlo, 'DejaVu Sans Mono', monospace" fill="#ffbf00">
    ${parts.join('\n    ')}
  </g>
</svg>
`;
}
