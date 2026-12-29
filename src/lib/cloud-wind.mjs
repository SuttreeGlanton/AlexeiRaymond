import sharp from 'sharp';

// In the same 60px coordinates as the cloud. Each stroke starts on a puff,
// sweeps past a painted curl and turns back on itself. The strokes overlap
// in time, keeping the root attached as each whole spiral fades.
export const windFrames = 40;
const side = 76;
const curls = [
  [55, 'M21 14 C29 7 29 -1 40 -2 C52 -3 53 7 47 7 C41 7 43 1 46 2'],
  [43, 'M43 22 C55 26 59 19 57 13 C55 7 48 8 48 13 C48 17 53 16 52 13'],
  [44, 'M15 16 C3 16 2 26 7 30 C11 34 18 32 18 28 C18 24 13 24 14 27'],
  [38, 'M20 11 C17 8 9 11 9 5 C9 -2 19 -2 19 4 C19 8 14 8 15 5']
];

// Bake the growing lines once. The browser just advances a strip like the sun.
export async function cloudWind() {
  const width = side * windFrames;
  const frames = [];
  for (let i = 0; i < windFrames; i++) {
    const strokes = curls.map(([length, d], j) => {
      const age = (i + windFrames - j * windFrames / curls.length) % windFrames;
      if (age >= 28) return '';
      const t = Math.min(1, (age + 1) / 19);
      const reach = (length * t * (1.4 - 0.4 * t)).toFixed(2);
      const opacity = Math.min(1, (age + 1) / 4, (28 - age) / 9);
      return `<g opacity="${opacity}" stroke-dasharray="${reach} 100">
        <path d="${d}" stroke="#5485c5" stroke-width="2.4"/>
        <path d="${d}" stroke="#d6efff" stroke-width="1.25"/>
      </g>`;
    }).join('');
    frames.push(`<g transform="translate(${i * side + 8} 8)">${strokes}</g>`);
  }
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${side}"
    fill="none" stroke-linecap="round">${frames.join('')}</svg>`;
  const png = await sharp(Buffer.from(svg)).png({ palette: true, colours: 32, dither: 0, compressionLevel: 9 }).toBuffer();
  return `url(data:image/png;base64,${png.toString('base64')})`;
}
