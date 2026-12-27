import test from 'node:test';
import assert from 'node:assert/strict';
import animals from '../src/data/critters.json' with { type: 'json' };
import additions from '../src/data/bio-sprites.json' with { type: 'json' };
import { createWordRotation, oldestRemovable, wordIdentity } from '../src/lib/bio-sprites.mjs';

const sheet = [...animals, ...additions];
const roster = (...ids) => ids.map((id, index) => ({ id, index }));

test('each word cycles through its own tiles once before repeating, without the interaction-only tiles', () => {
  const choose = createWordRotation(sheet);
  for (const group of new Set(sheet.map(item => item.group).filter(Boolean))) {
    const options = sheet.filter(item => item.group === group);
    const pick = () => choose(group, 'word', [], 8, undefined, () => 0.5).sprite;
    const round = options.map(pick);
    assert.deepEqual(new Set(round), new Set(options), group);
    assert.equal(pick(), round[0], group);
  }
  assert.equal(choose(null, 'word', [], 8), undefined);
});

test('occupied tiles are skipped without losing the next turn or sharing it between portraits', () => {
  const choose = createWordRotation(sheet);
  const dogs = sheet.filter(item => item.group === 'dogs').map(item => item.id);
  const pick = (bodies, rotation = choose) => rotation('dogs', 'word', bodies, 6, undefined, () => 0)?.sprite.id;
  assert.equal(pick(roster(dogs[0])), dogs[1]);
  assert.equal(pick(roster(...dogs)), undefined);
  assert.equal(pick([], createWordRotation(sheet)), dogs[0]);
  assert.equal(pick([]), dogs[2]);
  assert.equal(pick([]), dogs[0]);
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

test('the introduction never swaps, a surprise rabbit can join it and a held Updike cannot be replaced', () => {
  const choose = createWordRotation(sheet);
  const bodies = roster('rabbit', 'john-updike');
  const roll = () => 0;
  assert.equal(choose('rabbits', 'intro', [], 6, undefined, roll).sprite.id, 'rabbit');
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
