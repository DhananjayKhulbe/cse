/** Renders the app icon at every size the manifest and iOS need. Run with `npm run icons`. */
import { mkdirSync, writeFileSync } from 'node:fs';
import sharp from 'sharp';

const bars = (x: number, w: number, y: number, h: number, gap: number, r: number) => ['#aab2ff', '#818cf8', '#565da8'].map((c, i) => `<rect x="${x}" y="${y + i * (h + gap)}" width="${w}" height="${h}" rx="${r}" fill="${c}"/>`).join('');
const svg = (o: { radius: number; scale: number }) => { const w = 304 * o.scale; const h = 76 * o.scale; const g = 24 * o.scale; const H = 3 * h + 2 * g; return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512"><rect width="512" height="512" rx="${o.radius}" fill="#101013"/>${bars((512 - w) / 2, w, (512 - H) / 2, h, g, 20 * o.scale)}</svg>`; };
mkdirSync('public/icons', { recursive: true });
const std = svg({ radius: 112, scale: 1 }); const full = svg({ radius: 0, scale: 1 }); const mask = svg({ radius: 0, scale: 0.86 });
writeFileSync('public/icons/icon.svg', std);
const out: [string, string, number][] = [['icon-192', std, 192], ['icon-512', std, 512], ['maskable-512', mask, 512], ['apple-touch-icon', full, 180]];
for (const [name, s, size] of out) await sharp(Buffer.from(s), { density: 300 }).resize(size, size).png({ compressionLevel: 9 }).toFile(`public/icons/${name}.png`);
console.log(`icons: ${out.length + 1} files`);
