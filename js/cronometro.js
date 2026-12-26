// Contagem pelo relógio, não por tiques: continua certa se a tela apagar.
let audio, laco, trava;
export let somLigado = true;
export const definirSom = (v) => { somLigado = v; };
let vibraLigado = true;
export const definirVibracao = (v) => { vibraLigado = v; };
export const vibrar = (padrao = [250, 120, 250]) => { if (vibraLigado) navigator.vibrate?.(padrao); };

// O navegador só libera som depois de um toque.
export function liberarSom() {
  try {
    audio ??= new (window.AudioContext || window.webkitAudioContext)();
    if (audio.state !== 'running') audio.resume().catch(() => {});
  } catch { /* aparelho sem áudio */ }
}

export function bipe(freq = 660, dur = 0.12, quando = 0) {
  if (!somLigado || !audio) return;
  const t = audio.currentTime + quando, o = audio.createOscillator(), g = audio.createGain();
  o.type = 'triangle'; o.frequency.value = freq;
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(0.6, t + 0.015);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(audio.destination); o.start(t); o.stop(t + dur + 0.02);
}
export const somFim = () => { bipe(660, 0.18); bipe(880, 0.18, 0.2); bipe(1100, 0.35, 0.4); vibrar(); };

export function parar() { clearInterval(laco); laco = null; }

export function contar(fim, aoMudar, aoTerminar) {
  parar();
  let antes = null;
  const passo = () => {
    const resta = Math.max(0, Math.ceil((fim - Date.now()) / 1000));
    if (resta !== antes) {
      if (antes !== null && resta > 0 && resta <= 3) bipe();
      antes = resta; aoMudar(resta);
    }
    if (resta <= 0) { parar(); aoTerminar(); }
  };
  laco = setInterval(passo, 200);
  passo();
}

export const relogio = (s) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;

export async function manterTelaAcesa(ligar) {
  try {
    if (ligar && !trava && document.visibilityState === 'visible') {
      trava = await navigator.wakeLock?.request('screen');
      trava?.addEventListener('release', () => { trava = null; });
    } else if (!ligar && trava) { await trava.release(); trava = null; }
  } catch { trava = null; }
}
