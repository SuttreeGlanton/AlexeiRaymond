export const serbia = 'serbia-flag', bosnia = 'bosnia-and-herzegovina-flag';
export const yugoslavia = 'yugoslavia-flag', russia = 'russia-flag', ussr = 'ussr-flag';
export const rabbit = 'rabbit';

// Keep parked cells in the atlas so every other tile stays in place.
export function inRoster(sprite) {
  return !['gecko', 'greyhound', 'honey-bee'].includes(sprite.id);
}

const reactions = [
  [serbia, bosnia, yugoslavia],
  [russia, 'uzbekistan-flag', ussr],
  [russia, 'us-flag', 'dove-with-an-olive-branch'],
];

// Rebuild only when the roster changes, outside the physics loop.
export function reactionPairs(bodies) {
  const pairs = [];
  for (const [first, second, result] of reactions) {
    const a = bodies.find(b => b.id === first);
    if (!a) continue;
    const b = bodies.find(b => b.id === second);
    if (b) pairs.push({ a, b, result });
  }
  return pairs;
}

export function rabbitPlan(bodies, limit, held) {
  const rabbits = bodies.filter(b => b.id === rabbit).length;
  const count = Math.min(rabbits, limit - rabbits);
  const free = limit - bodies.length;
  // An explicit takeover can replace even a merged flag, but never interrupt a drag.
  const evict = bodies.filter(b => b.id !== rabbit && b !== held).slice(0, Math.max(0, count - free));
  return { count: Math.min(count, free + evict.length), evict };
}
