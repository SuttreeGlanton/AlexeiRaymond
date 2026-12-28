// @ts-check
import { z } from 'astro/zod';
import { formatIsoDate, parseDate } from './data-rules.mjs';

const text = z.string().refine((value) => Boolean(value.trim()), 'Must not be empty.');
const slug = text.regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, 'Must be a lowercase slug.');
const date = z.string().refine((value) => Boolean(parseDate(value)), 'Must be a real calendar date in DD/MM/YYYY format.');
const httpUrl = text.refine((value) =>
  /^https?:\/\/[^/?#]/i.test(value) && !/[\s\\]/u.test(value) && URL.canParse(value),
  'Must be a complete http(s) URL without spaces.');
const socialUrl = z.union([httpUrl, z.string().regex(/^mailto:\S+$/i), z.literal('')]);

export const tagSchema = z.enum(/** @type {const} */ (['Online', 'In print', 'Upcoming', 'Defunct']));
export const genreSchema = z.enum(/** @type {const} */ (['Short fiction', 'Flash fiction', 'Poem', 'Non-fiction', 'Other']));

// Each publication field must be declared so a typo cannot silently drop a recording or expose a hidden piece.
const publicationDay = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Rome' });
export const pieceAccountSchema = z.strictObject({
  slug, label: z.string().optional(), title: z.string().optional(),
  audio: z.string().regex(/^audio\/readings\/[a-z0-9]+(?:-[a-z0-9]+)*\.(?:mp3|m4a|ogg|wav)$/, 'Use audio/readings/<slug>.mp3 (or .m4a, .ogg, .wav).').optional(),
  excerptAudio: z.string().regex(/^audio\/excerpts\/[a-z0-9]+(?:-[a-z0-9]+)*\.(?:mp3|m4a|ogg|wav)$/, 'Use audio/excerpts/<slug>.mp3 (or .m4a, .ogg, .wav).').optional(),
});
export const socialObjectSchema = z.strictObject({
  label: z.string().optional(), name: z.string().optional(),
  url: socialUrl.optional(), href: socialUrl.optional(),
});
export const socialSchema = z.union([socialUrl, socialObjectSchema]);
export const siteMetaSchema = z.strictObject({
  author: text, bio: text, email: z.string(), emailEncoded: z.string().optional(),
  socials: z.array(socialSchema), headerCover: z.string().optional(), socialCard: z.string().optional(),
  featured: z.array(text).optional(),
  inspirations: z.array(text).optional(),
  bioLocations: z.array(text).optional(),
  bioLoves: z.array(text).optional(),
  playlists: z.array(z.object({ title: text, url: httpUrl, cover: text })).optional(),
});
export const cycleSchema = z.strictObject({
  id: slug, name: text, blurb: text, description: text.optional(), cover: text, banner: text,
  storyOrder: z.array(text).optional(), disabled: z.boolean().optional(),
});

/** @param {string} value */
export const normalizeAssetPath = (value) => value.replace(/\\/g, '/').replace(/^\/+/, '')
  .replace(/^public\//, '').replace(/^assets\//, '');

/** @param {z.RefinementCtx} context @param {(string | number)[]} path @param {string} message */
function issue(context, path, message) {
  context.addIssue({ code: 'custom', path, message });
}

export const pieceSchema = z.strictObject({
  hidden: z.boolean().optional(),
  editorialContext: z.string().optional(),
  title: text, cycle: text, cycles: z.array(text).optional(), publication: text,
  date: date.nullable(), tags: z.array(tagSchema).min(1), link: z.union([z.literal(''), httpUrl]),
  cover: text, coverVariants: z.array(text).min(2).optional(),
  issue: z.string().optional(), awardNote: text.optional(), note: z.string().optional(),
  excerpt: z.string().optional(),
  excerptItalics: z.array(z.union([text, z.object({ text, followedBy: text })])).optional(),
  excerptAudio: pieceAccountSchema.shape.excerptAudio,
  genre: genreSchema, account: pieceAccountSchema.optional(),
  titleLines: z.array(z.string()).optional(),
}).superRefine((piece, context) => {
  if ((piece.excerptAudio || piece.account?.excerptAudio) && !piece.excerpt?.trim()) {
    issue(context, ['excerpt'], 'A recorded excerpt requires cover quote text.');
  }
  if (piece.excerptAudio && piece.account?.excerptAudio) {
    issue(context, ['excerptAudio'], 'Configure the excerpt recording once, on the piece or its account.');
  }
  for (const phrase of piece.excerptItalics ?? []) {
    const match = typeof phrase === 'string' ? phrase : phrase.text + phrase.followedBy;
    if (!piece.excerpt?.includes(match)) issue(context, ['excerptItalics'], 'Italic text must occur in the excerpt.');
  }
  const upcoming = piece.tags.includes('Upcoming');
  const defunct = piece.tags.includes('Defunct');
  if (new Set(piece.tags).size !== piece.tags.length) issue(context, ['tags'], 'Must not contain duplicate tags.');
  if (upcoming && piece.date !== null) issue(context, ['date'], 'Upcoming work must have date: null.');
  if (!upcoming && !piece.hidden && formatIsoDate(piece.date) > publicationDay.format(new Date())) {
    issue(context, ['date'], 'A publication date cannot be in the future. Keep the piece Upcoming until release.');
  }
  if (!upcoming && piece.date === null) issue(context, ['date'], 'Published work requires a date.');
  if ((upcoming || defunct) && piece.link !== '') issue(context, ['link'], 'Upcoming or Defunct work must have an empty external link.');
  if (piece.tags.includes('Online') && !upcoming && !defunct && !piece.link) {
    issue(context, ['link'], 'Online published work requires an external link unless Defunct.');
  }
  if (piece.cycles) {
    if (!piece.cycles.includes(piece.cycle)) issue(context, ['cycles'], 'Must include the primary cycle.');
    if (new Set(piece.cycles).size !== piece.cycles.length) issue(context, ['cycles'], 'Must not contain duplicate cycles.');
  }
  if (piece.coverVariants) {
    const variants = piece.coverVariants.map(normalizeAssetPath);
    if (new Set(variants).size !== variants.length) issue(context, ['coverVariants'], 'Must not contain duplicate images.');
    if (!variants.includes(normalizeAssetPath(piece.cover))) issue(context, ['coverVariants'], 'Must include the primary cover.');
  }
});

export const interviewSchema = z.strictObject({
  title: text, publication: text, date, link: httpUrl, cover: z.string().optional(), excerpt: z.string().optional(),
});

export const siteDataSchema = z.strictObject({
  site: siteMetaSchema, cycles: z.array(cycleSchema), pieces: z.array(pieceSchema), interview: interviewSchema,
  elsewhereFeatures: z.array(interviewSchema.extend({
    cover: text, coverAlt: text, excerpt: text, excerptItalics: z.array(text).optional(),
  })).optional(),
}).superRefine((data, context) => {
  const names = new Set();
  const ids = new Set();
  data.cycles.forEach((cycle, index) => {
    if (ids.has(cycle.id)) issue(context, ['cycles', index, 'id'], 'Duplicate cycle id.');
    if (names.has(cycle.name)) issue(context, ['cycles', index, 'name'], 'Duplicate cycle name.');
    ids.add(cycle.id);
    names.add(cycle.name);
  });

  const titles = new Set();
  const accounts = new Set();
  data.pieces.forEach((piece, index) => {
    if (titles.has(piece.title)) issue(context, ['pieces', index, 'title'], 'Duplicate piece title.');
    titles.add(piece.title);
    if (piece.account) {
      if (accounts.has(piece.account.slug)) issue(context, ['pieces', index, 'account', 'slug'], 'Duplicate account slug.');
      accounts.add(piece.account.slug);
    }
    for (const name of piece.cycles ?? [piece.cycle]) {
      if (!names.has(name)) issue(context, ['pieces', index, 'cycles'], `Unknown cycle: ${name}.`);
    }
  });

  data.cycles.forEach((cycle, index) => {
    const field = ['cycles', index, 'storyOrder'];
    if (cycle.name === 'Dreams') {
      if (cycle.storyOrder !== undefined) issue(context, field, 'Dreams must not define a narrative sequence.');
      return;
    }
    if (!cycle.storyOrder) {
      issue(context, field, 'A narrative sequence is required for this cycle.');
      return;
    }
    const expected = new Set(data.pieces.filter((piece) => (piece.cycles ?? [piece.cycle]).includes(cycle.name)).map((piece) => piece.title));
    const seen = new Set();
    for (const title of cycle.storyOrder) {
      if (seen.has(title)) issue(context, field, `Duplicate title: ${title}.`);
      if (!expected.has(title)) issue(context, field, `Not a member of this cycle: ${title}.`);
      seen.add(title);
    }
    for (const title of expected) {
      if (!seen.has(title)) issue(context, field, `Missing cycle piece: ${title}.`);
    }
  });

  const hidden = new Set(data.pieces.filter(piece => piece.hidden).map(piece => piece.title));
  const featured = new Set();
  data.site.featured?.forEach((title, index) => {
    if (featured.has(title)) issue(context, ['site', 'featured', index], 'Duplicate featured title.');
    if (!titles.has(title)) issue(context, ['site', 'featured', index], `Unknown piece: ${title}.`);
    if (hidden.has(title)) issue(context, ['site', 'featured', index], `Hidden piece in Selected Works: ${title}.`);
    featured.add(title);
  });
});
