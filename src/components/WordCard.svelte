<script lang="ts">
  import { tick, untrack } from 'svelte';
  import { datasetDescription, datasetTitle } from '$lib/dataset-labels';
  import { formatNumber, pluralLt, WordQueryError } from '$lib/utils';
  import { cardWord, type CardFinding, type CardOutcome, type WordCard } from '$lib/word-cards';
  import { formatPlaces } from '$lib/word-place';
  import { isSingleWord } from '$lib/word-query';
  import Headline from './Headline.svelte';
  import LoadError from './LoadError.svelte';
  import RateBars from './RateBars.svelte';
  import SyntaxSentence from './SyntaxSentence.svelte';

  // What one source says about one word. The card loads on its own, so a slow
  // or failed source never holds back the others. `onoutcome` gets null while
  // a retry is running.
  let { card, word, onoutcome = () => {} }: { card: WordCard; word: string; onoutcome?: (outcome: CardOutcome | null) => void } = $props();

  const title = $derived(datasetTitle(card.id, card.id));
  const titleId = $derived(`card-${card.id}`);
  const lookupWord = $derived(cardWord(card, word));
  // Sources of forms hold single words; the lemma lists also have a few phrases.
  const searchable = $derived(card.unit === 'lema' || isSingleWord(word));

  let loading = $state(true);
  let finding = $state<CardFinding | null>(null);
  let error = $state<string | null>(null);
  let queryError = $state<string | null>(null);
  let attempt = $state(0);
  let heading = $state<HTMLElement>();

  $effect(() => {
    let cancelled = false;
    attempt;
    const settle = (outcome: CardOutcome) => {
      loading = false;
      onoutcome(outcome);
    };
    loading = true;
    finding = null;
    error = null;
    queryError = null;
    if (!searchable) {
      untrack(() => settle('skipped'));
      return;
    }
    card.load(lookupWord).then((loaded) => {
      if (cancelled) return;
      finding = loaded;
      settle(loaded ? 'found' : 'absent');
    }).catch((cause) => {
      if (cancelled) return;
      // A form the source cannot hold needs another word, not another attempt.
      if (cause instanceof WordQueryError) queryError = cause.message;
      else error = cause instanceof Error ? cause.message : String(cause);
      settle(queryError === null ? 'failed' : 'skipped');
    });
    return () => { cancelled = true; };
  });

  async function retry() {
    onoutcome(null);
    attempt += 1;
    // The pressed button goes away, so the keyboard focus moves to the card's title.
    await tick();
    heading?.focus();
  }
</script>

<article class="word-card" aria-labelledby={titleId} aria-busy={loading}>
  <header>
    <h3 id={titleId} tabindex="-1" bind:this={heading}>{title}</h3>
    <p class="note">{datasetDescription(card.id, '')}</p>
    <p class="note">{card.source} · ieškoma: {card.unit} · rodoma: {card.measure}</p>
    {#if searchable && lookupWord !== word}<p class="note">Šaltinyje formos užrašytos mažosiomis raidėmis, todėl ieškota „{lookupWord}“.</p>{/if}
  </header>

  {#if !searchable}
    <p class="notice">Šioje kortelėje ieškoma vieno žodžio, o įvesti keli.</p>
  {:else if loading}
    <p class="note">Ieškoma…</p>
  {:else if queryError}
    <p class="notice">{queryError}</p>
  {:else if error}
    <LoadError title={`Nepavyko įkelti kortelės „${title}“.`} detail={error} onretry={() => void retry()} />
  {:else if finding}
    {#if finding.readout}<Headline figure={finding.readout.figure} text={finding.readout.text} note={finding.readout.note} />{/if}
    {#if finding.entries}
      <ul class="entries" aria-label={`${title}: įrašai`}>
        {#each finding.entries as entry}
          <li><strong>{entry.word}</strong>{#if entry.type}{' '}({entry.type.toLocaleLowerCase('lt-LT')}){/if}: {formatNumber(entry.frequency)} {pluralLt(entry.frequency, ['pavartojimas', 'pavartojimai', 'pavartojimų'])}, vieta {formatPlaces(entry.places)}</li>
        {/each}
      </ul>
    {/if}
    {#each finding.slices ?? [] as slice}
      <div class="slice">
        {#if slice.title}<p class="note">{slice.title}</p>{/if}
        {#if slice.rows}
          <RateBars rows={slice.rows} unit={[title, slice.title, card.measure].filter(Boolean).join(', ')} />
        {:else}
          <p class="notice">{slice.withheld}</p>
        {/if}
      </div>
    {/each}
    {#if finding.example}
      <div class="slice">
        <p class="note">{finding.example.note}</p>
        <SyntaxSentence sentence={finding.example.sentence} />
      </div>
    {/if}
  {:else}
    <p class="notice"><strong>{card.absence.title}</strong> {card.absence.text}</p>
  {/if}

  <p><a class="full-page" href={card.link(lookupWord)}>{card.linkLabel}</a></p>
</article>

<style>
  /* The same 1px amber frame as the homepage's research cards. */
  .word-card { border: 1px solid hsl(var(--theme) / .35); display: grid; gap: 1rem; grid-template-columns: minmax(0, 1fr); overflow-wrap: anywhere; padding: clamp(1rem, 4vw, 1.25rem); }
  .word-card > *, .word-card header > *, .slice > * { margin: 0; }
  .word-card header, .slice { display: grid; gap: .5rem; grid-template-columns: minmax(0, 1fr); }
  h3 { font-size: 1em; }
  @media (max-width: 40rem) {
    .full-page { align-items: center; display: inline-flex; min-height: 44px; }
  }
</style>
