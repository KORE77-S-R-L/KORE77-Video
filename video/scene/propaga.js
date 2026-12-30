/** propaga: il prezzo cambia nella fonte e arriva ai canali; con "ferma" un canale resta al valore vecchio. Verde = allineato, rosso = rimasto indietro.
 *  { esempio, fonte, prima, dopo, canali: [nome] o [[nome, prezzo di prima]] 2 o 3 (senza prezzo vale "prima"), ferma: indice (facoltativo), nota; notaGrande: true (facoltativo): la nota su due righe, in una fascia piena }.
 *  tempi (facoltativo, secondi): cambio, arrivo, nota. */
'use strict';
const { tempi, esempio } = require('./disegni/tempi.js');
const { largo, fondo, stringhe } = require('./disegni/spazio.js');
module.exports = {
  tipo: 'propaga',
  controlla(s, t, ko) {
    esempio(s, ko);
    t('fonte', 14); t('prima', 7); t('dopo', 7); t('nota', 40); if (s.notaGrande !== undefined && s.notaGrande !== true) ko.push('notaGrande solo true');
    if (!Array.isArray(s.canali) || s.canali.length < 2 || s.canali.length > 3 || !s.canali.every(v => stringhe([].concat(v), Array.isArray(v) ? [14, 7] : [14]))) ko.push('2 o 3 canali di 14 caratteri, col prezzo di prima di 7');
    if (s.ferma != null && !(s.canali && s.canali[s.ferma])) ko.push('ferma non indica un canale');
    else if (s.ferma != null && Array.isArray(s.canali[s.ferma]) && s.canali[s.ferma][1] === s.dopo) ko.push('il canale fermo ha gia il prezzo nuovo');
  },
  disegna(c, s) {
    const { ev, id, b, C, box, tw, entra, to, riga, esc, r2 } = c, quando = tempi(c, s), W = largo(c), canali = s.canali.map(v => (Array.isArray(v) ? v : [v, s.prima])), n = canali.length, bassa = !W && b.h < 480, hn = s.notaGrande ? 170 : 84, H = b.h - hn - 24, gap = bassa ? 12 : 22, h = (H - gap * (n - 1)) / n;
    const fw = Math.max(c.numeri ? 312 : 0, Math.round(b.w * (W ? 0.3 : 0.34))), cw = Math.round(b.w * (W ? 0.5 : 0.42)), x2 = b.x + b.w - cw, L = x2 - b.x - fw, ym = b.y + H / 2, hf = W ? H : 260;
    const t0 = quando(0, 0.9), t1 = Math.max(t0 + 0.7, quando(1, 1.6)), t2 = quando(2, 2.9), fp = riga('0000000', fw - 50, 84, 0.62);
    // nome a sinistra e prezzo a destra sulla stessa riga dove c e spazio, se no uno sotto l altro
    const lungo = canali.reduce((m, q) => (q[0].length > m.length ? q[0] : m), ''), fc = Math.min(bassa && n > 2 ? Math.floor((h / 2 - 4) / 1.22) : 46, riga(lungo, W ? cw * 0.56 - 34 : cw - 60, 46, 0.64)), fv = W ? Math.min(68, riga('0000000', cw * 0.44 - 34, 68, 0.62)) : Math.min(60, Math.floor((h / 2 - 8) / 1.1));   // con tre canali nel 4:5 il prezzo usciva sotto
    const due = (k, a, z, f, al) => `<div class="mo mo-t" id="${id}-${k}a" style="${al};font-size:${f}px;">${esc(a)}</div><div class="mo mo-t" id="${id}-${k}z" style="${al};font-size:${f}px;opacity:0;">${esc(z)}</div>`;
    c.html += `<svg class="mo" style="left:${r2(b.x + fw)}px;top:${b.y}px;" width="${r2(L)}" height="${r2(H)}">` + canali.map((v, j) => { const y = j * (h + gap) + h / 2, q = `M0 ${r2(H / 2)} C ${r2(L / 2)} ${r2(H / 2)} ${r2(L / 2)} ${r2(y)} ${r2(L)} ${r2(y)}`; return `<path id="${id}-l${j}" d="${q}" fill="none" stroke="${C.pieno}" stroke-width="6"${s.ferma === j ? ' stroke-dasharray="4 18" stroke-linecap="round"' : ''}/>`; }).join('') + '</svg>';
    box('f', b.x, ym - hf / 2, fw, hf, 'mo-c', `box-sizing:border-box;border-color:${C.oro};`, `<div class="mo mo-t" style="left:0;width:100%;text-align:center;top:${r2(hf / 2 - 100)}px;font-size:${riga(s.fonte, fw - 40, 46, 0.64)}px;">${esc(s.fonte)}</div>` + due('f', s.prima, s.dopo, fp, `left:0;width:100%;text-align:center;top:${r2(hf / 2 - 26)}px`) + `<div class="mo" style="left:0;width:100%;text-align:center;top:${r2(hf / 2 + 72)}px;font-family:Inter,sans-serif;font-size:32px;color:${C.testo};">esempio</div>`);
    if (c.breve) c.tieni(c.apre ? 0 : 0.4, t1, 1);   // il prezzo vecchio si legge prima di cambiare anche sui canali
    entra('f', { opacity: 0, x: -30 }, { opacity: 1, x: 0, duration: 0.4, ease: 'power3.out' }, 0);
    to('fa', { opacity: 0, y: -20, duration: 0.15 }, t0); tw('fz', { opacity: 0, y: 24 }, { opacity: 1, y: 0, color: C.ok, duration: 0.25 }, t0 + 0.15); ev('comparsa', 'fz');
    canali.forEach((v, j) => {
      const y = b.y + j * (h + gap), fermo = s.ferma === j;
      box('c' + j, x2, y, cw, h, 'mo-c', 'box-sizing:border-box;', (fermo && (W || n === 2) ? `<div class="mo mo-l" id="${id}-pv" style="left:34px;top:${r2(W ? h / 2 + fc * 0.62 : h / 2 + 72)}px;font-size:32px;color:${C.ko};opacity:0;">prezzo vecchio</div>` : '') + `<div class="mo mo-t" style="left:34px;top:${r2(W ? h / 2 - fc * 0.55 : bassa ? Math.max(2, h / 2 - 56) : h / 2 - 56)}px;font-size:${fc}px;">${esc(v[0])}</div>` + due('v' + j, v[1], s.dopo, fv, W ? `right:34px;top:${r2(h / 2 - fv * 0.55)}px` : `left:34px;top:${r2(h / 2)}px`));
      entra('c' + j, { opacity: 0, x: 30 }, { opacity: 1, x: 0, duration: 0.4, ease: 'power3.out' }, 0.1 + j * 0.12);
      entra('l' + j, { opacity: 0 }, { opacity: 1, duration: 0.3 }, 0.45 + j * 0.1);
      if (fermo) { if (W || n === 2) to('pv', { opacity: 1, duration: 0.25 }, t1 + 0.1); to('c' + j, { borderColor: C.ko, duration: 0.25 }, t1); to(`v${j}a`, { color: C.ko, duration: 0.25 }, t1); ev('errore', `v${j}a`); return; }
      // il prezzo viaggia: un cartellino che va dalla fonte al canale
      box('t' + j, b.x + fw - 60, ym - 34, 170, 68, 'mo mo-f mo-t', `border-radius:34px;background:${C.pieno};color:${C.suPieno};font-size:36px;opacity:0;`, esc(s.dopo));
      const va = Math.max(0.5, Math.min(1.2, t1 - t0 - 0.2));
      to('t' + j, { opacity: 1, duration: 0.1 }, t1 - va); to('t' + j, { x: L - 40, duration: va, ease: 'power1.inOut' }, t1 - va); ev('spostamento', 't' + j); to('t' + j, { y: y + h / 2 - ym, duration: va, ease: 'power2.inOut' }, t1 - va); to('t' + j, { opacity: 0, duration: 0.15 }, t1);
      if (v[1] !== s.dopo) { to(`v${j}a`, { opacity: 0, y: -16, duration: 0.15 }, t1); tw(`v${j}z`, { opacity: 0, y: 20 }, { opacity: 1, y: 0, color: C.ok, duration: 0.25 }, t1 + 0.15); } else to(`v${j}a`, { color: C.ok, duration: 0.25 }, t1 + 0.15);
      to('c' + j, { borderColor: C.ok, duration: 0.25 }, t1 + 0.1); ev('conferma', 'c' + j);
    });
    const wf = fondo(c, s); box('n', b.x, b.y + b.h - hn, wf, hn, 'mo mo-f mo-t', `${s.notaGrande ? `box-sizing:border-box;border-radius:24px;background:${C.pieno};color:${C.suPieno};padding:0 24px;text-wrap:balance;font-size:${Math.min(60, riga(s.nota, (wf - 48) * 1.7, 60, 0.62))}px;` : `font-size:${riga(s.nota, wf - 40, 52, 0.6)}px;`}`, esc(s.nota));
    tw('n', { opacity: 0, y: 16 }, { opacity: 1, y: 0, duration: 0.35 }, t2);
  }
};
