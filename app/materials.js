import * as THREE from 'three';

// ---------- utilidades ----------
let seed = 7;
export const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
export const hash = (a, b = 0) => { const t = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return t - Math.floor(t); };

function canvas(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }
function tex(c, { repeat = [1, 1], srgb = true, aniso = 8 } = {}) {
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(...repeat);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = aniso;
  return t;
}
function noise(ctx, w, h, amt, alpha = 1) {
  const d = ctx.getImageData(0, 0, w, h); const p = d.data;
  for (let i = 0; i < p.length; i += 4) { const n = (Math.random() - 0.5) * amt; p[i] += n; p[i + 1] += n; p[i + 2] += n; p[i + 3] = 255 * alpha; }
  ctx.putImageData(d, 0, 0);
}

// ---------- texturas procedurais ----------
function tileTex(base = '#d9d3c8', grout = '#bdb5a8', n = 2, size = 512, veins = false) {
  const c = canvas(size, size), g = c.getContext('2d');
  g.fillStyle = base; g.fillRect(0, 0, size, size);
  noise(g, size, size, 10);
  const step = size / n;
  if (veins) {
    g.globalAlpha = 0.08; g.strokeStyle = '#8c8478';
    for (let i = 0; i < 26; i++) { g.lineWidth = 0.5 + Math.random() * 2; g.beginPath(); let x = Math.random() * size, y = Math.random() * size; g.moveTo(x, y); for (let k = 0; k < 6; k++) { x += (Math.random() - 0.3) * 90; y += (Math.random() - 0.5) * 60; g.lineTo(x, y); } g.stroke(); }
    g.globalAlpha = 1;
  }
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) { g.fillStyle = `rgba(${Math.random() > .5 ? 255 : 0},${Math.random() > .5 ? 255 : 0},0,0)`; }
  g.fillStyle = grout;
  for (let i = 0; i <= n; i++) { g.fillRect(i * step - 1, 0, 2, size); g.fillRect(0, i * step - 1, size, 2); }
  return c;
}
function stoneTex() {
  const W = 512, c = canvas(W, W), g = c.getContext('2d');
  g.fillStyle = '#3a3630'; g.fillRect(0, 0, W, W);
  let y = 0;
  while (y < W) {
    const h = 14 + Math.random() * 26; let x = -Math.random() * 60;
    while (x < W) {
      const w = 40 + Math.random() * 110; const l = 95 + Math.random() * 70; const warm = Math.random() * 18;
      g.fillStyle = `rgb(${l + warm},${l + warm * 0.6},${l - 6})`;
      g.fillRect(x + 1.5, y + 1.5, w - 3, h - 3);
      g.fillStyle = 'rgba(255,255,255,0.07)'; g.fillRect(x + 1.5, y + 1.5, w - 3, 3);
      g.fillStyle = 'rgba(0,0,0,0.18)'; g.fillRect(x + 1.5, y + h - 4, w - 3, 2.5);
      x += w;
    }
    y += h;
  }
  noise(g, W, W, 26);
  return c;
}
function slateTex() {
  const W = 512, c = canvas(W, W), g = c.getContext('2d');
  g.fillStyle = '#4a4d50'; g.fillRect(0, 0, W, W);
  const rows = 16, rh = W / rows;
  for (let r = 0; r < rows; r++) {
    const off = (r % 2) * 16; for (let x = -off; x < W; x += 32) {
      const l = 70 + Math.random() * 26; g.fillStyle = `rgb(${l},${l + 3},${l + 7})`; g.fillRect(x + 1, r * rh + 1, 30, rh - 1);
      g.fillStyle = 'rgba(0,0,0,0.35)'; g.fillRect(x + 1, r * rh + rh - 3, 30, 2);
    }
  }
  noise(g, W, W, 14);
  return c;
}
function fabricTex(col = '#e9e3d8', amt = 22) {
  const W = 256, c = canvas(W, W), g = c.getContext('2d');
  g.fillStyle = col; g.fillRect(0, 0, W, W);
  for (let i = 0; i < 9000; i++) { const l = Math.random() > 0.5 ? 255 : 0; g.fillStyle = `rgba(${l},${l},${l},0.05)`; g.fillRect(Math.random() * W, Math.random() * W, 2, 2); }
  noise(g, W, W, amt);
  return c;
}
function plainNoise(col, amt = 8, W = 256) { const c = canvas(W, W), g = c.getContext('2d'); g.fillStyle = col; g.fillRect(0, 0, W, W); noise(g, W, W, amt); return c; }
function paversTex() {
  const W = 512, c = canvas(W, W), g = c.getContext('2d');
  g.fillStyle = '#5b5852'; g.fillRect(0, 0, W, W);
  const n = 8, s = W / n;
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) { const l = 120 + Math.random() * 40; g.fillStyle = `rgb(${l},${l - 4},${l - 10})`; g.fillRect(i * s + 2, j * s + 2, s - 4, s - 4); }
  noise(g, W, W, 18);
  return c;
}
function basaltTex() { // calçada de basalto irregular (característica da Serra Gaúcha)
  const W = 512, c = canvas(W, W), g = c.getContext('2d');
  g.fillStyle = '#2b2a28'; g.fillRect(0, 0, W, W);
  for (let i = 0; i < 520; i++) {
    const x = Math.random() * W, y = Math.random() * W, r = 10 + Math.random() * 16; const l = 70 + Math.random() * 40;
    g.fillStyle = `rgb(${l},${l - 2},${l - 6})`; g.beginPath();
    for (let k = 0; k < 6; k++) { const a = k / 6 * Math.PI * 2 + Math.random() * 0.4; g.lineTo(x + Math.cos(a) * r * (0.7 + Math.random() * 0.3), y + Math.sin(a) * r * (0.7 + Math.random() * 0.3)); }
    g.closePath(); g.fill();
  }
  noise(g, W, W, 16);
  return c;
}
function asphaltTex() { const c = plainNoise('#3b3b3d', 30, 512); return c; }
function slatsTex(col = '#8a5a36') {
  const W = 256, c = canvas(W, W), g = c.getContext('2d');
  g.fillStyle = '#1a1512'; g.fillRect(0, 0, W, W);
  for (let x = 0; x < W; x += 16) { g.fillStyle = col; g.fillRect(x + 2, 0, 12, W); g.fillStyle = 'rgba(255,255,255,0.06)'; g.fillRect(x + 2, 0, 3, W); }
  noise(g, W, W, 16);
  return c;
}
function curtainTex() {
  const c = canvas(128, 4), g = c.getContext('2d');
  for (let x = 0; x < 128; x++) { const i = 0.82 + 0.18 * (0.5 + 0.5 * Math.cos(x / 128 * Math.PI * 4)); g.fillStyle = `rgb(${255 * i | 0},${250 * i | 0},${240 * i | 0})`; g.fillRect(x, 0, 1, 4); }
  return c;
}
// fundo de "apartamento habitado" atrás dos vidros da fachada
function roomsTex() {
  const W = 512, H = 128, c = canvas(W, H), g = c.getContext('2d');
  const gr = g.createLinearGradient(0, 0, 0, H); gr.addColorStop(0, '#fff1d6'); gr.addColorStop(1, '#c9a67a');
  g.fillStyle = gr; g.fillRect(0, 0, W, H);
  for (let x = 0; x < W; x += 64) {
    const k = Math.random();
    g.fillStyle = `rgba(60,40,25,${0.25 + k * 0.4})`; g.fillRect(x + Math.random() * 30, H * 0.55, 18 + Math.random() * 24, H * 0.45); // móveis
    g.fillStyle = `rgba(255,236,200,${0.25 + Math.random() * 0.4})`; g.beginPath(); g.arc(x + 32, 8, 10, 0, Math.PI * 2); g.fill();
  }
  return c;
}

// ---------- materiais ----------
export const T = {};
export const M = {};
export function initMaterials(loader) {
  const L = (u, srgb = true, rep = [1, 1]) => { const t = loader.load(u); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(...rep); if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; };
  T.woodD = L('tex/wood_d.webp'); T.woodR = L('tex/wood_r.webp', false); T.woodB = L('tex/wood_b.webp', false);
  T.grass = L('tex/grass.webp', true);
  T.tileBeige = tex(tileTex('#d8d0c4', '#c4baab', 2, 512, true));
  T.tileGrey = tex(tileTex('#bdb9b3', '#a29d95', 2, 512, true));
  T.stone = tex(stoneTex());
  T.slate = tex(slateTex());
  T.fabric = tex(fabricTex('#e6dfd2'));
  T.fabricGrey = tex(fabricTex('#9a948c'));
  T.fabricGreen = tex(fabricTex('#5f6b52'));
  T.plaster = tex(plainNoise('#f1ede6', 6));
  T.quartz = tex(tileTex('#f2efea', '#f2efea', 1, 512, true));
  T.pavers = tex(paversTex());
  T.basalt = tex(basaltTex());
  T.asphalt = tex(asphaltTex());
  T.slats = tex(slatsTex());
  T.curtain = tex(curtainTex()); T.curtain.repeat.set(4, 1);
  T.rooms = tex(roomsTex());
  T.concrete = tex(plainNoise('#b9b5ae', 14));

  const std = (o) => new THREE.MeshStandardMaterial(o);
  const phys = (o) => new THREE.MeshPhysicalMaterial(o);
  const woodRep = (t, r) => { const c = t.clone(); c.repeat.set(...r); c.needsUpdate = true; return c; };

  // pisos
  M.floorWood = std({ map: T.woodD, roughnessMap: T.woodR, bumpMap: T.woodB, bumpScale: 0.6, roughness: 0.72, color: 0xd9b48c });
  M.floorTile = std({ map: T.tileBeige, roughness: 0.32, color: 0xffffff });
  M.deck = std({ map: T.tileGrey, roughness: 0.6 });
  // paredes e tetos
  M.wall = std({ map: T.plaster, roughness: 0.93, color: 0xf4f0ea });
  M.wallTile = std({ map: T.tileGrey, roughness: 0.35, color: 0xf2efea });
  M.ceiling = std({ color: 0xf7f4ef, roughness: 0.96 });
  M.woodPanel = std({ map: woodRep(T.woodD, [1.4, 2.2]), roughnessMap: T.woodR, roughness: 0.55, color: 0xa57650 });
  M.woodDark = std({ map: woodRep(T.woodD, [2, 2]), roughness: 0.5, color: 0x6a4630 });
  M.woodLight = std({ map: woodRep(T.woodD, [2.5, 3.5]), roughness: 0.5, color: 0xf0dcc2 });
  M.stone = std({ map: T.stone, roughness: 0.9, bumpMap: T.stone, bumpScale: 2 });
  // marcenaria e superfícies
  M.cabinetDark = std({ color: 0x3a3836, roughness: 0.55 });
  M.cabinetLight = std({ color: 0xe9e4dc, roughness: 0.5 });
  M.quartz = phys({ map: T.quartz, roughness: 0.12, clearcoat: 0.6, clearcoatRoughness: 0.15, color: 0xffffff });
  M.marbleDark = phys({ color: 0x2c2a28, roughness: 0.18, clearcoat: 0.5 });
  M.steel = std({ color: 0xc7c9cc, metalness: 0.9, roughness: 0.28 });
  M.blackMetal = std({ color: 0x1d1c1b, metalness: 0.7, roughness: 0.38 });
  M.brass = std({ color: 0xc19a5b, metalness: 0.95, roughness: 0.3 });
  M.ceramic = phys({ color: 0xf8f8f6, roughness: 0.08, clearcoat: 0.8 });
  M.mirror = std({ color: 0xffffff, metalness: 1, roughness: 0.02 });
  M.glassClear = phys({ color: 0xe8f0f2, roughness: 0.03, metalness: 0, transmission: 0, transparent: true, opacity: 0.16, envMapIntensity: 1.4, side: THREE.DoubleSide, depthWrite: false });
  M.showerGlass = phys({ color: 0xdde8ea, roughness: 0.05, transparent: true, opacity: 0.22, side: THREE.DoubleSide, depthWrite: false });
  M.fireBox = std({ color: 0x0b0b0b, roughness: 0.9 });
  M.fire = new THREE.MeshBasicMaterial({ color: 0xffa040, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false });
  // estofados
  M.fabric = std({ map: T.fabric, roughness: 0.98 });
  M.fabricGrey = std({ map: T.fabricGrey, roughness: 0.98 });
  M.fabricGreen = std({ map: T.fabricGreen, roughness: 0.98 });
  M.leather = std({ color: 0x7a4428, roughness: 0.55 });
  M.linen = std({ map: T.fabric, color: 0xfbf8f2, roughness: 1 });
  M.rug = std({ map: T.fabric, color: 0xd8cfbf, roughness: 1 });
  M.rugGrey = std({ map: T.fabricGrey, color: 0xbdb7ae, roughness: 1 });
  M.plant = std({ color: 0x3f6a34, roughness: 0.85, side: THREE.DoubleSide });
  M.pot = std({ color: 0xcfc4b4, roughness: 0.9 });
  M.screen = std({ color: 0x050505, roughness: 0.2, metalness: 0.3 });
  M.lampShade = std({ color: 0xfff2dc, emissive: 0xffd9a0, emissiveIntensity: 0, roughness: 0.9 });
  M.ledStrip = new THREE.MeshBasicMaterial({ color: 0xffe2b0 });
  M.curtain = std({ map: T.curtain, color: 0xf6f1e8, roughness: 1, transparent: true, opacity: 0.32, side: THREE.DoubleSide, depthWrite: false });

  // fachada
  M.frame = std({ color: 0x2f3134, roughness: 0.48, metalness: 0.35 });
  M.frameLight = std({ color: 0x3b3d40, roughness: 0.55, metalness: 0.2 });
  M.mullion = std({ color: 0x232426, roughness: 0.4, metalness: 0.6 });
  M.soffit = std({ map: woodRep(T.woodD, [0.4, 0.4]), color: 0xb07a4c, roughness: 0.7 });
  M.facadeGlass = phys({ color: 0x9db0b8, roughness: 0.04, metalness: 0.1, transparent: true, opacity: 0.55, envMapIntensity: 1.8 });
  M.railGlass = phys({ color: 0xd8e4e8, roughness: 0.03, transparent: true, opacity: 0.2, envMapIntensity: 1.5, side: THREE.DoubleSide, depthWrite: false });
  M.roomsBack = new THREE.MeshStandardMaterial({ map: T.rooms, color: 0x6f6458, emissive: 0xffffff, emissiveMap: T.rooms, emissiveIntensity: 0.0, roughness: 1 });
  M.slats = std({ map: T.slats, roughness: 0.7 });
  M.slate = std({ map: T.slate, roughness: 0.85, bumpMap: T.slate, bumpScale: 1.5 });
  M.planter = std({ color: 0x2f3134, roughness: 0.6 });
  M.leaf = std({ color: 0x4f7a3a, roughness: 0.9, side: THREE.DoubleSide });
  M.leafDark = std({ color: 0x2f4f2a, roughness: 0.9, side: THREE.DoubleSide });
  M.trunk = std({ color: 0x5a4434, roughness: 1 });
  M.shopGlass = phys({ color: 0xbfcfd4, roughness: 0.04, transparent: true, opacity: 0.28, envMapIntensity: 1.6 });
  M.shopInterior = new THREE.MeshStandardMaterial({ map: T.rooms, color: 0x8a6b4d, emissive: 0xffc98e, emissiveMap: T.rooms, emissiveIntensity: 0.25, roughness: 1 });

  // entorno
  M.asphalt = std({ map: T.asphalt, roughness: 0.95 });
  M.sidewalk = std({ map: T.basalt, roughness: 0.9 });
  M.pavers = std({ map: T.pavers, roughness: 0.85 });
  M.grass = std({ map: T.grass, roughness: 1, color: 0x9fb889 });
  M.curb = std({ color: 0xa9a49b, roughness: 0.9 });
  M.ground = std({ color: 0x6e7a5e, roughness: 1 });
  M.neighbour = std({ color: 0xe8e2d6, roughness: 0.92 });
  M.neighbourTimber = std({ color: 0x5a3f2c, roughness: 0.85 });
  M.neighbourRoof = std({ color: 0x5a4a44, roughness: 0.9 });
  M.lampPost = std({ color: 0x1f1f1f, metalness: 0.6, roughness: 0.5 });
  M.lampGlass = std({ color: 0xfff2d0, emissive: 0xffd28a, emissiveIntensity: 0, roughness: 0.5 });
  M.highlight = new THREE.MeshBasicMaterial({ color: 0xe9b867, transparent: true, opacity: 0.45, depthWrite: false, depthTest: false });
  M.highlightEdge = new THREE.LineBasicMaterial({ color: 0xfff1cf, transparent: true, opacity: 1, depthTest: false });
  M.hydrangea = [0x7aa0d8, 0x9b8fd6, 0xd89bc0, 0xb3c9ef].map((c) => std({ color: c, roughness: 0.9 }));
  M.road = M.asphalt;
  M.paint = new THREE.MeshStandardMaterial({ color: 0xe8e6e0, roughness: 0.8 });
  M.ceilingSoffitShop = M.soffit;
  return M;
}

// reescala UV pela dimensão real (para texturas em metros)
export function worldUV(geo, scale = 1) {
  const pos = geo.attributes.position, nor = geo.attributes.normal; const uv = new Float32Array(pos.count * 2);
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    const nx = Math.abs(nor.getX(i)), ny = Math.abs(nor.getY(i));
    let u, v;
    if (ny > 0.7) { u = x; v = z; } else if (nx > 0.7) { u = z; v = y; } else { u = x; v = y; }
    uv[i * 2] = u * scale; uv[i * 2 + 1] = v * scale;
  }
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  return geo;
}
