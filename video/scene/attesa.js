/** attesa: la richiesta e il calendario che passa. I giorni si riempiono uno a uno; il lavoro vero e lo spicchio, in scala, nell ultimo.
 *  { richiesta, lavoro: [quanto, cosa], attesa: [quanto, cosa], giorni: da 5 a 21, ore: ore di lavoro } */
'use strict';
module.exports = {
  tipo: 'attesa',
  controlla(s, t, ko) {
    t('richiesta', 28);
    ['lavoro', 'attesa'].forEach(q => { if (!Array.isArray(s[q]) || s[q].length !== 2 || s[q].some(v => !v || String(v).length > 14)) ko.push(q + ' [quanto, cosa] di 14 caratteri'); });
    if (!(Number.isInteger(s.giorni) && s.giorni >= 5 && s.giorni <= 21)) ko.push('giorni da 5 a 21');
    if (!(s.ore > 0 && s.ore <= 24)) ko.push('ore da 0 a 24');
  },
  disegna(c, s) {
    const { ev, b, k, C, box, tw, to, riga, esc, r2 } = c;
    const testa = 78, hn = 150, g = 12, col = s.giorni <= 5 ? s.giorni : 7, rig = Math.ceil(s.giorni / col), yg = b.y + testa + hn + 18, w = (b.w - g * (col - 1)) / col, h = Math.min(w * 1.4, (b.y + b.h - yg - g * (rig - 1)) / rig);
    box('t', b.x, b.y, b.w - c.nota(150), testa, 'mo mo-l', `display:flex;align-items:center;font-size:${riga(s.richiesta, b.w - c.nota(150) - 20, 42, 0.62)}px;`, esc(s.richiesta));
    box('e', b.x + b.w - c.nota(150), b.y, c.nota(150), testa, 'mo', `display:flex;align-items:center;justify-content:flex-end;font-family:Inter,sans-serif;font-size:32px;color:${C.testo};`, 'esempio');
    const wl = Math.round(b.w * 0.4), wa = b.w - wl - 20, fn = Math.min(riga(s.lavoro[0], wl, 76, 0.66), riga(s.attesa[0], wa, 76, 0.66));
    const num = (v, colr) => `<div class="mo mo-t" style="left:0;top:4px;font-size:${fn}px;color:${colr};white-space:nowrap;">${esc(v[0])}</div><div class="mo" style="left:0;top:98px;font-family:Inter,sans-serif;font-size:36px;color:${C.testo};white-space:nowrap;">${esc(v[1])}</div>`;
    box('l', b.x, b.y + testa, wl, hn, 'mo', '', num(s.lavoro, C.oro));
    box('a', b.x + wl + 20, b.y + testa, wa, hn, 'mo', '', num(s.attesa, C.ko));
    tw('l', { opacity: 0, y: 14 }, { opacity: 1, y: 0, duration: 0.3, ease: 'power2.out' }, 0.1); ev('comparsa', 'l');
    const t0 = 0.65 * k, dt = (2.1 * k) / s.giorni;
    for (let j = 0; j < s.giorni; j++) {
      const x = b.x + (j % col) * (w + g), y = yg + Math.floor(j / col) * (h + g), ult = j === s.giorni - 1;
      box('g' + j, x, y, w, h, 'mo mo-f mo-t', `box-sizing:border-box;overflow:hidden;border-radius:12px;border:3px solid ${C.bordo};color:${C.testo};font-size:36px;`,
        (ult ? `<i class="mo" id="${c.id}-o" style="left:0;bottom:0;width:100%;height:${r2(Math.max(6, h * s.ore / 24))}px;background:${C.pieno};opacity:0;"></i>` : '') + `<span style="position:relative;">${j + 1}</span>`);
      to('g' + j, ult ? { borderColor: C.oro, color: C.avorio, duration: 0.12 } : { backgroundColor: C.velaKo(0.28), borderColor: C.ko, color: C.avorio, duration: 0.12 }, t0 + j * dt); ev('battuta', 'g' + j);
    }
    const f = t0 + s.giorni * dt;
    to('o', { opacity: 1, duration: 0.2 }, f); ev('conferma', 'o');
    tw('a', { opacity: 0, y: 14 }, { opacity: 1, y: 0, duration: 0.3, ease: 'power2.out' }, f - 0.7 * k); ev('comparsa', 'a');
  }
};
