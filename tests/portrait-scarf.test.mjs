import test from 'node:test';
import assert from 'node:assert/strict';
import { advanceScarf, makeScarf, scarfPin } from '../src/lib/portrait-scarf.mjs';

test('the knot follows rotation and reflection, the tail lags without stretching on throws', () => {
  for (const scale of [0.9, 1]) for (const mirrored of [true, false]) {
    const b = { scale, mirrored, cx: 30, cy: 30, angle: Math.PI / 2, x: 120, y: 150 };
    const pin = scarfPin(b);
    assert.equal(pin.x, b.x - 24 * scale);
    assert.equal(pin.y, b.y + (mirrored ? -10 : 10) * scale);
    const cloth = makeScarf(b);
    assert.equal(cloth.length - 1, 9);
    for (let i = 0; i < 60; i++) advanceScarf(cloth, b, 1 / 30);
    for (let i = 0; i < 20; i++) {
      b.x += 10;
      b.angle += 0.07;
      advanceScarf(cloth, b, 1 / 240);
    }
    assert.ok(cloth.at(-1).x < cloth[0].x - 20);
    for (const dt of [1 / 240, 1 / 60, 1 / 30]) {
      advanceScarf(cloth, b, dt);
      const anchor = scarfPin(b);
      assert.ok(Math.hypot(anchor.x - cloth[0].x, anchor.y - cloth[0].y) < 1e-6);
      for (const [i, p] of cloth.entries()) {
        if (!i) continue;
        const a = cloth[i - 1];
        assert.ok(Math.abs(Math.hypot(a.x - p.x, a.y - p.y) - 5 * scale) < 1e-5);
      }
    }
  }
});
