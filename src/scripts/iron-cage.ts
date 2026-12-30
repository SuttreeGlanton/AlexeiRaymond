import { cageLayers } from '../lib/iron-cage-art.mjs';
import { advanceSpirit, makeSpirit, spiritFlight } from '../lib/iron-spirit.mjs';
import { lightFrames, lightSize, spiritLightFrame } from '../lib/iron-spirit-light.mjs';
import { shedIron } from './iron-release';
import type { Slot } from './portrait-tiles';

const margin = 12;
const side = 60 + margin * 2;
const lightCache: Uint8ClampedArray[][] = [[], []];

function frontBars() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 60;
  const ctx = canvas.getContext('2d')!;
  for (const [x, y, color] of cageLayers().front) {
    ctx.fillStyle = String(color);
    ctx.fillRect(Number(x), Number(y), 1, 1);
  }
  return canvas;
}

// Decoration stays inside the existing button's stacking context and never
// takes pointer input. The foreground ironwork matches the atlas source tile.
export function attachIronSpirit(slot: Slot, time = () => performance.now()) {
  const { node, body } = slot;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = side;
  canvas.className = 'iron-spirit';
  canvas.setAttribute('aria-hidden', 'true');
  const ctx = canvas.getContext('2d')!;
  const bars = frontBars();
  const sprite = document.createElement('canvas');
  sprite.width = sprite.height = lightSize;
  const paint = sprite.getContext('2d')!;
  const image = paint.createImageData(lightSize, lightSize);
  let lastFrame = -1;
  let released = false;
  let iron: ReturnType<typeof shedIron> | undefined;
  let pending: ((flight: ReturnType<typeof spiritFlight>) => void) | undefined;
  let spirit = makeSpirit(body);
  let last = '';
  node.append(canvas);

  function draw() {
    const x = released ? 30 : Math.round(spirit.x), y = released ? 30 : Math.round(spirit.y);
    const frame = Math.floor(spirit.age * 16) % lightFrames;
    const key = `${x}:${y}:${frame}:${body.mirrored}:${released}`;
    if (key === last) return;
    last = key;
    if (frame !== lastFrame) {
      image.data.set(lightCache[Number(released)]![frame] ??= spiritLightFrame(frame, released));
      paint.putImageData(image, 0, 0);
      lastFrame = frame;
    }

    ctx.clearRect(0, 0, side, side);
    ctx.save();
    ctx.translate(margin, margin);
    // The whole amorphous glow moves with the spirit's independent physics;
    // its aura pulses as a single connected shape rather than emitting dots.
    ctx.drawImage(sprite, x - (lightSize - 1) / 2, y - (lightSize - 1) / 2);

    // Repaint the foreground bars over the moving glow; the same geometry
    // underlies the solid atlas sprite. Reflection follows the button's art.
    if (!released && !iron) {
      if (body.mirrored) { ctx.translate(60, 0); ctx.scale(-1, 1); }
      ctx.drawImage(bars, 0, 0);
    }
    ctx.restore();
  }

  function escape() {
    if (!pending) return;
    const handoff = pending;
    pending = undefined;
    const flight = spiritFlight(spirit, body);
    released = true;
    lastFrame = -1;
    handoff(flight);
    draw();
  }

  function clearIron() {
    iron?.remove();
    iron = undefined;
  }

  return {
    body, slot, draw,
    opening: () => !!pending,
    release(mode: 'blast' | 'melt', away: { x: number; y: number }, reduced: boolean,
      liberate: (flight: ReturnType<typeof spiritFlight>) => void) {
      pending = liberate;
      node.classList.add('liberated');
      if (reduced) return escape();
      iron = shedIron(slot, mode, away, spirit, time());
      last = '';
      draw();
    },
    step(dt: number) {
      if (released) spirit.age += dt;
      else advanceSpirit(spirit, body, dt);
    },
    pulse(now: number) {
      if (!iron) return;
      const active = iron.draw(now);
      if (now >= iron.openAt) escape();
      if (!active) clearIron();
    },
    reset() {
      escape();
      clearIron();
      if (!released) spirit = makeSpirit(body);
      last = '';
      draw();
    },
    remove() { clearIron(); canvas.remove(); }
  };
}
