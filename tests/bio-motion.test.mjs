import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createWorld, fitBody, makeBody } from '../src/lib/critter-physics.mjs';
import { advanceMotion, chooseMotion, createBioMotion } from '../src/lib/bio-motion.mjs';

const sprites = ['critters', 'bio-sprites'].flatMap(file =>
  JSON.parse(readFileSync(new URL(`../src/data/${file}.json`, import.meta.url), 'utf8')));

function portrait(...ids) {
  const world = Object.assign(createWorld(), { width: 600, height: 500, drift: true });
  for (const [i, id] of ids.entries()) {
    const b = makeBody(sprites.find(s => s.id === id), i, i % 2 === 0);
    Object.assign(b, { x: 180 + 160 * i, y: 180 });
    fitBody(world, b);
    world.bodies.push(b);
  }
  return world;
}

test('the reflected artwork, pivot and hull agree and mass properties stay unchanged', () => {
  for (const sprite of sprites) {
    const a = makeBody(sprite, 0), b = makeBody(sprite, 1, true);
    assert.ok(!a.mirrored && b.mirrored);
    assert.equal(a.cx + b.cx, 60);
    assert.equal(a.cy, b.cy);
    assert.ok(Math.abs(a.mass - b.mass) < 1e-8 && Math.abs(a.ii - b.ii) < 1e-12);
    a.local.forEach(([x, y], i) => {
      assert.equal(b.local.at(-1 - i)[0], -x);
      assert.equal(b.local.at(-1 - i)[1], y);
    });
  }
});

test('only open-winged bees fly, and no action steers a new drop, throw or grab', () => {
  for (const { id } of sprites) {
    const world = portrait(id);
    const b = world.bodies[0];
    const select = () => chooseMotion(world, () => 0);
    assert.equal(select().kind === 'flight', ['bumblebee', 'honey-bee'].includes(id), id);
    b.dropLeft = 0.2;
    assert.equal(select(), undefined);
    b.dropLeft = 0;
    b.vx = 400;
    assert.equal(select(), undefined);
    b.vx = 0;
    world.grab = { body: b };
    assert.equal(select(), undefined);
    world.grab = null;
    world.drift = false;
    assert.equal(select(), undefined);
  }
});

test('one brief motion rides on top of drift, leaving other sprites and release velocity alone', () => {
  for (const [id, roll, kind] of [
    ['rabbit', 0, 'spin'], ['ladybug', 0.5, 'twitch'], ['fernando-pessoa', 0.9, 'bob'], ['honey-bee', 0.1, 'flight']
  ]) {
    const world = portrait(id, 'greyhound');
    const motion = chooseMotion(world, () => roll);
    assert.equal(motion.kind, kind);
    const a = motion.body, b = world.bodies.find(body => body !== a);
    a.vx = 2;
    const { x, y } = a, start = b.x;
    const dt = 1 / 60;
    let distance = 0, peaks = 0, previous = 0;
    while (motion.elapsed < motion.duration) {
      advanceMotion(motion, dt);
      world.step(dt, motion);
      assert.ok(!motion.hit);
      assert.ok(Math.abs(a.vx - 2) < 1e-10 && Math.abs(a.vy) < 1e-10 && !a.spin);
      assert.ok(b.x === start && b.y === 180 && !b.angle);
      if (motion.vy < 0 && previous >= 0) peaks++;
      previous = motion.vy;
      distance = Math.max(distance, Math.hypot(a.x - x - motion.elapsed * 2, a.y - y));
    }
    if (kind === 'spin') assert.ok(Math.abs(Math.abs(a.angle) - 2 * Math.PI) < 0.001);
    if (kind === 'twitch') assert.ok(distance > 4 && distance < 12 && motion.duration === 1);
    if (kind === 'bob') assert.ok(distance > 8 && distance < 12 && peaks === 3);
    if (kind === 'flight') assert.ok(distance > 60 && distance < 120);
  }
});

test('the shared timer sleeps offscreen and stops on a grab, removal or reduced motion', () => {
  const world = portrait('rabbit', 'ladybug');
  let task, wakes = 0;
  const clock = {
    setTimeout(fn, delay) {
      assert.equal(task, undefined);
      assert.ok(delay >= 5000 && delay <= 12000);
      task = fn;
      return 1;
    },
    clearTimeout() { task = undefined; }
  };
  const start = () => { const fn = task; task = undefined; fn(); };
  const motion = createBioMotion(world, () => wakes++, clock, () => 0);
  motion.sync(true);
  motion.sync(true);
  start();
  assert.equal(wakes, 1);
  motion.sync(true);
  assert.equal(task, undefined);
  for (let i = 0; i < 30; i++) motion.step(motion.stepSize);
  const b = world.bodies[0];
  assert.ok(b.angle);
  const angle = b.angle;
  world.grab = { body: b };
  motion.sync(true);
  world.grab = null;
  motion.step(motion.stepSize);
  assert.equal(angle, b.angle);
  assert.equal(task, undefined);
  motion.sync(true);
  start();
  motion.cancel(world.bodies.shift());
  assert.ok(task);
  motion.sync(false);
  assert.equal(task, undefined);
  world.drift = false;
  motion.sync(true);
  assert.equal(task, undefined);
});

test('a moving bee yields to an impact instead of pushing through the other sprite', () => {
  const world = portrait('bumblebee', 'ladybug');
  const [bee, target] = world.bodies;
  target.x = bee.x + 75;
  fitBody(world, target);
  const motion = chooseMotion(world, () => 0);
  for (let i = 0; i < 210 && !motion.hit; i++) {
    advanceMotion(motion, 1 / 60);
    world.step(1 / 60, motion);
  }
  assert.ok(motion.hit && target.vx > 0 && target.x > bee.x);
});
