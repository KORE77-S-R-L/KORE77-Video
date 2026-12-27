/** messaggi: una conversazione che arriva riga dopo riga, segnata come esempio.
 *  { nome, messaggi: [[da: 'noi' | 'loro', testo]] da 3 a 4, esito } */
'use strict';
const { entro, vera } = require('./disegni/spazio.js');
module.exports = {
  tipo: 'messaggi',
  controlla(s, t, ko) {
    t('nome', 20); t('esito', 34);
    if (!Array.isArray(s.messaggi) || s.messaggi.length < 3 || s.messaggi.length > 4 || s.messaggi.some(m => !m || (m[0] !== 'noi' && m[0] !== 'loro') || !m[1] || String(m[1]).length > 30)) ko.push('3 o 4 messaggi [noi o loro, testo di 30 caratteri]');
  },
  disegna(c, s) {
    const { ev, b, D, C, box, tw, to, riga, esc, r2, nasc } = c;
    const n = s.messaggi.length, testa = 92, piede = 96, passo = (b.h - testa - piede - 24) / n, hm = Math.min(96, passo - 16);
    const ln = b.w - 108 - 32 - 24 - (c.numeri ? c.nota(120) + 16 : 0), fn = !c.reel ? 0 : vera(s.nome, 32, 't') > ln ? 28 : entro(s.nome, ln, 40, 't');   // nei reel nome e messaggi a 40 px, misurati con il font vero (2026-12-27)
    let g = `<div class="mo" style="left:0;top:0;width:100%;height:${testa}px;background:${C.carta2};"></div>` +
      `<div class="mo mo-f mo-l" style="left:32px;top:18px;width:56px;height:56px;border-radius:50%;background:${C.pieno};color:${C.suPieno};font-size:32px;">${esc(String(s.nome)[0])}</div>` +
      `<div class="mo mo-t" style="left:108px;top:${fn ? 24 : 26}px;font-size:${fn ? fn + 'px;white-space:nowrap' : c.numeri ? r2(Math.max(28, Math.min(36, (b.w - 108 - 32 - 24 - c.nota(120)) / (String(s.nome).length * 0.62)))) + 'px;white-space:nowrap' : '36px'};">${esc(s.nome)}</div><div class="mo" style="right:32px;top:28px;font-family:Inter,sans-serif;font-size:32px;color:${C.testo};">esempio</div>`;
    s.messaggi.forEach((m, j) => {
      const mio = m[0] === 'noi', w = Math.round(b.w * 0.8), fr = riga(m[1], w - 72, 40, 0.53), f = c.reel && fr < 40 ? entro(m[1], w - 72, 40, 'i') : fr;
      g += `<div class="mo" id="${c.id}-m${j}" style="${mio ? 'right' : 'left'}:32px;top:${r2(testa + 14 + j * passo + (passo - hm) / 2)}px;height:${r2(hm)}px;padding:0 34px;display:flex;align-items:center;white-space:nowrap;border-radius:30px;` +
        `border-bottom-${mio ? 'right' : 'left'}-radius:6px;font-family:Inter,sans-serif;font-size:${f}px;color:${mio ? C.suPieno : C.avorio};background:${mio ? C.pieno : C.velaTesto(0.18)};${j ? nasc : ''}">${esc(m[1])}</div>`;
    });
    g += `<div class="mo mo-f mo-t" id="${c.id}-e" style="left:0;bottom:0;width:100%;height:${piede}px;background:${C.ko};color:${C.suKo};font-size:${riga(s.esito, b.w - 70, 42, 0.64)}px;${nasc}">${esc(s.esito)}</div>`;
    box('w', b.x, b.y, b.w, b.h, 'mo-c', '', g);
    const fine = D * 0.62;
    s.messaggi.forEach((m, j) => { if (j) { tw('m' + j, { opacity: 0, y: 26, scale: 0.96 }, { opacity: 1, y: 0, scale: 1, duration: 0.28, ease: 'back.out(1.4)' }, (j / n) * fine); ev('messaggio', 'm' + j); } });
    tw('e', { yPercent: 100, opacity: 1 }, { yPercent: 0, opacity: 1, duration: 0.3, ease: 'power3.out' }, fine); ev('errore', 'e');
    to('w', { borderColor: C.ko, duration: 0.2 }, fine);
  }
};
