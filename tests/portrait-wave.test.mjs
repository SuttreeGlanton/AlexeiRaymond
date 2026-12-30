import test from 'node:test';
import assert from 'node:assert/strict';
import { bentFront, createWavefront } from '../src/lib/portrait-wave.mjs';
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

test('the wave gives one outward push at arrival, even across missed frames', () => {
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

test('only the sun resists the wave, according to its form at impact', () => {
  for (const scale of [1, 0.9]) {
    const { bodies: [, near, left], advance } = setup(scale);
    Object.assign(near, { id: 'j-r-r-tolkien', vx: 11, vy: -7, spin: 0.25 });
    left.id = 'sun';
    advance(0);
    near.id = 'sun';
    advance(0.3);
    near.id = left.id = 'j-r-r-tolkien';
    advance(1);
    assert.deepEqual([near.vx, near.vy, near.spin], [11, -7, 0.25]);
    assert.ok(left.vx < 0 && left.spin < 0);
  }
});

test('the rim curves around a clear core and resumes its circular path outside the field', () => {
  for (const front of [-40, -20, -8, 0, 8, 20]) {
    assert.ok(bentFront(front, 14) >= 8);
    assert.ok(bentFront(front, 22) >= 0);
  }
  assert.equal(bentFront(-4, 26), 0);
  for (const front of [-8, -4, 0, 4, 8]) assert.equal(bentFront(front, 48), front);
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

test('a nearby sprite travels roughly a tile width before settling back to drift', () => {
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
    assert.ok(travel > 55 * scale && travel < 72 * scale, String(travel));
    assert.ok(Math.hypot(near.vx, near.vy) <= 3);
  }
});

test('an intercepted cage hit uses the wave direction once without a second shove', () => {
  for (const held of [false, true]) {
    const { world, bodies: [origin, target, other, sun] } = setup();
    sun.id = 'sun';
    if (held) world.grab = { body: target };
    const hits = [];
    const advance = createWavefront(world, origin, (b, impulse) => {
      hits.push({ b, impulse });
      return b.id === 'iron-cage';
    });
    advance(0);
    assert.equal(hits.length, 0);
    target.id = 'iron-cage';
    advance(0.3);
    assert.equal(hits.length, 1);
    assert.equal(hits[0].b, target);
    assert.ok(hits[0].impulse.x > 0 && hits[0].impulse.y === 0);
    assert.ok(!target.vx && !target.vy && !target.spin);
    target.id = 'iron-spirit';
    advance(1);
    advance(1);
    assert.equal(hits.length, 2);
    assert.equal(hits[1].b, other);
    assert.equal(other.vx, hits[1].impulse.x);
    assert.ok(other.vx < 0 && !target.vx && !sun.vx);
  }
});
