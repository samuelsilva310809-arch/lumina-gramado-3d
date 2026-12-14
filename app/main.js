import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { Sky } from 'three/examples/jsm/objects/Sky.js';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { GTAOPass } from 'three/examples/jsm/postprocessing/GTAOPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { CSS2DRenderer, CSS2DObject } from 'three/examples/jsm/renderers/CSS2DRenderer.js';
import { initMaterials, M } from './materials.js';
import { slab, distSeg, centroid, inside } from './geom.js';
import { buildBuilding, buildContext, unitCells, floorY, placeInterior, SITE_ROT, NORTH, BODY } from './building.js';
import { buildInterior, LEVEL_H } from './interior.js';
import { PLANS } from './plans.js';
import { createLighting, TIMES } from './lighting.js';
import { createAnimator, walkAlong, showcase, ease, unwrap } from './camanim.js';
import { buildNav, findPath, pathLength, nearestWalkable, isWalkable } from './nav.js';
import { createTour } from './tour.js';
import { BUILDING, TYPES, UNITS, MODELED, MISSING, NOTES, PLAN_NOTE, VAGA_EXTRA } from './data.js';

const $ = (s) => document.querySelector(s); const $$ = (s) => [...document.querySelectorAll(s)];
const isTouch = matchMedia('(pointer: coarse)').matches; if (isTouch) document.body.classList.add('touch');
const isMobile = Math.min(innerWidth, innerHeight) < 600;

// ---------- renderer ----------
const canvas = $('#c');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.outputColorSpace = THREE.SRGBColorSpace;
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(42, 1, 0.08, 3000);
const controls = new OrbitControls(camera, canvas); controls.enableDamping = true; controls.dampingFactor = 0.08; controls.maxPolarAngle = Math.PI * 0.495; controls.minDistance = 6; controls.maxDistance = 260;
const labels = new CSS2DRenderer(); labels.domElement.className = 'labels'; $('#stage').appendChild(labels.domElement);
const loadMgr = new THREE.LoadingManager(); const texLoader = new THREE.TextureLoader(loadMgr);
initMaterials(texLoader);
let progress = 0; const setLoad = (p) => { progress = Math.max(progress, p); $('#load .bar i').style.width = (progress * 100).toFixed(0) + '%'; };
loadMgr.onProgress = (_, a, b) => setLoad(0.2 + 0.6 * (a / b));

// ---------- qualidade ----------
const Q = { alta: { pr: Math.min(devicePixelRatio, 2), sh: 4096, ao: true }, media: { pr: Math.min(devicePixelRatio, 1.4), sh: 2048, ao: false }, leve: { pr: 1, sh: 1024, ao: false } };
let quality = isMobile ? 'media' : 'alta';
const composer = new EffectComposer(renderer, new THREE.WebGLRenderTarget(1, 1, { samples: 4, type: THREE.HalfFloatType }));
const renderPass = new RenderPass(scene, camera); composer.addPass(renderPass);
const gtao = new GTAOPass(scene, camera, 1, 1); gtao.updateGtaoMaterial({ radius: 0.6, distanceExponent: 1.4, thickness: 1.2, scale: 1.1 }); gtao.blendIntensity = 0.85; composer.addPass(gtao);
composer.addPass(new OutputPass());

// ---------- céu, sol e ambiente ----------
const sky = new Sky(); sky.scale.setScalar(4500); scene.add(sky);
const sun = new THREE.DirectionalLight(0xffffff, 3); sun.castShadow = true; sun.shadow.bias = -0.0002; sun.shadow.normalBias = 0.03; scene.add(sun); scene.add(sun.target);
const hemi = new THREE.HemisphereLight(0xdfe8f2, 0x6b5f50, 0.35); scene.add(hemi);
const stars = (() => { const g = new THREE.BufferGeometry(); const p = []; for (let i = 0; i < 1500; i++) { const a = Math.random() * Math.PI * 2, e = Math.random() * 1.3 + 0.1; p.push(Math.cos(a) * Math.cos(e) * 2000, Math.sin(e) * 2000, Math.sin(a) * Math.cos(e) * 2000); } g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); const s = new THREE.Points(g, new THREE.PointsMaterial({ color: 0xffffff, size: 2, sizeAttenuation: false, transparent: true, opacity: 0.8 })); s.visible = false; return s; })();
scene.add(stars);
let nightK = 0;
const lighting = createLighting({
  renderer, scene, sky, sun, hemi, stars, north: NORTH,
  onNight: (n) => { nightK = n; applyNight(); },
  onError: () => toast('Um mapa de iluminação não carregou; usando iluminação ambiente neutra.'),
  onChange: (k) => $$('#timeSeg button,#aptTime button').forEach((b) => b.classList.toggle('on', b.dataset.t === k)),
});
const setTime = (k, opts) => { requestShadow(); return lighting.setTime(k, opts); };
function applyNight() {
  const n = nightK;
  M.roomsBack.emissiveIntensity = 0.04 + n * 1.6; M.roomsBack.color.setScalar(0.45 - n * 0.3);
  M.shopInterior.emissiveIntensity = 0.2 + n * 0.75;
  M.ledStrip.color.setScalar(0.35 + n * 0.75).multiply(new THREE.Color(1, 0.88, 0.69));
  M.lampGlass.emissiveIntensity = n * 2.2; M.lampShade.emissiveIntensity = n * 1.4;
  for (const l of streetLights) l.intensity = n * 18;
  for (const l of upLights) l.intensity = n * 160;
  if (signMat) signMat.emissiveIntensity = 0.4 + n * 1.6;
  if (cur) { for (const l of cur.lights) l.intensity = l.userData.base * (0.15 + n * 0.85) * 3.0; for (const f of cur.fireLights || []) f.intensity = cur.fireOn ? 3 + n * 4 : 0; }
}

// ---------- mundo ----------
const world = new THREE.Group(); scene.add(world);
const site = new THREE.Group(); site.rotation.y = SITE_ROT; world.add(site);
const { floors } = (() => { const b = buildBuilding(); b.floors.forEach((f) => site.add(f.group)); return b; })();
const ctx = buildContext(); site.add(ctx.group);
const streetLights = []; ctx.lamps.forEach((p) => p.traverse((o) => { if (o.isPointLight) streetLights.push(o); }));
// iluminação arquitetônica noturna: fachos quentes de baixo para cima nas fachadas principais
const upLights = [];
for (const [u, v, tu, tv] of [[10, -1.6, 10, 0], [20, -1.6, 20, 0], [30, -1.6, 30, 0], [8.5, 9.5, 9.6, 8.4], [15.5, 16.5, 16.6, 15.4], [4.2, 1.4, 5.2, 2.6]]) {
  const l = new THREE.SpotLight(0xffc98f, 0, 26, 0.42, 0.85, 1.6); l.position.set(u, 0.3, v); l.target.position.set(tu, 14, tv); site.add(l, l.target); upLights.push(l);
}
let signMat = null; floors[0].group.traverse((o) => { if (o.userData.sign) signMat = o.material; });
// centraliza
const center = new THREE.Vector3(18, 0, 9).applyAxisAngle(new THREE.Vector3(0, 1, 0), SITE_ROT); world.position.set(-center.x, 0, -center.z);
const siteToWorld = (u, y, v) => new THREE.Vector3(u, y, v).applyAxisAngle(new THREE.Vector3(0, 1, 0), SITE_ROT).add(world.position);
setLoad(0.2);

// ---------- células das unidades ----------
const cellMat = new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false, colorWrite: false });
const cellsGroup = new THREE.Group(); site.add(cellsGroup);
const unitById = new Map(); const cellMeshes = [];
const TYPE_COL = { t01: 0xc9a56b, t02: 0x9fb59a, t03: 0x8fa9c4, t07: 0xc9b9a0, t08: 0xb8a6c6, t09: 0xd6b0a0, t501: 0xd6b0a0, t401: 0xb98d4e, t403: 0xb98d4e, t404: 0xb98d4e };
for (const u of UNITS) {
  unitById.set(u.id, u); u.cells = [];
  for (const c of unitCells(u)) {
    const y = floorY(c.floor);
    const geo = slab(c.poly, y + 0.06, y + 2.85);
    const m = new THREE.Mesh(geo, cellMat); m.userData.unit = u.id; m.userData.floor = c.floor; m.renderOrder = 5;
    const plate = new THREE.Mesh(slab(c.poly, y + 0.05, y + 0.12), new THREE.MeshStandardMaterial({ color: TYPE_COL[u.type] || 0xcccccc, roughness: 0.7, transparent: true, opacity: 0.92 }));
    plate.visible = false; plate.userData.plate = true; plate.userData.unit = u.id;
    const edges = new THREE.LineSegments(new THREE.EdgesGeometry(geo, 30), M.highlightEdge); edges.visible = false;
    const grp = new THREE.Group(); grp.add(m, plate, edges); grp.userData = { floor: c.floor }; cellsGroup.add(grp);
    const ct = centroid(c.poly); const tagDiv = document.createElement('div'); tagDiv.className = 'uTag'; tagDiv.textContent = u.id; const tag = new CSS2DObject(tagDiv); tag.position.set(ct[0], y + 3.4, ct[1]); tag.visible = false; grp.add(tag);
    const nd = document.createElement('div'); nd.className = 'fTag'; nd.textContent = u.id; nd.style.pointerEvents = 'auto'; nd.onclick = () => selectUnit(u.id); const ntag = new CSS2DObject(nd); ntag.position.set(ct[0], y + 0.6, ct[1]); ntag.visible = false; ntag.userData.plateTag = true; grp.add(ntag);
    u.cells.push({ grp, mesh: m, plate, edges, tag, ntag, floor: c.floor, poly: c.poly });
    cellMeshes.push(m);
  }
}
// rótulos de pavimento (modo explodido)
const floorTags = floors.map((f) => { const d = document.createElement('div'); d.className = 'fTag'; d.textContent = f.label; d.onclick = () => soloFloor(f.n); const o = new CSS2DObject(d); o.position.set(-3, f.base + 1.4, 30); o.visible = false; site.add(o); return o; });

// ---------- estado ----------
const state = { tab: 'building', sel: null, explode: 0, cut: false, solo: null, inside: false, view: 'walk', level: 0, rotate: false, auto: false };
let cur = null; // interior atual
const interiors = {};

// ---------- câmera animada ----------
// Uma única animação ativa por vez; iniciar outra cancela a anterior (a promessa dela resolve false).
const anim = createAnimator();
function flyTo(pos, target, dur = 1.6) {
  const p0 = camera.position.clone(), t0 = controls.target.clone(), p1 = new THREE.Vector3(...pos), t1 = new THREE.Vector3(...target);
  return anim.start('orbit', dur, (t) => { const e = ease(t); camera.position.lerpVectors(p0, p1, e); controls.target.lerpVectors(t0, t1, e); });
}
function flyFP(pos, yaw, pitch, dur = 1.4) {
  const p0 = camera.position.clone(), y0 = fp.yaw, y1 = unwrap(y0, yaw), pi0 = fp.pitch;
  return anim.start('fp', dur, (t) => { const e = ease(t); camera.position.lerpVectors(p0, pos, e); fp.yaw = y0 + (y1 - y0) * e; fp.pitch = pi0 + (pitch - pi0) * e; applyFP(); });
}
// giro lento em torno do alvo (cenas e apresentação automática)
function drift(dur = 5, ang = 0.22) {
  const t0 = controls.target.clone(), off = camera.position.clone().sub(t0);
  return anim.start('drift', dur, (t) => { const a = ang * (t - 0.5) * 2 * 0.5; camera.position.copy(t0).add(off.clone().applyAxisAngle(new THREE.Vector3(0, 1, 0), ang * t)); });
}
let navGen = 0; // muda a cada navegação iniciada pelo usuário; sequências antigas param ao perceber
const HOME = () => { const c = siteToWorld(17, 8, 8); const k = camera.aspect < 0.8 ? 1.75 : camera.aspect < 1.2 ? 1.3 : 1; return { pos: [c.x + 6 * k, 9 + 6 * k, c.z + 58 * k], target: [c.x, 9.5, c.z] }; };
function goHome(d = 1.8) { const h = HOME(); return flyTo(h.pos, h.target, d); }

// ---------- visibilidade ----------
function applyVisibility() {
  const ex = state.explode;
  floors.forEach((f, i) => {
    const off = ex * i * 3.2; f.group.position.y = off;
    const show = state.solo == null || f.n === state.solo || (state.solo != null && f.n < state.solo && false);
    f.group.visible = !state.inside ? (state.solo == null ? true : f.n <= state.solo) : (!hiddenFloors.has(f.n) || f.n === hiddenBase);
    f.group.children.forEach((c) => { if (c.name !== 'slab') c.visible = !(state.inside && f.n === hiddenBase); });
    if (state.solo != null && f.n < state.solo) f.group.visible = true;
    f.group.traverse((o) => { if (o.isMesh && o.material !== M.slate && o.material !== M.frame && o.material !== M.soffit && o.material !== M.pavers) { if (o.material === M.facadeGlass || o.material === M.shopGlass || o.material === M.roomsBack || o.material === M.shopInterior || o.material === M.mullion || o.material === M.slats || o.material === M.railGlass || o.material === M.planter || o.material === M.frameLight || o.material === M.leaf || o.material === M.ledStrip || o.material === M.ceiling || o.material === M.floorWood || o.material === M.woodDark) o.visible = !state.cut || f.n === 0; } });
    floorTags[i].visible = (ex > 0 || state.cut) && !state.inside; floorTags[i].position.y = f.base + off + 1.5;
  });
  // células: placas coloridas em corte/isolar
  for (const u of UNITS) for (const c of u.cells) {
    const fl = floors.find((f) => f.n === c.floor); c.grp.position.y = ex * (c.floor) * 3.2;
    const vis = !state.inside && (state.solo == null || c.floor === state.solo);
    c.grp.visible = vis; c.plate.visible = vis && (state.cut || state.solo != null);
    c.ntag.visible = vis && (state.cut || state.solo != null) && !c.grp.userData.upperHide;
    const on = state.sel === u.id; c.edges.visible = vis && on; c.tag.visible = vis && on && c === u.cells[0];
    c.mesh.material = on ? M.highlight : cellMat;
  }
  $('#tExplode').classList.toggle('on', ex > 0); $('#tCut').classList.toggle('on', state.cut); $('#tSolo').classList.toggle('on', state.solo != null);
  requestShadow();
}
const hiddenFloors = new Set(); let hiddenBase = -1;

// ---------- seleção ----------
function selectUnit(id, opts = {}) {
  const u = unitById.get(id); if (!u) return;
  state.sel = id; applyVisibility(); showCard(u); renderSide();
  if (opts.fly !== false) {
    const c = u.cells[0]; const ct = centroid(c.poly); const y = floorY(c.floor) + 1.5 + state.explode * c.floor * 3.2;
    const w = siteToWorld(ct[0], y, ct[1]);
    // posiciona a câmera pelo lado de fora da fachada mais próxima
    const out = facadeNormal(ct); let p = null;
    // procura um ponto de vista desobstruído (árvores e vizinhos) variando distância e ângulo
    outer: for (const d of [26, 21, 16, 12]) for (const ang of [0.25, -0.25, 0.6, -0.6, 0]) {
      const c = Math.cos(ang), s = Math.sin(ang); const ox = out[0] * c - out[1] * s, oz = out[0] * s + out[1] * c;
      const cand = siteToWorld(ct[0] + ox * d, y + 2 + d * 0.2, ct[1] + oz * d); const dir = w.clone().sub(cand); const L = dir.length();
      ray.set(cand, dir.normalize()); ray.far = L - 2; const hit = ray.intersectObject(ctx.group, true)[0]; ray.far = Infinity;
      if (!hit) { p = cand; break outer; }
    }
    if (!p) p = siteToWorld(ct[0] + out[0] * 8, y + 4, ct[1] + out[1] * 8);
    flyTo([p.x, p.y, p.z], [w.x, w.y, w.z], opts.dur || 1.6);
  }
  setHash('apto-' + id);
}
function facadeNormal(ct) {
  // escolhe a fachada mais próxima do centróide
  let best = null, bd = 1e9; const n = BODY.length;
  for (let i = 0; i < n; i++) { const a = BODY[i], b = BODY[(i + 1) % n]; const d = distSeg(ct[0], ct[1], a, b); if (d < bd) { bd = d; const L = Math.hypot(b[0] - a[0], b[1] - a[1]); best = [(b[1] - a[1]) / L, -(b[0] - a[0]) / L]; } }
  // garante que aponta para fora (área do BODY é positiva?)
  const s = Math.sign(areaOf(BODY)); return [best[0] * s, best[1] * s];
}
function areaOf(p) { let a = 0; for (let i = 0; i < p.length; i++) { const j = (i + 1) % p.length; a += p[i][0] * p[j][1] - p[j][0] * p[i][1]; } return a / 2; }
function deselect() { state.sel = null; $('#card').classList.remove('show'); applyVisibility(); renderSide(); history.replaceState(null, '', location.pathname); }

const fmt = (n) => n.toFixed(2).replace('.', ',');
function modeledFor(u) {
  const ids = Object.keys(MODELED);
  const same = ids.find((k) => unitById.get(k).type === u.type); if (same) return same;
  if (u.duplex) return '403';
  const s = TYPES[u.type].suites; return ids.find((k) => !unitById.get(k).duplex && TYPES[unitById.get(k).type].suites === s) || '103';
}
function unitTitle(u) { return `Apartamento ${u.id}`; }
function showCard(u) {
  const T = TYPES[u.type]; const modeled = MODELED[u.id];
  const sameType = UNITS.filter((x) => x.type === u.type).map((x) => x.id).join(', ');
  $('#card').innerHTML = `
  <div class="cardHead"><div><p class="kick">${u.floor}º pavimento${u.duplex ? ' · duplex' : ''}</p><h2>${u.id}</h2></div><button class="iconBtn" id="cardClose" title="Fechar">×</button></div>
  <p style="margin:6px 0 0;font-weight:500">${T.label}</p><p class="muted" style="margin:2px 0 0">${u.orient}</p>
  <div class="facts"><div><small>Área privativa</small><b>${fmt(u.area)} m²</b></div><div><small>Box padrão</small><b>${fmt(u.box)} m²</b></div><div><small>Área privativa total</small><b>${fmt(u.area + u.box)} m²</b></div><div><small>Suítes</small><b>${T.suites}</b></div><div><small>Vagas de garagem</small><b>${T.vagas}</b></div><div><small>Unidade</small><b>${u.duplex ? 'Duplex' : 'Pavimento único'}</b></div></div>
  <p class="muted" style="margin:0 0 8px">${VAGA_EXTRA}</p>
  <div class="src"><span class="of">Áreas, vagas e itens: site oficial</span><span>Posição no edifício: aproximada</span>${modeled ? '<span>Mobiliário: ilustrativo</span>' : ''}</div>
  <ul class="list">${T.items.map((i) => `<li>${i}</li>`).join('')}</ul>
  ${T.plan ? `<button class="planThumb" id="cardPlan" title="Ampliar planta"><img src="${T.plan}" alt="Planta oficial ${T.label}"></button><p class="muted" style="margin:0">Planta humanizada oficial · Irmãos Kunst</p>` : `<div class="note">${PLAN_NOTE[u.type] || 'Planta não publicada.'}</div>`}
  ${T.plan && PLAN_NOTE[u.type] && !['103', '403', '109'].includes(u.id) ? `<div class="note">${PLAN_NOTE[u.type]}</div>` : ''}
  ${MISSING[u.id] ? `<div class="note">${MISSING[u.id]}</div>` : ''}
  <div class="actions">
    ${modeled ? `<button class="btn gold wide" id="enterBtn"><svg class="i" viewBox="0 0 24 24"><path d="M4 20V9l8-5 8 5v11h-6v-6h-4v6z"/></svg>Entrar no apartamento</button><button class="btn line wide" id="viewOutBtn">Ver a vista da sacada</button>` : `<div class="note">Interior 3D disponível nesta demonstração para as unidades 101, 103, 109 e a cobertura 403.</div><button class="btn line wide" id="goModeled">Ver unidade com interior 3D: ${modeledFor(u)} (${TYPES[unitById.get(modeledFor(u)).type].label})</button>`}
    <button class="btn line wide" id="cmpThis">Comparar com outra unidade</button>
  </div>
  <p class="muted" style="margin-top:10px">Mesma tipologia: ${sameType}</p>`;
  $('#card').classList.add('show');
  $('#cardClose').onclick = deselect;
  if ($('#cardPlan')) $('#cardPlan').onclick = () => openPlan(u);
  if ($('#enterBtn')) $('#enterBtn').onclick = () => enterUnit(u.id);
  if ($('#viewOutBtn')) $('#viewOutBtn').onclick = () => enterUnit(u.id, { view: true });
  if ($('#goModeled')) $('#goModeled').onclick = () => selectUnit(modeledFor(u));
  $('#cmpThis').onclick = () => openCompare(u.id);
}

// ---------- painel lateral ----------
const TABS = { building: 'Edifício', units: 'Unidades', common: 'Áreas comuns', scenes: 'Cenas', info: 'Informações' };
let unitFilter = 'all';
function renderSide() {
  const b = $('#sideBody'); $('#sideTitle').textContent = TABS[state.tab];
  $$('#tabs button').forEach((x) => x.classList.toggle('on', x.dataset.tab === state.tab));
  if (state.tab === 'building') {
    b.innerHTML = `<button class="row ${state.solo == null ? 'on' : ''}" data-floor=""><span><b>Edifício completo</b><br><small>Vista geral</small></span></button>` +
      [...floors].reverse().map((f) => { const us = UNITS.filter((u) => u.floor === f.n || (u.duplex && u.floor + 1 === f.n)); return `<button class="row ${state.solo === f.n ? 'on' : ''}" data-floor="${f.n}"><span><b>${f.label}</b><br><small>${f.n === 0 ? 'Mix de lojas · hall de entrada' : us.length + ' unidade(s)'}</small></span><span class="tag">${f.short}</span></button>`; }).join('') +
      `<p class="sec">Ferramentas</p><p class="muted" style="margin:0 4px">Use <b>Explodir</b> para separar os pavimentos, <b>Corte</b> para ver a distribuição das unidades e <b>Isolar</b> para focar um pavimento. Clique em uma unidade para ver a ficha.</p>
      <div class="note" style="margin-top:12px">Volumetria e posição das unidades no pavimento são aproximadas: a planta do pavimento-tipo não foi publicada.</div>`;
  } else if (state.tab === 'units') {
    const f = unitFilter; const list = UNITS.filter((u) => f === 'all' || (f === 'modeled' ? MODELED[u.id] : f === 'cob' ? u.duplex : TYPES[u.type].suites === +f));
    b.innerHTML = `<div class="chips">${[['all', 'Todas'], ['modeled', 'Com interior 3D'], ['1', '1 suíte'], ['2', '2 suítes'], ['3', '3 suítes'], ['cob', 'Coberturas']].map(([k, l]) => `<button data-f="${k}" class="${f === k ? 'on' : ''}">${l}</button>`).join('')}</div>` +
      list.map((u) => `<button class="row ${state.sel === u.id ? 'on' : ''}" data-unit="${u.id}"><span><b>${u.id}</b> <small>· ${u.floor}º pav.</small><br><small>${TYPES[u.type].label} · ${fmt(u.area)} m² · ${TYPES[u.type].vagas} vaga${TYPES[u.type].vagas > 1 ? 's' : ''}</small></span>${MODELED[u.id] ? '<span class="tag g">Interior 3D</span>' : ''}</button>`).join('');
  } else if (state.tab === 'common') {
    b.innerHTML = COMMON.map((c, i) => `<button class="row" data-common="${i}"><span><b>${c.name}</b><br><small>${c.sub}</small></span>${c.cam ? '<span class="tag">ver</span>' : '<span class="tag">pendente</span>'}</button>`).join('') +
      `<div class="note" style="margin-top:12px">Jardim de inverno, pomar, horta de chás e bike sharing constam no memorial, mas sua localização e projeto não foram publicados. Não foram modelados para não inventar.</div>
      <p class="sec">Imagem oficial do hall</p><div class="gal"><button data-photo="img/hall.webp"><img src="img/hall.webp" alt="Hall decorado"></button><button data-photo="img/lojas.webp"><img src="img/lojas.webp" alt="Lojas"></button></div>`;
  } else if (state.tab === 'scenes') {
    b.innerHTML = SCENES.map((s, i) => `<button class="row" data-scene="${i}"><span><b>${s.name}</b><br><small>${s.sub}</small></span><span class="tag">${i + 1}</span></button>`).join('') + `<p class="sec">Apresentação</p><button class="btn dark wide" id="autoSide"><svg class="i" viewBox="0 0 24 24"><path d="M7 5l12 7-12 7z"/></svg>Apresentação automática</button>`;
  } else if (state.tab === 'info') {
    const types = Object.entries(TYPES).map(([k, t]) => { const us = UNITS.filter((u) => u.type === k); if (!us.length) return ''; const ar = us.map((u) => u.area); return `<div><dt>${t.label}<br><small class="muted">${us.map((u) => u.id).join(', ')}</small></dt><dd>${fmt(Math.min(...ar))}${Math.min(...ar) !== Math.max(...ar) ? '–' + fmt(Math.max(...ar)) : ''} m²</dd></div>`; }).join('');
    b.innerHTML = `<dl class="spec"><div><dt>Incorporadora</dt><dd>${BUILDING.developer}</dd></div><div><dt>Endereço</dt><dd>${BUILDING.address}</dd></div><div><dt>Localização</dt><dd>${BUILDING.corner}</dd></div><div><dt>Entrega</dt><dd>${BUILDING.delivery}</dd></div><div><dt>Unidades</dt><dd>38 publicadas no site</dd></div></dl>
    <p class="sec">Tipologias · área privativa sem box</p><dl class="spec">${types}</dl>
    <p class="sec">Diferenciais (memorial)</p><ul class="list">${BUILDING.features.map((x) => `<li>${x}</li>`).join('')}</ul>
    <p class="sec">Áreas comuns</p><ul class="list">${BUILDING.common.map((x) => `<li>${x}</li>`).join('')}</ul>
    <p class="sec">Galeria oficial</p><div class="gal">${[['fachada', 'Fachada'], ['living', 'Living'], ['hall', 'Hall'], ['lojas', 'Lojas']].map(([f, n]) => `<button data-photo="img/${f}.webp" data-cap="${n} · imagem oficial Irmãos Kunst"><img src="img/${f}.webp" alt="${n}"></button>`).join('')}</div>
    <p class="sec">Fidelidade e aproximações</p><ul class="list muted">${NOTES.map((n) => `<li>${n}</li>`).join('')}</ul>
    <p class="muted" style="margin:12px 4px">Fonte: <a href="${BUILDING.site}" target="_blank" rel="noopener">site oficial do empreendimento</a></p>`;
  }
  b.querySelectorAll('[data-floor]').forEach((x) => x.onclick = () => (x.dataset.floor === '' ? (state.solo = null, state.cut = false, applyVisibility(), goHome(), renderSide()) : soloFloor(+x.dataset.floor)));
  b.querySelectorAll('[data-unit]').forEach((x) => x.onclick = () => { selectUnit(x.dataset.unit); if (isMobile) sideOpen(false); });
  b.querySelectorAll('[data-f]').forEach((x) => x.onclick = () => { unitFilter = x.dataset.f; renderSide(); });
  b.querySelectorAll('[data-common]').forEach((x) => x.onclick = () => goCommon(+x.dataset.common));
  b.querySelectorAll('[data-scene]').forEach((x) => x.onclick = () => { goScene(+x.dataset.scene); if (isMobile) sideOpen(false); });
  b.querySelectorAll('[data-photo]').forEach((x) => x.onclick = () => photo(x.dataset.photo, x.dataset.cap || 'Imagem oficial · Irmãos Kunst'));
  if ($('#autoSide')) $('#autoSide').onclick = startAuto;
}
function sideOpen(v) { document.body.classList.toggle('sideHidden', !v); }
function soloFloor(n) {
  state.solo = n; state.cut = true; state.explode = 0; deselectSoft(); applyVisibility(); renderSide();
  const c = siteToWorld(20, floorY(n), 10); flyTo([c.x + 30, c.y + 42, c.z + 34], [c.x, c.y, c.z], 1.4);
}
function deselectSoft() { state.sel = null; $('#card').classList.remove('show'); }

// ---------- áreas comuns e cenas ----------
const COMMON = [
  { name: 'Hall de entrada', sub: 'Acesso pela Rua São Pedro · fachada', cam: { u: 17.3, v: -9, y: 2.2, tu: 17.3, tv: 0, ty: 2.6 }, time: 'tarde' },
  { name: 'Mix de lojas', sub: 'Térreo com marquise em madeira', cam: { u: 30, v: -11, y: 2.4, tu: 24, tv: 0, ty: 2.8 }, time: 'por' },
  { name: 'Esquina e rótula', sub: 'Aproximação pela rótula', cam: { u: -20, v: -14, y: 4, tu: 6, tv: 4, ty: 9 }, time: 'tarde' },
  { name: 'Jardim de inverno', sub: 'Confirmado no memorial · sem projeto publicado' },
  { name: 'Pomar e horta de chás', sub: 'Confirmados no memorial · sem projeto publicado' },
  { name: 'Bike sharing', sub: 'Confirmado no memorial · sem projeto publicado' },
];
function goCommon(i) {
  const c = COMMON[i]; if (!c.cam) { toast('Área confirmada no memorial, mas sem projeto publicado: não modelada para não inventar.'); return; }
  if (state.inside) exitUnit(true);
  state.solo = null; state.cut = false; state.explode = 0; applyVisibility();
  if (c.time) setTime(c.time);
  const p = siteToWorld(c.cam.u, c.cam.y, c.cam.v), t = siteToWorld(c.cam.tu, c.cam.ty, c.cam.tv); flyTo(p.toArray(), t.toArray(), 2);
}
const SCENES = [
  { name: 'Fachada diurna', sub: 'Vista geral à tarde', time: 'tarde', cam: { u: -30, v: -40, y: 22, tu: 20, tv: 8, ty: 10 } },
  { name: 'Fachada noturna', sub: 'Edifício iluminado e habitado', time: 'noite', cam: { u: -26, v: -30, y: 14, tu: 18, tv: 8, ty: 11 } },
  { name: 'Vista da esquina', sub: 'Chegada pela rótula', time: 'por', cam: { u: -14, v: -7, y: 1.7, tu: 8, tv: 4, ty: 9 } },
  { name: 'Marquise e lojas', sub: 'Térreo comercial', time: 'noite', cam: { u: 28, v: -9, y: 1.8, tu: 18, tv: 0, ty: 3 } },
  { name: 'Torre da cobertura', sub: 'Coroamento envidraçado', time: 'por', cam: { u: -6, v: -14, y: 26, tu: 7, tv: 4, ty: 17 } },
  { name: 'Living da cobertura 403', sub: 'Interior · entardecer', unit: '403', room: 'estar', time: 'por' },
  { name: 'Cozinha da 101', sub: 'Interior · dia', unit: '101', room: 'cozinha', time: 'tarde' },
  { name: 'Suíte master 403', sub: 'Pavimento superior', unit: '403', room: 'master', time: 'tarde' },
  { name: 'Living da 109', sub: 'Interior · noite', unit: '109', room: 'estar', time: 'noite' },
];
async function goScene(i) {
  const s = SCENES[i]; const g = ++navGen;
  if (s.unit) { await enterUnit(s.unit, { room: s.room, time: s.time }); return; }
  if (state.inside) exitUnit(true);
  state.solo = null; state.cut = false; state.explode = 0; deselectSoft(); applyVisibility(); setTime(s.time);
  const p = siteToWorld(s.cam.u, s.cam.y, s.cam.v), t = siteToWorld(s.cam.tu, s.cam.ty, s.cam.tv); return flyTo(p.toArray(), t.toArray(), 2.2);
}

// ---------- interiores ----------
const fp = { yaw: 0, pitch: 0, keys: {}, eye: 1.62 };
function applyFP() { camera.rotation.set(fp.pitch, fp.yaw, 0, 'YXZ'); }
function getInterior(planId, floor) {
  if (!interiors[planId]) { const it = buildInterior(planId); placeInterior(planId, it.group, floor); it.group.visible = false; site.add(it.group); interiors[planId] = it; }
  return interiors[planId];
}
function localToWorld(it, x, y, z) { return it.group.localToWorld(new THREE.Vector3(x, y, z)); }
function yawTo(from, to) { const d = to.clone().sub(from); return Math.atan2(-d.x, -d.z); }
const fade = (on) => new Promise((r) => { $('#fade').classList.toggle('on', on); setTimeout(r, on ? 400 : 10); });
async function enterUnit(id, opts = {}) {
  const u = unitById.get(id); const pid = MODELED[id]; if (!pid) return;
  const g = ++navGen; tour.stop(); anim.cancel(); await fade(true); if (g !== navGen) { fade(false); return; } fpFov = baseFov();
  if (state.inside && cur && cur !== interiors[pid]) cur.group.visible = false;
  state.sel = id; state.inside = true; state.solo = null; state.cut = false; state.explode = 0;
  hiddenFloors.clear(); hiddenFloors.add(u.floor); hiddenBase = u.floor; if (u.duplex) hiddenFloors.add(u.floor + 1);
  const it = getInterior(pid, u.floor); cur = it; cur.unit = u; cur.fireOn = cur.fireOn ?? true; it.group.visible = true;
  document.body.classList.add('inApt'); document.body.classList.toggle('roomsOpen', false);
  $('#aptTitle').textContent = PLANS[pid].title; $('#aptKick').textContent = `${u.floor}º pavimento · ${fmt(u.area)} m² privativos`;
  $('#lvlBtn').style.display = it.levels.length > 1 ? '' : 'none'; $('#roomsBtn').style.display = isMobile ? '' : 'none';
  state.level = 0; applyVisibility(); setView('walk', true);
  lighting.setEnvScale(0.75); if (opts.time) { await setTime(opts.time); if (g !== navGen) return; }
  renderRooms(); renderMini();
  // posiciona a sombra do sol sobre a unidade
  const c = centroid(it.levels[0].outline); const wc = localToWorld(it, c[0], 0, c[1]); sunTarget.copy(wc); requestShadow();
  const start = opts.view ? 'sacada' : (opts.room || 'estar');
  const r = it.rooms.find((x) => x.id === start) || it.rooms.find((x) => x.id === 'terraco' && start === 'sacada');
  if (r) { goRoom(r.id, 0.01); } else { const e = PLANS[pid].entry; const pos = localToWorld(it, e[0] / it.s, fp.eye, e[1] / it.s); const look = it.rooms[0]; camera.position.copy(pos); fp.yaw = yawTo(pos, localToWorld(it, look.c[0], fp.eye, look.c[1])); fp.pitch = -0.05; applyFP(); }
  setHash('visita-' + id); requestAnimationFrame(() => fade(false));
  // pré-calcula a navegação a pé logo após a entrada (tour e troca de ambientes começam sem espera)
  setTimeout(() => { if (cur === it) it.levels.forEach((_, l) => navFor(l)); }, 900);
  $('#hint').textContent = isTouch ? 'Arraste para olhar · toque no piso para andar · use o controle para caminhar' : 'Arraste para olhar · clique no piso para caminhar · WASD/setas'; $('#hint').style.opacity = 1; setTimeout(() => ($('#hint').style.opacity = 0), 5000);
  applyNight();
}
function exitUnit(silent) {
  tour.stop(); anim.cancel(); navGen++; if (!state.inside) return; $('#fade').classList.add('on'); setTimeout(() => $('#fade').classList.remove('on'), 420);
  state.inside = false; hiddenFloors.clear(); hiddenBase = -1; if (cur) cur.group.visible = false;
  document.body.classList.remove('inApt'); controls.enabled = true; lighting.setEnvScale(1); sunTarget.set(0, 10, 0);
  applyVisibility(); requestShadow();
  if (!silent && cur) { const id = cur.unit.id; selectUnit(id); }
  cur = null;
}
async function goRoom(rid, dur = 1.6, opts = {}) {
  const it = cur; if (!it) return false; const r = it.rooms.find((x) => x.id === rid); if (!r) return false;
  if (state.view !== 'walk') setView('walk', true);
  const pos = localToWorld(it, r.cam[0], r.y + fp.eye, r.cam[1]); const look = localToWorld(it, r.look[0], r.y + 1.2, r.look[1]);
  const yaw = yawTo(pos, look); const pitch = Math.atan2(look.y - pos.y, Math.hypot(look.x - pos.x, look.z - pos.z));
  $$('#rooms .row').forEach((x) => x.classList.toggle('on', x.dataset.room === rid));
  const setLevel = (l) => { if (state.level !== l) { state.level = l; renderMini(); updateLevelBtn(); } };
  if (dur < 0.05) { anim.cancel(); setLevel(r.lvl); camera.position.copy(pos); fp.yaw = yaw; fp.pitch = pitch; applyFP(); return true; }
  const route = routeTo(r.lvl, r.cam);
  if (!route) { setLevel(r.lvl); return flyFP(pos, yaw, pitch, dur); }
  const L = route.length; const speed = opts.speed || Math.max(1.4, L / 3.2);
  return walkAlong(anim, fp, applyFP, camera, route.pts, { speed, endYaw: yaw, endPitch: pitch, onProgress: (e) => { if (route.switchAt != null && e >= route.switchAt) setLevel(r.lvl); } }).then((ok) => { if (ok) setLevel(r.lvl); return ok; });
}
// rota a pé da posição atual até um ponto (mesmo pavimento ou pela escada do duplex)
function navFor(lvl) {
  const it = cur; it.nav = it.nav || [];
  if (!it.nav[lvl]) { const L = it.levels[lvl]; const st = it.stair; const extra = st ? [[[st.x1, st.z1], [st.x2, st.z1], [st.x2, st.z2], [st.x1, st.z2]]] : []; it.nav[lvl] = buildNav(L, extra); }
  return it.nav[lvl];
}
function stairPoints(up) {
  const it = cur, s = it.stair, y0 = it.levels[0].y, H = LEVEL_H, e = fp.eye; const w = (s.x2 - s.x1) / 2; const f1 = s.x1 + w / 2, f2 = s.x2 - w / 2;
  const pts = [[f1, y0 + e, s.z1 - 0.35], [f1, y0 + e, s.z1 + 0.1], [f1, y0 + H / 2 + e, s.z2 - 0.95], [f1, y0 + H / 2 + e, s.z2 - 0.45], [f2, y0 + H / 2 + e, s.z2 - 0.45], [f2, y0 + H / 2 + e, s.z2 - 0.95], [f2, y0 + H + e, s.z1 + 0.1], [f2, y0 + H + e, s.z1 - 0.35]];
  return up ? pts : pts.reverse();
}
function routeTo(lvl, target) {
  const it = cur; const p = it.group.worldToLocal(camera.position.clone()); const from = state.level;
  const W = (pts, l) => pts.map(([x, z]) => localToWorld(it, x, it.levels[l].y + fp.eye, z));
  if (from === lvl || !it.stair) {
    const path = findPath(navFor(lvl), [p.x, p.z], target); if (!path) return null;
    const pts = [camera.position.clone(), ...W(path, lvl)]; return { pts, length: pathLength([[p.x, p.z], ...path]) };
  }
  const up = lvl > from; const sp = stairPoints(up); const a = [sp[0][0], sp[0][2]], b = [sp[sp.length - 1][0], sp[sp.length - 1][2]];
  const p1 = findPath(navFor(from), [p.x, p.z], a), p2 = findPath(navFor(lvl), b, target); if (!p1 || !p2) return null;
  const s3 = sp.map(([x, y, z]) => localToWorld(it, x, y, z));
  const pts = [camera.position.clone(), ...W(p1, from), ...s3, ...W(p2, lvl)];
  let L = 0, Ls = 0; for (let i = 1; i < pts.length; i++) { L += pts[i].distanceTo(pts[i - 1]); if (i === 1 + p1.length + s3.length - 1) Ls = L; }
  return { pts, length: L, switchAt: Ls / L };
}
async function walkToPoint(lvl, xz) {
  const route = routeTo(lvl, xz); if (!route) return false;
  return walkAlong(anim, fp, applyFP, camera, route.pts, { speed: 1.6 });
}
function renderRooms() {
  const it = cur; const lv = it.levels.length > 1;
  $('#rooms').innerHTML = (lv ? '<p class="sec" style="margin-top:4px">Pavimento inferior</p>' : '') + it.rooms.filter((r) => r.lvl === 0).map(roomRow).join('') + (lv ? '<p class="sec">Pavimento superior</p>' + it.rooms.filter((r) => r.lvl === 1).map(roomRow).join('') : '');
  $$('#rooms [data-room]').forEach((x) => x.onclick = () => { if (tour.state === 'playing') tour.pause(); goRoom(x.dataset.room); document.body.classList.remove('roomsOpen'); });
}
const roomRow = (r) => `<button class="row" data-room="${r.id}"><span>${r.name}</span>${r.out ? '<span class="tag">externo</span>' : ''}</button>`;
function updateLevelBtn() { $('#lvlBtn span').textContent = state.level ? 'Descer' : 'Subir'; }

// minimapa SVG gerado da mesma geometria do 3D
function planSVG(it, lvl, big = false) {
  const P = it.plan; const s = it.s; const L = (P.levels || [P])[lvl] || P;
  const outline = L.outline; const xs = outline.map((p) => p[0]), ys = outline.map((p) => p[1]);
  const allPts = outline.concat(L.sacada || []); const ax = allPts.map((p) => p[0]), ay = allPts.map((p) => p[1]);
  const x0 = Math.min(...ax) - 15, y0 = Math.min(...ay) - 15, w = Math.max(...ax) - x0 + 15, h = Math.max(...ay) - y0 + 15;
  const pl = (pts) => pts.map((p) => p.join(',')).join(' ');
  const rooms = P.rooms.filter((r) => (r.lvl ?? 0) === lvl);
  const roomEls = rooms.map((r) => { const pts = r.poly || [[r.rect[0], r.rect[1]], [r.rect[2], r.rect[1]], [r.rect[2], r.rect[3]], [r.rect[0], r.rect[3]]]; return `<polygon data-room="${r.id}" points="${pl(pts)}" fill="${r.floor === 'tile' ? '#e6e2da' : r.out ? '#ddd9d0' : '#efe3cf'}" stroke="none" style="cursor:pointer"/>`; }).join('');
  const labels = rooms.filter((r) => !['lareira', 'churrasqueira', 'escada'].includes(r.id)).map((r) => { const pts = r.poly || [[r.rect[0], r.rect[1]], [r.rect[2], r.rect[3]]]; const c = centroid(pts); return `<text x="${c[0]}" y="${c[1]}" font-size="${big ? 12 : 13}" text-anchor="middle" fill="#6f675c" font-family="Inter" pointer-events="none">${r.name}</text>`; }).join('');
  const walls = (L.walls || []).map((wl) => `<line x1="${wl[0]}" y1="${wl[1]}" x2="${wl[2]}" y2="${wl[3]}" stroke="#2f3134" stroke-width="7" stroke-linecap="square"/>`).join('');
  const ext = (L.ext || []).map((e) => `<line x1="${e[0]}" y1="${e[1]}" x2="${e[2]}" y2="${e[3]}" stroke="#8fb3c4" stroke-width="9"/>`).join('');
  const sac = L.sacada ? `<polygon points="${pl(L.sacada)}" fill="#ddd9d0" stroke="#b9b2a5" stroke-width="2"/>` : '';
  const stair = L.stair ? `<rect x="${L.stair.rect[0]}" y="${L.stair.rect[1]}" width="${L.stair.rect[2] - L.stair.rect[0]}" height="${L.stair.rect[3] - L.stair.rect[1]}" fill="url(#st)"/>` : (L.hole ? `<rect x="${L.hole[0]}" y="${L.hole[1]}" width="${L.hole[2] - L.hole[0]}" height="${L.hole[3] - L.hole[1]}" fill="url(#st)"/>` : '');
  return `<svg viewBox="${x0} ${y0} ${w} ${h}" xmlns="http://www.w3.org/2000/svg"><defs><pattern id="st" width="10" height="10" patternUnits="userSpaceOnUse"><rect width="10" height="10" fill="#e9dfcf"/><path d="M0 9h10" stroke="#b9a684" stroke-width="2"/></pattern></defs>${sac}${roomEls}${stair}<polygon points="${pl(outline)}" fill="none" stroke="#2f3134" stroke-width="12" stroke-linejoin="miter"/>${ext}${walls}${labels}<g id="you"><path d="M0 0 L60 -26 A65 65 0 0 1 60 26 Z" fill="rgba(185,141,78,.35)"/><circle r="9" fill="#b98d4e" stroke="#fff" stroke-width="3"/></g></svg>`;
}
function renderMini() {
  const it = cur; $('#miniSvg').innerHTML = planSVG(it, state.level); $('#miniTitle').textContent = it.levels.length > 1 ? (state.level ? 'Pavimento superior' : 'Pavimento inferior') : 'Planta';
  $$('#miniSvg [data-room]').forEach((p) => p.onclick = (e) => { e.stopPropagation(); if (tour.state === 'playing') tour.pause(); goRoom(p.dataset.room); });
}
function updateMini() {
  if (!cur || !state.inside) return; const you = $('#miniSvg #you'); if (!you) return;
  const p = cur.group.worldToLocal(camera.position.clone()); const dir = new THREE.Vector3(0, 0, -1).applyQuaternion(camera.quaternion); const lp = cur.group.worldToLocal(camera.position.clone().add(dir)); const a = Math.atan2(lp.z - p.z, lp.x - p.x) * 180 / Math.PI;
  you.setAttribute('transform', `translate(${p.x * cur.s},${p.z * cur.s}) rotate(${a})`);
  // destaca o ambiente atual
  const room = cur.rooms.find((r) => r.lvl === state.level && inside(p.x, p.z, r.pts) && !['lareira', 'churrasqueira'].includes(r.id));
  $$('#miniSvg [data-room]').forEach((el) => el.setAttribute('stroke', room && el.dataset.room === room.id ? '#b98d4e' : 'none'));
  $$('#miniSvg [data-room]').forEach((el) => el.setAttribute('stroke-width', '6'));
  if (room && room.id !== lastRoom) { lastRoom = room.id; $$('#rooms .row').forEach((x) => x.classList.toggle('on', x.dataset.room === room.id)); }
}
let lastRoom = null;

// modos de visualização dentro do apartamento
function setView(v, quiet) {
  state.view = v; $$('#viewSeg button').forEach((b) => b.classList.toggle('on', b.dataset.v === v));
  if (!cur) return;
  const ceil = (show) => cur.group.traverse((o) => { if (o.isMesh && (o.material === M.ceiling || o.userData.topSlab)) o.visible = show; });
  if (v === 'walk') { controls.enabled = false; ceil(true); camera.fov = fpFov; camera.updateProjectionMatrix(); if (!quiet) goRoom((cur.rooms.find((r) => r.lvl === state.level && !r.out) || cur.rooms[0]).id); }
  else {
    ceil(false); controls.enabled = true; camera.fov = 42; camera.updateProjectionMatrix();
    cur.levels.forEach((L, i) => { L.g.visible = v === 'plan' ? i === state.level : i <= state.level; });
    const topF = cur.unit.floor + (cur.unit.duplex ? 1 : 0); floors.forEach((f) => { if (f.n > topF) f.group.visible = false; });
    const c = centroid(cur.levels[state.level].outline); const y = cur.levels[state.level].y; const wc = localToWorld(cur, c[0], y, c[1]);
    controls.minDistance = 3;
    if (v === 'plan') flyTo([wc.x + 0.01, wc.y + 24, wc.z + 0.01], [wc.x, wc.y, wc.z], 1.4);
    else { const off = new THREE.Vector3(14, 15, 14); flyTo([wc.x + off.x, wc.y + off.y, wc.z + off.z], [wc.x, wc.y + 1, wc.z], 1.4); }
  }
  if (v === 'walk') { cur.levels.forEach((L) => (L.g.visible = true)); applyVisibility(); }
}
let fpFov = 68; const baseFov = () => (camera.aspect < 0.8 ? 80 : camera.aspect < 1.2 ? 74 : 68);

// ---------- tour guiado ----------
const DESC = { suite1: 'Suíte com closet e banho privativo.', suite2: 'Suíte com banho privativo.', suite3: 'Suíte com closet e banho.', suite: 'Suíte com closet e banho privativo.', master: 'Suíte master no pavimento superior, com esquadrias de canto.', sacada: 'Sacada com guarda-corpo de vidro. Vista do entorno aproximada.', terraco: 'Terraço da cobertura. Vista do entorno aproximada.', jantar: 'Jantar integrado ao living e à cozinha.', escada: 'Escada interna da cobertura duplex.', closet: 'Closet da suíte master.', banho: 'Banho com box em vidro.', banho2: 'Banho com box em vidro.', banho3: 'Banho com box em vidro.', cozinha: 'Cozinha integrada com ilha.', churrasqueira: 'Churrasqueira integrada à cozinha, como prevê o memorial.', mezanino: 'Circulação do pavimento superior.' };
function descFor(r) { return r.desc || DESC[r.id] || ''; }
const tour = createTour({
  getStops: () => PLANS[MODELED[cur.unit.id]].tour.map((id) => cur.rooms.find((r) => r.id === id)).filter(Boolean).map((r) => ({ id: r.id, name: r.name, desc: descFor(r), big: ['estar', 'master', 'terraco', 'sacada'].includes(r.id) })),
  intro: async () => {
    const it = cur; const P = PLANS[MODELED[it.unit.id]]; const T = TYPES[it.unit.type];
    const lvl0 = it.levels[0]; let e = [P.entry[0] / it.s, P.entry[1] / it.s]; const n = nearestWalkable(navFor(0), ...e); if (n) e = n;
    const first = it.rooms.find((r) => r.id === P.tour[0]) || it.rooms[0];
    anim.cancel(); await fade(true); if (tour.state !== 'playing') { fade(false); return false; }
    state.level = 0; renderMini(); updateLevelBtn(); setView('walk', true);
    const pos = localToWorld(it, e[0], lvl0.y + fp.eye, e[1]); camera.position.copy(pos);
    fp.yaw = yawTo(pos, localToWorld(it, first.cam[0], lvl0.y + fp.eye, first.cam[1])); fp.pitch = -0.04; applyFP();
    await fade(false);
    const tt = P.title.split(' · ')[0]; caption((tt.startsWith('Cobertura') ? 'Bem-vindo à ' : 'Bem-vindo ao ') + tt.toLowerCase(), `${fmt(it.unit.area)} m² privativos · ${T.label} · ${it.unit.floor}º pavimento`, null, null);
    return showcase(anim, fp, applyFP, { dur: 3.2, amp: 0.22 });
  },
  walkTo: (s) => goRoom(s.id, 1, { speed: 1.05 }),
  present: (s) => showcase(anim, fp, applyFP, { dur: s.big ? 5.4 : 4.2, amp: s.big ? 0.42 : 0.32 }),
  caption: (t, p, i, n) => caption(t, p, i, n),
  hideCaption: () => $('#caption').classList.remove('show'),
  cancelMotion: () => anim.cancel(),
  onState: (st, i, n) => {
    $('#tourBtn').hidden = st === 'playing'; $('#tourPause').hidden = st !== 'playing'; $('#tourStop').hidden = st === 'idle';
    $('#tourBtn span').textContent = st === 'paused' ? 'Continuar tour' : 'Tour guiado';
    $('#tourPause span').textContent = `Pausar · ${Math.min(n, i + 1)}/${n}`;
  },
});
function stopTour() { tour.stop(); }
function userTookControl() {
  if (tour.state === 'playing') { tour.pause(); toast('Tour pausado — você está no controle. Toque em "Continuar tour" para seguir.'); }
  else anim.cancel();
}
function caption(t, p, i, n) { const c = $('#caption'); c.querySelector('h3').textContent = t; c.querySelector('p').textContent = p || ''; c.querySelector('small').textContent = i ? `Ambiente ${i} de ${n}` : ''; c.classList.remove('show'); void c.offsetWidth; c.classList.add('show'); }

// ---------- caminhar (colisão) ----------
function collide(pos) {
  const it = cur; const L = it.levels[state.level]; const p = it.group.worldToLocal(pos.clone());
  const R = 0.24; // ombros ~48 cm
  for (let iter = 0; iter < 3; iter++) for (const [a, b] of L.colliders) {
    const d = distSeg(p.x, p.z, a, b); if (d < R) {
      const dx = b[0] - a[0], dz = b[1] - a[1]; const L2 = dx * dx + dz * dz || 1; let t = ((p.x - a[0]) * dx + (p.z - a[1]) * dz) / L2; t = Math.max(0, Math.min(1, t));
      const cx = a[0] + t * dx, cz = a[1] + t * dz; let nx = p.x - cx, nz = p.z - cz; const nl = Math.hypot(nx, nz) || 1; nx /= nl; nz /= nl;
      p.x = cx + nx * R; p.z = cz + nz * R;
    }
  }
  return it.group.localToWorld(p);
}
function walk(dt) {
  if (!state.inside || state.view !== 'walk' || anim.active) return;
  const k = fp.keys; let f = (k.KeyW || k.ArrowUp ? 1 : 0) - (k.KeyS || k.ArrowDown ? 1 : 0) + joy.y; let r = (k.KeyD ? 1 : 0) - (k.KeyA ? 1 : 0) + joy.x;
  if (k.ArrowLeft) fp.yaw += dt * 1.6; if (k.ArrowRight) fp.yaw -= dt * 1.6; if (k.ArrowLeft || k.ArrowRight) applyFP();
  if (!f && !r) return; userTookControl();
  const sp = 1.9 * dt; const fw = new THREE.Vector3(-Math.sin(fp.yaw), 0, -Math.cos(fp.yaw)); const rt = new THREE.Vector3(Math.cos(fp.yaw), 0, -Math.sin(fp.yaw));
  const np = camera.position.clone().addScaledVector(fw, f * sp).addScaledVector(rt, r * sp);
  camera.position.copy(collide(np));
}
const joy = { x: 0, y: 0 };
(() => {
  const el = $('#joy'), knob = el.querySelector('i'); let id = null, cx = 0, cy = 0;
  el.addEventListener('pointerdown', (e) => { id = e.pointerId; const r = el.getBoundingClientRect(); cx = r.left + r.width / 2; cy = r.top + r.height / 2; el.setPointerCapture(id); e.stopPropagation(); });
  el.addEventListener('pointermove', (e) => { if (e.pointerId !== id) return; let dx = e.clientX - cx, dy = e.clientY - cy; const l = Math.hypot(dx, dy); const m = 40; if (l > m) { dx = (dx / l) * m; dy = (dy / l) * m; } knob.style.transform = `translate(${dx}px,${dy}px)`; joy.x = dx / m; joy.y = -dy / m; });
  const up = () => { id = null; joy.x = joy.y = 0; knob.style.transform = ''; }; el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up);
})();

// ---------- entrada de ponteiro ----------
const ray = new THREE.Raycaster(); const ndc = new THREE.Vector2();
let down = null;
canvas.addEventListener('pointerdown', (e) => { down = { x: e.clientX, y: e.clientY, t: performance.now(), yaw: fp.yaw, pitch: fp.pitch }; stopAutoIfUser(); if (!state.inside && anim.kind !== 'walk') anim.cancel(); });
canvas.addEventListener('pointermove', (e) => {
  if (!down || !state.inside || state.view !== 'walk') return;
  const dx = e.clientX - down.x, dy = e.clientY - down.y; if (Math.hypot(dx, dy) < 4) return; if (anim.active || tour.state === 'playing') { userTookControl(); down.yaw = fp.yaw - dx * 0.0042 * (isTouch ? 1.3 : 1); down.pitch = fp.pitch - dy * 0.0035; }
  fp.yaw = down.yaw + dx * 0.0042 * (isTouch ? 1.3 : 1); fp.pitch = Math.max(-1.2, Math.min(1.2, down.pitch + dy * 0.0035)); applyFP();
});
canvas.addEventListener('pointerup', (e) => {
  if (!down) return; const moved = Math.hypot(e.clientX - down.x, e.clientY - down.y); const dt = performance.now() - down.t; down = null;
  if (moved > 6 || dt > 600) return;
  const r = canvas.getBoundingClientRect(); ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1); ray.setFromCamera(ndc, camera);
  if (state.inside && state.view === 'walk') {
    const L = cur.levels[state.level]; const hit = ray.intersectObjects(L.walk, false)[0];
    if (hit) { userTookControl(); const lp = cur.group.worldToLocal(hit.point.clone()); walkToPoint(state.level, [lp.x, lp.z]); }
    return;
  }
  if (state.inside) return;
  const hits = ray.intersectObjects(cellMeshes.filter((m) => m.parent.visible), false);
  if (hits.length) { selectUnit(hits[0].object.userData.unit); } else if (state.sel) deselect();
});
canvas.addEventListener('wheel', (e) => { if (state.inside && state.view === 'walk') { e.preventDefault(); fpFov = Math.max(35, Math.min(85, fpFov + Math.sign(e.deltaY) * 4)); camera.fov = fpFov; camera.updateProjectionMatrix(); } }, { passive: false });
addEventListener('keydown', (e) => { if (e.target.closest('input,select')) return; fp.keys[e.code] = true; if (e.key === 'Escape') { if ($('.modal.show')) closeModals(); else if (state.auto) stopAuto(); else if (state.inside) exitUnit(); else if (state.sel) deselect(); } });
addEventListener('keyup', (e) => { fp.keys[e.code] = false; });

// ---------- modais ----------
function openPlan(u) {
  const T = TYPES[u.type]; const pid = MODELED[u.id]; $('#pmKick').textContent = `${u.id} · ${T.label}`; $('#pmTitle').textContent = 'Planta';
  let html = '';
  if (T.plan) html += `<figure><img src="${T.plan}" alt="Planta oficial"><figcaption>Planta humanizada oficial (Irmãos Kunst)</figcaption></figure>`;
  if (pid) { const it = getInterior(pid, u.floor); html += `<figure>${planSVG(it, 0, true)}<figcaption>Planta do modelo 3D (gerada da mesma geometria da visita)${it.levels.length > 1 ? ' · pavimento inferior' : ''}</figcaption></figure>`; if (it.levels.length > 1) html += `<figure>${planSVG(it, 1, true)}<figcaption>Pavimento superior</figcaption></figure>`; }
  if (!html) html = `<div class="note">${PLAN_NOTE[u.type] || 'Planta não publicada.'}</div>`;
  if (T.plan && PLAN_NOTE[u.type] && !['103', '403', '109'].includes(u.id)) html += `<div class="note" style="grid-column:1/-1">${PLAN_NOTE[u.type]}</div>`;
  $('#pmBody').innerHTML = html; $('#pmBody').style.gridTemplateColumns = $$('#pmBody figure').length > 1 ? '' : '1fr'; $('#planModal').classList.add('show');
  $$('#pmBody [data-room]').forEach((p) => p.onclick = () => { closeModals(); if (!state.inside || cur.unit.id !== u.id) enterUnit(u.id, { room: p.dataset.room }); else goRoom(p.dataset.room); });
}
function openCompare(a) {
  const ids = UNITS.map((u) => u.id); const b = a === '103' ? '109' : '103';
  const opt = (sel) => ids.map((id) => `<option ${id === sel ? 'selected' : ''}>${id}</option>`).join('');
  const col = (id, k) => `<div><select data-k="${k}">${opt(id)}</select><div id="cmp${k}"></div></div>`;
  $('#cmpBody').innerHTML = col(a || '101', 'A') + col(b, 'B');
  const fill = (k) => { const u = unitById.get($(`[data-k="${k}"]`).value); const T = TYPES[u.type]; $('#cmp' + k).innerHTML = `<h2 style="font-size:34px">${u.id}</h2><dl class="spec"><div><dt>Tipologia</dt><dd>${T.label}</dd></div><div><dt>Pavimento</dt><dd>${u.floor}º${u.duplex ? ' (duplex)' : ''}</dd></div><div><dt>Área privativa</dt><dd>${fmt(u.area)} m²</dd></div><div><dt>Área privativa total</dt><dd>${fmt(u.area + u.box)} m²</dd></div><div><dt>Suítes</dt><dd>${T.suites}</dd></div><div><dt>Vagas</dt><dd>${T.vagas}</dd></div><div><dt>Orientação</dt><dd>${u.orient}</dd></div><div><dt>Interior 3D</dt><dd>${MODELED[u.id] ? 'Sim' : 'Não'}</dd></div></dl><figure>${T.plan ? `<img src="${T.plan}" alt="Planta">` : `<span class="muted">${PLAN_NOTE[u.type] || 'Planta não publicada'}</span>`}</figure>${T.plan && PLAN_NOTE[u.type] && !['103', '403', '109'].includes(u.id) ? `<p class="muted" style="margin:6px 0 0">${PLAN_NOTE[u.type]}</p>` : ''}${MODELED[u.id] ? `<button class="btn gold wide" style="margin-top:8px" data-enter="${u.id}">Entrar no ${u.id}</button>` : ''}`; $$('#cmp' + k + ' [data-enter]').forEach((x) => x.onclick = () => { closeModals(); enterUnit(x.dataset.enter); }); };
  $$('#cmpBody select').forEach((s) => s.onchange = () => fill(s.dataset.k)); fill('A'); fill('B');
  $('#cmpModal').classList.add('show');
}
function closeModals() { $$('.modal').forEach((m) => m.classList.remove('show')); $('#photo').classList.remove('show'); }
$$('[data-close]').forEach((b) => b.onclick = closeModals); $$('.modal').forEach((m) => m.addEventListener('click', (e) => { if (e.target === m) closeModals(); }));
function photo(src, cap) { $('#photo img').src = src; $('#photo p').textContent = cap; $('#photo').classList.add('show'); }
$('#photo').onclick = () => $('#photo').classList.remove('show');
let toastT; function toast(t) { const el = $('#toast'); el.textContent = t; el.classList.add('show'); clearTimeout(toastT); toastT = setTimeout(() => el.classList.remove('show'), 3800); }

// ---------- apresentação automática ----------
// Sequência comercial: fachada → esquina → noite → marquise/lojas → hall → apartamento (visita curta) → encerramento.
let autoGen = 0;
async function startAuto() {
  const g = ++autoGen; const alive = () => state.auto && g === autoGen;
  state.auto = true; document.body.classList.add('autoOn'); $('#intro').classList.add('hide'); document.body.classList.remove('introOn');
  const ext = async (name, sub, time, cam, hold = 4.5) => {
    if (!alive()) return;
    if (state.inside) { await fade(true); exitUnit(true); }
    state.solo = null; state.cut = false; state.explode = 0; deselectSoft(); applyVisibility(); setTime(time);
    const p = siteToWorld(cam.u, cam.y, cam.v), t = siteToWorld(cam.tu, cam.ty, cam.tv);
    if (document.querySelector('#fade.on')) { anim.cancel(); camera.position.copy(p); controls.target.copy(t); await sleep(250); fade(false); }
    else if (!(await flyTo(p.toArray(), t.toArray(), 2.8))) return;
    if (!alive()) return; caption(name, sub + ' · entorno aproximado'); await drift(hold, 0.16);
  };
  while (alive()) {
    await ext('Lúmina Gramado', 'Fachada principal', 'tarde', SCENES[0].cam);
    await ext('Vista da esquina', 'Chegada pela rótula da Av. Borges de Medeiros', 'tarde', SCENES[2].cam);
    await ext('Fachada noturna', 'Iluminação arquitetônica e edifício habitado', 'noite', SCENES[1].cam);
    await ext('Marquise e lojas', 'Mix de lojas no térreo', 'noite', SCENES[3].cam);
    await ext('Hall de entrada', 'Acesso pela Rua São Pedro', 'noite', COMMON[0].cam, 3.5);
    if (!alive()) return;
    await enterUnit('403', { room: 'jantar', time: 'por' }); if (!alive()) return;
    for (const rid of ['estar', 'lareira', 'terraco']) {
      if (!alive()) return; const r = cur.rooms.find((x) => x.id === rid); caption(r.name, descFor(r));
      if (!(await goRoom(rid, 1, { speed: 1.05 }))) return; if (!alive()) return; await showcase(anim, fp, applyFP, { dur: 3.6, amp: 0.3 });
    }
    await ext('Lúmina Gramado', 'Irmãos Kunst · Rua São Pedro, 1441 · Gramado', 'por', SCENES[4].cam, 6);
  }
}
function stopAuto() { autoGen++; state.auto = false; anim.cancel(); document.body.classList.remove('autoOn'); $('#caption').classList.remove('show'); $('#fade').classList.remove('on'); }
function stopAutoIfUser() { if (state.auto) stopAuto(); }
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// ---------- botões ----------
$('#explore').onclick = () => { $('#intro').classList.add('hide'); document.body.classList.remove('introOn'); sideOpen(!isMobile); state.tab = 'building'; renderSide(); };
$('#autoBtn').onclick = startAuto; $('#autoStop').onclick = stopAuto;
$$('#tabs button').forEach((b) => b.onclick = () => { state.tab = b.dataset.tab; renderSide(); sideOpen(true); });
$('#sideClose').onclick = () => sideOpen(false); $('#sideOpen').onclick = () => sideOpen(true);
$('#homeBtn').onclick = () => { if (state.inside) exitUnit(true); state.solo = null; state.cut = false; state.explode = 0; deselectSoft(); applyVisibility(); renderSide(); goHome(); };
$('#cmpBtn').onclick = () => openCompare(state.sel || '101');
if (!document.fullscreenEnabled) $('#fsBtn').hidden = true;
$('#fsBtn').onclick = () => { try { const p = document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen(); p && p.catch && p.catch(() => toast('Tela cheia não permitida aqui.')); } catch { toast('Tela cheia não permitida aqui.'); } };
$$('#timeSeg button,#aptTime button').forEach((b) => b.onclick = () => setTime(b.dataset.t));
$('#tExplode').onclick = () => { state.explode = state.explode ? 0 : 1; state.solo = null; applyVisibility(); const h = HOME(); if (state.explode) flyTo([h.pos[0] + 20, 44, h.pos[2] + 26], [h.target[0], 18, h.target[2]], 1.4); };
$('#tCut').onclick = () => { state.cut = !state.cut; applyVisibility(); };
$('#tSolo').onclick = () => { if (state.solo != null) { state.solo = null; state.cut = false; applyVisibility(); renderSide(); return; } soloFloor(state.sel ? unitById.get(state.sel).floor : 1); };
$('#tRot').onclick = () => { state.rotate = !state.rotate; controls.autoRotate = state.rotate; controls.autoRotateSpeed = 0.6; $('#tRot').classList.toggle('on', state.rotate); };
const zoom = (k) => { const d = camera.position.clone().sub(controls.target).multiplyScalar(k); if (d.length() < 6 || d.length() > 260) return; flyTo(controls.target.clone().add(d).toArray(), controls.target.toArray(), 0.5); };
$('#tIn').onclick = () => zoom(0.75); $('#tOut').onclick = () => zoom(1.3); $('#tHome').onclick = () => { state.explode = 0; state.solo = null; state.cut = false; applyVisibility(); renderSide(); goHome(); };
$('#tQ').onclick = () => { quality = quality === 'alta' ? 'media' : quality === 'media' ? 'leve' : 'alta'; applyQuality(); toast('Qualidade gráfica: ' + (quality === 'media' ? 'média' : quality)); };
$('#exitApt').onclick = () => exitUnit(); $('#tourBtn').onclick = () => (tour.state === 'paused' ? tour.resume() : tour.start()); $('#tourPause').onclick = () => tour.pause(); $('#tourStop').onclick = () => { tour.stop(); toast('Tour encerrado.'); };
$$('#viewSeg button').forEach((b) => b.onclick = () => { tour.stop(); setView(b.dataset.v); });
$('#fireBtn').onclick = () => { if (!cur) return; cur.fireOn = !cur.fireOn; cur.fires.forEach((f) => (f.visible = cur.fireOn)); applyNight(); $('#fireBtn').classList.toggle('on', cur.fireOn); toast(cur.fireOn ? 'Lareira acesa — ambientação ilustrativa (o memorial prevê espera para lareira).' : 'Lareira apagada.'); };
$('#viewBtn').onclick = () => { if (tour.state === 'playing') tour.pause(); const r = cur.rooms.find((x) => x.out); if (r) { goRoom(r.id); caption(r.name, 'Vista aproximada do entorno — não é fotografia real da vista.'); setTimeout(() => tour.state !== 'playing' && $('#caption').classList.remove('show'), 4200); } };
$('#lvlBtn').onclick = () => { if (tour.state === 'playing') tour.pause(); const to = state.level ? 0 : 1; goRoom(to === 1 ? 'mezanino' : 'estar', 1.8, { speed: 1.6 }); };
$('#planOpen').onclick = () => openPlan(cur.unit); $('#miniSvg').addEventListener('dblclick', () => openPlan(cur.unit));
$('#roomsBtn').onclick = () => document.body.classList.toggle('roomsOpen');

// ---------- qualidade e sombras ----------
const sunTarget = new THREE.Vector3(0, 10, 0); let shadowDirty = true; function requestShadow() { shadowDirty = true; }
function applyQuality() {
  const q = Q[quality]; renderer.setPixelRatio(q.pr); sun.shadow.mapSize.set(q.sh, q.sh); if (sun.shadow.map) { sun.shadow.map.dispose(); sun.shadow.map = null; }
  gtao.enabled = q.ao; $('#qLabel').textContent = quality === 'media' ? 'Média' : quality[0].toUpperCase() + quality.slice(1); resize(); requestShadow();
}
function updateSun() {
  const d = sun.userData.dir || new THREE.Vector3(0, 1, 0); const inside = state.inside; const R = inside ? 16 : 70;
  sun.target.position.copy(inside ? sunTarget : new THREE.Vector3(0, 8, 0)); sun.position.copy(sun.target.position).addScaledVector(d, 160);
  const c = sun.shadow.camera; c.left = -R; c.right = R; c.top = R; c.bottom = -R; c.near = 1; c.far = 400; c.updateProjectionMatrix();
}
function resize() { const w = innerWidth, h = innerHeight; if (state.inside && state.view === 'walk') { fpFov = baseFov(); } renderer.setSize(w, h, false); composer.setSize(w, h); composer.setPixelRatio(renderer.getPixelRatio()); labels.setSize(w, h); camera.aspect = w / h; if (state.inside && state.view === 'walk') camera.fov = fpFov; camera.updateProjectionMatrix(); gtao.setSize(w * renderer.getPixelRatio(), h * renderer.getPixelRatio()); }
addEventListener('resize', resize);
// no celular, painéis flutuantes ficam sempre acima das barras inferiores (sem sobreposição)
function layoutPanels() {
  const mob = innerWidth <= 820; const gap = 12;
  const bh = $('#bar').offsetHeight, ah = $('#aptBar').offsetHeight;
  $('#card').style.bottom = mob ? bh + 8 + gap + 'px' : '';
  $('#card').style.maxHeight = !mob && innerHeight <= 520 ? innerHeight - 70 - bh - 14 - gap + 'px' : '';
  for (const s of ['#mini', '#joy', '#caption']) $(s).style.bottom = mob && ah ? ah + 8 + gap + (s === '#joy' ? 0 : 0) + 'px' : '';
  $('#hint').style.bottom = mob && ah ? ah + 8 + gap + 'px' : '';
  if (mob && isTouch && ah) $('#mini').style.bottom = ah + 8 + gap + 'px';
}
addEventListener('resize', layoutPanels); setInterval(layoutPanels, 800);

// fps automático
let fpsT = performance.now(), fpsN = 0, lowCount = 0;
function fpsCheck(now) { fpsN++; if (now - fpsT > 2000) { const fps = (fpsN * 1000) / (now - fpsT); fpsN = 0; fpsT = now; if (fps < 26 && quality !== 'leve') { lowCount++; if (lowCount >= 2) { quality = quality === 'alta' ? 'media' : 'leve'; applyQuality(); lowCount = 0; toast('Qualidade ajustada automaticamente para manter a fluidez.'); } } else lowCount = 0; } }

// ---------- loop ----------
let last = performance.now();
function loop(now) {
  requestAnimationFrame(loop); const dt = Math.min(0.05, (now - last) / 1000); last = now;
  anim.step(now); walk(dt); if (lighting.step(now)) requestShadow();
  if (!state.inside || state.view !== 'walk') controls.update();
  if (cur && cur.fireOn) for (const f of cur.fires) f.children.forEach((c, i) => { if (c.geometry.type === 'ConeGeometry') { c.scale.y = 0.8 + Math.sin(now * 0.012 + i * 1.7) * 0.25; c.scale.x = 0.9 + Math.sin(now * 0.017 + i) * 0.12; } });
  if (shadowDirty) { updateSun(); renderer.shadowMap.needsUpdate = true; shadowDirty = false; }
  // bússola
  const fwd = new THREE.Vector3(); camera.getWorldDirection(fwd); const ang = Math.atan2(fwd.x, fwd.z) - Math.atan2(NORTH.x, NORTH.z); $('#needle').setAttribute('transform', `rotate(${(-ang * 180) / Math.PI + 180} 20 20)`);
  updateMini();
  if (state.sel && !state.inside) M.highlight.opacity = 0.32 + 0.2 * (0.5 + 0.5 * Math.sin(now * 0.004));
  if (Q[quality].ao) composer.render(); else renderer.render(scene, camera);
  labels.render(scene, camera);
  fpsCheck(now);
}

// ---------- links ----------
function setHash(h) { try { history.replaceState(null, '', '#' + h); } catch { } }
addEventListener('hashchange', () => { $('#intro').classList.add('hide'); document.body.classList.remove('introOn'); fromHash(); });
function fromHash() {
  const h = location.hash.slice(1); if (!h) return false;
  let m;
  if ((m = h.match(/^apto-(\d+)$/)) && unitById.has(m[1])) { selectUnit(m[1]); return true; }
  if ((m = h.match(/^visita-(\d+)$/)) && MODELED[m[1]]) { enterUnit(m[1]); return true; }
  if ((m = h.match(/^cena-(\d+)$/)) && SCENES[+m[1] - 1]) { goScene(+m[1] - 1); return true; }
  return false;
}

// ---------- início ----------
applyQuality(); renderer.shadowMap.autoUpdate = false;
const h0 = HOME(); camera.position.set(h0.pos[0] + 60, 60, h0.pos[2] + 90); controls.target.set(...h0.target);
renderSide();
setTime('tarde', { instant: true }).then(() => {
  setLoad(1); setTimeout(() => ($('#load').style.opacity = 0), 400);
  $('#explore').disabled = false; $('#autoBtn').disabled = false;
  requestShadow(); goHome(3.2);
  if (fromHash()) { $('#intro').classList.add('hide'); document.body.classList.remove('introOn'); }
});
requestAnimationFrame(loop);
// diagnóstico usado pelos testes automáticos
function segX(a, b, c, d) { const o = (p, q, r) => Math.sign((q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0])); return o(a, b, c) * o(a, b, d) < 0 && o(c, d, a) * o(c, d, b) < 0; }
function auditRooms() {
  if (!cur) return null; const it = cur; const P = PLANS[MODELED[it.unit.id]];
  const save = { pos: camera.position.clone(), lvl: state.level };
  const rooms = it.rooms.map((r) => {
    const L = it.levels[r.lvl]; let c = 9; for (const [a, b] of L.colliders) c = Math.min(c, distSeg(r.cam[0], r.cam[1], a, b));
    const inPoly = (L.colliders.polys || []).some((p) => inside(r.cam[0], r.cam[1], p));
    // alcançável a pé a partir da entrada (pela escada no duplex)
    state.level = 0; camera.position.copy(localToWorld(it, P.entry[0] / it.s, it.levels[0].y + fp.eye, P.entry[1] / it.s));
    const route = routeTo(r.lvl, r.cam);
    const walkable = isWalkable(navFor(r.lvl), r.cam[0], r.cam[1]);
    return { id: r.id, lvl: r.lvl, inside: inside(r.cam[0], r.cam[1], L.outline) || r.out, clear: +c.toFixed(2), inFurniture: inPoly, walkable, reachable: !!route, path: route ? +route.length.toFixed(1) : null, eyeBelowCeiling: fp.eye < P.H - 0.3 };
  });
  state.level = save.lvl; camera.position.copy(save.pos);
  // móveis atravessando paredes ou fora da planta
  const furniture = [];
  it.levels.forEach((L, li) => {
    const walls = L.colliders.slice(0, L.wallCount);
    (L.colliders.polys || []).forEach((poly, pi) => {
      let hits = 0; for (let q = 0; q < poly.length; q++) for (const [a, b] of walls) if (segX(poly[q], poly[(q + 1) % poly.length], a, b)) hits++;
      const out = poly.filter((p) => !inside(p[0], p[1], L.outline) && !(L.sacada && inside(p[0], p[1], L.sacada))).length;
      if (hits || out) furniture.push({ lvl: li, idx: pi, crossesWall: hits, cornersOutside: out, at: poly.map((p) => p.map((v) => +(v * it.s).toFixed(0))) });
    });
  });
  return { rooms, furniture };
}
window.__lumina = { navBench: () => { const it = cur; const t0 = performance.now(); it.nav = []; it.levels.forEach((_, l) => navFor(l)); const t1 = performance.now(); const r = it.rooms.map((x) => routeTo(x.lvl, x.cam)); const t2 = performance.now(); return { grade: +(t1 - t0).toFixed(1), rotas: +(t2 - t1).toFixed(1), n: r.length }; }, navDebug: (l) => navFor(l), pathDebug: (l, a, b) => findPath(navFor(l), a, b), auditRooms, tour, anim, lighting, get cur() { return cur; }, state, enterUnit, goScene, setTime, selectUnit, camera, scene, renderer, exitUnit, setView, goRoom, applyVisibility, floors, interiors, siteToWorld };
