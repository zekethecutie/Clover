/**
 * Build time asset helper: copies the pixel icon SVGs used on the website, rasterises the
 * Discord application emoji PNGs, copies the web fonts and draws the clover favicon.
 *
 * Run with: npx tsx src/scripts/buildAssets.ts
 */
import fs from 'node:fs';
import path from 'node:path';
import { createCanvas, loadImage } from '@napi-rs/canvas';
import { PIXEL_ICONS } from '../data/pixelIcons.js';

const root = process.cwd();
const srcDir = path.join(root, 'node_modules', 'pixelarticons', 'svg');
const outIcons = path.join(root, 'public', 'icons');
const outEmoji = path.join(root, 'assets', 'icons', 'emoji');
const outFonts = path.join(root, 'public', 'fonts');

fs.mkdirSync(outIcons, { recursive: true });
fs.mkdirSync(outEmoji, { recursive: true });
fs.mkdirSync(outFonts, { recursive: true });

// 1. Pixel SVGs for the website (used as CSS masks, so the fill stays as-is)
for (const icon of PIXEL_ICONS) {
  const src = path.join(srcDir, `${icon.icon}.svg`);
  if (!fs.existsSync(src)) {
    console.warn('missing icon:', icon.icon);
    continue;
  }
  fs.copyFileSync(src, path.join(outIcons, `${icon.alias}.svg`));
}
const licenseSrc = path.join(root, 'node_modules', 'pixelarticons', 'LICENSE');
if (fs.existsSync(licenseSrc)) fs.copyFileSync(licenseSrc, path.join(outIcons, 'LICENSE-pixelarticons.txt'));

// 2. Application emoji PNGs (128x128, rendered from a 4x SVG so pixels stay crisp)
async function buildEmoji(alias: string, iconName: string, color: string): Promise<void> {
  const src = path.join(srcDir, `${iconName}.svg`);
  if (!fs.existsSync(src)) return;
  let svg = fs.readFileSync(src, 'utf8');
  svg = svg.replace(/currentColor/g, color).replace(/width="24"/, 'width="96"').replace(/height="24"/, 'height="96"');
  const img = await loadImage(Buffer.from(svg));
  const canvas = createCanvas(128, 128);
  const ctx = canvas.getContext('2d');
  ctx.imageSmoothingEnabled = false;
  ctx.clearRect(0, 0, 128, 128);
  ctx.drawImage(img, 16, 16, 96, 96);
  fs.writeFileSync(path.join(outEmoji, `${alias}.png`), canvas.toBuffer('image/png'));
}

async function main(): Promise<void> {
  let emojiCount = 0;
  for (const icon of PIXEL_ICONS) {
    if (!icon.appEmoji) continue;
    await buildEmoji(icon.alias, icon.icon, icon.color);
    emojiCount++;
  }
  console.log(`icons: ${PIXEL_ICONS.length} svg, ${emojiCount} emoji png`);

  // 3. Web fonts (SIL Open Font License, from @fontsource packages)
  const fonts: [string, string][] = [
    ['@fontsource/fraunces/files/fraunces-latin-600-normal.woff2', 'Fraunces-600.woff2'],
    ['@fontsource/fraunces/files/fraunces-latin-700-normal.woff2', 'Fraunces-700.woff2'],
    ['@fontsource/fraunces/files/fraunces-latin-700-italic.woff2', 'Fraunces-700-italic.woff2'],
    ['@fontsource/fraunces/files/fraunces-latin-900-normal.woff2', 'Fraunces-900.woff2'],
    ['@fontsource/dm-sans/files/dm-sans-latin-400-normal.woff2', 'DMSans-400.woff2'],
    ['@fontsource/dm-sans/files/dm-sans-latin-500-normal.woff2', 'DMSans-500.woff2'],
    ['@fontsource/dm-sans/files/dm-sans-latin-700-normal.woff2', 'DMSans-700.woff2'],
    ['@fontsource/jetbrains-mono/files/jetbrains-mono-latin-500-normal.woff2', 'JetBrainsMono-500.woff2'],
    ['@fontsource/jetbrains-mono/files/jetbrains-mono-latin-700-normal.woff2', 'JetBrainsMono-700.woff2'],
    ['@fontsource/silkscreen/files/silkscreen-latin-400-normal.woff2', 'Silkscreen-400.woff2'],
    ['@fontsource/silkscreen/files/silkscreen-latin-700-normal.woff2', 'Silkscreen-700.woff2'],
    ['@fontsource/dotgothic16/files/dotgothic16-latin-400-normal.woff2', 'DotGothic16-400.woff2'],
  ];
  for (const [from, to] of fonts) {
    const src = path.join(root, 'node_modules', from);
    if (fs.existsSync(src)) fs.copyFileSync(src, path.join(outFonts, to));
    else console.warn('missing font:', from);
  }

  // 3b. Three.js vendor files for the browser world (imported as ES modules from /static/vendor/three)
  const outThree = path.join(root, 'public', 'vendor', 'three');
  fs.mkdirSync(outThree, { recursive: true });
  for (const f of ['three.module.js', 'three.core.js']) {
    const src = path.join(root, 'node_modules', 'three', 'build', f);
    if (fs.existsSync(src)) fs.copyFileSync(src, path.join(outThree, f));
    else console.warn('missing three build file:', f);
  }

  // 4. Pixel clover mark (SVG + PNG favicons)
  const N = 16;
  const grid: number[][] = Array.from({ length: N }, () => Array<number>(N).fill(0));
  const lobes: [number, number][] = [
    [4.7, 4.7],
    [10.3, 4.7],
    [4.7, 10.3],
    [10.3, 10.3],
  ];
  for (let y = 0; y < N; y++) {
    for (let x = 0; x < N; x++) {
      for (const [cx, cy] of lobes) {
        const d = Math.hypot(x + 0.5 - cx, y + 0.5 - cy);
        if (d <= 3.3) grid[y]![x] = 1;
      }
      // notch cut between lobes
      if ((x === 7 || x === 8) && y < 8 && grid[y]![x] === 1) grid[y]![x] = 0;
      if ((y === 7 || y === 8) && x < 8 && grid[y]![x] === 1) grid[y]![x] = 0;
    }
  }
  // stem
  grid[11]![8] = 3;
  grid[11]![9] = 3;
  grid[12]![9] = 3;
  grid[13]![10] = 3;
  grid[14]![10] = 3;
  grid[14]![11] = 3;
  // highlights
  for (const [x, y] of [[3, 3], [4, 2], [2, 4], [9, 3], [3, 9], [9, 9]]) {
    if (grid[y]?.[x] === 1) grid[y]![x] = 2;
  }
  const colors: Record<number, string> = { 1: '#2f9e63', 2: '#7ee29a', 3: '#175c3a' };
  let rects = '';
  for (let y = 0; y < N; y++) {
    for (let x = 0; x < N; x++) {
      const c = grid[y]![x]!;
      if (!c) continue;
      rects += `<rect x="${x}" y="${y}" width="1" height="1" fill="${colors[c]}"/>`;
    }
  }
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16" shape-rendering="crispEdges">${rects}</svg>`;
  fs.writeFileSync(path.join(outIcons, 'clover-mark.svg'), svg);
  fs.writeFileSync(path.join(root, 'public', 'favicon.svg'), svg);

  for (const size of [32, 180, 512]) {
    const canvas = createCanvas(size, size);
    const ctx = canvas.getContext('2d');
    const cell = size / N;
    for (let y = 0; y < N; y++) {
      for (let x = 0; x < N; x++) {
        const c = grid[y]![x]!;
        if (!c) continue;
        ctx.fillStyle = colors[c]!;
        ctx.fillRect(Math.floor(x * cell), Math.floor(y * cell), Math.ceil(cell), Math.ceil(cell));
      }
    }
    const name = size === 32 ? 'favicon-32.png' : size === 180 ? 'apple-touch-icon.png' : 'clover-512.png';
    fs.writeFileSync(path.join(root, 'public', name), canvas.toBuffer('image/png'));
  }
  console.log('clover mark + favicons built');
}

void main();
