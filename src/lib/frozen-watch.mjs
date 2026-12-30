import { createWorld } from './critter-physics.mjs';

/** @typedef {ReturnType<typeof createWorld>} World */

/**
 * The live watch keeps its real body. Every frozen sprite is instead a
 * detached zero-inverse-mass convex wall at its exact frozen pose.
 * Contacts can deflect the watch but cannot move the original sprite or
 * modify any saved velocities, contact points or reaction state.
 * @param {World} world
 * @param {World['bodies'][number]} watch
 */
export function createFrozenWatchWorld(world, watch) {
  const isolated = createWorld();
  isolated.width = world.width;
  isolated.height = world.height;
  isolated.rounding = world.rounding;
  isolated.drift = world.drift;
  isolated.bodies.push(watch);
  // Keep the same frame and text boundaries, with separate contact memory.
  isolated.walls = world.walls.map(wall => ({
    ...wall, pts: wall.pts.map(p => [...p]), nor: wall.nor.map(p => [...p])
  }));
  const first = 64 + isolated.walls.length;
  for (const body of world.bodies) {
    if (body === watch || body.absent) continue;
    const c = Math.cos(body.angle), s = Math.sin(body.angle);
    const pts = body.local.map(([x, y]) => [body.x + c * x - s * y, body.y + s * x + c * y]);
    const nor = pts.map(([x, y], i) => {
      const next = pts[(i + 1) % pts.length];
      const dx = next[0] - x, dy = next[1] - y, length = Math.hypot(dx, dy);
      return [dy / length, -dx / length];
    });
    isolated.walls.push({
      index: first + body.index, x: body.x, y: body.y, radius: body.radius,
      top: Math.min(...pts.map(p => p[1])), bottom: Math.max(...pts.map(p => p[1])),
      right: Math.max(...pts.map(p => p[0])),
      vx: 0, vy: 0, spin: 0, im: 0, ii: 0, pts, nor
    });
  }
  return isolated;
}
