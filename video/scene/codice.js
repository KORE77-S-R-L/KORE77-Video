/** codice: finestra con il codice che si scrive e poi una riga che si rompe.
 *  { file, righe: [..] da 3 a 6, allarme: indice, ok, ko } */
'use strict';
module.exports = {
  tipo: 'codice',
  controlla(s, t, ko) {
    t('file', 24); t('ok', 38); t('ko', 38);
    if (!Array.isArray(s.righe) || s.righe.length < 3 || s.righe.length > 6 || s.righe.some(x => String(x).length > 38)) ko.push('da 3 a 6 righe di 38 caratteri');
    if (!(s.allarme >= 0 && s.allarme < (s.righe || []).length)) ko.push('allarme fuori dalle righe');
  },
  disegna(c, s) {
    const { ev, id, b, D, k, C, box, tw, to, riga, esc, r2, nasc } = c;
    const n = s.righe.length, testa = 74, piede = 92, passo = (b.h - testa - piede - 30) / n;
    const lungo = s.righe.reduce((m, x) => (x.length > m.length ? x : m), '');
    const fs_ = Math.min(38, riga(lungo, b.w - 80, 38, 0.602), Math.floor(passo * 0.62));
    let g = `<div class="mo" style="left:0;top:0;width:100%;height:${testa}px;background:${C.carta2};"></div>`;
    ['#E9806F', '#E3C26F', '#8CC492'].forEach((c, j) => { g += `<div class="mo" style="left:${30 + j * 34}px;top:27px;width:20px;height:20px;border-radius:50%;background:${c};"></div>`; });
    g += `<div class="mo mo-m" style="left:150px;top:14px;font-size:32px;color:${C.testo};">${esc(s.file)}</div>`;
    g += `<div class="mo" id="${id}-al" style="left:0;top:${testa + 15 + s.allarme * passo}px;width:100%;height:${passo}px;background:${C.velaKo(0.22)};border-left:10px solid ${C.ko};opacity:0;"></div>`;
    s.righe.forEach((x, j) => {
      const col = /^\s*\/\//.test(x) ? C.testo : C.avorio;
      const t = esc(x).replace(/\b(async|function|const|await|return)\b/g, `<span style="color:${C.oro};">$1</span>`);
      g += `<div class="mo mo-m" id="${id}-r${j}" style="left:40px;top:${r2(testa + 15 + j * passo + (passo - fs_ * 1.4) / 2)}px;font-size:${fs_}px;color:${col};${j > 1 ? nasc : ''}">${t}</div>`;
    });
    g += `<div class="mo" style="left:0;bottom:0;width:100%;height:${piede}px;background:${C.carta2};"></div>`;
    g += `<div class="mo mo-l" id="${id}-ok" style="left:40px;bottom:26px;font-size:${riga(s.ok, b.w - 80, c.reel ? 44 : 36, 0.62)}px;color:${C.ok};opacity:0;">${esc(s.ok)}</div>`;
    g += `<div class="mo mo-l" id="${id}-ko" style="left:40px;bottom:26px;font-size:${riga(s.ko, b.w - 80, c.reel ? 44 : 36, 0.62)}px;color:${C.ko};opacity:0;">${esc(s.ko)}</div>`;
    box('w', b.x, b.y, b.w, b.h, 'mo-c', '', g);
    // il codice si scrive da sinistra a destra, una riga ogni quarto di secondo
    s.righe.forEach((x, j) => { if (j > 1) tw('r' + j, { clipPath: 'inset(0 100% 0 0)' }, { clipPath: 'inset(0 0% 0 0)', duration: 0.24, ease: 'none' }, (j - 1) * 0.24), ev('battuta', 'r' + j); });
    const f = 0.1 + (n - 1) * 0.24;
    tw('ok', { opacity: 0, y: 10 }, { opacity: 1, y: 0, duration: 0.3 }, f); ev('conferma', 'ok');
    const g0 = Math.max(f + (c.reel ? 1.3 : 1.1), D * 0.55); c.tieni(f + 0.3, g0, 1);   // la riga verde si legge prima di sparire
    to('ok', { opacity: 0, duration: 0.15 }, g0); to('al', { opacity: 1, duration: 0.15 }, g0); ev('errore', 'al'); to('w', { borderColor: C.ko, duration: 0.2 }, g0);
    tw('ko', { opacity: 0, y: 10 }, { opacity: 1, y: 0, duration: 0.3 }, g0 + 0.12);
    [[-9, 0], [7, 0.06], [-4, 0.12], [0, 0.18]].forEach(m => to('w', { x: m[0], duration: 0.06 }, g0 + m[1]));
  }
};
