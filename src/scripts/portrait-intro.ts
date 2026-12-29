import type { Slot } from './portrait-tiles';

// The jacket runs uphill through (540, 499) in the 914 × 1339 portrait.
// Keep the feet on that line, even when a wide crop cuts off its lower end.
const slope = 0.67;
const angle = -Math.atan(slope);

export function shoulderDrop(body: Slot['body'], photo: HTMLElement) {
  const image = photo.querySelector('img')!;
  let start = 0, seat = 0, elapsed = 0;
  const fall = 0.54, bounce = 0.16;

  function layout(width: number, height: number) {
    const scale = Math.max(width / 914, height / 1339);
    const [left, top] = getComputedStyle(image).objectPosition.split(' ').map(parseFloat);
    const x = 540 * scale + (width - 914 * scale) * left / 100;
    const y = 499 * scale + (height - 1339 * scale) * top / 100;
    const lift = Math.max(0, y + 16 - height);
    // Seat the bottom row of fur just inside the edge of the jacket.
    const feet = (58 - body.cy) * body.scale;
    body.angle = angle;
    body.x = x + lift / slope + feet * Math.sin(angle);
    seat = y - lift - feet * Math.cos(angle);
    start = body.radius;
    advance(0);
  }

  // Move the real pivot so a grab during the fall picks up exactly there.
  function advance(dt: number) {
    elapsed = Math.min(fall + bounce, elapsed + dt);
    const t = Math.min(1, elapsed / fall);
    const hop = Math.max(0, (elapsed - fall) / bounce);
    body.y = start + (seat - start) * t * t - 20 * hop * (1 - hop);
    return elapsed < fall + bounce;
  }

  return { layout, advance };
}
