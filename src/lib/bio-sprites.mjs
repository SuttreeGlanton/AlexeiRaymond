export const serbia = 'serbia-flag', bosnia = 'bosnia-and-herzegovina-flag';
export const yugoslavia = 'yugoslavia-flag', russia = 'russia-flag', ussr = 'ussr-flag';
export const rabbit = 'rabbit';
export const alpha = 'saddleback-dog';

// Roll once for an empty portrait's shoulder introduction.
export function openingSprite(random = Math.random) {
  return random() < 0.2 ? alpha : rabbit;
}
export const pessoa = 'fernando-pessoa';
export const dove = 'dove-with-an-olive-branch';
export const rushdie = 'salman-rushdie';
export const freedSpirit = 'iron-spirit';
export const pocketWatch = 'pocket-watch';
const horns = 'rushdie-horns', halo = 'rushdie-halo';
// Both sides use the same slot and reserve the original author's word.
const alternates = new Map([
  ['william-carlos-williams', ['plum']],
  ['lev-tolstoy', ['napoleon']],
  ['bret-easton-ellis', ['patrick-bateman']],
  ['j-r-r-tolkien', ['sun']],
  ['max-weber', ['iron-cage']],
  ['vladimir-mayakovsky', ['a-cloud-in-trousers']],
  ['harry-du-bois', ['disco-ball']],
  ['adam-curtis', ['the-century-of-the-self']],
  ['cormac-mccarthy', ['horse', 'greenfinch']],
  ['william-faulkner', [pocketWatch]],
  ['erich-maria-remarque', ['stahlhelm']],
  ['vladimir-nabokov', ['red-admiral']],
  ['james-salter', ['english-shepherd']],
  ['marcel-proust', ['madeleine']]
]);
const authors = new Map([...alternates].flatMap(([author, choices]) => choices.map(id => [id, author])));
// A watch dial has a fixed clockwise reading, unlike a portrait.
export function tileMirrored(id, mirrored) {
  return id !== pocketWatch && mirrored;
}

export const dostoevsky = 'fyodor-dostoevsky';
const raskolnikov = 'rodion-raskolnikov';
const brothers = new Set(['dmitri-karamazov', 'pavel-smerdyakov', 'ivan-karamazov', 'alyosha-karamazov']);
export const isBrother = id => brothers.has(id);

// A transformed portrait still occupies its author's place in the word rotation.
export function wordIdentity(id) {
  if (id === freedSpirit) return 'max-weber';
  if (id === horns || id === halo) return rushdie;
  if (id === raskolnikov || isBrother(id)) return dostoevsky;
  if (id === ussr) return russia;
  return authors.get(id) ?? id;
}

export function wordGroup(word, random = Math.random) {
  if (word !== 'rabbits' && word !== 'John Updike') return word;
  if (random() >= 0.1) return word;
  return word === 'rabbits' ? 'John Updike' : 'rabbits';
}

// Shrinking the portrait, splitting a tile and adding an ordinary word all
// protect a live drag and the merged flag. A new flag may replace the latter.
/** @param {{ preserve?: { id: string }, allowMerged?: boolean }} [options] */
export function oldestRemovable(bodies, held, options = {}) {
  const { preserve, allowMerged } = options;
  return bodies.findIndex(b => b !== preserve && b !== held && (allowMerged || b.id !== yugoslavia));
}

// Keep the rotation cursor per portrait. Only a successful drop consumes a turn.
export function createWordRotation(sheet) {
  const rotation = sheet.filter(item => item.group);
  const next = new Map();

  return function choose(value, source, bodies, limit, held, random = Math.random) {
    if (source === 'intro' && !bodies.length) {
      const id = openingSprite(random);
      const sprite = rotation.find(item => item.id === id);
      if (sprite) return { sprite, outgoing: -1 };
    }
    const group = source === 'word' ? wordGroup(value, random) : value;
    const swapped = group !== value;
    const options = rotation.filter((item) => item.group === group);
    if (!options.length) return;
    // Dual-use animal tiles also reserve their author identity, in either direction.
    // Both eras share one place. Draw afresh even when the last flag is still on screen.
    const reroll = group === 'Uzbekistan.';
    const start = next.get(group) ?? Math.floor(random() * options.length);
    const sprite = reroll ? options[start] : [...options.slice(start), ...options.slice(0, start)]
      .find((item) => swapped || !bodies.some((body) => wordIdentity(body.id) === wordIdentity(item.id)));
    if (!sprite) return;
    // A surprise rabbit can join the opening rabbit. Re-drop Updike instead of cloning him.
    const existing = reroll ? bodies.find(b => b.group === group) :
      swapped && sprite.id !== rabbit ? bodies.find(b => b.id === sprite.id) : undefined;
    if (existing && existing === held) return;
    const outgoing = existing?.index ?? (bodies.length < limit ? -1 :
      oldestRemovable(bodies, held, { allowMerged: sprite.id.endsWith('-flag') }));
    // The merged tile represents both countries until it splits or cycles out.
    if ((sprite.id === serbia || sprite.id === bosnia) &&
      bodies.some(b => b.id === yugoslavia && b.index !== outgoing)) return;
    if (!reroll) next.set(group, (options.indexOf(sprite) + 1) % options.length);
    return { sprite, outgoing };
  };
}

const reactions = [
  [serbia, bosnia, yugoslavia],
  [russia, 'uzbekistan-flag', ussr],
  [russia, 'uzbek-ssr-flag', ussr],
  [russia, 'us-flag', dove],
  [pessoa, pessoa, pessoa],
  [horns, halo, rushdie],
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

// Only the two split portraits can call their partner in from a distance.
// Match the actual body, since both Pessoas have the same sprite ID.
export function reunionPartner(body, pairs) {
  for (const { a, b, result } of pairs) {
    if (result !== pessoa && result !== rushdie) continue;
    if (body === a) return b;
    if (body === b) return a;
  }
}

export function canSplit(body, pairs) {
  if (body.id === freedSpirit || body.id === pocketWatch) return false;
  const id = wordIdentity(body.id);
  if (id === pessoa || id === rushdie) return !pairs.some(pair => pair.result === id);
  return id === yugoslavia || alternates.has(id) || id === dostoevsky;
}

// Roll only once the gesture is complete. A shift reuses the existing slot.
export function splitResult(id, random = Math.random) {
  if (id === pocketWatch) return []; // It stops the world instead of changing back.
  const choices = alternates.get(id);
  if (choices) return [choices.length === 1 ? choices[0] : choices[Math.floor(random() * choices.length)]];
  const author = authors.get(id);
  if (author) return [author];
  switch (id) {
    case yugoslavia: return [serbia, bosnia];
    case pessoa: return [pessoa, pessoa];
    case halo: return [halo, horns];
    case horns:
    case rushdie: return [horns, halo];
    case raskolnikov: return [dostoevsky];
    case dostoevsky:
      if (random() < 0.25) return [raskolnikov];
      return [random() < 0.1 ? 'pavel-smerdyakov' : 'dmitri-karamazov', 'ivan-karamazov', 'alyosha-karamazov'];
    default: return [];
  }
}

// Remember each distinct sibling touched in this drag. A tap, a passive
// collision or a second grab cannot complete a previous sweep.
export function beginScoop(world, body) {
  const grab = world.grab;
  if (!isBrother(body.id) || grab?.body !== body) return;
  const siblings = world.bodies.filter(b => b !== body && isBrother(b.id));
  if (siblings.length !== 2) return;
  const { x, y } = grab;
  let moved = false, first = false, second = false;
  return () => {
    if (world.grab !== grab || !isBrother(body.id)) return false;
    moved ||= Math.hypot(grab.x - x, grab.y - y) > 3;
    if (!moved) return false;
    first ||= world.touching(body, siblings[0]);
    second ||= world.touching(body, siblings[1]);
    return first && second && siblings.every(b => world.bodies.includes(b));
  };
}

// Match the visible fur, shell, food or flag field, ignoring outlines and trim.
// The order also determines the columns of the build-time rabbit strip.
export const coats = [
  { name: 'grey', sources: ['russian-blue', 'greyhound'] },
  { name: 'black', sources: ['tuxedo-cat', 'chimp'] },
  { name: 'blue', sources: ['scotland-flag', 'sweden-flag', bosnia, 'gecko'] },
  { name: 'green', sources: ['rose-chafer', 'soju', 'praying-mantis', 'chameleon', 'greenfinch'] },
  { name: 'red', sources: ['ladybug', 'red-ant', 'churchkhelas', 'tteokbokki'] },
  { name: 'yellow', sources: ['honey-bee', 'bumblebee', 'blinchiki', 'madeleine', 'sun'] },
  { name: 'purple', sources: ['cuberdons', 'plum'] },
  { name: 'orange', sources: ['orangutan', 'horned-lizard', 'cocker-spaniel'] },
  { name: 'brown', sources: ['giandujotti', 'hedgehog', 'horse'] },
  { name: 'tan', sources: ['snow-monkey', 'pilmeni'] },
  { name: 'white', sources: ['bull-terrier', dove, 'sake', 'japan-flag', 'south-korea-flag'] }
];
const coatIndex = new Map(coats.flatMap(({ sources }, column) => sources.map(id => [id, column])));

// Only a deliberate throw starts a colour. A dyed rabbit can then pass it on
// through ordinary contact. Keep the coat with the body across grabs and resizes.
export function createRabbitHits(world, paint) {
  const throws = new Set();
  const dyed = new Map();

  function transfer(source, coat, overwrite) {
    for (const target of world.bodies) {
      if (target === source || target.id !== rabbit || dyed.get(target) === coat) continue;
      if (!overwrite && dyed.has(target)) continue;
      if (!world.touching(source, target)) continue;
      if (coats[coat].name === 'white') dyed.delete(target);
      else dyed.set(target, coat);
      paint(target, coat);
    }
  }

  return {
    arm(body) {
      if (coatIndex.has(body.id) || dyed.has(body)) throws.add(body);
    },
    disarm(body) { throws.delete(body); },
    forget(body) { throws.delete(body); dyed.delete(body); },
    clear() { throws.clear(); },
    step() {
      for (const source of throws) {
        const coat = coatIndex.get(source.id) ?? dyed.get(source);
        if (coat !== undefined) transfer(source, coat, true);
        if (Math.hypot(source.vx, source.vy) <= 3) throws.delete(source);
      }
      // Two different colours can coexist until one is deliberately flung at the other.
      for (const [source, coat] of dyed) {
        if (!throws.has(source)) transfer(source, coat, false);
      }
    }
  };
}

export function rabbitPlan(bodies, limit, held) {
  const rabbits = bodies.filter(b => b.id === rabbit).length;
  const count = Math.min(rabbits, limit - rabbits);
  const free = limit - bodies.length;
  // An explicit takeover can replace even a merged flag, but never interrupt a drag.
  const evict = bodies.filter(b => b.id !== rabbit && b !== held).slice(0, Math.max(0, count - free));
  return { count: Math.min(count, free + evict.length), evict };
}
