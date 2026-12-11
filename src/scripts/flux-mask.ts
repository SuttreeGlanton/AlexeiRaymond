type Geometry = {
  left: number; top: number; width: number; height: number;
  tx: number; ty: number; nx: number; ny: number;
};

// Keep the union of each layer's lobe bounds. Only those pixels can
// transfer color. Reset before each frame, including after a long pause.
export class FluxMask {
  readonly values: Float32Array;
  left = Infinity;
  right = -1;
  top = Infinity;
  bottom = -1;

  constructor(size: number) {
    this.values = new Float32Array(size);
  }

  reset() {
    this.values.fill(0);
    this.left = this.top = Infinity;
    this.right = this.bottom = -1;
  }
}

export function paintLobe(s: Geometry, mask: FluxMask, x: number, y: number, rx: number, ry: number) {
  if (rx < 0.4 || ry < 0.4) return;
  const cx = x - s.left - 0.5, cy = y - s.top - 0.5;
  const reachX = 1.4 * Math.hypot(s.tx * rx, s.nx * ry);
  const reachY = 1.4 * Math.hypot(s.ty * rx, s.ny * ry);
  const left = Math.max(0, Math.ceil(cx - reachX));
  const right = Math.min(s.width - 1, Math.floor(cx + reachX));
  const top = Math.max(0, Math.ceil(cy - reachY));
  const bottom = Math.min(s.height - 1, Math.floor(cy + reachY));
  if (left > right || top > bottom) return;
  mask.left = Math.min(mask.left, left);
  mask.right = Math.max(mask.right, right);
  mask.top = Math.min(mask.top, top);
  mask.bottom = Math.max(mask.bottom, bottom);
  const du = s.tx / (rx * 1.4), dv = s.nx / (ry * 1.4);
  for (let row = top; row <= bottom; row++) {
    let u = (left - cx) * du + (row - cy) * s.ty / (rx * 1.4);
    let v = (left - cx) * dv + (row - cy) * s.ny / (ry * 1.4);
    for (let col = left, at = row * s.width + left; col <= right; col++, at++) {
      const field = 1 - u * u - v * v;
      if (field > 0) mask.values[at] += field * field;
      u += du;
      v += dv;
    }
  }
}

// Keep the original half-opacity contour. A wider transition gives
// thin streams more intermediate shades as they move between pixels.
// The film is narrower than a tongue, so its slope is steeper.
const MIDPOINT = 0.19 + 0.5 / 9;
export function edgeAlpha(coverage: number, slope: number) {
  return Math.min(1, Math.max(0, 0.5 + (coverage - MIDPOINT) * slope));
}
