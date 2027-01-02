import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createWorld, fitBody, makeBody, textWalls } from '../src/lib/critter-physics.mjs';
import { advanceMotion, chooseMotion, createBioMotion, makePortraitBody } from '../src/lib/bio-motion.mjs';
import { coats, createRabbitHits, dove, pessoa, rabbit, rabbitPlan } from '../src/lib/bio-sprites.mjs';

const sprites = ['critters', 'bio-sprites'].flatMap(file =>
  JSON.parse(readFileSync(new URL(`../src/data/${file}.json`, import.meta.url), 'utf8')));

function portrait(...ids) {
  const world = Object.assign(createWorld(), { width: 600, height: 500, drift: true });
  for (const [i, id] of ids.entries()) {
    const b = makeBody(sprites.find(s => s.id === id), i, i % 2 === 0);
    Object.assign(b, { x: 180 + 160 * i, y: 180 });
    fitBody(world, b);
    world.bodies.push(b);
  }
  return world;
}

test('the reflected artwork, pivot and hull agree and mass properties stay unchanged', () => {
  for (const sprite of sprites) {
    const a = makeBody(sprite, 0), b = makeBody(sprite, 1, true);
    assert.ok(!a.mirrored && b.mirrored);
    assert.equal(a.cx + b.cx, 60);
    assert.equal(a.cy, b.cy);
    assert.ok(Math.abs(a.mass - b.mass) < 1e-8 && Math.abs(a.ii - b.ii) < 1e-12);
    a.local.forEach(([x, y], i) => {
      assert.equal(b.local.at(-1 - i)[0], -x);
      assert.equal(b.local.at(-1 - i)[1], y);
    });
  }
});

const flyers = [
  'bumblebee', 'honey-bee', dove, 'greenfinch',
  'rosy-maple-moth', 'japanese-silkmoth', 'deaths-head-hawkmoth', 'red-admiral'
];

test('only bees, moths, the red admiral, the dove and greenfinch fly, and no action steers a new drop, throw or grab', () => {
  for (const { id } of sprites) {
    const world = portrait(id);
    const b = world.bodies[0];
    const select = () => chooseMotion(world, () => 0);
    assert.equal(select().kind === 'flight', flyers.includes(id), id);
    b.dropLeft = 0.2;
    assert.equal(select(), undefined);
    b.dropLeft = 0;
    b.vx = 400;
    assert.equal(select(), undefined);
    b.vx = 0;
    world.grab = { body: b };
    assert.equal(select(), undefined);
    world.grab = null;
    world.drift = false;
    assert.equal(select(), undefined);
  }
});

test('flyers never draw a generic action, alone or in a mixed portrait', () => {
  for (const id of flyers) {
    const solo = portrait(id), mixed = portrait(id, 'rabbit');
    for (const roll of [0, 0.29, 0.31, 0.5, 0.8, 0.999]) {
      assert.equal(chooseMotion(solo, () => roll).kind, 'flight', id);
      const m = chooseMotion(mixed, () => roll);
      assert.equal(m.body.id === id, m.kind === 'flight', id);
    }
  }
});

test('flight follows the drawn head after mirroring and rotation, without a full spin', () => {
  for (const id of flyers) for (const mirrored of [true, false]) for (const angle of [0, Math.PI / 2, -2.7]) {
    const world = portrait();
    const b = makePortraitBody(sprites.find(s => s.id === id), 0, mirrored, false);
    Object.assign(b, { x: 300, y: 250, angle });
    world.bodies.push(b);
    fitBody(world, b);
    const m = chooseMotion(world, () => 0.65);
    const topView = id === 'rosy-maple-moth' || id === 'deaths-head-hawkmoth' || id === 'red-admiral';
    const nose = topView ? -Math.PI / 2 : mirrored ? 0 : Math.PI;
    while (m.elapsed < m.duration) {
      advanceMotion(m, 1 / 60);
      const forward = Math.cos(b.angle + nose) * m.vx + Math.sin(b.angle + nose) * m.vy;
      assert.ok(forward >= Math.hypot(m.vx, m.vy) * (topView ? 0.99 : 0.8), id);
      world.step(1 / 60, m);
      assert.ok(!m.hit && Math.abs(b.angle - angle) < 0.32, id);
    }
    assert.ok(Math.cos(angle + nose) * (b.x - 300) + Math.sin(angle + nose) * (b.y - 250) > 60, id);
  }
});

test('a head-up moth banks away from a tight corner and avoids the bio text', () => {
  const world = Object.assign(portrait(), { width: 290, height: 260, rounding: 12 });
  world.walls = textWalls([{ top: 0, bottom: 124, right: 70 }], world.height);
  const b = makePortraitBody(sprites.find(s => s.id === 'rosy-maple-moth'), 0, false, true);
  Object.assign(b, { x: 100, y: 20 });
  world.bodies.push(b);
  fitBody(world, b);
  const start = b.x;
  const m = chooseMotion(world, () => 0.8);
  while (m.elapsed < m.duration) {
    advanceMotion(m, 1 / 60);
    world.step(1 / 60, m);
    assert.ok(!m.hit && Math.abs(b.angle) < Math.PI + 0.31);
    assert.ok(b.pts.every(([x, y]) => y >= -0.5 && (x >= 69.5 || y >= 124.5)));
  }
  assert.ok(b.x > start + 35);
});

test('the larger sprites scale with their hulls and flyers coast to rest after a fling', () => {
  for (const compact of [true, false]) for (const sprite of sprites) {
    const b = makePortraitBody(sprite, 0, false, compact);
    const larger = ['rosy-maple-moth', 'japanese-silkmoth'].includes(b.id);
    const base = compact ? 54 : 60;
    const curtis = b.id === 'adam-curtis' || b.id === 'the-century-of-the-self';
    const size = curtis ? (compact ? 58.5 : 65) :
      b.id === 'vladimir-mayakovsky' ? base * 1.16 : base + (larger ? 6 : 0);
    assert.ok(Math.abs(b.scale * 60 - size) < 1e-8, b.id);
    assert.ok(Math.abs(b.radius / makeBody(sprite, 0).radius - size / 60) < 1e-8);
    assert.equal(b.drifts, !flyers.includes(b.id));
    if (b.drifts) continue;
    const world = portrait();
    Object.assign(b, { x: 180, y: 180, vx: 260 });
    world.bodies.push(b);
    for (let i = 0; i < 240; i++) world.step();
    assert.ok(b.x > 210 && b.vx === 0 && b.vy === 0, b.id);
  }
});

test('one brief motion rides on top of drift, leaving other sprites and release velocity alone', () => {
  for (const [id, roll, kind] of [
    ['rabbit', 0, 'spin'], ['ladybug', 0.5, 'twitch'], [pessoa, 0.9, 'bob'], ['honey-bee', 0.1, 'flight'], [dove, 0.1, 'flight']
  ]) {
    const world = portrait(id, 'greyhound');
    const motion = chooseMotion(world, () => roll);
    assert.equal(motion.kind, kind);
    const a = motion.body, b = world.bodies.find(body => body !== a);
    a.vx = 2;
    const { x, y } = a, start = b.x;
    const dt = 1 / 60;
    let distance = 0, peaks = 0, previous = 0;
    while (motion.elapsed < motion.duration) {
      advanceMotion(motion, dt);
      world.step(dt, motion);
      assert.ok(!motion.hit);
      assert.ok(Math.abs(a.vx - 2) < 1e-10 && Math.abs(a.vy) < 1e-10 && !a.spin);
      assert.ok(b.x === start && b.y === 180 && !b.angle);
      if (motion.vy < 0 && previous >= 0) peaks++;
      previous = motion.vy;
      distance = Math.max(distance, Math.hypot(a.x - x - motion.elapsed * 2, a.y - y));
    }
    if (kind === 'spin') assert.ok(Math.abs(Math.abs(a.angle) - 2 * Math.PI) < 0.001);
    if (kind === 'twitch') assert.ok(distance > 4 && distance < 12 && motion.duration === 1);
    if (kind === 'bob') assert.ok(distance > 8 && distance < 12 && peaks === 3);
    if (kind === 'flight') assert.ok(distance > 60 && distance < 120);
  }
});

test('the shared timer sleeps offscreen and stops on a grab, removal or reduced motion', () => {
  const world = portrait('rabbit', 'ladybug');
  let task, wakes = 0;
  const clock = {
    setTimeout(fn, delay) {
      assert.equal(task, undefined);
      assert.ok(delay >= 5000 && delay <= 12000);
      task = fn;
      return 1;
    },
    clearTimeout() { task = undefined; }
  };
  const start = () => { const fn = task; task = undefined; fn(); };
  const motion = createBioMotion(world, { wake: () => wakes++ }, clock, () => 0);
  motion.sync(true);
  motion.sync(true);
  start();
  assert.equal(wakes, 1);
  motion.sync(true);
  assert.equal(task, undefined);
  for (let i = 0; i < 30; i++) motion.step(motion.stepSize);
  const b = world.bodies[0];
  assert.ok(b.angle);
  const angle = b.angle;
  world.grab = { body: b };
  motion.sync(true);
  world.grab = null;
  motion.step(motion.stepSize);
  assert.equal(angle, b.angle);
  assert.equal(task, undefined);
  motion.sync(true);
  start();
  motion.cancel(world.bodies.shift());
  assert.ok(task);
  motion.sync(false);
  assert.equal(task, undefined);
  world.drift = false;
  motion.sync(true);
  assert.equal(task, undefined);
});

test('a lone Pessoa can split spontaneously, even after losing a moving twin', () => {
  const world = portrait(pessoa, pessoa);
  const [original, twin] = world.bodies;
  twin.vx = 300;
  assert.notEqual(chooseMotion(world, () => 0).kind, 'split');
  world.bodies.pop();
  assert.notEqual(chooseMotion(world, () => 0.75).kind, 'split');
  let task;
  const clock = { setTimeout(fn) { task = fn; return 1; } };
  const motion = createBioMotion(world, {
    split(body) {
      assert.equal(body, original);
      world.bodies.push(twin);
    }
  }, clock, () => 0);
  motion.sync(true);
  task();
  assert.equal(world.bodies.length, 2);
  assert.notEqual(chooseMotion(world, () => 0).kind, 'split');
});

test('Updike and Pessoa share first choice without crowd dilution or splitting a pair', () => {
  const world = portrait('netherlands-flag', 'john-updike', pessoa, dove);
  const roll = (...values) => chooseMotion(world, () => values.shift() ?? 0.9);
  assert.equal(roll(0.749, 0).kind, 'flicker');
  assert.equal(roll(0.749, 0.5).kind, 'split');
  assert.equal(roll(0.75, 0).kind, 'flight');
  assert.equal(roll(0.75).kind, 'bob');
  world.bodies[1].dropLeft = 0.1;
  assert.equal(roll(0.74).kind, 'split');
  world.bodies.push({ id: pessoa, vx: 45, vy: 0 });
  assert.equal(roll(0).kind, 'flight');
  world.bodies[1].dropLeft = 0;
  assert.equal(roll(0.74).kind, 'flicker');
});

test('an idle Rushdie can split only when no counterpart is present', () => {
  for (const id of ['salman-rushdie', 'rushdie-horns', 'rushdie-halo']) {
    assert.equal(chooseMotion(portrait(id), () => 0).kind, 'split');
  }
  const both = portrait('rushdie-horns', 'rushdie-halo');
  both.bodies[0].spin = 1;
  assert.notEqual(chooseMotion(both, () => 0).kind, 'split');
});

test('Updike flickers without becoming a live rabbit or blocking cancellation', () => {
  const world = portrait('john-updike');
  const [author] = world.bodies;
  let task, animation;
  const clock = {
    setTimeout(fn) { assert.equal(task, undefined); task = fn; return 1; },
    clearTimeout() { task = undefined; }
  };
  const motion = createBioMotion(world, {
    flicker(body) {
      assert.equal(body, author);
      return animation = { cancel() { this.stopped = true; } };
    }
  }, clock, () => 0);
  for (const end of ['finish', 'remove', 'hide']) {
    motion.sync(true);
    const fn = task;
    task = undefined;
    fn();
    motion.step(motion.stepSize);
    assert.equal(task, undefined);
    assert.equal(author.id, 'john-updike');
    assert.equal(rabbitPlan(world.bodies, 8).count, 0);
    if (end === 'finish') animation.onfinish();
    if (end === 'remove') motion.cancel(author);
    if (end === 'hide') motion.sync(false);
    assert.ok(animation.stopped);
    assert.equal(!!task, end !== 'hide');
  }
});

test('each colour source exists once and all single-colour animals, food and drinks are mapped', () => {
  const ids = coats.flatMap(coat => coat.sources);
  assert.equal(new Set(ids).size, ids.length);
  assert.equal(new Set(coats.map(coat => coat.name)).size, coats.length);
  for (const id of ids) assert.ok(sprites.some(s => s.id === id), id);
  const animals = JSON.parse(readFileSync(new URL('../src/data/critters.json', import.meta.url)));
  const foods = ['cuberdons', 'giandujotti', 'blinchiki', 'pilmeni', 'churchkhelas', 'tteokbokki', 'sake', 'soju', 'plum', 'madeleine'];
  for (const id of [...animals.map(a => a.id), 'ladybug', dove, ...foods]) {
    assert.equal(ids.includes(id), ![rabbit, 'calico-cat'].includes(id), id);
  }
});

test('only a thrown colour source paints the rabbit it hits, preserving both bodies', () => {
  for (const [id, expected] of [
    ['sun', 'yellow'], ['horse', 'brown'], ['greenfinch', 'green'],
    ['russian-blue', 'grey'], ['tuxedo-cat', 'black'], ['scotland-flag', 'blue'],
    ['greyhound', 'grey'], ['rose-chafer', 'green'], ['praying-mantis', 'green'],
    ['chameleon', 'green'], ['soju', 'green'], ['ladybug', 'red'], ['red-ant', 'red'],
    ['churchkhelas', 'red'], ['tteokbokki', 'red'], ['honey-bee', 'yellow'], ['bumblebee', 'yellow'],
    ['cuberdons', 'purple'], ['plum', 'purple'], ['gecko', 'blue'], ['horned-lizard', 'orange'],
    ['orangutan', 'orange'], ['cocker-spaniel', 'orange'], ['chimp', 'black'], ['bull-terrier', 'white'],
    ['snow-monkey', 'tan'], ['pilmeni', 'tan'], ['hedgehog', 'brown'], ['giandujotti', 'brown'],
    ['blinchiki', 'yellow'], ['madeleine', 'yellow'], [dove, 'white'], ['sake', 'white'], ['japan-flag', 'white'],
    ['south-korea-flag', 'white'], ['sweden-flag', 'blue'], ['bosnia-and-herzegovina-flag', 'blue'],
    ['ussr-flag', undefined], ['russia-flag', undefined], ['calico-cat', undefined],
    ['john-updike', undefined], ['william-carlos-williams', undefined]
  ]) {
    for (const thrown of [true, false]) {
      const world = portrait(id, rabbit, rabbit);
      const [source, target, other] = world.bodies;
      const painted = new Map();
      const hits = createRabbitHits(world, (body, i) => painted.set(body, coats[i].name));
      source.vx = 610;
      if (thrown) hits.arm(source);
      for (let i = 0; i < 90; i++) {
        world.step();
        hits.step();
      }
      assert.ok(target.x > 340, 'collision transferred momentum');
      assert.equal(painted.get(target), thrown ? expected : undefined, id);
      assert.equal(painted.has(other), false);
      assert.deepEqual(world.bodies, [source, target, other]);
      assert.equal(rabbitPlan(world.bodies, 6).count, 2);
    }
  }
});

test('a moving bee yields to an impact instead of pushing through the other sprite', () => {
  const world = portrait('bumblebee', 'ladybug');
  const [bee, target] = world.bodies;
  target.x = bee.x + 75;
  fitBody(world, target);
  const motion = chooseMotion(world, () => 0);
  for (let i = 0; i < 210 && !motion.hit; i++) {
    advanceMotion(motion, 1 / 60);
    world.step(1 / 60, motion);
  }
  assert.ok(motion.hit && target.vx > 0 && target.x > bee.x);
});

test('a missing portrait stays in its slot but cannot steer or collide during a wave', () => {
  const world = portrait('rudolf-otto', 'rabbit');
  const [otto, other] = world.bodies;
  otto.absent = true;
  assert.equal(chooseMotion(world, () => 0).body, other);
  otto.vx = 20;
  other.x = otto.x + 12;
  fitBody(world, other);
  for (let i = 0; i < 10; i++) world.step();
  assert.equal(otto.x, 180);
  assert.equal(other.x, 192);
  assert.equal(world.touching(otto, other), false);
  otto.absent = false;
  world.step();
  assert.ok(world.touching(otto, other));
});

test('a single hit can spread through the entire litter by contact, including after a pause', () => {
  for (const count of [6, 8]) {
    const world = portrait('russian-blue', ...Array(count - 1).fill(rabbit));
    world.width = 1800;
    const [cat, first, ...others] = world.bodies;
    const painted = new Map();
    const hits = createRabbitHits(world, (body, i) => {
      assert.equal(coats[i].name, 'grey'); // column zero is transmissible too
      assert.ok(!painted.has(body));
      painted.set(body, i);
    });
    function collide(source, target) {
      source.x = target.x - 84;
      source.y = target.y;
      source.vx = 540;
      fitBody(world, source);
      for (let i = 0; i < 32; i++) {
        world.step();
        hits.step();
      }
      assert.ok(painted.has(target));
    }
    hits.arm(cat);
    collide(cat, first);
    assert.equal(painted.size, 1);
    hits.clear();
    // Multiplication replaces the colour source with the final rabbit.
    hits.forget(cat);
    world.bodies.shift();
    const last = makeBody(sprites.find(s => s.id === rabbit), 0);
    Object.assign(last, { x: others.at(-1).x + 160, y: first.y });
    fitBody(world, last);
    world.bodies.push(last);
    world.resetContacts();
    others.push(last);
    let carrier = first;
    for (const other of others) {
      collide(carrier, other);
      carrier = other;
    }
    assert.equal(painted.size, count);
    assert.equal(world.bodies.length, count);
  }
});

test('passive colours stay stable, throws repaint and white restores a non-carrier', () => {
  const [red, blue, white, a, b, plain] = ['ladybug', 'gecko', 'sake', rabbit, rabbit, rabbit]
    .map(id => ({ id, vx: 0, vy: 0 }));
  let pair;
  const world = { bodies: [red, blue, white, a, b, plain], touching: (x, y) => pair.includes(x) && pair.includes(y) };
  const paints = [];
  const hits = createRabbitHits(world, (body, i) => paints.push([body, coats[i].name]));
  function touch(x, y, fling = false) {
    pair = [x, y];
    if (fling) hits.arm(x);
    hits.step();
  }
  touch(a, plain, true);
  touch(red, a, true);
  touch(blue, b, true);
  touch(b, a);
  touch(a, b);
  assert.deepEqual(paints, [[a, 'red'], [b, 'blue']]);
  touch(b, a, true);
  assert.deepEqual(paints.at(-1), [a, 'blue']);
  touch(white, a, true);
  touch(a, plain);
  assert.deepEqual(paints.at(-1), [a, 'white']);
  hits.arm(b);
  hits.disarm(b);
  touch(plain, b);
  assert.deepEqual(paints.at(-1), [plain, 'blue']);
  hits.forget(b);
  touch(b, a);
  assert.equal(paints.length, 5);
});
