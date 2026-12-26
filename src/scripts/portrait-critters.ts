import animals from '../data/critters.json';
import atlas from '../assets/page-visuals/critters.png?url';
import { beginDrop, createWorld, fitBody, makeBody, placeCopy, SPEED_MAX, textWalls } from '../lib/critter-physics.mjs';
import { clamp } from '../lib/motion';

const size = 60;
const limit = 6;
// Keep the full atlas order for rendering. Only these entries can be picked.
const rotation = animals.filter(({ id }) => id !== 'gecko' && id !== 'greyhound');
type Animal = typeof animals[number];
type Row = { top: number; bottom: number; right: number };
type Slot = { word: HTMLElement; button: HTMLButtonElement; index: number; source?: Slot };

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
  // Start the first fall only once the artwork can be painted.
  const art = new Image();
  art.src = atlas;
  await art.decode();
  const world = createWorld();
  const slots: Slot[] = [];
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  let frame = 0, last = 0, owed = 0;
  let visible = true;
  let geometry = '';

  function draw() {
    for (const { button, index } of slots) {
      const b = world.bodies[index]!;
      button.style.transform = `translate(${b.x - b.cx}px, ${b.y - b.cy}px) rotate(${b.angle}rad)`;
    }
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
      moving = world.step(dt);
      owed -= dt;
      dirty = true;
    }
    if (dirty) draw();
    if (moving) frame = requestAnimationFrame(tick);
  }

  function wake() {
    world.quiet = 0;
    if (frame || !visible || document.hidden || !slots.length) return;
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
      for (let i = 0; i < 1200 && world.step(); i++) { /* skip to rest */ }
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
    for (const b of world.bodies) {
      b.x *= sx;
      b.y *= sy;
      fitBody(world, b);
    }
    draw();
    settleOrWake();
  }

  function bind(slot: Slot) {
    const { button, index } = slot;
    let press: { x: number; y: number; t: number } | undefined;
    const isTap = (e: PointerEvent) => press && e.timeStamp - press.t < 400
      && Math.hypot(e.clientX - press.x, e.clientY - press.y) <= (e.pointerType === 'touch' ? 9 : 5);
    const point = (e: PointerEvent) => {
      const box = layer.getBoundingClientRect();
      return { x: clamp(e.clientX - box.left, 0, box.width), y: clamp(e.clientY - box.top, 0, box.height), t: e.timeStamp };
    };
    let trail: ReturnType<typeof point>[] = [];
    button.addEventListener('pointerdown', (e) => {
      if (e.button !== 0 || world.grab) return;
      e.preventDefault();
      button.setPointerCapture(e.pointerId);
      const b = world.bodies[index]!, p = point(e);
      const dx = p.x - b.x, dy = p.y - b.y, c = Math.cos(b.angle), s = Math.sin(b.angle);
      b.dropLeft = 0;
      world.grab = { body: b, pointer: e.pointerId, x: p.x, y: p.y, lx: c * dx + s * dy, ly: -s * dx + c * dy };
      press = { x: e.clientX, y: e.clientY, t: e.timeStamp };
      trail = [p];
      wake();
    });
    button.addEventListener('pointermove', (e) => {
      if (world.grab?.pointer !== e.pointerId || world.grab.body.index !== index) return;
      const p = point(e);
      if (!isTap(e)) press = undefined;
      world.grab.x = p.x;
      world.grab.y = p.y;
      trail = trail.filter(({ t }) => p.t - t < 90);
      trail.push(p);
    });
    const release = (e: PointerEvent) => {
      if (world.grab?.pointer !== e.pointerId || world.grab.body.index !== index) return;
      const b = world.grab.body;
      world.grab = null;
      if (e.type === 'pointerup' && isTap(e)) {
        copy(slot);
        return;
      }
      const from = trail.find(({ t }) => e.timeStamp - t < 90);
      if (from && e.type === 'pointerup' && !reduced.matches) {
        const p = point(e), dt = Math.max(0.016, (p.t - from.t) / 1000);
        const vx = (p.x - from.x) / dt, vy = (p.y - from.y) / dt;
        const speed = Math.hypot(vx, vy);
        if (speed > Math.hypot(b.vx, b.vy)) {
          const scale = Math.min(1, SPEED_MAX / speed);
          b.vx = vx * scale;
          b.vy = vy * scale;
        }
      }
      settleOrWake();
    };
    for (const event of ['pointerup', 'pointercancel', 'lostpointercapture'] as const) button.addEventListener(event, release);
    // Native keyboard and assistive clicks have no pointer release.
    button.addEventListener('click', (e) => {
      if (e.detail === 0 && !world.grab) copy(slot);
    });
    button.setAttribute('aria-keyshortcuts', 'Shift+Enter');
    button.addEventListener('keydown', (e) => {
      if (e.key !== 'Enter') return;
      if (e.repeat) return e.preventDefault();
      if (!e.shiftKey) return;
      e.preventDefault();
      if (world.grab) return;
      const b = world.bodies[index]!;
      b.dropLeft = 0;
      b.vx = b.x < world.width / 2 ? 340 : -340;
      b.vy = -690;
      b.spin = b.vx / 60;
      settleOrWake();
    });
  }

  function createSlot(word: HTMLElement, source?: Slot) {
    const button = document.createElement('button');
    button.type = 'button';
    const slot = { word, button, index: slots.length, source };
    bind(slot);
    layer.append(button);
    slots.push(slot);
    return slot;
  }

  function copy(slot: Slot) {
    const from = world.bodies[slot.index]!;
    if (slots.length >= limit) {
      if (!reduced.matches) from.spin = from.spin > 0 ? -2 : 2;
      settleOrWake();
      return;
    }
    const source = slot.source ?? slot;
    const animal = rotation.find((a) => a.id === from.id)!;
    show(createSlot(source.word, source), animal, slot);
  }

  function paint(slot: Slot, animal: Animal, from?: Slot) {
    const { button, index } = slot;
    const old = world.bodies[index];
    const b = makeBody(animal, index);
    if (old) {
      const held = world.grab?.body === old;
      Object.assign(b, { x: old.x, y: old.y, angle: old.angle, vx: old.vx, vy: old.vy, spin: old.spin });
      b.dropLeft = old.dropLeft;
      if (held) world.grab!.body = b;
      else if (!reduced.matches && Math.abs(b.spin) < 1) b.spin = 2;
    } else if (from) {
      placeCopy(world, b, world.bodies[from.index]!);
    } else {
      b.x = world.width * [0.55, 0.27, 0.8][index % 3]!;
      b.y = b.radius + 3;
      beginDrop(b, world.height);
      b.vx = (Math.random() - 0.5) * 145;
      b.spin = (Math.random() - 0.5) * 5;
    }
    fitBody(world, b);
    world.bodies[index] = b;
    const cell = animals.indexOf(animal);
    button.style.backgroundImage = `url("${atlas}")`;
    button.style.backgroundPosition = `${-(cell % 5) * size}px ${-Math.floor(cell / 5) * size}px`;
    button.style.transformOrigin = `${b.cx}px ${b.cy}px`;
  }

  function show(slot: Slot, animal: Animal, from?: Slot) {
    // Copies follow one original, even when a copy is tapped again.
    paint(slot, animal, from);
    const action = slots.length < limit ? 'Copy ' : 'Nudge ';
    for (const other of slots) {
      if (other.source === slot) paint(other, animal);
      other.button.setAttribute('aria-label', action + world.bodies[other.index]!.name);
    }
    draw();
    settleOrWake();
  }

  const next = new Map<string, number>();
  // Reserve by sprite ID across the entire portrait, including animals
  // whose word currently names a food. Recheck after each change in a beat.
  function choose(group: string) {
    const options = rotation.filter((a) => a.group === group);
    const start = next.get(group) ?? Math.floor(Math.random() * options.length);
    for (let offset = 0; offset < options.length; offset++) {
      const i = (start + offset) % options.length;
      const animal = options[i]!;
      if (world.bodies.some((b) => b.id === animal.id)) continue;
      next.set(group, (i + 1) % options.length);
      return animal;
    }
  }

  function add(word: HTMLElement, group: string) {
    const animal = choose(group);
    if (!animal) {
      // All variants are already present. Take turns acknowledging taps
      // without consuming a spare slot or displacing another category.
      const existing = slots.find((s) => !s.source && world.bodies[s.index]!.group === group);
      if (!existing) return;
      existing.word = word;
      slots.splice(slots.indexOf(existing), 1);
      slots.push(existing);
      const b = world.bodies[existing.index]!;
      if (!reduced.matches && world.grab?.body !== b) {
        b.spin = b.spin > 0 ? -3 : 3;
        wake();
      }
      return;
    }
    if (slots.length < limit) {
      show(createSlot(word), animal);
      return;
    }
    // A new word can reclaim a copy before it displaces another category.
    const held = slots.find((s) => world.grab?.body === world.bodies[s.index]);
    const available = slots.filter((s) => s !== held && s !== held?.source);
    const slot = available.find((s) => s.source)
      ?? available.find((s) => s.word === word && world.bodies[s.index]!.group !== group)
      ?? available.find((s) => s.word === word)
      ?? available.find((s) => world.bodies[s.index]!.group !== s.word.textContent)
      ?? available.find((s) => slots.some((other) => s !== other && s.word === other.word))
      ?? available[0]!;
    slots.splice(slots.indexOf(slot), 1);
    slot.word = word;
    slot.source = undefined;
    slots.push(slot);
    show(slot, animal);
  }

  function follow(word: HTMLElement, group: string) {
    for (const slot of slots) {
      if (slot.source || slot.word !== word || world.bodies[slot.index]!.group === group) continue;
      const animal = choose(group);
      if (animal) {
        show(slot, animal);
        continue;
      }
      // A one-of-a-kind sprite may still belong to a word that rotated
      // away. Transfer its binding while keeping both bodies in place.
      const other = slots.find((s) => !s.source && s.word !== word && world.bodies[s.index]!.group === group);
      if (other) [slot.word, other.word] = [other.word, slot.word];
    }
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
  return { add, follow, layout };
}
