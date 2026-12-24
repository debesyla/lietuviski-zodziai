<script lang="ts">
  import Headline from './Headline.svelte';
  import SectionHeading from './SectionHeading.svelte';
  import WordLookup from './WordLookup.svelte';
  import ShareButton from './ShareButton.svelte';
  import WordElsewhere from './WordElsewhere.svelte';
  import WordNotFound from './WordNotFound.svelte';
  import LoadError from './LoadError.svelte';
  import {
    loadSyntaxContexts,
    loadSyntaxOverview,
    searchSyntaxLemmas,
    type SyntaxContextExample,
    type SyntaxLemma,
    type SyntaxOverviewData
  } from '$lib/syntax-context';
  import { researchTool, toolUrl } from '$lib/research-tools';
  import { syntaxReadout } from '$lib/readout';
  import { groupBySentence, sentenceParts } from '$lib/syntax-sentences';
  import { normalizeWordQuery, readWordQuery, useWordQuery } from '$lib/word-query';

  /** The lemma that is open, or else the searched text, for the page title. */
  let { word = $bindable('') }: { word?: string } = $props();
  const tool = researchTool('sintakse');

  // Plain-language names for the most common ALKSNIS relation labels.
  const relationNames: Record<string, string> = {
    Atr: 'pažyminys',
    Obj: 'papildinys',
    Adv: 'aplinkybė',
    Sub: 'veiksnys',
    Pred: 'tarinys',
    App: 'priedėlis',
    Par: 'įterpinys',
    Coord: 'sujungimas',
    AuxP: 'prielinksnis',
    AuxC: 'jungtukas'
  };

  let overview = $state<SyntaxOverviewData | null>(null);
  let loading = $state(true);
  let error = $state<string | null>(null);
  let loadAttempt = $state(0);
  let query = $state('');
  let searching = $state(false);
  let searchedTerm = $state('');
  let searchError = $state<string | null>(null);
  let results = $state<SyntaxLemma[]>([]);
  let resultTotal = $state(0);
  let selectedLemma = $state<SyntaxLemma | null>(null);
  let contextLoading = $state(false);
  let contextError = $state<string | null>(null);
  let searchRequest = 0;
  let contextRequest = 0;
  let contexts = $state<SyntaxContextExample[]>([]);
  let expandedSentences = $state<Record<string, boolean>>({});

  // Whole-treebank counts from the lemma index, never from the examples below.
  const readout = $derived(selectedLemma ? syntaxReadout(selectedLemma) : null);
  const sentences = $derived(groupBySentence(contexts).map((sentence) => ({ ...sentence, ...sentenceParts(sentence) })));
  // The only match is already open, so a list of one would just repeat it.
  const onlyExactMatch = $derived(resultTotal === 1 && isExact(results[0], searchedTerm));

  function isExact(lemma: SyntaxLemma, term: string) {
    return lemma.lemma.toLocaleLowerCase('lt') === term.toLocaleLowerCase('lt');
  }

  function directionLabel(direction: SyntaxContextExample['direction']) {
    if (direction === 'head') return 'lema – pagrindinis žodis';
    if (direction === 'root') return 'lema – sakinio šaknis';
    return 'lema – priklausomasis žodis';
  }

  function relationName(relation: string) {
    const [label, ...rest] = relation.split('_');
    const name = relationNames[label];
    if (!name) return '';
    return rest.includes('Co') ? `${name}, vienarūšis` : name;
  }

  $effect(() => { word = selectedLemma?.lemma ?? searchedTerm; });

  const address = useWordQuery((word) => {
    query = word;
    void lookup(word);
  });

  function search(value: string) {
    address.push(value);
    void lookup(value);
    if (!searchedTerm) searchError = 'Įveskite bent vieną lemos raidę.';
  }

  // An empty term returns the page to its first state.
  async function lookup(value: string) {
    const request = ++searchRequest;
    ++contextRequest;
    contextLoading = false;
    const term = normalizeWordQuery(value);
    searchedTerm = term;
    searching = false;
    searchError = null;
    results = [];
    resultTotal = 0;
    selectedLemma = null;
    contexts = [];
    contextError = null;
    if (!overview || !term) return;
    searching = true;
    try {
      const found = await searchSyntaxLemmas(overview.manifest, term);
      if (request !== searchRequest) return;
      results = found.matches;
      resultTotal = found.total;
      // An exact lemma needs no extra click.
      const exact = found.matches.find((lemma) => isExact(lemma, term));
      if (exact) void selectLemma(exact);
    } catch (cause) {
      if (request !== searchRequest) return;
      searchError = cause instanceof Error ? cause.message : String(cause);
    } finally {
      if (request === searchRequest) searching = false;
    }
  }

  async function selectLemma(lemma: SyntaxLemma) {
    if (!overview) return;
    const request = ++contextRequest;
    selectedLemma = lemma;
    contexts = [];
    expandedSentences = {};
    contextError = null;
    contextLoading = true;
    try {
      const loaded = await loadSyntaxContexts(overview.manifest, lemma.lemma);
      if (request === contextRequest) contexts = loaded;
    } catch (cause) {
      if (request !== contextRequest) return;
      contextError = cause instanceof Error ? cause.message : String(cause);
    } finally {
      if (request === contextRequest) contextLoading = false;
    }
  }

  $effect(() => {
    let cancelled = false;
    loadAttempt;
    loading = true;
    error = null;
    loadSyntaxOverview().then((loaded) => {
      if (cancelled) return;
      overview = loaded;
      loading = false;
      query = readWordQuery();
      if (query) void lookup(query);
    }).catch((cause) => {
      if (cancelled) return;
      error = cause instanceof Error ? cause.message : String(cause);
      loading = false;
    });
    return () => {
      cancelled = true;
    };
  });
</script>

{#if loading}
  <p class="note" role="status" aria-live="polite">Kraunama ALKSNIS apžvalga…</p>
{:else if error}
  <LoadError title="Nepavyko įkelti sintaksės duomenų." detail={error} onretry={() => loadAttempt += 1} />
{:else if overview}
  <section class="stack" aria-label="Lemos paieška">
    <WordLookup
      id="syntax-lemma-query"
      label="Lemos pradžia"
      placeholder="pvz., žmogus"
      hint="Pasirinkite rastą lemą ir pamatysite sakinių pavyzdžius."
      busy={searching}
      examples={['žmogus', 'valstybė', 'darbas']}
      bind:value={query}
      onsearch={search}
    />

    {#if searchError && searchedTerm}
      <LoadError title={`Nepavyko įkelti lemų, prasidedančių „${searchedTerm}“.`} detail={searchError} onretry={() => void lookup(searchedTerm)} />
    {:else if searchError}
      <p class="notice error" role="alert">{searchError}</p>
    {:else if searchedTerm && !searching && resultTotal === 0}
      <WordNotFound word={searchedTerm} title={`Lemų, prasidedančių „${searchedTerm}“, nerasta.`} current="sintakse">Ieškoma tik ALKSNIS medyne. Tai nereiškia, kad žodžio nėra lietuvių kalboje.</WordNotFound>
    {/if}

    {#if results.length > 0 && !onlyExactMatch}
      <p class="note" role="status" aria-live="polite">
        {#if resultTotal > results.length}Rasta {resultTotal}; rodomos pirmos {results.length}.{:else}Rasta lemų: {resultTotal}.{/if}
        Skaičius – pavartojimai tekstyne.
      </p>
      <ul class="lemma-results" aria-label="Rastos lemos">
        {#each results as lemma}
          <li>
            <button type="button" class="text-button" aria-pressed={selectedLemma?.lemma === lemma.lemma} onclick={() => selectLemma(lemma)}>
              {lemma.lemma} <span class="note">{lemma.tokenCount}</span>
            </button>
          </li>
        {/each}
      </ul>
    {/if}
  </section>

  <!-- One short sentence for screen readers instead of announcing the whole result. -->
  <p class="sr-only" role="status" aria-live="polite">{readout?.text ?? ''}</p>

  <div class="sections">
    {#if selectedLemma && readout}
      <section class="sections" aria-labelledby="result-title">
        <div class="stack">
          <div class="section-head">
            <h2 id="result-title">{selectedLemma.lemma}</h2>
            <!-- The address of the lemma itself, also when it was picked from a list of matches. -->
            <span class="share"><ShareButton text={readout.text} href={toolUrl(tool, selectedLemma.lemma)} /></span>
          </div>
          <Headline
            figure={readout.figure}
            text={readout.text}
            note="Skaičiai – iš viso medyno, be skyrybos ženklų. Nuo vieno pavartojimo gali priklausyti keli žodžiai arba nė vieno."
          />
          <WordElsewhere word={selectedLemma.lemma} current="sintakse" />
        </div>
        <section class="stack" aria-labelledby="contexts-title">
          <SectionHeading level={3} id="contexts-title">Sakinių kontekstai: {selectedLemma.lemma}</SectionHeading>
          <p class="note">Iki {overview.manifest.syntaxContext.exampleSelection.maxExamplesPerLemma} pirmųjų ryšių šaltinio tvarka, sugrupuotų pagal sakinį; tai ne visi lemos ryšiai. Pažymėti susiję žodžiai.</p>
          {#if contextLoading}
            <p class="note" role="status" aria-live="polite">Kraunami sakiniai…</p>
          {:else if contextError}
            <LoadError title="Nepavyko įkelti sakinių." detail={contextError} onretry={() => void selectLemma(selectedLemma!)} />
          {:else if sentences.length === 0}
            <p class="notice" role="status">Šiai lemai išsaugotų kontekstų nėra.</p>
          {:else}
            <ol class="context-list">
              {#each sentences as sentence, index (sentence.key)}
                {@const expanded = expandedSentences[sentence.key] ?? false}
                <li>
                  <blockquote>{#each (expanded ? null : sentence.clipped) ?? sentence.full as part}{#if part.gap}{' […] '}{:else}{#if part.space}{' '}{/if}{#if part.related}<mark>{part.text}</mark>{:else}{part.text}{/if}{/if}{/each}</blockquote>
                  {#if sentence.clipped}
                    <button type="button" class="text-button" onclick={() => { expandedSentences[sentence.key] = !expanded; }}>{expanded ? 'rodyti trumpiau' : 'rodyti visą'}<span class="sr-only"> ({index + 1} sakinys)</span></button>
                  {/if}
                  <p class="note">{sentence.genre} <span class="inline-separator" aria-hidden="true">//</span> {sentence.sourceSentenceId}</p>
                  <ul class="relation-list" aria-label={`Ryšiai, ${index + 1} sakinys`}>
                    {#each sentence.relations as context}
                      <li>
                        <p><strong>{context.relation}</strong>{#if relationName(context.relation)}{' '}({relationName(context.relation)}){/if} <span class="inline-separator" aria-hidden="true">//</span> {directionLabel(context.direction)}</p>
                        <p class="note">priklausomasis: <strong>{context.dependentForm}</strong> ({context.dependentLemma}) <span class="inline-separator" aria-hidden="true">//</span> pagrindinis: <strong>{context.headForm}</strong> ({context.headLemma})</p>
                      </li>
                    {/each}
                  </ul>
                </li>
              {/each}
            </ol>
          {/if}
        </section>
      </section>
    {/if}

    <div>
      <details>
        <summary>Kaip skaityti</summary>
        <div class="details-body">
          <p>ALKSNIS yra ranka tikrintas sintaksės medynas. Jo ryšiai ir pavyzdžiai neaprašo visos lietuvių kalbos vartosenos.</p>
          <dl class="facts">
            <div><dt>Dokumentai</dt><dd>{overview.manifest.syntaxContext.overview.documents}</dd></div>
            <div><dt>Sakiniai (pagal ID)</dt><dd>{overview.manifest.syntaxContext.overview.deliveredSentenceIds}</dd></div>
            <div><dt>Žodžiai be skyrybos</dt><dd>{overview.manifest.syntaxContext.overview.nonPunctuationRows}</dd></div>
            <div><dt>Ryšių žymos</dt><dd>{overview.manifest.syntaxContext.overview.nonPunctuationRelationLabels}</dd></div>
          </dl>
          <p class="note">Šaltinyje nurodyti {overview.manifest.syntaxContext.overview.repositorySentenceClaim} sakiniai; CoNLL-U bylose – {overview.manifest.syntaxContext.overview.deliveredSentenceIds} sakinių ID.</p>
          <div class="summary-columns">
            <section class="stack" aria-labelledby="relation-summary-title">
              <SectionHeading level={3} id="relation-summary-title">Dažniausios ryšių žymos</SectionHeading>
              <table>
                <thead><tr><th scope="col">Žyma</th><th scope="col" class="number">Žodžiai</th></tr></thead>
                <tbody>
                  {#each overview.relations.slice(0, 12) as relation}
                    <tr><td>{relation.relation}{#if relationName(relation.relation)} <span class="note">{relationName(relation.relation)}</span>{/if}</td><td class="number">{relation.count}</td></tr>
                  {/each}
                </tbody>
              </table>
            </section>
            <section class="stack" aria-labelledby="genre-summary-title">
              <SectionHeading level={3} id="genre-summary-title">Šaltinio žanrai</SectionHeading>
              <table>
                <thead><tr><th scope="col">Žanras</th><th scope="col" class="number">Dok.</th><th scope="col" class="number">Sak.</th></tr></thead>
                <tbody>
                  {#each overview.genres as genre}
                    <tr><td>{genre.genre}</td><td class="number">{genre.documents}</td><td class="number">{genre.sentences}</td></tr>
                  {/each}
                </tbody>
              </table>
            </section>
          </div>
          <ul>
            <li>Dėl pavyzdžių ribos nerodomos {overview.manifest.syntaxContext.exampleSelection.omittedRows} galimos ryšių eilutės.</li>
            {#each overview.manifest.syntaxContext.exclusions as exclusion}
              <li>{exclusion}</li>
            {/each}
            <li>Pavyzdžių duomenyse nėra žodžio vietos sakinyje, todėl pasikartojanti forma pažymėta visur. Pagrindinis žodis medyne kartais yra skyrybos ženklas.</li>
            <li>Šaknies vaidmuo išsaugomas kaip šaltinio HEAD=0 / ROOT, be sugalvotos leksinės galvos.</li>
            <li>Žanrų lentelė aprašo šio šaltinio sandarą; ji nėra reikšmingumo ar visos kalbos palyginimas.</li>
          </ul>
        </div>
      </details>
      <details>
        <summary>Šaltinis ir licencija</summary>
        <div class="details-body">
          <p>{overview.manifest.provenance.citation}</p>
          <p>Licencija: {overview.manifest.provenance.licence}</p>
          <p><a href={overview.manifest.provenance.sourceUrl} target="_blank" rel="noreferrer">Pirminis ALKSNIS įrašas</a></p>
        </div>
      </details>
    </div>
  </div>
{/if}

<style>
  .share { align-items: baseline; display: inline-flex; flex-wrap: wrap; gap: .5rem; }
  .lemma-results { display: grid; gap: .25rem 2rem; grid-template-columns: repeat(auto-fill, minmax(12rem, 1fr)); list-style: none; padding: 0; }
  .lemma-results li + li { margin-top: 0; }
  .lemma-results button { text-align: left; }
  .lemma-results button[aria-pressed="true"] { font-weight: 700; text-decoration: none; }
  .context-list { display: grid; gap: 2rem; grid-template-columns: minmax(0, 1fr); overflow-wrap: anywhere; }
  .context-list li + li { margin-top: 0; }
  .context-list li > * + * { margin-top: .25rem; }
  .context-list .relation-list { display: grid; gap: .5rem; grid-template-columns: minmax(0, 1fr); margin-top: .75rem; }
  blockquote { border-left: 2px solid hsl(var(--theme) / .55); margin: .5rem 0; padding-left: .75rem; }
  mark { background: hsl(var(--theme) / .2); color: inherit; padding: 0 .15em; }
  .summary-columns { display: grid; gap: 1.5rem 2rem; grid-template-columns: repeat(auto-fit, minmax(min(100%, 16rem), 1fr)); }
</style>
