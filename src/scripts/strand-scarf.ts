import { advanceScarf, makeScarf, scarfPin } from '../lib/portrait-scarf.mjs';
import type { Slot } from './portrait-tiles';

export function attachScarf({ node, body }: Slot) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 72;
  canvas.className = 'strand-tail';
  canvas.setAttribute('aria-hidden', 'true');
  const ctx = canvas.getContext('2d')!;
  node.before(canvas);
  node.classList.add('scarved');
  let links = makeScarf(body);

  function draw() {
    const pin = scarfPin(body);
    const px = 2 * body.scale;
    // A tiny moving canvas keeps the cloth on the same pixel grid as the knot.
    canvas.style.transform = `translate(${pin.x - px * 36}px, ${pin.y - px * 36}px) scale(${px})`;
    const start = links[0]!;
    ctx.clearRect(0, 0, 72, 72);
    // The fringe follows the tangent at the free end, including when it
    // doubles back on itself. Keep one-pixel gaps between the four threads.
    const end = links[links.length - 1]!, prev = links[links.length - 2]!;
    const angle = Math.atan2(end.y - prev.y, end.x - prev.x);
    const c = Math.cos(angle), s = Math.sin(angle);
    for (const [i, length] of [4, 6, 3, 5].entries()) {
      const across = 2 * i - 3;
      ctx.fillStyle = i % 2 ? '#660e23' : '#a51c30';
      for (let k = 0; k < length; k++) {
        const u = (end.x - start.x) / px + k * c - across * s;
        const v = (end.y - start.y) / px + k * s + across * c;
        ctx.fillRect(36 + Math.round(u), 36 + Math.round(v), 1, 1);
      }
    }
    for (const [width, ink] of [[8, '#360d22'], [6, '#841129'], [2, '#b52231']] as const) {
      ctx.fillStyle = ink;
      for (let i = 1; i < links.length; i++) {
        const a = links[i - 1]!, b = links[i]!;
        for (let j = 0; j < 3; j++) {
          const x = a.x + (b.x - a.x) * j / 3, y = a.y + (b.y - a.y) * j / 3;
          const u = Math.round((x - start.x) / px), v = Math.round((y - start.y) / px);
          ctx.fillRect(36 + u - width / 2 - (width === 2 ? 1 : 0), 36 + v - width / 2, width, width);
        }
      }
    }
  }

  return {
    body, draw,
    step(dt: number) { advanceScarf(links, body, dt); },
    moving: () => links.some((p, i) => i > 0 && Math.hypot(p.x - p.px, p.y - p.py) > p.h * 3),
    reset() { links = makeScarf(body); },
    remove() {
      node.classList.remove('scarved');
      canvas.remove();
    }
  };
}
