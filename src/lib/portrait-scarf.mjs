// One pin in Strand's local 60px tile, all the loose links in portrait space.
// Keeping previous positions gives the cloth inertia without pushing the sprite.
export function scarfPin(b) {
  const x = ((b.mirrored ? 20 : 40) - b.cx) * b.scale, y = (52 - b.cy) * b.scale;
  const c = Math.cos(b.angle), s = Math.sin(b.angle);
  return { x: b.x + x * c - y * s, y: b.y + x * s + y * c };
}

export function makeScarf(b) {
  const pin = scarfPin(b);
  const step = 5 * b.scale;
  return Array.from({ length: 10 }, (_, i) => {
    const x = pin.x + (b.mirrored ? -1 : 1) * step * i * 0.8;
    const y = pin.y + step * i * 0.6;
    return { x, y, px: x, py: y, h: 0 };
  });
}

export function advanceScarf(points, b, dt) {
  const pin = scarfPin(b), root = points[0];
  const dx = pin.x - root.x, dy = pin.y - root.y;
  const length = 5 * b.scale;
  // Subdivide slow drift steps. Adjust velocity for changes of solver cadence.
  const steps = Math.ceil(dt * 120), h = dt / steps;
  const keep = Math.exp(-6 * h);
  for (let n = 0; n < steps; n++) {
    root.x += dx / steps;
    root.y += dy / steps;
    for (let i = 1; i < points.length; i++) {
      const p = points[i];
      // Limit the velocity carried into the next step after a fast yank.
      const speed = Math.hypot(p.x - p.px, p.y - p.py) / (p.h || h);
      const damping = keep * h / (p.h || h) * Math.min(1, 310 * b.scale / (speed || 1));
      const vx = (p.x - p.px) * damping;
      const vy = (p.y - p.py) * damping;
      p.px = p.x;
      p.py = p.y;
      p.h = h;
      p.x += vx;
      p.y += vy + 480 * b.scale * h * h;
    }
    for (let pass = 0; pass < 5; pass++) {
      for (let i = 1; i < points.length; i++) {
        const a = points[i - 1], p = points[i];
        const x = p.x - a.x, y = p.y - a.y;
        const error = 1 - length / (Math.hypot(x, y) || length);
        const move = i === 1 || pass === 4 ? 1 : 0.5;
        p.x -= x * error * move;
        p.y -= y * error * move;
        a.x += x * error * (1 - move);
        a.y += y * error * (1 - move);
      }
    }
  }
}
