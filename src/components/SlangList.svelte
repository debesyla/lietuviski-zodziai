<script lang="ts">
  import type { SlangEntry } from '$lib/basketball-slang';
  import EntryList from './EntryList.svelte';
  import PagedList from './PagedList.svelte';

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

  function listed(entry: SlangEntry) {
    return { id: entry.id, name: entry.entry, href: href(entry), preview: entry.senses.flatMap((sense) => sense.definitions).join(' // ') };
  }
</script>

<PagedList {id} {title} items={entries} {note} {oncsv} {onjson} bind:page>
  {#snippet children(shown)}<EntryList labelledby={id} entries={shown.map(listed)} />{/snippet}
</PagedList>
