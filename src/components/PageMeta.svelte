<script lang="ts">
  import type { ResearchPage } from '$lib/research-tools';
  import { site } from '$lib/site';
  import socialImages from '$lib/social-images.json';

  // A research page passes itself as `tool`: its question leads the shared title and
  // description, and it has its own image. `word` is the word that is open. Only the
  // browser title can carry it, because the prerendered tags never see `?q=`.
  let { title, description = site.description, url, tool, word = '' }: {
    title: string;
    description?: string;
    url: string;
    tool?: Pick<ResearchPage, 'id' | 'question'>;
    word?: string;
  } = $props();

  const image = $derived(socialImages[tool?.id as keyof typeof socialImages] ?? {
    file: site.socialImageFile,
    alt: 'dažniausi lietuviški žodžiai // dago – penki dažniausi žodžiai ir jų pavartojimai'
  });
  const imageUrl = $derived(`${site.url}/${image.file}`);
  const shareTitle = $derived(tool ? `${tool.question} // dažniausi lietuviški žodžiai` : title);
  const fullDescription = $derived(tool ? `${tool.question} ${description}` : description);
</script>

<svelte:head>
  <title>{word ? `${word} – ${title}` : title}</title>
  <meta name="description" content={fullDescription} />
  <link rel="canonical" href={url} />
  <meta property="og:type" content="website" />
  <meta property="og:locale" content="lt_LT" />
  <meta property="og:site_name" content={site.name} />
  <meta property="og:title" content={shareTitle} />
  <meta property="og:description" content={fullDescription} />
  <meta property="og:url" content={url} />
  <meta property="og:image" content={imageUrl} />
  <meta property="og:image:width" content="1200" />
  <meta property="og:image:height" content="630" />
  <meta property="og:image:alt" content={image.alt} />
  <meta name="twitter:card" content="summary_large_image" />
  <meta name="twitter:title" content={shareTitle} />
  <meta name="twitter:description" content={fullDescription} />
  <meta name="twitter:image" content={imageUrl} />
  <meta name="twitter:image:alt" content={image.alt} />
</svelte:head>
