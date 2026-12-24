// Draws the still pictures of the footer's city, one for each phase of the market clock:
//   node scripts/draw-city.mjs
// They show before WebGL is ready, without it, and with reduced motion. Run it again after changing lib/stage/city.js.
// sharp comes with Next.js.
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { cityStill } from '../lib/stage/city.js';

const [W, H] = [1800, 540];
await Promise.all(['open', 'night', 'weekend'].map(async (name, phase) => {
  const paths = cityStill(phase, W, H).map(({ d, fill, stroke, opacity }) => (stroke
    ? `<path d="${d}" fill="none" stroke="${stroke}"/>`
    : `<path d="${d}" fill="${fill}"${opacity ? ` opacity="${opacity}"` : ` stroke="${fill}" stroke-width=".5"`}/>`));
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}">${paths.join('')}</svg>`;
  const { size } = await sharp(Buffer.from(svg)).webp({ quality: 72, alphaQuality: 80, effort: 6 }).toFile(fileURLToPath(new URL(`../public/city-${name}.webp`, import.meta.url)));
  console.log(name, size);
}));
