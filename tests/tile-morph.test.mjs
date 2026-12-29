import test from 'node:test';
import assert from 'node:assert/strict';
import sharp from 'sharp';
import animals from '../src/data/critters.json' with { type: 'json' };
import additions from '../src/data/bio-sprites.json' with { type: 'json' };
import { atlasLayout, describeTile, flickerMs, flickerStep, halftoneFrame, morphFrame, steps } from '../src/lib/tile-morph.mjs';

const sheet = [...animals, ...additions];
const { cells } = atlasLayout(sheet);
const source = sharp('src/assets/page-visuals/Objects of Love.png');
async function read(id) {
  const { x, y, size } = cells[sheet.findIndex(item => item.id === id)];
  const data = await source.clone().extract({
    left: x, top: y, width: size, height: size
  }).ensureAlpha().raw().toBuffer();
  const pixels = new Uint32Array(data.buffer, data.byteOffset, size * size);
  for (let i = 0; i < pixels.length; i++) if (!data[i * 4 + 3]) pixels[i] = 0;
  return describeTile(pixels);
}

test('morphs reshape the silhouette with only ink from the two tiles and land on exact endpoints', async () => {
  for (const [from, to] of [
    ['william-carlos-williams', 'plum'], ['john-updike', 'rabbit'], ['j-r-r-tolkien', 'sun'],
    ['fyodor-dostoevsky', 'ivan-karamazov'], ['russia-flag', 'ussr-flag'], ['us-flag', 'dove-with-an-olive-branch'],
    ['greenfinch', 'cormac-mccarthy'], ['max-weber', 'iron-cage'], ['iron-cage', 'max-weber'],
    ['vladimir-mayakovsky', 'a-cloud-in-trousers'], ['a-cloud-in-trousers', 'vladimir-mayakovsky'],
    ['harry-du-bois', 'disco-ball'], ['disco-ball', 'harry-du-bois']
  ]) {
    const a = await read(from), b = await read(to);
    const ink = new Set([0, ...a.pixels, ...b.pixels]);
    assert.equal(a.size, b.size);
    const out = new Uint32Array(a.pixels.length);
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

test('the Curtis poster prints in place in both directions without bending either face', async () => {
  const portrait = await read('adam-curtis'), poster = await read('the-century-of-the-self');
  assert.equal(portrait.size, poster.size);
  for (const [a, b] of [[portrait, poster], [poster, portrait]]) {
    const frame = new Uint32Array(a.pixels.length);
    halftoneFrame(frame, a, b, 0);
    assert.deepEqual(frame, a.pixels);
    for (let step = 1; step <= steps; step++) {
      const previous = frame.slice();
      halftoneFrame(frame, a, b, step);
      assert.notDeepEqual(frame, previous);
      assert.ok(frame.every((pixel, i) => pixel === previous[i] || pixel === b.pixels[i]));
    }
    assert.deepEqual(frame, b.pixels);
  }
});

test('a reversal resumes at the painted intermediate frame at either resolution', async () => {
  for (const [author, other, size, render = morphFrame] of [
    ['william-carlos-williams', 'plum', 30], ['vladimir-mayakovsky', 'a-cloud-in-trousers', 60],
    ['harry-du-bois', 'disco-ball', 60], ['adam-curtis', 'the-century-of-the-self', 60, halftoneFrame]
  ]) {
    const writer = await read(author), alternate = await read(other);
    assert.equal(writer.size, size);
    const visible = new Uint32Array(size * size), reverse = new Uint32Array(size * size);
    render(visible, writer, alternate, 5);
    const paused = describeTile(visible);
    render(reverse, paused, writer, 0);
    assert.deepEqual(reverse, visible);
    render(reverse, paused, writer, steps);
    assert.deepEqual(reverse, writer.pixels);
  }
});

test('each disco reflection covers the same mirror ball and leaves room for the halo', async () => {
  const ball = await read('disco-ball');
  const { data, info: { width, height } } = await sharp('src/assets/page-visuals/disco-shimmer.png')
    .ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const inset = 14, frames = 40;
  assert.equal(height, ball.size + 2 * inset);
  assert.equal(width, height * frames);
  const reflections = new Set();
  for (let i = 0; i < frames; i++) {
    const row = (inset + ball.size / 2) * width + i * height;
    reflections.add(data.subarray(4 * (row + inset), 4 * (row + inset + ball.size)).toString('hex'));
    for (let p = 0; p < ball.pixels.length; p++) {
      if (!ball.pixels[p]) continue;
      const x = i * height + inset + p % ball.size, y = inset + Math.floor(p / ball.size);
      assert.equal(data[4 * (y * width + x) + 3], 255);
    }
  }
  assert.equal(reflections.size, frames);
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
