// One sample per atlas pixel. Both the ink and the collision use these
// coordinates, before the button mirrors, rotates and scales the shot.
const angle = 16 * Math.PI / 180;
const slope = Math.tan(angle);
const period = 60 * Math.cos(angle);

function covers(body, x, y) {
  if ((x - body.x) ** 2 + (y - body.y) ** 2 > body.radius ** 2) return false;
  const hull = body.pts;
  for (let i = 0; i < hull.length; i++) {
    const a = hull[i], b = hull[(i + 1) % hull.length];
    if ((b[0] - a[0]) * (y - a[1]) < (b[1] - a[1]) * (x - a[0])) return false;
  }
  return true;
}

// Resolve a burst once, in order from the pupils outwards. A held sprite
// intercepts the light without receiving an impulse through the pointer.
export function fireBeams(world, source) {
  const candidates = world.bodies.filter(b => b !== source && !b.absent);
  const c = source.scale * Math.cos(source.angle), s = source.scale * Math.sin(source.angle);
  const limit = 20 + Math.ceil(Math.hypot(world.width, world.height) / (2 * source.scale));
  const columns = [];

  function contact(x, y) {
    const u = (source.mirrored ? 59 - 2 * x : 2 * x + 1) - source.cx;
    const v = 2 * y + 1 - source.cy;
    const px = source.x + c * u - s * v, py = source.y + s * u + c * v;
    for (const b of candidates) {
      if (!covers(b, px, py)) continue;
      if (world.drift && b !== world.grab?.body) {
        const direction = source.angle + (source.mirrored ? Math.PI + angle : -angle);
        const dx = Math.cos(direction), dy = Math.sin(direction);
        const impulse = 116 * source.scale;
        b.vx += impulse * dx;
        b.vy += impulse * dy;
        b.spin += 0.7 * ((px - b.x) * dy - (py - b.y) * dx) / b.radius;
      }
      return b;
    }
  }

  for (let x = 16; x < limit; x++) {
    const phase = (x - 16) * 2 * Math.PI / period;
    const mid = 13 - (x - 16) * slope;
    const offset = 2.5 * Math.sin(phase);
    const a = Math.round(mid - offset);
    const b = x < 20 ? a : Math.round(mid + offset);
    columns.push({ x, a, b, front: Math.cos(phase) >= 0 });
    if (candidates.length && (contact(x, a) || (a !== b && contact(x, b)))) break;
  }

  const width = 16 + columns.length;
  return { columns, width, height: 30 + Math.ceil(width * slope) };
}
