<script lang="ts">
  import { directionLabel, relationName } from '$lib/syntax-relations';
  import { sentenceParts, type SyntaxSentence } from '$lib/syntax-sentences';

  // One ALKSNIS example sentence with its relations. `number` tells the
  // sentences of a list apart for screen readers.
  let { sentence, number }: { sentence: SyntaxSentence; number?: number } = $props();

  const parts = $derived(sentenceParts(sentence));
  let expanded = $state(false);
</script>

<div class="sentence">
  <blockquote>{#each (expanded ? null : parts.clipped) ?? parts.full as part}{#if part.gap}{' […] '}{:else}{#if part.space}{' '}{/if}{#if part.related}<mark>{part.text}</mark>{:else}{part.text}{/if}{/if}{/each}</blockquote>
  {#if parts.clipped}
    <button type="button" class="text-button" onclick={() => { expanded = !expanded; }}>{expanded ? 'rodyti trumpiau' : 'rodyti visą'}{#if number !== undefined}<span class="sr-only"> ({number} sakinys)</span>{/if}</button>
  {/if}
  <p class="note">{sentence.genre} <span class="inline-separator" aria-hidden="true">//</span> {sentence.sourceSentenceId}</p>
  <ul class="relation-list" aria-label={number === undefined ? 'Ryšiai sakinyje' : `Ryšiai, ${number} sakinys`}>
    {#each sentence.relations as context}
      <li>
        <p><strong>{context.relation}</strong>{#if relationName(context.relation)}{' '}({relationName(context.relation)}){/if} <span class="inline-separator" aria-hidden="true">//</span> {directionLabel(context.direction)}</p>
        <p class="note">priklausomasis: <strong>{context.dependentForm}</strong> ({context.dependentLemma}) <span class="inline-separator" aria-hidden="true">//</span> pagrindinis: <strong>{context.headForm}</strong> ({context.headLemma})</p>
      </li>
    {/each}
  </ul>
</div>

<style>
  .sentence { overflow-wrap: anywhere; }
  .sentence > * + *, .sentence li > * + * { margin-top: .25rem; }
  .sentence li + li { margin-top: 0; }
  .sentence .relation-list { display: grid; gap: .5rem; grid-template-columns: minmax(0, 1fr); margin-top: .75rem; }
  blockquote { border-left: 2px solid hsl(var(--theme) / .55); margin: .5rem 0; padding-left: .75rem; }
  mark { background: hsl(var(--theme) / .2); color: inherit; padding: 0 .15em; }
</style>
