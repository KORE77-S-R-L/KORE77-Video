/** avvio: la promozione parte, un canale alla volta e ognuno a mano sua. Sotto, il canale che non cambia.
 *  { esempio, canali: [[nome, chi lo segue], [nome, chi lo segue]], pieno, sconto, fisso: [nome, prezzo], nota }. tempi (facoltativo, secondi): primo canale, secondo, nota. */
'use strict';
const { tempi, esempio } = require('./disegni/tempi.js');
const { fondo, stringhe } = require('./disegni/spazio.js');
const D2 = require('./disegni/canali.js');
module.exports = {
  tipo: 'avvio',
  controlla(s, t, ko) { esempio(s, ko); D2.controlla(s, t, ko); t('nota', 22); if (!stringhe(s.fisso, [14, 7])) ko.push('fisso [nome 14, prezzo 7]'); },
  disegna(c, s) {
    const { ev, b, C, box, tw, entra, to, esc } = c, quando = tempi(c, s), hf = 104, h = b.h - hf - 24, wf = fondo(c, s); let t = 0;
    D2.schede(c, s, h);
    s.canali.forEach((v, j) => { t = Math.max(t + (j ? 0.4 : 0), quando(j, 0.8 + j)); to('a' + j, { opacity: 0, y: -18, duration: 0.15 }, t); tw('s' + j, { opacity: 0, y: 26 }, { opacity: 1, y: 0, duration: 0.3, ease: 'power3.out' }, t + 0.15); ev('comparsa', 's' + j); to('r' + j, { borderColor: C.oro, duration: 0.25 }, t); });
    box('f', b.x, b.y + h + 24, wf, hf, 'mo-c', 'box-sizing:border-box;box-shadow:none;', `<div class="mo mo-t" style="left:34px;top:0;height:100%;display:flex;align-items:center;font-size:42px;">${esc(s.fisso[0])}<span style="margin-left:28px;">${esc(s.fisso[1])}</span></div><div class="mo" style="right:34px;top:0;height:100%;display:flex;align-items:center;font-family:Inter,sans-serif;font-size:32px;color:${C.testo};">${esc(s.nota)} (esempio)</div>`);
    entra('f', { opacity: 0 }, { opacity: 0.45, duration: 0.3 }, 0.25); to('f', { opacity: 1, borderColor: C.oro, duration: 0.3 }, Math.max(t + 0.4, quando(2, 2.8)));
  }
};
