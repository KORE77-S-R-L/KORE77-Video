/** accesso: di chi sono gli accessi. Le voci partono con un punto di domanda e poi mostrano in mano a chi sono.
 *  { titolo, voci: [[bene, chi]] da 3 a 4, nostro: nome che conta come proprio, esito,
 *    altri: 'grigio' (facoltativo): chi non e nostro si vede in grigio e non in rosso, quando non e lui il problema,
 *    torna: nome (facoltativo) } con torna le chiavi si vedono subito in mano a chi sono e passano una alla volta a quel nome */
'use strict';
module.exports = {
  tipo: 'accesso',
  controlla(s, t, ko) {
    t('titolo', 24); t('esito', 32);
    if (s.torna !== undefined) t('torna', 10);
    if (s.nostro !== undefined) t('nostro', 10);
    if (s.altri !== undefined && s.altri !== 'grigio') ko.push('altri: solo grigio');
    if (!Array.isArray(s.voci) || s.voci.length < 3 || s.voci.length > 4 || s.voci.some(v => !v || !v[0] || !v[1] || String(v[0]).length > 14 || String(v[1]).length > 10)) ko.push('3 o 4 voci [bene di 14 caratteri, chi di 10]');
  },
  disegna(c, s) {
    const { ev, b, D, k, C, box, tw, to, riga, esc, r2 } = c;
    const n = s.voci.length, testa = 100, piede = 112, hr = (b.h - testa - piede) / n, wp = Math.round(b.w * 0.38);
    box('t', b.x, b.y, b.w - c.nota(160), testa, 'mo mo-t', `display:flex;align-items:center;font-size:${riga(s.titolo, b.w - c.nota(160) - 20, 48, 0.62)}px;`, esc(s.titolo));
    box('ee', b.x + b.w - c.nota(160), b.y, c.nota(160), testa, 'mo', `display:flex;align-items:center;justify-content:flex-end;font-family:Inter,sans-serif;font-size:32px;color:${C.testo};`, 'esempio');
    const lung = s.voci.reduce((m, v) => (String(v[0]).length > m.length ? String(v[0]) : m), ''), lc = s.voci.reduce((m, v) => (String(v[1]).length > m.length ? String(v[1]) : m), String(s.torna || ''));
    const lucchetto = (nome, ap) => ap ? `<svg width="34" height="40" viewBox="0 0 34 40" fill="none" stroke="${C.suKo}" stroke-width="7" stroke-linecap="round" stroke-linejoin="round" style="margin-right:16px;flex:none;"><path d="M4 22l9 10L30 10"/></svg><span>${esc(nome)}</span>` : `<svg width="34" height="40" viewBox="0 0 34 40" fill="none" stroke="${C.suKo}" stroke-width="5" style="margin-right:16px;flex:none;"><rect x="3" y="17" width="28" height="20" rx="4" fill="${C.suKo}"/><path d="M9 17v-6a8 8 0 0 1 16 0v6"/></svg><span>${esc(nome)}</span>`;
    const fv = riga(lung, b.w - wp - 40, 50, 0.62), hp = Math.min(84, hr - 20);
    s.voci.forEach((v, j) => {
      const y = b.y + testa + j * hr, suo = s.nostro && v[1] === s.nostro, col = suo ? C.ok : C.ko, t = (0.75 + j * 0.42) * k;
      box('r' + j, b.x, y, b.w, 3, 'mo', `background:${C.bordo};`);
      box('n' + j, b.x, y + 3, b.w - wp, hr - 3, 'mo mo-t', `display:flex;align-items:center;font-size:${fv}px;`, esc(v[0]));
      box('q' + j, b.x + b.w - wp, y + (hr - hp) / 2 + 2, wp, hp, 'mo mo-f mo-t', `border-radius:14px;border:3px dashed ${C.bordo};box-sizing:border-box;color:${C.testo};font-size:44px;`, '?');
      box('p' + j, b.x + b.w - wp, y + (hr - hp) / 2 + 2, wp, hp, 'mo mo-f mo-t', `border-radius:14px;background:${suo ? C.ok : s.altri === 'grigio' ? (C.suKo === '#FFFFFF' ? '#56657D' : '#B9C4D4') : C.ko};color:${C.suKo};font-size:${riga(lc, wp - 110, 42, 0.64)}px;opacity:0;`,
        lucchetto(v[1], suo));
      if (s.torna) {
        // le chiavi tornano: il nome di prima scivola via, quello nuovo entra al suo posto
        const u = (0.9 + j * 0.42) * k;
        to('q' + j, { opacity: 0, duration: 0.01 }, 0);
        tw('p' + j, { opacity: 0 }, { opacity: 1, duration: 0.2, ease: 'none' }, 0.05);
        to('p' + j, { x: 60, opacity: 0, duration: 0.2, ease: 'power2.in' }, u);
        box('v' + j, b.x + b.w - wp, y + (hr - hp) / 2 + 2, wp, hp, 'mo mo-f mo-t', `border-radius:14px;background:${C.ok};color:${C.suKo};font-size:${riga(lc, wp - 110, 42, 0.64)}px;opacity:0;`, lucchetto(s.torna, true));
        tw('v' + j, { opacity: 0, x: -60 }, { opacity: 1, x: 0, duration: 0.3, ease: 'power3.out' }, u + 0.12); ev('conferma', 'v' + j);
        return;
      }
      to('q' + j, { opacity: 0, duration: 0.1 }, t);
      tw('p' + j, { opacity: 0, scale: 1.18 }, { opacity: 1, scale: 1, duration: 0.24, ease: 'power3.out' }, t); ev('comparsa', 'p' + j);
      if (!suo) to('n' + j, { color: C.testo, duration: 0.2 }, t);
    });
    const bene = s.torna || s.voci.every(v => v[1] === s.nostro);   // tutto gia in mano propria: la conclusione e buona, non rossa
    box('z', b.x, b.y + b.h - piede + 14, b.w, piede - 14, 'mo mo-l', `display:flex;align-items:center;border-top:6px solid ${bene ? C.ok : C.ko};color:${bene ? C.ok : C.ko};font-size:${riga(s.esito, b.w - 20, 48, 0.62)}px;`, esc(s.esito));
    tw('z', { opacity: 0, y: 16 }, { opacity: 1, y: 0, duration: 0.3, ease: 'power2.out' }, Math.min(D - 1.6, (0.95 + n * 0.42) * k)); ev(s.torna ? 'conferma' : 'errore', 'z');
  }
};
