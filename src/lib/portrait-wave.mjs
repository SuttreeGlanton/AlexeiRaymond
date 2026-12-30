// The visible front and the shove use the same radius, even on a slow frame.
// Capture object references, since a removal can renumber the remaining slots.
/**
 * @param {(body: ReturnType<typeof import('./critter-physics.mjs').makeBody>,
 *   impulse: { x: number, y: number }) => boolean} [intercept]
 */
export function createWavefront(world, source, intercept) {
  const { x, y, scale } = source;
  const reach = Math.hypot(Math.max(x, world.width - x), Math.max(y, world.height - y));
  const waiting = new Set(world.bodies.filter(b => b !== source));

  return function advance(t) {
    // Leave a moment around the vanishing point before opening out.
    const radius = 2 + reach * t * (0.64 + 0.36 * t);
    for (const b of waiting) {
      const dx = b.x - x, dy = b.y - y;
      const distance = Math.hypot(dx, dy);
      if (distance > radius + b.radius * 0.6) continue;
      waiting.delete(b);
      // A transformation reuses the slot. Check the form at impact.
      if (b.id === 'sun') continue;
      if (b.absent || !distance || !world.bodies.includes(b)) continue;
      // A short impulse lets the usual drag, walls and contacts do the rest.
      const strength = 1 - 0.35 * distance / reach;
      const impulse = 320 * strength * scale / distance;
      // An intercepted hit replaces the ordinary shove. A held object
      // still sees the edge, but the solver retains its grab.
      if (intercept?.(b, { x: dx * impulse, y: dy * impulse }) || b === world.grab?.body) continue;
      b.vx += dx * impulse;
      b.vy += dy * impulse;
      b.spin += (dx < 0 ? -1 : 1) * strength;
    }
    return radius;
  };
}

// Signed distance to the wave with a circular pocket around the sun.
// A smooth maximum rounds both junctions where the front forks and rejoins.
// All distances here are in the wave canvas's native two-CSS-pixel grid.
export const shieldRadius = 22;
export function bentFront(front, distance) {
  const field = shieldRadius - distance;
  const overlap = Math.max(0, 16 - Math.abs(front - field));
  return Math.max(front, field) + overlap * overlap / 64;
}
