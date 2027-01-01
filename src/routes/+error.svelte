<script lang="ts">
  import { page } from '$app/state';
  import LoadError from '../components/LoadError.svelte';
</script>

<svelte:head><title>klaida // dažniausi lietuviški žodžiai</title></svelte:head>

<!-- Unknown addresses never get here on the live site: the web server answers them with 404.html. -->
<main>
  <!-- The page's own code did not arrive, so only a reload can fetch it again. -->
  <LoadError title="Nepavyko atverti puslapio." detail={`${page.status}: ${page.error?.message ?? ''}`} onretry={() => window.location.reload()} />
</main>
