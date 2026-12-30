import test from 'node:test';
import assert from 'node:assert/strict';
import { watchHands, watchCenter } from '../src/lib/pocket-watch.mjs';
import { tileMirrored } from '../src/lib/bio-sprites.mjs';
import { makePortraitBody } from '../src/lib/bio-motion.mjs';
import { readFileSync } from 'node:fs';

const sprite = JSON.parse(readFileSync(new URL('../src/data/bio-sprites.json', import.meta.url), 'utf8')).find(s => s.id === 'pocket-watch');
const [cx, cy] = watchCenter;
function snapshot(hours, minutes, seconds, visible = true) {
  const map = new Map();
  watchHands(new Date(2026, 11, 30, hours, minutes, seconds), (x, y, color) => {
    assert.ok(Number.isInteger(x) && Number.isInteger(y));
    assert.ok(Math.hypot(x - cx, y - cy) <= 14);
    map.set(x + ',' + y, color);
  }, visible);
  return map;
}

test('pocket watch seconds step clockwise at the four cardinal positions', () => {
  for (const [second, x, y] of [[0, cx, cy - 13], [15, cx + 13, cy], [30, cx, cy + 13], [45, cx - 13, cy]]) {
    assert.equal(snapshot(10, 8, second).get(x + ',' + y), '#ab362e');
  }
});

test('the watch ticks each second on the integer grid, hour and minute hands tell the time', () => {
  const frames = Array.from({ length: 60 }, (_, second) => JSON.stringify([...snapshot(10, 8, second)]));
  assert.equal(new Set(frames).size, 60);
  const noon = snapshot(12, 0, 0, false);
  assert.equal(noon.get(cx + ',' + (cy - 10)), '#29251f');
  const half = snapshot(6, 30, 0, false);
  assert.equal(half.get(cx + ',' + (cy + 10)), '#29251f');
  assert.notDeepEqual([...noon], [...half]);
  assert.deepEqual([...snapshot(10, 8, 0, false)], [...snapshot(10, 8, 59, false)]);
  assert.ok(![...noon.values()].includes('#ab362e'));
});

test('the watch dial and hull never mirror; preserve the originating portrait orientation', () => {
  assert.equal(tileMirrored('pocket-watch', true), false);
  for (const id of ['william-faulkner', 'stahlhelm', 'erich-maria-remarque']) assert.equal(tileMirrored(id, true), true);
  const regular = makePortraitBody(sprite, 0, false, false);
  const mirrored = makePortraitBody(sprite, 0, true, false);
  assert.equal(mirrored.mirrored, true);
  assert.equal(regular.cx, mirrored.cx);
  assert.deepEqual(regular.local, mirrored.local);
});
