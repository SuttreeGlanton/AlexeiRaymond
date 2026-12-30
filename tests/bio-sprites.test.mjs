import test from 'node:test';
import assert from 'node:assert/strict';
import animals from '../src/data/critters.json' with { type: 'json' };
import additions from '../src/data/bio-sprites.json' with { type: 'json' };
import { alpha, createWordRotation, oldestRemovable, openingSprite, wordIdentity } from '../src/lib/bio-sprites.mjs';

const sheet = [...animals, ...additions];
const roster = (...ids) => ids.map((id, index) => ({ id, index }));

test('cycling words visit their own tiles once before repeating, without the interaction-only tiles', () => {
  const choose = createWordRotation(sheet);
  for (const group of new Set(sheet.map(item => item.group).filter(Boolean))) {
    if (group === 'Uzbekistan.') continue;
    const options = sheet.filter(item => item.group === group);
    const pick = () => choose(group, 'word', [], 8, undefined, () => 0.5).sprite;
    const round = options.map(pick);
    assert.deepEqual(new Set(round), new Set(options), group);
    assert.equal(pick(), round[0], group);
  }
  assert.equal(choose(null, 'word', [], 8), undefined);
});

test('Uzbekistan draws independently on every click and reuses its place unless held', () => {
  const choose = createWordRotation(sheet);
  const modern = 'uzbekistan-flag', historic = 'uzbek-ssr-flag';
  const group = 'Uzbekistan.';
  assert.deepEqual(sheet.filter(s => s.group === group).map(s => s.id), [modern, historic]);
  for (const limit of [6, 8]) {
    const bodies = roster('rabbit');
    const pick = (roll, held) => choose(group, 'word', bodies, limit, held, () => roll);
    const first = pick(0);
    assert.equal(first.sprite.id, modern);
    assert.equal(first.outgoing, -1);
    bodies.push({ ...first.sprite, index: 1 });
    for (const [roll, id] of [[0.499999, modern], [0.5, historic], [0.999999, historic], [0, modern]]) {
      const plan = pick(roll);
      assert.equal(plan.sprite.id, id);
      assert.equal(plan.outgoing, 1);
      bodies[1] = { ...plan.sprite, index: 1 };
    }
    while (bodies.length < limit) bodies.push({ id: 'rabbit', index: bodies.length });
    assert.equal(pick(0.5).outgoing, 1);
    assert.equal(pick(0.5, bodies[1]), undefined);
  }
});

test('occupied tiles are skipped without losing the next turn or sharing it between portraits', () => {
  const choose = createWordRotation(sheet);
  const dogs = sheet.filter(item => item.group === 'dogs').map(item => item.id);
  const pick = (bodies, rotation = choose) => rotation('dogs', 'word', bodies, 6, undefined, () => 0)?.sprite.id;
  assert.equal(pick(roster(dogs[0])), dogs[1]);
  assert.equal(pick(roster(...dogs)), undefined);
  assert.equal(pick([], createWordRotation(sheet)), dogs[0]);
  for (const id of dogs.slice(2)) assert.equal(pick([]), id);
  assert.equal(pick([]), dogs[0]);
});

test('Hadji and the red admiral rotate in their animal groups and share their author slot', () => {
  for (const [group, author, alternate] of [
    ['dogs', 'james-salter', 'english-shepherd'],
    ['insects', 'vladimir-nabokov', 'red-admiral']
  ]) {
    const choose = createWordRotation(sheet);
    const ids = sheet.filter(item => item.group === group).map(item => item.id);
    const authorWord = sheet.find(item => item.id === author).group;
    const pick = (bodies, word = group) => choose(word, 'word', bodies, 8, undefined, () => 0)?.sprite.id;
    assert.ok(ids.includes(alternate));
    const otherAnimals = ids.filter(id => id !== alternate);
    assert.equal(pick(roster(...otherAnimals)), alternate);
    assert.equal(pick(roster(...ids)), undefined);
    assert.equal(pick(roster(...otherAnimals, author)), undefined);
    assert.equal(pick(roster(alternate), authorWord), undefined);
    assert.equal(pick([], authorWord), author);
    assert.notEqual(pick(roster(alternate)), alternate);
  }
});

test('a transformed tile still reserves its original word', () => {
  const choose = createWordRotation(sheet);
  for (const { id } of sheet) {
    const identity = wordIdentity(id);
    if (identity === id) continue;
    const word = sheet.find(item => item.id === identity).group;
    assert.equal(choose(word, 'word', roster(id), 8), undefined, id);
  }
});

test('the empty shoulder introduction chooses Alpha one fifth of the time and never consumes the dogs rotation', () => {
  assert.equal(sheet.find(item => item.id === alpha).name, 'Alpha');
  const choose = createWordRotation(sheet);
  for (const [roll, id] of [[0, alpha], [0.199999, alpha], [0.2, 'rabbit'], [0.999999, 'rabbit']]) {
    let calls = 0;
    const random = () => { calls++; return roll; };
    assert.equal(choose('rabbits', 'intro', [], 6, undefined, random).sprite.id, id);
    assert.equal(calls, 1);
    assert.equal(openingSprite(() => roll), id);
  }
  assert.equal(choose('rabbits', 'intro', roster('bull-terrier'), 6, undefined, () => 0).sprite.id, 'rabbit');
  assert.equal(choose('dogs', 'word', [], 6, undefined, () => 0).sprite.id, 'bull-terrier');
  const otherDogs = sheet.filter(s => s.group === 'dogs' && s.id !== alpha).map(s => s.id);
  assert.equal(choose('dogs', 'word', roster(...otherDogs), 6, undefined, () => 0).sprite.id, alpha);
  assert.equal(choose('dogs', 'word', roster(...otherDogs, alpha), 6, undefined, () => 0), undefined);
});

test('the rabbit introduction never swaps with Updike, a surprise rabbit can join it and a held Updike cannot be replaced', () => {
  const choose = createWordRotation(sheet);
  const bodies = roster('rabbit', 'john-updike');
  const roll = () => 0;
  assert.equal(choose('rabbits', 'intro', [], 6, undefined, () => 0.5).sprite.id, 'rabbit');
  const extra = choose('John Updike', 'word', bodies, 6, undefined, roll);
  assert.equal(extra.sprite.id, 'rabbit');
  assert.equal(extra.outgoing, -1);
  assert.equal(choose('rabbits', 'word', bodies, 6, bodies[1], roll), undefined);
  const replacement = choose('rabbits', 'word', bodies, 6, undefined, roll);
  assert.equal(replacement.sprite.id, 'john-updike');
  assert.equal(replacement.outgoing, 1);
});

test('resizing, splitting and ordinary drops protect the merged flag and the active drag at both limits', () => {
  for (const limit of [6, 8]) {
    const choose = createWordRotation(sheet);
    const bodies = roster('yugoslavia-flag', 'john-updike', 'fyodor-dostoevsky', 'rabbit',
      'salman-rushdie', 'gecko', 'hedgehog', 'plum').slice(0, limit);
    const held = bodies[1];
    assert.equal(oldestRemovable(bodies, held), 2);
    assert.equal(oldestRemovable(bodies, held, { preserve: bodies[2] }), 3);
    assert.equal(choose('sake', 'word', bodies, limit, held).outgoing, 2);
    for (const word of ['Serbia.', 'Bosnia.']) {
      assert.equal(choose(word, 'word', bodies.slice(0, -1), limit, held), undefined);
      assert.equal(choose(word, 'word', bodies, limit, bodies[0]), undefined);
      assert.equal(choose(word, 'word', bodies, limit, held).outgoing, 0);
    }
  }
});
