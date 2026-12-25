/** giorni: gli ordini si accumulano un giorno dopo l altro al prezzo sbagliato.
 *  { esempio, titolo, prezzo, giorni: [[nome, ordini]] 3 o 4, da 1 a 5 ordini, scritta }. tempi (facoltativo, secondi): un giorno alla volta, poi scritta. */
'use strict';
const { tempi, esempio } = require('./disegni/tempi.js');
const { fondo } = require('./disegni/spazio.js');
module.exports = {
  tipo: 'giorni',
  controlla(s, t, ko) { esempio(s, ko); t('titolo', 26); t('prezzo', 7); t('scritta', 36); if (!Array.isArray(s.giorni) || s.giorni.length < 3 || s.giorni.length > 4 || !s.giorni.every(v => Array.isArray(v) && typeof v[0] === 'string' && v[0] && v[0].length <= 10 && Number.isInteger(v[1]) && v[1] > 0 && v[1] < 6)) ko.push('3 o 4 giorni [nome 10, ordini da 1 a 5]'); },
  disegna(c, s) {
    const { ev, b, C, box, tw, entra, riga, esc } = c, quando = tempi(c, s), n = s.giorni.length, ht = 56, hs = 88, gap = 24, w = (b.w - gap * (n - 1)) / n, H = b.h - ht - hs - 32, hn = 60, hr = (H - hn - 16) / 5, wf = fondo(c, s);
    box('l', b.x, b.y, b.w, ht, 'mo', '', `<div class="mo mo-l" style="left:0;top:4px;font-size:38px;">${esc(s.titolo)}</div><div class="mo" style="right:0;top:8px;font-family:Inter,sans-serif;font-size:32px;color:${C.testo};">esempio</div>`); entra('l', { opacity: 0 }, { opacity: 1, duration: 0.25 }, 0);
    let prima = 0;
    s.giorni.forEach((g, j) => {
      const x = b.x + j * (w + gap), y = b.y + ht + 8, t = Math.max(prima, quando(j, 0.4 + j * 0.9));
      box('d' + j, x, y, w, H, 'mo-c', 'box-sizing:border-box;', `<div class="mo mo-f mo-t" style="left:0;top:0;width:100%;height:${hn}px;background:${C.carta2};font-size:${riga(g[0], w - 30, 38, 0.62)}px;">${esc(g[0])}</div>`); entra('d' + j, { opacity: 0, y: 20 }, { opacity: 1, y: 0, duration: 0.3 }, 0.05 + j * 0.06);
      // ogni ordine e uno scontrino che si appoggia sopra gli altri, dal basso
      for (let k = 0; k < g[1]; k++) { const e = `o${j}-${k}`; box(e, x + 18, y + H - 10 - (k + 1) * hr, w - 36, hr - 8, 'mo mo-f mo-t', `border-radius:12px;background:${C.ko};color:${C.suKo};font-size:${Math.max(32, Math.min(38, Math.round(hr * 0.6)))}px;`, esc(s.prezzo)); tw(e, { opacity: 0, y: -60 }, { opacity: 1, y: 0, duration: 0.3, ease: 'power2.in' }, t + k * 0.28); ev('comparsa', e); }
      prima = t + g[1] * 0.28 + 0.1;
    });
    box('z', b.x, b.y + b.h - hs, wf, hs, 'mo mo-f mo-t', `border-radius:20px;background:${C.ko};color:${C.suKo};font-size:${riga(s.scritta, wf - 50, 50, 0.6)}px;`, esc(s.scritta)); tw('z', { opacity: 0, scale: 0.94 }, { opacity: 1, scale: 1, duration: 0.35, ease: 'back.out(1.5)' }, Math.max(prima, quando(n, 0.6 + n * 0.9))); ev('errore', 'z');
  }
};
