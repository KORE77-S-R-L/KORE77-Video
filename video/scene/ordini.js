/** ordini: l ultimo pezzo venduto due volte.
 *  { capo, disegno, taglia, pezzi, canali: [nome, nome], esito }. tempi (facoltativo, secondi): primo ordine, secondo ordine, esito. */
'use strict';
const { fondo, vera } = require('./disegni/spazio.js');
const { capo, CAPI } = require('./disegni/capo.js');
const { tempi, esempio } = require('./disegni/tempi.js');
module.exports = {
  tipo: 'ordini',
  controlla(s, t, ko) {
    esempio(s, ko);
    t('capo', 18); t('taglia', 4); t('esito', 40); if (CAPI.indexOf(s.disegno) < 0) ko.push('disegno sconosciuto');
    if (!(Number.isInteger(s.pezzi) && s.pezzi >= 1 && s.pezzi <= 9)) ko.push('pezzi da 1 a 9');
    if (!Array.isArray(s.canali) || s.canali.length !== 2 || s.canali.some(v => typeof v !== 'string' || !v || v.length > 14)) ko.push('2 canali di 14 caratteri');
  },
  disegna(c, s) {
    const { ev, id, b, C, box, tw, entra, apre, to, riga, esc, r2 } = c, quando = tempi(c, s), he = 96, H = b.h - he - 24, cw = Math.max(c.numeri ? 312 : 0, Math.round(b.w * 0.36)), giu = c.numeri ? 42 : 0, pn = riga(s.capo, cw - 40, 40, 0.64), due = vera(s.capo, pn, 't') > cw - 6 ? 36 : 0, sw = (b.w - cw - 48) / 2, xc = b.x + sw + 24, px = Math.round(Math.min(cw - 60, H - 250 - giu - due)), q = (H < 420 ? 122 : 146) + giu + due, yg = Math.max(22, Math.round((H - px - q - 76) / 2));   // disegno, nome, taglia e pezzi: un gruppo solo, centrato
    const t0 = quando(0, 0.7), t1 = Math.max(t0 + 0.6, quando(1, 1.6)), t2 = quando(2, 2.6), pz = q => q + (q === 1 ? ' pezzo' : ' pezzi');
    box('c', xc, b.y, cw, H, 'mo-c', '', `<div class="mo" style="left:${r2((cw - px) / 2)}px;top:${yg}px;">${capo(s.disegno, px, C, c.id)}</div><div class="mo mo-t" style="left:0;width:100%;text-align:center;top:${yg + px + 14}px;font-size:${pn}px;">${esc(s.capo)}</div>` +
      `<div class="mo" style="left:0;width:100%;text-align:center;top:${yg + px + 66 + due}px;font-family:Inter,sans-serif;font-size:32px;color:${C.testo};">taglia ${esc(s.taglia)}${c.numeri ? `</div><div class="mo" style="left:0;width:100%;text-align:center;top:${yg + px + 66 + giu + due}px;font-family:Inter,sans-serif;font-size:32px;color:${C.testo};">esempio` : ', esempio'}</div>` +
      `<div class="mo mo-t" id="${id}-pa" style="left:0;width:100%;text-align:center;top:${yg + px + q}px;font-size:56px;color:${C.oro};">${pz(s.pezzi)}</div><div class="mo mo-t" id="${id}-pz" style="left:0;width:100%;text-align:center;top:${yg + px + q}px;font-size:56px;color:${C.ko};opacity:0;">${pz(s.pezzi - 1)}</div>`);
    c.tieni(apre || !c.reel ? 0 : 0.4, t0 + 0.35, 1);   // i pezzi di prima si leggono prima di cambiare
    entra('c', { opacity: 0, y: 24 }, { opacity: 1, y: 0, duration: 0.4, ease: 'power3.out' }, 0);
    s.canali.forEach((v, j) => {
      const x = j ? xc + cw + 24 : b.x, t = j ? t1 : t0, y = b.y + H / 2 - 130, ko = j === 1 && s.pezzi === 1, col = ko ? C.ko : C.ok;
      box('o' + j, x, y, sw, 260, 'mo-c', `border-color:${apre ? C.bordo : col};`, `<div class="mo"${apre ? ` id="${id}-od${j}"` : ''} style="left:0;width:100%;text-align:center;top:30px;font-family:Inter,sans-serif;font-size:34px;color:${C.testo};">Ordine da</div><div class="mo mo-t" style="left:0;width:100%;text-align:center;top:78px;font-size:${riga(v, sw - 30, 44, 0.64)}px;">${esc(v)}</div>` +
        `<div class="mo mo-t" style="left:0;width:100%;text-align:center;top:158px;font-size:${riga('Venduto', sw - 64, 54, 0.62)}px;color:${ko ? C.avorio : col};" id="${id}-ov${j}">Venduto</div>` +
        (ko ? `<div class="mo mo-t" style="left:0;width:100%;text-align:center;top:168px;font-size:${riga('Da annullare', sw - 40, 48, 0.62)}px;color:${C.ko};opacity:0;" id="${id}-oa">Da annullare</div>` : ''));
      if (ko && c.reel) c.tieni(t1 + (apre ? 0.3 : 0.4), t2, 1);   // anche il secondo Venduto
      if (ko) { to('ov1', { opacity: 0, duration: 0.2 }, t2); to('oa', { opacity: 1, duration: 0.25 }, t2 + 0.15); }   // il problema si legge, non sta solo nel colore
      if (entra('o' + j, { opacity: 0, x: j ? 60 : -60 }, { opacity: 1, x: 0, duration: 0.4, ease: 'power3.out' }, t)) {   // in apertura ci sono i due canali, arriva l ordine
        to('o' + j, { borderColor: col, duration: 0.25 }, t); tw('od' + j, { opacity: 0 }, { opacity: 1, duration: 0.25 }, t); tw('ov' + j, { opacity: 0, y: 16 }, { opacity: 1, y: 0, duration: 0.3, ease: 'power3.out' }, t); ev('comparsa', 'ov' + j);
      } else ev('comparsa', 'o' + j);
      if (!j) { to('pa', { opacity: 0, duration: 0.2 }, t + 0.35); to('pz', { opacity: 1, duration: 0.2 }, t + 0.45); }
    });
    if (s.pezzi === 1) to('c', { borderColor: C.ko, duration: 0.25 }, t1 + 0.2);
    const wf = fondo(c, s); box('e', b.x, b.y + b.h - he, wf, he, 'mo mo-f mo-t', `border-radius:20px;background:${C.ko};color:${C.suKo};font-size:${riga(s.esito, wf - 60, 50, 0.6)}px;`, esc(s.esito));
    tw('e', { opacity: 0, scale: 0.94 }, { opacity: 1, scale: 1, duration: 0.35, ease: 'back.out(1.5)' }, t2); ev(s.pezzi === 1 ? 'errore' : 'conferma', 'e');
  }
};
