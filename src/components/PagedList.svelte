<script lang="ts" generics="T">
  import { tick, type Snippet } from 'svelte';
  import { t } from '$lib/translations';
  import { formatNumber, paginate } from '$lib/utils';
  import ResultDownloads from './ResultDownloads.svelte';
  import SectionHeading from './SectionHeading.svelte';

  // A titled block of results, 20 at a time. The content draws the current page.
  let { id, title, items, note = '', shownLabel = 'Rodomi', oncsv, onjson, page = $bindable(1), children }: {
    id: string;
    title: string;
    items: T[];
    note?: string;
    /** "Rodomi", or "Rodomos" for a feminine noun. */
    shownLabel?: string;
    oncsv: () => void;
    onjson: () => void;
    page?: number;
    children: Snippet<[T[]]>;
  } = $props();

  let section = $state<HTMLElement>();
  let previousButton = $state<HTMLButtonElement>();
  let nextButton = $state<HTMLButtonElement>();
  // Filled only by a page turn: the page itself announces what a search found.
  let announcement = $state('');
  const shown = $derived(paginate(items, page));

  const range = $derived(`${shownLabel} ${formatNumber(shown.start)}–${formatNumber(shown.end)} iš ${formatNumber(items.length)}.`);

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
  {@render children(shown.items)}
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
  .section-head, .note { overflow-wrap: anywhere; }
  .pagination { align-items: center; display: flex; flex-wrap: wrap; gap: .75rem 1.5rem; }
</style>
