// A continuous little white sun on the portrait's native pixel grid.
// The core, rolling corona and outward rays share one connected silhouette;
// no points leave the aura as independent particles.
export const lightSize = 61;
export const lightFrames = 40;
const center = (lightSize - 1) / 2;
const turn = Math.PI * 2;
const ink = [
  [255, 255, 250, 255], // incandescent white core
  [248, 253, 255, 242],
  [229, 246, 255, 202],
  [207, 233, 247, 150],
  [187, 218, 237, 91],
  [171, 207, 232, 43],
  [157, 196, 224, 20]
];

// Brighten the same shades after release, keeping the core pure white.
const freeInk = ink.map(([r, g, b, a], i) => i === 0 ? ink[0] :
  [Math.min(255, r + 14), Math.min(255, g + 8), b, Math.min(255, Math.round(a * 1.3))]);

// Alternating solar shafts reach well beyond the ironwork. Each remains
// rooted in the same glowing mass, shivers a few degrees, and contracts
// instead of breaking off into particles. Diagonal arms are shorter, so
// the whole light does not turn into a uniform wheel of sparks.
const directions = [
  [-0.12, 20, 29], [0.66, 12, 24], [1.51, 12, 26], [2.37, 12, 22],
  [3.06, 22, 29], [3.82, 12, 24], [4.63, 12, 27], [5.43, 12, 23]
];

export function spiritLightFrame(frame, released = false) {
  const pixels = new Uint8ClampedArray(lightSize * lightSize * 4);
  const palette = released ? freeInk : ink;
  const phase = (frame % lightFrames) * turn / lightFrames;
  const rays = directions.map(([direction, base, limit], i) => {
    const beat = i * 2.4;
    const gleam = (1 + Math.cos(phase * 2 + beat)) / 2;
    const angle = direction + 0.11 * Math.sin(phase + beat);
    return {
      c: Math.cos(angle), s: Math.sin(angle),
      reach: base + (limit - base) * gleam ** 1.65,
      light: 0.61 + 0.39 * gleam
    };
  });
  for (let y = 0; y < lightSize; y++) for (let x = 0; x < lightSize; x++) {
    const dx = x - center, dy = y - center;
    const r = Math.hypot(dx, dy), a = Math.atan2(dy, dx);
    // Uneven, interlocking lobes continually reshape the luminous mass without
    // turning it into a rotating icon. Farther out the same light forms
    // broad irregular solar tongues and a subdued blue-white corona.
    const core = 5.7 + 0.85 * Math.sin(3 * a + phase)
      + 0.75 * Math.cos(2 * a - phase * 2) + 0.35 * Math.sin(phase) + (released ? 2.2 : 0);
    const lobes = (0.5 + 0.5 * Math.cos(7 * a - phase)) ** 2;
    const reach = 12.1 + 4.8 * lobes + 1.2 * Math.sin(3 * a + phase * 2)
      + 0.6 * Math.cos(phase) + (released ? 1.5 : 0);
    const offset = (y * lightSize + x) * 4;
    if (r <= reach) {
      const t = Math.max(0, (r - core) / (reach - core));
      const shade = Math.min(ink.length - 1, Math.floor(t * ink.length));
      pixels.set(palette[shade], offset);
    }

    // Layer a narrow, nearly opaque shaft and a stepped cool-white edge
    // over the broader corona. Long flashes stay crisp even at 60px.
    if (r < core || r > 30) continue;
    for (const ray of rays) {
      const along = dx * ray.c + dy * ray.s;
      if (along < 4 || along > ray.reach) continue;
      const across = Math.abs(-dx * ray.s + dy * ray.c);
      const width = 0.88 + 1.5 * (1 - along / ray.reach);
      if (across > width + 0.95) continue;
      const tip = ray.reach - along;
      const strength = tip < 1.5 ? 0.52 : tip < 3.5 ? 0.78 : 1;
      const inner = across <= width;
      const alpha = Math.min(255, Math.round((inner ? 252 : 95) * ray.light * strength * (released ? 1.22 : 1)));
      if (alpha <= pixels[offset + 3]) continue;
      pixels.set(inner ? [253, 254, 255, alpha] : [197, 227, 247, alpha], offset);
    }
  }

  // A narrow flare may land on a diagonal at this scale. Keep only the
  // component connected by edges to the core, rather than emitting specks.
  const count = lightSize * lightSize;
  const seen = new Uint8Array(count);
  const queue = [center * lightSize + center];
  seen[queue[0]] = 1;
  for (let i = 0; i < queue.length; i++) {
    const p = queue[i], x = p % lightSize, y = Math.floor(p / lightSize);
    for (const q of [x > 0 ? p - 1 : -1, x < lightSize - 1 ? p + 1 : -1,
      y > 0 ? p - lightSize : -1, y < lightSize - 1 ? p + lightSize : -1]) {
      if (q < 0 || seen[q] || !pixels[q * 4 + 3]) continue;
      seen[q] = 1;
      queue.push(q);
    }
  }
  for (let i = 0; i < count; i++) if (!seen[i]) pixels.fill(0, i * 4, i * 4 + 4);
  return pixels;
}
