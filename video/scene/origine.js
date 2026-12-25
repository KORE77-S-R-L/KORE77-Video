/** origine: il programma scelto come fonte riceve il prezzo da un altro posto; l etichetta passa dove il dato nasce davvero.
 *  { esempio, comodo: [nome, sotto], vero: [nome, sotto], domanda, prezzo, scelta, giusta, nota }. tempi (facoltativo, secondi): il posto vero, la copia, l etichetta giusta, la nota. */
'use strict';
const { tempi, esempio } = require('./disegni/tempi.js');
const { stringhe, testo } = require('./disegni/spazio.js');
module.exports = {
  tipo: 'origine',
  controlla(s, t, ko) { esempio(s, ko); [['comodo', s.comodo], ['vero', s.vero]].forEach(q => { if (!stringhe(q[1], [18, 24])) ko.push(q[0] + ': nome di 18 caratteri e riga di 24'); }); t('domanda', 34); t('prezzo', 7); t('scelta', 18); t('giusta', 16); t('nota', 40); },
  disegna(c, s) {
    const { ev, id, b, C, box, tw, entra, to, riga, esc } = c, quando = tempi(c, s), hn = 84, he = 70, y = b.y + he + 14, h = b.h - he - 14 - hn - 24, w = Math.round(b.w * 0.41), x2 = b.x + b.w - w, L = x2 - b.x - w;
    const t0 = quando(0, 1), t1 = Math.max(t0 + 0.5, quando(1, 1.8)), t2 = Math.max(t1 + 0.9, quando(2, 2.8)), t3 = quando(3, 3.4), f = 88;
    const scheda = (v, p) => `<div class="mo mo-t" style="left:32px;top:24px;white-space:nowrap;font-size:${riga(v[0], w - 60, 46, 0.62)}px;">${esc(v[0])}</div><div class="mo" style="left:32px;top:82px;white-space:nowrap;font-family:Inter,sans-serif;font-size:${riga(v[1], w - 60, 34, 0.56)}px;color:${C.testo};">${esc(v[1])}</div><div class="mo mo-t" id="${id}-${p}" style="left:32px;bottom:20px;font-size:${f}px;">${esc(s.prezzo)}</div>`;
    const etichetta = (k, x, z, fondo, sopra) => box(k, x, b.y, w, he, 'mo', '', `<div class="mo mo-f mo-t" style="left:0;top:0;height:100%;padding:0 30px;border-radius:35px;background:${fondo};color:${sopra};font-size:36px;white-space:nowrap;">${esc(z)}</div>`);
    box('c', x2, y, w, h, 'mo-c', 'box-sizing:border-box;', scheda(s.comodo, 'pc')); entra('c', { opacity: 0, x: 30 }, { opacity: 1, x: 0, duration: 0.35, ease: 'power3.out' }, 0);
    etichetta('ec', x2, s.scelta, C.pieno, C.suPieno); tw('ec', { opacity: 0, y: 16 }, { opacity: 1, y: 0, duration: 0.3 }, 0.35); ev('comparsa', 'ec');
    box('d', b.x, y, w, h, 'mo mo-f mo-t', `box-sizing:border-box;border-radius:22px;border:3px dashed ${C.bordo};padding:0 36px;text-align:center;text-wrap:balance;line-height:1.2;font-size:${testo(s.domanda, w - 80, h - 40, 52) || 36}px;`, esc(s.domanda)); tw('d', { opacity: 0 }, { opacity: 1, duration: 0.3 }, 0.7); to('d', { opacity: 0, duration: 0.2 }, t0);
    box('v', b.x, y, w, h, 'mo-c', 'box-sizing:border-box;', scheda(s.vero, 'pv')); tw('v', { opacity: 0, x: -40 }, { opacity: 1, x: 0, duration: 0.4, ease: 'power3.out' }, t0 + 0.15); ev('comparsa', 'v');
    box('f', b.x + w + 14, y + h / 2 - 4, L - 28, 8, 'mo', `background:${C.pieno};transform-origin:0 50%;`, `<div class="mo" style="right:-6px;top:-14px;width:0;height:0;border-left:26px solid ${C.pieno};border-top:18px solid transparent;border-bottom:18px solid transparent;"></div>`); tw('f', { opacity: 0, scaleX: 0 }, { opacity: 1, scaleX: 1, duration: 0.4 }, t1 - 0.2);
    box('es', b.x + w, y + h - 46, L, 40, 'mo mo-f', `font-family:Inter,sans-serif;font-size:32px;color:${C.testo};`, 'esempio'); entra('es', { opacity: 0 }, { opacity: 1, duration: 0.25 }, 0);
    // il prezzo passa dal foglio al programma
    box('t', b.x + w - 60, y + h / 2 - 36, 170, 72, 'mo mo-f mo-t', `border-radius:36px;background:${C.pieno};color:${C.suPieno};font-size:38px;opacity:0;`, esc(s.prezzo));
    to('t', { opacity: 1, duration: 0.1 }, t1); to('t', { x: L - 40, duration: 0.7, ease: 'power1.inOut' }, t1); to('t', { opacity: 0, duration: 0.15 }, t1 + 0.7); ev('spostamento', 't');
    to('ec', { opacity: 0, duration: 0.2 }, t2); etichetta('ev', b.x, s.giusta, C.ok, C.suKo); tw('ev', { opacity: 0, x: L + w }, { opacity: 1, x: 0, duration: 0.55, ease: 'power3.out' }, t2 + 0.05); ev('conferma', 'ev');
    to('v', { borderColor: C.ok, duration: 0.25 }, t2 + 0.4); to('pv', { color: C.ok, duration: 0.25 }, t2 + 0.4);
    box('n', b.x, b.y + b.h - hn, b.w, hn, 'mo mo-f mo-t', `font-size:${riga(s.nota, b.w - 40, 50, 0.6)}px;`, esc(s.nota)); tw('n', { opacity: 0, y: 14 }, { opacity: 1, y: 0, duration: 0.35 }, t3);
  }
};
