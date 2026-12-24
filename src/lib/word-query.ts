import { onMount } from 'svelte';
import { afterNavigate, pushState, replaceState } from '$app/navigation';

// Every word page keeps its lookup as `?q=<word>`. The pages are prerendered
// and written with shallow routing, so the parameter is always read from the
// address bar: `page.url` keeps the URL of the last full navigation.
const QUERY_PARAM = 'q';

export function normalizeWordQuery(value: string) {
  return value.trim().normalize('NFC');
}

export function isSingleWord(value: string) {
  return /^\S+$/.test(normalizeWordQuery(value));
}

export function readUrlParam(name: string) {
  return new URLSearchParams(window.location.search).get(name)?.trim() ?? '';
}

export function readWordQuery() {
  return normalizeWordQuery(readUrlParam(QUERY_PARAM));
}

/**
 * Ties a page to its `?q=`. Call it while the component initialises.
 *
 * `onrestore` runs when the address changes without the page writing it: back,
 * forward, or a link to the same page with another `?q=` (or none, giving '').
 * It does not run for the first load; read that with `readWordQuery()` once
 * the page is ready to look a word up.
 */
export function useWordQuery(onrestore: (word: string) => void) {
  let pathname: string | undefined;
  let knownSearch = '';

  // While another page is opening, the address already belongs to that page.
  const ownsAddress = () => window.location.pathname === pathname;

  function restore() {
    if (!ownsAddress() || window.location.search === knownSearch) return;
    knownSearch = window.location.search;
    onrestore(readWordQuery());
  }

  onMount(() => {
    pathname = window.location.pathname;
    knownSearch = window.location.search;
    // Shallow entries only fire popstate; SvelteKit does not navigate for them.
    window.addEventListener('popstate', restore);
    return () => window.removeEventListener('popstate', restore);
  });
  // Links within the page navigate without a popstate.
  afterNavigate(restore);

  function write(update: typeof pushState, word: string, params: Record<string, string>) {
    if (!ownsAddress()) return;
    const url = new URL(window.location.href);
    for (const [name, value] of Object.entries({ ...params, [QUERY_PARAM]: normalizeWordQuery(word) })) {
      // An unchanged value keeps the spelling of the shared link, also one
      // with stray spaces or decomposed letters: it already opened this word.
      if (value === normalizeWordQuery(url.searchParams.get(name) ?? '')) continue;
      if (value) url.searchParams.set(name, value);
      else url.searchParams.delete(name);
    }
    if (url.href === window.location.href) return;
    update(url, {});
    knownSearch = window.location.search;
  }

  return {
    /** An explicit lookup: a new history entry, unless the word is already open. */
    push: (word: string) => write(pushState, word, {}),
    /** Search-as-you-type, or a change of another parameter: the same history entry. */
    replace: (word: string, params: Record<string, string> = {}) => write(replaceState, word, params)
  };
}
