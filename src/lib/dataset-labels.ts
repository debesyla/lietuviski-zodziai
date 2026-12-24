import type { DataProductType, PublicDataProduct } from './publication';

// Short Lithuanian names shared by the source picker and the data catalogue.
// Source metadata keeps the full original titles.
export const datasetCopy: Record<string, { title: string; description: string }> = {
  'utka-2018-lemmatized-totals': { title: '1 mln. tekstyno lemos (2018)', description: '1 mln. žodžių dabartinės lietuvių kalbos tekstynas (VDU, 2018): lemos ir kalbos dalys.' },
  'dadurkevicius-2020-jcl-lemmas': { title: 'JCL lemos (2020)', description: 'Jungtinis lietuvių kalbos tekstynas (VU, 2020): lemos ir kalbos dalys.' },
  'petkevicius-2025-ccll-lemmas': { title: 'CCLL lemos (2025)', description: 'Dabartinės lietuvių kalbos tekstynas (VDU, 2025): lemų dažniai.' },
  'utka-ccll-wordforms': { title: 'CCLL žanrų profilis', description: 'Žodžio formos dažnis penkiuose tekstų žanruose.' },
  'dadurkevicius-dml6-vs-jcl-comparison': { title: 'DML6 žodyno aprėptis', description: 'Kurios JCL žodžių formos aptinkamos žodyne?' },
  'utka-ccll2-war-ukraine-comparison': { title: 'Karo meto vartosena', description: 'Žodžio forma CCLL2, karo meto žiniasklaidoje ir socialiniuose tinkluose.' },
  'vssa-2026-blkt-wordform-profile': { title: 'BLKT žodžio profilis', description: 'Dažnis pagal teksto tipą ir laikotarpį; tik paskelbti suvestiniai duomenys.' },
  'rimkute-2019-alksnis-syntactic-context': { title: 'ALKSNIS sintaksė', description: 'Lemų ryšiai ir sakinių pavyzdžiai.' },
  'bielinskiene-2019-delfi-1grams': { title: 'Delfi.lt viengramiai', description: 'Atskirų tekstyno žetonų dažnumo sąrašas.' },
  'rimkute-2024-matas-v3-frequencies': { title: 'MATAS v3.0 dažniai', description: 'Lemų ir žodžių formų dažniai iš anotuoto tekstyno.' },
  'kapociute-dzikiene-2017-parliament-frequency-aggregates': { title: 'Parlamento kalbų dažniai', description: 'Viso tekstyno lemų ir žodžių formų suvestinės.' },
  'zemriete-2025-lithuanian-homoforms': { title: 'Lietuvių homoformos', description: 'Vienodai rašomų formų analizės.' },
  'raskinis-2025-foreign-name-transliterations': { title: 'Užsienio vardų atitikmenys', description: 'Vardų perteikimo poros ir atitikčių skaičiai.' },
  'birvinskaite-2026-lithuanian-basketball-slang': { title: 'Krepšinio žargonas', description: 'Lietuviški krepšinio žargono įrašai.' },
  'rimkute-morphemic-dictionary': { title: 'Morfemikos žodynas', description: '72325 įrašai iš trijų 2011 m. žodyno tomų.' }
};

export function datasetTitle(id: string, fallback: string) {
  return datasetCopy[id]?.title ?? fallback;
}

export function datasetDescription(id: string, fallback: string) {
  return datasetCopy[id]?.description ?? fallback;
}

/** What the numbers must not be read as; shown in the catalogue and in its structured data. */
export function datasetLimitation(product: PublicDataProduct) {
  const sourceSpecificLimits: Record<string, string> = {
    'kapociute-dzikiene-2017-parliament-frequency-aggregates': 'Pateikiamos tik viso tekstyno suvestinės; tai nėra autorystės nustatymo, politikų reitingavimo, citatų ar kalendorinės analizės priemonė.',
    'vssa-2026-blkt-wordform-profile': 'BLKT nėra reprezentatyvus visos lietuvių kalbos portretas, nes jame vyrauja žiniasklaida ir dokumentai. Tokenizatoriaus raidžių sekos nėra taisyklingumo ar lietuviškumo įvertinimas. Ieškoma tik viena tiksli forma; neskelbiami reitingai, potipiai, sankirtos ar saugos slenksčio nepasiekusios pjūvių šeimos.',
    'rimkute-morphemic-dictionary': 'Dažniai aprašo tik žodyno šaltinio tekstyną. PDF turi 61 eilute daugiau nei vėlesnei gyvai „Morfema“ bazei nurodomi 72264 įrašai; gyvos bazės skaičius pateikiamas tik kontekstui, o ne kaip išgavimo tikslas. Tai nėra gyvos bazės eksportas.'
  };
  if (sourceSpecificLimits[product.id]) return sourceSpecificLimits[product.id];
  if (product.publication.reason) return product.publication.reason;

  const limits: Record<DataProductType, string> = {
    'generic-frequency-dataset': 'Skaičiai nėra bendras visos lietuvių kalbos populiarumo reitingas.',
    'chunked-wordform-list': 'Bendras ir subkorpusų dažnius reikia interpretuoti atskirai; tai nėra vienas bendras kalbos reitingas.',
    'chunked-frequency-list': 'Kiekvienas skaičius aprašo tik nurodytą tekstyną, o ne visą lietuvių kalbą.',
    'chunked-derived-frequency-list': 'Dažniai priklauso nuo šaltinio anotavimo ir atrankos; jie nėra bendras vartosenos matas.',
    'chunked-lexical-collection': 'Tai nėra dažnumo sąrašas: laukai ir reikšmės išlaiko konkretaus šaltinio paskirtį.',
    'chunked-syntactic-context': 'Kontekstai ir ryšiai aprašo tik šį medyną; iš jų negalima daryti bendrų kalbos vartosenos išvadų.',
    'chunked-comparison': 'Metrikos yra skirtos tik nurodytiems šaltiniams palyginti, o ne jų dažniams sudėti ar reitinguoti.',
    'metadata-only': 'Viešai pateiktas tik aprašas; žodyno eilutės, PDF puslapiai ir iš jų išgauti duomenys neskelbiami.'
  };
  return limits[product.productType];
}
