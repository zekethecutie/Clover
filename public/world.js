/* Clover World — playable Y2K / Frutiger Aero city in Three.js
 * No bundler: imports the copied three.module.js from /static/vendor/three.
 * Modules: city builder, low-poly cat builder, room builder, game loop, side panel UI.
 */
import * as THREE from '/static/vendor/three/three.module.js';

const $ = (sel) => document.querySelector(sel);
const canvas = $('#worldCanvas');
const stage = document.querySelector('.world-stage');
const sideContent = $('#sideContent');
const hintEl = $('#worldHint');
const toastEl = $('#worldToast');
const loadingEl = $('#worldLoading');
const userChip = $('#userChip');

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
  dist: 7.6,
  keys: new Set(),
  dpad: { up: false, down: false, left: false, right: false },
  toastTimer: null,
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
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.NeutralToneMapping;
renderer.toneMappingExposure = 1.0;

const scene = new THREE.Scene();
scene.fog = new THREE.Fog(0xdfeef0, 48, 150);
scene.background = new THREE.Color(0xcfe9f0);

const camera = new THREE.PerspectiveCamera(46, 1, 0.1, 260);

const hemi = new THREE.HemisphereLight(0xfff8e6, 0x9cc7aa, 0.8);
scene.add(hemi);
const sun = new THREE.DirectionalLight(0xfff0cf, 1.9);
sun.position.set(18, 30, 14);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
sun.shadow.camera.left = -32;
sun.shadow.camera.right = 32;
sun.shadow.camera.top = 32;
sun.shadow.camera.bottom = -32;
sun.shadow.camera.near = 1;
sun.shadow.camera.far = 90;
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
  const m = new THREE.MeshStandardMaterial({ color, roughness: opts.rough ?? 0.78, metalness: opts.metal ?? 0.04, flatShading: true, emissive: opts.emissive ?? 0x000000, emissiveIntensity: opts.ei ?? 0, transparent: opts.opacity !== undefined, opacity: opts.opacity ?? 1, side: opts.side ?? THREE.FrontSide });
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

function makeSignTexture(text, bg, fg, accent) {
  const c = document.createElement('canvas');
  c.width = 512; c.height = 512;
  const g = c.getContext('2d');
  g.fillStyle = bg; g.fillRect(0, 0, 512, 512);
  // subtle plaster speckle
  g.globalAlpha = 0.08;
  for (let i = 0; i < 260; i++) {
    g.fillStyle = i % 2 ? '#ffffff' : '#000000';
    g.fillRect(Math.random() * 512, Math.random() * 512, 3, 3);
  }
  g.globalAlpha = 1;
  // windows
  const rows = 2;
  for (let r = 0; r < rows; r++) {
    for (let i = 0; i < 4; i++) {
      const x = 48 + i * 108, y = 58 + r * 118;
      g.fillStyle = accent; g.fillRect(x - 5, y - 5, 80, 88);
      g.fillStyle = '#bfe6ef'; g.fillRect(x, y, 70, 78);
      g.fillStyle = '#e9f8fb'; g.fillRect(x + 5, y + 5, 26, 32);
      g.fillStyle = accent; g.fillRect(x + 32, y, 6, 78); g.fillRect(x, y + 36, 70, 6);
    }
  }
  // sign board
  g.fillStyle = accent;
  g.beginPath(); g.roundRect(36, 312, 440, 92, 22); g.fill();
  g.fillStyle = 'rgba(255,255,255,0.35)';
  g.beginPath(); g.roundRect(42, 316, 428, 30, 16); g.fill();
  g.fillStyle = fg;
  g.font = '700 44px Silkscreen, "Courier New", monospace';
  g.textAlign = 'center'; g.textBaseline = 'middle';
  const label = text.length > 12 ? text.slice(0, 12) : text;
  g.fillText(label, 256, 361);
  // door
  g.fillStyle = accent; g.fillRect(206, 418, 100, 94);
  g.fillStyle = '#6d8894'; g.fillRect(214, 426, 84, 86);
  g.fillStyle = '#f6e3a4'; g.beginPath(); g.arc(286, 468, 5, 0, Math.PI * 2); g.fill();
  // awning stripes
  for (let i = 0; i < 8; i++) {
    g.fillStyle = i % 2 ? '#fbf7ee' : accent;
    g.fillRect(36 + i * 55, 406, 55, 16);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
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

function addCollider(x, z, hw, hd) {
  colliders.push({ x, z, hw, hd });
}

function buildGround() {
  // big grass base
      const grass = part(G.cyl, '#a6d29c', 0, -0.12, 0, 70, 0.12, 70, { shadow: false, rough: 0.95 });
  grass.receiveShadow = true;
  cityGroup.add(grass);

  // roads (cross through the city)
  const roadMat = mat('#7c8a91', { rough: 0.92 });
  const road1 = part(G.box, roadMat, 0, 0.01, 0, 118, 0.04, 6.4, { shadow: false });
  const road2 = part(G.box, roadMat, 0, 0.012, 0, 6.4, 0.04, 118, { shadow: false });
  cityGroup.add(road1, road2);
  // centre dashes
  const dashMat = mat('#f4ecd4', { rough: 0.8 });
  for (let i = -11; i <= 11; i++) {
    if (Math.abs(i) < 2) continue;
    cityGroup.add(part(G.box, dashMat, i * 4.4, 0.035, 0, 2.0, 0.02, 0.22, { shadow: false }));
    cityGroup.add(part(G.box, dashMat, 0, 0.035, i * 4.4, 0.22, 0.02, 2.0, { shadow: false }));
  }
  // sidewalks along the roads
  const walkMat = mat('#e2dac6', { rough: 0.9 });
  for (const s of [-1, 1]) {
    cityGroup.add(part(G.box, walkMat, 0, 0.05, s * 4.15, 118, 0.1, 1.5, { shadow: false }));
    cityGroup.add(part(G.box, walkMat, s * 4.15, 0.05, 0, 1.5, 0.1, 118, { shadow: false }));
  }
  // central plaza disc
  const plaza = part(G.cyl, '#e9dfc7', 0, 0.065, 0, 8.6, 0.09, 8.6, { shadow: false, rough: 0.85 });
  plaza.receiveShadow = true;
  cityGroup.add(plaza);
  const plazaRing = new THREE.Mesh(new THREE.RingGeometry(8.45, 8.95, 44), new THREE.MeshStandardMaterial({ color: '#d8c9a6', roughness: 0.9 }));
  plazaRing.rotation.x = -Math.PI / 2; plazaRing.position.y = 0.115; cityGroup.add(plazaRing);
  // tile pattern on plaza
  const tileMat = new THREE.MeshStandardMaterial({ color: '#ded4ba', roughness: 0.85 });
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2;
    const t = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.02, 1.1), tileMat);
    t.position.set(Math.cos(a) * 5.6, 0.115, Math.sin(a) * 5.6); t.rotation.y = a; t.receiveShadow = true; cityGroup.add(t);
  }
  // crosswalk stripes near plaza
  const stripe = mat('#fbf7ec', { rough: 0.8 });
  for (const s of [-1, 1]) {
    for (let i = -2; i <= 2; i++) {
      cityGroup.add(part(G.box, stripe, s * 9.6, 0.04, i * 0.95, 2.1, 0.02, 0.45, { shadow: false }));
      cityGroup.add(part(G.box, stripe, i * 0.95, 0.04, s * 9.6, 0.45, 0.02, 2.1, { shadow: false }));
    }
  }
  // pond / aero canal strip in the north-east corner
  const water = part(G.box, '#7fd0e2', 19, 0.03, 19, 9, 0.04, 5, { shadow: false, rough: 0.06, metal: 0.25, opacity: 0.94 });
  waterMesh = water;
  cityGroup.add(water);
  cityGroup.add(part(G.box, '#e4dcc8', 19, 0.06, 16.35, 9.6, 0.12, 0.5, { shadow: false }));
  cityGroup.add(part(G.box, '#e4dcc8', 19, 0.06, 21.65, 9.6, 0.12, 0.5, { shadow: false }));
  addCollider(19, 19, 4.7, 2.7);
}

function addBuilding(opts) {
  const { x, z, w, d, h, name = '', bg = '#f3ead8', fg = '#22302a', accent = '#3aa268', roof = '#c9b79c', ry = 0, gable = false, glass = false, collide = true } = opts;
  const g = new THREE.Group();
  const tex = makeSignTexture(name, bg, fg, accent);
  const side = mat('#efe6d3');
  const faceMat = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.8, flatShading: true });
  // BoxGeometry material order: +x, -x, +y, -y, +z, -z
  const mats = [side, side, mat(roof), side, faceMat, faceMat];
  if (glass) {
    const gm = new THREE.MeshStandardMaterial({ color: '#a9dfe9', roughness: 0.15, metalness: 0.25, transparent: true, opacity: 0.75, flatShading: true });
    mats[0] = gm; mats[1] = gm; mats[3] = gm;
  }
  const body = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mats);
  body.position.y = h / 2; body.castShadow = true; body.receiveShadow = true;
  g.add(body);
  // parapet / roof lip
  g.add(part(G.box, roof, 0, h + 0.12, 0, w + 0.3, 0.28, d + 0.3));
  if (gable) {
    const gr = part(G.cone, roof, 0, h + 0.42 + w * 0.24, 0, w * 0.76, w * 0.62, d * 1.04, { ry: Math.PI / 4 });
    g.add(gr);
  } else {
    // rooftop bits: aero water tank or AC box
    g.add(part(G.cyl, '#c9c4b8', w * 0.22, h + 0.55, d * 0.2, 0.45, 0.7, 0.45));
    g.add(part(G.box, '#b8b4a8', -w * 0.22, h + 0.36, -d * 0.12, 0.9, 0.4, 0.7));
  }
  g.position.set(x, 0, z);
  g.rotation.y = ry;
  cityGroup.add(g);
  if (collide) addCollider(x, z, w / 2 + 0.35, d / 2 + 0.35);
  return g;
}

function addTree(x, z, s = 1, hue = 0) {
  const g = new THREE.Group();
  const trunkCols = ['#9c7a58', '#8d6c4e', '#a58462'];
  g.add(part(G.cyl6, trunkCols[hue % 3], 0, 0.7 * s, 0, 0.16 * s, 1.4 * s, 0.16 * s));
  const greens = ['#6db47d', '#57a36d', '#86c78f', '#4f9c69'];
  g.add(part(G.ico, greens[hue % 4], 0, 1.95 * s, 0, 0.95 * s, 0.86 * s, 0.95 * s));
  g.add(part(G.ico, greens[(hue + 1) % 4], 0.42 * s, 1.62 * s, 0.18 * s, 0.58 * s, 0.5 * s, 0.58 * s));
  g.add(part(G.ico, greens[(hue + 2) % 4], -0.38 * s, 1.7 * s, -0.15 * s, 0.52 * s, 0.48 * s, 0.52 * s));
  g.position.set(x, 0, z);
  cityGroup.add(g);
  addCollider(x, z, 0.35 * s, 0.35 * s);
}

function addLamp(x, z, tall = 1) {
  const g = new THREE.Group();
  g.add(part(G.cyl, '#5d6668', 0, 1.7 * tall, 0, 0.08, 3.4 * tall, 0.08));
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
  addCollider(x, z, 0.7, 0.4);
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

function buildCity() {
  buildGround();
  addFountain();

  // ---- landmark buildings around the plaza (quadrants)
  addBuilding({ x: 10.6, z: 10.6, w: 7.2, d: 6.2, h: 5.2, name: 'CLOVER CAFE', bg: '#f7e6d2', accent: '#c97b4a', roof: '#b9825a' });
  addBuilding({ x: -10.6, z: 10.6, w: 6.4, d: 6.0, h: 6.0, name: 'DIGICAM', bg: '#e3e7e9', accent: '#3f8fb0', roof: '#8aa6b2', glass: true });
  addBuilding({ x: -10.6, z: -10.6, w: 7.4, d: 6.6, h: 6.6, name: 'PIXEL ARCADE', bg: '#e9dcf2', accent: '#7a55b0', roof: '#6d5a8f' });
  addBuilding({ x: 10.6, z: -10.6, w: 6.8, d: 6.4, h: 6.2, name: 'ODDITIES', bg: '#e4f0e4', accent: '#3a9a6a', roof: '#6fa184' });
  addBuilding({ x: 10.6, z: 20.4, w: 6.4, d: 5.8, h: 5.6, name: 'WARDROBE', bg: '#fbe4ec', accent: '#d06a93', roof: '#c48b9f', gable: true });
  addBuilding({ x: -10.6, z: 20.4, w: 7.2, d: 6.0, h: 7.8, name: 'CLOVER BANK', bg: '#f5efd9', accent: '#b99a3e', roof: '#c2b184' });
  addBuilding({ x: 20.4, z: 10.6, w: 6.0, d: 6.8, h: 6.4, name: 'AERO COLA', bg: '#dff1f6', accent: '#3c9fc4', roof: '#86b3c4', glass: true });
  addBuilding({ x: -20.4, z: 10.6, w: 6.6, d: 6.2, h: 5.0, name: 'Y2K MART', bg: '#fdf0f4', accent: '#e277a3', roof: '#c79aa8', gable: true });
  addBuilding({ x: -20.4, z: -10.6, w: 6.2, d: 6.6, h: 5.4, name: 'MUSIC BOX', bg: '#f1e6f7', accent: '#8f6bc0', roof: '#9a8bb8' });
  addBuilding({ x: 20.4, z: -10.6, w: 6.4, d: 6.0, h: 5.8, name: 'BAKERY', bg: '#fbeedd', accent: '#d98f52', roof: '#c79c78', gable: true });

  // City Hall clock tower
  addBuilding({ x: 0, z: -20.5, w: 11.5, d: 6.4, h: 7.6, name: 'CITY HALL', bg: '#f2ecdc', accent: '#3d7f6a', roof: '#9fb7a6' });
  const tower = new THREE.Group();
  tower.add(part(G.box, '#ece5d2', 0, 5.2, 0, 3.0, 10.4, 3.0));
  tower.add(part(G.cone8, '#5f9a86', 0, 11.4, 0, 2.4, 2.6, 2.4));
  tower.add(part(G.cyl, '#fbf6e6', 0, 9.6, 1.56, 0.85, 0.14, 0.85, { rx: Math.PI / 2 }));
  tower.add(part(G.cyl, '#fbf6e6', 0, 9.6, -1.56, 0.85, 0.14, 0.85, { rx: Math.PI / 2 }));
  tower.add(part(G.octa, '#f6d976', 0, 12.9, 0, 0.24, 0.24, 0.24));
  tower.position.set(0, 0, -20.5);
  cityGroup.add(tower);
  addCollider(0, -20.5, 5.9, 3.4);

  // ---- outer ring of cute houses
  const houseDefs = [
    [-29, 0, '#f9e3d6', '#d98f6c'], [29, 0.5, '#e2eff5', '#6fa5bf'], [0, 29.5, '#f7edcf', '#c9a85a'], [0, -30.5, '#e9f2e2', '#7fae7f'],
    [-22.5, 24.5, '#fbe6ef', '#d488a6'], [22.5, 25.5, '#eef0dd', '#9aab6a'], [25, -24, '#f4e2e6', '#b98b9e'], [-26, -24.5, '#e3ecf4', '#7c9bb8'],
  ];
  houseDefs.forEach(([x, z, col, roof], i) => {
    const g = new THREE.Group();
    g.add(part(G.box, col, 0, 1.6, 0, 4.2, 3.2, 4.0));
    g.add(part(G.cone, roof, 0, 4.3, 0, 3.5, 2.3, 3.5, { ry: Math.PI / 4 }));
    g.add(part(G.box, '#bfe3ec', 1.1, 2.1, 2.02, 0.9, 0.9, 0.08));
    g.add(part(G.box, '#bfe3ec', -1.0, 2.1, 2.02, 0.9, 0.9, 0.08));
    g.add(part(G.box, '#8a6b54', 0, 1.0, 2.03, 0.9, 1.7, 0.1));
    g.add(part(G.box, '#f6e7a8', 0.32, 0.95, 2.09, 0.1, 0.1, 0.05));
    g.add(part(G.cyl, '#c9c4b8', 1.1, 4.4, -0.8, 0.22, 0.9, 0.22));
    g.position.set(x, 0, z); g.rotation.y = Math.atan2(-x, -z) * 0.35;
    cityGroup.add(g);
    addCollider(x, z, 2.4, 2.3);
  });

  // ---- the mansion on the hill (north-west)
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
  mansion.position.set(-17, 0, -32.5);
  mansion.rotation.y = 0.28;
  cityGroup.add(mansion);
  addCollider(-17, -32.5, 7, 5);

  // ---- trees, lamps, benches
  const treeSpots = [[-5.8, 5, 1.1], [5.8, 5, 1.0], [-5.8, -5, 1.15], [5.8, -5, 1.0], [14.5, 2.5, 0.9], [-14.5, 2.2, 1.0], [2.5, 15, 0.95], [-2.5, -13.5, 1.05], [15.5, -15.5, 1.2], [-15.5, 15.5, 1.1], [24, 6.2, 0.9], [-24, 12.5, 0.95], [27, -13, 1.1], [-29, -9, 1.0], [8.5, 28, 0.95], [-8, 30, 1.05], [11.5, -28, 1.1], [-11, -28.5, 0.95], [32, 14, 1.0], [-32, 16, 0.9]];
  treeSpots.forEach(([x, z, s], i) => addTree(x, z, s, i));
  const lampSpots = [[4.6, 4.6], [-4.6, 4.6], [-4.6, -4.6], [4.6, -4.6], [7.2, 0], [-7.2, 0], [0, 7.2], [0, -7.2], [16, 4.3], [-16, 4.3], [16, -4.3], [-16, -4.3], [4.3, 16], [-4.3, 16], [4.3, -16], [-4.3, -16]];
  lampSpots.forEach(([x, z]) => addLamp(x, z));
  addBench(-3.2, -3.2); addBench(3.2, 3.2, Math.PI); addBench(-3.2, 3.2, Math.PI / 2); addBench(3.2, -3.2, -Math.PI / 2);

  // flowers & tiny clover patches on the grass
  const flowerCols = ['#f2a9c4', '#f3dfa6', '#bfe6f4', '#ffffff'];
  for (let i = 0; i < 90; i++) {
    const a = Math.random() * Math.PI * 2;
    const r = 9.5 + Math.random() * 36;
    const x = Math.cos(a) * r, z = Math.sin(a) * r;
    if (Math.abs(x) < 3.6 || Math.abs(z) < 3.6) continue;
    cityGroup.add(part(G.octa, flowerCols[i % 4], x, 0.16, z, 0.13, 0.13, 0.13, { shadow: false }));
  }

  // ---- floating Frutiger Aero bubbles
  const bubbleMat = new THREE.MeshPhysicalMaterial({ color: 0xc8f1fb, roughness: 0.05, metalness: 0.0, transparent: true, opacity: 0.32, clearcoat: 1, clearcoatRoughness: 0.05, iridescence: 0.6 });
  for (let i = 0; i < 26; i++) {
    const r = 0.35 + Math.random() * 0.75;
    const b = new THREE.Mesh(new THREE.SphereGeometry(r, 16, 12), bubbleMat);
    b.position.set((Math.random() - 0.5) * 56, 1.2 + Math.random() * 12, (Math.random() - 0.5) * 56);
    b.userData = { baseY: b.position.y, phase: Math.random() * 6.28, speed: 0.3 + Math.random() * 0.5, drift: 0.2 + Math.random() * 0.3 };
    cityGroup.add(b);
    bubbles.push(b);
  }

  // ---- clover pickups
  const cloverLeaf = mat('#4fc47e', { rough: 0.4, emissive: 0x1f7a4a, ei: 0.35 });
  const spots = [];
  for (let i = 0; i < 30; i++) {
    const a = (i / 30) * Math.PI * 2 + (i % 3) * 0.2;
    const r = 5.4 + (i % 4) * 3.1 + (i % 2) * 0.6;
    let x = Math.cos(a) * r, z = Math.sin(a) * r;
    if (Math.abs(x) < 3.9 || Math.abs(z) < 3.9) { x += x > 0 ? 4.2 : -4.2; }
    if (x * x + z * z < 22) { x *= 1.5; z *= 1.5; }
    if (colliders.some((c) => Math.abs(x - c.x) < c.hw + 0.8 && Math.abs(z - c.z) < c.hd + 0.8)) continue;
    if (spots.some((p) => Math.hypot(p[0] - x, p[1] - z) < 4)) continue;
    spots.push([x, z]);
  }
  const glowTex = makeGlowTexture();
  const leafB = mat('#7ce0a0', { rough: 0.35, emissive: 0x2b8f58, ei: 0.35 });
  for (const [x, z] of spots.slice(0, 22)) {
    const g = new THREE.Group();
    // each lobe is a little heart: two soft icos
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
    g.userData = { active: true, respawnAt: 0, phase: Math.random() * 6 };
    cityGroup.add(g);
    pickups.push(g);
  }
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
  const cx = 256, eyeY = 170;
  const ink = '#2b2527';
  // soft pink cheeks under the eyes
  for (const s of [-1, 1]) {
    const bx = cx + s * 152, by = 252;
    const grad = g.createRadialGradient(bx, by, 2, bx, by, shape === 'shy' ? 64 : 52);
    grad.addColorStop(0, shape === 'shy' ? 'rgba(240,124,138,0.9)' : 'rgba(236,150,156,0.72)');
    grad.addColorStop(0.55, shape === 'shy' ? 'rgba(240,124,138,0.42)' : 'rgba(236,150,156,0.3)');
    grad.addColorStop(1, 'rgba(236,150,156,0)');
    g.fillStyle = grad;
    g.beginPath(); g.ellipse(bx, by, shape === 'shy' ? 66 : 53, 32, 0, 0, Math.PI * 2); g.fill();
  }
  const glint = (x, y, r) => { g.fillStyle = 'rgba(255,255,255,0.95)'; g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill(); };
  const drawSleepy = (x) => {
    g.fillStyle = ink;
    const rx = 27, ry = 43;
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
  const eyes = [[cx - 86, 0], [cx + 86, 1]];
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
  // tiny pink nose
  g.fillStyle = '#e9928c';
  g.beginPath();
  g.moveTo(cx - 15, 226);
  g.quadraticCurveTo(cx, 218, cx + 15, 226);
  g.quadraticCurveTo(cx + 8, 240, cx, 242);
  g.quadraticCurveTo(cx - 8, 240, cx - 15, 226);
  g.closePath(); g.fill();
  g.fillStyle = 'rgba(255,255,255,0.5)';
  g.beginPath(); g.ellipse(cx - 4, 227, 5, 2.5, -0.3, 0, Math.PI * 2); g.fill();
  // little ω mouth
  g.strokeStyle = '#4a3a38'; g.lineWidth = 14; g.lineCap = 'round'; g.lineJoin = 'round';
  const my = 274;
  g.beginPath();
  g.moveTo(cx - 46, my - 8);
  g.quadraticCurveTo(cx - 23, my + 36, cx, my + 2);
  g.quadraticCurveTo(cx + 23, my + 36, cx + 46, my - 8);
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
  const S = 1.14;
  const headY = 1.38;
  const armPivots = [];
  const legPivots = [];
  const outfitCol = eq.outfit ? eq.outfit.color : fur;
  // egg-shaped Toro torso with a soft belly patch
  body.add(part(G.ico, outfitCol, 0, 0.64, 0, 0.41, 0.45, 0.37));
  if (!eq.outfit) body.add(part(G.ico, shade(fur, 0.09), 0, 0.6, 0.16, 0.27, 0.3, 0.22));
  // legs + shoes (pivot at the hip so they swing when walking)
  const legCol = eq.outfit ? (['tee', 'dress', 'plaid', 'blazer', 'hanbok'].includes(eq.outfit.shape) ? '#242226' : shade(eq.outfit.color, -0.25)) : fur;
  for (const s of [-1, 1]) {
    const pivot = new THREE.Group();
    pivot.position.set(s * 0.17, 0.38, 0);
    pivot.add(part(G.cyl6, legCol, 0, -0.18, 0, 0.118, 0.36, 0.12));
    if (eq.shoe) {
      pivot.add(part(G.icoLow, eq.shoe.color, 0, -0.33, 0.09, 0.16, 0.095, 0.23));
      if (eq.shoe.shape === 'boots') pivot.add(part(G.box, eq.shoe.color, 0, -0.18, 0.0, 0.23, 0.25, 0.23));
      if (eq.shoe.shape === 'sneakers' || eq.shoe.shape === 'aero') pivot.add(part(G.box, '#ffffff', 0, -0.37, 0.09, 0.27, 0.06, 0.4));
    } else {
      pivot.add(part(G.icoLow, fur, 0, -0.34, 0.08, 0.14, 0.085, 0.2));
    }
    body.add(pivot);
    legPivots.push(pivot);
  }
  // stubby arms with round paws (pivot at the shoulder)
  for (const s of [-1, 1]) {
    const pivot = new THREE.Group();
    pivot.position.set(s * 0.37, 0.86, 0.02);
    pivot.rotation.z = s * 0.34;
    pivot.add(part(G.cyl6, outfitCol, 0, -0.2, 0, 0.105, 0.4, 0.105));
    pivot.add(part(G.icoLow, eq.outfit ? shade(outfitCol, -0.05) : shade(fur, 0.04), 0, -0.41, 0, 0.125, 0.105, 0.125));
    body.add(pivot);
    armPivots.push(pivot);
  }
  // two-segment tail that wags
  const tailPivot = new THREE.Group();
  tailPivot.position.set(0, 0.62, -0.3);
  tailPivot.add(part(G.icoLow, fur, 0, -0.02, -0.14, 0.11, 0.16, 0.12, { rx: 0.5 }));
  tailPivot.add(part(G.ico, fur, 0, 0.1, -0.3, 0.115, 0.17, 0.115));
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
  head.add(part(G.ico, fur, 0, 0, 0, 0.71, 0.57, 0.6));
  // cheek fluff
  for (const s of [-1, 1]) head.add(part(G.ico, shade(fur, 0.04), s * 0.52, -0.14, 0.12, 0.2, 0.16, 0.18));
  const hidesEars = ['beanie', 'cap', 'bucket'].includes(eq.hat?.shape);
  if (!hidesEars) {
    for (const s of [-1, 1]) {
      head.add(part(G.cone, fur, s * 0.45, 0.5, -0.02, 0.23, 0.44, 0.19, { ry: Math.PI / 4, rz: s * -0.22 }));
      head.add(part(G.cone, '#f4d6cc', s * 0.45, 0.5, 0.08, 0.11, 0.25, 0.09, { ry: Math.PI / 4, rz: s * -0.22 }));
    }
  }
  // thin whiskers
  for (const s of [-1, 1]) {
    head.add(part(G.cyl, '#e2d8c8', s * 0.74, -0.08, 0.3, 0.012, 0.44, 0.012, { rz: Math.PI / 2 + s * 0.16 }));
    head.add(part(G.cyl, '#e2d8c8', s * 0.74, -0.2, 0.28, 0.012, 0.4, 0.012, { rz: Math.PI / 2 + s * 0.02 }));
  }
  // 2D face (sleepy eyes, pink nose, ω mouth and blush)
  const faceMat = new THREE.MeshBasicMaterial({ map: faceTexture(eq.face?.shape), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 });
  const face = new THREE.Mesh(new THREE.PlaneGeometry(0.93, 0.76), faceMat);
  face.position.set(0, -0.02, 0.545);
  face.renderOrder = 2;
  head.add(face);

  // ---- hair
  if (eq.hair) {
    const hc = eq.hair.color, hs = eq.hair.shape;
    head.add(part(G.ico, hc, 0, 0.24, -0.04, 0.73, 0.38, 0.63));
    if (hs === 'bob') { head.add(part(G.ico, hc, -0.56, -0.06, -0.02, 0.18, 0.3, 0.32)); head.add(part(G.ico, hc, 0.56, -0.06, -0.02, 0.18, 0.3, 0.32)); }
    if (hs === 'twin') { for (const s of [-1, 1]) { head.add(part(G.ico, hc, s * 0.62, -0.3, -0.16, 0.15, 0.34, 0.17)); head.add(part(G.box, '#8fcf8c', s * 0.6, 0.0, -0.14, 0.13, 0.08, 0.13)); } }
    if (hs === 'spiky') { for (const [x, y, z] of [[0, 0.6, 0], [-0.26, 0.56, 0.02], [0.26, 0.56, 0.02], [-0.14, 0.54, -0.26], [0.14, 0.54, -0.26]]) head.add(part(G.cone, hc, x, y, z, 0.14, 0.34, 0.14, { ry: Math.PI / 4 })); }
    if (hs === 'long') { head.add(part(G.ico, hc, 0, -0.36, -0.32, 0.52, 0.75, 0.24)); for (const s of [-1, 1]) head.add(part(G.ico, hc, s * 0.52, -0.18, -0.06, 0.13, 0.42, 0.2)); }
    if (hs === 'buns') { for (const s of [-1, 1]) head.add(part(G.ico, hc, s * 0.36, 0.68, 0, 0.2, 0.2, 0.2)); }
    if (hs === 'curtains') { for (const s of [-1, 1]) head.add(part(G.box, hc, s * 0.2, 0.3, 0.44, 0.24, 0.28, 0.08, { rz: s * 0.3 })); }
    if (hs === 'messy') { for (const [x, y, z] of [[0, 0.48, 0.06], [-0.3, 0.4, -0.02], [0.3, 0.4, -0.02], [-0.14, 0.42, -0.28]]) head.add(part(G.ico, hc, x, y, z, 0.21, 0.17, 0.21)); }
  }

  // ---- hat
  if (eq.hat) {
    const hc = eq.hat.color, hs = eq.hat.shape;
    if (hs === 'beanie') { head.add(part(G.ico, '#1c1d22', 0, 0.34, 0, 0.68, 0.44, 0.61)); head.add(part(G.cyl, '#2a2b32', 0, 0.24, 0, 0.69, 0.16, 0.62)); }
    else if (hs === 'visor') { head.add(part(G.cyl, hc || '#bfe36b', 0, 0.34, 0, 0.65, 0.1, 0.58)); head.add(part(G.box, hc || '#bfe36b', 0, 0.34, 0.56, 0.84, 0.05, 0.36, { rx: 0.14 })); }
    else if (hs === 'bamboo_hat') { head.add(part(G.cone8, '#98b95a', 0, 0.62, 0.02, 0.98, 0.28, 0.86)); head.add(part(G.cyl, '#84a64c', 0, 0.5, 0, 1.16, 0.06, 1.0)); }
    else if (hs === 'cap') { head.add(part(G.ico, hc, 0, 0.36, 0, 0.67, 0.36, 0.6)); head.add(part(G.box, '#8fc7e8', 0, 0.34, 0.5, 0.84, 0.06, 0.36, { rx: 0.14 })); }
    else if (hs === 'beret') { head.add(part(G.ico, hc || '#1d1c21', 0.08, 0.54, -0.02, 0.64, 0.2, 0.56, { rz: -0.16 })); head.add(part(G.octa, hc || '#1d1c21', 0.1, 0.74, -0.02, 0.09, 0.09, 0.09)); }
    else if (hs === 'bucket') { head.add(part(G.cyl, hc, 0, 0.4, 0, 0.6, 0.32, 0.56)); head.add(part(G.cyl, hc, 0, 0.26, 0, 0.82, 0.08, 0.78)); head.add(part(G.cyl, '#8fcf8c', 0, 0.34, 0, 0.63, 0.08, 0.59)); }
    else if (hs === 'bunny') { head.add(part(G.cyl, '#f0ede4', 0, 0.44, 0, 0.66, 0.09, 0.6)); for (const s of [-1, 1]) { head.add(part(G.ico, hc, s * 0.24, 0.86, -0.02, 0.12, 0.42, 0.08, { rz: s * -0.12 })); head.add(part(G.ico, '#f3bccb', s * 0.24, 0.82, 0.04, 0.055, 0.28, 0.04, { rz: s * -0.12 })); } }
    else if (hs === 'cowboy') { head.add(part(G.cyl, hc, 0, 0.42, 0, 0.95, 0.08, 0.74)); head.add(part(G.cone8, hc, 0, 0.68, 0, 0.46, 0.46, 0.42)); head.add(part(G.cyl, '#f0d486', 0, 0.48, 0, 0.47, 0.07, 0.44)); }
    else if (hs === 'halo') { const halo = part(G.torus, '#bfeef2', 0, 0.82, 0, 0.42, 0.42, 0.42, { rx: Math.PI / 2, rough: 0.1 }); head.add(halo); }
    else if (hs === 'crown') { head.add(part(G.cyl, hc, 0, 0.62, 0, 0.34, 0.16, 0.34)); for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2; head.add(part(G.cone, '#cbc3d6', Math.cos(a) * 0.3, 0.76, Math.sin(a) * 0.3, 0.07, 0.22, 0.07)); head.add(part(G.octa, '#9b7bb8', Math.cos(a) * 0.3, 0.62, Math.sin(a) * 0.3, 0.05, 0.05, 0.05)); } }
  }

  // ---- headphones
  if (eq.headphones) {
    const hc = eq.headphones.color, hs = eq.headphones.shape;
    for (const s of [-1, 1]) {
      head.add(part(G.cyl, hc, s * 0.66, 0.02, 0, 0.17, 0.14, 0.22, { rz: Math.PI / 2 }));
      head.add(part(G.cyl, '#14151a', s * 0.6, 0.02, 0, 0.11, 0.1, 0.16, { rz: Math.PI / 2 }));
    }
    const band = part(G.torus, hc, 0, 0.28, 0, 0.56, 0.56, 0.56, { rx: Math.PI / 2, rz: 0, rough: 0.3 });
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
    if (as === 'earrings') for (const s of [-1, 1]) head.add(part(G.octa, ac, s * 0.6, 0.08, 0.16, 0.07, 0.09, 0.05));
    if (as === 'tote') body.add(part(G.box, ac, 0.44, 0.64, 0.17, 0.27, 0.35, 0.14));
    if (as === 'glasses') {
      const gm = new THREE.MeshBasicMaterial({ color: '#2b2b30' });
      for (const s of [-1, 1]) { const ring = new THREE.Mesh(new THREE.TorusGeometry(0.14, 0.025, 6, 14), gm); ring.position.set(s * 0.2, 0.0, 0.56); head.add(ring); }
      head.add(part(G.box, gm, 0, 0.0, 0.56, 0.14, 0.03, 0.03));
    }
    if (as === 'shades') {
      const gm = new THREE.MeshBasicMaterial({ color: '#15161a' });
      for (const s of [-1, 1]) head.add(part(G.box, gm, s * 0.2, 0.0, 0.56, 0.32, 0.2, 0.04));
      head.add(part(G.box, gm, 0, 0.04, 0.56, 0.12, 0.04, 0.04));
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
  pos: new THREE.Vector3(2.3, 0, 4.5),
  facing: 0.35,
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
  if (x * x + z * z > 41 * 41) return true;
  // fountain
  if (x * x + z * z < 2.75 * 2.75) return true;
  for (const c of colliders) {
    if (Math.abs(x - c.x) < c.hw + 0.42 && Math.abs(z - c.z) < c.hd + 0.42) return true;
  }
  return false;
}

const doorPos = new THREE.Vector3(0, 0, -15.6); // in front of City Hall (your room door)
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
  addCollider(doorPos.x, doorPos.z - 0.4, 1.0, 0.3);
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

// ---------------------------------------------------------------- movement + modes

function setMode(mode) {
  state.mode = mode;
  document.querySelectorAll('.wtab').forEach((b) => b.classList.toggle('is-on', b.dataset.mode === mode));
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
      : '<kbd>WASD</kbd> / arrows to walk · drag to look · <kbd>E</kbd> at the green door (City Hall) enters your room · walk through the clovers to collect them.';
  }
}

function onKey(e) {
  const tag = (e.target?.tagName || '').toLowerCase();
  if (tag === 'input' || tag === 'textarea') return;
  const k = e.key.toLowerCase();
  if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(k)) e.preventDefault();
  state.keys.add(k);
  if ((k === 'e' || k === 'enter') && !e.repeat) {
    if (state.catInRoom) setMode('explore');
    else if (Math.hypot(player.pos.x - doorPos.x, player.pos.z - doorPos.z) < 3.0) setMode('room');
    else if (Math.hypot(player.pos.x - doorPos.x, player.pos.z - doorPos.z) < 7) toast('Walk closer to the green "YOUR ROOM" arch at City Hall.', 1800);
  }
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
canvas.addEventListener('wheel', (e) => { e.preventDefault(); state.dist = Math.max(5, Math.min(17, state.dist + Math.sign(e.deltaY) * 0.9)); }, { passive: false });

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
  act.addEventListener('click', () => {
    if (state.catInRoom) setMode('explore');
    else if (Math.hypot(player.pos.x - doorPos.x, player.pos.z - doorPos.z) < 3.2) setMode('room');
    else toast('Find the green "YOUR ROOM" arch at City Hall (north of the plaza).', 2000);
  });
}

// ---------------------------------------------------------------- main loop

const clock = new THREE.Clock();
let camYaw = 0;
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
  if (waterMesh) waterMesh.position.y = 0.035 + Math.sin(t * 1.3) * 0.012;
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
    camera.position.lerp(new THREE.Vector3(0, 2.25, 6.3), Math.min(1, dt * 4));
    camera.lookAt(0, 1.15, -0.6);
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
        updateCloverDisplay();
        if (state.localPicked % 5 === 0) toast(`🍀 ${state.localPicked} clovers picked up on your walk!`, 1800);
      }
    }

    // camera follow
    const zoom = state.mode === 'dress' ? Math.min(state.dist, 5.4) : state.dist;
    const pitch = state.dragPitch;
    const camDist = zoom * (1 + pitch * 0.5);
    const desired = new THREE.Vector3(
      player.pos.x + Math.sin(camYaw) * camDist,
      2.6 + zoom * 0.42 + Math.max(0, -pitch) * 4,
      player.pos.z + Math.cos(camYaw) * camDist,
    );
    camera.position.lerp(desired, Math.min(1, dt * 4.2));
    camera.lookAt(player.pos.x, 1.15, player.pos.z);
  }
  renderer.render(scene, camera);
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
      <p>A soft little Y2K town: <b>Clover Cafe</b>, <b>Digicam</b>, <b>Pixel Arcade</b>, <b>Oddities</b>, <b>Wardrobe</b>, <b>Y2K Mart</b>, <b>Music Box</b>, <b>Bakery</b> and <b>City Hall</b> around the plaza. Walk around, collect the spinning clovers and visit the green <b>YOUR ROOM</b> arch in front of City Hall.</p>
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
      <p>• Collect clovers on the streets (they grow back).<br>• Try new outfits in <b>Dress up</b>.<br>• Buy clothes and furniture in the <b>Shop</b>.<br>• Decorate your room, house or mansion in <b>Room</b>.<br>• In Discord: <code>look</code>, <code>office</code>, <code>duel @user</code>, <code>rizz @user</code>, <code>family</code>, <code>collect</code>, <code>trade</code>, <code>marry</code>.</p>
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

  const q = new URLSearchParams(location.search);
  if (q.get('welcome')) toast('Discord login worked. Welcome home!', 3000);
  else if (q.get('login') === 'error') toast('Discord login did not finish. Try the `link` code instead.', 3200);
  else if (q.get('login') === 'link') toast('Discord login is not set up here. Use a link code from Discord.', 3200);
  else if (state.me?.user) toast(`Welcome back, ${state.me.user.name}!`, 2200);

  setMode('explore');
  updateHeader();
  updateCloverDisplay();
  loadingEl.classList.add('is-gone');
  setTimeout(() => loadingEl.remove(), 500);
  requestAnimationFrame(tick);
}

boot().catch((err) => {
  console.error('[world]', err);
  if (loadingEl) loadingEl.innerHTML = '<span class="loader-cat">😿</span><span>The valley could not load. Refresh and try again.</span>';
});
