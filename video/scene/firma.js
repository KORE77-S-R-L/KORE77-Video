/** firma: il prezzo sul sito scende verso il listino di chi compra per rivendere, e l ordine resta senza firma.
 *  { esempio, sopra, prezzi: [3], listino: [nome, prezzo], ordine, riga, firma, domanda }. tempi (facoltativo, secondi): il prezzo scende, il listino, la domanda. */
'use strict';
const { tempi, esempio } = require('./disegni/tempi.js');
const { stringhe } = require('./disegni/spazio.js');
module.exports = {
  tipo: 'firma',
  controlla(s, t, ko) { esempio(s, ko); t('sopra', 20); if (!stringhe(s.prezzi, [7, 7, 7])) ko.push('tre prezzi di 7 caratteri'); if (!stringhe(s.listino, [18, 7])) ko.push('listino: nome di 18 caratteri e prezzo'); t('ordine', 22); t('riga', 20); t('firma', 12); t('domanda', 32); },
  disegna(c, s) {
    const { ev, id, b, C, box, tw, entra, to, riga, esc } = c, quando = tempi(c, s), hd = 100, h = b.h - hd - 24, gap = 28, w = Math.round(b.w * 0.45), x2 = b.x + w + gap, w2 = b.w - w - gap;
    const t0 = quando(0, 1), t1 = Math.max(t0 + 0.8, quando(1, 2)), t2 = Math.max(t1 + 0.4, quando(2, 3)), st = 'left:34px;top:88px;font-size:108px;';
    box('a', b.x, b.y, w, h, 'mo-c', 'box-sizing:border-box;', `<div class="mo mo-t" style="left:34px;top:24px;white-space:nowrap;font-size:${riga(s.sopra, w - 70, 42, 0.62)}px;">${esc(s.sopra)}</div>` + s.prezzi.map((p, j) => `<div class="mo mo-t" id="${id}-p${j}" style="${st}${j ? `opacity:0;color:${j === 2 ? C.ko : C.oro};` : ''}">${esc(p)}</div>`).join('') +
      `<div class="mo" style="left:34px;right:34px;bottom:92px;height:0;border-top:4px dashed ${C.bordo};"></div><div class="mo mo-t" id="${id}-l" style="left:34px;bottom:30px;white-space:nowrap;font-size:${riga(s.listino.join(' '), w - 90, 42, 0.62)}px;">${esc(s.listino[0])} <span style="color:${C.oro};">${esc(s.listino[1])}</span></div>`);
    entra('a', { opacity: 0, y: 24 }, { opacity: 1, y: 0, duration: 0.35, ease: 'power3.out' }, 0);
    [[0, 1, t0], [1, 2, Math.max(t0 + 0.5, t1 - 0.3)]].forEach(([da, a, t]) => { to('p' + da, { opacity: 0, y: 30, duration: 0.15 }, t); tw('p' + a, { opacity: 0, y: -40 }, { opacity: 1, y: 0, duration: 0.3, ease: 'power3.out' }, t + 0.12); ev(a === 2 ? 'errore' : 'spostamento', 'p' + a); });
    to('l', { scale: 1.06, transformOrigin: '0 50%', duration: 0.15 }, t1 + 0.4); to('l', { scale: 1, duration: 0.2 }, t1 + 0.6);
    // il foglio d ordine, con la riga della firma che resta vuota
    const righe = [0, 1].map(j => `<div class="mo" style="left:36px;top:${162 + j * 34}px;width:${j ? 46 : 70}%;height:14px;border-radius:7px;background:${C.velaTesto(0.25)};"></div>`).join('');
    box('o', x2, b.y, w2, h, 'mo-c', 'box-sizing:border-box;', `<div class="mo mo-t" style="left:36px;top:24px;white-space:nowrap;font-size:${riga(s.ordine, w2 - 72, 42, 0.62)}px;">${esc(s.ordine)}</div><div class="mo" style="left:36px;top:92px;font-family:Inter,sans-serif;font-size:36px;color:${C.testo};">${esc(s.riga)}</div>${righe}` +
      `<div class="mo" style="left:36px;bottom:34px;font-family:Inter,sans-serif;font-size:34px;color:${C.testo};">${esc(s.firma)}</div><div class="mo" id="${id}-fi" style="left:170px;right:180px;bottom:36px;height:0;border-top:5px solid ${C.avorio};"></div><div class="mo" style="right:34px;top:96px;font-family:Inter,sans-serif;font-size:32px;color:${C.testo};">esempio</div>`);
    entra('o', { opacity: 0, y: 24 }, { opacity: 1, y: 0, duration: 0.35, ease: 'power3.out' }, 0.12);
    // la penna si avvicina e si ferma prima di firmare
    box('pe', x2 + w2 - 170, b.y + h - 170, 120, 120, 'mo', '', `<svg width="120" height="120" viewBox="0 0 100 100" fill="none" stroke="${C.avorio}" stroke-width="6" stroke-linejoin="round"><path d="M10 90 L18 62 L70 10 L90 30 L38 82 Z M18 62 L38 82 M60 20 L80 40"/></svg>`);
    tw('pe', { opacity: 0, x: 60, y: -40 }, { opacity: 1, x: 0, y: 0, duration: 0.5, ease: 'power2.out' }, 0.6); to('pe', { x: -150, duration: 0.6, ease: 'power1.inOut' }, t1 - 0.2); to('pe', { x: 0, y: -14, duration: 0.5, ease: 'power2.out' }, t2);
    to('fi', { borderColor: C.ko, duration: 0.25 }, t2); to('o', { borderColor: C.ko, duration: 0.25 }, t2);
    box('q', b.x, b.y + h + 24, b.w, hd, 'mo mo-f mo-t', `border-radius:22px;background:${C.pieno};color:${C.suPieno};font-size:${riga(s.domanda, b.w - 60, 56, 0.6)}px;`, esc(s.domanda)); tw('q', { opacity: 0, y: 24 }, { opacity: 1, y: 0, duration: 0.35, ease: 'power3.out' }, t2); ev('comparsa', 'q');
  }
};
