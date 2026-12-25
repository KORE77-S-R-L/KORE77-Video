/**
 * Eventi delle scene per il suono (video/suono.js): { t, tipo }, t in secondi dall inizio del video sul primo fotogramma in cui l elemento si
 * vede, non quando parte l animazione. Si calcola dalla curva: soglie tarate il 2026-12-25 sui tre reel misurati a mano.
 */
'use strict';
const TIPI = ['battuta', 'messaggio', 'conferma', 'errore', 'spostamento', 'comparsa'];
const FPS = 30;
const back = k => p => 1 + (k + 1) * Math.pow(p - 1, 3) + k * Math.pow(p - 1, 2);
const pot = (n, come) => p => come === 'in' ? Math.pow(p, n) : come === 'inOut' ? (p < 0.5 ? Math.pow(2 * p, n) / 2 : 1 - Math.pow(2 * (1 - p), n) / 2) : 1 - Math.pow(1 - p, n);
// le stesse curve di GSAP: power1 quadratica, power2 cubica, power3 quarta
function curva(e) {
  let m;
  if (e === 'none') return p => p;
  if ((m = /^power([1-4])\.(in|out|inOut)$/.exec(e || 'power1.out'))) return pot(Number(m[1]) + 1, m[2]);
  if ((m = /^back\.out\(([\d.]+)\)$/.exec(e))) return back(Number(m[1]));
  if (e === 'bounce.out') return p => (p < 1 / 2.75 ? 7.5625 * p * p : p < 2 / 2.75 ? 7.5625 * Math.pow(p - 1.5 / 2.75, 2) + 0.75 : p < 2.5 / 2.75 ? 7.5625 * Math.pow(p - 2.25 / 2.75, 2) + 0.9375 : 7.5625 * Math.pow(p - 2.625 / 2.75, 2) + 0.984375);
  throw new Error('curva sconosciuta: ' + e);
}
/** Secondo in cui l animazione m = { da, al, t } si vede. */
function visto(m) {
  const f = curva(m.al.ease), d = m.al.duration == null ? 0.5 : m.al.duration, o = m.al.opacity, moto = Object.keys(m.al).some(k => /^(x|y|yPercent|scale|scaleX|rotation|clipPath)$/.test(k));
  const soglia = o > 0 && !(m.da && m.da.opacity > 0) ? Math.min(1, 0.15 / o) : m.al.clipPath ? 0.005 : moto ? 0.04 : 0.25;   // opacita, tendina, movimento, colore
  let p = 0; while (p < 1 && f(p) < soglia) p += 0.005;
  return m.t + p * d;
}
/** Eventi in ordine, sul fotogramma, solo dentro la scena [a, a + D). */
const ordina = (ev, a, D) => ev.filter(e => e.t >= 0 && e.t < D).map(e => ({ t: Math.round(Math.ceil((a + e.t) * FPS - 1e-6) / FPS * 1000) / 1000, tipo: e.tipo })).sort((x, y) => x.t - y.t);
module.exports = { TIPI, visto, ordina };
