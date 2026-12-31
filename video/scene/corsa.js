/** corsa: due corsie partono insieme per lo stesso evento, una arriva e l altra resta ferma.
 *  { evento, corsie: [[chi, esito, arriva: true | false], [..]], sbaglia: true (facoltativo: anche l altra arriva in fondo, ma con l esito sbagliato, in rosso, con una croce; barre e scritte piu grandi, e l errore si legge entro 1,3 s) } */
'use strict';
module.exports = {
  tipo: 'corsa',
  controlla(s, t, ko) {
    t('evento', 28); if (s.sbaglia !== undefined && s.sbaglia !== true) ko.push('sbaglia solo true');
    if (!Array.isArray(s.corsie) || s.corsie.length !== 2 || s.corsie.some(v => !v || !v[0] || !v[1] || String(v[0]).length > 22 || String(v[1]).length > (s.sbaglia === true ? 28 : 22))) ko.push('2 corsie [chi 22, esito 22 o 28 con sbaglia, arriva]');
    else if (!s.corsie.some(v => v[2] === true) || !s.corsie.some(v => !v[2])) ko.push('una corsia arriva e una no');
  },
  disegna(c, s) {
    const { ev, b, k, C, box, tw, to, riga, esc } = c;
    const testa = 84, hc = (b.h - testa) / 2, R = 34, bassa = s.larga === true && s.sbaglia !== true && hc < 270, m = bassa ? b.w * 0.56 : b.w, pari = (j, w, f) => Math.min(...s.corsie.map(v => riga(v[j], w, f, 0.62)));   // solo nei video lunghi (larga), corsie basse: esito a destra sulla riga del nome, se no tocca il nome della corsia sotto
    box('t', b.x, b.y, b.w - c.nota(150), testa, 'mo mo-l', `display:flex;align-items:center;font-size:${riga(s.evento, b.w - c.nota(150) - 20, 42, 0.62)}px;`, esc(s.evento));
    box('e', b.x + b.w - c.nota(150), b.y, c.nota(150), testa, 'mo', `display:flex;align-items:center;justify-content:flex-end;font-family:Inter,sans-serif;font-size:32px;color:${C.testo};`, 'esempio');
    s.corsie.forEach((v, j) => {
      const y = b.y + testa + j * hc, yb = y + hc * (bassa ? 0.7 : 0.52), si = v[2] === true, col = si ? C.ok : C.ko, fino = si || s.sbaglia === true, q = fino ? 1 : 0.24, L = b.w - 2 * R, sb = s.sbaglia === true, sp = sb ? 30 : 18, corre = sb && !si ? C.testo : col;   // la corsia sbagliata corre in un colore neutro: rosso solo l errore
      box('n' + j, b.x, yb - R - (sb ? 88 : 78), m, sb ? 72 : 60, 'mo mo-t', `font-size:${bassa ? pari(0, m - 20, 48) : riga(v[0], b.w - 20, sb ? 62 : 48, 0.62)}px;`, esc(v[0]));
      box('b' + j, b.x, yb - sp / 2, b.w, sp, 'mo', `border-radius:${sp / 2}px;background:${C.velaTesto(0.22)};`);
      box('f' + j, b.x, yb - sp / 2, b.w, sp, 'mo', `border-radius:${sp / 2}px;background:${corre};transform-origin:0 50%;transform:scaleX(0.05);`);
      box('p' + j, b.x, yb - R, 2 * R, 2 * R, 'mo mo-f mo-t', `border-radius:50%;box-sizing:border-box;border:8px solid ${corre};background:${C.fondo};`, sb && !si ? `<svg id="${c.id}-q${j}" style="position:absolute;left:0;top:0;opacity:0;" width="52" height="52" viewBox="0 0 52 52"><path d="M15 15L37 37M37 15L15 37" fill="none" stroke="#fff" stroke-width="8" stroke-linecap="round"/></svg>` : '');
      if (sb && !si) box('s' + j, b.x, yb + R + 14, b.w, 78, 'mo mo-k mo-f mo-t', `border-radius:18px;background:#B23A2A;color:#fff;font-size:${riga(v[1], b.w - 60, 54, 0.64)}px;opacity:0;`, esc(v[1]));
      else if (bassa) box('s' + j, b.x + m, yb - R - 78, b.w - m, 60, 'mo mo-t', `text-align:right;color:${col};font-size:${pari(1, b.w - m - 20, 44)}px;opacity:0;`, esc(v[1]));
      else box('s' + j, b.x, yb + R + 12, b.w, 58, 'mo mo-l', `text-align:${fino ? 'right' : 'left'};color:${col};font-size:${riga(v[1], b.w - 20, 44, 0.62)}px;opacity:0;`, esc(v[1]));
      const d = (sb ? (si ? 0.7 : 0.9) : si ? 1.3 : 0.5) * k, a = (sb ? 0.05 : 0.35) * k;
      tw('p' + j, { x: 0 }, { x: L * q, duration: d, ease: si ? 'power2.inOut' : 'power2.out' }, a); if (!j) ev('spostamento', 'p' + j);   // le due corsie partono insieme
      tw('f' + j, { scaleX: 0.05 }, { scaleX: fino ? 1 : q + 0.03, duration: d, ease: si ? 'power2.inOut' : 'power2.out' }, a);
      tw('s' + j, { opacity: 0, y: -8 }, { opacity: 1, y: 0, duration: 0.25 }, a + d + (si ? 0 : sb ? 0.05 : 0.15)); ev(si ? 'conferma' : 'errore', 's' + j);
      if (si) to('p' + j, { backgroundColor: col, duration: 0.15 }, a + d);
      else if (sb) { to('p' + j, { backgroundColor: '#B23A2A', borderColor: '#B23A2A', duration: 0.12 }, a + d); to('q' + j, { opacity: 1, duration: 0.12 }, a + d); }
      if (s.viva) {   // video lunghi (31/12): il traguardo si vede e chi e indietro continua piano. Una barra corta e ferma sembrava piu breve, non piu lenta
        box('z' + j, b.x + b.w - 8, yb - R - 12, 8, 2 * R + 24, 'mo', `border-radius:4px;background:${C.avorio};`);
        if (!si) { const u = a + d + 0.05, z = Math.max(0.5, c.D - u - 0.1); to('p' + j, { x: L * 0.56, duration: z, ease: 'none' }, u); to('f' + j, { scaleX: 0.59, duration: z, ease: 'none' }, u); }
      }
      if (!si) for (let n = 0; n < 4; n++) { to('p' + j, { scale: 1.16, duration: 0.22 }, a + d + 0.3 + n * 0.6 * k); to('p' + j, { scale: 1, duration: 0.22 }, a + d + 0.52 + n * 0.6 * k); }
    });
  }
};
