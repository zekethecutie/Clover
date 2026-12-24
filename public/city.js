/* Clover World city layout v14 — dense street-grid city inspired by Tokyo and Chinese cities.
 * 3 avenues each way (main at 0, side at ±42) form 16 blocks.
 * Inner blocks: 26×26 (lot 21×21 after sidewalk). Outer blocks: 17.5–26 deep.
 * Every placement is deterministic (seeded RNG): the layout never uses Math.random.
 * Exports buildCityLayout(ctx) → stats + minimap data.
 */

export function buildCityLayout(ctx) {
  const {
    THREE, G, part, mat, shade, rng, cityGroup, colliders, pickups, bubbles, cars, trafficLights,
    flags, ducks, neonMats, spinners, addBuilding, addTree, addLamp, addBench, addTrafficLight,
    addBusStop, addFlag, makeCar, ringPoint, addCollider, makeGlowTexture, doorPos, setWater,
  } = ctx;

  const HALF = 67;                 // outer block edge
  const AV = [-42, 0, 42];         // avenue centre lines
  const halfOf = (c) => (c === 0 ? 6 : 5);
  const WALK = 2.5;                // sidewalk width
  const XS = [[-HALF, -49.5], [-34.5, -8.5], [8.5, 34.5], [49.5, HALF]];
  const blocks = [];
  for (let iz = 0; iz < 4; iz++) for (let ix = 0; ix < 4; ix++) {
    blocks.push({ ix, iz, x0: XS[ix][0], x1: XS[ix][1], z0: XS[iz][0], z1: XS[iz][1] });
  }
  const lotOf = (b) => ({ x0: b.x0 + WALK, x1: b.x1 - WALK, z0: b.z0 + WALK, z1: b.z1 - WALK });

  const roadMat = mat('#6f7d86', { rough: 0.93 });
  const walkMat = mat('#dcd5c3', { rough: 0.9 });
  const lotPave = mat('#e6dfcd', { rough: 0.9 });
  const lotGrass = mat('#a8d49e', { rough: 0.95 });
  const lotChina = mat('#d9cdb4', { rough: 0.9 });
  const dashMat = mat('#f4ecd4', { rough: 0.8 });
  const stripeMat = mat('#fbf7ec', { rough: 0.8 });

  const DISTRICTS = {
    tokyo: { bg: ['#f2ead9', '#e8e2d2', '#eef0ea', '#efe0c6', '#e3e8e5'], accent: ['#3d7f6a', '#3f6f9a', '#8a3f3f', '#4f6f5a', '#b99a3e'], roof: ['#8f9a98', '#6f7f86', '#9a8f80', '#7c8a8f'], neon: [0, 0, 0, 0xff6aa8] },
    shibuya: { bg: ['#fbe4ee', '#e9e2f7', '#fdf0e4', '#e2f0f6', '#fce9ef'], accent: ['#e2579a', '#7a55b0', '#3c9fc4', '#e277a3', '#d98f52'], roof: ['#c48b9f', '#9a8bb8', '#86b3c4'], neon: [0xff7ad1, 0x7ae8ff, 0xffe07a, 0] },
    akiba: { bg: ['#e4ebf0', '#dde6ec', '#f0f2f4', '#e6eef2', '#e9e6f2'], accent: ['#3f8fb0', '#4f6fa8', '#7a55b0', '#2f9a8a'], roof: ['#8aa6b2', '#93a9b2', '#9a8bb8'], neon: [0x7ae8ff, 0xb48cff, 0x7affc8, 0xff8ad6] },
    china: { bg: ['#f6e7cf', '#f3e2c8', '#efe9d8', '#f4dfd0', '#ecdcc4'], accent: ['#b43a32', '#c98a2e', '#2f7a5a', '#8f2f2a', '#3a6a7a'], roof: ['#5a4a44', '#6a4f44', '#4f5a52', '#7a4a3e'], neon: [0, 0, 0, 0xffb04a] },
    outer: { bg: ['#f0e9dc', '#e7e2d8', '#f2ece2', '#e4e9ea', '#ece6ee'], accent: ['#5a7fa0', '#6f9a76', '#a07a55', '#7a6a9a'], roof: ['#9fa9ad', '#8f9a9f', '#a3a89a'], neon: [0, 0, 0, 0] },
  };
  const STYLES = {
    tokyo: ['shop', 'shop', 'glass', 'gable', 'shop'],
    shibuya: ['shop', 'glass', 'shop', 'gable'],
    akiba: ['glass', 'shop', 'glass', 'shop'],
    china: ['gable', 'gable', 'shop', 'gable'],
    outer: ['shop', 'gable', 'glass', 'shop'],
  };
  const POOL = {
    tokyo: ['SOBA', 'CURRY', 'OPTICS', 'WATCH', 'TEA ROOM', 'PRINT', 'SHOES'],
    shibuya: ['SWEETS', 'OISHII', 'MOMO', 'SAKURA', 'HANA', 'CAFE 24', 'CHOCO'],
    akiba: ['RETRO', 'PARTS', 'ROBOT', 'CARD SHOP', 'HOBBY', 'RADIO'],
    china: ['BAO', 'CONGEE', 'TEA', 'SPICE', 'RICE', 'TOFU', 'WOK'],
    outer: ['CORNER STORE', 'LAUNDRY', 'PET SHOP', 'POST', 'FLORIST', 'STUDIO'],
  };
  const VWORDS = ['ラーメン', 'カラオケ', '電気', '撮影', '珈琲', '本', '薬', '古着', '音楽', 'ゲーム', '居酒屋', '寿司', '麺', '茶', '花', '写真', '美容', '玩具', '菓子', '食堂'];
  const CWORDS = ['茶', '酒', '麺', '肉', '魚', '野菜', '果物', '菓子', '食堂', '商店', '市場', '本屋', '薬', '湯', '宿', '珈琲'];
  const FONT_CJK = '"DotGothic16", "Silkscreen", sans-serif';
  const FONT_EN = 'Silkscreen, "Courier New", monospace';
  const hasCJK = (t) => /[^\x00-\x7f]/.test(t);

  // ------------------------------------------------------------ canvas sign textures (cached)

  const vCache = new Map();
  function verticalTex(text, bg, fg) {
    const key = text + bg + fg;
    if (vCache.has(key)) return vCache.get(key);
    const c = document.createElement('canvas'); c.width = 128; c.height = 512;
    const g = c.getContext('2d');
    g.fillStyle = bg; g.beginPath(); g.roundRect(4, 4, 120, 504, 18); g.fill();
    g.fillStyle = 'rgba(255,255,255,0.22)'; g.beginPath(); g.roundRect(12, 12, 104, 40, 12); g.fill();
    g.strokeStyle = 'rgba(255,255,255,0.55)'; g.lineWidth = 5; g.beginPath(); g.roundRect(8, 8, 112, 496, 15); g.stroke();
    const chars = [...text];
    const n = Math.min(chars.length, 6);
    const cell = Math.min(100, (496 - 28) / n);
    const cjk = hasCJK(text);
    const fs = Math.round(cjk ? cell * 0.82 : cell * 0.72);
    g.font = `700 ${fs}px ${cjk ? FONT_CJK : FONT_EN}`;
    g.fillStyle = fg; g.textAlign = 'center'; g.textBaseline = 'middle';
    const top = 256 - (n * cell) / 2;
    for (let i = 0; i < n; i++) g.fillText(chars[i], 64, top + cell * (i + 0.52));
    const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
    vCache.set(key, tex);
    return tex;
  }

  const pCache = new Map();
  function plaqueTex(text, bg, fg) {
    const key = text + bg + fg;
    if (pCache.has(key)) return pCache.get(key);
    const c = document.createElement('canvas'); c.width = 512; c.height = 128;
    const g = c.getContext('2d');
    g.fillStyle = '#f2c14e'; g.beginPath(); g.roundRect(4, 6, 504, 116, 14); g.fill();
    g.fillStyle = bg; g.beginPath(); g.roundRect(14, 16, 484, 96, 8); g.fill();
    g.fillStyle = 'rgba(255,255,255,0.14)'; g.beginPath(); g.roundRect(20, 20, 472, 20, 6); g.fill();
    const cjk = hasCJK(text);
    g.fillStyle = fg; g.textAlign = 'center'; g.textBaseline = 'middle';
    const label = text.slice(0, 8);
    let fs = cjk ? 64 : 46;
    g.font = `700 ${fs}px ${cjk ? FONT_CJK : FONT_EN}`;
    while (g.measureText(label).width > 440 && fs > 20) { fs -= 2; g.font = `700 ${fs}px ${cjk ? FONT_CJK : FONT_EN}`; }
    g.fillText(label, 256, 68);
    const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
    pCache.set(key, tex);
    return tex;
  }

  const BBS = [
    ['CLOVER 109', '#ff9ad8', '#7a3fa8'], ['AERO COLA', '#8fd0e6', '#1f5f7a'], ['PIXEL HEIGHTS', '#ffe08f', '#a04f22'],
    ['TOKYO NIGHT', '#7a55b0', '#ffd2f0'], ['Y2K MALL', '#b6e2b0', '#226b48'], ['GAME CENTER', '#2b355f', '#8fe0c2'],
  ];
  const bbCache = new Map();
  function billboardTex(i) {
    const k = ((i % BBS.length) + BBS.length) % BBS.length;
    if (bbCache.has(k)) return bbCache.get(k);
    const [text, bg, fg] = BBS[k];
    const c = document.createElement('canvas'); c.width = 512; c.height = 256;
    const g = c.getContext('2d');
    const grad = g.createLinearGradient(0, 0, 512, 256);
    grad.addColorStop(0, shade(bg, 0.12)); grad.addColorStop(1, shade(bg, -0.14));
    g.fillStyle = grad; g.fillRect(0, 0, 512, 256);
    g.fillStyle = 'rgba(255,255,255,0.22)';
    for (const [x, y, r] of [[70, 56, 46], [440, 210, 60], [410, 52, 26], [90, 210, 30]]) { g.beginPath(); g.arc(x, y, r, 0, 6.3); g.fill(); }
    g.fillStyle = 'rgba(255,255,255,0.9)';
    g.beginPath(); g.moveTo(26, 22); g.lineTo(36, 46); g.lineTo(60, 56); g.lineTo(36, 66); g.lineTo(26, 90); g.lineTo(16, 66); g.lineTo(-8, 56); g.lineTo(16, 46); g.closePath(); g.fill();
    g.font = `700 64px ${FONT_EN}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = fg;
    let fs = 64;
    while (g.measureText(text).width > 430 && fs > 26) { fs -= 3; g.font = `700 ${fs}px ${FONT_EN}`; }
    g.fillText(text, 256, 132);
    g.strokeStyle = 'rgba(255,255,255,0.85)'; g.lineWidth = 10; g.strokeRect(10, 10, 492, 236);
    const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
    bbCache.set(k, tex);
    return tex;
  }

  const vendCache = new Map();
  function vendingTex(body, accent) {
    const key = body + accent;
    if (vendCache.has(key)) return vendCache.get(key);
    const c = document.createElement('canvas'); c.width = 128; c.height = 256;
    const g = c.getContext('2d');
    g.fillStyle = body; g.fillRect(0, 0, 128, 256);
    g.fillStyle = '#eaf6fb'; g.fillRect(10, 14, 108, 138);
    const cols = ['#e2579a', '#3c9fc4', '#f2c14e', '#57a36d', '#f08a4b', '#7a55b0'];
    for (let r = 0; r < 3; r++) {
      g.fillStyle = '#c9d6da'; g.fillRect(14, 66 + r * 28, 100, 4);
      for (let i = 0; i < 5; i++) { g.fillStyle = cols[(r * 2 + i) % cols.length]; g.fillRect(18 + i * 20, 36 + r * 28, 13, 26); }
    }
    g.fillStyle = accent; g.fillRect(0, 0, 128, 12); g.fillRect(0, 158, 128, 8);
    g.fillStyle = '#2c3436'; g.fillRect(16, 190, 96, 36);
    g.fillStyle = '#8fe0c2'; g.fillRect(24, 198, 40, 10);
    const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
    vendCache.set(key, tex);
    return tex;
  }

  // ------------------------------------------------------------ ground + road grid

  {
    const grass = part(G.cyl, '#9fcb96', 0, -0.06, 0, 170, 0.12, 170, { shadow: false, rough: 0.96 });
    grass.receiveShadow = true; cityGroup.add(grass);
    const slab = (x0, x1, z0, z1, y, th, m) => {
      const r = part(G.box, m, (x0 + x1) / 2, y, (z0 + z1) / 2, x1 - x0, th, z1 - z0, { shadow: false });
      r.receiveShadow = true; cityGroup.add(r);
    };
    // Vertical avenues run the full length; horizontal slabs stop at them (no z-fighting).
    for (const c of AV) { const hw = halfOf(c); slab(c - hw, c + hw, -HALF - 2, HALF + 2, 0.01, 0.04, roadMat); }
    for (const c of AV) {
      const hw = halfOf(c);
      for (let i = 0; i <= AV.length; i++) {
        const x0 = i === 0 ? -HALF - 2 : AV[i - 1] + halfOf(AV[i - 1]);
        const x1 = i === AV.length ? HALF + 2 : AV[i] - halfOf(AV[i]);
        slab(x0, x1, c - hw, c + hw, 0.012, 0.04, roadMat);
      }
    }
    // Block slabs: sidewalk ring + interior lot surface
    for (const b of blocks) {
      slab(b.x0, b.x1, b.z0, b.z1, 0.04, 0.08, walkMat);
      const lot = lotOf(b);
      const zone = zoneOf(b);
      const m = zone === 'park' || zone === 'mansion' || zone === 'outer' ? lotGrass : zone === 'china' ? lotChina : lotPave;
      slab(lot.x0, lot.x1, lot.z0, lot.z1, 0.046, 0.086, m);
    }
    // sidewalk strips in the 2.5 m gaps between the road edges and the blocks
    const beds = [[-67, -49.5, 'block'], [-49.5, -47, 'walk'], [-47, -37, 'road'], [-37, -34.5, 'walk'], [-34.5, -8.5, 'block'], [-8.5, -6, 'walk'], [-6, 6, 'road'], [6, 8.5, 'walk'], [8.5, 34.5, 'block'], [34.5, 37, 'walk'], [37, 47, 'road'], [47, 49.5, 'walk'], [49.5, 67, 'block']];
    for (const [x0, x1, tx] of beds) for (const [z0, z1, tz] of beds) {
      if (tx === 'road' || tz === 'road') continue;
      if (tx === 'block' && tz === 'block') continue;
      slab(x0, x1, z0, z1, 0.04, 0.08, walkMat);
    }
    // lane dashes, skipped inside intersections and crosswalk zones
    for (const c of AV) {
      const hw = halfOf(c);
      for (let v = -63; v <= 63; v += 4.6) {
        if (AV.some((a) => Math.abs(v - a) < halfOf(a) + 4.2)) continue;
        cityGroup.add(part(G.box, dashMat, c, 0.035, v, 0.22, 0.02, 2.0, { shadow: false }));
        cityGroup.add(part(G.box, dashMat, v, 0.035, c, 2.0, 0.02, 0.22, { shadow: false }));
      }
      // crosswalks around every intersection
      for (const a of AV) {
        const hx = c === 0 ? 6 : 5, hz = halfOf(a);
        // across the vertical road on both sides of the junction
        for (const zz of [a - hz - 1.4, a + hz + 1.4]) {
          for (let x = c - hx + 0.45; x <= c + hx - 0.45; x += 0.96) cityGroup.add(part(G.box, stripeMat, x, 0.038, zz, 0.5, 0.02, 2.0, { shadow: false }));
        }
        // across the horizontal road
        for (const xx of [c - hw - 1.4, c + hw + 1.4]) {
          for (let z = a - hz + 0.45; z <= a + hz - 0.45; z += 0.96) cityGroup.add(part(G.box, stripeMat, xx, 0.038, z, 2.0, 0.02, 0.5, { shadow: false }));
        }
      }
    }
    // manhole covers on the main avenues
    const manMat = mat('#5c686e', { rough: 0.7, metal: 0.3 });
    for (const [x, z] of [[-16, 2.4], [15, -2.6], [30, 2.2], [2.4, 22], [-2.5, -30], [-44.5, 14], [44, -18], [18, 44.5], [-20, -44]]) {
      const mh = part(G.cyl, manMat, x, 0.033, z, 0.42, 0.02, 0.42, { shadow: false });
      cityGroup.add(mh);
    }
  }

  // ------------------------------------------------------------ layout helpers

  function zoneOf(b) {
    const k = b.ix + ',' + b.iz;
    if (k === '2,1') return 'tokyo';
    if (k === '2,2') return 'shibuya';
    if (k === '1,2') return 'china';
    if (k === '1,1') return 'akiba';
    if (k === '2,0') return 'park';
    if (k === '0,3') return 'mansion';
    return 'outer';
  }
  function onAnyRoad(x, z, m = 0) {
    for (const c of AV) {
      const hw = halfOf(c) + m;
      if (Math.abs(x - c) < hw && Math.abs(z) < HALF + 2) return true;
      if (Math.abs(z - c) < hw && Math.abs(x) < HALF + 2) return true;
    }
    return false;
  }
  function freeAt(x, z, pad = 0.6) {
    if (onAnyRoad(x, z, 0.12)) return false;
    if (Math.abs(x) > HALF || Math.abs(z) > HALF) return false;
    for (const c of colliders) {
      const dx = x - c.x, dz = z - c.z;
      let lx = dx, lz = dz;
      if (c.ry) { const cs = Math.cos(c.ry), sn = Math.sin(c.ry); lx = dx * cs - dz * sn; lz = dx * sn + dz * cs; }
      if (Math.abs(lx) < c.hw + pad && Math.abs(lz) < c.hd + pad) return false;
    }
    return true;
  }
  const rPick = (r, arr) => arr[Math.floor(r() * arr.length) % arr.length];

  function lantern(x, y, z) {
    const g = new THREE.Group();
    g.add(part(G.cyl, '#3a2a24', 0, 0.45, 0, 0.018, 0.42, 0.018, { shadow: false }));
    g.add(part(G.sph, mat('#e0443a', { emissive: 0xff5a3a, ei: 0.55, rough: 0.5, smooth: true }), 0, 0.07, 0, 0.24, 0.29, 0.24, { shadow: false }));
    g.add(part(G.cyl, '#f2c14e', 0, 0.33, 0, 0.1, 0.05, 0.1, { shadow: false }));
    g.add(part(G.cyl, '#f2c14e', 0, -0.19, 0, 0.1, 0.05, 0.1, { shadow: false }));
    g.position.set(x, y, z);
    return g;
  }
  function vsign(text, bg, fg, hgt, x, z, y0) {
    const face = new THREE.MeshBasicMaterial({ map: verticalTex(text, bg, fg) });
    const trim = mat('#2c3436', { rough: 0.6 });
    const m = new THREE.Mesh(new THREE.BoxGeometry(0.16, hgt, 0.8), [face, face, trim, trim, trim, trim]);
    m.position.set(x, y0 + hgt / 2, z);
    m.castShadow = true;
    return m;
  }

  let bCounter = 0;
  let bCount = 0;

  function decorate(g, b) {
    const { w, d, h, style, district, name, accent, roof, r } = b;
    const front = d / 2;
    // wall air-conditioner unit
    if (r() > 0.45) {
      const side = r() > 0.5 ? 1 : -1;
      g.add(part(G.box, '#d9ddd8', side * (w / 2 + 0.22), 3.1 + r() * 0.9, (r() - 0.5) * d * 0.5, 0.5, 0.55, 0.66));
    }
    if (district === 'china') {
      // upturned tile eaves at the four roof corners
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
        g.add(part(G.cone, shade(roof, 0.14), sx * w * 0.42, h + 0.86, sz * d * 0.46, 0.17, 0.6, 0.17, { ry: Math.PI / 4, rz: -sx * 0.8, rx: sz * 0.5 }));
      }
      // red lanterns hanging over the shopfront
      for (const sx of [-1, 1]) g.add(lantern(sx * w * 0.3, 2.45, front + 0.58));
      // gold-on-red name plaque
      const pw = Math.min(w * 0.66, 2.8);
      const pl = new THREE.Mesh(new THREE.PlaneGeometry(pw, pw * 0.26), new THREE.MeshBasicMaterial({ map: plaqueTex(name, '#8f2f2a', '#f6d98a') }));
      pl.position.set(0, 3.42, front + 0.1); g.add(pl);
      if (style === 'gable' && w > 6.2) g.add(part(G.box, shade(roof, -0.06), 0, h + 0.62 + w * 0.44, 0, w * 0.5, 0.18, d * 0.86));
      return;
    }
    // vertical signboards on the facade edge (Tokyo / Shibuya / Akiba / outer)
    const signH = Math.min(3.8, Math.max(2.0, h - 3.1));
    const word = rPick(r, VWORDS);
    const sbg = rPick(r, ['#d94a4a', '#2f6f8a', '#3a8a5f', '#7a55b0', '#e08a2e', '#2b355f']);
    g.add(vsign(word, sbg, r() > 0.4 ? '#fff7e0' : '#ffe08f', signH, w / 2 - 0.38, front + 0.46, 2.7));
    if (w > 6.0 && r() > 0.45) {
      g.add(vsign(rPick(r, VWORDS), rPick(r, ['#2b355f', '#b43a32', '#3c9fc4', '#e2579a']), '#fff7e0', signH * 0.86, -(w / 2 - 0.38), front + 0.42, 2.8));
    }
    // noren curtain on food shops
    if (/RAMEN|SUSHI|SOBA|NOODLE|UDON|TEA|BAKERY|CURRY|CREPE|SWEETS|CONGEE|WOK/.test(name)) {
      for (let k = -1; k <= 1; k++) g.add(part(G.box, accent, k * w * 0.13, 2.16, front + 0.58, w * 0.115, 0.6, 0.04, { shadow: false }));
    }
    // bright front billboard in the neon districts
    if ((district === 'shibuya' || district === 'akiba') && h >= 8.4 && r() > 0.35) {
      const bw = Math.min(w * 0.84, 5.6), bh = bw * 0.42;
      const by = Math.min(h - 0.55 - bh / 2, h + 0.2);
      const bb = new THREE.Mesh(new THREE.PlaneGeometry(bw, bh), new THREE.MeshBasicMaterial({ map: billboardTex(Math.floor(r() * BBS.length)) }));
      bb.position.set(0, by, front + 0.16); g.add(bb);
      g.add(part(G.box, '#39454a', 0, by, front + 0.07, bw + 0.16, bh + 0.16, 0.1));
    }
    // apartment balconies on the outer ring
    if (district === 'outer' && style === 'shop') {
      for (let fl = 0; fl < 2; fl++) {
        const y = 4.55 + fl * 2.55;
        if (y > h - 1.2) break;
        g.add(part(G.box, shade(accent, 0.24), 0, y, front + 0.3, w * 0.8, 0.08, 0.6));
        g.add(part(G.box, '#eef1ec', 0, y + 0.32, front + 0.56, w * 0.8, 0.5, 0.05, { opacity: 0.65 }));
      }
    }
    if (style === 'shop' && r() > 0.55) g.add(part(G.cyl, '#c9c4b8', w * 0.22, h + 0.66, -d * 0.2, 0.36, 0.66, 0.36));
  }

  function fillRow(district, side, edge, a0, a1, depth, names, opts = {}) {
    const pal = DISTRICTS[district];
    const r = rng((opts.seed || 100) * 31 + 7);
    const list = [...(names || [])];
    const minW = opts.minW ?? 4.4, maxW = opts.maxW ?? 7.2;
    const floorsSpan = opts.floors ?? 3;
    const styles = opts.styles || STYLES[district];
    let cursor = a0 + 0.15;
    const end = a1 - 0.15;
    let guard = 0;
    while (end - cursor > 3.0 && guard++ < 14) {
      const rem = end - cursor;
      let w = minW + r() * (maxW - minW);
      if (rem - w < 3.8) w = rem;
      w = Math.min(w, rem);
      const d = depth + (r() - 0.5) * 1.0;
      const floors = 2 + Math.floor(r() * floorsSpan);
      const h = 3.2 + floors * 1.85 + r() * 0.5;
      const style = opts.style || rPick(r, styles);
      const name = list.length ? list.shift() : rPick(r, POOL[district]);
      const bg = rPick(r, pal.bg), accent = rPick(r, pal.accent), roof = rPick(r, pal.roof);
      const neon = rPick(r, pal.neon);
      const center = cursor + w / 2;
      let x, z, ry;
      if (side === 'maxZ') { ry = 0; x = center; z = edge - d / 2; }
      else if (side === 'minZ') { ry = Math.PI; x = center; z = edge + d / 2; }
      else if (side === 'maxX') { ry = Math.PI / 2; x = edge - d / 2; z = center; }
      else { ry = -Math.PI / 2; x = edge + d / 2; z = center; }
      const seed = (opts.seed || 100) * 13 + (bCounter++) * 7 + 3;
      const g = addBuilding({ x, z, w, d, h, name, bg, accent, fg: '#22302a', roof, ry, style, sign: true, neon: neon || 0, seed });
      decorate(g, { w, d, h, style, district, name, accent, roof, bg, r });
      bCount++;
      cursor += w + 0.2 + r() * 0.3;
    }
  }

  // ------------------------------------------------------------ inner blocks

  // NE inner block: City Hall + civic offices (Tokyo / Marunouchi style)
  {
    const hall = addBuilding({ x: 21.5, z: -15.1, w: 13, d: 8.2, h: 9.4, name: 'CITY HALL', bg: '#f2ecdc', accent: '#3d7f6a', fg: '#22302a', roof: '#9fb7a6', style: 'civic', seed: 9001 });
    bCount++;
    hall.add(part(G.box, '#e9e2d0', 0, 0.005, 5.1, 13.6, 0.1, 1.8, { shadow: false }));
    const tw = new THREE.Group();
    tw.add(part(G.box, '#ece5d2', 0, 6.2, 0, 3.0, 12.4, 3.0));
    tw.add(part(G.box, '#e2dac4', 0, 12.5, 0, 3.5, 0.3, 3.5));
    tw.add(part(G.cone8, '#5f9a86', 0, 14.2, 0, 2.4, 3.0, 2.4));
    tw.add(part(G.octa, '#f6d976', 0, 15.9, 0, 0.26, 0.26, 0.26));
    tw.add(part(G.cyl, '#fbf6e6', 0, 10.6, 1.56, 0.86, 0.14, 0.86, { rx: Math.PI / 2 }));
    tw.add(part(G.box, '#5a655f', 0, 10.84, 1.64, 0.06, 0.38, 0.03, { shadow: false }));
    const hand = new THREE.Group(); hand.position.set(0, 10.6, 1.66);
    hand.add(part(G.box, '#3c4642', 0, 0.22, 0, 0.07, 0.46, 0.03, { shadow: false }));
    tw.add(hand);
    spinners.push({ obj: hand, axis: 'z', speed: 0.14 });
    tw.position.set(0, 0, -0.8);
    hall.add(tw);
    addCollider(21.5, -15.9, 1.9, 1.9, 0, 18);
    doorPos.set(21.5, 0, -8.0);
    addBuilding({ x: 13.0, z: -14.7, w: 3.5, d: 7.2, h: 6.6, name: 'CLOVER BANK', bg: '#f5efd9', accent: '#b99a3e', fg: '#22302a', roof: '#c2b184', style: 'shop', seed: 9002 });
    addBuilding({ x: 30.0, z: -14.7, w: 3.5, d: 7.2, h: 6.0, name: 'FLOWER', bg: '#fbe7ef', accent: '#d47fa2', fg: '#22302a', roof: '#c48b9f', style: 'gable', seed: 9003 });
    bCount += 2;
    fillRow('tokyo', 'minZ', -32, 11, 32, 5.6, ['SKY OFFICES', 'TOKYO PRESS', 'SUSHI'], { seed: 9010, floors: 3 });
    fillRow('tokyo', 'minX', 11, -26.2, -19.5, 5.4, ['CIVIC ANNEX'], { seed: 9011, minW: 6, maxW: 7, floors: 2, styles: ['glass', 'civic'] });
    fillRow('tokyo', 'maxX', 32, -26.2, -19.5, 5.4, ['TOKYO GRAND'], { seed: 9012, minW: 6, maxW: 7, floors: 4, styles: ['tower', 'glass'] });
    // rear courtyard between City Hall and the back row
    addTree(19.2, -22.8, 0.95, 1); addTree(24.2, -23.6, 0.9, 4); addBench(22.4, -21.0, 0); addLamp(17.6, -23.8);
  }

  // SE inner block: Shibuya — neon department store, arcade, fashion
  {
    fillRow('shibuya', 'minZ', 11, 11, 32, 5.6, ['CLOVER CAFE', 'WARDROBE', 'PIXEL ARCADE', 'AERO COLA'], { seed: 9100 });
    fillRow('shibuya', 'maxX', 32, 17.3, 32, 5.6, ['MUSIC BOX', 'CREPE', 'VINYL'], { seed: 9101 });
    fillRow('shibuya', 'maxZ', 32, 11, 32, 5.6, ['KARAOKE', 'RAMEN', 'GAME CENTER', 'PURIKURA'], { seed: 9102 });
    fillRow('shibuya', 'minX', 11, 17.3, 32, 5.6, ['DIGICAM', 'BAKERY'], { seed: 9103 });
    // round department store (Shibuya 109 style) in the middle of the block
    const dep = new THREE.Group();
    const bodyCol = mat('#e8ecef', { rough: 0.32, metal: 0.35 });
    dep.add(part(new THREE.CylinderGeometry(3.6, 3.6, 15.5, 24), bodyCol, 0, 7.75, 0));
    for (let i = 0; i < 4; i++) dep.add(part(new THREE.CylinderGeometry(3.66, 3.66, 1.0, 24), '#8ec8dc', 0, 3.2 + i * 3.0, 0, 1, 1, 1, { rough: 0.12, opacity: 0.92 }));
    const pinkRing = new THREE.MeshStandardMaterial({ color: '#ff8ad6', emissive: '#ff8ad6', emissiveIntensity: 0.9, roughness: 0.4 });
    neonMats.push({ mat: pinkRing, speed: 2.1, phase: 1.2 });
    dep.add(part(new THREE.CylinderGeometry(3.78, 3.78, 0.34, 24), pinkRing, 0, 15.1, 0));
    dep.add(part(new THREE.CylinderGeometry(2.4, 2.8, 0.8, 24), '#dfe3e8', 0, 15.8, 0));
    dep.add(part(G.cyl, '#b9c2c4', 0, 17.2, 0, 0.1, 2.2, 0.1));
    const bb109 = new THREE.Mesh(new THREE.PlaneGeometry(4.4, 2.2), new THREE.MeshBasicMaterial({ map: billboardTex(0), side: THREE.DoubleSide }));
    bb109.position.set(0, 12.2, 3.66); dep.add(bb109);
    dep.add(part(G.box, '#3a4550', 0, 1.3, 3.52, 2.4, 2.6, 0.5));
    dep.position.set(21.5, 0, 21.5);
    cityGroup.add(dep);
    addCollider(21.5, 21.5, 3.85, 3.85, 0, 18);
  }

  // SW inner block: Chinatown — tile roofs, red lanterns, tea houses, pagoda
  {
    fillRow('china', 'minZ', 11, -32, -11, 5.6, ['TEA HOUSE', 'DUMPLING', 'BAKERY', 'HERBS'], { seed: 9200 });
    fillRow('china', 'maxZ', 32, -32, -11, 5.6, ['JADE', 'LANTERN', 'NOODLES'], { seed: 9201 });
    fillRow('china', 'maxX', -11, 17.3, 32, 5.6, ['BOOKS', 'SILK'], { seed: 9202 });
    fillRow('china', 'minX', -32, 17.3, 32, 5.6, ['MARKET', 'TEA GARDEN'], { seed: 9203 });
    // four-tier pagoda in the middle of the block
    const pg = new THREE.Group();
    pg.add(part(G.cyl6, '#d9cdb4', 0, 0.3, 0, 4.2, 0.6, 4.2));
    const red = mat('#b43a32', { rough: 0.6 });
    const cream = mat('#f3e6c8', { rough: 0.8 });
    const tile = mat('#3f5a52', { rough: 0.7 });
    const gold = mat('#f2c14e', { rough: 0.3, metal: 0.5, emissive: 0xf2c14e, ei: 0.25 });
    let py = 0.6;
    for (let t = 0; t < 4; t++) {
      const tw2 = 3.2 - t * 0.5, bh = 2.4 - t * 0.25;
      pg.add(part(G.box, red, 0, py + bh / 2, 0, tw2, bh, tw2));
      for (const s of [-1, 1]) {
        pg.add(part(G.box, cream, s * tw2 * 0.24, py + bh * 0.5, tw2 / 2 + 0.02, tw2 * 0.22, bh * 0.6, 0.06, { shadow: false }));
        pg.add(part(G.box, cream, tw2 / 2 + 0.02, py + bh * 0.5, s * tw2 * 0.24, 0.06, bh * 0.6, tw2 * 0.22, { shadow: false }));
      }
      pg.add(part(G.box, tile, 0, py + bh + 0.06, 0, tw2 + 1.0, 0.14, tw2 + 1.0));
      pg.add(part(G.cone8, tile, 0, py + bh + 0.62, 0, (tw2 + 0.9) * 0.82, 0.86, (tw2 + 0.9) * 0.82));
      py += bh + 0.95;
    }
    pg.add(part(G.cyl, gold, 0, py + 0.55, 0, 0.12, 1.5, 0.12));
    pg.add(part(G.octa, gold, 0, py + 1.5, 0, 0.22, 0.3, 0.22));
    pg.position.set(-21.5, 0, 21.5);
    cityGroup.add(pg);
    addCollider(-21.5, 21.5, 3.5, 3.5, 0, 22);
  }

  // NW inner block: Akihabara — electronics, games, manga, camera shops
  {
    fillRow('akiba', 'maxZ', -11, -32, -11, 5.6, ['Y2K MART', 'ODDITIES', 'TECH REPAIR', 'GADGET'], { seed: 9300 });
    fillRow('akiba', 'maxX', -11, -26.2, -16.8, 5.5, ['STUDIO', 'CAMERA'], { seed: 9301, styles: ['glass', 'shop'] });
    fillRow('akiba', 'minX', -32, -26.2, -16.8, 5.5, ['ELECTRIC TOWN'], { seed: 9302, minW: 7, maxW: 9, floors: 3, styles: ['glass'] });
    fillRow('akiba', 'minZ', -32, -32, -11, 5.6, ['ANIME', 'MANGA', 'PC SHOP'], { seed: 9303 });
    const ak = addBuilding({ x: -21.5, z: -21.5, w: 6.2, d: 6.2, h: 22, name: 'GAME TOWER', bg: '#dff1f6', accent: '#3c9fc4', fg: '#22302a', roof: '#86b3c4', style: 'glass', neon: 0x7ae8ff, seed: 9304 });
    bCount++;
    ak.add(vsign('ゲーム', '#7a3fa8', '#fff7e0', 6.5, -3.24, 0.9, 5.8));
    ak.add(vsign('電気', '#2f6f8a', '#ffe08f', 6.5, 3.24, 0.9, 5.8));
    ak.add(part(G.cyl, '#c9ced0', 0, 27.0, 0, 0.1, 3.2, 0.1));
    const star = part(G.octa, '#f6d976', 0, 29.0, 0, 1.0, 1.0, 1.0, { rough: 0.3, metal: 0.5, emissive: 0xf6d976, ei: 0.35 });
    ak.add(star); spinners.push({ obj: star, axis: 'y', speed: 0.55 });
    addCollider(-21.5, -21.5, 3.4, 3.4, 0, 30);
  }

  // ------------------------------------------------------------ outer blocks

  const B = (ix, iz) => blocks.find((bb) => bb.ix === ix && bb.iz === iz);

  function fillOuter(ix, iz, frontSide, frontNames, backNames, seed, floors = 4) {
    const lot = lotOf(B(ix, iz));
    const outerStyles = ['shop', 'gable', 'glass', 'tower', 'shop'];
    if (frontSide === 'maxZ' || frontSide === 'minZ') {
      const fEdge = frontSide === 'maxZ' ? lot.z1 : lot.z0;
      const bEdge = frontSide === 'maxZ' ? lot.z0 : lot.z1;
      fillRow('outer', frontSide, fEdge, lot.x0, lot.x1, 5.8, frontNames, { seed: seed + 1, floors, styles: outerStyles, minW: 4.6, maxW: 7.6 });
      fillRow('outer', frontSide === 'maxZ' ? 'minZ' : 'maxZ', bEdge, lot.x0, lot.x1, 5.6, backNames, { seed: seed + 2, floors: Math.max(2, floors - 1), styles: outerStyles, minW: 5, maxW: 8 });
    } else {
      const fEdge = frontSide === 'maxX' ? lot.x1 : lot.x0;
      const bEdge = frontSide === 'maxX' ? lot.x0 : lot.x1;
      fillRow('outer', frontSide, fEdge, lot.z0, lot.z1, 5.2, frontNames, { seed: seed + 1, floors, styles: outerStyles, minW: 4.6, maxW: 7.4 });
      fillRow('outer', frontSide === 'maxX' ? 'minX' : 'maxX', bEdge, lot.z0, lot.z1, 5.0, backNames, { seed: seed + 2, floors: Math.max(2, floors - 1), styles: outerStyles, minW: 5, maxW: 8 });
    }
  }

  fillOuter(1, 0, 'maxZ', ['BROADCAST', 'Y2K PLAZA'], ['MOCHI MOTEL', 'NORTH COURT'], 9410, 4);
  fillOuter(2, 3, 'minZ', ['HARBOR HOTEL'], ['SAKURA HEIGHTS', 'HANA HOUSE'], 9420, 4);
  fillOuter(1, 3, 'minZ', ['SUNRISE HEIGHTS', 'MAPLE COURT'], ['GREEN HOTEL', 'SOUTH COURT'], 9430, 3);
  fillOuter(0, 1, 'maxX', ['KOBAN', 'POST OFFICE', 'WEST GATE'], ['TOWER 42', 'WEST HEIGHTS'], 9440, 4);
  fillOuter(0, 2, 'maxX', ['NOODLE BAR', 'WEST COURT'], ['APEX HOTEL', 'GARDEN HEIGHTS'], 9450, 4);
  fillOuter(3, 1, 'minX', ['EAST GATE', 'EAST HEIGHTS'], ['TOKYO PRESS', 'EAST COURT'], 9460, 4);
  fillOuter(3, 2, 'minX', ['EAST PLAZA', 'CREPE HOUSE'], ['SUSHI BAR', 'EAST HOUSE'], 9470, 4);

  // corner towers
  {
    const ct = addBuilding({ x: 55.2, z: 55.2, w: 5.8, d: 5.8, h: 27, name: 'CLOVER TOWER', bg: '#dfeef4', accent: '#3f8fb0', fg: '#22302a', roof: '#9fb9c4', style: 'tower', neon: 0x9be8ff, seed: 9400 });
    bCount++;
    ct.add(part(G.cyl, '#c9ced0', 0, 32.4, 0, 0.09, 2.4, 0.09));
    const cstar = part(G.octa, '#f6d976', 0, 34.4, 0, 1.5, 1.5, 1.5, { rough: 0.3, metal: 0.5, emissive: 0xf6d976, ei: 0.35 });
    ct.add(cstar); spinners.push({ obj: cstar, axis: 'y', speed: 0.55 });
    addCollider(55.2, 55.2, 3.0, 3.0, 0, 38);
    addBuilding({ x: 61.3, z: 61.3, w: 5.8, d: 5.8, h: 20, name: 'PIXEL HEIGHTS', bg: '#ebe2f4', accent: '#7a55b0', fg: '#22302a', roof: '#9a8bb8', style: 'glass', neon: 0xff8ad6, seed: 9401 }); bCount++;
    addBuilding({ x: -55.2, z: -55.2, w: 5.8, d: 5.8, h: 24, name: 'SKY OFFICES', bg: '#e4eef6', accent: '#4f8fb0', fg: '#22302a', roof: '#9fb9c4', style: 'glass', seed: 9402 }); bCount++;
    addBuilding({ x: -61.3, z: -61.3, w: 5.8, d: 5.8, h: 18, name: 'AERO TOWER', bg: '#e6f1f2', accent: '#3c9fc4', fg: '#22302a', roof: '#9fb9c4', style: 'tower', seed: 9403 }); bCount++;
    addBuilding({ x: 55.2, z: -55.2, w: 5.8, d: 5.8, h: 19, name: 'NORTH HEIGHTS', bg: '#eef0e2', accent: '#6f9a5c', fg: '#22302a', roof: '#a3b08a', style: 'glass', seed: 9404 }); bCount++;
    addBuilding({ x: 61.3, z: -61.3, w: 5.8, d: 5.8, h: 15, name: 'KITA HOTEL', bg: '#f6ecdc', accent: '#c98a52', fg: '#22302a', roof: '#b99e7e', style: 'tower', seed: 9405 }); bCount++;
    addBuilding({ x: -55.2, z: 55.2, w: 5.8, d: 5.8, h: 14, name: 'WEST GARDEN', bg: '#f2ece2', accent: '#7a6a9a', fg: '#22302a', roof: '#a3a89a', style: 'glass', seed: 9406 }); bCount++;
    addBuilding({ x: -61.3, z: 61.3, w: 5.8, d: 5.8, h: 11, name: 'MOMO HEIGHTS', bg: '#fbe4ee', accent: '#e277a3', fg: '#22302a', roof: '#c48b9f', style: 'tower', seed: 9407 }); bCount++;
  }

  // Clover Park (north of City Hall): pond, arched bridge, pavilion, cherry trees
  {
    const pathMat = mat('#e6dcc4', { rough: 0.9 });
    cityGroup.add(part(G.box, pathMat, 21.5, 0.09, -62.6, 21, 0.04, 1.8, { shadow: false }));
    cityGroup.add(part(G.box, pathMat, 17.5, 0.09, -53.4, 1.8, 0.04, 2.2, { shadow: false }));
    const water = part(G.cyl, '#7fd0e2', 17.5, 0.11, -57.6, 5.2, 0.05, 3.1, { rough: 0.06, metal: 0.25, opacity: 0.94, shadow: false, smooth: true });
    water.userData.baseY = 0.11;
    cityGroup.add(water);
    setWater(water);
    const stone = mat('#d9d2c0', { rough: 0.9 });
    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * Math.PI * 2;
      const rx = 17.5 + Math.cos(a) * 5.6, rz = -57.6 + Math.sin(a) * 3.5;
      if (Math.abs(rx - 17.5) < 1.6) continue;
      const st = part(G.box, stone, rx, 0.13, rz, 1.5, 0.16, 0.5, { shadow: false });
      st.rotation.y = -a; cityGroup.add(st);
    }
    for (let i = 0; i < 9; i++) {
      const z = -61.3 + i * 0.95;
      const y = 0.2 + Math.sin(((i + 0.5) / 9) * Math.PI) * 0.72;
      cityGroup.add(part(G.box, '#c98a5a', 17.5, y, z, 1.8, 0.14, 1.02));
      for (const sx of [-1, 1]) cityGroup.add(part(G.box, '#b43a32', 17.5 + sx * 0.92, y + 0.45, z, 0.1, 0.9, 0.1));
    }
    for (const sx of [-1, 1]) cityGroup.add(part(G.box, '#b43a32', 17.5 + sx * 0.92, 1.42, -57.6, 0.12, 0.12, 7.4));
    addCollider(14.3, -57.6, 2.25, 3.3, 0, 0.8);
    addCollider(20.7, -57.6, 2.25, 3.3, 0, 0.8);
    // hexagonal red pavilion
    const pav = new THREE.Group();
    pav.add(part(G.cyl6, '#d9d2c0', 0, 0.2, 0, 2.5, 0.4, 2.5));
    const pRed = mat('#b43a32', { rough: 0.6 });
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2 + Math.PI / 6;
      pav.add(part(G.cyl6, pRed, Math.cos(a) * 1.8, 1.7, Math.sin(a) * 1.8, 0.16, 2.6, 0.16));
    }
    pav.add(part(G.cone8, '#3f5a52', 0, 3.85, 0, 3.1, 0.95, 3.1));
    pav.add(part(G.cone8, '#4f6a60', 0, 4.75, 0, 1.9, 0.85, 1.9));
    pav.add(part(G.cyl, '#f2c14e', 0, 5.35, 0, 0.08, 0.5, 0.08));
    pav.add(part(G.octa, '#f2c14e', 0, 5.7, 0, 0.16, 0.2, 0.16));
    pav.position.set(28.1, 0, -57.6);
    cityGroup.add(pav);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2 + Math.PI / 6;
      addCollider(28.1 + Math.cos(a) * 1.8, -57.6 + Math.sin(a) * 1.8, 0.24, 0.24, 0, 3);
    }
    for (const [dx, dz] of [[13.8, -56.6], [20.4, -58.6], [15.0, -59.2]]) {
      const d = new THREE.Group();
      d.add(part(G.icoLow, '#fff7e6', 0, 0.1, 0, 0.24, 0.17, 0.18));
      d.add(part(G.icoLow, '#fff7e6', 0.16, 0.26, 0, 0.12, 0.12, 0.12));
      d.add(part(G.cone, '#f2a24a', 0.29, 0.24, 0, 0.05, 0.12, 0.05, { rz: -Math.PI / 2 }));
      d.position.set(dx, 0.1, dz);
      d.userData = { baseY: 0.12, phase: dx * 1.7 + dz };
      cityGroup.add(d); ducks.push(d);
    }
    addTree(12.6, -54.0, 1.15, 5); addTree(31.2, -63.4, 1.05, 11); addTree(12.4, -63.6, 1.0, 0);
    addTree(24.6, -54.2, 1.0, 17); addTree(31.0, -53.4, 0.95, 23);
    addBench(24.4, -61.0, Math.PI); addBench(23.0, -54.3, 0);
    addLamp(31.4, -62.0); addLamp(11.6, -62.0); addLamp(17.5, -52.6);
    for (const [lx, lz] of [[12.2, -64.1], [30.8, -64.1]]) {
      const sl = new THREE.Group();
      sl.add(part(G.box, '#cfc8b6', 0, 0.14, 0, 0.5, 0.28, 0.5));
      sl.add(part(G.cyl, '#c4bda9', 0, 0.75, 0, 0.12, 1.0, 0.12));
      sl.add(part(G.box, '#f6e3a4', 0, 1.36, 0, 0.42, 0.36, 0.42, { emissive: 0xf6e3a4, ei: 0.55, shadow: false }));
      sl.add(part(G.cone, '#b9b2a0', 0, 1.72, 0, 0.5, 0.34, 0.5, { ry: Math.PI / 4 }));
      sl.position.set(lx, 0, lz); cityGroup.add(sl);
      addCollider(lx, lz, 0.28, 0.28, 0, 2);
    }
  }

  // Clover Hills Mansion (south-west corner): walled garden estate
  {
    const wallM = mat('#e6dfcd', { rough: 0.9 });
    const capM = mat('#c9bfa6', { rough: 0.85 });
    const wallSeg = (x0, x1, z0, z1) => {
      const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, w = x1 - x0, d = z1 - z0;
      cityGroup.add(part(G.box, wallM, cx, 0.9, cz, w, 1.8, d));
      cityGroup.add(part(G.box, capM, cx, 1.86, cz, w + 0.16, 0.14, d + 0.16));
      addCollider(cx, cz, w / 2, d / 2, 0, 2.2);
    };
    wallSeg(-64.5, -52, 52.0, 52.4); wallSeg(-64.5, -52, 64.1, 64.5);
    wallSeg(-64.5, -64.1, 52.4, 64.1);
    wallSeg(-52.4, -52, 52.4, 57.1); wallSeg(-52.4, -52, 59.4, 64.1);
    for (const gz of [56.9, 59.6]) {
      cityGroup.add(part(G.box, '#d9d2c0', -52.2, 1.5, gz, 0.6, 3.0, 0.6));
      cityGroup.add(part(G.box, '#b98d74', -52.2, 3.1, gz, 0.8, 0.24, 0.8));
      addCollider(-52.2, gz, 0.34, 0.34, 0, 3.4);
    }
    cityGroup.add(part(G.box, '#b98d74', -52.2, 3.0, 58.25, 0.5, 0.4, 3.4));
    const man = addBuilding({ x: -59.2, z: 58.25, w: 8.4, d: 6.0, h: 6.8, name: 'CLOVER MANSION', bg: '#f4e8d2', accent: '#b98d74', fg: '#3a2a1e', roof: '#b98d74', style: 'gable', ry: Math.PI / 2, seed: 9500 });
    bCount++;
    man.add(part(G.box, '#efe2c6', 0, 8.6, -0.4, 2.4, 2.6, 2.2));
    man.add(part(G.cone8, '#a87a62', 0, 10.5, -0.4, 2.0, 1.5, 2.0));
    man.add(part(G.octa, '#f6d976', 0, 11.5, -0.4, 0.18, 0.22, 0.18));
    for (const s of [-1, 1]) {
      man.add(part(G.box, '#efe2c6', s * 3.0, 7.4, -0.6, 0.7, 1.8, 0.7));
      man.add(part(G.box, '#a87a62', s * 3.0, 8.4, -0.6, 0.9, 0.18, 0.9));
    }
    man.add(part(G.box, '#e6d7b8', 0, 0.12, 3.6, 4.2, 0.24, 1.2));
    for (const s of [-1, 1]) man.add(part(G.box, '#f6e1a2', s * 2.2, 2.6, 3.3, 0.26, 2.2, 0.26));
    man.add(part(G.box, '#e9d9bc', 0, 3.85, 3.3, 5.0, 0.28, 1.4));
    addCollider(-59.2, 58.45, 1.6, 1.6, 0, 12);
    cityGroup.add(part(G.box, '#e6dcc4', -54.2, 0.09, 58.25, 4.2, 0.05, 1.8, { shadow: false }));
    addTree(-63.2, 53.2, 1.0, 5); addTree(-63.2, 63.6, 1.0, 0); addTree(-54.4, 53.0, 0.95, 4); addTree(-54.4, 63.5, 0.95, 5);
    addBench(-55.6, 60.6, Math.PI / 2); addLamp(-53.2, 61.6);
  }

  // ------------------------------------------------------------ street props

  // lamp posts along the avenue curbs
  const lampSpots = [];
  for (const c of AV) {
    const hw = halfOf(c), step = c === 0 ? 14 : 23, off = hw + 0.5;
    for (let v = -63; v <= 63; v += step) {
      if (AV.some((a) => Math.abs(v - a) < halfOf(a) + 3.4)) continue;
      for (const s of [-1, 1]) lampSpots.push([c + s * off, v], [v, c + s * off]);
    }
  }
  const seenLamp = new Set();
  for (const [x, z] of lampSpots) {
    const k = Math.round(x * 10) + ':' + Math.round(z * 10);
    if (seenLamp.has(k)) continue;
    seenLamp.add(k);
    if (z < 0 && Math.abs(x - 21.5) < 3.0 && Math.abs(z + 6.5) < 1.0) continue; // keep the YOUR ROOM arch clear
    if (freeAt(x, z, 0.45)) addLamp(x, z);
  }

  // street trees along the building line of the main avenues (kept off the walk line)
  const tr = rng(4242);
  for (const side of [-1, 1]) {
    for (let v = -58; v <= 58; v += 13.5) {
      if (AV.some((a) => Math.abs(v - a) < halfOf(a) + 4.0)) continue;
      const hue = Math.abs(Math.round(v)) % 5 === 0 ? 5 : Math.floor(tr() * 4);
      const zz = side * 9.55, xx = side * 9.55;
      if (!(v > 18.5 && v < 24.5 && side < 0) && freeAt(v, zz, 1.0)) addTree(v, zz, 0.85 + tr() * 0.12, hue);
      if (freeAt(xx, v, 1.0)) addTree(xx, v, 0.85 + tr() * 0.12, Math.floor(tr() * 4));
    }
  }
  // trees along the side avenues (±42) on both sidewalks
  for (const c of [-42, 42]) {
    for (let v = -55; v <= 55; v += 15) {
      if (AV.some((a) => Math.abs(v - a) < halfOf(a) + 4.0)) continue;
      for (const s of [-1, 1]) {
        const x = c < 0 ? (s < 0 ? -64.4 : -33.6) : (s < 0 ? 33.6 : 64.4);
        if (freeAt(x, v, 1.0)) addTree(x, v, 0.88, Math.floor(tr() * 4));
      }
    }
  }
  // green belt of trees around the city edge
  for (let v = -60; v <= 60; v += 16) {
    addTree(v, -70.2, 1.05, Math.abs(Math.round(v)) % 2); addTree(v, 70.2, 1.05, Math.abs(Math.round(v)) % 3);
    addTree(-70.2, v, 1.0, Math.abs(Math.round(v)) % 4); addTree(70.2, v, 1.0, Math.abs(Math.round(v)) % 2);
  }

  // benches on the sidewalk near the shops
  for (const [x, z, ry] of [[17.0, 10.2, Math.PI], [26.4, 10.2, Math.PI], [-17.6, 10.2, Math.PI], [-26.8, 10.2, Math.PI], [10.2, 17.2, -Math.PI / 2], [10.2, 26.6, -Math.PI / 2], [-10.2, -17.2, Math.PI / 2], [-10.2, -26.6, Math.PI / 2]]) {
    if (freeAt(x, z, 0.9)) addBench(x, z, ry);
  }

  // vending machines against the building line (a Tokyo / Chinese street staple)
  const vendDefs = [
    [13.0, -10.45, 0, '#f2f2f2', '#e2579a'], [29.8, -10.45, 0, '#e2579a', '#ffffff'], [-13.2, -10.45, 0, '#3c9fc4', '#ffffff'], [-29.4, -10.45, 0, '#f2f2f2', '#3c9fc4'],
    [14.6, 10.45, Math.PI, '#f2c14e', '#2b355f'], [29.0, 10.45, Math.PI, '#f2f2f2', '#57a36d'], [-14.2, 10.45, Math.PI, '#e2579a', '#ffffff'], [-29.8, 10.45, Math.PI, '#8fd0e6', '#2b355f'],
    [10.45, 13.4, -Math.PI / 2, '#f2f2f2', '#e08a2e'], [10.45, 29.2, -Math.PI / 2, '#57a36d', '#ffffff'], [10.45, -13.6, -Math.PI / 2, '#f2f2f2', '#7a55b0'], [10.45, -29.0, -Math.PI / 2, '#e08a2e', '#ffffff'],
    [-10.45, 13.4, Math.PI / 2, '#3c9fc4', '#ffffff'], [-10.45, 29.2, Math.PI / 2, '#f2f2f2', '#e2579a'], [-10.45, -13.6, Math.PI / 2, '#f2c14e', '#2b355f'], [-10.45, -29.0, Math.PI / 2, '#f2f2f2', '#57a36d'],
    [50.0, 13.5, -Math.PI / 2, '#f2f2f2', '#e2579a'], [-50.0, -13.5, Math.PI / 2, '#f2f2f2', '#3c9fc4'], [34.0, 19.5, Math.PI / 2, '#e2579a', '#ffffff'], [-34.0, -19.5, -Math.PI / 2, '#f2c14e', '#2b355f'],
  ];
  for (const [x, z, ry, body, accent] of vendDefs) {
    if (!freeAt(x, z, 0.5)) continue;
    const g = new THREE.Group();
    g.add(part(G.box, body, 0, 0.95, 0, 0.95, 1.9, 0.7));
    g.add(part(G.box, shade(body, -0.14), 0, 0.1, 0, 1.02, 0.2, 0.78));
    const face = new THREE.Mesh(new THREE.PlaneGeometry(0.82, 1.64), new THREE.MeshBasicMaterial({ map: vendingTex(body, accent) }));
    face.position.set(0, 1.02, 0.356); g.add(face);
    g.position.set(x, 0, z); g.rotation.y = ry;
    cityGroup.add(g);
    addCollider(x, z, 0.5, 0.4, ry, 2.1);
  }

  // traffic lights on all four corners of every intersection
  for (const cx of AV) for (const cz of AV) {
    const hx = halfOf(cx), hz = halfOf(cz);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      const x = cx + sx * (hx + 0.85), z = cz + sz * (hz + 0.85);
      addTrafficLight(x, z, Math.atan2(-sx, -sz));
    }
  }

  // bus stops on the side avenues, flags at City Hall
  addBusStop(50.0, -22, -Math.PI / 2);
  addBusStop(-50.0, 26, Math.PI / 2);
  if (freeAt(14.0, -10.2, 0.5)) addFlag(14.0, -10.2, '#f2a9c4');
  if (freeAt(29.0, -10.2, 0.5)) addFlag(29.0, -10.2, '#8fd0e6');

  // ------------------------------------------------------------ cars on the side-avenue loop

  {
    const cols = ['#f2a9c4', '#8fd0e6', '#f3dfa6', '#b6e2b0', '#ffffff', '#c9b6e4', '#f6a98f', '#9fe0d0', '#ffe08f', '#a9d6f0'];
    for (let i = 0; i < 10; i++) {
      const inner = i < 5;
      const h = inner ? 39.5 : 44.5;
      const dir = inner ? 1 : -1;
      const obj = makeCar(cols[i % cols.length]);
      const L = 8 * h;
      const s = ((i % 5) / 5) * L + (inner ? 0 : L * 0.1);
      const [x, z] = ringPoint(h, s);
      obj.position.set(x, 0, z);
      cityGroup.add(obj);
      cars.push({ obj, h, dir, s, yaw: 0, speed: 5.6 + (i % 3) * 1.0 });
    }
  }

  // ------------------------------------------------------------ clover pickups

  let pickupCount = 0;
  {
    const glowTex = makeGlowTexture();
    const cloverLeaf = mat('#4fc47e', { rough: 0.4, emissive: 0x1f7a4a, ei: 0.35 });
    const leafB = mat('#7ce0a0', { rough: 0.35, emissive: 0x2b8f58, ei: 0.35 });
    const prnd = rng(1234);
    const spots = [];
    const addSpot = (x, z) => {
      if (spots.length >= 38) return;
      if (!freeAt(x, z, 0.6)) return;
      if (spots.some((p) => Math.hypot(p[0] - x, p[1] - z) < 5.0)) return;
      spots.push([x, z]);
    };
    for (const c of AV) {
      const hw = halfOf(c), off = hw + 2.4;
      for (const s of [-1, 1]) {
        for (let v = -58; v <= 58; v += 7.2) {
          if (AV.some((a) => Math.abs(v - a) < halfOf(a) + 3.4)) continue;
          const jx = (prnd() - 0.5) * 1.4, jz = (prnd() - 0.5) * 1.4;
          addSpot(c + s * off + jz, v + jx);
          addSpot(v + jx, c + s * off + jz);
        }
      }
    }
    for (const [x, z] of [[13.5, -62.6], [20.5, -62.6], [27.5, -62.6], [17.5, -57.6], [24.4, -61.0], [15.0, -8.0], [24.5, -8.0], [18.5, 8.0], [26.5, 8.0], [-16.5, 8.0], [-27.5, 8.0], [-20.5, -8.0], [8.0, 20.5], [-8.0, -22.5], [-54.2, 58.25]]) addSpot(x, z);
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
      pickupCount++;
    }
  }

  // ------------------------------------------------------------ floating Frutiger Aero bubbles

  {
    const bubbleMat = new THREE.MeshStandardMaterial({ color: 0xc8f1fb, roughness: 0.05, metalness: 0.35, transparent: true, opacity: 0.3, emissive: 0x9fd8e8, emissiveIntensity: 0.12 });
    const bubbleGeo = new THREE.SphereGeometry(1, 12, 8);
    const brnd = rng(515);
    for (let i = 0; i < 34; i++) {
      const r = 0.35 + brnd() * 0.85;
      const b = new THREE.Mesh(bubbleGeo, bubbleMat);
      b.scale.setScalar(r);
      b.position.set((brnd() - 0.5) * 128, 2 + brnd() * 17, (brnd() - 0.5) * 128);
      b.userData = { baseY: b.position.y, phase: brnd() * 6.28, speed: 0.3 + brnd() * 0.5, drift: 0.2 + brnd() * 0.3 };
      cityGroup.add(b);
      bubbles.push(b);
    }
  }

  return {
    blocks: blocks.map((b) => [b.x0, b.z0, b.x1, b.z1]),
    park: [11, -64.5, 32, -52],
    pond: [17.5, -57.6, 5.2, 3.1],
    landmarks: [[21.5, -15.1, '#f3dfa6'], [21.5, 21.5, '#f2a9c4'], [-21.5, 21.5, '#e0554f'], [-21.5, -21.5, '#8fd0e6'], [-59.2, 58.25, '#c9b6e4']],
    door: [doorPos.x, doorPos.z],
    buildings: bCount,
    cars: cars.length,
    pickups: pickupCount,
    colliders: colliders.length,
  };
}
