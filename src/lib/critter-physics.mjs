// Fixed-step convex body solver adapted from Pixel Critters. Coordinates are
// CSS pixels relative to the portrait. Shapes and sprite cells share a 60px grid.
export const STEP = 1 / 240;
const ITER = 10;
const GRAVITY = 1500, FRICTION = 0.5, BOUNCE = 0.28, BOUNCE_MIN = 70;
const SLOP = 0.4, PUSH = 0.12, PUSH_MAX = 160, MARGIN = 2;
export const SPEED_MAX = 2600;
const SPIN_MAX = 22;
const TABLE_DRAG = 520, TABLE_SPIN_DRAG = 9, DAMPING = 0.8;
const DRIFT_SPEED = 2.8; // One 60px sprite width in about 21 seconds.
const REST_SPEED = 7, REST_SPIN = 0.12, REST_TIME = 0.45;
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

// index must be unique in the box and below 64: contact keys are built from it.
export function makeBody(info, index, mirrored = false, scale = 1) {
  // CSS scales around the unscaled atlas pivot. Only the offsets change.
  const local = info.shape.map(([x, y]) => [
    (mirrored ? -scale : scale) * (x - info.center[0]), scale * (y - info.center[1])
  ]);
  // A reflection reverses winding. Keep the normals pointing outwards.
  if (mirrored) local.reverse();
  let area = 0, inertia = 0, radius = 0;
  local.forEach((p, i) => {
    const q = local[(i + 1) % local.length];
    const k = p[0] * q[1] - p[1] * q[0];
    area += k / 2;
    inertia += k * (p[0] * p[0] + p[0] * q[0] + q[0] * q[0] + p[1] * p[1] + p[1] * q[1] + q[1] * q[1]) / 12;
    radius = Math.max(radius, Math.hypot(p[0], p[1]));
  });
  const body = {
    id: info.id, name: info.name, group: info.group, index, local, radius, scale, absent: false, drifts: true,
    mirrored, cx: mirrored ? 60 - info.center[0] : info.center[0], cy: info.center[1],
    x: 0, y: 0, angle: 0, vx: 0, vy: 0, spin: 0, dropLeft: 0,
    placedX: NaN, placedY: NaN, placedAngle: NaN, normalsDirty: true,
    mass: area, im: 1 / area, ii: 1 / inertia,
    pts: local.map(p => p.slice()), nor: local.map(() => [0, 0])
  };
  place(body);
  return body;
}

function place(b) {
  // A single moving sprite can keep the solver running for a whole frame.
  // The other hulls stay valid until their own position or rotation changes.
  if (b.x === b.placedX && b.y === b.placedY && b.angle === b.placedAngle) return;
  b.placedX = b.x;
  b.placedY = b.y;
  b.placedAngle = b.angle;
  b.normalsDirty = true;
  const c = Math.cos(b.angle), s = Math.sin(b.angle), n = b.local.length;
  for (let i = 0; i < n; i++) {
    const p = b.local[i];
    b.pts[i][0] = b.x + c * p[0] - s * p[1];
    b.pts[i][1] = b.y + s * p[0] + c * p[1];
  }
}

// Most moving bodies never need edge normals during a particular step.
// Compute them only when a nearby shape needs a separating-axis test.
function updateNormals(b) {
  const n = b.pts.length;
  for (let i = 0; i < n; i++) {
    const p = b.pts[i], q = b.pts[(i + 1) % n];
    const dx = q[0] - p[0], dy = q[1] - p[1], l = Math.hypot(dx, dy);
    b.nor[i][0] = dy / l; b.nor[i][1] = -dx / l;
  }
  b.normalsDirty = false;
}

// Largest gap from a face of a to the nearest corner of b. A single
// separating axis beyond the caller's limit is enough to rule out contact.
function gap(a, b, limit = Infinity) {
  if (a.normalsDirty) updateNormals(a);
  let best = -Infinity, face = 0;
  for (let i = 0; i < a.pts.length; i++) {
    const n = a.nor[i], p = a.pts[i];
    let low = Infinity;
    for (const q of b.pts) {
      low = Math.min(low, n[0] * (q[0] - p[0]) + n[1] * (q[1] - p[1]));
      if (low <= best) break;
    }
    if (low > best) { best = low; face = i; }
    if (best > limit) break;
  }
  return { sep: best, face };
}

function nearWall(b, wall, margin = 0) {
  const reach = b.radius + margin;
  return b.x <= wall.right + reach && b.y >= wall.top - reach && b.y <= wall.bottom + reach;
}

function clip(seg, nx, ny, off) {
  const d0 = nx * seg[0].x + ny * seg[0].y - off, d1 = nx * seg[1].x + ny * seg[1].y - off, out = [];
  if (d0 <= 0) out.push(seg[0]);
  if (d1 <= 0) out.push(seg[1]);
  if (d0 * d1 < 0) {
    const t = d0 / (d0 - d1);
    out.push({ x: seg[0].x + t * (seg[1].x - seg[0].x), y: seg[0].y + t * (seg[1].y - seg[0].y), id: (d0 > 0 ? seg[0] : seg[1]).id });
  }
  return out;
}

function collide(a, b, out) {
  const r = a.radius + b.radius + MARGIN, dx = b.x - a.x, dy = b.y - a.y;
  if (dx * dx + dy * dy > r * r) return;
  const ga = gap(a, b, MARGIN); if (ga.sep > MARGIN) return;
  const gb = gap(b, a, MARGIN); if (gb.sep > MARGIN) return;
  const flip = gb.sep > ga.sep + 0.3;
  const ref = flip ? b : a, inc = flip ? a : b, face = flip ? gb.face : ga.face;
  const n = ref.nor[face], p = ref.pts[face], q = ref.pts[(face + 1) % ref.pts.length];
  let k = 0, low = Infinity;
  inc.nor.forEach((m, i) => { const d = m[0] * n[0] + m[1] * n[1]; if (d < low) { low = d; k = i; } });
  const k2 = (k + 1) % inc.pts.length, tx = -n[1], ty = n[0];
  let seg = [{ x: inc.pts[k][0], y: inc.pts[k][1], id: k }, { x: inc.pts[k2][0], y: inc.pts[k2][1], id: k2 }];
  const s0 = tx * p[0] + ty * p[1], s1 = tx * q[0] + ty * q[1];
  seg = clip(seg, tx, ty, Math.max(s0, s1));
  if (seg.length === 2) seg = clip(seg, -tx, -ty, -Math.min(s0, s1));
  if (seg.length < 2) {
    // Corner against corner: the edge misses the face, so use the deepest corner instead.
    let deep = null, d = Infinity;
    for (const c of inc.pts) { const v = n[0] * c[0] + n[1] * c[1]; if (v < d) { d = v; deep = c; } }
    seg = [{ x: deep[0], y: deep[1], id: 2 }];
  }
  const lone = seg.length === 1 ? 2 : 0;
  seg.forEach((c, i) => {
    const sep = n[0] * (c.x - p[0]) + n[1] * (c.y - p[1]);
    if (sep > MARGIN) return;
    const sgn = flip ? -1 : 1;
    out.push(contact(a, b, c.x - n[0] * sep / 2, c.y - n[1] * sep / 2, n[0] * sgn, n[1] * sgn, sep,
      a.index * 4096 + b.index * 64 + (flip ? 32 : 0) + lone + i));
  });
}

// Normal points from a to b. a is null for a frame edge.
function contact(a, b, x, y, nx, ny, sep, key) {
  return { a, b, x, y, nx, ny, sep, key, pn: 0, pt: 0 };
}

function push(c, px, py) {
  const a = c.a, b = c.b;
  if (a) { a.vx -= px * a.im; a.vy -= py * a.im; a.spin -= a.ii * (c.ax * py - c.ay * px); }
  b.vx += px * b.im; b.vy += py * b.im; b.spin += b.ii * (c.bx * py - c.by * px);
}

function relative(c) {
  const a = c.a, b = c.b;
  let x = b.vx - b.spin * c.by, y = b.vy + b.spin * c.bx;
  if (a) { x -= a.vx - a.spin * c.ay; y -= a.vy + a.spin * c.ax; }
  c.rx = x; c.ry = y;
  return x * c.nx + y * c.ny;
}

// Each arrival gets a short fall of its own. Leave room for the rest
// of the slide, including in the shorter phone portrait.
export function beginDrop(b, height) {
  const distance = Math.max(0, height - 2 * b.radius) * [0.17, 0.11, 0.24][b.index % 3];
  b.dropLeft = Math.sqrt(2 * distance / GRAVITY);
}

export function createWorld() {
  /** @type {ReturnType<typeof makeBody>[]} */
  const bodies = [];
  /** @type {ReturnType<typeof textWalls>} */
  const walls = [];
  /** @typedef {{body: ReturnType<typeof makeBody>, pointer: number, x: number, y: number, lx: number, ly: number}} Grab */
  const w = {
    bodies, width: 0, height: 0, rounding: 0, walls, quiet: 0, drift: false,
    // At drift speed a 30 Hz step travels less than a tenth of a pixel.
    get stepSize() {
      return w.drift && !w.grab && bodies.every(coasting) ? 1 / 30 : STEP;
    },
    grab: /** @type {Grab | null} */ (null),
    resetContacts() { memory.clear(); w.quiet = 0; },
    // The solver also caches nearby pairs. A gap alone is not a collision.
    touching(a, b) {
      for (const c of memory.values()) {
        if (c.sep > 0 && c.pn <= 0) continue;
        if ((c.a === a && c.b === b) || (c.a === b && c.b === a)) return true;
      }
      return false;
    },
    step
  };
  const memory = new Map();

  function coasting(b) {
    return b.absent || (!b.dropLeft && !b.spin && Math.hypot(b.vx, b.vy) <= DRIFT_SPEED + 0.001);
  }

  /** @param {{body: ReturnType<typeof makeBody>, vx: number, vy: number, spin: number, hit: boolean, banking?: boolean}} [drive] */
  function step(h = STEP, drive) {
    for (const b of bodies) {
      if (b.absent) continue;
      if (w.grab?.body === b) b.dropLeft = 0;
      if (b.dropLeft > 0) {
        b.dropLeft = Math.max(0, b.dropLeft - h);
        b.vy += GRAVITY * h;
        b.spin *= 1 - 0.6 * h;
      } else {
        // Pixel Critters tabletop drag preserves the direction of a fling.
        const v = Math.hypot(b.vx, b.vy);
        // Keep the last direction without adding motion to a stationary body.
        const coast = w.drift && b.drifts && w.grab?.body !== b && v > 0.1 ? Math.min(v, DRIFT_SPEED) : 0;
        const keep = v > 0 ? Math.max(coast, v - (TABLE_DRAG + v * DAMPING) * h) / v : 0;
        b.vx *= keep;
        b.vy *= keep;
        b.spin = Math.sign(b.spin) * Math.max(0, Math.abs(b.spin) - TABLE_SPIN_DRAG * h);
      }
    }

    // A brief voluntary movement joins the real velocity for contact solving.
    // Keep it separate from the underlying drift unless an impact takes over.
    if (drive) {
      drive.body.vx += drive.vx;
      drive.body.vy += drive.vy;
      drive.body.spin += drive.spin;
    }
    const list = [];
    for (let i = 0; i < bodies.length; i++) {
      const b = bodies[i];
      if (b.absent) continue;
      for (let j = i + 1; j < bodies.length; j++) {
        if (!bodies[j].absent) collide(b, bodies[j], list);
      }
      // Let a wingtip slide along a fixed edge while turning away from it.
      // constrain() still clips the hull, and other sprites still interrupt.
      if (drive?.banking && drive.body === b) continue;
      for (const wall of w.walls) if (nearWall(b, wall, MARGIN)) collide(wall, b, list);
      // A bounding circle fully inside the frame cannot have an edge contact.
      if (Math.min(b.x, b.y, w.width - b.x, w.height - b.y) > b.radius + w.rounding + MARGIN) continue;
      b.pts.forEach((p, k) => {
        const key = -(b.index * 256 + k * 5 + 1);
        // Keep the hull inside the same rounded corners as the portrait.
        const r = w.rounding;
        const dx = p[0] - clamp(p[0], r, w.width - r);
        const dy = p[1] - clamp(p[1], r, w.height - r);
        if (dx && dy) {
          const length = Math.hypot(dx, dy);
          if (length > r - MARGIN) list.push(contact(null, b, p[0], p[1], -dx / length, -dy / length, r - length, key - 4));
          return;
        }
        if (p[1] > w.height - MARGIN) list.push(contact(null, b, p[0], p[1], 0, -1, w.height - p[1], key));
        if (p[1] < MARGIN) list.push(contact(null, b, p[0], p[1], 0, 1, p[1], key - 1));
        if (p[0] < MARGIN) list.push(contact(null, b, p[0], p[1], 1, 0, p[0], key - 2));
        if (p[0] > w.width - MARGIN) list.push(contact(null, b, p[0], p[1], -1, 0, w.width - p[0], key - 3));
      });
    }

    for (const c of list) {
      const a = c.a, b = c.b;
      // Gentle contacts redirect the glide without converting it into spin.
      c.glide = w.drift && !w.grab && coasting(b) && (!a || coasting(a));
      c.ax = a ? c.x - a.x : 0; c.ay = a ? c.y - a.y : 0;
      c.bx = c.x - b.x; c.by = c.y - b.y;
      if (c.glide) c.ax = c.ay = c.bx = c.by = 0;
      const im = (a ? a.im : 0) + b.im;
      const an = c.ax * c.ny - c.ay * c.nx, bn = c.bx * c.ny - c.by * c.nx;
      const at = c.ax * c.nx + c.ay * c.ny, bt = c.bx * c.nx + c.by * c.ny;
      c.mn = 1 / (im + (a ? a.ii * an * an : 0) + b.ii * bn * bn);
      c.mt = 1 / (im + (a ? a.ii * at * at : 0) + b.ii * bt * bt);
      c.bias = c.sep > 0 ? c.sep / h : Math.max(-PUSH_MAX, PUSH / h * Math.min(0, c.sep + SLOP));
      c.hit = relative(c);
      if (c.glide && c.hit < 0 && c.sep <= -c.hit * h) c.bias = Math.min(c.bias, c.hit);
    }
    for (const c of list) {
      const old = memory.get(c.key);
      if (old && old.nx * c.nx + old.ny * c.ny > 0.95) {
        c.pn = old.pn; c.pt = old.pt;
        push(c, c.nx * c.pn - c.ny * c.pt, c.ny * c.pn + c.nx * c.pt);
      }
    }

    const g = w.grab;
    if (g) prepareGrab(g, h);
    for (let it = 0; it < ITER && (g || list.length); it++) {
      if (g) solveGrab(g);
      for (const c of list) {
        relative(c);
        const vt = -c.rx * c.ny + c.ry * c.nx, max = c.glide ? 0 : FRICTION * c.pn;
        const pt = clamp(c.pt - vt * c.mt, -max, max), dt = pt - c.pt;
        c.pt = pt;
        push(c, -c.ny * dt, c.nx * dt);
        const vn = relative(c), pn = Math.max(0, c.pn - c.mn * (vn + c.bias)), dn = pn - c.pn;
        c.pn = pn;
        push(c, c.nx * dn, c.ny * dn);
      }
    }
    for (const c of list) {
      if (c.hit > -BOUNCE_MIN || c.pn === 0) continue;
      const pn = Math.max(0, c.pn - c.mn * (relative(c) + BOUNCE * c.hit)), dn = pn - c.pn;
      c.pn = pn;
      push(c, c.nx * dn, c.ny * dn);
    }
    memory.clear();
    for (const c of list) {
      memory.set(c.key, c);
      if (drive && c.pn > 0 && (c.a === drive.body || c.b === drive.body)) drive.hit = true;
    }

    let calm = !g;
    for (const b of bodies) {
      if (b.absent) continue;
      const v = Math.hypot(b.vx, b.vy);
      if (v > SPEED_MAX) { b.vx *= SPEED_MAX / v; b.vy *= SPEED_MAX / v; }
      b.spin = clamp(b.spin, -SPIN_MAX, SPIN_MAX);
      if (!w.drift && v < REST_SPEED * 2 && Math.abs(b.spin) < REST_SPIN * 2) { b.vx *= 0.985; b.vy *= 0.985; b.spin *= 0.985; }
      if (v > (w.drift ? 0.1 : REST_SPEED) || Math.abs(b.spin) > REST_SPIN || b.dropLeft) calm = false;
      b.x = clamp(b.x + b.vx * h, 0, w.width);
      b.y = clamp(b.y + b.vy * h, 0, w.height);
      b.angle += b.spin * h;
      constrain(w, b);
    }
    if (drive && !drive.hit) {
      drive.body.vx -= drive.vx;
      drive.body.vy -= drive.vy;
      drive.body.spin -= drive.spin;
    }
    w.quiet = calm ? w.quiet + h : 0;
    // Reduced motion runs to rest synchronously. Avoid another 0.45s of
    // identical steps once drag has brought every body to an exact stop.
    if (!w.drift && calm && bodies.every(b => !b.vx && !b.vy && !b.spin)) return false;
    return w.quiet < REST_TIME;   // false once everything is at rest
  }

  // A soft spring from the pointer to the point that was picked up.
  function prepareGrab(g, h) {
    const b = g.body, c = Math.cos(b.angle), s = Math.sin(b.angle);
    g.rx = c * g.lx - s * g.ly; g.ry = s * g.lx + c * g.ly;
    const om = 2 * Math.PI * 7, k = b.mass * om * om, d = 2 * b.mass * 0.9 * om;
    g.soft = 1 / (h * (d + h * k));
    const beta = h * k * g.soft;
    const k11 = b.im + b.ii * g.ry * g.ry + g.soft, k12 = -b.ii * g.rx * g.ry, k22 = b.im + b.ii * g.rx * g.rx + g.soft;
    const det = 1 / (k11 * k22 - k12 * k12);
    g.m = [k22 * det, -k12 * det, k11 * det];
    g.cx = (b.x + g.rx - g.x) * beta; g.cy = (b.y + g.ry - g.y) * beta;
    b.spin *= 1 - 5 * h;
    g.px = g.py = 0;
    g.max = b.mass * 90000 * h;
  }
  function solveGrab(g) {
    const b = g.body;
    const ex = b.vx - b.spin * g.ry + g.cx + g.soft * g.px, ey = b.vy + b.spin * g.rx + g.cy + g.soft * g.py;
    const ox = g.px, oy = g.py;
    g.px -= g.m[0] * ex + g.m[1] * ey; g.py -= g.m[1] * ex + g.m[2] * ey;
    const l = Math.hypot(g.px, g.py);
    if (l > g.max) { g.px *= g.max / l; g.py *= g.max / l; }
    const dx = g.px - ox, dy = g.py - oy;
    b.vx += dx * b.im; b.vy += dy * b.im; b.spin += b.ii * (g.rx * dy - g.ry * dx);
  }

  return w;
}

// Left-aligned text enters the photo from its left edge. Connect adjacent
// words and close only those gaps that cannot admit a tumbling sprite.
export function textWalls(rows, height) {
  const clearance = 76;
  const boxes = [];
  for (const row of rows) {
    const { top, bottom, right } = row;
    boxes.push({ top: top < clearance ? 0 : top, bottom: height - bottom < clearance ? height : bottom, right });
    for (const above of rows) {
      if (above.bottom < top && top - above.bottom < clearance) {
        boxes.push({ top: above.top, bottom, right: Math.min(above.right, right) });
      }
    }
  }
  // Drop contained rectangles so the solver sees a single flat face.
  return boxes.filter((box, i) => !boxes.some((other, j) =>
    other.top <= box.top && other.bottom >= box.bottom && other.right >= box.right &&
    (j < i || other.top < box.top || other.bottom > box.bottom || other.right > box.right)
  )).map(({ top, bottom, right }, i) => ({
    // Wall contacts always put the wall first. Reserve 0–63 for bodies.
    index: 64 + i, x: right / 2, y: (top + bottom) / 2, right, top, bottom,
    radius: Math.hypot(right, bottom - top) / 2,
    vx: 0, vy: 0, spin: 0, im: 0, ii: 0,
    pts: [[0, top], [right, top], [right, bottom], [0, bottom]],
    nor: [[0, -1], [1, 0], [0, 1], [-1, 0]]
  }));
}

// Even at the throw speed limit a corner can travel more than 10px in
// one step. Correct residual penetration along the shallowest normal.
function constrain(world, b) {
  const edge = b.radius + world.rounding;
  const nearFrame = Math.min(b.x, b.y, world.width - b.x, world.height - b.y) < edge;
  place(b);
  for (const wall of world.walls) {
    if (!nearWall(b, wall)) continue;
    const a = gap(wall, b, -SLOP);
    if (a.sep >= -SLOP) continue;
    const c = gap(b, wall, -SLOP);
    if (c.sep >= -SLOP) continue;
    const n = a.sep >= c.sep ? wall.nor[a.face] : b.nor[c.face];
    const distance = a.sep >= c.sep ? -a.sep : c.sep;
    b.x += n[0] * distance;
    b.y += n[1] * distance;
    place(b);
  }
  if (!nearFrame) return;
  const r = world.rounding;
  let x = 0, y = 0;
  for (const p of b.pts) {
    const dx = p[0] + x - clamp(p[0] + x, r, world.width - r);
    const dy = p[1] + y - clamp(p[1] + y, r, world.height - r);
    const length = Math.sqrt(dx * dx + dy * dy);
    if (length <= r + SLOP) continue;
    x -= dx * (1 - r / length);
    y -= dy * (1 - r / length);
  }
  b.x += x;
  b.y += y;
  if (x || y) place(b);
}

// Reflow or a new outline can put a body inside a wall between steps.
// Project deep overlaps back into open space before resuming the solver.
export function fitBody(world, b) {
  if (Math.min(b.x, b.y, world.width - b.x, world.height - b.y) < b.radius) {
    place(b);
    const xs = b.pts.map(p => p[0]), ys = b.pts.map(p => p[1]);
    b.x += Math.max(0, -Math.min(...xs)) - Math.max(0, Math.max(...xs) - world.width);
    b.y += Math.max(0, -Math.min(...ys)) - Math.max(0, Math.max(...ys) - world.height);
  }
  for (const wall of world.walls) {
    if (!nearWall(b, wall)) continue;
    place(b);
    if (gap(wall, b, -1).sep < -1 && gap(b, wall, -1).sep < -1) {
      b.x += wall.right - Math.min(...b.pts.map(p => p[0])) + 1;
    }
  }
  constrain(world, b);
}

// Find open space for a new arrival. Ring candidates are tested in
// distance order so a crowded spot need not displace a sprite across the photo.
export function placeOpen(world, b, x, y) {
  let best = -Infinity, bx = x, by = y;
  function accept(px, py) {
    b.x = px;
    b.y = py;
    fitBody(world, b);
    let clearance = Infinity;
    for (const other of world.bodies) {
      if (other === b || other.absent) continue;
      const reach = b.radius + other.radius + MARGIN, dx = b.x - other.x, dy = b.y - other.y;
      if (dx * dx + dy * dy >= reach * reach) continue;
      const sep = gap(b, other, MARGIN).sep;
      if (sep >= MARGIN) continue;
      clearance = Math.min(clearance, Math.max(sep, gap(other, b, MARGIN).sep));
      // More obstacles can only reduce clearance.
      if (clearance <= best) return false;
    }
    if (clearance > best) { best = clearance; bx = b.x; by = b.y; }
    return clearance >= MARGIN;
  }
  if (accept(x, y)) return;
  for (let radius = 16; radius < Math.hypot(world.width, world.height); radius += 16) {
    const steps = Math.ceil(2 * Math.PI * radius / 20);
    for (let i = 0; i < steps; i++) {
      const angle = 2 * Math.PI * i / steps;
      const px = x + radius * Math.cos(angle), py = y + radius * Math.sin(angle);
      if (px < 0 || py < 0 || px > world.width || py > world.height) continue;
      if (accept(px, py)) return;
    }
  }
  b.x = bx;
  b.y = by;
  place(b);
}

// Start a split clear of walls and other sprites. In a crowd the nearest
// openings may be diagonal, so push along the actual line between the two.
export function separatePair(world, a, b, mirror = false) {
  const half = (a.radius + b.radius + MARGIN) / 2;
  const x = clamp(a.x, a.radius + half, world.width - b.radius - half);
  const y = a.y;
  // A reflected portrait faces its original, including any tilt at the split.
  const side = mirror && !a.mirrored ? -1 : 1;
  b.angle = mirror ? -a.angle : a.angle;
  placeOpen(world, a, x - side * half, y);
  placeOpen(world, b, x + side * half, y);
  const direction = Math.atan2(b.y - a.y, b.x - a.x);
  a.dropLeft = b.dropLeft = 0;
  b.vx = 145 * Math.cos(direction);
  b.vy = 145 * Math.sin(direction);
  a.vx = -b.vx;
  a.vy = -b.vy;
  a.spin = -1.6 * side;
  b.spin = 1.6 * side;
}

// Aim for three corners of a small triangle, then launch outwards from the
// actual openings. This also works beside the text and in a crowded corner.
export function separateTrio(world, trio) {
  const reach = Math.max(...trio.map(b => b.radius));
  const space = 2 * reach + MARGIN;
  const x = clamp(trio[0].x, reach + space / 2, world.width - reach - space / 2);
  const y = clamp(trio[0].y, reach + 0.6 * space, world.height - reach - 0.3 * space);
  trio.forEach((body, i) => {
    body.dropLeft = 0;
    body.angle = 0;
    placeOpen(world, body, x + (i - 1) * space / 2, y + (i === 1 ? -0.6 : 0.3) * space);
  });
  const cx = trio.reduce((sum, b) => sum + b.x, 0) / 3;
  const cy = trio.reduce((sum, b) => sum + b.y, 0) / 3;
  for (const body of trio) {
    const direction = Math.atan2(body.y - cy, body.x - cx);
    body.vx = 145 * Math.cos(direction);
    body.vy = 145 * Math.sin(direction);
    body.spin = 1.6 * Math.cos(direction);
  }
}
