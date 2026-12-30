import { ironFrameMs, ironRelease } from '../lib/iron-release.mjs';
import type { Slot } from './portrait-tiles';

type Mode = Parameters<typeof ironRelease>[0];
type Direction = Parameters<typeof ironRelease>[2];

// Keep the live light between the two layers until the iron opens. Both
// layers then stay at the last cage pose while the light flies off.
export function shedIron({ node, body }: Slot, mode: Mode, away: Direction, light: Direction) {
  const start = performance.now();
  const effect = ironRelease(mode, body, away, light);
  const margin = mode === 'blast' ? 80 : 39;
  const side = 60 + margin * 2;
  const { cx, cy, scale } = body;
  let angle = body.angle;

  function layer() {
    const canvas = document.createElement('canvas');
    canvas.className = 'shed-iron';
    canvas.width = canvas.height = side;
    canvas.setAttribute('aria-hidden', 'true');
    canvas.style.transformOrigin = `${margin + cx}px ${margin + cy}px`;
    const ctx = canvas.getContext('2d')!;
    return {
      canvas,
      clear() { ctx.clearRect(0, 0, side, side); },
      plot(u: number, v: number, ink: string) {
        ctx.fillStyle = ink;
        ctx.fillRect(margin + u, margin + v, 1, 1);
      }
    };
  }

  const back = layer(), front = layer();
  node.before(back.canvas);
  node.after(front.canvas);
  let last = -1;
  function draw(now: number) {
    const frame = Math.max(0, Math.floor((now - start) / ironFrameMs));
    if (frame >= effect.frames) return false;
    if (body.id === 'iron-cage') {
      angle = body.angle;
      const transform = `translate(${body.x - cx - margin}px, ${body.y - cy - margin}px) rotate(${angle}rad) scale(${scale})`;
      back.canvas.style.transform = front.canvas.style.transform = transform;
    }
    if (last !== frame) {
      back.clear();
      front.clear();
      effect.paint(frame, back.plot, front.plot, angle);
      last = frame;
    }
    return true;
  }
  draw(start);

  return {
    draw, openAt: start + effect.openFrame * ironFrameMs,
    remove() {
      back.canvas.remove();
      front.canvas.remove();
    }
  };
}
