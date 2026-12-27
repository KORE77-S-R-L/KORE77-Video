/**
 * Prova dei tempi delle scene: node video/prova-tempi.js. Ogni scena, con i testi dell esempio, i piu lunghi e le opzioni, e ogni numero di righe ammesso, in
 * apertura e nei punti, con i tagli di tutte le musiche, reel standard e breve:
 * - tutto resta fermo almeno 1 secondo pieno prima che la scena esca, senza eccezioni (conta tutto tranne i segni che pulsano);
 * - dove i tempi si stringono (stringi in scene/index.js) l ordine non cambia e fra un elemento e il successivo restano almeno 0,25 s, o quelli di prima se erano meno;
 * - dove non ci sta, controllaScena rifiuta la scena nel reel breve (maxBreve e soloStandard in catalogo.json) o in tutti (maiNeiReel); i tipi fuori sono scritti in FUORI;
 * - nei reel ogni testo che sparisce o viene sostituito a meta scena si legge almeno 1 secondo, dalla fine dell ingresso (disegni/spariti.js);
 * - nei reel la frase finale piu lunga ammessa resta di almeno 40 px;
 * - le scene che non si stringono sono quelle di sempre, byte per byte: impronte in prova-impronte.json, su sei durate fisse. Se una scena cambia apposta:
 *   node video/prova-tempi.js scrivi, e la differenza si legge nel commit.
 */
'use strict';
const fs = require('fs'), path = require('path'), crypto = require('crypto'), M = require('./scene'), H = require('./hf-reel.js'), tipi = require('./scene/catalogo.json').tipi, { VARIANTI, dati } = require('./prova-dati.js');
const mus = path.join(__dirname, 'musica'), IMPRONTE = path.join(__dirname, 'prova-impronte.json'), USCITA = 0.24, r = { x: 72, y: 470, w: 888, h: 680 };
const brani = [null].concat(fs.readdirSync(mus).filter(f => /\.json$/.test(f)).map(f => JSON.parse(fs.readFileSync(path.join(mus, f), 'utf8'))).filter(m => m.bpm));
const durate = new Map(); ['standard', 'breve'].forEach(d => brani.forEach(m => { H.ritmo(m, d, 0); [[H.R.COP, true], [H.R.PUNTO, false]].forEach(q => durate.set([d, q].join(), { D: q[0], apre: q[1], breve: d === 'breve' })); }));
const FISSE = [[4.29, false], [4.5, false], [4.71, false], [5.6, true], [3.56, false], [3.8, true]];
let n = 0, ko = 0, strette = 0; const male = x => { ko++; console.log('KO  ' + x); }, impronte = {};
/** I movimenti scritti nella pagina: [elemento, inizio, valori, vero se e un ingresso]. */
const mosse = tl => { const l = []; new Function('tl', tl.join('\n'))({ to: (e, al, t) => l.push([e, t, al]), fromTo: (e, da, al, t) => l.push([e, t, al, true]), set() {} }); return l; };
const ferma = l => Math.max(...l.filter(m => m[3] || m[2].scale === undefined).map(m => m[1] + (m[2].duration === undefined ? 0.5 : m[2].duration)));
// 0,01: in apertura il pezzo e gia a schermo dal primo fotogramma (entra), non e un ingresso
const ingressi = l => { const m = new Map(); l.forEach(x => { if (x[3] && x[2].duration !== 0.01 && !m.has(x[0])) m.set(x[0], x[1]); }); return m; };
/** La stessa scena con n righe: l indice della casella o della riga segnata resta dentro. */
function conRighe(s, k, n) {
  const v = JSON.parse(JSON.stringify(s)); v[k] = v[k].slice(0, n);
  if (v.vuota) { v.vuota = [n - 1, 1]; v.righe.forEach(q => { if (!q[1]) q[1] = 'Magazzino'; }); v.righe[n - 1][1] = ''; }
  if (v.riempie) v.riempie = [n - 1, 1];
  ['allarme', 'giusto', 'accesa'].forEach(q => { if (v[q] >= n) v[q] = n - 1; });
  return v;
}
// i tipi che non si usano, scritti qui apposta: se un altro smette di passare con i dati d esempio la prova diventa rossa, invece di avere solo meno casi (audit, 2026-12-27)
const FUORI = { standard: ['promo'], breve: ['ordini', 'promo', 'strati'] }, ammessi = { standard: new Set(), breve: new Set() }, motivi = {}, vieta = (t, b, no) => { motivi[(b ? 'breve ' : 'standard ') + t] = no[0]; };
for (const t of Object.keys(tipi)) for (const misura of ['corti', 'lunghi'].concat(Object.keys(VARIANTI[t] || {}))) {
  const s0 = dati(tipi, t, misura, Object.assign({ tipo: t }, tipi[t].esempio)), k = ['righe', 'voci', 'canali', 'passi', 'messaggi', 'strati'].find(q => Array.isArray(s0[q]) && tipi[t].campi[q] && tipi[t].campi[q].min);
  for (let righe = k ? s0[k].length : 1; righe >= (k ? Math.min(s0[k].length, tipi[t].campi[k].min) : 1); righe--) {
    const s = k && righe < s0[k].length ? conRighe(s0, k, righe) : s0, chi = [t, misura].concat(k ? [righe, k] : []).join(' '); if (M.controllaScena(s).length) { if (s === s0) { n++; male(chi + ': dati della prova sbagliati'); } continue; }
    const h = crypto.createHash('sha256'); let quante = 0;
    FISSE.forEach(([D, apre]) => { const o = { apre, scritta: 'si', eventi: [] }; if (M.fineLibera(s, r, D, o).stretta) return; const tl = [], p = M.scena('p', s, r, 0, D, tl, false, o); h.update(JSON.stringify([D, p, tl, o.eventi])); quante++; });
    // schede e video lunghi (senza scritta): identici sempre, anche in 16:9 e quando i tempi si stringono
    const h2 = crypto.createHash('sha256'); [r, { x: 80, y: 120, w: 1120, h: 480 }].forEach(z => [[3.5, false], [4.5, false], [5.6, true], [7, false]].forEach(([D, apre]) => { const tl = [], e = [], p = M.scena('p', s, z, 1.5, D, tl, false, { apre, eventi: e }); h2.update(JSON.stringify([p, tl, e])); })); impronte['scheda ' + chi] = h2.digest('hex').slice(0, 16);
    if (quante) impronte[chi] = quante + ' ' + h.digest('hex').slice(0, 16);
    for (const q of durate.values()) {
      const no = M.controllaScena(s, q.breve ? 'breve' : 'standard'); if (no.length) { if (misura === 'corti') vieta(t, q.breve, no); continue; }
      if (misura === 'corti') ammessi[q.breve ? 'breve' : 'standard'].add(t);
      const o = { apre: q.apre, scritta: 'si', breve: q.breve }, tl = [], libera = M.fineLibera(s, r, q.D, o); M.scena('p', s, r, 0, q.D, tl, false, o);
      const l = mosse(tl), resta = q.D - USCITA - ferma(l), nome = [chi, q.breve ? 'breve' : 'standard', q.apre ? 'apertura' : 'punto', q.D].join(' '); n++;
      if (resta < 0.985) male(nome + ': la frase finale resta ferma ' + resta.toFixed(2) + ' s');
      M.testiSpariti(s, q.D, o).forEach(x => { if (x.secondi < 0.98) male(nome + ': "' + x.testo + '" si legge solo ' + x.secondi + ' s prima di sparire'); });
      if (!libera.stretta) continue;
      strette++; const prima = [...ingressi(mosse(libera.tl))].sort((a, b) => a[1] - b[1]), dopo = ingressi(l);
      prima.forEach(([e, x], i) => { if (!i) return; const g = x - prima[i - 1][1], v = dopo.get(e) - dopo.get(prima[i - 1][0]); if (v < Math.min(0.25, g) - (g < 0.26 ? 0.021 : 0.011)) male(nome + ': ' + prima[i - 1][0] + ' e ' + e + ' troppo vicini, ' + v.toFixed(2) + ' s'); });
    }
  }
}
Object.keys(FUORI).forEach(d => Object.keys(tipi).forEach(t => { n++; const fuori = FUORI[d].indexOf(t) >= 0; if (ammessi[d].has(t) === fuori) male(t + ' nel reel ' + d + (fuori ? ': ora passa, togliere da FUORI' : ': non passa piu, ' + (motivi[d + ' ' + t] || 'dati d esempio rifiutati'))); }));
// i limiti di righe del breve, scritti anche qui: se uno cambia per sbaglio la prova lo dice (codice: con 4 righe la frase finale resta 0,93 s)
const RIGHE = { codice: ['righe', 3], confronto: ['canali', 3], liste: ['righe', 3], margine: ['voci', 2], messaggi: ['messaggi', 3], tabella: ['righe', 3] };
Object.keys(tipi).forEach(t => Object.entries(tipi[t].campi).forEach(([q, c]) => { n++; const v = RIGHE[t] && RIGHE[t][0] === q ? RIGHE[t][1] : undefined; if (c.maxBreve !== v) male(t + ' ' + q + ': maxBreve ' + c.maxBreve + ' invece di ' + v); }));
// controllaScena misura sulle durate piu corte: devono essere quelle vere, con tutte le musiche
['breve', 'standard'].forEach(d => [false, true].forEach(apre => { n++; const min = Math.min(...[...durate.values()].filter(q => q.breve === (d === 'breve') && q.apre === apre).map(q => q.D)), c = M.CORTI[d].find(q => q[1] === apre)[0]; if (Math.abs(min - c) > 0.005) male('CORTI ' + d + (apre ? ' apertura ' : ' punto ') + c + ', ma la musica piu corta da ' + min); }));
// l ultima frase di un reel non scende sotto 40 px, in ogni formato, con il testo piu lungo ammesso (limitiReel)
const FRASI = { accesso: ['esito'], codice: ['ok', 'ko'], errore: ['nota'], facciata: ['esito'], flusso: ['domanda'], liste: ['scritta'], margine: ['scritta'], messaggi: ['esito'], misura: ['esito'], ordini: ['esito'], passi: ['conclusione'], propaga: ['nota'], strati: ['sola'], tabella: ['scritta'], capi: ['risposta'] };
Object.keys(FRASI).forEach(t => FRASI[t].forEach(q => ['corti', 'lunghi'].concat(Object.keys(VARIANTI[t] || {})).forEach(misura => Object.keys(H.GEO).forEach(formato => [true, false].forEach(apre => {
  const G = H.GEO[formato], s = dati(tipi, t, misura, Object.assign({ tipo: t }, tipi[t].esempio)), c = tipi[t].campi[q]; if (misura !== 'lunghi' && s[q] == null) return;
  s[q] = 'Zeta commerciale nuovo di Milano centro storico'.slice(0, c.maxReel || c.max).replace(/ $/, 'e');
  const h = M.scena('p', s, { x: G.sx, y: apre ? G.copTop : G.moTop, w: G.dx - G.sx, h: apre ? G.moCop : G.moH }, 0, 4.5, [], false, { scritta: 'si', apre }), i = h.indexOf(t === 'errore' ? s[q] + '</div>' : 'Zeta'), px = i < 0 ? 0 : parseFloat(h.slice(h.lastIndexOf('font-size:', i) + 10)); n++;
  if (px < 40) male([t, q, misura, formato, apre ? 'apertura' : 'punto'].join(' ') + ': ' + px + ' px, meno di 40');
})))));
if (process.argv[2] === 'scrivi') { fs.writeFileSync(IMPRONTE, JSON.stringify(impronte, null, 1) + '\n'); console.log('impronte scritte: ' + Object.keys(impronte).length); } else {
  const salvate = JSON.parse(fs.readFileSync(IMPRONTE, 'utf8'));
  [...new Set(Object.keys(salvate).concat(Object.keys(impronte)))].forEach(q => { n++; if (salvate[q] !== impronte[q]) male(q + ': la scena non e piu quella di prima (' + (salvate[q] || 'nuova') + ' -> ' + (impronte[q] || 'sparita') + ')'); });
}
console.log((n - ko) + '/' + n + ', ' + strette + ' casi con i tempi stretti'); process.exit(ko ? 1 : 0);
