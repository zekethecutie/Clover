/* Clover World — playable Y2K / Frutiger Aero city in Three.js
 * No bundler: imports the copied three.module.js from /static/vendor/three.
 * Modules: city builder, low-poly cat builder, room builder, game loop, side panel UI.
 */
import * as THREE from '/static/vendor/three/three.module.js';
import { buildCityLayout } from '/static/city.js?v=17';

const $ = (sel) => document.querySelector(sel);
const canvas = $('#worldCanvas');
const stage = document.querySelector('.world-stage');
const sideContent = $('#sideContent');
const hintEl = $('#worldHint');
const toastEl = $('#worldToast');
const loadingEl = $('#worldLoading');
const userChip = $('#userChip');
const shell = $('#worldShell');

const state = {
  catalog: null,
  me: null,          // /api/me payload when logged in
  mode: 'explore',   // explore | dress | room | shop
  slot: 'outfit',
  shopTab: 'wearables',
  localPicked: 0,
  catInRoom: false,
  dragYaw: 0,
  dragPitch: 0,
  dist: 8.0,
  keys: new Set(),
  dpad: { up: false, down: false, left: false, right: false },
  toastTimer: null,
  wantPhoto: false,
};

// ---------------------------------------------------------------- helpers

function esc(s) {
  return String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}
function fmt(n) {
  return Math.round(Number(n) || 0).toLocaleString('en-US');
}
function toast(msg, ms = 2800) {
  if (!toastEl) return;
  toastEl.textContent = msg;
  toastEl.classList.add('is-on');
  clearTimeout(state.toastTimer);
  state.toastTimer = setTimeout(() => toastEl.classList.remove('is-on'), ms);
}
function itemByKey(key) {
  return state.catalog?.wearables.find((i) => i.key === key) || state.catalog?.furniture.find((i) => i.key === key) || null;
}
function defaultLook() {
  return { fur: 'white', equipped: {} };
}
function currentLook() {
  if (state.me?.user) {
    return { fur: state.me.user.fur || 'white', equipped: { ...(state.me.user.equipped || {}) } };
  }
  // preview mode (not logged in): allow local fur + facial preview
  return state.localLook || (state.localLook = defaultLook());
}
function equippedMap() {
  const out = {};
  const eq = currentLook().equipped || {};
  for (const slot of ['hair', 'hat', 'headphones', 'outfit', 'shoe', 'face', 'accessory', 'back']) {
    if (eq[slot]) {
      const it = state.catalog?.wearables.find((i) => i.key === eq[slot]);
      if (it) out[slot] = it;
    }
  }
  return out;
}
async function api(path, body) {
  const res = await fetch(path, {
    method: body ? 'POST' : 'GET',
    headers: body ? { 'Content-Type': 'application/json' } : undefined,
    body: body ? JSON.stringify(body) : undefined,
    credentials: 'same-origin',
  });
  let data = null;
  try { data = await res.json(); } catch { /* ignore */ }
  return { ok: res.ok, status: res.status, data: data || {} };
}

// ---------------------------------------------------------------- Three setup

let renderer;
try {
  renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
} catch (err) {
  loadingEl.innerHTML = '<span class="loader-cat">😿</span><span>WebGL is not available in this browser.</span>';
  throw err;
}
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.NeutralToneMapping;
renderer.toneMappingExposure = 1.0;

const scene = new THREE.Scene();
scene.fog = new THREE.Fog(0xdfeef0, 62, 200);
scene.background = new THREE.Color(0xcfe9f0);

const camera = new THREE.PerspectiveCamera(48, 1, 0.1, 340);

const hemi = new THREE.HemisphereLight(0xfff8e6, 0x9cc7aa, 0.8);
scene.add(hemi);
const sun = new THREE.DirectionalLight(0xfff0cf, 1.9);
sun.position.set(26, 44, 24);
sun.castShadow = true;
sun.shadow.mapSize.set(1536, 1536);
sun.shadow.camera.left = -36;
sun.shadow.camera.right = 36;
sun.shadow.camera.top = 36;
sun.shadow.camera.bottom = -36;
sun.shadow.camera.near = 1;
sun.shadow.camera.far = 130;
sun.shadow.bias = -0.0006;
sun.shadow.normalBias = 0.02;
scene.add(sun);
const fillLight = new THREE.DirectionalLight(0xbfe6ff, 0.34);
fillLight.position.set(-14, 10, -10);
scene.add(fillLight);

// sky dome (soft Y2K gradient), sun glow, drifting clouds and an aero environment map
const clouds = [];
{
  const c = document.createElement('canvas');
  c.width = 16; c.height = 512;
  const g = c.getContext('2d');
  const grad = g.createLinearGradient(0, 0, 0, 512);
  grad.addColorStop(0, '#6db6dc');
  grad.addColorStop(0.3, '#9fd3e8');
  grad.addColorStop(0.52, '#cfeaf0');
  grad.addColorStop(0.66, '#eef4e4');
  grad.addColorStop(0.78, '#fbeccf');
  grad.addColorStop(1, '#e9ecd8');
  g.fillStyle = grad; g.fillRect(0, 0, 16, 512);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const sky = new THREE.Mesh(new THREE.SphereGeometry(170, 32, 20), new THREE.MeshBasicMaterial({ map: tex, side: THREE.BackSide, fog: false, depthWrite: false, toneMapped: false }));
  scene.add(sky);

  // soft sun glow high in the south-east
  const sc = document.createElement('canvas'); sc.width = 256; sc.height = 256;
  const sg = sc.getContext('2d');
  const sunGrad = sg.createRadialGradient(128, 128, 8, 128, 128, 128);
  sunGrad.addColorStop(0, 'rgba(255,251,235,1)');
  sunGrad.addColorStop(0.22, 'rgba(255,246,214,0.75)');
  sunGrad.addColorStop(0.55, 'rgba(255,240,200,0.22)');
  sunGrad.addColorStop(1, 'rgba(255,240,200,0)');
  sg.fillStyle = sunGrad; sg.fillRect(0, 0, 256, 256);
  const sunTex = new THREE.CanvasTexture(sc);
  sunTex.colorSpace = THREE.SRGBColorSpace;
  const sunSprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: sunTex, transparent: true, depthWrite: false, fog: false, opacity: 0.95, toneMapped: false }));
  sunSprite.position.set(74, 82, 60);
  sunSprite.scale.set(64, 64, 1);
  scene.add(sunSprite);

  // puffy cartoon clouds that drift across the sky
  const cc = document.createElement('canvas'); cc.width = 256; cc.height = 128;
  const cg = cc.getContext('2d');
  const puffs = [[70, 82, 40], [112, 62, 48], [160, 70, 42], [198, 86, 32], [40, 94, 26], [128, 92, 30]];
  for (const [x, y, r] of puffs) {
    const pg = cg.createRadialGradient(x, y - r * 0.1, r * 0.15, x, y, r);
    pg.addColorStop(0, 'rgba(255,255,252,0.98)');
    pg.addColorStop(0.62, 'rgba(250,252,248,0.9)');
    pg.addColorStop(1, 'rgba(238,246,244,0)');
    cg.fillStyle = pg; cg.beginPath(); cg.arc(x, y, r, 0, Math.PI * 2); cg.fill();
  }
  const cloudTex = new THREE.CanvasTexture(cc);
  cloudTex.colorSpace = THREE.SRGBColorSpace;
  for (let i = 0; i < 12; i++) {
    const m = new THREE.Sprite(new THREE.SpriteMaterial({ map: cloudTex, transparent: true, opacity: 0.85, depthWrite: false, fog: false, toneMapped: false }));
    const a = (i / 12) * Math.PI * 2 + 0.4;
    const r = 58 + (i % 3) * 16;
    m.position.set(Math.cos(a) * r, 24 + (i % 4) * 6, Math.sin(a) * r);
    const s = 20 + (i % 3) * 8;
    m.scale.set(s, s * 0.5, 1);
    m.userData = { speed: 0.5 + (i % 3) * 0.25, baseX: m.position.x };
    scene.add(m);
    clouds.push(m);
  }

  // environment map so glass, water, chrome and aero gear pick up glossy sky reflections
  const ec = document.createElement('canvas'); ec.width = 512; ec.height = 256;
  const eg = ec.getContext('2d');
  const envGrad = eg.createLinearGradient(0, 0, 0, 256);
  envGrad.addColorStop(0, '#6db6dc');
  envGrad.addColorStop(0.44, '#d6eef3');
  envGrad.addColorStop(0.5, '#fff6de');
  envGrad.addColorStop(0.56, '#d6e8cd');
  envGrad.addColorStop(1, '#9cc894');
  eg.fillStyle = envGrad; eg.fillRect(0, 0, 512, 256);
  const eg2 = eg.createRadialGradient(340, 64, 6, 340, 64, 92);
  eg2.addColorStop(0, 'rgba(255,252,236,1)');
  eg2.addColorStop(1, 'rgba(255,250,232,0)');
  eg.fillStyle = eg2; eg.fillRect(240, 0, 200, 180);
  const envTex = new THREE.CanvasTexture(ec);
  envTex.mapping = THREE.EquirectangularReflectionMapping;
  envTex.colorSpace = THREE.SRGBColorSpace;
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromEquirectangular(envTex).texture;
  scene.environmentIntensity = 0.42;
  envTex.dispose(); pmrem.dispose();
}

// ---------------------------------------------------------------- materials / geometry helpers

const matCache = new Map();
function mat(color, opts = {}) {
  const key = color + JSON.stringify(opts);
  if (matCache.has(key)) return matCache.get(key);
  const m = new THREE.MeshStandardMaterial({ color, roughness: opts.rough ?? 0.78, metalness: opts.metal ?? 0.04, flatShading: !opts.smooth, emissive: opts.emissive ?? 0x000000, emissiveIntensity: opts.ei ?? 0, transparent: opts.opacity !== undefined, opacity: opts.opacity ?? 1, side: opts.side ?? THREE.FrontSide });
  matCache.set(key, m);
  return m;
}
const G = {
  box: new THREE.BoxGeometry(1, 1, 1),
  ico: new THREE.IcosahedronGeometry(1, 1),
  icoLow: new THREE.IcosahedronGeometry(1, 0),
  cyl: new THREE.CylinderGeometry(1, 1, 1, 8),
  cyl6: new THREE.CylinderGeometry(1, 1, 1, 6),
  cone: new THREE.ConeGeometry(1, 1, 4),
  cone8: new THREE.ConeGeometry(1, 1, 8),
  octa: new THREE.OctahedronGeometry(1, 0),
  torus: new THREE.TorusGeometry(1, 0.3, 6, 14),
  plane: new THREE.PlaneGeometry(1, 1),
  sph: new THREE.SphereGeometry(1, 22, 16),
  sphLow: new THREE.SphereGeometry(1, 14, 10),
  cyl16: new THREE.CylinderGeometry(1, 1, 1, 16),
};
function part(geo, color, x, y, z, sx = 1, sy = 1, sz = 1, opts = {}) {
  const m = new THREE.Mesh(geo, typeof color === 'string' ? mat(color, opts) : color);
  m.position.set(x, y, z);
  m.scale.set(sx, sy, sz);
  if (opts.rx) m.rotation.x = opts.rx;
  if (opts.ry) m.rotation.y = opts.ry;
  if (opts.rz) m.rotation.z = opts.rz;
  if (opts.shadow !== false) { m.castShadow = true; m.receiveShadow = true; }
  return m;
}

// ---------------------------------------------------------------- canvas textures for buildings & faces

function rng(seed) {
  let s = (Math.abs(Math.floor(seed)) % 2147483646) + 1;
  return () => (s = (s * 16807) % 2147483647) / 2147483647;
}

const facadeCache = new Map();
function makeFacadeTexture(o) {
  const key = [o.name || '', o.bg || '', o.accent || '', o.fg || '', o.style || '', o.seed || 1, o.floors || 2, o.cols || 3, o.sign !== false].join('|');
  let t = facadeCache.get(key);
  if (!t) { t = makeFacadeTextureRaw(o); facadeCache.set(key, t); }
  return t;
}
function makeFacadeTextureRaw(o) {
  const { name = '', bg = '#f3ead8', accent = '#3aa268', fg = '#22302a', style = 'shop', seed = 1, floors = 2, cols = 3, sign = true } = o;
  const W = 512, H = 512;
  const c = document.createElement('canvas'); c.width = W; c.height = H;
  const g = c.getContext('2d');
  const rnd = rng(seed);
  const wg = g.createLinearGradient(0, 0, 0, H);
  wg.addColorStop(0, shade(bg, 0.05)); wg.addColorStop(0.7, bg); wg.addColorStop(1, shade(bg, -0.09));
  g.fillStyle = wg; g.fillRect(0, 0, W, H);
  g.globalAlpha = 0.07;
  for (let i = 0; i < 150; i++) { g.fillStyle = i % 2 ? '#ffffff' : '#2c2c2c'; g.fillRect(rnd() * W, rnd() * H, 3, 3); }
  g.globalAlpha = 1;

  if (style === 'glass') {
    const rows = Math.max(2, floors + 1);
    const pw = W / cols, ph = H / rows;
    for (let r = 0; r < rows; r++) for (let i = 0; i < cols; i++) {
      const x = i * pw, y = r * ph;
      const gg = g.createLinearGradient(x, y, x + pw, y + ph);
      const t = rnd();
      gg.addColorStop(0, t > 0.45 ? '#cdeef8' : '#a3d8ea');
      gg.addColorStop(0.55, t > 0.7 ? '#eefafc' : '#8ec8dc');
      gg.addColorStop(1, '#6cb0c8');
      g.fillStyle = gg; g.fillRect(x + 3, y + 3, pw - 6, ph - 6);
      g.fillStyle = 'rgba(255,255,255,0.5)';
      g.beginPath(); g.moveTo(x + 6, y + ph * 0.55); g.lineTo(x + pw * 0.55, y + 6); g.lineTo(x + pw * 0.76, y + 6); g.lineTo(x + 6, y + ph * 0.8); g.closePath(); g.fill();
    }
    g.strokeStyle = '#e2ebed'; g.lineWidth = 5;
    for (let i = 0; i <= cols; i++) { g.beginPath(); g.moveTo(i * pw, 0); g.lineTo(i * pw, H); g.stroke(); }
    for (let r = 0; r <= rows; r++) { g.beginPath(); g.moveTo(0, r * ph); g.lineTo(W, r * ph); g.stroke(); }
    if (sign && name) {
      g.fillStyle = accent; g.beginPath(); g.roundRect(110, 14, W - 220, 44, 16); g.fill();
      g.fillStyle = 'rgba(255,255,255,0.35)'; g.beginPath(); g.roundRect(120, 18, W - 240, 14, 7); g.fill();
      g.fillStyle = fg; g.font = '700 24px Silkscreen, "Courier New", monospace'; g.textAlign = 'center'; g.textBaseline = 'middle';
      const label = name.length > 14 ? name.slice(0, 14) : name;
      g.fillText(label, W / 2, 45);
    }
  } else {
    const groundH = (style === 'tower' || style === 'civic') ? 120 : 158;
    const rows = Math.max(1, floors);
    const usable = H - groundH;
    const rowH = usable / rows;
    const cw = W / cols;
    for (let r = 0; r < rows; r++) {
      for (let i = 0; i < cols; i++) {
        const ww = cw * 0.56, wh = Math.min(rowH * 0.6, 70);
        const x = i * cw + (cw - ww) / 2;
        const y = r * rowH + (rowH - wh) / 2 + 6;
        g.fillStyle = accent; g.fillRect(x - 5, y - 5, ww + 10, wh + 10);
        const lit = rnd() > 0.74;
        const gg = g.createLinearGradient(x, y, x + ww, y + wh);
        if (lit) { gg.addColorStop(0, '#fff4cf'); gg.addColorStop(1, '#f3c67c'); }
        else { gg.addColorStop(0, '#dcf2f9'); gg.addColorStop(0.55, '#a8d9e9'); gg.addColorStop(1, '#85bfd4'); }
        g.fillStyle = gg; g.fillRect(x, y, ww, wh);
        g.fillStyle = 'rgba(255,255,255,0.55)';
        g.beginPath(); g.moveTo(x + 4, y + wh * 0.5); g.lineTo(x + ww * 0.5, y + 4); g.lineTo(x + ww * 0.7, y + 4); g.lineTo(x + 4, y + wh * 0.74); g.closePath(); g.fill();
        g.fillStyle = accent; g.fillRect(x + ww / 2 - 3, y, 6, wh); g.fillRect(x, y + wh / 2 - 3, ww, 6);
        g.fillStyle = shade(bg, -0.2); g.fillRect(x - 9, y + wh + 6, ww + 18, 6);
        if (r === 0 && rnd() > 0.45) {
          g.fillStyle = '#6f9a5c'; g.fillRect(x + 4, y + wh + 12, ww - 8, 8);
          for (let k = 0; k < 5; k++) { g.fillStyle = ['#f2a9c4', '#f3dfa6', '#ffffff', '#e77ea5'][k % 4]; g.beginPath(); g.arc(x + 12 + k * (ww - 24) / 4, y + wh + 10, 5, 0, 6.3); g.fill(); }
        }
      }
      g.fillStyle = 'rgba(0,0,0,0.06)'; g.fillRect(0, Math.round((r + 1) * rowH) - 2, W, 3);
    }
    const gy = H - groundH;
    g.fillStyle = shade(bg, -0.04); g.fillRect(0, gy, W, groundH);
    if (style === 'tower' || style === 'civic') {
      g.fillStyle = accent; g.fillRect(48, gy + 18, W - 96, groundH - 26);
      const lg = g.createLinearGradient(0, gy + 18, 0, gy + groundH);
      lg.addColorStop(0, '#e6f6fa'); lg.addColorStop(1, '#9ad0e0');
      g.fillStyle = lg; g.fillRect(56, gy + 26, W - 112, groundH - 34);
      g.fillStyle = accent;
      for (let i = 1; i < 4; i++) g.fillRect(56 + i * (W - 112) / 4 - 4, gy + 26, 8, groundH - 34);
      g.fillStyle = 'rgba(255,255,255,0.45)';
      g.beginPath(); g.moveTo(70, gy + groundH - 10); g.lineTo(230, gy + 30); g.lineTo(280, gy + 30); g.lineTo(120, gy + groundH - 10); g.closePath(); g.fill();
      g.fillStyle = '#f6e3a4'; g.beginPath(); g.arc(W / 2 - 34, gy + groundH * 0.62, 6, 0, 6.3); g.fill();
      g.beginPath(); g.arc(W / 2 + 34, gy + groundH * 0.62, 6, 0, 6.3); g.fill();
    } else {
      const sx = 44, sy = gy + 62, sw = 256, sh = groundH - 78;
      g.fillStyle = accent; g.fillRect(sx - 6, sy - 6, sw + 12, sh + 12);
      const sg = g.createLinearGradient(sx, sy, sx + sw, sy + sh);
      sg.addColorStop(0, '#e6f6fa'); sg.addColorStop(1, '#9ad0e0');
      g.fillStyle = sg; g.fillRect(sx, sy, sw, sh);
      for (let k = 0; k < 4; k++) { g.fillStyle = 'rgba(60,90,100,0.3)'; g.fillRect(sx + 14, sy + sh - 22 - k * 28, sw - 28, 5); }
      for (let k = 0; k < 6; k++) { g.fillStyle = [accent, '#f3dfa6', '#f2a9c4', '#ffffff'][k % 4]; g.fillRect(sx + 22 + k * 36, sy + sh - 42 - (k % 3) * 28, 20, 18); }
      g.fillStyle = 'rgba(255,255,255,0.4)';
      g.beginPath(); g.moveTo(sx + 8, sy + sh * 0.7); g.lineTo(sx + sw * 0.55, sy + 8); g.lineTo(sx + sw * 0.72, sy + 8); g.lineTo(sx + 8, sy + sh * 0.9); g.closePath(); g.fill();
      const dx = 330, dw = 120, dy = gy + 44, dh = groundH - 44;
      g.fillStyle = accent; g.fillRect(dx - 7, dy - 7, dw + 14, dh + 7);
      g.fillStyle = '#7d96a0'; g.fillRect(dx, dy, dw, dh);
      g.fillStyle = 'rgba(255,255,255,0.42)'; g.fillRect(dx + 8, dy + 8, 34, dh - 24);
      g.fillStyle = '#f6e3a4'; g.beginPath(); g.arc(dx + dw - 18, dy + dh * 0.55, 6, 0, 6.3); g.fill();
      for (let i = 0; i < 12; i++) { g.fillStyle = i % 2 ? '#fbf7ee' : accent; g.fillRect(Math.round(i * W / 12), gy + 22, Math.ceil(W / 12), 26); }
      g.fillStyle = 'rgba(0,0,0,0.12)'; g.fillRect(0, gy + 48, W, 5);
      if (sign && name) {
        g.fillStyle = accent; g.beginPath(); g.roundRect(26, gy - 34, W - 52, 52, 20); g.fill();
        g.fillStyle = 'rgba(255,255,255,0.35)'; g.beginPath(); g.roundRect(36, gy - 29, W - 72, 17, 9); g.fill();
        g.fillStyle = fg; g.textAlign = 'center'; g.textBaseline = 'middle';
        const label = name.length > 13 ? name.slice(0, 13) : name;
        let fs = 38;
        g.font = '700 ' + fs + 'px Silkscreen, "Courier New", monospace';
        while (g.measureText(label).width > W - 92 && fs > 20) { fs -= 2; g.font = '700 ' + fs + 'px Silkscreen, "Courier New", monospace'; }
        g.fillText(label, W / 2, gy - 8);
      }
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

function makeRoofSignTexture(text, bg, fg) {
  const c = document.createElement('canvas'); c.width = 512; c.height = 128;
  const g = c.getContext('2d');
  g.fillStyle = bg; g.beginPath(); g.roundRect(6, 10, 500, 108, 26); g.fill();
  g.fillStyle = 'rgba(255,255,255,0.35)'; g.beginPath(); g.roundRect(16, 16, 480, 28, 14); g.fill();
  g.fillStyle = fg; g.textAlign = 'center'; g.textBaseline = 'middle';
  const label = text.length > 14 ? text.slice(0, 14) : text;
  let fs = 52;
  g.font = '700 ' + fs + 'px Silkscreen, "Courier New", monospace';
  while (g.measureText(label).width > 450 && fs > 24) { fs -= 2; g.font = '700 ' + fs + 'px Silkscreen, "Courier New", monospace'; }
  g.fillText(label, 256, 76);
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

const awningCache = new Map();
function awningMat(accent) {
  if (awningCache.has(accent)) return awningCache.get(accent);
  const c = document.createElement('canvas'); c.width = 128; c.height = 32;
  const g = c.getContext('2d');
  for (let i = 0; i < 8; i++) { g.fillStyle = i % 2 ? '#fbf7ee' : accent; g.fillRect(i * 16, 0, 16, 32); }
  g.fillStyle = 'rgba(0,0,0,0.12)'; g.fillRect(0, 25, 128, 7);
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
  const m = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.85, flatShading: true });
  awningCache.set(accent, m);
  return m;
}

function onRoad(x, z) {
  const near = (v, c, half) => Math.abs(v - c) < half;
  if (Math.abs(x) < 80 && near(z, 0, 5.1)) return true;
  if (Math.abs(z) < 80 && near(x, 0, 5.1)) return true;
  if (Math.abs(x) < 80 && (near(z, 34, 4.5) || near(z, -34, 4.5))) return true;
  if (Math.abs(z) < 80 && (near(x, 34, 4.5) || near(x, -34, 4.5))) return true;
  // paved City Hall forecourt north of the plaza
  if (Math.abs(x) < 7.0 && z > -18 && z < -8.2) return true;
  return false;
}

// ---------------------------------------------------------------- city

const world = new THREE.Group();
scene.add(world);
const cityGroup = new THREE.Group();
world.add(cityGroup);
const colliders = []; // {x,z,hw,hd}
const pickups = [];
const bubbles = [];
let fountainGroup = null;
let waterMesh = null;
const sparkTex = makeSparkTexture();
const sparklePool = [];
for (let i = 0; i < 28; i++) {
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: sparkTex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0 }));
  s.visible = false;
  s.userData = { life: 0, max: 1, vx: 0, vy: 0, vz: 0 };
  scene.add(s);
  sparklePool.push(s);
}
function burstSparkles(x, y, z, n = 10) {
  let spawned = 0;
  for (const s of sparklePool) {
    if (s.visible) continue;
    s.visible = true;
    s.position.set(x + (Math.random() - 0.5) * 0.5, y + (Math.random() - 0.5) * 0.4, z + (Math.random() - 0.5) * 0.5);
    const a = Math.random() * Math.PI * 2, sp = 1.2 + Math.random() * 1.6;
    s.userData.vx = Math.cos(a) * sp * 0.5; s.userData.vy = 1.4 + Math.random() * 1.6; s.userData.vz = Math.sin(a) * sp * 0.5;
    s.userData.life = 0.9 + Math.random() * 0.5; s.userData.max = s.userData.life;
    const sc = 0.22 + Math.random() * 0.2; s.scale.set(sc, sc, 1);
    s.material.opacity = 1;
    if (++spawned >= n) break;
  }
}

function addCollider(x, z, hw, hd, ry = 0, hy = 3) {
  colliders.push({ x, z, hw, hd, ry, hy });
}

const spinners = [];      // slow-moving city details (clock hands, stars)
const neonMats = [];      // { mat, speed, phase }
const cars = [];          // { obj, h, dir, s, yaw, speed } driving the ring-road loop
const npcs = [];          // town cats that stroll and chat
const trafficLights = [];
const flags = [];
const ducks = [];

function buildGround() {
  const grass = part(G.cyl, '#a6d29c', 0, -0.12, 0, 104, 0.12, 104, { shadow: false, rough: 0.95 });
  grass.receiveShadow = true;
  cityGroup.add(grass);
  // lighter grass patches
  const patchCols = ['#add7a3', '#9ccb92', '#b6dda9', '#a2cf97'];
  const rnd = rng(77);
  for (let i = 0; i < 34; i++) {
    const a = rnd() * Math.PI * 2, r = 14 + rnd() * 74;
    const x = Math.cos(a) * r, z = Math.sin(a) * r;
    if (onRoad(x, z)) continue;
    const pr = 2.4 + rnd() * 4.2;
    const p = part(new THREE.CylinderGeometry(1, 1, 1, 14), patchCols[i % 4], x, 0.004, z, pr, 0.02, pr * (0.7 + rnd() * 0.5), { shadow: false, rough: 0.95 });
    p.receiveShadow = true; cityGroup.add(p);
  }
  // roads: two main avenues crossing at the plaza, plus an outer ring road
  const roadMat = mat('#7d8b92', { rough: 0.92 });
  const addRoad = (x, z, w, d) => {
    const r = part(G.box, roadMat, x, 0.01, z, w, 0.04, d, { shadow: false });
    r.receiveShadow = true; cityGroup.add(r);
  };
  // E-W avenue crosses the plaza. The N-S avenue runs south from the plaza and
  // ends at the City Hall forecourt; a short service road sits behind City Hall.
  addRoad(0, 0, 160, 6.4);
  addRoad(0, 40, 6.4, 80);
  addRoad(0, -53.5, 6.4, 53);
  for (const s of [-1, 1]) { addRoad(0, s * 34, 160, 5.6); addRoad(s * 34, 0, 5.6, 160); }
  // lane dashes
  const dashMat = mat('#f4ecd4', { rough: 0.8 });
  for (let i = -17; i <= 17; i++) {
    const v = i * 4.4;
    if (Math.abs(v) < 8 || Math.abs(Math.abs(v) - 34) < 4.2) continue;
    cityGroup.add(part(G.box, dashMat, v, 0.035, 0, 2.0, 0.02, 0.22, { shadow: false }));
    if (v > 8 || v < -28) cityGroup.add(part(G.box, dashMat, 0, 0.035, v, 0.22, 0.02, 2.0, { shadow: false }));
    if (i % 2 === 0) {
      cityGroup.add(part(G.box, dashMat, v, 0.035, 34, 1.7, 0.02, 0.2, { shadow: false }));
      cityGroup.add(part(G.box, dashMat, v, 0.035, -34, 1.7, 0.02, 0.2, { shadow: false }));
      cityGroup.add(part(G.box, dashMat, 34, 0.035, v, 0.2, 0.02, 1.7, { shadow: false }));
      cityGroup.add(part(G.box, dashMat, -34, 0.035, v, 0.2, 0.02, 1.7, { shadow: false }));
    }
  }
  // sidewalks
  const walkMat = mat('#e4dcc8', { rough: 0.9 });
  for (const s of [-1, 1]) {
    cityGroup.add(part(G.box, walkMat, 0, 0.05, s * 4.25, 160, 0.1, 2.1, { shadow: false }));
    cityGroup.add(part(G.box, walkMat, s * 4.25, 0.05, 0, 2.1, 0.1, 160, { shadow: false }));
    cityGroup.add(part(G.box, walkMat, 0, 0.05, s * 37.9, 160, 0.1, 2.1, { shadow: false }));
    cityGroup.add(part(G.box, walkMat, s * 37.9, 0.05, 0, 2.1, 0.1, 160, { shadow: false }));
    cityGroup.add(part(G.box, walkMat, 0, 0.05, s * 30.1, 160, 0.1, 2.1, { shadow: false }));
    cityGroup.add(part(G.box, walkMat, s * 30.1, 0.05, 0, 2.1, 0.1, 160, { shadow: false }));
  }
  // central plaza
  const plaza = part(G.cyl, '#e9dfc7', 0, 0.065, 0, 8.8, 0.09, 8.8, { shadow: false, rough: 0.85 });
  plaza.receiveShadow = true;
  cityGroup.add(plaza);
  // paved forecourt in front of City Hall (north of the plaza)
  const forecourt = part(G.box, '#e9dfc7', 0, 0.06, -13.0, 12.6, 0.09, 8.6, { shadow: false, rough: 0.85 });
  forecourt.receiveShadow = true;
  cityGroup.add(forecourt);
  const plazaRing = new THREE.Mesh(new THREE.RingGeometry(8.6, 9.15, 52), new THREE.MeshStandardMaterial({ color: '#d8c9a6', roughness: 0.9 }));
  plazaRing.rotation.x = -Math.PI / 2; plazaRing.position.y = 0.115; cityGroup.add(plazaRing);
  const innerRing = new THREE.Mesh(new THREE.RingGeometry(3.1, 3.5, 40), new THREE.MeshStandardMaterial({ color: '#d2c19a', roughness: 0.9 }));
  innerRing.rotation.x = -Math.PI / 2; innerRing.position.y = 0.112; cityGroup.add(innerRing);
  const tileMat = new THREE.MeshStandardMaterial({ color: '#ded4ba', roughness: 0.85 });
  for (let i = 0; i < 20; i++) {
    const a = (i / 20) * Math.PI * 2;
    const t = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.02, 1.15), tileMat);
    t.position.set(Math.cos(a) * 6.2, 0.115, Math.sin(a) * 6.2); t.rotation.y = a; t.receiveShadow = true; cityGroup.add(t);
  }
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const t = new THREE.Mesh(new THREE.BoxGeometry(i % 2 ? 0.34 : 0.5, 0.02, 1.4), mat(i % 2 ? '#c9b98f' : '#d6c7a1', { rough: 0.9 }));
    t.position.set(Math.cos(a) * 4.3, 0.118, Math.sin(a) * 4.3); t.rotation.y = -a; t.receiveShadow = true; cityGroup.add(t);
  }
  // crosswalks next to the plaza
  const stripe = mat('#fbf7ec', { rough: 0.8 });
  // crosswalks span the full width of the E-W road and the south avenue
  for (const s of [-1, 1]) {
    for (let i = -3; i <= 3; i++) cityGroup.add(part(G.box, stripe, s * 10.2, 0.04, i * 0.95, 2.2, 0.02, 0.45, { shadow: false }));
  }
  for (let i = -3; i <= 3; i++) cityGroup.add(part(G.box, stripe, i * 0.95, 0.04, 10.2, 0.45, 0.02, 2.2, { shadow: false }));
  // pond park in the north-east outer corner (kept clear of the shops)
  const pondX = 44, pondZ = 44;
  const water = part(G.box, '#7fd0e2', pondX, 0.045, pondZ, 10.6, 0.05, 6.0, { shadow: false, rough: 0.06, metal: 0.25, opacity: 0.94 });
  waterMesh = water;
  cityGroup.add(water);
  const stone = mat('#e4dcc8', { rough: 0.9 });
  cityGroup.add(part(G.box, stone, pondX, 0.09, pondZ - 3.35, 11.6, 0.18, 0.7, { shadow: false }));
  cityGroup.add(part(G.box, stone, pondX, 0.09, pondZ + 3.35, 11.6, 0.18, 0.7, { shadow: false }));
  cityGroup.add(part(G.box, stone, pondX - 5.65, 0.09, pondZ, 0.7, 0.18, 7.4, { shadow: false }));
  cityGroup.add(part(G.box, stone, pondX + 5.65, 0.09, pondZ, 0.7, 0.18, 7.4, { shadow: false }));
  const padMat = mat('#6fb87a', { rough: 0.7 });
  for (const [dx, dz, r] of [[-3.2, -1.4, 0.5], [1.8, 1.5, 0.62], [3.6, -1.2, 0.42], [-1.0, 1.9, 0.38], [0.2, -0.6, 0.3]]) {
    const pad = part(G.cyl, padMat, pondX + dx, 0.085, pondZ + dz, r, 0.02, r, { shadow: false });
    cityGroup.add(pad);
    cityGroup.add(part(G.octa, '#f7b6cf', pondX + dx + r * 0.3, 0.13, pondZ + dz + r * 0.2, 0.09, 0.08, 0.09, { shadow: false }));
  }
  for (const [dx, dz, r] of [[-5.4, 2.2, 0.5], [5.2, 2.4, 0.42], [4.9, -2.5, 0.36]]) cityGroup.add(part(G.icoLow, '#b9c0bd', pondX + dx, 0.16, pondZ + dz, r, r * 0.6, r * 0.8));
  // little ducks bobbing on the pond
  for (const [dx, dz] of [[-2.2, 1.2], [2.6, -1.0], [0.6, 1.6]]) {
    const d = new THREE.Group();
    d.add(part(G.icoLow, '#fff7e6', 0, 0.1, 0, 0.24, 0.17, 0.18));
    d.add(part(G.icoLow, '#fff7e6', 0.16, 0.26, 0, 0.12, 0.12, 0.12));
    d.add(part(G.cone, '#f2a24a', 0.29, 0.24, 0, 0.05, 0.12, 0.05, { rz: -Math.PI / 2 }));
    d.position.set(pondX + dx, 0.05, pondZ + dz);
    d.userData = { baseY: 0.05, phase: dx * 1.7 + dz };
    cityGroup.add(d);
    ducks.push(d);
  }
  addCollider(pondX, pondZ, 5.9, 3.7);
}

function addBuilding(opts) {
  const { x, z, w, d, h, name = '', bg = '#f3ead8', fg = '#22302a', accent = '#3aa268', roof = '#c9b79c', ry = 0, style = 'shop', collide = true, sign = true, neon = 0, seed = null } = opts;
  const g = new THREE.Group();
  const seedBase = seed != null ? seed : Math.abs(Math.round(x * 7 + z * 13)) + 11;
  const floors = style === 'tower' ? Math.max(3, Math.round(h / 2.7)) : Math.max(1, Math.round((h - 2.4) / 2.2));
  const cols = Math.max(2, Math.min(6, Math.round(w / 1.9)));
  const frontTex = makeFacadeTexture({ name, bg, accent, fg, style, seed: seedBase, floors, cols, sign });
  const sideCols = Math.max(2, Math.min(5, Math.round(d / 2.1)));
  const sideTex = makeFacadeTexture({ bg, accent, fg, style, seed: seedBase + 5, floors, cols: sideCols, sign: false });
  const roofMat = mat(roof, { rough: 0.85 });
  const sideMat = new THREE.MeshStandardMaterial({ map: sideTex, roughness: 0.82, flatShading: true });
  const frontMat = new THREE.MeshStandardMaterial({ map: frontTex, roughness: 0.8, flatShading: true });
  // BoxGeometry material order: +x, -x, +y, -y, +z, -z
  const body = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), [sideMat, sideMat, roofMat, sideMat, frontMat, sideMat]);
  body.position.y = h / 2; body.castShadow = true; body.receiveShadow = true;
  g.add(body);
  // plinth + roof lip
  g.add(part(G.box, shade(bg, -0.14), 0, 0.18, 0, w + 0.22, 0.36, d + 0.22));
  g.add(part(G.box, roof, 0, h + 0.1, 0, w + 0.36, 0.24, d + 0.36));

  if (style === 'gable') {
    g.add(part(G.cone, roof, 0, h + 0.5 + w * 0.22, 0, w * 0.76, w * 0.56, d * 1.02, { ry: Math.PI / 4 }));
    g.add(part(G.box, shade(bg, -0.08), w * 0.24, h + 0.9 + w * 0.14, -d * 0.12, 0.52, 1.1, 0.52));
    g.add(part(G.box, roof, w * 0.24, h + 1.5 + w * 0.14, -d * 0.12, 0.66, 0.16, 0.66));
    g.add(part(G.box, '#bfe3ec', 0, h + 0.5 + w * 0.1, d * 0.5 - 0.3, 0.7, 0.62, 0.14));
  } else if (style === 'glass') {
    const chrome = mat('#dfe8ea', { rough: 0.25, metal: 0.55 });
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) g.add(part(G.box, chrome, sx * (w / 2), h / 2, sz * (d / 2), 0.3, h + 0.2, 0.3));
    g.add(part(G.box, roof, 0, h + 0.42, 0, w * 0.8, 0.42, d * 0.8));
    g.add(part(G.box, chrome, 0, h + 0.72, 0, w * 0.84, 0.12, d * 0.84));
    if (sign && name) {
      const bill = new THREE.Mesh(new THREE.PlaneGeometry(w * 0.74, w * 0.185), new THREE.MeshBasicMaterial({ map: makeRoofSignTexture(name, accent, fg), transparent: true, side: THREE.DoubleSide }));
      bill.position.set(0, h + 1.25, d * 0.22); g.add(bill);
      g.add(part(G.box, '#b9c2c4', 0, h + 0.95, d * 0.22, 0.12, 0.5, 0.12));
    }
  } else if (style === 'tower') {
    const t1w = w * 0.74, t1d = d * 0.74, t1h = Math.max(1.4, h * 0.16);
    g.add(part(G.box, bg, 0, h + t1h / 2 + 0.2, 0, t1w, t1h, t1d));
    g.add(part(G.box, roof, 0, h + t1h + 0.3, 0, t1w + 0.3, 0.2, t1d + 0.3));
    const t2w = w * 0.46, t2d = d * 0.46, t2h = Math.max(1.0, h * 0.12);
    g.add(part(G.box, bg, 0, h + t1h + t2h / 2 + 0.4, 0, t2w, t2h, t2d));
    g.add(part(G.box, roof, 0, h + t1h + t2h + 0.5, 0, t2w + 0.24, 0.18, t2d + 0.24));
    g.add(part(G.cyl, '#c9ced0', 0, h + t1h + t2h + 1.6, 0, 0.08, 2.2, 0.08));
    const beacon = new THREE.MeshStandardMaterial({ color: '#ff5a4f', emissive: '#ff5a4f', emissiveIntensity: 1.2, roughness: 0.4 });
    neonMats.push({ mat: beacon, speed: 2.4, phase: x * 0.3 });
    g.add(part(G.icoLow, beacon, 0, h + t1h + t2h + 2.75, 0, 0.14, 0.14, 0.14, { shadow: false }));
    if (sign && name) {
      const bw = Math.min(w * 0.82, 6.4);
      const bill = new THREE.Mesh(new THREE.PlaneGeometry(bw, bw * 0.25), new THREE.MeshBasicMaterial({ map: makeRoofSignTexture(name, accent, fg), transparent: true, side: THREE.DoubleSide }));
      bill.position.set(0, h + 1.4, d / 2 + 0.22); g.add(bill);
    }
  } else {
    // shop roof clutter
    g.add(part(G.cyl, '#c9c4b8', w * 0.24, h + 0.62, -d * 0.18, 0.42, 0.72, 0.42));
    g.add(part(G.box, '#b8b4a8', -w * 0.2, h + 0.42, -d * 0.1, 0.9, 0.42, 0.7));
    g.add(part(G.cyl, '#aab2b4', -w * 0.28, h + 1.0, d * 0.16, 0.04, 1.3, 0.04));
  }

  // awning over the shopfront
  if (style === 'shop' || style === 'gable') {
    g.add(part(G.box, awningMat(accent), 0, 2.62, d / 2 + 0.42, w * 0.82, 0.1, 1.0, { rx: 0.24 }));
    for (const s of [-1, 1]) g.add(part(G.box, accent, s * w * 0.41, 2.34, d / 2 + 0.86, 0.08, 0.44, 0.08));
  }
  if (style === 'civic') {
    const col = mat('#f6f2e6', { rough: 0.85 });
    for (let i = -2; i <= 2; i++) g.add(part(G.cyl, col, i * (w * 0.19), (h - 1.6) / 2, d / 2 + 0.5, 0.24, h - 1.6, 0.24));
    g.add(part(G.box, '#efe9d8', 0, h - 1.5, d / 2 + 0.45, w * 0.98, 0.32, 1.0));
    g.add(part(G.box, '#e2dbc6', 0, 0.07, d / 2 + 1.1, w * 0.9, 0.14, 1.4));
  }
  if (neon) {
    const nm = new THREE.MeshStandardMaterial({ color: neon, emissive: neon, emissiveIntensity: 0.9, roughness: 0.4, metalness: 0.1 });
    neonMats.push({ mat: nm, speed: 1.6 + (seedBase % 5) * 0.3, phase: seedBase });
    g.add(part(G.box, nm, 0, h - 0.2, d / 2 + 0.08, w * 0.9, 0.12, 0.1, { shadow: false }));
    g.add(part(G.box, nm, 0, h - 0.2, -d / 2 - 0.08, w * 0.9, 0.12, 0.1, { shadow: false }));
    g.add(part(G.box, nm, w / 2 + 0.08, h - 0.2, 0, 0.1, 0.12, d * 0.9, { shadow: false }));
    g.add(part(G.box, nm, -w / 2 - 0.08, h - 0.2, 0, 0.1, 0.12, d * 0.9, { shadow: false }));
  }

  g.position.set(x, 0, z);
  g.rotation.y = ry;
  cityGroup.add(g);
  if (collide) addCollider(x, z, w / 2 + 0.4, d / 2 + 0.4, ry, h + 1.3);
  return g;
}

function addHouse(x, z, wall, roof, s = 1) {
  const g = new THREE.Group();
  g.add(part(G.box, wall, 0, 1.7 * s, 0, 4.6 * s, 3.4 * s, 4.2 * s));
  g.add(part(G.box, shade(wall, -0.1), 0, 0.3 * s, 0, 4.8 * s, 0.6 * s, 4.4 * s));
  g.add(part(G.box, roof, 0, 3.44 * s, 0, 4.9 * s, 0.22 * s, 4.5 * s));
  g.add(part(G.cone, roof, 0, 4.85 * s, 0, 3.7 * s, 2.5 * s, 3.85 * s, { ry: Math.PI / 4 }));
  g.add(part(G.box, shade(wall, -0.06), 1.2 * s, 5.6 * s, -0.9 * s, 0.55 * s, 1.5 * s, 0.55 * s));
  g.add(part(G.box, roof, 1.2 * s, 6.4 * s, -0.9 * s, 0.7 * s, 0.18 * s, 0.7 * s));
  // door + porch
  g.add(part(G.box, '#8a6b54', 0, 1.05 * s, 2.13 * s, 0.95 * s, 1.75 * s, 0.12 * s));
  g.add(part(G.box, '#f6e7a8', 0.32 * s, 0.98 * s, 2.2 * s, 0.1 * s, 0.1 * s, 0.05 * s));
  g.add(part(G.box, '#e6d7b8', 0, 0.14 * s, 2.65 * s, 1.7 * s, 0.28 * s, 0.9 * s));
  // windows with shutters + flower box
  for (const sx of [-1.35, 1.35]) {
    g.add(part(G.box, '#bfe3ec', sx * s, 2.1 * s, 2.12 * s, 0.9 * s, 0.95 * s, 0.08 * s));
    for (const k of [-0.56, 0.56]) g.add(part(G.box, shade(roof, 0.08), (sx + k) * s, 2.1 * s, 2.11 * s, 0.16 * s, 1.0 * s, 0.06 * s));
    g.add(part(G.box, '#6f9a5c', sx * s, 1.55 * s, 2.22 * s, 0.86 * s, 0.12 * s, 0.16 * s));
    g.add(part(G.box, '#bfe3ec', sx * s, 2.1 * s, -2.12 * s, 0.9 * s, 0.95 * s, 0.08 * s));
  }
  // side windows
  for (const sx of [-1, 1]) g.add(part(G.box, '#bfe3ec', sx * 2.31 * s, 2.1 * s, 0, 0.08 * s, 0.9 * s, 1.2 * s));
  // hedge + path in the yard
  for (const sx of [-1.7, 1.7]) g.add(part(G.icoLow, '#6db47d', sx * s, 0.42 * s, 3.1 * s, 0.6 * s, 0.44 * s, 0.4 * s));
  g.add(part(G.box, '#e4dcc8', 0, 0.06, 3.1 * s, 1.1 * s, 0.08, 1.0 * s, { shadow: false }));
  const rot = Math.atan2(-x, -z);
  g.position.set(x, 0, z);
  g.rotation.y = rot;
  cityGroup.add(g);
  addCollider(x, z, 2.55 * s, 2.45 * s, rot, 5.6 * s + 1);
}

function addTree(x, z, s = 1, hue = 0) {
  const g = new THREE.Group();
  const trunkCols = ['#9c7a58', '#8d6c4e', '#a58462'];
  g.add(part(G.cyl6, trunkCols[hue % 3], 0, 0.7 * s, 0, 0.16 * s, 1.4 * s, 0.16 * s));
  const blossom = hue % 6 === 5;
  const greens = blossom ? ['#f3b7cf', '#f7c9da', '#eaa3c0', '#f4c2d3'] : ['#6db47d', '#57a36d', '#86c78f', '#4f9c69'];
  g.add(part(G.ico, greens[hue % 4], 0, 1.95 * s, 0, 0.95 * s, 0.86 * s, 0.95 * s));
  g.add(part(G.ico, greens[(hue + 1) % 4], 0.42 * s, 1.62 * s, 0.18 * s, 0.58 * s, 0.5 * s, 0.58 * s));
  g.add(part(G.ico, greens[(hue + 2) % 4], -0.38 * s, 1.7 * s, -0.15 * s, 0.52 * s, 0.48 * s, 0.52 * s));
  if (hue % 3 === 0) g.add(part(G.ico, greens[(hue + 3) % 4], 0.05 * s, 2.55 * s, -0.1 * s, 0.5 * s, 0.44 * s, 0.5 * s));
  g.position.set(x, 0, z);
  cityGroup.add(g);
  addCollider(x, z, 0.35 * s, 0.35 * s);
}

function addLamp(x, z, tall = 1) {
  const g = new THREE.Group();
  g.add(part(G.cyl, '#5d6668', 0, 1.7 * tall, 0, 0.08, 3.4 * tall, 0.08));
  g.add(part(G.cyl, '#4c5658', 0, 0.1 * tall, 0, 0.2, 0.2 * tall, 0.2));
  g.add(part(G.icoLow, '#f8e6a8', 0, 3.5 * tall, 0, 0.32, 0.32, 0.32, { emissive: 0xf8e6a8, ei: 0.55 }));
  g.add(part(G.cone8, '#3f5a56', 0, 3.85 * tall, 0, 0.42, 0.26, 0.42));
  g.position.set(x, 0, z);
  cityGroup.add(g);
  addCollider(x, z, 0.2, 0.2);
}

function addBench(x, z, ry = 0) {
  const g = new THREE.Group();
  g.add(part(G.box, '#c39a72', 0, 0.42, 0, 1.7, 0.1, 0.5));
  g.add(part(G.box, '#c39a72', 0, 0.78, -0.22, 1.7, 0.46, 0.09, { rx: -0.14 }));
  for (const s of [-0.7, 0.7]) g.add(part(G.box, '#5c6668', s, 0.21, 0, 0.12, 0.42, 0.46));
  g.position.set(x, 0, z); g.rotation.y = ry;
  cityGroup.add(g);
  addCollider(x, z, 0.9, 0.35, ry);
}

function addFountain() {
  const g = new THREE.Group();
  g.add(part(G.cyl, '#e3dccb', 0, 0.32, 0, 2.05, 0.64, 2.05));
  g.add(part(G.cyl, '#c9c0ab', 0, 0.66, 0, 2.15, 0.12, 2.15));
  g.add(part(G.cyl, '#9bd8e6', 0, 0.6, 0, 1.82, 0.08, 1.82, { rough: 0.1, opacity: 0.92 }));
  g.add(part(G.cyl, '#d8d0bd', 0, 1.1, 0, 0.42, 1.2, 0.42));
  g.add(part(G.cyl, '#e3dccb', 0, 1.78, 0, 0.95, 0.16, 0.95));
  g.add(part(G.cyl, '#9bd8e6', 0, 1.84, 0, 0.8, 0.06, 0.8, { rough: 0.1 }));
  // clover statue: 4 rounded lobes + stem
  const leafMat = mat('#49b377', { rough: 0.45, emissive: 0x1c6b42, ei: 0.25 });
  for (const [dx, dz] of [[0.3, 0], [-0.3, 0], [0, 0.3], [0, -0.3]]) {
    g.add(part(G.ico, leafMat, dx, 2.55, dz, 0.36, 0.14, 0.36, { ry: 0.4 }));
  }
  g.add(part(G.cyl, '#3c8c5c', 0, 2.2, 0, 0.07, 0.8, 0.07));
  // water spouts
  const spouts = [];
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + 0.4;
    const sp = part(G.octa, '#d8f6fb', Math.cos(a) * 0.75, 2.1, Math.sin(a) * 0.75, 0.12, 0.24, 0.12, { rough: 0.08, opacity: 0.85 });
    g.add(sp);
    spouts.push(sp);
  }
  g.userData.spouts = spouts;
  fountainGroup = g;
  cityGroup.add(g);
}

function addTrafficLight(x, z, ry = 0) {
  const g = new THREE.Group();
  g.add(part(G.cyl, '#4d585c', 0, 1.6, 0, 0.07, 3.2, 0.07));
  g.add(part(G.box, '#3b4448', 0, 3.05, 0.12, 0.34, 0.86, 0.28));
  const lamps = ['#ff5a4f', '#f6c84f', '#4fd07a'].map((c, i) => {
    const m = new THREE.MeshStandardMaterial({ color: c, emissive: c, emissiveIntensity: 0.15, roughness: 0.4 });
    g.add(part(G.icoLow, m, 0, 3.32 - i * 0.27, 0.27, 0.1, 0.1, 0.06, { shadow: false }));
    return m;
  });
  g.position.set(x, 0, z); g.rotation.y = ry;
  cityGroup.add(g);
  addCollider(x, z, 0.18, 0.18);
  trafficLights.push({ mats: lamps, phase: trafficLights.length * 0.37 });
}

function addFlag(x, z, color) {
  const g = new THREE.Group();
  g.add(part(G.cyl, '#cfd6d8', 0, 2.6, 0, 0.045, 5.2, 0.045));
  g.add(part(G.octa, '#f6d976', 0, 5.25, 0, 0.12, 0.12, 0.12));
  const cloth = part(G.box, color, 0.62, 4.55, 0, 1.15, 0.72, 0.04, { shadow: false });
  g.add(cloth);
  g.position.set(x, 0, z);
  cityGroup.add(g);
  addCollider(x, z, 0.16, 0.16);
  flags.push({ cloth, base: cloth.position.x, phase: x + z });
}

function addBusStop(x, z, ry = 0) {
  const g = new THREE.Group();
  g.add(part(G.box, '#dfe8ea', 0, 2.3, 0, 3.0, 0.14, 1.4));
  g.add(part(G.box, '#9ad3e2', 0, 1.2, -0.62, 2.8, 1.9, 0.08, { opacity: 0.55 }));
  for (const s of [-1.4, 1.4]) g.add(part(G.box, '#9aa6aa', s, 1.15, -0.6, 0.1, 2.3, 0.1));
  g.add(part(G.box, '#c39a72', 0, 0.48, -0.25, 2.4, 0.09, 0.5));
  const sign = makeTextSprite('BUS', '#3f8fb0', '#ffffff'); sign.position.set(0, 2.62, 0.45); sign.scale.set(1.2, 0.5, 1); g.add(sign);
  g.position.set(x, 0, z); g.rotation.y = ry;
  cityGroup.add(g);
  addCollider(x, z, 1.6, 0.9, ry);
}

function makeCar(color) {
  const g = new THREE.Group();
  g.add(part(G.box, color, 0, 0.52, 0, 1.75, 0.52, 0.86, { rough: 0.4, metal: 0.25 }));
  g.add(part(G.box, color, 0, 0.92, -0.05, 0.95, 0.42, 0.78, { rough: 0.4, metal: 0.2 }));
  g.add(part(G.box, '#bfe6f0', 0, 0.95, 0.31, 0.74, 0.3, 0.06, { rough: 0.1, opacity: 0.85 }));
  g.add(part(G.box, '#bfe6f0', 0, 0.95, -0.41, 0.74, 0.3, 0.06, { rough: 0.1, opacity: 0.85 }));
  g.add(part(G.box, '#bfe6f0', 0.44, 0.95, -0.05, 0.06, 0.28, 0.62, { rough: 0.1, opacity: 0.85 }));
  g.add(part(G.box, '#bfe6f0', -0.44, 0.95, -0.05, 0.06, 0.28, 0.62, { rough: 0.1, opacity: 0.85 }));
  for (const sx of [-0.56, 0.56]) for (const sz of [-0.44, 0.44]) g.add(part(G.cyl, '#2f3336', sx, 0.26, sz, 0.24, 0.16, 0.24, { rx: Math.PI / 2, rough: 0.9 }));
  for (const sz of [-0.26, 0.26]) {
    g.add(part(G.box, '#fff3b0', 0.88, 0.56, sz, 0.06, 0.16, 0.2, { emissive: 0xfff3b0, ei: 0.8, shadow: false }));
    g.add(part(G.box, '#e0554f', -0.88, 0.56, sz, 0.05, 0.14, 0.2, { emissive: 0xe0554f, ei: 0.6, shadow: false }));
  }
  // moving cars stay out of the baked sun shadow map; they carry a soft blob shadow instead
  g.traverse((o) => { if (o.isMesh) { o.castShadow = false; o.receiveShadow = false; } });
  const blob = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 1.5), shadowMat);
  blob.rotation.x = -Math.PI / 2; blob.position.y = 0.025; g.add(blob);
  return g;
}

function ringPoint(h, s) {
  // point on the square ring-road loop; s runs around the 8h-long loop
  const L = 8 * h;
  s = ((s % L) + L) % L;
  const side = Math.floor(s / (2 * h));
  const u = (s - side * 2 * h) / (2 * h);
  if (side === 0) return [-h + u * 2 * h, -h];
  if (side === 1) return [h, -h + u * 2 * h];
  if (side === 2) return [h - u * 2 * h, h];
  return [-h, h - u * 2 * h];
}
function addCars() {
  const cols = ['#f2a9c4', '#8fd0e6', '#f3dfa6', '#b6e2b0', '#ffffff', '#c9b6e4', '#f6a98f', '#9fe0d0'];
  // two lanes on the ring road: the inner loop runs one way, the outer loop the other way.
  // The plaza, the avenues and the fountain stay car-free.
  for (let i = 0; i < 8; i++) {
    const inner = i < 4;
    const h = inner ? 32.6 : 35.4;
    const dir = inner ? 1 : -1;
    const obj = makeCar(cols[i % cols.length]);
    const L = 8 * h;
    const s = ((i % 4) / 4) * L + (inner ? 0 : L * 0.125);
    const [x, z] = ringPoint(h, s);
    obj.position.set(x, 0, z);
    cityGroup.add(obj);
    cars.push({ obj, h, dir, s, yaw: 0, speed: 6.2 + (i % 3) * 1.1 });
  }
}

function buildCity() {
  const stats = buildCityLayout({
    THREE, G, part, mat, shade, rng, cityGroup, colliders, pickups, bubbles, cars, trafficLights,
    flags, ducks, neonMats, spinners, addBuilding, addTree, addLamp, addBench, addTrafficLight,
    addBusStop, addFlag, makeCar, ringPoint, addCollider, makeGlowTexture, doorPos,
    setWater: (m) => { waterMesh = m; },
  });
  window.__cloverCityStats = stats;
  addNpcs();
}

function buildCityLegacy() {
  buildGround();
  addFountain();

  // ---- landmark shops around the plaza (inner ring)
  addBuilding({ x: 10.8, z: 10.8, w: 7.4, d: 6.4, h: 5.6, name: 'CLOVER CAFE', bg: '#f8e7d2', accent: '#c97b4a', roof: '#b9825a' });
  addBuilding({ x: -10.8, z: 10.8, w: 6.6, d: 6.2, h: 6.4, name: 'DIGICAM', bg: '#e3e9ec', accent: '#3f8fb0', roof: '#8aa6b2', style: 'glass' });
  addBuilding({ x: -10.8, z: -10.8, w: 7.6, d: 6.8, h: 7.0, name: 'PIXEL ARCADE', bg: '#e9dcf2', accent: '#7a55b0', roof: '#6d5a8f', neon: 0xff7ad1 });
  addBuilding({ x: 10.8, z: -10.8, w: 6.8, d: 6.4, h: 6.2, name: 'ODDITIES', bg: '#e4f0e4', accent: '#3a9a6a', roof: '#6fa184' });
  addBuilding({ x: 10.8, z: 20.6, w: 6.4, d: 6.0, h: 5.4, name: 'WARDROBE', bg: '#fbe4ec', accent: '#d06a93', roof: '#c48b9f', style: 'gable' });
  addBuilding({ x: -10.8, z: 20.6, w: 7.4, d: 6.2, h: 8.6, name: 'CLOVER BANK', bg: '#f5efd9', accent: '#b99a3e', roof: '#c2b184', style: 'civic' });
  addBuilding({ x: 20.6, z: 10.8, w: 6.2, d: 7.0, h: 6.8, name: 'AERO COLA', bg: '#dff1f6', accent: '#3c9fc4', roof: '#86b3c4', style: 'glass' });
  addBuilding({ x: -20.6, z: 10.8, w: 6.8, d: 6.2, h: 5.2, name: 'Y2K MART', bg: '#fdf0f4', accent: '#e277a3', roof: '#c79aa8', style: 'gable' });
  addBuilding({ x: -20.6, z: -10.8, w: 6.4, d: 6.8, h: 5.8, name: 'MUSIC BOX', bg: '#f1e6f7', accent: '#8f6bc0', roof: '#9a8bb8', neon: 0xb48cff });
  addBuilding({ x: 20.6, z: -10.8, w: 6.6, d: 6.2, h: 5.8, name: 'BAKERY', bg: '#fbeedd', accent: '#d98f52', roof: '#c79c78', style: 'gable' });

  // ---- City Hall with a working clock tower
  addBuilding({ x: 0, z: -20.5, w: 12.0, d: 6.4, h: 8.0, name: 'CITY HALL', bg: '#f2ecdc', accent: '#3d7f6a', roof: '#9fb7a6', style: 'civic' });
  const tower = new THREE.Group();
  tower.add(part(G.box, '#ece5d2', 0, 5.4, 0, 3.2, 10.8, 3.2));
  tower.add(part(G.box, '#e2dac4', 0, 10.9, 0, 3.8, 0.3, 3.8));
  tower.add(part(G.cone8, '#5f9a86', 0, 12.4, 0, 2.6, 3.0, 2.6));
  tower.add(part(G.octa, '#f6d976', 0, 14.1, 0, 0.26, 0.26, 0.26));
  tower.add(part(G.cyl, '#fbf6e6', 0, 9.0, 1.66, 0.92, 0.14, 0.92, { rx: Math.PI / 2 }));
  tower.add(part(G.box, '#5a655f', 0, 9.24, 1.74, 0.06, 0.4, 0.03, { shadow: false }));
  const hand = new THREE.Group(); hand.position.set(0, 9.0, 1.76);
  hand.add(part(G.box, '#3c4642', 0, 0.24, 0, 0.07, 0.48, 0.03, { shadow: false }));
  tower.add(hand);
  spinners.push({ obj: hand, axis: 'z', speed: 0.14 });
  tower.position.set(0, 0, -20.5);
  cityGroup.add(tower);
  addCollider(0, -20.5, 6.4, 3.6, 0, 15);

  // ---- middle ring shops
  addBuilding({ x: 25.5, z: 20.5, w: 6.2, d: 5.8, h: 6.0, name: 'TECH REPAIR', bg: '#e6eef2', accent: '#4f8fa8', roof: '#93a9b2', style: 'glass' });
  addBuilding({ x: -25.5, z: 20.5, w: 6.4, d: 5.8, h: 5.2, name: 'RAMEN', bg: '#fbeedd', accent: '#d98f52', roof: '#c79c78', style: 'gable' });
  addBuilding({ x: 20.5, z: 25.5, w: 6.0, d: 6.0, h: 5.0, name: 'FLOWER', bg: '#fbe7ef', accent: '#d47fa2', roof: '#c48b9f', style: 'gable' });
  addBuilding({ x: -20.5, z: 25.5, w: 6.2, d: 6.0, h: 5.4, name: 'BOOKS', bg: '#f1ead9', accent: '#8a6b3e', roof: '#b6a07d' });
  addBuilding({ x: 25.5, z: -20.5, w: 6.2, d: 6.0, h: 6.2, name: 'SUSHI', bg: '#e9f2ec', accent: '#3f7f6a', roof: '#8fb0a0', style: 'gable' });
  addBuilding({ x: -25.5, z: -20.5, w: 6.4, d: 6.0, h: 6.4, name: 'VINYL', bg: '#efe4f4', accent: '#7a55b0', roof: '#9a8bb8', neon: 0xff9ee0 });
  addBuilding({ x: 20.5, z: -25.5, w: 6.2, d: 6.2, h: 6.6, name: 'STUDIO', bg: '#e3e9f0', accent: '#5479a8', roof: '#8aa0b8', style: 'glass' });
  addBuilding({ x: -20.5, z: -25.5, w: 6.4, d: 6.0, h: 5.6, name: 'GYM', bg: '#eef0dd', accent: '#7b9440', roof: '#a8b080' });

  // ---- outer towers beyond the ring road
  addBuilding({ x: 47, z: 14, w: 8.4, d: 8.4, h: 17, name: 'CLOVER TOWER', bg: '#dfeef4', accent: '#3f8fb0', roof: '#9fb9c4', style: 'glass', neon: 0x9be8ff });
  addBuilding({ x: -47, z: 14, w: 8.0, d: 8.0, h: 14, name: 'AERO TOWER', bg: '#e6f1f2', accent: '#3c9fc4', roof: '#9fb9c4', style: 'tower' });
  addBuilding({ x: 47, z: -14, w: 8.6, d: 8.6, h: 20, name: 'PIXEL HEIGHTS', bg: '#ebe2f4', accent: '#7a55b0', roof: '#9a8bb8', style: 'tower', neon: 0xff8ad6 });
  addBuilding({ x: -47, z: -14, w: 8.2, d: 8.2, h: 13, name: 'HARBOR HOTEL', bg: '#f6ecdc', accent: '#c98a52', roof: '#b99e7e', style: 'tower' });
  addBuilding({ x: 14, z: 47, w: 8.0, d: 8.0, h: 12, name: 'Y2K PLAZA', bg: '#fdeaf1', accent: '#e277a3', roof: '#c79aa8', style: 'tower' });
  addBuilding({ x: -14, z: 47, w: 8.2, d: 8.2, h: 15, name: 'SKY OFFICES', bg: '#e4eef6', accent: '#4f8fb0', roof: '#9fb9c4', style: 'glass' });
  addBuilding({ x: 14, z: -47, w: 8.0, d: 8.0, h: 14, name: 'BROADCAST', bg: '#eef0e2', accent: '#6f9a5c', roof: '#a3b08a', style: 'tower' });
  addBuilding({ x: -14, z: -47, w: 8.2, d: 8.2, h: 12, name: 'CIVIC ANNEX', bg: '#f2ecdc', accent: '#3d7f6a', roof: '#9fb7a6', style: 'civic' });

  // a giant spinning Y2K star on the tallest tower
  const star = part(G.octa, '#f6d976', 47, 24.6, -14, 1.5, 1.5, 1.5, { rough: 0.3, metal: 0.5, emissive: 0xf6d976, ei: 0.35 });
  cityGroup.add(star);
  spinners.push({ obj: star, axis: 'y', speed: 0.55 });

  // ---- cute houses on the outer blocks
  // houses sit clear of the ring road, the south avenue and the pond park
  const houseDefs = [
    [44, 24, '#f9e3d6', '#d98f6c'], [-44, 24, '#e2eff5', '#6fa5bf'], [44, -24, '#fbe6ef', '#d488a6'], [-44, -24, '#eef0dd', '#9aab6a'],
    [24, 44, '#f7edcf', '#c9a85a'], [-24, 44, '#e9f2e2', '#7fae7f'], [24, -44, '#f4e2e6', '#b98b9e'], [-24, -44, '#e3ecf4', '#7c9bb8'],
  ];
  houseDefs.forEach(([x, z, col, roof]) => addHouse(x, z, col, roof));

  // ---- the mansion on a grassy hill (south-west outer corner)
  const hill = part(G.cyl, '#a2cf97', -50, 0.45, 50, 12, 0.9, 12, { rough: 0.95 });
  hill.receiveShadow = true; cityGroup.add(hill);
  const mansion = new THREE.Group();
  mansion.add(part(G.box, '#f4e8d2', 0, 3.2, 0, 11, 6.4, 8));
  mansion.add(part(G.box, '#e9d9bc', 0, 7.1, 0, 2.6, 2.0, 2.2));
  mansion.add(part(G.cone8, '#b98d74', 0, 8.7, 0, 2.2, 1.6, 2.2));
  for (const s of [-1, 1]) {
    mansion.add(part(G.box, '#f4e8d2', s * 6.3, 2.6, 0.4, 3.0, 5.2, 5.6));
    mansion.add(part(G.cone, '#c4987e', s * 6.3, 6.3, 0.4, 2.6, 1.9, 3.0, { ry: Math.PI / 4 }));
    mansion.add(part(G.box, '#f6e1a2', s * 3.4, 5.85, 0, 0.5, 5.2, 0.5));
  }
  for (let i = 0; i < 5; i++) mansion.add(part(G.box, '#bfe3ec', -4 + i * 2, 4.0, 4.03, 1.1, 1.5, 0.08));
  for (let i = 0; i < 3; i++) mansion.add(part(G.box, '#9a765c', -2 + i * 2, 1.6, 4.04, 1.1, 3.2, 0.1));
  mansion.add(part(G.box, '#e6d7b8', 0, 0.3, 4.6, 12, 0.6, 2.2));
  for (const s of [-1, 1]) mansion.add(part(G.box, '#f4e8d2', s * 5.2, 0.9, 5.4, 0.6, 1.8, 0.6));
  const mansionRot = Math.atan2(50, -50);
  mansion.position.set(-50, 0.9, 50);
  mansion.rotation.y = mansionRot;
  cityGroup.add(mansion);
  addCollider(-50, 50, 7.4, 5.0, mansionRot, 10);

  // ---- trees, lamps, benches, flags, traffic lights, bus stop, cars
  // a few hand-placed trees on the forecourt and around the pond park, plus random ones on open grass
  const treeSpots = [[-6.1, -10.2], [6.1, -10.2], [44, 49.3], [39.6, 49.2], [38.6, 38.8], [49.6, 38.8]];
  const trnd = rng(303);
  for (let i = 0; i < 220 && treeSpots.length < 30; i++) {
    const a = trnd() * Math.PI * 2, r = 11 + trnd() * 55;
    const x = Math.cos(a) * r, z = Math.sin(a) * r;
    if (onRoad(x, z) || Math.hypot(x, z) < 10) continue;
    if (colliders.some((c) => Math.abs(x - c.x) < c.hw + 1.4 && Math.abs(z - c.z) < c.hd + 1.4)) continue;
    if (treeSpots.some((p) => Math.hypot(p[0] - x, p[1] - z) < 5.5)) continue;
    treeSpots.push([x, z]);
  }
  treeSpots.forEach(([x, z], i) => addTree(x, z, 0.9 + (i % 4) * 0.12, i));

  const lampSpots = [];
  for (let v = -70; v <= 70; v += 20) {
    if (Math.abs(v) < 8 || Math.abs(Math.abs(v) - 34) < 6) continue;
    lampSpots.push([v, 4.75], [v, -4.75], [4.75, v], [-4.75, v]);
  }
  for (let v = -70; v <= 70; v += 28) {
    if (Math.abs(v) < 8 || Math.abs(Math.abs(v) - 34) < 6) continue;
    lampSpots.push([30.3, v], [37.9, v], [-30.3, v], [-37.9, v]);
  }
  for (const [x, z] of [[7.6, 7.6], [-7.6, 7.6], [-7.6, -7.6], [7.6, -7.6]]) lampSpots.push([x, z]);
  const seenLamp = new Set();
  for (const [x, z] of lampSpots) {
    const k = x + ':' + z;
    if (seenLamp.has(k)) continue;
    seenLamp.add(k);
    if (colliders.some((c) => Math.abs(x - c.x) < c.hw + 0.5 && Math.abs(z - c.z) < c.hd + 0.5)) continue;
    addLamp(x, z);
  }
  addBench(-3.4, -3.4); addBench(3.4, 3.4, Math.PI); addBench(-3.4, 3.4, Math.PI / 2); addBench(3.4, -3.4, -Math.PI / 2);
  addBench(41.6, 39.2); addBench(46.4, 39.2);
  addTrafficLight(6.1, 6.1, Math.PI * 0.25);
  addTrafficLight(-6.1, 6.1, -Math.PI * 0.25);
  addTrafficLight(-6.1, -6.1, Math.PI * 1.25);
  addTrafficLight(6.1, -6.1, -Math.PI * 0.75);
  addFlag(6.6, 6.6, '#f2a9c4'); addFlag(-6.6, 6.6, '#f3dfa6'); addFlag(-6.6, -6.6, '#8fd0e6'); addFlag(6.6, -6.6, '#7fd6a1');
  addBusStop(4.3, 16.5, Math.PI / 2);
  addCars();

  // flowers & tiny clover patches on the grass
  const flowerCols = ['#f2a9c4', '#f3dfa6', '#bfe6f4', '#ffffff'];
  const frnd = rng(909);
  for (let i = 0; i < 120; i++) {
    const a = frnd() * Math.PI * 2;
    const r = 10 + frnd() * 60;
    const x = Math.cos(a) * r, z = Math.sin(a) * r;
    if (onRoad(x, z) || Math.hypot(x, z) < 9.6) continue;
    if (colliders.some((c) => Math.abs(x - c.x) < c.hw + 0.2 && Math.abs(z - c.z) < c.hd + 0.2)) continue;
    cityGroup.add(part(G.octa, flowerCols[i % 4], x, 0.16, z, 0.13, 0.13, 0.13, { shadow: false }));
  }

  // ---- floating Frutiger Aero bubbles
  const bubbleMat = new THREE.MeshStandardMaterial({ color: 0xc8f1fb, roughness: 0.05, metalness: 0.35, transparent: true, opacity: 0.3, emissive: 0x9fd8e8, emissiveIntensity: 0.12 });
  const bubbleGeo = new THREE.SphereGeometry(1, 12, 8);
  const brnd = rng(515);
  for (let i = 0; i < 26; i++) {
    const r = 0.35 + brnd() * 0.8;
    const b = new THREE.Mesh(bubbleGeo, bubbleMat);
    b.scale.setScalar(r);
    b.position.set((brnd() - 0.5) * 92, 1.2 + brnd() * 15, (brnd() - 0.5) * 92);
    b.userData = { baseY: b.position.y, phase: brnd() * 6.28, speed: 0.3 + brnd() * 0.5, drift: 0.2 + brnd() * 0.3 };
    cityGroup.add(b);
    bubbles.push(b);
  }

  // ---- clover pickups
  const cloverLeaf = mat('#4fc47e', { rough: 0.4, emissive: 0x1f7a4a, ei: 0.35 });
  const spots = [];
  const prnd = rng(1234);
  for (let i = 0; i < 90 && spots.length < 30; i++) {
    const a = prnd() * Math.PI * 2, r = 6.8 + prnd() * 42;
    const x = Math.cos(a) * r, z = Math.sin(a) * r;
    if (onRoad(x, z) || Math.hypot(x, z) < 8.2) continue;
    if (colliders.some((c) => Math.abs(x - c.x) < c.hw + 0.9 && Math.abs(z - c.z) < c.hd + 0.9)) continue;
    if (spots.some((p) => Math.hypot(p[0] - x, p[1] - z) < 5)) continue;
    spots.push([x, z]);
  }
  const glowTex = makeGlowTexture();
  const leafB = mat('#7ce0a0', { rough: 0.35, emissive: 0x2b8f58, ei: 0.35 });
  for (const [x, z] of spots) {
    const g = new THREE.Group();
    for (let k = 0; k < 4; k++) {
      const a = (k / 4) * Math.PI * 2 + Math.PI / 4;
      const cx2 = Math.cos(a) * 0.15, cz2 = Math.sin(a) * 0.15;
      g.add(part(G.ico, k % 2 ? cloverLeaf : leafB, cx2 + Math.cos(a + 0.55) * 0.075, 0, cz2 + Math.sin(a + 0.55) * 0.075, 0.135, 0.055, 0.135, { ry: a }));
      g.add(part(G.ico, k % 2 ? leafB : cloverLeaf, cx2 - Math.cos(a + 0.55) * 0.075, 0, cz2 - Math.sin(a + 0.55) * 0.075, 0.135, 0.055, 0.135, { ry: a }));
    }
    g.add(part(G.cyl6, cloverLeaf, 0.08, 0.17, 0, 0.024, 0.36, 0.024, { rz: -0.4 }));
    const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, transparent: true, opacity: 0.5, depthWrite: false, blending: THREE.AdditiveBlending }));
    halo.scale.set(1.5, 1.5, 1);
    halo.position.y = -0.02;
    g.add(halo);
    g.position.set(x, 1.05, z);
    g.userData = { active: true, respawnAt: 0, phase: prnd() * 6 };
    cityGroup.add(g);
    pickups.push(g);
  }
  addNpcs();
}

// ---------------------------------------------------------------- cat builder (Three)

const CAT_SHADOW_TEX = (() => {
  const c = document.createElement('canvas'); c.width = 128; c.height = 128;
  const g = c.getContext('2d');
  const gr = g.createRadialGradient(64, 64, 4, 64, 64, 64);
  gr.addColorStop(0, 'rgba(30,52,44,0.42)');
  gr.addColorStop(0.6, 'rgba(30,52,44,0.2)');
  gr.addColorStop(1, 'rgba(30,52,44,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
})();
const shadowMat = new THREE.MeshBasicMaterial({ map: CAT_SHADOW_TEX, transparent: true, depthWrite: false });
const FACE_TEX_CACHE = {};
function faceTexture(shape) {
  const key = shape || 'sleepy';
  if (FACE_TEX_CACHE[key]) return FACE_TEX_CACHE[key];
  const c = document.createElement('canvas');
  c.width = 512; c.height = 420;
  const g = c.getContext('2d');
  g.clearRect(0, 0, 512, 420);
  const cx = 256, eyeY = 172;
  const ink = '#2b2527';
  // soft pink cheeks under the eyes
  for (const s of [-1, 1]) {
    const bx = cx + s * 148, by = 262;
    const grad = g.createRadialGradient(bx, by, 2, bx, by, shape === 'shy' ? 66 : 54);
    grad.addColorStop(0, shape === 'shy' ? 'rgba(240,124,138,0.92)' : 'rgba(238,152,158,0.78)');
    grad.addColorStop(0.55, shape === 'shy' ? 'rgba(240,124,138,0.42)' : 'rgba(238,152,158,0.32)');
    grad.addColorStop(1, 'rgba(238,152,158,0)');
    g.fillStyle = grad;
    g.beginPath(); g.ellipse(bx, by, shape === 'shy' ? 68 : 56, 33, 0, 0, Math.PI * 2); g.fill();
  }
  const glint = (x, y, r) => { g.fillStyle = 'rgba(255,255,255,0.95)'; g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill(); };
  const drawSleepy = (x) => {
    g.fillStyle = ink;
    const rx = 31, ry = 47;
    g.beginPath();
    g.moveTo(x - rx, eyeY - ry * 0.3);
    g.quadraticCurveTo(x, eyeY - ry * 0.42, x + rx, eyeY - ry * 0.3);
    g.quadraticCurveTo(x + rx * 1.12, eyeY + ry * 0.72, x, eyeY + ry * 0.82);
    g.quadraticCurveTo(x - rx * 1.12, eyeY + ry * 0.72, x - rx, eyeY - ry * 0.3);
    g.closePath(); g.fill();
    glint(x - rx * 0.35, eyeY - ry * 0.05, 8);
    glint(x + rx * 0.3, eyeY + ry * 0.35, 4);
  };
  const drawArcEye = (x) => {
    g.strokeStyle = ink; g.lineWidth = 22; g.lineCap = 'round';
    g.beginPath(); g.arc(x, eyeY + 12, 40, Math.PI * 1.08, Math.PI * 1.92); g.stroke();
  };
  const drawStar = (x) => {
    g.fillStyle = ink;
    const R = 56, r = 25;
    g.beginPath();
    for (let k = 0; k < 8; k++) {
      const a = (k / 8) * Math.PI * 2 - Math.PI / 2;
      const rr = k % 2 === 0 ? R : r;
      const px = x + Math.cos(a) * rr, py = eyeY + Math.sin(a) * rr;
      if (k === 0) g.moveTo(px, py); else g.lineTo(px, py);
    }
    g.closePath(); g.fill();
    g.fillStyle = '#ffffff';
    g.beginPath(); g.arc(x - R * 0.22, eyeY - R * 0.24, R * 0.24, 0, Math.PI * 2); g.fill();
  };
  const drawSmug = (x) => {
    g.fillStyle = ink;
    const rx = 30, ry = 24;
    g.beginPath();
    g.moveTo(x - rx, eyeY - ry * 0.2);
    g.lineTo(x + rx, eyeY - ry * 0.2 + 3);
    g.quadraticCurveTo(x + rx * 1.05, eyeY + ry, x, eyeY + ry);
    g.quadraticCurveTo(x - rx * 1.05, eyeY + ry, x - rx, eyeY - ry * 0.2);
    g.closePath(); g.fill();
    glint(x - rx * 0.3, eyeY + 2, 6);
  };
  const eyes = [[cx - 88, 0], [cx + 88, 1]];
  for (const [x, idx] of eyes) {
    if (shape === 'smile') drawArcEye(x);
    else if (shape === 'star') drawStar(x);
    else if (shape === 'wink' && idx === 0) drawArcEye(x);
    else if (shape === 'shy') {
      g.fillStyle = ink;
      g.beginPath(); g.ellipse(x, eyeY + 4, 20, 26, 0, 0, Math.PI * 2); g.fill();
      glint(x - 6, eyeY - 6, 6);
    } else if (shape === 'smug') drawSmug(x);
    else drawSleepy(x);
  }
  // tiny pink nose (Toro's little rounded triangle)
  g.fillStyle = '#ec9aa0';
  g.beginPath();
  g.moveTo(cx - 14, 232);
  g.quadraticCurveTo(cx, 224, cx + 14, 232);
  g.quadraticCurveTo(cx + 8, 246, cx, 248);
  g.quadraticCurveTo(cx - 8, 246, cx - 14, 232);
  g.closePath(); g.fill();
  g.fillStyle = 'rgba(255,255,255,0.6)';
  g.beginPath(); g.ellipse(cx - 4, 233, 5, 2.5, -0.3, 0, Math.PI * 2); g.fill();
  // little ω mouth
  g.strokeStyle = '#4a3a38'; g.lineWidth = 12; g.lineCap = 'round'; g.lineJoin = 'round';
  const my = 280;
  g.beginPath();
  g.moveTo(cx - 40, my - 8);
  g.quadraticCurveTo(cx - 20, my + 32, cx, my + 2);
  g.quadraticCurveTo(cx + 20, my + 32, cx + 40, my - 8);
  g.stroke();
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  FACE_TEX_CACHE[key] = tex;
  return tex;
}

function furHex(id) {
  return state.catalog?.furs?.find((f) => f.id === id)?.color || '#f5f3ee';
}

function buildCatModel(look, opts = {}) {
  const root = new THREE.Group();
  const body = new THREE.Group(); // bobs when walking
  root.add(body);
  const fur = furHex(look.fur);
  const eq = {};
  const rawEq = look.equipped || {};
  for (const slot of ['hair', 'hat', 'headphones', 'outfit', 'shoe', 'face', 'accessory', 'back']) {
    const key = rawEq[slot];
    if (!key) continue;
    const it = state.catalog?.wearables.find((i) => i.key === key);
    if (it) eq[slot] = it;
  }
  const S = 0.82;
  const headY = 1.38;
  const armPivots = [];
  const legPivots = [];
  const outfitCol = eq.outfit ? eq.outfit.color : fur;
  // slim, smooth Toro torso with a soft belly patch (big round head, small pear body)
  body.add(part(G.sph, outfitCol, 0, 0.6, 0, 0.34, 0.43, 0.31, { smooth: true, rough: 0.92 }));
  if (!eq.outfit) body.add(part(G.sph, shade(fur, 0.1), 0, 0.55, 0.12, 0.23, 0.28, 0.19, { smooth: true, rough: 0.92 }));
  // legs + shoes (pivot at the hip so they swing when walking)
  const legCol = eq.outfit ? (['tee', 'dress', 'plaid', 'blazer', 'hanbok'].includes(eq.outfit.shape) ? '#242226' : shade(eq.outfit.color, -0.25)) : fur;
  for (const s of [-1, 1]) {
    const pivot = new THREE.Group();
    pivot.position.set(s * 0.145, 0.32, 0);
    pivot.add(part(G.cyl6, legCol, 0, -0.13, 0, 0.105, 0.26, 0.11));
    if (eq.shoe) {
      pivot.add(part(G.icoLow, eq.shoe.color, 0, -0.26, 0.09, 0.15, 0.085, 0.22));
      if (eq.shoe.shape === 'boots') pivot.add(part(G.box, eq.shoe.color, 0, -0.13, 0.0, 0.22, 0.22, 0.22));
      if (eq.shoe.shape === 'sneakers' || eq.shoe.shape === 'aero') pivot.add(part(G.box, '#ffffff', 0, -0.3, 0.09, 0.26, 0.055, 0.38));
    } else {
      pivot.add(part(G.sphLow, fur, 0, -0.26, 0.08, 0.14, 0.08, 0.2, { smooth: true }));
    }
    body.add(pivot);
    legPivots.push(pivot);
  }
  // stubby arms with round paws (pivot at the shoulder)
  for (const s of [-1, 1]) {
    const pivot = new THREE.Group();
    pivot.position.set(s * 0.305, 0.83, 0.02);
    pivot.rotation.z = s * 0.5;
    pivot.add(part(G.cyl6, outfitCol, 0, -0.11, 0, 0.095, 0.22, 0.095));
    pivot.add(part(G.sphLow, eq.outfit ? shade(outfitCol, -0.05) : shade(fur, 0.04), 0, -0.25, 0, 0.11, 0.09, 0.11, { smooth: true }));
    body.add(pivot);
    armPivots.push(pivot);
  }
  // short upright two-segment tail that wags
  const tailPivot = new THREE.Group();
  tailPivot.position.set(0, 0.62, -0.23);
  tailPivot.add(part(G.sphLow, fur, 0, 0.07, -0.06, 0.085, 0.14, 0.09, { rx: 0.35, smooth: true }));
  tailPivot.add(part(G.sph, fur, 0, 0.23, -0.1, 0.095, 0.14, 0.095, { smooth: true }));
  body.add(tailPivot);

  // outfit extras
  if (eq.outfit) {
    const oc = eq.outfit.color;
    const sh = eq.outfit.shape;
    if (['dress', 'plaid', 'hanbok', 'blazer'].includes(sh)) {
      const skCol = sh === 'hanbok' ? oc : oc;
      body.add(part(G.cone8, skCol, 0, 0.3, 0, sh === 'hanbok' ? 0.52 : 0.44, 0.6, sh === 'hanbok' ? 0.52 : 0.44));
      if (sh === 'hanbok') body.add(part(G.ico, '#f6efe2', 0, 0.78, 0, 0.34, 0.26, 0.29));
      if (sh === 'plaid') body.add(part(G.box, '#2a2628', 0, 0.66, 0.275, 0.32, 0.28, 0.04));
      if (sh === 'blazer') body.add(part(G.box, '#b8434b', 0, 0.66, 0.285, 0.1, 0.06, 0.04));
    }
    if (sh === 'hoodie' || sh === 'shell') body.add(part(G.ico, shade(oc, -0.12), 0, 1.0, -0.22, 0.38, 0.17, 0.17));
    if (sh === 'happi') body.add(part(G.box, '#ece4cf', 0, 0.42, 0.28, 0.62, 0.1, 0.06));
    if (sh === 'sailor') body.add(part(G.box, '#25305c', 0, 0.84, 0.25, 0.42, 0.15, 0.07));
    if (sh === 'jersey' || sh === 'shell') body.add(part(G.box, '#f4f2ea', 0, 0.7, 0.275, 0.06, 0.4, 0.03));
    if (sh === 'overalls') body.add(part(G.box, oc, 0, 0.64, 0.26, 0.32, 0.28, 0.05));
  }

  // head — a big round Toro head on a small body
  const head = new THREE.Group();
  head.position.set(0, headY, 0.02);
  body.add(head);
  head.add(part(G.sph, fur, 0, 0, 0, 0.88, 0.76, 0.78, { smooth: true, rough: 0.9 }));
  // soft round Toro cheeks (his chubby jowls)
  for (const s of [-1, 1]) head.add(part(G.sph, shade(fur, 0.05), s * 0.58, -0.2, 0.14, 0.26, 0.21, 0.24, { smooth: true, rough: 0.9 }));
  const hidesEars = ['beanie', 'cap', 'bucket'].includes(eq.hat?.shape);
  if (!hidesEars) {
    for (const s of [-1, 1]) {
      head.add(part(G.cone, fur, s * 0.48, 0.66, -0.03, 0.29, 0.64, 0.21, { ry: Math.PI / 4, rz: s * -0.24 }));
      head.add(part(G.cone, '#f4c6b4', s * 0.475, 0.67, 0.1, 0.13, 0.36, 0.09, { ry: Math.PI / 4, rz: s * -0.24 }));
    }
  }
  // thin whiskers
  for (const s of [-1, 1]) {
    head.add(part(G.cyl, '#e2d8c8', s * 0.88, -0.08, 0.34, 0.011, 0.44, 0.011, { rz: Math.PI / 2 + s * 0.16 }));
    head.add(part(G.cyl, '#e2d8c8', s * 0.88, -0.21, 0.31, 0.011, 0.4, 0.011, { rz: Math.PI / 2 + s * 0.02 }));
  }
  // 2D face (sleepy eyes, pink nose, ω mouth and blush)
  const faceMat = new THREE.MeshBasicMaterial({ map: faceTexture(eq.face?.shape), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 });
  const face = new THREE.Mesh(new THREE.PlaneGeometry(1.16, 0.95), faceMat);
  face.position.set(0, -0.03, 0.742);
  face.renderOrder = 2;
  head.add(face);

  // ---- hair
  if (eq.hair) {
    const hc = eq.hair.color, hs = eq.hair.shape;
    head.add(part(G.sph, hc, 0, 0.3, -0.02, 0.9, 0.44, 0.8, { smooth: true }));
    if (hs === 'bob') { head.add(part(G.sph, hc, -0.62, -0.06, -0.02, 0.2, 0.32, 0.34, { smooth: true })); head.add(part(G.sph, hc, 0.62, -0.06, -0.02, 0.2, 0.32, 0.34, { smooth: true })); }
    if (hs === 'twin') { for (const s of [-1, 1]) { head.add(part(G.ico, hc, s * 0.62, -0.3, -0.16, 0.15, 0.34, 0.17)); head.add(part(G.box, '#8fcf8c', s * 0.6, 0.0, -0.14, 0.13, 0.08, 0.13)); } }
    if (hs === 'spiky') { for (const [x, y, z] of [[0, 0.6, 0], [-0.26, 0.56, 0.02], [0.26, 0.56, 0.02], [-0.14, 0.54, -0.26], [0.14, 0.54, -0.26]]) head.add(part(G.cone, hc, x, y, z, 0.14, 0.34, 0.14, { ry: Math.PI / 4 })); }
    if (hs === 'long') { head.add(part(G.ico, hc, 0, -0.36, -0.32, 0.52, 0.75, 0.24)); for (const s of [-1, 1]) head.add(part(G.ico, hc, s * 0.52, -0.18, -0.06, 0.13, 0.42, 0.2)); }
    if (hs === 'buns') { for (const s of [-1, 1]) head.add(part(G.sph, hc, s * 0.38, 0.74, 0, 0.21, 0.21, 0.21, { smooth: true })); }
    if (hs === 'curtains') { for (const s of [-1, 1]) head.add(part(G.box, hc, s * 0.2, 0.3, 0.44, 0.24, 0.28, 0.08, { rz: s * 0.3 })); }
    if (hs === 'messy') { for (const [x, y, z] of [[0, 0.56, 0.06], [-0.32, 0.48, -0.02], [0.32, 0.48, -0.02], [-0.15, 0.5, -0.3]]) head.add(part(G.sph, hc, x, y, z, 0.22, 0.18, 0.22, { smooth: true })); }
  }

  // ---- hat
  if (eq.hat) {
    const hc = eq.hat.color, hs = eq.hat.shape;
    if (hs === 'beanie') { head.add(part(G.sph, '#1c1d22', 0, 0.42, 0, 0.76, 0.42, 0.7, { smooth: true })); head.add(part(G.cyl, '#2a2b32', 0, 0.3, 0, 0.79, 0.16, 0.72)); }
    else if (hs === 'visor') { head.add(part(G.cyl, hc || '#bfe36b', 0, 0.44, 0, 0.72, 0.1, 0.66)); head.add(part(G.box, hc || '#bfe36b', 0, 0.42, 0.6, 0.92, 0.05, 0.4, { rx: 0.14 })); }
    else if (hs === 'bamboo_hat') { head.add(part(G.cone8, '#98b95a', 0, 0.72, 0.02, 1.08, 0.3, 0.96)); head.add(part(G.cyl, '#84a64c', 0, 0.6, 0, 1.26, 0.06, 1.1)); }
    else if (hs === 'cap') { head.add(part(G.sph, hc, 0, 0.44, 0, 0.76, 0.38, 0.68, { smooth: true })); head.add(part(G.box, '#8fc7e8', 0, 0.42, 0.58, 0.92, 0.06, 0.4, { rx: 0.14 })); }
    else if (hs === 'beret') { head.add(part(G.sph, hc || '#1d1c21', 0.08, 0.62, -0.02, 0.74, 0.22, 0.66, { rz: -0.16, smooth: true })); head.add(part(G.octa, hc || '#1d1c21', 0.1, 0.84, -0.02, 0.09, 0.09, 0.09)); }
    else if (hs === 'bucket') { head.add(part(G.cyl, hc, 0, 0.46, 0, 0.68, 0.34, 0.64)); head.add(part(G.cyl, hc, 0, 0.32, 0, 0.92, 0.08, 0.88)); head.add(part(G.cyl, '#8fcf8c', 0, 0.4, 0, 0.71, 0.08, 0.67)); }
    else if (hs === 'bunny') { head.add(part(G.cyl, '#f0ede4', 0, 0.52, 0, 0.76, 0.09, 0.7)); for (const s of [-1, 1]) { head.add(part(G.sph, hc, s * 0.26, 0.98, -0.02, 0.13, 0.42, 0.08, { rz: s * -0.12, smooth: true })); head.add(part(G.sph, '#f3bccb', s * 0.26, 0.94, 0.04, 0.06, 0.28, 0.04, { rz: s * -0.12, smooth: true })); } }
    else if (hs === 'cowboy') { head.add(part(G.cyl, hc, 0, 0.5, 0, 1.04, 0.08, 0.82)); head.add(part(G.cone8, hc, 0, 0.78, 0, 0.5, 0.48, 0.46)); head.add(part(G.cyl, '#f0d486', 0, 0.56, 0, 0.51, 0.07, 0.48)); }
    else if (hs === 'halo') { const halo = part(G.torus, '#bfeef2', 0, 0.94, 0, 0.48, 0.48, 0.48, { rx: Math.PI / 2, rough: 0.1 }); head.add(halo); }
    else if (hs === 'crown') { head.add(part(G.cyl, hc, 0, 0.72, 0, 0.38, 0.16, 0.38)); for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2; head.add(part(G.cone, '#cbc3d6', Math.cos(a) * 0.34, 0.86, Math.sin(a) * 0.34, 0.07, 0.22, 0.07)); head.add(part(G.octa, '#9b7bb8', Math.cos(a) * 0.34, 0.72, Math.sin(a) * 0.34, 0.05, 0.05, 0.05)); } }
  }

  // ---- headphones
  if (eq.headphones) {
    const hc = eq.headphones.color, hs = eq.headphones.shape;
    for (const s of [-1, 1]) {
      head.add(part(G.cyl, hc, s * 0.76, 0.02, 0, 0.17, 0.14, 0.22, { rz: Math.PI / 2 }));
      head.add(part(G.cyl, '#14151a', s * 0.7, 0.02, 0, 0.11, 0.1, 0.16, { rz: Math.PI / 2 }));
    }
    const band = part(G.torus, hc, 0, 0.32, 0, 0.66, 0.66, 0.66, { rx: Math.PI / 2, rz: 0, rough: 0.3 });
    band.rotation.set(Math.PI / 2, 0, 0);
    // torus full ring looks like a headband arc from the front; acceptable at low poly
    head.add(band);
    if (hs === 'cat_hp') for (const s of [-1, 1]) head.add(part(G.cone, hc, s * 0.34, 0.78, 0, 0.13, 0.26, 0.13, { ry: Math.PI / 4 }));
  }

  // ---- accessories
  if (eq.accessory) {
    const ac = eq.accessory.color, as = eq.accessory.shape;
    if (as === 'chain') { const ch = part(G.torus, ac, 0, 0.94, 0.08, 0.3, 0.24, 0.12, { rx: Math.PI / 2.2, rough: 0.2, metal: 0.7 }); body.add(ch); body.add(part(G.octa, '#f2e6b0', 0, 0.68, 0.31, 0.1, 0.12, 0.06)); }
    if (as === 'choker') body.add(part(G.cyl, ac, 0, 1.04, 0, 0.37, 0.07, 0.34));
    if (as === 'scarf') { body.add(part(G.torus, ac, 0, 1.02, 0, 0.36, 0.3, 0.36, { rx: Math.PI / 2 })); body.add(part(G.box, shade(ac, -0.08), 0.3, 0.72, 0.24, 0.14, 0.5, 0.08, { rz: -0.14 })); }
    if (as === 'earrings') for (const s of [-1, 1]) head.add(part(G.octa, ac, s * 0.66, 0.08, 0.16, 0.07, 0.09, 0.05));
    if (as === 'tote') body.add(part(G.box, ac, 0.44, 0.64, 0.17, 0.27, 0.35, 0.14));
    if (as === 'glasses') {
      const gm = new THREE.MeshBasicMaterial({ color: '#2b2b30' });
      for (const s of [-1, 1]) { const ring = new THREE.Mesh(new THREE.TorusGeometry(0.14, 0.025, 6, 14), gm); ring.position.set(s * 0.22, 0.0, 0.64); head.add(ring); }
      head.add(part(G.box, gm, 0, 0.0, 0.64, 0.14, 0.03, 0.03));
    }
    if (as === 'shades') {
      const gm = new THREE.MeshBasicMaterial({ color: '#15161a' });
      for (const s of [-1, 1]) head.add(part(G.box, gm, s * 0.22, 0.0, 0.64, 0.34, 0.2, 0.04));
      head.add(part(G.box, gm, 0, 0.04, 0.64, 0.12, 0.04, 0.04));
    }
  }
  // tote is an accessory shape too (old item) handled above

  // ---- back items
  if (eq.back) {
    const bc = eq.back.color, bs = eq.back.shape;
    if (bs === 'aero_wings') for (const s of [-1, 1]) { body.add(part(G.ico, bc, s * 0.7, 1.2, -0.36, 0.46, 0.24, 0.08, { rz: s * 0.42 })); body.add(part(G.ico, '#dff7fb', s * 0.56, 0.84, -0.36, 0.3, 0.17, 0.07, { rz: s * 0.6 })); }
    if (bs === 'bag') { body.add(part(G.box, bc, 0.44, 0.62, -0.12, 0.34, 0.34, 0.18)); body.add(part(G.box, shade(bc, -0.15), 0.1, 0.8, 0.2, 0.06, 0.44, 0.05, { rz: -0.7 })); }
    if (bs === 'skate') body.add(part(G.box, bc, 0, 1.02, -0.36, 1.1, 0.07, 0.34, { rz: 0.3 }));
    if (bs === 'guitar') { body.add(part(G.ico, bc, -0.2, 0.78, -0.36, 0.28, 0.36, 0.1, { rz: 0.35 })); body.add(part(G.box, '#8a6a4d', 0.24, 1.32, -0.36, 0.1, 0.85, 0.07, { rz: -0.6 })); body.add(part(G.box, '#2c2630', 0.52, 1.72, -0.36, 0.17, 0.2, 0.09, { rz: -0.6 })); }
    if (bs === 'leaf_umbrella') { body.add(part(G.cyl, '#849555', -0.5, 1.1, 0.12, 0.05, 1.9, 0.05)); body.add(part(G.cone8, bc || '#8eae55', -0.48, 2.08, 0.1, 0.62, 0.2, 0.5, { rz: 0.16 })); }
    if (bs === 'stars') { for (const [x, y, z, r] of [[-0.9, 1.9, 0.1, 0.15], [0.95, 1.68, 0.08, 0.12], [-0.78, 0.56, 0.16, 0.1]]) body.add(part(G.octa, bc || '#c9ccd4', x, y, z, r, r, r)); }
  }

  // soft contact shadow under the cat
  const shadow = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 1.2), shadowMat);
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.012;
  shadow.renderOrder = 1;
  root.add(shadow);

  root.scale.setScalar(S * (opts.scale || 1));
  root.userData.body = body;
  root.userData.head = head;
  root.userData.limbs = { arms: armPivots, legs: legPivots, tail: tailPivot };
  return root;
}
function animateCatLimbs(cat, phase, moving, t) {
  const limbs = cat?.userData?.limbs;
  if (!limbs) return;
  const swing = moving ? Math.sin(phase) * 0.62 : Math.sin(t * 1.7) * 0.07;
  limbs.arms[0].rotation.x = swing;
  limbs.arms[1].rotation.x = -swing;
  limbs.legs[0].rotation.x = -swing * 0.8;
  limbs.legs[1].rotation.x = swing * 0.8;
  limbs.tail.rotation.z = Math.sin(t * 2.2 + phase * 0.5) * 0.28;
  limbs.tail.rotation.x = -0.12 + Math.sin(t * 1.3) * 0.08;
}
function shade(hexCol, amt) {
  try {
    const c = new THREE.Color(hexCol);
    const hsl = {}; c.getHSL(hsl);
    c.setHSL(hsl.h, hsl.s, Math.max(0.05, Math.min(0.95, hsl.l + amt)));
    return '#' + c.getHexString();
  } catch { return hexCol; }
}

// ---------------------------------------------------------------- room (interior)

const roomGroup = new THREE.Group();
roomGroup.visible = false;
world.add(roomGroup);
const roomLight = new THREE.PointLight(0xfff0d8, 20, 18, 1.8);
roomLight.position.set(0, 2.3, 1.7);
roomLight.visible = false;
scene.add(roomLight);
let roomShell, roomFurniture, roomCat, roomCatLookKey = '';

function buildRoomShell(theme) {
  if (roomShell) { roomGroup.remove(roomShell); disposeGroup(roomShell); }
  roomShell = new THREE.Group();
  const W = 6.6, D = 6.4, H = 3.15;
  const wall = theme?.wall || '#e9e6dd', wallSh = theme?.wallShade || '#d6d3c8';
  const floor = theme?.floor || '#8fb5a0', floorSh = theme?.floorShade || '#79a08b';
  // floor checker
  for (let ix = 0; ix < 8; ix++) for (let iz = 0; iz < 8; iz++) {
    const tile = new THREE.Mesh(new THREE.BoxGeometry(W / 8, 0.06, D / 8), mat((ix + iz) % 2 === 0 ? floor : floorSh));
    tile.position.set(-W / 2 + (ix + 0.5) * (W / 8), -0.03, -D / 2 + (iz + 0.5) * (D / 8));
    tile.receiveShadow = true; roomShell.add(tile);
  }
  // walls
  const back = part(G.box, wall, 0, H / 2, -D / 2, W, H, 0.16);
  const left = part(G.box, wallSh, -W / 2, H / 2, 0, 0.16, H, D);
  const right = part(G.box, wallSh, W / 2, H / 2, 0, 0.16, H, D);
  const ceiling = part(G.box, '#f7f3ea', 0, H, 0, W + 0.3, 0.16, D + 0.3);
  roomShell.add(back, left, right, ceiling);
  // wainscot strips
  roomShell.add(part(G.box, wallSh, 0, 0.12, -D / 2 + 0.1, W, 0.2, 0.06));
  // window on back wall
  roomShell.add(part(G.box, '#f4f1e8', 1.6, 2.05, -D / 2 + 0.1, 1.9, 1.25, 0.08));
  const skyCanvas = document.createElement('canvas'); skyCanvas.width = 64; skyCanvas.height = 64;
  const sg = skyCanvas.getContext('2d');
  const sgr = sg.createLinearGradient(0, 0, 0, 64);
  sgr.addColorStop(0, '#8fcbe4'); sgr.addColorStop(0.6, '#d5eef2'); sgr.addColorStop(1, '#fdf3da');
  sg.fillStyle = sgr; sg.fillRect(0, 0, 64, 64);
  sg.fillStyle = 'rgba(255,255,255,0.85)';
  for (const [wx, wy, wr] of [[12, 20, 8], [21, 17, 10], [30, 21, 7], [46, 30, 6], [54, 27, 8]]) { sg.beginPath(); sg.arc(wx, wy, wr, 0, Math.PI * 2); sg.fill(); }
  const skyTex = new THREE.CanvasTexture(skyCanvas); skyTex.colorSpace = THREE.SRGBColorSpace;
  const skyMat = new THREE.MeshBasicMaterial({ map: skyTex });
  const win = new THREE.Mesh(new THREE.PlaneGeometry(1.7, 1.05), skyMat);
  win.position.set(1.6, 2.05, -D / 2 + 0.15); roomShell.add(win);
  // round rug and baseboards
  const rug = new THREE.Mesh(new THREE.CircleGeometry(1.55, 36), mat(theme?.rug || '#cfe3d2', { rough: 0.95 }));
  rug.rotation.x = -Math.PI / 2; rug.position.set(0, 0.012, 0.75); rug.receiveShadow = true; roomShell.add(rug);
  const rugRing = new THREE.Mesh(new THREE.RingGeometry(1.2, 1.34, 36), new THREE.MeshBasicMaterial({ color: '#f7f2e2', transparent: true, opacity: 0.75 }));
  rugRing.rotation.x = -Math.PI / 2; rugRing.position.set(0, 0.02, 0.75); roomShell.add(rugRing);
  roomShell.add(part(G.box, wallSh, 0, 0.08, -D / 2 + 0.12, W, 0.14, 0.05, { shadow: false }));
  roomShell.add(part(G.box, wallSh, -W / 2 + 0.12, 0.08, 0, 0.05, 0.14, D, { shadow: false }));
  roomShell.add(part(G.box, wallSh, W / 2 - 0.12, 0.08, 0, 0.05, 0.14, D, { shadow: false }));
  roomShell.add(part(G.box, '#f4f1e8', 1.6, 2.05, -D / 2 + 0.16, 0.07, 1.1, 0.04));
  roomShell.add(part(G.box, '#f4f1e8', 1.6, 2.05, -D / 2 + 0.16, 1.74, 0.07, 0.04));
  // simple skyline blocks on window
  const skyCols = ['#8fa9b8', '#7d99aa', '#a3bcc7', '#6f8c9e'];
  for (let i = 0; i < 6; i++) {
    const bh = 0.25 + ((i * 3) % 4) * 0.1;
    roomShell.add(part(G.box, skyCols[i % 4], 0.9 + i * 0.27, 1.55 + bh / 2, -D / 2 + 0.155, 0.2, bh, 0.02, { shadow: false }));
  }
  // sun rays on wall
  roomShell.add(part(G.box, '#fbf3da', -1.2, 2.2, -D / 2 + 0.1, 0.9, 1.3, 0.03, { shadow: false, opacity: 0.3 }));
  // framed poster
  roomShell.add(part(G.box, '#f2eee4', -1.6, 2.1, -D / 2 + 0.1, 0.8, 0.96, 0.06));
  roomShell.add(part(G.box, '#a8bcae', -1.6, 2.1, -D / 2 + 0.14, 0.62, 0.78, 0.03));
  roomShell.add(part(G.ico, '#eeeae0', -1.6, 2.08, -D / 2 + 0.17, 0.17, 0.15, 0.02));
  roomShell.add(part(G.cone, '#eeeae0', -1.68, 2.24, -D / 2 + 0.17, 0.07, 0.1, 0.04, { ry: Math.PI / 4 }));
  roomShell.add(part(G.cone, '#eeeae0', -1.52, 2.24, -D / 2 + 0.17, 0.07, 0.1, 0.04, { ry: Math.PI / 4 }));
  // pendant lamp
  roomShell.add(part(G.cyl, '#5c6668', 0, H - 0.3, 0.2, 0.02, 0.5, 0.02));
  roomShell.add(part(G.cone8, '#f3e7c6', 0, H - 0.62, 0.2, 0.42, 0.3, 0.42));
  roomShell.add(part(G.icoLow, '#fff3c4', 0, H - 0.76, 0.2, 0.12, 0.1, 0.12, { emissive: 0xfff3c4, ei: 0.8 }));
  roomGroup.add(roomShell);
}

function addRoomFurniture(spot, g) {
  const wood = '#c39a72', woodD = '#9a7654';
  const P = (geo, c, x, y, z, sx, sy, sz, o) => g.add(part(geo, c, x, y, z, sx, sy, sz, o));
  switch (spot) {
    case 'desk':
      P(G.box, wood, -1.25, 0.72, -2.08, 1.55, 0.09, 0.72);
      for (const dx of [-0.68, 0.68]) for (const dz of [-0.28, 0.28]) P(G.box, woodD, -1.25 + dx, 0.36, -2.08 + dz, 0.08, 0.72, 0.08);
      P(G.box, '#ded8c6', -1.43, 1.12, -2.13, 0.66, 0.54, 0.5); P(G.box, '#9fd9b5', -1.43, 1.12, -1.86, 0.5, 0.38, 0.04);
      P(G.box, '#e6e0d0', -0.97, 0.82, -1.92, 0.36, 0.05, 0.18); P(G.box, '#ef8f6a', -0.73, 0.92, -2.18, 0.14, 0.28, 0.22);
      break;
    case 'shelf':
      for (const dx of [-0.62, 0.62]) P(G.box, woodD, 0.55 + dx, 0.75, -2.62, 0.07, 1.5, 0.36);
      for (const y of [0.05, 0.5, 0.95, 1.4]) P(G.box, wood, 0.55, y, -2.62, 1.31, 0.06, 0.4);
      ['#d56a6a', '#e0b84f', '#6ea6c9', '#8fbf68', '#b88bc9', '#e08a55'].forEach((c, i) => { for (let s = 0; s < 3; s++) P(G.box, c, 0.05 + i * 0.18, 0.23 + s * 0.45, -2.57, 0.13, 0.26, 0.24); });
      break;
    case 'tank':
      P(G.box, woodD, 1.9, 0.35, -1.55, 1.05, 0.7, 0.6); P(G.box, '#bfe3e8', 1.9, 1.02, -1.55, 1.08, 0.64, 0.64); P(G.box, '#7b8a90', 1.9, 1.36, -1.55, 1.14, 0.08, 0.7);
      P(G.box, '#f08a4b', 1.65, 1.0, -1.49, 0.2, 0.12, 0.12); P(G.box, '#f2b34b', 2.1, 0.86, -1.5, 0.16, 0.1, 0.1);
      break;
    case 'arcade':
      P(G.box, '#2a355f', -2.32, 0.85, -0.82, 0.78, 1.7, 0.72); P(G.box, '#8fe0c2', -2.32, 1.22, -0.45, 0.62, 0.46, 0.04);
      P(G.box, '#46609a', -2.32, 0.98, -0.36, 0.72, 0.07, 0.24); P(G.box, '#f0c84f', -2.32, 1.55, -0.8, 0.8, 0.26, 0.76);
      break;
    case 'plant':
      P(G.cyl, '#b97652', 2.45, 0.21, -0.25, 0.24, 0.42, 0.24); for (const [dx, dy, dz, rz] of [[-0.12, 0.85, 0, -0.5], [0.14, 0.92, 0.02, 0.55], [0, 1.12, -0.04, 0.05]]) g.add(part(G.ico, '#5f9a61', 2.45 + dx, dy, -0.25 + dz, 0.3, 0.2, 0.08, { rz }));
      break;
    case 'bed':
      P(G.box, wood, 1.7, 0.16, 0.95, 1.75, 0.3, 1.0); P(G.box, '#efe7d3', 1.7, 0.4, 0.95, 1.65, 0.2, 0.92);
      P(G.box, '#dfe7cf', 1.28, 0.56, 0.95, 0.7, 0.36, 0.86); P(G.box, '#f8f4ea', 1.2, 0.96, 0.75, 0.2, 0.16, 0.3);
      P(G.box, '#b9dcc8', 1.95, 0.52, 0.95, 1.0, 0.08, 0.94);
      break;
    case 'cat_tree':
      P(G.box, '#d8c6a6', -2.45, 0.08, 1.05, 0.8, 0.16, 0.7); P(G.box, '#cbb592', -2.45, 0.6, 1.05, 0.16, 1.0, 0.16);
      P(G.box, '#e2d2b4', -2.55, 1.05, 1.05, 0.62, 0.1, 0.52); P(G.box, '#e7d9bd', -2.27, 0.6, 1.15, 0.36, 0.08, 0.34);
      break;
    case 'beanbag':
      P(G.ico, '#a9c46c', 0.95, 0.32, 1.9, 0.6, 0.36, 0.54); P(G.ico, '#b9d27c', 0.95, 0.5, 1.92, 0.4, 0.2, 0.36);
      break;
    case 'fridge':
      P(G.box, '#eef0ee', -0.5, 0.48, -2.62, 0.62, 0.96, 0.55); P(G.box, '#c5c9c7', -0.5, 0.82, -2.33, 0.5, 0.03, 0.03); P(G.octa, '#e6a25a', -0.65, 0.6, -2.32, 0.07, 0.07, 0.03);
      break;
    case 'tv':
      P(G.box, woodD, -2.42, 0.3, -2.1, 0.62, 0.6, 1.0); P(G.box, '#c9c7c1', -2.3, 0.98, -2.1, 0.52, 0.74, 1.06); P(G.box, '#9ec9d6', -2.02, 0.98, -2.1, 0.04, 0.56, 0.86);
      break;
    case 'lamp':
      P(G.cyl, '#5a5a58', 2.55, 0.03, 1.9, 0.2, 0.06, 0.2); P(G.box, '#6f6f6a', 2.55, 0.95, 1.9, 0.05, 1.8, 0.05); P(G.cone8, '#f4e8c8', 2.55, 1.9, 1.9, 0.4, 0.36, 0.4);
      break;
    case 'sofa':
      P(G.box, '#f3f1e9', 1.72, 0.24, -0.42, 1.55, 0.36, 0.72); P(G.box, '#e6e3d8', 1.72, 0.66, -0.72, 1.55, 0.62, 0.2);
      for (const s of [-1, 1]) { P(G.box, '#e9e6db', 1.72 + s * 0.72, 0.42, -0.42, 0.18, 0.5, 0.74); P(G.box, '#faf8f2', 1.72 + s * 0.38, 0.46, -0.4, 0.62, 0.14, 0.62); P(G.box, s < 0 ? '#b9dcc8' : '#f2c6d4', 1.72 + s * 0.38, 0.72, -0.6, 0.58, 0.46, 0.16, { rx: -0.14 }); }
      break;
    case 'kitchen':
      P(G.box, '#cfe6da', -1.42, 0.46, -2.52, 1.7, 0.84, 0.62); P(G.box, '#f3efe4', -1.42, 0.9, -2.52, 1.76, 0.07, 0.68);
      P(G.box, '#b9d6c8', -1.84, 0.5, -2.2, 0.62, 0.68, 0.04); P(G.box, '#b9d6c8', -1.04, 0.5, -2.2, 0.62, 0.68, 0.04);
      P(G.box, '#e8e4da', -1.72, 1.06, -2.54, 0.28, 0.3, 0.26); P(G.cyl, '#8a9aa0', -1.72, 1.24, -2.54, 0.08, 0.1, 0.08);
      P(G.cyl, '#f4f1e8', -1.12, 0.97, -2.48, 0.16, 0.09, 0.2); P(G.octa, '#ef9a52', -1.2, 1.06, -2.48, 0.08, 0.08, 0.08); P(G.octa, '#d8574f', -1.02, 1.06, -2.46, 0.075, 0.075, 0.075);
      P(G.box, '#e9e4d6', -1.32, 2.0, -2.56, 1.5, 0.5, 0.5); P(G.box, '#b9d6c8', -1.32, 2.0, -2.3, 0.68, 0.4, 0.04);
      break;
    case 'plush':
      [[-0.9, 0.2, '#f5f3ee'], [-0.52, 0.3, '#efe3c8'], [-0.14, 0.24, '#f3d9d6'], [0.2, 0.2, '#d5ead8']].forEach(([x, r, c]) => {
        P(G.ico, c, x, r * 0.85, 1.8, r, r * 0.9, r);
        for (const s of [-1, 1]) P(G.cone, c, x + s * r * 0.55, r * 1.6, 1.8, r * 0.3, r * 0.5, r * 0.3, { ry: Math.PI / 4 });
      });
      break;
    case 'pc':
      P(G.box, '#d9dde2', 1.5, 0.72, -2.08, 1.55, 0.09, 0.72);
      for (const dx of [-0.68, 0.68]) for (const dz of [-0.28, 0.28]) P(G.box, '#9aa6b2', 1.5 + dx, 0.36, -2.08 + dz, 0.08, 0.72, 0.08);
      P(G.box, '#2b3340', 2.0, 1.16, -2.12, 0.3, 0.82, 0.44); P(G.box, '#7fe3ea', 2.0, 1.16, -1.89, 0.2, 0.62, 0.03, { emissive: 0x7fe3ea, ei: 0.5 });
      P(G.box, '#27303b', 1.3, 1.18, -2.1, 1.04, 0.54, 0.06); P(G.box, '#9fdff0', 1.3, 1.18, -2.06, 0.94, 0.44, 0.02, { emissive: 0x9fdff0, ei: 0.4 });
      P(G.box, '#e8ecf0', 1.3, 0.82, -1.92, 0.86, 0.05, 0.22); P(G.ico, '#b9a2de', 0.78, 1.04, -1.9, 0.08, 0.3, 0.08);
      break;
    case 'jukebox':
      P(G.box, '#c9a069', 2.35, 0.82, -2.05, 0.86, 1.64, 0.62); P(G.ico, '#e8c58f', 2.35, 1.72, -2.05, 0.45, 0.3, 0.34);
      P(G.ico, '#f6e6b8', 2.35, 0.95, -1.73, 0.3, 0.5, 0.06); P(G.box, '#5a4a3c', 2.35, 0.55, -1.72, 0.24, 0.44, 0.05);
      break;
    case 'vanity':
      P(G.box, '#f3efe6', -2.3, 0.64, 1.85, 1.15, 0.08, 0.56); P(G.box, '#e9dfd2', -2.3, 0.32, 1.85, 1.0, 0.56, 0.46);
      P(G.ico, '#cfe8f2', -2.3, 1.28, 1.69, 0.46, 0.5, 0.08); P(G.cyl, '#f2a9c4', -2.62, 0.72, 1.93, 0.07, 0.1, 0.07);
      break;
    default: break;
  }
}

function disposeGroup(g) {
  g.traverse((o) => { if (o.isMesh && o.geometry && ![G.box, G.ico, G.icoLow, G.cyl, G.cyl6, G.cone, G.cone8, G.octa, G.torus, G.plane].includes(o.geometry)) o.geometry.dispose(); });
}

function buildRoomFurniture() {
  if (roomFurniture) { roomGroup.remove(roomFurniture); disposeGroup(roomFurniture); }
  roomFurniture = new THREE.Group();
  const office = state.me?.user?.office;
  const keys = office?.furniture || [];
  const spots = new Set();
  for (const k of keys) {
    const it = itemByKey(k);
    if (it?.shape) spots.add(it.shape);
  }
  const tier = office?.tier ?? 0;
  if (tier >= 5) { spots.add('sofa'); spots.add('kitchen'); }
  for (const spot of spots) addRoomFurniture(spot, roomFurniture);
  roomGroup.add(roomFurniture);
}

function refreshRoom() {
  const office = state.me?.user?.office;
  const theme = state.catalog?.themes.find((t) => t.id === office?.wall) || state.catalog?.themes[0];
  buildRoomShell(theme);
  buildRoomFurniture();
  // remove old room cat
  if (roomCat) { roomGroup.remove(roomCat); roomCat = null; }
  const look = currentLook();
  roomCat = buildCatModel(look);
  roomCat.position.set(0, 0.02, 0.55);
  roomCat.rotation.y = Math.PI; // face camera (camera looks from +z; cat built facing +z, so keep facing camera)
  roomCat.rotation.y = 0;
  roomCat.userData.walkPhase = 0;
  roomGroup.add(roomCat);
}

// ---------------------------------------------------------------- player state

const player = {
  pos: new THREE.Vector3(17.8, 0, -8.0),
  facing: Math.PI / 2,
  cat: null,
  catRoom: null,
  walkPhase: 0,
  moving: false,
};

function rebuildPlayerCat() {
  if (player.cat) { world.remove(player.cat); }
  const look = currentLook();
  player.cat = buildCatModel(look);
  player.cat.position.copy(player.pos);
  player.cat.rotation.y = player.facing;
  world.add(player.cat);
  if (roomCat) { roomGroup.remove(roomCat); }
  roomCat = buildCatModel(look);
  roomCat.position.set(0, 0.02, 0.55);
  roomCat.userData.walkPhase = 0;
  roomGroup.add(roomCat);
}

function collides(x, z) {
  if (Math.abs(x) > 67.5 || Math.abs(z) > 67.5) return true;
  const PAD = 0.42;
  for (const c of colliders) {
    const dx = x - c.x, dz = z - c.z;
    let lx = dx, lz = dz;
    if (c.ry) {
      const cs = Math.cos(c.ry), sn = Math.sin(c.ry);
      lx = dx * cs - dz * sn;
      lz = dx * sn + dz * cs;
    }
    if (Math.abs(lx) < c.hw + PAD && Math.abs(lz) < c.hd + PAD) return true;
  }
  return false;
}

function cameraBlocked(x, y, z) {
  // keep the follow camera out of buildings (colliders carry a roof height)
  if (Math.abs(x) > 95 || Math.abs(z) > 95) return true;
  const PAD = 0.35;
  for (const c of colliders) {
    if (y > c.hy) continue;
    const dx = x - c.x, dz = z - c.z;
    let lx = dx, lz = dz;
    if (c.ry) {
      const cs = Math.cos(c.ry), sn = Math.sin(c.ry);
      lx = dx * cs - dz * sn;
      lz = dx * sn + dz * cs;
    }
    if (Math.abs(lx) < c.hw + PAD && Math.abs(lz) < c.hd + PAD) return true;
  }
  return false;
}

const doorPos = new THREE.Vector3(21.5, 0, -8.0); // on the City Hall sidewalk (main avenue, north side)
let doorBeacon;
function addDoorBeacon() {
  doorBeacon = new THREE.Group();
  const ring = new THREE.Mesh(new THREE.TorusGeometry(1.15, 0.07, 8, 30), new THREE.MeshBasicMaterial({ color: 0x7fe0b0 }));
  ring.rotation.x = Math.PI / 2; ring.position.y = 0.2; doorBeacon.add(ring);
  const glow = new THREE.Mesh(new THREE.CircleGeometry(1.15, 30), new THREE.MeshBasicMaterial({ color: 0xa9f0cf, transparent: true, opacity: 0.35 }));
  glow.rotation.x = -Math.PI / 2; glow.position.y = 0.12; doorBeacon.add(glow);
  const arch = new THREE.Mesh(new THREE.TorusGeometry(0.85, 0.1, 8, 16, Math.PI), new THREE.MeshStandardMaterial({ color: 0x4fc47e, flatShading: true, emissive: 0x1f7a4a, emissiveIntensity: 0.4 }));
  arch.position.y = 0.4; doorBeacon.add(arch);
  const sign = makeTextSprite('YOUR ROOM', '#2d7a55', '#ffffff');
  sign.position.set(0, 2.5, 0); sign.scale.set(2.6, 0.9, 1);
  doorBeacon.add(sign);
  doorBeacon.position.copy(doorPos);
  cityGroup.add(doorBeacon);
}
function makeGlowTexture() {
  const c = document.createElement('canvas'); c.width = 128; c.height = 128;
  const g = c.getContext('2d');
  const gr = g.createRadialGradient(64, 64, 2, 64, 64, 64);
  gr.addColorStop(0, 'rgba(233,255,240,0.9)');
  gr.addColorStop(0.45, 'rgba(190,250,212,0.35)');
  gr.addColorStop(1, 'rgba(190,250,212,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
function makeSparkTexture() {
  const c = document.createElement('canvas'); c.width = 64; c.height = 64;
  const g = c.getContext('2d');
  const gr = g.createRadialGradient(32, 32, 1, 32, 32, 32);
  gr.addColorStop(0, 'rgba(255,255,240,1)');
  gr.addColorStop(0.3, 'rgba(255,244,190,0.8)');
  gr.addColorStop(1, 'rgba(255,244,190,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
  g.fillStyle = 'rgba(255,255,250,0.95)';
  g.beginPath();
  g.moveTo(32, 2); g.quadraticCurveTo(36, 28, 62, 32); g.quadraticCurveTo(36, 36, 32, 62);
  g.quadraticCurveTo(28, 36, 2, 32); g.quadraticCurveTo(28, 28, 32, 2);
  g.fill();
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
function makeTextSprite(text, bg, fg) {
  const c = document.createElement('canvas'); c.width = 512; c.height = 160;
  const g = c.getContext('2d');
  g.fillStyle = bg; g.beginPath(); g.roundRect(16, 24, 480, 112, 40); g.fill();
  g.fillStyle = 'rgba(255,255,255,0.3)'; g.beginPath(); g.roundRect(26, 32, 460, 32, 18); g.fill();
  g.fillStyle = fg; g.font = '700 56px Silkscreen, "Courier New", monospace'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText(text, 256, 84);
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false }));
  return sp;
}

// ---------------------------------------------------------------- town cats, talk and digicam photo

function addNpcs() {
  const wear = (slot, n = 0) => {
    const list = (state.catalog?.wearables || []).filter((i) => i.slot === slot);
    return list.length ? list[n % list.length].key : null;
  };
  const defs = [
    { name: 'Mochi', fur: 'cream', scale: 0.95, a: [12.5, -7.2], b: [31.0, -7.2], lines: [
      'City Hall keeps the town records. Its clock tower has run since the first clover grew here.',
      'The green arch in front of City Hall is the door to your own room. Press E next to it.',
      'The tower on the south-east corner is called Clover Tower. At night its star spins slow and gold.',
    ] },
    { name: 'Biscuit', fur: 'butter', scale: 1.04, a: [12.5, 8.0], b: [31.0, 8.0], wear: { hat: 0 }, lines: [
      'This is Shibuya block. Clover Cafe, Pixel Arcade and Wardrobe sit side by side on the main avenue.',
      'The round silver tower in the middle is our 109. Every floor sells something you did not know you needed.',
      'Karaoke on the back street is loud until late. I do not mind. I am a cat.',
    ] },
    { name: 'Soba', fur: 'ash', scale: 0.98, a: [-31.0, -8.0], b: [-12.5, -8.0], wear: { headphones: 0 }, lines: [
      'Akihabara block: cameras, games, manga and every cable ever made. Start at Y2K Mart.',
      'The blue GAME TOWER has signs stacked up its side. It hums when the neon kicks in.',
      'Bring a photo camera. Press P and the whole city turns into a postcard.',
    ] },
    { name: 'Pepper', fur: 'mochi', scale: 0.92, a: [-31.0, 8.0], b: [-12.5, 8.0], wear: { accessory: 0 }, lines: [
      'Chinatown block smells like tea and dumplings. Look for the red lanterns and the gold plaques.',
      'The pagoda in the middle of the block has four roofs and a gold spire. No, you cannot climb it.',
      'Five clovers is a coffee. Ten clovers is a coffee and a cookie. That is the whole economy, really.',
    ] },
    { name: 'Udon', fur: 'sky', scale: 1.0, a: [8.0, 12.5], b: [8.0, 31.0], wear: { hat: 1 }, lines: [
      'The side avenues at the edge carry the cars. The main avenues in the middle stay calm for walkers.',
      'Vending machines glow all along the sidewalk. They are brighter than some of the shops.',
      'Look up at the traffic lights. Four on every corner. It is a lot of lights for a small city.',
    ] },
    { name: 'Tofu', fur: 'white', scale: 0.9, a: [-8.0, -31.0], b: [-8.0, -12.5], wear: { accessory: 1 }, lines: [
      'The pond park is up north past City Hall. Cross the red bridge and the ducks will judge you.',
      'A pink pavilion stands by the pond. Cherry trees drop petals right on the roof.',
      'My cousin works at the zoo. Wait, we do not have a zoo. She works at the bakery.',
    ] },
    { name: 'Yuzu', fur: 'lavender', scale: 0.96, a: [13.0, -62.6], b: [30.4, -62.6], lines: [
      'Welcome to Clover Park. The pond is older than the city grid, or so the ducks say.',
      'The bridge is steep in the middle. Hold W and you will get over it.',
      'The mansion is south-west past the wall. The gates are open if you are polite.',
    ] },
    { name: 'Mikan', fur: 'cocoa', scale: 1.02, a: [35.0, 12.5], b: [35.0, 31.0], wear: { hat: 2 }, lines: [
      'Side avenue 42 loops all the way around the city. Cars circle it both ways.',
      'The outer ring is full of flats and towers. Clover Tower is the tallest, south-east corner.',
      'If you get lost, check the map in the top-right corner. It shows your cat too.',
    ] },
  ];
  const furs = new Set((state.catalog?.furs || []).map((f) => f.id));
  const r = rng(777);
  for (const d of defs) {
    const fur = furs.has(d.fur) ? d.fur : 'white';
    const equipped = {};
    if (d.wear) for (const slot of Object.keys(d.wear)) { const key = wear(slot, d.wear[slot]); if (key) equipped[slot] = key; }
    const cat = buildCatModel({ fur, equipped }, { scale: d.scale });
    const label = makeTextSprite(d.name.toUpperCase(), '#2d7a55', '#ffffff');
    label.position.set(0, 2.75, 0);
    label.scale.set(1.5, 0.46, 1);
    cat.add(label);
    cat.position.set(d.a[0], 0.02, d.a[1]);
    world.add(cat);
    npcs.push({ cat, a: d.a, b: d.b, t: r(), dir: r() < 0.5 ? 1 : -1, speed: 1.35 + npcs.length * 0.08, phase: r() *6, lines: d.lines, li: 0, name: d.name });
  }
}

function nearestNpc() {
  let best = null, bd = 2.8;
  for (const n of npcs) {
    const d = Math.hypot(n.cat.position.x - player.pos.x, n.cat.position.z - player.pos.z);
    if (d < bd) { bd = d; best = n; }
  }
  return best;
}

function interact() {
  if (state.catInRoom) { setMode('explore'); return; }
  // the room arch wins over a walking cat so the door always works
  if (Math.hypot(player.pos.x - doorPos.x, player.pos.z - doorPos.z) < 1.5) { setMode('room'); return; }
  const npc = nearestNpc();
  if (npc) { toast(`${npc.name}: ${npc.lines[npc.li++ % npc.lines.length]}`, 3600); return; }
  if (Math.hypot(player.pos.x - doorPos.x, player.pos.z - doorPos.z) < 3.0) { setMode('room'); return; }
  toast('Walk up to a cat and press E to chat, or find the green "YOUR ROOM" arch in front of City Hall (north side of the main avenue).', 2600);
}

async function claimClover() {
  if (!state.me?.user) {
    updateCloverDisplay();
    if (state.localPicked === 1 || state.localPicked % 4 === 0) toast(`🍀 Clover picked! You have ${state.localPicked}. Link Discord (run \`link\`) to earn 5 coins for each one.`, 2600);
    return;
  }
  const res = await api('/api/world/pickup', {});
  if (res.ok && res.data.ok) {
    applyMe(res.data);
    toast(`🍀 +${res.data.reward} coins — clover collected!`, 1800);
  } else if (res.status === 429) {
    toast(res.data.error || 'That clover is still growing. Wait a moment.', 2200);
  } else {
    toast(res.data.error || 'Could not save that clover. Check your link and try again.', 2400);
  }
}

function takePhoto() {
  const cw = renderer.domElement.width, ch = renderer.domElement.height;
  if (!cw || !ch) return;
  const W = 1280, H = Math.max(1, Math.round((W * ch) / cw));
  const out = document.createElement('canvas');
  out.width = W; out.height = H;
  const g = out.getContext('2d');
  g.drawImage(renderer.domElement, 0, 0, W, H);
  // vignette frame + Y2K digicam readout
  g.strokeStyle = 'rgba(24,32,29,0.85)'; g.lineWidth = 16; g.strokeRect(8, 8, W - 16, H - 16);
  g.strokeStyle = 'rgba(255,255,255,0.85)'; g.lineWidth = 4;
  const m = 40, L = 46;
  for (const [x, y, sx, sy] of [[m, m, 1, 1], [W - m, m, -1, 1], [m, H - m, 1, -1], [W - m, H - m, -1, -1]]) {
    g.beginPath(); g.moveTo(x + sx * L, y); g.lineTo(x, y); g.lineTo(x, y + sy * L); g.stroke();
  }
  g.font = '700 26px Silkscreen, "Courier New", monospace';
  g.textBaseline = 'top'; g.textAlign = 'left';
  g.fillStyle = '#e0554f'; g.beginPath(); g.arc(m + 12, m + 13, 9, 0, Math.PI * 2); g.fill();
  g.fillStyle = '#fbf6e6'; g.fillText('REC', m + 30, m);
  g.textAlign = 'right'; g.fillText('SP 1600 ISO', W - m, m);
  const now = new Date();
  const p2 = (n) => String(n).padStart(2, '0');
  g.textBaseline = 'bottom';
  g.fillStyle = '#f6e7a8';
  g.fillText(`${p2(now.getMonth() + 1)} ${p2(now.getDate())} ${now.getFullYear()} ${p2(now.getHours())}:${p2(now.getMinutes())}`, W - m, H - m);
  g.textAlign = 'left'; g.fillStyle = 'rgba(250,246,232,0.85)'; g.fillText('CLOVER WORLD', m, H - m);
  const a = document.createElement('a');
  a.download = `clover-world-${now.getFullYear()}${p2(now.getMonth() + 1)}${p2(now.getDate())}-${p2(now.getHours())}${p2(now.getMinutes())}.png`;
  a.href = out.toDataURL('image/png');
  a.click();
  toast('📸 Digicam photo saved to your downloads.', 2400);
}

// ---------------------------------------------------------------- movement + modes

function setDrawer(open) {
  if (!shell) return;
  shell.classList.toggle('side-open', !!open);
  const btn = $('#sideToggle');
  if (btn) btn.setAttribute('aria-expanded', open ? 'true' : 'false');
}
function toggleDrawer() {
  const open = !shell?.classList.contains('side-open');
  setDrawer(open);
  if (open) renderSide();
}
function toggleFullscreen() {
  if (document.fullscreenElement) document.exitFullscreen?.().catch(() => {});
  else document.documentElement.requestFullscreen?.().catch(() => {});
}

function setMode(mode) {
  state.mode = mode;
  document.querySelectorAll('.wtab').forEach((b) => b.classList.toggle('is-on', b.dataset.mode === mode));
  setDrawer(mode !== 'explore');
  if (mode === 'room') {
    enterRoom();
  } else if (state.catInRoom) {
    leaveRoom();
  }
  renderSide();
  updateHint();
}

function enterRoom() {
  state.catInRoom = true;
  cityGroup.visible = false;
  roomGroup.visible = true;
  roomLight.visible = true;
  if (player.cat) player.cat.visible = false;
  refreshRoom();
  renderer.shadowMap.needsUpdate = true;
  toast('Welcome home! Walk around your room with WASD.', 2400);
}
function leaveRoom() {
  state.catInRoom = false;
  cityGroup.visible = true;
  roomGroup.visible = false;
  roomLight.visible = false;
  if (player.cat) player.cat.visible = true;
}

function updateHint() {
  if (!hintEl) return;
  if (state.mode === 'room' || state.catInRoom) {
    hintEl.innerHTML = 'This is your room. Change the theme and place furniture on the right. <kbd>E</kbd> or the Explore tab goes back outside.';
  } else if (state.mode === 'dress') {
    hintEl.innerHTML = 'Pick a slot and an item on the right. Your cat updates live and saves to Discord.';
  } else if (state.mode === 'shop') {
    hintEl.innerHTML = 'Spend your clovers on new clothes and furniture. Everything you buy shows up in the Dress and Room tabs.';
  } else {
    const nearDoor = Math.hypot(player.pos.x - doorPos.x, player.pos.z - doorPos.z) < 3.0;
    hintEl.innerHTML = nearDoor
      ? '<b>You are at your front door.</b> Press <kbd>E</kbd> to go inside your room.'
      : '<kbd>WASD</kbd> walk · drag to look · walk through clovers for 🍀 · <kbd>E</kbd> talks to cats / enters your room at City Hall · <kbd>P</kbd> takes a digicam photo.';
  }
}

function onKey(e) {
  const tag = (e.target?.tagName || '').toLowerCase();
  if (tag === 'input' || tag === 'textarea') return;
  const k = e.key.toLowerCase();
  if (k === 'escape') { setDrawer(false); return; }
  if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(k)) e.preventDefault();
  state.keys.add(k);
  if (k === 'p' && !e.repeat) { state.wantPhoto = true; return; }
  if ((k === 'e' || k === 'enter') && !e.repeat) interact();
}
function onKeyUp(e) { state.keys.delete(e.key.toLowerCase()); }

// pointer orbit
let dragging = false, lastX = 0, lastY = 0, moved = 0;
canvas.addEventListener('pointerdown', (e) => { dragging = true; moved = 0; lastX = e.clientX; lastY = e.clientY; canvas.setPointerCapture(e.pointerId); });
canvas.addEventListener('pointermove', (e) => {
  if (!dragging) return;
  const dx = e.clientX - lastX, dy = e.clientY - lastY;
  lastX = e.clientX; lastY = e.clientY; moved += Math.abs(dx) + Math.abs(dy);
  state.dragYaw -= dx * 0.006;
  state.dragPitch = Math.max(-0.25, Math.min(0.55, state.dragPitch + dy * 0.004));
});
canvas.addEventListener('pointerup', (e) => { dragging = false; try { canvas.releasePointerCapture(e.pointerId); } catch { /* */ } });
canvas.addEventListener('wheel', (e) => { e.preventDefault(); state.dist = Math.max(4.5, Math.min(24, state.dist + Math.sign(e.deltaY) * 0.9)); }, { passive: false });

// dpad buttons
function bindDpad() {
  document.querySelectorAll('#dpad [data-dir]').forEach((btn) => {
    const dir = btn.dataset.dir;
    const on = (e) => { e.preventDefault(); state.dpad[dir] = true; btn.classList.add('is-down'); };
    const off = () => { state.dpad[dir] = false; btn.classList.remove('is-down'); };
    btn.addEventListener('pointerdown', on);
    btn.addEventListener('pointerup', off);
    btn.addEventListener('pointerleave', off);
    btn.addEventListener('pointercancel', off);
  });
  const act = $('#dpadAct');
  act.addEventListener('click', () => interact());
}

// ---------------------------------------------------------------- main loop

const clock = new THREE.Clock();
let camYaw = 0;
let miniAcc = 0;
function drawMini() {
  const c = $('#minimap');
  if (!c) return;
  const g = c.getContext('2d');
  const S = c.width, R = 70, U = S / (2 * R);
  const X = (x) => ((x + R) / (2 * R)) * S, Y = (z) => ((z + R) / (2 * R)) * S;
  g.clearRect(0, 0, S, S);
  g.save();
  g.beginPath();
  const rr = S * 0.09;
  g.moveTo(rr, 0); g.arcTo(S, 0, S, S, rr); g.arcTo(S, S, 0, S, rr); g.arcTo(0, S, 0, 0, rr); g.arcTo(0, 0, S, 0, rr); g.closePath();
  g.clip();
  g.fillStyle = '#274b40'; g.fillRect(0, 0, S, S);
  const st = window.__cloverCityStats || {};
  if (st.park) {
    const [x0, z0, x1, z1] = st.park;
    g.fillStyle = '#4f9a72'; g.fillRect(X(x0), Y(z0), (x1 - x0) * U, (z1 - z0) * U);
    if (st.pond) { const [px, pz, rx, rz] = st.pond; g.fillStyle = '#7fd0e2'; g.beginPath(); g.ellipse(X(px), Y(pz), rx * U, rz * U, 0, 0, Math.PI * 2); g.fill(); }
  }
  for (const [x0, z0, x1, z1] of (st.blocks || [])) { g.fillStyle = '#3d7060'; g.fillRect(X(x0), Y(z0), (x1 - x0) * U, (z1 - z0) * U); }
  g.fillStyle = '#e9e2cf';
  for (const c2 of [-42, 0, 42]) {
    const hw = c2 === 0 ? 6 : 5;
    g.fillRect(X(c2 - hw), 0, 2 * hw * U, S);
    g.fillRect(0, Y(c2 - hw), S, 2 * hw * U);
  }
  for (const [lx, lz, col] of (st.landmarks || [])) {
    g.fillStyle = col; g.beginPath(); g.arc(X(lx), Y(lz), U * 1.8, 0, Math.PI * 2); g.fill();
    g.strokeStyle = 'rgba(20,44,38,0.85)'; g.lineWidth = 3; g.stroke();
  }
  if (st.door) { g.fillStyle = '#7ff0b8'; g.beginPath(); g.arc(X(st.door[0]), Y(st.door[1]), U * 1.6, 0, Math.PI * 2); g.fill(); }
  g.fillStyle = '#8fe6a8';
  for (const p of pickups) { if (!p.visible) continue; g.beginPath(); g.arc(X(p.position.x), Y(p.position.z), U * 0.8, 0, Math.PI * 2); g.fill(); }
  g.fillStyle = '#fff3d6';
  for (const n of npcs) { g.beginPath(); g.arc(X(n.cat.position.x), Y(n.cat.position.z), U * 0.95, 0, Math.PI * 2); g.fill(); }
  g.save();
  g.translate(X(player.pos.x), Y(player.pos.z));
  g.rotate(Math.PI - player.facing);
  g.fillStyle = '#ffffff'; g.strokeStyle = '#1c3a32'; g.lineWidth = 3;
  g.beginPath(); g.moveTo(0, -U * 3.6); g.lineTo(U * 2.3, U * 2.5); g.lineTo(0, U * 1.1); g.lineTo(-U * 2.3, U * 2.5); g.closePath(); g.fill(); g.stroke();
  g.restore();
  g.fillStyle = '#ffe08f'; g.font = `700 ${Math.round(S * 0.075)}px Silkscreen, monospace`; g.textAlign = 'center'; g.textBaseline = 'top';
  g.fillText('N', S / 2, S * 0.03);
  g.restore();
}
function tick() {
  const dt = Math.min(0.05, clock.getDelta());
  const t = clock.elapsedTime;

  // floating bubbles
  for (const b of bubbles) {
    const u = b.userData;
    b.position.y = u.baseY + Math.sin(t * u.speed + u.phase) * 0.9;
    b.position.x += Math.sin(t * 0.25 + u.phase) * dt * u.drift;
  }
  // drifting clouds, fountain spouts and canal shimmer
  for (const cl of clouds) {
    cl.position.x += cl.userData.speed * dt;
    if (cl.position.x > cl.userData.baseX + 90) cl.position.x = cl.userData.baseX - 90;
  }
  if (fountainGroup?.userData?.spouts) {
    fountainGroup.userData.spouts.forEach((sp, i) => {
      sp.position.y = 2.1 + Math.sin(t * 3.4 + i * 1.7) * 0.12;
      sp.rotation.y += dt * 1.4;
    });
  }
  if (waterMesh) waterMesh.position.y = (waterMesh.userData.baseY ?? 0.035) + Math.sin(t * 1.3) * 0.012;
  // clover pickups spin/bob with a soft pulse
  for (const p of pickups) {
    if (!p.visible) { if (t > p.userData.respawnAt) { p.visible = true; p.userData.active = true; } continue; }
    p.rotation.y += dt * 1.6;
    p.position.y = 1.02 + Math.sin(t * 2.2 + p.userData.phase) * 0.14;
    const pulse = 1 + Math.sin(t * 3 + p.userData.phase) * 0.06;
    p.scale.set(pulse, pulse, pulse);
  }
  // sparkle particles
  for (const s of sparklePool) {
    if (!s.visible) continue;
    const u = s.userData;
    u.life -= dt;
    if (u.life <= 0) { s.visible = false; s.material.opacity = 0; continue; }
    u.vy -= 3.2 * dt;
    s.position.x += u.vx * dt; s.position.y += u.vy * dt; s.position.z += u.vz * dt;
    const k = u.life / u.max;
    s.material.opacity = Math.min(1, k * 1.6);
    s.material.rotation += dt * 1.6;
  }
  if (doorBeacon && !state.catInRoom) {
    doorBeacon.rotation.y += dt * 0.6;
    const pulse = 1 + Math.sin(t * 2.4) * 0.04;
    doorBeacon.scale.set(pulse, 1, pulse);
  }
  // living city: cars, traffic lights, neon, flags, ducks and slow spinners
  for (const car of cars) {
    car.s += car.dir * car.speed * dt;
    const [cx, cz] = ringPoint(car.h, car.s);
    const [nx, nz] = ringPoint(car.h, car.s + car.dir * 0.4);
    car.obj.position.set(cx, 0, cz);
    const targetYaw = Math.atan2(-(nz - cz), nx - cx);
    let dyaw = targetYaw - car.yaw;
    while (dyaw > Math.PI) dyaw -= Math.PI * 2; while (dyaw < -Math.PI) dyaw += Math.PI * 2;
    car.yaw += dyaw * Math.min(1, dt * 6);
    car.obj.rotation.y = car.yaw;
  }
  for (const tl of trafficLights) {
    const cyc = ((t * 0.22 + tl.phase) % 1 + 1) % 1;
    const active = cyc < 0.45 ? 0 : cyc < 0.55 ? 1 : 2;
    for (let i = 0; i < tl.mats.length; i++) tl.mats[i].emissiveIntensity = i === active ? 1.25 : 0.12;
  }
  for (const n of neonMats) n.mat.emissiveIntensity = 0.7 + 0.35 * Math.sin(t * n.speed + n.phase);
  for (const sp of spinners) sp.obj.rotation[sp.axis] += sp.speed * dt;
  for (const fl of flags) {
    fl.cloth.position.x = fl.base + Math.sin(t * 3 + fl.phase) * 0.06;
    fl.cloth.rotation.y = Math.sin(t * 2.4 + fl.phase) * 0.3;
    fl.cloth.scale.x = 1.15 * (1 - Math.abs(Math.sin(t * 2.1 + fl.phase)) * 0.08);
  }
  for (const d of ducks) {
    d.position.y = d.userData.baseY + Math.sin(t * 1.8 + d.userData.phase) * 0.035;
    d.rotation.y = Math.sin(t * 0.4 + d.userData.phase) * 0.8;
  }
  // town cats stroll between two points on the sidewalks and turn around at the ends
  for (const n of npcs) {
    const ax = n.a[0], az = n.a[1], bx = n.b[0], bz = n.b[1];
    const len = Math.hypot(bx - ax, bz - az) || 1;
    n.t += (n.dir * n.speed * dt) / len;
    if (n.t > 1) { n.t = 1; n.dir = -1; } else if (n.t < 0) { n.t = 0; n.dir = 1; }
    n.cat.position.set(ax + (bx - ax) * n.t, 0.02, az + (bz - az) * n.t);
    const target = Math.atan2((bx - ax) * n.dir, (bz - az) * n.dir);
    let d = target - n.cat.rotation.y;
    while (d > Math.PI) d -= Math.PI * 2; while (d < -Math.PI) d += Math.PI * 2;
    n.cat.rotation.y += d * Math.min(1, dt * 8);
    n.phase += dt * 8;
    n.cat.userData.body.position.y = Math.abs(Math.sin(n.phase)) * 0.05;
    animateCatLimbs(n.cat, n.phase, true, t);
  }

  // movement
  let mx = 0, my = 0;
  const K = state.keys;
  if (K.has('w') || K.has('arrowup') || state.dpad.up) my += 1;
  if (K.has('s') || K.has('arrowdown') || state.dpad.down) my -= 1;
  if (K.has('a') || K.has('arrowleft') || state.dpad.left) mx -= 1;
  if (K.has('d') || K.has('arrowright') || state.dpad.right) mx += 1;
  const moving = mx !== 0 || my !== 0;

  if (state.catInRoom && roomCat) {
    // room movement (fixed camera facing -z)
    if (moving) {
      const len = Math.hypot(mx, my) || 1;
      const nx = roomCat.position.x + (mx / len) * 3.0 * dt;
      const nz = roomCat.position.z + (-my / len) * 3.0 * dt;
      roomCat.position.x = Math.max(-2.6, Math.min(2.6, nx));
      roomCat.position.z = Math.max(-2.3, Math.min(2.2, nz));
      const targetRot = Math.atan2(mx, my);
      let d = targetRot - roomCat.rotation.y;
      while (d > Math.PI) d -= Math.PI * 2; while (d < -Math.PI) d += Math.PI * 2;
      roomCat.rotation.y += d * Math.min(1, dt * 12);
      roomCat.userData.walkPhase += dt * 10;
      const body = roomCat.userData.body;
      body.position.y = Math.abs(Math.sin(roomCat.userData.walkPhase)) * 0.07;
      body.rotation.z = Math.sin(roomCat.userData.walkPhase) * 0.05;
    } else if (roomCat) {
      const body = roomCat.userData.body;
      body.position.y += (0 - body.position.y) * Math.min(1, dt * 10);
      body.rotation.z += (0 - body.rotation.z) * Math.min(1, dt * 10);
    }
    animateCatLimbs(roomCat, roomCat.userData.walkPhase || 0, moving, t);
    camera.position.lerp(new THREE.Vector3(0, 2.05, 5.9), Math.min(1, dt * 4));
    camera.lookAt(0, 1.02, -0.4);
  } else if (player.cat) {
    camYaw += ((state.dragYaw - camYaw) > Math.PI ? -Math.PI * 2 : ((state.dragYaw - camYaw) < -Math.PI ? Math.PI * 2 : 0));
    camYaw += (state.dragYaw - camYaw) * Math.min(1, dt * 6);
    if (moving) {
      const len = Math.hypot(mx, my) || 1;
      const fwdX = -Math.sin(camYaw), fwdZ = -Math.cos(camYaw);
      const rightX = Math.cos(camYaw), rightZ = -Math.sin(camYaw);
      const dx = ((mx / len) * rightX + (my / len) * fwdX) * 5.4 * dt;
      const dz = ((mx / len) * rightZ + (my / len) * fwdZ) * 5.4 * dt;
      const nx = player.pos.x + dx, nz = player.pos.z + dz;
      if (!collides(nx, nz)) { player.pos.x = nx; player.pos.z = nz; }
      else if (!collides(nx, player.pos.z)) player.pos.x = nx;
      else if (!collides(player.pos.x, nz)) player.pos.z = nz;
      const targetRot = Math.atan2(dx, dz);
      let d = targetRot - player.facing;
      while (d > Math.PI) d -= Math.PI * 2; while (d < -Math.PI) d += Math.PI * 2;
      player.facing += d * Math.min(1, dt * 12);
      player.walkPhase += dt * 10.5;
    }
    player.moving = moving;
    player.cat.position.set(player.pos.x, 0.02, player.pos.z);
    player.cat.rotation.y = player.facing;
    const cb = player.cat.userData.body;
    if (moving) {
      cb.position.y = Math.abs(Math.sin(player.walkPhase)) * 0.08;
      cb.rotation.z = Math.sin(player.walkPhase) * 0.055;
      player.cat.userData.head.rotation.x = Math.sin(player.walkPhase * 2) * 0.025;
    } else {
      cb.position.y += (Math.sin(t * 1.6) * 0.012 - cb.position.y) * Math.min(1, dt * 6);
      cb.rotation.z += (0 - cb.rotation.z) * Math.min(1, dt * 10);
      player.cat.userData.head.rotation.x += (0 - player.cat.userData.head.rotation.x) * Math.min(1, dt * 8);
    }
    animateCatLimbs(player.cat, player.walkPhase, moving, t);

    // clover pickups
    for (const p of pickups) {
      if (!p.visible) continue;
      if (Math.hypot(p.position.x - player.pos.x, p.position.z - player.pos.z) < 1.25) {
        p.visible = false; p.userData.respawnAt = t + 26;
        burstSparkles(p.position.x, 1.15, p.position.z);
        state.localPicked++;
        claimClover();
      }
    }

    // camera follow
    const zoom = state.mode === 'dress' ? Math.min(state.dist, 5.4) : state.dist;
    const pitch = state.dragPitch;
    const camDist = zoom * (1 + pitch * 0.5);
    const camY = Math.max(1.4, 2.6 + zoom * 0.42 + Math.max(0, -pitch) * 4);
    const dirX = Math.sin(camYaw), dirZ = Math.cos(camYaw);
    // pull the camera in when a building is in the way, so it never clips inside
    let camK = 1;
    for (; camK > 0.26; camK -= 0.06) {
      if (!cameraBlocked(player.pos.x + dirX * camDist * camK, camY, player.pos.z + dirZ * camDist * camK)) break;
    }
    const desired = new THREE.Vector3(
      player.pos.x + dirX * camDist * camK,
      camY,
      player.pos.z + dirZ * camDist * camK,
    );
    camera.position.lerp(desired, Math.min(1, dt * 4.2));
    camera.lookAt(player.pos.x, 1.15, player.pos.z);
  }
  if ((miniAcc += dt) > 0.12) { miniAcc = 0; drawMini(); }
  renderer.render(scene, camera);
  if (state.wantPhoto) { state.wantPhoto = false; takePhoto(); }
  requestAnimationFrame(tick);
}

function resize() {
  const w = stage.clientWidth || 1, h = stage.clientHeight || 1;
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
}
new ResizeObserver(resize).observe(stage);

// ---------------------------------------------------------------- side panel UI

function updateHeader() {
  if (!userChip) return;
  if (state.me?.user) {
    const u = state.me.user;
    userChip.classList.remove('is-off');
    userChip.innerHTML = `<span class="rec-dot"></span> ${esc(u.name)} · ${fmt(u.wallet)} 🍀`;
    userChip.title = 'Linked to Discord. Progress saves automatically.';
  } else {
    userChip.classList.add('is-off');
    userChip.innerHTML = '<span class="rec-dot"></span> Not linked';
    userChip.title = 'Log in with a code from Discord or with Discord.';
  }
}
function updateCloverDisplay() {
  const el = $('#osdClovers');
  if (!el) return;
  const wallet = state.me?.user?.wallet;
  el.textContent = typeof wallet === 'number' ? `🍀 ${fmt(wallet)}` : `🍀 ${state.localPicked} picked`;
}

function applyMe(data) {
  state.me = data && data.loggedIn ? data : null;
  updateHeader();
  updateCloverDisplay();
  rebuildPlayerCat();
  if (state.mode === 'room' || state.catInRoom) refreshRoom();
  renderSide();
}

function loginCard() {
  const oauth = !!state.oauth;
  return `
    <div class="side-card">
      <h2>Welcome to Clover World</h2>
      <p>You are walking around as a guest cat. Link your Discord account to dress your own cat, design your room and save it all.</p>
      <span class="side-label">Option 1 — one-time code</span>
      <p class="muted">Run <code>link</code> in Discord, then type the 6-character code here.</p>
      <input class="input" id="linkCode" maxlength="6" placeholder="ABC123" autocomplete="off" spellcheck="false" aria-label="Link code">
      <button class="wbtn" id="linkBtn">Link my Discord account</button>
      <span class="side-label">Option 2 — Discord login</span>
      <a class="wbtn wbtn-ghost" href="/auth/login" style="text-decoration:none">${oauth ? 'Log in with Discord' : 'Discord login (not set up on this server)'}</a>
      <p class="world-note">No password, no email. The code expires in 10 minutes.</p>
    </div>`;
}

function slotChip(slot, label) {
  return `<button class="seg ${state.slot === slot ? 'is-on' : ''}" data-slot="${slot}">${esc(label)}</button>`;
}

function dressPanel() {
  const me = state.me?.user;
  const look = currentLook();
  const slots = state.catalog?.slots || [];
  const inv = me?.inventory || {};
  const items = (state.catalog?.wearables || []).filter((i) => i.slot === state.slot);
  const ownedItems = items.filter((i) => (inv[i.key] || 0) > 0 || !me);
  const eq = look.equipped || {};
  const slotLabel = slots.find((s) => s.id === state.slot)?.label || state.slot;
  const swatches = (state.catalog?.furs || []).map((f) => `<button class="swatch ${look.fur === f.id ? 'is-on' : ''}" data-fur="${esc(f.id)}" style="background:${esc(f.color)}" title="${esc(f.label)}" aria-label="${esc(f.label)}"></button>`).join('');
  const cards = ownedItems.length
    ? ownedItems.map((i) => `<button class="item-card ${eq[i.slot] === i.key ? 'is-on' : ''}" data-equip="${esc(i.key)}" title="${esc(i.desc || i.name)}">
        <span class="item-swatch">${esc(i.icon || '✨')}</span>
        <span class="item-info"><span class="item-name">${esc(i.name)}</span><span class="item-meta">${esc(i.desc || '').slice(0, 34)}</span></span>
      </button>`).join('')
    : `<p class="muted">You don't own any ${esc(slotLabel.toLowerCase())} items yet. Visit the <b>Shop</b> tab or use <code>shop cosmetics</code> in Discord.</p>`;
  return `
    <div class="side-card">
      <h2>Dress up</h2>
      <p>${me ? 'Click to wear or take off. Everything saves to your Discord account instantly.' : 'Guest preview: you can try fur colours and faces here. Link Discord to save and use your own wardrobe.'}</p>
      <span class="side-label">Fur colour</span>
      <div class="swatches">${swatches}</div>
      <span class="side-label">Wardrobe slot</span>
      <div class="chip-row">${slots.map((s) => slotChip(s.id, s.label)).join('')}</div>
      <span class="side-label">${esc(slotLabel)} — ${me ? `${ownedItems.length} owned` : `${items.length} to preview`}</span>
      <div class="item-grid">${cards}</div>
      ${me ? '' : '<a class="wbtn wbtn-ghost" style="text-decoration:none;margin-top:12px" href="/world#login" id="jumpLogin">Link to save your look</a>'}
    </div>`;
}

function roomPanel() {
  const me = state.me?.user;
  const office = me?.office;
  const inv = me?.inventory || {};
  const themes = state.catalog?.themes || [];
  const furn = state.catalog?.furniture || [];
  const ownedFurn = furn.filter((f) => (inv[f.key] || 0) > 0);
  const placed = office?.furniture || [];
  const themeId = office?.wall || 'mint_tile';
  const previewImg = office && office.tier >= 6 ? '/static/art/mansion.png' : office && office.tier >= 5 ? '/static/art/house.png' : '/static/art/office.png';
  if (!me) {
    return loginCard() + `<div class="side-card"><h3>Your room</h3><p class="muted">Log in to see and decorate your own room, house or mansion.</p><img src="/static/art/house.png" alt="Example low-poly house interior" style="border-radius:12px;margin-top:10px" loading="lazy"></div>`;
  }
  const tierLine = office
    ? `<b>${esc(office.tierName)}</b><span>+${Math.round((office.bonus || 0) * 100)}% revenue</span>`
    : '';
  const next = office?.next;
  const upgradeBtn = next
    ? `<button class="wbtn" data-upgrade="1">Upgrade to ${esc(next.name)} — ${fmt(next.cost)} 🍀</button>
       <p class="world-note">Next: +${Math.round((next.bonus || 0) * 100)}% company revenue · ${next.slots} furniture slots${next.staffBonus ? ` · +${next.staffBonus} staff` : ''}. You have ${fmt(me.wallet)} 🍀.</p>`
    : '<p class="world-note">You own the Clover Hills Mansion — the best home in the city!</p>';
  const themeChips = themes.map((t) => `<button class="seg ${t.id === themeId ? 'is-on' : ''}" data-theme="${esc(t.id)}" title="${esc(t.label)}">${esc(t.label.split(' ')[0])}</button>`).join('');
  const furnCards = ownedFurn.length
    ? ownedFurn.map((f) => {
        const on = placed.includes(f.key);
        return `<button class="item-card ${on ? 'is-on' : ''}" data-furn="${esc(f.key)}" title="${esc(f.desc || f.name)}">
          <span class="item-swatch">${esc(f.icon || '🪑')}</span>
          <span class="item-info"><span class="item-name">${esc(f.name)}</span><span class="item-meta">${on ? '<b>Placed</b> — click to remove' : 'Click to place'}</span></span>
        </button>`;
      }).join('')
    : '<p class="muted">No furniture yet. Buy some in the Shop tab or with <code>shop cosmetics</code> in Discord.</p>';
  return `
    <div class="side-card">
      <h2>${esc(office?.name || 'My Room')}</h2>
      <p>${esc(themeId ? themes.find((t) => t.id === themeId)?.label || '' : '')} · ${placed.length}/${office?.slots ?? 2} furniture slots</p>
      <div class="tier-bar">${tierLine}</div>
      <span class="side-label">Room preview card</span>
      <img src="${previewImg}" alt="Rendered photo of this property tier" style="border-radius:12px;border:1px solid rgba(34,48,42,.14);margin-bottom:6px" loading="lazy">
      <span class="side-label">Theme</span>
      <div class="chip-row">${themeChips}</div>
      <span class="side-label">Room name</span>
      <input class="text-input" id="roomName" maxlength="32" placeholder="My Room" value="${esc(office?.name || '')}">
      <button class="wbtn wbtn-ghost" data-roomname="1">Save room name</button>
      <span class="side-label">Your furniture</span>
      <div class="item-grid">${furnCards}</div>
      ${upgradeBtn}
    </div>`;
}

function shopPanel() {
  const me = state.me?.user;
  const inv = me?.inventory || {};
  const tab = state.shopTab;
  const wears = state.catalog?.wearables || [];
  const furns = state.catalog?.furniture || [];
  const cards = (tab === 'furniture' ? furns : wears).map((i) => {
    const owned = (inv[i.key] || 0) > 0;
    const slot = i.slot ? (state.catalog.slots.find((s) => s.id === i.slot)?.label || i.slot) : 'Furniture';
    return `<div class="item-card ${owned ? 'is-on' : ''}" style="cursor:default">
      <span class="item-swatch">${esc(i.icon || '✨')}</span>
      <span class="item-info"><span class="item-name">${esc(i.name)}</span><span class="item-meta">${esc(slot)} · <b>${owned ? 'Owned' : `${fmt(i.price)} 🍀`}</b></span></span>
    </div>`;
  }).join('');
  const buys = (tab === 'furniture' ? furns : wears).filter((i) => !(inv[i.key] > 0)).slice(0, 60).map((i) => `<button class="wbtn wbtn-ghost" data-buy="${esc(i.key)}">Buy ${esc(i.name)} — ${fmt(i.price)} 🍀</button>`).join('');
  return `
    <div class="side-card">
      <h2>Shop</h2>
      <p>${me ? `Wallet: <b>${fmt(me.wallet)} 🍀</b>. Purchases save straight to your account.` : 'You can browse the catalogue here. Log in to buy with your clovers.'}</p>
      <div class="chip-row" style="margin-bottom:10px">
        <button class="seg ${tab === 'wearables' ? 'is-on' : ''}" data-shoptab="wearables">Wearables (${wears.length})</button>
        <button class="seg ${tab === 'furniture' ? 'is-on' : ''}" data-shoptab="furniture">Furniture (${furns.length})</button>
      </div>
      <div class="item-grid">${cards}</div>
    </div>
    ${me ? `<div class="side-card"><h3>Quick buy</h3><div style="display:grid;gap:6px">${buys || '<p class="muted">You own everything in this tab!</p>'}</div></div>` : loginCard()}`;
}

function explorePanel() {
  const me = state.me?.user;
  const office = me?.office;
  const fam = me?.family;
  return `
    ${me ? '' : loginCard()}
    <div class="side-card">
      <h2>Clover City</h2>
      <p>A dense street-grid city with four quarters around City Hall: <b>Shibuya</b> (south-east, neon and fashion), <b>Chinatown</b> (south-west, tile roofs and red lanterns), <b>Akihabara</b> (north-west, electronics and games) and the civic <b>Marunouchi</b> block (north-east, City Hall). <b>Clover Park</b> with the pond, bridge and pavilion sits north of City Hall, and Clover Hills Mansion is in the south-west corner. Collect the glowing clovers for <b>5 🍀</b> each (they grow back), chat with the eight town cats using <kbd>E</kbd>, and enter your room at the green <b>YOUR ROOM</b> arch on the City Hall sidewalk. The map is in the top-right corner.</p>
      <div class="wbtn-row">
        <button class="wbtn wbtn-pink" data-goto="dress">Dress up</button>
        <button class="wbtn" data-goto="room">Enter your room</button>
      </div>
      ${me ? `
        <span class="side-label">Your save</span>
        <p class="muted"><b>${esc(me.name)}</b> · level ${me.level} · ${fmt(me.wallet)} 🍀 in wallet, ${fmt(me.bank)} 🍀 in bank</p>
        <p class="muted">${office ? `Home: ${esc(office.tierName)} (+${Math.round(office.bonus * 100)}% revenue)` : ''}${fam?.married ? ' · married' : ''}${fam?.children ? ` · ${fam.children} ${fam.children === 1 ? 'child' : 'children'}` : ''}</p>
        <p class="muted">Collection value: ${fmt(me.collectionValue || 0)} 🍀 across ${me.collectibles || 0} collectibles.</p>
        <button class="wbtn wbtn-ghost" data-logout="1">Log out of the website</button>
      ` : ''}
    </div>
    <div class="side-card">
      <h3>Things to do in the city</h3>
      <p>• Collect clovers on the streets (+5 🍀 each when linked; they grow back).<br>• Talk to the town cats (<kbd>E</kbd>) and take digicam photos (<kbd>P</kbd>).<br>• Try new outfits in <b>Dress up</b> and buy them in the <b>Shop</b>.<br>• Decorate your room, house or mansion in <b>Room</b>.<br>• In Discord: <code>look</code>, <code>office</code>, <code>duel @user</code>, <code>rizz @user</code>, <code>family</code>, <code>collect</code>, <code>trade</code>, <code>marry</code>.</p>
    </div>`;
}

function renderSide() {
  if (!sideContent) return;
  let html = '';
  if (state.mode === 'dress') html = dressPanel();
  else if (state.mode === 'room') html = roomPanel();
  else if (state.mode === 'shop') html = shopPanel();
  else html = explorePanel();
  sideContent.innerHTML = html;
}

// ---------------------------------------------------------------- actions

async function doLink() {
  const input = $('#linkCode');
  const code = (input?.value || '').trim().toUpperCase();
  if (code.length < 6) { toast('Type the 6-character code from `link` in Discord.'); return; }
  const res = await api('/api/link', { code });
  if (!res.ok || !res.data.ok) { toast(res.data.error || 'That code did not work. Run `link` in Discord again.'); return; }
  toast('Linked! Welcome to your Clover World.', 2600);
  applyMe(res.data);
}

async function setFur(id) {
  if (state.me?.user) {
    const res = await api('/api/avatar', { fur: id });
    if (!res.ok) { toast(res.data.error || 'Could not save the fur colour.'); return; }
    applyMe(res.data);
  } else {
    currentLook().fur = id;
    rebuildPlayerCat();
    if (state.catInRoom) refreshRoom();
    renderSide();
  }
  toast('Fur colour updated.');
}

async function setEquip(key) {
  const item = state.catalog.wearables.find((i) => i.key === key);
  if (!item) return;
  if (!state.me?.user) {
    const eq = currentLook().equipped;
    eq[item.slot] = eq[item.slot] === key ? null : key;
    if (!eq[item.slot]) delete eq[item.slot];
    rebuildPlayerCat();
    if (state.catInRoom) refreshRoom();
    renderSide();
    return;
  }
  const cur = currentLook().equipped || {};
  const next = cur[item.slot] === key ? null : key;
  const res = await api('/api/avatar', { equipped: { [item.slot]: next } });
  if (!res.ok) { toast(res.data.error || 'Could not change that item.'); return; }
  applyMe(res.data);
  toast(next ? `Wearing ${item.name}.` : `Took off ${item.name}.`, 1600);
}

async function buy(key) {
  if (!state.me?.user) { toast('Log in first to buy with your clovers.'); return; }
  const res = await api('/api/shop/buy', { key, qty: 1 });
  if (!res.ok) { toast(res.data.error || 'Could not buy that.'); return; }
  const item = itemByKey(key);
  toast(`Bought ${item?.name || 'item'}!`, 1800);
  applyMe(res.data);
}

async function setTheme(id) {
  const res = await api('/api/office', { wall: id, floor: id });
  if (!res.ok) { toast(res.data.error || 'Could not change the theme.'); return; }
  applyMe(res.data);
  toast('Room theme changed.', 1600);
}

async function toggleFurn(key) {
  const placed = state.me?.user?.office?.furniture || [];
  const next = placed.includes(key) ? placed.filter((k) => k !== key) : [...placed, key];
  const res = await api('/api/office', { furniture: next });
  if (!res.ok) { toast(res.data.error || 'Could not place that.'); return; }
  applyMe(res.data);
  toast(placed.includes(key) ? 'Furniture removed.' : 'Furniture placed.', 1500);
}

async function saveRoomName() {
  const name = ($('#roomName')?.value || '').trim();
  if (!name) { toast('Type a room name first.'); return; }
  const res = await api('/api/office', { name });
  if (!res.ok) { toast(res.data.error || 'Could not rename the room.'); return; }
  applyMe(res.data);
  toast('Room renamed.', 1600);
}

async function upgradeOffice() {
  if (!state.me?.user) { toast('Log in first.'); return; }
  if (!confirm('Upgrade your property? This spends your cloves from the wallet.')) return;
  const res = await api('/api/office/upgrade', {});
  if (!res.ok) { toast(res.data.error || 'Could not upgrade.'); return; }
  toast('Upgraded!', 2200);
  applyMe(res.data);
}

async function logout() {
  await api('/api/logout', {});
  toast('Logged out. See you soon!', 1800);
  const res = await api('/api/me');
  applyMe(res.data);
}

function bindSideEvents() {
  sideContent.addEventListener('click', (e) => {
    const t = e.target.closest('button, a');
    if (!t) return;
    if (t.id === 'linkBtn') { e.preventDefault(); doLink(); return; }
    if (t.id === 'jumpLogin') { setMode('explore'); setTimeout(() => $('#linkCode')?.focus(), 60); return; }
    if (t.dataset.slot) { state.slot = t.dataset.slot; renderSide(); return; }
    if (t.dataset.fur) { setFur(t.dataset.fur); return; }
    if (t.dataset.equip) { setEquip(t.dataset.equip); return; }
    if (t.dataset.theme) { setTheme(t.dataset.theme); return; }
    if (t.dataset.furn) { toggleFurn(t.dataset.furn); return; }
    if (t.dataset.buy) { buy(t.dataset.buy); return; }
    if (t.dataset.shoptab) { state.shopTab = t.dataset.shoptab; renderSide(); return; }
    if (t.dataset.goto) { setMode(t.dataset.goto); return; }
    if (t.dataset.roomname) { saveRoomName(); return; }
    if (t.dataset.upgrade) { upgradeOffice(); return; }
    if (t.dataset.logout) { logout(); return; }
  });
  sideContent.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      if (e.target.id === 'linkCode') { e.preventDefault(); doLink(); }
      if (e.target.id === 'roomName') { e.preventDefault(); saveRoomName(); }
    }
  });
}

// ---------------------------------------------------------------- clock + boot

function pad(n) { return String(n).padStart(2, '0'); }
function tickClock() {
  const now = new Date();
  const d = `${pad(now.getMonth() + 1)} ${pad(now.getDate())} ${now.getFullYear()}`;
  const t = `${pad(now.getHours())}:${pad(now.getMinutes())}`;
  const de = $('#osdDate'), te = $('#osdTime');
  if (de) de.textContent = d; if (te) te.textContent = t;
}

async function boot() {
  tickClock();
  setInterval(tickClock, 15000);
  window.addEventListener('keydown', onKey);
  window.addEventListener('keyup', onKeyUp);
  window.addEventListener('blur', () => { state.keys.clear(); for (const k of Object.keys(state.dpad)) state.dpad[k] = false; });
  bindDpad();
  bindSideEvents();
  document.querySelectorAll('.wtab').forEach((b) => b.addEventListener('click', () => setMode(b.dataset.mode)));
  $('#sideToggle')?.addEventListener('click', toggleDrawer);
  $('#sideClose')?.addEventListener('click', () => setDrawer(false));
  $('#worldScrim')?.addEventListener('click', () => setDrawer(false));
  $('#fsBtn')?.addEventListener('click', toggleFullscreen);

  const [cat, me] = await Promise.all([api('/api/world/catalog'), api('/api/me')]);
  state.catalog = cat.data;
  state.me = me.data && me.data.loggedIn ? me.data : null;
  state.oauth = !!me.data?.oauth;

  if (document.fonts?.load) {
    try {
      await Promise.all([
        document.fonts.load('700 44px Silkscreen'),
        document.fonts.load('400 16px Silkscreen'),
        document.fonts.load('400 16px "DotGothic16"'),
      ]);
    } catch { /* ignore: system fallback fonts are fine */ }
  }

  buildCity();
  addDoorBeacon();
  resize();
  rebuildPlayerCat();
  drawMini();

  const q = new URLSearchParams(location.search);
  if (q.get('welcome')) toast('Discord login worked. Welcome home!', 3000);
  else if (q.get('login') === 'error') toast('Discord login did not finish. Try the `link` code instead.', 3200);
  else if (q.get('login') === 'link') toast('Discord login is not set up here. Use a link code from Discord.', 3200);
  else if (state.me?.user) toast(`Welcome back, ${state.me.user.name}!`, 2200);

  setMode('explore');
  updateHeader();
  updateCloverDisplay();
  // the city is static (the cat uses a soft blob shadow), so bake the sun shadow map once
  renderer.shadowMap.autoUpdate = false;
  renderer.shadowMap.needsUpdate = true;
  window.__cloverWorld = { renderer, scene, camera, state, player, npcs, cars, colliders, pickups, cityStats: window.__cloverCityStats };
  loadingEl.classList.add('is-gone');
  setTimeout(() => loadingEl.remove(), 500);
  requestAnimationFrame(tick);
}

boot().catch((err) => {
  console.error('[world]', err);
  if (loadingEl) loadingEl.innerHTML = '<span class="loader-cat">😿</span><span>The valley could not load. Refresh and try again.</span>';
});
