<script lang="ts">
  import EntryList from '../../components/EntryList.svelte';
  import LookupExplorer from '../../components/LookupExplorer.svelte';
  import PagedList from '../../components/PagedList.svelte';
  import PageMeta from '../../components/PageMeta.svelte';
  import RateBars from '../../components/RateBars.svelte';
  import ResultDownloads from '../../components/ResultDownloads.svelte';
  import SectionHeading from '../../components/SectionHeading.svelte';
  import TableScroll from '../../components/TableScroll.svelte';
  import WordElsewhere from '../../components/WordElsewhere.svelte';
  import { homoformCsvFields, homoformCsvRows, morphologyInWords, searchHomoforms, type HomoformAnalysis, type HomoformOverview } from '$lib/homoforms';
  import { lookupDownloads } from '$lib/lookup-downloads';
  import { researchPage, toolUrl } from '$lib/research-tools';
  import { site } from '$lib/site';
  import { groupByKey, PREFIX_LIMIT, type LookupIndex } from '$lib/source-lookup';
  import { formatNumber, pluralLt } from '$lib/utils';
  import { isSingleWord } from '$lib/word-query';

  type Found = Awaited<ReturnType<typeof searchHomoforms>>;

  const tool = researchPage('homoformos');
  let searchedWord = $state('');

  const count = (value: number, forms: [string, string, string]) => `${formatNumber(value)} ${pluralLt(value, forms)}`;
  const analysesPhrase = (value: number) => count(value, ['gramatinė analizė', 'gramatinės analizės', 'gramatinių analizių']);
  const lemmas = (analyses: HomoformAnalysis[]) => [...new Set(analyses.map((analysis) => analysis.lemma))];

  function readout({ exact, prefix, truncated }: Found, term: string) {
    if (exact.length > 0) return `${exact[0].homoform}: ${analysesPhrase(exact.length)}, ${count(lemmas(exact).length, ['lema', 'lemos', 'lemų'])}.`;
    const found = count(groupByKey(prefix).length, ['homoforma', 'homoformos', 'homoformų']);
    return `Tikslios formos „${term}“ nėra. ${truncated ? 'Rodomos pirmosios' : 'Rasta:'} ${found}.`;
  }

  function downloads(index: LookupIndex, analyses: HomoformAnalysis[], term: string, scope?: string) {
    return lookupDownloads(index, {
      page: tool.id, term, scope, fields: homoformCsvFields, rows: homoformCsvRows(analyses),
      records: analyses.map((row) => ({
        sourceOrder: row.number, homoform: row.homoform, lemma: row.lemma, morphology: row.morphology,
        matasFrequency: row.matasFrequency, homoformComponentFrequency: row.componentFrequency, homoformType: row.type
      }))
    });
  }

  // "1.3. Vardažodžių ir veiksmažodžių homoformos" → "Vardažodžių ir veiksmažodžių".
  const shortType = (label: string) => label.replace(/^\S+\s+/, '').replace(/ homoformos$/, '');
</script>

<PageMeta
  title={`${tool.pageTitle} // dažniausi lietuviški žodžiai`}
  description="Vienodai rašomos lietuvių kalbos žodžių formos: visos jų lemos ir gramatinės analizės iš homoformų sąrašo."
  url={site.homoformsUrl}
  {tool}
  word={searchedWord}
/>

<main>
  <header class="stack">
    <SectionHeading>{tool.question}</SectionHeading>
    <p>Homoforma – vienodai užrašoma forma, kurią galima suprasti keliaip: kaip skirtingus žodžius arba kaip kelias to paties žodžio formas.</p>
  </header>

  <LookupExplorer
    {tool}
    bind:word={searchedWord}
    label="Žodžio forma arba jos pradžia"
    placeholder="pvz., mano"
    hint="Rašykite formą taip, kaip ji parašyta tekste, su lietuviškomis raidėmis."
    examples={['mano', 'kalba', 'kelių', 'gintis']}
    search={searchHomoforms}
    {readout}
    loadFailed="Nepavyko įkelti homoformų sąrašo."
    missingTitle={(term) => `Homoforma „${term}“ nerasta.`}
    phrases
  >
    {#snippet missing()}Sąraše yra tik tos formos, kurioms šaltinis nurodo kelias analizes. Tai nereiškia, kad tokio žodžio nėra arba kad jis nevartojamas.{/snippet}

    {#snippet result({ exact, prefix, truncated }, term, index)}
      {#if exact.length > 0}
        {@const forms = lemmas(exact)}
        <article class="stack homoform" aria-labelledby="homoform-title">
          <div class="section-head">
            <h2 id="homoform-title">{exact[0].homoform}</h2>
            <ResultDownloads {...downloads(index, exact, term)} />
          </div>
          <p>{analysesPhrase(exact.length)}. {forms.length === 1 ? 'Lema' : 'Lemos'}: {forms.join(', ')}.</p>
          <p class="note">Eilės tvarka kaip šaltinyje. Ji nerodo, kuri analizė teisinga ar svarbesnė.</p>
          <ul class="analyses">
            {#each exact as analysis (analysis.number)}
              <li>
                <h3>{analysis.lemma}</h3>
                {#if analysis.morphology}
                  <p>{morphologyInWords(analysis.morphology)}</p>
                  <p class="note">Šaltinyje: {analysis.morphology}</p>
                {:else}
                  <p class="note">Morfologijos šaltinis nenurodo.</p>
                {/if}
                <dl class="facts">
                  <div><dt>Formos dažnumas MATAS tekstyne</dt><dd>{formatNumber(analysis.matasFrequency)}</dd></div>
                  <div><dt>Homoformos komponento dažnumas</dt><dd>{formatNumber(analysis.componentFrequency)}</dd></div>
                  <div class="type"><dt>Tipas</dt><dd>{analysis.type.trim()}</dd></div>
                </dl>
              </li>
            {/each}
          </ul>
          {#if isSingleWord(exact[0].homoform)}<WordElsewhere word={exact[0].homoform} />{/if}
        </article>
      {/if}
      {#if prefix.length > 0}
        {@const groups = groupByKey(prefix)}
        {@const scope = `${truncated ? `pirmosios ${PREFIX_LIMIT} homoformų` : 'homoformos'}, kurių pradžia „${term}“`}
        <PagedList
          id="matches-title"
          title={exact.length > 0 ? 'Taip pat rasta' : 'Rastos homoformos'}
          items={groups}
          shownLabel="Rodomos"
          note={truncated
            ? `Rodomos tik pirmosios ${PREFIX_LIMIT} homoformų, kurių pradžia „${term}“. Kad rastumėte kitas, patikslinkite užklausą.`
            : `Homoformos, kurių pradžia „${term}“.`}
          {...downloads(index, prefix, term, scope)}
        >
          {#snippet children(shown)}
            <EntryList labelledby="matches-title" entries={shown.map(({ key, records }) => ({
              id: key, name: records[0].homoform, href: toolUrl(tool, records[0].homoform),
              preview: `${analysesPhrase(records.length)} // ${lemmas(records).join(', ')}`
            }))} />
          {/snippet}
        </PagedList>
      {/if}
    {/snippet}

    {#snippet start(index)}
      {@const { types, homoformsWithSeveralTypes } = index.overview as HomoformOverview}
      <section class="stack" aria-labelledby="types-title">
        <SectionHeading id="types-title">Kokių homoformų daugiausia</SectionHeading>
        <p>Sąraše yra {count(index.summary.distinctStrings, ['homoforma', 'homoformos', 'homoformų'])} ir {analysesPhrase(index.source.records)}. Juostos rodo, kiek homoformų priklauso šešiems didžiausiems šaltinio tipams.</p>
        <RateBars
          unit="Homoformų skaičius pagal tipą"
          rows={[...types].sort((a, b) => b.homoforms - a.homoforms).slice(0, 6).map((type) => ({ label: shortType(type.label), value: type.homoforms }))}
          format={(value) => formatNumber(value ?? 0)}
        />
        <details>
          <summary>Lentelė: visi {types.length} tipai</summary>
          <TableScroll label="Homoformų tipai">
            <table>
              <thead><tr><th scope="col">Tipas</th><th scope="col" class="number">Homoformos</th><th scope="col" class="number">Analizės</th></tr></thead>
              <tbody>
                {#each types as type (type.code)}
                  <tr><th scope="row">{type.label}</th><td class="number">{formatNumber(type.homoforms)}</td><td class="number">{formatNumber(type.analyses)}</td></tr>
                {/each}
              </tbody>
            </table>
          </TableScroll>
        </details>
        <p class="note">{count(homoformsWithSeveralTypes, ['homoforma turi', 'homoformos turi', 'homoformų turi'])} analizių iš dviejų tipų ir įskaičiuotos į abu.</p>
      </section>
    {/snippet}

    {#snippet reading()}
      <ul>
        <li><strong>Formos dažnumas MATAS tekstyne</strong> – kiek kartų ši užrašyta forma pavartota MATAS tekstyne. Jis vienodas visoms tos pačios formos analizėms.</li>
        <li><strong>Homoformos komponento dažnumas</strong> – kiek pavartojimų šaltinis priskiria būtent šiai analizei. 0 yra šaltinyje įrašytas nulis: analizė galima, bet jai priskirtų pavartojimų nėra.</li>
        <li>Tai du atskiri šaltinio skaičiai. Jų negalima sudėti, ir jie nerodo žodžio populiarumo visoje lietuvių kalboje.</li>
        <li>Morfologija paaiškinta žodžiais tik ten, kur santrumpos reikšmė aiški. Kitos santrumpos paliktos tokios, kokios yra šaltinyje.</li>
        <li>Tipą nustato jo numeris šaltinyje, pavyzdžiui, 1.3. Tas pats tipas ten kartais užrašytas su papildomais tarpais arba pakartotu pavadinimu.</li>
        <li>Didžiosios raidės ieškant nesvarbios, o „a“ ir „ą“ yra skirtingos raidės.</li>
      </ul>
    {/snippet}
  </LookupExplorer>
</main>

<style>
  .homoform { overflow-wrap: anywhere; }
  .analyses { display: grid; gap: 0; grid-template-columns: minmax(0, 1fr); list-style: none; padding: 0; }
  .analyses li { border-top: 1px solid hsl(var(--theme) / .35); display: grid; gap: .5rem; grid-template-columns: minmax(0, 1fr); padding: 1rem 0; }
  .analyses li + li { margin-top: 0; }
  .analyses li > * { margin: 0; }
  .analyses h3 { font-size: 1.125rem; }
  .facts { gap: .5rem 2rem; }
  .facts .type { grid-column: 1 / -1; }
</style>
