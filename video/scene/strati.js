/** strati: l elemento da solo cade, con le fondamenta sotto resta in piedi.
 *  { cima, sotto: [dal basso in alto] 1 o 2, sola } */
'use strict';
module.exports = {
  tipo: 'strati',
  controlla(s, t, ko) {
    t('cima', 10); t('sola', 32);
    if (!Array.isArray(s.sotto) || s.sotto.length < 1 || s.sotto.length > 2 || s.sotto.some(v => !v || v.length > 24)) ko.push('1 o 2 strati');
  },
  disegna(c, s) {
    const { ev, id, b, D, k, C, box, tw, entra, apre, to, riga, esc, r2, nasc } = c;
    const m = s.sotto.length, terra = b.y + b.h - 24, hs = Math.min(150, (b.h - 130) / (m + 1)), g = 14, wc = Math.round(b.w * 0.44);
    box('t', b.x, terra, b.w, 5, 'mo', `background:${C.velaTesto(0.4)};border-radius:3px;`);
    s.sotto.forEach((v, j) => {
      const w = Math.round(b.w * (m === 1 ? 0.8 : 0.94 - j * (0.26 / (m - 1)))), y = terra - (j + 1) * hs - j * g;
      if (apre) box('v' + j, b.x + (b.w - w) / 2, y, w, hs, 'mo', `box-sizing:border-box;border-radius:22px;border:3px dashed ${C.bordo};`);   // le fondamenta che mancano
      if (apre && j) to('v' + j, { opacity: 0, duration: 0.2 }, 0.5 * k);   // libera il posto della scritta
      box('s' + j, b.x + (b.w - w) / 2, y, w, hs, 'mo-c mo-f mo-t', `border-color:${C.oro};font-size:${riga(v, w - 60, 50, 0.64)}px;`, esc(v));
      tw('s' + j, { opacity: 0, x: j % 2 ? 380 : -380 }, { opacity: 1, x: 0, duration: 0.45, ease: 'power3.out' }, (1.75 + j * 0.4) * k); ev('comparsa', 's' + j);
    });
    box('c', b.x + (b.w - wc) / 2, terra - hs, wc, hs, 'mo-c mo-f mo-t', `border-color:${C.oro};font-size:${riga(s.cima, wc - 50, 58, 0.66)}px;transform-origin:0% 100%;`, esc(s.cima));
    box('o', b.x, terra - hs - 170, b.w, 60, 'mo mo-f mo-l', `color:${C.ko};font-size:${riga(s.sola, b.w - 40, 42, 0.62)}px;opacity:0;`, esc(s.sola));
    if (!entra('c', { opacity: 0, y: -220 }, { opacity: 1, y: 0, duration: 0.35, ease: 'bounce.out' }, 0.05)) ev('comparsa', 'c');
    to('c', { rotation: -11, borderColor: C.ko, duration: 0.35, ease: 'power2.in' }, 0.6 * k); ev('errore', 'c'); tw('o', { opacity: 0 }, { opacity: 1, duration: 0.25 }, 0.75 * k);
    to('o', { opacity: 0, duration: 0.2 }, 1.55 * k); c.tieni(0.75 * k + (c.reel ? 0.25 : 0), 1.55 * k, 1);   // la scritta si legge prima di sparire
    to('c', { rotation: 0, y: -m * (hs + g) - 40, borderColor: C.bordo, duration: 0.4, ease: 'power2.out' }, 1.6 * k);
    to('c', { y: -m * (hs + g), duration: 0.25, ease: 'bounce.out' }, (1.75 + m * 0.4) * k + 0.1);
    to('c', { backgroundColor: C.pieno, color: C.suPieno, borderColor: C.pieno, duration: 0.25 }, (1.75 + m * 0.4) * k + 0.3); ev('conferma', 'c');
  }
};
