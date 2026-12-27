/** facciata: la vetrina si rifa, il lavoro dietro resta quello di prima. Prima e dopo sono la stessa finestra: la nuova copre la vecchia.
 *  { prima, dopo: nomi della finestra, dietro: [3 cose che non cambiano], etichetta, esito }. tempi (facoltativo, secondi): cambio, dietro, esito. */
'use strict';
const { tempi } = require('./disegni/tempi.js');
module.exports = {
  tipo: 'facciata',
  controlla(s, t, ko) {
    t('prima', 22); t('dopo', 22); t('etichetta', 30); t('esito', 34);
    if (!Array.isArray(s.dietro) || s.dietro.length !== 3 || s.dietro.some(v => typeof v !== 'string' || !v || v.length > 13)) ko.push('dietro: 3 voci di 13 caratteri');
  },
  disegna(c, s) {
    const { ev, b, C, box, tw, to, riga, esc, r2 } = c, quando = tempi(c, s), he = 92, hp = 88, hl = 52, hf = b.h - he - hp - hl - 24, t0 = quando(0, 0.45), t1 = Math.max(t0 + 0.6, quando(1, 1.7)), t2 = quando(2, 2.8);
    const barra = 62, g = 24, wc = (b.w - 6 - g * 4) / 3, hc = hf - barra - 6 - g * 2, fn = riga(s.prima.length > s.dopo.length ? s.prima : s.dopo, b.w - 200, 34, 0.62);
    // finestra di un negozio online: tre schede prodotto; vecchia spenta, nuova con foto piena e pulsante
    const finestra = nuova => `<div class="mo" style="left:0;top:0;width:100%;height:${barra}px;background:${nuova ? C.pieno : C.carta2};"></div>` +
      [0, 1, 2].map(i => `<i class="mo" style="left:${26 + i * 26}px;top:${barra / 2 - 7}px;width:14px;height:14px;border-radius:7px;background:${nuova ? C.suPieno : C.testo};opacity:${nuova ? 0.55 : 0.5};"></i>`).join('') +
      `<div class="mo mo-t" style="left:124px;top:0;height:${barra}px;display:flex;align-items:center;font-size:${fn}px;color:${nuova ? C.suPieno : C.testo};">${esc(nuova ? s.dopo : s.prima)}</div>` +
      [0, 1, 2].map(i => `<div class="mo" style="left:${r2(g + i * (wc + g))}px;top:${barra + g}px;width:${r2(wc)}px;height:${r2(hc)}px;border-radius:${nuova ? 16 : 4}px;background:${nuova ? C.fondo : C.carta2};border:2px solid ${C.bordo};box-sizing:border-box;overflow:hidden;">` +
        `<div class="mo" style="left:0;top:0;width:100%;height:58%;background:${nuova ? C.pieno : C.velaTesto(0.18)};opacity:${nuova ? 0.85 - i * 0.2 : 1};"></div><div class="mo" style="left:12%;top:66%;width:${nuova ? 62 : 76}%;height:7%;border-radius:4px;background:${C.velaTesto(nuova ? 0.75 : 0.35)};"></div>` +
        `<div class="mo" style="left:12%;top:80%;width:${nuova ? 44 : 50}%;height:${nuova ? 12 : 7}%;border-radius:${nuova ? 20 : 4}px;background:${nuova ? C.pieno : C.velaTesto(0.35)};"></div></div>`).join('');
    box('v', b.x, b.y, b.w, hf, 'mo-c', 'box-sizing:border-box;', finestra(false));
    c.tieni(0, t0, 1);   // la piattaforma vecchia si legge prima di essere coperta
    box('n', b.x, b.y, b.w, hf, 'mo-c', `box-sizing:border-box;border-color:${C.oro};clip-path:inset(0 100% 0 0);`, finestra(true));
    tw('n', { clipPath: 'inset(0 100% 0 0)' }, { clipPath: 'inset(0 0% 0 0)', duration: 0.7, ease: 'power2.inOut' }, t0); ev('conferma', 'n');
    const yl = b.y + hf + 8, yp = yl + hl, wp = (b.w - 40) / 3, fp = riga(s.dietro.reduce((m, v) => (v.length > m.length ? v : m), ''), wp - 30, 38, 0.64);
    box('l', b.x, yl, b.w, hl, 'mo mo-l', `display:flex;align-items:center;font-size:${riga(s.etichetta, b.w, 36, 0.62)}px;`, esc(s.etichetta));
    s.dietro.forEach((v, j) => {
      box('d' + j, b.x + j * (wp + 20), yp, wp, hp, 'mo mo-f mo-t', `box-sizing:border-box;border-radius:16px;border:3px solid ${C.bordo};background:${C.carta};font-size:${fp}px;`, esc(v));
      to('d' + j, { borderColor: C.ko, color: C.ko, duration: 0.25 }, t1 + j * 0.22); ev('comparsa', 'd' + j);
    });
    box('e', b.x, b.y + b.h - he, b.w, he, 'mo mo-f mo-t', `border-radius:20px;background:${C.ko};color:${C.suKo};font-size:${riga(s.esito, b.w - 60, 50, 0.6)}px;opacity:0;`, esc(s.esito));
    tw('e', { opacity: 0, y: 16 }, { opacity: 1, y: 0, duration: 0.3, ease: 'power3.out' }, t2); ev('errore', 'e');
  }
};
