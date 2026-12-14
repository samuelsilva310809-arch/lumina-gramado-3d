import * as THREE from 'three';
import { M } from './materials.js';
import { box, rbox, mesh } from './geom.js';

// Todo móvel: origem no piso, centro do objeto, frente para +Z local.
const G = () => new THREE.Group();
const add = (g, geo, mat, x = 0, y = 0, z = 0, cast = true) => { const m = mesh(geo, mat, cast, true); m.position.set(x, y, z); g.add(m); return m; };
const cyl = (r1, r2, h, s = 24) => new THREE.CylinderGeometry(r1, r2, h, s);

export function sofa(w = 2.4, d = 0.95, mat = M.fabric) {
  const g = G();
  add(g, rbox(w, 0.22, d - 0.05, 0.05), M.woodDark, 0, 0.11, 0);
  add(g, rbox(w - 0.04, 0.2, d - 0.25, 0.08), mat, 0, 0.32, 0.1);
  add(g, rbox(w, 0.5, 0.22, 0.08), mat, 0, 0.47, -d / 2 + 0.11);
  add(g, rbox(0.2, 0.38, d - 0.05, 0.07), mat, -w / 2 + 0.1, 0.41, 0);
  add(g, rbox(0.2, 0.38, d - 0.05, 0.07), mat, w / 2 - 0.1, 0.41, 0);
  const n = Math.max(2, Math.round((w - 0.4) / 0.75));
  for (let i = 0; i < n; i++) { const x = -w / 2 + 0.2 + (w - 0.4) * (i + 0.5) / n; add(g, rbox((w - 0.4) / n - 0.03, 0.42, 0.16, 0.07), i % 2 ? M.fabricGreen : mat, x, 0.6, -d / 2 + 0.28).rotation.x = -0.18; }
  return g;
}
export function sofaL(len = 2.8, chaise = 1.6, mat = M.fabricGrey) {
  const g = sofa(len, 0.95, mat);
  const c = G();
  add(c, rbox(0.95, 0.22, chaise - 0.95, 0.05), M.woodDark, 0, 0.11, 0);
  add(c, rbox(0.93, 0.2, chaise - 0.95, 0.08), mat, 0, 0.32, 0);
  c.position.set(len / 2 - 0.475, 0, 0.475 + (chaise - 0.95) / 2 - 0.05);
  g.add(c);
  return g;
}
export function armchair(mat = M.leather) {
  const g = G();
  add(g, rbox(0.78, 0.4, 0.8, 0.1), mat, 0, 0.3, 0);
  add(g, rbox(0.78, 0.45, 0.15, 0.07), mat, 0, 0.62, -0.33).rotation.x = -0.25;
  for (const [x, z] of [[-0.3, -0.3], [0.3, -0.3], [-0.3, 0.3], [0.3, 0.3]]) add(g, cyl(0.015, 0.015, 0.12, 8), M.blackMetal, x, 0.06, z);
  return g;
}
export function coffee(r = 0.5) {
  const g = G();
  const top = new THREE.Mesh(cyl(r, r, 0.04, 40), M.woodDark); top.position.y = 0.38; top.castShadow = top.receiveShadow = true; g.add(top);
  add(g, cyl(r * 0.35, r * 0.45, 0.36, 24), M.woodDark, 0, 0.18, 0);
  add(g, rbox(0.25, 0.04, 0.18, 0.01), M.linen, 0.1, 0.42, 0.05);
  add(g, cyl(0.06, 0.05, 0.16, 16), M.ceramic, -0.15, 0.48, -0.08);
  return g;
}
export function side() { const g = G(); add(g, cyl(0.22, 0.22, 0.03, 28), M.brass, 0, 0.55, 0); add(g, cyl(0.02, 0.02, 0.55, 8), M.blackMetal, 0, 0.275, 0); return g; }
export function rug(w, d, mat = M.rug) { const g = G(); add(g, rbox(w, 0.012, d, 0.005), mat, 0, 0.006, 0, false); return g; }
export function diningRound(r = 0.6, n = 6) {
  const g = G();
  add(g, cyl(r, r, 0.04, 48), M.woodLight, 0, 0.75, 0);
  add(g, cyl(0.12, 0.25, 0.73, 24), M.woodDark, 0, 0.365, 0);
  for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2; const c = chair(); c.position.set(Math.sin(a) * (r + 0.25), 0, Math.cos(a) * (r + 0.25)); c.rotation.y = a + Math.PI; g.add(c); }
  g.add(pendant(0.75, 0.2));
  return g;
}
export function diningRect(w, d, n = 6) {
  const g = G();
  add(g, rbox(w, 0.05, d, 0.01), M.woodLight, 0, 0.75, 0);
  for (const sx of [-1, 1]) add(g, box(sx * (w / 2 - 0.25) - 0.04, 0, -d / 2 + 0.15, sx * (w / 2 - 0.25) + 0.04, 0.73, d / 2 - 0.15), M.blackMetal);
  const per = Math.floor(n / 2);
  for (let i = 0; i < per; i++) for (const s of [-1, 1]) { const c = chair(); c.position.set(-w / 2 + (w * (i + 0.5)) / per, 0, s * (d / 2 + 0.3)); c.rotation.y = s > 0 ? Math.PI : 0; g.add(c); }
  for (let i = 0; i < 2; i++) { const p = pendant(0.95, 0.24); p.position.x = (i - 0.5) * w * 0.45; g.add(p); }
  return g;
}
export function chair() {
  const g = G();
  add(g, rbox(0.46, 0.06, 0.46, 0.03), M.fabricGreen, 0, 0.46, 0);
  add(g, rbox(0.46, 0.34, 0.05, 0.02), M.woodDark, 0, 0.66, -0.22).rotation.x = 0.08;
  for (const [x, z] of [[-0.2, -0.2], [0.2, -0.2], [-0.2, 0.2], [0.2, 0.2]]) add(g, box(x - 0.015, 0, z - 0.015, x + 0.015, 0.44, z + 0.015), M.woodDark);
  return g;
}
export function pendant(drop = 1.5, r = 0.35) {
  const g = G(); g.userData.pendant = true;
  const shade = new THREE.Mesh(new THREE.SphereGeometry(r, 32, 16, 0, Math.PI * 2, 0, Math.PI / 2), M.lampShade); shade.position.y = 2.7 - drop + 0.05; shade.castShadow = false; g.add(shade);
  shade.userData.lamp = true;
  add(g, cyl(0.004, 0.004, drop, 4), M.blackMetal, 0, 2.7 - drop / 2, 0, false);
  return g;
}
export function stool() { const g = G(); add(g, cyl(0.18, 0.18, 0.06, 24), M.leather, 0, 0.7, 0); add(g, cyl(0.02, 0.02, 0.68, 8), M.blackMetal, 0, 0.34, 0); add(g, cyl(0.2, 0.2, 0.02, 24), M.blackMetal, 0, 0.01, 0); return g; }
export function bed(w = 1.6, l = 2.0) {
  const g = G(); // cabeceira em -Z
  add(g, rbox(w + 0.1, 0.28, l, 0.03), M.woodDark, 0, 0.14, 0);
  add(g, rbox(w, 0.22, l - 0.05, 0.08), M.linen, 0, 0.38, 0.02);
  add(g, rbox(w + 0.02, 0.06, l * 0.42, 0.04), M.fabricGrey, 0, 0.5, l * 0.25);
  add(g, rbox(w + 0.5, 1.1, 0.08, 0.02), M.woodPanel, 0, 0.55, -l / 2 - 0.04);
  for (const s of [-1, 1]) add(g, rbox(w * 0.42, 0.16, 0.34, 0.07), M.linen, s * w * 0.23, 0.55, -l / 2 + 0.25).rotation.x = -0.5;
  add(g, rbox(w * 0.3, 0.14, 0.12, 0.05), M.fabricGreen, 0.1, 0.58, -l / 2 + 0.45).rotation.x = -0.4;
  return g;
}
export function night() {
  const g = G(); add(g, rbox(0.48, 0.48, 0.4, 0.02), M.woodDark, 0, 0.24, 0);
  const l = G(); add(l, cyl(0.06, 0.08, 0.3, 16), M.ceramic, 0, 0.63, 0); const sh = add(l, cyl(0.11, 0.15, 0.2, 24, true), M.lampShade, 0, 0.86, 0, false); sh.userData.lamp = true; g.add(l);
  return g;
}
export function wardrobe(w, d = 0.6, h = 2.5) {
  const g = G(); add(g, box(-w / 2, 0, -d / 2, w / 2, h, d / 2), M.woodLight);
  const n = Math.max(1, Math.round(w / 0.55));
  for (let i = 1; i < n; i++) add(g, box(-w / 2 + (w * i) / n - 0.004, 0.05, d / 2, -w / 2 + (w * i) / n + 0.004, h - 0.05, d / 2 + 0.005), M.cabinetDark, 0, 0, 0, false);
  for (let i = 0; i < n; i++) add(g, box(-w / 2 + (w * (i + 0.5)) / n - 0.01, 1.0, d / 2, -w / 2 + (w * (i + 0.5)) / n + 0.01, 1.5, d / 2 + 0.02), M.brass, 0, 0, 0, false);
  return g;
}
export function counter(len, d = 0.62, upper = true, H = 2.7) {
  const g = G(); // costas em -Z
  add(g, box(-len / 2, 0.1, -d / 2, len / 2, 0.88, d / 2 - 0.02), M.cabinetDark);
  add(g, box(-len / 2, 0, -d / 2, len / 2, 0.1, d / 2 - 0.08), M.blackMetal);
  add(g, box(-len / 2, 0.88, -d / 2, len / 2, 0.92, d / 2 + 0.02), M.quartz);
  add(g, box(-len / 2, 0.92, -d / 2, len / 2, 1.5, -d / 2 + 0.015), M.quartz, 0, 0, 0, false);
  const n = Math.max(2, Math.round(len / 0.6));
  for (let i = 1; i < n; i++) add(g, box(-len / 2 + (len * i) / n - 0.003, 0.12, d / 2 - 0.02, -len / 2 + (len * i) / n + 0.003, 0.86, d / 2 - 0.015), M.blackMetal, 0, 0, 0, false);
  // cooktop e cuba
  add(g, box(-len * 0.18 - 0.3, 0.921, -0.25, -len * 0.18 + 0.3, 0.93, 0.2), M.screen, 0, 0, 0, false);
  add(g, box(len * 0.12 - 0.3, 0.905, -0.2, len * 0.12 + 0.3, 0.925, 0.18), M.steel, 0, 0, 0, false);
  const tap = G(); add(tap, cyl(0.015, 0.015, 0.32, 8), M.blackMetal, 0, 1.08, -0.24); add(tap, box(-0.012, 1.22, -0.24, 0.012, 1.24, -0.06), M.blackMetal); tap.position.x = len * 0.12; g.add(tap);
  if (upper) {
    add(g, box(-len / 2, 1.55, -d / 2, len / 2, H - 0.05, -d / 2 + 0.36), M.woodLight);
    const led = add(g, box(-len / 2 + 0.05, 1.545, -d / 2 + 0.25, len / 2 - 0.05, 1.55, -d / 2 + 0.3), M.ledStrip, 0, 0, 0, false); led.userData.led = true;
  }
  return g;
}
export function fridge(w, d) { const g = G(); add(g, box(-w / 2, 0, -d / 2, w / 2, 2.1, d / 2), M.cabinetDark); add(g, box(-w / 2 + 0.02, 0.05, d / 2, w / 2 - 0.02, 2.05, d / 2 + 0.01), M.steel, 0, 0, 0, false); return g; }
export function bbq(w, d, H = 2.7) {
  const g = G(); // churrasqueira: frente +Z
  add(g, box(-w / 2, 0, -d / 2, w / 2, 0.9, d / 2), M.cabinetDark);
  add(g, box(-w / 2, 0.9, -d / 2, w / 2, 0.94, d / 2 + 0.03), M.marbleDark);
  add(g, box(-w / 2, 0.94, -d / 2, -w / 2 + 0.06, 1.6, d / 2), M.stone); add(g, box(w / 2 - 0.06, 0.94, -d / 2, w / 2, 1.6, d / 2), M.stone);
  add(g, box(-w / 2 + 0.06, 0.94, -d / 2, w / 2 - 0.06, 1.6, -d / 2 + 0.05), M.fireBox);
  add(g, box(-w / 2, 1.6, -d / 2, w / 2, H, d / 2), M.stone);
  add(g, box(-w / 2 + 0.08, 1.05, -d / 2 + 0.1, w / 2 - 0.08, 1.07, d / 2 - 0.05), M.steel, 0, 0, 0, false);
  return g;
}
export function island(w, d) {
  const g = G();
  add(g, box(-w / 2 + 0.03, 0, -d / 2 + 0.03, w / 2 - 0.03, 0.9, d / 2 - 0.2), M.woodPanel);
  add(g, box(-w / 2, 0.9, -d / 2, w / 2, 0.95, d / 2), M.quartz);
  return g;
}
export function fireplace(lit = true) {
  const g = G(); // frente +Z, encostada na parede (costas em -Z)
  add(g, box(-0.75, 0, -0.25, 0.75, 1.25, 0.02), M.stone);
  add(g, box(-0.5, 0.38, -0.22, 0.5, 0.88, 0.025), M.fireBox, 0, 0, 0, false);
  add(g, box(-0.85, 0.32, -0.25, 0.85, 0.36, 0.12), M.marbleDark);
  const glass = add(g, box(-0.5, 0.38, 0.02, 0.5, 0.88, 0.03), M.glassClear, 0, 0, 0, false); glass.renderOrder = 3;
  const fire = new THREE.Group(); fire.userData.fire = true;
  for (let i = 0; i < 7; i++) { const f = new THREE.Mesh(new THREE.ConeGeometry(0.05 + Math.random() * 0.04, 0.2 + Math.random() * 0.15, 8), M.fire); f.position.set(-0.35 + i * 0.12, 0.5, -0.08); fire.add(f); }
  add(fire, box(-0.42, 0.38, -0.14, 0.42, 0.42, -0.02), M.trunk, 0, 0, 0, false);
  fire.visible = lit; g.add(fire);
  const light = new THREE.PointLight(0xff9a4a, 0, 4, 2); light.position.set(0, 0.7, 0.4); light.userData.fireLight = true; g.add(light);
  return g;
}
export function media(len) {
  const g = G(); add(g, box(-len / 2, 0.2, -0.22, len / 2, 0.55, 0.2), M.woodDark);
  add(g, box(-0.7, 1.05, -0.24, 0.7, 1.85, -0.2), M.screen); add(g, box(-0.12, 0.55, -0.05, 0.12, 0.75, 0.05), M.ceramic);
  return g;
}
export function tvWall() { const g = G(); add(g, box(-1, 0, -0.06, 1, 2.6, 0), M.woodPanel); add(g, box(-0.65, 1.0, 0, 0.65, 1.75, 0.04), M.screen); return g; }
export function sideboard(len, d = 0.42) { const g = G(); add(g, box(-len / 2, 0.15, -d / 2, len / 2, 0.75, d / 2), M.woodDark); add(g, box(-len / 2 + 0.05, 0, -d / 2 + 0.05, len / 2 - 0.05, 0.15, d / 2 - 0.05), M.blackMetal); add(g, cyl(0.09, 0.07, 0.3, 16), M.ceramic, len * 0.25, 0.9, 0); add(g, rbox(0.3, 0.06, 0.22, 0.01), M.linen, -len * 0.2, 0.78, 0); return g; }
export function desk(len, d = 0.5) { const g = G(); add(g, box(-len / 2, 0.73, -d / 2, len / 2, 0.76, d / 2), M.woodLight); add(g, box(-len / 2, 0, -d / 2, -len / 2 + 0.04, 0.73, d / 2), M.blackMetal); add(g, box(len / 2 - 0.04, 0, -d / 2, len / 2, 0.73, d / 2), M.blackMetal); return g; }
export function bench(len) { const g = G(); add(g, rbox(len, 0.12, 0.4, 0.03), M.fabric, 0, 0.42, 0); add(g, box(-len / 2 + 0.05, 0, -0.15, len / 2 - 0.05, 0.36, 0.15), M.woodDark); return g; }
export function plant(h = 1.3) {
  const g = G(); add(g, cyl(0.2, 0.15, 0.42, 20), M.pot, 0, 0.21, 0);
  for (let i = 0; i < 14; i++) { const a = (i / 14) * Math.PI * 2; const leaf = new THREE.Mesh(new THREE.PlaneGeometry(0.22, 0.5), i % 2 ? M.plant : M.leafDark); leaf.position.set(Math.cos(a) * 0.15, 0.6 + (i % 5) * h * 0.13, Math.sin(a) * 0.15); leaf.rotation.set(-0.6 + Math.random() * 0.3, -a, 0.2); leaf.castShadow = true; g.add(leaf); }
  return g;
}
// banheiro
export function toilet() { const g = G(); add(g, rbox(0.38, 0.42, 0.55, 0.12), M.ceramic, 0, 0.21, 0.05); add(g, rbox(0.4, 0.06, 0.48, 0.15), M.ceramic, 0, 0.44, 0.08); add(g, box(-0.2, 0, -0.27, 0.2, 0.8, -0.16), M.ceramic); return g; }
export function vanity(w, d = 0.5) {
  const g = G(); add(g, box(-w / 2, 0.45, -d / 2, w / 2, 0.85, d / 2), M.woodPanel); add(g, box(-w / 2, 0.85, -d / 2, w / 2, 0.88, d / 2), M.quartz);
  add(g, rbox(Math.min(0.45, w * 0.6), 0.12, 0.36, 0.06), M.ceramic, 0, 0.94, 0.02);
  add(g, box(-w / 2, 1.05, -d / 2, w / 2, 1.85, -d / 2 + 0.02), M.mirror, 0, 0, 0, false);
  const led = add(g, box(-w / 2, 1.02, -d / 2 + 0.02, w / 2, 1.03, -d / 2 + 0.05), M.ledStrip, 0, 0, 0, false); led.userData.led = true;
  add(g, cyl(0.012, 0.012, 0.2, 8), M.blackMetal, 0, 1.0, -d / 2 + 0.08);
  return g;
}
export function shower(w, d) {
  const g = G(); add(g, box(-w / 2, 0, -d / 2, w / 2, 0.03, d / 2), M.deck);
  const gl = add(g, box(-w / 2, 0.03, d / 2 - 0.01, w / 2 * 0.2, 2.0, d / 2), M.showerGlass, 0, 0, 0, false); gl.renderOrder = 3;
  add(g, cyl(0.12, 0.12, 0.01, 20), M.blackMetal, 0, 2.1, 0); add(g, cyl(0.01, 0.01, 0.3, 6), M.blackMetal, 0, 2.25, 0);
  return g;
}
export function tallUnit(w, d) { const g = G(); add(g, box(-w / 2, 1.55, -d / 2, w / 2, 2.65, d / 2), M.woodLight); return g; }
export function stoneWall(len, h = 2.7) { const g = G(); add(g, box(-len / 2, 0, -0.03, len / 2, h, 0.03), M.stone); return g; }
export function stairs(w, l, rise, n) {
  const g = G(); const tread = l / n, h = rise / n;
  for (let i = 0; i < n; i++) add(g, box(-w / 2, i * h, i * tread, w / 2, (i + 1) * h, (i + 1) * tread), M.woodLight);
  add(g, box(-w / 2 - 0.02, 0, 0, -w / 2, rise + 0.95, l), M.railGlass, 0, 0, 0, false).renderOrder = 3;
  return g;
}
export function planterOut(len, d = 0.4) {
  const g = G(); add(g, box(-len / 2, 0, -d / 2, len / 2, 0.45, d / 2), M.planter);
  for (let i = 0; i < len / 0.25; i++) { const b = new THREE.Mesh(new THREE.IcosahedronGeometry(0.2 + Math.random() * 0.08, 0), i % 3 ? M.leaf : M.leafDark); b.position.set(-len / 2 + 0.12 + i * 0.25, 0.5, (Math.random() - 0.5) * 0.15); b.scale.y = 0.7; b.castShadow = true; g.add(b); }
  return g;
}
