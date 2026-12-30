import test from 'node:test';
import assert from 'node:assert/strict';
import { cageLayers } from '../src/lib/iron-cage-art.mjs';
import { advanceSpirit, makeSpirit, spiritBounds } from '../src/lib/iron-spirit.mjs';

const cage = (scale = 1, mirrored = false) => ({ x: 100, y: 100, cx: mirrored ? 29.5 : 30.5,
  cy: 34, angle: 0, scale });

function captive(spirit) {
  assert.ok(spirit.x >= spiritBounds.left && spirit.x <= spiritBounds.right);
  assert.ok(spirit.y >= spiritBounds.top && spirit.y <= spiritBounds.bottom);
  assert.ok([spirit.vx, spirit.vy].every(Number.isFinite));
}

test('the spirit drifts on its own even with the cage completely at rest', () => {
  const b = cage();
  const state = makeSpirit(b), initialX = state.x, initialY = state.y;
  const before = { ...b };
  let max = 0;
  for (let i = 0; i < 240; i++) {
    advanceSpirit(state, b, 1 / 60);
    max = Math.max(max, Math.hypot(state.x - initialX, state.y - initialY));
    captive(state);
  }
  assert.ok(max > 1.5);
  assert.equal(state.hits, 0);
  assert.deepEqual(b, before);
});

test('the spirit lags behind a moving cage, bounces within the bars and reacts to rotation', () => {
  for (const scale of [0.9, 1]) for (const mirrored of [false, true]) {
    const b = cage(scale, mirrored), state = makeSpirit(b);
    const x = state.x;
    b.x += 6;
    advanceSpirit(state, b, 1 / 240);
    assert.ok(state.x < x, 'inertia leaves the spirit behind a sudden translation');
    for (let i = 0; i < 1200; i++) {
      b.x += Math.sin(i / 40) * 10;
      b.y += Math.cos(i / 61) * 10;
      b.angle += Math.sin(i / 21) / 5;
      advanceSpirit(state, b, i % 3 ? 1 / 240 : 1 / 30);
      captive(state);
    }
    assert.ok(state.hits > 20);
    const still = { ...b };
    for (let i = 0; i < 240; i++) {
      advanceSpirit(state, b, 1 / 60);
      captive(state);
    }
    assert.deepEqual(b, still);
    const reset = makeSpirit(b);
    assert.equal(reset.age, 0);
    assert.equal(reset.hits, 0);
    assert.equal(reset.vx, 0);
    assert.equal(reset.vy, 0);
  }
});

test('front cage ironwork occludes the spirit, with transparent openings between bars', () => {
  const { front, back } = cageLayers();
  const set = layer => new Set(layer.map(([x, y]) => y * 60 + x));
  const bars = set(front);
  const rear = set(back);
  assert.ok(bars.has(30 + 35 * 60));
  assert.ok(!bars.has(25 + 38 * 60));
  assert.ok(rear.has(24 + 38 * 60));
  assert.ok(!bars.has(5 + 25 * 60));
  for (const layer of [front, back]) {
    assert.ok(layer.length > 100);
    for (const [x, y, color] of layer) {
      assert.ok(x >= 0 && x < 60 && y >= 0 && y < 60);
      assert.match(color, /^#[a-f\d]{6}$/);
    }
  }
});

test('the pulsing spirit has an incandescent white core and one connected corona, with no particles', async () => {
  const { lightSize, lightFrames, spiritLightFrame } = await import('../src/lib/iron-spirit-light.mjs');
  const signatures = new Set();
  let longest = 0, exteriorFrames = 0;
  const p = (lightSize ** 2 - 1) / 2;
  for (let i = 0; i < lightFrames; i++) {
    const frame = spiritLightFrame(i);
    assert.equal(frame.length, lightSize ** 2 * 4);
    assert.deepEqual([...frame.slice(p * 4, p * 4 + 4)], [255, 255, 250, 255]);
    const active = new Set();
    for (let j = 0; j < lightSize ** 2; j++) if (frame[j * 4 + 3]) active.add(j);
    assert.ok(active.size > 400 && active.size < 1800);
    const center = (lightSize - 1) / 2;
    let exterior = 0;
    for (const q of active) {
      const dx = q % lightSize - center, dy = Math.floor(q / lightSize) - center;
      // A real bright shaft, not only a faint corona, must pass the cage's
      // walls when the spirit sits at its home position.
      if (frame[q * 4 + 3] >= 145) {
        longest = Math.max(longest, Math.hypot(dx, dy));
        if (27 + dx < 11 || 27 + dx > 49) exterior++;
      }
    }
    if (exterior >= 4) exteriorFrames++;
    const visited = new Set([p]), queue = [p];
    for (let j = 0; j < queue.length; j++) {
      const q = queue[j], x = q % lightSize;
      for (const next of [x > 0 ? q - 1 : -1, x < lightSize - 1 ? q + 1 : -1, q - lightSize, q + lightSize]) {
        if (active.has(next) && !visited.has(next)) { visited.add(next); queue.push(next); }
      }
    }
    assert.equal(visited.size, active.size, 'the corona must not shed disconnected specks');
    signatures.add(Buffer.from(frame).toString('base64'));
  }
  assert.ok(longest >= 24, 'bright shafts extend beyond the ordinary corona');
  assert.ok(exteriorFrames >= lightFrames * 0.75, 'long rays visibly cross the cage in most frames');
  assert.equal(signatures.size, lightFrames);
  assert.deepEqual(spiritLightFrame(lightFrames), spiritLightFrame(0));
});

test('a freed spirit has a smaller independent hull, reserves Weber, and cannot change back', async () => {
  const { freedSpiritInfo, spiritFlight } = await import('../src/lib/iron-spirit.mjs');
  const { canSplit, createWordRotation, splitResult, wordIdentity } = await import('../src/lib/bio-sprites.mjs');
  const { makePortraitBody } = await import('../src/lib/bio-motion.mjs');
  const { createWorld } = await import('../src/lib/critter-physics.mjs');
  const { default: sprites } = await import('../src/data/bio-sprites.json', { with: { type: 'json' } });
  const captive = sprites.find(s => s.id === 'iron-cage');
  for (const compact of [false, true]) for (const mirrored of [false, true]) {
    const body = makePortraitBody(captive, 0, mirrored, compact);
    Object.assign(body, { x: 100, y: 120, angle: Math.PI / 2 });
    const spirit = makeSpirit(body);
    spirit.x = 25; spirit.y = 35; spirit.vx = 60; spirit.vy = -20;
    const flight = spiritFlight(spirit, body);
    assert.equal(flight.x, body.x - (35 - body.cy) * body.scale);
    assert.equal(flight.y, body.y + (25 - body.cx) * body.scale);
    assert.deepEqual([flight.vx, flight.vy], [60, -20]);
    const freed = makePortraitBody(freedSpiritInfo, body.index, false, compact);
    assert.ok(freed.radius < body.radius / 2);
    Object.assign(freed, flight);
    assert.equal(wordIdentity(freed.id), 'max-weber');
    assert.ok(!canSplit(freed, []));
    assert.deepEqual(splitResult(freed.id), []);
    const choose = createWordRotation(sprites);
    assert.equal(choose('Max Weber', 'word', [freed], 8, undefined, () => 0), undefined);
    const world = Object.assign(createWorld(), { width: 300, height: 300, drift: true });
    world.bodies.push(freed);
    const previousX = freed.x;
    for (let i = 0; i < 30; i++) world.step();
    assert.ok(freed.x > previousX);
    assert.equal(freed.id, 'iron-spirit');
  }
});

test('liberation brightens and enlarges the white luminous core through every shimmer cycle', async () => {
  const { lightFrames, spiritLightFrame } = await import('../src/lib/iron-spirit-light.mjs');
  const brightness = frame => frame.reduce((sum, channel, i) => sum + (i % 4 === 3 ? channel : 0), 0);
  for (let i = 0; i < lightFrames; i++) {
    const captive = spiritLightFrame(i), free = spiritLightFrame(i, true);
    assert.ok(brightness(free) > brightness(captive) * 1.15);
  }
});
