import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import sharp from 'sharp';
import { atlasLayout } from '../src/lib/tile-morph.mjs';
import { advanceHelmetStraps, cutHelmetStraps, helmetPoint, helmetStrapAngle,
  helmetStraps, helmetStrapsMoving, makeHelmetStraps, paintHelmetStrap } from '../src/lib/helmet-straps.mjs';

const body = (changes = {}) => ({ x: 150, y: 120, cx: 33.4, cy: 27.73, angle: 0, scale: 1, mirrored: false, ...changes });
const angleZero = a => Math.abs(Math.sin(a / 2)) < 1e-10;
const near = (a, b, tol = 1e-8) => assert.ok(Math.abs(a - b) < tol, `${a} ≉ ${b}`);

test('the atlas is recovered pixel-for-pixel from the pinned shell and both unposed straps', async () => {
  const read = name => JSON.parse(readFileSync(new URL(`../src/data/${name}.json`, import.meta.url)));
  const sheet = ['critters', 'bio-sprites'].flatMap(read);
  const sprite = sheet.find(s => s.id === 'stahlhelm');
  const { x, y, size } = atlasLayout(sheet).cells[sheet.indexOf(sprite)];
  const original = await sharp(readFileSync(new URL('../src/assets/page-visuals/Objects of Love.png', import.meta.url)))
    .extract({ left: x, top: y, width: size, height: size }).ensureAlpha().raw().toBuffer();
  const shell = new Uint8Array(original);
  cutHelmetStraps(shell);
  const rebuilt = new Uint8Array(shell);
  for (const spec of helmetStraps) {
    const seen = [];
    paintHelmetStrap(spec, 0, (u, v, sx, sy) => {
      assert.equal(u, sx);
      assert.equal(v, sy);
      const index = 4 * (sy * 60 + sx);
      assert.equal(original[index + 3], 255);
      seen.push([u, v]);
      rebuilt.set(original.subarray(index, index + 4), index);
    });
    assert.equal(seen.length, spec.spans.reduce((sum, [l, r]) => sum + r - l, 0));
  }
  assert.deepEqual(rebuilt, new Uint8Array(original));
  // Only the free leather is removed from the rigid collider.
  for (const spec of helmetStraps) {
    const [u, v] = spec.tip;
    assert.equal(shell[4 * (Math.floor(v) * 60 + Math.floor(u)) + 3], 0);
  }
});

test('authored directions and pivot contacts are exact at any pose, reflection or scale', () => {
  for (const mirrored of [false, true]) {
    for (const angle of [0, .7, Math.PI, -2]) {
      const helmet = body({ mirrored, angle, scale: .9 });
      for (const strap of makeHelmetStraps(helmet)) {
        assert.deepEqual(strap.root, helmetPoint(helmet, strap.spec.pin));
        near(strap.x, helmetPoint(helmet, strap.spec.tip).x);
        near(strap.y, helmetPoint(helmet, strap.spec.tip).y);
        assert.ok(angleZero(helmetStrapAngle(strap, helmet)));
      }
    }
  }
});

test('both lengths remain exact through a yank, tumble and reflection', () => {
  for (const mirrored of [false, true]) {
    const helmet = body({ mirrored, scale: .9 }), links = makeHelmetStraps(helmet);
    for (let i = 0; i < 200; i++) {
      helmet.angle += .055;
      helmet.x += 1.8;
      helmet.y += Math.sin(i / 5) * 1.5;
      advanceHelmetStraps(links, helmet, 1 / 240);
      for (const strap of links) {
        const { pin, tip } = strap.spec;
        const root = helmetPoint(helmet, pin), len = Math.hypot(tip[0] - pin[0], tip[1] - pin[1]) * helmet.scale;
        assert.deepEqual(strap.root, root);
        near(Math.hypot(strap.x - root.x, strap.y - root.y), len);
      }
    }
    const [long, short] = links.map(p => helmetStrapAngle(p, helmet));
    assert.notEqual(long, short);
    assert.ok(!angleZero(long));
    assert.ok(!angleZero(short));
  }
});

test('gravity settles each independent tail toward screen-down despite a rotated helmet', () => {
  for (const mirrored of [false, true]) {
    const helmet = body({ mirrored, angle: 1.8 }), links = makeHelmetStraps(helmet);
    assert.ok(helmetStrapsMoving(links, helmet));
    for (let i = 0; i < 1800; i++) advanceHelmetStraps(links, helmet, 1 / 240);
    for (const strap of links) {
      assert.ok(Math.abs(strap.x - strap.root.x) < .25);
      assert.ok(strap.y > strap.root.y);
      assert.ok(!angleZero(helmetStrapAngle(strap, helmet)));
    }
    assert.equal(helmetStrapsMoving(links, helmet), false);
  }
});

test('paused world leaves each strap pose unchanged and zero-dt does not advance inertia', () => {
  const helmet = body(), links = makeHelmetStraps(helmet);
  advanceHelmetStraps(links, helmet, 1 / 60);
  const pose = structuredClone(links);
  advanceHelmetStraps(links, helmet, 0);
  assert.deepEqual(links, pose);
});
