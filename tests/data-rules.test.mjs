import test from 'node:test';
import assert from 'node:assert/strict';
import { parseDate, formatIsoDate, publishedNewestFirstFrom, sortChronology, selectLatestPublished, selectUpcoming, cycleLabel } from '../src/lib/data-rules.mjs';

test('dates use day/month order and reject impossible calendar dates', () => {
  assert.equal(formatIsoDate('09/11/2026'), '2026-11-09');
  assert.equal(formatIsoDate('29/02/2024'), '2024-02-29');
  for (const value of [null, '', '2026-11-09', '9/11/2026', '31/04/2026', '29/02/2025', '00/11/2026', '01/13/2026']) {
    assert.equal(parseDate(value), null, String(value));
    assert.equal(formatIsoDate(value), '', String(value));
  }
});

test('published order and Latest exclude Upcoming without mutating editorial order', () => {
  const older = { date: '31/12/2025', tags: ['In print'] };
  const upcoming = { date: null, tags: ['Upcoming', 'In print'] };
  const newer = { date: '02/01/2026', tags: ['Online'] };
  const input = Object.freeze([older, upcoming, newer]);
  assert.deepEqual(publishedNewestFirstFrom(input), [newer, older]);
  assert.equal(selectLatestPublished(input), newer);
  assert.deepEqual(input, [older, upcoming, newer]);
  assert.equal(selectLatestPublished([upcoming]), undefined);
  assert.equal(selectLatestPublished([]), undefined);
});

test('Chronology preserves same-day ties across Read here, Earliest and Latest', () => {
  const original = { date: '2027-01-01', onsite: false };
  const hosted = { date: '2027-01-01', onsite: true };
  const older = { date: '2026-12-31', onsite: true };
  const rows = Object.freeze([original, hosted, older]);
  assert.deepEqual(sortChronology(rows, 'onsite'), [hosted, older, original]);
  assert.deepEqual(sortChronology(rows, 'oldest'), [older, original, hosted]);
  assert.deepEqual(sortChronology(rows, 'newest'), [original, hosted, older]);
});

test('Soon selects only Upcoming and handles empty or multiple choices', () => {
  const published = { tags: ['Online'] };
  const first = { tags: ['Upcoming'] };
  const last = { tags: ['Upcoming', 'In print'] };
  assert.equal(selectUpcoming([published]), undefined);
  assert.equal(selectUpcoming([published, first], () => 0.9), first);
  assert.equal(selectUpcoming([first, published, last], () => 0), first);
  assert.equal(selectUpcoming([first, published, last], () => 0.999), last);
});

test('cycle labels do not duplicate an existing article', () => {
  assert.equal(cycleLabel('The Real'), 'From The Real cycle');
  assert.equal(cycleLabel('Mythmaking'), 'From the Mythmaking cycle');
});

test('hosted story dates use month-first ordinals, including teen exceptions', async () => {
  const { formatReadingDate } = await import('../src/lib/data-rules.mjs');
  const suffixes = ['st','nd','rd','th','th','th','th','th','th','th','th','th','th','th','th','th','th','th','th','th','st','nd','rd','th','th','th','th','th','th','th','st'];
  suffixes.forEach((suffix, index) => {
    const day = index + 1;
    assert.equal(formatReadingDate(`${String(day).padStart(2, '0')}/10/2026`), `October ${day}${suffix}, 2026`);
  });
  assert.equal(formatReadingDate('01/01/2025'), 'January 1st, 2025');
  assert.equal(formatReadingDate('29/02/2024'), 'February 29th, 2024');
  assert.equal(formatReadingDate(null), '');
  assert.equal(formatReadingDate('31/02/2026'), '');
});
