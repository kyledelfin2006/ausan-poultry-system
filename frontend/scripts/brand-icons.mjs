// Renders the favicon and install icons from the SVG mark, so the 4096 px badge PNG is never shipped to browsers.
import sharp from 'sharp';
import { readFile } from 'node:fs/promises';

const svg = await readFile(new URL('../public/brand/mark.svg', import.meta.url));
// Sizes follow docs/design/ui-design.md section 3: favicon 32, Apple touch 180, PWA 192 and 512.
for (const size of [32, 180, 192, 512]) {
  await sharp(svg, { density: 72 * (size / 64) * 2 })
    .resize(size, size)
    .png({ compressionLevel: 9 })
    .toFile(new URL(`../public/brand/icon-${size}.png`, import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1'));
}
console.log('Wrote icon-32, icon-180, icon-192 and icon-512.');
