import { describeTile, flickerMs, flickerStep, morphFrame, side, splitMs, steps, swapMs } from '../lib/tile-morph.mjs';
import { rabbit, rushdie, wordIdentity } from '../lib/bio-sprites.mjs';
import { sheet, spriteFor, type Slot, type Sprite } from './portrait-tiles';

type Kind = 'swap' | 'split' | 'reunion' | 'flicker';
type Playback = { pixels: Uint32Array; cancel(): void; draw(now: number): void; onfinish?: () => void };

// Only the artwork changes. The button retains its pointer capture, motion,
// keyboard focus and collision identity throughout the transition.
export function createMorphs(atlas: HTMLImageElement, reduced: MediaQueryList) {
  const active = new Map<Slot, Playback>();
  const tiles = new Map<number, ReturnType<typeof describeTile>>();
  let source: CanvasRenderingContext2D | undefined;

  function read(sprite: Sprite, mirrored: boolean) {
    const cell = sheet.indexOf(sprite);
    const key = 2 * cell + Number(mirrored);
    if (tiles.has(key)) return tiles.get(key)!;
    if (!source) {
      const scratch = document.createElement('canvas');
      scratch.width = scratch.height = side;
      source = scratch.getContext('2d', { willReadFrequently: true })!;
    }
    source.setTransform(mirrored ? -1 : 1, 0, 0, 1, mirrored ? side : 0, 0);
    source.clearRect(0, 0, side, side);
    source.drawImage(atlas, cell % 5 * side, Math.floor(cell / 5) * side, side, side, 0, 0, side, side);
    const data = source.getImageData(0, 0, side, side).data;
    const tile = describeTile(new Uint32Array(data.buffer));
    tiles.set(key, tile);
    return tile;
  }

  function play(slot: Slot, from: Sprite, to: Sprite, kind: Kind, mirrored: boolean) {
    const { node } = slot;
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = side;
    canvas.className = 'tile-warp';
    canvas.setAttribute('aria-hidden', 'true');
    const ctx = canvas.getContext('2d')!;
    const frame = ctx.createImageData(side, side);
    const pixels = new Uint32Array(frame.data.buffer);
    // A quick reverse starts at the visible frame, even halfway through a twist.
    const previous = active.get(slot);
    const a = previous ? describeTile(previous.pixels) : read(from, mirrored);
    const sun = from.id === 'sun' || to.id === 'sun';
    const initialLight = previous && sun ? Number(node.style.getPropertyValue('--sun-light')) : Number(from.id === 'sun');
    previous?.cancel();
    const b = read(to, slot.body.mirrored);
    const start = performance.now() + (kind === 'reunion' ? 170 : 0);
    const duration = kind === 'flicker' ? flickerMs : kind === 'split' ? splitMs :
      from.id.endsWith('-flag') ? 240 : swapMs;
    let last = -1;
    const playback: Playback = {
      pixels,
      cancel() {
        if (active.get(slot) !== playback) return;
        active.delete(slot);
        canvas.remove();
        node.classList.remove('morphing', 'afterglow');
        if (sun) node.style.removeProperty('--sun-light');
      },
      draw(now) {
        const elapsed = Math.max(0, now - start);
        if (elapsed >= duration) {
          playback.cancel();
          playback.onfinish?.();
          return;
        }
        const step = kind === 'flicker' ? flickerStep(elapsed) : Math.round(steps * elapsed / duration);
        if (step === last) return;
        last = step;
        morphFrame(pixels, a, b, step);
        ctx.putImageData(frame, 0, 0);
        if (sun) {
          const t = step / steps;
          const light = to.id === 'sun' ? initialLight + (1 - initialLight) * Math.max(0, 2 * t - 1)
            : initialLight * Math.max(0, 1 - 2 * t);
          node.style.setProperty('--sun-light', String(light));
        }
      }
    };
    active.set(slot, playback);
    playback.draw(start);
    node.classList.add('morphing');
    if (from.id === 'sun') node.classList.add('afterglow');
    node.append(canvas);
    return playback;
  }

  return {
    change(slot: Slot, from: Sprite, kind: Kind = 'swap', mirrored = slot.body.mirrored) {
      if (reduced.matches || from === slot.tile || wordIdentity(from.id) === rushdie) return;
      play(slot, from, slot.tile, kind, mirrored);
    },
    flicker(slot: Slot) {
      return play(slot, slot.tile, spriteFor(rabbit), 'flicker', slot.body.mirrored);
    },
    forget(slot: Slot) { active.get(slot)?.cancel(); },
    reset() { for (const effect of active.values()) effect.cancel(); },
    pulse(now: number) {
      if (!active.size) return false;
      for (const effect of active.values()) effect.draw(now);
      return active.size > 0;
    }
  };
}
