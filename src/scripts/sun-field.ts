import { bentFront } from '../lib/portrait-wave.mjs';

// The round front and the bent section use the very same ink.
export function waveInk(band: CanvasGradient) {
  band.addColorStop(0, '#b4b8ec00');
  band.addColorStop(0.2, '#c1caff38');
  band.addColorStop(0.32, '#e2dcff78');
  band.addColorStop(0.34, '#100f19e0');
  band.addColorStop(0.45, '#030209fa');
  band.addColorStop(0.56, '#030208fa');
  band.addColorStop(0.57, '#e1e2ffb0');
  band.addColorStop(0.66, '#bcbff048');
  band.addColorStop(1, '#989ad600');
  return band;
}

// Sample the 16-pixel rim once on a tiny, separate surface. No readback
// from the portrait canvas, and no full-frame pixel loop.
function inkRamp() {
  const strip = document.createElement('canvas');
  strip.width = 256;
  strip.height = 1;
  const ctx = strip.getContext('2d')!;
  ctx.fillStyle = waveInk(ctx.createLinearGradient(0, 0, 256, 0));
  ctx.fillRect(0, 0, 256, 1);
  return ctx.getImageData(0, 0, 256, 1).data;
}

const half = 44;
let ramp: Uint8ClampedArray | undefined;

export function createSunField(ctx: CanvasRenderingContext2D, ox: number, oy: number) {
  const patch = ctx.createImageData(2 * half, 2 * half);
  const pixels = patch.data;

  return function paint(sx: number, sy: number, radius: number) {
    const dx = sx - ox, dy = sy - oy;
    const gap = Math.hypot(dx, dy) - radius;
    if (gap > half || gap < -half - 26) return;
    const ink = ramp ??= inkRamp();
    const fade = ctx.globalAlpha;
    let i = 0;
    for (let y = 0.5 - half; y < half; y++) {
      for (let x = 0.5 - half; x < half; x++, i += 4) {
        const front = Math.sqrt((x + dx) ** 2 + (y + dy) ** 2) - radius;
        const distance = Math.sqrt(x * x + y * y);
        const bend = bentFront(front, distance);
        if (bend <= -8 || bend >= 8 || front <= -26) {
          pixels[i + 3] = 0;
          continue;
        }
        const index = Math.floor((bend + 8) * 16) * 4;
        // Warm light travels along the two points of contact. As the front
        // closes beyond the sun, the sheltered part fades back to clear.
        const contact = Math.max(0, 1 - Math.abs(distance - 20) / 5);
        const gold = contact * Math.max(0, 1 - Math.abs(front + 6) / 18);
        const alpha = ink[index + 3]! / 255 * Math.min(1, (front + 26) / 18);
        const warm = gold * (1 - alpha);
        const total = alpha + warm;
        pixels[i + 3] = 255 * total * fade;
        if (!total) continue;
        pixels[i] = (ink[index]! * alpha + 255 * warm) / total;
        pixels[i + 1] = (ink[index + 1]! * alpha + 209 * warm) / total;
        pixels[i + 2] = (ink[index + 2]! * alpha + 98 * warm) / total;
      }
    }
    ctx.putImageData(patch, sx - half, sy - half);
  };
}
