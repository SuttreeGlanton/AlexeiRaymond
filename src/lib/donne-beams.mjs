import { shieldRadius } from './portrait-wave.mjs';

// One sample per atlas pixel. Both the ink and the collision use these
// coordinates, before the button mirrors, rotates and scales the shot.
// New portrait's near pupil, in the unmirrored 60 CSS-pixel tile.
export const beamOrigin = [31, 24];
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

// Both legs begin at the same point in their own canvas, the first lit
// pixel (16, 13). Only the second canvas turns about that point.
function trace(world, source, skip, ox, oy, rotation, onHit) {
  const candidates = world.bodies.filter(b => b !== skip && !b.absent);
  const sign = source.mirrored ? -1 : 1;
  const c = 2 * source.scale * Math.cos(rotation), s = 2 * source.scale * Math.sin(rotation);
  const direction = rotation + (source.mirrored ? Math.PI + angle : -angle);
  const dx = Math.cos(direction), dy = Math.sin(direction);
  const limit = 20 + Math.ceil(Math.hypot(world.width, world.height) / (2 * source.scale));
  const columns = [];

  function contact(x, y) {
    const u = sign * (x - 16), v = y - 13;
    const px = ox + c * u - s * v, py = oy + s * u + c * v;
    for (const b of candidates) {
      if (b.id === 'sun') {
        const nx = px - b.x, ny = py - b.y;
        if (nx * nx + ny * ny > (shieldRadius * 2 * b.scale) ** 2) continue;
        // Reflect about the circular field normal. The button mirrors the
        // turn in CSS, so express it in the unmirrored canvas coordinates.
        const turn = sign * (2 * (Math.atan2(ny, nx) - direction) + Math.PI);
        return { shield: b, x, y, px, py, turn };
      }
      if (!covers(b, px, py)) continue;
      if (world.drift && b !== world.grab?.body) {
        const impulse = 116 * source.scale;
        b.vx += impulse * dx;
        b.vy += impulse * dy;
        b.spin += 0.7 * ((px - b.x) * dy - (py - b.y) * dx) / b.radius;
      }
      onHit?.(b, { x: dx, y: dy });
      return true;
    }
  }

  let hit;
  for (let x = 16; x < limit; x++) {
    const phase = (x - 16) * 2 * Math.PI / period;
    const mid = 13 - (x - 16) * slope;
    const offset = 2.5 * Math.sin(phase);
    const a = Math.round(mid - offset);
    const b = x < 20 ? a : Math.round(mid + offset);
    columns.push({ x, a, b, front: Math.cos(phase) >= 0 });
    if (!candidates.length) continue;
    hit = contact(x, a) || (a !== b && contact(x, b));
    if (hit) break;
  }

  const width = 16 + columns.length;
  return { beam: { columns, width, height: 30 + Math.ceil(width * slope) }, hit };
}

/** @param {(target: ReturnType<typeof import("./critter-physics.mjs").makeBody>, direction: { x: number, y: number }) => void} [onHit] */
export function fireBeams(world, source, onHit) {
  const [x, y] = beamOrigin;
  const u = (source.mirrored ? 60 - x : x) - source.cx, v = y - source.cy;
  const c = source.scale * Math.cos(source.angle), s = source.scale * Math.sin(source.angle);
  const { beam, hit } = trace(world, source, source, source.x + c * u - s * v, source.y + s * u + c * v, source.angle, onHit);
  if (!hit || hit === true) return { ...beam, reflection: undefined };

  // A single bounce can strike the caster. Never push or re-hit the sun.
  const rotation = source.angle + (source.mirrored ? -hit.turn : hit.turn);
  const reflected = trace(world, source, hit.shield, hit.px, hit.py, rotation, onHit);
  return { ...beam, reflection: { x: hit.x, y: hit.y, turn: hit.turn, beam: reflected.beam } };
}
