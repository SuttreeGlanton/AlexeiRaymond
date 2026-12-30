import { cageLayers } from './iron-cage-art.mjs';

// Work in the same 60px grid as the two layers of iron. A frame is a
// drawing in its own right, so a missed frame never leaves a trail behind.
export const ironFrameMs = 1000 / 28;
const pearl = ['#77769d', '#b4b8ec', '#e1e2ff', '#fffdf1'];
const fire = ['#742e25', '#bd411c', '#ed6815', '#ff9f23', '#ffd44f', '#ffed8e', '#fffad1'];
const sample = (x, y, seed) => {
  const n = Math.sin(83.19 * x + 31.73 * y + seed * 17.21) * 43758.5453;
  return n - Math.floor(n);
};

/** @typedef {(x: number, y: number, color: string) => void} Plot */
/** @typedef {{ x: number, y: number }} Vector */

/**
 * Find the face nearest the source before adding gravity.
 * Mirror the drawing once. Directions stay in the viewer's coordinates.
 * @param {'blast' | 'melt'} mode
 * @param {{ angle: number, mirrored: boolean }} pose
 * @param {Vector} away
 * @param {Vector} [light]
 */
export function ironRelease(mode, pose, away, light = { x: 30, y: 36 }) {
  const length = Math.hypot(away.x, away.y);
  const wx = length ? away.x / length : 0, wy = length ? away.y / length : 1;
  function local(angle) {
    const c = Math.cos(angle), s = Math.sin(angle);
    return { c, s, dx: c * wx + s * wy, dy: c * wy - s * wx };
  }
  const { c, s, dx, dy } = local(pose.angle);
  const layers = cageLayers();
  const iron = [];
  let first = Infinity, last = -Infinity;
  for (const layer of [layers.back, layers.front]) {
    for (const [u, v, color] of layer) {
      const x = pose.mirrored ? 59 - u : u, y = v;
      const depth = x * dx + y * dy;
      first = Math.min(first, depth);
      last = Math.max(last, depth);
      iron.push({ x, y, depth, color, front: layer === layers.front });
    }
  }

  const blast = mode === 'blast';
  // Hand motion to the light only once the cut reaches its current position.
  const center = (light.x * dx + light.y * dy - first) / (last - first);
  const openFrame = Math.round(blast ? 2 + 6 * center : 6 + 21 * center);
  const drops = new Map();
  let frames = 0;
  for (const p of iron) {
    const { x, y } = p;
    // Small sections share a cut and a velocity. Stagger the cuts between
    // bars so the hook, ribs and bands splinter instead of sliding as a unit.
    const col = Math.floor(x / 4), row = Math.floor((y + col % 3 * 2) / 5);
    const seed = sample(col, row, 1), grain = sample(x, y, 2);
    const depth = (p.depth - first) / (last - first);
    p.grain = grain;
    if (blast) {
      p.start = 1 + Math.round(6 * depth + 1.5 * seed);
      p.life = 7 + Math.floor(8 * sample(col, row, 3));
      p.erode = 1.04 * grain ** 1.65;
      p.travel = 13 + 61 * seed;
      p.spread = 50 * (sample(col, row, 4) - 0.5);
      frames = Math.max(frames, p.start + p.life);
    } else {
      // A shallow, uneven line of heat runs across the actual bars. Each
      // piece goes red, yellow, white, then pulls down into the next bead.
      p.start = 1 + Math.round(21 * depth + 2.6 * seed + 0.5 * grain);
      p.life = 7 + Math.round(3 * seed);
      frames = Math.max(frames, p.start + p.life);
      if (!p.front) continue;
      // Collect liquid at the lowest painted pixel of each short section,
      // in screen space. Even an upside-down cage drips straight down.
      const across = x * c - y * s, down = x * s + y * c;
      const lane = Math.floor(across / 8);
      const band = Math.floor((down + 11 * sample(lane, 0, 5)) / 17);
      const key = lane * 32 + band;
      if (down > (drops.get(key)?.down ?? -Infinity)) {
        const life = 10 + Math.floor(5 * sample(lane, band, 6));
        drops.set(key, { x, y, down, start: p.start + 5, life });
      }
    }
  }
  for (const drop of drops.values()) frames = Math.max(frames, drop.start + drop.life);

  /** @param {number} frame @param {Plot} back @param {Plot} front */
  function paint(frame, back, front, angle = pose.angle) {
    if (frame >= frames) return;
    // The cage may still be turning in a drag when the cut starts.
    // Hold the pattern on the iron, but keep travel in world space.
    const { c, s, dx, dy } = local(angle);
    for (const p of iron) {
      const age = frame - p.start;
      if (age >= p.life) continue;
      const plot = p.front ? front : back;
      if (age < 0) {
        plot(p.x, p.y, p.color);
        continue;
      }
      const t = age / p.life;
      if (blast) {
        // A pearl edge, then intact chips, then progressively smaller flecks
        // of the original metal. Cut pixels away instead of fading the tile.
        if (t > p.erode) continue;
        const travel = p.travel * t * (1.62 - 0.62 * t);
        const spread = p.spread * t;
        const x = p.x + Math.round(dx * travel - dy * spread);
        const y = p.y + Math.round(dy * travel + dx * spread);
        // Leave a short steel streak on just the fastest glints.
        if (age >= 2 && p.grain > 0.965 && p.travel > 40) {
          plot(x - Math.round(2 * dx), y - Math.round(2 * dy), pearl[0]);
          plot(x - Math.round(dx), y - Math.round(dy), pearl[1]);
        }
        const glint = age === 0 || (age === 1 && p.grain > 0.55) || (age > 2 && p.grain > 0.94);
        plot(x, y, glint ? pearl[Math.floor(4 * p.grain)] : p.color);
      } else {
        const sag = 11 * t * t * t;
        const heat = Math.min(6, Math.floor(7 * t + p.grain));
        plot(p.x + Math.round(s * sag), p.y + Math.round(c * sag), fire[heat]);
      }
    }
    for (const drop of drops.values()) {
      const age = frame - drop.start;
      if (age < 0 || age >= drop.life) continue;
      const t = age / drop.life;
      const fall = Math.round(37 * t * t);
      const tail = Math.min(fall, Math.round(21 * (1 - t)));
      const heat = Math.ceil(5 * (1 - t));
      // A bright neck stretches, pinches off and cools to a single pixel.
      // Lay out the teardrop in screen axes even on a tilted cage.
      const bead = (u, v, shade) => front(drop.x + Math.round(c * u + s * (fall + v)),
        drop.y + Math.round(c * (fall + v) - s * u), fire[shade]);
      for (let j = tail; j > 0; j--) {
        bead(0, -j, j > tail / 2 ? heat - 1 : heat);
        if (t < 0.55 && j <= 4) bead(1, -j, heat - 1);
      }
      if (t < 0.8) {
        bead(-1, 0, heat - 1);
        bead(1, 0, heat - 1);
        bead(0, 1, heat);
        bead(1, 1, heat - 1);
        bead(0, -1, heat + 1);
      }
      bead(0, 0, heat + 1);
    }
  }

  return { frames, openFrame, paint };
}
