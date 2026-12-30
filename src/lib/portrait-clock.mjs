// A clock local to the sprite world. Wall time remains untouched; every
// existing morph/effect and pending idle-motion timer sees the same pause.
export function createPortraitClock(read = () => performance.now(), timers = globalThis) {
  let pausedAt;
  let offset = 0;
  let next = 0;
  const pending = new Map();

  function now(real = read()) {
    return (pausedAt ?? real) - offset;
  }

  function arm(id, task) {
    if (pausedAt !== undefined) return;
    const generation = ++task.generation;
    task.native = timers.setTimeout(() => {
      // A timer cleared/rearmed at a pause boundary cannot act twice.
      if (pausedAt !== undefined || pending.get(id) !== task || task.generation !== generation) return;
      pending.delete(id);
      task.callback();
    }, Math.max(0, task.deadline - now()));
  }

  function clear(id) {
    const task = pending.get(id);
    if (!task) return;
    pending.delete(id);
    timers.clearTimeout(task.native);
  }

  return {
    now,
    get frozen() { return pausedAt !== undefined; },
    setTimeout(callback, delay = 0) {
      const id = ++next;
      const task = { callback, deadline: now() + delay, native: undefined, generation: 0 };
      pending.set(id, task);
      arm(id, task);
      return id;
    },
    clearTimeout: clear,
    pause() {
      if (pausedAt !== undefined) return;
      pausedAt = read();
      for (const task of pending.values()) {
        ++task.generation;
        timers.clearTimeout(task.native);
      }
    },
    resume() {
      if (pausedAt === undefined) return;
      offset += read() - pausedAt;
      pausedAt = undefined;
      for (const [id, task] of pending) arm(id, task);
    }
  };
}
