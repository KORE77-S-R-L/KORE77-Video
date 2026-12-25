/** attorno: lo stesso capo al centro e i suoi prezzi, ognuno nel posto dove vive; alla fine si stringono attorno al capo. Solo 16:9.
 *  { esempio, capo, disegno, prezzi: [[nome, prezzo, posto, nota?]] da 2 a 4, posto: cartellino, listino o finestra }. Dal primo fotogramma ci sono il primo prezzo e i posti degli altri, con il nome e un punto di domanda.
 *  tempi (facoltativo, secondi): un istante per prezzo, poi quando si stringono. */
'use strict';
const { capo, CAPI } = require('./disegni/capo.js');
const { tempi, esempio } = require('./disegni/tempi.js');
const { stringhe } = require('./disegni/spazio.js');
const POSTI = ['cartellino', 'listino', 'finestra'];
module.exports = {
  tipo: 'attorno',
  controlla(s, t, ko) {
    esempio(s, ko); t('capo', 18); if (CAPI.indexOf(s.disegno) < 0) ko.push('disegno sconosciuto'); if (s.larga !== true || s.stretta) ko.push('solo nel 16:9 intero');
    if (!Array.isArray(s.prezzi) || s.prezzi.length < 2 || s.prezzi.length > 4 || !s.prezzi.every(v => stringhe(v, [12, 7, 10, 8].slice(0, Array.isArray(v) && v.length === 4 ? 4 : 3)) && POSTI.indexOf(v[2]) >= 0)) ko.push('da 2 a 4 prezzi [nome 12, prezzo 7, posto]');
  },
  disegna(c, s) {
    const { ev, b, C, box, tw, entra, to, riga, esc, nasc } = c, quando = tempi(c, s), n = s.prezzi.length, w = 336, h = 204, gap = b.h - h * 2 - 24, px = Math.round(Math.min(b.w - w * 2 - 40, b.h - 96)), cx = b.x + b.w / 2;
    box('capo', cx - px / 2, b.y, px, px, 'mo', nasc, capo(s.disegno, px, C)); entra('capo', { opacity: 0, scale: 0.94 }, { opacity: 1, scale: 1, duration: 0.4 }, 0);
    box('nome', cx - 220, b.y + b.h - 92, 440, 92, 'mo', 'text-align:center;' + nasc, `<div class="mo mo-t" style="left:0;width:100%;top:0;font-size:${riga(s.capo, 400, 40, 0.64)}px;">${esc(s.capo)}</div><div class="mo" style="left:0;width:100%;bottom:4px;font-family:Inter,sans-serif;font-size:32px;color:${C.testo};">esempio</div>`); entra('nome', { opacity: 0 }, { opacity: 1, duration: 0.3 }, 0.1);
    s.prezzi.forEach(([nome, prezzo, posto, nota], j) => {
      const dx = j > 1, x = dx ? b.x + b.w - w : b.x, y = b.y + (j % 2) * (h + gap), giro = posto === 'cartellino' ? (j % 2 ? 3 : -3) : 0, e = 'p' + j, t = quando(j, j * 0.8), foro = posto === 'cartellino' ? 58 : 32;
      const segno = posto === 'cartellino' ? `<div class="mo" style="left:20px;top:${h / 2 - 14}px;width:22px;height:22px;border-radius:50%;box-sizing:border-box;border:4px solid ${C.oro};background:${C.fondo};"></div>` :
        posto === 'finestra' ? `<div class="mo" style="left:0;top:0;width:100%;height:36px;background:${C.carta2};"></div>` + [0, 1, 2].map(k => `<div class="mo" style="left:${22 + k * 24}px;top:11px;width:14px;height:14px;border-radius:50%;background:${C.velaTesto(0.45)};"></div>`).join('') :
        [0, 1].filter(() => !nota).map(k => `<div class="mo" style="right:28px;top:${34 + k * 20}px;width:${70 - k * 24}px;height:8px;border-radius:4px;background:${C.velaTesto(0.3)};"></div>`).join('') + `<div class="mo" style="left:0;bottom:0;width:100%;height:12px;background:${C.pieno};"></div>`;
      const su = (posto === 'finestra' ? 52 : 34) - (nota ? 18 : 0), testi = (v, col) => `<div class="mo mo-l" style="left:${foro}px;top:${su}px;white-space:nowrap;font-size:${riga(nome, w - foro - (posto === 'listino' && !nota ? 116 : 24), 38, 0.62)}px;">${esc(nome)}</div><div class="mo mo-t" style="left:${foro}px;top:${su + (nota ? 80 : 50)}px;white-space:nowrap;font-size:${riga('0000000', w - foro - 24, 86, 0.5)}px;${col}">${esc(v)}</div>` + (nota ? `<div class="mo" style="left:${foro}px;top:${su + 46}px;font-family:Inter,sans-serif;font-size:32px;color:${C.testo};">${esc(nota)}</div>` : '');
      if (j) { box('o' + j, x, y, w, h, 'mo', `box-sizing:border-box;border:4px dashed ${C.bordo};border-radius:22px;transform:rotate(${giro}deg);`, testi('?', `color:${C.velaTesto(0.45)};`)); entra('o' + j, { opacity: 0 }, { opacity: 1, duration: 0.3 }, 0); }
      box(e, x, y, w, h, 'mo-c', `box-sizing:border-box;border-color:${C.oro};border-radius:${posto === 'listino' ? 6 : 22}px;` + (j ? nasc : ''), segno + testi(prezzo, ''));
      const fermo = { opacity: 1, scale: 1, x: 0, rotation: giro };
      if (!j) { entra(e, { opacity: 0, scale: 1.2, x: 0, rotation: giro }, Object.assign({ duration: 0.3 }, fermo), 0); [5, -3, 1.5, 0].forEach((g, k) => to(e, { rotation: giro + g, duration: 0.22, ease: 'sine.inOut' }, 0.15 + k * 0.22)); }
      // il cartellino si attacca, il foglio e la finestra arrivano dal loro lato
      else { tw(e, posto === 'cartellino' ? { opacity: 0, scale: 1.35, x: 40, rotation: giro * 3 } : { opacity: 0, scale: 1, x: dx ? 90 : -90, rotation: giro }, Object.assign({ duration: 0.35, ease: posto === 'cartellino' ? 'back.out(1.8)' : 'power3.out' }, fermo), t); to('o' + j, { opacity: 0, duration: 0.2 }, t); ev('comparsa', e); }
    });
    const tz = quando(n, n * 0.8 + 0.4); s.prezzi.forEach((v, j) => to('p' + j, { x: j > 1 ? -30 : 30, borderColor: C.ko, duration: 0.45, ease: 'power2.inOut' }, tz + j * 0.12)); ev('errore', 'p' + (n - 1));
  }
};
