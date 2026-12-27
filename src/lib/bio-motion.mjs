// One clock for the whole portrait. Only the two bees have open wings.
const flies = b => b.id === 'honey-bee' || b.id === 'bumblebee';
const turn = 2 * Math.PI;

export function chooseMotion(world, random = Math.random) {
  if (!world.drift || world.grab) return;
  const idle = world.bodies.filter(b => !b.dropLeft && !b.spin && Math.hypot(b.vx, b.vy) <= 3);
  if (!idle.length) return;
  const bees = idle.filter(flies);
  const flight = bees.length > 0 && random() < 0.3;
  const pool = flight ? bees : idle;
  const body = pool[Math.floor(random() * pool.length)];
  const kind = flight ? 'flight' : ['spin', 'twitch', 'bob'][Math.floor(random() * 3)];
  const duration = flight ? 3.4 + random() : { spin: 3.2, twitch: 1, bob: 2.2 }[kind];
  return {
    body, kind, duration, elapsed: 0, hit: false,
    direction: random() < 0.5 ? -1 : 1, phase: random() * turn,
    across: body.x < world.width / 2 ? 1 : -1,
    vertical: body.y < world.height / 2 ? 1 : -1,
    vx: 0, vy: 0, spin: 0
  };
}

// Sample at the middle of each physics step. All speeds are per second.
export function advanceMotion(m, dt) {
  const t = Math.min(1, (m.elapsed + dt / 2) / m.duration);
  m.elapsed += dt;
  switch (m.kind) {
    case 'spin':
      // Ease through one revolution, returning to the original heading.
      m.spin = m.direction * turn / m.duration * (1 - Math.cos(turn * t));
      break;
    case 'twitch':
      m.vx = m.direction * 86 * Math.sin(turn * 3 * t) * (1 - t) ** 2;
      m.spin = -m.vx / 40;
      break;
    case 'bob':
      m.vy = m.vertical * 40 * Math.sin(turn * 3 * t);
      break;
    case 'flight': {
      const lift = Math.sin(Math.PI * t);
      m.vx = m.across * lift * (38 + 12 * Math.cos(turn * t + m.phase));
      m.vy = lift * (16 * m.vertical + 30 * Math.sin(turn * 2 * t + m.phase));
      break;
    }
  }
}

export function createBioMotion(world, wake, clock = globalThis, random = Math.random) {
  let enabled = false;
  let timer, current;

  function schedule() {
    if (!enabled || timer !== undefined || current) return;
    timer = clock.setTimeout(() => {
      timer = undefined;
      current = chooseMotion(world, random);
      if (current) wake();
      else schedule();
    }, 5000 + random() * 7000);
  }

  function sync(visible) {
    enabled = visible && world.drift && !world.grab && world.bodies.length > 0;
    if (enabled) schedule();
    else {
      if (timer !== undefined) clock.clearTimeout(timer);
      timer = current = undefined;
    }
  }

  function cancel(body) {
    if (current && current.body === body) {
      current = undefined;
      schedule();
    }
  }

  function step(dt) {
    if (!current) return world.step(dt);
    advanceMotion(current, dt);
    const moving = world.step(dt, current);
    if (current.hit || current.elapsed >= current.duration) cancel(current.body);
    return moving || !!current;
  }

  return {
    sync, cancel, step,
    get stepSize() {
      return current ? Math.min(world.stepSize, 1 / 60) : world.stepSize;
    }
  };
}
