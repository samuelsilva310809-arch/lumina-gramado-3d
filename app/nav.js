// Navegação a pé dentro dos apartamentos.
// Gera uma grade de pontos caminháveis (dentro da planta, longe de paredes e móveis)
// e encontra caminhos com A*. Usado pelo tour guiado, pela troca de ambientes e pelo diagnóstico.
import { distSeg, inside } from './geom.js';

const CELL = 0.12; // m
export const BODY_R = 0.24; // raio do "corpo" do visitante (m)

export function buildNav(level, extraPolys = []) {
  const pts = level.outline.concat(level.sacada || []);
  let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity;
  for (const [x, z] of pts) { x0 = Math.min(x0, x); z0 = Math.min(z0, z); x1 = Math.max(x1, x); z1 = Math.max(z1, z); }
  x0 -= 0.3; z0 -= 0.3; x1 += 0.3; z1 += 0.3;
  const w = Math.ceil((x1 - x0) / CELL), h = Math.ceil((z1 - z0) / CELL);
  const clear = new Float32Array(w * h).fill(0); const walk = new Uint8Array(w * h);
  const segs = level.colliders; const polys = (level.colliders.polys || []).concat(extraPolys);
  const MAXC = 1.2; const cx = (i) => x0 + (i + 0.5) * CELL, cz = (j) => z0 + (j + 0.5) * CELL;
  // 1) células dentro da planta (e da sacada)
  const inPlan = new Uint8Array(w * h);
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const x = cx(i), z = cz(j); if (inside(x, z, level.outline) || (level.sacada && inside(x, z, level.sacada))) { inPlan[j * w + i] = 1; clear[j * w + i] = MAXC; } }
  // 2) folga: cada segmento só atualiza as células próximas dele
  for (const [a, b] of segs) {
    const i0 = Math.max(0, Math.floor((Math.min(a[0], b[0]) - MAXC - x0) / CELL)), i1 = Math.min(w - 1, Math.ceil((Math.max(a[0], b[0]) + MAXC - x0) / CELL));
    const j0 = Math.max(0, Math.floor((Math.min(a[1], b[1]) - MAXC - z0) / CELL)), j1 = Math.min(h - 1, Math.ceil((Math.max(a[1], b[1]) + MAXC - z0) / CELL));
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const k = j * w + i; if (!inPlan[k]) continue; const d = distSeg(cx(i), cz(j), a, b); if (d < clear[k]) clear[k] = d; }
  }
  // 3) móveis e escada bloqueiam
  for (const p of polys) {
    let px0 = Infinity, pz0 = Infinity, px1 = -Infinity, pz1 = -Infinity; for (const [x, z] of p) { px0 = Math.min(px0, x); pz0 = Math.min(pz0, z); px1 = Math.max(px1, x); pz1 = Math.max(pz1, z); }
    for (let j = Math.max(0, Math.floor((pz0 - z0) / CELL)); j <= Math.min(h - 1, Math.ceil((pz1 - z0) / CELL)); j++) for (let i = Math.max(0, Math.floor((px0 - x0) / CELL)); i <= Math.min(w - 1, Math.ceil((px1 - x0) / CELL)); i++) { if (inside(cx(i), cz(j), p)) { inPlan[j * w + i] = 0; clear[j * w + i] = 0; } }
  }
  for (let k = 0; k < w * h; k++) walk[k] = inPlan[k] && clear[k] >= BODY_R ? 1 : 0;
  return { x0, z0, w, h, cell: CELL, clear, walk };
}

const idx = (N, x, z) => { const i = Math.floor((x - N.x0) / N.cell), j = Math.floor((z - N.z0) / N.cell); return i < 0 || j < 0 || i >= N.w || j >= N.h ? -1 : j * N.w + i; };
const center = (N, k) => [N.x0 + ((k % N.w) + 0.5) * N.cell, N.z0 + (Math.floor(k / N.w) + 0.5) * N.cell];
export const isWalkable = (N, x, z) => { const k = idx(N, x, z); return k >= 0 && N.walk[k] === 1; };
export const clearanceAt = (N, x, z) => { const k = idx(N, x, z); return k >= 0 ? N.clear[k] : 0; };

// ponto caminhável mais próximo (busca em anel)
export function nearestWalkable(N, x, z) {
  const k0 = idx(N, x, z); if (k0 >= 0 && N.walk[k0]) return [x, z];
  const i0 = Math.floor((x - N.x0) / N.cell), j0 = Math.floor((z - N.z0) / N.cell);
  for (let r = 1; r < 40; r++) {
    let best = null, bd = 1e9;
    for (let dj = -r; dj <= r; dj++) for (let di = -r; di <= r; di++) {
      if (Math.max(Math.abs(di), Math.abs(dj)) !== r) continue;
      const i = i0 + di, j = j0 + dj; if (i < 0 || j < 0 || i >= N.w || j >= N.h) continue;
      const k = j * N.w + i; if (!N.walk[k]) continue; const d = di * di + dj * dj; if (d < bd) { bd = d; best = k; }
    }
    if (best != null) return center(N, best);
  }
  return null;
}

// linha de visão livre entre dois pontos (amostrada na grade)
function lineFree(N, a, b) {
  const L = Math.hypot(b[0] - a[0], b[1] - a[1]); const n = Math.ceil(L / (N.cell * 0.5));
  for (let s = 0; s <= n; s++) { const t = s / Math.max(1, n); if (!isWalkable(N, a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t)) return false; }
  return true;
}

// A* com preferência por passar no meio dos vãos (custo extra perto de paredes/móveis)
export function findPath(N, from, to) {
  const a = nearestWalkable(N, ...from), b = nearestWalkable(N, ...to); if (!a || !b) return null;
  const s = idx(N, ...a), g = idx(N, ...b); if (s === g) return [a, b];
  const W = N.w, n = W * N.h; const gs = new Float32Array(n).fill(Infinity); const came = new Int32Array(n).fill(-1); const closed = new Uint8Array(n);
  const heap = []; const push = (k) => { heap.push(k); let c = heap.length - 1; while (c > 0) { const p = (c - 1) >> 1; if (fsc[heap[p]] <= fsc[heap[c]]) break; [heap[p], heap[c]] = [heap[c], heap[p]]; c = p; } };
  const pop = () => { const top = heap[0]; const last = heap.pop(); if (heap.length) { heap[0] = last; let c = 0; for (;;) { const l = 2 * c + 1, r = l + 1; let m = c; if (l < heap.length && fsc[heap[l]] < fsc[heap[m]]) m = l; if (r < heap.length && fsc[heap[r]] < fsc[heap[m]]) m = r; if (m === c) break; [heap[m], heap[c]] = [heap[c], heap[m]]; c = m; } } return top; };
  const fsc = new Float32Array(n).fill(Infinity); gs[s] = 0; const [gx, gz] = [g % W, Math.floor(g / W)];
  const hcost = (k) => Math.hypot((k % W) - gx, Math.floor(k / W) - gz);
  fsc[s] = hcost(s); push(s);
  const nb = [[1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1], [1, 1, 1.414], [1, -1, 1.414], [-1, 1, 1.414], [-1, -1, 1.414]];
  let found = false;
  while (heap.length) {
    const k = pop();
    if (k === g) { found = true; break; }
    if (closed[k]) continue; closed[k] = 1;
    const ki = k % W, kj = Math.floor(k / W);
    for (const [di, dj, c] of nb) {
      const i = ki + di, j = kj + dj; if (i < 0 || j < 0 || i >= W || j >= N.h) continue;
      const m = j * W + i; if (!N.walk[m] || closed[m]) continue;
      if (di && dj && (!N.walk[kj * W + i] || !N.walk[j * W + ki])) continue; // não corta quinas
      const pen = 1 + Math.max(0, 0.7 - N.clear[m]) * 4;
      const t = gs[k] + c * pen; if (t < gs[m]) { gs[m] = t; came[m] = k; fsc[m] = t + hcost(m); push(m); }
    }
  }
  if (!found) return null;
  const raw = []; for (let k = g; k !== -1; k = came[k]) raw.push(center(N, k)); raw.reverse(); raw[0] = a; raw[raw.length - 1] = b;
  // suaviza: remove pontos intermediários com linha de visão livre
  const out = [raw[0]]; let i = 0;
  while (i < raw.length - 1) { let j = raw.length - 1; while (j > i + 1 && !lineFree(N, raw[i], raw[j])) j--; out.push(raw[j]); i = j; }
  return out;
}
export function pathLength(p) { let L = 0; for (let i = 1; i < p.length; i++) L += Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]); return L; }
