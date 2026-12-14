import * as THREE from 'three';
import { M } from './materials.js';
import { Bucket, seg, flat, slab, box, mesh, distSeg, area, centroid, offsetPoly, inside } from './geom.js';
import * as F from './furniture.js';
import { PLANS } from './plans.js';

export const LEVEL_H = 3.06;
const DIRS = { n: 0, e: 90, s: 180, w: -90, ne: 45, sw: -135, nw: -45, se: 135 };
const rotFromFacing = (deg) => Math.PI - (deg * Math.PI) / 180;

// Constrói o interior de uma planta. Retorna {group, levels:[{y, walk:[meshes], colliders:[[a,b]], rooms}], rooms, lights}
export function buildInterior(id) {
  const P = PLANS[id]; const s = P.s; const H = P.H;
  const k = (p) => [p[0] / s, p[1] / s];
  const root = new THREE.Group(); root.name = 'interior-' + id;
  const levelDefs = P.levels || [{ outline: P.outline, sacada: P.sacada, rails: P.rails, ext: P.ext, walls: P.walls, doors: P.doors }];
  const out = { group: root, levels: [], rooms: [], lights: [], fires: [], lamps: [], leds: [], plan: P, s };
  levelDefs.forEach((L, li) => {
    const y0 = li * LEVEL_H; const g = new THREE.Group(); g.name = 'level' + li; root.add(g);
    const B = new Bucket(); const colliders = []; const walk = [];
    const outline = L.outline.map(k);
    const holes = L.hole ? [rectPts(L.hole).map(k)] : [];
    // piso + laje
    const floorGeo = holes.length ? slabTop(outline, holes, y0 + 0.012) : flat(outline, y0 + 0.012);
    const fm = mesh(floorGeo, M.floorWood, false, true); fm.userData.walk = li; g.add(fm); walk.push(fm);
    B.add(M.ceiling, slab(offsetPoly(outline, 0.18), y0 - 0.3, y0 - 0.002, holes));
    // pisos frios nos banheiros
    for (const r of P.rooms.filter((r) => (r.lvl ?? 0) === li && r.floor === 'tile')) {
      const pts = (r.poly || rectPts(r.rect)).map(k); const tm = mesh(flat(pts, y0 + 0.016), M.floorTile, false, true); tm.userData.walk = li; g.add(tm); walk.push(tm);
    }
    // teto (com furo de escada) + sanca de LED no estar
    const ceilY = y0 + H;
    const upperHole = li === 0 && levelDefs[1] && levelDefs[1].hole ? [rectPts(levelDefs[1].hole).map(k)] : [];
    const cg = upperHole.length ? slabTop(outline, upperHole, ceilY, true) : flat(outline, ceilY, false);
    g.add(mesh(cg, M.ceiling, false, true));
    if (li === levelDefs.length - 1) { const tm = mesh(slab(offsetPoly(outline, 0.18), ceilY, ceilY + 0.3), M.frame); tm.userData.topSlab = true; g.add(tm); }
    // paredes externas com aberturas
    buildExterior(B, outline, (L.ext || []).map((e) => [...k([e[0], e[1]]), ...k([e[2], e[3]]), e[4]]), y0, H, colliders, g);
    // paredes internas
    for (const w of L.walls || []) {
      const a = k([w[0], w[1]]), b = k([w[2], w[3]]);
      B.add(M.wall, seg(a, b, y0, y0 + H, 0.12));
      colliders.push([a, b]);
    }
    // portas (folha aberta + verga)
    for (const d of L.doors || []) {
      const [cx, cz] = k([d[0], d[1]]); const w = d[2] / s; const horiz = d[3] === 'h';
      const a = horiz ? [cx - w / 2, cz] : [cx, cz - w / 2]; const b = horiz ? [cx + w / 2, cz] : [cx, cz + w / 2];
      B.add(M.wall, seg(a, b, y0 + 2.12, y0 + H, 0.12));
      // folha aberta a 90°, encostada
      const hinge = a; const leaf = horiz ? seg(hinge, [hinge[0], hinge[1] + w - 0.05], y0 + 0.01, y0 + 2.1, 0.04, -0.03) : seg(hinge, [hinge[0] + w - 0.05, hinge[1]], y0 + 0.01, y0 + 2.1, 0.04, 0.03);
      B.add(M.woodLight, leaf);
      B.add(M.brass, horiz ? box(hinge[0] - 0.02, y0 + 1.0, hinge[1] + w - 0.15, hinge[0] + 0.02, y0 + 1.02, hinge[1] + w - 0.1) : box(hinge[0] + w - 0.15, y0 + 1.0, hinge[1] - 0.02, hinge[0] + w - 0.1, y0 + 1.02, hinge[1] + 0.02));
    }
    // sacada / terraço
    if (L.sacada) {
      const sp = L.sacada.map(k);
      const dm = mesh(flat(sp, y0 - 0.04), M.deck, false, true); dm.userData.walk = li; g.add(dm); walk.push(dm);
      B.add(M.frame, slab(sp, y0 - 0.34, y0 - 0.045));
      for (const r of L.rails || []) {
        const pts = r.map(k);
        for (let i = 0; i < pts.length - 1; i++) {
          B.add(M.railGlass, seg(pts[i], pts[i + 1], y0, y0 + 1.1, 0.02));
          B.add(M.mullion, seg(pts[i], pts[i + 1], y0 + 1.08, y0 + 1.12, 0.05));
          colliders.push([pts[i], pts[i + 1]]);
        }
      }
    }
    if (L.roofPatch) {
      const rp = L.roofPatch.map(k); const geo = flat(rp, y0 + 0.25); const rm = mesh(geo, M.slate, false, true); g.add(rm);
    }
    // escada (duplex)
    if (L.stair) {
      const [x1, z1, x2, z2] = L.stair.rect.map((v) => v / s); const w = (x2 - x1) / 2; const run = (z2 - z1) - 0.9;
      const f1 = F.stairs(w - 0.04, run, LEVEL_H / 2, 9); f1.position.set(x1 + w / 2, y0, z1 + 0.05); g.add(f1);
      B.add(M.woodLight, box(x1, y0 + LEVEL_H / 2 - 0.05, z2 - 0.9, x2, y0 + LEVEL_H / 2, z2));
      const f2 = F.stairs(w - 0.04, run, LEVEL_H / 2, 9); f2.rotation.y = Math.PI; f2.position.set(x2 - w / 2, y0 + LEVEL_H / 2, z2 - 0.9); g.add(f2);
      B.add(M.wall, seg([x1 + w, z1 + 0.05], [x1 + w, z2 - 0.9], y0, y0 + LEVEL_H + 0.0, 0.06));
      out.stair = { x1, z1, x2, z2 };
    }
    // escada e vão da escada também bloqueiam a caminhada livre
    const holeR = L.stair ? L.stair.rect : L.hole;
    if (holeR) { const r = rectPts(holeR).map(k); for (let q = 0; q < 4; q++) colliders.push([r[q], r[(q + 1) % 4]]); }
    B.build(g);
    out.levels.push({ y: y0, g, walk, colliders, outline, sacada: L.sacada ? L.sacada.map(k) : null, wallCount: colliders.length });
  });
  // mobiliário
  for (const f0 of P.furn) {
    const lvl = typeof f0[0] === 'number' ? f0[0] : 0; const f = typeof f0[0] === 'number' ? f0.slice(1) : f0;
    const L = out.levels[lvl]; if (!L) continue;
    const o = makeFurniture(f, s, H, L.colliders, out);
    if (o) { o.position.y += L.y; L.g.add(o); }
  }
  // ambientes, luzes
  for (const r of P.rooms) {
    const lvl = r.lvl ?? 0; const pts = (r.poly || rectPts(r.rect)).map(k); const c = centroid(pts);
    const room = { ...r, lvl, pts, c, cam: clearCam(k(r.cam), pts, out.levels[lvl].colliders, out.levels[lvl].outline), look: k(r.look), y: out.levels[lvl].y };
    out.rooms.push(room);
    const A = Math.abs(area(pts));
    if (!r.out && A > 4 && out.lights.length < 9) {
      const l = new THREE.PointLight(0xffd7a8, 0, Math.max(5, Math.sqrt(A) * 2.2), 1.6);
      l.position.set(c[0], room.y + H - 0.25, c[1]); l.userData.base = Math.min(6, 1.2 + A * 0.18); out.lights.push(l); out.levels[lvl].g.add(l);
      // spots embutidos (discos)
      const n = Math.min(6, Math.max(2, Math.round(A / 6)));
      for (let i = 0; i < n; i++) {
        const sp = new THREE.Mesh(new THREE.CircleGeometry(0.045, 16), M.lampShade); sp.rotation.x = Math.PI / 2;
        const t = (i + 0.5) / n; sp.position.set(c[0] + Math.cos(t * 6.28) * Math.sqrt(A) * 0.22, room.y + H - 0.005, c[1] + Math.sin(t * 6.28) * Math.sqrt(A) * 0.22);
        sp.userData.lamp = true; out.levels[lvl].g.add(sp);
      }
    }
  }
  root.traverse((o) => { if (o.userData.lamp) out.lamps.push(o); if (o.userData.led) out.leds.push(o); if (o.userData.fire) out.fires.push(o); if (o.userData.fireLight) out.fireLights = (out.fireLights || []).concat(o); });
  return out;
}

function rectPts(r) { return [[r[0], r[1]], [r[2], r[1]], [r[2], r[3]], [r[0], r[3]]]; }
function slabTop(outline, holes, y, down = false) {
  const s = new THREE.Shape(outline.map((p) => new THREE.Vector2(p[0], -p[1])));
  for (const h of holes) s.holes.push(new THREE.Path(h.map((p) => new THREE.Vector2(p[0], -p[1]))));
  const g = new THREE.ShapeGeometry(s); g.rotateX(-Math.PI / 2);
  const pos = g.attributes.position, uv = g.attributes.uv; for (let i = 0; i < pos.count; i++) uv.setXY(i, pos.getX(i), pos.getZ(i));
  if (down) { const a = g.index.array; for (let i = 0; i < a.length; i += 3) { const t = a[i]; a[i] = a[i + 2]; a[i + 2] = t; } g.computeVertexNormals(); }
  g.translate(0, y + (down ? 0 : 0.001), 0); return g;
}

// paredes externas: cada aresta do contorno, com recortes nas aberturas
function buildExterior(B, outline, ext, y0, H, colliders, g) {
  const n = outline.length; const sgn = Math.sign(area(outline)) || 1; const T = 0.2;
  for (let i = 0; i < n; i++) {
    const a = outline[i], b = outline[(i + 1) % n]; const L = Math.hypot(b[0] - a[0], b[1] - a[1]); if (L < 0.05) continue;
    const dir = [(b[0] - a[0]) / L, (b[1] - a[1]) / L]; const nrm = [dir[1] * sgn, -dir[0] * sgn]; // para fora
    const off = T / 2; // espessura para fora do contorno
    // aberturas nesta aresta
    const ops = [];
    for (const e of ext) {
      const p = [e[0], e[1]], q = [e[2], e[3]];
      if (distSeg(p[0], p[1], a, b) > 0.12 || distSeg(q[0], q[1], a, b) > 0.12) continue;
      let t1 = ((p[0] - a[0]) * dir[0] + (p[1] - a[1]) * dir[1]); let t2 = ((q[0] - a[0]) * dir[0] + (q[1] - a[1]) * dir[1]);
      if (t1 > t2) [t1, t2] = [t2, t1]; ops.push([Math.max(0, t1), Math.min(L, t2), e[4]]);
    }
    ops.sort((x, y) => x[0] - y[0]);
    const P = (t) => [a[0] + dir[0] * t, a[1] + dir[1] * t];
    const wall = (t1, t2, ya, yb, mat = M.wall) => { if (t2 - t1 > 0.01 && yb - ya > 0.01) B.add(mat, seg(P(t1), P(t2), ya, yb, T, -off * 1 * 0 + offN(nrm, dir, off))); };
    let t = 0;
    for (const [t1, t2, type] of ops) {
      wall(t, t1, y0, y0 + H); colliders.push([P(t), P(t1)]);
      const sill = type === 'win' ? 1.0 : 0.02; const head = type === 'win' ? 2.2 : 2.45;
      wall(t1, t2, y0, y0 + sill); wall(t1, t2, y0 + head, y0 + H);
      if (type !== 'door') colliders.push([P(t1), P(t2)]);
      // vidro + caixilhos
      const gl = seg(P(t1), P(t2), y0 + sill, y0 + head, 0.02, offN(nrm, dir, 0.05)); B.add(M.glassClear, gl);
      const nm = Math.max(1, Math.round((t2 - t1) / (type === 'door' ? 1.4 : 1.2)));
      for (let m = 0; m <= nm; m++) { const tt = t1 + ((t2 - t1) * m) / nm; B.add(M.mullion, seg(P(Math.max(t1, tt - 0.025)), P(Math.min(t2, tt + 0.025)), y0 + sill, y0 + head, 0.07, offN(nrm, dir, 0.05))); }
      B.add(M.mullion, seg(P(t1), P(t2), y0 + sill - 0.02, y0 + sill + 0.03, 0.08, offN(nrm, dir, 0.05)));
      B.add(M.mullion, seg(P(t1), P(t2), y0 + head - 0.03, y0 + head, 0.08, offN(nrm, dir, 0.05)));
      // cortina leve recolhida nas laterais
      if (type !== 'win' && t2 - t1 > 1.2) {
        for (const tc of [t1 + 0.05, t2 - 0.45]) B.add(M.curtain, seg(P(tc), P(tc + 0.4), y0 + 0.02, y0 + H - 0.08, 0.015, offN(nrm, dir, -0.1)));
      }
      t = t2;
    }
    wall(t, L, y0, y0 + H); colliders.push([P(t), P(L)]);
  }
}
const offN = (nrm, dir, d) => {
  // seg() desloca ao longo da normal esquerda (-dz, dx) do segmento; convertemos para deslocamento ao longo de nrm
  const left = [-dir[1], dir[0]]; return (left[0] * nrm[0] + left[1] * nrm[1]) * d;
};

function makeFurniture(f, s, H, col, out) {
  const t = f[0]; const m = (v) => v / s; let o = null; let fp = null; // fp = pegada p/ colisão [cx,cz,w,d,rot]
  const place = (obj, cx, cz, facing) => { obj.position.set(m(cx), 0, m(cz)); obj.rotation.y = rotFromFacing(facing); return obj; };
  const rectFace = (x1, y1, x2, y2, side) => { // objeto encostado com frente para `side`
    const cx = (x1 + x2) / 2, cz = (y1 + y2) / 2; const w = m(Math.abs(x2 - x1)), d = m(Math.abs(y2 - y1));
    const facing = typeof side === 'string' ? DIRS[side] ?? 180 : 180;
    const diag = Math.abs(facing % 90) > 1;
    const along = diag ? [Math.hypot(w, d) * 0.9, 0.6] : (facing === 0 || Math.abs(facing) === 180 ? [w, d] : [d, w]);
    return { cx, cz, len: along[0], dep: along[1], facing };
  };
  switch (t) {
    case 'counter': { const side = f[5] === 'top' ? 's' : f[5] === 'right' ? 'w' : 's'; const r = rectFace(f[1], f[2], f[3], f[4], side); o = place(F.counter(r.len, r.dep, true, H), r.cx, r.cz, r.facing); fp = [r.cx, r.cz, r.len, r.dep, r.facing]; break; }
    case 'fridge': { const r = rectFace(f[1], f[2], f[3], f[4], f[5] || 's'); o = place(F.fridge(r.len, r.dep), r.cx, r.cz, r.facing); fp = [r.cx, r.cz, r.len, r.dep, r.facing]; break; }
    case 'tallunit': { const r = rectFace(f[1], f[2], f[3], f[4], 's'); o = place(F.tallUnit(r.len, r.dep), r.cx, r.cz, 180); break; }
    case 'bbq': { const w = m(f[3] - f[1]), d = m(f[4] - f[2]); const facing = w >= d ? 180 : -90; o = place(F.bbq(Math.max(w, d), Math.min(w, d), H), (f[1] + f[3]) / 2, (f[2] + f[4]) / 2, facing); fp = [(f[1] + f[3]) / 2, (f[2] + f[4]) / 2, Math.max(w, d), Math.min(w, d), facing]; break; }
    case 'island': { const w = m(f[3] - f[1]), d = m(f[4] - f[2]); const facing = w >= d ? 180 : 90; o = place(F.island(Math.max(w, d), Math.max(0.6, Math.min(w, d))), (f[1] + f[3]) / 2, (f[2] + f[4]) / 2, facing); fp = [(f[1] + f[3]) / 2, (f[2] + f[4]) / 2, Math.max(w, d), Math.min(w, d), facing]; const pg = new THREE.Group(); for (const q of [-0.3, 0.3]) { const p = F.pendant(0.75, 0.16); const L = Math.max(w, d); w >= d ? p.position.set(q * L, 0, 0) : p.position.set(0, 0, q * L); pg.add(p); } pg.position.set(m((f[1] + f[3]) / 2), 0, m((f[2] + f[4]) / 2)); out._extra = (out._extra || []).concat(pg); o = groupWith(o, pg); break; }
    case 'stools': { const g = new THREE.Group(); const n = f[5]; for (let i = 0; i < n; i++) { const tt = n > 1 ? i / (n - 1) : 0.5; const st = F.stool(); st.position.set(m(f[1] + (f[3] - f[1]) * tt), 0, m(f[2] + (f[4] - f[2]) * tt)); g.add(st); } o = g; break; }
    case 'dining': { o = place(F.diningRound(m(f[3]), f[4]), f[1], f[2], 0); const R = m(f[3]) + 0.2, c = [m(f[1]), m(f[2])]; const pts = []; for (let q = 0; q < 10; q++) { const t = (q / 10) * Math.PI * 2; pts.push([c[0] + Math.cos(t) * R, c[1] + Math.sin(t) * R]); } for (let q = 0; q < 10; q++) col.push([pts[q], pts[(q + 1) % 10]]); (col.polys = col.polys || []).push(pts); break; }
    case 'table': { const w = m(f[3]), d = m(f[4]); const long = Math.max(w, d), short = Math.min(w, d); o = place(F.diningRect(long, short, f[6]), f[1], f[2], d > w ? 90 : 0); fp = [f[1], f[2], long, short + 0.2, d > w ? 90 : 0]; break; }
    case 'rug': case 'rugR': { const r = f[5] || 0; o = place(F.rug(m(f[3]), m(f[4]), M.rug), f[1], f[2], 180 - r); break; }
    case 'sofa': { o = place(F.sofa(m(f[3]), 0.95), f[1], f[2], f[5]); fp = [f[1], f[2], m(f[3]), 0.95, f[5]]; break; }
    case 'sofaL': { const len = m(Math.max(f[3], f[4])); o = place(F.sofaL(Math.max(2.2, Math.min(3.2, len)), 1.65), f[1], f[2], f[5]); fp = [f[1], f[2], Math.min(3.2, len), 0.95, f[5]]; break; }
    case 'armchair': { o = place(F.armchair(), f[1], f[2], f[3]); fp = [f[1], f[2], 0.7, 0.7, f[3]]; break; }
    case 'coffee': { o = place(F.coffee(Math.max(0.35, m(f[3]))), f[1], f[2], 0); break; }
    case 'side': { o = place(F.side(), f[1], f[2], 0); break; }
    case 'media': { o = place(F.media(m(f[3])), f[1], f[2], f[5]); break; }
    case 'tvwall': { o = place(F.tvWall(), f[1], f[2], f[3]); break; }
    case 'fireplace': { o = place(F.fireplace(true), f[1], f[2], f[3]); break; }
    case 'plant': case 'plantPot': { o = place(F.plant(), f[1], f[2], 0); break; }
    case 'bed': { const facing = { n: 180, s: 0, e: -90, w: 90, ne: -135 }[f[5]] ?? 180; const W = 1.6, Lb = 2.05; o = place(F.bed(W, Lb), f[1], f[2], facing); fp = [f[1], f[2], W + 0.1, Lb, facing]; break; }
    case 'night': { o = place(F.night(), f[1], f[2], 180); break; }
    case 'wardrobe': { const side = f[5]; const r = rectFace(f[1], f[2], f[3], f[4], side); o = place(F.wardrobe(r.len, Math.min(0.62, r.dep)), r.cx, r.cz, r.facing); fp = [r.cx, r.cz, r.len, Math.min(0.62, r.dep), r.facing]; break; }
    case 'shower': { const w = m(f[3] - f[1]), d = m(f[4] - f[2]); o = place(F.shower(w, d), (f[1] + f[3]) / 2, (f[2] + f[4]) / 2, 180); break; }
    case 'toilet': { o = place(F.toilet(), f[1], f[2], DIRS[f[3]] ?? 180); break; }
    case 'vanity': { const r = rectFace(f[1], f[2], f[3], f[4], f[5]); o = place(F.vanity(Math.max(0.5, r.len), Math.min(0.5, r.dep)), r.cx, r.cz, r.facing); break; }
    case 'desk': { const w = m(f[3] - f[1]), d = m(f[4] - f[2]); o = place(F.desk(Math.max(w, d), Math.min(0.55, Math.min(w, d))), (f[1] + f[3]) / 2, (f[2] + f[4]) / 2, w >= d ? 180 : 90); break; }
    case 'bench': { const w = m(f[3] - f[1]); o = place(F.bench(w), (f[1] + f[3]) / 2, (f[2] + f[4]) / 2, 180); break; }
    case 'sideboard': { const w = m(f[3] - f[1]), d = m(f[4] - f[2]); o = place(F.sideboard(Math.max(w, d), 0.42), (f[1] + f[3]) / 2, (f[2] + f[4]) / 2, w >= d ? 0 : 90); break; }
    case 'stoneWall': { const a = [m(f[1]), m(f[2])], b = [m(f[3]), m(f[4])]; const L = Math.hypot(b[0] - a[0], b[1] - a[1]); o = F.stoneWall(L, H); o.position.set((a[0] + b[0]) / 2, 0, (a[1] + b[1]) / 2); o.rotation.y = -Math.atan2(b[1] - a[1], b[0] - a[0]); break; }
    case 'pendants': { o = new THREE.Group(); break; }
    case 'planterOut': { const w = m(f[3] - f[1]); o = place(F.planterOut(w, m(f[4] - f[2])), (f[1] + f[3]) / 2, (f[2] + f[4]) / 2, 0); o.position.y = -0.3; break; }
  }
  if (fp) addFootprint(col, fp, s);
  return o;
}
function groupWith(a, b) { const g = new THREE.Group(); g.add(a); g.add(b); return g; }
function addFootprint(col, [cx, cz, w, d, facing], s) {
  const r = (facing * Math.PI) / 180; const fx = Math.sin(r), fz = -Math.cos(r); // frente
  const ax = -fz, az = fx; // eixo longo (perpendicular à frente)
  const c = [cx / s, cz / s]; const hw = w / 2, hd = d / 2;
  const pts = [[-hw, -hd], [hw, -hd], [hw, hd], [-hw, hd]].map(([u, v]) => [c[0] + ax * u + fx * v, c[1] + az * u + fz * v]);
  for (let i = 0; i < 4; i++) col.push([pts[i], pts[(i + 1) % 4]]);
  (col.polys = col.polys || []).push(pts);
}

// encontra posição de câmera livre (sem móveis/paredes) próxima da indicada
function clearCam(cam, roomPts, col, outline) {
  const clr = (x, z) => { for (const p of col.polys || []) if (inside(x, z, p)) return 0; let m = 9; for (const [a, b] of col) m = Math.min(m, distSeg(x, z, a, b)); return m; };
  if (clr(cam[0], cam[1]) >= 0.5) return cam;
  let best = cam, bs = -1e9;
  for (let dx = -2.0; dx <= 2.0; dx += 0.15) for (let dz = -2.0; dz <= 2.0; dz += 0.15) {
    const x = cam[0] + dx, z = cam[1] + dz; if (!inside(x, z, outline)) continue;
    const c = Math.min(0.7, clr(x, z)); const sc = c * 3 - Math.hypot(dx, dz) * 0.5 + (inside(x, z, roomPts) ? 0.3 : 0);
    if (sc > bs) { bs = sc; best = [x, z]; }
  }
  return best;
}
