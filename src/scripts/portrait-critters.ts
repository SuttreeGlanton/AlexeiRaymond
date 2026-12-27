import animals from '../data/critters.json';
import additions from '../data/bio-sprites.json';
import atlas from '../assets/page-visuals/Objects of Love.png?url';
import {
  beginScoop, bosnia, canSplit, coats, createRabbitHits, dostoevsky, isBrother, pessoa, rabbit, rabbitPlan,
  reactionPairs, rushdie, russia, serbia, splitResult, ussr, wordGroup, wordIdentity, yugoslavia
} from '../lib/bio-sprites.mjs';
import { createBioMotion } from '../lib/bio-motion.mjs';
import { beginDrop, createWorld, fitBody, makeBody, placeOpen, separatePair, separateTrio, SPEED_MAX, textWalls } from '../lib/critter-physics.mjs';
import { clamp } from '../lib/motion';

const size = 60;
const reunionMs = 270;
const compact = matchMedia('(max-width: 640px)');
const capacity = () => compact.matches ? 6 : 8;
const sheet = [...animals, ...additions];
// A null group is an interaction-only tile with no word of its own.
const rotation = sheet.filter(item => item.group);
type Sprite = typeof sheet[number];
type Row = { top: number; bottom: number; right: number };
type Slot = { node: HTMLButtonElement; index: number; reunion?: Animation };
type Body = ReturnType<typeof makeBody>;

function tilePosition(sprite: Sprite) {
  const cell = sheet.indexOf(sprite);
  return `${-(cell % 5) * size}px ${-Math.floor(cell / 5) * size}px`;
}

// The retiring portraits ride on the selected button, so their paths follow
// the pointer even if it keeps moving or releases into a fling mid-reunion.
function swoop(node: HTMLButtonElement, target: Body, sibling: Body, position: string) {
  const echo = document.createElement('span');
  echo.className = sibling.mirrored ? 'bio-echo mirrored' : 'bio-echo';
  echo.setAttribute('aria-hidden', 'true');
  echo.style.backgroundPosition = position;
  echo.style.transformOrigin = `${sibling.cx}px ${sibling.cy}px`;
  node.append(echo);
  const dx = sibling.x - target.x, dy = sibling.y - target.y;
  const c = Math.cos(target.angle), s = Math.sin(target.angle);
  const x = c * dx + s * dy, y = c * dy - s * dx;
  // Unwind by the shortest arc even after several full spins.
  const difference = sibling.angle - target.angle;
  const angle = Math.atan2(Math.sin(difference), Math.cos(difference));
  const pose = (u: number, v: number, turn: number, scale: number) =>
    `translate(${target.cx - sibling.cx + u}px, ${target.cy - sibling.cy + v}px) rotate(${turn}rad) scale(${scale})`;
  echo.animate([
    { transform: pose(x, y, angle, 1) },
    { transform: pose(0.52 * x - 0.12 * y, 0.52 * y + 0.12 * x, angle / 2, 0.86), offset: 0.6, opacity: 1 },
    { transform: pose(0, 0, 0, 0.38), opacity: 0 }
  ], { duration: reunionMs, easing: 'ease-in', fill: 'forwards' });
}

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
  // Decode once for the introduction or an earlier manual activation.
  const art = new Image();
  art.src = atlas;
  await art.decode();
  layer.style.setProperty('--bio-sprite-sheet', `url("${atlas}")`);
  const world = createWorld();
  const slots: Slot[] = [];
  const motion = createBioMotion(world, { wake, split: (body: Body) => split(slots[body.index]!), flicker });
  const hits = createRabbitHits(world, paintRabbit);
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  let frame = 0, last = 0, owed = 0;
  let visible = true;
  let geometry = '';
  let pairs = reactionPairs(world.bodies);
  let scoop: ReturnType<typeof beginScoop>;
  // A synthetic double-click after a double-tap can land on a newly split
  // brother under the finger. Remember the input across the whole layer.
  let touch = false;
  let hasRabbit = false;

  function rosterChanged() {
    pairs = reactionPairs(world.bodies);
    const active = world.bodies.some(b => b.id === rabbit);
    if (active !== hasRabbit) {
      hasRabbit = active;
      onRabbitChange(active);
    }
  }

  function setTile(slot: Slot, sprite: Sprite) {
    const body = world.bodies[slot.index]!;
    // A quick repeat may split Dostoevsky before the previous swoop ends.
    if (slot.reunion) {
      slot.reunion.cancel();
      slot.reunion = undefined;
      slot.node.replaceChildren();
    }
    body.id = sprite.id;
    body.name = sprite.name;
    body.group = sprite.group;
    // A merge may retain the blue portrait's button during a drag.
    slot.node.classList.remove('heteronym');
    slot.node.classList.toggle('mirrored', body.mirrored);
    const tinted = wordIdentity(sprite.id) === rushdie;
    slot.node.classList.toggle('tinted', tinted);
    slot.node.classList.toggle('adorned', tinted && sprite.id !== rushdie);
    slot.node.style.transformOrigin = `${body.cx}px ${body.cy}px`;
    paintTile(slot, sprite);
  }

  function paintTile(slot: Slot, sprite: Sprite) {
    slot.node.style.backgroundPosition = tilePosition(sprite);
    slot.node.setAttribute('aria-label', 'Toss ' + sprite.name);
  }

  function paintRabbit(body: Body, column: number) {
    const node = slots[body.index]!.node;
    const colour = coats[column]!.name;
    if (node.dataset.coat === colour) return;
    node.dataset.coat = colour;
    node.style.backgroundPosition = `${-column * size}px 0px`;
    node.setAttribute('aria-label', `Toss ${colour} rabbit`);
  }

  function flicker(body: Body) {
    const node = slots[body.index]!.node;
    const portrait = node.style.backgroundPosition;
    const bunny = tilePosition(sheet.find(item => item.id === rabbit)!);
    // Stepped frames never scroll past other tiles. The underlying button and
    // physical body stay Updike even while the rabbit is visible.
    return node.animate([0, 0.08, 0.21, 0.33, 0.51, 0.71, 0.82, 1].map((offset, i) => ({
      offset, backgroundPosition: i % 2 && offset < 1 ? bunny : portrait, easing: 'step-end'
    })), { duration: 1500 });
  }

  function draw() {
    for (const { node, index } of slots) {
      const b = world.bodies[index]!;
      node.style.transform = `translate(${b.x - b.cx}px, ${b.y - b.cy}px) rotate(${b.angle}rad)`;
    }
  }

  function step(dt?: number) {
    const moving = motion.step(dt);
    hits.step();
    if (world.grab && scoop?.()) {
      reunite(world.grab.body);
      return true;
    }
    for (const pair of pairs) {
      if (!world.touching(pair.a, pair.b)) continue;
      merge(pair);
      return true;
    }
    return moving;
  }

  function reunite(keep: Body) {
    scoop = undefined;
    const slot = slots[keep.index]!;
    const from = slot.node.style.backgroundPosition;
    const others = world.bodies.filter(b => b !== keep && isBrother(b.id));
    transformBody(keep, dostoevsky);
    for (const other of others) {
      if (!reduced.matches) swoop(slot.node, keep, other, slots[other.index]!.node.style.backgroundPosition);
      remove(other.index);
    }
    if (!others.length) rosterChanged();
    if (reduced.matches || !others.length) return;
    const animation = slot.reunion = slot.node.animate([
      { backgroundPosition: from }, { backgroundPosition: slot.node.style.backgroundPosition }
    ], { duration: reunionMs, easing: 'step-end' });
    animation.onfinish = () => {
      if (slot.reunion !== animation) return;
      slot.node.replaceChildren();
      slot.reunion = undefined;
    };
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
  function transformBody(body: Body, id: string) {
    const sprite = sheet.find(item => item.id === id)!;
    const { x, y, vx, vy, angle, spin } = body;
    motion.cancel(body);
    hits.forget(body);
    Object.assign(body, makeBody(sprite, body.index, body.mirrored), { x, y, vx, vy, angle, spin });
    fitBody(world, body);
    setTile(slots[body.index]!, sprite);
  }

  function tick(now: number) {
    frame = 0;
    owed = Math.min(0.05, owed + (now - last) / 1000);
    last = now;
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
    if (moving) frame = requestAnimationFrame(tick);
  }

  function wake() {
    world.quiet = 0;
    motion.sync(visible && !document.hidden);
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
      for (let i = 0; i < 1200 && step(); i++) { /* skip to rest */ }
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
    const key = JSON.stringify([left, top, rect.width, rect.height, radius, rows]);
    if (key === geometry) return;
    geometry = key;
    Object.assign(layer.style, {
      left: left + 'px', top: top + 'px', width: rect.width + 'px', height: rect.height + 'px', borderRadius: radius
    });
    const sx = rect.width / (world.width || rect.width), sy = rect.height / (world.height || rect.height);
    world.width = rect.width;
    world.height = rect.height;
    world.rounding = parseFloat(radius);
    world.walls = textWalls(rows, rect.height);
    for (const slot of slots) {
      const b = world.bodies[slot.index]!;
      b.x *= sx;
      b.y *= sy;
      fitBody(world, b);
    }
    draw();
    settleOrWake();
  }

  function split(slot: Slot) {
    const a = world.bodies[slot.index]!;
    if (!canSplit(a, pairs) || world.grab?.body === a) return;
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
      const outgoing = oldest(false, slot.index);
      if (outgoing < 0) return;
      remove(outgoing);
    }
    motion.cancel(a);
    const { x, y } = a;
    const mirror = a.id === pessoa || wordIdentity(a.id) === rushdie;
    if (a.id !== result[0]) transformBody(a, result[0]!);
    if (result.length === 1) {
      rosterChanged();
      draw();
      settleOrWake();
      return;
    }
    const members = [a];
    for (const id of result.slice(1)) {
      members.push(createSprite(sheet.find(item => item.id === id)!, mirror ? !a.mirrored : undefined));
    }
    const b = members[1]!;
    // If the heteronym survived eviction, the new portrait already has the original palette.
    if (a.id === pessoa && !slot.node.classList.contains('heteronym')) {
      const twin = slots[b.index]!;
      twin.node.classList.add('heteronym');
      twin.node.setAttribute('aria-label', 'Toss Fernando Pessoa’s heteronym');
    }
    if (members.length === 3) separateTrio(world, members);
    else separatePair(world, a, b, mirror);
    draw();
    if (!reduced.matches) {
      for (const body of members) {
        slots[body.index]!.node.animate([
          { translate: `${x - body.x}px ${y - body.y}px` }, { translate: '0px 0px' }
        ], { duration: 140, easing: 'ease-out' });
      }
    }
    settleOrWake();
  }

  function bind(slot: Slot) {
    const button = slot.node;
    const b = world.bodies[slot.index]!;
    let flipped = false;
    function toggleFlag() {
      if (b.id === ussr) {
        // A merged USSR is a result in its own right until flipped back.
        flipped = false;
        setTile(slot, sheet.find(item => item.id === russia)!);
        rosterChanged();
      } else if (b.id === russia) {
        // Grabbing Russia flips the art, but a fling still counts as Russia.
        flipped = !flipped;
        paintTile(slot, sheet.find(item => item.id === (flipped ? ussr : russia))!);
      }
    }
    const point = (e: PointerEvent) => {
      const box = layer.getBoundingClientRect();
      return { x: clamp(e.clientX - box.left, 0, box.width), y: clamp(e.clientY - box.top, 0, box.height), t: e.timeStamp };
    };
    let trail: ReturnType<typeof point>[] = [];
    let tapStart: ReturnType<typeof point> | undefined;
    let lastTap = -Infinity;
    button.addEventListener('contextmenu', (event) => event.preventDefault());
    button.addEventListener('dblclick', (e) => {
      // Touch already acted on pointerup. A synthetic dblclick would undo a shift.
      if (e.button === 0 && !touch) split(slot);
    });
    button.addEventListener('pointerdown', (e) => {
      if (e.button !== 0 || world.grab) return;
      e.preventDefault();
      button.setPointerCapture(e.pointerId);
      toggleFlag();
      const p = point(e);
      // A drag that caused a merge must not count as the first tap on its result.
      touch = e.pointerType === 'touch';
      tapStart = touch && canSplit(b, pairs) ? p : undefined;
      const dx = p.x - b.x, dy = p.y - b.y;
      trail = [p];
      const c = Math.cos(b.angle), s = Math.sin(b.angle);
      b.dropLeft = 0;
      world.grab = { body: b, pointer: e.pointerId, x: p.x, y: p.y, lx: c * dx + s * dy, ly: -s * dx + c * dy };
      scoop = beginScoop(world, b);
      wake();
    });
    button.addEventListener('pointermove', (e) => {
      if (world.grab?.pointer !== e.pointerId || world.grab.body !== b) return;
      const p = point(e);
      if (tapStart && Math.hypot(p.x - tapStart.x, p.y - tapStart.y) > 10) tapStart = undefined;
      if (p.x !== world.grab.x || p.y !== world.grab.y) hits.arm(b);
      world.grab.x = p.x;
      world.grab.y = p.y;
      trail = trail.filter(({ t }) => p.t - t < 90);
      trail.push(p);
    });
    const release = (e: PointerEvent) => {
      if (world.grab?.pointer !== e.pointerId || world.grab.body !== b) return;
      world.grab = null;
      scoop = undefined;
      const from = trail.find(({ t }) => e.timeStamp - t < 90);
      const p = point(e);
      const tap = tapStart && e.type === 'pointerup' && p.t - tapStart.t < 350 &&
        Math.hypot(p.x - tapStart.x, p.y - tapStart.y) <= 10;
      if (tap && p.t - lastTap < 350) {
        lastTap = -Infinity;
        split(slot);
        return;
      }
      lastTap = tap ? p.t : -Infinity;
      let vx = 0, vy = 0;
      if (from && e.type === 'pointerup' && !reduced.matches) {
        const dt = Math.max(0.016, (p.t - from.t) / 1000);
        vx = (p.x - from.x) / dt;
        vy = (p.y - from.y) / dt;
      }
      const speed = Math.hypot(vx, vy);
      if (e.type !== 'pointerup') hits.forget(b);
      else if (speed > 3) hits.arm(b);
      if (speed > Math.hypot(b.vx, b.vy)) {
        const scale = Math.min(1, SPEED_MAX / speed);
        b.vx = vx * scale;
        b.vy = vy * scale;
      }
      settleOrWake();
    };
    for (const event of ['pointerup', 'pointercancel', 'lostpointercapture'] as const) button.addEventListener(event, release);
    // Keyboard and assistive clicks toss the same object.
    button.addEventListener('click', (e) => {
      if (e.detail !== 0 || world.grab) return;
      motion.cancel(b);
      toggleFlag();
      b.dropLeft = 0;
      b.vx = b.x < world.width / 2 ? 340 : -340;
      b.vy = -690;
      b.spin = b.vx / 60;
      hits.arm(b);
      settleOrWake();
    });
  }

  function remove(i: number) {
    hits.forget(world.bodies[i]!);
    motion.cancel(world.bodies[i]!);
    const [old] = slots.splice(i, 1);
    old!.node.remove();
    world.bodies.splice(old!.index, 1);
    slots.forEach((slot, index) => {
      slot.index = index;
      world.bodies[index]!.index = index;
    });
    world.resetContacts();
    rosterChanged();
  }

  // Resizing and ordinary non-flag spawns leave the merged flag in play.
  function oldest(allowMerged = false, exceptIndex = -1) {
    return world.bodies.findIndex(b => b.index !== exceptIndex && b !== world.grab?.body && (allowMerged || b.id !== yugoslavia));
  }

  compact.addEventListener('change', () => {
    while (slots.length > capacity()) remove(oldest());
    layout();
  });

  const next = new Map<string, number>();

  function add(value: string, source: 'word' | 'intro') {
    const group = source === 'word' ? wordGroup(value) : value;
    const swapped = group !== value;
    const options = rotation.filter((item) => item.group === group);
    if (!options.length) return;
    const start = next.get(group) ?? Math.floor(Math.random() * options.length);
    const sprite = [...options.slice(start), ...options.slice(0, start)]
      .find((item) => swapped || !world.bodies.some((body) => wordIdentity(body.id) === item.id));
    if (!sprite) return;
    // A surprise rabbit can join the opening rabbit. Re-drop Updike instead of cloning him.
    const existing = swapped && sprite.id !== rabbit ? world.bodies.find(b => b.id === sprite.id) : undefined;
    if (existing && existing === world.grab?.body) return;
    const outgoing = existing?.index ?? (slots.length >= capacity() ? oldest(sprite.id.endsWith('-flag')) : -1);
    // The merged tile represents both countries until it splits or cycles out.
    if ((sprite.id === serbia || sprite.id === bosnia) &&
      world.bodies.some(b => b.id === yugoslavia && b.index !== outgoing)) return;
    next.set(group, (options.indexOf(sprite) + 1) % options.length);

    if (outgoing >= 0) remove(outgoing);
    drop(sprite);
    draw();
    settleOrWake();
  }

  function multiplyRabbits() {
    const { count, evict } = rabbitPlan(world.bodies, capacity(), world.grab?.body);
    if (!count) return;
    const sprite = rotation.find(item => item.id === rabbit)!;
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
    b.vx = (Math.random() - 0.5) * 145;
    b.spin = (Math.random() - 0.5) * 5;
  }

  function createSprite(sprite: Sprite, mirrored = Math.random() < 0.5) {
    const index = slots.length;
    const b = makeBody(sprite, index, mirrored);
    world.bodies[index] = b;
    const node = document.createElement('button');
    const slot: Slot = { node, index };
    node.type = 'button';
    node.className = 'bio-sprite';
    setTile(slot, sprite);
    bind(slot);
    layer.append(node);
    slots.push(slot);
    rosterChanged();
    return b;
  }

  function sync() {
    if (visible && !document.hidden) {
      if (!reduced.matches) wake();
    } else {
      world.grab = null;
      scoop = undefined;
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
  reduced.addEventListener('change', settleOrWake);
  // The desktop right inset still changes after the photo reaches its width cap.
  window.addEventListener('resize', layout);
  window.addEventListener('pageshow', layout);
  layout();
  return { add, layout, multiplyRabbits };
}
