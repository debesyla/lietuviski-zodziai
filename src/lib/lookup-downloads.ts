import { saveCsv, saveJson, type CsvCell } from './download';
import { sourceLines, type LookupIndex } from './source-lookup';

/** The handlers of `ResultDownloads` for records of a lookup, with the source, rights and notices in both files. */
export function lookupDownloads(index: LookupIndex, { page, term, scope, fields, rows, records }: {
  /** The page id, which starts the file name. */
  page: string;
  term: string;
  /** What the records are when they are not all of the exact matches. */
  scope?: string;
  fields: string[];
  rows: CsvCell[][];
  records: object[];
}) {
  const filename = `${page}-${encodeURIComponent(term.replace(/\s+/g, '-'))}${scope ? '-pradzia' : ''}`;
  return {
    oncsv: () => saveCsv(sourceLines(index, term, scope), fields, rows, `${filename}.csv`, 'šaltinyje nenurodyta'),
    onjson: () => saveJson({
      schemaVersion: 1,
      productId: index.productId,
      query: term,
      ...(scope && { scope }),
      recordCount: records.length,
      records,
      provenance: index.provenance
    }, `${filename}.json`)
  };
}
