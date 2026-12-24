<script lang="ts" generics="R extends { exact: unknown[]; prefix: unknown[] }">
  import type { Snippet } from 'svelte';
  import type { ResearchPage } from '$lib/research-tools';
  import { loadLookupIndex, type LookupIndex } from '$lib/source-lookup';
  import { normalizeWordQuery, readWordQuery, useWordQuery } from '$lib/word-query';
  import LoadError from './LoadError.svelte';
  import WordLookup from './WordLookup.svelte';
  import WordNotFound from './WordNotFound.svelte';

  // The search of a specialist collection that is too large to load whole: the
  // address, loading, errors and announcements. The page passes what it finds and
  // how it looks. Nothing but the index loads until there is something to find.
  let { tool, label, placeholder, hint, examples, search, readout, loadFailed, missingTitle, missing, result, start, reading, source, phrases = false, word = $bindable('') }: {
    tool: ResearchPage;
    label: string;
    placeholder: string;
    hint: string;
    examples: string[];
    search: (index: LookupIndex, term: string) => Promise<R>;
    /** One short sentence that announces a result. */
    readout: (result: R, term: string) => string;
    /** "Nepavyko įkelti …." for a failed load of the collection itself. */
    loadFailed: string;
    missingTitle: (term: string) => string;
    missing: Snippet;
    result: Snippet<[R, string, LookupIndex]>;
    /** Shown until something is searched for. */
    start?: Snippet<[LookupIndex]>;
    /** The contents of "Kaip skaityti". */
    reading: Snippet<[LookupIndex]>;
    /** Extra lines of "Šaltinis ir licencija". */
    source?: Snippet<[LookupIndex]>;
    phrases?: boolean;
    /** The searched text, for the page title. */
    word?: string;
  } = $props();

  let index = $state.raw<LookupIndex | null>(null);
  let loadError = $state<string | null>(null);
  let loadAttempt = $state(0);
  let query = $state('');
  let searchedTerm = $state('');
  let found = $state.raw<R | null>(null);
  let searchError = $state<string | null>(null);
  let region = $state<HTMLElement>();
  let request = 0;

  const empty = $derived(found !== null && found.exact.length === 0 && found.prefix.length === 0);

  async function lookup(value: string) {
    const current = ++request;
    query = value;
    searchedTerm = normalizeWordQuery(value);
    found = null;
    searchError = null;
    if (!index || !searchedTerm) return;
    try {
      const loaded = await search(index, searchedTerm);
      if (current === request) found = loaded;
    } catch (cause) {
      if (current === request) searchError = cause instanceof Error ? cause.message : String(cause);
    }
  }

  $effect(() => { word = searchedTerm; });

  const address = useWordQuery((word) => void lookup(word));

  function submit(value: string) {
    address.push(value);
    void lookup(value);
  }

  // The retry button disappears, so the keyboard focus moves to the block it was in.
  function retry(action: () => void) {
    region?.focus({ preventScroll: true });
    action();
  }

  $effect(() => {
    let cancelled = false;
    loadAttempt;
    loadError = null;
    // Only pages of a single product use this component.
    loadLookupIndex(tool.productId!).then((loaded) => {
      if (cancelled) return;
      index = loaded;
      void lookup(readWordQuery());
    }).catch((cause) => {
      if (!cancelled) loadError = cause instanceof Error ? cause.message : String(cause);
    });
    return () => {
      cancelled = true;
    };
  });
</script>

<!-- One short sentence for screen readers instead of announcing the whole result.
     It is there from the start, so a result opened by a shared link is announced too. -->
<p class="sr-only" role="status" aria-live="polite">{found && !empty ? readout(found, searchedTerm) : ''}</p>

<div class="explorer" bind:this={region} tabindex="-1">
  {#if loadError}
    <LoadError title={loadFailed} detail={loadError} onretry={() => retry(() => loadAttempt += 1)} />
  {:else if !index}
    <p class="note" role="status">Kraunama…</p>
  {:else}
    <WordLookup id={`${tool.id}-query`} {label} {placeholder} {hint} {examples} bind:value={query} onsearch={submit} />
    <div class="sections">
      {#if searchError}
        <LoadError title={`Nepavyko įkelti užklausos „${searchedTerm}“ duomenų.`} detail={searchError} onretry={() => retry(() => void lookup(searchedTerm))} />
      {:else if found && empty}
        <WordNotFound word={searchedTerm} title={missingTitle(searchedTerm)} current={tool.id} {phrases}>{@render missing()}</WordNotFound>
      {:else if found}
        {#key found}{@render result(found, searchedTerm, index)}{/key}
      {:else if searchedTerm}
        <p class="note" role="status">Ieškoma…</p>
      {:else}
        {@render start?.(index)}
      {/if}

      <div>
        <details>
          <summary>Kaip skaityti</summary>
          <div class="details-body">{@render reading(index)}</div>
        </details>
        <details>
          <summary>Šaltinis ir licencija</summary>
          <div class="details-body">
            <p>{index.provenance.citation}</p>
            <p>Licencija: {index.provenance.licence}</p>
            {@render source?.(index)}
            <p><a href={index.provenance.sourceUrl} target="_blank" rel="noreferrer">Pirminis įrašas</a></p>
            <p><a href={index.manifestUrl}>Visas rinkinys JSON formatu</a></p>
          </div>
        </details>
      </div>
    </div>
  {/if}
</div>

<style>
  .explorer { display: grid; gap: 2rem; grid-template-columns: minmax(0, 1fr); }
  .explorer:focus { outline: none; }
</style>
