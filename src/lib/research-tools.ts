import { base } from '$app/paths';

// One inventory of the pages that explore a data product, shared by the homepage
// cards, the catalogue titles and the menu. `unit` says what the page searches,
// because the homepage lists lemmas while most research pages expect an exact form.
export type ResearchPage = {
  id: string;
  path: string;
  /** The published data product the page explores, as listed in the data catalogue. */
  productId: string;
  question: string;
  /** Short lowercase name for the page <title>. */
  pageTitle: string;
  description: string;
  source: string;
  unit: 'žodžio forma' | 'lema' | null;
  example?: string;
};

/** A page about any word: it also has a place in the section menu and the "kitur" links. */
export type ResearchTool = ResearchPage & {
  /** One or two lowercase words, used in the section menu and the "kitur" links. */
  shortLabel: string;
};

export const researchTools: ResearchTool[] = [
  {
    id: 'zanru-profilis',
    path: '/zanru-profilis',
    productId: 'utka-ccll-wordforms',
    question: 'Kur žodis dažnesnis: romanuose ar laikraščiuose?',
    pageTitle: 'žodis pagal žanrą',
    description: 'Grožinė ir negrožinė literatūra, periodika, administraciniai tekstai ir sakytinė kalba.',
    source: 'CCLL',
    unit: 'žodžio forma',
    shortLabel: 'žanrai',
    example: 'meilė'
  },
  {
    id: 'blkt-profilis',
    path: '/blkt-profilis',
    productId: 'vssa-2026-blkt-wordform-profile',
    question: 'Kaip žodžio vartosena keitėsi nuo 1922 metų?',
    pageTitle: 'žodis nuo 1922 metų',
    description: 'Keturi laikotarpiai nuo tarpukario iki šių dienų ir penki teksto tipai.',
    source: 'BLKT',
    unit: 'žodžio forma',
    shortLabel: 'laikotarpiai',
    example: 'ponas'
  },
  {
    id: 'karo-zodziu-palyginimas',
    path: '/karo-zodziu-palyginimas',
    productId: 'utka-ccll2-war-ukraine-comparison',
    question: 'Ar žodis dažnesnis karo meto tekstuose?',
    pageTitle: 'karo meto vartosena',
    description: 'Įprastas tekstynas, karo meto žiniasklaida ir socialiniai tinklai, perskaičiuoti tam pačiam žodžių kiekiui.',
    source: 'CCLL2',
    unit: 'žodžio forma',
    shortLabel: 'karo metas',
    // CCLL2 has no "dronas", so that example could only compare the two wartime sources.
    example: 'okupantai'
  },
  {
    id: 'sintakse',
    path: '/sintakse',
    productId: 'rimkute-2019-alksnis-syntactic-context',
    question: 'Su kuo žodis jungiasi sakinyje?',
    pageTitle: 'žodžio ryšiai sakinyje',
    description: 'Ranka tikrinti sakiniai: kuris žodis kurį pažymi, papildo ar valdo.',
    source: 'ALKSNIS',
    unit: 'lema',
    shortLabel: 'sintaksė',
    example: 'žmogus'
  },
  {
    id: 'zodyno-apreptis',
    path: '/zodyno-apreptis',
    productId: 'dadurkevicius-dml6-vs-jcl-comparison',
    question: 'Ar visi dažni žodžiai yra žodyne?',
    pageTitle: 'ar dažni žodžiai yra žodyne',
    description: 'Jungtinio tekstyno formos, sutikrintos su Dabartinės lietuvių kalbos žodynu, pagal dažnumą.',
    source: 'JCL + DML6',
    unit: null,
    shortLabel: 'žodynas'
  }
];

/**
 * Pages about one specialist collection. They get a homepage card and the
 * catalogue title link and belong to the "Žodžiai" section, but not to the
 * section menu, which is full, nor to the "kitur" links: they hold only the
 * entries of their own collection.
 */
export const specialistCollections: ResearchPage[] = [
  {
    id: 'krepsinio-zargonas',
    path: '/krepsinio-zargonas',
    productId: 'birvinskaite-2026-lithuanian-basketball-slang',
    question: 'Kaip kalba krepšinio aistruoliai?',
    pageTitle: 'krepšinio žargonas',
    description: 'Žargono žodžiai ir posakiai iš rungtynių, interviu ir tinklalaidžių: reikšmės ir pavyzdžiai.',
    source: 'Krepšinio žargono duomenų bazė',
    unit: null,
    example: 'plytų vakarėlis'
  },
  {
    id: 'homoformos',
    path: '/homoformos',
    productId: 'zemriete-2025-lithuanian-homoforms',
    question: 'Kuo skiriasi vienodai parašyti žodžiai?',
    pageTitle: 'homoformos',
    description: '63135 formos, kurias galima suprasti keliaip: jų lemos ir gramatinės analizės.',
    source: 'Lietuvių kalbos homoformų sąrašas',
    unit: 'žodžio forma',
    example: 'mano'
  },
  {
    id: 'morfemika',
    path: '/morfemika',
    productId: 'rimkute-morphemic-dictionary',
    question: 'Iš kokių dalių sudarytas žodis?',
    pageTitle: 'žodžio morfemos',
    description: 'Žodžių formos, suskaidytos į morfemas: 72325 žodyno įrašai. Skelbiama leidus autorių teisių turėtojams.',
    // The rights notice asks to name the authors and to call the data modified.
    source: 'Rimkutė, Kazlauskienė, Raškinis 2011, „Dažninis lietuvių kalbos morfemikos žodynas“, pakeisti duomenys',
    unit: 'žodžio forma',
    example: 'įsipareigojimas'
  },
  {
    id: 'vardai',
    path: '/vardai',
    productId: 'raskinis-2025-foreign-name-transliterations',
    question: 'Kaip įvairiai užrašomi užsienio vardai?',
    pageTitle: 'užsienio vardų užrašymai',
    description: '68167 užrašų poros, automatiškai surinktos iš tekstų, su klaidomis ir nestandartiniais variantais.',
    source: 'Užsienio vardų porų sąrašas',
    unit: null,
    example: 'Shakespeare'
  }
];

export const researchPages: ResearchPage[] = [...researchTools, ...specialistCollections];

function findPage<T extends ResearchPage>(pages: T[], id: string) {
  const page = pages.find((candidate) => candidate.id === id);
  if (!page) throw new Error(`Unknown research page: ${id}`);
  return page;
}

export const researchTool = (id: string) => findPage(researchTools, id);
export const researchPage = (id: string) => findPage(researchPages, id);

/** "karo metas" → "Karo metas" for the menu. */
export function menuLabel(tool: ResearchTool) {
  return tool.shortLabel.charAt(0).toLocaleUpperCase('lt-LT') + tool.shortLabel.slice(1);
}

export function toolUrl(tool: Pick<ResearchPage, 'path'>, word?: string) {
  const url = `${base}${tool.path}`;
  return word ? `${url}?q=${encodeURIComponent(word.trim())}` : url;
}

/** The homepage as a destination for a word: its frequency lists hold lemmas. */
const wordList: WordDestination = { id: 'sarasas', path: '/', unit: 'lema', shortLabel: 'sąrašas' };

export type WordDestination = Pick<ResearchTool, 'id' | 'path' | 'unit' | 'shortLabel'>;

/** Pages that take a one-word `?q=` lookup. */
export const wordDestinations: WordDestination[] = [wordList, ...researchTools.filter((tool) => tool.unit !== null)];
