/** misura: un capo grande con il metro su un punto e, accanto, il valore sbagliato barrato e quello giusto (2026-12-26). Sta anche in un riquadro basso.
 *  { esempio: true, disegno, voce (12), prima (8, facoltativa), valore (8), voce2 (12, facoltativa: il nome del valore giusto), fumetto (28) ed esito (28), facoltativi e solo
 *  nel riquadro alto }. Il metro c e solo quando i valori sono due: lungo con il primo, si accorcia con il secondo e resta il segno di dove arrivava; il capo non cambia. Riquadro alto: il capo si vede da vicino, sul petto. Senza prima si vede un valore solo. tempi (facoltativo, secondi): metro, valore giusto. */
'use strict';
const { capo, CAPI } = require('./disegni/capo.js');
const { tempi, esempio } = require('./disegni/tempi.js');
const CORTO = 0.84, r2 = x => Math.round(x * 100) / 100;   // quanto resta del metro con il valore giusto: segno che si vede da lontano, non una misura in scala
const NOTTE = '#0F172A', KO = '#B23A2A', OK = '#2F8A50', ORO = '#8A6A1F';   // sul cartoncino chiaro, uguali in tutti i temi
function vicino(c, s) {
  const { ev, id, b, C, box, tw, entra, to, riga, esc } = c, quando = tempi(c, s), hf = s.fumetto ? 104 : 0, he = s.esito ? 104 : 0, h = b.h - 56 - (hf ? hf + 18 : 0) - (he ? he + 18 : 0);
  const px = Math.min(h * 1.25, b.w * 0.78), q = px / 200, x0 = -px * 0.2, y0 = Math.max((h - px) / 2, -px * 0.05), xc = x0 + px * 0.97 + 26, wc = b.w - xc - 30, t = quando(0, 0.3), t2 = Math.max(t + 1.65, quando(1, 1.95));   // il metro intero resta fermo almeno 1,2 s prima di accorciarsi
  const f = riga(s.valore, wc, 120, 0.68), riga1 = (k, y, hh, pt, col, x, op) => `<div class="mo mo-t" id="${id}-${k}" style="left:${xc}px;top:${y}px;width:${wc}px;height:${hh}px;white-space:nowrap;transform-origin:0% 50%;font-size:${pt}px;color:${col};${op ? 'opacity:0;' : ''}">${esc(x)}</div>`;
  const fv = Math.min(riga(s.voce, wc, 48, 0.66), s.voce2 ? riga(s.voce2, wc, 48, 0.66) : 48), yv = h * (s.prima ? 0.14 : 0.3), yg = s.prima ? h * 0.54 : yv + 64;
  box('k', b.x, b.y, b.w, h, 'mo', `overflow:hidden;border-radius:30px;background:#FFFCF5;box-shadow:0 20px 50px ${C.ombra};`,
    `<div class="mo" id="${id}-c" style="left:${x0}px;top:${y0}px;width:${px}px;height:${px}px;transform-origin:50% 0;">${capo(s.disegno, px, C)}</div>` +
    (!s.prima ? '' : `<div class="mo" id="${id}-o" style="left:${x0 + 46 * q}px;top:${y0 + 90 * q}px;width:${108 * q}px;height:46px;box-sizing:border-box;border-radius:8px;border:5px dashed #fff;background:rgba(178,58,42,0.85);opacity:0;"></div>` + `<div class="mo" id="${id}-m" style="left:${x0 + 46 * q}px;top:${y0 + 90 * q}px;width:${108 * q}px;height:46px;box-sizing:border-box;border-radius:8px;border:4px solid ${NOTTE};background:repeating-linear-gradient(90deg,${NOTTE} 0px,${NOTTE} 4px,#F3C94B 4px,#F3C94B 26px);transform-origin:0% 50%;"></div>`) +
    riga1('v', yv, 58, fv, ORO, s.voce) + (s.prima ? riga1('p', yv + 58, f * 1.1, f, KO, s.prima) + `<div class="mo" id="${id}-b" style="left:${xc - 6}px;top:${yv + 58 + f * 0.52}px;width:${Math.min(wc, s.prima.length * f * 0.62)}px;height:10px;background:${KO};transform-origin:0% 50%;"></div>` + (s.voce2 ? riga1('w', yg, 58, fv, ORO, s.voce2, true) : '') : '') + riga1('g', s.prima && s.voce2 ? yg + 58 : yg, f * 1.1, f, s.prima ? OK : NOTTE, s.valore, !!s.prima));
  tw('c', { rotation: -1.6 }, { rotation: 0, duration: 1.2 * c.k, ease: 'back.out(3)' }, 0);
  if (s.prima && !entra('m', { scaleX: 0 }, { scaleX: 1, duration: 0.45, ease: 'power2.out' }, t)) ev('spostamento', 'm');
  if (s.prima) {   // il metro si stringe quando compare la misura vera
    tw('b', { scaleX: 0 }, { scaleX: 1, duration: 0.25, ease: 'power2.out' }, t2 - 0.2); if (s.voce2) to('w', { opacity: 1, duration: 0.2 }, t2); to('o', { opacity: 1, duration: 0.05 }, t2 - 0.02); to('m', { width: r2(108 * q * CORTO), duration: 0.35, ease: 'power2.out' }, t2);
    tw('g', { opacity: 0, scale: 0.8 }, { opacity: 1, scale: 1, duration: 0.35, ease: 'back.out(1.8)' }, t2); ev('conferma', 'g');
  }
  if (hf) { box('f', b.x, b.y + h + 18, b.w * 0.9, hf, 'mo mo-f', `border-radius:32px;border-bottom-left-radius:6px;background:#FFFCF5;color:${NOTTE};font-family:Inter,sans-serif;font-weight:700;font-size:${riga(s.fumetto, b.w * 0.9 - 60, 52, 0.56)}px;box-shadow:0 14px 34px ${C.ombra};`, esc(s.fumetto)); if (!entra('f', { opacity: 0, y: 18 }, { opacity: 1, y: 0, duration: 0.3 }, t + 0.5)) ev('messaggio', 'f'); }
  if (he) { box('z', b.x, b.y + b.h - 56 - he, b.w, he, 'mo mo-f mo-t', `border-radius:20px;background:${KO};color:#fff;font-size:${riga(s.esito, b.w - 60, 54, 0.62)}px;`, esc(s.esito)); tw('z', { opacity: 0, scale: 0.94 }, { opacity: 1, scale: 1, duration: 0.35, ease: 'back.out(1.5)' }, quando(1, 1.5)); ev('errore', 'z'); }
  box('es', b.x, b.y + b.h - 36, b.w, 36, 'mo', `text-align:right;font-family:Inter,sans-serif;font-size:32px;line-height:36px;color:${C.testo};`, 'esempio');
}
module.exports = {
  tipo: 'misura',
  controlla(s, t, ko) {
    esempio(s, ko); if (CAPI.indexOf(s.disegno) < 0) ko.push('disegno sconosciuto');
    t('voce', 12); t('valore', 8); if (s.prima != null) t('prima', 8); if (s.voce2 != null) t('voce2', 12); if (s.fumetto != null) t('fumetto', 28); if (s.esito != null) t('esito', 28); if (s.prima && s.prima === s.valore) ko.push('i due valori devono essere diversi');
  },
  disegna(c, s) {
    if (c.b.h > 520) return vicino(c, s);
    const { ev, b, C, box, tw, to, riga, esc } = c, quando = tempi(c, s), h = b.h - 40, lato = Math.min(h, b.w * 0.5), px = lato - 40, y = b.y + (h - lato) / 2, x2 = b.x + lato + 40, w2 = b.w - lato - 40, q = px / 200;
    box('k', b.x, y, lato, lato, 'mo', `box-sizing:border-box;border-radius:28px;background:#FFFCF5;box-shadow:0 20px 50px ${C.ombra};`);
    box('c', b.x + 20, y + 20, px, px, 'mo', 'transform-origin:50% 0;', capo(s.disegno, px, C)); tw('c', { rotation: -2.4 }, { rotation: 0, duration: 1.2 * c.k, ease: 'back.out(3)' }, 0);
    // il metro copre il petto da una manica all altra
    if (s.prima) box('o', b.x + 20 + 44 * q, y + 20 + 92 * q, 112 * q, 34, 'mo', 'box-sizing:border-box;border-radius:6px;border:4px dashed #fff;background:rgba(178,58,42,0.85);opacity:0;');
    box('m', b.x + 20 + 44 * q, y + 20 + 92 * q, 112 * q, 34, 'mo', `box-sizing:border-box;border-radius:6px;border:3px solid #0F172A;background:repeating-linear-gradient(90deg,#0F172A 0px,#0F172A 3px,#F3C94B 3px,#F3C94B 18px);transform-origin:0% 50%;`);
    const t = quando(0, 0.1), t2 = Math.max(t + 1.45, quando(1, 1.55)); tw('m', { scaleX: 0 }, { scaleX: 1, duration: 0.45, ease: 'power2.out' }, t); ev('spostamento', 'm');
    const f = riga(s.valore, w2, 130, 0.66), fp = Math.round(f * 0.6);
    box('v', x2, y + lato * 0.08, w2, 60, 'mo mo-l', `font-size:${riga(s.voce, w2, 50, 0.64)}px;`, esc(s.voce));
    if (s.prima) { box('p', x2, y + lato * 0.3, s.prima.length * fp * 0.66, fp * 1.1, 'mo mo-t', `white-space:nowrap;font-size:${fp}px;color:${C.ko};`, esc(s.prima)); box('b', x2 - 6, y + lato * 0.3 + fp * 0.52, s.prima.length * fp * 0.62, 8, 'mo', `background:${C.ko};transform-origin:0% 50%;`);
    tw('b', { scaleX: 0 }, { scaleX: 1, duration: 0.25, ease: 'power2.out' }, t2 - 0.2); to('p', { opacity: 0.75, duration: 0.2 }, t2); to('o', { opacity: 1, duration: 0.05 }, t2 - 0.02); to('m', { width: r2(112 * q * CORTO), duration: 0.35, ease: 'power2.out' }, t2); }
    box('g', x2, y + lato * 0.56, w2, f * 1.1, 'mo mo-t', `white-space:nowrap;font-size:${f}px;color:${C.ok};`, esc(s.valore)); tw('g', { opacity: 0, scale: 0.8, transformOrigin: '0% 50%' }, { opacity: 1, scale: 1, duration: 0.35, ease: 'back.out(1.8)' }, t2); ev('conferma', 'g');
    box('es', b.x, b.y + b.h - 36, b.w, 36, 'mo', `text-align:right;font-family:Inter,sans-serif;font-size:32px;line-height:36px;color:${C.testo};`, 'esempio');
  }
};
