<script lang="ts">
  import ShareButton from './ShareButton.svelte';

  // CSV first, as on the homepage list; JSON keeps the full provenance for reuse.
  // `share` is one finding from the screen and the address that opens it.
  let { oncsv, onjson, busy = false, share }: {
    oncsv: () => void;
    onjson: () => void;
    busy?: boolean;
    share?: { text: string; href: string };
  } = $props();
</script>

<span class="result-downloads">
  <button type="button" class="text-button" disabled={busy} onclick={oncsv}>Atsisiųsti CSV</button>
  <span class="inline-separator" aria-hidden="true">//</span>
  <button type="button" class="text-button" disabled={busy} aria-label="Atsisiųsti JSON" onclick={onjson}>JSON</button>
  {#if share}
    <span class="inline-separator" aria-hidden="true">//</span>
    <ShareButton {...share} />
  {/if}
  {#if busy}<span class="note" role="status">Ruošiamas atsisiuntimas…</span>{/if}
</span>

<style>
  .result-downloads { align-items: baseline; display: inline-flex; flex-wrap: wrap; gap: .5rem; }
</style>
