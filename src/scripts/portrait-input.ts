import { beginScoop, pocketWatch, type createRabbitHits } from '../lib/bio-sprites.mjs';
import { SPEED_MAX, type createWorld, type makeBody } from '../lib/critter-physics.mjs';
import { clamp } from '../lib/motion';

type Body = ReturnType<typeof makeBody>;
type Controls = {
  reduced: MediaQueryList;
  hits: ReturnType<typeof createRabbitHits>;
  canDouble(body: Body): boolean;
  frozen(): boolean;
  split(body: Body): void;
  toggleFlag(body: Body): void;
  cancelMotion(body: Body): void;
  releaseIntro(): void;
  wake(): void;
  settleOrWake(): void;
};

export function createPortraitInput(layer: HTMLElement, world: ReturnType<typeof createWorld>, controls: Controls) {
  const { reduced, hits, canDouble, split, toggleFlag, cancelMotion, wake, settleOrWake } = controls;
  let scoop: ReturnType<typeof beginScoop>;
  // A synthetic double-click after a double-tap can land on a newly split
  // brother under the finger. Remember the input across the whole layer.
  let touch = false;

  function cancelGrab(releaseCapture = false) {
    const pointer = world.grab?.pointer;
    world.grab = null;
    scoop = undefined;
    if (releaseCapture && pointer !== undefined) {
      // Release a second finger/mouse that was holding a sprite when time stopped.
      for (const button of layer.querySelectorAll('button')) {
        if (button.hasPointerCapture(pointer)) button.releasePointerCapture(pointer);
      }
    }
  }

  function bind(button: HTMLButtonElement, b: Body) {
    const point = (e: PointerEvent) => {
      const box = layer.getBoundingClientRect();
      return { x: clamp(e.clientX - box.left, 0, box.width), y: clamp(e.clientY - box.top, 0, box.height), t: e.timeStamp };
    };
    let trail: ReturnType<typeof point>[] = [];
    let tapStart: ReturnType<typeof point> | undefined;
    let lastTap = -Infinity;
    let watchTap: { pointer: number; touch: boolean; x: number; y: number; t: number } | undefined;
    const isWatch = () => b.id === pocketWatch;
    const blocked = () => controls.frozen() && !isWatch();
    button.addEventListener('contextmenu', (event) => event.preventDefault());
    button.addEventListener('dblclick', (e) => {
      // Touch already acted on pointerup. A synthetic dblclick would undo a shift.
      if (e.button === 0 && !touch && !blocked()) split(b);
    });
    function startGrab(e: PointerEvent, p: ReturnType<typeof point>) {
      controls.releaseIntro();
      toggleFlag(b);
      const dx = p.x - b.x, dy = p.y - b.y;
      trail = [p];
      const c = Math.cos(b.angle), s = Math.sin(b.angle);
      b.dropLeft = 0;
      world.grab = { body: b, pointer: e.pointerId, x: p.x, y: p.y, lx: c * dx + s * dy, ly: -s * dx + c * dy };
      scoop = beginScoop(world, b);
      wake();
    }
    button.addEventListener('pointerdown', (e) => {
      if (e.button !== 0 || b.absent || blocked()) return;
      touch = e.pointerType === 'touch';
      if (isWatch()) {
        // A time-control tap must not become a grab: waking the physics
        // with a grab would cancel an in-progress idle flicker before the
        // double-click can freeze the world. Start a grab only on motion.
        e.preventDefault();
        watchTap = { pointer: e.pointerId, touch, ...point(e) };
        button.setPointerCapture(e.pointerId);
        return;
      }
      if (world.grab || controls.frozen()) return;
      e.preventDefault();
      button.setPointerCapture(e.pointerId);
      const p = point(e);
      // A drag that caused a merge must not count as the first tap on its result.
      tapStart = touch && canDouble(b) ? p : undefined;
      startGrab(e, p);
    });
    button.addEventListener('pointermove', (e) => {
      if (watchTap?.pointer === e.pointerId) {
        const p = point(e);
        const start = watchTap;
        if (Math.hypot(p.x - start.x, p.y - start.y) < (start.touch ? 10 : 4)) return;
        watchTap = undefined;
        lastTap = -Infinity;
        if (world.grab) return;
        tapStart = undefined;
        startGrab(e, start);
      }
      if (blocked()) return;
      if (world.grab?.pointer !== e.pointerId || world.grab.body !== b) return;
      const p = point(e);
      if (tapStart && Math.hypot(p.x - tapStart.x, p.y - tapStart.y) > 10) tapStart = undefined;
      if (!controls.frozen() && (p.x !== world.grab.x || p.y !== world.grab.y)) hits.arm(b);
      world.grab.x = p.x;
      world.grab.y = p.y;
      trail = trail.filter(({ t }) => p.t - t < 90);
      trail.push(p);
    });
    const release = (e: PointerEvent) => {
      if (watchTap?.pointer === e.pointerId) {
        const start = watchTap;
        watchTap = undefined;
        const p = point(e);
        const tap = start.touch && e.type === 'pointerup' && p.t - start.t < 350 &&
          Math.hypot(p.x - start.x, p.y - start.y) <= 10;
        if (tap && p.t - lastTap < 350) {
          lastTap = -Infinity;
          split(b);
        } else lastTap = tap ? p.t : -Infinity;
        return;
      }
      if (blocked()) return;
      if (world.grab?.pointer !== e.pointerId || world.grab.body !== b) return;
      cancelGrab();
      const from = trail.find(({ t }) => e.timeStamp - t < 90);
      const p = point(e);
      const tap = tapStart && e.type === 'pointerup' && p.t - tapStart.t < 350 &&
        Math.hypot(p.x - tapStart.x, p.y - tapStart.y) <= 10;
      if (tap && p.t - lastTap < 350) {
        lastTap = -Infinity;
        split(b);
        return;
      }
      lastTap = tap ? p.t : -Infinity;
      let vx = 0, vy = 0;
      if (from && e.type === 'pointerup' && !reduced.matches) {
        const dt = Math.max(0.016, (p.t - from.t) / 1000);
        vx = (p.x - from.x) / dt;
        vy = (p.y - from.y) / dt;
      }
      const speed = Math.hypot(vx, vy);
      if (!controls.frozen()) {
        if (e.type !== 'pointerup') hits.disarm(b);
        else if (speed > 3) hits.arm(b);
      }
      if (speed > Math.hypot(b.vx, b.vy)) {
        const scale = Math.min(1, SPEED_MAX / speed);
        b.vx = vx * scale;
        b.vy = vy * scale;
      }
      settleOrWake();
    };
    for (const event of ['pointerup', 'pointercancel', 'lostpointercapture'] as const) button.addEventListener(event, release);
    // Firefox drops Shift from the button click synthesized by the keyboard.
    button.addEventListener('keydown', (e) => {
      if (blocked() || (!isWatch() && !e.shiftKey) || (e.key !== 'Enter' && e.key !== ' ') || !canDouble(b)) return;
      e.preventDefault();
      if (!e.repeat && !world.grab && !b.absent) split(b);
    });
    // Keyboard and assistive clicks toss the same object.
    button.addEventListener('click', (e) => {
      if (e.detail !== 0 || world.grab || b.absent || blocked()) return;
      if (isWatch()) return split(b);
      if (controls.frozen()) return;
      if (e.shiftKey && canDouble(b)) return split(b);
      controls.releaseIntro();
      cancelMotion(b);
      toggleFlag(b);
      b.dropLeft = 0;
      b.vx = b.x < world.width / 2 ? 340 : -340;
      b.vy = -690;
      b.spin = b.vx / 60;
      hits.arm(b);
      settleOrWake();
    });
  }

  function scooped() {
    if (!scoop?.()) return false;
    scoop = undefined;
    return true;
  }

  return { bind, cancelGrab, scooped };
}
