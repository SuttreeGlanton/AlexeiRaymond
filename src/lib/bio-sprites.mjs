export const serbia = 'serbia-flag', bosnia = 'bosnia-and-herzegovina-flag';
export const yugoslavia = 'yugoslavia-flag', russia = 'russia-flag', ussr = 'ussr-flag';
export const rabbit = 'rabbit';
export const pessoa = 'fernando-pessoa';

export function wordGroup(word, random = Math.random) {
  if (word !== 'rabbits' && word !== 'John Updike') return word;
  if (random() >= 0.1) return word;
  return word === 'rabbits' ? 'John Updike' : 'rabbits';
}

const reactions = [
  [serbia, bosnia, yugoslavia],
  [russia, 'uzbekistan-flag', ussr],
  [russia, 'us-flag', 'dove-with-an-olive-branch'],
  [pessoa, pessoa, pessoa],
];

// Rebuild only when the roster changes, outside the physics loop.
export function reactionPairs(bodies) {
  const pairs = [];
  for (const [first, second, result] of reactions) {
    const a = bodies.find(b => b.id === first);
    if (!a) continue;
    const b = bodies.find(b => b !== a && b.id === second);
    if (b) pairs.push({ a, b, result });
  }
  return pairs;
}

export function canSplit(body, pairs) {
  return body.id === yugoslavia || (body.id === pessoa && !pairs.some(pair => pair.result === pessoa));
}

export function rabbitPlan(bodies, limit, held) {
  const rabbits = bodies.filter(b => b.id === rabbit).length;
  const count = Math.min(rabbits, limit - rabbits);
  const free = limit - bodies.length;
  // An explicit takeover can replace even a merged flag, but never interrupt a drag.
  const evict = bodies.filter(b => b.id !== rabbit && b !== held).slice(0, Math.max(0, count - free));
  return { count: Math.min(count, free + evict.length), evict };
}
