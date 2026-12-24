<script lang="ts">
  import { tick } from 'svelte';
  import type { Word } from '$lib/data';
  import { canPlay, correctAnswers, GAME_ROUNDS, moreFrequent, startGame, type GuessGame } from '$lib/guess-game';
  import { formatNumber } from '$lib/utils';
  import { base } from '$app/paths';
  import RateBars from './RateBars.svelte';
  import SectionHeading from './SectionHeading.svelte';
  import ShareButton from './ShareButton.svelte';

  let { words, types = [], source, sourceId, lemmas = false, random = Math.random, game = $bindable(null) }: {
    /** The whole source, ranked: a search or a filter does not change the game. */
    words: Word[];
    /** Part-of-speech codes to draw from; none for a source without parts of speech. */
    types?: string[];
    /** The source's short name with its year. */
    source: string;
    /** The source's address value, so a shared result opens the source it is about. */
    sourceId: string;
    lemmas?: boolean;
    /** Random numbers from 0 up to 1; tests pass their own. */
    random?: () => number;
    /** Kept by the parent, which clears it when the source changes. */
    game?: GuessGame | null;
  } = $props();

  let question = $state<HTMLElement>();
  let action = $state<HTMLButtonElement>();

  let pair = $derived(game?.pairs[game.round]);
  let answer = $derived(game?.answers[game.round]);
  let finished = $derived(game !== null && !pair);

  let readout = $derived.by(() => {
    if (!game) return '';
    if (!pair) return `Atspėjote ${correctAnswers(game)} iš ${game.pairs.length} šiame šaltinyje.`;
    if (answer === undefined) return '';
    const winner = moreFrequent(pair);
    const [more, less] = [pair[winner], pair[1 - winner]];
    return `${answer === winner ? 'Taip' : 'Ne'}, dažnesnis žodis – „${more.word}“. Pavartojimai: „${more.word}“ – ${formatNumber(more.frequency)}, „${less.word}“ – ${formatNumber(less.frequency)}. Šaltinis – ${source}.`;
  });

  // Every step replaces the button that was just used, so the focus moves on with it.
  async function start() {
    game = startGame(words, types, random);
    await tick();
    question?.focus();
  }

  async function choose(index: number, event: MouseEvent) {
    if (!game || answer !== undefined) return;
    // The second tap of a double tap on the previous button is not an answer.
    if (event.detail > 1) return;
    game = { ...game, answers: [...game.answers, index] };
    await tick();
    action?.focus();
  }

  async function next() {
    if (!game) return;
    game = { ...game, round: game.round + 1 };
    await tick();
    (finished ? action : question)?.focus();
  }
</script>

{#if canPlay(words)}
  <section class="stack" aria-labelledby="guess-game-title">
    <SectionHeading id="guess-game-title">Kuris dažnesnis?</SectionHeading>
    {#if !game}
      <p>Spėkite, kuris iš dviejų žodžių šiame šaltinyje vartojamas dažniau. Žaidime – {GAME_ROUNDS} porų.</p>
      {#if lemmas}<p class="note">Žodžiai čia yra lemos: skaičiuojamos visos žodžio formos kartu.</p>{/if}
      <p><button type="button" class="primary-button" onclick={start}>Pradėti žaidimą</button></p>
    {:else if pair}
      <p id="guess-game-question" bind:this={question} tabindex="-1">Pora {game.round + 1} iš {game.pairs.length}: kuris žodis dažnesnis?</p>
      {#if answer === undefined}
        <div class="choices" role="group" aria-labelledby="guess-game-question">
          {#each pair as word, index (word.word)}
            <button type="button" class="primary-button" onclick={(event) => choose(index, event)}>{word.word}</button>
          {/each}
        </div>
      {/if}
    {/if}
    <!-- Always present, so screen readers announce each answer and the summary. -->
    <p class:idle={!readout} class:summary={finished} role="status" aria-live="polite">{readout}</p>
    {#if pair && answer !== undefined}
      <RateBars rows={pair.map((word) => ({ label: word.word, value: word.frequency }))} unit="Pavartojimai" format={(value) => formatNumber(value ?? 0)} />
      <p><button type="button" class="primary-button" bind:this={action} onclick={next}>{game && game.round + 1 < game.pairs.length ? 'Kita pora' : 'Rodyti rezultatą'}</button></p>
    {:else if finished}
      <p class="note">Šaltinis – {source}. Skaičiai aprašo tik šį šaltinį, ne visą lietuvių kalbą.</p>
      <p><button type="button" class="primary-button" bind:this={action} onclick={start}>Dar kartą</button></p>
      <p class="share"><ShareButton text={`„Kuris dažnesnis?“ Atspėjau ${correctAnswers(game!)} iš ${game!.pairs.length}. Šaltinis – ${source}.`} href={`${base}/?source=${encodeURIComponent(sourceId)}`} /></p>
    {/if}
  </section>
{/if}

<style>
  /* Long words get a full line each on phones. */
  .choices { display: grid; gap: 1rem; grid-template-columns: repeat(auto-fit, minmax(min(100%, 16rem), 1fr)); }
  .choices button { overflow-wrap: anywhere; }
  .share { align-items: baseline; display: flex; flex-wrap: wrap; gap: .5rem; }
  .summary { font-size: 1.125rem; font-weight: 700; }
  /* Out of the grid flow, so the empty status adds no gap. */
  .idle { position: absolute; }
</style>
