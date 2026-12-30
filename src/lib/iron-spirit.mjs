import { freedSpirit } from './bio-sprites.mjs';

// The spirit is a particle with its own world velocity, while its finite
// silhouette lives inside the cage's 60px coordinates. Its collision limits
// keep the luminous core away from the iron walls and floor.
export const spiritBounds = Object.freeze({ left: 22, right: 37, top: 30, bottom: 42 });
// A released spirit has a real compact body, while the transparent corona
// remains visual decoration. The virtual tile uses no atlas cell.
export const freedSpiritInfo = {
  id: freedSpirit, name: 'Freed spirit', group: null, center: [30, 30],
  shape: [[25, 20], [35, 20], [40, 25], [40, 35], [35, 40], [25, 40], [20, 35], [20, 25]]
};
const home = { x: 26.5, y: 36.5 };
const clamp = (value, min, max) => Math.min(max, Math.max(min, value));

/** @typedef {{ x: number, y: number, cx: number, cy: number, angle: number, scale: number }} CagePose */
/** @param {CagePose} b */
function pose(b) {
  return { x: b.x, y: b.y, cx: b.cx, cy: b.cy, angle: b.angle, scale: b.scale };
}

/** @param {CagePose} frame */
function toWorld(frame, x, y) {
  const dx = (x - frame.cx) * frame.scale, dy = (y - frame.cy) * frame.scale;
  const c = Math.cos(frame.angle), s = Math.sin(frame.angle);
  return { x: frame.x + c * dx - s * dy, y: frame.y + s * dx + c * dy };
}

/** @param {CagePose} frame */
function toLocal(frame, x, y) {
  const dx = (x - frame.x) / frame.scale, dy = (y - frame.y) / frame.scale;
  const c = Math.cos(frame.angle), s = Math.sin(frame.angle);
  return { x: frame.cx + c * dx + s * dy, y: frame.cy - s * dx + c * dy };
}

// Preserve the exact visible position and momentum when the bars disappear.
export function spiritFlight(spirit, body) {
  return { ...toWorld(body, spirit.x, spirit.y), vx: spirit.vx, vy: spirit.vy };
}

/** @param {CagePose} body */
export function makeSpirit(body) {
  return { ...home, vx: 0, vy: 0, age: 0, pose: pose(body), hits: 0 };
}

/**
 * Integrate using the actual cage poses, rather than the cage's decorative
 * rotation or a canned animation. Impacts reflect velocity relative to the
 * moving wall, so a throw, grab or spin sets the spirit in motion independently.
 * @param {ReturnType<typeof makeSpirit>} spirit
 * @param {CagePose} body
 * @param {number} dt
 */
export function advanceSpirit(spirit, body, dt) {
  if (!(dt > 0)) return;
  const before = spirit.pose, after = pose(body);
  const start = toWorld(before, spirit.x, spirit.y);
  const carried = toWorld(after, spirit.x, spirit.y);
  const target = toWorld(after, home.x, home.y);
  const wx = (carried.x - start.x) / dt, wy = (carried.y - start.y) / dt;
  const c = Math.cos(after.angle), s = Math.sin(after.angle);
  spirit.age += dt;
  // Gentle, independent buoyancy keeps the captive moving when the cage rests.
  const flutterX = 8 * Math.sin(spirit.age * 1.8), flutterY = 8 * Math.cos(spirit.age * 2.3);
  spirit.vx += ((target.x - start.x) * 2.7 + (wx - spirit.vx) * 1.2 +
    (flutterX * c - flutterY * s) * after.scale) * dt;
  spirit.vy += ((target.y - start.y) * 2.7 + (wy - spirit.vy) * 1.2 +
    (flutterX * s + flutterY * c) * after.scale) * dt;

  const next = toLocal(after, start.x + spirit.vx * dt, start.y + spirit.vy * dt);
  const x = clamp(next.x, spiritBounds.left, spiritBounds.right);
  const y = clamp(next.y, spiritBounds.top, spiritBounds.bottom);
  if (x !== next.x || y !== next.y) {
    // Velocity of this particular wall point includes the cage's rotation.
    const oldWall = toWorld(before, x, y), wall = toWorld(after, x, y);
    const wallX = (wall.x - oldWall.x) / dt, wallY = (wall.y - oldWall.y) / dt;
    const dx = (spirit.vx - wallX) / after.scale, dy = (spirit.vy - wallY) / after.scale;
    let vx = dx * c + dy * s, vy = -dx * s + dy * c;
    const reflect = (v, low) => (low ? Math.abs(v) : -Math.abs(v)) * 0.63;
    if (x !== next.x) vx = reflect(vx, x === spiritBounds.left);
    if (y !== next.y) vy = reflect(vy, y === spiritBounds.top);
    const speed = Math.hypot(vx, vy);
    if (speed > 75) { vx *= 75 / speed; vy *= 75 / speed; }
    spirit.vx = wallX + (vx * c - vy * s) * after.scale;
    spirit.vy = wallY + (vx * s + vy * c) * after.scale;
    spirit.hits++;
  }
  spirit.x = x;
  spirit.y = y;
  spirit.pose = after;
}
