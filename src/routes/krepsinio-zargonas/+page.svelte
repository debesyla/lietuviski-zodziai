<script lang="ts">
  import LoadError from '../../components/LoadError.svelte';
  import PageMeta from '../../components/PageMeta.svelte';
  import SectionHeading from '../../components/SectionHeading.svelte';
  import SlangEntryView from '../../components/SlangEntry.svelte';
  import SlangList from '../../components/SlangList.svelte';
  import WordLookup from '../../components/WordLookup.svelte';
  import WordNotFound from '../../components/WordNotFound.svelte';
  import { loadBasketballSlang, searchSlang, slangCsvFields, slangCsvRows, type SlangCollection, type SlangEntry } from '$lib/basketball-slang';
  import { saveCsv, saveJson } from '$lib/download';
  import { researchPage, toolUrl } from '$lib/research-tools';
  import { site } from '$lib/site';
  import { formatNumber, pluralLt } from '$lib/utils';
  import { normalizeWordQuery, readWordQuery, useWordQuery } from '$lib/word-query';

  const tool = researchPage('krepsinio-zargonas');
  const modificationNotice = 'Pašalintos techninės eilučių žymos ir pažodžiui pakartoti tekstai.';

  let collection = $state<SlangCollection | null>(null);
  let loadError = $state<string | null>(null);
  let loadAttempt = $state(0);
  let query = $state('');
  let searchedTerm = $state('');
  // Kept while an entry is open, so Back returns to the same page of the list.
  let browsePage = $state(1);

  let result = $derived(collection ? searchSlang(collection.entries, searchedTerm) : { exact: [], other: [] });
  let notFound = $derived(searchedTerm !== '' && result.exact.length === 0 && result.other.length === 0);
  let readout = $derived.by(() => {
    if (!collection || notFound) return '';
    if (!searchedTerm) return `Visi įrašai: ${formatNumber(collection.entries.length)}.`;
    if (result.exact.length > 0) return result.exact.map((entry) => `${entry.entry}: ${entry.senses.flatMap((sense) => sense.definitions).join('; ')}`).join('. ');
    return `Rasta: ${entriesPhrase(result.other.length)}.`;
  });

  function entriesPhrase(count: number) {
    return `${formatNumber(count)} ${pluralLt(count, ['įrašas', 'įrašai', 'įrašų'])}`;
  }

  function sameName(a: SlangEntry, b: SlangEntry) {
    return a.entry.toLocaleLowerCase('lt') === b.entry.toLocaleLowerCase('lt');
  }

  // The whole collection is already loaded, so a lookup is only a new search term.
  function open(value: string) {
    query = value;
    searchedTerm = normalizeWordQuery(value);
  }

  const address = useWordQuery(open);

  function search(value: string) {
    address.push(value);
    open(value);
  }

  function filename(name: string, extension: string) {
    const suffix = name ? `-${encodeURIComponent(name.replace(/\s+/g, '-'))}` : '';
    return `krepsinio-zargonas${suffix}.${extension}`;
  }

  /** `name` is the entry or search term; without one the file holds the whole collection. */
  function downloads(entries: SlangEntry[], name = '') {
    return {
      oncsv: () => {
        if (!collection) return;
        const { citation, licence, sourceUrl } = collection.provenance;
        saveCsv(
          [`Šaltinis: ${citation}`, `Licencija: ${licence}`, `Pirminis įrašas: ${sourceUrl}`, `Pakeitimai: ${modificationNotice}`, `Užklausa: ${name || 'visi įrašai'}`],
          slangCsvFields,
          slangCsvRows(entries),
          filename(name, 'csv'),
          'šaltinyje nenurodyta'
        );
      },
      onjson: () => {
        if (!collection) return;
        saveJson({
          schemaVersion: 1,
          productId: collection.productId,
          query: name || null,
          entryCount: entries.length,
          entries: entries.map(({ id, ...entry }) => entry),
          provenance: { ...collection.provenance, modificationNotice }
        }, filename(name, 'json'));
      }
    };
  }

  $effect(() => {
    let cancelled = false;
    loadAttempt;
    loadError = null;
    loadBasketballSlang().then((loaded) => {
      if (cancelled) return;
      collection = loaded;
      open(readWordQuery());
    }).catch((cause) => {
      if (cancelled) return;
      loadError = cause instanceof Error ? cause.message : String(cause);
    });
    return () => {
      cancelled = true;
    };
  });
</script>

<PageMeta
  title={`${tool.pageTitle} // dažniausi lietuviški žodžiai`}
  description="Lietuviško krepšinio žargono žodžiai ir posakiai: reikšmės, vartojimo pavyzdžiai, variantai ir šaltiniai."
  url={site.basketballSlangUrl}
  {tool}
  word={searchedTerm}
/>

<main>
  <header class="stack">
    <SectionHeading>{tool.question}</SectionHeading>
    <p>Lietuviško krepšinio žargono žodžiai ir posakiai: ką jie reiškia, kaip vartojami ir kur užrašyti.</p>
  </header>

  <!-- One short sentence for screen readers instead of announcing the whole result.
       It is there from the start, so an entry opened by a shared link is announced too. -->
  <p class="sr-only" role="status" aria-live="polite">{readout}</p>

  {#if loadError}
    <LoadError title="Nepavyko įkelti krepšinio žargono." detail={loadError} onretry={() => loadAttempt += 1} />
  {:else if !collection}
    <p class="note" role="status" aria-live="polite">Kraunami krepšinio žargono įrašai…</p>
  {:else}
    <WordLookup
      id="slang-query"
      label="Žodis ar posakis"
      placeholder="pvz., trajakas"
      hint="Ieškoma įrašuose, jų variantuose ir apibrėžimuose."
      examples={['trajakas', 'plytų vakarėlis', 'čardža', 'midreidžas']}
      bind:value={query}
      onsearch={search}
    />
    <div class="sections">
      {#if notFound}
        <WordNotFound word={searchedTerm} title={`Įrašų su „${searchedTerm}“ nerasta.`} current={tool.id} phrases>Ieškoma tik šiame krepšinio žargono rinkinyje. Tai nereiškia, kad taip niekas nesako.</WordNotFound>
      {/if}
      {#each result.exact as entry, index (entry.id)}
        <SlangEntryView {entry} elsewhere={!result.exact.slice(index + 1).some((other) => sameName(other, entry))} {...downloads([entry], entry.entry)} />
      {/each}
      {#if result.other.length > 0}
        {#key searchedTerm}
          <SlangList
            id="matches-title"
            title={result.exact.length > 0 ? 'Taip pat rasta' : 'Rasti įrašai'}
            entries={result.other}
            note={`Įrašai, kurių pavadinime, variantuose ar apibrėžimuose yra „${searchedTerm}“.`}
            href={(entry) => toolUrl(tool, entry.entry)}
            {...downloads(result.other, searchedTerm)}
          />
        {/key}
      {/if}
      {#if searchedTerm}
        <p><a href={toolUrl(tool)}>Visi krepšinio žargono įrašai</a></p>
      {:else}
        <SlangList
          id="all-entries-title"
          title="Visi įrašai"
          entries={collection.entries}
          note="Abėcėlės tvarka."
          href={(entry) => toolUrl(tool, entry.entry)}
          bind:page={browsePage}
          {...downloads(collection.entries)}
        />
      {/if}

      <div>
        <details>
          <summary>Kaip skaityti</summary>
          <div class="details-body">
            <dl class="facts">
              <div><dt>Įrašai šaltinio faile</dt><dd>{formatNumber(collection.entries.length)}</dd></div>
              <div><dt>Įrašai pagal šaltinio aprašą</dt><dd>{formatNumber(collection.recordPageEntryCount)}</dd></div>
            </dl>
            <ul>
              <li>Pagal šaltinio aprašą rinkinyje yra {entriesPhrase(collection.recordPageEntryCount)}, bet paskelbtame faile jų yra {formatNumber(collection.entries.length)}. Čia rodomi visi failo įrašai.</li>
              <li>Tai nėra dažnumo ar populiarumo sąrašas. Paieškos pavyzdžiai yra tik pavyzdžiai, o ne reitingas.</li>
              <li>Apibrėžimai, pavyzdžiai ir vartotojų grupės pateikti taip, kaip šaltinyje. Pašalintos tik techninės eilučių žymos ir pažodžiui pakartoti tekstai.</li>
              <li>Jei šaltinyje laukas tuščias, jis nerodomas. Inicialai žymi įrašą parengusius žmones; vardų prie įrašų šaltinis nepateikia.</li>
            </ul>
          </div>
        </details>
        <details>
          <summary>Šaltinis ir licencija</summary>
          <div class="details-body">
            <p>{collection.provenance.citation}</p>
            <p>Licencija: {collection.provenance.licence}</p>
            <p><a href={collection.provenance.sourceUrl} target="_blank" rel="noreferrer">Pirminis CLARIN-LT įrašas</a></p>
            <p><a href={collection.manifestUrl}>Visas rinkinys JSON formatu</a></p>
          </div>
        </details>
      </div>
    </div>
  {/if}
</main>
