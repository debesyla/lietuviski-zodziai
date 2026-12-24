// The search keys of the files under static/lookups. The build script and the
// browser share this module, so a word is looked up exactly as it was filed.

/**
 * Ignores letter case, repeated spaces and the Unicode composition of a letter,
 * and nothing else: diacritics are part of the word. `toLowerCase` rather than the
 * Lithuanian locale, which would add a dot to the "i" of a foreign name such as "Íñigo".
 * @param {string} value
 */
export function lookupKey(value) {
  return value.normalize('NFC').trim().replace(/\s+/g, ' ').toLowerCase().normalize('NFC');
}

/**
 * A name string is filed from the start of each of its words: "Barack Obama"
 * under "barack obama" and "obama". So a surname alone finds it too.
 * @param {string} value
 */
export function nameKeys(value) {
  const key = lookupKey(value);
  const starts = [...key.matchAll(/(?:^|[\s-])(?=[^\s-])/g)].map((match) => match.index + match[0].length);
  return starts.length > 0 ? starts.map((start) => key.slice(start)) : [key];
}

/**
 * Every distinct key of a record, given the values of its searchable fields.
 * @param {'form' | 'name'} keyRule
 * @param {string[]} values
 */
export function recordKeys(keyRule, values) {
  return [...new Set(values.flatMap((value) => keyRule === 'name' ? nameKeys(value) : [lookupKey(value)]))];
}

/**
 * The number of the bucket that holds a key, or would hold it. Buckets are
 * contiguous key ranges, listed by the first key of each.
 * @param {string[]} firstKeys
 * @param {string} key
 */
export function bucketFor(firstKeys, key) {
  let low = 0;
  let high = firstKeys.length;
  while (low < high) {
    const middle = (low + high) >> 1;
    if (firstKeys[middle] <= key) low = middle + 1;
    else high = middle;
  }
  return Math.max(0, low - 1);
}

/** @param {number} bucket */
export function bucketFile(bucket) {
  return `buckets/${String(bucket + 1).padStart(3, '0')}.json`;
}
