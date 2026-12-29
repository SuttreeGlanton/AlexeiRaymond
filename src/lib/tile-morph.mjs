// Work at atlas resolution. Each scanline follows the outlines of both
// drawings, so a narrow portrait can grow into a round fruit or a flag.
export const side = 30;
export const steps = 12;
export const swapMs = 360;
export const splitMs = 270;
export const flickerMs = 1500;

// The original five-column grid stays intact. Full-resolution pairs occupy
// their own rows below it. Both the CSS and canvas read these source boxes.
export function atlasLayout(sprites) {
  const width = 5 * side;
  const top = Math.ceil(sprites.filter(sprite => !sprite.detailed).length / 5) * side;
  let normal = 0, detailed = 0;
  const cells = sprites.map(sprite => {
    const size = sprite.detailed ? 2 * side : side;
    const index = sprite.detailed ? detailed++ : normal++;
    const columns = Math.floor(width / size);
    const x = (index % columns) * size;
    const y = Math.floor(index / columns) * size + (sprite.detailed ? top : 0);
    return { x, y, size };
  });
  return { cells, width, height: top + Math.ceil(detailed / 2) * 2 * side };
}

// Keep three distinct glimpses of the rabbit, with a slower final return.
const beats = [0, 48, 180, 300, 440, 510, 640, 780, 920, 1010, 1140, 1250, 1470, flickerMs];
export function flickerStep(ms) {
  for (let i = 1; i < beats.length; i++) {
    if (ms > beats[i]) continue;
    const fraction = i % 2 ? 0 : (ms - beats[i - 1]) / (beats[i] - beats[i - 1]);
    return Math.round(steps * ((i - 1) % 4 < 2 ? fraction : 1 - fraction));
  }
  return 0;
}

export function describeTile(pixels) {
  const size = Math.sqrt(pixels.length);
  const rows = [];
  for (let y = 0; y < size; y++) {
    const base = y * size;
    let left = 0, right = size;
    while (left < right && !pixels[base + left]) left++;
    if (left === right) continue;
    while (!pixels[base + right - 1]) right--;
    rows[y] = { base, left, width: right - left };
  }
  const top = rows.findIndex(Boolean);
  return { pixels, rows, top, height: rows.length - top, size };
}

// Print the poster in staggered rows of growing dots. Both portraits stay
// registered at their original coordinates throughout the change.
export function halftoneFrame(out, a, b, step) {
  const { size } = a;
  const edge = (size + 12) * step / steps;
  for (let y = 0; y < size; y++) {
    const dy = y % 4 - 1.5;
    const offset = (y & 4) ? 2 : 0;
    for (let x = 0; x < size; x++) {
      const dx = (x + offset) % 4 - 1.5;
      // On a 4×4 screen the centre, sides and corners open 0, 6 and 12 rows apart.
      const delay = 3 * (dx * dx + dy * dy - 0.5);
      const i = y * size + x;
      out[i] = y + delay < edge ? b.pixels[i] : a.pixels[i];
    }
  }
}

// Stagger the change of colour in small clusters. Use only original ink,
// including the transparent holes between ears, rays and outstretched wings.
export function morphFrame(out, a, b, step) {
  if (step <= 0 || step >= steps) {
    out.set(step <= 0 ? a.pixels : b.pixels);
    return;
  }
  out.fill(0);
  const { size } = a;
  const t = step / steps;
  const blend = t * t * (3 - 2 * t);
  const mix = (u, v) => u + (v - u) * blend;
  // Pinch into a twist, then spring just past the final width.
  const pull = Math.sin(Math.PI * Math.min(1, t * 1.2)) ** 2;
  const recoil = Math.max(0, 1 - Math.abs(t - 5 / 6) * 6);
  const height = mix(a.height, b.height) * (1 - 0.15 * pull);
  const top = mix(a.top + a.height / 2, b.top + b.height / 2) - height / 2;
  for (let y = 0; y < size; y++) {
    const v = (y + 0.5 - top) / height;
    if (v < 0 || v >= 1) continue;
    const source = a.rows[a.top + Math.floor(v * a.height)];
    const target = b.rows[b.top + Math.floor(v * b.height)];
    if (!source && !target) continue;
    const first = source || target, last = target || source;
    const twist = Math.sin(v * 2 * Math.PI + 3 * (t - 0.5)) * 3.1 * pull * (size / side);
    const squeeze = 1 + Math.sin(v * Math.PI) * (0.09 * recoil - 0.42 * pull);
    const span = mix(first.width, last.width);
    const width = span * squeeze;
    const left = mix(first.left, last.left) + (span - width) / 2 + twist;
    for (let x = Math.max(0, Math.ceil(left - 0.5)); x < size && x + 0.5 < left + width; x++) {
      const u = (x + 0.5 - left) / width;
      const grain = ((x * 13 + y * 7 + (x ^ y) * 3) & 15) / 16;
      const reveal = blend > 0.1 + 0.46 * v + 0.14 * u + 0.2 * grain;
      const row = reveal ? target : source;
      if (row) out[y * size + x] = (reveal ? b : a).pixels[row.base + row.left + Math.floor(u * row.width)];
    }
  }
}
