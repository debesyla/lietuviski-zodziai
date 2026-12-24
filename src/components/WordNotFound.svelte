<script lang="ts">
  import type { Snippet } from 'svelte';
  import { isSingleWord } from '$lib/word-query';
  import WordElsewhere from './WordElsewhere.svelte';

  // The no-result state of every word search. `title` names the word, the
  // content says what its absence does and does not mean in this source.
  // Pass `phrases` when the page also finds entries of several words.
  let { word, title, current, phrases = false, children }: { word: string; title: string; current: string; phrases?: boolean; children: Snippet } = $props();
</script>

<div class="stack not-found">
  {#if phrases || isSingleWord(word)}
    <p class="notice" role="status"><strong>{title}</strong> {@render children()}</p>
    {#if isSingleWord(word)}<WordElsewhere {word} {current} />{/if}
  {:else}
    <p class="notice" role="status"><strong>Įveskite vieną žodį.</strong> „{word}“ – keli žodžiai, o ši paieška skirta vienam.</p>
  {/if}
</div>

<style>
  .not-found { overflow-wrap: anywhere; }
</style>
