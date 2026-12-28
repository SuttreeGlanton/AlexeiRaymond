import type { createWorld } from '../lib/critter-physics.mjs';
import { startWave } from './otto-wave';
import { attachScarf } from './strand-scarf';
import type { Slot } from './portrait-tiles';

type Body = Slot['body'];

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
    const rays = shot = document.createElement('span');
    rays.className = 'donne-rays';
    rays.setAttribute('aria-hidden', 'true');
    rays.style.setProperty('--reach', Math.ceil(Math.hypot(layer.clientWidth, layer.clientHeight) / body.scale) + 'px');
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
