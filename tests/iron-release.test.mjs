import test from 'node:test';
import assert from 'node:assert/strict';
import { cageLayers } from '../src/lib/iron-cage-art.mjs';
import { ironRelease } from '../src/lib/iron-release.mjs';

const layers = cageLayers();
const ink = new Set([...layers.back, ...layers.front].map(p => p[2]));
const poses = [0, Math.PI / 2, Math.PI, -0.71].flatMap(angle =>
  [false, true].map(mirrored => ({ angle, mirrored })));
const directions = [{ x: 1, y: 0 }, { x: -1, y: 0 }, { x: 0, y: 1 }, { x: 0, y: -1 }, { x: -3, y: 4 }];

function pixels(effect, frame) {
  const points = [];
  const plot = (x, y, color) => points.push({ x, y, color });
  effect.paint(frame, plot, plot);
  return points;
}

function project({ angle }, { x, y }) {
  const c = Math.cos(angle), s = Math.sin(angle);
  return p => ((p.x * c - p.y * s) * x + (p.x * s + p.y * c) * y) / Math.hypot(x, y);
}

const mean = numbers => numbers.reduce((sum, n) => sum + n, 0) / numbers.length;

test('both releases start with the exact two layers and leave no iron after a skipped frame', () => {
  for (const mode of ['blast', 'melt']) for (const mirrored of [false, true]) {
    const effect = ironRelease(mode, { angle: 0.48, mirrored }, { x: 1, y: 1 });
    const back = [], front = [];
    effect.paint(0, (...p) => back.push(p), (...p) => front.push(p));
    const reflect = ([x, y, color]) => [mirrored ? 59 - x : x, y, color];
    assert.deepEqual(back, layers.back.map(reflect));
    assert.deepEqual(front, layers.front.map(reflect));
    const mid = pixels(effect, effect.openFrame);
    assert.deepEqual(pixels(effect, effect.frames), []);
    assert.deepEqual(pixels(effect, effect.frames + 100), []);
    assert.deepEqual(pixels(effect, effect.openFrame), mid);
  }
});

test('the near face changes first from either side, above, below or diagonally', () => {
  for (const mode of ['blast', 'melt']) for (const pose of poses) for (const away of directions) {
    const effect = ironRelease(mode, pose, away);
    const axis = project(pose, away);
    const before = pixels(effect, 0), early = pixels(effect, mode === 'blast' ? 3 : 7);
    const lit = early.filter(p => !ink.has(p.color));
    assert.ok(lit.length > 5);
    assert.ok(mean(lit.map(axis)) < mean(before.map(axis)) - 5);
    const far = Math.max(...before.map(axis)) - 8;
    const intact = p => axis(p) > far && ink.has(p.color);
    assert.deepEqual(early.filter(intact), before.filter(intact));
  }
});

test('the blast carries diminishing chips in world space, including against gravity', () => {
  for (const pose of poses) for (const away of directions) {
    const effect = ironRelease('blast', pose, away);
    const axis = project(pose, away);
    const start = pixels(effect, 0), later = pixels(effect, 12);
    assert.ok(later.length > 40 && later.length < start.length / 2);
    assert.ok(mean(later.map(axis)) > mean(start.map(axis)) + 22);
    assert.ok(later.every(p => Number.isInteger(p.x) && Number.isInteger(p.y)));
  }
});

test('molten iron hangs below tilted and inverted cages, regardless of the side facing the sun', () => {
  for (const pose of poses) for (const x of [-1, 1]) {
    const effect = ironRelease('melt', pose, { x, y: 0 });
    const down = project(pose, { x: 0, y: 1 });
    const start = pixels(effect, 0).map(down);
    const falling = [];
    for (let i = 25; i < effect.frames; i++) falling.push(...pixels(effect, i).map(down));
    assert.ok(Math.max(...falling) > Math.max(...start) + 22);
    assert.ok(Math.min(...falling) >= Math.min(...start) - 1.5);
    assert.ok(pixels(effect, effect.frames - 1).every(p => !ink.has(p.color)));
  }
});

test('the opening follows the captive, and heating takes longer than a blast', () => {
  const pose = { angle: 0, mirrored: false };
  for (const x of [-1, 1]) {
    const frame = (mode, offset) => ironRelease(mode, pose, { x, y: 0 },
      { x: 30 + offset * x, y: 36 }).openFrame;
    for (const mode of ['blast', 'melt']) assert.ok(frame(mode, -7) < frame(mode, 7));
    assert.ok(frame('blast', 7) < frame('melt', -7));
  }
});
