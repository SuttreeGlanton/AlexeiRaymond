import animals from '../data/critters.json';
import additions from '../data/bio-sprites.json';
import atlas from '../assets/page-visuals/critters.png?url';
import { beginDrop, createWorld, fitBody, makeBody, placeOpen, separatePair, SPEED_MAX, textWalls } from '../lib/critter-physics.mjs';
import { clamp } from '../lib/motion';

const size = 60;
const compact = matchMedia('(max-width: 640px)');
const capacity = () => compact.matches ? 6 : 8;
// Tile order includes the two parked animals so their positions never shift.
const sheet = [...animals, ...additions];
// A null group is an interaction-only tile with no word of its own.
const rotation = sheet.filter(({ id, group }) => group && id !== 'gecko' && id !== 'greyhound');
const serbia = 'serbia-flag', bosnia = 'bosnia-and-herzegovina-flag';
const yugoslavia = 'yugoslavia-flag', russia = 'russia-flag', ussr = 'ussr-flag';
type Sprite = typeof sheet[number];
type Row = { top: number; bottom: number; right: number };
type Slot = { node: HTMLButtonElement; index: number };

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

export async function mount(layer: HTMLElement, photo: HTMLElement) {
  // Decode once, on the first word activation.
  const art = new Image();
  art.src = atlas;
  await art.decode();
  const world = createWorld();
  const slots: Slot[] = [];
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  let frame = 0, last = 0, owed = 0;
  let visible = true;
  let geometry = '';


  function setTile(slot: Slot, sprite: Sprite) {
    // Flag variants share their hull and pivot, so keep the live body and pointer capture.
    const body = world.bodies[slot.index]!;
    body.id = sprite.id;
    body.name = sprite.name;
    body.group = sprite.group;
    const cell = sheet.indexOf(sprite);
    slot.node.style.backgroundPosition = `${-(cell % 5) * size}px ${-Math.floor(cell / 5) * size}px`;
    slot.node.setAttribute('aria-label', 'Toss ' + sprite.name);
  }

  function draw() {
    for (const { node, index } of slots) {
      const b = world.bodies[index]!;
      node.style.transform = `translate(${b.x - b.cx}px, ${b.y - b.cy}px) rotate(${b.angle}rad)`;
    }
  }

  function step(dt?: number) {
    const moving = world.step(dt);
    const a = world.bodies.find(b => b.id === serbia);
    if (!a) return moving;
    const b = world.bodies.find(b => b.id === bosnia);
    if (!b || !world.touching(a, b)) return moving;

    // Merge only after the solver finishes. Preserve a live drag or keyboard focus.
    const keepB = world.grab ? world.grab.body === b : document.activeElement === slots[b.index]!.node;
    const keep = keepB ? b : a, other = keepB ? a : b;
    if (world.grab?.body !== keep) {
      keep.x = (a.x + b.x) / 2;
      keep.y = (a.y + b.y) / 2;
      keep.vx = (a.vx + b.vx) / 2;
      keep.vy = (a.vy + b.vy) / 2;
      keep.spin = (a.spin + b.spin) / 2;
      fitBody(world, keep);
    }
    keep.dropLeft = 0;
    setTile(slots[keep.index]!, sheet.find(item => item.id === yugoslavia)!);
    remove(other.index);
    return true;
  }

  function tick(now: number) {
    frame = 0;
    owed = Math.min(0.05, owed + (now - last) / 1000);
    last = now;
    let moving = true;
    let dirty = false;
    while (moving) {
      const dt = world.stepSize;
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
    if (frame || !visible || document.hidden || !world.bodies.length) return;
    last = performance.now();
    owed = 0;
    frame = requestAnimationFrame(tick);
  }

  function settleOrWake() {
    world.drift = !reduced.matches;
    world.resetContacts();
    if (reduced.matches && !world.grab) {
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
    if (a.id !== yugoslavia || world.grab?.body === a) return;
    // Evict before changing the tile so oldest() skips the merged flag.
    if (slots.length >= capacity()) remove(oldest());
    const { x, y } = a;
    setTile(slot, sheet.find(item => item.id === serbia)!);
    const b = createSprite(sheet.find(item => item.id === bosnia)!);
    separatePair(world, a, b);
    draw();
    if (!reduced.matches) {
      for (const body of [a, b]) {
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
    function toggleFlag() {
      if (b.id !== russia && b.id !== ussr) return;
      const nextId = b.id === russia ? ussr : russia;
      setTile(slot, sheet.find(item => item.id === nextId)!);
    }
    const point = (e: PointerEvent) => {
      const box = layer.getBoundingClientRect();
      return { x: clamp(e.clientX - box.left, 0, box.width), y: clamp(e.clientY - box.top, 0, box.height), t: e.timeStamp };
    };
    let trail: ReturnType<typeof point>[] = [];
    let tapStart: ReturnType<typeof point> | undefined;
    let lastTap = -Infinity;
    button.addEventListener('dblclick', (e) => {
      if (e.button === 0) split(slot);
    });
    button.addEventListener('pointerdown', (e) => {
      if (e.button !== 0 || world.grab) return;
      e.preventDefault();
      button.setPointerCapture(e.pointerId);
      toggleFlag();
      const p = point(e);
      // Touch browsers do not all synthesize dblclick. Never count a drag
      // that made the two flags collide as the first tap on Yugoslavia.
      tapStart = e.pointerType === 'touch' && b.id === yugoslavia ? p : undefined;
      const dx = p.x - b.x, dy = p.y - b.y;
      trail = [p];
      const c = Math.cos(b.angle), s = Math.sin(b.angle);
      b.dropLeft = 0;
      world.grab = { body: b, pointer: e.pointerId, x: p.x, y: p.y, lx: c * dx + s * dy, ly: -s * dx + c * dy };
      wake();
    });
    button.addEventListener('pointermove', (e) => {
      if (world.grab?.pointer !== e.pointerId || world.grab.body !== b) return;
      const p = point(e);
      if (tapStart && Math.hypot(p.x - tapStart.x, p.y - tapStart.y) > 10) tapStart = undefined;
      world.grab.x = p.x;
      world.grab.y = p.y;
      trail = trail.filter(({ t }) => p.t - t < 90);
      trail.push(p);
    });
    const release = (e: PointerEvent) => {
      if (world.grab?.pointer !== e.pointerId || world.grab.body !== b) return;
      world.grab = null;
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
      toggleFlag();
      b.dropLeft = 0;
      b.vx = b.x < world.width / 2 ? 340 : -340;
      b.vy = -690;
      b.spin = b.vx / 60;
      settleOrWake();
    });
  }

  function remove(i: number) {
    const [old] = slots.splice(i, 1);
    old!.node.remove();
    world.bodies.splice(old!.index, 1);
    slots.forEach((slot, index) => {
      slot.index = index;
      world.bodies[index]!.index = index;
    });
    world.resetContacts();
  }

  // Resizing and non-flag spawns must leave the merged flag in play.
  function oldest(allowMerged = false) {
    return world.bodies.findIndex(b => b !== world.grab?.body && (allowMerged || b.id !== yugoslavia));
  }

  compact.addEventListener('change', () => {
    while (slots.length > capacity()) remove(oldest());
    layout();
  });

  const next = new Map<string, number>();

  function add(group: string) {
    const options = rotation.filter((item) => item.group === group);
    if (!options.length) return;
    const start = next.get(group) ?? Math.floor(Math.random() * options.length);
    const sprite = [...options.slice(start), ...options.slice(0, start)]
      .find((item) => !world.bodies.some((body) => body.id === item.id || (item.id === russia && body.id === ussr)));
    if (!sprite) return;
    const outgoing = slots.length >= capacity() ? oldest(sprite.id.endsWith('-flag')) : -1;
    // The merged tile represents both countries until it splits or cycles out.
    if ((sprite.id === serbia || sprite.id === bosnia) &&
      world.bodies.some(b => b.id === yugoslavia && b.index !== outgoing)) return;
    next.set(group, (options.indexOf(sprite) + 1) % options.length);

    if (outgoing >= 0) remove(outgoing);
    const b = createSprite(sprite);
    const x = world.width * [0.55, 0.27, 0.8][b.index % 3]!;
    placeOpen(world, b, x, b.radius + 3);
    beginDrop(b, world.height);
    b.vx = (Math.random() - 0.5) * 145;
    b.spin = (Math.random() - 0.5) * 5;
    draw();
    settleOrWake();
  }

  function createSprite(sprite: Sprite) {
    const index = slots.length;
    const b = makeBody(sprite, index);
    world.bodies[index] = b;
    const node = document.createElement('button');
    const slot: Slot = { node, index };
    node.type = 'button';
    setTile(slot, sprite);
    bind(slot);
    node.style.transformOrigin = `${b.cx}px ${b.cy}px`;
    node.className = 'bio-sprite';
    node.style.backgroundImage = `url("${atlas}")`;
    layer.append(node);
    slots.push(slot);
    return b;
  }

  function sync() {
    if (visible && !document.hidden) {
      if (!reduced.matches) wake();
    } else {
      world.grab = null;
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
  return { add, layout };
}
