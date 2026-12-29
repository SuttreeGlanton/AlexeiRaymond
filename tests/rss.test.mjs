import test from 'node:test';
import assert from 'node:assert/strict';
import { feedItems, escapeMarkup } from '../src/lib/rss.mjs';

const date = '01/02/2025';
const piece = {
  title: 'Story', publication: 'Journal', link: 'https://journal.example/story',
  date, tags: ['Online'], excerpt: 'A & B', cycle: 'One', cycles: ['One', 'Two'],
  awardNote: 'Prize', excerptAudio: 'sound.mp3', editorialContext: 'Private',
};
const interview = { title: 'Interview', publication: 'Review', date, link: 'https://review.example/interview' };
const data = { pieces: [piece], interview, elsewhereFeatures: [{ ...interview, title: 'Feature' }] };
const original = { id: 'story', date, external: 'Story' };
const hosted = { id: 'story-here', date: '03/04/2025', hosted: 'Story' };
const texts = new Set(['story']);

test('manual approval separates publication, work in progress and a later reading page', () => {
  assert.deepEqual(feedItems([], data, texts), []);
  const first = feedItems([original], data, texts);
  const live = { ...data, pieces: [{ ...piece, account: { slug: 'story' } }] };
  assert.deepEqual(feedItems([original], live, texts), first);
  assert.deepEqual(feedItems([hosted], live, new Set()), []);
  const both = feedItems([original, hosted], live, texts);
  assert.deepEqual(both.map(item => item.id), ['story-here', 'story']);
  assert.equal(both[0].date, '2025-04-03');
  assert.equal(both[0].publicationDate, date);
  assert.equal(both[0].link, 'accounts/story/');
  assert.equal(both[1].link, piece.link);
  assert.equal(both[1].excerpt, piece.excerpt);
  for (const key of ['cycle', 'cycles', 'awardNote', 'excerptAudio', 'editorialContext', 'account']) {
    assert.ok(!(key in both[0]));
  }
});

test('hidden, forthcoming and unreadable items stay out, including print links without a reading page', () => {
  for (const update of [{ hidden: true }, { tags: ['Online', 'Upcoming'] }, { tags: ['In print'] }, { tags: ['Defunct'] }]) {
    assert.deepEqual(feedItems([original], { ...data, pieces: [{ ...piece, ...update }] }, texts), []);
  }
  const print = { ...piece, tags: ['In print', 'Defunct'], link: '', account: { slug: 'story' } };
  assert.equal(feedItems([hosted], { ...data, pieces: [print] }, texts).length, 1);
  assert.deepEqual(feedItems([hosted], { ...data, pieces: [{ ...print, hidden: true }] }, texts), []);
});

test('one ten-item limit across Elsewhere and individual works, with stable same-day order', () => {
  const pieces = Array.from({ length: 10 }, (_, i) => ({ ...piece, title: 'Piece ' + i }));
  const rows = pieces.map((p, i) => ({ id: 'item-' + i, date, external: p.title }));
  rows.push({ id: 'feature', date: '02/02/2025', elsewhere: 'Feature' },
    { id: 'interview', date: '02/02/2025', elsewhere: 'Interview' });
  const items = feedItems(rows, { ...data, pieces }, texts);
  assert.equal(items.length, 10);
  assert.deepEqual(items.map(item => item.title), ['Feature', 'Interview', ...pieces.slice(0, 8).map(p => p.title)]);
});

test('invalid, duplicate and future approvals fail the build', () => {
  for (const row of [{ id: 'other', date, external: 'Story' }, { id: 'story', date, elsewhere: 'Interview' },
    { ...hosted, date: '31/02/2025' }, { ...hosted, date: '01/01/2999' },
    { ...hosted, hosted: 'Unknown' }, { ...hosted, external: 'Story' }]) {
    assert.throws(() => feedItems([original, row], data, texts));
  }
  assert.equal(escapeMarkup('A & <B> "C"'), 'A &amp; &lt;B&gt; &quot;C&quot;');
});
