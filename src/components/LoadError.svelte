<script lang="ts">
  // Every failed load: what failed, how to recover, and the technical message
  // only on request, for bug reports. `title` is one plain Lithuanian sentence.
  let { title, detail, onretry }: { title: string; detail: string; onretry: () => void } = $props();
</script>

<div class="notice error load-error">
  <p role="alert"><strong>{title}</strong> Patikrinkite interneto ryšį ir bandykite dar kartą.</p>
  <button type="button" class="text-button" onclick={onretry}>Bandyti dar kartą</button>
  <details>
    <summary>Techninė informacija</summary>
    <p class="note">{detail}</p>
  </details>
</div>

<style>
  .load-error { display: grid; gap: .5rem; grid-template-columns: minmax(0, 1fr); justify-items: start; }
  .load-error > * { margin: 0; }
  /* The title may repeat a long word the visitor entered. */
  .load-error > p { max-width: 100%; overflow-wrap: anywhere; }
  /* A quiet inline disclosure: the message above matters more than the details. */
  .load-error details { border: 0; font-size: .875rem; max-width: 100%; }
  .load-error summary { border: 0; font-weight: inherit; padding: .25rem 0; }
  .load-error details > p { margin: .25rem 0 0; overflow-wrap: anywhere; }
  @media (max-width: 40rem) {
    .load-error summary { line-height: 1.5rem; padding: .625rem 0; }
  }
</style>
