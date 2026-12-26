/** corsa: due corsie partono insieme per lo stesso evento, una arriva e l altra resta ferma.
 *  { evento, corsie: [[chi, esito, arriva: true | false], [..]], sbaglia: true (facoltativo: anche l altra arriva in fondo, ma con l esito sbagliato, in rosso) } */
'use strict';
module.exports = {
  tipo: 'corsa',
  controlla(s, t, ko) {
    t('evento', 28); if (s.sbaglia !== undefined && s.sbaglia !== true) ko.push('sbaglia solo true');
    if (!Array.isArray(s.corsie) || s.corsie.length !== 2 || s.corsie.some(v => !v || !v[0] || !v[1] || String(v[0]).length > 22 || String(v[1]).length > 28)) ko.push('2 corsie [chi 22, esito 28, arriva]');
    else if (!s.corsie.some(v => v[2] === true) || !s.corsie.some(v => !v[2])) ko.push('una corsia arriva e una no');
  },
  disegna(c, s) {
    const { ev, b, k, C, box, tw, to, riga, esc } = c;
    const testa = 84, hc = (b.h - testa) / 2, R = 34;
    box('t', b.x, b.y, b.w - 150, testa, 'mo mo-l', `display:flex;align-items:center;font-size:${riga(s.evento, b.w - 170, 42, 0.62)}px;`, esc(s.evento));
    box('e', b.x + b.w - 150, b.y, 150, testa, 'mo', `display:flex;align-items:center;justify-content:flex-end;font-family:Inter,sans-serif;font-size:32px;color:${C.testo};`, 'esempio');
    s.corsie.forEach((v, j) => {
      const y = b.y + testa + j * hc, yb = y + hc * 0.52, si = v[2] === true, col = si ? C.ok : C.ko, fino = si || s.sbaglia === true, q = fino ? 1 : 0.24, L = b.w - 2 * R;
      box('n' + j, b.x, yb - R - 78, b.w, 60, 'mo mo-t', `font-size:${riga(v[0], b.w - 20, 48, 0.62)}px;`, esc(v[0]));
      box('b' + j, b.x, yb - 9, b.w, 18, 'mo', `border-radius:9px;background:${C.velaTesto(0.22)};`);
      box('f' + j, b.x, yb - 9, b.w, 18, 'mo', `border-radius:9px;background:${col};transform-origin:0 50%;transform:scaleX(0.05);`);
      box('p' + j, b.x, yb - R, 2 * R, 2 * R, 'mo mo-f mo-t', `border-radius:50%;box-sizing:border-box;border:8px solid ${col};background:${C.fondo};`);
      box('s' + j, b.x, yb + R + 12, b.w, 58, 'mo mo-l', `text-align:${fino ? 'right' : 'left'};color:${col};font-size:${riga(v[1], b.w - 20, 44, 0.62)}px;opacity:0;`, esc(v[1]));
      const d = (si ? 1.3 : fino ? 1.6 : 0.5) * k, a = 0.35 * k;
      tw('p' + j, { x: 0 }, { x: L * q, duration: d, ease: si ? 'power2.inOut' : 'power2.out' }, a); if (!j) ev('spostamento', 'p' + j);   // le due corsie partono insieme
      tw('f' + j, { scaleX: 0.05 }, { scaleX: fino ? 1 : q + 0.03, duration: d, ease: si ? 'power2.inOut' : 'power2.out' }, a);
      tw('s' + j, { opacity: 0, y: -8 }, { opacity: 1, y: 0, duration: 0.25 }, a + d + (si ? 0 : 0.15)); ev(si ? 'conferma' : 'errore', 's' + j);
      if (si) to('p' + j, { backgroundColor: col, duration: 0.15 }, a + d);
      else for (let n = 0; n < 4; n++) { to('p' + j, { scale: 1.16, duration: 0.22 }, a + d + 0.3 + n * 0.6 * k); to('p' + j, { scale: 1, duration: 0.22 }, a + d + 0.52 + n * 0.6 * k); }
    });
  }
};
