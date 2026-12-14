// Tour guiado: visita conduzida como um corretor faria.
// Estados: idle → playing ⇄ paused → idle. Cada etapa = caminhar até o ambiente (pela rota a pé,
// sem atravessar paredes/móveis, subindo a escada no duplex) + panorâmica com legenda.
// Pausar/encerrar cancelam a animação na hora; continuar retoma da etapa atual a partir de onde o visitante está.

export function createTour({ getStops, intro, walkTo, present, caption, hideCaption, cancelMotion, onState }) {
  let state = 'idle', i = 0, stops = [], gen = 0, introDone = false;
  const emit = () => onState && onState(state, i, stops.length);
  async function run() {
    const g = ++gen; state = 'playing'; emit();
    if (!introDone) { introDone = true; await intro(); if (g !== gen) return; }
    while (i < stops.length) {
      const s = stops[i];
      caption(s.name, s.desc, i + 1, stops.length);
      const walked = await walkTo(s); if (g !== gen) return; if (!walked) { pause(); return; }
      const shown = await present(s); if (g !== gen) return; if (!shown) { pause(); return; }
      i++; emit();
    }
    state = 'idle'; i = 0; introDone = false; emit();
    caption('Fim da visita', 'Escolha um ambiente na lista ou volte ao edifício.', null, null);
    setTimeout(() => { if (state === 'idle') hideCaption(); }, 3500);
  }
  function pause() { if (state !== 'playing') return; gen++; state = 'paused'; cancelMotion(); emit(); }
  return {
    get state() { return state; }, get index() { return i; }, get total() { return stops.length; },
    start() { gen++; cancelMotion(); stops = getStops(); i = 0; introDone = false; run(); },
    pause,
    resume() { if (state === 'paused') run(); },
    stop() { if (state === 'idle') return; gen++; state = 'idle'; i = 0; introDone = false; cancelMotion(); hideCaption(); emit(); },
  };
}
