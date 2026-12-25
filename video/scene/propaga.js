/** propaga: il prezzo cambia nella fonte e arriva ai canali; con "ferma" un canale resta al valore vecchio. Verde = aggiornato, rosso = rimasto indietro.
 *  { fonte, prima, dopo, canali: [nome] 2 o 3, ferma: indice (facoltativo), nota }. tempi (facoltativo, secondi): cambio, arrivo, nota. */
'use strict';
const { tempi, esempio } = require('./disegni/tempi.js');
module.exports = {
  tipo: 'propaga',
  controlla(s, t, ko) {
    esempio(s, ko);
    t('fonte', 14); t('prima', 7); t('dopo', 7); t('nota', 40);
    if (!Array.isArray(s.canali) || s.canali.length < 2 || s.canali.length > 3 || s.canali.some(v => typeof v !== 'string' || !v || v.length > 14)) ko.push('2 o 3 canali di 14 caratteri');
    if (s.ferma != null && !(s.canali && s.canali[s.ferma])) ko.push('ferma non indica un canale');
  },
  disegna(c, s) {
    const { id, b, C, box, tw, to, riga, esc, r2 } = c, quando = tempi(c, s), n = s.canali.length, hn = 84, H = b.h - hn - 24, gap = 22, h = (H - gap * (n - 1)) / n, fw = Math.round(b.w * 0.34), cw = Math.round(b.w * 0.42), x2 = b.x + b.w - cw, L = x2 - b.x - fw, ym = b.y + H / 2;
    const t0 = quando(0, 0.9), t1 = Math.max(t0 + 0.7, quando(1, 1.6)), t2 = quando(2, 2.9), fp = riga('0000000', fw - 50, 84, 0.62);
    const basso = h < 150, lungo = s.canali.reduce((m, q) => (q.length > m.length ? q : m), ''), fc = riga(lungo, basso ? cw * 0.55 - 30 : cw - 60, 44, 0.64), fv = basso ? Math.min(52, riga('0000000', cw * 0.45 - 40, 52, 0.62)) : 60;   // schede basse (16:9): nome e prezzo sulla stessa riga
    const due = (k, a, z, f, al) => `<div class="mo mo-t" id="${id}-${k}a" style="${al};font-size:${f}px;">${esc(a)}</div><div class="mo mo-t" id="${id}-${k}z" style="${al};font-size:${f}px;opacity:0;">${esc(z)}</div>`;
    c.html += `<svg class="mo" style="left:${r2(b.x + fw)}px;top:${b.y}px;" width="${r2(L)}" height="${r2(H)}">` + s.canali.map((v, j) => { const y = j * (h + gap) + h / 2, q = `M0 ${r2(H / 2)} C ${r2(L / 2)} ${r2(H / 2)} ${r2(L / 2)} ${r2(y)} ${r2(L)} ${r2(y)}`; return `<path id="${id}-l${j}" d="${q}" fill="none" stroke="${C.pieno}" stroke-width="6"${s.ferma === j ? ' stroke-dasharray="4 18" stroke-linecap="round"' : ''}/>`; }).join('') + '</svg>';
    box('f', b.x, ym - 130, fw, 260, 'mo-c', `border-color:${C.oro};`, `<div class="mo mo-t" style="left:0;width:100%;text-align:center;top:34px;font-size:${riga(s.fonte, fw - 40, 46, 0.64)}px;">${esc(s.fonte)}</div>` + due('f', s.prima, s.dopo, fp, 'left:0;width:100%;text-align:center;top:112px') + `<div class="mo" style="left:0;width:100%;text-align:center;bottom:12px;font-family:Inter,sans-serif;font-size:32px;color:${C.testo};">esempio</div>`);
    tw('f', { opacity: 0, x: -30 }, { opacity: 1, x: 0, duration: 0.4, ease: 'power3.out' }, 0);
    to('fa', { opacity: 0, y: -20, duration: 0.15 }, t0); tw('fz', { opacity: 0, y: 24 }, { opacity: 1, y: 0, color: C.ok, duration: 0.25 }, t0 + 0.15);
    s.canali.forEach((v, j) => {
      const y = b.y + j * (h + gap), fermo = s.ferma === j;
      box('c' + j, x2, y, cw, h, 'mo-c', '', `<div class="mo mo-t" style="left:30px;top:${r2(basso ? h / 2 - fc * 0.55 : h / 2 - 56)}px;font-size:${fc}px;">${esc(v)}</div>` + due('v' + j, s.prima, s.dopo, fv, basso ? `right:30px;top:${r2(h / 2 - fv * 0.55)}px` : `left:30px;top:${r2(h / 2)}px`));
      tw('c' + j, { opacity: 0, x: 30 }, { opacity: 1, x: 0, duration: 0.4, ease: 'power3.out' }, 0.1 + j * 0.12);
      tw('l' + j, { opacity: 0 }, { opacity: 1, duration: 0.3 }, 0.45 + j * 0.1);
      if (fermo) { to('c' + j, { borderColor: C.ko, duration: 0.25 }, t1); to(`v${j}a`, { color: C.ko, duration: 0.25 }, t1); return; }
      // il prezzo viaggia: un cartellino che va dalla fonte al canale
      box('t' + j, b.x + fw - 60, ym - 34, 170, 68, 'mo mo-f mo-t', `border-radius:34px;background:${C.pieno};color:${C.suPieno};font-size:36px;opacity:0;`, esc(s.dopo));
      const va = Math.max(0.5, Math.min(1.2, t1 - t0 - 0.2));
      to('t' + j, { opacity: 1, duration: 0.1 }, t1 - va); to('t' + j, { x: L - 40, duration: va, ease: 'power1.inOut' }, t1 - va); to('t' + j, { y: y + h / 2 - ym, duration: va, ease: 'power2.inOut' }, t1 - va); to('t' + j, { opacity: 0, duration: 0.15 }, t1);
      to(`v${j}a`, { opacity: 0, y: -16, duration: 0.15 }, t1); tw(`v${j}z`, { opacity: 0, y: 20 }, { opacity: 1, y: 0, color: C.ok, duration: 0.25 }, t1 + 0.15); to('c' + j, { borderColor: C.ok, duration: 0.25 }, t1 + 0.1);
    });
    box('n', b.x, b.y + b.h - hn, b.w, hn, 'mo mo-f mo-t', `font-size:${riga(s.nota, b.w - 40, 52, 0.6)}px;`, esc(s.nota));
    tw('n', { opacity: 0, y: 16 }, { opacity: 1, y: 0, duration: 0.35 }, t2);
  }
};
