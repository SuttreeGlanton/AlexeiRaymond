// All cage geometry uses the same native 60px tile as the portrait atlas.
// Back ironwork is painted first; the live spirit will pass in front of it,
// but the front ironwork is painted again over the spirit.
const side = 60;
const metal = ['#231d21', '#3b3437', '#575054', '#766c68', '#9b8e80', '#c0ad93'];
const rust = ['#5c4841', '#8b6b53'];

function pixelLayer() {
  const pixels = Array(side * side);
  return {
    set(x, y, color) {
      if (x >= 0 && x < side && y >= 0 && y < side) pixels[y * side + x] = color;
    },
    get entries() {
      return pixels.flatMap((color, i) => color ? [[i % side, Math.floor(i / side), color]] : []);
    }
  };
}

// Bresenham lines keep every rib and rail stepped on the source pixels.
function path(layer, points, color, width = 1) {
  for (let j = 1; j < points.length; j++) {
    let [x, y] = points[j - 1];
    const [tx, ty] = points[j];
    const dx = Math.abs(tx - x), dy = -Math.abs(ty - y);
    const sx = x < tx ? 1 : -1, sy = y < ty ? 1 : -1;
    let err = dx + dy;
    for (;;) {
      for (let i = 0; i < width; i++) layer.set(x + i, y, color);
      if (x === tx && y === ty) break;
      const e = 2 * err;
      if (e >= dy) { err += dy; x += sx; }
      if (e <= dx) { err += dx; y += sy; }
    }
  }
}

function offset(points, x, y = 0) {
  return points.map(([a, b]) => [a + x, b + y]);
}

function iron(layer, points, edge = metal[4], width = 3) {
  path(layer, points, metal[0], width);
  if (width > 1) path(layer, offset(points, 1), edge);
  if (width > 2) path(layer, offset(points, 2), metal[2]);
}

function ring(y, front = true) {
  const bend = front ? 1 : -1;
  return [[12, y], [17, y + bend * 2], [23, y + bend * 3], [36, y + bend * 3],
    [42, y + bend * 2], [47, y]];
}

export function cageLayers() {
  const back = pixelLayer(), front = pixelLayer();

  // Dull rear ribs and the reverse halves of the rings sit behind the spirit.
  for (const x of [18, 24, 32, 39, 45]) {
    path(back, [[29, 5], [x, 19], [x, 53]], metal[1], 2);
    path(back, [[30, 5], [x + 1, 19], [x + 1, 53]], metal[2]);
  }
  for (const y of [20, 31, 42, 53]) path(back, ring(y, false), metal[2], 2);

  // The stepped front dome and side bars define the cage silhouette.
  const ribs = [
    [[29, 5], [22, 7], [17, 11], [13, 16], [11, 22], [11, 53], [13, 56]],
    [[29, 5], [24, 9], [21, 14], [20, 20], [20, 55]],
    [[29, 5], [29, 11], [29, 19], [29, 57]],
    [[30, 5], [35, 9], [38, 15], [39, 21], [39, 55]],
    [[30, 5], [37, 7], [42, 11], [46, 16], [47, 22], [47, 53], [45, 56]]
  ];
  for (const [i, rib] of ribs.entries()) iron(front, rib, i < 3 ? metal[4] : metal[3]);

  // Slightly curved bands are dark underneath and lit along the upper ridge.
  for (const y of [20, 31, 42, 53]) {
    const line = ring(y);
    path(front, offset(line, 0, 1), metal[0], 2);
    path(front, line, metal[3], 2);
    path(front, offset(line, 1), metal[4]);
  }
  // The underside and feet complete the rounded cylindrical floor.
  path(front, [[12, 54], [14, 56], [20, 58], [39, 58], [46, 56], [48, 54]], metal[0], 2);
  path(front, [[14, 55], [20, 57], [39, 57], [46, 55]], metal[3]);
  path(front, [[20, 58], [39, 58]], metal[2]);

  // The hook and cap, with tiny rivets and flecks of old iron.
  path(front, [[28, 5], [28, 2], [29, 1], [31, 1], [32, 2], [32, 4], [30, 5]], metal[0]);
  path(front, [[29, 2], [30, 2], [31, 3], [30, 5]], metal[4]);
  path(front, [[27, 5], [32, 5]], metal[3], 2);
  path(front, [[28, 5], [32, 5]], metal[5]);
  for (const [x, y] of [[12, 21], [21, 23], [30, 23], [40, 22], [48, 20],
    [12, 32], [21, 34], [30, 34], [40, 33], [48, 31],
    [12, 43], [21, 45], [30, 45], [40, 44], [48, 42],
    [21, 55], [30, 56], [40, 55]]) {
    front.set(x, y, metal[0]);
    front.set(x, y - 1, metal[5]);
  }
  for (const [x, y, i] of [[12, 27, 1], [21, 29, 0], [30, 27, 0], [40, 26, 1],
    [48, 37, 0], [21, 39, 1], [30, 49, 1], [48, 50, 0], [13, 49, 0]]) {
    front.set(x, y, rust[i]);
  }
  return { back: back.entries, front: front.entries };
}
