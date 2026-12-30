import test from 'node:test';
import assert from 'node:assert/strict';
import { createFrozenWatchWorld } from '../src/lib/frozen-watch.mjs';
import { createWorld, makeBody, fitBody, textWalls, STEP } from '../src/lib/critter-physics.mjs';

const square = (id, size = 44) => ({
  id, name: id, group: null, center: [30, 30], shape: [
    [30 - size / 2, 30 - size / 2], [30 + size / 2, 30 - size / 2],
    [30 + size / 2, 30 + size / 2], [30 - size / 2, 30 + size / 2]]
});

function populate() {
  const world = createWorld();
  Object.assign(world, { width: 420, height: 270, rounding: 16, drift: true });
  const watch = makeBody(square('pocket-watch'), 0);
  const other = makeBody(square('rabbit'), 1);
  Object.assign(watch, { x: 100, y: 120, vx: 850 });
  Object.assign(other, { x: 230, y: 120, vx: -190, vy: 47, spin: 3, dropLeft: 0.3 });
  world.bodies.push(watch, other);
  for (const body of world.bodies) fitBody(world, body);
  return { world, watch, other };
}

test('the watch collides with a frozen sprite as a static convex hull without changing any original state', () => {
  const { world, watch, other } = populate();
  const frozenState = structuredClone(other);
  const isolated = createFrozenWatchWorld(world, watch);
  assert.deepEqual(isolated.bodies, [watch]);
  assert.equal(isolated.walls.length, 1);
  const wall = isolated.walls[0];
  assert.equal(wall.im, 0);
  assert.equal(wall.ii, 0);
  assert.equal(wall.vx, 0);
  assert.deepEqual(wall.pts, other.pts);
  let rebound = false;
  for (let n = 0; n < 240; n++) {
    isolated.step(STEP);
    if (watch.vx < -5) rebound = true;
    assert.deepEqual(other, frozenState);
  }
  assert.ok(rebound, 'a moving watch must bounce off the frozen obstacle');
  assert.ok(watch.x < other.x - 22);
  assert.equal(world.bodies[0], watch);
});

test('an ordinary pointer spring and release fling keep the live watch in bounds, with frozen obstacles excluded from integration', () => {
  const { world, watch, other } = populate();
  world.walls = textWalls([{ top: 10, bottom: 260, right: 55 }], world.height);
  const frozenState = structuredClone(other);
  const walls = structuredClone(world.walls);
  Object.assign(watch, { vx: 0, vy: 0, spin: 0 });
  const isolated = createFrozenWatchWorld(world, watch);
  isolated.grab = { body: watch, pointer: 1, x: 120, y: 220, lx: 0, ly: 0 };
  for (let n = 0; n < 200; n++) isolated.step(STEP);
  assert.ok(watch.y > 180);
  isolated.grab = null;
  Object.assign(watch, { vx: -1500, vy: 900, spin: 10 });
  for (let n = 0; n < 400; n++) {
    isolated.step(STEP);
    assert.ok(watch.pts.every(([x, y]) => x > -2 && x < world.width + 2 && y > -2 && y < world.height + 2));
    assert.ok(watch.x >= 54, 'text boundaries survive in the isolated world');
  }
  assert.deepEqual(other, frozenState);
  assert.deepEqual(world.walls, walls);
});

test('frozen obstacles preserve the current rotated silhouette; vanished sprites are not solid', () => {
  const { world, watch, other } = populate();
  other.angle = Math.PI / 4;
  const absent = makeBody(square('rudolf-otto'), 2);
  absent.absent = true;
  world.bodies.push(absent);
  const isolated = createFrozenWatchWorld(world, watch);
  assert.equal(isolated.walls.length, 1);
  const first = isolated.walls[0].pts[0];
  assert.ok(Math.abs(first[0] - other.x) < 1e-9);
  assert.ok(Math.abs(first[1] - (other.y - 22 * Math.sqrt(2))) < 1e-9);
});
