# Design system

The site follows the shared DAGO design used across dago.lt projects. It does
not have its own visual style.

## Sources of truth

- `https://dago.lt/assets/styles/reset.css` and `https://dago.lt/assets/styles/dago.css`
  (loaded in `src/routes/+layout.svelte`) own colours, type, headings, links,
  buttons (`.primary-button`, `.text-button`), tables, `details`, focus rings,
  `.sr-only` and print. Their source lives in the `dago-homepage` repository.
- `src/app.css` adds only layout and data-display rules on top. It must not
  restyle shared components or define a second set of colour or spacing
  tokens. Colours are always `hsl(var(--theme) / alpha)` or `hsl(var(--black))`.
- The closest sibling pages are the dago.lt tools (`dago-irankiai`), for
  example `tools/asmens-kodai/static-site/project.css`.

## Page anatomy

Every page uses the same column, `min(100%, 75ch)`, and the same parts:

1. Header: the lowercase title `dažniausi lietuviški žodžiai`, the dimmed `// dago` link
   and the `Žodžiai // Duomenys // Apie` navigation. The title is plain text, as
   on the dago.lt tools; `Žodžiai` in the menu is the way home. The current menu
   section is filled amber, like the selected tab on asmens kodai, with a tight
   line height so the fill stays low; research pages count as `Žodžiai`
   (`aria-current="true"`). Inside that section a smaller, dimmer second row
   lists the five research pages by their short names (`Žanrai // Laikotarpiai
   // Karo metas // Sintaksė // Žodynas`); the current one is bold without an
   underline. Specialist collections (`krepsinio-zargonas`, `homoformos`,
   `morfemika` and `vardai`) also count
   as `Žodžiai` and show the row, but are not in it: they have a homepage card
   and the catalogue title link (`specialistCollections` in
   `$lib/research-tools`), and no "kitur" link. The word page `zodis` counts as
   `Žodžiai` too, but is not in the row, which is full: the words on the
   homepage and the "kitur" line lead to it. The same short names are used in the "kitur" links, which are
   grouped by what each page searches (`kaip žodžio forma`, `kaip lema`). There
   the homepage list is `sąrašas`, a lemma destination. `kiti-sarasai` is a
   specialist collection page about several products: each keeps its own name in
   the catalogue and links to its list.
2. Page heading: `SectionHeading`, the `// Heading` label, followed by
   one plain sentence that says what the page answers.
3. Main tool: the homepage explorer, or `WordLookup` on research pages.
4. Results: the word as an `h2`, bars first, exact numbers in a `Lentelė`
   disclosure.
5. Disclosures: `Kaip skaityti` (units, caveats) and `Šaltinis ir licencija`
   (citation, licence, source link).
6. Footer: the inline contact line and the AI badge.

Vertical spacing has three steps, the same on the homepage and inner pages:

- 1rem, `.stack`: a heading and its content, and the parts of one block, such
  as the result word, its headline figure and the "kitur" links.
- 2rem, the `main` grid: the page heading and intro, the main tool and the
  first result.
- 3rem, `.sections`: between `//` sections, and before the closing
  `Kaip skaityti` and `Šaltinis ir licencija` disclosures, as in the homepage
  explorer and dashboard.

Grid gaps own the spacing, so direct children have no margins.

## Shared components

| Component | Use |
| --- | --- |
| `PageMeta` | Title, description, canonical URL and social tags for every route. A research page passes `tool` and the open `word`; see [Shared links](#shared-links). |
| `SectionHeading` | The `//` section label (`h2` or `h3`). The text is full colour for contrast; only the decorative `//` is dimmed (35%). |
| `WordLookup` | Label, text input, primary button, hint and clickable example words. |
| `RateBars` | Every horizontal bar chart: labelled rows, value on the right, `Neaptikta` for missing data. A row with `href` has its label as a link. |
| `WordCard` | One source's card on the word page, with its own loading, absence and error states. |
| `SyntaxSentence` | One ALKSNIS example sentence with its relations. |
| `WordElsewhere` | The "kitur" line: the same word on the other word pages. `visi šaltiniai` opens the word page. Pass `current` to leave out the page it is on. |
| `WordNotFound` | The no-result state of a word search, with the "kitur" links; asks for one word when several were entered, unless the page passes `phrases`. |
| `LoadError` | Every failed load. Pass a Lithuanian `title`, the technical `detail` and an `onretry` that reruns the load. Loaders in `src/lib` must drop a failed promise from their cache, or the retry repeats the old failure. |
| `LookupExplorer` | The search of a specialist collection too large to load whole (`homoformos`, `morfemika`, `vardai`): address, loading, errors with a retry, one announcement and the closing disclosures. The page passes its search and snippets for the result. |
| `PagedList` | A titled block of results with downloads, 20 at a time; keeps the keyboard focus when the used paging button becomes disabled. |
| `EntryList` | Entries as links with a two-line preview, inside `PagedList`. |
| `ResultDownloads` | `Atsisiųsti CSV // JSON` next to a research result's word, followed by `Dalintis` when given `share`. |
| `ShareButton` | `Dalintis` on its own, where a result has no downloads beside it. |
| `TableScroll` | Wraps wide tables; becomes a focusable, labelled region only when it overflows. |
| `DataLoader`, `FrequencyDashboard`, `DataTable` | The homepage explorer. |

### The word in the URL

Every word page keeps its lookup in `?q=`, so a copied link, a reload and
back/forward open the same word. `$lib/word-query` is the only code that reads
or writes it:

```ts
const address = useWordQuery((word) => { query = word; void lookup(word); });
```

- `useWordQuery(onrestore)` is called while the component initialises.
  `onrestore` runs on back, forward and links to the same page, with `''` when
  there is no `?q=`. It does not run on load: read `readWordQuery()` once the
  data is ready. A page without `?q=` must not request lookup data.
- `address.push(word)` is for an explicit lookup and adds a history entry.
  Research pages use it; submitting an empty query clears the result.
- `address.replace(word, params)` keeps the same history entry. The homepage
  uses it as typing settles, and to write `?source=` when the source changes.
  A source change keeps the query and resets the part-of-speech filter.
- An empty word removes `?q=`. Other parameters are kept.
- `isSingleWord` guards the lookup of a page that searches one word form.
- A specialist collection searches whole entries, which can be several words.
  `?q=` with an entry's name, or one of its variants, opens every entry it
  names; any other text lists the entries that contain it. Without `?q=` the
  page lists the collection alphabetically, 20 entries at a time, and each
  entry is a link to its own `?q=`.

- A collection with too many entries to load (`homoformos`, `morfemika`,
  `vardai`) lists nothing without `?q=` and loads only its index then. A
  search shows every exact match, and next to it at most 100 entries that start
  with the query, with a `Rodomos tik pirmosios 100 …` note when there are more.
  The lookup files are described in [data-products.md](data-products.md).

Each result announces one short sentence, its readout, through a persistent
`.sr-only` status; the result itself is not a live region. On the homepage the
visible place line is that status. A page turn in a collection list announces
only the new range, and the keyboard focus moves to the other paging button when
the used one becomes disabled.

### Homepage views and random word

- `Daiktavardžiai // Veiksmažodžiai // Būdvardžiai` under the top-words heading
  set the `Kalbos dalis` filter to one code of the source's own tagset; the
  active one is bold without an underline (`aria-pressed`), and pressing it
  again shows all words. `$lib/word-views` lists the codes per source; a source
  without parts of speech has no buttons.
- `Atsitiktinis žodis` searches for one entry of the loaded source, like typing
  it would. It draws evenly from the words used at least 5 times, and the hint
  names that limit. Entries that differ only by case or part of speech count
  once, as the most frequent one, because one search opens them all. It
  clears a part-of-speech filter that would hide the word. `$lib/random-word`
  owns the rule.
- `Kuris dažnesnis?` (`GuessGame`) is a `//` section under the research cards. It
  starts only when its button is pressed: 10 pairs from the selected source, then
  `Atspėjote 7 iš 10 šiame šaltinyje`. Each answer shows both counts and names the
  source; no score combines sources. The final result can be shared; its
  link opens the same source. `$lib/guess-game` owns the rule for a fair
  pair: places 50–5000, plain words with a single entry, the same part of speech
  and a 1.5 to 4 times difference. A search or filter leaves the game alone, a
  source change resets it, and nothing is written to the URL. Each step moves the
  keyboard focus on, to the next button or the next question.

### Word page

`/zodis?q=` shows one word in every source, one card each, in the fixed order of
`$lib/word-cards`. Words in the homepage table and the top-words bars link to it.

- A card names its source, what it searches (`lema` or `žodžio forma`) and what
  its numbers count, opens with the readout of the research page
  (`$lib/source-readouts`), and links to the page with the whole source.
- Cards load on their own. A missing word is said in its own card, in words, and
  never hides the others. A retry moves the keyboard focus to the card's title.
- The one status line is announced when the last card is done. It counts the
  sources that have the word and never combines their numbers.
- The entered word is never turned into its lemma or another form. Sources of
  forms do not tell letter cases apart (one stores only capitals, the others only
  lowercase), so a capitalised word is searched in lowercase and the card says so.
- Most BLKT forms have both slices withheld; the card then opens with the
  whole-corpus rate.
- The lists have a few entries of several words; cards of forms then say that
  they search one word.
- Lists and the DML6 card read small files in `static/word-lookup`, made by
  `npm run words:build`. The DML6 card covers JCL forms used at least 100 times;
  a form outside it is not said to be missing from the dictionary.

### Facts on the homepage cards

A research card can show one checked `fact` (`$lib/research-tools`) in place of
the bare example word. It is an editorial example, so it starts with
`Pavyzdys:`, never "didžiausias pokytis". It names its one source, keeps that
source's caveat and links to the result. The number is part of the copy, so the
homepage loads nothing for it; `tests/unit/example-facts.test.ts` recomputes it
from `static/data-products` with the same functions as the page it links to.

The dictionary page has no lookup. Its headline compares the most and least
frequent bands of the chart below it, follows the `skirtingas formas / visus
pavartojimus` switch, and is announced the same way on load and on each switch.

`kiti-sarasai` shows the top 50 of one source at a time, 20 of them as bars.
`?source=` keeps the choice, as on the homepage. Each list names its own unit,
and its headline and shares are parts of that source's complete total, so the
lists are never put side by side. The Delfi.lt list is shown unfiltered, with
its numbers and abbreviations, and says so. `$lib/top-words` owns the copy;
`scripts/top-words.mjs` makes the files.

The syntax page's headline gives a lemma's whole-treebank counts from the lemma
index (`syntaxReadout`), never numbers taken from the examples below it. The
words that depend on a lemma are stated apart from its occurrences, because one
occurrence can have several or none. Under it each sentence appears once,
grouped by its source ID, with its relations listed below. A sentence longer
than 40 words is clipped around the highlighted words (`$lib/syntax-sentences`)
with a `rodyti visą` toggle; clipping never hides a highlighted word.
The source keeps some lemmas apart by letter case (`šis` and `Šis`); a search
opens the one spelled as typed, and falls back to another case.

The homoform page shows the MATAS frequency and the component frequency as two
labelled facts of every analysis; they are never summed, and the order is the
source's. A morphology is given in words only for abbreviations with a certain
meaning, always with the literal value under it. The morpheme page draws the
parts between the hyphens as boxes above the literal analysis; joining them with
hyphens gives it back, and an analysis with an empty part is shown only
literally. Its rights notices stay visible outside the disclosures. The name page
calls the two strings `Prieš skliaustus` and `Skliaustuose`, never original or
Lithuanian, and never merges, turns round or ranks pairs.

### Shared links

- The browser title starts with the open word (`ponas – žodis nuo 1922 metų //
  dažniausi lietuviški žodžiai`) and loses it when the query is cleared. Pages
  pass `word` to `PageMeta` and never write `document.title` themselves. On the
  syntax page the word is the open lemma; on the homepage and in the specialist
  collections it is the settled search.
- `og:title` is the page's question, which also leads the description. These
  tags are prerendered, so they never contain the word.
- `Dalintis` shares one sentence that is on screen, normally the readout, and
  the address that opens it. The dictionary page's switch is not in its address,
  so that link always opens `skirtingas formas`. The sentence names its source
  (`shareText`); without a readout only the word and the page's question are
  shared, never a value. It opens the system share sheet, or else copies the
  text, or else shows it selected in a text field. Closing the share sheet is
  not an error.
- Every research page has a 1200×630 image, `static/social-<page>-v<n>.png`:
  its question and the headline, bars and caveat for its homepage example.
  `$lib/server/social-cards` computes them with the page's own loaders and
  readouts. `npm run social:build` writes the images, their SVG sources and the
  alt texts (`src/lib/social-images.json`); a unit test fails when they no
  longer match the data or the copy. After an image has been published, raise
  `VERSION` before changing it and keep the old file, because social networks
  store images by address. The other pages use `social-preview-v3.png`.

Shared CSS classes: `.stack`, `.sections`, `.section-head` (heading plus an action on one
line), `.note` (secondary text), `.notice` and `.notice.error` (left-ruled
messages, as in the dago.lt tools), `.facts` (label and value grid),
`.number` (right-aligned figures), `.details-body` (padding inside `details`).

## States

| State | Treatment |
| --- | --- |
| Loading | A `.note` with `role="status"`; no zero values or empty tables. |
| Empty result | `WordNotFound`: a `.notice` that names the word, says what its absence means in this source and that it is not zero, then the "kitur" links. No totals are shown. Several words get a request for one instead, except in a specialist collection. |
| Error | `LoadError`: what failed, a recovery hint and `Bandyti dar kartą`, which repeats only the failed load. The technical message stays in the `Techninė informacija` disclosure. Input the page cannot look up is not a load error: it gets a plain `.notice.error` with `role="alert"` that says what to enter. |
| Unknown address | Interneto bobutė, the shared 404 page of every dago site, not a page of this app: `src/lib/server/bobute-404.html`, from `drafts/404/bobute.html` in dago-weblog. Only the site name, menu, serving line, three links and footer are ours. It is prerendered as `404.html` with absolute links, because the server shows it at any depth, and works without JavaScript. |
| Search pending | The homepage shows `Ieškoma…` in place of the totals line. |
| Search or filter active | The homepage totals line (`Įrašai // Pavartojimai`) appears; without one, the headline note gives the whole source. An exact match adds its place by frequency, as a range when tied. |

On screens up to 40rem, buttons, selects and inputs are at least 44px tall,
and text buttons at least 44px wide. Pages must never scroll horizontally; only
tables scroll inside `TableScroll`.

## Honest data display

- A chart describes the selected source and filters, never Lithuanian as a
  whole.
- Units stay explicit: pavartojimai, žodžių formos, lemos, dokumentai.
- Logarithmic axes are labelled and explained in one sentence above the chart.
- Missing measurements stay `Neaptikta`; they are never drawn as zero.
- Every chart has a table equivalent and every result set can be downloaded,
  as CSV first and JSON with full provenance. An empty CSV cell means not
  observed, never zero. In a specialist collection it means the source leaves
  the field empty; the page then leaves the field out.
- The homepage table keeps each word's rank in the whole dataset, so a search
  does not renumber results. Charts rank within the active filters.
- Raw counts from different sources are never compared, summed or ranked
  together, and no score combines sources. A comparison uses rates the source
  itself supports, and names each source.
- A lemma is never turned into a word form, or the reverse, without saying so.
- Words used once are `ilgosios uodegos pavyzdžiai`, never `rečiausi žodžiai`.
- A statement about a whole source is computed from the complete data, never
  from the rows on screen.
