/** pagina: la scheda di un prodotto che si apre. Con "tarda" chiede tre dati a tre programmi e aspetta il piu lento; con "punto" i tre dati sono gia raccolti e la pagina legge da una parte sola.
 *  Con "sola" si vede quello che vede chi compra: la pagina vuota che aspetta, senza i programmi dietro; con "accanto" di fianco c e un altra pagina, senza dati da chiedere, che si apre subito.
 *  { esempio, disegno, voci: [[dato, valore, programma]] 3, tarda: indice oppure punto: nome oppure sola: true (e accanto: nome), nota }.
 *  tempi (facoltativo, secondi): con tarda: domanda, prime risposte, ritardo, risposta dell ultimo e nota; con punto: raccolta, lettura, nota; con sola: (apertura di accanto,) attesa, nota. */
'use strict';
const { capo, CAPI } = require('./disegni/capo.js');
const { tempi, esempio } = require('./disegni/tempi.js');
const { largo, fondo, stringhe } = require('./disegni/spazio.js');
module.exports = {
  tipo: 'pagina',
  controlla(s, t, ko) {
    esempio(s, ko); t('nota', 36); if (CAPI.indexOf(s.disegno) < 0) ko.push('disegno sconosciuto');
    if (!Array.isArray(s.voci) || s.voci.length !== 3 || !s.voci.every(v => stringhe(v, [8, 8, 9]))) ko.push('3 voci [dato 8, valore 8, programma 9]');
    if ([s.tarda != null, s.punto != null, s.sola === true].filter(Boolean).length !== 1) ko.push('serve uno solo fra tarda, punto e sola');
    if (s.accanto != null) { t('accanto', 16); if (s.sola !== true) ko.push('accanto solo con sola'); }
    if (s.tarda != null && !(s.voci && s.voci[s.tarda])) ko.push('tarda non indica una voce');
    if (s.punto != null) t('punto', 12);
  },
  disegna(c, s) {
    const { ev, id, b, D, C, box, tw, entra, to, riga, esc, r2 } = c, quando = tempi(c, s), W = largo(c), una = s.punto != null, sola = s.sola === true, hn = 76, H = b.h - hn - 20, gap = 18, h = (H - gap * 2) / 3;
    const wf = una ? (W ? 250 : 210) : Math.round(b.w * 0.3), wh = una ? (W ? 230 : 170) : 0, wp = una ? Math.round(b.w * (W ? 0.41 : 0.41)) : Math.round(b.w * (W ? 0.46 : 0.48));
    const doppia = sola && !!s.accanto, wS = sola ? Math.round(doppia ? (b.w - 36) / 2 : Math.min(b.w, H * 1.75)) : wp, xS = sola ? r2(doppia ? b.x + b.w - wS : b.x + (b.w - wS) / 2) : b.x;
    const xf = b.x + b.w - wf, xh = una ? r2(b.x + wp + (b.w - wp - wh - wf) / 2) : 0, ym = b.y + H / 2, yj = j => b.y + j * (h + gap) + h / 2, barra = 50;
    // finestra del sito: capo a sinistra, i tre dati a destra; finche un dato non arriva al suo posto c e una striscia grigia
    const wi = Math.round(wS * (W ? 0.42 : 0.36)), px = Math.min(wi - 24, H - barra - 40), hr = (H - barra - 24) / 3, wr = wS - wi - 34;
    const fv = riga(s.voci.reduce((m, v) => (v[1].length > m.length ? v[1] : m), ''), wr, 44, 0.64);
    box('p', xS, b.y, wS, H, 'mo-c', 'box-sizing:border-box;', `<div class="mo" style="left:0;top:0;width:100%;height:${barra}px;background:${C.carta2};"></div>` +
      [0, 1, 2].map(i => `<i class="mo" style="left:${22 + i * 24}px;top:${barra / 2 - 7}px;width:14px;height:14px;border-radius:7px;background:${C.testo};opacity:0.5;"></i>`).join('') +
      `<div class="mo" style="right:20px;top:5px;font-family:Inter,sans-serif;font-size:32px;color:${C.testo};">esempio</div>` +
      `<div class="mo" id="${id}-k" style="left:0;top:${barra - 4}px;width:100%;height:8px;background:${C.pieno};transform-origin:0 50%;transform:scaleX(0);"></div>` +
      `<div class="mo" style="left:14px;top:${r2(barra + (H - barra - px) / 2)}px;">${capo(s.disegno, px, C)}</div>` +
      s.voci.map((v, j) => { const y = barra + 14 + j * hr; return `<div class="mo" style="left:${wi + 8}px;top:${r2(y)}px;font-family:Inter,sans-serif;font-size:32px;color:${C.testo};">${esc(v[0])}</div>` +
        `<div class="mo" id="${id}-g${j}" style="left:${wi + 8}px;top:${r2(y + 48)}px;width:${r2(wr * 0.8)}px;height:26px;border-radius:13px;background:${C.velaTesto(0.28)};"></div>` +
        `<div class="mo mo-t" id="${id}-v${j}" style="left:${wi + 8}px;top:${r2(y + 40)}px;font-size:${fv}px;white-space:nowrap;opacity:0;">${esc(v[1])}</div>`; }).join(''));
    entra('p', { opacity: 0, x: -30 }, { opacity: 1, x: 0, duration: 0.4, ease: 'power3.out' }, 0);
    const linea = (e, x1, y1, x2, y2) => { const x = Math.min(x1, x2), L = Math.abs(x2 - x1), m = Math.max(3, Math.abs(y2 - y1)), g = y2 >= y1; return `<svg class="mo" id="${id}-${e}" style="left:${r2(x)}px;top:${r2(Math.min(y1, y2) - 6)}px;overflow:visible;" width="${r2(L)}" height="${r2(m + 12)}"><path d="M0 ${g ? 6 : r2(m + 6)} C ${r2(L / 2)} ${g ? 6 : r2(m + 6)} ${r2(L / 2)} ${g ? r2(m + 6) : 6} ${r2(L)} ${g ? r2(m + 6) : 6}" fill="none" stroke="${C.pieno}" stroke-width="5"/></svg>`; };
    const fn = riga(s.voci.reduce((m, v) => (v[2].length > m.length ? v[2] : m), ''), wf - 24, 42, 0.66);
    if (!sola) s.voci.forEach((v, j) => {
      c.html += una ? linea('l' + j, xh + wh, ym, xf, yj(j)) : linea('l' + j, b.x + wp, yj(j), xf, yj(j));
      box('f' + j, xf, yj(j) - h / 2, wf, h, 'mo-c', 'box-sizing:border-box;', `<div class="mo mo-t mo-f"${j === s.tarda ? ` id="${id}-nt"` : ''} style="left:0;width:100%;top:0;height:100%;font-size:${fn}px;white-space:nowrap;">${esc(v[2])}</div>` + (j === s.tarda ? `<div class="mo mo-l mo-f" id="${id}-r" style="left:0;width:100%;bottom:14px;font-size:32px;color:${C.ko};opacity:0;">in ritardo</div>` : ''));
      entra('f' + j, { opacity: 0, x: 30 }, { opacity: 1, x: 0, duration: 0.4, ease: 'power3.out' }, 0.15 + j * 0.12);
      entra('l' + j, { opacity: 0 }, { opacity: 1, duration: 0.3 }, 0.5 + j * 0.1);
    });
    const R = 17, punto = (e, x, y) => box(e, x - R, y - R, R * 2, R * 2, 'mo', `border-radius:50%;background:${C.oro};opacity:0;`);
    const va = (e, dx, dy, t, d) => { to(e, { opacity: 1, duration: 0.08 }, t); to(e, { x: dx, duration: d, ease: 'power1.inOut' }, t); ev('spostamento', e); if (dy) to(e, { y: dy, duration: d, ease: 'power2.inOut' }, t); to(e, { opacity: 0, duration: 0.12 }, t + d); };
    const mostra = (j, t) => { to('g' + j, { opacity: 0, duration: 0.15 }, t); tw('v' + j, { opacity: 0, y: 14 }, { opacity: 1, y: 0, color: C.ok, duration: 0.25 }, t + 0.1); };
    const wn = fondo(c, s); let tn, sbaglio = false;
    if (sola) {
      const t0 = quando(0, 0.8), t1 = doppia ? Math.max(t0 + 0.6, quando(1, 2)) : t0; tn = Math.max(t1 + 0.6, quando(doppia ? 2 : 1, 3));
      if (doppia) {
        const righe = [0.62, 0.9, 0.82, 0.9, 0.5], hr2 = (H - barra - 40) / righe.length;
        box('o', b.x, b.y, wS, H, 'mo-c', 'box-sizing:border-box;', `<div class="mo" style="left:0;top:0;width:100%;height:${barra}px;background:${C.carta2};"></div><div class="mo mo-t" style="left:24px;top:2px;font-size:${riga(s.accanto, wS - 60, 36, 0.64)}px;white-space:nowrap;">${esc(s.accanto)}</div>` +
          `<div class="mo" id="${id}-o0" style="left:0;top:${barra - 4}px;width:100%;height:8px;background:${C.ok};transform-origin:0 50%;transform:scaleX(0);"></div>` +
          righe.map((q, i) => `<div class="mo" id="${id}-w${i}" style="left:28px;top:${r2(barra + 28 + i * hr2)}px;width:${r2((wS - 56) * q)}px;height:${r2(hr2 * (i ? 0.38 : 0.6))}px;border-radius:12px;background:${i ? C.velaTesto(0.5) : C.pieno};opacity:0;"></div>`).join(''));
        entra('o', { opacity: 0, x: -30 }, { opacity: 1, x: 0, duration: 0.4, ease: 'power3.out' }, 0);
        tw('o0', { scaleX: 0 }, { scaleX: 1, duration: 0.4, ease: 'power2.out' }, t0);
        righe.forEach((q, i) => tw('w' + i, { opacity: 0 }, { opacity: 1, duration: 0.15 }, t0 + 0.35)); to('o', { borderColor: C.ok, duration: 0.25 }, t0 + 0.4); ev('conferma', 'o0');
      }
      tw('k', { scaleX: 0 }, { scaleX: 0.3, duration: 0.6, ease: 'power2.out' }, t1);
      to('k', { scaleX: 0.72, duration: Math.max(0.6, r2(D - t1 - 0.9)), ease: 'none' }, t1 + 0.65);
      s.voci.forEach((v, j) => { for (let t = t1 + j * 0.12, i = 0; t < D - 0.5 && i < 40; t += 0.5, i++) to('g' + j, { backgroundColor: i % 2 ? C.velaTesto(0.14) : C.velaTesto(0.38), duration: 0.45 }, t); });
      to('p', { borderColor: C.ko, duration: 0.25 }, tn); to('k', { backgroundColor: C.ko, duration: 0.25 }, tn); sbaglio = true;
    } else if (!una) {
      const t0 = quando(0, 0.8), t1 = Math.max(t0 + 0.9, quando(1, 1.7)), t2 = Math.max(t1 + 0.5, quando(2, 2.4)), L = xf - b.x - wp, d = 0.45; tn = Math.max(t2 + 0.3, quando(3, 3)); let q = 0;
      tw('k', { scaleX: 0 }, { scaleX: 0.3, duration: 0.6, ease: 'power2.out' }, t0);
      s.voci.forEach((v, j) => {
        punto('a' + j, b.x + wp, yj(j)); va('a' + j, L, 0, t0 + j * 0.08, d);   // la domanda parte dalla pagina
        if (j === s.tarda) return;
        const t = t1 + 0.35 * q++; punto('z' + j, xf, yj(j)); va('z' + j, -L, 0, t - d, d); ev('comparsa', 'f' + j);
        to('f' + j, { borderColor: C.ok, duration: 0.25 }, t - d);
      });
      to('k', { scaleX: 0.66, duration: 0.5, ease: 'power2.out' }, t1);
      to('f' + s.tarda, { borderColor: C.ko, duration: 0.25 }, t2); tw('r', { opacity: 0 }, { opacity: 1, duration: 0.25 }, t2); to('nt', { y: r2(-h * 0.19), duration: 0.25 }, t2);   // il nome sale solo per fare posto a in ritardo
      ev('errore', 'r');
      to('l' + s.tarda, { opacity: 0.25, duration: 0.3 }, t2);
      to('k', { scaleX: 0.74, backgroundColor: C.ko, duration: Math.max(0.3, r2(tn - t2 - 0.1)), ease: 'none' }, t2);
      // la pagina resta vuota finche non risponde l ultimo (25/12, critica di revisione-sito): le tre strisce pulsano, poi i dati compaiono insieme
      s.voci.forEach((v, j) => { for (let t = t2, i = 0; t < tn - 0.5 && i < 40; t += 0.5, i++) to('g' + j, { backgroundColor: i % 2 ? C.velaKo(0.2) : C.velaKo(0.6), duration: 0.45 }, t); });
      const fa = 'f' + s.tarda, za = 'z' + s.tarda; punto(za, xf, yj(s.tarda)); to('l' + s.tarda, { opacity: 1, duration: 0.2 }, tn - 0.45); va(za, -L, 0, tn - 0.4, 0.4); to('r', { opacity: 0, duration: 0.2 }, tn - 0.4); to('nt', { y: 0, duration: 0.25 }, tn - 0.3); to(fa, { borderColor: C.ok, duration: 0.25 }, tn - 0.4);
      s.voci.forEach((v, j) => mostra(j, tn)); ev('conferma', 'v' + s.tarda); to('k', { scaleX: 1, backgroundColor: C.ok, duration: 0.25, ease: 'power2.out' }, tn);
    } else {
      const t0 = quando(0, 0.8), t1 = Math.max(t0 + 1.2, quando(1, 2.2)), d = 0.55, L = xh - b.x - wp; tn = Math.max(t1 + 0.9, quando(2, 3.2));
      c.html += linea('u', b.x + wp, ym, xh, ym); entra('u', { opacity: 0 }, { opacity: 1, duration: 0.3 }, 0.6);
      box('h', xh, b.y + H * 0.14, wh, H * 0.72, 'mo-c', `box-sizing:border-box;border-color:${C.oro};`, `<div class="mo mo-t mo-f" style="left:0;top:10px;width:100%;height:92px;font-size:${riga(s.punto.split(' ').reduce((m, v) => (v.length > m.length ? v : m), ''), wh - 24, 40, 0.68)}px;">${esc(s.punto)}</div>` +
        s.voci.map((v, j) => `<div class="mo" id="${id}-h${j}" style="left:12%;top:${r2(118 + j * (H * 0.72 - 136) / 3)}px;width:76%;height:${r2((H * 0.72 - 136) / 3 - 12)}px;border-radius:12px;background:${C.velaTesto(0.16)};"></div>`).join(''));
      entra('h', { opacity: 0, scale: 0.94 }, { opacity: 1, scale: 1, duration: 0.4, ease: 'power3.out' }, 0.1);
      s.voci.forEach((v, j) => { punto('z' + j, xf, yj(j)); va('z' + j, xh + wh - xf, ym - yj(j), t0 + j * 0.3, d); to('h' + j, { backgroundColor: C.pieno, duration: 0.2 }, t0 + j * 0.3 + d); to('f' + j, { borderColor: C.ok, duration: 0.25 }, t0 + j * 0.3 + d); });
      punto('a', b.x + wp, ym); va('a', L, 0, t1, 0.25); punto('w', xh, ym); va('w', -L, 0, t1 + 0.3, 0.25);
      tw('k', { scaleX: 0 }, { scaleX: 1, duration: 0.55, ease: 'power2.out' }, t1);
      s.voci.forEach((v, j) => mostra(j, t1 + 0.55)); ev('conferma', 'v0'); to('p', { borderColor: C.ok, duration: 0.25 }, t1 + 0.6); to('k', { backgroundColor: C.ok, duration: 0.2 }, t1 + 0.6);
    }
    box('n', b.x, b.y + b.h - hn, wn, hn, 'mo mo-f mo-t', `font-size:${riga(s.nota, wn - 40, 52, 0.6)}px;color:${una ? C.ok : C.ko};`, esc(s.nota));
    tw('n', { opacity: 0, y: 16 }, { opacity: 1, y: 0, duration: 0.35 }, tn); if (sbaglio) ev('errore', 'n');
  }
};
