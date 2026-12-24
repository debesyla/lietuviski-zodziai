<script lang="ts">
  import { loadDataset, type Dataset } from '$lib/data';
  import { untrack, type Snippet } from 'svelte';
  import { entriesToCoverage, rankWords } from '$lib/analysis';
  import { datasetDescription, datasetTitle } from '$lib/dataset-labels';
  import { filterWords, formatNumber, paginate, pluralLt, sortWords } from '$lib/utils';
  import type { WordSortKey } from '$lib/utils';
  import { t } from '$lib/translations';
  import { normalizeWordQuery } from '$lib/word-query';
  import { wordViews } from '$lib/word-views';
  import type { GuessGame as Game } from '$lib/guess-game';
  import { findExactMatch, pickRandomWord, randomWordCandidates, RANDOM_WORD_MIN_FREQUENCY } from '$lib/random-word';
  import SectionHeading from './SectionHeading.svelte';
  import SearchBar from './SearchBar.svelte';
  import DataTable from './DataTable.svelte';
  import DownloadButton from './DownloadButton.svelte';
  import FrequencyDashboard from './FrequencyDashboard.svelte';
  import WordElsewhere from './WordElsewhere.svelte';
  import WordNotFound from './WordNotFound.svelte';
  import LoadError from './LoadError.svelte';
  import Headline from './Headline.svelte';
  import GuessGame from './GuessGame.svelte';

  let { filename, datasets = [], selectedDatasetId = '', onselectDataset = () => {}, searchQuery = $bindable(''), onsearch = () => {}, random = Math.random, afterTopWords }: {
    filename: string;
    datasets?: { id: string; title: string; year: number }[];
    selectedDatasetId?: string;
    onselectDataset?: (event: Event) => void;
    searchQuery?: string;
    /** Runs with the trimmed query once typing settles. */
    onsearch?: (query: string) => void;
    /** Random numbers from 0 up to 1 for the random word and the game; tests pass their own. */
    random?: () => number;
    afterTopWords?: Snippet;
  } = $props();

  let dataset = $state<Dataset | null>(null);
  let loading = $state(true);
  let error = $state<string | null>(null);
  let loadAttempt = $state(0);
  // A query from the address bar applies at once, without a flash of the whole list.
  let appliedSearchQuery = $state(untrack(() => normalizeWordQuery(searchQuery)));
  let searchPending = $state(false);
  let selectedTypes = $state<string[]>([]);
  let sortKey = $state<WordSortKey>('frequency');
  let sortAsc = $state(false);
  let currentPage = $state(1);
  // Kept here, because a search without results mounts the game in another place.
  let game = $state<Game | null>(null);

  let typeLabels = $derived(dataset?.provenance.partOfSpeech?.labels ?? {});

  let uniqueTypes = $derived((dataset
    ? [...new Set(dataset.words.map((word) => word.type).filter((type): type is string => type !== undefined))]
    : []).sort((a, b) => (typeLabels[a] ?? a).localeCompare(typeLabels[b] ?? b, 'lt')));

  // Ranks describe the whole dataset, so a searched word keeps its real place.
  let rankedWords = $derived(dataset ? rankWords(dataset.words) : []);

  let filteredWords = $derived(filterWords(rankedWords, appliedSearchQuery, selectedTypes));

  let sortedFilteredWords = $derived(sortWords(filteredWords, sortKey, sortAsc));

  let resultPage = $derived(paginate(sortedFilteredWords, currentPage));

  let filteredFrequency = $derived(filteredWords.reduce((sum, word) => sum + word.frequency, 0));

  // The headline describes the whole source, so searching and filtering leave it alone.
  let halfCoverageEntries = $derived(entriesToCoverage(rankedWords, 0.5));
  let sourceFrequency = $derived(rankedWords.reduce((sum, word) => sum + word.frequency, 0));

  // The totals line describes a search or filter; the headline note already gives the whole source.
  let filtering = $derived(appliedSearchQuery !== '' || selectedTypes.length > 0);

  let hiddenByTypes = $derived(filteredWords.length === 0 && selectedTypes.length > 0
    && filterWords(rankedWords, appliedSearchQuery).length > 0);

  // A whole-word match can be carried to the research pages; a partial query cannot.
  let exactMatch = $derived(findExactMatch(filteredWords, appliedSearchQuery));

  // Words with the same frequency share their places, so a tie reads as a range
  // ("25398–41977") rather than an arbitrary single rank.
  let exactMatchPlaces = $derived.by(() => {
    if (!exactMatch) return null;
    const frequency = exactMatch.frequency;
    let first = 1;
    let last = 0;
    for (const word of rankedWords) {
      if (word.frequency > frequency) first++;
      if (word.frequency >= frequency) last++;
    }
    return { first, last };
  });

  let exactMatchReadout = $derived.by(() => {
    if (!exactMatch || !exactMatchPlaces) return '';
    const { first, last } = exactMatchPlaces;
    const places = first === last ? formatNumber(first) : `${formatNumber(first)}–${formatNumber(last)}`;
    let text = `„${exactMatch.word}“ – vieta pagal dažnumą: ${places} iš ${formatNumber(rankedWords.length)}.`;
    // The headline's half-coverage list; a tie across its edge gets no verdict.
    if (halfCoverageEntries !== null) {
      if (last <= halfCoverageEntries) text += ' Patenka į pusę pavartojimų sudarančių žodžių sąrašą.';
      else if (first > halfCoverageEntries) text += ' Į pusę pavartojimų sudarančių žodžių sąrašą nepatenka.';
    }
    return text;
  });

  // The source picker shows the short name; the headline note says what the source is.
  function sourceDescription(source: Dataset) {
    const description = datasetDescription(source.id, `${source.title} (${source.year})`);
    return description.endsWith('.') ? description : `${description}.`;
  }

  // The views only set the part-of-speech filter, so they and its checkboxes stay in step.
  let views = $derived(dataset ? wordViews(dataset.id) : []);
  let activeView = $derived(selectedTypes.length === 1 ? selectedTypes[0] : undefined);

  function toggleView(type: string) {
    selectedTypes = activeView === type ? [] : [type];
  }

  let randomCandidates = $derived(randomWordCandidates(rankedWords));
  // The most frequent entry decides whether there is anything to pick from.
  let canPickRandom = $derived((rankedWords[0]?.frequency ?? 0) >= RANDOM_WORD_MIN_FREQUENCY);

  function showRandomWord() {
    const pick = pickRandomWord(randomCandidates, random, normalizeWordQuery(searchQuery));
    if (!pick) return;
    if (selectedTypes.length > 0 && !(pick.type && selectedTypes.includes(pick.type))) clearFilters();
    searchQuery = pick.word;
    // A finished word needs no typing pause.
    applySearch(pick.word);
  }

  function applySearch(query: string) {
    appliedSearchQuery = query;
    searchPending = false;
    onsearch(query);
  }

  function clearFilters() {
    selectedTypes = [];
  }

  function previousPage() {
    currentPage = Math.max(1, resultPage.currentPage - 1);
  }

  function nextPage() {
    currentPage = Math.min(resultPage.totalPages, resultPage.currentPage + 1);
  }

  $effect(() => {
    let cancelled = false;
    loadAttempt;
    loading = true;
    error = null;
    dataset = null;
    game = null;
    loadDataset(filename).then((d) => {
      if (cancelled) return;
      dataset = d;
      loading = false;
    }).catch((err) => {
      if (cancelled) return;
      error = err instanceof Error ? err.message : String(err);
      loading = false;
    });

    return () => {
      cancelled = true;
    };
  });

  // The query and the order carry over to another source. Part-of-speech tags
  // do not: each source has its own tagset, so an old filter could empty the list.
  $effect(() => {
    if (!filename) return;
    selectedTypes = [];
    if (untrack(() => sortKey) === 'type') {
      sortKey = 'frequency';
      sortAsc = false;
    }
    currentPage = 1;
  });

  $effect(() => {
    const query = normalizeWordQuery(searchQuery);
    searchPending = query !== appliedSearchQuery;
    if (!searchPending) return;
    const timer = window.setTimeout(() => applySearch(query), 150);
    return () => window.clearTimeout(timer);
  });

  $effect(() => {
    appliedSearchQuery;
    selectedTypes;
    sortKey;
    sortAsc;
    dataset?.id;
    currentPage = 1;
  });
</script>

{#snippet belowTopWords()}
  {@render afterTopWords?.()}
  {#if dataset}
    <GuessGame
      words={rankedWords}
      types={views.map((view) => view.type)}
      source={datasetTitle(dataset.id, `${dataset.title} (${dataset.year})`)}
      lemmas={dataset.entryKind === 'lemma'}
      {random}
      bind:game
    />
  {/if}
{/snippet}

<div class="headline-slot">
  {#if dataset && halfCoverageEntries !== null}
    <Headline
      figure={formatNumber(halfCoverageEntries)}
      text={`${pluralLt(halfCoverageEntries, ['dažniausias žodis', 'dažniausi žodžiai', 'dažniausių žodžių'])} sudaro pusę pavartojimų.`}
      note={`Iš ${formatNumber(rankedWords.length)} žodžių ir ${formatNumber(sourceFrequency)} ${pluralLt(sourceFrequency, ['pavartojimo', 'pavartojimų', 'pavartojimų'])}. Šaltinis – ${sourceDescription(dataset)} Skaičiai aprašo tik šį šaltinį, ne visą lietuvių kalbą.`}
    />
  {/if}
</div>

<div class="controls">
  {#if datasets.length}
    <div class="source-control">
      <label for="dataset-select">Šaltinis</label>
      <select id="dataset-select" value={selectedDatasetId} onchange={onselectDataset}>
        {#each datasets as source}<option value={source.id}>{datasetTitle(source.id, `${source.title} (${source.year})`)}</option>{/each}
      </select>
    </div>
  {/if}
  <SearchBar bind:value={searchQuery} />
  {#if uniqueTypes.length > 0}
    <details class="type-filter">
      <summary>Kalbos dalis{#if selectedTypes.length > 0}{' '}({selectedTypes.length}){/if}</summary>
      <div class="type-options">
        {#each uniqueTypes as type}
          <label>
            <input
              type="checkbox"
              bind:group={selectedTypes}
              value={type}
              aria-label={typeLabels[type] ? `${typeLabels[type]} (${type})` : type}
            />
            <span>{typeLabels[type] ?? type}{#if typeLabels[type]}&nbsp;({type}){/if}</span>
          </label>
        {/each}
        {#if selectedTypes.length > 0}<button type="button" onclick={clearFilters} class="text-button">{t('clearFilters')}</button>{/if}
      </div>
    </details>
  {/if}
  <p class="note wide random-word">
    <button type="button" class="text-button" onclick={showRandomWord} disabled={!canPickRandom} aria-describedby="random-word-rule">Atsitiktinis žodis</button>
    <span id="random-word-rule">iš pavartotų bent {RANDOM_WORD_MIN_FREQUENCY} kartus</span>
  </p>
  {#if searchPending}
    <p class="note wide" role="status" aria-live="polite">{t('updatingResults')}</p>
  {:else if dataset && filtering && filteredWords.length === 0}
    <!-- No totals here: a word missing from the list has no measured zero. -->
    <div class="wide">
      {#if hiddenByTypes}
        <p class="notice empty-state" role="status">Tarp pasirinktų kalbos dalių „{appliedSearchQuery}“ nerasta. Išvalykite kalbos dalies filtrą ir pamatysite kitus atitikmenis.</p>
      {:else}
        <WordNotFound word={appliedSearchQuery} title={`Žodis „${appliedSearchQuery}“ šiame sąraše nerastas.`} current="sarasas">{#if dataset.entryKind === 'lemma'}Sąraše pateikiamos lemos, t.&nbsp;y. pagrindinės žodžių formos, pvz., „namas“, o ne „namo“.{' '}{/if}Tai nereiškia, kad žodžio nėra lietuvių kalboje.</WordNotFound>
      {/if}
    </div>
  {:else if dataset && filtering}
    <p class="totals wide">
      <span>{t('entries')}: <strong>{formatNumber(filteredWords.length)}</strong></span>
      <span class="inline-separator" aria-hidden="true">//</span>
      <span>{t('totalFrequency')}: <strong>{formatNumber(filteredFrequency)}</strong></span>
    </p>
  {/if}
  <!-- Always present, so screen readers announce each word that opens. -->
  <p class="wide" class:idle={searchPending || !exactMatch} role="status" aria-live="polite">{searchPending ? '' : exactMatchReadout}</p>
  {#if exactMatch && !searchPending}
    <div class="wide"><WordElsewhere word={exactMatch.word} current="sarasas" /></div>
  {/if}
</div>

{#if loading}
  <p class="note" role="status" aria-live="polite">{t('loading')}</p>
{:else if error}
  <LoadError title={`${t('errorLoadingData')}.`} detail={error} onretry={() => loadAttempt += 1} />
  {@render afterTopWords?.()}
{:else if dataset}
  <!-- Stays while a view hides every match, so the pressed button can be released. -->
  {#if sortedFilteredWords.length > 0 || hiddenByTypes}
    <FrequencyDashboard words={filteredWords} {typeLabels} {views} {activeView} onview={toggleView} afterTopWords={belowTopWords} />
  {:else}
    {@render belowTopWords()}
  {/if}

  {#if sortedFilteredWords.length > 0 || !filtering}
    <section class="table-container stack" aria-labelledby="word-list-title">
      <div class="section-head">
        <SectionHeading id="word-list-title">{t('wordList')}</SectionHeading>
        {#if sortedFilteredWords.length > 0}
          <DownloadButton
            words={sortedFilteredWords}
            metadata={{ id: dataset.id, title: dataset.title, author: dataset.author, year: dataset.year }}
            exploration={{ query: appliedSearchQuery, types: selectedTypes, sortKey, sortAsc }}
          />
        {/if}
      </div>
      {#if sortedFilteredWords.length === 0}
        <p class="notice empty-state" role="status" aria-live="polite">{t('noMatchingWords')}</p>
      {:else}
        <p class="note" role="status" aria-live="polite">{t('showingResults', { start: formatNumber(resultPage.start), end: formatNumber(resultPage.end), total: formatNumber(sortedFilteredWords.length) })}</p>
        {#key filename}
          <DataTable words={resultPage.items} {typeLabels} bind:sortKey bind:sortAsc />
        {/key}
        {#if resultPage.totalPages > 1}
          <nav class="pagination" aria-label={t('pagination')}>
            <button type="button" class="text-button" onclick={previousPage} disabled={resultPage.currentPage === 1}>{t('previousPage')}</button>
            <span>{t('pageOf', { page: resultPage.currentPage, total: resultPage.totalPages })}</span>
            <button type="button" class="text-button" onclick={nextPage} disabled={resultPage.currentPage === resultPage.totalPages}>{t('nextPage')}</button>
          </nav>
        {/if}
      {/if}
    </section>
  {/if}

  <details>
    <summary>{t('aboutSource')}</summary>
    <div class="details-body">
      <dl class="facts">
        <div><dt>{t('author')}</dt><dd>{dataset.author}</dd></div>
        <div><dt>{t('year')}</dt><dd>{dataset.year}</dd></div>
        <div><dt>{t('entryKind')}</dt><dd>{dataset.entryKind === 'lemma' ? t('lemma') : t('wordform')}</dd></div>
        {#if dataset.provenance.licence}
          <div><dt>{t('licence')}</dt><dd>{dataset.provenance.licence}</dd></div>
        {/if}
        {#if dataset.provenance.partOfSpeech}
          <div><dt>{t('posScheme')}</dt><dd>{dataset.provenance.partOfSpeech.name}</dd></div>
        {/if}
      </dl>
      {#if dataset.provenance.citation}<p>{dataset.provenance.citation}</p>{/if}
      {#if dataset.provenance.sourceUrl}<p><a href={dataset.provenance.sourceUrl} target="_blank" rel="noreferrer">{t('openSource')}</a></p>{/if}
    </div>
  </details>
{/if}

<style>
  /* Reserved height keeps the controls still while the dataset loads. */
  .headline-slot { min-height: 8.5rem; }
  .controls { align-items: end; display: grid; gap: 1rem; grid-template-columns: minmax(0, 1.6fr) minmax(0, 1fr) auto; }
  .controls > p { margin: 0; }
  .source-control label { display: block; font-size: .875rem; margin-bottom: .5rem; }
  .source-control select { width: 100%; }
  .wide { grid-column: 1 / -1; }
  .random-word { align-items: baseline; display: flex; flex-wrap: wrap; gap: 0 .5rem; }
  /* Out of the grid flow, so the empty status adds no gap. */
  .idle { position: absolute; }
  .totals { display: flex; flex-wrap: wrap; gap: .25rem .75rem; }
  .type-filter { position: relative; }
  .type-filter summary { padding-block: .65rem; white-space: nowrap; }
  .type-filter[open] summary { border-bottom: 0; }
  .type-options { display: flex; flex-wrap: wrap; gap: 0 1.5rem; padding: .5rem .85rem; }
  .type-filter[open] .type-options { background: hsl(var(--black)); border: 1px solid hsl(var(--theme) / .35); position: absolute; right: -1px; top: 100%; width: min(32rem, 80vw); z-index: 2; }
  .type-options label { align-items: center; display: flex; gap: .5rem; min-height: 2.75rem; }
  .pagination { align-items: center; display: flex; flex-wrap: wrap; gap: .75rem 1.5rem; }
  @media (max-width: 40rem) {
    .controls { grid-template-columns: minmax(0, 1fr); }
    .type-filter[open] .type-options { border: 0; position: static; width: auto; }
  }
</style>
