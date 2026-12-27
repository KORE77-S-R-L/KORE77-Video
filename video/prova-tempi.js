/**
 * Prova dei tempi delle scene: node video/prova-tempi.js. Ogni scena, con i testi dell esempio, i piu lunghi e le opzioni, e ogni numero di righe ammesso, in
 * apertura e nei punti, con i tagli di tutte le musiche, reel standard e breve:
 * - l ultimo movimento (senza i segni che pulsano) non finisce mai mentre la scena esce;
 * - dove i tempi si stringono (stringi in scene/index.js) tutto resta fermo almeno 1 secondo pieno, l ordine non cambia e fra un elemento e l altro passano almeno 0,25 s;
 * - dove non ci sta, controllaScena rifiuta la scena nel reel breve (maxBreve in catalogo.json).
 */
'use strict';
const fs = require('fs'), path = require('path'), M = require('./scene'), H = require('./hf-reel.js'), tipi = require('./scene/catalogo.json').tipi, { VARIANTI, dati } = require('./prova-dati.js');
const mus = path.join(__dirname, 'musica'), USCITA = 0.24, r = { x: 72, y: 470, w: 888, h: 680 };
const brani = [null].concat(fs.readdirSync(mus).filter(f => /\.json$/.test(f)).map(f => JSON.parse(fs.readFileSync(path.join(mus, f), 'utf8'))).filter(m => m.bpm));
const durate = new Map(); ['standard', 'breve'].forEach(d => brani.forEach(m => { H.ritmo(m, d, 0); [[H.R.COP, true], [H.R.PUNTO, false]].forEach(q => durate.set([d, q].join(), { D: q[0], apre: q[1], breve: d === 'breve' })); }));
let n = 0, ko = 0, strette = 0; const male = x => { ko++; console.log('KO  ' + x); };
const mosse = tl => { const l = []; new Function('tl', tl.join('\n'))({ to: (e, al, t) => { if (al.scale === undefined) l.push([e, t, al]); }, fromTo: (e, da, al, t) => l.push([e, t, al]), set() {} }); return l; };
/** La stessa scena con n righe: l indice della casella o della riga segnata resta dentro. */
function conRighe(s, k, n) {
  const v = JSON.parse(JSON.stringify(s)); v[k] = v[k].slice(0, n);
  if (v.vuota) { v.vuota = [n - 1, 1]; v.righe.forEach(q => { if (!q[1]) q[1] = 'Magazzino'; }); v.righe[n - 1][1] = ''; }
  if (v.riempie) v.riempie = [n - 1, 1];
  ['allarme', 'giusto', 'accesa'].forEach(q => { if (v[q] >= n) v[q] = n - 1; });
  return v;
}
for (const t of Object.keys(tipi)) for (const misura of ['corti', 'lunghi'].concat(Object.keys(VARIANTI[t] || {}))) {
  const s0 = dati(tipi, t, misura, Object.assign({ tipo: t }, tipi[t].esempio)), k = ['righe', 'voci', 'canali', 'passi', 'messaggi', 'strati'].find(q => Array.isArray(s0[q]) && tipi[t].campi[q] && tipi[t].campi[q].min);
  for (let righe = k ? s0[k].length : 1; righe >= (k ? Math.min(s0[k].length, tipi[t].campi[k].min) : 1); righe--) {
    const s = k && righe < s0[k].length ? conRighe(s0, k, righe) : s0; if (M.controllaScena(s).length) { if (s === s0) { n++; male(t + ' ' + misura + ': dati della prova sbagliati'); } continue; }
    for (const q of durate.values()) {
      if (q.breve && M.controllaScena(s, true).length) continue;
      const tl = []; M.scena('p', s, r, 0, q.D, tl, false, { apre: q.apre, scritta: 'si' });
      const l = mosse(tl), libera = M.fineLibera(s, r, q.D, { apre: q.apre, scritta: 'si' });
      const fine = Math.max(...l.map(m => m[1] + (m[2].duration === undefined ? 0.5 : m[2].duration))), resta = q.D - USCITA - fine, nome = [t, misura, k ? righe + ' ' + k : '', q.breve ? 'breve' : 'standard', q.apre ? 'apertura' : 'punto', q.D].join(' '); n++;
      if (resta < 0.5) male(nome + ': la frase finale resta ferma ' + resta.toFixed(2) + ' s');
      if (libera.fine > q.D - 0.77) { strette++;
        if (resta < 0.98) male(nome + ': stretta, ma resta ferma ' + resta.toFixed(2) + ' s');
        const prima = [...new Set(libera.istanti)].sort((a, b) => a - b), dopo = prima.map(libera.stringi); 
        prima.forEach((x, i) => { if (i && dopo[i] - dopo[i - 1] < Math.min(0.25, x - prima[i - 1]) - 1e-9) male(nome + ': elementi troppo vicini'); });
      }
    }
  }
}
console.log((n - ko) + '/' + n + ', ' + strette + ' casi con i tempi stretti'); process.exit(ko ? 1 : 0);
