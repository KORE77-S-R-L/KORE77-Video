/** frase: poche parole grandi, da sole o sopra una clip (allora su una targa piena, mai testo chiaro su immagine chiara). Mai la frase detta dalla voce.
 *  { testo, sotto (facoltativo), clip: true se dietro c e una ripresa, lato (facoltativo, con clip): 'destra' se il soggetto sta a sinistra }. tempi (facoltativo, secondi): testo, sotto. */
'use strict';
const { tempi } = require('./disegni/tempi.js');
const { testo } = require('./disegni/spazio.js');
module.exports = {
  tipo: 'frase',
  controlla(s, t, ko) { t('testo', 40); if (s.sotto != null) t('sotto', 40); if (s.lato != null && s.lato !== 'destra') ko.push('lato: destra'); if (typeof s.testo === 'string' && testo(s.testo, 740, 260, 96) == null) ko.push('testo che non sta nel riquadro'); },
  disegna(c, s) {
    const { ev, b, C, box, tw, entra, riga, esc, r2 } = c, quando = tempi(c, s), t = quando(0, 0.3), w = s.clip ? Math.min(b.w, 760) : b.w, hs = s.sotto ? 60 : 0, hm = s.clip ? 250 : Math.min(400, b.h - hs), f = testo(s.testo, w - 80, hm - 40, s.clip ? 68 : 104) || 32;
    // la targa prende l altezza del testo vero: niente vuoti fra le due righe quando il testo sta su una sola
    const h = hm + hs, y = s.clip ? b.y + b.h - h : b.y + (b.h - h) / 2;
    box('q', s.clip && s.lato ? b.x + b.w - w : b.x, y, w, h, 'mo', '', `<div class="mo${s.clip ? ' mo-c' : ''}" style="left:0;width:100%;box-sizing:border-box;${s.clip ? `bottom:0;border-left:14px solid ${C.pieno};padding:26px 30px 26px 34px;` : 'top:50%;transform:translateY(-50%);'}">` +
      `<div class="mo-t" style="font-size:${f}px;line-height:1.16;text-wrap:balance;">${esc(s.testo)}</div>` +
      (s.sotto ? `<div class="mo-l" id="${c.id}-s" style="margin-top:16px;font-size:${riga(s.sotto, w - 80, 42, 0.62)}px;line-height:1.2;">${esc(s.sotto)}</div>` : '') + '</div>');
    if (!entra('q', { opacity: 0, x: s.clip ? -60 : 0, y: s.clip ? 0 : 30 }, { opacity: 1, x: 0, y: 0, duration: 0.45, ease: 'power3.out' }, t)) ev('comparsa', 'q');
    if (s.sotto) tw('s', { opacity: 0 }, { opacity: 1, duration: 0.35 }, quando(1, 1.6));
  }
};
