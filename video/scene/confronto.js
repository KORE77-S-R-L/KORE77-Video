/** confronto: lo stesso capo con prezzi diversi, uno per canale. Le righe vuote ci sono da subito, il prezzo arriva quando si nomina.
 *  Colori: oro = ultimo nominato, verde = prezzo giusto (se indicato).
 *  { esempio, capo, disegno, canali: [[nome, prezzo, dettaglio?]] da 2 a 4, giusto: indice (facoltativo), gia (facoltativo): quanti prezzi ci sono dal primo fotogramma,
 *  scritta (facoltativa): una domanda sotto i prezzi }. tempi (facoltativo, secondi): un istante per canale, poi scritta. */
'use strict';
const { capo, CAPI } = require('./disegni/capo.js');
const { tempi, esempio } = require('./disegni/tempi.js');
const { fondo, stringhe } = require('./disegni/spazio.js');
module.exports = {
  tipo: 'confronto',
  controlla(s, t, ko) {
    esempio(s, ko);
    t('capo', 18); if (CAPI.indexOf(s.disegno) < 0) ko.push('disegno sconosciuto');
    if (!Array.isArray(s.canali) || s.canali.length < 2 || s.canali.length > 4 || !s.canali.every(v => stringhe(v, Array.isArray(v) && v.length === 3 ? [14, 7, 10] : [14, 7]))) ko.push('da 2 a 4 canali [nome 14, prezzo 7, dettaglio 10 facoltativo]');
    if (s.gia != null && !(Number.isInteger(s.gia) && s.gia > 0 && s.canali && s.gia <= s.canali.length)) ko.push('gia: quanti prezzi ci sono da subito');
    if (s.scritta != null) t('scritta', 30);
    if (s.giusto != null && !(s.canali && s.canali[s.giusto])) ko.push('giusto non indica un canale');
  },
  disegna(c, s) {
    const hz = s.scritta ? 104 : 0, b = hz ? Object.assign({}, c.b, { h: c.b.h - hz }) : c.b, { ev, C, box, tw, entra, to, riga, esc, r2, nasc } = c, quando = tempi(c, s), n = s.canali.length, gap = 20, cw = Math.round(b.w * (s.stretta ? 0.36 : 0.34)), x = b.x + cw + 24, w = b.w - cw - 24, h = (b.h - gap * (n - 1)) / n;
    const px = Math.round(Math.min(cw - 50, b.h - 190)), lungo = s.canali.reduce((m, v) => (v[0].length > m.length ? v[0] : m), ''), fn = riga(lungo, w * 0.5 - 30, 46, 0.64), fp = Math.min(76, Math.round(h * 0.62), riga('0000000', w * 0.42, 76, 0.62));
    box('capo', b.x, b.y, cw, b.h, 'mo-c', nasc, `<div class="mo" style="left:${r2((cw - px) / 2)}px;top:${r2((b.h - 130 - px) / 2)}px;">${capo(s.disegno, px, C)}</div>` +
      `<div class="mo mo-t" style="left:0;width:100%;text-align:center;bottom:72px;font-size:${riga(s.capo, cw - 40, 42, 0.64)}px;">${esc(s.capo)}</div><div class="mo" style="left:0;width:100%;text-align:center;bottom:24px;font-family:Inter,sans-serif;font-size:32px;color:${C.testo};">esempio</div>`);
    entra('capo', { opacity: 0, y: 24 }, { opacity: 1, y: 0, duration: 0.4, ease: 'power3.out' }, 0);
    s.canali.forEach((v, j) => {
      const y = b.y + j * (h + gap), t = quando(j, 0.3 + j * 0.75), wr = j === n - 1 ? w - (b.w - fondo(c, s)) : w;
      box('v' + j, x, y, wr, h, 'mo', `box-sizing:border-box;border-radius:22px;border:3px dashed ${C.bordo};${nasc}`); entra('v' + j, { opacity: 0 }, { opacity: 0.7, duration: 0.3 }, 0.1 + j * 0.08);
      box('r' + j, x, y, wr, h, 'mo-c', 'box-sizing:border-box;' + nasc, `<div class="mo mo-t" style="left:34px;top:0;height:100%;display:flex;align-items:center;${v[2] ? `white-space:nowrap;font-size:${fn}px;">${esc(v[0])}<span style="font-family:Inter,sans-serif;font-weight:400;font-size:32px;margin-left:20px;color:${C.testo};">${esc(v[2])}</span></div>` : `font-size:${fn}px;">${esc(v[0])}</div>`}` +
        `<div class="mo mo-t" id="${c.id}-p${j}" style="right:34px;top:0;height:100%;display:flex;align-items:center;font-size:${fp}px;">${esc(v[1])}</div>`);
      if (j < s.gia) { if (j === s.gia - 1) { for (let q = 0; q <= j; q++) to('p' + q, { color: C.oro, duration: 0.2 }, t); } return; }   // gia al suo posto dal primo fotogramma
      if (entra('r' + j, { opacity: 0, x: 60 }, { opacity: 1, x: 0, duration: 0.4, ease: 'power3.out' }, t)) { tw('p' + j, { opacity: 0, x: 40 }, { opacity: 1, x: 0, duration: 0.4, ease: 'power3.out' }, t); ev('comparsa', 'p' + j); } else ev('comparsa', 'r' + j);   // in apertura i nomi ci sono gia, arriva il prezzo
      to('r' + j, { borderColor: C.oro, duration: 0.2 }, t); to('p' + j, { color: C.oro, duration: 0.2 }, t);
      if (j && j === s.gia) for (let q = 0; q < j; q++) to('p' + q, { color: C.avorio, duration: 0.3 }, t);
      else if (j) { to('r' + (j - 1), { borderColor: C.bordo, duration: 0.3 }, t); to('p' + (j - 1), { color: C.avorio, duration: 0.3 }, t); }
      if (j === n - 1 && s.giusto != null) { to('r' + s.giusto, { borderColor: C.ok, duration: 0.3 }, t + 0.9); to('p' + s.giusto, { color: C.ok, duration: 0.3 }, t + 0.9); ev('conferma', 'p' + s.giusto); }
    });
    if (s.scritta) { const wf = fondo(c, s), t = quando(n, 0.3 + n * 0.75); box('z', b.x, b.y + b.h + 20, wf, hz - 20, 'mo mo-f mo-t', `border-radius:20px;background:${C.pieno};color:${C.suPieno};font-size:${riga(s.scritta, wf - 50, 54, 0.6)}px;`, esc(s.scritta)); tw('z', { opacity: 0, y: 24 }, { opacity: 1, y: 0, duration: 0.4, ease: 'power3.out' }, t); ev('comparsa', 'z'); }
  }
};
