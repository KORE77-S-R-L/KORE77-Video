/** avviso: due clienti con lo stesso ordine; a uno parte il pacco, all altro arriva un messaggio.
 *  { esempio, capo, clienti: [nome, nome], arriva, manca, messaggio }. tempi (facoltativo, secondi): il pacco, il messaggio. */
'use strict';
const { tempi, esempio } = require('./disegni/tempi.js');
const { stringhe, testo } = require('./disegni/spazio.js');
module.exports = {
  tipo: 'avviso',
  controlla(s, t, ko) { esempio(s, ko); t('capo', 26); if (!stringhe(s.clienti, [16, 16])) ko.push('due clienti di 16 caratteri'); t('arriva', 18); t('manca', 18); t('messaggio', 80); if (testo(s.messaggio, 780, 120, 46) == null) ko.push('messaggio troppo lungo'); },
  disegna(c, s) {
    const { ev, id, b, C, box, tw, entra, to, riga, esc } = c, quando = tempi(c, s), hm = 160, gap = 28, w = (b.w - gap) / 2, h = b.h - hm - 26, t0 = quando(0, 1), t1 = Math.max(t0 + 0.6, quando(1, 2.2));
    const pacco = `<svg width="150" height="150" viewBox="0 0 100 100" fill="none" stroke="${C.ok}" stroke-width="6" stroke-linejoin="round"><path d="M50 8 L90 28 V72 L50 92 L10 72 V28 Z M10 28 L50 48 L90 28 M50 48 V92 M30 18 L70 38"/></svg>`;
    const busta = `<svg width="150" height="150" viewBox="0 0 100 100" fill="none" stroke="${C.ko}" stroke-width="6" stroke-linejoin="round"><path d="M8 22 H92 V80 H8 Z M8 24 L50 56 L92 24"/></svg>`;
    s.clienti.forEach((n, j) => {
      box('r' + j, b.x + j * (w + gap), b.y, w, h, 'mo-c', 'box-sizing:border-box;', `<div class="mo mo-t" style="left:34px;top:24px;font-size:46px;white-space:nowrap;">${esc(n)}</div><div class="mo" style="left:34px;top:84px;white-space:nowrap;font-family:Inter,sans-serif;font-size:${riga(s.capo, w - 250, 34, 0.56)}px;color:${C.testo};">${esc(s.capo)}</div><div class="mo mo-t" id="${id}-o${j}" style="left:34px;bottom:30px;font-size:${riga('Ordine confermato', w - 250, 42, 0.62)}px;white-space:nowrap;">Ordine confermato</div>` +
        `<div class="mo mo-t" id="${id}-s${j}" style="left:34px;bottom:30px;font-size:${riga(j ? s.manca : s.arriva, w - 250, 42, 0.62)}px;white-space:nowrap;color:${j ? C.ko : C.ok};opacity:0;">${esc(j ? s.manca : s.arriva)}</div><div class="mo" id="${id}-i${j}" style="right:30px;top:50%;margin-top:-75px;width:150px;height:150px;opacity:0;">${j ? busta : pacco}</div>`);
      entra('r' + j, { opacity: 0, y: 24 }, { opacity: 1, y: 0, duration: 0.35, ease: 'power3.out' }, j * 0.12);
      const t = j ? t1 : t0; to('o' + j, { opacity: 0, duration: 0.15 }, t); tw('s' + j, { opacity: 0, y: 18 }, { opacity: 1, y: 0, duration: 0.3 }, t + 0.12); tw('i' + j, { opacity: 0, scale: 0.7 }, { opacity: 1, scale: 1, duration: 0.35, ease: 'back.out(1.6)' }, t + 0.05); to('r' + j, { borderColor: j ? C.ko : C.ok, duration: 0.25 }, t); ev(j ? 'errore' : 'conferma', 'i' + j);
    });
    box('m', b.x, b.y + h + 26, b.w, hm, 'mo', `border-radius:26px;background:${C.pieno};`, `<div class="mo mo-t" style="left:44px;top:0;width:${b.w - 260}px;height:100%;display:flex;align-items:center;line-height:1.18;text-wrap:balance;color:${C.suPieno};font-size:${testo(s.messaggio, b.w - 300, hm - 30, 48) || 32}px;">${esc(s.messaggio)}</div><div class="mo" style="right:34px;bottom:18px;font-family:Inter,sans-serif;font-size:32px;color:${C.suPieno};">esempio</div>`);
    tw('m', { opacity: 0, y: 40 }, { opacity: 1, y: 0, duration: 0.4, ease: 'power3.out' }, t1 + 0.2); ev('comparsa', 'm');
  }
};
