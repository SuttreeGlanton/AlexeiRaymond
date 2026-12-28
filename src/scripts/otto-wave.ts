import { createWavefront } from '../lib/portrait-wave.mjs';
import type { createWorld } from '../lib/critter-physics.mjs';
import type { Slot } from './portrait-tiles';

const duration = 1720;

// One canvas pixel per atlas pixel. The portrait's own clock drives the
// expanding edge, so the pulse needs no separate timer or animation loop.
export function startWave(layer: HTMLElement, { node, body }: Slot, world: ReturnType<typeof createWorld>) {
  const canvas = document.createElement('canvas');
  canvas.className = 'otto-wave';
  canvas.setAttribute('aria-hidden', 'true');
  const size = 2 * body.scale;
  canvas.width = Math.ceil(world.width / size);
  canvas.height = Math.ceil(world.height / size);
  const ctx = canvas.getContext('2d')!;
  const x = Math.floor(body.x / size), y = Math.floor(body.y / size);
  const start = performance.now();
  const advance = createWavefront(world, body);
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
    band.addColorStop(0, '#b4b8ec00');
    band.addColorStop(0.2, '#c1caff38');
    band.addColorStop(0.32, '#e2dcff78');
    band.addColorStop(0.34, '#100f19e0');
    band.addColorStop(0.45, '#030209fa');
    band.addColorStop(0.56, '#030208fa');
    band.addColorStop(0.57, '#e1e2ffb0');
    band.addColorStop(0.66, '#bcbff048');
    band.addColorStop(1, '#989ad600');
    ctx.fillStyle = band;
    ctx.fillRect(x - r - 16, y - r - 16, 2 * r + 32, 2 * r + 32);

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
