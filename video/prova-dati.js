/**
 * Dati di prova delle scene, usati da prova-scritta.js e prova-copertina.js: l esempio del catalogo (corti), i testi piu lunghi ammessi (lunghi)
 * e le opzioni facoltative che l esempio non mostra (VARIANTI). dati(tipi, t, misura, s) completa s e lo ritorna.
 */
'use strict';
const testo = n => n <= 7 ? '1.290 €'.slice(0, n) : 'Magazzino commerciale nuovo di Milano centro'.slice(0, n).replace(/ $/, 'e');
const lungo = (c, es) => c.tipo === 'testo' ? testo(c.max) : c.tipo === 'elenco' && Array.isArray(c.voce) ? Array.from({ length: c.max }, (x, i) => c.voce.map((v, j) => lungo(v, (es && (es[i] || es[0]) || [])[j]))) :
  c.tipo === 'elenco' ? Array.from({ length: c.max }, (x, i) => lungo(c.voce, es && (es[i] || es[0]))) : c.tipo === 'coppia' ? c.voce.map(v => lungo(v)) : es;

// scene con le opzioni facoltative (2026-12-26), con i testi piu lunghi ammessi: non stanno nell esempio del catalogo e senza questi casi nessuno le misura
const righe = (n, x) => Array.from({ length: n }, (y, i) => [testo(18), i === n - 1 ? x : testo(18)]);
const VARIANTI = { tabella: { fascia: { colonne: [testo(18), testo(18)], righe: righe(5, ''), vuota: [4, 1], scritta: testo(40), fascia: true }, risposta: { vuota: undefined, scritta: undefined, colonne: [testo(18), testo(18)], righe: righe(5, '1.290€'), riempie: [4, 1], risposta: true } },
  misura: { tira: { prima: undefined, voce2: undefined, voce: testo(12), valore: '11.190 €', fumetto: testo(28), esito: testo(32), tira: true } },
  capi: { valori: { domanda: undefined, risposta: undefined, trovati: undefined, voce: testo(12), valori: [testo(10), testo(10), ''] }, prima: { domanda: undefined, risposta: undefined, trovati: undefined, voce: testo(12), valori: [testo(10), testo(10), testo(10)], prima: ['Verde notte', 'Verde 402', ''].map(x => x.slice(0, 10)), vocePrima: 'Vecchia' }, regola: { domanda: undefined, risposta: undefined, trovati: undefined, regola: [[testo(16), testo(10)], [testo(16), testo(10)]] } },
  accesso: { torna: { torna: testo(10) } }, propaga: { tutti: { ferma: undefined } },
  corsa: { sbaglia: { corsie: [[testo(22), testo(28), true], [testo(22), testo(28), false]], sbaglia: true } } };

function dati(tipi, t, misura, s) {
  const es = tipi[t].esempio;
  if (misura === 'lunghi') Object.keys(tipi[t].campi).forEach(k => { const c = tipi[t].campi[k]; if (!c.facoltativo || es[k] !== undefined) s[k] = lungo(c, es[k]); });
  if (t === 'tabella') { s.esempio = true; if (misura === 'lunghi') { s.colonne = [testo(18), testo(18)]; s.righe = Array.from({ length: 5 }, (x, i) => [testo(18), i === 2 ? '' : testo(18)]); s.vuota = [2, 1]; } }
  const va = VARIANTI[t] && VARIANTI[t][misura]; if (va) Object.keys(va).forEach(k => { if (va[k] === undefined) delete s[k]; else s[k] = va[k]; });
  if (t === 'liste' && misura === 'lunghi') s.righe.forEach((q, i) => { if (i % 2) q[2] = '1.190€'; });
  if (t === 'misura' && misura === 'lunghi') s.prima = '11.190 €';
  if (t === 'accesso' && misura === 'lunghi') s.voci[0][1] = s.nostro;
  return s;
}
module.exports = { testo, VARIANTI, dati };
