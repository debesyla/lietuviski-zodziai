<script lang="ts">
  import type { SlangEntry } from '$lib/basketball-slang';
  import { researchPage, toolUrl } from '$lib/research-tools';
  import { shareText } from '$lib/readout';
  import { isSingleWord } from '$lib/word-query';
  import ResultDownloads from './ResultDownloads.svelte';
  import WordElsewhere from './WordElsewhere.svelte';

  // One source entry in full. A field the source leaves empty is not mentioned at all.
  // `elsewhere` adds the "kitur" links; among entries with one name only one needs them.
  let { entry, elsewhere, oncsv, onjson }: { entry: SlangEntry; elsewhere: boolean; oncsv: () => void; onjson: () => void } = $props();

  const page = researchPage('krepsinio-zargonas');
  const share = $derived({
    text: shareText(entry.entry, page, `„${entry.entry}“ krepšinio žargone: ${entry.senses.flatMap((sense) => sense.definitions).join('; ')}`),
    href: toolUrl(page, entry.entry)
  });
  const titleId = $derived(`slang-entry-${entry.id}`);
  const hasFacts = $derived(Boolean(entry.userGroups.length || entry.source.name || entry.source.url || entry.source.date || entry.entryCompilers.length));
</script>

<article class="stack slang-entry" aria-labelledby={titleId}>
  <div class="section-head">
    <h2 id={titleId}>{entry.entry}</h2>
    <ResultDownloads {oncsv} {onjson} {share} />
  </div>
  {#if entry.variants.length > 0}
    <p class="note">{entry.variants.length === 1 ? 'Variantas' : 'Variantai'}: {entry.variants.join(', ')}</p>
  {/if}

  {#snippet meaning(sense: SlangEntry['senses'][number])}
    {#each sense.definitions as definition}<p class="definition">{definition}</p>{/each}
    {#if sense.examples.length > 0}
      <p class="note">{sense.examples.length === 1 ? 'Pavyzdys' : 'Pavyzdžiai'}:</p>
      <ul class="examples">
        {#each sense.examples as example}<li>{example}</li>{/each}
      </ul>
    {/if}
  {/snippet}

  {#if entry.senses.length === 1}
    <div class="sense">{@render meaning(entry.senses[0])}</div>
  {:else}
    <ol class="senses">
      {#each entry.senses as sense}<li><div class="sense">{@render meaning(sense)}</div></li>{/each}
    </ol>
  {/if}

  {#if hasFacts}
    <dl class="facts">
      {#if entry.userGroups.length > 0}<div><dt>Vartoja</dt><dd>{entry.userGroups.join(', ')}</dd></div>{/if}
      {#if entry.source.name || entry.source.url || entry.source.date}
        <div>
          <dt>Šaltinis</dt>
          <dd>
            {#if entry.source.url}<a href={entry.source.url} target="_blank" rel="noreferrer">{entry.source.name ?? entry.source.url}</a>{:else if entry.source.name}{entry.source.name}{/if}{#if entry.source.date}{entry.source.name || entry.source.url ? ', ' : ''}{entry.source.date}{/if}
          </dd>
        </div>
      {/if}
      {#if entry.entryCompilers.length > 0}<div><dt>Parengė (inicialai)</dt><dd>{entry.entryCompilers.join(', ')}</dd></div>{/if}
    </dl>
  {/if}

  {#if elsewhere && isSingleWord(entry.entry)}<WordElsewhere word={entry.entry} />{/if}
</article>

<style>
  .slang-entry { overflow-wrap: anywhere; }
  .sense { display: grid; gap: .5rem; grid-template-columns: minmax(0, 1fr); }
  .sense > * { margin: 0; }
  .definition { font-size: 1.125rem; }
  .senses { display: grid; gap: 1.5rem; grid-template-columns: minmax(0, 1fr); }
  .senses > li + li { margin-top: 0; }
  .examples { border-left: 2px solid hsl(var(--theme) / .55); display: grid; gap: .5rem; grid-template-columns: minmax(0, 1fr); list-style: none; padding: 0 0 0 .75rem; }
  .examples li + li { margin-top: 0; }
</style>
