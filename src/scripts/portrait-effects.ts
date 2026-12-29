import type { createWorld } from '../lib/critter-physics.mjs';
import { beamOrigin, fireBeams } from '../lib/donne-beams.mjs';
import { startWave } from './otto-wave';
import { attachScarf } from './strand-scarf';
import type { Slot } from './portrait-tiles';

type Body = Slot['body'];

// Like the sun, use stepped bands and a sparse outer edge. Paint by
// distance to the nearer strand so the halo never doubles at a crossing.
function eyeBeams({ columns, width, height }: Omit<ReturnType<typeof fireBeams>, 'reflection'>, spark = false) {
  const rays = document.createElement('canvas');
  rays.width = width;
  rays.height = height;
  rays.style.width = width * 2 + 'px';
  rays.style.height = height * 2 + 'px';
  // Canvas coordinates still use the original two-pixel grid; move both
  // the primary and reflected canvases to the new pupil used by the solver.
  rays.style.left = (beamOrigin[0]! - 33) + 'px';
  rays.style.bottom = (27 - beamOrigin[1]!) + 'px';

  const ctx = rays.getContext('2d')!;
  for (const { x, a, b, front } of columns) {
    const bright = front ? a : b;
    for (let y = Math.min(a, b) - 2; y <= Math.max(a, b) + 2; y++) {
      const distance = Math.min(Math.abs(y - a), Math.abs(y - b));
      if (distance === 0) {
        ctx.fillStyle = y === bright ? '#ff3948' : '#d80d2b';
      } else if (distance === 1) {
        ctx.fillStyle = '#ff263933';
      } else if (distance === 2 && (x + y) % 2 === 0) {
        ctx.fillStyle = '#ff182c15';
      } else continue;
      ctx.fillRect(x, height - 30 + y, 1, 1);
    }
  }
  if (spark) {
    const y = height - 30 + 13;
    ctx.fillStyle = '#ffbf43';
    ctx.fillRect(13, y, 7, 1);
    ctx.fillRect(16, y - 3, 1, 7);
    ctx.fillStyle = '#fff8ce';
    ctx.fillRect(15, y - 1, 3, 3);
  }
  return rays;
}

export function createPortraitEffects(layer: HTMLElement, reduced: MediaQueryList, world: ReturnType<typeof createWorld>) {
  // Word rotation guarantees one slot per author, including while Otto is away.
  let scarf: ReturnType<typeof attachScarf> | undefined;
  let wave: ReturnType<typeof startWave> | undefined;
  let shot: HTMLElement | undefined;

  function endWave() {
    wave?.remove();
    wave = undefined;
  }

  function forget(body: Body) {
    if (wave?.body === body) endWave();
    if (scarf?.body === body) {
      scarf.remove();
      scarf = undefined;
    }
    if (body.id === 'john-donne') {
      shot?.remove();
      shot = undefined;
    }
  }

  function activate(slot: Slot) {
    const { body, node } = slot;
    if (body.id === 'john-donne') {
      fire(slot);
    } else if (body.id === 'mark-strand') {
      if (scarf) forget(body);
      else {
        scarf = attachScarf(slot);
        scarf.draw();
      }
    } else if (body.id === 'rudolf-otto' && !body.absent) {
      if (reduced.matches) {
        node.animate([{ opacity: 1 }, { opacity: 0.25 }, { opacity: 1 }], 300);
      } else {
        wave = startWave(layer, slot, world);
        wave.draw(performance.now());
      }
    }
  }

  function fire({ node, body }: Slot) {
    shot?.remove();
    const beam = fireBeams(world, body);
    const rays = shot = document.createElement('span');
    rays.className = 'donne-rays';
    rays.setAttribute('aria-hidden', 'true');
    rays.append(eyeBeams(beam));
    if (beam.reflection) {
      const { x, y, turn, beam: bounce } = beam.reflection;
      const reflected = eyeBeams(bounce, true);
      reflected.style.transform = `translate(${2 * (x - 16)}px, ${2 * (y - 13)}px) rotate(${turn}rad)`;
      rays.append(reflected);
    }
    node.append(rays);
    const burst = rays.animate([{ opacity: 1 }, { opacity: 1, offset: 0.38 }, { opacity: 0 }], 190);
    burst.onfinish = () => {
      rays.remove();
      if (shot === rays) shot = undefined;
    };
  }

  return {
    canActivate: (b: Body) => b.id === 'mark-strand' || b.id === 'rudolf-otto' || b.id === 'john-donne',
    activate, forget,
    settling: () => !reduced.matches && !!scarf?.moving(),
    step(dt?: number) {
      if (scarf && dt && !reduced.matches) scarf.step(dt);
    },
    draw() { scarf?.draw(); },
    pulse(now: number) {
      if (!wave) return false;
      if (wave.draw(now)) return true;
      endWave();
      return true; // Give the returning body a physics step.
    },
    reset() {
      endWave();
      shot?.remove();
      shot = undefined;
      scarf?.reset();
    }
  };
}
