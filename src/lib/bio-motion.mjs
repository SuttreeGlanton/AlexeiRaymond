import { dove, pessoa, rushdie, wordIdentity } from './bio-sprites.mjs';

// One clock for the whole portrait, including the authors' occasional tricks.
const flies = b => b.id === 'honey-bee' || b.id === 'bumblebee' || b.id === dove || b.id === 'greenfinch';
const turn = 2 * Math.PI;

export function chooseMotion(world, random = Math.random) {
  if (!world.drift || world.grab) return;
  const idle = world.bodies.filter(b => !b.absent && !b.dropLeft && !b.spin && Math.hypot(b.vx, b.vy) <= 3);
  if (!idle.length) return;
  // Give the authors one shared chance, independent of how many other tiles
  // are on screen. A moving or falling twin still rules out another split.
  const alone = b => !world.bodies.some(other => other !== b && wordIdentity(other.id) === wordIdentity(b.id));
  const authors = idle.filter(b => b.id === 'john-updike' || (b.id === pessoa && alone(b)));
  if (authors.length && random() < 0.75) {
    const body = authors[Math.floor(random() * authors.length)];
    return { body, kind: body.id === pessoa ? 'split' : 'flicker' };
  }
  const flyers = idle.filter(flies);
  const flight = flyers.length > 0 && random() < 0.3;
  if (!flight && !authors.length && random() < 0.3) {
    const body = idle.find(b => wordIdentity(b.id) === rushdie && alone(b));
    if (body) return { body, kind: 'split' };
  }
  const pool = flight ? flyers : idle;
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

export function createBioMotion(world, { wake, split, flicker }, clock = globalThis, random = Math.random) {
  let enabled = false;
  let timer, current;

  function schedule() {
    if (!enabled || timer !== undefined || current) return;
    timer = clock.setTimeout(() => {
      timer = undefined;
      current = chooseMotion(world, random);
      if (!current) return schedule();
      const { body, kind } = current;
      if (kind === 'split') {
        current = undefined;
        split(body);
        schedule();
      } else if (kind === 'flicker') {
        // Keep the clock occupied, but let the browser handle the tile changes.
        const animation = current.animation = flicker(body);
        animation.onfinish = () => cancel(body);
      } else wake();
    }, 5000 + random() * 7000);
  }

  function sync(visible) {
    enabled = visible && world.drift && !world.grab && world.bodies.length > 0;
    if (enabled) schedule();
    else {
      if (timer !== undefined) clock.clearTimeout(timer);
      current?.animation?.cancel();
      timer = current = undefined;
    }
  }

  function cancel(body) {
    if (current && current.body === body) {
      current.animation?.cancel();
      current = undefined;
      schedule();
    }
  }

  function step(dt) {
    if (!current || current.animation) return world.step(dt);
    advanceMotion(current, dt);
    const moving = world.step(dt, current);
    if (current.hit || current.elapsed >= current.duration) cancel(current.body);
    return moving || !!current;
  }

  return {
    sync, cancel, step,
    get stepSize() {
      return current && !current.animation ? Math.min(world.stepSize, 1 / 60) : world.stepSize;
    }
  };
}
