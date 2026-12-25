/** copie: lo stesso prezzo tenuto in tre programmi; uno resta diverso, poi un solo originale li rimette d accordo.
 *  { esempio, prima, giusto, prezzo, sbagliato, quale, nomi: [3] }. tempi (facoltativo, secondi): le tre copie, quella diversa, l originale, l arrivo ai tre. */
'use strict';
const { tempi, esempio } = require('./disegni/tempi.js');
const { stringhe } = require('./disegni/spazio.js');
module.exports = {
  tipo: 'copie',
  controlla(s, t, ko) { esempio(s, ko); t('prima', 34); t('giusto', 34); t('prezzo', 7); t('sbagliato', 7); if (!stringhe(s.nomi, [14, 14, 14])) ko.push('tre nomi di 14 caratteri'); if (![0, 1, 2].includes(s.quale)) ko.push('quale: 0, 1 o 2'); if (s.sbagliato === s.prezzo) ko.push('il prezzo sbagliato deve essere diverso'); },
  disegna(c, s) {
    const { ev, id, b, C, box, tw, entra, to, riga, esc } = c, quando = tempi(c, s), hf = Math.round(b.h * 0.34), salto = 44, gap = 26, w = (b.w - gap * 2) / 3, y = b.y + hf + salto, h = b.h - hf - salto, fp = Math.min(96, riga('0000000', w - 60, 96, 0.62));
    const q = [0, 1, 2].map(j => quando(j, 0.4 + j * 0.5)), t1 = Math.max(q[2] + 0.4, quando(3, 2)), t2 = Math.max(t1 + 0.7, quando(4, 2.8)), t3 = Math.max(t2 + 0.5, quando(5, 3.4));
    const scritta = (x, col, e) => `<div class="mo mo-t"${e ? ` id="${id}-${e}"` : ''} style="left:40px;top:0;height:100%;display:flex;align-items:center;white-space:nowrap;color:${col};font-size:${riga(x, b.w - 250, 62, 0.62)}px;">${esc(x)}</div>`;
    box('a', b.x, b.y, b.w, hf, 'mo-c', 'box-sizing:border-box;', scritta(s.prima, C.avorio, 'at') + `<div class="mo" style="right:34px;bottom:14px;font-family:Inter,sans-serif;font-size:32px;color:${C.testo};">esempio</div>`); entra('a', { opacity: 0, y: 20 }, { opacity: 1, y: 0, duration: 0.35, ease: 'power3.out' }, 0);
    s.nomi.forEach((n, j) => {
      const x = b.x + j * (w + gap), st = `left:30px;bottom:26px;font-size:${fp}px;`;
      box('l' + j, x + w / 2 - 4, b.y + hf, 8, salto, 'mo', `background:${C.pieno};transform-origin:50% 0;`); tw('l' + j, { opacity: 0, scaleY: 0 }, { opacity: 1, scaleY: 1, duration: 0.3 }, t3 - 0.25);
      box('p' + j, x, y, w, h, 'mo-c', 'box-sizing:border-box;', `<div class="mo mo-t" style="left:30px;top:24px;white-space:nowrap;font-size:${riga(n, w - 60, 46, 0.64)}px;">${esc(n)}</div><div class="mo mo-t" id="${id}-v${j}" style="${st}">${esc(s.prezzo)}</div>` + (j === s.quale ? `<div class="mo mo-t" id="${id}-e" style="${st}color:${C.ko};opacity:0;">${esc(s.sbagliato)}</div><div class="mo mo-t" id="${id}-z" style="${st}color:${C.ok};opacity:0;">${esc(s.prezzo)}</div>` : ''));
      // la copia esce dalla scheda di prima, spostata: si capisce che si moltiplica
      tw('p' + j, { opacity: 0, x: j ? -w * 0.6 : 0, y: j ? 0 : 24 }, { opacity: 1, x: 0, y: 0, duration: 0.4, ease: 'power3.out' }, q[j]); ev('comparsa', 'p' + j);
      to('p' + j, { borderColor: C.ok, duration: 0.25 }, t3 + 0.1 * j); if (j !== s.quale) to('v' + j, { color: C.ok, duration: 0.25 }, t3 + 0.1 * j);
    });
    const k = s.quale; to('v' + k, { opacity: 0, y: -18, duration: 0.15 }, t1); tw('e', { opacity: 0, y: 24 }, { opacity: 1, y: 0, duration: 0.3 }, t1 + 0.15); to('p' + k, { borderColor: C.ko, duration: 0.25 }, t1); ev('errore', 'e');
    box('g', b.x, b.y, b.w, hf, 'mo', `border-radius:22px;background:${C.pieno};`, scritta(s.giusto, C.suPieno) + `<div class="mo" style="right:34px;bottom:14px;font-family:Inter,sans-serif;font-size:32px;color:${C.suPieno};">esempio</div>`); tw('g', { opacity: 0, y: -30 }, { opacity: 1, y: 0, duration: 0.4, ease: 'power3.out' }, t2); ev('conferma', 'g'); to('at', { opacity: 0, duration: 0.12 }, t2 - 0.14); to('a', { opacity: 0, duration: 0.15 }, t2 + 0.3);   // la scritta di prima esce, poi entra l altra: mai due sovrapposte
    to('e', { opacity: 0, y: -18, duration: 0.15 }, t3); tw('z', { opacity: 0, y: 24 }, { opacity: 1, y: 0, duration: 0.3 }, t3 + 0.15); ev('conferma', 'z');
  }
};
