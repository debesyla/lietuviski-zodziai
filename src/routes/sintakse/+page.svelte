<script lang="ts">
  import SectionHeading from '../../components/SectionHeading.svelte';
  import SyntaxExplorer from '../../components/SyntaxExplorer.svelte';
  import PageMeta from '../../components/PageMeta.svelte';
  import { site } from '$lib/site';
  import { researchTool } from '$lib/research-tools';

  const tool = researchTool('sintakse');
  let word = $state('');
</script>

<PageMeta
  title={`${tool.pageTitle} // dažniausi lietuviški žodžiai`}
  description="Lemų sintaksiniai ryšiai ir sakinių pavyzdžiai iš ranka tikrinto ALKSNIS medyno."
  url={site.syntaxExplorerUrl}
  {tool}
  {word}
/>

<main>
  <header class="stack">
    <SectionHeading>{tool.question}</SectionHeading>
    <p>Su kokiais žodžiais lema susijusi sakinyje: ryšiai ir sakinių pavyzdžiai iš ranka tikrinto ALKSNIS medyno.</p>
  </header>
  <SyntaxExplorer bind:word />
</main>
