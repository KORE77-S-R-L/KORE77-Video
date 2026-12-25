/** aperture: la stessa pagina aperta piu volte, una barra per volta: alta = si aspetta. Rosso sopra la meta della scala, verde sotto; con "tinta" il colore e uguale per tutta la serie.
 *  "indicative": le barre rappresentano un risultato vero senza misurarlo, quindi "altezze indicative" al posto di "esempio".
 *  { esempio, indicative?, serie: [[nome, [numeri da 1 a 100] da 1 a 10, tinta: ok | ko (facoltativa)]] 1 o 2, nota }. tempi (facoltativo, secondi): una serie alla volta, poi nota. */
'use strict';
const { tempi, esempio } = require('./disegni/tempi.js');
const { largo, fondo } = require('./disegni/spazio.js');
module.exports = {
  tipo: 'aperture',
  controlla(s, t, ko) {
    esempio(s, ko); t('nota', 36);
    if (!Array.isArray(s.serie) || !s.serie.length || s.serie.length > 2 || !s.serie.every(v => Array.isArray(v) && typeof v[0] === 'string' && v[0] && v[0].length <= 20 && Array.isArray(v[1]) && v[1].length && v[1].length <= 10 && v[1].every(q => q >= 1 && q <= 100) && (v[2] == null || v[2] === 'ok' || v[2] === 'ko'))) ko.push('1 o 2 serie [nome di 20 caratteri, da 1 a 10 numeri da 1 a 100, ok o ko]');
  },
  disegna(c, s) {
    const { ev, b, C, box, tw, entra, to, riga, esc, r2 } = c, quando = tempi(c, s), W = largo(c), n = s.serie.length, hn = 76, hl = 50, g = 26, H = b.h - hn - hl - 20, fila = W || n === 1;
    const wq = fila ? (b.w - g * (n - 1)) / n : b.w, hq = fila ? H : (H - g) / 2, fn = riga(s.serie.reduce((m, v) => (v[0].length > m.length ? v[0] : m), ''), wq - 60, 44, 0.64);
    let ultimo = 0;
    s.serie.forEach((v, j) => {
      const x = b.x + (fila ? j * (wq + g) : 0), y = b.y + (fila ? 0 : j * (hq + g)), k = v[1].length, base = y + hq - 26, alt = hq - 26 - 84, sp = (wq - 60) / k, w = Math.min(150, sp * 0.68), t0 = Math.max(quando(j, 0.6 + j * 1.3), j ? ultimo : 0), dt = Math.min(0.28, 1.2 / k);
      box('q' + j, x, y, wq, hq, 'mo-c', 'box-sizing:border-box;', `<div class="mo mo-t" style="left:30px;top:22px;font-size:${fn}px;white-space:nowrap;">${esc(v[0])}</div>`);
      entra('q' + j, { opacity: 0, y: 20 }, { opacity: 1, y: 0, duration: 0.35, ease: 'power3.out' }, 0.05 + j * 0.12);
      box('z' + j, x + 24, base, wq - 48, 4, 'mo', `background:${C.velaTesto(0.5)};border-radius:2px;`); entra('z' + j, { opacity: 0 }, { opacity: 1, duration: 0.3 }, 0.2 + j * 0.12);
      v[1].forEach((q, i) => {
        const hb = Math.max(10, alt * q / 100), e = 'b' + j + '_' + i, col = v[2] ? C[v[2]] : q > 50 ? C.ko : C.ok;
        box(e, x + 30 + i * sp + (sp - w) / 2, base - hb, w, hb, 'mo', `border-radius:10px 10px 0 0;background:${col};transform-origin:50% 100%;transform:scaleY(0);`);
        tw(e, { scaleY: 0 }, { scaleY: 1, duration: 0.22 + 0.3 * q / 100, ease: 'power2.out' }, t0 + i * dt); if (i === 0 || (!v[2] && q > 50)) ev(col === C.ko ? 'errore' : 'comparsa', e);
      });
      ultimo = t0 + k * dt + 0.4;
    });
    box('e', b.x, b.y + H + 6, b.w, hl, 'mo', `display:flex;align-items:center;justify-content:space-between;font-family:Inter,sans-serif;font-size:32px;color:${C.testo};`, '<span>barra alta = attesa lunga</span><span>' + (s.indicative ? 'altezze indicative' : 'esempio') + '</span>');
    entra('e', { opacity: 0 }, { opacity: 1, duration: 0.3 }, 0.3);
    const wf = fondo(c, s); box('n', b.x, b.y + b.h - hn, wf, hn, 'mo mo-f mo-t', `font-size:${riga(s.nota, wf - 40, 52, 0.6)}px;`, esc(s.nota));
    tw('n', { opacity: 0, y: 16 }, { opacity: 1, y: 0, duration: 0.35 }, Math.max(ultimo, quando(n, 3.2)));
  }
};
