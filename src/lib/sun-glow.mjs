import sharp from 'sharp';

// Bake the firelight on the same grid as the rays. Only the outer bands
// shimmer, so the sun's face never changes brightness.
export const glowFrames = 12;
const side = 48;
const light = [
  0xffed8edf, 0xffd44fb8, 0xffb83192, 0xff9f2369,
  0xff832044, 0xff781f29, 0xff691415, 0x00000000
];
const dither = [-0.38, 0.12, 0.38, -0.12];

export async function sunGlow() {
  const width = side * glowFrames;
  const rgba = Buffer.alloc(width * side * 4);
  for (let y = 0; y < side; y++) {
    for (let x = 0; x < side; x++) {
      const dx = x - (side - 1) / 2, dy = y - (side - 1) / 2;
      const radius = Math.hypot(dx, dy);
      if (radius > side / 2 - 1) continue;
      const angle = Math.atan2(dy, dx);
      const grain = dither[(y % 2) * 2 + x % 2];
      for (let i = 0; i < glowFrames; i++) {
        const phase = i * 2 * Math.PI / glowFrames;
        const heat = Math.sin(angle * 5 + phase) + 0.65 * Math.sin(angle * 9 - phase * 2)
          + 0.5 * Math.cos(angle * 13 + phase * 3);
        const level = Math.floor((radius - 8.5 - heat) / 1.9 + grain);
        const offset = (y * width + i * side + x) * 4;
        rgba.writeUInt32BE(light[Math.max(0, Math.min(light.length - 1, level))], offset);
      }
    }
  }
  const png = await sharp(rgba, { raw: { width, height: side, channels: 4 } })
    .png({ palette: true, compressionLevel: 9 }).toBuffer();
  return `url(data:image/png;base64,${png.toString('base64')})`;
}
