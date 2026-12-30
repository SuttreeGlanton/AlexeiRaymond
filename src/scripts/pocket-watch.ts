import { watchHands } from '../lib/pocket-watch.mjs';
import type { Slot } from './portrait-tiles';

// One tiny overlay moves with the original flingable button. It repaints at
// clock boundaries, not at physics frame rate; no timer survives eviction.
export function attachWatch(slot: Slot, reduced: MediaQueryList) {
  const canvas = document.createElement('canvas');
  canvas.className = 'pocket-watch-hands';
  canvas.width = canvas.height = 60;
  canvas.setAttribute('aria-hidden', 'true');
  const ctx = canvas.getContext('2d')!;
  slot.node.append(canvas);
  let timer = 0;
  let active = false;

  function refresh() {
    window.clearTimeout(timer);
    if (!active) return;
    const now = new Date();
    ctx.clearRect(0, 0, 60, 60);
    watchHands(now, (x, y, color) => {
      ctx.fillStyle = color;
      ctx.fillRect(x, y, 1, 1);
    }, !reduced.matches);
    // With reduced motion, omit the moving second hand but keep time to
    // the minute. In a hidden/off-screen tab, stop until visibility returns.
    const period = reduced.matches ? 60000 : 1000;
    timer = window.setTimeout(refresh, period - now.getTime() % period);
  }

  return {
    body: slot.body,
    refresh,
    sync(value: boolean) {
      active = value;
      refresh();
    },
    remove() {
      active = false;
      window.clearTimeout(timer);
      canvas.remove();
    }
  };
}
