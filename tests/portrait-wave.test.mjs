import test from 'node:test';
import assert from 'node:assert/strict';
import { createWavefront } from '../src/lib/portrait-wave.mjs';
import { createWorld, makeBody, fitBody } from '../src/lib/critter-physics.mjs';
import animals from '../src/data/critters.json' with { type: 'json' };

function setup(scale = 1) {
  const world = Object.assign(createWorld(), { width: 600, height: 400, drift: true });
  const bodies = [200, 285, 30, 478].map((x, i) => {
    const body = makeBody(animals[i], i, false, scale);
    Object.assign(body, { x, y: 200, absent: i === 0 });
    fitBody(world, body);
    return body;
  });
  world.bodies.push(...bodies);
  return { world, bodies, advance: createWavefront(world, bodies[0]) };
}

test('the wave gives one outward nudge at arrival, even across missed frames', () => {
  const { bodies: [origin, near, left, far], advance } = setup();
  advance(0);
  assert.equal(near.vx, 0);
  advance(0.3);
  assert.ok(near.vx > 0 && near.spin > 0);
  assert.equal(left.vx, 0);
  assert.equal(far.vx, 0);
  const speed = near.vx;
  advance(1);
  assert.equal(near.vx, speed);
  assert.ok(left.vx < 0 && left.spin < 0);
  assert.ok(far.vx > 0 && far.vx < speed);
  assert.ok(!origin.spin && !origin.vx && !origin.vy);
});

test('active grabs, evicted sprites and later arrivals are safe from the passing edge', () => {
  const { world, bodies: [, held, other, gone], advance } = setup();
  world.grab = { body: held };
  world.bodies.pop();
  const replacement = { ...gone };
  world.bodies.push(replacement);
  advance(0.3);
  world.grab = null;
  advance(1);
  assert.ok(other.vx < 0);
  for (const b of [held, gone, replacement]) assert.ok(!b.vx && !b.spin);
});

test('the ordinary solver damps the impulse without launching the sprite across the portrait', () => {
  for (const scale of [1, 0.9]) {
    const { world, bodies: [origin, near], advance } = setup(scale);
    near.y += 20;
    fitBody(world, near);
    advance(1);
    assert.ok(near.vx > 0 && near.vy > 0);
    const { x, y } = near;
    for (let i = 0; i < 120; i++) world.step();
    assert.equal(origin.x, 200);
    const travel = Math.hypot(near.x - x, near.y - y);
    assert.ok(travel > 8 && travel < 22, String(travel));
    assert.ok(Math.hypot(near.vx, near.vy) <= 3);
  }
});
