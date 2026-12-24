<script lang="ts">
  import LookupExplorer from '../../components/LookupExplorer.svelte';
  import PagedList from '../../components/PagedList.svelte';
  import PageMeta from '../../components/PageMeta.svelte';
  import SectionHeading from '../../components/SectionHeading.svelte';
  import TableScroll from '../../components/TableScroll.svelte';
  import { namePairCsvFields, namePairCsvRows, searchForeignNames, type NamePair } from '$lib/foreign-names';
  import { lookupDownloads } from '$lib/lookup-downloads';
  import { researchPage, toolUrl } from '$lib/research-tools';
  import { site } from '$lib/site';
  import { PREFIX_LIMIT, type LookupIndex } from '$lib/source-lookup';
  import { formatNumber, pluralLt } from '$lib/utils';

  type Found = Awaited<ReturnType<typeof searchForeignNames>>;

  const tool = researchPage('vardai');
  let searchedWord = $state('');

  const pairsPhrase = (value: number) => `${formatNumber(value)} ${pluralLt(value, ['pora', 'poros', 'porų'])}`;

  function readout({ exact, prefix, truncated }: Found, term: string) {
    if (exact.length > 0) return `${term}: ${pairsPhrase(exact.length)}.`;
    return `Tikslaus užrašo „${term}“ nėra. ${truncated ? 'Rodomos pirmosios' : 'Rasta:'} ${pairsPhrase(prefix.length)}.`;
  }

  function downloads(index: LookupIndex, pairs: NamePair[], term: string, scope?: string) {
    return lookupDownloads(index, {
      page: tool.id, term, scope, fields: namePairCsvFields, rows: namePairCsvRows(pairs),
      records: pairs.map((row) => ({
        sourceOrder: row.number, sourceLeftName: row.first, sourceParenthesizedName: row.parenthesized, sourceMatchCount: row.matchCount
      }))
    });
  }
</script>

<PageMeta
  title={`${tool.pageTitle} // dažniausi lietuviški žodžiai`}
  description="Užsienio vardų ir pavardžių užrašymo poros, automatiškai surinktos iš tekstų. Sąraše yra klaidų ir nestandartinių variantų."
  url={site.foreignNamesUrl}
  {tool}
  word={searchedWord}
/>

{#snippet pairs(shown: NamePair[], label: string)}
  <TableScroll {label}>
    <table class="pairs">
      <thead><tr><th scope="col">Prieš skliaustus</th><th scope="col">Skliaustuose</th><th scope="col" class="number">Atitiktys šaltinyje</th></tr></thead>
      <tbody>
        {#each shown as pair (pair.number)}
          <tr>
            <td><a href={toolUrl(tool, pair.first)}>{pair.first}</a></td>
            <td><a href={toolUrl(tool, pair.parenthesized)}>{pair.parenthesized}</a></td>
            <td class="number">{formatNumber(pair.matchCount)}</td>
          </tr>
        {/each}
      </tbody>
    </table>
  </TableScroll>
{/snippet}

<main>
  <header class="stack">
    <SectionHeading>{tool.question}</SectionHeading>
    <p>Vardų ir pavardžių poros, daugiausia iš naujienų portalų: vienas užrašas sąraše stovi prieš skliaustus, kitas – skliaustuose.</p>
  </header>

  <p class="notice"><strong>Čia yra klaidų.</strong> Poros surinktos automatiškai: pasitaiko rašybos klaidų, nestandartinių variantų ir porų, kurios nėra to paties vardo užrašai. Tai ne rašybos patarimas.</p>

  <LookupExplorer
    {tool}
    bind:word={searchedWord}
    label="Vardas, pavardė arba jų pradžia"
    placeholder="pvz., Shakespeare"
    hint="Ieškoma abiejose poros pusėse, bet kurio vardo žodžio pradžioje."
    examples={['Shakespeare', 'Šekspyras', 'Schwarzenegger', 'Angela Merkel']}
    search={searchForeignNames}
    {readout}
    loadFailed="Nepavyko įkelti vardų porų."
    missingTitle={(term) => `Užrašas „${term}“ nerastas.`}
    phrases
  >
    {#snippet missing()}Tai nereiškia, kad vardas parašytas neteisingai arba nevartojamas. Pabandykite vien pavardę, jos pradžią arba kitą linksnį.{/snippet}

    {#snippet result({ exact, prefix, truncated }, term, index)}
      {#if exact.length > 0}
        <PagedList
          id="pairs-title"
          title={`Poros su „${term}“`}
          items={exact}
          shownLabel="Rodomos"
          note={`Poros, kuriose bent vienas užrašas yra „${term}“ arba juo baigiasi. Eilės tvarka kaip šaltinyje, pirma – visiškai sutampantys užrašai.`}
          {...downloads(index, exact, term)}
        >
          {#snippet children(shown)}{@render pairs(shown, `Poros su „${term}“`)}{/snippet}
        </PagedList>
      {/if}
      {#if prefix.length > 0}
        {@const scope = `${truncated ? `pirmosios ${PREFIX_LIMIT} porų` : 'poros'}, kuriose nuo „${term}“ prasideda kuris nors vardo žodis`}
        <PagedList
          id="matches-title"
          title={exact.length > 0 ? 'Taip pat rasta' : 'Rastos poros'}
          items={prefix}
          shownLabel="Rodomos"
          note={truncated
            ? `Rodomos tik pirmosios ${PREFIX_LIMIT} porų, kuriose nuo „${term}“ prasideda kuris nors vardo žodis. Kad rastumėte kitas, patikslinkite užklausą.`
            : `Poros, kuriose nuo „${term}“ prasideda kuris nors vardo žodis.`}
          {...downloads(index, prefix, term, scope)}
        >
          {#snippet children(shown)}{@render pairs(shown, 'Kitos poros')}{/snippet}
        </PagedList>
      {/if}
    {/snippet}

    {#snippet reading(index)}
      <dl class="facts">
        <div><dt>Poros šaltinyje</dt><dd>{formatNumber(index.source.records)}</dd></div>
        <div><dt>Skirtingi užrašai</dt><dd>{formatNumber(index.summary.distinctStrings)}</dd></div>
        <div><dt>Atitiktys iš viso</dt><dd>{formatNumber(index.summary.numericTotals.sourceMatchCount)}</dd></div>
      </dl>
      <ul>
        <li>Šaltinyje kiekviena pora užrašyta taip: Barackas Obama (Barakas Obama). Kuris iš jų originalus, o kuris sulietuvintas, šaltinis nenurodo, ir tai skiriasi nuo poros iki poros.</li>
        <li><strong>Atitiktys šaltinyje</strong> – kiek kartų pora rasta tekstuose, iš kurių sudarytas sąrašas. Tai nėra vardo dažnumas lietuvių kalboje ir nerodo, kuris variantas geresnis.</li>
        <li>Kiekviena šaltinio eilutė rodoma atskirai: variantai ir linksniai nesujungti, poros neapverstos ir nepataisytos.</li>
        <li>Vardas gali būti bet kurio linksnio. Paspaudus užrašą atveriamos visos poros su juo.</li>
      </ul>
    {/snippet}
  </LookupExplorer>
</main>

<style>
  .pairs td { overflow-wrap: anywhere; }
  .pairs th { white-space: normal; }
  @media (max-width: 40rem) {
    .pairs { font-size: .875rem; }
    .pairs :is(th, td) { padding-inline: .35rem; }
    .pairs a { align-items: center; display: inline-flex; min-height: 44px; }
  }
</style>
