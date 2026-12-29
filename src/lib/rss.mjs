// @ts-check
import { z } from 'astro/zod';
import { formatIsoDate } from './data-rules.mjs';

const fields = {
  id: z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/),
  date: z.string().transform(formatIsoDate).pipe(z.string().min(1, 'Use DD/MM/YYYY')),
};
const approvals = z.array(z.union([
  z.strictObject({ ...fields, external: z.string() }),
  z.strictObject({ ...fields, hosted: z.string() }),
  z.strictObject({ ...fields, elsewhere: z.string() }),
]));

/**
 * Only the editor's explicit approvals can produce items. An older magazine
 * link stays external while a new reading page is still being worked on.
 * @param {unknown} input
 * @param {import('./data').SiteData} data
 * @param {Set<string>} fullTexts
 */
export function feedItems(input, data, fullTexts) {
  const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Rome' }).format(new Date());
  const ids = new Set();
  const targets = new Set();
  const items = [];
  const elsewhere = [data.interview, ...(data.elsewhereFeatures ?? [])];
  for (const row of approvals.parse(input)) {
    const { id, date } = row;
    if (ids.has(id)) throw new Error('Duplicate RSS id: ' + id);
    ids.add(id);
    if (date > today) throw new Error('Approve RSS entries on release day: ' + id);
    const isFeature = 'elsewhere' in row;
    const hosted = 'hosted' in row;
    const title = isFeature ? row.elsewhere : hosted ? row.hosted : row.external;
    const matches = (isFeature ? elsewhere : data.pieces).filter(entry => entry.title === title);
    if (matches.length !== 1) throw new Error('Expected one RSS source for ' + title);
    const entry = matches[0];
    const key = (isFeature ? 'elsewhere:' : hosted ? 'hosted:' : 'external:') + title;
    if (targets.has(key)) throw new Error('Duplicate RSS announcement: ' + key);
    targets.add(key);

    let link = entry.link;
    if ('tags' in entry) {
      if (entry.hidden || entry.tags.includes('Upcoming')) continue;
      if (hosted) {
        const slug = entry.account?.slug;
        if (!slug || !fullTexts.has(slug)) continue;
        link = 'accounts/' + slug + '/';
      } else if (!entry.tags.includes('Online') || entry.tags.includes('Defunct')) continue;
    }
    if (!link || !entry.date) continue;
    if (formatIsoDate(entry.date) > date) throw new Error('RSS announcement predates publication: ' + id);
    items.push({
      id, date, title, link, publicationDate: entry.date,
      venue: [entry.publication, 'issue' in entry && entry.issue].filter(Boolean).join(' '),
      cover: entry.cover, excerpt: entry.excerpt,
      italics: 'excerptItalics' in entry ? entry.excerptItalics : undefined,
    });
  }
  return items.sort((a, b) => b.date.localeCompare(a.date)).slice(0, 10);
}

/** @param {string} value */
export function escapeMarkup(value) {
  return value.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;').replaceAll("'", '&apos;');
}
