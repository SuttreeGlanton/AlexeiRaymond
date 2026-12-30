import type { spiritFlight } from '../lib/iron-spirit.mjs';
import type { createWorld } from '../lib/critter-physics.mjs';
import { beamOrigin, fireBeams } from '../lib/donne-beams.mjs';
import { startWave } from './otto-wave';
import { attachScarf } from './strand-scarf';
import { attachIronSpirit } from './iron-cage';
import { attachWatch } from './pocket-watch';
import { attachHelmet } from './helmet-straps';
import type { Slot } from './portrait-tiles';

type Body = Slot['body'];
type Vector = { x: number; y: number };
type Flight = ReturnType<typeof spiritFlight>;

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

export function createPortraitEffects(layer: HTMLElement, reduced: MediaQueryList, world: ReturnType<typeof createWorld>,
  liberate: (slot: Slot, flight: Flight, impulse: Vector) => void, atlas: HTMLImageElement, time = () => performance.now()) {
  // Word rotation guarantees one slot per author, including while Otto is away.
  let scarf: ReturnType<typeof attachScarf> | undefined;
  let wave: ReturnType<typeof startWave> | undefined;
  let spirit: ReturnType<typeof attachIronSpirit> | undefined;
  let shot: HTMLElement | undefined;
  let sunlight: Slot | undefined;
  let watch: ReturnType<typeof attachWatch> | undefined;
  let helmet: ReturnType<typeof attachHelmet> | undefined;
  let watchActive = !document.hidden;

  function endWave() {
    wave?.remove();
    wave = undefined;
  }

  function release(mode: 'blast' | 'melt', away: Vector) {
    if (spirit?.body.id !== 'iron-cage') return false;
    if (spirit.opening()) return true;
    const { slot } = spirit;
    // Gravity affects the liquid, never the heat front. A small lift
    // separates the white light from the falling metal.
    const impulse = mode === 'blast' ? away : { x: 0, y: -110 * spirit.body.scale };
    spirit.release(mode, away, reduced.matches, flight => liberate(slot, flight, impulse));
    return true;
  }

  function shine(finish = false) {
    if (!sunlight || spirit?.body.id !== 'iron-cage' || spirit.opening()) return;
    // Wait for either portrait's ordinary morph to finish before melting.
    if (!finish && [sunlight.node, spirit.slot.node].some(node => node.classList.contains('morphing'))) return;
    const sun = sunlight.body;
    release('melt', { x: spirit.body.x - sun.x, y: spirit.body.y - sun.y });
  }

  function track(slot: Slot) {
    if (slot.body.id === 'stahlhelm') {
      helmet?.remove();
      helmet = attachHelmet(slot, atlas, reduced);
      helmet.draw();
    }
    if (slot.body.id === 'pocket-watch') {
      watch?.remove();
      watch = attachWatch(slot, reduced);
      watch.sync(watchActive);
    }
    // Keep tracking the sun even when no cage is present, so either arrival
    // order (and later cages) can start the same directional melt.
    if (slot.body.id === 'sun') sunlight = slot;
    if (slot.body.id === 'iron-cage') {
      spirit?.remove();
      spirit = attachIronSpirit(slot, time);
      spirit.draw();
    }
    shine();
  }

  function forget(body: Body) {
    if (helmet?.body === body) {
      helmet.remove();
      helmet = undefined;
    }
    if (watch?.body === body) {
      watch.remove();
      watch = undefined;
    }
    if (sunlight?.body === body) sunlight = undefined;
    if (spirit?.body === body) {
      spirit.remove();
      spirit = undefined;
    }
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
        release('blast', { x: 0, y: 0 });
        node.animate([{ opacity: 1 }, { opacity: 0.25 }, { opacity: 1 }], 300);
      } else {
        wave = startWave(layer, slot, world, (target, impulse) =>
          target === spirit?.body && release('blast', impulse), time());
        wave.draw(time());
      }
    }
  }

  function fire({ node, body }: Slot) {
    shot?.remove();
    const beam = fireBeams(world, body, (target, direction) => {
      if (target === spirit?.body) release('melt', direction);
    });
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
    activate, track, forget,
    sync(active: boolean) {
      watchActive = active;
      watch?.sync(active);
    },
    opening: (b: Body) => b === spirit?.body && spirit.opening(),
    settling: () => !reduced.matches && (!!spirit || !!scarf?.moving() || !!helmet?.moving()),
    step(dt?: number) {
      if (!dt || reduced.matches) return;
      scarf?.step(dt);
      helmet?.step(dt);
      spirit?.step(dt);
    },
    draw() { scarf?.draw(); spirit?.draw(); helmet?.draw(); },
    pulse(now: number) {
      shine();
      spirit?.pulse(now);
      if (!wave) return false;
      if (wave.draw(now)) return true;
      endWave();
      return true; // Give the returning body a physics step.
    },
    reset() {
      // A hidden tab or a change to reduced motion can finish a pending morph.
      shine(true);
      endWave();
      shot?.remove();
      shot = undefined;
      scarf?.reset();
      helmet?.reset();
      helmet?.draw();
      spirit?.reset();
      watch?.refresh();
    }
  };
}
