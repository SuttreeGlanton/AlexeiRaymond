import sharp from 'sharp';
import animals from '../data/critters.json' with { type: 'json' };
import additions from '../data/bio-sprites.json' with { type: 'json' };
import { atlasLayout } from './tile-morph.mjs';
import { coats, rabbit } from './bio-sprites.mjs';

// Remap just the fur, from shadow to highlight. Keep the rabbit's original
// silhouette, ears, nose, eye and transparent pixels at native resolution.
// The 60px drawing has more fur tones than the original seven-colour tile.
// Group the exact cream/brown ink by shade; dark outlines and red/pink
// accents are deliberately not included.
const fur = [
  [0x8e706d], [0xad847a, 0xab918a], [0xc5988b], [0xd8aa9b],
  [0xe3bcaa, 0xe6c1ad, 0xe8c6b3], [0xeccbb9, 0xf3d9c7, 0xefe3d4],
  [0xfbecda, 0xfdf0de, 0xfef6e4]
];
const furShade = new Map(fur.flatMap((inks, shade) => inks.map(ink => [ink, shade])));
const palettes = {
  grey:  [0x29253d, 0x413c54, 0x55546e, 0x71748c, 0x8b8ea6, 0x9da2ba, 0xbdc3d7],
  black: [0x080611, 0x11101a, 0x1b1925, 0x22212d, 0x2c2c3a, 0x3c3e4c, 0x555867],
  blue:  [0x14204c, 0x142e77, 0x1e46a7, 0x205fd2, 0x337ff5, 0x53aaff, 0x94d6ff],
  green: [0x0d352c, 0x0b5946, 0x097856, 0x0a9960, 0x22bc65, 0x63df7a, 0xb2f888],
  red:   [0x550f27, 0x831126, 0xb11122, 0xd91522, 0xf52226, 0xff4231, 0xff6b4d],
  yellow: [0x723018, 0x98441b, 0xc36814, 0xe5900a, 0xffbf14, 0xffdf31, 0xfff47e],
  purple: [0x350934, 0x540854, 0x641077, 0x791492, 0x952ac3, 0xb758e6, 0xd392ff],
  orange: [0x60211c, 0x963014, 0xba400a, 0xe65b0b, 0xff7711, 0xff9822, 0xffb353],
  brown: [0x341523, 0x4a211e, 0x612e23, 0x803e26, 0x9d522f, 0xb96b3e, 0xd88c5d],
  tan: [0x5c322b, 0x895032, 0xac7247, 0xc38c58, 0xdea970, 0xf2c68b, 0xffdaa3]
};

// Bake one tiny strip during the Astro build. No browser canvas or per-frame filter.
export async function rabbitStrip() {
  const sheet = [...animals, ...additions];
  const { x, y, size: side } = atlasLayout(sheet).cells[sheet.findIndex(a => a.id === rabbit)];
  const width = side * coats.length;
  const original = await sharp('src/assets/page-visuals/Objects of Love.png')
    .extract({ left: x, top: y, width: side, height: side })
    .ensureAlpha().raw().toBuffer();
  const strip = Buffer.alloc(original.length * coats.length);
  for (let y = 0; y < side; y++) {
    for (let x = 0; x < side; x++) {
      const i = (y * side + x) * 4;
      const rgb = original.readUIntBE(i, 3);
      const shade = furShade.get(rgb);
      coats.forEach(({ name }, column) => {
        const offset = (y * width + column * side + x) * 4;
        strip.writeUIntBE(palettes[name]?.[shade] ?? rgb, offset, 3);
        strip[offset + 3] = original[i + 3];
      });
    }
  }
  const png = await sharp(strip, { raw: { width, height: side, channels: 4 } }).png({ compressionLevel: 9 }).toBuffer();
  return `url(data:image/png;base64,${png.toString('base64')})`;
}
