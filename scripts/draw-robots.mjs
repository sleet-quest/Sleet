// Draws the still pictures of the three robot backdrops:
//   node scripts/draw-robots.mjs
// They show before WebGL is ready, without it, and with reduced motion. Run it again after changing a robot in lib/stage.
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { keeperStill } from '../lib/stage/keeper.js';
import { sleeperStill } from '../lib/stage/sleeper.js';
import { walkerStill } from '../lib/stage/walker.js';

const [W, H] = [1600, 900];
await Promise.all([['walker', walkerStill], ['keeper', keeperStill], ['sleeper', sleeperStill]].map(async ([name, draw]) => {
  const paths = draw(W, H).map(({ d, fill, stroke, opacity }) => (stroke
    ? `<path d="${d}" fill="none" stroke="${stroke}"/>`
    : `<path d="${d}" fill="${fill}"${opacity ? ` opacity="${opacity}"` : ` stroke="${fill}" stroke-width=".5"`}/>`));
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}">${paths.join('')}</svg>`;
  const { size } = await sharp(Buffer.from(svg)).webp({ quality: 74, alphaQuality: 80, effort: 6 }).toFile(fileURLToPath(new URL(`../public/robot-${name}.webp`, import.meta.url)));
  console.log(name, size);
}));
