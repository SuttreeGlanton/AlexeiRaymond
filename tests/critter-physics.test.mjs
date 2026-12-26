import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { beginDrop, createWorld, fitBody, makeBody, placeCopy, textWalls, SPEED_MAX } from '../src/lib/critter-physics.mjs';

const animals = JSON.parse(readFileSync(new URL('../src/data/critters.json', import.meta.url), 'utf8'));

function portrait() {
  const world = createWorld();
  world.width = 576;
  world.height = 464;
  world.rounding = 24;
  world.walls = textWalls([
    { top: 130, bottom: 160, right: 105 },
    { top: 196, bottom: 228, right: 90 }
  ], world.height);
  return world;
}

function spawn(world, animal, x, y) {
  const body = makeBody(animal, world.bodies.length);
  Object.assign(body, { x, y });
  fitBody(world, body);
  world.bodies.push(body);
  return body;
}

test('every shape rebounds from overlapping copy and cannot enter a narrow gap', () => {
  for (const animal of animals) {
    const world = portrait();
    const b = spawn(world, animal, 240, 178);
    b.vx = -SPEED_MAX;
    for (let i = 0; i < 20; i++) {
      world.step();
      assert.ok(b.x >= 90, animal.id);
    }
    assert.ok(b.vx > 0, animal.id);
  }
});

test('reflow clears newly covered text and keeps three critters inside a smaller portrait', () => {
  const world = portrait();
  const b = spawn(world, animals[0], 160, 162);
  world.walls = textWalls([{ top: 132, bottom: 205, right: 173 }], world.height);
  fitBody(world, b);
  assert.ok(b.pts.every(([x]) => x >= 173));
  spawn(world, animals[4], 358, 270);
  spawn(world, animals[8], 495, 415);
  Object.assign(world, { width: 272, height: 240, rounding: 10, walls: [] });
  for (const body of world.bodies) {
    body.x *= world.width / 576;
    body.y *= world.height / 464;
    body.vx = body.index % 2 ? SPEED_MAX : -SPEED_MAX;
    body.spin = 18;
    fitBody(world, body);
  }
  for (let step = 0; step < 1800; step++) {
    const moving = world.step();
    for (const body of world.bodies) {
      for (const [x, y] of body.pts) {
        assert.ok(x >= -0.5 && x <= world.width + 0.5 && y >= -0.5 && y <= world.height + 0.5);
      }
    }
    if (!moving) return;
  }
  assert.fail('The portrait did not come to rest');
});

test('entrance gravity is temporary and only affects the new arrival', () => {
  for (const height of [240, 464]) {
    const world = portrait();
    world.height = height;
    world.walls = [];
    const parked = spawn(world, animals[0], 95, 105);
    const newcomer = spawn(world, animals[2], 320, 45);
    beginDrop(newcomer, height);
    world.step();
    assert.ok(newcomer.vy > 0);
    for (let i = 0; i < 720; i++) world.step();
    assert.equal(newcomer.dropLeft, 0);
    assert.ok(newcomer.y > 85 && newcomer.y < height - 45);
    assert.equal(newcomer.vy, 0);
    assert.equal(parked.y, 105);
  }
});

test('a tabletop flick slides to rest without curving toward the floor', () => {
  const world = portrait();
  world.width = 1000;
  const b = spawn(world, animals[3], 140, 80);
  b.vx = 900;
  b.spin = -4;
  for (let i = 0; i < 480; i++) world.step();
  assert.ok(Math.abs((b.x - 140) - 420) < 6);
  assert.equal(b.y, 80);
  assert.equal(b.vx, 0);
  assert.ok(b.angle < 0 && Math.abs(b.spin) === 0);
});

test('drift preserves the last direction after a flick and stops for reduced motion', () => {
  const world = portrait();
  world.drift = true;
  const b = spawn(world, animals[3], 230, 250);
  b.vx = 240;
  b.vy = -180;
  const advance = (seconds) => {
    for (let t = 0; t < seconds;) {
      const dt = world.stepSize;
      world.step(dt);
      t += dt;
    }
  };
  advance(1);
  const { x, y } = b;
  advance(5);
  assert.ok(Math.abs((b.x - x) - 11.2) < 0.1);
  assert.ok(Math.abs((b.y - y) + 8.4) < 0.1);
  world.drift = false;
  advance(1);
  assert.equal(Math.hypot(b.vx, b.vy), 0);
});

test('a drifting critter turns gently at both text and portrait edges', () => {
  for (const [start, direction] of [[145, -1], [536, 1]]) {
    const world = portrait();
    world.drift = true;
    const b = spawn(world, animals[0], start, 146);
    b.vx = 2.8 * direction;
    for (let i = 0; i < 300; i++) {
      assert.ok(world.step(world.stepSize));
      assert.ok(b.pts.every(([x]) => x >= 104.5 && x <= world.width + 0.5));
    }
    assert.ok(Math.abs(b.vx + 2.8 * direction) < 0.01);
    assert.equal(b.y, 146);
  }
});

test('six arrivals have valid drops and distinct wall and body contact IDs', () => {
  const world = portrait();
  for (let i = 0; i < 6; i++) {
    const b = spawn(world, animals[i], 185 + (i % 4) * 85, 48 + 90 * Math.floor(i / 4));
    beginDrop(b, world.height);
    assert.ok(Number.isFinite(b.dropLeft) && b.dropLeft > 0);
  }
  const ids = [...world.bodies, ...world.walls].map(b => b.index);
  assert.equal(new Set(ids).size, ids.length);
});

test('each sprite can spawn a copy by the text without moving the original', () => {
  for (const animal of animals) {
    const world = portrait();
    const source = spawn(world, animal, 145, 146);
    const copy = makeBody(animal, 1);
    const { x, y } = source;
    placeCopy(world, copy, source);
    assert.deepEqual([source.x, source.y], [x, y], animal.id);
    assert.ok(Math.hypot(copy.x - x, copy.y - y) >= source.radius + copy.radius, animal.id);
    assert.ok(copy.pts.every(([px, py]) => world.walls.every(wall =>
      px >= wall.right || py <= wall.top || py >= wall.bottom)), animal.id);
  }
});

test('repeated copies clear their source and stay in the phone portrait during a fling', () => {
  const world = portrait();
  Object.assign(world, { width: 272, height: 240, rounding: 10, walls: [], drift: true });
  const source = spawn(world, animals[18], 40, 40);
  for (let i = 1; i < 6; i++) {
    const b = makeBody(animals[18], i);
    placeCopy(world, b, source);
    assert.ok(Math.hypot(b.x - source.x, b.y - source.y) >= 60);
    world.bodies.push(b);
  }
  source.vx = SPEED_MAX;
  source.vy = SPEED_MAX / 2;
  for (let i = 0; i < 500; i++) {
    world.step(world.stepSize);
    for (const b of world.bodies) {
      assert.ok(b.pts.every(([x, y]) => x >= -0.5 && x <= 272.5 && y >= -0.5 && y <= 240.5));
    }
  }
});
