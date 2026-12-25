/** frase: poche parole grandi, da sole o sopra una clip (allora su una targa piena, mai testo chiaro su immagine chiara). Mai la frase detta dalla voce.
 *  { testo, sotto (facoltativo), clip: true se dietro c e una ripresa }. tempi (facoltativo, secondi): testo, sotto. */
'use strict';
const { tempi } = require('./disegni/tempi.js');
const { testo } = require('./disegni/spazio.js');
module.exports = {
  tipo: 'frase',
  controlla(s, t, ko) { t('testo', 40); if (s.sotto != null) t('sotto', 40); if (typeof s.testo === 'string' && testo(s.testo, 740, 260, 96) == null) ko.push('testo che non sta nel riquadro'); },
  disegna(c, s) {
    const { b, C, box, tw, riga, esc, r2 } = c, quando = tempi(c, s), t = quando(0, 0.3), w = s.clip ? Math.min(b.w, 760) : b.w, hs = s.sotto ? 60 : 0, hm = s.clip ? 250 : Math.min(400, b.h - hs), f = testo(s.testo, w - 80, hm - 40, s.clip ? 68 : 104) || 32;
    const righe = Math.max(1, Math.ceil((s.testo.length * f * 0.62) / (w - 80))), h = Math.min(hm, righe * f * 1.18 + 50) + hs, y = s.clip ? b.y + b.h - h : b.y + (b.h - h) / 2;
    box('q', b.x, y, w, h, s.clip ? 'mo-c' : 'mo', 'box-sizing:border-box;' + (s.clip ? `border-left:14px solid ${C.pieno};` : ''), `<div class="mo mo-t" style="left:${s.clip ? 36 : 0}px;top:0;width:${r2(w - 80)}px;height:${r2(h - hs)}px;display:flex;align-items:center;font-size:${f}px;line-height:1.18;">${esc(s.testo)}</div>` +
      (s.sotto ? `<div class="mo mo-l" id="${c.id}-s" style="left:${s.clip ? 36 : 0}px;bottom:14px;font-size:${riga(s.sotto, w - 80, 42, 0.62)}px;">${esc(s.sotto)}</div>` : ''));
    tw('q', { opacity: 0, x: s.clip ? -60 : 0, y: s.clip ? 0 : 30 }, { opacity: 1, x: 0, y: 0, duration: 0.45, ease: 'power3.out' }, t);
    if (s.sotto) tw('s', { opacity: 0 }, { opacity: 1, duration: 0.35 }, quando(1, 1.6));
  }
};
