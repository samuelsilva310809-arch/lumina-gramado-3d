import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';

// caixa alinhada aos eixos com UV em metros
export function box(x1, y1, z1, x2, y2, z2, uvScale = 1) {
  const w = Math.abs(x2 - x1), h = Math.abs(y2 - y1), d = Math.abs(z2 - z1);
  const g = new THREE.BoxGeometry(Math.max(w, 1e-3), Math.max(h, 1e-3), Math.max(d, 1e-3));
  scaleUV(g, w, h, d, uvScale);
  g.translate((x1 + x2) / 2, (y1 + y2) / 2, (z1 + z2) / 2);
  return g;
}
function scaleUV(g, w, h, d, s) {
  const uv = g.attributes.uv, n = g.attributes.normal;
  for (let i = 0; i < uv.count; i++) {
    const nx = Math.abs(n.getX(i)), ny = Math.abs(n.getY(i));
    const u = uv.getX(i), v = uv.getY(i);
    if (nx > 0.5) uv.setXY(i, u * d * s, v * h * s); else if (ny > 0.5) uv.setXY(i, u * w * s, v * d * s); else uv.setXY(i, u * w * s, v * h * s);
  }
}
// parede (caixa orientada) entre dois pontos 2D (x,z)
export function seg(a, b, y0, y1, t = 0.12, off = 0, uvScale = 1) {
  const dx = b[0] - a[0], dz = b[1] - a[1]; const L = Math.hypot(dx, dz);
  if (L < 1e-3) return null;
  const g = new THREE.BoxGeometry(L, y1 - y0, t);
  scaleUV(g, L, y1 - y0, t, uvScale);
  const nx = -dz / L, nz = dx / L;
  g.rotateY(-Math.atan2(dz, dx));
  g.translate((a[0] + b[0]) / 2 + nx * off, (y0 + y1) / 2, (a[1] + b[1]) / 2 + nz * off);
  return g;
}
export function rbox(w, h, d, r = 0.03, seg = 2) { return new RoundedBoxGeometry(w, h, d, seg, Math.min(r, w / 2 - 1e-3, h / 2 - 1e-3, d / 2 - 1e-3)); }
// polígono horizontal (piso/teto) com UV em metros; pts em [x,z]
export function flat(pts, y, up = true, uvScale = 1) {
  const s = new THREE.Shape(pts.map((p) => new THREE.Vector2(p[0], -p[1])));
  const g = new THREE.ShapeGeometry(s);
  g.rotateX(-Math.PI / 2);
  // após rotateX(-90): (x, y=-(-z)) -> z = p[1]
  const pos = g.attributes.position, uv = g.attributes.uv;
  for (let i = 0; i < pos.count; i++) uv.setXY(i, pos.getX(i) * uvScale, pos.getZ(i) * uvScale);
  g.translate(0, y, 0);
  if (!up) { const idx = g.index; if (idx) { const a = idx.array; for (let i = 0; i < a.length; i += 3) { const t = a[i]; a[i] = a[i + 2]; a[i + 2] = t; } } const n = g.attributes.normal; for (let i = 0; i < n.count; i++) n.setXYZ(i, 0, -1, 0); }
  return g;
}
// laje extrudada com espessura
export function slab(pts, y0, y1, holes = []) {
  const s = new THREE.Shape(pts.map((p) => new THREE.Vector2(p[0], -p[1])));
  for (const h of holes) s.holes.push(new THREE.Path(h.map((p) => new THREE.Vector2(p[0], -p[1]))));
  const g = new THREE.ExtrudeGeometry(s, { depth: y1 - y0, bevelEnabled: false });
  g.rotateX(-Math.PI / 2); g.translate(0, y0, 0);
  const pos = g.attributes.position, uv = g.attributes.uv, n = g.attributes.normal;
  for (let i = 0; i < pos.count; i++) { if (Math.abs(n.getY(i)) > 0.5) uv.setXY(i, pos.getX(i), pos.getZ(i)); }
  return g;
}
export function merge(list) {
  const gs = list.filter(Boolean).map((g) => { const x = g.index ? g.toNonIndexed() : g; ['color'].forEach((k) => x.deleteAttribute && x.attributes[k] && x.deleteAttribute(k)); return x; });
  if (!gs.length) return null;
  const keys = (g) => Object.keys(g.attributes).sort().join();
  const k0 = keys(gs[0]);
  const ok = gs.filter((g) => keys(g) === k0);
  return mergeGeometries(ok, false);
}
export function mesh(geo, mat, cast = true, recv = true) { const m = new THREE.Mesh(geo, mat); m.castShadow = cast; m.receiveShadow = recv; return m; }

// bucket: acumula geometrias por material e gera meshes mescladas
export class Bucket {
  constructor() { this.map = new Map(); }
  add(mat, g) { if (!g) return; if (!this.map.has(mat)) this.map.set(mat, []); this.map.get(mat).push(g); }
  build(group, opts = {}) {
    for (const [mat, list] of this.map) {
      const g = merge(list); if (!g) continue;
      const m = mesh(g, mat, opts.cast ?? !mat.transparent, opts.recv ?? true);
      if (mat.transparent) m.renderOrder = 2;
      group.add(m);
    }
    return group;
  }
}

// polígono utilitários
export function area(p) { let a = 0; for (let i = 0; i < p.length; i++) { const j = (i + 1) % p.length; a += p[i][0] * p[j][1] - p[j][0] * p[i][1]; } return a / 2; }
export function centroid(p) { let x = 0, z = 0; for (const q of p) { x += q[0]; z += q[1]; } return [x / p.length, z / p.length]; }
export function inside(x, z, p) { let c = false; for (let i = 0, j = p.length - 1; i < p.length; j = i++) { const [xi, zi] = p[i], [xj, zj] = p[j]; if ((zi > z) !== (zj > z) && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) c = !c; } return c; }
export function offsetPoly(p, d) {
  // desloca polígono (d>0 para fora) — supõe polígono simples
  const s = Math.sign(area(p)) || 1; const n = p.length; const out = [];
  for (let i = 0; i < n; i++) {
    const a = p[(i - 1 + n) % n], b = p[i], c = p[(i + 1) % n];
    const n1 = norm2([(b[1] - a[1]) * s, -(b[0] - a[0]) * s]), n2 = norm2([(c[1] - b[1]) * s, -(c[0] - b[0]) * s]);
    let m = [n1[0] + n2[0], n1[1] + n2[1]]; const ml = Math.hypot(m[0], m[1]) || 1; m = [m[0] / ml, m[1] / ml];
    const cos = m[0] * n1[0] + m[1] * n1[1]; const k = d / Math.max(cos, 0.35);
    out.push([b[0] + m[0] * k, b[1] + m[1] * k]);
  }
  return out;
}
function norm2(v) { const l = Math.hypot(v[0], v[1]) || 1; return [v[0] / l, v[1] / l]; }
export function distSeg(px, pz, a, b) {
  const dx = b[0] - a[0], dz = b[1] - a[1]; const L2 = dx * dx + dz * dz || 1e-9;
  let t = ((px - a[0]) * dx + (pz - a[1]) * dz) / L2; t = Math.max(0, Math.min(1, t));
  return Math.hypot(px - (a[0] + t * dx), pz - (a[1] + t * dz));
}
