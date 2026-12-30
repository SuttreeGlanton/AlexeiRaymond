import { describeTile, flickerMs, flickerStep, morphFrame, resizeTile, splitMs, steps, swapMs } from '../lib/tile-morph.mjs';
import { rabbit, rushdie, tileMirrored, wordIdentity } from '../lib/bio-sprites.mjs';
import { cells, sheet, spriteFor, tileEffect, type Slot, type Sprite } from './portrait-tiles';

type Kind = 'swap' | 'split' | 'reunion' | 'flicker';
type Playback = { pixels: Uint32Array; cancel(): void; draw(now: number): void; onfinish?: () => void };

// Only the artwork changes. The button retains its pointer capture, motion,
// keyboard focus and collision identity throughout the transition.
export function createMorphs(atlas: HTMLImageElement, reduced: MediaQueryList, time = () => performance.now()) {
  const active = new Map<Slot, Playback>();
  const tiles = new Map<number, ReturnType<typeof describeTile>>();
  let source: CanvasRenderingContext2D | undefined;

  function read(sprite: Sprite, mirrored: boolean) {
    mirrored = tileMirrored(sprite.id, mirrored);
    const cell = sheet.indexOf(sprite);
    const key = 2 * cell + Number(mirrored);
    if (tiles.has(key)) return tiles.get(key)!;
    const { x, y, size } = cells[cell]!;
    if (!source) {
      const scratch = document.createElement('canvas');
      scratch.width = scratch.height = 60;
      source = scratch.getContext('2d', { willReadFrequently: true })!;
    }
    source.setTransform(mirrored ? -1 : 1, 0, 0, 1, mirrored ? size : 0, 0);
    source.clearRect(0, 0, size, size);
    source.drawImage(atlas, x, y, size, size, 0, 0, size, size);
    const data = source.getImageData(0, 0, size, size).data;
    const tile = describeTile(new Uint32Array(data.buffer));
    tiles.set(key, tile);
    return tile;
  }

  function play(slot: Slot, from: Sprite, to: Sprite, kind: Kind, mirrored: boolean) {
    const { node } = slot;
    // A quick reverse starts at the visible frame, even halfway through a twist.
    const previous = active.get(slot);
    const startTile = previous ? describeTile(previous.pixels) : read(from, mirrored);
    const endTile = read(to, slot.body.mirrored);
    const resolution = Math.max(startTile.size, endTile.size);
    const a = resizeTile(startTile, resolution), b = resizeTile(endTile, resolution);
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = a.size;
    canvas.className = 'tile-warp';
    canvas.setAttribute('aria-hidden', 'true');
    const ctx = canvas.getContext('2d')!;
    const frame = ctx.createImageData(a.size, a.size);
    const pixels = new Uint32Array(frame.data.buffer);
    const outgoing = tileEffect(from.id);
    const effect = outgoing ?? tileEffect(to.id);
    const initialOpacity = previous && effect
      ? Number(node.style.getPropertyValue('--effect-opacity')) : Number(!!outgoing);
    previous?.cancel();
    // Keep the strip playing through a fade, even if a second tap reversed it.
    if (effect) node.classList.add(effect);
    const start = time() + (kind === 'reunion' ? 170 : 0);
    const duration = kind === 'flicker' ? flickerMs : kind === 'split' ? splitMs :
      from.id.endsWith('-flag') ? 240 : swapMs;
    let last = -1;
    const playback: Playback = {
      pixels,
      cancel() {
        if (active.get(slot) !== playback) return;
        active.delete(slot);
        canvas.remove();
        node.classList.remove('morphing');
        if (outgoing) node.classList.remove(outgoing);
        if (effect) node.style.removeProperty('--effect-opacity');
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
        if (effect) {
          const t = step / steps;
          const opacity = outgoing ? initialOpacity * Math.max(0, 1 - 2 * t)
            : initialOpacity + (1 - initialOpacity) * Math.max(0, 2 * t - 1);
          node.style.setProperty('--effect-opacity', String(opacity));
        }
      }
    };
    active.set(slot, playback);
    playback.draw(start);
    node.classList.add('morphing');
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
