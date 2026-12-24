<script lang="ts">
  // Entries as links with a short preview beside each; used inside PagedList.
  let { labelledby, entries }: { labelledby: string; entries: { id: string | number; name: string; href: string; preview: string }[] } = $props();
</script>

<ul class="entry-list" aria-labelledby={labelledby}>
  {#each entries as entry (entry.id)}
    <li>
      <a href={entry.href}>{entry.name}</a>
      <span class="note preview">{entry.preview}</span>
    </li>
  {/each}
</ul>

<style>
  .entry-list { display: grid; gap: 0; grid-template-columns: minmax(0, 1fr); list-style: none; overflow-wrap: anywhere; padding: 0; }
  .entry-list li { border-top: 1px solid hsl(var(--theme) / .35); display: grid; gap: .25rem 1.5rem; grid-template-columns: minmax(0, 1fr) minmax(0, 2fr); padding: .6rem 0; }
  .entry-list li + li { margin-top: 0; }
  .entry-list a { justify-self: start; }
  /* Long previews are cut after two lines here; the entry shows them in full. */
  .preview { -webkit-box-orient: vertical; display: -webkit-box; -webkit-line-clamp: 2; line-clamp: 2; overflow: hidden; }
  @media (max-width: 40rem) {
    .entry-list li { gap: 0; grid-template-columns: minmax(0, 1fr); padding-top: 0; }
    .entry-list a { align-items: center; display: inline-flex; min-height: 44px; }
  }
</style>
