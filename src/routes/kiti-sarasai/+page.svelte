<script lang="ts">
  import { onMount } from 'svelte';
  import Headline from '../../components/Headline.svelte';
  import LoadError from '../../components/LoadError.svelte';
  import PageMeta from '../../components/PageMeta.svelte';
  import RateBars from '../../components/RateBars.svelte';
  import ResultDownloads from '../../components/ResultDownloads.svelte';
  import SectionHeading from '../../components/SectionHeading.svelte';
  import TableScroll from '../../components/TableScroll.svelte';
  import { base } from '$app/paths';
  import { saveCsv, saveJson } from '$lib/download';
  import { researchPage } from '$lib/research-tools';
  import { site } from '$lib/site';
  import {
    loadTopWordList, partOfSpeechNames, topListSource, topListSources, topWordPlace, topWordsReadout,
    type TopListId, type TopWord, type TopWordList
  } from '$lib/top-words';
  import { formatNumber } from '$lib/utils';
  import { readUrlParam, useWordQuery } from '$lib/word-query';

  const tool = researchPage('kiti-sarasai');
  const BARS = 20;

  let sourceId = $state<TopListId>(topListSources[0].id);
  let ready = $state(false);
  let list = $state.raw<TopWordList | null>(null);
  let loadError = $state<string | null>(null);
  let loadAttempt = $state(0);

  let source = $derived(topListSource(sourceId));
  let readout = $derived(list ? topWordsReadout(list, source) : null);
  let hasPartOfSpeech = $derived(list?.words.some((word) => word.partOfSpeech !== null) ?? false);

  // The page has no word search; it shares the address helper for `?source=`.
  const address = useWordQuery(readSource);

  function readSource() {
    sourceId = topListSource(readUrlParam('source')).id;
  }

  function selectSource(id: TopListId) {
    sourceId = id;
    address.replace('', { source: id });
  }

  onMount(() => {
    readSource();
    ready = true;
  });

  $effect(() => {
    if (!ready) return;
    let cancelled = false;
    loadAttempt;
    list = null;
    loadError = null;
    loadTopWordList(source).then((loaded) => {
      if (!cancelled) list = loaded;
    }).catch((cause) => {
      if (!cancelled) loadError = cause instanceof Error ? cause.message : String(cause);
    });
    return () => { cancelled = true; };
  });

  function partOfSpeechName(code: string | null) {
    return code === null ? '' : partOfSpeechNames[code] ?? code;
  }

  function barLabel(word: TopWord) {
    return word.partOfSpeech === null ? word.entry : `${word.entry} (${partOfSpeechName(word.partOfSpeech)})`;
  }

  // Two decimals, because most of these shares differ by less than 0,1 %.
  function formatShare(share: number) {
    return formatNumber(share, { style: 'percent', minimumFractionDigits: 2, maximumFractionDigits: 2 });
  }

  function downloadCsv() {
    if (!list) return;
    const { words, total, provenance } = list;
    saveCsv(
      [
        `Šaltinis: ${provenance.citation}`, `Licencija: ${provenance.licence}`, `Pirminis įrašas: ${provenance.sourceUrl}`,
        `${source.title}: ${words.length} iš ${total.entries} įrašų`, `Duomenų vienetas: ${source.unit}`, `Visi pavartojimai: ${total.uses}`
      ],
      ['Vieta', source.column, ...(hasPartOfSpeech ? ['Kalbos dalis'] : []), 'Pavartojimai'],
      words.map((word) => [topWordPlace(words, word), word.entry, ...(hasPartOfSpeech ? [word.partOfSpeech] : []), word.count]),
      `dazniausi-zodziai-${source.id}.csv`
    );
  }

  function downloadJson() {
    if (!list) return;
    saveJson({ schemaVersion: 1, unit: source.unit, ...list }, `dazniausi-zodziai-${source.id}.json`);
  }
</script>

<PageMeta
  title={`${tool.pageTitle} // dažniausi lietuviški žodžiai`}
  description="50 dažniausių įrašų iš Seimo kalbų, Delfi.lt, MATAS ir CCLL sąrašų. Kiekvienas sąrašas atskirai, su savo vienetu ir šaltiniu."
  url={site.topListsUrl}
  {tool}
/>

<main>
  <header class="stack">
    <SectionHeading>{tool.question}</SectionHeading>
    <p>Keturi atskiri sąrašai, po 50 dažniausių įrašų iš kiekvieno. Vieni skaičiuoja lemas, kiti žodžių formas ar žetonus, todėl jų skaičių tarpusavyje nelyginkite.</p>
  </header>

  <fieldset class="sources">
    <legend>Šaltinis</legend>
    {#each topListSources as option (option.id)}
      <label><input type="radio" name="source" value={option.id} checked={sourceId === option.id} onchange={() => selectSource(option.id)} /> {option.label}</label>
    {/each}
  </fieldset>

  <!-- Present before the data loads, so the first list is announced as well as each switch. -->
  <p class="sr-only" role="status" aria-live="polite">{readout?.text ?? ''}</p>

  {#if loadError}
    <LoadError title="Nepavyko įkelti dažniausių žodžių." detail={loadError} onretry={() => loadAttempt += 1} />
  {:else if !list || !readout}
    <p class="note" role="status">Kraunamas sąrašas…</p>
  {:else}
    {@const { words, total, provenance } = list}
    <div class="sections">
      <section class="sections" aria-labelledby="list-title">
        <div class="stack">
          <div class="section-head">
            <h2 id="list-title">{source.title}</h2>
            <ResultDownloads oncsv={downloadCsv} onjson={downloadJson} />
          </div>
          <p>{source.description}</p>
          <Headline figure={readout.figure} text={readout.text} />
          <dl class="facts">
            <div><dt>Duomenų vienetas</dt><dd>{source.unit}</dd></div>
            <div><dt>Įrašai visame sąraše</dt><dd>{formatNumber(total.entries)}</dd></div>
            <div><dt>Pavartojimai visame sąraše</dt><dd>{formatNumber(total.uses)}</dd></div>
          </dl>
        </div>

        <section class="stack" aria-labelledby="bars-title">
          <SectionHeading level={3} id="bars-title">{BARS} dažniausių</SectionHeading>
          <p class="note">Pavartojimai šiame šaltinyje. Visi {words.length} įrašų yra lentelėje.</p>
          <RateBars rows={words.slice(0, BARS).map((word) => ({ label: barLabel(word), value: word.count }))} unit="Pavartojimai" />
          <details>
            <summary>Lentelė</summary>
            <TableScroll label={`${source.title}: lentelė`}>
              <table>
                <thead>
                  <tr>
                    <th scope="col" class="number">Vieta</th>
                    <th scope="col">{source.column}</th>
                    {#if hasPartOfSpeech}<th scope="col">Kalbos dalis</th>{/if}
                    <th scope="col" class="number">Pavartojimai</th>
                    <th scope="col" class="number">Dalis</th>
                  </tr>
                </thead>
                <tbody>
                  {#each words as word}
                    <tr>
                      <td class="number">{topWordPlace(words, word)}</td>
                      <th scope="row">{word.entry}</th>
                      {#if hasPartOfSpeech}<td>{partOfSpeechName(word.partOfSpeech)} <span class="note">{word.partOfSpeech}</span></td>{/if}
                      <td class="number">{formatNumber(word.count)}</td>
                      <td class="number">{formatShare(word.count / total.uses)}</td>
                    </tr>
                  {/each}
                </tbody>
              </table>
            </TableScroll>
          </details>
        </section>
      </section>

      <div>
        <details>
          <summary>Kaip skaityti</summary>
          <div class="details-body">
            <ul>
              {#each source.notes(list) as note}<li>{note}</li>{/each}
              <li>Dalis skaičiuojama nuo visų šaltinio sąrašo pavartojimų, o ne nuo rodomų eilučių.</li>
              <li>Sąrašas aprašo tik savo šaltinį, o ne visą lietuvių kalbą. Šaltinių vienetai ir apimtys skiriasi, todėl jų dažniai nesudedami ir nelyginami.</li>
            </ul>
          </div>
        </details>
        <details>
          <summary>Šaltinis ir licencija</summary>
          <div class="details-body">
            <p>{provenance.citation}</p>
            <p>Licencija: {provenance.licence}</p>
            <p><a href={provenance.sourceUrl} target="_blank" rel="noreferrer">Pirminis CLARIN-LT įrašas</a></p>
            <p><a href={`${base}/data-products/${list.productId}/manifest.json`}>Visas rinkinys JSON formatu</a></p>
          </div>
        </details>
      </div>
    </div>
  {/if}
</main>

<style>
  .sources { border: 0; display: flex; flex-wrap: wrap; gap: .5rem 1.5rem; margin: 0; padding: 0; }
  .sources legend { float: left; font-weight: 700; margin-right: .5rem; padding: 0; }
  .sources label { align-items: center; display: inline-flex; gap: .5rem; }
  tbody th { font-weight: normal; }
  @media (max-width: 40rem) {
    .sources { gap: 0 1.5rem; }
    .sources legend { float: none; }
    .sources label { min-height: 44px; }
  }
</style>
