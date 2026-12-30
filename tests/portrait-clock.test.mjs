import test from 'node:test';
import assert from 'node:assert/strict';
import { createPortraitClock } from '../src/lib/portrait-clock.mjs';
import { createBioMotion } from '../src/lib/bio-motion.mjs';

function fakeTime() {
  let now = 100, next = 0;
  const tasks = new Map();
  const timers = {
    setTimeout(fn, delay) {
      const id = ++next;
      tasks.set(id, { fn, at: now + delay });
      return id;
    },
    clearTimeout(id) { tasks.delete(id); }
  };
  return {
    clock: createPortraitClock(() => now, timers),
    tasks,
    advance(delta) {
      const end = now + delta;
      for (;;) {
        const task = [...tasks].sort((a, b) => a[1].at - b[1].at)[0];
        if (!task || task[1].at > end) break;
        now = task[1].at;
        tasks.delete(task[0]);
        task[1].fn();
      }
      now = end;
    }
  };
}

test('the sprite clock and every effect deadline exclude a frozen interval', () => {
  const { clock, advance } = fakeTime();
  const start = clock.now();
  advance(120);
  clock.pause();
  assert.equal(clock.frozen, true);
  advance(8000);
  assert.equal(clock.now() - start, 120);
  clock.pause(); // idempotent
  clock.resume();
  assert.equal(clock.frozen, false);
  assert.equal(clock.now() - start, 120);
  advance(30);
  assert.equal(clock.now() - start, 150);
  clock.pause();
  advance(1000);
  clock.resume();
  assert.equal(clock.now() - start, 150);
});

test('a paused timer retains remaining delay, even after repeated freezes, and cancellation works', () => {
  const { clock, tasks, advance } = fakeTime();
  let calls = 0;
  clock.setTimeout(() => calls++, 500);
  advance(200);
  const stale = [...tasks.values()][0].fn;
  clock.pause();
  assert.equal(tasks.size, 0);
  const canceled = clock.setTimeout(() => assert.fail('canceled timer ran'), 1);
  clock.clearTimeout(canceled);
  advance(8000);
  clock.resume();
  stale(); // a native callback queued before pause may not run early
  advance(100);
  clock.pause();
  advance(1000);
  clock.resume();
  advance(199);
  assert.equal(calls, 0);
  advance(1);
  assert.equal(calls, 1);
  advance(10000);
  assert.equal(calls, 1);
});

test('a running idle flicker is not canceled by freeze and a pending idle roll waits', () => {
  const { clock, advance } = fakeTime();
  const world = {
    drift: true, bodies: [{ id: 'john-updike', vx: 0, vy: 0 }], step: () => false
  };
  let flickers = 0, cancels = 0;
  const animation = { cancel: () => cancels++ };
  const motion = createBioMotion(world, {
    wake() {},
    split() { assert.fail('unexpected split'); },
    flicker() { flickers++; return animation; }
  }, clock, () => 0);
  motion.sync(true);
  advance(4000);
  clock.pause();
  advance(10000);
  assert.equal(flickers, 0);
  clock.resume();
  advance(1000);
  assert.equal(flickers, 1);
  clock.pause();
  advance(20000);
  assert.equal(cancels, 0);
  clock.resume();
  motion.sync(true);
  assert.equal(flickers, 1);
  assert.equal(cancels, 0);
  animation.onfinish();
  assert.equal(cancels, 1);
});
