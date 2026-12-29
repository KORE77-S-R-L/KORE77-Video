/** flusso: due sistemi collegati: il ponte cambia e il valore di esempio non arriva piu.
 *  { da, daDato, ponte, a, aDato: [voce, valore], aDopo (facoltativo: che cosa si legge al posto del valore dopo il guasto, senza vale un punto interrogativo), guasto, domanda } */
'use strict';
const BASSO = 190;   // altezza minima dei due riquadri: sotto (chiusura dei fondi pieni, alta 400) la voce del dato copriva il nome del sistema
const { largo, vera, entro } = require('./disegni/spazio.js');
module.exports = {
  tipo: 'flusso',
  controlla(s, t, ko) {
    t('da', 12); t('a', 12); t('ponte', 5); t('guasto', 16); t('domanda', 26);
    if (s.daDato && String(s.daDato).length > 14) ko.push('daDato supera 14 caratteri');
    if (s.aDato && !(Array.isArray(s.aDato) && s.aDato.length === 2 && s.aDato.every((v, i) => v && String(v).length <= (s.aDopo && !i ? 14 : 10)))) ko.push('aDato [voce, valore] di 10 caratteri (14 la voce, con aDopo)');
    if (s.aDopo && (!s.aDato || typeof s.aDopo !== 'string' || s.aDopo.length > 14)) ko.push('aDopo vuole aDato e sta in 14 caratteri');
  },
  disegna(c, s) {
    const { ev, id, b, D, k, C, box, tw, entra, to, riga, esc, r2, nasc } = c;
    const cw = 300, ch = Math.max(largo(c) ? 208 : b.h < 480 ? BASSO : 0, Math.round(b.h * 0.36)), y = b.y + 10, ym = y + ch / 2, x2 = b.x + b.w - cw, l0 = b.x + cw, L = b.w - 2 * cw, dw = Math.min(176, L - 60), cx = l0 + L / 2;
    box('l1', l0, ym - 3, L / 2, 6, 'mo', `background:${C.oro};transform-origin:0 50%;`);
    box('l2', cx, ym - 3, L / 2, 6, 'mo', `background:${C.oro};transform-origin:0 50%;`);
    [0, 1, 2].forEach(j => box('d' + j, l0 - 11, ym - 11, 22, 22, 'mo', `border-radius:50%;background:${C.avorio};opacity:0;`));
    // con i testi piu lunghi del catalogo il margine del riquadro si stringe, uguale per tutte le sue righe: mai sotto 32 px e mai oltre il bordo
    const pd = s.daDato ? riga(s.daDato, cw - 64, 36, 0.602) : 0, pv = s.aDato ? entro(s.aDato[1], cw - 48, 44, 't') : 0, p2 = s.aDopo ? entro(s.aDopo, cw - 48, 44, 't') : 44, stringe = l => (Math.max(...l) > cw - 38 ? 14 : 32), ma = stringe([vera(s.daDato || '', pd, 'm')]), mb = s.aDato ? stringe([vera(s.aDato[0], 32, 'l'), vera(s.aDato[1], pv, 't'), vera(s.aDopo || '', p2, 't')]) : 32;
    const barre = s.daDato ? `<div class="mo mo-m" style="left:${ma}px;top:${ch - 76}px;font-size:${pd}px;color:${C.oro};">${esc(s.daDato)}</div>` : [0.8, 0.55, 0.68].map((q, j) => `<div class="mo" style="left:34px;top:${ch - 104 + j * 28}px;width:${Math.round((cw - 74) * q)}px;height:12px;border-radius:6px;background:${j === 1 ? C.oro : C.velaTesto(0.45)};"></div>`).join('');
    const W = largo(c) && !c.numeri, cella = s.aDato ? `${W ? `<div class="mo" style="right:28px;top:36px;font-family:Inter,sans-serif;font-size:32px;color:${C.testo};">esempio</div>` : ''}<div class="mo mo-l" style="left:${mb}px;top:${ch - 112}px;font-size:32px;white-space:nowrap;">${esc(s.aDato[0])}</div>` +
      `<div class="mo mo-t" id="${id}-v" style="left:${mb}px;top:${ch - 68}px;font-size:${pv}px;white-space:nowrap;">${esc(s.aDato[1])}</div><div class="mo mo-t" id="${id}-v2" style="left:${mb}px;top:${ch - 68}px;font-size:${p2}px;white-space:nowrap;color:${C.ko};opacity:0;">${s.aDopo ? esc(s.aDopo) : '?'}</div>` : [0, 1, 2, 3, 4, 5].map(j => `<div class="mo" style="left:${34 + (j % 3) * 78}px;top:${ch - 104 + Math.floor(j / 3) * 42}px;width:66px;height:30px;border-radius:6px;background:${j === 4 ? C.oro : C.velaTesto(0.35)};"></div>`).join('');
    box('a', b.x, y, cw, ch, 'mo-c', '', `<div class="mo mo-t" style="left:${ma}px;top:30px;width:${cw - 60}px;font-size:${riga(s.da, cw - 64, 44, 0.64)}px;">${esc(s.da)}</div>${barre}`);
    box('b', x2, y, cw, ch, 'mo-c', '', `<div class="mo mo-t" style="left:${mb}px;top:30px;width:${cw - 60}px;font-size:${riga(s.a, cw - 64, 44, 0.64)}px;">${esc(s.a)}</div>${cella}`);
    if (s.aDato && !W) box('es', x2, y + ch + 8, cw, 38, 'mo', `text-align:right;font-family:Inter,sans-serif;font-size:32px;line-height:38px;color:${C.testo};`, 'esempio');   // in verticale, e in 16:9 con la scritta lunga, sotto il riquadro: accanto al nome si sovrapponeva
    box('p', cx - dw / 2, ym - 44, dw, 88, 'mo mo-f mo-l', `border-radius:44px;border:4px solid ${C.oro};background:${C.fondo};color:${C.avorio};font-size:40px;`, esc(s.ponte));
    const giu = c.numeri && s.aDato && !largo(c) ? 30 : 0;   // la scritta lunga arriva sopra il guasto: scende sotto
    box('g', cx - 230, y + ch + 22 + giu, 460, 56, 'mo mo-f mo-l', `color:${C.ko};font-size:${riga(s.guasto, 440, 46, 0.62)}px;opacity:0;`, esc(s.guasto));
    box('x', cx + dw / 2 + 2, ym - 30, L / 2 - dw / 2 - 4, 60, 'mo mo-f mo-t', `color:${C.ko};font-size:52px;opacity:0;`, '&times;');
    const yq = y + ch + (b.h < 480 ? 84 : 100) + giu, hq = b.y + b.h - yq, lo = Math.min(124, hq - 20);   // scena bassa: la domanda e il suo disegno si stringono
    const om = `<svg class="mo" style="left:44px;top:${r2(hq / 2 - lo / 2)}px;" width="${lo}" height="${lo}" viewBox="0 0 124 124" fill="none" stroke="${C.oro}" stroke-width="5" stroke-dasharray="11 9"><circle cx="62" cy="62" r="57"/><circle cx="62" cy="48" r="19"/><path d="M27 100c5-22 19-31 35-31s30 9 35 31"/></svg>`;
    box('q', b.x, yq, b.w, hq, 'mo-c', `border-style:dashed;border-color:${C.oro};`, om + `<div class="mo mo-t" style="left:206px;top:0;width:${b.w - 240}px;height:100%;display:flex;align-items:center;font-size:${riga(s.domanda, b.w - 250, 62, 0.62)}px;">${esc(s.domanda)}</div>`);
    if (!entra('a', { opacity: 0, x: -30 }, { opacity: 1, x: 0, duration: 0.35, ease: 'power3.out' }, 0.05)) ev('comparsa', 'a');
    entra('b', { opacity: 0, x: 30 }, { opacity: 1, x: 0, duration: 0.35, ease: 'power3.out' }, 0.15); if (s.aDato && !W) entra('es', { opacity: 0 }, { opacity: 1, duration: 0.2 }, 0.3);
    entra('l1', { scaleX: 0 }, { scaleX: 1, duration: 0.25, ease: 'none' }, 0.3); entra('l2', { scaleX: 0 }, { scaleX: 1, duration: 0.25, ease: 'none' }, 0.55);
    if (!entra('p', { opacity: 0, scale: 0.8 }, { opacity: 1, scale: 1, duration: 0.3, ease: 'back.out(1.6)' }, 0.4)) ev('comparsa', 'p');
    [0, 1, 2].forEach(j => { const t = 0.75 + j * 0.3; to('d' + j, { opacity: 1, duration: 0.05 }, t); ev('comparsa', 'd' + j); to('d' + j, { x: L, duration: 0.55, ease: 'none' }, t); to('d' + j, { opacity: 0, duration: 0.05 }, t + 0.52); });
    const g0 = 2.0 * k; if (s.aDato) c.tieni(c.apre ? 0 : 0.5, g0 + 0.1, 1);   // il valore di arrivo si legge prima di sparire
    to('p', { borderColor: C.ko, color: C.ko, duration: 0.15 }, g0); to('l2', { backgroundColor: C.velaKo(0.35), duration: 0.15 }, g0); to('b', { borderColor: C.ko, opacity: s.aDato ? 1 : 0.55, duration: 0.25 }, g0);
    if (s.aDato) { to('v', { opacity: 0, duration: 0.2 }, g0 + 0.1); to('v2', { opacity: 1, duration: 0.2 }, g0 + 0.3); }
    to('x', { opacity: 1, duration: 0.15 }, g0); ev('errore', 'x'); tw('g', { opacity: 0, y: -8 }, { opacity: 1, y: 0, duration: 0.25 }, g0 + 0.05);
    [[-7, 0], [6, 0.06], [0, 0.12]].forEach(m => to('p', { x: m[0], duration: 0.06 }, g0 + m[1]));
    tw('q', { opacity: 0, y: 40 }, { opacity: 1, y: 0, duration: 0.4, ease: 'power3.out' }, 2.5 * k); ev('comparsa', 'q');
  }
};
