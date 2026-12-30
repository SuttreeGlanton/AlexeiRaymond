// The two straps from the original 60px Stahlhelm tile. Each root row is
// retained on the shell, so the freely swinging leather starts under its pin.
// Half-open row spans isolate the original shading, outline and buckle.
export const helmetStraps = [
  { pin: [20.5, 41.5], tip: [22.5, 54.5], top: 41, spans: [
    [19, 23], [18, 22], [18, 22], [18, 22], [18, 22], [19, 22],
    [19, 23], [19, 23], [19, 23], [20, 24], [20, 25], [20, 25], [20, 25], [20, 25]
  ] },
  { pin: [42.5, 46.5], tip: [40.5, 52.5], top: 46, spans: [
    [40, 45], [40, 45], [39, 44], [39, 44], [39, 43], [39, 43], [39, 43]
  ] }
];

export function helmetPoint(body, [u, v]) {
  const x = ((body.mirrored ? 60 - u : u) - body.cx) * body.scale;
  const y = (v - body.cy) * body.scale;
  const c = Math.cos(body.angle), s = Math.sin(body.angle);
  return { x: body.x + x * c - y * s, y: body.y + x * s + y * c };
}

const strapLength = ({ pin, tip }) => Math.hypot(tip[0] - pin[0], tip[1] - pin[1]);

// Keep the original orientation on attachment; the next physics step starts
// each leather piece at the position and angle painted by the artist.
export function makeHelmetStraps(body) {
  return helmetStraps.map(spec => {
    const root = helmetPoint(body, spec.pin), end = helmetPoint(body, spec.tip);
    return { spec, root, x: end.x, y: end.y, px: end.x, py: end.y, h: 0 };
  });
}

// A constrained pendulum in portrait space, not in the spinning tile. Moving
// the pin by dragging, tossing or rotating the helmet carries the free end's
// inertia instead of rigidly turning it. A short substep keeps it stable at
// the solver's different drift cadences.
export function advanceHelmetStraps(straps, body, dt) {
  if (!(dt > 0)) return;
  const steps = Math.ceil(dt * 120), h = dt / steps;
  for (const strap of straps) {
    const pin = helmetPoint(body, strap.spec.pin);
    const dx = (pin.x - strap.root.x) / steps, dy = (pin.y - strap.root.y) / steps;
    const length = strapLength(strap.spec) * body.scale;
    for (let n = 0; n < steps; n++) {
      strap.root.x += dx;
      strap.root.y += dy;
      const elapsed = strap.h || h;
      const speed = Math.hypot(strap.x - strap.px, strap.y - strap.py) / elapsed;
      const drag = Math.exp(-5.5 * h) * h / elapsed * Math.min(1, 260 * body.scale / (speed || 1));
      const vx = (strap.x - strap.px) * drag, vy = (strap.y - strap.py) * drag;
      strap.px = strap.x;
      strap.py = strap.y;
      strap.h = h;
      // Use the same direction of gravity as Strand's scarf.
      strap.x += vx;
      strap.y += vy + 480 * body.scale * h * h;
      const ux = strap.x - strap.root.x, uy = strap.y - strap.root.y;
      const distance = Math.hypot(ux, uy);
      if (!distance) {
        strap.x = strap.root.x;
        strap.y = strap.root.y + length;
      } else {
        strap.x = strap.root.x + ux / distance * length;
        strap.y = strap.root.y + uy / distance * length;
      }
    }
    // Don't accumulate rounding error over many spins.
    strap.root = pin;
  }
}

export function helmetStrapsMoving(straps, body) {
  return straps.some(p => {
    // Continue sleeping only when the pendulum is nearly vertical and slow.
    const length = strapLength(p.spec) * body.scale;
    const dx = p.x - p.root.x, dy = p.y - p.root.y;
    const speed = Math.hypot(p.x - p.px, p.y - p.py) / (p.h || 1);
    return Math.abs(dx) > 0.2 * body.scale || dy < length - 0.2 * body.scale || speed > 2 * body.scale;
  });
}

// Convert the world-space direction back into the unmirrored atlas grid. The
// button's own transform supplies rotation, reflection and scale at paint.
export function helmetStrapAngle(strap, body) {
  const dx = strap.x - strap.root.x, dy = strap.y - strap.root.y;
  const c = Math.cos(body.angle), s = Math.sin(body.angle);
  const x = (dx * c + dy * s) * (body.mirrored ? -1 : 1);
  const y = -dx * s + dy * c;
  const { pin, tip } = strap.spec;
  return Math.atan2(y, x) - Math.atan2(tip[1] - pin[1], tip[0] - pin[0]);
}

// Remove only the free rows; the retained pin rows reproduce the atlas when
// a strap is at its painted angle, even at reduced-motion settings.
export function cutHelmetStraps(pixels) {
  for (const { top, spans } of helmetStraps) {
    for (let row = 1; row < spans.length; row++) {
      const [left, right] = spans[row];
      for (let x = left; x < right; x++) pixels[4 * ((top + row) * 60 + x) + 3] = 0;
    }
  }
}

// Inverse-map destination pixel centres into the original leather rows. No
// interpolation or antialiased edges: the buckle remains genuine pixel art.
export function paintHelmetStrap(spec, angle, put) {
  const [px, py] = spec.pin, c = Math.cos(angle), s = Math.sin(angle);
  const r = Math.ceil(strapLength(spec) + 4);
  for (let y = Math.floor(py - r); y < Math.ceil(py + r); y++) {
    for (let x = Math.floor(px - r); x < Math.ceil(px + r); x++) {
      const dx = x + 0.5 - px, dy = y + 0.5 - py;
      const sx = Math.floor(px + dx * c + dy * s), sy = Math.floor(py - dx * s + dy * c);
      const span = spec.spans[sy - spec.top];
      if (span && sx >= span[0] && sx < span[1]) put(x, y, sx, sy);
    }
  }
}
