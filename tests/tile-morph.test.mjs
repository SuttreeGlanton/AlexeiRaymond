import test from 'node:test';
import assert from 'node:assert/strict';
import sharp from 'sharp';
import animals from '../src/data/critters.json' with { type: 'json' };
import additions from '../src/data/bio-sprites.json' with { type: 'json' };
import { describeTile, flickerMs, flickerStep, morphFrame, steps } from '../src/lib/tile-morph.mjs';

const sheet = [...animals, ...additions];
const source = sharp('src/assets/page-visuals/Objects of Love.png');
async function read(id) {
  const cell = sheet.findIndex(item => item.id === id);
  const data = await source.clone().extract({
    left: cell % 5 * 30, top: Math.floor(cell / 5) * 30, width: 30, height: 30
  }).ensureAlpha().raw().toBuffer();
  const pixels = new Uint32Array(data.buffer, data.byteOffset, 900);
  for (let i = 0; i < pixels.length; i++) if (!data[i * 4 + 3]) pixels[i] = 0;
  return describeTile(pixels);
}

test('morphs reshape the silhouette with only ink from the two tiles and land on exact endpoints', async () => {
  for (const [from, to] of [
    ['william-carlos-williams', 'plum'], ['john-updike', 'rabbit'], ['j-r-r-tolkien', 'sun'],
    ['fyodor-dostoevsky', 'ivan-karamazov'], ['russia-flag', 'ussr-flag'], ['us-flag', 'dove-with-an-olive-branch'],
    ['greenfinch', 'cormac-mccarthy'], ['max-weber', 'iron-cage'], ['iron-cage', 'max-weber']
  ]) {
    const a = await read(from), b = await read(to);
    const ink = new Set([0, ...a.pixels, ...b.pixels]);
    const out = new Uint32Array(900);
    morphFrame(out, a, b, 0);
    assert.deepEqual(out, a.pixels);
    for (let step = 1; step < steps; step++) {
      morphFrame(out, a, b, step);
      assert.ok(out.some(Boolean) && out.every(pixel => ink.has(pixel)), from);
      if (step === steps / 2) {
        assert.notDeepEqual(out.map(Boolean), a.pixels.map(Boolean));
        assert.notDeepEqual(out.map(Boolean), b.pixels.map(Boolean));
      }
    }
    morphFrame(out, a, b, steps);
    assert.deepEqual(out, b.pixels);
  }
});

test('a reversal resumes at the painted intermediate frame', async () => {
  const writer = await read('william-carlos-williams'), plum = await read('plum');
  const visible = new Uint32Array(900), reverse = new Uint32Array(900);
  morphFrame(visible, writer, plum, 5);
  const paused = describeTile(visible);
  morphFrame(reverse, paused, writer, 0);
  assert.deepEqual(reverse, visible);
  morphFrame(reverse, paused, writer, steps);
  assert.deepEqual(reverse, writer.pixels);
});

test('Updike makes three short trips to the rabbit and returns without a jump', () => {
  let previous = 0, visits = 0;
  for (let t = 0; t <= flickerMs; t++) {
    const step = flickerStep(t);
    assert.ok(step >= 0 && step <= steps && Math.abs(step - previous) <= 1);
    if (step === steps && previous !== steps) visits++;
    previous = step;
  }
  assert.equal(visits, 3);
  assert.equal(previous, 0);
});
