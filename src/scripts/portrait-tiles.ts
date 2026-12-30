import animals from '../data/critters.json';
import additions from '../data/bio-sprites.json';
import atlas from '../assets/page-visuals/Objects of Love.png?url';
import { coats, freedSpirit, pocketWatch, rabbit, rushdie, tileMirrored, wordIdentity } from '../lib/bio-sprites.mjs';
import { atlasLayout, splitMs } from '../lib/tile-morph.mjs';
import { freedSpiritInfo } from '../lib/iron-spirit.mjs';
import type { makeBody } from '../lib/critter-physics.mjs';

const size = 60;
const originalCoat = coats.findIndex(coat => coat.name === 'white');
const reunionMs = 270;
export const sheet = [...animals, ...additions];
export const { cells } = atlasLayout(sheet);
export type Sprite = typeof sheet[number];
type Body = ReturnType<typeof makeBody>;
export type Slot = { node: HTMLButtonElement; body: Body; tile: Sprite; flipped?: boolean };

export function spriteFor(id: string): Sprite {
  if (id === freedSpirit) return freedSpiritInfo;
  return sheet.find(item => item.id === id)!;
}

export async function loadTiles(layer: HTMLElement, art: HTMLImageElement) {
  art.src = atlas;
  await art.decode();
  layer.style.setProperty('--bio-sprite-sheet', `url("${atlas}")`);
}

// The retiring portraits ride on the selected button, so their paths follow
// the pointer even if it keeps moving or releases into a fling mid-reunion.
export function swoop(slot: Slot, other: Slot) {
  const { node, body: target } = slot;
  const { body: sibling } = other;
  const echo = document.createElement('span');
  echo.className = 'bio-echo';
  for (const style of ['mirrored', 'detailed', 'heteronym', 'tinted']) {
    echo.classList.toggle(style, other.node.classList.contains(style));
  }
  if (other.node.dataset.rushdie) echo.dataset.rushdie = other.node.dataset.rushdie;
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
  const flight = echo.animate([
    { transform: pose(x, y, angle, 1) },
    { transform: pose(0.52 * x - 0.12 * y, 0.52 * y + 0.12 * x, angle / 2, 0.86), offset: 0.6, opacity: 1 },
    { transform: pose(0, 0, 0, 0.38), opacity: 0 }
  ], { duration: reunionMs, easing: 'ease-in', fill: 'forwards' });
  flight.onfinish = () => echo.remove();
}

export function tileEffect(id: string) {
  if (id === 'sun') return 'sunlit';
  if (id === 'a-cloud-in-trousers') return 'windy';
  if (id === 'disco-ball') return 'disco';
}

function clearSwoops(node: HTMLButtonElement) {
  if (node.childElementCount) node.querySelectorAll('.bio-echo').forEach(echo => echo.remove());
}

export function setTile(slot: Slot, sprite: Sprite) {
  const { body } = slot;
  clearSwoops(slot.node);
  // A merge may retain the blue portrait's button during a drag.
  slot.node.classList.remove('heteronym', 'sunlit', 'windy', 'disco');
  slot.node.classList.toggle('mirrored', tileMirrored(sprite.id, body.mirrored));
  slot.node.classList.toggle('time-watch', sprite.id === pocketWatch);
  const effect = tileEffect(sprite.id);
  if (effect) slot.node.classList.add(effect);
  const tinted = wordIdentity(sprite.id) === rushdie;
  slot.node.classList.toggle('tinted', tinted);
  slot.node.classList.toggle('adorned', tinted && sprite.id !== rushdie);
  // The ornament tiles have a different headroom; keep the tint on the lens.
  if (tinted) slot.node.dataset.rushdie = sprite.id;
  else delete slot.node.dataset.rushdie;
  slot.node.style.transformOrigin = `${body.cx}px ${body.cy}px`;
  paintTile(slot, sprite);
}

export function paintTile(slot: Slot, sprite: Sprite) {
  slot.tile = sprite;
  slot.node.setAttribute('aria-label', 'Toss ' + sprite.name);
  slot.node.classList.toggle('liberated', sprite.id === freedSpirit);
  if (sprite.id === freedSpirit) return; // Drawn by the live light, with no atlas cell.
  // The white column is the original rabbit at native resolution. The intro
  // and its offspring can use it without fetching the entire sprite sheet.
  if (sprite.id === rabbit) {
    slot.node.dataset.coat = 'original';
    slot.node.style.backgroundPosition = `${-originalCoat * size}px 0px`;
    return;
  }
  delete slot.node.dataset.coat;
  const cell = cells[sheet.indexOf(sprite)]!;
  const scale = size / cell.size;
  slot.node.classList.toggle('detailed', scale === 1);
  slot.node.style.backgroundPosition = `${-cell.x * scale}px ${-cell.y * scale}px`;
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

export function animateSplit(node: HTMLButtonElement, dx: number, dy: number) {
  // Pessoa can split again mid-flight without changing the original tile.
  clearSwoops(node);
  node.animate([
    { translate: `${dx}px ${dy}px` }, { translate: '0px 0px' }
  ], { duration: node.classList.contains('morphing') ? splitMs : 140, easing: 'ease-out' });
}
