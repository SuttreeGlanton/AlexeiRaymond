import animals from '../data/critters.json';
import additions from '../data/bio-sprites.json';
import atlas from '../assets/page-visuals/Objects of Love.png?url';
import { coats, rabbit, rushdie, wordIdentity } from '../lib/bio-sprites.mjs';
import type { makeBody } from '../lib/critter-physics.mjs';

const size = 60;
const reunionMs = 270;
export const sheet = [...animals, ...additions];
export type Sprite = typeof sheet[number];
type Body = ReturnType<typeof makeBody>;
export type Slot = { node: HTMLButtonElement; body: Body; reunion?: Animation; flipped?: boolean };

export function spriteFor(id: string) {
  return sheet.find(item => item.id === id)!;
}

export async function loadTiles(layer: HTMLElement) {
  // Decode once for the introduction or an earlier manual activation.
  const art = new Image();
  art.src = atlas;
  await art.decode();
  layer.style.setProperty('--bio-sprite-sheet', `url("${atlas}")`);
}

function tilePosition(sprite: Sprite) {
  const cell = sheet.indexOf(sprite);
  return `${-(cell % 5) * size}px ${-Math.floor(cell / 5) * size}px`;
}

// The retiring portraits ride on the selected button, so their paths follow
// the pointer even if it keeps moving or releases into a fling mid-reunion.
export function swoop(slot: Slot, other: Slot) {
  const { node, body: target } = slot;
  const { body: sibling } = other;
  const echo = document.createElement('span');
  echo.className = sibling.mirrored ? 'bio-echo mirrored' : 'bio-echo';
  echo.setAttribute('aria-hidden', 'true');
  echo.style.backgroundPosition = other.node.style.backgroundPosition;
  echo.style.transformOrigin = `${sibling.cx}px ${sibling.cy}px`;
  node.append(echo);
  const dx = (sibling.x - target.x) / target.scale, dy = (sibling.y - target.y) / target.scale;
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

export function setTile(slot: Slot, sprite: Sprite) {
  const { body } = slot;
  // A quick repeat may split Dostoevsky before the previous swoop ends.
  if (slot.reunion) {
    slot.reunion.cancel();
    slot.reunion = undefined;
    slot.node.replaceChildren();
  }
  // A merge may retain the blue portrait's button during a drag.
  slot.node.classList.remove('heteronym');
  slot.node.classList.toggle('mirrored', body.mirrored);
  slot.node.classList.toggle('sunlit', sprite.id === 'sun');
  const tinted = wordIdentity(sprite.id) === rushdie;
  slot.node.classList.toggle('tinted', tinted);
  slot.node.classList.toggle('adorned', tinted && sprite.id !== rushdie);
  slot.node.style.transformOrigin = `${body.cx}px ${body.cy}px`;
  paintTile(slot, sprite);
}

export function paintTile(slot: Slot, sprite: Sprite) {
  slot.node.style.backgroundPosition = tilePosition(sprite);
  slot.node.setAttribute('aria-label', 'Toss ' + sprite.name);
}

// If the blue twin survived eviction, the new portrait already has the original palette.
export function markHeteronym(original: Slot, twin: Slot) {
  if (original.node.classList.contains('heteronym')) return;
  twin.node.classList.add('heteronym');
  twin.node.setAttribute('aria-label', 'Toss Fernando Pessoa’s heteronym');
}

export function paintRabbit(node: HTMLButtonElement, column: number) {
  const colour = coats[column]!.name;
  if (node.dataset.coat === colour) return;
  node.dataset.coat = colour;
  node.style.backgroundPosition = `${-column * size}px 0px`;
  node.setAttribute('aria-label', `Toss ${colour} rabbit`);
}

export function flicker(node: HTMLButtonElement) {
  const portrait = node.style.backgroundPosition;
  const bunny = tilePosition(spriteFor(rabbit));
  // Stepped frames never scroll past other tiles. The underlying button and
  // physical body stay Updike even while the rabbit is visible.
  return node.animate([0, 0.08, 0.21, 0.33, 0.51, 0.71, 0.82, 1].map((offset, i) => ({
    offset, backgroundPosition: i % 2 && offset < 1 ? bunny : portrait, easing: 'step-end'
  })), { duration: 1500 });
}

export function finishReunion(slot: Slot, from: string) {
  const animation = slot.reunion = slot.node.animate([
    { backgroundPosition: from }, { backgroundPosition: slot.node.style.backgroundPosition }
  ], { duration: reunionMs, easing: 'step-end' });
  animation.onfinish = () => {
    if (slot.reunion !== animation) return;
    slot.node.replaceChildren();
    slot.reunion = undefined;
  };
}

export function animateSplit(node: HTMLButtonElement, dx: number, dy: number) {
  node.animate([
    { translate: `${dx}px ${dy}px` }, { translate: '0px 0px' }
  ], { duration: 140, easing: 'ease-out' });
}
