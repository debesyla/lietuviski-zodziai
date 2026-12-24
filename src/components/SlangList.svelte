<script lang="ts">
  import { tick } from 'svelte';
  import type { SlangEntry } from '$lib/basketball-slang';
  import { t } from '$lib/translations';
  import { formatNumber, paginate } from '$lib/utils';
  import ResultDownloads from './ResultDownloads.svelte';
  import SectionHeading from './SectionHeading.svelte';

  // A compact, paged list of entries. Each one links to its own address.
  let { id, title, entries, note, href, oncsv, onjson, page = $bindable(1) }: {
    id: string;
    title: string;
    entries: SlangEntry[];
    note: string;
    href: (entry: SlangEntry) => string;
    oncsv: () => void;
    onjson: () => void;
    page?: number;
  } = $props();

  let section = $state<HTMLElement>();
  let previousButton = $state<HTMLButtonElement>();
  let nextButton = $state<HTMLButtonElement>();
  // Filled only by a page turn: the page itself announces what a search found.
  let announcement = $state('');
  const shown = $derived(paginate(entries, page));

  const range = $derived(`Rodomi ${formatNumber(shown.start)}–${formatNumber(shown.end)} iš ${formatNumber(entries.length)}.`);

  async function openPage(next: number) {
    page = next;
    announcement = range;
    await tick();
    // The first and last page disable the button just used, which would drop the keyboard focus.
    if (shown.currentPage === shown.totalPages) previousButton?.focus({ preventScroll: true });
    else if (shown.currentPage === 1) nextButton?.focus({ preventScroll: true });
    section?.scrollIntoView({ block: 'start' });
  }
</script>

<section class="stack" aria-labelledby={id} bind:this={section}>
  <div class="section-head">
    <SectionHeading {id}>{title}</SectionHeading>
    <ResultDownloads {oncsv} {onjson} />
  </div>
  <p class="note">{range} {note}</p>
  <ul class="entry-list" aria-labelledby={id}>
    {#each shown.items as entry (entry.id)}
      <li>
        <a href={href(entry)}>{entry.entry}</a>
        <span class="note preview">{entry.senses.flatMap((sense) => sense.definitions).join(' // ')}</span>
      </li>
    {/each}
  </ul>
  {#if shown.totalPages > 1}
    <p class="sr-only" role="status" aria-live="polite">{announcement}</p>
    <nav class="pagination" aria-label={t('pagination')}>
      <button type="button" class="text-button" bind:this={previousButton} onclick={() => openPage(shown.currentPage - 1)} disabled={shown.currentPage === 1}>{t('previousPage')}</button>
      <span>{t('pageOf', { page: shown.currentPage, total: shown.totalPages })}</span>
      <button type="button" class="text-button" bind:this={nextButton} onclick={() => openPage(shown.currentPage + 1)} disabled={shown.currentPage === shown.totalPages}>{t('nextPage')}</button>
    </nav>
  {/if}
</section>

<style>
  .entry-list { display: grid; gap: 0; grid-template-columns: minmax(0, 1fr); list-style: none; overflow-wrap: anywhere; padding: 0; }
  .entry-list li { border-top: 1px solid hsl(var(--theme) / .35); display: grid; gap: .25rem 1.5rem; grid-template-columns: minmax(0, 1fr) minmax(0, 2fr); padding: .6rem 0; }
  .entry-list li + li { margin-top: 0; }
  .entry-list a { justify-self: start; }
  /* Long definitions are cut after two lines here; the entry shows them in full. */
  .preview { -webkit-box-orient: vertical; display: -webkit-box; -webkit-line-clamp: 2; line-clamp: 2; overflow: hidden; }
  .pagination { align-items: center; display: flex; flex-wrap: wrap; gap: .75rem 1.5rem; }
  @media (max-width: 40rem) {
    .entry-list li { gap: 0; grid-template-columns: minmax(0, 1fr); padding-top: 0; }
    .entry-list a { align-items: center; display: inline-flex; min-height: 44px; }
  }
</style>
