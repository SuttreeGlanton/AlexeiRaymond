import test from 'node:test';
import assert from 'node:assert/strict';
import sharp from 'sharp';
import { cloudWind, windFrames } from '../src/lib/cloud-wind.mjs';

test('every visible gust grows out of the cloud and stays attached throughout the loop', async () => {
  const encoded = (await cloudWind()).split(',')[1].slice(0, -1);
  const { data, info: { width, height } } = await sharp(Buffer.from(encoded, 'base64'))
    .extractChannel('alpha').raw().toBuffer({ resolveWithObject: true });
  assert.equal(height, 76);
  assert.equal(width, height * windFrames);
  const frames = new Set();
  for (let i = 0; i < windFrames; i++) {
    const frame = Buffer.concat(Array.from({ length: height }, (_, y) => {
      const offset = y * width + i * height;
      return data.subarray(offset, offset + height);
    }));
    frames.add(frame.toString('base64'));
    assert.ok(frame.some(a => a > 150), 'wind stopped at frame ' + i);
    assert.ok(!frame.subarray(42 * height).some(Boolean), 'wind below the waistband');
    // Flood from the painted roots, ignoring faint antialiasing at the edges.
    const roots = [[21, 14], [43, 22], [15, 16], [20, 11]];
    const queue = roots.map(([x, y]) => (y + 8) * height + x + 8);
    while (queue.length) {
      const pixel = queue.pop();
      if (!frame[pixel]) continue;
      frame[pixel] = 0;
      queue.push(pixel - 1, pixel + 1, pixel - height, pixel + height);
    }
    assert.ok(!frame.some(a => a > 40), 'detached wind in frame ' + i);
  }
  assert.equal(frames.size, windFrames);
});
