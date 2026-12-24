<script lang="ts">
  import EntryList from '../../components/EntryList.svelte';
  import LookupExplorer from '../../components/LookupExplorer.svelte';
  import PagedList from '../../components/PagedList.svelte';
  import PageMeta from '../../components/PageMeta.svelte';
  import ResultDownloads from '../../components/ResultDownloads.svelte';
  import SectionHeading from '../../components/SectionHeading.svelte';
  import WordElsewhere from '../../components/WordElsewhere.svelte';
  import { lookupDownloads } from '$lib/lookup-downloads';
  import { abbreviationsIn, morphemes, morphemicCsvFields, morphemicCsvRows, searchMorphemicDictionary, type MorphemicEntry } from '$lib/morphemic-dictionary';
  import { researchPage, toolUrl } from '$lib/research-tools';
  import { site } from '$lib/site';
  import { groupByKey, PREFIX_LIMIT, type LookupIndex } from '$lib/source-lookup';
  import { formatNumber, pluralLt } from '$lib/utils';

  type Found = Awaited<ReturnType<typeof searchMorphemicDictionary>>;

  const tool = researchPage('morfemika');
  let searchedWord = $state('');

  const count = (value: number, forms: [string, string, string]) => `${formatNumber(value)} ${pluralLt(value, forms)}`;
  const entriesPhrase = (value: number) => count(value, ['įrašas', 'įrašai', 'įrašų']);
  const analyses = (entries: MorphemicEntry[]) => [...new Set(entries.map((entry) => entry.analysis))].join(', ');

  function readout({ exact, prefix, truncated }: Found, term: string) {
    if (exact.length > 0) return `${exact[0].wordform}: ${analyses(exact)}. ${entriesPhrase(exact.length)} žodyne.`;
    const found = count(groupByKey(prefix).length, ['žodžio forma', 'žodžių formos', 'žodžių formų']);
    return `Tikslios formos „${term}“ nėra. ${truncated ? 'Rodomos pirmosios' : 'Rasta:'} ${found}.`;
  }

  function downloads(index: LookupIndex, entries: MorphemicEntry[], term: string, scope?: string) {
    return lookupDownloads(index, {
      page: tool.id, term, scope, fields: morphemicCsvFields, rows: morphemicCsvRows(entries),
      records: entries.map((row) => ({
        sourceOrder: row.number, wordform: row.wordform, frequency: row.frequency, morphemicAnalysis: row.analysis,
        lemmaAndMorphology: row.lemmaAndMorphology, volume: row.volume, sourcePage: row.page
      }))
    });
  }
</script>

<PageMeta
  title={`${tool.pageTitle} // dažniausi lietuviški žodžiai`}
  description="Lietuvių kalbos žodžių formos, suskaidytos į morfemas: „Dažninio lietuvių kalbos morfemikos žodyno“ įrašai su tomu ir puslapiu."
  url={site.morphemicDictionaryUrl}
  {tool}
  word={searchedWord}
/>

<main>
  <header class="stack">
    <SectionHeading>{tool.question}</SectionHeading>
    <p>Žodžio forma suskaidyta į morfemas – mažiausias reikšmę turinčias dalis – taip, kaip „Dažniniame lietuvių kalbos morfemikos žodyne“.</p>
  </header>

  <LookupExplorer
    {tool}
    bind:word={searchedWord}
    label="Žodžio forma arba jos pradžia"
    placeholder="pvz., įsipareigojimas"
    hint="Žodyne yra ne visos žodžio formos. Jei tikslios nėra, įveskite tik jos pradžią."
    examples={['įsipareigojimas', 'nebepasirodysiu', 'rasti', 'darbo']}
    search={searchMorphemicDictionary}
    {readout}
    loadFailed="Nepavyko įkelti morfemikos žodyno."
    missingTitle={(term) => `Forma „${term}“ žodyne nerasta.`}
  >
    {#snippet missing()}Žodynas sudarytas iš riboto tekstyno. Tai nereiškia, kad tokio žodžio nėra arba kad jis nevartojamas.{/snippet}

    {#snippet result({ exact, prefix, truncated }, term, index)}
      {#if exact.length > 0}
        {@const explained = abbreviationsIn(exact)}
        <article class="stack word" aria-labelledby="word-title">
          <div class="section-head">
            <h2 id="word-title">{exact[0].wordform}</h2>
            <ResultDownloads {...downloads(index, exact, term)} />
          </div>
          {#if exact.length > 1}<p>Žodyne yra {count(exact.length, ['šios formos įrašas', 'šios formos įrašai', 'šios formos įrašų'])}. Rodomi visi, eilės tvarka kaip šaltinyje.</p>{/if}
          <ul class="entries">
            {#each exact as entry (entry.number)}
              {@const parts = morphemes(entry.analysis)}
              <li>
                <!-- A picture of the literal analysis below, so screen readers skip it. -->
                {#if parts}
                  <p class="morphemes" aria-hidden="true">{#each parts as part}<span>{part}</span>{/each}</p>
                {/if}
                <dl class="facts">
                  <div><dt>Morfeminė analizė žodyne</dt><dd>{entry.analysis}</dd></div>
                  <div><dt>Dažnumas žodyno tekstyne</dt><dd>{formatNumber(entry.frequency)}</dd></div>
                  <div><dt>Vieta žodyne</dt><dd>{entry.volume} tomas, {entry.page} p.</dd></div>
                  <div class="wide"><dt>Lema ir morfologija žodyne</dt><dd>{entry.lemmaAndMorphology}</dd></div>
                </dl>
              </li>
            {/each}
          </ul>
          {#if explained.length > 0}
            <details>
              <summary>Santrumpos</summary>
              <div class="details-body">
                <ul class="abbreviations">
                  {#each explained as [short, name] (short)}<li>{short} – {name}</li>{/each}
                </ul>
              </div>
            </details>
          {/if}
          <WordElsewhere word={exact[0].wordform} />
        </article>
      {/if}
      {#if prefix.length > 0}
        {@const scope = `${truncated ? `pirmosios ${PREFIX_LIMIT} formų` : 'formos'}, kurių pradžia „${term}“`}
        <PagedList
          id="matches-title"
          title={exact.length > 0 ? 'Taip pat rasta' : 'Rastos formos'}
          items={groupByKey(prefix)}
          shownLabel="Rodomos"
          note={truncated
            ? `Rodomos tik pirmosios ${PREFIX_LIMIT} formų, kurių pradžia „${term}“. Kad rastumėte kitas, patikslinkite užklausą.`
            : `Žodžių formos, kurių pradžia „${term}“.`}
          {...downloads(index, prefix, term, scope)}
        >
          {#snippet children(shown)}
            <EntryList labelledby="matches-title" entries={shown.map(({ key, records }) => ({
              id: key, name: records[0].wordform, href: toolUrl(tool, records[0].wordform), preview: analyses(records)
            }))} />
          {/snippet}
        </PagedList>
      {/if}
      {@render notice(index)}
    {/snippet}

    {#snippet start(index)}{@render notice(index)}{/snippet}

    {#snippet reading(index)}
      <dl class="facts">
        <div><dt>Įrašai žodyne</dt><dd>{formatNumber(index.source.records)}</dd></div>
        <div><dt>Skirtingos žodžių formos</dt><dd>{formatNumber(index.summary.distinctStrings)}</dd></div>
        <div><dt>Pavartojimai žodyno tekstyne</dt><dd>{formatNumber(index.summary.numericTotals.frequency)}</dd></div>
      </dl>
      <ul>
        <li>Dažnumas rodo, kiek kartų forma pavartota tekstyne, iš kurio sudarytas žodynas. Tai nėra žodžio vieta visoje lietuvių kalboje.</li>
        <li>Brūkšnelis analizėje skiria morfemas. Didesnės dalys virš jos yra tas pats įrašas, tik be brūkšnelių; sujungus jas brūkšneliais, gaunamas pirminis užrašas.</li>
        <li>Analizėje nepažymėta, kuri dalis yra šaknis, priešdėlis, priesaga ar galūnė, todėl to nerodoma ir čia.</li>
        <li>Ta pati forma žodyne gali būti kelis kartus. Pasikartojantys įrašai palikti.</li>
        <li>Kelios morfologinės reikšmės viename įraše atskirtos kabliataškiais, kaip žodyne.</li>
      </ul>
    {/snippet}

    {#snippet source(index)}
      {#if index.provenance.permission}<p>Leidimas gautas {index.provenance.permission.confirmedOn}. Leidžiama išgauti ir taisyti PDF duomenis, skelbti bei platinti visą išvestinį rinkinį ir statistiką, taip pat pernaudoti su įprastu priskyrimu.</p>{/if}
      <p>Platindami duomenis toliau, palikite šaltinio nuorodą ir nurodykite, kad tai pakeistas išvestinis rinkinys.</p>
      <p lang="en">{index.provenance.modificationNotice}</p>
    {/snippet}
  </LookupExplorer>
</main>

{#snippet notice(index: LookupIndex)}
  <div class="stack rights">
    <p class="note">Šaltinis: {index.provenance.attributionNotice}</p>
    <p class="note">Skelbiama autorių teisių turėtojų leidimu. Duomenys pakeisti: jie automatiškai išgauti iš trijų 2011 m. žodyno PDF tomų ir peržiūrėti. Tai nėra oficialus VDU duomenų bazės eksportas.</p>
  </div>
{/snippet}

<style>
  .word, .rights { overflow-wrap: anywhere; }
  .rights { gap: .5rem; }
  .entries { display: grid; gap: 0; grid-template-columns: minmax(0, 1fr); list-style: none; padding: 0; }
  .entries > li { border-top: 1px solid hsl(var(--theme) / .35); display: grid; gap: 1rem; grid-template-columns: minmax(0, 1fr); padding: 1rem 0; }
  .entries > li + li { margin-top: 0; }
  .entries > li > * { margin: 0; }
  .morphemes { display: flex; flex-wrap: wrap; font-size: clamp(1.25rem, 5vw, 1.75rem); font-weight: 700; gap: .5rem; line-height: 1.2; }
  .morphemes span { border: 1px solid hsl(var(--theme) / .35); padding: .25rem .5rem; }
  .facts .wide { grid-column: 1 / -1; }
  .abbreviations { display: grid; gap: .25rem 2rem; grid-template-columns: repeat(auto-fit, minmax(min(100%, 18rem), 1fr)); list-style: none; padding: 0; }
  .abbreviations li + li { margin-top: 0; }
</style>
