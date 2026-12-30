import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import sharp from 'sharp';
import { beginScoop, canSplit, coats, isBrother, pessoa, rabbitPlan, reactionPairs, reunionPartner, rushdie, splitResult, wordGroup, wordIdentity } from '../src/lib/bio-sprites.mjs';
import { rabbitStrip } from '../src/lib/rabbit-coats.mjs';
import { beginDrop, createWorld, fitBody, makeBody, placeOpen, separatePair, separateTrio, textWalls, SPEED_MAX } from '../src/lib/critter-physics.mjs';
import { atlasLayout } from '../src/lib/tile-morph.mjs';

const animals = JSON.parse(readFileSync(new URL('../src/data/critters.json', import.meta.url), 'utf8'));

const additions = JSON.parse(readFileSync(new URL('../src/data/bio-sprites.json', import.meta.url), 'utf8'));
const { site } = JSON.parse(readFileSync(new URL('../site-data.json', import.meta.url), 'utf8'));
const sprites = [...animals, ...additions];
const portraits = sprites.filter(s => site.inspirations.includes(s.group));

test('the sprite sheet covers all rotating words and keeps coarse tiles distinct from full-resolution tiles', () => {
  const png = readFileSync(new URL('../src/assets/page-visuals/Objects of Love.png', import.meta.url));
  const { cells, width, height } = atlasLayout(sprites);
  assert.equal(png.readUInt32BE(16), width);
  assert.equal(png.readUInt32BE(20), height);
  let regular = 0;
  for (const [index, sprite] of sprites.entries()) {
    if (sprite.detailed) continue;
    const i = regular++;
    assert.deepEqual(cells[index], { x: i % 5 * 30, y: Math.floor(i / 5) * 30, size: 30 });
  }
  let detailed = 0;
  const top = Math.ceil(regular / 5) * 30;
  for (const [index, sprite] of sprites.entries()) {
    if (!sprite.detailed) continue;
    const i = detailed++;
    assert.deepEqual(cells[index], { x: i % 2 * 60, y: top + Math.floor(i / 2) * 60, size: 60 });
  }
  assert.ok(animals.every(s => s.detailed));
  assert.deepEqual(sprites.filter(s => s.detailed).map(s => s.id), [
    ...animals.map(s => s.id), 'dove-with-an-olive-branch',
    'john-updike', 'fernando-pessoa', 'james-salter', 'philip-roth', 'john-donne',
    'cormac-mccarthy', 'don-delillo', 'fyodor-dostoevsky', 'bret-easton-ellis',
    'lev-tolstoy', 'erich-maria-remarque', 'salman-rushdie', 'brian-limond',
    'william-carlos-williams', 'mary-gaitskill', 'mark-strand', 'rudolf-otto', 'max-weber',
    'ladybug', 'dmitri-karamazov', 'ivan-karamazov', 'alyosha-karamazov', 'pavel-smerdyakov',
    'rushdie-horns', 'rushdie-halo', 'j-r-r-tolkien', 'sun', 'horse', 'greenfinch', 'iron-cage',
    'rosy-maple-moth', 'japanese-silkmoth', 'deaths-head-hawkmoth',
    'vladimir-mayakovsky', 'a-cloud-in-trousers', 'harry-du-bois', 'disco-ball',
    'adam-curtis', 'the-century-of-the-self',
    'kazuo-ishiguro', 'vladimir-nabokov', 'william-faulkner', 'pocket-watch', 'stahlhelm',
    'red-admiral', 'english-shepherd', 'saddleback-dog'
  ]);
  const places = site.bioLocations.map(place => place.endsWith('.') ? place : place + '.');
  const words = new Set([...places, ...site.bioLoves, ...site.inspirations]);
  assert.deepEqual(new Set(sprites.map(s => s.group).filter(Boolean)), words);
  assert.equal(new Set(sprites.map(s => s.id)).size, sprites.length);
  assert.equal(sprites.length, 96);
  assert.deepEqual(sprites.filter(s => s.group === 'insects').map(s => s.id), [
    'rose-chafer', 'honey-bee', 'bumblebee', 'praying-mantis', 'red-ant', 'ladybug',
    'rosy-maple-moth', 'japanese-silkmoth', 'deaths-head-hawkmoth', 'red-admiral'
  ]);
  assert.deepEqual(sprites.filter(s => s.group === 'dogs').map(s => s.id), [
    'bull-terrier', 'cocker-spaniel', 'greyhound', 'english-shepherd', 'saddleback-dog'
  ]);
  assert.equal(sprites.find(s => s.id === 'gecko')?.group, 'lizards');
  assert.deepEqual(sprites.filter(s => !s.group).map(s => s.id), [
    'yugoslavia-flag', 'ussr-flag', 'dmitri-karamazov', 'ivan-karamazov', 'alyosha-karamazov',
    'pavel-smerdyakov', 'rodion-raskolnikov', 'plum', 'rushdie-horns', 'rushdie-halo',
    'napoleon', 'patrick-bateman', 'sun', 'horse', 'greenfinch', 'iron-cage', 'a-cloud-in-trousers',
    'disco-ball', 'the-century-of-the-self', 'pocket-watch', 'stahlhelm'
  ]);
  for (const drink of ['sake', 'soju']) {
    assert.ok(site.bioLoves.includes(drink));
    assert.equal(sprites.find(s => s.group === drink)?.id, drink);
  }
  assert.equal(portraits.length, 25);
  assert.deepEqual(new Set(portraits.map(s => s.group)), new Set(site.inspirations));
  assert.equal(additions.find(s => s.group === 'Disco Elysium').name, 'Harry Du Bois');
  assert.equal(additions.find(s => s.group === 'the Middle East.').name, 'Dove with an olive branch');
  assert.ok(site.bio.includes('giandujotti') && site.bioLoves.includes('giandujotti'));
});

test('all refreshed animal tiles have native pixel ink and cover it with their convex collision hull', async () => {
  const ids = new Set([...animals.map(s => s.id), 'dove-with-an-olive-branch', 'ladybug',
    'horse', 'greenfinch', 'rosy-maple-moth', 'japanese-silkmoth', 'deaths-head-hawkmoth',
    'red-admiral', 'english-shepherd', 'saddleback-dog']);
  const atlas = sharp('src/assets/page-visuals/Objects of Love.png');
  const { cells } = atlasLayout(sprites);
  for (const [index, sprite] of sprites.entries()) {
    if (!ids.has(sprite.id)) continue;
    const { x, y, size } = cells[index];
    assert.equal(size, 60, sprite.id);
    const pixels = await atlas.clone().extract({ left: x, top: y, width: size, height: size })
      .ensureAlpha().raw().toBuffer();
    let ink = 0;
    for (let row = 0; row < size; row++) for (let col = 0; col < size; col++) {
      const alpha = pixels[(row * size + col) * 4 + 3];
      assert.ok(alpha === 0 || alpha === 255, sprite.id);
      if (!alpha) continue;
      ink++;
      for (const [i, [ax, ay]] of sprite.shape.entries()) {
        const [bx, by] = sprite.shape[(i + 1) % sprite.shape.length];
        assert.ok((bx - ax) * (row + 0.5 - ay) - (by - ay) * (col + 0.5 - ax) >= 0, sprite.id);
      }
    }
    assert.ok(ink > 500, sprite.id);
  }
});

test('the inline white coat matches every pixel of the opening rabbit', async () => {
  const { x, y, size } = atlasLayout(sprites).cells[sprites.findIndex(s => s.id === 'rabbit')];
  const atlas = sharp('src/assets/page-visuals/Objects of Love.png');
  const original = await atlas.extract({ left: x, top: y, width: size, height: size }).ensureAlpha().raw().toBuffer();
  const strip = Buffer.from((await rabbitStrip()).split(',')[1].slice(0, -1), 'base64');
  const left = coats.findIndex(coat => coat.name === 'white') * size;
  const rabbit = await sharp(strip).extract({ left, top: 0, width: size, height: size }).ensureAlpha().raw().toBuffer();
  assert.deepEqual(rabbit, original);
  // The native-resolution coloured rabbits must still recolour fur only.
  for (const [column, coat] of coats.entries()) {
    if (coat.name === 'white') continue;
    const coloured = await sharp(strip).extract({ left: column * size, top: 0, width: size, height: size })
      .ensureAlpha().raw().toBuffer();
    let changes = 0;
    for (let i = 0; i < original.length; i += 4) {
      assert.equal(coloured[i + 3], original[i + 3], coat.name);
      const [r, g, , a] = original.subarray(i, i + 4);
      if (!a || r < 110 || r - g > 70) {
        assert.deepEqual(coloured.subarray(i, i + 4), original.subarray(i, i + 4), coat.name);
      }
      if (!coloured.subarray(i, i + 3).equals(original.subarray(i, i + 3))) changes++;
    }
    assert.ok(changes > 500, coat.name);
  }
});

test('rabbits and John Updike swap on the lowest tenth of word rolls in either direction', () => {
  const updike = sprites.find(s => s.id === 'john-updike').group;
  const rabbits = sprites.find(s => s.id === 'rabbit').group;
  for (const [word, surprise] of [[rabbits, updike], [updike, rabbits]]) {
    assert.equal(wordGroup(word, () => 0), surprise);
    assert.equal(wordGroup(word, () => 0.099999), surprise);
    assert.equal(wordGroup(word, () => 0.1), word);
    assert.equal(wordGroup(word, () => 0.999999), word);
  }
  for (const { group } of sprites) {
    if (group && group !== updike && group !== rabbits) {
      assert.equal(wordGroup(group, () => assert.fail('unexpected roll for ' + group)), group);
    }
  }
});

test('love doubles rabbits to capacity, replacing only other sprites and respecting a live drag', () => {
  for (const limit of [6, 8]) {
    const bodies = [];
    const multiply = held => {
      const { count, evict } = rabbitPlan(bodies, limit, held);
      for (const b of evict) bodies.splice(bodies.indexOf(b), 1);
      for (let i = 0; i < count; i++) bodies.push({ id: 'rabbit' });
      assert.ok(bodies.length <= limit);
      return bodies.filter(b => b.id === 'rabbit').length;
    };
    assert.equal(multiply(), 0);
    bodies.push({ id: 'rabbit' });
    assert.equal(multiply(), 2);
    const held = { id: 'yugoslavia-flag' };
    bodies.push(held);
    while (bodies.length < limit) bodies.push({ id: 'other' });
    assert.equal(multiply(held), 4);
    assert.equal(multiply(held), limit - 1);
    assert.ok(bodies.includes(held));
    assert.equal(multiply(), limit);
    assert.equal(multiply(), limit);
  }
});

test('only the matching flag pairs react, independent of spawn order', () => {
  const ids = ['russia-flag', 'us-flag', 'uzbekistan-flag', 'uzbek-ssr-flag', 'serbia-flag', 'bosnia-and-herzegovina-flag', 'italy-flag'];
  const bodies = ids.map(id => additions.find(sprite => sprite.id === id));
  for (const order of [bodies, [...bodies].reverse()]) {
    assert.deepEqual(reactionPairs(order).map(({ a, b, result }) => [a.id, b.id, result]), [
      ['serbia-flag', 'bosnia-and-herzegovina-flag', 'yugoslavia-flag'],
      ['russia-flag', 'uzbekistan-flag', 'ussr-flag'],
      ['russia-flag', 'uzbek-ssr-flag', 'ussr-flag'],
      ['russia-flag', 'us-flag', 'dove-with-an-olive-branch'],
    ]);
  }
  assert.deepEqual(reactionPairs(bodies.slice(1, 4)), []);
});

test('either aspect can call back its own partner without summoning flags or an evicted twin', () => {
  const [a, b] = splitResult(pessoa).map(id => ({ id }));
  const [horns, halo] = splitResult(rushdie).map(id => ({ id }));
  const flags = [{ id: 'serbia-flag' }, { id: 'bosnia-and-herzegovina-flag' }];
  const pairs = reactionPairs([halo, a, ...flags, b, horns]);
  for (const [first, second] of [[a, b], [horns, halo]]) {
    assert.equal(reunionPartner(first, pairs), second);
    assert.equal(reunionPartner(second, pairs), first);
    assert.equal(reunionPartner({ ...first }, pairs), undefined);
    assert.equal(reunionPartner(first, reactionPairs([first, ...flags])), undefined);
  }
  for (const flag of flags) assert.equal(reunionPartner(flag, pairs), undefined);
});

test('either lone Pessoa can split again and only two distinct Pessoas can merge', () => {
  const other = { id: 'john-updike' };
  const a = { id: pessoa }, b = { id: pessoa };
  for (const [first, second] of [[a, b], [b, a]]) {
    const alone = reactionPairs([first, other]);
    assert.deepEqual(alone, []);
    assert.ok(canSplit(first, alone));
    assert.ok(!canSplit(other, alone));
    const together = reactionPairs([first, other, second]);
    assert.equal(together.length, 1);
    assert.equal(together[0].a, first);
    assert.equal(together[0].b, second);
    assert.equal(together[0].result, pessoa);
    assert.ok(!canSplit(first, together) && !canSplit(second, together));
    assert.ok(canSplit(second, reactionPairs([other, second])));
  }
});

function portrait() {
  const world = createWorld();
  world.width = 576;
  world.height = 464;
  world.rounding = 24;
  world.walls = textWalls([
    { top: 130, bottom: 160, right: 105 },
    { top: 196, bottom: 228, right: 90 }
  ], world.height);
  return world;
}

function spawn(world, animal, x, y) {
  const body = makeBody(animal, world.bodies.length);
  Object.assign(body, { x, y });
  fitBody(world, body);
  world.bodies.push(body);
  return body;
}

test('a shift preserves one slot and returning from Raskolnikov never consumes the next roll', () => {
  const id = 'fyodor-dostoevsky';
  const roll = (...values) => splitResult(id, () => values.shift() ?? assert.fail('extra roll'));
  assert.deepEqual(roll(0.2499), ['rodion-raskolnikov']);
  assert.deepEqual(splitResult('rodion-raskolnikov', () => assert.fail()), [id]);
  assert.equal(wordIdentity('rodion-raskolnikov'), id);
  assert.deepEqual(roll(0.1), ['rodion-raskolnikov']);
  assert.deepEqual(roll(0.25, 0.09999), ['pavel-smerdyakov', 'ivan-karamazov', 'alyosha-karamazov']);
  assert.deepEqual(roll(0.25, 0.1), ['dmitri-karamazov', 'ivan-karamazov', 'alyosha-karamazov']);
});

test('author transformations return to the same word without consuming another slot or roll', () => {
  for (const [author, alternate] of [
    ['william-carlos-williams', 'plum'],
    ['lev-tolstoy', 'napoleon'],
    ['j-r-r-tolkien', 'sun'],
    ['max-weber', 'iron-cage'],
    ['vladimir-mayakovsky', 'a-cloud-in-trousers'],
    ['harry-du-bois', 'disco-ball'],
    ['adam-curtis', 'the-century-of-the-self'],
    ['bret-easton-ellis', 'patrick-bateman'],
    ['erich-maria-remarque', 'stahlhelm'],
    ['vladimir-nabokov', 'red-admiral'],
    ['james-salter', 'english-shepherd']
  ]) {
    assert.ok(portraits.some(s => s.id === author));
    assert.equal(sprites.find(s => s.id === alternate).group,
      alternate === 'red-admiral' ? 'insects' : alternate === 'english-shepherd' ? 'dogs' : null);
    for (const [id, next] of [[author, alternate], [alternate, author]]) {
      assert.equal(wordIdentity(id), author);
      assert.ok(canSplit({ id }, []));
      assert.deepEqual(splitResult(id, () => assert.fail('unexpected roll')), [next]);
    }
  }
  // Faulkner has a dedicated time toggle instead of a reverse transformation.
  assert.equal(wordIdentity('pocket-watch'), 'william-faulkner');
  assert.equal(sprites.find(s => s.id === 'pocket-watch').group, null);
  assert.deepEqual(splitResult('william-faulkner'), ['pocket-watch']);
  assert.ok(canSplit({ id: 'william-faulkner' }, []));
  assert.deepEqual(splitResult('pocket-watch'), []);
  assert.ok(!canSplit({ id: 'pocket-watch' }, []));
});

test('both trios belong to one author and any brother can scoop the other two in either order', () => {
  for (const alternate of [0.05, 0.9]) {
    const rolls = [0.75, alternate];
    const trio = splitResult('fyodor-dostoevsky', () => rolls.shift()).map(id => ({ id }));
    const stranger = { id: 'rabbit' };
    for (const held of trio) {
      assert.ok(isBrother(held.id) && canSplit(held, []));
      assert.equal(wordIdentity(held.id), 'fyodor-dostoevsky');
      const others = trio.filter(b => b !== held);
      for (const [a, b] of [others, [...others].reverse()]) {
        let contact = a;
        const world = {
          bodies: [...trio, stranger], grab: { body: held, x: 40, y: 20 },
          touching: (source, target) => source === held && target === contact
        };
        const sweep = beginScoop(world, held);
        assert.ok(!sweep(), 'a stationary tap does not start collecting');
        world.grab.x += 20;
        contact = b;
        assert.ok(!sweep() && !sweep(), 'repeated contact with one sibling is insufficient');
        contact = stranger;
        assert.ok(!sweep());
        contact = a;
        assert.ok(sweep());
        world.grab = { ...world.grab };
        assert.ok(!sweep(), 'a new grip does not inherit previous contacts');
        const next = beginScoop(world, held);
        world.grab.y += 16;
        assert.ok(!next());
        world.bodies.splice(world.bodies.indexOf(a), 1);
        contact = b;
        assert.ok(!next(), 'a cycled-out sibling is no longer available');
        assert.equal(beginScoop(world, held), undefined);
      }
    }
  }
});

test('the brothers separate at the edge of a full portrait without merging', () => {
  for (const count of [6, 8]) {
    const world = portrait();
    for (let i = 0; i < count - 3; i++) spawn(world, animals[i], 175 + i * 75, 160);
    const ids = splitResult('fyodor-dostoevsky', () => 0.6);
    const trio = ids.map(id => spawn(world, sprites.find(s => s.id === id), 17, 12));
    separateTrio(world, trio);
    assert.equal(world.bodies.length, count);
    assert.deepEqual(reactionPairs(trio), []);
    for (const b of trio) {
      assert.ok(Math.hypot(b.vx, b.vy) > 140);
      assert.ok(b.pts.every(([x, y]) => x >= 0 && y >= 0 && x <= world.width && y <= world.height));
    }
    world.step();
    for (const a of trio) for (const b of trio) if (a !== b) assert.ok(!world.touching(a, b));
  }
});

test('horns and halo merge back into Rushdie and either survivor can restore the pair', () => {
  const ids = splitResult(rushdie);
  assert.deepEqual(ids, ['rushdie-horns', 'rushdie-halo']);
  for (const [first, second] of [ids, [...ids].reverse()]) {
    const a = { id: first }, b = { id: second };
    assert.equal(wordIdentity(first), rushdie);
    assert.deepEqual(splitResult(first), [first, second]);
    assert.ok(canSplit(a, []));
    const pairs = reactionPairs([a, b]);
    assert.equal(pairs.length, 1);
    assert.equal(pairs[0].result, rushdie);
    assert.ok(!canSplit(a, pairs) && !canSplit(b, pairs));
  }
});

test('both flag interactions can change tiles without moving the pivot or collision hull', () => {
  const base = additions.find(s => s.id === 'serbia-flag');
  for (const id of ['bosnia-and-herzegovina-flag', 'yugoslavia-flag', 'russia-flag', 'ussr-flag', 'uzbekistan-flag', 'uzbek-ssr-flag']) {
    const sprite = additions.find(s => s.id === id);
    assert.deepEqual(sprite.center, base.center);
    assert.deepEqual(sprite.shape, base.shape);
  }
});

test('the flag pair reports an impact in either order, never just proximity', () => {
  const world = portrait();
  const a = spawn(world, additions.find(s => s.id === 'serbia-flag'), 240, 200);
  const width = Math.max(...a.local.map(p => p[0])) - Math.min(...a.local.map(p => p[0]));
  const b = spawn(world, additions.find(s => s.id === 'bosnia-and-herzegovina-flag'), a.x + width + 1, 200);
  world.step();
  assert.equal(world.touching(a, b), false);
  b.vx = -700;
  world.step();
  assert.ok(world.touching(a, b) && world.touching(b, a));
  world.resetContacts();
  assert.equal(world.touching(a, b), false);
});

test('separating the flags clears the previous collision without a manual reset', () => {
  const world = portrait();
  const a = spawn(world, additions.find(s => s.id === 'serbia-flag'), 210, 170);
  const b = spawn(world, additions.find(s => s.id === 'bosnia-and-herzegovina-flag'), 269, 170);
  world.step();
  assert.ok(world.touching(a, b));
  b.x = 450;
  b.angle = Math.PI / 2;
  fitBody(world, b);
  world.step();
  assert.equal(world.touching(a, b), false);
  b.vx = -1700;
  for (let i = 0; i < 50 && !world.touching(a, b); i++) world.step();
  assert.ok(world.touching(a, b));
});

test('reduced motion stops on exact rest and wakes for a drop, spin or grab', () => {
  const world = portrait();
  const b = spawn(world, animals[0], 310, 55);
  assert.equal(world.step(), false);
  beginDrop(b, world.height);
  assert.equal(world.step(), true);
  let steps = 0;
  while (world.step() && steps++ < 1200) {}
  assert.ok(steps < 1200);
  assert.equal(Math.hypot(b.vx, b.vy, b.spin), 0);
  assert.equal(world.step(), false);
  b.spin = 2;
  assert.equal(world.step(), true);
  b.spin = 0;
  world.grab = { body: b, pointer: 1, x: b.x, y: b.y, lx: 0, ly: 0 };
  assert.equal(world.step(), true);
});

test('Pessoa and his reflection separate with opposite tilts, hulls and impulses from either facing', () => {
  const info = portraits.find(s => s.id === 'fernando-pessoa');
  for (const mirrored of [false, true]) {
    const world = portrait();
    const a = makeBody(info, 0, mirrored);
    const b = makeBody(info, 1, !mirrored);
    world.bodies.push(a, b);
    Object.assign(a, { x: 320, y: 180, angle: 0.37, dropLeft: 40 });
    separatePair(world, a, b, true);
    assert.equal(a.x < b.x, mirrored);
    assert.equal(a.x + b.x, 640);
    assert.equal(a.y, b.y);
    assert.equal(b.angle, -a.angle);
    assert.equal(b.spin, -a.spin);
    assert.equal(b.vx, -a.vx);
    assert.ok((b.x - a.x) * b.vx > 0);
    assert.equal(a.dropLeft, 0);
    a.pts.forEach(([x, y], i) => {
      const [rx, ry] = b.pts.at(-1 - i);
      assert.ok(Math.abs(x + rx - 640) < 1e-8 && Math.abs(y - ry) < 1e-8);
    });
    world.step();
    assert.ok(!world.touching(a, b));
  }
});

test('splitting keeps Pessoa apart until a new collision, including after a merge', () => {
  const world = portrait();
  const info = portraits.find(s => s.id === pessoa);
  const a = spawn(world, info, 320, 180);
  for (let i = 0; i < 3; i++) {
    assert.ok(canSplit(a, reactionPairs(world.bodies)));
    const b = makeBody(info, 1, true);
    world.bodies.push(b);
    separatePair(world, a, b, true);
    world.resetContacts();
    for (let step = 0; step < 100; step++) {
      world.step();
      assert.ok(!world.touching(a, b));
    }
    b.vx = 850;
    for (let step = 0; step < 60 && !world.touching(a, b); step++) world.step();
    assert.ok(world.touching(a, b));
    world.bodies.pop();
    world.resetContacts();
  }
});

test('a split clears both flags at the edge of a full portrait and permits a later collision', () => {
  for (const count of [6, 8]) {
    const world = portrait();
    if (count === 6) Object.assign(world, { width: 272, height: 240, walls: [], rounding: 10 });
    world.drift = true;
    const a = spawn(world, additions.find(s => s.id === 'serbia-flag'), world.width - 32, 42);
    for (let i = 0; i < count - 2; i++) spawn(world, animals[i], 36 + 66 * (i % 4), 155 + 66 * Math.floor(i / 4));
    const b = spawn(world, additions.find(s => s.id === 'bosnia-and-herzegovina-flag'), 0, 0);
    separatePair(world, a, b);
    assert.equal(world.bodies.length, count);
    assert.ok(a.vx < 0 && b.vx > 0);
    for (let i = 0; i < 240; i++) {
      world.step();
      assert.ok(!world.touching(a, b));
      for (const flag of [a, b]) {
        assert.ok(flag.pts.every(([x, y]) => x >= -0.5 && x <= world.width + 0.5 && y >= -0.5 && y <= world.height + 0.5));
      }
    }
    b.vx = -900;
    for (let i = 0; i < 60 && !world.touching(a, b); i++) world.step();
    assert.ok(world.touching(a, b));
  }
});

test('every shape rebounds from overlapping copy and cannot enter a narrow gap', () => {
  for (const animal of sprites) {
    const world = portrait();
    const b = spawn(world, animal, 240, 178);
    b.vx = -SPEED_MAX;
    for (let i = 0; i < 20; i++) {
      world.step();
      assert.ok(b.x >= 90, animal.id);
    }
    // A wider or asymmetrical hull can glance off the paragraph corner
    // instead of reversing horizontally. It must still lose the incoming
    // horizontal speed and deflect clear of the gap.
    assert.ok(b.vx > 0 || (b.vx > -SPEED_MAX / 4 && Math.abs(b.vy) > Math.abs(b.vx)), animal.id);
  }
});

test('reflow clears newly covered text and keeps three critters inside a smaller portrait', () => {
  const world = portrait();
  const b = spawn(world, animals[0], 160, 162);
  world.walls = textWalls([{ top: 132, bottom: 205, right: 173 }], world.height);
  fitBody(world, b);
  assert.ok(b.pts.every(([x]) => x >= 173));
  spawn(world, animals[4], 358, 270);
  spawn(world, animals[8], 495, 415);
  Object.assign(world, { width: 272, height: 240, rounding: 10, walls: [] });
  for (const body of world.bodies) {
    body.x *= world.width / 576;
    body.y *= world.height / 464;
    body.vx = body.index % 2 ? SPEED_MAX : -SPEED_MAX;
    body.spin = 18;
    fitBody(world, body);
  }
  for (let step = 0; step < 1800; step++) {
    const moving = world.step();
    for (const body of world.bodies) {
      for (const [x, y] of body.pts) {
        assert.ok(x >= -0.5 && x <= world.width + 0.5 && y >= -0.5 && y <= world.height + 0.5);
      }
    }
    if (!moving) return;
  }
  assert.fail('The portrait did not come to rest');
});

test('entrance gravity is temporary and only affects the new arrival', () => {
  for (const height of [240, 464]) {
    const world = portrait();
    world.height = height;
    world.walls = [];
    const parked = spawn(world, animals[0], 95, 105);
    const newcomer = spawn(world, animals[2], 320, 45);
    beginDrop(newcomer, height);
    world.step();
    assert.ok(newcomer.vy > 0);
    for (let i = 0; i < 720; i++) world.step();
    assert.equal(newcomer.dropLeft, 0);
    assert.ok(newcomer.y > 85 && newcomer.y < height - 45);
    assert.equal(newcomer.vy, 0);
    assert.equal(parked.y, 105);
  }
});

test('a tabletop flick slides to rest without curving toward the floor', () => {
  const world = portrait();
  world.width = 1000;
  const b = spawn(world, animals[3], 140, 80);
  b.vx = 900;
  b.spin = -4;
  for (let i = 0; i < 480; i++) world.step();
  assert.ok(Math.abs((b.x - 140) - 420) < 6);
  assert.equal(b.y, 80);
  assert.equal(b.vx, 0);
  assert.ok(b.angle < 0 && Math.abs(b.spin) === 0);
});

test('drift preserves the last direction after a flick and stops for reduced motion', () => {
  const world = portrait();
  world.drift = true;
  const b = spawn(world, animals[3], 230, 250);
  b.vx = 240;
  b.vy = -180;
  const advance = (seconds) => {
    for (let t = 0; t < seconds;) {
      const dt = world.stepSize;
      world.step(dt);
      t += dt;
    }
  };
  advance(1);
  const { x, y } = b;
  advance(5);
  assert.ok(Math.abs((b.x - x) - 11.2) < 0.1);
  assert.ok(Math.abs((b.y - y) + 8.4) < 0.1);
  world.drift = false;
  advance(1);
  assert.equal(Math.hypot(b.vx, b.vy), 0);
});

test('a drifting critter turns gently at both text and portrait edges', () => {
  for (const [start, direction] of [[145, -1], [536, 1]]) {
    const world = portrait();
    world.drift = true;
    const b = spawn(world, animals[0], start, 146);
    b.vx = 2.8 * direction;
    for (let i = 0; i < 300; i++) {
      assert.ok(world.step(world.stepSize));
      assert.ok(b.pts.every(([x]) => x >= 104.5 && x <= world.width + 0.5));
    }
    assert.ok(Math.abs(b.vx + 2.8 * direction) < 0.01);
    assert.equal(b.y, 146);
  }
});

test('eight arrivals have valid drops and distinct wall and body contact IDs', () => {
  const world = portrait();
  for (let i = 0; i < 8; i++) {
    const b = spawn(world, animals[i], 185 + (i % 4) * 85, 48 + 90 * Math.floor(i / 4));
    beginDrop(b, world.height);
    assert.ok(Number.isFinite(b.dropLeft) && b.dropLeft > 0);
  }
  const ids = [...world.bodies, ...world.walls].map(b => b.index);
  assert.equal(new Set(ids).size, ids.length);
});

test('every active sprite transfers momentum to a portrait on impact', () => {
  for (const [i, sprite] of sprites.entries()) {
    const world = portrait();
    const target = spawn(world, portraits[i % portraits.length], 420, 145);
    const moving = spawn(world, sprite, 270, 145);
    moving.vx = 1600;
    for (let j = 0; j < 28; j++) world.step();
    assert.ok(target.x > 420 && target.vx > 0, sprite.id);
    assert.ok(moving.vx < target.vx, sprite.id);
    assert.ok(Number.isFinite(moving.angle) && Number.isFinite(target.angle));
  }
});

test('eight mixed sprites fit in a mobile portrait during a fling', () => {
  const world = portrait();
  Object.assign(world, { width: 272, height: 240, rounding: 10, walls: [], drift: true });
  const source = spawn(world, animals[18], 40, 40);
  const others = ['giandujotti', 'japan-flag', 'churchkhelas', 'harry-du-bois', 'brian-limond', 'tteokbokki', 'blinchiki'];
  others.forEach((id, i) => spawn(world, additions.find(s => s.id === id), 36 + 66 * ((i + 1) % 4), 44 + 100 * Math.floor((i + 1) / 4)));
  source.vx = SPEED_MAX;
  source.vy = SPEED_MAX / 2;
  for (let i = 0; i < 500; i++) {
    world.step(world.stepSize);
    for (const b of world.bodies) {
      assert.ok(b.pts.every(([x, y]) => x >= -0.5 && x <= 272.5 && y >= -0.5 && y <= 240.5));
    }
  }
});

test('all active sprites drop, spin, drift and carry release velocity from a grab', () => {
  for (const sprite of sprites) {
    const world = portrait();
    world.drift = true;
    const b = spawn(world, sprite, 320, 55);
    assert.ok(b.im > 0 && b.ii > 0, sprite.id);
    beginDrop(b, world.height);
    b.vx = 90;
    b.spin = 2;
    world.step();
    assert.ok(b.vy > 0 && b.y > 55 && b.angle > 0, sprite.id);
    for (let i = 0; i < 300; i++) world.step();
    assert.equal(b.dropLeft, 0);
    const y = b.y;
    world.step(world.stepSize);
    assert.ok(b.y > y && b.x > 320, sprite.id);
    world.grab = { body: b, pointer: 1, x: b.x - 70, y: b.y, lx: 0, ly: 0 };
    for (let i = 0; i < 12; i++) world.step();
    world.grab = null;
    const x = b.x;
    for (let i = 0; i < 6; i++) world.step();
    assert.ok(b.x < x - 5 && b.vx < 0, sprite.id);
  }
});

test('eight portrait arrivals at one target have distinct, reachable positions on a phone', () => {
  const world = portrait();
  Object.assign(world, { width: 272, height: 240, rounding: 10, walls: [] });
  for (const sprite of portraits.slice(0, 8)) {
    const b = spawn(world, sprite, 130, 118);
    placeOpen(world, b, 130, 118);
    assert.ok(world.bodies.every(other => other === b || Math.hypot(other.x - b.x, other.y - b.y) > 38));
    assert.ok(b.pts.every(([x, y]) => x >= 0 && x <= 272 && y >= 0 && y <= 240));
  }
});

test('only the outbound McCarthy shift rolls, with equal ranges for both animals', () => {
  const author = 'cormac-mccarthy';
  for (const [roll, animal] of [[0, 'horse'], [0.49999, 'horse'], [0.5, 'greenfinch'], [0.99999, 'greenfinch']]) {
    assert.ok(canSplit({ id: author }, []) && canSplit({ id: animal }, []));
    assert.deepEqual(splitResult(author, () => roll), [animal]);
    assert.equal(wordIdentity(animal), author);
    assert.deepEqual(splitResult(animal, () => assert.fail()), [author]);
  }
  assert.deepEqual(splitResult('john-donne'), []);
});

test('compact tiles keep the same pivot and scale the entire collision hull and inertia', () => {
  for (const sprite of sprites) for (const mirrored of [false, true]) {
    const a = makeBody(sprite, 0, mirrored), b = makeBody(sprite, 0, mirrored, 0.9);
    assert.deepEqual([b.cx, b.cy], [a.cx, a.cy]);
    assert.deepEqual(b.local, a.local.map(([x, y]) => [x * 0.9, y * 0.9]));
    assert.ok(Math.abs(b.radius / a.radius - 0.9) < 1e-8);
    assert.ok(Math.abs(b.mass / a.mass - 0.81) < 1e-8);
    assert.ok(Math.abs(a.ii / b.ii - 0.9 ** 4) < 1e-8);
  }
});
