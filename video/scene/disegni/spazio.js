/**
 * Spazio delle scene. largo: riquadro da 16:9 (si puo mettere in fila quello che in verticale va in colonna). fondo: larghezza utile dell ultima
 * fascia in basso; con s.cerchio: true (volto nel cerchio in basso a destra, solo 16:9) si ferma prima, il resto della scena resta intero.
 * testo: corpo che fa stare un testo su piu righe in w x h senza scendere sotto il minimo; null se non ci sta.
 */
'use strict';
const largo = c => c.b.w >= 1000;
const fondo = (c, s) => c.b.w - (s.cerchio ? 120 : 0);
const testo = (s, w, h, max) => {
  const p = String(s).split(' ');
  for (let f = max; f >= 32; f -= 2) {
    const cw = f * 0.6; let r = 1, x = 0, ok = true;
    for (const q of p) { const l = q.length * cw; if (l > w) { ok = false; break; } if (x && x + cw * 0.5 + l > w) { r++; x = l; } else x += (x ? cw * 0.5 : 0) + l; }
    if (ok && r * f * 1.18 <= h) return f;
  }
  return null;
};
const stringhe = (v, max) => Array.isArray(v) && v.every((x, i) => typeof x === 'string' && x && x.length <= max[i]) && v.length === max.length;
module.exports = { largo, fondo, testo, stringhe };
