/** passi: la stessa promessa ripetuta, cancellata ogni volta.
 *  { voci: [[quando, nome]] 2 o 3, detto, conclusione } */
'use strict';
module.exports = {
  tipo: 'passi',
  controlla(s, t, ko) {
    t('detto', 22); t('conclusione', 28);
    if (!Array.isArray(s.voci) || s.voci.length < 2 || s.voci.length > 3 || s.voci.some(v => !v || !v[0] || !v[1] || v[0].length > 6 || v[1].length > 11)) ko.push('2 o 3 voci [quando, nome]');
  },
  disegna(c, s) {
    const { ev, id, b, D, k, C, box, tw, entra, to, riga, esc, r2, nasc } = c;
    const n = s.voci.length, bassa = b.h < 480, gap = bassa ? 12 : 18, hc = bassa ? 84 : 112, hr = (b.h - hc - gap * n) / n, wn = Math.round(b.w * 0.47);
    const fd = riga(s.detto, b.w - wn - 50, 46, 0.52), fn = Math.min(Math.floor(hr / 2.2), riga(s.voci.reduce((m, v) => (v[1].length > m.length ? v[1] : m), ''), wn - 80, 58, 0.64));   // riquadri bassi in 16:9: il nome non esce sotto
    s.voci.forEach((v, j) => {
      const y = b.y + j * (hr + gap), xd = wn + 10, wd = b.w - xd - 36;
      box('c' + j, b.x, y, b.w, hr, 'mo-c', '', `<div class="mo mo-l" style="left:36px;top:${r2(hr / 2 - (bassa ? Math.min(52, hr / 2 - 1) : 52))}px;font-size:34px;">${esc(v[0])}</div>` +
        `<div class="mo mo-t" style="left:35px;top:${r2(hr / 2 - 8)}px;font-size:${fn}px;">${esc(v[1])}</div>` +
        `<div class="mo" style="left:${xd}px;top:0;width:${wd}px;height:100%;display:flex;align-items:center;font-family:Inter,sans-serif;color:${C.testo};font-size:${fd}px;"><span style="position:relative;white-space:nowrap;">${esc(s.detto)}<i id="${id}-k${j}" class="mo" style="left:-6px;top:52%;width:calc(100% + 12px);height:6px;border-radius:3px;background:${C.ko};transform-origin:0 50%;"></i></span></div>`);
      const t = (0.1 + j * 0.65) * k;
      if (!entra('c' + j, { opacity: 0, x: -50 }, { opacity: 1, x: 0, duration: 0.35, ease: 'power3.out' }, t)) ev('comparsa', 'c' + j);
      tw('k' + j, { scaleX: 0 }, { scaleX: 1, duration: 0.25, ease: 'power2.inOut' }, j < n - 1 ? t + 0.6 * k : 2.35 * k); ev('spostamento', 'k' + j);
      if (j < n - 1) to('c' + j, { opacity: 0.78, duration: 0.3 }, t + 0.65 * k); else to('c' + j, { borderColor: C.oro, duration: 0.2 }, t + 0.2);
    });
    box('z', b.x, b.y + b.h - hc, b.w, hc, 'mo mo-f mo-t', `border-radius:22px;background:${C.ko};color:${C.suKo};font-size:${riga(s.conclusione, b.w - 60, 50, 0.64)}px;`, esc(s.conclusione));
    tw('z', { opacity: 0, scale: 0.92 }, { opacity: 1, scale: 1, duration: 0.35, ease: 'back.out(1.6)' }, 2.65 * k); ev('errore', 'z');
  }
};
