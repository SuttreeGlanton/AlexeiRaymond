import {
  canSplit, createRabbitHits, createWordRotation, dostoevsky, freedSpirit, isBrother, oldestRemovable, pessoa, rabbit, rabbitPlan,
  reactionPairs, rushdie, russia, splitResult, ussr, wordIdentity
} from '../lib/bio-sprites.mjs';
import { createBioMotion, makePortraitBody, tileScale } from '../lib/bio-motion.mjs';
import { swapMs } from '../lib/tile-morph.mjs';
import { beginDrop, createWorld, fitBody, placeOpen, separatePair, separateTrio, textWalls } from '../lib/critter-physics.mjs';
import { createPortraitEffects } from './portrait-effects';
import { createMorphs } from './portrait-morph';
import { shoulderDrop } from './portrait-intro';
import { createPortraitInput } from './portrait-input';
import {
  animateSplit, loadTiles, markHeteronym, paintRabbit, paintTile, setTile, sheet, spriteFor, swoop,
  type Slot, type Sprite
} from './portrait-tiles';

const compact = matchMedia('(max-width: 640px)');
const capacity = () => compact.matches ? 6 : 8;
type Row = { top: number; bottom: number; right: number };
type Body = ReturnType<typeof makePortraitBody>;

// Measure only painted text, without wrapping it in extra spans or counting
// the biography's hidden copies. All overlapping lines enter from the left.
function measureWords(copy: HTMLElement, frame: DOMRect) {
  const rows: Row[] = [];
  const walker = document.createTreeWalker(copy, NodeFilter.SHOW_TEXT);
  const range = document.createRange();
  while (walker.nextNode()) {
    const node = walker.currentNode;
    const parent = node.parentElement!;
    if (parent.closest('.sr-only, .bio-reserve, .love-reserve, .inspiration-reserve, .page-visual, script, style')) continue;
    for (const match of (node.textContent ?? '').matchAll(/\S+/g)) {
      range.setStart(node, match.index);
      range.setEnd(node, match.index + match[0].length);
      for (const rect of range.getClientRects()) {
        if (!rect.width || rect.right <= frame.left || rect.top >= frame.bottom || rect.bottom <= frame.top) continue;
        const top = rect.top - frame.top - 4, bottom = rect.bottom - frame.top + 4;
        const right = rect.right - frame.left + 5;
        const row = rows.find((line) => Math.abs(line.top - top) < 4);
        if (row) {
          row.right = Math.max(row.right, right);
          row.bottom = Math.max(row.bottom, bottom);
        } else rows.push({ top, bottom, right });
      }
    }
  }
  return rows;
}

export async function mount(layer: HTMLElement, photo: HTMLElement, onRabbitChange: (active: boolean) => void) {
  const art = await loadTiles(layer);
  const world = createWorld();
  const slots: Slot[] = [];
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const effects = createPortraitEffects(layer, reduced, world, liberate);
  const morphs = createMorphs(art, reduced);
  const choose = createWordRotation(sheet);
  const motion = createBioMotion(world, {
    wake, split, flicker(body: Body) {
      wake();
      return morphs.flicker(slots[body.index]!);
    }
  });
  const hits = createRabbitHits(world, (body: Body, column: number) => paintRabbit(slots[body.index]!.node, column));
  const input = createPortraitInput(layer, world, {
    reduced, hits, split, toggleFlag, releaseIntro, wake, settleOrWake,
    canDouble: body => effects.canActivate(body) || canSplit(body, pairs),
    cancelMotion: motion.cancel
  });
  let frame = 0, last = 0, owed = 0;
  let visible = true;
  let geometry = '';
  let pairs = reactionPairs(world.bodies);
  let hasRabbit = false;
  let intro: ReturnType<typeof shoulderDrop> | undefined;

  function releaseIntro() {
    if (!intro) return;
    intro = undefined;
    const body = slots[0]!.body;
    fitBody(world, body);
    // Start a gentle slide on a tap. A grab or toss takes over immediately.
    if (!reduced.matches) {
      body.vx = -70;
      body.vy = 46;
    }
    settleOrWake();
  }

  function rosterChanged() {
    pairs = reactionPairs(world.bodies);
    const active = world.bodies.some(b => b.id === rabbit);
    if (active !== hasRabbit) {
      hasRabbit = active;
      onRabbitChange(active);
    }
  }

  function position({ node, body: b }: Slot) {
    node.style.transform = `translate(${b.x - b.cx}px, ${b.y - b.cy}px) rotate(${b.angle}rad) scale(${b.scale})`;
  }

  function draw() {
    for (const slot of slots) position(slot);
    effects.draw();
  }

  function step(dt?: number) {
    const moving = motion.step(dt);
    effects.step(dt);
    hits.step();
    if (world.grab && input.scooped()) {
      reunite(world.grab.body);
      return true;
    }
    for (const pair of pairs) {
      if (!world.touching(pair.a, pair.b)) continue;
      merge(pair);
      return true;
    }
    return moving || effects.settling();
  }

  function reunite(keep: Body) {
    const slot = slots[keep.index]!;
    const others = world.bodies.filter(b => b !== keep && isBrother(b.id));
    transformBody(keep, dostoevsky, others.length ? 'reunion' : 'swap');
    for (const other of others) {
      if (!reduced.matches) swoop(slot, slots[other.index]!);
      remove(other.index);
    }
    if (!others.length) rosterChanged();
  }

  function merge({ a, b, result }: typeof pairs[number]) {
    // Merge only after the solver finishes. Preserve a live drag or keyboard focus.
    const keepB = world.grab ? world.grab.body === b : document.activeElement === slots[b.index]!.node;
    const keep = keepB ? b : a, other = keepB ? a : b;
    if (world.grab?.body !== keep) {
      keep.x = (a.x + b.x) / 2;
      keep.y = (a.y + b.y) / 2;
      keep.vx = (a.vx + b.vx) / 2;
      keep.vy = (a.vy + b.vy) / 2;
      keep.spin = (a.spin + b.spin) / 2;
    }
    transformBody(keep, result);
    remove(other.index);
  }

  // Swap the pivot, mass and outline in place so the pointer, handlers and
  // solver keep the same object, speed and orientation through a transformation.
  function transformBody(body: Body, id: string, kind: 'swap' | 'split' | 'reunion' = 'swap') {
    const sprite = spriteFor(id);
    const slot = slots[body.index]!;
    const from = slot.tile;
    const { x, y, vx, vy, angle, spin, scale } = body;
    motion.cancel(body);
    effects.forget(body);
    hits.forget(body);
    Object.assign(body, makePortraitBody(sprite, body.index, body.mirrored, compact.matches), { x, y, vx, vy, angle, spin });
    fitBody(world, body);
    setTile(slot, sprite);
    morphs.change(slot, from, kind);
    effects.track(slot);
    // Ease out the old size on top of the moving button's live transform.
    if (scale !== body.scale && !reduced.matches) {
      slot.node.animate([
        { transform: `scale(${scale / body.scale})` }, { transform: 'scale(1)' }
      ], { duration: swapMs, composite: 'add', easing: 'ease-in-out' });
    }
  }

  // Preserve the original button and its captures. The moving light's
  // position and velocity become those of the smaller collision body.
  function liberate(slot: Slot, flight: { x: number; y: number; vx: number; vy: number },
    impulse: { x: number; y: number }) {
    const { body } = slot;
    const { index, angle } = body;
    const sprite = spriteFor(freedSpirit);
    motion.cancel(body);
    hits.forget(body);
    morphs.forget(slot);
    Object.assign(body, makePortraitBody(sprite, index, false, compact.matches), flight, { angle });
    const grab = world.grab;
    if (reduced.matches || grab?.body === body) {
      body.vx = body.vy = 0;
    } else {
      body.vx += impulse.x;
      body.vy += impulse.y;
    }
    fitBody(world, body);
    if (grab?.body === body) {
      const dx = grab.x - body.x, dy = grab.y - body.y;
      const c = Math.cos(angle), s = Math.sin(angle);
      grab.lx = c * dx + s * dy;
      grab.ly = -s * dx + c * dy;
    }
    setTile(slot, sprite);
    position(slot);
    world.resetContacts();
    rosterChanged();
  }

  function tick(now: number) {
    frame = 0;
    owed = Math.min(0.05, owed + (now - last) / 1000);
    last = now;
    if (intro) {
      const falling = intro.advance(owed);
      owed = 0;
      draw();
      if (falling) frame = requestAnimationFrame(tick);
      return;
    }
    let moving = true;
    let dirty = false;
    while (moving) {
      const dt = motion.stepSize;
      if (owed < dt) break;
      moving = step(dt);
      owed -= dt;
      dirty = true;
    }
    if (dirty) draw();
    const changing = morphs.pulse(now);
    if (effects.pulse(now) || moving || changing) frame = requestAnimationFrame(tick);
  }

  function wake() {
    world.quiet = 0;
    motion.sync(!intro && visible && !document.hidden);
    if (frame || !visible || document.hidden || !world.bodies.length) return;
    last = performance.now();
    owed = 0;
    frame = requestAnimationFrame(tick);
  }

  function settleOrWake() {
    world.drift = !reduced.matches;
    world.resetContacts();
    if (reduced.matches && !world.grab) {
      motion.sync(false);
      cancelAnimationFrame(frame);
      frame = 0;
      if (intro) intro.advance(Infinity);
      else for (let i = 0; i < 1200 && step(); i++) { /* skip to rest */ }
      draw();
    } else wake();
  }

  function layout() {
    const rect = photo.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const outer = layer.parentElement!.getBoundingClientRect();
    const radius = getComputedStyle(photo).borderTopLeftRadius;
    const left = rect.left - outer.left, top = rect.top - outer.top;
    const rows = getComputedStyle(photo).position === 'absolute' ? measureWords(photo.parentElement!, rect) : [];
    const key = JSON.stringify([compact.matches, left, top, rect.width, rect.height, radius, rows]);
    if (key === geometry) return;
    geometry = key;
    Object.assign(layer.style, {
      left: left + 'px', top: top + 'px', width: rect.width + 'px', height: rect.height + 'px', borderRadius: radius
    });
    const sx = rect.width / (world.width || rect.width), sy = rect.height / (world.height || rect.height);
    let resized = world.width !== rect.width || world.height !== rect.height;
    world.width = rect.width;
    world.height = rect.height;
    world.rounding = parseFloat(radius);
    world.walls = textWalls(rows, rect.height);
    for (const { body: b } of slots) {
      const scale = tileScale(b.id, compact.matches);
      if (b.scale !== scale) {
        resized = true;
        const { x, y, angle, vx, vy, spin, dropLeft } = b;
        if (world.grab?.body === b) {
          world.grab.lx *= scale / b.scale;
          world.grab.ly *= scale / b.scale;
        }
        Object.assign(b, makePortraitBody(spriteFor(b.id), b.index, b.mirrored, compact.matches), { x, y, angle, vx, vy, spin, dropLeft });
      }
      b.x *= sx;
      b.y *= sy;
      fitBody(world, b);
    }
    intro?.layout(world.width, world.height);
    if (resized) effects.reset();
    draw();
    settleOrWake();
  }

  function split(a: Body) {
    const slot = slots[a.index]!;
    if (world.grab?.body === a || a.absent || effects.opening(a)) return;
    if (effects.canActivate(a)) {
      motion.cancel(a);
      effects.activate(slot);
      settleOrWake();
      return;
    }
    if (!canSplit(a, pairs)) return;
    if (isBrother(a.id)) {
      if (world.grab && isBrother(world.grab.body.id)) return;
      reunite(a);
      draw();
      settleOrWake();
      return;
    }
    const result = splitResult(a.id);
    if (!result.length) return;
    // One-to-one shifts need no eviction. A trio may need two openings.
    while (slots.length + result.length - 1 > capacity()) {
      const outgoing = oldestRemovable(world.bodies, world.grab?.body, { preserve: a });
      if (outgoing < 0) return;
      remove(outgoing);
    }
    motion.cancel(a);
    const { x, y } = a;
    const from = slot.tile;
    const mirror = a.id === pessoa || wordIdentity(a.id) === rushdie;
    if (a.id !== result[0]) transformBody(a, result[0]!, result.length > 1 ? 'split' : 'swap');
    if (result.length === 1) {
      rosterChanged();
      draw();
      settleOrWake();
      return;
    }
    const members = [a];
    for (const id of result.slice(1)) {
      const member = createSprite(spriteFor(id), mirror ? !a.mirrored : undefined);
      members.push(member);
      morphs.change(slots[member.index]!, from, 'split', a.mirrored);
    }
    const b = members[1]!;
    if (a.id === pessoa) markHeteronym(slot, slots[b.index]!);
    if (members.length === 3) separateTrio(world, members);
    else separatePair(world, a, b, mirror);
    draw();
    if (!reduced.matches) {
      for (const body of members) {
        animateSplit(slots[body.index]!.node, x - body.x, y - body.y);
      }
    }
    settleOrWake();
  }

  function toggleFlag(b: Body) {
    const slot = slots[b.index]!;
    const from = slot.tile;
    if (b.id === ussr) {
      // A merged USSR is a result in its own right until flipped back.
      slot.flipped = false;
      const sprite = spriteFor(russia);
      // Both flags share a hull. Change identity without interrupting the grab.
      b.id = sprite.id;
      b.name = sprite.name;
      b.group = sprite.group;
      setTile(slot, sprite);
      rosterChanged();
    } else if (b.id === russia) {
      // Grabbing Russia flips the art, but a fling still counts as Russia.
      slot.flipped = !slot.flipped;
      paintTile(slot, spriteFor(slot.flipped ? ussr : russia));
    } else return;
    morphs.change(slot, from);
  }

  function remove(i: number) {
    morphs.forget(slots[i]!);
    effects.forget(world.bodies[i]!);
    hits.forget(world.bodies[i]!);
    motion.cancel(world.bodies[i]!);
    const [old] = slots.splice(i, 1);
    old!.node.remove();
    world.bodies.splice(i, 1);
    world.bodies.forEach((body, index) => { body.index = index; });
    world.resetContacts();
    rosterChanged();
  }

  compact.addEventListener('change', () => {
    while (slots.length > capacity()) remove(oldestRemovable(world.bodies, world.grab?.body));
    layout();
  });

  function add(value: string, source: 'word' | 'intro') {
    if (source === 'word') releaseIntro();
    const plan = choose(value, source, world.bodies, capacity(), world.grab?.body);
    if (!plan) return;
    const { sprite, outgoing } = plan;
    if (outgoing >= 0) remove(outgoing);
    // A word activated before the intro has already started ordinary play.
    if (source === 'intro' && !slots.length) {
      intro = shoulderDrop(createSprite(sprite, true), photo);
      intro.layout(world.width, world.height);
    } else drop(sprite);
    draw();
    settleOrWake();
  }

  function multiplyRabbits() {
    releaseIntro();
    const { count, evict } = rabbitPlan(world.bodies, capacity(), world.grab?.body);
    if (!count) return;
    const sprite = spriteFor(rabbit);
    for (const body of evict) remove(body.index);
    for (let i = 0; i < count; i++) drop(sprite);
    draw();
    settleOrWake();
  }

  function drop(sprite: Sprite) {
    const b = createSprite(sprite);
    const x = world.width * [0.55, 0.27, 0.8][b.index % 3]!;
    placeOpen(world, b, x, b.radius + 3);
    beginDrop(b, world.height);
    if (b.drifts) {
      b.vx = (Math.random() - 0.5) * 145;
      b.spin = (Math.random() - 0.5) * 5;
    }
  }

  function createSprite(sprite: Sprite, mirrored = Math.random() < 0.5) {
    const index = slots.length;
    const b = makePortraitBody(sprite, index, mirrored, compact.matches);
    world.bodies[index] = b;
    const node = document.createElement('button');
    const slot: Slot = { node, body: b, tile: sprite };
    node.type = 'button';
    node.className = 'bio-sprite';
    setTile(slot, sprite);
    effects.track(slot);
    input.bind(node, b);
    layer.append(node);
    slots.push(slot);
    rosterChanged();
    return b;
  }

  function sync() {
    if (visible && !document.hidden) {
      if (!reduced.matches) wake();
    } else {
      effects.reset();
      morphs.reset();
      input.cancelGrab();
      hits.clear();
      motion.sync(false);
      cancelAnimationFrame(frame);
      frame = 0;
    }
  }
  const resize = new ResizeObserver(layout);
  resize.observe(photo);
  resize.observe(layer.parentElement!);
  new IntersectionObserver(([entry]) => { visible = entry!.isIntersecting; sync(); }).observe(photo);
  document.fonts.addEventListener('loadingdone', layout);
  document.addEventListener('visibilitychange', sync);
  reduced.addEventListener('change', () => { effects.reset(); morphs.reset(); settleOrWake(); });
  // The desktop right inset still changes after the photo reaches its width cap.
  window.addEventListener('resize', layout);
  window.addEventListener('pageshow', layout);
  layout();
  return { add, layout, multiplyRabbits };
}
