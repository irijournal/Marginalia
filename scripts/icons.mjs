// Draws the app icon in every size a phone or browser asks for. Usage: npm run icons
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { rolldown } from 'rolldown';
import sharp from 'sharp';
const tmp = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'icon-')), 'art.mjs');
const b = await rolldown({ input: 'scripts/icon-art.ts' }); await b.write({ file: tmp, format: 'esm' });
const { icon } = await import(tmp); fs.mkdirSync('public/icons', { recursive: true });
const plain = icon(false), safe = icon(true); fs.writeFileSync('public/icons/icon.svg', plain);
for (const [name, svg, size] of [['icon-192', plain, 192], ['icon-512', plain, 512], ['maskable-512', safe, 512], ['apple-touch-icon', plain, 180]]) await sharp(Buffer.from(svg), { density: 144 }).resize(size, size).flatten({ background: '#7FA9E3' }).png({ compressionLevel: 9, palette: true }).toFile(`public/icons/${name}.png`);
console.log(fs.readdirSync('public/icons').map((f) => f + ' ' + Math.round(fs.statSync('public/icons/' + f).size / 1024) + ' KB').join('\n'));
