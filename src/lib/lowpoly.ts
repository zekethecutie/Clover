/**
 * Tiny software 3D renderer for Clover's low-poly world.
 *
 * No GPU, no WebGL: meshes are built from flat-shaded polygons, projected through a
 * perspective camera, depth-sorted (painter's algorithm) and drawn to a canvas with
 * @napi-rs/canvas. The look is inspired by nostalgic low-poly cat games and early-2000s
 * digicam photos: soft white facets, blushing cheeks, grainy green-tinted frames.
 *
 * Used by Discord commands (`look`, `office`) and by the art build script for the website.
 */
import fs from 'node:fs';
import path from 'node:path';
import { createCanvas, GlobalFonts, loadImage, type SKRSContext2D } from '@napi-rs/canvas';
import { ITEMS } from '../data/items.js';
import { officeTheme, furColor, officeTier, type OfficeTheme } from '../data/offices.js';

export type WearSlotName = 'hair' | 'hat' | 'headphones' | 'outfit' | 'shoe' | 'face' | 'accessory' | 'back';
export type EquippedLook = Partial<Record<WearSlotName, string>> & { fur?: string };

type V3 = [number, number, number];
type RGB = [number, number, number];
interface Face {
  pts: V3[];
  col: RGB;
}
interface Cam {
  eye: V3;
  target: V3;
  fov: number; // degrees (vertical)
}
interface Base {
  pos: V3;
  scale: number;
  yaw: number;
}

const PI = Math.PI;

// ---------------------------------------------------------------- fonts

let fontsReady = false;
function ensureFonts(): void {
  if (fontsReady) return;
  fontsReady = true;
  const dir = path.join(process.cwd(), 'assets', 'fonts');
  const reg: [string, string][] = [
    ['Poppins-Bold.ttf', 'CloverLP'],
    ['Poppins-SemiBold.ttf', 'CloverLPSemi'],
    ['Poppins-Regular.ttf', 'CloverLPBody'],
  ];
  for (const [file, family] of reg) {
    const p = path.join(dir, file);
    try {
      if (fs.existsSync(p)) GlobalFonts.registerFromPath(p, family);
    } catch {
      /* system fallback */
    }
  }
}

// ---------------------------------------------------------------- vector helpers

function hex(h: string): RGB {
  const s = h.replace('#', '');
  const full = s.length === 3 ? s.split('').map((c) => c + c).join('') : s;
  return [parseInt(full.slice(0, 2), 16) || 0, parseInt(full.slice(2, 4), 16) || 0, parseInt(full.slice(4, 6), 16) || 0];
}
function mix(a: RGB, b: RGB, t: number): RGB {
  return [Math.round(a[0] + (b[0] - a[0]) * t), Math.round(a[1] + (b[1] - a[1]) * t), Math.round(a[2] + (b[2] - a[2]) * t)];
}
function scaleCol(c: RGB, k: number): RGB {
  return [Math.max(0, Math.min(255, Math.round(c[0] * k))), Math.max(0, Math.min(255, Math.round(c[1] * k))), Math.max(0, Math.min(255, Math.round(c[2] * k)))];
}
function css(c: RGB, a = 1): string {
  return a >= 1 ? `rgb(${c[0]},${c[1]},${c[2]})` : `rgba(${c[0]},${c[1]},${c[2]},${a})`;
}
function sub(a: V3, b: V3): V3 {
  return [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
}
function cross(a: V3, b: V3): V3 {
  return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
}
function dot(a: V3, b: V3): number {
  return a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
}
function norm(a: V3): V3 {
  const l = Math.hypot(a[0], a[1], a[2]) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
}
function rot(p: V3, o: { rx?: number; ry?: number; rz?: number }): V3 {
  let [x, y, z] = p;
  if (o.rz) {
    const c = Math.cos(o.rz), s = Math.sin(o.rz);
    [x, y] = [x * c - y * s, x * s + y * c];
  }
  if (o.rx) {
    const c = Math.cos(o.rx), s = Math.sin(o.rx);
    [y, z] = [y * c - z * s, y * s + z * c];
  }
  if (o.ry) {
    const c = Math.cos(o.ry), s = Math.sin(o.ry);
    [x, z] = [x * c + z * s, -x * s + z * c];
  }
  return [x, y, z];
}
const LIGHT: V3 = norm([-0.35, 0.82, 0.5]);

// ---------------------------------------------------------------- primitives

function pushFace(out: Face[], pts: V3[], col: RGB): void {
  // drop zero-area faces (poles of spheres)
  const n = norm(cross(sub(pts[1]!, pts[0]!), sub(pts[2]!, pts[0]!)));
  if (!Number.isFinite(n[0]) || (n[0] === 0 && n[1] === 0 && n[2] === 0)) {
    // may still be a valid thin quad; check area
    const area = Math.hypot(...cross(sub(pts[1]!, pts[0]!), sub(pts[2]!, pts[0]!)));
    if (area < 1e-7) return;
  }
  out.push({ pts, col });
}

function addQuad(out: Face[], a: V3, b: V3, c: V3, d: V3, col: RGB): void {
  out.push({ pts: [a, b, c, d], col });
}

function addTri(out: Face[], a: V3, b: V3, c: V3, col: RGB): void {
  out.push({ pts: [a, b, c], col });
}

function addBox(out: Face[], center: V3, size: V3, col: RGB | string, o: { rx?: number; ry?: number; rz?: number } = {}): void {
  const c = typeof col === 'string' ? hex(col) : col;
  const [cx, cy, cz] = center;
  const [w, h, d] = [size[0] / 2, size[1] / 2, size[2] / 2];
  const raw: V3[] = [
    [-w, -h, -d], [w, -h, -d], [w, h, -d], [-w, h, -d],
    [-w, -h, d], [w, -h, d], [w, h, d], [-w, h, d],
  ];
  const p = raw.map((v) => {
    const r = rot(v, o);
    return [r[0] + cx, r[1] + cy, r[2] + cz] as V3;
  });
  // back, front, left, right, top, bottom
  addQuad(out, p[0]!, p[1]!, p[2]!, p[3]!, c);
  addQuad(out, p[5]!, p[4]!, p[7]!, p[6]!, c);
  addQuad(out, p[4]!, p[0]!, p[3]!, p[7]!, c);
  addQuad(out, p[1]!, p[5]!, p[6]!, p[2]!, c);
  addQuad(out, p[3]!, p[2]!, p[6]!, p[7]!, c);
  addQuad(out, p[4]!, p[5]!, p[1]!, p[0]!, c);
}

function addEllipsoid(
  out: Face[],
  center: V3,
  r: V3,
  col: RGB | string,
  o: { segs?: number; rings?: number; minLat?: number; maxLat?: number; rx?: number; ry?: number; rz?: number } = {},
): void {
  const c = typeof col === 'string' ? hex(col) : col;
  const segs = o.segs ?? 8;
  const rings = o.rings ?? 4;
  const lo = o.minLat ?? -PI / 2;
  const hi = o.maxLat ?? PI / 2;
  const pt = (lat: number, lon: number): V3 => {
    const v: V3 = [r[0] * Math.cos(lat) * Math.sin(lon), r[1] * Math.sin(lat), r[2] * Math.cos(lat) * Math.cos(lon)];
    const rr = rot(v, { rx: o.rx, ry: o.ry, rz: o.rz });
    return [rr[0] + center[0], rr[1] + center[1], rr[2] + center[2]];
  };
  for (let i = 0; i < rings; i++) {
    const lat1 = hi - (i * (hi - lo)) / rings;
    const lat2 = hi - ((i + 1) * (hi - lo)) / rings;
    for (let j = 0; j < segs; j++) {
      const lon1 = (j / segs) * PI * 2;
      const lon2 = ((j + 1) / segs) * PI * 2;
      const a = pt(lat1, lon1), b = pt(lat1, lon2), c2 = pt(lat2, lon1), d = pt(lat2, lon2);
      const poleTop = Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) < 1e-6;
      const poleBottom = Math.hypot(c2[0] - d[0], c2[1] - d[1], c2[2] - d[2]) < 1e-6;
      if (poleTop) addTri(out, a, c2, d, c);
      else if (poleBottom) addTri(out, a, b, c2, c);
      else addQuad(out, a, b, d, c2, c);
    }
  }
}

function addCylinder(out: Face[], centerBottom: V3, radius: number, height: number, segs: number, col: RGB | string, topRadius = radius): void {
  const c = typeof col === 'string' ? hex(col) : col;
  const [cx, cy, cz] = centerBottom;
  const ring = (r: number, y: number, j: number): V3 => [cx + r * Math.sin((j / segs) * PI * 2), cy + y, cz + r * Math.cos((j / segs) * PI * 2)];
  for (let j = 0; j < segs; j++) {
    addQuad(out, ring(radius, 0, j), ring(radius, 0, j + 1), ring(topRadius, height, j + 1), ring(topRadius, height, j), c);
  }
  // caps (fan)
  for (let j = 0; j < segs; j++) {
    addTri(out, [cx, cy, cz], ring(radius, 0, j), ring(radius, 0, j + 1), c);
    addTri(out, [cx, cy + height, cz], ring(topRadius, height, j + 1), ring(topRadius, height, j), c);
  }
}

function addOcta(out: Face[], center: V3, r: number, col: RGB | string): void {
  const c = typeof col === 'string' ? hex(col) : col;
  const [x, y, z] = center;
  const top: V3 = [x, y + r, z], bot: V3 = [x, y - r, z];
  const ring: V3[] = [[x + r, y, z], [x, y, z + r], [x - r, y, z], [x, y, z - r]];
  for (let i = 0; i < 4; i++) {
    addTri(out, top, ring[i]!, ring[(i + 1) % 4]!, c);
    addTri(out, bot, ring[(i + 1) % 4]!, ring[i]!, c);
  }
}

function addCone(out: Face[], baseCenter: V3, radius: number, height: number, col: RGB | string, segs = 5, offset: V3 = [0, 0, 0]): void {
  const c = typeof col === 'string' ? hex(col) : col;
  const [cx, cy, cz] = baseCenter;
  const tip: V3 = [cx + offset[0], cy + height + offset[1], cz + offset[2]];
  const ring = (j: number): V3 => [cx + radius * Math.sin((j / segs) * PI * 2), cy, cz + radius * Math.cos((j / segs) * PI * 2)];
  for (let j = 0; j < segs; j++) addTri(out, ring(j), ring(j + 1), tip, c);
  for (let j = 0; j < segs; j++) addTri(out, [cx, cy, cz], ring(j + 1), ring(j), c);
}

function transformFaces(faces: Face[], base: Base): Face[] {
  const out: Face[] = [];
  for (const f of faces) {
    const pts = f.pts.map((p) => {
      const r = rot([p[0] * base.scale, p[1] * base.scale, p[2] * base.scale], { ry: base.yaw });
      return [r[0] + base.pos[0], r[1] + base.pos[1], r[2] + base.pos[2]] as V3;
    });
    out.push({ pts, col: f.col });
  }
  return out;
}

function catTransform(p: V3, base: Base): V3 {
  const r = rot([p[0] * base.scale, p[1] * base.scale, p[2] * base.scale], { ry: base.yaw });
  return [r[0] + base.pos[0], r[1] + base.pos[1], r[2] + base.pos[2]];
}

// ---------------------------------------------------------------- the cat

interface CatBuild {
  faces: Face[];
  fur: RGB;
  shapes: Record<WearSlotName, string | undefined>;
  colors: { outfit?: RGB; face?: RGB };
  base: Base;
  happy?: boolean;
}

function buildCat(equipped: EquippedLook | undefined, base: Base, happy = false): CatBuild {
  const eq = equipped ?? {};
  const fur = hex(furColor(eq.fur));
  const shapes: Record<WearSlotName, string | undefined> = {
    hair: ITEMS[eq.hair ?? '']?.shape,
    hat: ITEMS[eq.hat ?? '']?.shape,
    headphones: ITEMS[eq.headphones ?? '']?.shape,
    outfit: ITEMS[eq.outfit ?? '']?.shape,
    shoe: ITEMS[eq.shoe ?? '']?.shape,
    face: ITEMS[eq.face ?? '']?.shape,
    accessory: ITEMS[eq.accessory ?? '']?.shape,
    back: ITEMS[eq.back ?? '']?.shape,
  };
  const outfitColor = eq.outfit ? ITEMS[eq.outfit]?.color : undefined;
  const outfit = outfitColor ? hex(outfitColor) : undefined;
  const shoeColor = eq.shoe ? hex(ITEMS[eq.shoe]?.color ?? '#f0eee8') : undefined;
  const hatColor = eq.hat ? hex(ITEMS[eq.hat]?.color ?? '#e8e2d2') : undefined;
  const hairColor = eq.hair ? hex(ITEMS[eq.hair]?.color ?? '#2b2528') : undefined;
  const hpColor = eq.headphones ? hex(ITEMS[eq.headphones]?.color ?? '#30323c') : undefined;
  const accColor = eq.accessory ? hex(ITEMS[eq.accessory]?.color ?? '#cfd3da') : undefined;
  const backColor = eq.back ? hex(ITEMS[eq.back]?.color ?? '#c5eef5') : undefined;
  const faces: Face[] = [];
  const dark = hex('#242226');
  const skin = fur;

  // ears (hidden under a beanie or cap)
  const hidesEars = shapes.hat === 'beanie' || shapes.hat === 'cap' || shapes.hat === 'bucket';
  if (!hidesEars) {
    for (const side of [-1, 1]) {
      addCone(faces, [side * 0.36, 1.66, 0.0], 0.21, 0.46, fur, 4, [side * 0.09, 0.02, 0]);
      // inner ear (smaller, slightly forward)
      addCone(faces, [side * 0.36, 1.71, 0.1], 0.1, 0.27, '#f1dcc1', 4, [side * 0.05, 0.0, 0]);
    }
  }

  // head
  addEllipsoid(faces, [0, 1.34, 0.02], [0.63, 0.5, 0.55], fur, { segs: 9, rings: 5 });

  // ---- hair (drawn under hats, over the head)
  if (hairColor && shapes.hair) {
    const hc = hairColor;
    const hs = shapes.hair;
    if (hs === 'bob') {
      addEllipsoid(faces, [0, 1.5, -0.02], [0.68, 0.5, 0.61], hc, { segs: 9, rings: 4, minLat: -0.2, maxLat: PI / 2 });
      for (const side of [-1, 1]) addEllipsoid(faces, [side * 0.57, 1.2, -0.02], [0.16, 0.27, 0.3], hc, { segs: 7, rings: 3 });
    } else if (hs === 'twin') {
      addEllipsoid(faces, [0, 1.56, 0.0], [0.66, 0.42, 0.585], hc, { segs: 9, rings: 3, minLat: 0.1, maxLat: PI / 2 });
      for (const side of [-1, 1]) {
        addEllipsoid(faces, [side * 0.64, 1.02, -0.16], [0.15, 0.34, 0.17], hc, { segs: 7, rings: 3 });
        addBox(faces, [side * 0.62, 1.32, -0.14], [0.13, 0.08, 0.13], '#8fcf8c');
      }
    } else if (hs === 'spiky') {
      const spikes: [number, number, number][] = [
        [0, 1.72, 0.0],
        [-0.26, 1.66, 0.02],
        [0.26, 1.66, 0.02],
        [-0.12, 1.64, -0.24],
        [0.14, 1.64, -0.24],
        [0, 1.62, 0.26],
      ];
      for (const [x, y, z] of spikes) addCone(faces, [x, y, z], 0.14, 0.36, hc, 4, [x * 0.35, 0, z * 0.3]);
    } else if (hs === 'long') {
      addEllipsoid(faces, [0, 1.56, 0.0], [0.67, 0.44, 0.59], hc, { segs: 9, rings: 3, minLat: 0.06, maxLat: PI / 2 });
      addEllipsoid(faces, [0, 1.0, -0.33], [0.5, 0.8, 0.24], hc, { segs: 8, rings: 4 });
      for (const side of [-1, 1]) addEllipsoid(faces, [side * 0.52, 1.12, -0.06], [0.13, 0.44, 0.2], hc, { segs: 6, rings: 3 });
    } else if (hs === 'buns') {
      addEllipsoid(faces, [0, 1.56, 0.0], [0.66, 0.42, 0.585], hc, { segs: 9, rings: 3, minLat: 0.1, maxLat: PI / 2 });
      for (const side of [-1, 1]) addEllipsoid(faces, [side * 0.36, 2.02, 0.0], [0.2, 0.2, 0.2], hc, { segs: 8, rings: 4 });
    } else if (hs === 'curtains') {
      addEllipsoid(faces, [0, 1.58, 0.0], [0.66, 0.4, 0.585], hc, { segs: 9, rings: 3, minLat: 0.12, maxLat: PI / 2 });
      for (const side of [-1, 1]) addBox(faces, [side * 0.2, 1.66, 0.45], [0.25, 0.3, 0.08], hc, { rz: side * 0.3 });
    } else if (hs === 'messy') {
      for (const [x, y, z, r] of [
        [0, 1.74, 0.06, 0.22],
        [-0.3, 1.68, -0.02, 0.2],
        [0.3, 1.68, -0.02, 0.2],
        [-0.14, 1.68, -0.28, 0.2],
        [0.16, 1.6, 0.24, 0.16],
      ] as [number, number, number, number][]) {
        addEllipsoid(faces, [x, y, z], [r, r * 0.8, r], hc, { segs: 7, rings: 3 });
      }
    }
  }

  // body, arms, legs
  const bodyCol = outfit ?? fur;
  const pantsCol = outfit ? (shapes.outfit === 'tee' || shapes.outfit === 'dress' || shapes.outfit === 'plaid' || shapes.outfit === 'hanbok' || shapes.outfit === 'blazer' ? dark : shapes.outfit === 'hanbok' ? scaleCol(outfit, 0.72) : scaleCol(outfit, 0.72)) : fur;
  addEllipsoid(faces, [0, 0.66, 0], [0.33, 0.37, 0.28], bodyCol, { segs: 8, rings: 4 });
  for (const side of [-1, 1]) {
    addEllipsoid(faces, [side * 0.41, 0.69, 0.03], [0.11, 0.23, 0.12], bodyCol, { segs: 6, rings: 3, rz: side * 0.55 });
    addEllipsoid(faces, [side * 0.16, 0.21, 0.01], [0.12, 0.2, 0.13], pantsCol, { segs: 6, rings: 3 });
  }
  // tail nub
  addEllipsoid(faces, [0.3, 0.52, -0.2], [0.09, 0.16, 0.09], fur, { segs: 6, rings: 3, rz: -0.6 });

  // ---- cosmetics
  if (shapes.outfit === 'hoodie') {
    addBox(faces, [0, 0.56, 0.278], [0.3, 0.12, 0.03], scaleCol(outfit!, 0.8));
    addEllipsoid(faces, [0, 1.02, -0.22], [0.4, 0.18, 0.17], scaleCol(outfit!, 0.85), { segs: 8, rings: 3 });
    addOcta(faces, [0, 0.62, 0.31], 0.06, '#efe6c8');
  }
  if (shapes.outfit === 'raincoat') {
    addCone(faces, [0, 0.3, 0], 0.44, 0.42, outfit!, 8);
    addBox(faces, [-0.02, 0.72, 0.29], [0.04, 0.04, 0.03], scaleCol(outfit!, 0.6));
    addBox(faces, [-0.02, 0.56, 0.3], [0.04, 0.04, 0.03], scaleCol(outfit!, 0.6));
  }
  if (outfit && shapes.outfit === 'dress') {
    addCone(faces, [0, 0.16, 0], 0.42, 0.55, outfit, 9);
    for (const side of [-1, 1]) addBox(faces, [side * 0.17, 0.9, 0.16], [0.035, 0.22, 0.035], outfit, { rz: side * -0.15 });
  }
  if (outfit && shapes.outfit === 'plaid') {
    addCone(faces, [0, 0.2, 0], 0.42, 0.42, outfit, 9);
    addBox(faces, [0, 0.36, 0.27], [0.5, 0.06, 0.04], '#2a2628');
    addBox(faces, [0, 0.66, 0.275], [0.32, 0.3, 0.03], '#2a2628');
    addBox(faces, [-0.16, 0.66, 0.29], [0.07, 0.07, 0.02], '#d9d5cc');
  }
  if (outfit && shapes.outfit === 'shell') {
    addEllipsoid(faces, [0, 1.0, -0.2], [0.38, 0.16, 0.16], scaleCol(outfit, 0.85), { segs: 8, rings: 3 });
    addBox(faces, [0, 0.72, 0.275], [0.04, 0.42, 0.03], '#f4f6f2');
    for (const side of [-1, 1]) addBox(faces, [side * 0.41, 0.7, 0.135], [0.03, 0.3, 0.03], '#f4f6f2', { rz: side * 0.55 });
  }
  if (outfit && shapes.outfit === 'happi') {
    addBox(faces, [0, 0.42, 0.28], [0.62, 0.1, 0.05], '#ece4cf');
    addBox(faces, [-0.1, 0.55, 0.285], [0.06, 0.36, 0.03], '#f2df9a');
    addBox(faces, [0.12, 0.84, 0.2], [0.05, 0.06, 0.03], '#8fcf8c');
  }
  if (outfit && shapes.outfit === 'hanbok') {
    addCone(faces, [0, 0.14, 0], 0.5, 0.62, outfit, 10);
    addEllipsoid(faces, [0, 0.78, 0], [0.34, 0.26, 0.29], hex('#f6efe2'), { segs: 8, rings: 4 });
    addBox(faces, [0, 0.86, 0.25], [0.08, 0.07, 0.03], hex('#c05a78'));
    addBox(faces, [0.1, 0.56, 0.27], [0.06, 0.2, 0.03], hex('#c05a78'), { rz: -0.15 });
  }
  if (outfit && shapes.outfit === 'sailor') {
    addBox(faces, [0, 0.84, 0.25], [0.42, 0.16, 0.06], hex('#25305c'));
    addBox(faces, [0, 0.77, 0.275], [0.42, 0.035, 0.04], '#f2efe8');
    addBox(faces, [0, 0.66, 0.275], [0.1, 0.12, 0.03], '#c8474f');
  }
  if (outfit && shapes.outfit === 'sweater') {
    addBox(faces, [0, 0.47, 0.26], [0.5, 0.07, 0.05], scaleCol(outfit, 0.86));
    for (const side of [-1, 1]) addBox(faces, [side * 0.45, 0.56, 0.06], [0.13, 0.07, 0.15], scaleCol(outfit, 0.86), { rz: side * 0.55 });
    addOcta(faces, [0.1, 0.74, 0.28], 0.045, '#4f9d68');
  }
  if (outfit && shapes.outfit === 'blazer') {
    addCone(faces, [0, 0.18, 0], 0.38, 0.36, scaleCol(outfit, 0.82), 9);
    for (const side of [-1, 1]) addBox(faces, [side * 0.1, 0.78, 0.27], [0.12, 0.26, 0.03], scaleCol(outfit, 1.25), { rz: side * 0.22 });
    addBox(faces, [0, 0.64, 0.29], [0.09, 0.07, 0.03], '#b8434b');
    addBox(faces, [0, 0.56, 0.29], [0.05, 0.16, 0.03], '#b8434b', { rz: 0.5 });
  }
  if (outfit && shapes.outfit === 'overalls') {
    addBox(faces, [0, 0.64, 0.265], [0.34, 0.3, 0.04], outfit);
    for (const side of [-1, 1]) addBox(faces, [side * 0.2, 0.88, 0.19], [0.06, 0.26, 0.04], outfit, { rx: -0.25 });
    addBox(faces, [0.14, 0.62, 0.29], [0.09, 0.09, 0.02], scaleCol(outfit, 0.8));
  }
  if (outfit && shapes.outfit === 'jersey') {
    addBox(faces, [0, 0.7, 0.27], [0.07, 0.42, 0.03], '#f4f2ea');
    for (const side of [-1, 1]) addBox(faces, [side * 0.24, 0.84, 0.16], [0.1, 0.05, 0.05], '#f4f2ea');
    addBox(faces, [0, 0.56, 0.285], [0.2, 0.16, 0.02], '#f4f2ea');
  }

  // shoes
  if (shoeColor && shapes.shoe) {
    const sc = shoeColor;
    const tall = shapes.shoe === 'boots';
    for (const side of [-1, 1]) {
      addEllipsoid(faces, [side * 0.16, tall ? 0.12 : 0.07, 0.09], [0.135, tall ? 0.13 : 0.085, 0.21], sc, { segs: 7, rings: 3 });
      if (tall) addBox(faces, [side * 0.16, 0.2, 0.0], [0.2, 0.26, 0.2], sc);
      if (shapes.shoe === 'sneakers' || shapes.shoe === 'aero') addBox(faces, [side * 0.16, 0.035, 0.09], [0.24, 0.055, 0.36], shapes.shoe === 'aero' ? '#e9fbf5' : '#ffffff');
      if (shapes.shoe === 'mary') addBox(faces, [side * 0.16, 0.15, 0.08], [0.25, 0.035, 0.08], scaleCol(sc, 0.6));
      if (shapes.shoe === 'boots') addBox(faces, [side * 0.16, 0.3, 0.03], [0.21, 0.035, 0.21], '#c9ccd4');
    }
  }

  if (shapes.hat === 'cap' && hatColor) {
    addEllipsoid(faces, [0, 1.62, 0.0], [0.665, 0.42, 0.6], hatColor, { segs: 9, rings: 3, minLat: 0.08, maxLat: PI / 2 });
    addBox(faces, [0, 1.68, 0.52], [0.86, 0.055, 0.4], hex('#8fc7e8'), { rx: 0.14 });
    addEllipsoid(faces, [0, 1.6, 0.0], [0.675, 0.1, 0.615], scaleCol(hatColor, 0.86), { segs: 9, rings: 2, minLat: -0.4, maxLat: 0.4 });
  }
  if (shapes.hat === 'beret' && hatColor) {
    addEllipsoid(faces, [0.08, 1.86, -0.02], [0.64, 0.2, 0.56], hatColor, { segs: 9, rings: 3, rz: -0.16 });
    addOcta(faces, [0.1, 2.06, -0.02], 0.07, hatColor);
  }
  if (shapes.hat === 'bucket' && hatColor) {
    addEllipsoid(faces, [0, 1.62, 0.0], [0.62, 0.34, 0.57], hatColor, { segs: 9, rings: 3, minLat: 0.15, maxLat: PI / 2 });
    addEllipsoid(faces, [0, 1.62, 0.0], [0.82, 0.07, 0.76], scaleCol(hatColor, 0.9), { segs: 10, rings: 2 });
    addEllipsoid(faces, [0, 1.68, 0.0], [0.63, 0.08, 0.58], '#8fcf8c', { segs: 9, rings: 2, minLat: -0.3, maxLat: 0.3 });
  }
  if (shapes.hat === 'bunny' && hatColor) {
    for (const side of [-1, 1]) {
      addEllipsoid(faces, [side * 0.24, 2.12, -0.02], [0.11, 0.44, 0.08], hatColor, { segs: 7, rings: 4, rz: side * -0.12 });
      addEllipsoid(faces, [side * 0.24, 2.08, 0.04], [0.05, 0.3, 0.04], '#f3bccb', { segs: 5, rings: 2, rz: side * -0.12 });
    }
    addEllipsoid(faces, [0, 1.7, 0.0], [0.67, 0.1, 0.6], scaleCol(hatColor, 0.9), { segs: 9, rings: 2, minLat: -0.35, maxLat: 0.35 });
  }
  if (shapes.hat === 'cowboy' && hatColor) {
    addEllipsoid(faces, [0, 1.96, 0.0], [0.95, 0.075, 0.72], hatColor, { segs: 10, rings: 2 });
    addEllipsoid(faces, [0, 1.74, 0.0], [0.44, 0.3, 0.42], hatColor, { segs: 9, rings: 3, minLat: 0.2, maxLat: PI / 2 });
    addEllipsoid(faces, [0, 1.76, 0.0], [0.46, 0.07, 0.44], '#f0d486', { segs: 9, rings: 2 });
    addOcta(faces, [0, 1.85, 0.4], 0.08, '#f2e4a8');
  }
  if (shapes.hat === 'halo' && hatColor) {
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * PI * 2;
      addBox(faces, [Math.cos(a) * 0.42, 2.16 + Math.sin(a) * 0.05, Math.sin(a) * 0.42], [0.1, 0.06, 0.1], hatColor, { ry: a });
    }
    addEllipsoid(faces, [0, 2.16, 0], [0.3, 0.05, 0.3], '#f8fdfb', { segs: 8, rings: 2 });
  }
  if (shapes.hat === 'crown' && hatColor) {
    addEllipsoid(faces, [0, 2.02, 0.0], [0.34, 0.17, 0.34], hatColor, { segs: 9, rings: 2 });
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * PI * 2;
      addCone(faces, [Math.cos(a) * 0.3, 2.05, Math.sin(a) * 0.3], 0.065, 0.24, '#cbc3d6', 4);
      addOcta(faces, [Math.cos(a) * 0.3, 2.02, Math.sin(a) * 0.3], 0.05, '#9b7bb8');
    }
  }

  if (shapes.hat === 'beanie') {
    addEllipsoid(faces, [0, 1.62, 0.0], [0.675, 0.46, 0.6], '#1c1d22', { segs: 9, rings: 3, minLat: 0.05, maxLat: PI / 2 });
    addEllipsoid(faces, [0, 1.63, 0.0], [0.69, 0.12, 0.615], '#2a2b32', { segs: 9, rings: 2, minLat: -0.35, maxLat: 0.35 });
  }
  if (shapes.hat === 'visor') {
    const c = hex('#bfe36b');
    addEllipsoid(faces, [0, 1.7, 0.0], [0.66, 0.1, 0.585], c, { segs: 9, rings: 2, minLat: -0.3, maxLat: 0.3 });
    addBox(faces, [0, 1.72, 0.58], [0.86, 0.045, 0.38], c, { rx: 0.14 });
  }
  if (shapes.hat === 'bamboo_hat') {
    addEllipsoid(faces, [0, 2.03, 0.02], [1.0, 0.06, 0.52], '#98b95a', { segs: 10, rings: 2 });
    addEllipsoid(faces, [0, 1.99, 0.0], [0.78, 0.045, 0.4], '#84a64c', { segs: 10, rings: 2 });
    addBox(faces, [0.58, 1.05, 0.1], [0.045, 1.95, 0.045], '#8d9a55', { rz: 0.1 });
  }

  const hpShape = shapes.headphones;
  if (hpShape) {
    const isNavy = hpShape === 'navy_hp';
    const isPink = hpShape === 'pink_hp';
    const isAero = hpShape === 'aero_hp';
    const isCat = hpShape === 'cat_hp';
    const cup = isNavy ? hex('#252c56') : isPink ? hex('#f29bb8') : isAero ? hex('#a5e6f0') : isCat ? hex('#3a3f55') : hex('#6f737a');
    const band = isNavy ? hex('#2d355f') : isPink ? hex('#d97a9c') : isAero ? hex('#cdf3f7') : isCat ? hex('#4a5068') : hex('#8a8e96');
    for (const side of [-1, 1]) {
      addEllipsoid(faces, [side * 0.66, 1.3, 0.0], [0.14, 0.24, 0.2], cup, { segs: 7, rings: 3 });
      addBox(faces, [side * 0.56, 1.3, 0.0], [0.05, 0.28, 0.26], isAero ? '#e9fbfd' : '#14151a');
      if (isAero) addOcta(faces, [side * 0.8, 1.38, 0.06], 0.06, '#f4feff');
      if (isPink) addOcta(faces, [side * 0.8, 1.34, 0.06], 0.055, '#f8e9a8');
    }
    for (let i = 0; i <= 8; i++) {
      const t = i / 8;
      const x = -0.63 * Math.cos(PI * t);
      const y = 1.53 + 0.5 * Math.sin(PI * t);
      addBox(faces, [x, y, -0.02], [0.17, 0.1, 0.22], band, { rz: Math.cos(PI * t) * 0.5 });
    }
    if (isCat) {
      for (const side of [-1, 1]) addCone(faces, [side * 0.36, 1.98, -0.02], 0.13, 0.28, cup, 4);
    }
    if (hpShape === 'silver_star') {
      addOcta(faces, [-1.0, 1.86, 0.12], 0.15, '#c7cad2');
      addOcta(faces, [0.98, 1.72, 0.1], 0.11, '#d3d6dc');
      addOcta(faces, [-0.82, 0.52, 0.18], 0.1, '#bfc3cb');
    }
  }

  // accessories: chain, choker, scarf, earrings
  if (accColor && shapes.accessory === 'chain') {
    for (let i = 0; i <= 10; i++) {
      const t = i / 10;
      const x = -0.33 + 0.66 * t;
      const y = 0.94 - 0.2 * Math.sin(PI * t);
      addBox(faces, [x, y, 0.24 + 0.06 * Math.sin(PI * t)], [0.07, 0.07, 0.06], accColor);
    }
    addOcta(faces, [0, 0.68, 0.31], 0.11, '#f2e6b0');
  }
  if (accColor && shapes.accessory === 'choker') {
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * PI * 2;
      addBox(faces, [Math.cos(a) * 0.37, 1.03, Math.sin(a) * 0.33], [0.11, 0.07, 0.06], accColor, { ry: a });
    }
    addOcta(faces, [0, 0.98, 0.35], 0.05, '#d6d9df');
  }
  if (accColor && shapes.accessory === 'scarf') {
    addEllipsoid(faces, [0, 1.0, 0.0], [0.42, 0.13, 0.38], accColor, { segs: 9, rings: 3 });
    addBox(faces, [0.3, 0.72, 0.24], [0.14, 0.5, 0.07], scaleCol(accColor, 0.94), { rz: -0.14 });
    addBox(faces, [0.3, 0.8, 0.25], [0.145, 0.06, 0.075], '#fbf4e2', { rz: -0.14 });
    addBox(faces, [0.3, 0.62, 0.25], [0.145, 0.06, 0.075], '#fbf4e2', { rz: -0.14 });
  }
  if (accColor && shapes.accessory === 'earrings') {
    for (const side of [-1, 1]) {
      addOcta(faces, [side * 0.62, 1.42, 0.18], 0.07, accColor);
      addBox(faces, [side * 0.62, 1.5, 0.18], [0.02, 0.1, 0.02], '#b9bdc6');
    }
  }

  if (shapes.accessory === 'tote') {
    const c = hex('#e7d9bc');
    addBox(faces, [0.44, 0.64, 0.17], [0.27, 0.35, 0.13], c);
    addBox(faces, [0.44, 0.78, 0.235], [0.27, 0.07, 0.02], '#d3c09a');
    addBox(faces, [0.1, 0.9, 0.25], [0.5, 0.055, 0.055], c, { rz: -0.72 });
    addOcta(faces, [0.44, 0.6, 0.245], 0.045, '#4f9d68');
  }

  if (shapes.back === 'leaf_umbrella') {
    addBox(faces, [-0.5, 1.1, 0.12], [0.05, 1.95, 0.05], '#849555', { rz: 0.05 });
    addEllipsoid(faces, [-0.48, 2.1, 0.1], [0.58, 0.075, 0.34], '#8eae55', { segs: 10, rings: 2, rz: 0.16 });
    addEllipsoid(faces, [-0.36, 2.02, 0.08], [0.4, 0.05, 0.24], '#7a9b48', { segs: 8, rings: 2, rz: 0.22 });
  }
  if (shapes.back === 'stars') {
    addOcta(faces, [-0.92, 1.92, 0.1], 0.16, '#c9ccd4');
    addOcta(faces, [0.95, 1.68, 0.08], 0.12, '#d8dbe1');
    addOcta(faces, [-0.78, 0.56, 0.16], 0.1, '#b9bdc6');
  }
  if (backColor && shapes.back === 'aero_wings') {
    for (const side of [-1, 1]) {
      addEllipsoid(faces, [side * 0.78, 1.22, -0.36], [0.46, 0.26, 0.09], backColor, { segs: 8, rings: 3, rz: side * 0.42, ry: side * -0.4 });
      addEllipsoid(faces, [side * 0.62, 0.82, -0.36], [0.3, 0.18, 0.08], '#dff7fb', { segs: 7, rings: 2, rz: side * 0.62, ry: side * -0.4 });
      addOcta(faces, [side * 0.96, 1.42, -0.32], 0.08, '#ffffff');
    }
  }
  if (backColor && shapes.back === 'bag') {
    addBox(faces, [0.46, 0.62, -0.12], [0.34, 0.34, 0.18], backColor, { rz: -0.08 });
    addBox(faces, [0.46, 0.78, -0.02], [0.34, 0.05, 0.2], scaleCol(backColor, 0.82), { rz: -0.08 });
    addBox(faces, [0.1, 0.8, 0.21], [0.06, 0.46, 0.05], scaleCol(backColor, 0.82), { rz: -0.72 });
    addOcta(faces, [0.62, 0.66, -0.02], 0.08, '#f6e7a8');
  }
  if (backColor && shapes.back === 'skate') {
    addBox(faces, [0, 1.02, -0.36], [1.15, 0.06, 0.34], backColor, { rz: 0.3 });
    for (const s of [-1, 1]) for (const lr of [-1, 1]) {
      addBox(faces, [Math.cos(0.3) * s * 0.4 + Math.sin(0.3) * lr * 0.14, 1.02 + Math.sin(0.3) * s * 0.4 - Math.cos(0.3) * lr * 0.14, -0.4], [0.1, 0.1, 0.1], '#f4f2ea');
    }
  }
  if (backColor && shapes.back === 'guitar') {
    addEllipsoid(faces, [-0.2, 0.78, -0.36], [0.28, 0.36, 0.1], backColor, { segs: 8, rings: 3, rz: 0.35 });
    addEllipsoid(faces, [-0.2, 0.78, -0.32], [0.11, 0.11, 0.04], '#2c2630', { segs: 7, rings: 2 });
    addBox(faces, [0.24, 1.32, -0.36], [0.1, 0.85, 0.07], '#8a6a4d', { rz: -0.6 });
    addBox(faces, [0.52, 1.74, -0.36], [0.17, 0.2, 0.09], '#2c2630', { rz: -0.6 });
    addBox(faces, [-0.16, 1.02, 0.16], [0.05, 0.8, 0.05], '#2c2630', { rz: 0.55 });
  }

  return { faces: transformFaces(faces, base), fur: skin, shapes, colors: { outfit }, base, happy };
}

function drawCatFace(ctx: SKRSContext2D, project: (p: V3) => { x: number; y: number; z: number }, b: CatBuild): void {
  const P = (p: V3) => project(catTransform(p, b.base));
  const eyeL = P([-0.21, 1.36, 0.52]);
  const eyeR = P([0.21, 1.36, 0.52]);
  if (eyeL.z < 0.05 || eyeR.z < 0.05) return;
  const u = Math.hypot(eyeR.x - eyeL.x, eyeR.y - eyeL.y) / 0.42; // pixels per world unit
  if (u <= 0) return;
  ctx.save();
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  const face = b.shapes.face;
  // blush
  for (const side of [-1, 1]) {
    const p = P([side * 0.37, 1.18, 0.45]);
    const br = face === 'shy' ? 0.2 : 0.16;
    const grad = ctx.createRadialGradient(p.x, p.y, 1, p.x, p.y, br * u);
    grad.addColorStop(0, face === 'shy' ? 'rgba(238,130,140,0.82)' : 'rgba(232,150,150,0.62)');
    grad.addColorStop(1, 'rgba(232,150,150,0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.ellipse(p.x, p.y, br * u, (br * 0.62) * u, 0, 0, PI * 2);
    ctx.fill();
  }

  const shade = b.shapes.accessory;
  if (shade !== 'shades') {
    ctx.fillStyle = '#2d2728';
    ctx.strokeStyle = '#2d2728';
    const eyes = [eyeL, eyeR] as const;
    eyes.forEach((p, idx) => {
      if (b.happy || face === 'smile') {
        ctx.lineWidth = 0.045 * u;
        ctx.beginPath();
        ctx.arc(p.x, p.y + 0.03 * u, 0.075 * u, PI * 1.08, PI * 1.92);
        ctx.stroke();
      } else if (face === 'star') {
        const R = 0.105 * u, r = 0.045 * u;
        ctx.beginPath();
        for (let k = 0; k < 8; k++) {
          const a = (k / 8) * PI * 2 - PI / 2;
          const rr = k % 2 === 0 ? R : r;
          const x = p.x + Math.cos(a) * rr, y = p.y + Math.sin(a) * rr;
          if (k === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
        }
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(p.x - R * 0.22, p.y - R * 0.24, R * 0.24, 0, PI * 2);
        ctx.fill();
        ctx.fillStyle = '#2d2728';
      } else if (face === 'shy') {
        ctx.beginPath();
        ctx.ellipse(p.x, p.y + 0.02 * u, 0.045 * u, 0.06 * u, 0, 0, PI * 2);
        ctx.fill();
      } else if (face === 'wink' && idx === 0) {
        ctx.lineWidth = 0.045 * u;
        ctx.beginPath();
        ctx.arc(p.x, p.y + 0.03 * u, 0.075 * u, PI * 1.08, PI * 1.92);
        ctx.stroke();
      } else if (face === 'smug') {
        const rx = 0.06 * u, ry = 0.055 * u;
        ctx.beginPath();
        ctx.moveTo(p.x - rx, p.y - ry * 0.1);
        ctx.lineTo(p.x + rx, p.y - ry * 0.1);
        ctx.quadraticCurveTo(p.x + rx * 1.1, p.y + ry, p.x, p.y + ry);
        ctx.quadraticCurveTo(p.x - rx * 1.1, p.y + ry, p.x - rx, p.y - ry * 0.1);
        ctx.closePath();
        ctx.fill();
      } else {
        const rx = 0.052 * u, ry = 0.088 * u;
        ctx.beginPath();
        ctx.moveTo(p.x - rx, p.y - ry * 0.25);
        ctx.lineTo(p.x + rx, p.y - ry * 0.25);
        ctx.quadraticCurveTo(p.x + rx * 1.15, p.y + ry * 0.85, p.x, p.y + ry * 0.85);
        ctx.quadraticCurveTo(p.x - rx * 1.15, p.y + ry * 0.85, p.x - rx, p.y - ry * 0.25);
        ctx.closePath();
        ctx.fill();
      }
    });
  }

  // mouth: little omega ω
  const m = P([0, 1.2, 0.555]);
  ctx.strokeStyle = '#4a3a38';
  ctx.lineWidth = 0.036 * u;
  ctx.beginPath();
  ctx.moveTo(m.x - 0.095 * u, m.y - 0.02 * u);
  ctx.quadraticCurveTo(m.x - 0.05 * u, m.y + 0.075 * u, m.x, m.y + 0.005 * u);
  ctx.quadraticCurveTo(m.x + 0.05 * u, m.y + 0.075 * u, m.x + 0.095 * u, m.y - 0.02 * u);
  ctx.stroke();

  if (shade === 'glasses') {
    ctx.strokeStyle = '#2b2b30';
    ctx.lineWidth = 0.03 * u;
    for (const p of [eyeL, eyeR]) {
      ctx.beginPath();
      ctx.arc(p.x, p.y, 0.14 * u, 0, PI * 2);
      ctx.stroke();
    }
    ctx.beginPath();
    ctx.moveTo(eyeL.x + 0.14 * u, eyeL.y);
    ctx.lineTo(eyeR.x - 0.14 * u, eyeR.y);
    ctx.stroke();
    const tL = P([-0.6, 1.4, 0.22]);
    const tR = P([0.6, 1.4, 0.22]);
    ctx.beginPath();
    ctx.moveTo(eyeL.x - 0.14 * u, eyeL.y);
    ctx.lineTo(tL.x, tL.y);
    ctx.moveTo(eyeR.x + 0.14 * u, eyeR.y);
    ctx.lineTo(tR.x, tR.y);
    ctx.stroke();
  }
  if (shade === 'shades') {
    ctx.strokeStyle = '#15161a';
    ctx.fillStyle = '#15161a';
    ctx.lineWidth = 0.03 * u;
    const w = 0.2 * u, h = 0.12 * u;
    for (const p of [eyeL, eyeR]) {
      ctx.beginPath();
      const x = p.x - w, y = p.y - h / 2, r = 0.035 * u;
      ctx.moveTo(x + r, y);
      ctx.arcTo(x + w, y, x + w, y + h, r);
      ctx.arcTo(x + w, y + h, x, y + h, r);
      ctx.arcTo(x, y + h, x, y, r);
      ctx.arcTo(x, y, x + w, y, r);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.55)';
      ctx.lineWidth = 0.018 * u;
      ctx.beginPath();
      ctx.moveTo(x + w * 0.65, y + h * 0.24);
      ctx.lineTo(x + w * 0.82, y + h * 0.24);
      ctx.stroke();
      ctx.strokeStyle = '#15161a';
      ctx.lineWidth = 0.03 * u;
    }
    ctx.beginPath();
    ctx.moveTo(eyeL.x + 0.1 * u, eyeL.y - 0.01 * u);
    ctx.lineTo(eyeR.x - 0.1 * u, eyeR.y - 0.01 * u);
    ctx.stroke();
  }
  ctx.restore();
}

// ---------------------------------------------------------------- renderer

interface Projected {
  pts: { x: number; y: number }[];
  depth: number;
  fill: string;
}

function makeProject(cam: Cam, w: number, h: number): (p: V3) => { x: number; y: number; z: number } {
  const fwd = norm(sub(cam.target, cam.eye));
  const right = norm(cross(fwd, [0, 1, 0]));
  const up = cross(right, fwd);
  const f = h / 2 / Math.tan((cam.fov * PI) / 360);
  return (p: V3) => {
    const rel = sub(p, cam.eye);
    const z = dot(rel, fwd);
    const x = dot(rel, right);
    const y = dot(rel, up);
    return { x: w / 2 + (x * f) / z, y: h / 2 - (y * f) / z, z };
  };
}

function drawFaces(ctx: SKRSContext2D, faces: Face[], project: (p: V3) => { x: number; y: number; z: number }): void {
  const list: Projected[] = [];
  for (const f of faces) {
    let depth = 0;
    const proj: { x: number; y: number }[] = [];
    let ok = true;
    for (const p of f.pts) {
      const q = project(p);
      if (q.z < 0.12) {
        ok = false;
        break;
      }
      proj.push({ x: q.x, y: q.y });
      depth += q.z;
    }
    if (!ok) continue;
    depth /= f.pts.length;
    const n = norm(cross(sub(f.pts[1]!, f.pts[0]!), sub(f.pts[2]!, f.pts[0]!)));
    const bright = 0.63 + 0.42 * Math.abs(dot(n, LIGHT));
    list.push({ pts: proj, depth, fill: css(scaleCol(f.col, bright)) });
  }
  list.sort((a, b) => b.depth - a.depth);
  ctx.lineJoin = 'round';
  for (const f of list) {
    ctx.beginPath();
    ctx.moveTo(f.pts[0]!.x, f.pts[0]!.y);
    for (let i = 1; i < f.pts.length; i++) ctx.lineTo(f.pts[i]!.x, f.pts[i]!.y);
    ctx.closePath();
    ctx.fillStyle = f.fill;
    ctx.fill();
    ctx.strokeStyle = f.fill;
    ctx.lineWidth = 1;
    ctx.stroke();
  }
}

// ---------------------------------------------------------------- backgrounds & digicam overlay

function rng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function digestOverlay(ctx: SKRSContext2D, w: number, h: number, o: { tint?: string; date?: string; seed?: number; label?: string } = {}): void {
  ensureFonts();
  const rand = rng(o.seed ?? 77123);
  ctx.save();
  // soft colour wash (digicam tint)
  ctx.fillStyle = o.tint ?? 'rgba(96,140,115,0.10)';
  ctx.fillRect(0, 0, w, h);
  // vignette
  const g = ctx.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.32, w / 2, h / 2, Math.max(w, h) * 0.72);
  g.addColorStop(0, 'rgba(0,0,0,0)');
  g.addColorStop(1, 'rgba(8,22,18,0.38)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);
  // scanlines
  ctx.fillStyle = 'rgba(0,0,0,0.045)';
  for (let y = 0; y < h; y += 3) ctx.fillRect(0, y, w, 1);
  // grain
  for (let i = 0; i < (w * h) / 220; i++) {
    const a = rand() * 0.07;
    ctx.fillStyle = rand() > 0.5 ? `rgba(255,255,255,${a})` : `rgba(0,0,0,${a})`;
    ctx.fillRect(Math.floor(rand() * w), Math.floor(rand() * h), 1.4, 1.4);
  }
  // viewfinder brackets
  ctx.strokeStyle = 'rgba(245,250,240,0.82)';
  ctx.lineWidth = 3;
  const m = 26, len = 36;
  for (const [cx, cy, dx, dy] of [
    [m, m, 1, 1],
    [w - m, m, -1, 1],
    [m, h - m, 1, -1],
    [w - m, h - m, -1, -1],
  ] as [number, number, number, number][]) {
    ctx.beginPath();
    ctx.moveTo(cx + dx * len, cy);
    ctx.lineTo(cx, cy);
    ctx.lineTo(cx, cy + dy * len);
    ctx.stroke();
  }
  // REC indicator
  ctx.fillStyle = 'rgba(235,70,70,0.95)';
  ctx.beginPath();
  ctx.arc(48, 52, 7, 0, PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(248,250,244,0.92)';
  ctx.font = '700 17px CloverLP, sans-serif';
  ctx.textBaseline = 'middle';
  ctx.fillText('REC', 64, 53);
  ctx.font = '600 15px CloverLPSemi, sans-serif';
  ctx.textAlign = 'right';
  ctx.fillText('SP  1600 ISO', w - 46, 53);
  // date / timestamp like an old camera
  ctx.textAlign = 'left';
  ctx.font = '700 20px CloverLP, sans-serif';
  ctx.fillStyle = 'rgba(255,196,120,0.92)';
  const date = o.date ?? '12 21 2026';
  ctx.fillText(date, 46, h - 50);
  ctx.textAlign = 'right';
  ctx.fillText('14:32', w - 46, h - 50);
  if (o.label) {
    ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(245,248,240,0.8)';
    ctx.font = '600 15px CloverLPSemi, sans-serif';
    ctx.fillText(o.label.toUpperCase(), w / 2, h - 26);
  }
  ctx.restore();
}

function drawBackdrop(ctx: SKRSContext2D, w: number, h: number, c1: string, c2: string): void {
  const g = ctx.createLinearGradient(0, 0, 0, h);
  g.addColorStop(0, c1);
  g.addColorStop(1, c2);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);
  // faint halftone dots (Y2K print vibe)
  ctx.fillStyle = 'rgba(255,255,255,0.28)';
  for (let y = 18; y < h; y += 26) {
    for (let x = (y / 26) % 2 ? 26 : 13; x < w; x += 26) {
      ctx.beginPath();
      ctx.arc(x, y, 1.6, 0, PI * 2);
      ctx.fill();
    }
  }
}

// ---------------------------------------------------------------- public: cat

export interface CatRenderOpts {
  equipped?: EquippedLook;
  /** Draw mood: sleepy (default) or happy closed eyes. */
  happy?: boolean;
  name?: string;
  title?: string;
  /** Background theme. */
  bg?: 'bath' | 'street' | 'studio';
  size?: number;
}

/** Render the player's low-poly cat as a PNG (digicam frame). */
export function renderCatPng(o: CatRenderOpts = {}): Buffer {
  ensureFonts();
  const S = o.size ?? 820;
  const canvas = createCanvas(S, S);
  const ctx = canvas.getContext('2d');
  const bgs = {
    bath: ['#d7d5cc', '#b9b8ae', 'rgba(96,140,115,0.12)'],
    street: ['#d9d6cf', '#c2beb6', 'rgba(120,140,150,0.10)'],
    studio: ['#f2efe6', '#e4dfd2', 'rgba(120,140,115,0.08)'],
  } as const;
  const bg = bgs[o.bg ?? 'bath'];
  drawBackdrop(ctx, S, S, bg[0], bg[1]);

  // soft floor shadow + floor band
  const cam: Cam = { eye: [0.15, 1.2, 4.25], target: [0, 1.06, 0], fov: 31 };
  const project = makeProject(cam, S, S);
  const base: Base = { pos: [0, 0.02, 0], scale: 1, yaw: -0.3 };
  const cat = buildCat(o.equipped, base, !!o.happy);
  drawFaces(ctx, cat.faces, project);
  drawCatFace(ctx, project, cat);

  // caption plate (top-left, like a toy packaging tag)
  if (o.name) {
    ctx.save();
    ctx.fillStyle = 'rgba(20,32,26,0.72)';
    const label = o.name.toUpperCase();
    ctx.font = '700 22px CloverLP, sans-serif';
    const tw = ctx.measureText(label).width;
    const rx = 42, ry = S - 112, rw = Math.min(S - 84, tw + 58);
    ctx.beginPath();
    ctx.roundRect(rx, ry, rw, 46, 23);
    ctx.fill();
    ctx.fillStyle = '#f2f7ec';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, rx + 24, ry + 23);
    if (o.title) {
      ctx.font = '600 15px CloverLPSemi, sans-serif';
      ctx.fillStyle = 'rgba(214,236,196,0.9)';
    }
    ctx.restore();
  }
  digestOverlay(ctx, S, S, { tint: bg[2], seed: 512 + (o.equipped ? Object.keys(o.equipped).length * 97 : 0), label: o.title });
  return canvas.toBuffer('image/png');
}

// ---------------------------------------------------------------- public: office

export interface OfficeLook {
  tier: number;
  wall: string;
  floor: string;
  furniture: string[];
  name?: string;
}

export interface OfficeRenderOpts {
  equipped?: EquippedLook;
  office: OfficeLook;
  ownerName?: string;
  happy?: boolean;
  width?: number;
  height?: number;
}

function furnitureFaces(spot: string, theme: OfficeTheme, out: Face[]): void {
  const wood = hex('#c39a72'), woodDark = hex('#9a7654');
  switch (spot) {
    case 'desk': {
      const x = -1.25, z = -2.08;
      addBox(out, [x, 0.72, z], [1.55, 0.09, 0.72], wood);
      for (const dx of [-0.68, 0.68]) for (const dz of [-0.28, 0.28]) addBox(out, [x + dx, 0.36, z + dz], [0.08, 0.72, 0.08], woodDark);
      // CRT monitor
      addBox(out, [x - 0.18, 1.12, z - 0.05], [0.66, 0.54, 0.5], '#ded8c6');
      addBox(out, [x - 0.18, 1.12, z + 0.22], [0.5, 0.38, 0.04], '#9fd9b5');
      addBox(out, [x - 0.18, 0.82, z + 0.0], [0.3, 0.06, 0.26], '#cfc8b4');
      addBox(out, [x + 0.28, 0.82, z + 0.16], [0.36, 0.05, 0.18], '#e6e0d0');
      addBox(out, [x + 0.52, 0.92, z - 0.1], [0.14, 0.28, 0.22], '#ef8f6a');
      break;
    }
    case 'shelf': {
      const x = 0.55, z = -2.62;
      for (const dx of [-0.62, 0.62]) addBox(out, [x + dx, 0.75, z], [0.07, 1.5, 0.36], woodDark);
      for (const y of [0.05, 0.5, 0.95, 1.4]) addBox(out, [x, y, z], [1.31, 0.06, 0.4], wood);
      const cols = ['#d56a6a', '#e0b84f', '#6ea6c9', '#8fbf68', '#b88bc9', '#e08a55'];
      for (let s = 0; s < 3; s++) {
        for (let i = 0; i < 6; i++) {
          const h = 0.24 + ((i + s) % 3) * 0.03;
          addBox(out, [x - 0.5 + i * 0.18, 0.1 + s * 0.45 + h / 2, z + 0.05], [0.13, h, 0.24], cols[(i + s * 2) % cols.length]!);
        }
      }
      break;
    }
    case 'tank': {
      const x = 1.9, z = -1.55;
      addBox(out, [x, 0.35, z], [1.05, 0.7, 0.6], woodDark);
      addBox(out, [x, 1.02, z], [1.08, 0.64, 0.64], '#bfe3e8');
      addBox(out, [x, 1.36, z], [1.14, 0.08, 0.7], '#7b8a90');
      addBox(out, [x - 0.25, 1.0, z + 0.06], [0.2, 0.12, 0.12], '#f08a4b');
      addBox(out, [x + 0.2, 0.86, z + 0.05], [0.16, 0.1, 0.1], '#f2b34b');
      addBox(out, [x + 0.02, 0.76, z], [0.22, 0.14, 0.2], '#7fae63');
      break;
    }
    case 'arcade': {
      const x = -2.32, z = -0.82;
      addBox(out, [x, 0.85, z], [0.78, 1.7, 0.72], '#2a355f');
      addBox(out, [x, 1.22, z + 0.37], [0.62, 0.46, 0.04], '#8fe0c2');
      addBox(out, [x, 0.98, z + 0.46], [0.72, 0.07, 0.24], '#46609a');
      addBox(out, [x - 0.14, 1.03, z + 0.56], [0.06, 0.06, 0.06], '#f2d45b');
      addBox(out, [x + 0.12, 1.03, z + 0.56], [0.07, 0.05, 0.05], '#ef6d6d');
      addBox(out, [x, 1.55, z + 0.02], [0.8, 0.26, 0.76], '#f0c84f');
      break;
    }
    case 'plant': {
      const x = 2.45, z = -0.25;
      addCylinder(out, [x, 0, z], 0.24, 0.42, 8, '#b97652', 0.3);
      for (const [dx, dy, dz, rx, rz] of [
        [-0.12, 0.85, 0, 0.3, -0.5],
        [0.14, 0.92, 0.02, 0.2, 0.55],
        [0.0, 1.12, -0.04, 0.0, 0.05],
        [-0.2, 1.05, 0.05, -0.4, 0.6],
        [0.2, 0.72, -0.02, 0.4, -0.6],
      ] as [number, number, number, number, number][]) {
        addEllipsoid(out, [x + dx, dy, z + dz], [0.22, 0.3, 0.06], '#5f9a61', { segs: 6, rings: 2, rx, rz });
      }
      break;
    }
    case 'bed': {
      const x = 1.7, z = 0.95;
      addBox(out, [x, 0.16, z], [1.75, 0.3, 1.0], wood);
      addBox(out, [x, 0.4, z], [1.65, 0.2, 0.92], '#efe7d3');
      addBox(out, [x - 0.42, 0.56, z], [0.7, 0.36, 0.86], '#dfe7cf');
      addBox(out, [x - 0.5, 0.26 + 0.7, z - 0.2], [0.2, 0.16, 0.3], '#f8f4ea');
      addBox(out, [x + 0.25, 0.52, z], [1.0, 0.08, 0.94], theme.accent);
      break;
    }
    case 'cat_tree': {
      const x = -2.45, z = 1.05;
      addBox(out, [x, 0.08, z], [0.8, 0.16, 0.7], '#d8c6a6');
      addBox(out, [x, 0.6, z], [0.16, 1.0, 0.16], '#cbb592');
      addBox(out, [x - 0.1, 1.05, z], [0.62, 0.1, 0.52], '#e2d2b4');
      addBox(out, [x + 0.18, 0.6, z + 0.1], [0.36, 0.08, 0.34], '#e7d9bd');
      addOcta(out, [x - 0.3, 0.98, z + 0.28], 0.09, '#d9b25d');
      break;
    }
    case 'beanbag': {
      const x = 0.95, z = 1.9;
      addEllipsoid(out, [x, 0.32, z], [0.62, 0.36, 0.55], '#a9c46c', { segs: 9, rings: 3 });
      addEllipsoid(out, [x, 0.5, z + 0.02], [0.42, 0.2, 0.38], '#b9d27c', { segs: 8, rings: 2 });
      break;
    }
    case 'fridge': {
      const x = -0.5, z = -2.62;
      addBox(out, [x, 0.48, z], [0.62, 0.96, 0.55], '#eef0ee');
      addBox(out, [x, 0.82, z + 0.285], [0.5, 0.03, 0.02], '#c5c9c7');
      addBox(out, [x + 0.2, 0.72, z + 0.3], [0.05, 0.18, 0.03], '#9aa3a0');
      addOcta(out, [x - 0.15, 0.6, z + 0.29], 0.06, '#e6a25a');
      break;
    }
    case 'tv': {
      const x = -2.62, z = -2.1;
      addBox(out, [x + 0.2, 0.3, z], [0.62, 0.6, 1.0], woodDark);
      addBox(out, [x + 0.32, 0.98, z], [0.52, 0.74, 1.06], '#c9c7c1');
      addBox(out, [x + 0.6, 0.98, z], [0.03, 0.56, 0.86], '#9ec9d6');
      addBox(out, [x + 0.58, 0.58, z + 0.3], [0.04, 0.1, 0.16], '#e8b45a');
      break;
    }
    case 'lamp': {
      const x = 2.55, z = 1.9;
      addCylinder(out, [x, 0, z], 0.2, 0.05, 8, '#5a5a58', 0.14);
      addBox(out, [x, 0.95, z], [0.05, 1.8, 0.05], '#6f6f6a');
      addCone(out, [x, 1.72, z], 0.4, 0.36, '#f4e8c8', 8);
      break;
    }
    case 'sofa': {
      const x = 1.72, z = -0.42;
      addBox(out, [x, 0.24, z], [1.55, 0.36, 0.72], '#f3f1e9');
      addBox(out, [x, 0.66, z - 0.3], [1.55, 0.62, 0.2], '#e6e3d8');
      for (const side of [-1, 1]) addBox(out, [x + side * 0.72, 0.42, z], [0.18, 0.5, 0.74], '#e9e6db');
      for (const side of [-1, 1]) {
        addBox(out, [x + side * 0.38, 0.46, z + 0.02], [0.62, 0.14, 0.62], '#faf8f2');
        addBox(out, [x + side * 0.38, 0.72, z - 0.18], [0.58, 0.46, 0.16], side < 0 ? '#b9dcc8' : '#f2c6d4', { rx: -0.14 });
      }
      break;
    }
    case 'kitchen': {
      const x = -1.42, z = -2.52;
      addBox(out, [x, 0.46, z], [1.7, 0.84, 0.62], '#cfe6da');
      addBox(out, [x, 0.9, z], [1.76, 0.07, 0.68], '#f3efe4');
      addBox(out, [x - 0.42, 0.5, z + 0.32], [0.62, 0.68, 0.03], '#b9d6c8');
      addBox(out, [x + 0.38, 0.5, z + 0.32], [0.62, 0.68, 0.03], '#b9d6c8');
      addBox(out, [x - 0.3, 1.06, z - 0.02], [0.28, 0.3, 0.26], '#e8e4da');
      addCylinder(out, [x - 0.3, 1.2, z - 0.02], 0.11, 0.08, 8, '#8a9aa0');
      addCylinder(out, [x + 0.3, 0.93, z + 0.04], 0.16, 0.09, 9, '#f4f1e8', 0.2);
      addOcta(out, [x + 0.22, 1.04, z + 0.04], 0.08, '#ef9a52');
      addOcta(out, [x + 0.4, 1.04, z + 0.06], 0.075, '#d8574f');
      addBox(out, [x + 0.1, 2.0, z - 0.04], [1.5, 0.5, 0.5], '#e9e4d6');
      addBox(out, [x + 0.1, 2.0, z + 0.22], [0.68, 0.4, 0.03], '#b9d6c8');
      break;
    }
    case 'plush': {
      const x = -0.55, z = 1.75;
      for (const [dx, dz, r, col] of [[-0.36, 0.05, 0.26, '#f5f3ee'], [0.04, 0.16, 0.3, '#efe3c8'], [0.42, 0.0, 0.24, '#f3d9d6'], [0.72, 0.2, 0.2, '#d5ead8']] as [number, number, number, string][]) {
        addEllipsoid(out, [x + dx, r * 0.85, z + dz], [r, r * 0.9, r], col, { segs: 7, rings: 3 });
        for (const s of [-1, 1]) addCone(out, [x + dx + s * r * 0.55, r * 1.62, z + dz], r * 0.3, r * 0.55, col, 4);
        for (const s of [-1, 1]) addOcta(out, [x + dx + s * r * 0.3, r * 0.95, z + dz + r * 0.8], r * 0.075, '#2d2728');
      }
      break;
    }
    case 'pc': {
      const x = 1.5, z = -2.08;
      addBox(out, [x, 0.72, z], [1.55, 0.09, 0.72], '#d9dde2');
      for (const dx of [-0.68, 0.68]) for (const dz of [-0.28, 0.28]) addBox(out, [x + dx, 0.36, z + dz], [0.08, 0.72, 0.08], '#9aa6b2');
      addBox(out, [x + 0.5, 1.16, z - 0.04], [0.3, 0.82, 0.44], '#2b3340');
      addEllipsoid(out, [x + 0.5, 1.16, z + 0.19], [0.11, 0.33, 0.03], '#7fe3ea', { segs: 7, rings: 3 });
      addBox(out, [x - 0.2, 1.18, z - 0.02], [1.04, 0.54, 0.06], '#27303b', { rx: -0.06 });
      addBox(out, [x - 0.2, 1.18, z + 0.02], [0.94, 0.44, 0.02], '#9fdff0', { rx: -0.06 });
      addBox(out, [x - 0.2, 0.82, z + 0.18], [0.86, 0.05, 0.22], '#e8ecf0');
      addEllipsoid(out, [x - 0.72, 1.04, z + 0.2], [0.08, 0.3, 0.08], '#b9a2de', { segs: 6, rings: 3 });
      addOcta(out, [x - 0.72, 1.38, z + 0.2], 0.11, '#8fdbe8');
      break;
    }
    case 'jukebox': {
      const x = 2.35, z = -2.05;
      addBox(out, [x, 0.82, z], [0.86, 1.64, 0.62], '#c9a069');
      addEllipsoid(out, [x, 1.7, z], [0.45, 0.3, 0.34], '#e8c58f', { segs: 9, rings: 3, minLat: 0, maxLat: PI / 2 });
      addEllipsoid(out, [x, 0.95, z + 0.32], [0.3, 0.5, 0.05], '#f6e6b8', { segs: 9, rings: 3 });
      addBox(out, [x, 0.55, z + 0.33], [0.24, 0.44, 0.04], '#5a4a3c');
      addOcta(out, [x - 0.3, 1.5, z + 0.28], 0.08, '#8fdbe8');
      addOcta(out, [x + 0.3, 1.5, z + 0.28], 0.08, '#f2a9c4');
      addBox(out, [x, 1.78, z], [0.94, 0.1, 0.7], '#b88b56');
      break;
    }
    case 'vanity': {
      const x = -2.3, z = 1.85;
      addBox(out, [x, 0.64, z], [1.15, 0.08, 0.56], '#f3efe6');
      addBox(out, [x, 0.32, z], [1.0, 0.56, 0.46], '#e9dfd2');
      addEllipsoid(out, [x, 1.28, z - 0.16], [0.46, 0.5, 0.07], '#cfe8f2', { segs: 10, rings: 3 });
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * PI * 2;
        addEllipsoid(out, [x + Math.cos(a) * 0.42, 1.28 + Math.sin(a) * 0.46, z - 0.12], [0.06, 0.06, 0.05], '#fbf3c8', { segs: 5, rings: 2 });
      }
      addCylinder(out, [x - 0.32, 0.68, z + 0.08], 0.07, 0.1, 6, '#f2a9c4', 0.05);
      addBox(out, [x + 0.3, 0.73, z + 0.06], [0.22, 0.08, 0.14], '#b9a2de');
      break;
    }
    default:
      break;
  }
}

/** Render the player's office / room with their cat inside, as a wide digicam frame. */
export function renderOfficePng(o: OfficeRenderOpts): Buffer {
  ensureFonts();
  const W = o.width ?? 1040;
  const H = o.height ?? 760;
  const canvas = createCanvas(W, H);
  const ctx = canvas.getContext('2d');
  const theme = officeTheme(o.office.wall);
  const floorTheme = officeTheme(o.office.floor);
  const tier = officeTier(o.office.tier);
  const wall = hex(theme.wall), wallSh = hex(theme.wallShade), wallAccent = hex(theme.accent);
  const floor = hex(floorTheme.floor), floorSh = hex(floorTheme.floorShade);

  const cam: Cam = { eye: [0.1, 1.95, 4.75], target: [0, 1.18, -0.55], fov: 46 };
  const project = makeProject(cam, W, H);

  // outside backdrop (sky, seen around and through the window)
  drawBackdrop(ctx, W, H, '#cfe3e2', '#b9d3cd');

  // ---- room shell (floor, walls, window) rendered first as one layer
  const shell: Face[] = [];
  const X0 = -3, X1 = 3, Z0 = -3, Z1 = 2.6, WH = 3.05;
  // floor tiles
  for (let ix = 0; ix < 10; ix++) {
    for (let iz = 0; iz < 8; iz++) {
      const x = X0 + (ix * (X1 - X0)) / 10;
      const z = Z0 + (iz * (Z1 - Z0)) / 8;
      const w = (X1 - X0) / 10, d = (Z1 - Z0) / 8;
      const col = (ix + iz) % 2 === 0 ? floor : floorSh;
      addQuad(shell, [x, 0, z], [x + w, 0, z], [x + w, 0, z + d], [x, 0, z + d], col);
    }
  }
  // floor extension to the camera
  addQuad(shell, [X0, 0, Z1], [X1, 0, Z1], [X1, 0, 4.2], [X0, 0, 4.2], floorSh);
  // back wall
  addQuad(shell, [X0, 0, Z0], [X1, 0, Z0], [X1, WH, Z0], [X0, WH, Z0], wall);
  // side walls
  addQuad(shell, [X0, 0, Z0], [X0, 0, Z1 + 0.2], [X0, WH, Z1 + 0.2], [X0, WH, Z0], wallSh);
  addQuad(shell, [X1, 0, Z0 + 0.2], [X1, 0, Z1 + 0.2], [X1, WH, Z1 + 0.2], [X1, WH, Z0], scaleCol(wallSh, 1.04));
  // wainscot tiles on back wall (bathroom tiles, lower half)
  const tileCol = mix(wall, wallAccent, 0.42);
  const tileCol2 = mix(wall, wallAccent, 0.25);
  for (let ix = 0; ix < 12; ix++) {
    for (let iy = 0; iy < 4; iy++) {
      const x = X0 + ix * 0.5;
      const y = 0.04 + iy * 0.3;
      const col = (ix + iy) % 2 === 0 ? tileCol : tileCol2;
      addQuad(shell, [x + 0.015, y, Z0 + 0.01], [x + 0.485, y, Z0 + 0.01], [x + 0.485, y + 0.27, Z0 + 0.01], [x + 0.015, y + 0.27, Z0 + 0.01], col);
    }
  }
  // side-wall tile strips
  for (let iz = 0; iz < 6; iz++) {
    for (let iy = 0; iy < 4; iy++) {
      const z = Z0 + 0.05 + iz * 0.42;
      const y = 0.04 + iy * 0.3;
      const c = (iz + iy) % 2 === 0 ? tileCol : tileCol2;
      addQuad(shell, [X0 + 0.01, y, z], [X0 + 0.01, y, z + 0.4], [X0 + 0.01, y + 0.27, z + 0.4], [X0 + 0.01, y + 0.27, z], c);
      addQuad(shell, [X1 - 0.01, y, z], [X1 - 0.01, y, z + 0.4], [X1 - 0.01, y + 0.27, z + 0.4], [X1 - 0.01, y + 0.27, z], c);
    }
  }
  // skirting boards
  addBox(shell, [0, 0.07, Z0 + 0.05], [6, 0.14, 0.08], scaleCol(wallSh, 0.8));
  // window on the back wall
  const wx = 1.35, wy = 2.0, wz = Z0 + 0.03;
  addBox(shell, [wx, wy, wz], [1.75, 1.15, 0.06], '#f4f1e8');
  addQuad(shell, [wx - 0.78, wy - 0.48, wz + 0.045], [wx + 0.78, wy - 0.48, wz + 0.045], [wx + 0.78, wy + 0.48, wz + 0.045], [wx - 0.78, wy + 0.48, wz + 0.045], hex('#b9dfe6'));
  addBox(shell, [wx, wy, wz + 0.05], [0.07, 1.0, 0.04], '#f4f1e8');
  addBox(shell, [wx, wy, wz + 0.05], [1.6, 0.07, 0.04], '#f4f1e8');
  // clouds in the window
  addEllipsoid(shell, [wx - 0.32, wy + 0.16, wz + 0.055], [0.26, 0.09, 0.02], '#eef5f2', { segs: 7, rings: 2 });
  addEllipsoid(shell, [wx + 0.3, wy - 0.14, wz + 0.055], [0.2, 0.07, 0.02], '#eef5f2', { segs: 7, rings: 2 });
  // city skyline seen through the window (bigger properties have a bigger view)
  if (tier.tier >= 4) {
    const baseY = wy - 0.48;
    const cols = ['#8fa9b8', '#7d99aa', '#a3bcc7', '#6f8c9e', '#96b3bd'];
    const n = tier.tier >= 6 ? 9 : 6;
    for (let i = 0; i < n; i++) {
      const bw = 0.13 + ((i * 37) % 5) * 0.02;
      const bh = 0.22 + ((i * 53 + tier.tier * 11) % 6) * 0.055;
      const bx = wx - 0.74 + (i * 1.48) / n;
      addQuad(shell, [bx, baseY, wz + 0.047], [bx + bw, baseY, wz + 0.047], [bx + bw, baseY + bh, wz + 0.047], [bx, baseY + bh, wz + 0.047], hex(cols[i % cols.length]!));
      for (let k = 0; k < 2; k++) {
        const ly = baseY + 0.06 + k * 0.1;
        if (ly + 0.05 < baseY + bh) addQuad(shell, [bx + 0.03, ly, wz + 0.048], [bx + bw - 0.03, ly, wz + 0.048], [bx + bw - 0.03, ly + 0.045, wz + 0.048], [bx + 0.03, ly + 0.045, wz + 0.048], hex('#f2f0c8'));
      }
    }
    if (tier.tier >= 6) addEllipsoid(shell, [wx - 0.4, wy + 0.34, wz + 0.048], [0.13, 0.13, 0.02], '#fbf6d8', { segs: 9, rings: 3 });
  }
  // framed wall poster (default decor)
  const px = tier.tier >= 6 ? 0.25 : -0.8, py = 2.05, pz = Z0 + 0.04;
  addBox(shell, [px, py, pz], [0.72, 0.86, 0.05], '#f2eee4');
  addQuad(shell, [px - 0.28, py - 0.34, pz + 0.035], [px + 0.28, py - 0.34, pz + 0.035], [px + 0.28, py + 0.34, pz + 0.035], [px - 0.28, py + 0.34, pz + 0.035], hex('#a8bcae'));
  addEllipsoid(shell, [px, py + 0.02, pz + 0.045], [0.15, 0.13, 0.01], '#eeeae0', { segs: 7, rings: 2 });
  addOcta(shell, [px - 0.06, py + 0.13, pz + 0.05], 0.05, '#eeeae0');
  addOcta(shell, [px + 0.06, py + 0.13, pz + 0.05], 0.05, '#eeeae0');

  // ---- objects layer: rug, furniture, cat
  const objects: Face[] = [];
  const spots = new Set((o.office.furniture ?? []).map((k) => ITEMS[k]?.shape).filter(Boolean) as string[]);
  if (spots.has('rug')) {
    const rx = 0, rz = 0.55;
    addQuad(objects, [rx - 1.05, 0.012, rz - 0.72], [rx + 1.05, 0.012, rz - 0.72], [rx + 1.05, 0.012, rz + 0.72], [rx - 1.05, 0.012, rz + 0.72], hex(theme.accent));
    for (const [dx, dz] of [[0, -0.18], [0.18, 0], [0, 0.18], [-0.18, 0]] as [number, number][]) {
      addEllipsoid(objects, [rx + dx, 0.02, rz + dz], [0.13, 0.012, 0.13], '#f1ead6', { segs: 8, rings: 2 });
    }
  }
  // houses and mansions come with a sofa and a kitchen by default
  if (tier.tier >= 5) {
    spots.add('sofa');
    spots.add('kitchen');
  }
  for (const spot of ['desk', 'shelf', 'tank', 'fridge', 'tv', 'arcade', 'plant', 'lamp', 'cat_tree', 'beanbag', 'bed', 'sofa', 'kitchen', 'plush', 'pc', 'jukebox', 'vanity']) {
    if (spots.has(spot)) furnitureFaces(spot, theme, objects);
  }

  const base: Base = { pos: [0, 0.01, 0.42], scale: 0.8, yaw: -0.24 };
  const cat = buildCat(o.equipped, base, !!o.happy);
  objects.push(...cat.faces);

  drawFaces(ctx, shell, project);
  drawFaces(ctx, objects, project);
  drawCatFace(ctx, project, cat);

  // little badge with room name & tier
  ctx.save();
  ctx.fillStyle = 'rgba(18,30,24,0.72)';
  ctx.font = '700 20px CloverLP, sans-serif';
  const room = (o.office.name ?? 'My Room').toUpperCase();
  const label = `${tier.kind === 'room' ? 'ROOM' : tier.kind.toUpperCase()} · ${room}`;
  const tw = ctx.measureText(label).width;
  ctx.beginPath();
  ctx.roundRect(42, 76, tw + 46, 42, 21);
  ctx.fill();
  ctx.fillStyle = '#f2f7ec';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, 64, 98);
  if (o.ownerName) {
    ctx.font = '600 15px CloverLPSemi, sans-serif';
    ctx.fillStyle = 'rgba(245,248,240,0.86)';
    ctx.fillText(`${o.ownerName} · ${tier.name}`, 46, 136);
  }
  ctx.restore();

  const tint =
    o.office.wall === 'digicam_green'
      ? 'rgba(70,130,100,0.16)'
      : o.office.wall === 'midnight_blue'
        ? 'rgba(40,70,120,0.14)'
        : o.office.wall === 'butter_evening'
          ? 'rgba(180,140,80,0.10)'
          : o.office.wall === 'lavender_dusk'
            ? 'rgba(120,100,160,0.10)'
            : 'rgba(96,140,115,0.10)';
  digestOverlay(ctx, W, H, { tint, seed: 912 + o.office.tier * 31 + (o.office.furniture?.length ?? 0) * 7, label: `${tier.name} · ${theme.label}` });
  return canvas.toBuffer('image/png');
}

// ---------------------------------------------------------------- public: battle & family

export interface BattleSide {
  name: string;
  equipped?: EquippedLook;
  score: number;
}

export interface BattleRenderOpts {
  title: string;
  subtitle?: string;
  left: BattleSide;
  right: BattleSide;
  winner?: 'left' | 'right' | 'tie';
  /** Backdrop colours: [left top, left bottom, right top, right bottom]. */
  colors?: [string, string, string, string];
}

/** Versus poster: two cat cards, a VS badge, scores and a winner ribbon. */
export async function renderBattlePng(o: BattleRenderOpts): Promise<Buffer> {
  ensureFonts();
  const W = 1100, H = 780;
  const canvas = createCanvas(W, H);
  const ctx = canvas.getContext('2d');
  const cols = o.colors ?? ['#9fd3e0', '#d7efe6', '#f3c3d6', '#e9dcf4'];
  const gradL = ctx.createLinearGradient(0, 0, W / 2, H);
  gradL.addColorStop(0, cols[0]);
  gradL.addColorStop(1, cols[1]);
  ctx.fillStyle = gradL;
  ctx.fillRect(0, 0, W, H);
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(W * 0.58, 0);
  ctx.lineTo(W, 0);
  ctx.lineTo(W, H);
  ctx.lineTo(W * 0.42, H);
  ctx.closePath();
  const gradR = ctx.createLinearGradient(W, 0, W / 2, H);
  gradR.addColorStop(0, cols[2]);
  gradR.addColorStop(1, cols[3]);
  ctx.fillStyle = gradR;
  ctx.fill();
  ctx.restore();
  // soft sunburst rings
  ctx.save();
  ctx.globalAlpha = 0.14;
  ctx.strokeStyle = '#ffffff';
  for (let i = 0; i < 6; i++) {
    ctx.lineWidth = 10;
    ctx.beginPath();
    ctx.arc(W / 2, H * 0.52, 120 + i * 62, 0, PI * 2);
    ctx.stroke();
  }
  ctx.restore();

  // header
  ctx.save();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = 'rgba(22,34,40,0.78)';
  ctx.font = '700 44px CloverLP, sans-serif';
  const tw = ctx.measureText(o.title).width;
  ctx.beginPath();
  ctx.roundRect(W / 2 - tw / 2 - 34, 26, tw + 68, 68, 34);
  ctx.fill();
  ctx.fillStyle = '#f7fbf2';
  ctx.fillText(o.title, W / 2, 61);
  if (o.subtitle) {
    ctx.font = '600 19px CloverLPSemi, sans-serif';
    ctx.fillStyle = 'rgba(30,44,40,0.82)';
    ctx.fillText(o.subtitle, W / 2, 116);
  }
  ctx.restore();

  const sides: { side: BattleSide; x: number; rot: number; win: boolean; label: string }[] = [
    { side: o.left, x: 58, rot: -0.045, win: o.winner === 'left', label: 'P1' },
    { side: o.right, x: W - 58 - 460, rot: 0.045, win: o.winner === 'right', label: 'P2' },
  ];
  for (const s of sides) {
    const img = await loadImage(renderCatPng({ equipped: s.side.equipped, size: 520, happy: s.win, bg: s.label === 'P1' ? 'studio' : 'bath' }));
    ctx.save();
    ctx.translate(s.x + 230, 150 + 230);
    ctx.rotate(s.rot);
    ctx.shadowColor = 'rgba(20,30,30,0.28)';
    ctx.shadowBlur = 24;
    ctx.shadowOffsetY = 12;
    ctx.fillStyle = '#fbf8f0';
    ctx.beginPath();
    ctx.roundRect(-244, -244, 488, 488, 26);
    ctx.fill();
    ctx.shadowColor = 'transparent';
    ctx.beginPath();
    ctx.roundRect(-228, -228, 456, 456, 18);
    ctx.clip();
    ctx.drawImage(img, -228, -228, 456, 456);
    ctx.restore();
    // name plate
    ctx.save();
    ctx.translate(s.x + 230, 632);
    ctx.rotate(s.rot);
    ctx.fillStyle = s.win ? 'rgba(24,74,52,0.9)' : 'rgba(26,36,40,0.72)';
    ctx.beginPath();
    ctx.roundRect(-218, -26, 436, 48, 24);
    ctx.fill();
    ctx.fillStyle = '#f4f9ee';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '700 22px CloverLP, sans-serif';
    const nm = s.side.name.toUpperCase().slice(0, 18);
    ctx.fillText(nm, 0, 0);
    ctx.restore();
    // score pill
    ctx.save();
    ctx.translate(s.win ? s.x + 402 : s.x + 58, 212);
    ctx.fillStyle = s.win ? '#f6d976' : 'rgba(250,247,240,0.9)';
    ctx.beginPath();
    ctx.arc(0, 0, 46, 0, PI * 2);
    ctx.fill();
    ctx.fillStyle = '#22302a';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '700 12px CloverLPSemi, sans-serif';
    ctx.fillText('PTS', 0, -22);
    ctx.font = '700 28px CloverLP, sans-serif';
    ctx.fillText(String(s.side.score), 0, 4);
    ctx.restore();
  }

  // VS badge
  ctx.save();
  ctx.translate(W / 2, H * 0.52);
  ctx.fillStyle = '#fbf7ee';
  ctx.beginPath();
  ctx.arc(0, 0, 62, 0, PI * 2);
  ctx.fill();
  ctx.lineWidth = 7;
  ctx.strokeStyle = '#3aa268';
  ctx.stroke();
  ctx.fillStyle = '#22302a';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '700 40px CloverLP, sans-serif';
  ctx.fillText('VS', 0, 2);
  ctx.restore();

  // winner ribbon
  ctx.save();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const ribbon = o.winner === 'tie' ? 'DRAW! REMATCH?' : o.winner ? `WINNER: ${(o.winner === 'left' ? o.left.name : o.right.name).toUpperCase().slice(0, 20)}` : 'GOOD LUCK TO BOTH';
  ctx.font = '700 20px CloverLP, sans-serif';
  const rw = ctx.measureText(ribbon).width + 56;
  ctx.fillStyle = o.winner && o.winner !== 'tie' ? 'rgba(246,217,118,0.96)' : 'rgba(250,247,240,0.92)';
  ctx.beginPath();
  ctx.roundRect(W / 2 - rw / 2, 698, rw, 46, 23);
  ctx.fill();
  ctx.fillStyle = '#22302a';
  ctx.fillText(ribbon, W / 2, 722);
  ctx.restore();

  digestOverlay(ctx, W, H, { tint: 'rgba(96,140,115,0.08)', seed: 1301 + (o.title.length * 13), label: o.subtitle ?? o.title });
  return canvas.toBuffer('image/png');
}

export interface FamilyMember {
  name: string;
  role?: string;
  equipped?: EquippedLook;
}

/** Family portrait: a row of cat photo cards on warm paper. */
export async function renderFamilyPng(o: { title?: string; members: FamilyMember[] }): Promise<Buffer> {
  ensureFonts();
  const members = o.members.slice(0, 5);
  const n = Math.max(1, members.length);
  const cardW = 352;
  const W = Math.max(960, 74 + n * (cardW + 26) + 46);
  const H = 640;
  const canvas = createCanvas(W, H);
  const ctx = canvas.getContext('2d');
  drawBackdrop(ctx, W, H, '#f4efe2', '#e9e0cc');
  const totalW = n * cardW + (n - 1) * 26;
  const startX = (W - totalW) / 2;
  ctx.save();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#22302a';
  ctx.font = '700 34px CloverLP, sans-serif';
  ctx.fillText((o.title ?? 'FAMILY PORTRAIT').toUpperCase(), W / 2, 62);
  const lineW = Math.min(520, ctx.measureText((o.title ?? 'FAMILY PORTRAIT').toUpperCase()).width + 80);
  ctx.fillStyle = '#3aa268';
  ctx.fillRect(W / 2 - lineW / 2, 92, lineW, 4);
  ctx.font = '600 17px CloverLPSemi, sans-serif';
  ctx.fillStyle = 'rgba(34,48,42,0.72)';
  ctx.fillText('Clover World · a household snapshot', W / 2, 116);
  ctx.restore();
  for (let i = 0; i < members.length; i++) {
    const m = members[i]!;
    const x = startX + i * (cardW + 26);
    const rot = (i % 2 === 0 ? -1 : 1) * (0.02 + (i === 0 ? 0 : 0.012));
    const img = await loadImage(renderCatPng({ equipped: m.equipped, size: 480, bg: i % 3 === 0 ? 'studio' : i % 3 === 1 ? 'bath' : 'street', happy: i === 0 || i % 2 === 1 }));
    ctx.save();
    ctx.translate(x + cardW / 2, 148 + cardW / 2);
    ctx.rotate(rot);
    ctx.shadowColor = 'rgba(40,36,28,0.25)';
    ctx.shadowBlur = 20;
    ctx.shadowOffsetY = 10;
    ctx.fillStyle = '#fcf9f1';
    ctx.beginPath();
    ctx.roundRect(-cardW / 2 - 10, -cardW / 2 - 10, cardW + 20, cardW + 20, 20);
    ctx.fill();
    ctx.shadowColor = 'transparent';
    ctx.beginPath();
    ctx.roundRect(-cardW / 2, -cardW / 2, cardW, cardW, 14);
    ctx.clip();
    ctx.drawImage(img, -cardW / 2, -cardW / 2, cardW, cardW);
    ctx.restore();
    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#22302a';
    ctx.font = '700 21px CloverLP, sans-serif';
    ctx.fillText(m.name.toUpperCase().slice(0, 16), x + cardW / 2, 148 + cardW + 44);
    if (m.role) {
      ctx.font = '600 15px CloverLPSemi, sans-serif';
      ctx.fillStyle = 'rgba(34,48,42,0.7)';
      ctx.fillText(m.role, x + cardW / 2, 148 + cardW + 74);
    }
    ctx.restore();
  }
  digestOverlay(ctx, W, H, { tint: 'rgba(180,150,90,0.10)', seed: 1717 + members.length * 41, label: 'family portrait' });
  return canvas.toBuffer('image/png');
}

/** Flat colour preview (for docs / tests). */
export function renderCatTest(): Buffer {
  return renderCatPng({
    equipped: { fur: 'white', hat: 'hat_beanie', headphones: 'hp_silver', outfit: 'fit_black', accessory: 'acc_tote', back: 'back_star' },
    name: 'Clover',
    title: 'test render',
  });
}
