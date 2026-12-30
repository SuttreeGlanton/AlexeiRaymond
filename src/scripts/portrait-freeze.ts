import { pocketWatch } from '../lib/bio-sprites.mjs';
import type { Slot } from './portrait-tiles';

export function timeControl({ node }: Slot, frozen = false) {
  node.setAttribute('aria-pressed', String(frozen));
  node.setAttribute('aria-label', frozen ? 'Pocket watch: resume time' : 'Pocket watch: stop time');
  node.removeAttribute('title');
}

// Keep the watch accessible and the other buttons inert without replacing
// them. Commonplace, the biography and the heading own their own playheads.
export function createSpriteFreeze(layer: HTMLElement, slots: Slot[]) {
  const paused = new Set<Animation>();

  function announce(frozen: boolean) {
    document.body.classList.toggle('about-time-frozen', frozen);
    document.dispatchEvent(new CustomEvent('about-time-stop', { detail: frozen }));
  }

  return {
    pause(watch: Slot) {
      // CSS holds the repeating strips. Preserve in-flight Web Animations
      // separately so that resuming cannot override an offscreen CSS pause.
      for (const animation of layer.getAnimations({ subtree: true })) {
        if (animation instanceof CSSAnimation) continue;
        if (animation.playState !== 'running' && !animation.pending) continue;
        animation.pause();
        paused.add(animation);
      }
      layer.classList.add('time-frozen');
      for (const slot of slots) {
        if (slot !== watch) slot.node.setAttribute('aria-disabled', 'true');
      }
      timeControl(watch, true);
      announce(true);
    },
    resume() {
      layer.classList.remove('time-frozen');
      for (const animation of paused) {
        if (animation.playState === 'paused') animation.play();
      }
      paused.clear();
      for (const slot of slots) {
        slot.node.removeAttribute('aria-disabled');
        if (slot.body.id === pocketWatch) timeControl(slot);
      }
      announce(false);
    },
    reachable({ node }: Slot) {
      const rect = node.getBoundingClientRect();
      const bounds = layer.getBoundingClientRect();
      const width = document.documentElement.clientWidth;
      return rect.right > 0 && rect.left < width && bounds.left >= -1 && bounds.right <= width + 1;
    }
  };
}
