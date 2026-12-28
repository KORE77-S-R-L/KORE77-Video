/**
 * Controllo del video lungo finito: node lungo/controllo-video.js <video.mp4> (serve ffmpeg). Per ora avvisa e basta.
 * Due campioni al secondo in grigio 320x180. "Ferma" = fra un campione e il dopo cambia meno di FERMO_PX dei punti, oppure il cambio si spiega
 * con un piccolo zoom o spostamento di tutta l immagine: la foto che si allarga piano non e un movimento.
 * Taratura del 25/12: il video bocciato (una scheda ferma per capitolo) ha fino a 24 s fermi e il 36% del tempo oltre i 6 s; la scena nuova 4 s e 0%.
 * Limiti noti (audit, 25/12): una ripresa che si muove conta come movimento anche se non cambia nulla di quello che si legge (per quelle vale
 * il limite di controllo.js sulla scaletta); il contrasto e in grigio su tutto il quadro, quindi rosso su oro puo passare (lo vede il quadro per scena).
 */
'use strict';
const { spawnSync } = require('child_process');
const W = 320, H = 180, N = W * H, PASSO = 0.5;
const FERMO_PX = 0.002, SCARTO = 16, FERMO_MAX = 9, FERMO = 6, QUOTA_FERMA = 0.2, VUOTO_PX = 0.006, VUOTO_MAX = 1.5, CONTRASTO = 90;

const diversi = (b, i, j) => { let c = 0; for (let k = 0; k < N; k++) if (Math.abs(b[i * N + k] - b[j * N + k]) > SCARTO) c++; return c / N; };
/** Quota dei punti che restano diversi dopo aver tolto il miglior zoom o spostamento piccolo di tutta l immagine. */
function senzaCamera(b, i, j) {
  let meglio = 1;
  const prova = (z, dx, dy) => {
    let c = 0, n = 0;
    for (let y = 6; y < H - 6; y += 2) for (let x = 8; x < W - 8; x += 2) {
      const u = (x - W / 2) / z + W / 2 + dx, v = (y - H / 2) / z + H / 2 + dy, a = Math.floor(u), e = Math.floor(v);
      if (a < 0 || e < 0 || a >= W - 1 || e >= H - 1) continue;
      const p = u - a, q = v - e, o = i * N + e * W + a, s = (b[o] * (1 - p) + b[o + 1] * p) * (1 - q) + (b[o + W] * (1 - p) + b[o + W + 1] * p) * q;
      n++; if (Math.abs(s - b[j * N + y * W + x]) > SCARTO) c++;
    }
    meglio = Math.min(meglio, c / n);
  };
  for (const z of [0.98, 0.985, 0.99, 0.995, 0.9975, 1.0025, 1.005, 1.01, 1.015, 1.02]) prova(z, 0, 0);
  for (const d of [-3, -2, -1, -0.5, 0.5, 1, 2, 3]) { prova(1, d, 0); prova(1, 0, d); }
  return meglio;
}
/** Un quadro: quota di punti diversi dal colore di fondo piu diffuso, distanza fra i toni scuri e chiari di cio che si legge. */
function quadro(b, i) {
  const h = new Uint32Array(256); for (let k = 0; k < N; k++) h[b[i * N + k]]++;
  let m = 0; for (let v = 1; v < 256; v++) if (h[v] > h[m]) m = v;
  let pieni = 0, d = 255, c = 0; for (let v = 0; v < 256; v++) if (Math.abs(v - m) > SCARTO) pieni += h[v];
  for (; d > 0; d--) { c += (h[m + d] || 0) + (h[m - d] || 0); if (c > N * 0.004) break; }   // il tono piu lontano dal fondo che copre almeno lo 0,4% del quadro
  return { pieno: pieni / N, stacco: d };
}
/** fine: secondi in coda da non contare (marchio e cuore). */
function misura(b, fine) {
  const n = Math.max(0, Math.floor(b.length / N) - Math.round((fine || 0) / PASSO)), ko = [], tratti = [];
  let g = 0, da = 0, finti = 0;
  const chiudi = t => { if (g > FERMO) tratti.push([da, t]); g = 0; };
  for (let i = 1; i < n; i++) {
    const d = diversi(b, i - 1, i); let ferma = d < FERMO_PX;
    if (!ferma && d < 0.5 && senzaCamera(b, i - 1, i) < Math.max(FERMO_PX, d * 0.12)) { ferma = true; finti++; }
    if (ferma) { if (!g) da = (i - 1) * PASSO; g += PASSO; } else chiudi((i - 1) * PASSO);
  }
  chiudi((n - 1) * PASSO);
  const dur = n * PASSO, oltre = tratti.reduce((q, t) => q + t[1] - t[0] - FERMO, 0), lungo = tratti.filter(t => t[1] - t[0] > FERMO_MAX);
  lungo.forEach(t => ko.push(`ferma ${(t[1] - t[0]).toFixed(1)} s da ${t[0].toFixed(1)}`));
  if (oltre / dur > QUOTA_FERMA) ko.push(`ferma per il ${Math.round(oltre / dur * 100)}% del tempo`);
  let v = 0, basso = 0; const vuoti = [];
  for (let i = 0; i < n; i++) { const q = quadro(b, i); if (q.pieno < VUOTO_PX) v += PASSO; else { if (v > VUOTO_MAX) vuoti.push([i * PASSO - v, v]); v = 0; if (q.stacco < CONTRASTO) basso++; } }
  if (v > VUOTO_MAX) vuoti.push([n * PASSO - v, v]);
  vuoti.forEach(x => ko.push(`quadro vuoto per ${x[1].toFixed(1)} s da ${x[0].toFixed(1)}`));
  if (basso / n > 0.05) ko.push(`poco contrasto nel ${Math.round(basso / n * 100)}% dei quadri`);
  return { ko, misure: { durata: dur, fermoMax: tratti.reduce((q, t) => Math.max(q, t[1] - t[0]), 0), quotaFerma: Math.round(oltre / dur * 100) / 100, movimentiFinti: finti, vuoti: vuoti.length, pocoContrasto: Math.round(basso / n * 100) / 100 } };
}
module.exports = { misura, quadro, N, VUOTO_PX };

if (require.main === module) {
  if (process.argv[2] === '--prova') {
    // quadri inventati: fondo chiaro, blocchi scuri; ogni regola provata rossa
    const crea = (s, f) => { const b = Buffer.alloc(s / PASSO * N); for (let i = 0; i < s / PASSO; i++) for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) b[i * N + y * W + x] = f(x, y, i * PASSO); return b; };
    const blocco = (x, y, a, e) => x > a && x < a + 40 && y > e && y < e + 24, buona = (x, y, t) => (blocco(x, y, 20 + 60 * (Math.floor(t / 3) % 4), 30 + 40 * (Math.floor(t / 12) % 3)) ? 40 : 236);
    const foto = (x, y) => 128 + 70 * Math.sin(x / 9) * Math.cos(y / 7) + 40 * Math.sin((x + y) / 17);
    const prove = [
      ['un cambio ogni 3 s', buona, null],
      ['ferma 20 s', (x, y) => (blocco(x, y, 80, 60) ? 40 : 236), /ferma \d+\.\d s/],
      ['zoom lento su una foto ferma', (x, y, t) => { const z = 1 + t * 0.004; return foto((x - 160) / z + 160, (y - 90) / z + 90); }, /ferma \d+\.\d s/],
      ['foto che scorre piano', (x, y, t) => foto(x + t, y), /ferma \d+\.\d s/],
      ['quadro vuoto 3 s', (x, y, t) => (t >= 9 && t < 12 ? 236 : buona(x, y, t)), /vuoto per 3\.0 s da 9\.0/],
      ['scritte poco leggibili', (x, y, t) => (buona(x, y, t) === 40 ? 200 : 236), /poco contrasto/]
    ];
    let ko = 0; prove.forEach(([n, f, atteso]) => { const e = misura(crea(24, f)), ok = atteso ? e.ko.some(x => atteso.test(x)) : !e.ko.length; if (!ok) ko++; console.log((ok ? 'ok  ' : 'KO  ') + n + (ok ? '' : ': ' + JSON.stringify(e))); });
    process.exit(ko ? 1 : 0);
  }
  const r = spawnSync(process.env.FFMPEG || 'ffmpeg', ['-nostdin', '-v', 'error', '-i', process.argv[2], '-an', '-vf', `fps=${1 / PASSO},scale=${W}:${H},format=gray`, '-f', 'rawvideo', '-'], { maxBuffer: 1 << 28 });
  if (r.status !== 0 || r.stdout.length < N * 4) { console.error('video non letto'); process.exit(3); }
  const e = misura(r.stdout, 4); console.log(JSON.stringify(e, null, 1)); process.exit(e.ko.length ? 2 : 0);
}
