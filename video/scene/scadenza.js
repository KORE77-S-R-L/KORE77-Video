/** scadenza: un canale torna da solo al prezzo pieno, l altro aspetta una persona che non c e.
 *  { esempio, canali: [[nome, chi lo segue], [nome, chi lo segue]], pieno, sconto, giorno, compito, assenza }. tempi (facoltativo, secondi): il primo torna al prezzo pieno, il compito sul secondo, l assenza. */
'use strict';
const { tempi, esempio } = require('./disegni/tempi.js');
const D2 = require('./disegni/canali.js');
module.exports = {
  tipo: 'scadenza',
  controlla(s, t, ko) { esempio(s, ko); D2.controlla(s, t, ko); t('giorno', 24); t('compito', 34); t('assenza', 14); },
  disegna(c, s) {
    const { ev, id, b, C, box, tw, entra, to, riga, esc } = c, quando = tempi(c, s), hg = 72, hc = 112, B = Object.assign({}, b, { y: b.y + hg + 20 }), h = b.h - hg - 20 - hc - 20;
    const t0 = quando(0, 1), t1 = Math.max(t0 + 0.5, quando(1, 2)), t2 = Math.max(t1 + 0.5, quando(2, 3));
    box('g', b.x, b.y, b.w, hg, 'mo', '', `<div class="mo mo-f mo-t" style="left:0;top:0;height:100%;padding:0 34px;border-radius:36px;background:${C.pieno};color:${C.suPieno};font-size:38px;white-space:nowrap;">${esc(s.giorno)}</div><div class="mo" style="right:0;top:18px;font-family:Inter,sans-serif;font-size:32px;color:${C.testo};">esempio</div>`); entra('g', { opacity: 0 }, { opacity: 1, duration: 0.25 }, 0);
    D2.schede(Object.assign({}, c, { b: B }), s, h);
    [0, 1].forEach(j => { to('a' + j, { opacity: 0, duration: 0.01 }, 0); tw('s' + j, { opacity: 0 }, { opacity: 1, duration: 0.2 }, 0.05); });
    to('s0', { opacity: 0, y: -18, duration: 0.15 }, t0); tw('z0', { opacity: 0, y: 26 }, { opacity: 1, y: 0, duration: 0.3, ease: 'power3.out' }, t0 + 0.15); ev('conferma', 'z0'); to('r0', { borderColor: C.ok, duration: 0.25 }, t0);
    // il compito da spuntare, con la casella che resta vuota
    const yc = B.y + h + 20, wa = Math.min(230, b.w * 0.3);
    box('k', b.x, yc, b.w, hc, 'mo-c', `box-sizing:border-box;border-color:${C.ko};`, `<div class="mo" style="left:26px;top:50%;width:44px;height:44px;margin-top:-22px;box-sizing:border-box;border-radius:10px;border:5px solid ${C.ko};"></div><div class="mo mo-t" style="left:90px;top:0;height:100%;display:flex;align-items:center;white-space:nowrap;font-size:${riga(s.compito, b.w - 130 - wa, 44, 0.6)}px;">${esc(s.compito)}</div>`);
    tw('k', { opacity: 0, y: 24 }, { opacity: 1, y: 0, duration: 0.35, ease: 'power3.out' }, t1); ev('comparsa', 'k');
    box('w', b.x + b.w - wa - 16, yc + 20, wa - 4, hc - 40, 'mo mo-f mo-t', `border-radius:36px;background:${C.ko};color:${C.suKo};font-size:${riga(s.assenza, wa - 30, 38, 0.6)}px;white-space:nowrap;`, esc(s.assenza));
    tw('w', { opacity: 0, scale: 0.8 }, { opacity: 1, scale: 1, duration: 0.3, ease: 'back.out(1.6)' }, t2); ev('errore', 'w'); to('s1', { color: C.ko, duration: 0.3 }, t2); to('r1', { borderColor: C.ko, duration: 0.3 }, t2);
  }
};
