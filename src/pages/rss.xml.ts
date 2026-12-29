import type { APIRoute } from 'astro';
import { getImage } from 'astro:assets';
import { getCollection } from 'astro:content';
import approvals from '../data/rss.json';
import { formatLongDate, site, siteData } from '../lib/data';
import { splitExcerpt } from '../lib/excerpt-text';
import { CARD_IMAGE_QUALITY, imageAsset } from '../lib/image-assets';
import { absoluteSiteUrl, rssHref } from '../lib/paths';
import { escapeMarkup as escape, feedItems } from '../lib/rss.mjs';

export const GET: APIRoute = async (context) => {
  const origin = import.meta.env.DEV ? context.url.origin : context.site;
  const url = (path: string) => escape(absoluteSiteUrl(path, origin));
  const texts = await getCollection('accounts', entry => entry.data.fullText === true);
  const items = feedItems(approvals, siteData, new Set(texts.map(entry => entry.id)));
  const self = url(rssHref);
  const author = escape(site.author);
  const entries = await Promise.all(items.map(async item => {
    const art = imageAsset(item.cover);
    const cover = art && await getImage({ src: art, width: 560, format: 'jpeg', quality: CARD_IMAGE_QUALITY });
    const excerpt = splitExcerpt(item.excerpt ?? '', item.italics).map(part => {
      const text = escape(part.text).replace(/\r?\n/g, '<br />');
      return part.italic ? '<em>' + text + '</em>' : text;
    }).join('');
    // Escape HTML content first, then serialize the entire description as XML text.
    const html = [
      cover ? `<img src="${url(cover.src)}" alt="" width="560" style="max-width:100%;height:auto" />` : '',
      `<p>${escape(item.venue)} · ${formatLongDate(item.publicationDate)}</p>`,
      excerpt ? `<p>${excerpt}</p>` : '',
    ].join('');
    return `    <item>
      <title>${escape(item.title)}</title>
      <link>${url(item.link)}</link>
      <guid isPermaLink="false">${self}#${item.id}</guid>
      <pubDate>${new Date(item.date + 'T00:00:00Z').toUTCString()}</pubDate>
      <description>${escape(html)}</description>
    </item>`;
  }));
  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">
  <channel>
    <title>${author}</title>
    <link>${url('')}</link>
    <description>Short stories, poems, and the pursuit of unspeakable loveliness.</description>
    <language>en</language>
    <atom:link href="${self}" rel="self" type="application/rss+xml" />
    <image>
      <url>${url('apple-touch-icon.png')}</url>
      <title>${author}</title>
      <link>${url('')}</link>
    </image>
${entries.join('\n')}
  </channel>
</rss>
`;
  return new Response(xml, { headers: { 'Content-Type': 'application/rss+xml; charset=utf-8' } });
};
