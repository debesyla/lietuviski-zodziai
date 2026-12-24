<script lang="ts">
  import { base } from '$app/paths';
  import { researchPages, toolUrl, wordPage } from '$lib/research-tools';
  import SectionHeading from './SectionHeading.svelte';

  const links = [
    { href: `${base}/`, label: 'Dažniausių žodžių sąrašai' },
    { href: toolUrl(wordPage), label: wordPage.question },
    ...researchPages.map((tool) => ({ href: toolUrl(tool), label: tool.question })),
    { href: `${base}/duomenu-katalogas`, label: 'Duomenų rinkiniai' }
  ];
</script>

<svelte:head>
  <title>puslapis nerastas // dažniausi lietuviški žodžiai</title>
  <meta name="robots" content="noindex" />
</svelte:head>

<main>
  <header class="stack">
    <SectionHeading>Puslapis nerastas</SectionHeading>
    <p>Tokio puslapio čia nėra. Gal nuoroda pasenusi arba adrese įsivėlė klaida.</p>
  </header>
  <nav class="stack" aria-label="Svetainės puslapiai">
    <p>Galite eiti čia:</p>
    <ul>
      {#each links as link (link.href)}<li><a href={link.href}>{link.label}</a></li>{/each}
    </ul>
  </nav>
</main>
