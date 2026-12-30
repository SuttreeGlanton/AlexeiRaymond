import { createSunField, waveInk } from './sun-field';
import { createWavefront } from '../lib/portrait-wave.mjs';
import type { createWorld } from '../lib/critter-physics.mjs';
import type { Slot } from './portrait-tiles';

const duration = 1720;

// One canvas pixel per atlas pixel. The portrait's own clock drives the
// expanding edge, so the pulse needs no separate timer or animation loop.
export function startWave(layer: HTMLElement, { node, body }: Slot, world: ReturnType<typeof createWorld>,
  intercept: Parameters<typeof createWavefront>[2]) {
  const canvas = document.createElement('canvas');
  canvas.className = 'otto-wave';
  canvas.setAttribute('aria-hidden', 'true');
  const size = 2 * body.scale;
  canvas.width = Math.ceil(world.width / size);
  canvas.height = Math.ceil(world.height / size);
  const ctx = canvas.getContext('2d')!;
  const x = Math.floor(body.x / size), y = Math.floor(body.y / size);
  const start = performance.now();
  const advance = createWavefront(world, body, intercept);
  let field: ReturnType<typeof createSunField> | undefined;
  layer.append(canvas);
  body.absent = true;
  node.classList.add('vanished');

  function draw(now: number) {
    const t = Math.min(1, Math.max(0, (now - start) / duration));
    const r = Math.max(0, Math.round(advance(t) / size) - 8);
    if (t === 1) return false;
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    // Ink bordered by a dim pearl edge. Quantize the advancing rim and
    // leave the photograph inside the ring completely undisturbed.
    ctx.globalAlpha = Math.min(1, (1 - t) * 3.5);
    const band = ctx.createRadialGradient(x, y, r, x, y, r + 16);
    ctx.fillStyle = waveInk(band);
    ctx.fillRect(x - r - 16, y - r - 16, 2 * r + 32, 2 * r + 32);

    // Keep the field attached during drags, transformations and evictions.
    const sun = world.bodies.find(b => b.id === 'sun');
    if (sun) {
      field ??= createSunField(ctx, x, y);
      field(Math.round(sun.x / size), Math.round(sun.y / size), r + 8);
    }

    // A single fixed point marks the absence. It brightens at both ends.
    const light = Math.max(0, 1 - 5 * Math.min(t, 1 - t)) ** 2;
    ctx.globalAlpha = light;
    const star = ctx.createRadialGradient(x + 0.5, y + 0.5, 0, x + 0.5, y + 0.5, 9);
    star.addColorStop(0, '#e2e6ff');
    star.addColorStop(1, '#b2bcff00');
    ctx.fillStyle = star;
    ctx.fillRect(x - 9, y - 9, 19, 19);
    ctx.fillStyle = '#fffdf1';
    ctx.fillRect(x - 2, y, 5, 1);
    ctx.fillRect(x, y - 3, 1, 7);
    ctx.globalAlpha = 0.5 + 0.5 * light;
    ctx.fillRect(x, y, 1, 1);
    return true;
  }

  return {
    body, draw,
    remove() {
      canvas.remove();
      body.absent = false;
      node.classList.remove('vanished');
    }
  };
}
