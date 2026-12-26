/**
 * Spazio delle scene. largo: riquadro da 16:9 (si puo mettere in fila quello che in verticale va in colonna). fondo: larghezza utile dell ultima
 * fascia in basso; con s.cerchio: true (volto nel cerchio in basso a destra, solo 16:9) si ferma prima, il resto della scena resta intero.
 * testo: corpo che fa stare un testo su piu righe in w x h senza scendere sotto il minimo; null se non ci sta.
 */
'use strict';
const path = require('path'), { larghezza } = require('../../../lungo/larghezza.js');
const FONT = { t: 'Montserrat-ExtraBold.otf', l: 'Montserrat-Bold.otf', i: 'Inter-Regular.otf' };
/** Larghezza vera di un testo su una riga, dal font della classe: t mo-t, l mo-l, i Inter; m mo-m, a passo fisso. */
const vera = (s, px, f) => { const n = String(s).length, w = f === 'm' ? n * px * 0.6 : larghezza(s, px, path.join(__dirname, '../../font', FONT[f])); return isFinite(w) ? w : n * px * 0.67; };
/** Corpo da max in giu, mai sotto 32, che sta in w misurato con il font vero. */
const entro = (s, w, max, f) => { let p = max; while (p > 32 && vera(s, p, f) > w) p--; return p; };
const largo = c => c.b.w >= 1000;
const fondo = (c, s) => c.b.w - (s.cerchio ? 120 : 0);
const testo = (s, w, h, max) => {
  const p = String(s).split(' ');
  for (let f = max; f >= 32; f -= 2) {
    const cw = f * 0.67; let r = 1, x = 0, ok = true;
    for (const q of p) { const l = q.length * cw; if (l > w) { ok = false; break; } if (x && x + cw * 0.5 + l > w) { r++; x = l; } else x += (x ? cw * 0.5 : 0) + l; }
    if (ok && r * f * 1.18 <= h) return f;
  }
  return null;
};
const stringhe = (v, max) => Array.isArray(v) && v.every((x, i) => typeof x === 'string' && x && x.length <= max[i]) && v.length === max.length;
const pari = q => ({ x: 2 * Math.round(q.x / 2), y: 2 * Math.round(q.y / 2), w: 2 * Math.round(q.w / 2), h: 2 * Math.round(q.h / 2) });   // con la scala 1,5 i bordi cadono su pixel interi, senza gradini
module.exports = { vera, entro, pari, largo, fondo, testo, stringhe };
