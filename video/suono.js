/**
 * Suono dei reel per TikTok (2026-12-25): effetti e accordi generati qui, a tempo con le scene, al posto della musica.
 * Nessun campione, nessun brano e nessun file di terzi: solo sinusoidi, onde e rumore calcolati da questo script.
 *
 * Uso: node video/suono.js reel-tt.mp4 reel-tt.tempi.json reel-tt-suono.mp4
 *   tempi.json (video/hf-reel.js): { dur, tagli: [s], cuore: [s], titolo: s, eventi: [{ t, tipo }] }
 *   tipi: battuta, messaggio, conferma, errore, spostamento, comparsa; t = primo fotogramma in cui l elemento si vede.
 *   Senza eventi bastano tagli, titolo e cuore. Senza tempi validi il file non si crea: i tempi non si inventano.
 *
 * L immagine si copia senza ricodificarla e l audio di partenza non entra mai nel file nuovo. Prima di lasciare il file lo script
 * misura l audio finito: volume, dinamica e picco (MISURE) e quanto ogni effetto si stacca dal fondo. Prova alcuni equilibri tra
 * effetti e fondo e, se nessuno va bene, esce con errore e senza file: K-Hub avvisa e su TikTok quel reel non esce.
 *
 * Stile approvato (2026-12-26): il si di Dino vale per i tre reel ascoltati il 25/12 e per i prossimi nello stesso stile. Volume,
 * dinamica, picco e toni devono restare nei valori di quei tre (MISURE, BANDE); strumenti, accordi e parametri non possono cambiare
 * (IMPRONTA). Se la dinamica e fuori, una sola correzione piano dei livelli, effetti e fondo insieme, fra -1,5 e +1,5 dB. Se poi resta
 * fuori solo un tono, una sola correzione larga e dolce, uguale per effetti e fondo, quanto basta a rientrare (TIMBRO: al massimo 2 dB
 * sugli alti, 1,5 su medi e bassi). Se la tonalita e gli accordi di sempre non passano senza correggere i toni si
 * provano altre quattro combinazioni dello stesso elenco, in ordine fisso: ci si ferma alla prima con i toni giusti, se no vince quella corretta di meno. I limiti non si allargano mai. Questi valori dicono che il suono e simile a quelli approvati, non che sia bello.
 *
 * Scala del volume (2027-01-02, scelta di Dino: volume come gli altri canali, -14 LUFS, senza perdere reel). Il suono si sceglie come
 * sempre a -18 (MISURE): equilibrio, correzioni, tonalita e accordi sono quelli di prima, e se a -18 non passa non esce. Solo sul
 * suono scelto si riapplica il guadagno, senza rifare il mix, a -14, poi -15, -16 e -17 (SCALA_VOLUME): si tiene il volume piu alto
 * il cui file, dopo la codifica AAC, sta in tutti i limiti approvati (dinamica, picco, toni, stacco; il volume entro 1 LU dal gradino).
 * Se nessun gradino passa resta il file a -18 di sempre. A -14 il limite morbido dei picchi di mescola() lavora di piu e in qualche
 * reel la codifica AAC porta un effetto oltre il picco ammesso (visto fino a +3,3 dB): per questo la scala. L esito dice il volume tenuto.
 */
'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');
const crypto = require('crypto');
const { execFileSync, spawnSync } = require('child_process');

const SR = 48000, TAU = 2 * Math.PI;
const MISURE = { lufs: -18, lufsMin: -19, lufsMax: -17, lra: 4.2, lraMax: 4.8, picco: -1, stacco: 12 };   // stacco: dB dell effetto sul fondo, sopra 200 Hz (telefono)
const BANDE = [['bassi', 'lowpass=f=250', -25.4, -25.1], ['medi', 'highpass=f=250,lowpass=f=2000', -23.5, -23.4], ['alti', 'highpass=f=2000', -36.8, -36.5]], BANDA_OLTRE = 0.5;   // dB medi dei tre approvati, minimo e massimo, a -18 LUFS
const LIVELLI = { meta: 4.5, forza: 1.5, tetto: 1.5, liscio: 0.8 };   // correzione della dinamica: valore a cui si punta, spinta, dB massimi, secondi
const TIMBRO = { margine: 0.15, tetto: [1.5, 1.5, 2], freq: [250, 700, 1000], q: 0.7 };   // correzione dei toni (audit, 26/12): bassi, medi, alti
const SCALA_VOLUME = [-14, -15, -16, -17];   // LUFS provati, dal piu alto, sul suono gia scelto a MISURE.lufs: il primo (-14) e il volume degli altri canali (rifinitura.js)
const IMPRONTA = '8c0c1f51a8676ccc';   // strumenti, accordi e parametri approvati (26/12: errore "Nota che scende", scelta di Dino): si cambia solo dopo un nuovo si di Dino sul suono
const EQUILIBRI = [[1.6, 1], [2, 1], [1.3, 1], [2.5, 1], [3.2, 1]];   // effetti e fondo, dal preferito
const SOLO_NOSTRO = 0.995;   // l audio del file finito deve coincidere con quello generato (codifica a parte)
const PRESENZE = [0, 0.4, 0.8];   // quanto il fondo e gia presente all inizio: si alza solo se il salto col finale e troppo grande
const TIPI = ['errore', 'conferma', 'messaggio', 'spostamento', 'comparsa', 'battuta'];   // dal piu importante: se due cadono insieme suona il primo
const INSIEME = 0.1, EVENTI_MAX = 80, GUASTO_OGNI = 1.2, RAFFICA = 0.36;
const LAM = [45, 52, 57, 60, 64], FA = [41, 53, 57, 60, 67], REM = [50, 53, 57, 62, 69], SOL = [43, 55, 59, 62, 67];
const GIRI = [[LAM, FA, REM, SOL], [LAM, REM, FA, SOL], [REM, LAM, FA, SOL]];   // accordi delle scene: anche questi cambiano da un reel all altro
const PIENO_ACC = [48, 55, 60, 64, 67, 74], FINE_ACC = [48, 55, 60, 67, 72, 76];
const TENTATIVI = 5;   // tonalita e accordi provati, sempre dall elenco chiuso di TONI e GIRI
const SCALA = [60, 62, 64, 67, 69, 72, 74, 76], SALITA = [60, 64, 67, 72];
const TONI = [0, 2, -2, 3];   // tonalita diversa da un reel all altro, sempre la stessa per lo stesso reel

const hz = m => 440 * Math.pow(2, (m - 69) / 12), cl = (x, a, b) => Math.max(a, Math.min(b, x)), sm = x => { x = cl(x, 0, 1); return x * x * (3 - 2 * x); };
const num = x => typeof x === 'number' && Number.isFinite(x);
function rnd(s) { s = s >>> 0 || 1; return () => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 2147483648 - 1; }; }
/** Filtro a stato variabile: lp e bp. */
function svf() { let a = 0, b = 0; return (x, f, q) => { const g = Math.tan(Math.PI * Math.min(f, 20000) / SR), k = 1 / q, d = 1 / (1 + g * (g + k)), v1 = d * (a + g * (x - b)), v2 = b + g * v1; a = 2 * v1 - a; b = 2 * v2 - b; return { lp: v2, bp: v1 * k }; }; }

/** Tempi controllati e in ordine; errore se tagli mancanti o fuori dal video. */
function leggi(j, dur) {
  if (!j || !Array.isArray(j.tagli) || !num(dur) || dur < 5 || dur > 90) throw new Error('tempi o durata non validi');
  const tagli = j.tagli.slice();
  if (tagli.length < 2 || !tagli.every((t, i) => num(t) && t > 0 && t < dur && (!i || t > tagli[i - 1]))) throw new Error('tagli non validi');
  if (num(j.dur) && Math.abs(j.dur - dur) > 0.3) throw new Error('i tempi sono di un altro video');
  const cuore = (Array.isArray(j.cuore) ? j.cuore : []).filter(t => num(t) && t > 0 && t < dur - 0.3);
  return { dur, tagli, cuore, titolo: num(j.titolo) && j.titolo >= 0 && j.titolo < tagli[0] ? j.titolo : null, eventi: riduci(j.eventi, dur) };
}
/** Eventi validi in ordine di tempo; se due cadono insieme resta il piu importante. Le battute fitte restano tutte. */
function riduci(eventi, dur) {
  const v = (Array.isArray(eventi) ? eventi : []).filter(e => e && TIPI.indexOf(e.tipo) >= 0 && num(e.t) && e.t >= 0 && e.t < dur - 0.3)
    .map((e, i) => ({ t: e.t, tipo: e.tipo, i })).sort((a, b) => a.t - b.t || a.i - b.i), out = [];
  v.forEach(e => {
    const p = out[out.length - 1];
    if (!p || e.t - p.t >= INSIEME - 1e-6) { out.push(e); return; }
    if (TIPI.indexOf(e.tipo) < TIPI.indexOf(p.tipo)) out[out.length - 1] = e;
  });
  return out.slice(0, EVENTI_MAX).map(e => ({ t: e.t, tipo: e.tipo }));
}
/** Momento in cui il problema si risolve: l ultima conferma dal terzo taglio in poi senza errori dopo, altrimenti la domanda finale. */
function risolto(T) {
  const chiusura = T.tagli[T.tagli.length - 2], da = T.tagli[Math.max(0, T.tagli.length - 3)];
  const s = T.eventi.filter(e => e.t >= da && e.t < chiusura && (e.tipo === 'conferma' || e.tipo === 'errore')), u = s[s.length - 1];
  return u && u.tipo === 'conferma' ? u.t : chiusura;
}
/** Numero che dipende dal reel (tempi e immagine): stesso reel, stesso suono; reel diverso, tonalita e accordi diversi. */
function impronta(T, chi) { let h = 2166136261; JSON.stringify([T.dur, T.tagli, T.eventi, chi || '']).split('').forEach(c => { h = Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0; }); return h; }

/** Semi per componi, in ordine fisso: quello di sempre e poi le combinazioni diverse di tonalita e accordi, dallo stesso elenco chiuso. */
function semi(T, chi) {
  const visti = {}, o = [];
  for (let i = 0; i < 400 && o.length < TENTATIVI; i++) { const s = i ? chi + '#' + i : chi, H = impronta(T, s), k = H % TONI.length + '/' + (H >>> 8) % GIRI.length; if (!visti[k]) { visti[k] = true; o.push(s); } }
  return o;
}
/** Le due tracce: effetti e fondo (stereo), con i tempi in cui ogni effetto deve sentirsi. */
function componi(T, chi, reg) {
  const presenza = (reg && reg.presenza) || 0, piano = (reg && reg.piano) || [];   // piano: secondi degli effetti deboli, dove il fondo scende un attimo
  const N = Math.round(SR * T.dur), st = () => [new Float32Array(N), new Float32Array(N)];
  const secco = st(), fondo = st(), riv = st(), rivF = st(), attesi = [], H = impronta(T, chi), tono = TONI[H % TONI.length], GIRO = GIRI[(H >>> 8) % GIRI.length], R = rnd(H | 1);
  let seme = 11;
  const lati = pan => [Math.cos((pan + 1) * Math.PI / 4), Math.sin((pan + 1) * Math.PI / 4)];
  const fx = (t0, dur, pan, g, invio, fn) => { const o = Math.round(t0 * SR), n = Math.round(dur * SR), [l, r] = lati(pan);
    for (let i = 0; i < n && o + i < N; i++) { const v = g * fn(i / SR); if (o + i < 0) continue; secco[0][o + i] += v * l; secco[1][o + i] += v * r; riv[0][o + i] += v * l * invio; riv[1][o + i] += v * r * invio; } };
  const env = (x, a, d) => Math.min(1, x * a) * Math.exp(-x * d);
  // strumenti
  const tasto = (t, p) => { const r = rnd(seme += 7), f = svf(), g = svf(), c = 2100 + 700 * R(), b = 520 + 90 * R();
    fx(t, 0.06, p, 0.30 + 0.05 * R(), 0.10, x => { const n = r(); return 1.8 * f(n, c, 1.2).bp * Math.exp(-x * 170) + 1.6 * g(n, b, 2.2).bp * Math.exp(-x * 80); }); };
  const pop = (t, p, m, g) => fx(t, 0.30, p, g, 0.30, x => { const f = hz(m + tono) * (1 + 0.35 * Math.exp(-x * 70)); return (Math.sin(TAU * f * x) + 0.35 * Math.sin(2 * TAU * f * x) * Math.exp(-x * 14)) * env(x, 500, 17); });
  const nota = (t, m, g, p) => fx(t, 1.6, p, g, 0.55, x => { const f = TAU * hz(m + tono) * x; return (Math.sin(f) + 0.30 * Math.sin(2 * f) * Math.exp(-x * 5) + 0.10 * Math.sin(3 * f) * Math.exp(-x * 11)) * env(x, 260, 3.6); });
  // guasto: "Nota che scende", scelta da Dino il 26/12: una nota sola che scivola giu, con un filo d aria e attacco in 45 millesimi
  const guasto = (t, g) => { const r = rnd(seme += 5), f = svf(); let a = 0;
    fx(t, 1.0, 0, 0.75 * g, 0.5, x => { a += hz(64 + tono - 3 * sm(x / 0.4)) / SR; const p = TAU * a;
      return (Math.sin(p) + 0.28 * Math.sin(2 * p) * Math.exp(-x * 5) + 0.35 * f(r(), 900 * Math.exp(-x * 2.5) + 300, 0.7).bp * Math.exp(-x * 9)) * sm(x / 0.045) * Math.exp(-x * 4.2); }); };
  const graffio = (t, g) => fx(t, 0.26, 0.2, g, 0.18, x => { const f = TAU * (740 - 900 * x) * x; return (Math.sin(f) + 0.4 * Math.sin(2 * f)) * Math.min(1, x * 400) * Math.sin(Math.PI * cl(0.35 + 0.65 * x / 0.26, 0, 1)); });
  const cambio = (t, g) => { const r = rnd(seme += 3), f = svf(); fx(t - 0.36, 0.56, 0, g, 0.25, x => { const u = x / 0.56, e = u < 0.643 ? Math.pow(u / 0.643, 2.4) : Math.pow(Math.max(0, 1 - (u - 0.643) / 0.357), 1.7); return 2.4 * f(r(), 420 + 1500 * Math.pow(Math.min(1, u / 0.643), 1.6), 0.9).bp * e; }); };
  const colpo = (t, g) => fx(t, 0.7, 0, g, 0.22, x => (0.7 * Math.sin(TAU * (56 + 55 * Math.exp(-x * 22)) * x) + 0.75 * Math.sin(TAU * 220 * (1 + 0.25 * Math.exp(-x * 40)) * x) * Math.exp(-x * 6) + 0.35 * Math.sin(TAU * 440 * x) * Math.exp(-x * 14)) * env(x, 500, 6.5));
  const vuoto = sm(1 - T.eventi.length / 8);   // poche azioni a schermo: fondo piu presente e qualche nota in piu, se no il reel sembra muto
  const accordo = t => [60, 67, 72, 76].forEach((m, j) => nota(t + j * 0.07, m, 0.20 * (1 - 0.1 * vuoto), -0.3 + 0.2 * j));

  // cambi di scena: il finale ha solo le sue note
  const fine = T.tagli[T.tagli.length - 1], cambi = T.tagli.slice(0, -1), chiusura = cambi[cambi.length - 1], pieno = risolto(T), rotti = [];
  cambi.forEach(t => { const u = t === chiusura; cambio(t, u ? 0.13 : 0.20); colpo(t, u ? 0.22 : 0.30); });
  // eventi delle scene
  const E = T.eventi, scena = t => cambi.filter(c => c <= t + 0.05).length, conta = {};
  const passo = (t, k) => { const s = scena(t) + k; conta[s] = (conta[s] || 0) + 1; return conta[s] - 1; };
  E.forEach((e, i) => {
    const t = e.t, prima = i ? t - E[i - 1].t : 9, dopo = i < E.length - 1 ? E[i + 1].t - t : 9;
    attesi.push(e);
    if (e.tipo === 'battuta') {
      const n = passo(t, 'b');   // una riga scritta sono piu tasti; battute gia fitte: un tasto con una nota leggera che sale
      if (dopo > 0.2 && prima > 0.2) for (let q = 0; q < Math.min(4, Math.floor(dopo / 0.06)); q++) tasto(t + q * 0.058 + (q ? 0.007 * R() : 0), -0.25 + 0.14 * q);
      else { const p = cl(-0.5 + n / 13, -0.5, 0.5); tasto(t, p); pop(t, p, 52 + n % 7, 0.10 + 0.008 * Math.min(n, 12)); }
    } else if (e.tipo === 'messaggio') { const n = passo(t, 'm'); pop(t, n % 2 ? -0.3 : 0.3, n % 2 ? 67 : 72, 0.32); }
    else if (e.tipo === 'comparsa') {   // raffica di comparse: dalla terza di fila piu leggere, come nel reel AI fatto a mano
      const n = passo(t, 'c'), fitta = x => x > 0 && E[x].tipo === 'comparsa' && E[x - 1].tipo === 'comparsa' && E[x].t - E[x - 1].t < RAFFICA;
      pop(t, n % 2 ? 0.3 : -0.3, SCALA[n % SCALA.length], fitta(i) && fitta(i - 1) ? 0.14 : 0.28);
    }
    else if (e.tipo === 'spostamento') graffio(t, 0.16);
    else if (e.tipo === 'errore') { const u = rotti[rotti.length - 1]; if (u !== undefined && t - u < GUASTO_OGNI) { guasto(t, 0.36); return; } guasto(t, rotti.length ? 0.50 : 0.60); rotti.push(t); }
    else if (t === pieno) accordo(t);
    else { const m = SALITA[passo(t, 'k') % SALITA.length]; pop(t, 0.2, m, 0.30); nota(t, m, 0.14, -0.1); nota(t + 0.09, m + 7, 0.12, 0.2); }
  });
  if (!E.length && T.titolo !== null) { nota(T.titolo, 64, 0.20, -0.3); nota(T.titolo + 0.11, 69, 0.18, 0); nota(T.titolo + 0.22, 76, 0.18, 0.3); attesi.push({ t: T.titolo, tipo: 'titolo' }); }
  if (pieno === chiusura) accordo(chiusura + 0.05);
  nota(Math.min(fine + 0.55, T.dur - 1), 72, 0.13, -0.2); nota(Math.min(fine + 0.65, T.dur - 0.9), 79, 0.11, 0.2);
  T.cuore.forEach((t, j) => { colpo(t, j ? 0.24 : 0.30); colpo(t + 0.16, j ? 0.13 : 0.17); attesi.push({ t, tipo: 'cuore' }); });

  // fondo: un accordo lento per scena, senza battito, che si apre quando il problema si risolve
  const conf = [0].concat(cambi.filter(t => t < pieno - 0.5)), tratti = conf.map((a, i) => [a, i + 1 < conf.length ? conf[i + 1] : pieno, GIRO[i % GIRO.length]]).concat([[pieno, fine + 0.5, PIENO_ACC], [fine + 0.5, T.dur + 3, FINE_ACC]]);
  const P = conf.map((a, i) => [a, [0.22, 0.34, 0.42, 0.38][Math.min(i, 3)]]).map(([a, x]) => [a, x + (0.62 - x) * Math.max(vuoto, presenza)]).concat([[pieno - 0.3, 0.45 + 0.2 * Math.max(vuoto, presenza)], [pieno + 0.9, 1], [fine + 0.5, 0.9], [T.dur, 0.6]]).filter((p, i, l) => !i || p[0] > l[i - 1][0]);
  const apre = t => { for (let i = 1; i < P.length; i++) if (t <= P[i][0]) return P[i - 1][1] + (P[i][1] - P[i - 1][1]) * sm((t - P[i - 1][0]) / (P[i][0] - P[i - 1][0])); return 0.6; };
  // senza azioni da seguire: note dell accordo della scena, una alla volta, lontane dai cambi (non fingono di seguire l immagine)
  if (vuoto > 0.5) tratti.slice(0, conf.length).forEach(([a, z, note], q) => { for (let t = a + (q ? 1.1 : 1.6), n = 0; t < z - 0.7; t += 0.8, n++) nota(t, note[1 + [0, 2, 3, 1][n % 4]] + 12, [0.045, 0.075, 0.11, 0.075][Math.min(q, 3)] * vuoto, n % 2 ? 0.3 : -0.3); });
  tratti.forEach(([a, z, note], q) => note.forEach((m, j) => { for (let v = 0; v < 3; v++) {
    const f = hz(m + tono) * Math.pow(2, (v - 1) * 6 / 1200), [l, r] = lati(cl((v - 1) * 0.8 + (j % 2 ? 0.2 : -0.2), -1, 1)), flt = svf(), i1 = Math.min(N, Math.round((z + 0.8) * SR));
    let ph = Math.abs(R());
    for (let i = Math.max(0, Math.round((a - 0.2) * SR)); i < i1; i++) { const t = i / SR; ph += f / SR; if (ph >= 1) ph--;
      const e = (q ? sm((t - a + 0.2) / 0.9) : 1) * (1 - sm((t - z) / 0.8)), u = (ph < 0.5 ? 4 * ph - 1 : 3 - 4 * ph) * 0.7 + (2 * ph - 1) * 0.3;
      const s = flt(u, 560 + 700 * apre(t) + 160 * Math.sin(TAU * 0.07 * t + j * 1.3 + v), 0.7).lp * (j ? 0.05 : 0.055) * e; fondo[0][i] += s * l; fondo[1][i] += s * r; } } }));
  // il fondo scende prima di ogni guasto e di ogni taglio, poi risale piano
  const giu = cambi.map(t => [t, 0.55]).concat(rotti.map(t => [t, 0.75]));
  for (let i = 0; i < N; i++) { const t = i / SR; let k = apre(t); giu.forEach(([a, q]) => { if (t > a - 0.45 && t < a + 3) k *= 1 - q * (t < a ? sm((t - a + 0.45) / 0.4) : Math.exp(-(t - a) * 1.6)); });
    let g = 0; piano.forEach(a => { if (t > a - 0.3 && t < a + 1.5) g = Math.max(g, t < a ? sm((t - a + 0.3) / 0.25) : Math.exp(-Math.max(0, t - a - 0.1) * 3)); }); k *= 1 - 0.6 * g;
    for (let c = 0; c < 2; c++) { fondo[c][i] *= k; rivF[c][i] = fondo[c][i] * 0.35; } }
  riverbero(riv, secco); riverbero(rivF, fondo);
  return { effetti: secco, fondo, attesi, pieno, rotti, tono, giro: GIRI.indexOf(GIRO) };
}
function riverbero(inp, dst) {
  const d = [1523, 1879, 2131, 2477, 2791, 3163, 3527, 3907], b = d.map(n => new Float32Array(n)), p = d.map(() => 0), lp = d.map(() => 0), g = d.map(n => Math.pow(10, -3 * n / SR / 1.7)), N = inp[0].length;
  for (let i = 0; i < N; i++) {
    const o = d.map((n, k) => (lp[k] += 0.42 * (b[k][p[k]] - lp[k]))), h = o.slice();
    for (let s = 1; s < 8; s *= 2) for (let a = 0; a < 8; a += 2 * s) for (let q = a; q < a + s; q++) { const x = h[q], y = h[q + s]; h[q] = x + y; h[q + s] = x - y; }
    for (let k = 0; k < 8; k++) { b[k][p[k]] = h[k] * 0.35355 * g[k] + (k % 2 ? inp[1][i] : inp[0][i]) * 0.5; if (++p[k] >= d[k]) p[k] = 0; }
    dst[0][i] += (o[0] + o[2] + o[4] + o[6]) * 0.3; dst[1][i] += (o[1] + o[3] + o[5] + o[7]) * 0.3;
  }
}
/** Somma delle due tracce con i loro livelli: via la continua, picchi arrotondati, entrata e uscita morbide. */
function mescola(m, ge, gf, dur) {
  const N = m.effetti[0].length, out = [new Float32Array(N), new Float32Array(N)];
  for (let c = 0; c < 2; c++) { let hp = 0, px = 0; for (let i = 0; i < N; i++) { const x = m.effetti[c][i] * ge + m.fondo[c][i] * gf; hp = 0.9955 * (hp + x - px); px = x;
    const a = Math.abs(hp), t = i / SR; out[c][i] = (a < 0.6 ? hp : Math.sign(hp) * (0.6 + 0.22 * Math.tanh((a - 0.6) / 0.22))) * sm(t / 0.12) * sm((dur - t) / 0.7); } }
  return out;
}
/** dB di ogni effetto sul fondo nei suoi primi 100 ms, solo sopra 200 Hz. */
function stacchi(m, ge, gf) {
  const alto = tr => { const f = svf(), g = svf(), o = new Float32Array(tr[0].length); for (let i = 0; i < o.length; i++) { const x = (tr[0][i] + tr[1][i]) / 2; const a = f(x, 200, 0.707), y = x - a.lp - a.bp / 0.707, b = g(y, 200, 0.707); o[i] = y - b.lp - b.bp / 0.707; } return o; };
  if (!m.alti) m.alti = [alto(m.effetti), alto(m.fondo)];
  const rms = (v, t) => { let s = 0; const a = Math.round(t * SR), n = Math.round(0.1 * SR); for (let i = a; i < a + n && i < v.length; i++) s += v[i] * v[i]; return 10 * Math.log10(s / n + 1e-12); };
  return m.attesi.map(e => ({ t: e.t, tipo: e.tipo, db: rms(m.alti[0], e.t) - rms(m.alti[1], e.t) + 20 * Math.log10(ge / gf) }));
}
/** WAV stereo a 24 bit. */
function wav(ch, file) {
  const n = ch[0].length, b = Buffer.alloc(44 + n * 6);
  b.write('RIFF', 0); b.writeUInt32LE(36 + n * 6, 4); b.write('WAVEfmt ', 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(2, 22); b.writeUInt32LE(SR, 24); b.writeUInt32LE(SR * 6, 28); b.writeUInt16LE(6, 32); b.writeUInt16LE(24, 34); b.write('data', 36); b.writeUInt32LE(n * 6, 40);
  for (let i = 0; i < n; i++) for (let c = 0; c < 2; c++) b.writeIntLE(Math.round(cl(ch[c][i], -1, 1) * 8388607), 44 + i * 6 + c * 3, 3);
  fs.writeFileSync(file, b);
}
/** Volume, dinamica e picco vero dal riepilogo di ebur128; null se manca un valore. */
function misureDaLog(log) {
  const s = String(log || ''), k = s.lastIndexOf('Summary:'), v = re => { const m = re.exec(s.substring(k)); return m ? Number(m[1]) : NaN; };
  const r = { lufs: v(/\bI:\s+(-?[\d.]+) LUFS/), lra: v(/\bLRA:\s+(-?[\d.]+) LU\b/), picco: v(/\bPeak:\s+(-?[\d.]+) dBFS/) };
  return k >= 0 && [r.lufs, r.lra, r.picco].every(Number.isFinite) ? r : null;
}
const analisi = (file, filtro) => spawnSync('ffmpeg', ['-hide_banner', '-nostats', '-i', file, '-map', '0:a:0', '-af', filtro, '-f', 'null', '-'], { encoding: 'utf8', maxBuffer: 1e8 }).stderr;
function misura(file) { return misureDaLog(analisi(file, 'ebur128=peak=true')); }
/** Toni: dB medi di ogni banda, senza silenzi e come se il volume fosse -18 LUFS. */
function bande(file, lufs) {
  return BANDE.map(b => { const m = /mean_volume: (-?[\d.]+) dB/.exec(analisi(file, 'silenceremove=stop_periods=-1:stop_duration=0.4:stop_threshold=-45dB,' + b[1] + ',volumedetect')); return m ? Math.round((Number(m[1]) + MISURE.lufs - lufs) * 10) / 10 : NaN; });
}
/** Toni fuori dai tre approvati: elenco vuoto = va bene. */
function stonati(v) { return BANDE.filter((b, i) => !(v[i] >= b[2] - BANDA_OLTRE - 1e-6 && v[i] <= b[3] + BANDA_OLTRE + 1e-6)).map(b => b[0] + ' ' + v[BANDE.indexOf(b)] + ' dB'); }
/** Volume negli ultimi 3 secondi, ogni decimo: [centro della finestra, LUFS]. */
function curva(file) { const o = []; for (const x of analisi(file, 'ebur128').matchAll(/t:\s*([\d.]+)\s.*?\sS:\s*(-?[\d.]+)/g)) if (Number(x[1]) >= 3) o.push([Number(x[1]) - 1.5, Number(x[2])]); return o; }
/** Guadagno nel tempo (dB) che avvicina la dinamica al valore dei tre approvati; null se non serve o non si puo. */
function guadagno(c, lra) {
  if (!c || c.length < 10 || !(lra > 0)) return null;
  const a = cl(LIVELLI.forza * (1 - LIVELLI.meta / lra), -0.5, 0.5), medio = c.reduce((s, x) => s + x[1], 0) / c.length, g = c.map(x => cl(-a * (x[1] - medio), -LIVELLI.tetto, LIVELLI.tetto));
  const l = c.map(x => { let s = 0, w = 0; c.forEach((y, j) => { const q = Math.exp(-Math.pow((y[0] - x[0]) / LIVELLI.liscio, 2)); s += q * g[j]; w += q; }); return s / w; });
  return t => { const p = cl((t - c[0][0]) / (c[1][0] - c[0][0]), 0, c.length - 1), i = Math.min(c.length - 2, Math.floor(p)); return l[i] + (l[i + 1] - l[i]) * (p - i); };
}
/** Le due tracce con lo stesso guadagno: quanto ogni effetto si stacca dal fondo non cambia. */
function accompagna(m, g) { const fai = tr => tr.map(ch => ch.map((v, i) => v * Math.pow(10, g(i / SR) / 20))); return Object.assign({}, m, { effetti: fai(m.effetti), fondo: fai(m.fondo), alti: null }); }
/** Impronta di strumenti, accordi e parametri: cambia se cambia il codice che fa il suono, non i commenti o gli spazi. */
function improntaSuono() {
  const pulito = f => String(f).replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|\s)\/\/.*$/gm, '$1').replace(/\s+/g, '');
  const valori = [SR, EQUILIBRI, PRESENZE, TIPI, INSIEME, EVENTI_MAX, GUASTO_OGNI, RAFFICA, GIRI, PIENO_ACC, FINE_ACC, SCALA, SALITA, TONI, MISURE, BANDE, BANDA_OLTRE, LIVELLI, TIMBRO, ORECCHIO, TENTATIVI];
  return crypto.createHash('sha256').update(JSON.stringify(valori) + [hz, cl, sm, rnd, svf, riduci, risolto, impronta, semi, componi, riverbero, mescola, stacchi, guadagno, accompagna, filtro, risposta, mensole, spettro, correzione, intona].map(pulito).join('\n')).digest('hex').substring(0, 16);
}
/** Coefficienti di un filtro semplice (b0 b1 b2 a1 a2); g in dB per campana e mensole. */
function filtro(tipo, f, q, g) {
  const A = Math.pow(10, (g || 0) / 40), w = TAU * f / SR, c = Math.cos(w), s = Math.sin(w), al = s / (2 * q), r = 2 * Math.sqrt(A) * al, p = A + 1, m = A - 1;
  const k = tipo === 'basso' ? [(1 - c) / 2, 1 - c, (1 - c) / 2, 1 + al, -2 * c, 1 - al] : tipo === 'alto' ? [(1 + c) / 2, -1 - c, (1 + c) / 2, 1 + al, -2 * c, 1 - al] :
    tipo === 'campana' ? [1 + al * A, -2 * c, 1 - al * A, 1 + al / A, -2 * c, 1 - al / A] :
    tipo === 'mensolaBassi' ? [A * (p - m * c + r), 2 * A * (m - p * c), A * (p - m * c - r), p + m * c + r, -2 * (m + p * c), p + m * c - r] :
    [A * (p + m * c + r), -2 * A * (m + p * c), A * (p + m * c - r), p - m * c + r, 2 * (m - p * c), p - m * c - r];
  return [k[0] / k[3], k[1] / k[3], k[2] / k[3], k[4] / k[3], k[5] / k[3]];
}
const risposta = (k, w) => { const c = Math.cos(w), s = Math.sin(w), c2 = Math.cos(2 * w), s2 = Math.sin(2 * w), a = k[0] + k[1] * c + k[2] * c2, b = k[1] * s + k[2] * s2, d = 1 + k[3] * c + k[4] * c2, e = k[3] * s + k[4] * s2; return (a * a + b * b) / (d * d + e * e); };
const ORECCHIO = [[1.53512485958697, -2.69169618940638, 1.19839281085285, -1.69065929318241, 0.73248077421585], [1, -2, 1, -1.99004745483398, 0.99007225036621]];   // peso del volume LUFS a 48 kHz (BS.1770)
const mensole = g => ['mensolaBassi', 'campana', 'mensolaAlti'].map((t, i) => Math.abs(g[i]) < 0.005 ? null : filtro(t, TIMBRO.freq[i], TIMBRO.q, g[i])).filter(Boolean);
/** Energia media per frequenza (4096 punti, senza i silenzi). */
function spettro(ch) {
  const n = 4096, out = new Float64Array(n / 2), fin = Float64Array.from({ length: n }, (_, i) => 0.5 - 0.5 * Math.cos(TAU * i / n)), re = new Float64Array(n), im = new Float64Array(n);
  ch.forEach(x => { for (let o = 0; o + n <= x.length; o += n) {
    let e = 0; for (let i = 0; i < n; i++) { e += x[o + i] * x[o + i]; re[i] = x[o + i] * fin[i]; im[i] = 0; }
    if (e / n < 3.2e-5) continue;   // sotto -45 dB: silenzio
    for (let i = 1, j = 0; i < n; i++) { let b = n >> 1; for (; j & b; b >>= 1) j ^= b; j ^= b; if (i < j) { const a = re[i]; re[i] = re[j]; re[j] = a; } }
    for (let l = 2; l <= n; l <<= 1) { const h = l >> 1; for (let k = 0; k < h; k++) { const c = Math.cos(-TAU * k / l), s = Math.sin(-TAU * k / l); for (let i = k; i < n; i += l) { const q = i + h, a = re[q] * c - im[q] * s, b = re[q] * s + im[q] * c; re[q] = re[i] - a; im[q] = im[i] - b; re[i] += a; im[i] += b; } } }
    for (let i = 1; i < n / 2; i++) out[i] += re[i] * re[i] + im[i] * im[i];
  } });
  return out;
}
/** dB di correzione [bassi, medi, alti], quanto basta a rientrare nel limite piu vicino; null se non serve o se coi tetti non ci si arriva. */
function correzione(sp, v) {
  if (!stonati(v).length || !v.every(num)) return null;
  const w = i => TAU * i / (2 * sp.length), filtri = [[filtro('basso', 250, Math.SQRT1_2)], [filtro('alto', 250, Math.SQRT1_2), filtro('basso', 2000, Math.SQRT1_2)], [filtro('alto', 2000, Math.SQRT1_2)], ORECCHIO];
  const pesi = filtri.map(k => sp.map((e, i) => e * k.reduce((p, x) => p * risposta(x, w(i)), 1))), tot = pesi.map(p => p.reduce((a, x) => a + x, 0));
  const lim = BANDE.map((b, i) => { const fuori = v[i] < b[2] - BANDA_OLTRE - 1e-6 || v[i] > b[3] + BANDA_OLTRE + 1e-6, m = fuori ? TIMBRO.margine : 0.05, a = b[2] - BANDA_OLTRE + m, z = b[3] + BANDA_OLTRE - m; return fuori ? [a, z] : [Math.min(a, v[i]), Math.max(z, v[i])]; });
  const g = [0, 0, 0]; let manca = Infinity;
  for (let giro = 0; giro < 60 && manca > 0.02; giro++) {
    const k = mensole(g), h = sp.map((e, i) => k.reduce((p, x) => p * risposta(x, w(i)), 1)), d = pesi.map((p, b) => 10 * Math.log10(p.reduce((a, x, i) => a + x * h[i], 0) / tot[b]));
    manca = 0;
    v.forEach((x, i) => { const y = x + d[i] - d[3], q = y < lim[i][0] ? lim[i][0] - y : y > lim[i][1] ? lim[i][1] - y : 0; manca = Math.max(manca, Math.abs(q)); g[i] = cl(g[i] + 0.7 * q, -TIMBRO.tetto[i], TIMBRO.tetto[i]); });
  }
  return manca <= 0.05 ? g.map(x => Math.round(x * 100) / 100) : null;
}
/** Le due tracce con la stessa correzione dei toni. */
function intona(m, g) {
  const passa = (ch, k) => { const o = new Float32Array(ch.length); let a = 0, b = 0; for (let i = 0; i < o.length; i++) { const x = ch[i], y = k[0] * x + a; a = k[1] * x - k[3] * y + b; b = k[2] * x - k[4] * y; o[i] = y; } return o; };
  const fai = tr => tr.map(ch => mensole(g).reduce(passa, ch));
  return Object.assign({}, m, { effetti: fai(m.effetti), fondo: fai(m.fondo), alti: null });
}
const coperto = db => 'un effetto coperto dal fondo (' + db.toFixed(1) + ' dB)';
/** Problemi delle misure: elenco vuoto = va bene. bersaglio: gradino della scala del volume (di serie MISURE.lufs), sposta solo la finestra del volume. */
function fuori(m, minimo, bersaglio) {
  if (!m) return ['misure non lette'];
  const p = [], d = num(bersaglio) ? bersaglio - MISURE.lufs : 0;
  if (m.lufs < MISURE.lufsMin + d || m.lufs > MISURE.lufsMax + d) p.push('volume ' + m.lufs + ' LUFS');
  if (m.lra < MISURE.lra || m.lra > MISURE.lraMax) p.push('dinamica ' + m.lra + ' LU');
  if (m.picco > MISURE.picco) p.push('picco ' + m.picco + ' dB');
  if (minimo < MISURE.stacco) p.push(coperto(minimo));
  return p;
}
const sonda = (file, args) => execFileSync('ffprobe', ['-v', 'error'].concat(args, ['-of', 'csv=p=0', file]), { encoding: 'utf8' }).trim();
const immagine = file => execFileSync('ffmpeg', ['-v', 'error', '-i', file, '-map', '0:v:0', '-c', 'copy', '-f', 'md5', '-'], { encoding: 'utf8' }).trim();
/** Quanto l audio di due file coincide (1 = lo stesso): se nel file finito resta musica o altro, scende. */
function uguaglianza(a, b) {
  const [x, y] = [a, b].map(f => { const z = execFileSync('ffmpeg', ['-v', 'error', '-i', f, '-map', '0:a:0', '-ac', '1', '-ar', '16000', '-f', 'f32le', '-'], { maxBuffer: 1e8 }); return new Float32Array(z.buffer.slice(z.byteOffset, z.byteOffset + (z.length >> 2) * 4)); });
  if (Math.abs(x.length - y.length) > 1600) return 0;   // oltre 0,1 s di differenza: la coda in piu non si vedrebbe nel confronto
  let xy = 0, xx = 0, yy = 0; for (let i = 0; i < Math.min(x.length, y.length); i++) { xy += x[i] * y[i]; xx += x[i] * x[i]; yy += y[i] * y[i]; }
  return xx && yy ? xy / Math.sqrt(xx * yy) : 0;
}

function crea(video, tempi, uscita) {
  if (improntaSuono() !== IMPRONTA) throw new Error('strumenti, accordi o parametri diversi da quelli approvati (' + improntaSuono() + ')');
  const dur = Number(sonda(video, ['-select_streams', 'v:0', '-show_entries', 'stream=duration'])), T = leggi(JSON.parse(fs.readFileSync(tempi, 'utf8')), dur), chi = immagine(video);
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'suono-')), fw = path.join(dir, 'a.wav'), fv = path.join(dir, 'v.mp4'), scarti = [], buone = [];
  /** Copia nel video la combinazione scelta e controlla il file che esce, non la prova; null se dopo la codifica e fuori misura. */
  /** Le tracce di una combinazione rifatte quando servono (scala del volume): tenerle in memoria per ogni candidata costa tempo. */
  const rifai = (m, g, timbro) => () => { const y = g ? accompagna(m, g) : m; return timbro ? intona(y, timbro) : y; };
  const codifica = (w, v) => execFileSync('ffmpeg', ['-y', '-v', 'error', '-i', video, '-i', w, '-map', '0:v:0', '-map', '1:a:0', '-c:v', 'copy', '-c:a', 'aac', '-b:a', '192k', '-movflags', '+faststart', v]);
  const esce = c => {
    codifica(c.wav, fv);
    let finale = misura(fv), bersaglio = MISURE.lufs; const guai = fuori(finale, c.stacco).concat(finale ? stonati(bande(fv, finale.lufs)) : []);
    if (guai.length) { scarti.push(c.nome + ' dopo la codifica ' + guai.join(', ')); return null; }
    let u = uguaglianza(c.wav, fv);
    if (!(u >= SOLO_NOSTRO)) throw new Error('nel file finito c e altro oltre al nostro suono (' + u.toFixed(3) + ')');
    // scala del volume: stesso suono, solo il guadagno; il primo gradino che passa tutto dopo la codifica prende il posto del file a -18
    // un errore dentro la scala (ffmpeg, disco) non deve far perdere il file a -18 gia buono: la scala si ferma e resta quello
    const gw = path.join(dir, 'g.wav'), gv = path.join(dir, 'g.mp4'), gradini = [];
    try { const x = c.tracce(); for (const t of SCALA_VOLUME) {
      let k = c.k * Math.pow(10, (t - MISURE.lufs) / 20), r = null;
      for (let giro = 0; giro < 3; giro++) { wav(mescola(x, c.e * k, c.f * k, dur), gw); r = misura(gw); if (!r || Math.abs(r.lufs - t) <= 0.2) break; k *= Math.pow(10, (t - r.lufs) / 20); }
      let male = fuori(r, c.stacco, t);
      if (!male.length) { codifica(gw, gv); const m = misura(gv); male = fuori(m, c.stacco, t).concat(m ? stonati(bande(gv, m.lufs)) : []);
        if (!male.length) { const q = uguaglianza(gw, gv); if (q >= SOLO_NOSTRO) { fs.copyFileSync(gv, fv); finale = m; u = q; bersaglio = t; } else male = ['altro audio']; } }
      gradini.push(t + (male.length ? ' ' + male.join(', ') : ' ok'));
      if (bersaglio === t) break;
    } } catch (eS) { gradini.push('errore'); }
    if (immagine(fv) !== chi) throw new Error('immagine cambiata');
    if (sonda(fv, ['-show_entries', 'stream=codec_type']).split(/\s+/).sort().join() !== 'audio,video') throw new Error('flussi non previsti');
    if (Math.abs(Number(sonda(fv, ['-show_entries', 'format=duration'])) - dur) > 0.1) throw new Error('durata cambiata');
    fs.copyFileSync(fv, uscita);
    return Object.assign({ equilibrio: c.equilibrio, presenza: c.presenza, piano: c.piano, uguale: Math.round(u * 1000) / 1000, stacco: Math.round(c.stacco * 10) / 10, toniPrima: c.toniPrima, toni: c.toni, timbro: c.timbro,
      livelli: Math.round(c.livelli * 100) / 100, dinamicaPrima: c.prima, tentativi, passate: buone.length, eventi: T.eventi.length, pieno: c.m.pieno, tono: c.m.tono, giro: c.m.giro, bersaglio, gradini }, finale);
  };
  let tentativi = 0;
  try {
    for (const seme of semi(T, chi)) {   // prima la combinazione di sempre: le altre solo se nessun equilibrio e gia nello stile
    tentativi++;
    for (const presenza of PRESENZE) {
     let m = componi(T, seme, { presenza });
     const deboli = stacchi(m, EQUILIBRI[0][0], EQUILIBRI[0][1]).filter(x => x.db < MISURE.stacco + 2).map(x => x.t);
     if (deboli.length) m = componi(T, seme, { presenza, piano: deboli });
     let alta = Infinity;   // dinamica gia troppo ampia: con effetti ancora piu forti peggiora, si passa alla presenza dopo
     for (const [e, f] of EQUILIBRI) {
      if (alta !== Infinity && f / e < alta) continue;
      const nome = presenza + '/' + e + ':' + f, distacco = x => Math.min(99, ...stacchi(x, e, f).map(y => y.db)), minimo = distacco(m);
      if (minimo < MISURE.stacco) { scarti.push(nome + ' ' + coperto(minimo)); continue; }   // gia escluso: niente misure
      let kUltimo = 1, gLivelli = null;
      const prova = x => { let k = 1, r = null;
        for (let giro = 0; giro < 3; giro++) {   // il limite dei picchi cambia un po il volume: si corregge e si rimisura
          wav(mescola(x, e * k, f * k, dur), fw); r = misura(fw);
          if (!r || Math.abs(r.lufs - MISURE.lufs) <= 0.2) break;
          k *= Math.pow(10, (MISURE.lufs - r.lufs) / 20);
        }
        kUltimo = k; return r; };
      let r = prova(m), livelli = 0, stacco = minimo, x = m; const prima = r && r.lra;
      if (r && (r.lra < MISURE.lra || r.lra > MISURE.lraMax)) {   // una sola correzione dei livelli, poi si rimisura tutto
        const g = guadagno(curva(fw), r.lra);
        if (g) { gLivelli = g; x = accompagna(m, g); r = prova(x); stacco = distacco(x); for (let t = 0; t < dur; t += 0.1) livelli = Math.max(livelli, Math.abs(g(t))); }
      }
      let toni = r ? bande(fw, r.lufs) : [], timbro = [0, 0, 0]; const toniPrima = toni;
      if (r && !fuori(r, stacco).length && stonati(toni).length) {   // resta fuori solo un tono: una sola correzione, poi si rimisura tutto
        const g = correzione(spettro(mescola(x, e, f, dur)), toni);
        if (g) { timbro = g; x = intona(x, g); r = prova(x); stacco = distacco(x); toni = r ? bande(fw, r.lufs) : []; }
      }
      const corretto = timbro.some(Boolean), male = fuori(r, stacco).concat(r ? stonati(toni) : []);
      if (male.length) { scarti.push(nome + ' ' + male.join(', ') + (livelli ? ' (dinamica prima ' + prima + ')' : '') + (corretto ? ' (toni prima ' + toniPrima.join(' ') + ')' : '')); if (prima > MISURE.lraMax * 2) alta = f / e; continue; }
      const c = { nome, m, e, f, k: kUltimo, tracce: rifai(m, gLivelli, corretto ? timbro : null), equilibrio: e + ':' + f, presenza, piano: deboli.length, stacco, toni, toniPrima, timbro, livelli, prima, peso: Math.max(...timbro.map(Math.abs)) + livelli / 1000, wav: path.join(dir, 'c' + buone.length + '.wav') };
      fs.copyFileSync(fw, c.wav);
      if (!corretto) { const fatto = esce(c); if (fatto) return fatto; continue; }   // toni gia nello stile: e questa, come prima della correzione dei toni (stesso file)
      buone.push(c);
     }
    }
    }
    for (const c of buone.sort((p, q) => p.peso - q.peso)) { const fatto = esce(c); if (fatto) return fatto; }   // vince quella corretta di meno
    throw new Error('nessun equilibrio nelle misure: ' + scarti.join(' | '));
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
}
/** Perche il suono si e fermato, in codici per K-Hub: quelli della prova con meno problemi. Mai testo libero (repo pubblico). */
function motivi(messaggio) {
  const s = String(messaggio || '');
  if (/approvati/.test(s)) return ['stile'];
  if (!/^nessun equilibrio/.test(s)) return ['errore'];
  const CODICI = [['volume', /volume/], ['dinamica', /dinamica -?[\d.]+ LU/], ['picco', /picco/], ['toni', /(bassi|medi|alti) -?[\d.]+ dB/], ['effetti', /coperto/]];
  const v = s.split(' | ').map(x => CODICI.filter(c => c[1].test(x)).map(c => c[0])).filter(x => x.length).sort((a, b) => a.length - b.length);
  return v[0] || ['errore'];
}
function main() {
  const [video, tempi, uscita] = process.argv.slice(2);
  if (!video || !tempi || !uscita || path.resolve(video) === path.resolve(uscita)) { console.error('uso: node video/suono.js video.mp4 tempi.json uscita.mp4'); process.exit(2); }
  fs.rmSync(uscita, { force: true });   // mai un file di un montaggio precedente
  const esito = x => fs.writeFileSync(uscita.replace(/\.mp4$/, '') + '.json', JSON.stringify(x));   // letto da K-Hub (reel-tt-suono.json)
  esito({ esito: 'fermato', motivi: ['tempo'] });   // resta questo se il passo viene interrotto a meta
  try {
    const r = crea(video, tempi, uscita);
    esito({ esito: 'ok', combinazione: { tono: r.tono, accordi: r.giro }, tentativi: r.tentativi, correzione: { toni: r.timbro, livelli: r.livelli }, volume: { bersaglio: r.bersaglio, lufs: r.lufs } });   // volume tenuto dalla scala
    console.log('suono ok: ' + r.lufs + ' LUFS (scala: ' + r.gradini.join('; ') + '), dinamica ' + r.lra + ', picco ' + r.picco + ', stacco minimo ' + r.stacco + ' dB, toni ' + r.toni.join(' ') + ' (prima ' + r.toniPrima.join(' ') + ', corretti di ' + r.timbro.join(' ') + ' dB), livelli ' + r.livelli + ' dB, eventi ' + r.eventi + ', equilibrio ' + r.equilibrio + ', presenza ' + r.presenza + ', tono ' + r.tono + ', accordi ' + r.giro + ', tentativi ' + r.tentativi);
  } catch (e) { fs.rmSync(uscita, { force: true }); esito({ esito: 'fermato', motivi: motivi(e.message) }); console.error('suono non riuscito, nessun file: ' + e.message); process.exit(1); }
}
if (require.main === module) main();
module.exports = { motivi, semi, TENTATIVI, TIMBRO, filtro, risposta, spettro, correzione, intona, BANDE, IMPRONTA, LIVELLI, improntaSuono, bande, stonati, curva, guadagno, accompagna, misura, wav, MISURE, SCALA_VOLUME, TIPI, leggi, riduci, risolto, componi, mescola, stacchi, misureDaLog, fuori, uguaglianza, SOLO_NOSTRO, crea };
