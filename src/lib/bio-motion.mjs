import { dove, pessoa, rushdie, tileMirrored, wordIdentity } from './bio-sprites.mjs';
import { makeBody } from './critter-physics.mjs';

const turn = 2 * Math.PI;
// Pitch above the leftward horizontal in the unmirrored artwork, in degrees.
const pitch = new Map([
  ['honey-bee', 28], ['bumblebee', 0], [dove, 18], ['greenfinch', 30],
  ['rosy-maple-moth', 90], ['japanese-silkmoth', 25], ['deaths-head-hawkmoth', 90], ['red-admiral', 90]
]);

export function tileScale(id, compact) {
  const base = compact ? 0.9 : 1;
  // Match the median painted area of the other portraits, keeping the cloud at its own size.
  if (id === 'vladimir-mayakovsky') return base * 1.16;
  if (wordIdentity(id) === 'adam-curtis') return base * 65 / 60;
  const extra = id === 'rosy-maple-moth' || id === 'japanese-silkmoth' ? 0.1 : 0;
  return base + extra;
}

// Build the same body on arrival, transformation and layout changes.
export function makePortraitBody(sprite, index, mirrored, compact) {
  const body = makeBody(sprite, index, tileMirrored(sprite.id, mirrored), tileScale(sprite.id, compact));
  // Remember the author's original orientation for the return morph.
  body.mirrored = mirrored;
  body.drifts = !pitch.has(sprite.id);
  return body;
}

// Once per takeoff, look straight ahead first. If the frame or text blocks
// the route, try progressively wider turns and keep the longest open run.
function courseChange(world, body, heading, side) {
  const margin = body.radius + 3;
  let best = 0, longest = 0;
  for (const step of [0, 1, -1, 2, -2, 3, -3, 4]) {
    const bend = side * step * Math.PI / 4;
    const dx = Math.cos(heading + bend), dy = Math.sin(heading + bend);
    for (const d of [40, 70, 100]) {
      const x = body.x + d * dx, y = body.y + d * dy;
      if (Math.min(x, y, world.width - x, world.height - y) < margin ||
          world.walls.some(w => x < w.right + margin && y > w.top - margin && y < w.bottom + margin)) break;
      if (d === 100) return bend;
      if (d > longest) {
        best = bend;
        longest = d;
      }
    }
  }
  return best;
}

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
  const flyers = idle.filter(b => pitch.has(b.id));
  // Retain the 30% flight opportunity, and avoid overworking a lone
  // non-flyer when the rest of the portrait has wings.
  const flight = flyers.length > 0 && random() < Math.max(0.3, flyers.length / idle.length);
  if (!flight && !authors.length && random() < 0.3) {
    const body = idle.find(b => wordIdentity(b.id) === rushdie && alone(b));
    if (body) return { body, kind: 'split' };
  }
  const pool = flight ? flyers : idle.filter(b => !pitch.has(b.id));
  const body = pool[Math.floor(random() * pool.length)];
  const kind = flight ? 'flight' : ['spin', 'twitch', 'bob'][Math.floor(random() * 3)];
  const duration = flight ? 3.4 + random() : { spin: 3.2, twitch: 1, bob: 2.2 }[kind];
  const direction = random() < 0.5 ? -1 : 1;
  const tilt = flight ? pitch.get(body.id) * Math.PI / 180 : 0;
  const heading = body.angle + (body.mirrored ? -tilt : tilt - Math.PI);
  return {
    body, kind, duration, elapsed: 0, hit: false,
    direction, phase: random() * turn, heading, yaw: 0,
    bend: flight ? courseChange(world, body, heading, direction) : 0,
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
      // Turn the artwork and the collision hull with the path. Use the
      // midpoint heading so the nose leads even during a bank.
      const end = Math.min(1, m.elapsed / m.duration);
      const bank = Math.min(1, end / 0.34);
      m.banking = m.bend !== 0 && bank < 1;
      const yaw = m.bend * bank * bank * (3 - 2 * bank)
        + 0.3 * Math.sin(Math.PI * end) * Math.sin(turn * end + m.phase);
      const heading = m.heading + (m.yaw + yaw) / 2;
      m.spin = (yaw - m.yaw) / dt;
      m.yaw = yaw;
      const lift = Math.sin(Math.PI * t);
      const speed = lift * (40 + 6 * Math.cos(turn * t + m.phase)) * (m.bend ? bank : 1);
      m.vx = speed * Math.cos(heading);
      m.vy = speed * Math.sin(heading);
      break;
    }
  }
}

/** @param {{ setTimeout: (fn: () => void, delay: number) => any, clearTimeout: (id: any) => void }} [clock] */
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
