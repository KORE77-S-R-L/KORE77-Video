/** misura: un capo grande con il metro su un punto e, accanto, il valore sbagliato barrato e quello giusto (2026-12-26). Sta anche in un riquadro basso.
 *  { esempio: true, disegno, voce (12), prima (8, facoltativa), valore (8), voce2 (12, facoltativa: il nome del valore giusto), fumetto (28) ed esito (32), facoltativi e solo
 *  nel riquadro alto }. Il metro c e solo quando i valori sono due: lungo con il primo, si accorcia con il secondo e resta il segno di dove arrivava; il capo non cambia. Riquadro alto: il capo si vede intero. Senza prima si vede un valore solo. tira: true (con fumetto e senza prima): il capo tira sul petto, pieghe dal bottone e due trazioni, una linea porta dal petto al valore e il fumetto e piu grande, su due righe. tempi (facoltativo, secondi): metro, valore giusto. */
'use strict';
const { capo, CAPI } = require('./disegni/capo.js');
const { tempi, esempio } = require('./disegni/tempi.js');
const { entro } = require('./disegni/spazio.js');
const CORTO = 0.84, r2 = x => Math.round(x * 100) / 100;   // quanto resta del metro con il valore giusto: segno che si vede da lontano, non una misura in scala
const NOTTE = '#0F172A', KO = '#B23A2A', OK = '#2F8A50', ORO = '#8A6A1F';   // sul cartoncino chiaro, uguali in tutti i temi
// pieghe di tensione: salgono dal bottone verso petto e ascelle, sottili e di lunghezza diversa, ombra sotto e luce sopra; il lato destro e lo specchio del sinistro
const LATO = '<g fill="#0B1326" fill-opacity=".8"><path d="M96 131 Q80 115 58 84 Q77 112 95 133 Z"/><path d="M97 129.500 Q88 113 78 96 Q86 114 95.500 131 Z"/><path d="M95 133 Q78 122 64 107 Q76 123 94 135 Z"/></g><g fill="#8FA6DA" fill-opacity=".55"><path d="M96.500 129.500 Q81 113 59.500 83.500 Q80 114.500 96 130.500 Z"/><path d="M95.500 132 Q79 120.500 65.500 106.500 Q78 121.500 95 133 Z"/></g>';
const PIEGHE = LATO + `<g transform="translate(198.500 0) scale(-1 1)">${LATO}</g>`;
function vicino(c, s) {
  const { ev, id, b, C, box, tw, entra, to, riga, esc } = c, quando = tempi(c, s), tira = s.tira === true, hf = s.fumetto ? (tira ? 212 : 104) : 0, he = s.esito ? (tira ? 92 : 104) : 0, gg = tira ? 14 : 18, h = b.h - 56 - (hf ? hf + gg : 0) - (he ? he + gg : 0);
  const px = Math.min(h * 1.08, b.w * 0.6), q = px / 200, x0 = 12 - px * 0.05 + (tira ? Math.max(0, (b.w - px * 0.95 - 240) / 2 - 12) : 0), y0 = (h - px) / 2 - px * 0.03, xc = x0 + px * 0.95 + 26, wc = b.w - xc - 30, t = quando(0, 0.3), t2 = Math.max(t + 1.65, quando(1, 1.95));   // il metro intero resta fermo almeno 1,2 s prima di accorciarsi
  if (s.prima) c.tieni(t, t2, 1.5);
  const f = riga(s.valore, wc, tira ? 70 : 120, 0.68), riga1 = (k, y, hh, pt, col, x, op) => `<div class="mo mo-t" id="${id}-${k}" style="left:${xc}px;top:${y}px;width:${wc}px;height:${hh}px;white-space:nowrap;transform-origin:0% 50%;font-size:${pt}px;color:${col};${op ? 'opacity:0;' : ''}">${esc(x)}</div>`;
  const fv = Math.min(riga(s.voce, wc, 48, 0.66), s.voce2 ? riga(s.voce2, wc, 48, 0.66) : 48), yp = y0 + 99 * q, yv = tira ? Math.max(12, yp - 64 - f * 0.55) : h * (s.prima ? 0.14 : 0.3), yg = s.prima ? h * 0.54 : yv + 64;
  box('k', b.x, b.y, b.w, h, 'mo mo-k', `overflow:hidden;border-radius:30px;background:#FFFCF5;box-shadow:0 20px 50px ${C.ombra};`,
    `<div class="mo" id="${id}-c" style="left:${x0}px;top:${y0}px;width:${px}px;height:${px}px;transform-origin:50% 0;">${capo(s.disegno, px, C, c.id)}${!tira ? '' : `<svg id="${id}-t" width="${px}" height="${px}" viewBox="0 0 200 200" style="position:absolute;left:0;top:0;"><g>${PIEGHE}</g></svg>`}</div>` +
    (!tira ? '' : `<svg class="mo" id="${id}-l" width="${b.w}" height="40" style="left:0;top:${yp - 20}px;"><path d="M${x0 + 50 * q} 6 V34 M${x0 + 151 * q} 6 V34 M${x0 + 50 * q} 20 H${x0 + 151 * q} M${x0 + 180 * q} 20 H${xc - 16}" stroke="#5B8DE0" stroke-width="5" fill="none"/></svg>`) +
    (!s.prima ? '' : `<div class="mo" id="${id}-o" style="left:${x0 + 46 * q}px;top:${y0 + 90 * q}px;width:${108 * q}px;height:46px;box-sizing:border-box;border-radius:8px;border:5px dashed #fff;background:rgba(178,58,42,0.85);opacity:0;"></div>` + `<div class="mo" id="${id}-m" style="left:${x0 + 46 * q}px;top:${y0 + 90 * q}px;width:${108 * q}px;height:46px;box-sizing:border-box;border-radius:8px;border:4px solid ${NOTTE};background:repeating-linear-gradient(90deg,${NOTTE} 0px,${NOTTE} 4px,#F3C94B 4px,#F3C94B 26px);transform-origin:0% 50%;"></div>`) +
    riga1('v', yv, 58, fv, ORO, s.voce) + (s.prima ? riga1('p', yv + 58, f * 1.1, f, KO, s.prima) + `<div class="mo" id="${id}-b" style="left:${xc - 6}px;top:${yv + 58 + f * 0.52}px;width:${Math.min(wc, s.prima.length * f * 0.62)}px;height:10px;background:${KO};transform-origin:0% 50%;"></div>` + (s.voce2 ? riga1('w', yg, 58, fv, ORO, s.voce2, true) : '') : '') + riga1('g', s.prima && s.voce2 ? yg + 58 : yg, f * 1.1, f, s.prima ? OK : NOTTE, s.valore, !!s.prima));
  tw('c', { rotation: -1.6 }, { rotation: 0, duration: 1.2 * c.k, ease: 'back.out(3)' }, 0);
  if (tira) [0.15, 0.95].forEach((x, i) => {   // due trazioni, poi fermo: il capo si allarga di poco e torna, le pieghe si accentuano
    (i ? to : (e, v, z) => tw(e, { scaleX: 1 }, v, z))('c', { scaleX: 1.035, duration: 0.12, ease: 'power2.out' }, x * c.k); to('c', { scaleX: 1, duration: 0.3, ease: 'power2.inOut' }, (x + 0.16) * c.k);
    (i ? to : (e, v, z) => tw(e, { opacity: 0.55 }, v, z))('t', { opacity: 1, duration: 0.12 }, x * c.k); to('t', { opacity: 0.55, duration: 0.3 }, (x + 0.16) * c.k);
  });
  if (s.prima && !entra('m', { scaleX: 0 }, { scaleX: 1, duration: 0.45, ease: 'power2.out' }, t)) ev('spostamento', 'm');
  if (s.prima) {   // il metro si stringe quando compare la misura vera
    tw('b', { scaleX: 0 }, { scaleX: 1, duration: 0.25, ease: 'power2.out' }, t2 - 0.2); if (s.voce2) to('w', { opacity: 1, duration: 0.2 }, t2); to('o', { opacity: 1, duration: 0.05 }, t2 - 0.02); to('m', { width: r2(108 * q * CORTO), duration: 0.35, ease: 'power2.out' }, t2);
    tw('g', { opacity: 0, scale: 0.8 }, { opacity: 1, scale: 1, duration: 0.35, ease: 'back.out(1.8)' }, t2); ev('conferma', 'g');
  }
  if (hf) { const p = s.fumetto.split(' '), due = p.map((_, i) => [p.slice(0, i).join(' '), p.slice(i).join(' ')]).slice(1).sort((m, n) => Math.max(m[0].length, m[1].length) - Math.max(n[0].length, n[1].length))[0], lungo = due && (due[0].length > due[1].length ? due[0] : due[1]);
    box('f', b.x, b.y + h + gg, b.w * 0.9, hf, 'mo mo-k mo-f', `border-radius:32px;border-bottom-left-radius:6px;background:#FFFCF5;color:${NOTTE};font-family:Inter,sans-serif;font-weight:700;font-size:${tira ? entro(lungo, (b.w * 0.9 - 60) / 1.08, riga(lungo, b.w * 0.9 - 70, 90, 0.53), 'i') : riga(s.fumetto, b.w * 0.9 - 60, 52, 0.56)}px;${tira ? 'line-height:1.05;' : ''}box-shadow:0 14px 34px ${C.ombra};`, tira ? `<span style="display:block;width:100%;padding-left:40px;box-sizing:border-box;text-align:left;">${esc(due[0])}<br>${esc(due[1])}</span>` : esc(s.fumetto)); if (!entra('f', { opacity: 0, y: 18 }, { opacity: 1, y: 0, duration: 0.3 }, t + 0.5)) ev('messaggio', 'f'); }
  if (he) { box('z', b.x, b.y + b.h - 56 - he, b.w, he, 'mo mo-k mo-f mo-t', `border-radius:20px;background:${KO};color:#fff;font-size:${tira ? entro(s.esito, b.w - 30, riga(s.esito, b.w - 30, 54, 0.525), 't') : riga(s.esito, b.w - 60, 54, 0.62)}px;${tira ? 'letter-spacing:-0.02em;white-space:nowrap;' : ''}`, esc(s.esito)); tw('z', { opacity: 0, scale: 0.94 }, { opacity: 1, scale: 1, duration: 0.35, ease: 'back.out(1.5)' }, quando(1, 1)); ev('errore', 'z'); }
  box('es', b.x, b.y + b.h - 40, b.w, 40, 'mo', `text-align:right;font-family:Inter,sans-serif;font-size:32px;line-height:40px;color:${C.testo};`, 'esempio');
}
module.exports = {
  tipo: 'misura',
  controlla(s, t, ko) {
    esempio(s, ko); if (CAPI.indexOf(s.disegno) < 0) ko.push('disegno sconosciuto');
    t('voce', 12); t('valore', 8); if (s.prima != null) t('prima', 8); if (s.voce2 != null) t('voce2', 12); if (s.fumetto != null) t('fumetto', 28); if (s.esito != null) t('esito', 32); if (s.prima && s.prima === s.valore) ko.push('i due valori devono essere diversi'); if (s.tira !== undefined && !(s.tira === true && s.prima == null && /\S \S/.test(s.fumetto || ''))) ko.push('tira: solo true, con fumetto di almeno due parole e senza prima');
  },
  disegna(c, s) {
    if (c.b.h > 520) return vicino(c, s);
    const { ev, b, C, box, tw, to, riga, esc } = c, quando = tempi(c, s), h = b.h - 40, lato = Math.min(h, b.w * 0.5), px = lato - 40, y = b.y + (h - lato) / 2, x2 = b.x + lato + 40, w2 = b.w - lato - 40, q = px / 200;
    box('k', b.x, y, lato, lato, 'mo', `box-sizing:border-box;border-radius:28px;background:#FFFCF5;box-shadow:0 20px 50px ${C.ombra};`);
    box('c', b.x + 20, y + 20, px, px, 'mo', 'transform-origin:50% 0;', capo(s.disegno, px, C, c.id)); tw('c', { rotation: -2.4 }, { rotation: 0, duration: 1.2 * c.k, ease: 'back.out(3)' }, 0);
    // il metro copre il petto da una manica all altra
    if (s.prima) box('o', b.x + 20 + 44 * q, y + 20 + 92 * q, 112 * q, 34, 'mo', 'box-sizing:border-box;border-radius:6px;border:4px dashed #fff;background:rgba(178,58,42,0.85);opacity:0;');
    box('m', b.x + 20 + 44 * q, y + 20 + 92 * q, 112 * q, 34, 'mo', `box-sizing:border-box;border-radius:6px;border:3px solid #0F172A;background:repeating-linear-gradient(90deg,#0F172A 0px,#0F172A 3px,#F3C94B 3px,#F3C94B 18px);transform-origin:0% 50%;`);
    const t = quando(0, 0.1), t2 = Math.max(t + 1.45, quando(1, 1.55)); tw('m', { scaleX: 0 }, { scaleX: 1, duration: 0.45, ease: 'power2.out' }, t); ev('spostamento', 'm');
    const f = riga(s.valore, w2, 130, 0.66), fp = Math.round(f * 0.6);
    box('v', x2, y + lato * 0.08, w2, 60, 'mo mo-l', `font-size:${riga(s.voce, w2, 50, 0.64)}px;`, esc(s.voce));
    if (s.prima) { box('p', x2, y + lato * 0.3, s.prima.length * fp * 0.66, fp * 1.1, 'mo mo-t', `white-space:nowrap;font-size:${fp}px;color:${C.ko};`, esc(s.prima)); box('b', x2 - 6, y + lato * 0.3 + fp * 0.52, s.prima.length * fp * 0.62, 8, 'mo', `background:${C.ko};transform-origin:0% 50%;`);
    tw('b', { scaleX: 0 }, { scaleX: 1, duration: 0.25, ease: 'power2.out' }, t2 - 0.2); to('p', { opacity: 0.75, duration: 0.2 }, t2); to('o', { opacity: 1, duration: 0.05 }, t2 - 0.02); to('m', { width: r2(112 * q * CORTO), duration: 0.35, ease: 'power2.out' }, t2); }
    box('g', x2, y + lato * 0.56, w2, f * 1.1, 'mo mo-t', `white-space:nowrap;font-size:${f}px;color:${C.ok};`, esc(s.valore)); tw('g', { opacity: 0, scale: 0.8, transformOrigin: '0% 50%' }, { opacity: 1, scale: 1, duration: 0.35, ease: 'back.out(1.8)' }, t2); ev('conferma', 'g');
    box('es', b.x, b.y + b.h - 40, b.w, 40, 'mo', `text-align:right;font-family:Inter,sans-serif;font-size:32px;line-height:40px;color:${C.testo};`, 'esempio');
  }
};
