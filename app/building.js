import * as THREE from 'three';
import { M, hash } from './materials.js';
import { Bucket, seg, flat, slab, box, mesh, offsetPoly, area, centroid, inside } from './geom.js';
import { PLANS } from './plans.js';
import { UNITS } from './data.js';
import { LEVEL_H } from './interior.js';

// ---------------------------------------------------------------------------
// Volumetria de referência. A planta do pavimento-tipo não foi publicada:
// a forma em cunha (45°) vem das plantas das unidades 103/403, cuja fachada
// chanfrada é voltada para a rótula. Demais posições são aproximadas.
// Referencial do terreno (u,v) em metros: u ao longo da fachada A, v para dentro.
// ---------------------------------------------------------------------------
export const GROUND_H = 4.3;
export const floorY = (n) => (n <= 0 ? 0 : GROUND_H + (n - 1) * LEVEL_H);
export const BODY = [[6.06, 0], [40, 0], [40, 22], [22, 22], [3.08, 3.03]];
export const ROOF5 = [[12, 0], [40, 0], [40, 22], [22, 22], [12, 12]];
export const TOWER5 = [[6.06, 0], [12, 0], [12, 12], [3.08, 3.03]];
export const SITE_ROT = 1.9635; // orienta a ponta (rótula) para +Z
export const NORTH = new THREE.Vector3(0.7071, 0, 0.7071); // fachada da rótula ≈ nordeste

// posicionamento das plantas no terreno: (u,v) = R·((px-ox)/s,(py-oy)/s) + (u0,v0)
export const PLACE = {
  p03: { rot: Math.PI, ox: 931, oy: 548, u0: 0, v0: 0 },
  p403: { rot: Math.PI, ox: 15, oy: 20, u0: 14.53, v0: 8.516 },
  p01: { rot: Math.PI, ox: 615, oy: 733, u0: 23.3, v0: 0 },
  p09: { rot: Math.PI / 2, ox: 120, oy: 60, u0: 27.4, v0: 22 },
};
export function planToSite(id, px, py) {
  const P = PLACE[id], s = PLANS[id].s; const x = (px - P.ox) / s, z = (py - P.oy) / s;
  const c = Math.cos(P.rot), sn = Math.sin(P.rot);
  return [x * c + z * sn + P.u0, -x * sn + z * c + P.v0];
}
// grupo que posiciona um interior (coordenadas locais = px/s) no terreno
export function placeInterior(id, group, floor) {
  const P = PLACE[id], s = PLANS[id].s;
  const c = Math.cos(P.rot), sn = Math.sin(P.rot);
  const ox = P.ox / s, oz = P.oy / s;
  group.rotation.y = P.rot;
  group.position.set(P.u0 - (ox * c + oz * sn), floorY(floor), P.v0 - (-ox * sn + oz * c));
}

// ---------- células das unidades ----------
const Bdir = [0.7071, 0.7071], Bn = [0.7071, -0.7071], BS = [7.9, 7.8];
const bCell = (t0, t1, depth = 7) => { const p = (t) => [BS[0] + Bdir[0] * t, BS[1] + Bdir[1] * t]; const a = p(t0), b = p(t1); return [a, b, [b[0] + Bn[0] * depth, b[1] + Bn[1] * depth], [a[0] + Bn[0] * depth, a[1] + Bn[1] * depth]]; };
const rect = (u1, v1, u2, v2) => [[u1, v1], [u2, v1], [u2, v2], [u1, v2]];
const mapOutline = (id, pts) => pts.map(([x, y]) => planToSite(id, x, y));
export function unitCells(u) {
  const f = u.floor, last = String(u.id).slice(-1), id = String(u.id);
  const cells = [];
  const pos = id === '501' ? '7' : id === '502' ? '8' : id === '504' ? '9' : last;
  switch (pos) {
    case '1': cells.push({ floor: f, poly: mapOutline('p01', PLANS.p01.outline) }); if (u.duplex) cells.push({ floor: f + 1, poly: rect(23.3, 0, 32.4, 8), upper: true }); break;
    case '2': cells.push({ floor: f, poly: rect(14.7, 0, 23.1, 8.5) }); break;
    case '3':
      if (id === '403') { cells.push({ floor: 4, poly: mapOutline('p403', PLANS.p403.levels[0].outline) }); cells.push({ floor: 5, poly: mapOutline('p403', PLANS.p403.levels[1].outline), upper: true }); }
      else cells.push({ floor: f, poly: mapOutline('p03', PLANS.p03.outline) });
      break;
    case '4': cells.push({ floor: f, poly: bCell(0, 6.4) }); if (u.duplex) cells.push({ floor: f + 1, poly: bCell(0, 6.4), upper: true }); break;
    case '5': cells.push({ floor: f, poly: bCell(6.4, 12.8) }); break;
    case '6': cells.push({ floor: f, poly: bCell(12.8, 19.2) }); break;
    case '7': cells.push({ floor: f, poly: rect(22.4, 14, 26.6, 22) }); break;
    case '8': cells.push({ floor: f, poly: rect(32.8, 0, 40, 12.6) }); break;
    case '9': cells.push({ floor: f, poly: mapOutline('p09', PLANS.p09.outline) }); break;
  }
  return cells;
}

// ---------- edifício ----------
export function buildBuilding() {
  const site = new THREE.Group(); site.name = 'site';
  const floors = [];
  // térreo
  floors.push(groundFloor());
  for (let n = 1; n <= 4; n++) floors.push(typicalFloor(n));
  floors.push(atticFloor());
  floors.forEach((f) => site.add(f.group));
  return { site, floors };
}

function bandEdges(poly, y, B, opts = {}) {
  const band = offsetPoly(poly, opts.out ?? 0.55);
  B.add(M.frame, slab(band, y - 0.32, y));
  // borda arredondada com LED inferior
  const n = band.length; const sg = Math.sign(area(band));
  for (let i = 0; i < n; i++) {
    const a = band[i], b = band[(i + 1) % n];
    if (opts.skip && opts.skip(a, b)) continue;
    const L = Math.hypot(b[0] - a[0], b[1] - a[1]); const dir = [(b[0] - a[0]) / L, (b[1] - a[1]) / L]; const nrm = [dir[1] * sg, -dir[0] * sg];
    const off = (d) => (-dir[1] * nrm[0] + dir[0] * nrm[1]) * d;
    B.add(M.frame, seg(a, b, y - 0.36, y + 0.06, 0.1, off(0.0)));
    B.add(M.ledStrip, seg(a, b, y - 0.37, y - 0.355, 0.03, off(-0.12)));
  }
  B.add(M.soffit, flatDown(band, y - 0.325));
  return band;
}
function flatDown(pts, y) { return flat(pts, y, false); }

function curtainWall(poly, y0, y1, B, opts = {}) {
  const n = poly.length; const sg = Math.sign(area(poly));
  for (let i = 0; i < n; i++) {
    const a = poly[i], b = poly[(i + 1) % n]; const L = Math.hypot(b[0] - a[0], b[1] - a[1]); if (L < 0.2) continue;
    const dir = [(b[0] - a[0]) / L, (b[1] - a[1]) / L]; const nrm = [dir[1] * sg, -dir[0] * sg];
    const back = opts.isBack ? opts.isBack(a, b, nrm) : false;
    const P = (t) => [a[0] + dir[0] * t, a[1] + dir[1] * t];
    const off = (d) => (-dir[1] * nrm[0] + dir[0] * nrm[1]) * d;
    if (back) {
      // fachada de fundos: alvenaria com janelas recortadas
      B.add(M.frameLight, seg(a, b, y0, y1, 0.25, off(0.125)));
      const nw = Math.floor(L / 3.2);
      for (let k = 0; k < nw; k++) { const t = (L * (k + 0.5)) / nw; B.add(M.facadeGlass, seg(P(t - 0.7), P(t + 0.7), y0 + 0.9, y0 + 2.3, 0.04, off(0.27))); B.add(M.mullion, seg(P(t - 0.75), P(t + 0.75), y0 + 0.85, y0 + 0.9, 0.06, off(0.27))); }
      continue;
    }
    B.add(M.facadeGlass, seg(a, b, y0 + 0.02, y1 - 0.02, 0.03, off(0.02)));
    const step = 1.35; const nm = Math.max(1, Math.round(L / step));
    for (let k = 0; k <= nm; k++) { const t = (L * k) / nm; B.add(M.mullion, seg(P(Math.max(0, t - 0.03)), P(Math.min(L, t + 0.03)), y0, y1, 0.1, off(0.04))); }
    B.add(M.mullion, seg(a, b, y0 + 2.45, y0 + 2.52, 0.08, off(0.04)));
    // pilares/painéis entre unidades (graphite + ripado de madeira)
    const piers = opts.piers ? opts.piers(a, b, L) : [];
    for (const [t, w, kind] of piers) B.add(kind === 'wood' ? M.slats : M.frame, seg(P(t - w / 2), P(t + w / 2), y0, y1, 0.32, off(0.18)));
  }
}

function roomsBackdrop(poly, y0, y1, B, mat) {
  const inner = offsetPoly(poly, -1.3);
  const n = inner.length; const sg = Math.sign(area(inner));
  for (let i = 0; i < n; i++) {
    const a = inner[i], b = inner[(i + 1) % n]; const L = Math.hypot(b[0] - a[0], b[1] - a[1]); if (L < 0.3) continue;
    const g = seg(a, b, y0, y1, 0.02); B.add(mat, g);
  }
  B.add(M.ceiling, flat(offsetPoly(poly, -0.05), y1 - 0.01, false));
  B.add(M.floorWood, flat(offsetPoly(poly, -0.05), y0 + 0.01));
}

const isBack = (a, b) => { const mid = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]; return mid[1] > 21 || mid[0] > 39; };
const frontPiers = (a, b, L) => {
  // ritmo de pilares a cada ~4,3 m; 1 em cada 3 com ripado de madeira (como nas imagens oficiais)
  const out = []; const n = Math.max(1, Math.round(L / 4.3));
  for (let k = 1; k < n; k++) out.push([(L * k) / n, 0.5, k % 3 === 1 ? 'wood' : 'frame']);
  return out;
};

function planters(poly, y, B, group, skipFn) {
  const band = offsetPoly(poly, 0.55); const n = band.length; const sg = Math.sign(area(band));
  const leaves = [];
  for (let i = 0; i < n; i++) {
    const a = band[i], b = band[(i + 1) % n]; const mid = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
    if (isBack(a, b) || (skipFn && skipFn(a, b))) continue;
    const L = Math.hypot(b[0] - a[0], b[1] - a[1]); const dir = [(b[0] - a[0]) / L, (b[1] - a[1]) / L]; const nrm = [dir[1] * sg, -dir[0] * sg];
    const off = (d) => (-dir[1] * nrm[0] + dir[0] * nrm[1]) * d;
    B.add(M.planter, seg(a, b, y, y + 0.42, 0.42, off(-0.25)));
    B.add(M.railGlass, seg(a, b, y + 0.42, y + 1.1, 0.02, off(-0.5)));
    for (let t = 0.3; t < L - 0.2; t += 0.32) leaves.push([a[0] + dir[0] * t - nrm[0] * 0.2, y + 0.45, a[1] + dir[1] * t - nrm[1] * 0.2, nrm, hash(t * 7, y)]);
  }
  // vegetação pendente (instanciada)
  const geo = new THREE.IcosahedronGeometry(0.26, 0);
  const im = new THREE.InstancedMesh(geo, M.leaf, leaves.length * 2); const m4 = new THREE.Matrix4(); const q = new THREE.Quaternion(); const sc = new THREE.Vector3(); const p = new THREE.Vector3(); const col = new THREE.Color();
  let k = 0;
  for (const [x, yy, z, nrm, h] of leaves) {
    p.set(x, yy + 0.05, z); q.setFromEuler(new THREE.Euler(h * 3, h * 7, 0)); sc.set(1, 0.7, 1); m4.compose(p, q, sc); im.setMatrixAt(k, m4); col.setHSL(0.27 + h * 0.06, 0.45, 0.25 + h * 0.1); im.setColorAt(k++, col);
    const drop = 0.4 + h * 1.0; p.set(x + nrm[0] * 0.2, yy - drop * 0.6, z + nrm[1] * 0.2); sc.set(0.55, drop * 1.6, 0.55); m4.compose(p, q, sc); im.setMatrixAt(k, m4); col.setHSL(0.28 + h * 0.05, 0.4, 0.22 + h * 0.08); im.setColorAt(k++, col);
  }
  im.castShadow = true; im.receiveShadow = true; group.add(im);
}

function balconies(n, B) {
  // sacadas das tipologias com planta publicada
  const list = [];
  if (n <= 3) { list.push(['p01', PLANS.p01.sacada, PLANS.p01.rails], ['p03', PLANS.p03.sacada, PLANS.p03.rails], ['p09', PLANS.p09.sacada, PLANS.p09.rails]); }
  if (n === 4) list.push(['p403', PLANS.p403.levels[0].sacada, PLANS.p403.levels[0].rails], ['p09', PLANS.p09.sacada, PLANS.p09.rails]);
  const y = floorY(n);
  for (const [id, sp, rails] of list) {
    const pts = sp.map(([x, yy]) => planToSite(id, x, yy));
    B.add(M.frame, slab(pts, y - 0.34, y - 0.04)); B.add(M.deck, flat(pts, y - 0.035)); B.add(M.soffit, flat(pts, y - 0.345, false));
    for (const r of rails || []) { const rp = r.map(([x, yy]) => planToSite(id, x, yy)); for (let i = 0; i < rp.length - 1; i++) { B.add(M.railGlass, seg(rp[i], rp[i + 1], y, y + 1.1, 0.02)); B.add(M.mullion, seg(rp[i], rp[i + 1], y + 1.08, y + 1.12, 0.05)); } }
  }
}

function typicalFloor(n) {
  const group = new THREE.Group(); group.name = 'floor' + n; const y0 = floorY(n), y1 = floorY(n + 1);
  const B = new Bucket(); const back = new Bucket(); const S = new Bucket();
  bandEdges(BODY, y0, S);
  curtainWall(BODY, y0, y1 - 0.32, B, { isBack, piers: frontPiers });
  roomsBackdrop(BODY, y0, y1 - 0.32, back, M.roomsBack);
  planters(BODY, y0, B, group);
  balconies(n, B);
  B.build(group); const bg = new THREE.Group(); bg.name = 'backdrop'; back.build(bg, { cast: false }); group.add(bg);
  const sg = new THREE.Group(); sg.name = 'slab'; S.build(sg); group.add(sg);
  return { n, group, base: y0, top: y1, label: `${n}º pavimento`, short: `${n}º` };
}

function atticFloor() {
  const n = 5; const group = new THREE.Group(); group.name = 'floor5'; const y0 = floorY(5); const H = 3.1;
  const B = new Bucket(); const back = new Bucket(); const S = new Bucket();
  bandEdges(BODY, y0, S, { out: 0.45 });
  // torre envidraçada na ponta (rótula)
  curtainWall(TOWER5, y0, y0 + H, B, { isBack: (a, b) => { const m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]; return m[0] > 11.5; } });
  roomsBackdrop(TOWER5, y0, y0 + H, back, M.roomsBack);
  const cap = offsetPoly(TOWER5, 0.7); B.add(M.frame, slab(cap, y0 + H, y0 + H + 0.45)); B.add(M.soffit, flat(cap, y0 + H - 0.005, false));
  B.add(M.ledStrip, slab(offsetPoly(TOWER5, 0.62), y0 + H - 0.02, y0 + H));
  // mansarda em ardósia
  const base = offsetPoly(ROOF5, 0.15), top = offsetPoly(ROOF5, -2.2); const yt = y0 + 3.4;
  const nb = base.length;
  for (let i = 0; i < nb; i++) {
    const a = base[i], b = base[(i + 1) % nb], c = top[(i + 1) % nb], d = top[i];
    const g = new THREE.BufferGeometry();
    const v = [a[0], y0, a[1], b[0], y0, b[1], c[0], yt, c[1], a[0], y0, a[1], c[0], yt, c[1], d[0], yt, d[1]];
    g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3));
    const L = Math.hypot(b[0] - a[0], b[1] - a[1]); const S = 3.6;
    g.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, L / 3, 0, L / 3, S / 3, 0, 0, L / 3, S / 3, 0, S / 3], 2));
    g.computeVertexNormals();
    if (g.attributes.normal.getY(0) < 0) { const p = g.attributes.position.array; for (let k = 0; k < p.length; k += 9) { for (let j = 0; j < 3; j++) { const t = p[k + 3 + j]; p[k + 3 + j] = p[k + 6 + j]; p[k + 6 + j] = t; } } g.computeVertexNormals(); }
    B.add(M.slate, g);
    // água-furtadas (dormers) nas fachadas frontais
    const back2 = isBack(a, b); if (back2) continue;
    const dir = [(b[0] - a[0]) / L, (b[1] - a[1]) / L]; const mid = (t) => [a[0] + dir[0] * t + (d[0] - a[0]) * 0.35, a[1] + dir[1] * t + (d[1] - a[1]) * 0.35];
    const nd = Math.floor(L / 4.4);
    for (let k = 0; k < nd; k++) {
      const t = (L * (k + 0.5)) / nd; const p1 = mid(t - 0.9), p2 = mid(t + 0.9);
      const inw = [(d[0] - a[0]) * 0.5, (d[1] - a[1]) * 0.5];
      B.add(M.frame, seg(p1, p2, y0 + 0.4, y0 + 2.8, 0.12, 0));
      B.add(M.facadeGlass, seg(mid(t - 0.75), mid(t + 0.75), y0 + 0.5, y0 + 2.6, 0.14, 0));
      B.add(M.frame, slabQuad([p1, p2, [p2[0] + inw[0], p2[1] + inw[1]], [p1[0] + inw[0], p1[1] + inw[1]]], y0 + 2.8, y0 + 2.95));
      B.add(M.frame, seg(p1, [p1[0] + inw[0], p1[1] + inw[1]], y0 + 0.4, y0 + 2.8, 0.08));
      B.add(M.frame, seg(p2, [p2[0] + inw[0], p2[1] + inw[1]], y0 + 0.4, y0 + 2.8, 0.08));
    }
  }
  B.add(M.slate, flat(top, yt));
  // chaminés (como na imagem oficial da fachada)
  for (const [u, v] of [[18, 8], [27, 9], [35, 11]]) { B.add(M.stone, box(u - 0.45, yt - 0.2, v - 0.45, u + 0.45, yt + 2.1, v + 0.45)); B.add(M.frame, box(u - 0.6, yt + 2.1, v - 0.6, u + 0.6, yt + 2.25, v + 0.6)); }
  B.build(group); const bg = new THREE.Group(); bg.name = 'backdrop'; back.build(bg, { cast: false }); group.add(bg);
  const sg = new THREE.Group(); sg.name = 'slab'; S.build(sg); group.add(sg);
  return { n, group, base: y0, top: yt + 2.3, label: '5º pav. · coberturas', short: '5º' };
}
function slabQuad(pts, y0, y1) { return slab(pts, y0, y1); }

function textTex(text, w = 1024, h = 256, font = '600 150px "Cormorant Garamond", Georgia, serif', color = '#e9dcc4', bg = null) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d');
  if (bg) { g.fillStyle = bg; g.fillRect(0, 0, w, h); }
  g.fillStyle = color; g.font = font; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text, w / 2, h / 2);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

function groundFloor() {
  const group = new THREE.Group(); group.name = 'floor0'; const B = new Bucket(); const back = new Bucket();
  const H = GROUND_H - 0.32; const poly = offsetPoly(BODY, -0.6);
  // marquise de madeira contínua (como nas imagens das lojas)
  const n = poly.length; const sg = Math.sign(area(poly));
  for (let i = 0; i < n; i++) {
    const a = poly[i], b = poly[(i + 1) % n]; const L = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const dir = [(b[0] - a[0]) / L, (b[1] - a[1]) / L]; const nrm = [dir[1] * sg, -dir[0] * sg]; const P = (t) => [a[0] + dir[0] * t, a[1] + dir[1] * t]; const off = (d) => (-dir[1] * nrm[0] + dir[0] * nrm[1]) * d;
    if (isBack(a, b)) {
      B.add(M.frameLight, seg(a, b, 0, H, 0.3, off(0.15)));
      if (a[1] > 21) { const t = L * 0.35; B.add(M.slats, seg(P(t), P(t + 5.5), 0, 3.0, 0.1, off(0.34))); } // portão da garagem
      continue;
    }
    // vitrines das lojas
    B.add(M.shopGlass, seg(a, b, 0.05, H - 0.4, 0.03, off(0)));
    const nm = Math.max(1, Math.round(L / 2.2));
    for (let k = 0; k <= nm; k++) { const t = (L * k) / nm; B.add(M.mullion, seg(P(Math.max(0, t - 0.04)), P(Math.min(L, t + 0.04)), 0, H - 0.4, 0.12, off(0.03))); }
    B.add(M.frame, seg(a, b, H - 0.4, H, 0.35, off(0.15)));
    const ns = Math.max(1, Math.round(L / 6.5));
    for (let k = 1; k < ns; k++) { const t = (L * k) / ns; B.add(M.frame, seg(P(t - 0.3), P(t + 0.3), 0, H, 0.45, off(0.2))); }
  }
  roomsBackdrop(poly, 0, H, back, M.shopInterior);
  // hall de entrada (fachada A) com letreiro
  const e1 = [15.5, -0.62], e2 = [19.0, -0.62];
  B.add(M.woodDark, seg([15.2, -0.65], [15.5, -0.65], 0, H, 0.4)); B.add(M.woodDark, seg([19, -0.65], [19.3, -0.65], 0, H, 0.4));
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(3.0, 0.6), new THREE.MeshStandardMaterial({ map: textTex('lúmina'), transparent: true, emissive: 0xffffff, emissiveMap: textTex('lúmina'), emissiveIntensity: 0.4, roughness: 0.6 }));
  sign.position.set(17.25, H - 0.2, -0.85); sign.rotation.y = Math.PI; group.add(sign); sign.userData.sign = true;
  // pisos internos do térreo e calçada coberta
  B.add(M.pavers, flat(offsetPoly(BODY, 0.6), 0.02));
  // marquise
  const canopy = offsetPoly(BODY, 1.6);
  B.add(M.frame, slab(canopy, GROUND_H - 0.34, GROUND_H - 0.02)); B.add(M.soffit, flat(canopy, GROUND_H - 0.345, false));
  B.build(group); const bg = new THREE.Group(); bg.name = 'backdrop'; back.build(bg, { cast: false }); group.add(bg);
  // letreiros genéricos das lojas (nomes reais das imagens não são usados)
  return { n: 0, group, base: 0, top: GROUND_H, label: 'Térreo · lojas e hall', short: 'T' };
}

// ---------- entorno representativo de Gramado ----------
export function buildContext() {
  const g = new THREE.Group(); g.name = 'context'; const B = new Bucket();
  // chão
  const ground = mesh(new THREE.CircleGeometry(700, 64), M.ground, false, true); ground.rotation.x = -Math.PI / 2; ground.position.y = -0.06; g.add(ground);
  // terreno do edifício
  B.add(M.pavers, flat(offsetPoly(BODY, 3.8), 0.0));
  // rótula à frente da ponta
  const tip = [3.2, 1.3], bis = [-0.924, -0.383]; const RC = [tip[0] + bis[0] * 19, tip[1] + bis[1] * 19];
  const ringR = 15.5, islandR = 8;
  const disc = (r, y, mat, segs = 64) => { const m = mesh(new THREE.CircleGeometry(r, segs), mat, false, true); m.rotation.x = -Math.PI / 2; m.position.set(RC[0], y, RC[1]); g.add(m); return m; };
  disc(ringR, 0.005, M.asphalt); disc(islandR + 0.25, 0.08, M.curb); disc(islandR, 0.12, M.grass);
  // ruas: A (paralela à fachada A), B (paralela à fachada B) e saída da rótula
  const road = (a, b, w) => { const dx = b[0] - a[0], dz = b[1] - a[1], L = Math.hypot(dx, dz); const nx = -dz / L, nz = dx / L; const pts = [[a[0] + nx * w / 2, a[1] + nz * w / 2], [b[0] + nx * w / 2, b[1] + nz * w / 2], [b[0] - nx * w / 2, b[1] - nz * w / 2], [a[0] - nx * w / 2, a[1] - nz * w / 2]]; B.add(M.asphalt, flat(pts, 0.004));
    for (const sgn of [-1, 1]) { const o = sgn * (w / 2 + 2); const sp = [[a[0] + nx * (o - 1.9), a[1] + nz * (o - 1.9)], [b[0] + nx * (o - 1.9), b[1] + nz * (o - 1.9)], [b[0] + nx * (o + 1.9), b[1] + nz * (o + 1.9)], [a[0] + nx * (o + 1.9), a[1] + nz * (o + 1.9)]]; B.add(M.sidewalk, slab(sp, 0, 0.14)); }
    // faixa central tracejada
    for (let t = 0; t < L; t += 6) { const p = [a[0] + dx / L * t, a[1] + dz / L * t], q = [a[0] + dx / L * Math.min(L, t + 3), a[1] + dz / L * Math.min(L, t + 3)]; B.add(M.paint, seg(p, q, 0.01, 0.015, 0.14)); }
    return { a, b, nx, nz, L, w };
  };
  const roads = [];
  roads.push(road([RC[0] + 14, RC[1] - 6.2], [140, -8.4], 8.6)); // ao longo da fachada A
  const bStart = [RC[0] + 6, RC[1] + 13]; roads.push(road(bStart, [bStart[0] + 90, bStart[1] + 90], 8.6)); // ao longo da fachada B
  roads.push(road([RC[0] - 13, RC[1] - 6], [RC[0] - 120, RC[1] - 45], 9)); // saída 1
  roads.push(road([RC[0] - 10, RC[1] + 11], [RC[0] - 70, RC[1] + 110], 9)); // saída 2
  B.build(g);
  // hortênsias na rótula e nos canteiros (símbolo de Gramado)
  const hyd = new THREE.IcosahedronGeometry(0.35, 1); const hydPts = [];
  for (let i = 0; i < 70; i++) { const a = (i / 70) * Math.PI * 2; const r = islandR - 0.7 - (i % 3) * 0.6; hydPts.push([RC[0] + Math.cos(a) * r, RC[1] + Math.sin(a) * r]); }
  for (let i = 0; i < 26; i++) { const t = i / 26; hydPts.push([6 + t * 34, -2.2]); }
  for (let i = 0; i < 18; i++) { const t = i / 18; hydPts.push([2 + t * 20 - 1.6, 4 + t * 20 + 1.6]); }
  M.hydrangea.forEach((mat, k) => {
    const pts = hydPts.filter((_, i) => i % 4 === k); const im = new THREE.InstancedMesh(hyd, mat, pts.length * 3); const m4 = new THREE.Matrix4(); let j = 0;
    for (const [x, z] of pts) for (let q = 0; q < 3; q++) { m4.makeTranslation(x + (q - 1) * 0.3, 0.45 + (q % 2) * 0.15, z + ((q * 7) % 3 - 1) * 0.25); im.setMatrixAt(j++, m4); }
    im.castShadow = true; g.add(im);
  });
  const bushGeo = new THREE.IcosahedronGeometry(0.55, 1); const bush = new THREE.InstancedMesh(bushGeo, M.leafDark, hydPts.length); const m4 = new THREE.Matrix4();
  hydPts.forEach(([x, z], i) => { m4.compose(new THREE.Vector3(x, 0.3, z), new THREE.Quaternion(), new THREE.Vector3(1.2, 0.7, 1.2)); bush.setMatrixAt(i, m4); }); bush.receiveShadow = bush.castShadow = true; g.add(bush);
  // fonte/escultura central
  const fountain = mesh(new THREE.CylinderGeometry(1.6, 1.9, 0.6, 32), M.stone); fountain.position.set(RC[0], 0.4, RC[1]); g.add(fountain);
  // araucárias e árvores
  const trees = [];
  const treeAt = (x, z, kind, h) => trees.push([x, z, kind, h]);
  treeAt(RC[0] - 22, RC[1] - 8, 'arauc', 19); treeAt(RC[0] - 18, RC[1] + 16, 'arauc', 16);
  for (let i = 0; i < 5; i++) treeAt(14 + i * 8, -19, 'leafy', 7.5 + hash(i) * 2.5);
  for (let i = 0; i < 6; i++) treeAt(15 + i * 9 - 6, 33 + i * 9 - 9, 'leafy', 9 + hash(i, 3) * 5);
  for (let i = 0; i < 40; i++) { const a = hash(i, 9) * Math.PI * 2, r = 70 + hash(i, 4) * 170; const x = 20 + Math.cos(a) * r, z = 10 + Math.sin(a) * r; treeAt(x, z, hash(i, 2) > 0.5 ? 'arauc' : 'pine', 12 + hash(i, 5) * 12); }
  for (const t of trees) g.add(tree(...t));
  // vizinhos em estilo serrano (enxaimel/telhado íngreme) — volumetria genérica
  const nb = [
    [-30, -30, 14, 10, 3], [-12, -32, 12, 11, 4], [6, -33, 16, 10, 3], [26, -33, 14, 12, 4], [46, -30, 12, 10, 3], [64, -31, 16, 11, 3],
    [48, 16, 12, 14, 3], [56, 34, 14, 12, 4], [40, 44, 12, 10, 2], [28, 58, 14, 10, 3],
    [-40, 22, 12, 10, 3], [-26, 40, 14, 12, 4], [-50, 2, 10, 12, 2], [64, 2, 10, 14, 3],
  ];
  nb.forEach(([x, z, w, d, fl], i) => g.add(neighbour(x, z, w, d, fl, i)));
  // cidade distante (casas e morros)
  const far = new Bucket();
  for (let i = 0; i < 220; i++) { const a = hash(i, 1) * Math.PI * 2, r = 95 + hash(i, 2) * 330; const x = 20 + Math.cos(a) * r, z = 10 + Math.sin(a) * r; const w = 7 + hash(i, 3) * 9, d = 7 + hash(i, 4) * 9, h = 5 + hash(i, 5) * 9; far.add(M.neighbour, box(x - w / 2, 0, z - d / 2, x + w / 2, h, z + d / 2)); far.add(M.neighbourRoof, gable(x, z, w + 0.6, d + 0.6, h, 3 + hash(i, 6) * 2)); }
  far.build(g, { cast: false });
  for (let i = 0; i < 14; i++) { const a = (i / 14) * Math.PI * 2; const hill = mesh(new THREE.SphereGeometry(160 + hash(i) * 120, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2), M.ground, false, false); hill.scale.y = 0.18 + hash(i, 1) * 0.12; hill.position.set(Math.cos(a) * 620, -8, Math.sin(a) * 620); g.add(hill); }
  // postes coloniais
  const lamps = [];
  for (const [x, z] of [[8, -4.5], [20, -4.5], [32, -4.5], [3, 9], [11, 17], [RC[0] + 9, RC[1] - 13], [RC[0] - 12, RC[1] + 8]]) { const p = lampPost(); p.position.set(x, 0.14, z); g.add(p); lamps.push(p); }
  return { group: g, rotula: RC, lamps };
}
function gable(x, z, w, d, h, rh) {
  const g = new THREE.BufferGeometry(); const x1 = x - w / 2, x2 = x + w / 2, z1 = z - d / 2, z2 = z + d / 2, y = h;
  const v = [x1, y, z1, x2, y, z1, x2, y + rh, z, x1, y, z1, x2, y + rh, z, x1, y + rh, z, x2, y, z2, x1, y, z2, x1, y + rh, z, x2, y, z2, x1, y + rh, z, x2, y + rh, z, x1, y, z1, x1, y + rh, z, x1, y, z2, x2, y, z1, x2, y, z2, x2, y + rh, z];
  g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(new Array(v.length / 3 * 2).fill(0), 2)); g.computeVertexNormals(); return g;
}
function neighbour(x, z, w, d, fl, i) {
  const g = new THREE.Group(); const B = new Bucket(); const h = 3.1 * fl + 0.5;
  B.add(M.neighbour, box(x - w / 2, 0, z - d / 2, x + w / 2, h, z + d / 2));
  // enxaimel (vigas aparentes)
  for (let f = 1; f <= fl; f++) for (const side of [-1, 1]) { B.add(M.neighbourTimber, box(x - w / 2 - 0.05, f * 3.1 - 0.1, z + side * (d / 2) - 0.06, x + w / 2 + 0.05, f * 3.1 + 0.1, z + side * (d / 2) + 0.06)); }
  for (let k = 0; k <= Math.floor(w / 2.4); k++) for (const side of [-1, 1]) B.add(M.neighbourTimber, box(x - w / 2 + k * 2.4 - 0.08, 0.5, z + side * d / 2 - 0.06, x - w / 2 + k * 2.4 + 0.08, h, z + side * d / 2 + 0.06));
  for (let f = 0; f < fl; f++) for (let k = 0; k < Math.floor(w / 2.4); k++) for (const side of [-1, 1]) B.add(M.facadeGlass, box(x - w / 2 + k * 2.4 + 0.5, f * 3.1 + 1.0, z + side * (d / 2 + 0.07) - 0.02, x - w / 2 + k * 2.4 + 1.9, f * 3.1 + 2.4, z + side * (d / 2 + 0.07) + 0.02));
  B.add(M.neighbourRoof, gable(x, z, w + 1, d + 1.2, h, Math.min(w, d) * 0.55));
  B.build(g);
  return g;
}
function tree(x, z, kind, h) {
  const g = new THREE.Group(); g.position.set(x, 0, z);
  if (kind === 'arauc') {
    const tr = mesh(new THREE.CylinderGeometry(0.18, 0.35, h, 8), M.trunk); tr.position.y = h / 2; g.add(tr);
    // copa em "taça" característica da araucária
    for (let i = 0; i < 9; i++) { const a = (i / 9) * Math.PI * 2; const br = mesh(new THREE.CylinderGeometry(0.05, 0.08, 3.2, 5), M.trunk); br.position.set(Math.cos(a) * 1.4, h - 1.2 + (i % 3) * 0.4, Math.sin(a) * 1.4); br.rotation.set(Math.sin(a) * 1.1, 0, -Math.cos(a) * 1.1); g.add(br);
      const tuft = mesh(new THREE.SphereGeometry(1.2, 8, 6), M.leafDark); tuft.scale.set(1.5, 0.45, 1.5); tuft.position.set(Math.cos(a) * 2.8, h - 0.2 + (i % 3) * 0.5, Math.sin(a) * 2.8); g.add(tuft); }
    const top = mesh(new THREE.SphereGeometry(1.8, 10, 6), M.leafDark); top.scale.set(1.6, 0.4, 1.6); top.position.y = h + 0.6; g.add(top);
  } else if (kind === 'pine') {
    const tr = mesh(new THREE.CylinderGeometry(0.15, 0.3, h * 0.4, 6), M.trunk); tr.position.y = h * 0.2; g.add(tr);
    const c = mesh(new THREE.ConeGeometry(h * 0.22, h * 0.8, 9), M.leafDark); c.position.y = h * 0.55; g.add(c);
  } else {
    const tr = mesh(new THREE.CylinderGeometry(0.15, 0.25, h * 0.5, 6), M.trunk); tr.position.y = h * 0.25; g.add(tr);
    for (let i = 0; i < 5; i++) { const s = mesh(new THREE.IcosahedronGeometry(h * 0.18, 1), M.leaf); s.position.set((hash(i, x) - 0.5) * h * 0.3, h * (0.55 + hash(i, z) * 0.25), (hash(z, i) - 0.5) * h * 0.3); g.add(s); }
  }
  return g;
}
function lampPost() {
  const g = new THREE.Group();
  g.add(mesh(new THREE.CylinderGeometry(0.07, 0.11, 4.2, 10), M.lampPost)).position.y = 2.1;
  const head = mesh(new THREE.CylinderGeometry(0.22, 0.14, 0.5, 6), M.lampGlass, false); head.position.y = 4.45; g.add(head);
  const capm = mesh(new THREE.ConeGeometry(0.3, 0.25, 6), M.lampPost); capm.position.y = 4.82; g.add(capm);
  const l = new THREE.PointLight(0xffc27a, 0, 16, 1.8); l.position.y = 4.3; l.userData.street = true; g.add(l);
  return g;
}
