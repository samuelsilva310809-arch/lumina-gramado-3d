// Animações de câmera com cancelamento correto.
// Regra: só existe UMA animação ativa. Iniciar outra (ou chamar cancel) encerra a anterior
// na hora e resolve a promessa dela com `false` — nada fica pendente nem continua se movendo.
import * as THREE from 'three';

export const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
export const easeSine = (t) => -(Math.cos(Math.PI * t) - 1) / 2;
export const unwrap = (a, b) => { while (b - a > Math.PI) b -= Math.PI * 2; while (b - a < -Math.PI) b += Math.PI * 2; return b; };

export function createAnimator() {
  let cur = null;
  const finish = (ok) => { if (!cur) return; const r = cur.res; cur = null; r(ok); };
  return {
    get active() { return !!cur; },
    get kind() { return cur ? cur.kind : null; },
    // update(t, dt) recebe o progresso linear 0..1; duração em segundos
    start(kind, dur, update) {
      finish(false);
      return new Promise((res) => { cur = { kind, s: performance.now(), d: Math.max(1, dur * 1000), update, res }; });
    },
    cancel() { finish(false); },
    step(now) {
      if (!cur) return; const c = cur; const t = Math.min(1, (now - c.s) / c.d);
      c.update(t);
      if (t >= 1 && cur === c) finish(true);
    },
  };
}

// Caminhada ao longo de um caminho 3D (pontos THREE.Vector3), com velocidade suave,
// olhar acompanhando a direção e virando para `endLook` no final.
export function walkAlong(anim, fp, applyFP, camera, pts, { speed = 1.1, endYaw = null, endPitch = -0.04, onProgress } = {}) {
  if (!pts || pts.length < 2) return Promise.resolve(true);
  const seg = []; let L = 0;
  for (let i = 1; i < pts.length; i++) { const d = pts[i].distanceTo(pts[i - 1]); seg.push(d); L += d; }
  if (L < 0.05) return Promise.resolve(true);
  const dur = Math.max(0.8, L / speed + 0.6);
  const y0 = fp.yaw, p0 = fp.pitch;
  const at = (s) => { // posição na distância s
    let acc = 0; for (let i = 0; i < seg.length; i++) { if (acc + seg[i] >= s || i === seg.length - 1) { const t = seg[i] ? (s - acc) / seg[i] : 0; return pts[i].clone().lerp(pts[i + 1], Math.min(1, Math.max(0, t))); } acc += seg[i]; } return pts[pts.length - 1].clone();
  };
  let yawS = y0;
  return anim.start('walk', dur, (t) => {
    const e = easeSine(t); const s = e * L;
    camera.position.copy(at(s));
    // direção de caminhada (olhar 0,9 m à frente)
    const ahead = at(Math.min(L, s + 0.9)); const d = ahead.sub(camera.position);
    let yawWalk = Math.hypot(d.x, d.z) > 0.05 ? Math.atan2(-d.x, -d.z) : yawS;
    // começo: sai da orientação atual; fim: vira para o alvo
    const kIn = Math.min(1, t / 0.18), kOut = endYaw == null ? 0 : Math.max(0, (t - 0.62) / 0.38);
    let target = unwrap(yawS, yawWalk);
    if (kOut > 0) target = target + (unwrap(target, endYaw) - target) * easeSine(kOut);
    yawS = yawS + (unwrap(yawS, target) - yawS) * (0.08 + 0.25 * kIn * (1 - kOut) + 0.4 * kOut);
    if (t === 1 && endYaw != null) yawS = endYaw;
    fp.yaw = yawS; fp.pitch = p0 + ((kOut > 0 ? endPitch : -0.03) - p0) * Math.min(1, t * 2.5);
    applyFP(); onProgress && onProgress(e);
  });
}

// Panorâmica suave para apresentar um ambiente (vai para um lado, para o outro e volta).
export function showcase(anim, fp, applyFP, { dur = 4.5, amp = 0.38, pitchAmp = 0.03 } = {}) {
  const y0 = fp.yaw, p0 = fp.pitch;
  return anim.start('pan', dur, (t) => {
    fp.yaw = y0 + Math.sin(t * Math.PI * 2) * amp * Math.sin(t * Math.PI);
    fp.pitch = p0 + Math.sin(t * Math.PI) * pitchAmp; applyFP();
  });
}
