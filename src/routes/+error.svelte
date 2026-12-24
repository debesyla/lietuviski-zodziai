<script lang="ts">
  import { page } from '$app/state';
  import LoadError from '../components/LoadError.svelte';
  import PageNotFound from '../components/PageNotFound.svelte';
</script>

<svelte:head>
  {#if page.status !== 404}<title>klaida // dažniausi lietuviški žodžiai</title>{/if}
</svelte:head>

{#if page.status === 404}
  <PageNotFound />
{:else}
  <main>
    <!-- The page's own code did not arrive, so only a reload can fetch it again. -->
    <LoadError title="Nepavyko atverti puslapio." detail={`${page.status}: ${page.error?.message ?? ''}`} onretry={() => window.location.reload()} />
  </main>
{/if}
