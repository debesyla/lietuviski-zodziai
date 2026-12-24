<script lang="ts">
  import { tick } from 'svelte';

  // Shares one sentence that is on screen, and its address: the system share sheet
  // first, then the clipboard, then a text field to copy from by hand.
  let { text, href }: { text: string; href: string } = $props();

  let message = $state('');
  let manualText = $state('');
  let field = $state<HTMLTextAreaElement>();

  // Another result makes the last confirmation stale.
  $effect(() => {
    text;
    href;
    message = '';
    manualText = '';
  });

  function errorName(cause: unknown) {
    return cause instanceof Error || cause instanceof DOMException ? cause.name : '';
  }

  async function share() {
    const shared = text;
    const url = new URL(href, window.location.href).href;
    const confirm = (value: string) => { if (text === shared) message = value; };
    message = '';
    manualText = '';

    if (navigator.share) {
      try {
        await navigator.share({ text: shared, url });
        confirm('Pasidalinta.');
        return;
      } catch (cause) {
        // The visitor closed the share sheet, or it is still open from the first click.
        if (['AbortError', 'InvalidStateError'].includes(errorName(cause))) return;
      }
    }

    try {
      await navigator.clipboard.writeText(`${shared} ${url}`);
      confirm('Nukopijuota.');
    } catch {
      if (text !== shared) return;
      manualText = `${shared} ${url}`;
      await tick();
      field?.focus();
      field?.select();
    }
  }
</script>

<button type="button" class="text-button" onclick={share}>Dalintis</button>
<!-- Present before the first click, so the confirmation is announced. -->
<span class="note" class:idle={!message} role="status" aria-live="polite">{message}</span>
{#if manualText}
  <label class="manual">
    <span class="note">Nepavyko nukopijuoti. Nukopijuokite patys:</span>
    <textarea bind:this={field} readonly rows="4" value={manualText}></textarea>
  </label>
{/if}

<style>
  /* Out of the flow while empty, so it adds no gap beside the button. */
  .idle { position: absolute; }
  .manual { display: grid; flex: 1 0 100%; gap: .5rem; min-width: 0; }
  textarea { font: inherit; min-width: 0; resize: vertical; width: 100%; }
</style>
