/** errore: un modo di fare che sembra giusto, poi quello che serve davvero. Il primo si legge intero, si barra solo quando arriva il secondo.
 *  { sbagliato, giusto, nota (facoltativa) }. tempi (facoltativo, secondi): giusto, nota. */
'use strict';
const { tempi } = require('./disegni/tempi.js');
const { largo, fondo, testo, pari } = require('./disegni/spazio.js');
const area = (w, h) => ({ w: w - 80, h: h - 60 });
module.exports = {
  tipo: 'errore',
  controlla(s, t, ko) { t('sbagliato', 44); t('giusto', 44); if (s.nota != null) t('nota', 44); [s.sbagliato, s.giusto].forEach(x => { if (typeof x === 'string' && testo(x, 740, 200, 76) == null) ko.push('testo che non sta nel riquadro'); }); },
  disegna(c, s) {
    const { ev, id, b, C, box, tw, entra, apre, to, riga, esc, r2 } = c, quando = tempi(c, s), W = largo(c), t = quando(0, 1.6), hn = s.nota ? 84 : 0, H = b.h - (hn ? hn + 24 : 0);
    // 16:9: scalini, il secondo piu grande e piu avanti; in verticale uno sotto l altro
    const a = pari(W ? { x: b.x, y: b.y, w: b.w * 0.56, h: H * 0.42 } : { x: b.x, y: b.y, w: b.w, h: H * 0.42 }), g = pari(W ? { x: b.x + b.w * 0.2, y: b.y + H * 0.42 + 24, w: b.w * 0.8, h: H * 0.58 - 24 } : { x: b.x, y: b.y + H * 0.42 + 24, w: b.w, h: H * 0.58 - 24 });
    const A = area(a.w, a.h), G = area(g.w, g.h), fa = testo(s.sbagliato, A.w, A.h, 60) || 32, fg = testo(s.giusto, G.w, G.h, 88) || 32;
    box('a', a.x, a.y, a.w, a.h, 'mo-c', 'box-sizing:border-box;', `<div class="mo mo-t" style="left:40px;top:0;width:${r2(A.w)}px;height:100%;display:flex;align-items:center;font-size:${fa}px;line-height:1.18;text-wrap:balance;"><span id="${id}-ts" style="text-decoration:line-through;text-decoration-thickness:6px;text-decoration-color:transparent;">${esc(s.sbagliato)}</span></div>`);
    if (!s.viva && !entra('a', { opacity: 0, y: 24 }, { opacity: 1, y: 0, duration: 0.4, ease: 'power3.out' }, 0)) ev('comparsa', 'a');
    if (s.viva) { const z = Math.min(1.7, b.w / a.w, b.h / a.h); tw('a', { scale: z, x: b.x + b.w / 2 - a.x - a.w / 2, y: b.y + b.h / 2 - a.y - a.h / 2 }, { scale: 1, x: 0, y: 0, duration: 0.45, ease: 'power3.inOut' }, Math.max(0.3, t - 0.1)); }   // video lunghi (31/12): da solo sta al centro e grande, poi fa posto alla risposta. Prima restava un angolo pieno e il resto vuoto
    else if (apre) box('gv', g.x, g.y, g.w, g.h, 'mo', `box-sizing:border-box;border-radius:22px;border:3px dashed ${C.bordo};`);   // il posto della risposta si vede da subito
    to('a', { borderColor: C.ko, duration: 0.25 }, t); to('ts', { textDecorationColor: C.ko, duration: 0.25 }, t); ev('spostamento', 'ts');
    box('g', g.x, g.y, g.w, g.h, 'mo', `border-radius:22px;background:${C.pieno};`, `<div class="mo mo-t" style="left:40px;top:0;width:${r2(G.w)}px;height:100%;display:flex;align-items:center;font-size:${fg}px;line-height:1.18;text-wrap:balance;color:${C.suPieno};">${esc(s.giusto)}</div>`);
    tw('g', { opacity: 0, x: 80 }, { opacity: 1, x: 0, duration: 0.45, ease: 'power3.out' }, t + 0.35); ev('conferma', 'g');
    if (s.nota) { const wf = fondo(c, s); box('n', b.x, b.y + b.h - hn, wf, hn, 'mo mo-f mo-t', `font-size:${riga(s.nota, wf - 40, 50, 0.6)}px;`, esc(s.nota)); tw('n', { opacity: 0, y: 14 }, { opacity: 1, y: 0, duration: 0.35 }, quando(1, 2.9)); }
  }
};
