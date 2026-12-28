import test from 'node:test';
import assert from 'node:assert/strict';
import sharp from 'sharp';
import { glowFrames, sunGlow } from '../src/lib/sun-glow.mjs';

test('the glow has distinct pixel frames, transparent gutters and a steady core', async () => {
  const encoded = (await sunGlow()).split(',')[1].slice(0, -1);
  const { data, info: { width, height } } = await sharp(Buffer.from(encoded, 'base64'))
    .extractChannel('alpha').raw().toBuffer({ resolveWithObject: true });
  assert.equal(width, height * glowFrames);
  const frames = new Set();
  const center = Math.floor(height / 2);
  for (let i = 0; i < glowFrames; i++) {
    const rows = Array.from({ length: height }, (_, y) => {
      const start = y * width + i * height;
      return data.subarray(start, start + height);
    });
    assert.ok(rows.every(row => !row[0] && !row.at(-1)));
    assert.ok(!rows[0].some(Boolean) && !rows.at(-1).some(Boolean));
    assert.equal(rows[center][center], Math.max(...data));
    frames.add(Buffer.concat(rows).toString('base64'));
  }
  assert.equal(frames.size, glowFrames);
});
