import {
  advanceHelmetStraps, cutHelmetStraps, helmetStrapAngle, helmetStrapsMoving, makeHelmetStraps, paintHelmetStrap
} from '../lib/helmet-straps.mjs';
import { cells, sheet, type Slot } from './portrait-tiles';

export function attachHelmet({ node, body, tile }: Slot, atlas: HTMLImageElement, reduced: MediaQueryList) {
  const shell = document.createElement('canvas'), straps = document.createElement('canvas');
  shell.className = 'helmet-shell';
  straps.className = 'helmet-straps';
  shell.width = shell.height = 60;
  // Allow the lower leather tails to swing clear of the original tile.
  straps.width = straps.height = 100;
  for (const canvas of [straps, shell]) {
    canvas.setAttribute('aria-hidden', 'true');
    node.append(canvas);
  }
  const ctx = shell.getContext('2d', { willReadFrequently: true })!;
  const leather = straps.getContext('2d')!;
  const cell = cells[sheet.indexOf(tile)]!;
  ctx.drawImage(atlas, cell.x, cell.y, 60, 60, 0, 0, 60, 60);
  const fixed = ctx.getImageData(0, 0, 60, 60);
  const data = fixed.data.slice();
  cutHelmetStraps(fixed.data);
  ctx.putImageData(fixed, 0, 0);
  node.classList.add('helmet-dynamic');

  let links = makeHelmetStraps(body);
  let previous: number[] = [];

  function reset() {
    links = makeHelmetStraps(body);
    previous = [];
  }

  function draw() {
    // During a morph only the final pose of each rendered frame matters.
    // Keep the initial strap pixels until the ordinary portrait is revealed.
    const morphing = node.classList.contains('morphing');
    if (morphing) links = makeHelmetStraps(body);
    const isStatic = reduced.matches || morphing;
    const angles = links.map(link => isStatic ? 0 : helmetStrapAngle(link, body));
    // Translation and body rotation already come from the button's own
    // transform; repaint only when one of the straps actually swings.
    if (angles.every((angle, i) => angle === previous[i])) return;
    previous = angles;
    leather.clearRect(0, 0, 100, 100);
    links.forEach((link, i) => paintHelmetStrap(link.spec, angles[i]!, (x: number, y: number, sx: number, sy: number) => {
      const pixel = 4 * (sy * 60 + sx);
      if (!data[pixel + 3]) return;
      leather.fillStyle = `rgba(${data[pixel]},${data[pixel + 1]},${data[pixel + 2]},${data[pixel + 3]! / 255})`;
      leather.fillRect(x + 20, y + 20, 1, 1);
    }));
  }

  return {
    body, draw,
    step(dt: number) {
      if (!node.classList.contains('morphing')) advanceHelmetStraps(links, body, dt);
    },
    moving: () => node.classList.contains('morphing') || helmetStrapsMoving(links, body),
    reset,
    remove() {
      node.classList.remove('helmet-dynamic');
      shell.remove();
      straps.remove();
    }
  };
}
