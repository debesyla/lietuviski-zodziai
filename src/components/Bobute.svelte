<script lang="ts">
  // The dialogue from https://weblog.dago.lt/kaip-veikia-dns, without scripts:
  // 404.html is served without the client app.
  const chain = [
    ['naršyklė', 'Labas, gal žinai, kur gyvena šitas puslapis?'],
    ['cache', 'Nežinau, paklausk routerio.'],
    ['routeris', 'Nemačiau. Klausk tiekėjo.'],
    ['tiekėjas', 'Pas mus tokio nėra. Skambink bobutei.'],
    ['bobutė', 'Aš tai nežinau, bet pažįstu kažką, kas pažįsta kažką, kas tikrai žino.'],
    ['kažkas', 'Bobute, tai kad aš visada tavęs klausiu.'],
    ['bobutė', '404, vaikeli. Tokio puslapio nėra. Bet gal valgysi?']
  ];
</script>

<ol class="bobute-chain" role="list">
  {#each chain as [who, line], i (i)}
    <li class:bobute={who === 'bobutė'}><span class="who">{who}</span> <span>„{line}“</span></li>
  {/each}
</ol>

<style>
  .bobute-chain { list-style: none; margin: 0; padding: 0; }
  li { align-items: baseline; display: grid; gap: 1.5ch; grid-template-columns: 8ch minmax(0, 1fr); margin: 0; overflow-wrap: anywhere; padding: .3rem 0; }
  .who { color: hsl(var(--theme) / .7); font-size: .875em; text-align: right; }
  .bobute, .bobute .who { color: hsl(var(--theme)); font-weight: bold; }
</style>
