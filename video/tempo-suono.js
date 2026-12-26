/**
 * Suoni fuori tempo (2026-12-26): nel TikTok finito ogni effetto deve attaccare nel secondo scritto in tempi.json.
 * Misura sul file, non sul programma che lo ha fatto: volume in tre bande ogni 5 ms, attacco = prima salita netta. Solo avvisi, non ferma niente.
 * Solo per i reel con il suono di suono.js: con la musica o la voce gli attacchi non si distinguono.
 *
 * Uso: node video/tempo-suono.js reel-tt-suono.mp4 reel-tt.tempi.json
 * Controlla quando parte un suono, non se e quello giusto. Si controllano gli effetti soli: niente altro a meno di VICINI secondi e lontano dai cambi di scena, dove il fruscio copre l attacco.
 */
'use strict';
const fs = require('fs');
const { execFileSync } = require('child_process');
const { leggi } = require('./suono.js');

const SOGLIA = 0.045;   // secondi: anticipo che si comincia a notare (ITU-R BT.1359), qui anche per il ritardo, dove ne bastano 125 (fissata prima della prova)
const SR = 16000, PASSO = 0.005, VICINI = 0.3, PRIMA_CAMBIO = 0.5, DOPO_CAMBIO = 0.3, CERCA = 0.25, SALITA_DB = 9, MINIMI = 3;
const CODE = { conferma: 0.25, battuta: 0.2, cuore: 0.2 };   // secondi in cui questi suoni hanno altri attacchi (accordo, piu tasti, secondo colpo)
const BANDE = [[180, 450], [450, 1000], [1000, 7000]];

const suono = file => { const b = execFileSync('ffmpeg', ['-v', 'error', '-i', file, '-map', '0:a:0', '-ac', '1', '-ar', String(SR), '-f', 'f32le', '-'], { maxBuffer: 1e8 }); return new Float32Array(b.buffer.slice(b.byteOffset, b.byteOffset + (b.length >> 2) * 4)); };
/** Passabanda a due stadi, somma delle energie ogni PASSO. */
function energia(x, [f1, f2]) {
  const tan = f => Math.tan(Math.PI * f / SR), stadio = (f, alto) => { const g = tan(f), k = Math.SQRT2, d = 1 / (1 + g * (g + k)); let a = 0, b = 0; return v => { const v1 = d * (a + g * (v - b)), v2 = b + g * v1; a = 2 * v1 - a; b = 2 * v2 - b; return alto ? v - k * v1 - v2 : v2; }; };
  const h = stadio(f1, true), h2 = stadio(f1, true), l = stadio(f2, false), l2 = stadio(f2, false), n = Math.round(SR * PASSO), o = new Float64Array(Math.floor(x.length / n));
  for (let i = 0; i < o.length * n; i++) { const y = l2(l(h2(h(x[i])))); o[Math.floor(i / n)] += y * y / n; }
  return o;
}
/** Salita in dB a ogni passo: i 20 ms dopo contro i 25 prima, somma delle bande (solo salite). */
function salite(x) {
  const B = BANDE.map(b => energia(x, b)), o = new Float64Array(B[0].length), media = (e, a, z) => { let s = 0; for (let i = a; i < z; i++) s += e[i] || 0; return s / (z - a); };
  for (let i = 5; i < o.length - 4; i++) B.forEach(e => { o[i] += Math.max(0, 10 * Math.log10((media(e, i, i + 4) + 1e-7) / (media(e, i - 5, i) + 1e-7))); });
  return o;
}
/** Effetti controllabili, e quanti restano fuori. */
function soli(T) {
  const tutti = T.eventi.concat(T.cuore.map(t => ({ t, tipo: 'cuore' }))).sort((a, b) => a.t - b.t), cambi = T.tagli.slice(0, -1);
  const v = tutti.filter((e, i) => (!i || e.t - tutti[i - 1].t >= Math.max(VICINI, CERCA + (CODE[tutti[i - 1].tipo] || 0))) && (i === tutti.length - 1 || tutti[i + 1].t - e.t >= VICINI) && !cambi.some(c => e.t > c - PRIMA_CAMBIO && e.t < c + DOPO_CAMBIO));
  return { v, saltati: tutti.length - v.length, quali: tutti.filter(e => !v.includes(e)).map(e => e.tipo + ' ' + e.t.toFixed(2)) };
}
/** Scarto dell attacco dal piano, in secondi (positivo = in ritardo); null se non si trova. */
function scarto(o, t) {
  const a = Math.max(5, Math.round((t - CERCA) / PASSO)), z = Math.min(o.length - 5, Math.round((t + CERCA) / PASSO));
  let max = 0; for (let i = a; i <= z; i++) max = Math.max(max, o[i]);
  if (max < SALITA_DB) return null;
  let i = a; while (o[i] < 0.6 * max) i++;   // prima salita netta: un accordo o piu tasti di fila hanno anche attacchi dopo
  while (i < z && o[i + 1] > o[i]) i++;
  return i * PASSO - t;
}
function controlla(o, T) {
  const { v, saltati, quali } = soli(T), righe = v.map(e => ({ t: e.t, tipo: e.tipo, s: scarto(o, e.t) })), letti = righe.filter(r => r.s !== null), avvisi = [];
  const ord = letti.map(r => r.s).sort((a, b) => a - b), mediana = ord.length ? (ord[(ord.length - 1) >> 1] + ord[ord.length >> 1]) / 2 : null, ms = x => (x > 0 ? '+' : '') + Math.round(x * 1000) + ' ms';
  if (v.length < MINIMI) avvisi.push('non controllabile: ' + v.length + ' suoni soli');
  else if (letti.length * 2 < v.length) avvisi.push('suoni non ritrovati: ' + (v.length - letti.length) + ' su ' + v.length);
  if (mediana !== null && Math.abs(mediana) > SOGLIA + 1e-9) avvisi.push('tutto l audio spostato: ' + ms(mediana));
  letti.filter(r => Math.abs(r.s) > SOGLIA + 1e-9).forEach(r => avvisi.push(r.tipo + ' a ' + r.t.toFixed(2) + ' s: ' + ms(r.s)));
  return { avvisi, righe, mediana, controllati: letti.length, soli: v.length, saltati, quali };
}
function main() {
  const [video, tempi] = process.argv.slice(2);
  try {
    const x = suono(video), T = leggi(JSON.parse(fs.readFileSync(tempi, 'utf8')), x.length / SR), r = controlla(salite(x), T), l = r.righe.filter(q => q.s !== null).map(q => Math.abs(q.s));
    r.avvisi.forEach(a => console.log('AVVISO suono fuori tempo: ' + a));
    console.log('tempo dei suoni: ' + (r.avvisi.length ? r.avvisi.length + ' avvisi' : 'ok') + ', controllati ' + r.controllati + ' su ' + r.soli + ' suoni soli, saltati ' + r.saltati + ' vicini ad altri o a un cambio' + (l.length ? ', scarto massimo ' + Math.round(Math.max(...l) * 1000) + ' ms' : ''));
    if (r.saltati) console.log('suoni non controllati: ' + r.quali.join(', '));
  } catch (e) { console.log('AVVISO tempo dei suoni non misurato: ' + String(e.message).slice(0, 120)); }   // mai un errore: per ora avvisa e basta
}
if (require.main === module) main();
module.exports = { SOGLIA, SR, suono, salite, soli, scarto, controlla };
