/** misura: un capo grande con il metro su un punto e, accanto, il valore sbagliato barrato e quello giusto (2026-12-26). Sta anche in un riquadro basso.
 *  { esempio: true, disegno, voce (12), prima (8), valore (8) }. tempi (facoltativo, secondi): metro, valore giusto. */
'use strict';
const { capo, CAPI } = require('./disegni/capo.js');
const { tempi, esempio } = require('./disegni/tempi.js');
module.exports = {
  tipo: 'misura',
  controlla(s, t, ko) {
    esempio(s, ko); if (CAPI.indexOf(s.disegno) < 0) ko.push('disegno sconosciuto');
    t('voce', 12); t('prima', 8); t('valore', 8); if (s.prima && s.prima === s.valore) ko.push('i due valori devono essere diversi');
  },
  disegna(c, s) {
    const { ev, b, C, box, tw, to, riga, esc } = c, quando = tempi(c, s), h = b.h - 40, lato = Math.min(h, b.w * 0.5), px = lato - 40, y = b.y + (h - lato) / 2, x2 = b.x + lato + 40, w2 = b.w - lato - 40, q = px / 200;
    box('k', b.x, y, lato, lato, 'mo', `box-sizing:border-box;border-radius:28px;background:#FFFCF5;box-shadow:0 20px 50px ${C.ombra};`);
    box('c', b.x + 20, y + 20, px, px, 'mo', 'transform-origin:50% 0;', capo(s.disegno, px, C)); tw('c', { rotation: -2.4 }, { rotation: 0, duration: 1.2 * c.k, ease: 'back.out(3)' }, 0);
    // il metro copre il petto da una manica all altra
    box('m', b.x + 20 + 44 * q, y + 20 + 92 * q, 112 * q, 34, 'mo', `box-sizing:border-box;border-radius:6px;border:3px solid #0F172A;background:repeating-linear-gradient(90deg,#0F172A 0px,#0F172A 3px,#F3C94B 3px,#F3C94B 18px);transform-origin:0% 50%;`);
    const t = quando(0, 0.4), t2 = Math.max(t + 0.5, quando(1, 1.1)); tw('m', { scaleX: 0 }, { scaleX: 1, duration: 0.45, ease: 'power2.out' }, t); ev('spostamento', 'm');
    const f = riga(s.valore, w2, 130, 0.66), fp = Math.round(f * 0.6);
    box('v', x2, y + lato * 0.08, w2, 60, 'mo mo-l', `font-size:${riga(s.voce, w2, 50, 0.64)}px;`, esc(s.voce));
    box('p', x2, y + lato * 0.3, s.prima.length * fp * 0.66, fp * 1.1, 'mo mo-t', `white-space:nowrap;font-size:${fp}px;color:${C.ko};`, esc(s.prima)); box('b', x2 - 6, y + lato * 0.3 + fp * 0.52, s.prima.length * fp * 0.62, 8, 'mo', `background:${C.ko};transform-origin:0% 50%;`);
    tw('b', { scaleX: 0 }, { scaleX: 1, duration: 0.25, ease: 'power2.out' }, t2 - 0.2); to('p', { opacity: 0.75, duration: 0.2 }, t2);
    box('g', x2, y + lato * 0.56, w2, f * 1.1, 'mo mo-t', `white-space:nowrap;font-size:${f}px;color:${C.ok};`, esc(s.valore)); tw('g', { opacity: 0, scale: 0.8, transformOrigin: '0% 50%' }, { opacity: 1, scale: 1, duration: 0.35, ease: 'back.out(1.8)' }, t2); ev('conferma', 'g');
    box('es', b.x, b.y + b.h - 36, b.w, 36, 'mo', `text-align:right;font-family:Inter,sans-serif;font-size:32px;line-height:36px;color:${C.testo};`, 'esempio');
  }
};
