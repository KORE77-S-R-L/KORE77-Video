/** margine: quanto resta di una vendita, canale per canale. Le barre sono in scala: costo, commissioni e quello che resta (margine).
 *  { esempio, voci: [[canale, prezzo, costo, commissioni]] 2 o 3, numeri interi in euro, scritta, nota (facoltativa): al posto di "esempio, IVA esclusa", comincia con esempio }. tempi (facoltativo, secondi): una barra alla volta, poi scritta. */
'use strict';
const { tempi, esempio } = require('./disegni/tempi.js');
const { largo, fondo } = require('./disegni/spazio.js');
module.exports = {
  tipo: 'margine',
  controlla(s, t, ko) {
    esempio(s, ko); t('scritta', 36); if (s.nota != null) { t('nota', s.larga && !s.stretta ? 46 : 34); if (!/^esempio/.test(s.nota)) ko.push('la nota comincia con esempio'); }
    if (!Array.isArray(s.voci) || s.voci.length < 2 || s.voci.length > 3) { ko.push('2 o 3 voci [canale, prezzo, costo, commissioni]'); return; }
    const mx = Math.max(...s.voci.map(v => Number(v && v[1]) || 0));
    s.voci.forEach((v, i) => {
      if (!Array.isArray(v) || typeof v[0] !== 'string' || !v[0] || v[0].length > 14 || !v.slice(1, 4).every(Number.isInteger) || v.length !== 4 || v[1] > 999 || v[2] < 1 || v[3] < 0) { ko.push(`voce ${i + 1} non valida`); return; }
      const m = v[1] - v[2] - v[3];
      if (m < mx * 0.18) ko.push(`voce ${i + 1}: il margine disegnato e troppo piccolo per la scritta`);
    });
  },
  disegna(c, s) {
    const { ev, id, b, C, box, tw, entra, apre, riga, esc, r2 } = c, quando = tempi(c, s), n = s.voci.length, hs = 84, ht = 56, hl = 44, gap = 26, H = b.h - hs - 24 - hl - 14, h = (H - gap * (n - 1)) / n, hb = Math.min(150, h - ht), mx = Math.max(...s.voci.map(v => v[1])), W = largo(c), wn = W ? b.w : b.w - 330;
    // legenda in alto: i colori valgono per tutte le barre. In verticale, o se e lunga, la nota non ci sta accanto: va sulla riga del primo canale
    const lg = [['costo', C.velaTesto(0.35)], ['commissioni', C.ko], ['margine', C.ok]].map(v => `<span style="display:inline-flex;align-items:center;margin-right:40px;"><i style="display:inline-block;width:30px;height:30px;border-radius:8px;margin-right:12px;background:${v[1]};"></i>${v[0]}</span>`).join('');
    box('l', b.x, b.y, b.w, hl, 'mo', `font-family:Inter,sans-serif;font-size:32px;color:${C.testo};white-space:nowrap;`, lg + `<span style="position:absolute;right:0;${W && !(s.nota && s.nota.length > 34) ? '' : `top:${hl + 14 + 9}px;`}">${esc(s.nota || 'esempio, IVA esclusa')}</span>`); entra('l', { opacity: 0 }, { opacity: 1, duration: 0.3 }, 0);
    s.voci.forEach((v, j) => {
      const y = b.y + hl + 14 + j * (h + gap), t = quando(j, 0.3 + j * 1.1), u = b.w / mx, m = v[1] - v[2] - v[3], w = [v[2] * u, v[3] * u, m * u], x = [0, w[0], w[0] + w[1]];
      box('n' + j, b.x, y, b.w, ht, 'mo mo-t', `font-size:${riga(v[0] + ' 000 \u20ac', wn, 44, 0.62)}px;`, `${esc(v[0])} <span style="color:${C.oro};">${v[1]} &euro;</span>`); if (!entra('n' + j, { opacity: 0, x: -30 }, { opacity: 1, x: 0, duration: 0.35, ease: 'power3.out' }, t)) ev('comparsa', 'n' + j);
      if (apre) box('v' + j, b.x, y + ht, v[1] * u, hb, 'mo', `box-sizing:border-box;border-radius:18px;border:3px dashed ${C.bordo};`);   // il posto della barra si vede da subito
      const seg = (k, col, tc, q, r) => { if (w[k] < 1) return; box(k + 's' + j, b.x + x[k], y + ht, w[k], hb, 'mo mo-f mo-t', `background:${col};color:${tc};border-radius:${r};transform-origin:0 50%;`); tw(k + 's' + j, { scaleX: 0 }, { scaleX: 1, duration: 0.45, ease: 'power2.out' }, t + 0.2 + k * 0.35);
        // il numero sta sopra la barra e compare quando e ferma: dentro si schiacciava mentre cresceva
        if (w[k] > 110) { box(k + 'q' + j, b.x + x[k], y + ht, w[k], hb, 'mo mo-f mo-t', `color:${tc};font-size:${Math.min(60, riga(q, w[k] - 16, 60, 0.62))}px;`, esc(q)); tw(k + 'q' + j, { opacity: 0 }, { opacity: 1, duration: 0.2 }, t + 0.65 + k * 0.35); } };
      seg(0, C.velaTesto(0.35), C.avorio, v[2] + ' \u20ac', '18px 0 0 18px'); seg(1, C.ko, C.suKo, v[3] + ' \u20ac', '0'); seg(2, C.ok, C.suPieno === '#0F172A' ? '#0F172A' : '#FFFFFF', m + ' \u20ac', '0 18px 18px 0');
    });
    const wf = fondo(c, s); box('z', b.x, b.y + b.h - hs, wf, hs, 'mo mo-f mo-t', `font-size:${riga(s.scritta, wf - 40, 52, 0.6)}px;`, esc(s.scritta)); tw('z', { opacity: 0, y: 14 }, { opacity: 1, y: 0, duration: 0.35 }, quando(n, 0.3 + n * 1.1)); ev('conferma', 'z');
  }
};
