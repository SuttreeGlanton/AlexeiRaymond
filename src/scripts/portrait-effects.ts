import type { createWorld } from '../lib/critter-physics.mjs';
import { startWave } from './otto-wave';
import { attachScarf } from './strand-scarf';
import type { Slot } from './portrait-tiles';

type Body = Slot['body'];

// Draw the slope and the twist together on the portrait's 30px grid.
// The eye pixels are (16, 13) and (20, 13), measured from the unflipped tile.
function eyeBeams(reach: number) {
  const rays = document.createElement('canvas');
  const angle = 16 * Math.PI / 180;
  const slope = Math.tan(angle);
  const period = 60 * Math.cos(angle);
  rays.width = 20 + Math.ceil(reach / 2);
  rays.height = 30 + Math.ceil(rays.width * slope);
  rays.style.width = rays.width * 2 + 'px';
  rays.style.height = rays.height * 2 + 'px';

  const ctx = rays.getContext('2d')!;
  const eye = rays.height - 30 + 13;
  for (let x = 16; x < rays.width; x++) {
    const phase = (x - 16) * 2 * Math.PI / period;
    const mid = eye - (x - 16) * slope;
    const offset = 2.5 * Math.sin(phase);
    const a = Math.round(mid - offset);
    const b = Math.round(mid + offset);
    // Alternate the foreground strand and keep each crossing one pixel thick.
    const front = Math.cos(phase) >= 0;
    ctx.fillStyle = front || a === b ? '#ff3948' : '#d80d2b';
    ctx.fillRect(x, a, 1, 1);
    if (x < 20 || a === b) continue;
    ctx.fillStyle = front ? '#d80d2b' : '#ff3948';
    ctx.fillRect(x, b, 1, 1);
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
    const rays = shot = eyeBeams(Math.hypot(layer.clientWidth, layer.clientHeight) / body.scale);
    rays.className = 'donne-rays';
    rays.setAttribute('aria-hidden', 'true');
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
