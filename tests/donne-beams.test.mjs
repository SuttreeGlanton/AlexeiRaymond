import test from 'node:test';
import assert from 'node:assert/strict';
import { createWorld, fitBody, makeBody } from '../src/lib/critter-physics.mjs';
import { fireBeams } from '../src/lib/donne-beams.mjs';
import animals from '../src/data/critters.json' with { type: 'json' };
import sprites from '../src/data/bio-sprites.json' with { type: 'json' };

const donne = sprites.find(s => s.id === 'john-donne');
const rabbit = animals.find(s => s.id === 'rabbit');
const tilt = 16 * Math.PI / 180;

function setup(scale = 1, mirror = false, direction = 0) {
  const world = Object.assign(createWorld(), { width: 660, height: 550, drift: true });
  function place(sprite, x, y, angle) {
    const body = makeBody(sprite, world.bodies.length, mirror, scale);
    Object.assign(body, { x, y, angle });
    fitBody(world, body);
    world.bodies.push(body);
    return body;
  }
  const source = place(donne, 330, 275, direction + (mirror ? -tilt : tilt));
  return { world, source, add: (x, y) => place(rabbit, x, y, 0.25) };
}

test('both strands stop at the first hull and give just one light nudge in the firing direction', () => {
  for (const scale of [1, 0.9]) {
    for (const mirror of [false, true]) {
      const { world, source, add } = setup(scale, mirror);
      const sign = mirror ? -1 : 1;
      const far = add(330 + sign * 235, 275);
      const near = add(330 + sign * 120, 275);
      const behind = add(330 - sign * 100, 275);
      const start = near.x;
      const { width } = fireBeams(world, source);
      assert.ok(width * scale * 2 < 155);
      assert.equal(near.vx, sign * 116 * scale);
      assert.ok(Math.abs(near.vy) < 1e-8);
      for (const b of [source, behind, far]) assert.ok(!b.vx && !b.vy && !b.spin);
      for (let i = 0; i < 80; i++) world.step();
      const travel = sign * (near.x - start);
      assert.ok(travel > 7 && travel < 15, String(travel));
    }
  }
});

test('rotation changes the direction, and a miss crosses the portrait without touching a neighbour', () => {
  const { world, source, add } = setup(1, false, Math.PI / 2);
  const other = add(440, 275);
  const miss = fireBeams(world, source);
  assert.ok(miss.width * 2 > world.height && !other.vx && !other.vy);
  const below = add(330, 400);
  const hit = fireBeams(world, source);
  assert.ok(hit.width < miss.width && below.vy > 0 && Math.abs(below.vx) < 1e-8);
});

test('only strand pixels count, including the second strand alone', () => {
  const { world, source } = setup();
  source.angle = 0;
  fitBody(world, source);
  const { x, a, b } = fireBeams(world, source).columns.find(p => p.x > 50 && p.b - p.a >= 4);
  const probe = { id: 'probe', center: [0, 0], shape: [[-0.7,-0.7],[0.7,-0.7],[0.7,0.7],[-0.7,0.7]] };
  const target = makeBody(probe, 1);
  target.x = source.x + x * 2 + 1 - source.cx;
  world.bodies.push(target);
  for (const row of [a + 1, b - 1, b]) {
    target.y = source.y + row * 2 + 1 - source.cy;
    fitBody(world, target);
    const { width } = fireBeams(world, source);
    assert.equal(width === x + 1, row === b);
    assert.equal(target.vx > 0, row === b);
  }
});

test('absent sprites are skipped, grabs and reduced motion block the push', () => {
  const { world, source, add } = setup();
  const gone = add(410, 275), held = add(490, 275), far = add(580, 275);
  gone.absent = true;
  world.grab = { body: held };
  const first = fireBeams(world, source);
  assert.ok(!gone.vx && !held.vx && !far.vx);
  world.grab = null;
  world.drift = false;
  assert.equal(fireBeams(world, source).width, first.width);
  assert.ok(!held.vx && !held.spin);
  world.drift = true;
  fireBeams(world, source);
  assert.ok(held.vx > 0 && !gone.vx && !far.vx);
});

test('the field turns a glancing shot onto the first sprite along the reflected path', () => {
  for (const scale of [1, 0.9]) {
    for (const mirror of [false, true]) {
      const { world, source, add } = setup(scale, mirror);
      const sign = mirror ? -1 : 1;
      const sun = add(330 + sign * 120 * scale, 275 - 36 * scale);
      sun.id = 'sun';
      const behind = add(330 + sign * 220 * scale, 275);
      const far = add(330 + sign * 70 * scale, 275 + 196 * scale);
      const near = add(330 + sign * 80 * scale, 275 + 100 * scale);
      const { columns, reflection } = fireBeams(world, source);
      assert.ok(reflection);
      assert.equal(reflection.x, columns.at(-1).x);
      assert.ok([columns.at(-1).a, columns.at(-1).b].includes(reflection.y));
      assert.ok(reflection.beam.width < 84);
      assert.ok(near.vy > 110 * scale && sign * near.vx < 0);
      assert.ok(Math.abs(Math.hypot(near.vx, near.vy) - 116 * scale) < 1e-8);
      for (const b of [sun, behind, far, source]) assert.ok(!b.vx && !b.vy && !b.spin);
    }
  }
});

test('a head-on return can hit Donne, but a held target or reduced motion only shows the light', () => {
  const { world, source, add } = setup(1, false, Math.PI / 2);
  const sun = add(337, 395);
  sun.id = 'sun';
  world.drift = false;
  const quiet = fireBeams(world, source);
  assert.ok(quiet.reflection);
  world.drift = true;
  world.grab = { body: source };
  assert.deepEqual(fireBeams(world, source), quiet);
  assert.ok(!source.vx && !source.vy && !source.spin);
  world.grab = null;
  assert.deepEqual(fireBeams(world, source), quiet);
  assert.ok(source.vy < -110 && !sun.vy && !sun.spin);
  sun.id = 'j-r-r-tolkien';
  assert.equal(fireBeams(world, source).reflection, undefined);
  assert.ok(sun.vy > 0);
});

test('a nearer body can block the shield, and a miss outside the field never bounces', () => {
  const { world, source, add } = setup();
  const sun = add(500, 275);
  sun.id = 'sun';
  const blocker = add(405, 275);
  assert.equal(fireBeams(world, source).reflection, undefined);
  assert.ok(blocker.vx > 0 && !sun.vx);
  blocker.absent = true;
  world.grab = { body: sun };
  assert.ok(fireBeams(world, source).reflection);
  sun.y += 60;
  fitBody(world, sun);
  assert.equal(fireBeams(world, source).reflection, undefined);
  assert.ok(!sun.vx && !sun.vy && !sun.spin);
});
