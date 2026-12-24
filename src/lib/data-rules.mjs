// @ts-check

/** Parse an actual calendar date in DD/MM/YYYY order. @param {string | null} value */
export function parseDate(value) {
  if (!value) return null;
  const match = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(value);
  if (!match) return null;
  const [, dayText, monthText, yearText] = match;
  const day = Number(dayText), month = Number(monthText), year = Number(yearText);
  const date = new Date(year, month - 1, day);
  return date.getFullYear() === year && date.getMonth() === month - 1 && date.getDate() === day
    ? date : null;
}

/** @param {string | null} value */
export function formatIsoDate(value) {
  const date = parseDate(value);
  if (!date) return '';
  return `${String(date.getFullYear()).padStart(4, '0')}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

/** Reading-page display, e.g. October 17th, 2026. Stored dates remain DD/MM/YYYY. @param {string | null} value */
export function formatReadingDate(value) {
  const date = parseDate(value);
  if (!date) return '';
  const day = date.getDate();
  const suffix = day >= 11 && day <= 13 ? 'th' : ({ 1: 'st', 2: 'nd', 3: 'rd' }[day % 10] ?? 'th');
  const month = date.toLocaleString('en-US', { month: 'long' });
  return `${month} ${day}${suffix}, ${date.getFullYear()}`;
}

/** @typedef {{date: string | null, tags: readonly string[]}} DatedPiece */

/** @template {DatedPiece} T @param {readonly T[]} pieces @returns {T[]} */
export function publishedNewestFirstFrom(pieces) {
  return pieces.filter((piece) => !piece.tags.includes('Upcoming'))
    .sort((a, b) => (parseDate(b.date)?.getTime() ?? 0) - (parseDate(a.date)?.getTime() ?? 0));
}

/**
 * Sort a copy of the original rows so ties always retain the published order.
 * ISO calendar dates sort directly, independent of the reader's time zone.
 * @template {{date: string, onsite: boolean}} T
 * @param {readonly T[]} rows
 * @param {string} order
 */
export function sortChronology(rows, order) {
  return rows.slice().sort((a, b) => {
    if (order === 'onsite' && a.onsite !== b.onsite) return a.onsite ? -1 : 1;
    if (a.date === b.date) return 0;
    const ascending = a.date < b.date ? -1 : 1;
    return order === 'oldest' ? ascending : -ascending;
  });
}

/** @template {DatedPiece} T @param {readonly T[]} pieces @returns {T | undefined} */
export function selectLatestPublished(pieces) {
  return publishedNewestFirstFrom(pieces).find((piece) => parseDate(piece.date));
}

/** @template {{tags: readonly string[]}} T @param {readonly T[]} pieces @param {() => number} [random] @returns {T | undefined} */
export function selectUpcoming(pieces, random = Math.random) {
  const upcoming = pieces.filter((piece) => piece.tags.includes('Upcoming'));
  return upcoming.length ? upcoming[Math.floor(random() * upcoming.length)] : undefined;
}

/** @param {string} name */
export function cycleLabel(name) {
  return `From ${/^the\s/i.test(name) ? '' : 'the '}${name} cycle`;
}
