// Iluminação por período do dia: sol, céu, luz hemisférica, exposição e mapa de ambiente (IBL).
// Correção importante: o HDRI da manhã tem o disco solar acima de 65.504 (limite do half-float).
// Em GPUs reais isso virava "infinito" no PMREM e escurecia a cena inteira. Os valores agora são
// limitados (o sol "de verdade" é a luz direcional) e convertidos para half-float com segurança.
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';

export const TIMES = {
  manha: { label: 'Manhã', az: 72, el: 17, sunI: 2.5, sunC: 0xffe2c2, turb: 3.2, ray: 1.3, mie: 0.005, exp: 0.62, hemi: 0.42, hemiSky: 0xd4e3f2, hemiGround: 0x7d6c58, env: 'spruit_sunrise_1k', envI: 0.7, fog: 0xd8e0e8, night: 0.12, shadows: true },
  tarde: { label: 'Tarde', az: 335, el: 48, sunI: 3.1, sunC: 0xfff3e0, turb: 2.5, ray: 1.0, mie: 0.004, exp: 0.52, hemi: 0.36, hemiSky: 0xdfe8f2, hemiGround: 0x6b5f50, env: 'quarry_01_1k', envI: 0.8, fog: 0xc9d6e2, night: 0, shadows: true },
  por: { label: 'Pôr do sol', az: 292, el: 6, sunI: 2.7, sunC: 0xffa35c, turb: 6.5, ray: 2.4, mie: 0.011, exp: 0.72, hemi: 0.26, hemiSky: 0xf3c9a2, hemiGround: 0x5e4c3e, env: 'venice_sunset_1k', envI: 0.62, fog: 0xe6b994, night: 0.6, shadows: true },
  noite: { label: 'Noite', az: 210, el: 38, sunI: 0.14, sunC: 0x9fb4ff, turb: 1, ray: 0.3, mie: 0.002, exp: 1.2, hemi: 0.14, hemiSky: 0x3a4a6a, hemiGround: 0x1c1a18, env: 'moonless_golf_1k', envI: 0.28, fog: 0x141a24, night: 1, shadows: false },
};
const MAX_RADIANCE = 64; // limite seguro para o IBL (o sol fica a cargo da luz direcional)

export function createLighting({ renderer, scene, sky, sun, hemi, stars, north, onNight, onError, onChange }) {
  const pmrem = new THREE.PMREMGenerator(renderer); const cache = {};
  const EAST = new THREE.Vector3().crossVectors(north, new THREE.Vector3(0, 1, 0));
  let fallback = null; let warned = false;
  const getFallback = () => { if (!fallback) fallback = pmrem.fromScene(new RoomEnvironment(), 0.04).texture; return fallback; };

  function loadEnv(name) {
    if (cache[name]) return cache[name];
    cache[name] = (async () => {
      try {
        const res = await fetch('tex/' + name + '.png'); if (!res.ok) throw new Error('HTTP ' + res.status);
        const bmp = await createImageBitmap(await res.blob(), { premultiplyAlpha: 'none', colorSpaceConversion: 'none' });
        const c = document.createElement('canvas'); c.width = bmp.width; c.height = bmp.height; const g = c.getContext('2d'); g.drawImage(bmp, 0, 0);
        const px = g.getImageData(0, 0, c.width, c.height).data; const half = new Uint16Array(c.width * c.height * 4);
        for (let i = 0; i < px.length; i += 4) {
          const s = Math.pow(2, px[i + 3] - 128) / 255;
          for (let k = 0; k < 3; k++) { let v = px[i + k] * s; if (!Number.isFinite(v) || v < 0) v = 0; half[i + k] = THREE.DataUtils.toHalfFloat(Math.min(v, MAX_RADIANCE)); }
          half[i + 3] = THREE.DataUtils.toHalfFloat(1);
        }
        const t = new THREE.DataTexture(half, c.width, c.height, THREE.RGBAFormat, THREE.HalfFloatType);
        t.mapping = THREE.EquirectangularReflectionMapping; t.flipY = true; t.colorSpace = THREE.LinearSRGBColorSpace; t.magFilter = t.minFilter = THREE.LinearFilter; t.needsUpdate = true;
        const e = pmrem.fromEquirectangular(t).texture; t.dispose(); return e;
      } catch (err) {
        console.warn('[Lúmina] Mapa de ambiente "' + name + '" não carregou; usando iluminação ambiente neutra.', err);
        if (!warned) { warned = true; onError && onError(); }
        return getFallback();
      }
    })();
    return cache[name];
  }

  // transição suave entre períodos
  const cur = { sunI: 3.1, exp: 0.52, hemi: 0.36, envI: 0.8, night: 0, turb: 2.5, ray: 1, mie: 0.004, sunC: new THREE.Color(0xfff3e0), hemiSky: new THREE.Color(), hemiGround: new THREE.Color(), fog: new THREE.Color(0xc9d6e2), dir: new THREE.Vector3(0, 1, 0) };
  let tw = null; let key = 'tarde'; let envScale = 1;
  const sunDir = (t) => { const a = (t.az * Math.PI) / 180, e = (t.el * Math.PI) / 180; const d = new THREE.Vector3().addScaledVector(north, Math.cos(a)).addScaledVector(EAST, Math.sin(a)).normalize().multiplyScalar(Math.cos(e)); d.y = Math.sin(e); return d.normalize(); };

  function apply() {
    const u = sky.material.uniforms; u.turbidity.value = cur.turb; u.rayleigh.value = cur.ray; u.mieCoefficient.value = cur.mie; u.mieDirectionalG.value = 0.82;
    u.sunPosition.value.copy(cur.night > 0.95 ? new THREE.Vector3(0, -1, 0) : cur.dir);
    sun.userData.dir = cur.dir.clone(); sun.color.copy(cur.sunC); sun.intensity = cur.sunI;
    hemi.intensity = cur.hemi; hemi.color.copy(cur.hemiSky); hemi.groundColor.copy(cur.hemiGround);
    renderer.toneMappingExposure = cur.exp; scene.environmentIntensity = cur.envI * envScale;
    if (scene.fog) scene.fog.color.copy(cur.fog);
    onNight && onNight(cur.night);
  }

  async function setTime(k, { instant = false } = {}) {
    key = k; const t = TIMES[k];
    const from = { sunI: cur.sunI, exp: cur.exp, hemi: cur.hemi, envI: cur.envI, night: cur.night, turb: cur.turb, ray: cur.ray, mie: cur.mie, sunC: cur.sunC.clone(), hemiSky: cur.hemiSky.clone(), hemiGround: cur.hemiGround.clone(), fog: cur.fog.clone(), dir: cur.dir.clone() };
    const to = { sunI: t.sunI, exp: t.exp, hemi: t.hemi, envI: t.envI, night: t.night, turb: t.turb, ray: t.ray, mie: t.mie, sunC: new THREE.Color(t.sunC), hemiSky: new THREE.Color(t.hemiSky), hemiGround: new THREE.Color(t.hemiGround), fog: new THREE.Color(t.fog), dir: sunDir(t) };
    sky.visible = k !== 'noite'; stars.visible = k === 'noite'; scene.background = k === 'noite' ? new THREE.Color(0x0b1019) : null;
    if (!scene.fog) scene.fog = new THREE.Fog(t.fog, 260, 1500);
    sun.castShadow = t.shadows;
    const run = (dur) => { const s = performance.now(); tw = { s, d: dur, from, to }; };
    run(instant ? 1 : 1100);
    onChange && onChange(k);
    const env = await loadEnv(t.env); if (key === k && env) scene.environment = env;
    return env;
  }
  function step(now) {
    if (!tw) return; const k = Math.min(1, (now - tw.s) / tw.d); const e = k * k * (3 - 2 * k); const { from: f, to } = tw;
    for (const n of ['sunI', 'exp', 'hemi', 'envI', 'night', 'turb', 'ray', 'mie']) cur[n] = f[n] + (to[n] - f[n]) * e;
    cur.sunC.copy(f.sunC).lerp(to.sunC, e); cur.hemiSky.copy(f.hemiSky).lerp(to.hemiSky, e); cur.hemiGround.copy(f.hemiGround).lerp(to.hemiGround, e); cur.fog.copy(f.fog).lerp(to.fog, e); cur.dir.copy(f.dir).lerp(to.dir, e).normalize();
    apply(); if (k >= 1) tw = null; return true;
  }
  return {
    setTime, step, loadEnv,
    get key() { return key; }, get night() { return cur.night; }, get transitioning() { return !!tw; },
    setEnvScale(s) { envScale = s; scene.environmentIntensity = cur.envI * envScale; },
  };
}
