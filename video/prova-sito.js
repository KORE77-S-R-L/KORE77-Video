/**
 * Prova dei reel del sito nella zona del feed, senza montare niente: NODE_PATH=<node_modules con gsap> node video/prova-sito.js
 * - riserva con ffmpeg (video/sito-montaggio.js): si leggono i filtri. Ogni scritta e ogni pulsante del reel stanno fra FEED.su e FEED.giu e sopra il telefono;
 *   la storia resta com era (prima scritta a y 250). Il telefono esce in basso: e il fondo della scena, non testo.
 * - la frase di chiusura della scaletta (testi.chiusura, quella che scrive video/prepara.js) arriva nel reel di hf-sito.js.
 */
'use strict';
const fs = require('fs'), os = require('os'), path = require('path'), cp = require('child_process'), assert = require('assert');
const grafi = {}, vero = cp.execFileSync; cp.execFileSync = (c, a, o) => { if (c === 'ffprobe') return '9\n'; if (c !== 'ffmpeg') return vero(c, a, o); const i = a.indexOf('-filter_complex'), u = path.basename(a[a.length - 1]); if (i >= 0) grafi[u] = a[i + 1]; return ''; };
const { FEED } = require('./hf-reel.js'), S = require('./sito-montaggio.js'), HS = require('./hf-sito.js'), storia = require('./storia.js'); storia.scegliMusica = () => ({});
const base = fs.mkdtempSync(path.join(os.tmpdir(), 'sito-')); let n = 0;
try {
  const lungo = { titolo: 'Titolo del punto lungo quanto ne ammette la r', testo: 'Testo del punto lungo quanto ne ammette la regia del sito, che va a capo e resta sopra qui' };
  [['corti', { titolo: 'Il sito nuovo', sottotitolo: 'Poche parole.', punti: [1, 2, 3].map(i => ({ titolo: 'Punto ' + i, testo: 'Testo.' })), chiusura: 'Fine' }],
    ['lunghi', { titolo: 'Il sito nuovo racconta come lavoriamo ora', sottotitolo: lungo.testo, punti: [lungo, lungo, lungo], chiusura: 'Leggete come rimettere in ordine i dati di prodotto con noi' }]].forEach(([nome, testi]) => {
    const LAV = path.join(base, nome); fs.mkdirSync(LAV); S.imposta({ lavoro: LAV }); S.verticale({ id: 'prova', lingua: 'it', testi }, LAV, {});
    ['v-aggancio', 'v-punto1', 'v-punto2', 'v-punto3', 'v-chiusura'].forEach(k => { const g = grafi[k + '.mp4'], tel = +g.match(/\[a\]\[schermo\]overlay=\d+:(\d+)/)[1]; let giu = 0, su = 1e4, q = 0;
      for (const m of g.matchAll(/fontsize=(\d+)[^,\]]*?:y=(\d+)/g)) { q++; su = Math.min(su, +m[2]); giu = Math.max(giu, +m[2] + +m[1] * 1.2); }
      for (const m of g.matchAll(/drawbox=x=\d+:y=(\d+):w=\d+:h=(\d+)/g)) { su = Math.min(su, +m[1]); giu = Math.max(giu, +m[1] + +m[2]); }
      n++; assert.ok(q && su >= FEED.su && giu <= FEED.giu && giu <= tel - 10, nome + ' ' + k + ': testi ' + su + '-' + Math.round(giu) + ', telefono da ' + tel); });
    n++; assert.ok(/:y=250[:,]/.test(grafi['s-aggancio.mp4']), nome + ': la storia e cambiata');
    ['logo.png', 'cuore.png', 'telefono-1.mp4'].forEach(f => fs.writeFileSync(path.join(LAV, f), ''));
    const dir = path.join(LAV, 'p'); HS.progetto({ id: 'prova', testi }, LAV, dir, 'reel');
    const h = fs.readFileSync(path.join(dir, 'index.html'), 'utf8'), c = (h.match(/id="c-t"[\s\S]*?id="c-b"/) || [''])[0].replace(/<[^>]*>/g, ' '); n++; testi.chiusura.split(' ').forEach(w => assert.ok(c.indexOf(w) >= 0, nome + ': nella chiusura manca "' + w + '"'));
  });
  console.log('reel del sito: ' + n + ' controlli a posto');
} finally { fs.rmSync(base, { recursive: true, force: true }); }
