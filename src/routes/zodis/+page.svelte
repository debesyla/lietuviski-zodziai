<script lang="ts">
  import { onMount } from 'svelte';
  import { base } from '$app/paths';
  import PageMeta from '../../components/PageMeta.svelte';
  import SectionHeading from '../../components/SectionHeading.svelte';
  import WordCard from '../../components/WordCard.svelte';
  import WordLookup from '../../components/WordLookup.svelte';
  import { wordPage } from '$lib/research-tools';
  import { site } from '$lib/site';
  import { outcomeSummary, wordCards, type CardOutcome } from '$lib/word-cards';
  import { normalizeWordQuery, readWordQuery, useWordQuery } from '$lib/word-query';

  let query = $state('');
  let searchedWord = $state('');
  // Each card reports how its own lookup ended.
  let outcomes = $state<Record<string, CardOutcome | null>>({});

  const settled = $derived(wordCards.map((card) => outcomes[card.id]).filter((outcome) => outcome != null));
  // Said once, when the last card is done; the cards show their findings as they arrive.
  const summary = $derived.by(() => {
    if (!searchedWord) return '';
    return settled.length < wordCards.length ? `Ieškoma „${searchedWord}“…` : outcomeSummary(searchedWord, settled);
  });

  const address = useWordQuery(open);

  function search(value: string) {
    address.push(value);
    show(value);
  }

  function open(word: string) {
    query = word;
    show(word);
  }

  // An empty word returns the page to its first state.
  function show(value: string) {
    const word = normalizeWordQuery(value);
    if (word === searchedWord) return;
    outcomes = {};
    searchedWord = word;
  }

  onMount(() => open(readWordQuery()));
</script>

<PageMeta
  title={`${wordPage.pageTitle} // dažniausi lietuviški žodžiai`}
  description="Vieno lietuviško žodžio vieta dažnumo sąrašuose, vartosena pagal žanrą, laikotarpį ir karo metą, ryšiai sakinyje ir įrašas žodyne."
  url={site.wordPageUrl}
  tool={wordPage}
  word={searchedWord}
/>

<main>
  <header class="stack">
    <SectionHeading>{wordPage.question}</SectionHeading>
    <p>Kiekvienas šaltinis turi savo kortelę: vieta dažnumo sąrašuose, žanrai, laikotarpiai, karo metas, ryšiai sakinyje ir žodynas.</p>
  </header>

  <WordLookup
    id="word-query"
    label="Žodis"
    placeholder="pvz., meilė"
    hint="Vienose kortelėse ieškoma lemos, t. y. pagrindinės formos (pvz., „meilė“), kitose – tikslios žodžio formos (pvz., „meilės“)."
    examples={['meilė', 'žmogus', 'karas', 'kalba']}
    bind:value={query}
    onsearch={search}
  />

  <section class="result" class:open={searchedWord} aria-labelledby={searchedWord ? 'result-title' : undefined}>
    {#if searchedWord}<h2 id="result-title">{searchedWord}</h2>{/if}
    <!-- Always present, so screen readers announce each word that opens. -->
    <p class="note" role="status" aria-live="polite">{summary}</p>
    {#if searchedWord}
      {#key searchedWord}
        {#each wordCards as card (card.id)}
          <WordCard {card} word={searchedWord} onoutcome={(outcome) => { outcomes[card.id] = outcome; }} />
        {/each}
      {/key}
    {/if}
  </section>

  <div>
    <details>
      <summary>Kaip skaityti</summary>
      <div class="details-body">
        <ul>
          <li>Kiekviena kortelė aprašo tik savo šaltinį. Skirtingų šaltinių skaičių negalima lyginti, sudėti ar rikiuoti: skiriasi tekstynų dydis, laikotarpiai ir matavimo vienetai.</li>
          <li>Lema ir žodžio forma nėra tas pats: „meilės“ yra lemos „meilė“ forma. Įvestas žodis nekeičiamas į kitą formą.</li>
          <li>„Neaptikta“ reiškia, kad šaltinyje įrašo nėra, o ne nulinį dažnį.</li>
          <li>Vienodai dažni žodžiai sąraše dalijasi vietomis, todėl vieta gali būti intervalas.</li>
        </ul>
      </div>
    </details>
    <details>
      <summary>Šaltinis ir licencija</summary>
      <div class="details-body">
        <p>Citatos, licencijos ir nuorodos į pirminius įrašus – kiekvienos kortelės puslapyje ir <a href={`${base}/duomenu-katalogas`}>duomenų kataloge</a>.</p>
      </div>
    </details>
  </div>
</main>

<style>
  .result { display: grid; gap: 1rem; grid-template-columns: minmax(0, 1fr); overflow-wrap: anywhere; }
  .result > * { margin: 0; }
  /* Out of the grid flow, so the empty status adds no gap. */
  .result:not(.open) { position: absolute; }
</style>
