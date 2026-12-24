// One-sentence readouts for research results. They restate values already on
// screen and name each source; they never add a measure or a combined score.
import { formatNumber, pluralLt } from './utils';

export type Readout = { figure: string; text: string };
export type RateRow = { label: string; value: number | null };
/** Counting each different word form once, or every use of it. */
export type CoverageMeasure = 'types' | 'tokens';
/** The share of one frequency band that has a dictionary entry, from 0 to 1. */
export type CoverageRow = { minimum: number; maximum: number | null; value: number };

function formatRate(value: number) {
  return formatNumber(value, { maximumFractionDigits: 2 });
}

function formatRatio(ratio: number) {
  return formatNumber(ratio, { maximumFractionDigits: ratio >= 100 ? 0 : 1 });
}

/** "16,1 karto", but "8 kartus" and "10 kartų": decimals take the genitive singular. */
export function timesPhrase(ratio: number) {
  const formatted = formatRatio(ratio);
  if (formatted.includes(',')) return `${formatted} karto`;
  const whole = Math.round(ratio * (ratio >= 100 ? 1 : 10)) / (ratio >= 100 ? 1 : 10);
  return `${formatted} ${pluralLt(whole, ['kartą', 'kartus', 'kartų'])}`;
}

/** Ends a sentence once, so a place like "1990–2004 m." is not followed by a second full stop. */
function sentence(text: string) {
  return text.endsWith('.') ? text : `${text}.`;
}

/**
 * The sentence a visitor shares: the readout on screen, with its source named
 * when the sentence itself does not. Without a readout there is no value to
 * share, only the word and the page's question.
 */
export function shareText(word: string, page: { question: string; source: string }, readout?: string) {
  if (!readout) return `„${word}“. ${page.question}`;
  // Two sources are written "JCL + DML6"; the dictionary sentence names each.
  return page.source.split(' + ').every((source) => readout.includes(source)) ? readout : `${sentence(readout)} Šaltinis – ${page.source}.`;
}

/** Below this multiplier two rates read as "about the same". */
const SAME_RATE = 1.05;

function capitalise(text: string) {
  return text.charAt(0).toLocaleUpperCase('lt-LT') + text.slice(1);
}

function isObserved(row: RateRow): row is { label: string; value: number } {
  return row.value !== null && row.value > 0;
}

/** "2548 pavartojimai", but "1 pavartojimas" and "2,5 pavartojimo". */
function usesPhrase(value: number) {
  const formatted = formatNumber(value, { maximumFractionDigits: 2 });
  if (formatted.includes(',')) return `${formatted} pavartojimo`;
  return `${formatted} ${pluralLt(Math.round(value), ['pavartojimas', 'pavartojimai', 'pavartojimų'])}`;
}

/** Wartime-style contrast between two named sources, from log2(numerator / denominator). */
export function pairReadout(word: string, numerator: string, denominator: string, logRatio: number): Readout {
  const ratio = Math.pow(2, Math.abs(logRatio));
  if (ratio < SAME_RATE) {
    return { figure: '≈1×', text: `Šaltiniuose „${numerator}“ ir „${denominator}“ forma „${word}“ vartojama maždaug vienodai dažnai.` };
  }
  const direction = logRatio > 0 ? 'dažniau' : 'rečiau';
  return {
    figure: `${formatRatio(ratio)}×`,
    text: `Šaltinyje „${numerator}“ forma „${word}“ pavartota ${timesPhrase(ratio)} ${direction} nei šaltinyje „${denominator}“.`
  };
}

/**
 * When the reference source has no value, there is no ratio to state: the form
 * was not observed there, which is not zero. Name that and the highest rate
 * elsewhere instead.
 */
export function unobservedReferenceReadout(word: string, reference: string, rows: RateRow[], unit: string): Readout | null {
  const top = rows.filter(isObserved).sort((a, b) => b.value - a.value)[0];
  if (!top) return null;
  return {
    figure: formatRate(top.value),
    text: `Šaltinyje „${reference}“ forma „${word}“ neaptikta, o šaltinyje „${top.label}“ – ${usesPhrase(top.value)} ${unit}.`
  };
}

/**
 * Where a form is most and least frequent across the slices of one source.
 * `place` turns a slice label into a Lithuanian locative phrase. Rows without
 * a value were not observed and are left out rather than read as zero.
 */
export function spreadReadout(word: string, rows: RateRow[], place: (label: string) => string, verb: string): Readout | null {
  const observed = rows
    .filter((row): row is { label: string; value: number } => row.value !== null && row.value > 0)
    .sort((a, b) => b.value - a.value);
  const [top, runnerUp] = observed;
  const bottom = observed[observed.length - 1];
  if (!top) return null;
  if (observed.length === 1) {
    return { figure: formatRate(top.value), text: `Forma „${word}“ aptikta tik ${place(top.label)}: ${formatRate(top.value)} milijonui žodžių.` };
  }

  const ratio = top.value / bottom.value;
  if (ratio < SAME_RATE) {
    return { figure: '≈1×', text: `Forma „${word}“ visur ${verb} maždaug vienodai dažnai: apie ${formatRate(top.value)} milijonui žodžių.` };
  }
  let text = sentence(`Forma „${word}“ dažniausiai ${verb} ${place(top.label)} (${formatRate(top.value)} milijonui žodžių) – ${timesPhrase(ratio)} dažniau nei ${place(bottom.label)}`);
  if (observed.length > 2 && runnerUp.value / top.value >= 1 / SAME_RATE) {
    text += ` ${sentence(`Beveik tiek pat – ${place(runnerUp.label)}`)}`;
  }
  return { figure: `${formatRatio(ratio)}×`, text };
}

/**
 * A follow-up sentence for the two slices a page's question names, such as
 * fiction and periodicals. It is left out when either slice was not observed,
 * or when the pair is already the most and least frequent slice, which
 * `spreadReadout` states.
 */
export function namedPairSentence(rows: RateRow[], firstLabel: string, secondLabel: string, place: (label: string) => string): string | null {
  const first = rows.find((row) => row.label === firstLabel);
  const second = rows.find((row) => row.label === secondLabel);
  if (!first || !second || !isObserved(first) || !isObserved(second)) return null;

  const observed = rows.filter(isObserved).sort((a, b) => b.value - a.value);
  const extremes = [observed[0].label, observed[observed.length - 1].label];
  if (extremes.includes(firstLabel) && extremes.includes(secondLabel)) return null;

  const [high, low] = first.value >= second.value ? [first, second] : [second, first];
  const ratio = high.value / low.value;
  if (ratio < SAME_RATE) return sentence(`${capitalise(place(firstLabel))} ir ${place(secondLabel)} – maždaug vienodai`);
  return sentence(`${capitalise(place(high.label))} – ${timesPhrase(ratio)} dažniau nei ${place(low.label)}`);
}

/** "80,5 %"; a share too small to show at one decimal is not rounded to zero. */
export function formatPercent(value: number) {
  if (value > 0 && value < 0.0005) return '<0,1 %';
  return formatNumber(value, { style: 'percent', maximumFractionDigits: 1 });
}

/** "bent 1000 kartų", "2–4 kartus", "1 kartą". */
function bandPhrase({ minimum, maximum }: CoverageRow) {
  const last = maximum ?? minimum;
  const times = pluralLt(last, ['kartą', 'kartus', 'kartų']);
  if (maximum === null) return `bent ${formatNumber(minimum)} ${times}`;
  return minimum === maximum ? `${formatNumber(minimum)} ${times}` : `${formatNumber(minimum)}–${formatNumber(maximum)} ${times}`;
}

/**
 * The dictionary share of the most frequent band next to the least frequent
 * one. Bands come in ascending order and are never averaged into one figure.
 * The dictionary answers for word forms, so the sentence says so in both modes.
 * Each share is of its own band, so the uses sentence must not read as a share
 * of every use in the corpus.
 */
export function coverageReadout(rows: CoverageRow[], measure: CoverageMeasure): Readout | null {
  const top = rows[rows.length - 1];
  if (!top) return null;
  const bottom = rows.length > 1 ? rows[0] : null;
  const figure = formatPercent(top.value);
  const [preposition, text] = measure === 'types'
    ? ['iš', `Iš skirtingų žodžių formų, kurios JCL pavartotos ${bandPhrase(top)}, DML6 įrašą turi ${figure}`]
    : ['tarp', `Tarp žodžių formų, kurios JCL pavartotos ${bandPhrase(top)}, turinčioms DML6 įrašą tenka ${figure} šios grupės pavartojimų`];
  const contrast = bottom ? `, o ${preposition} pavartotų ${bandPhrase(bottom)} – ${formatPercent(bottom.value)}` : '';
  return { figure, text: sentence(`${text}${contrast}`) };
}

/** The whole-treebank counts of one ALKSNIS lemma. */
export type LemmaCounts = { lemma: string; tokenCount: number; headEdgeCount: number; dependentEdgeCount: number; rootEdgeCount: number };

/**
 * How often a lemma occurs in the treebank and in which role.
 *
 * Every occurrence is either a dependent or a sentence root, and the source
 * counts roots among the dependents, so those two add up to the occurrences.
 * `headEdgeCount` is something else: the words that depend on the lemma. One
 * occurrence can have several or none, so it is never given as a share of the
 * occurrences.
 */
export function syntaxReadout({ lemma, tokenCount, headEdgeCount, dependentEdgeCount, rootEdgeCount }: LemmaCounts): Readout {
  const dependent = dependentEdgeCount - rootEdgeCount;
  const always = tokenCount > 1 ? 'visada ' : '';
  let roles = `: ${timesPhrase(dependent)} kaip priklausomasis žodis ir ${timesPhrase(rootEdgeCount)} kaip sakinio šaknis`;
  if (rootEdgeCount === 0) roles = `, ${always}kaip priklausomasis žodis`;
  else if (dependent === 0) roles = `, ${always}kaip sakinio šaknis`;
  let heads = `Kiti žodžiai nuo jos priklauso ${timesPhrase(headEdgeCount)}.`;
  if (headEdgeCount === 1) heads = 'Kitas žodis nuo jos priklauso 1 kartą.';
  else if (headEdgeCount === 0) heads = 'Nuo jos priklausančių žodžių neaptikta.';
  return {
    figure: formatNumber(tokenCount),
    text: `Lema „${lemma}“ ALKSNIS medyne pavartota ${timesPhrase(tokenCount)}${roles}. ${heads}`
  };
}
