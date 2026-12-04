// Renders every small brand image from the owner's small icon (assets/ausan-poultry-system-small-icon.png), so the
// large originals are never shipped to browsers. Run with `npm run brand:icons` after the source icon changes.
import sharp from 'sharp';

const source = new URL('../../assets/ausan-poultry-system-small-icon.png', import.meta.url);
const out = (name) => new URL(`../public/brand/${name}`, import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1');
const src = source.pathname.replace(/^\/([A-Za-z]:)/, '$1');

// The UI mark: sidebar and phone top bar show it at 32-40 px, so 64 and 128 px cover 1x to 3x screens.
for (const size of [64, 128]) {
  await sharp(src).resize(size, size).webp({ quality: 90, alphaQuality: 100 }).toFile(out(`mark-${size}.webp`));
}

// Favicon 32 and PWA icons 192 and 512 keep the transparent corners; the Apple touch icon (180) gets a white
// background because iOS fills transparency with black.
for (const size of [32, 192, 512]) {
  await sharp(src).resize(size, size).png({ compressionLevel: 9 }).toFile(out(`icon-${size}.png`));
}
await sharp(src).resize(180, 180).flatten({ background: '#ffffff' }).png({ compressionLevel: 9 }).toFile(out('icon-180.png'));

// One-colour version used as a CSS mask (empty states), so it takes the surrounding text colour. Ink is how far a
// pixel is from white: the red disc, outlines and beak become ink, the white hen and coop become holes.
const { data, info } = await sharp(src).resize(256, 256).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
const mask = Buffer.alloc(info.width * info.height * 4);
for (let i = 0; i < info.width * info.height; i++) {
  const [r, g, b, a] = [data[i * 4], data[i * 4 + 1], data[i * 4 + 2], data[i * 4 + 3]];
  const whiteness = Math.min(r, g, b) / 255;
  mask[i * 4 + 3] = Math.round(a * (1 - whiteness));
}
await sharp(mask, { raw: { width: info.width, height: info.height, channels: 4 } }).png({ compressionLevel: 9 }).toFile(out('mark-mono.png'));

console.log('Wrote mark-64/128.webp, mark-mono.png and icon-32/180/192/512.png from the small icon.');
