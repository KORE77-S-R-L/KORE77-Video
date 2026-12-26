/**
 * Pezzi "schermi" del reel a racconto (2026-12-26): lo stesso dato su tre schermi con tre valori diversi, e alla fine uno solo.
 *   racconto.apertura = { tipo: 'schermi', voce, valori: [3] }: i tre schermi sotto il titolo, poi la camera entra nel pulsante oro di quello in basso
 *   punto { pezzo: 'schermi', schermi: [[chi, valore, come conta] x 3] }
 *   racconto.arrivo = { tipo: 'schermi in uno', esito: '96, per tutti', pausa }: i tre si uniscono in uno. pausa: true = restano fermi un battito, anche
 *   il suono tace, poi si uniscono. Vuole un punto con il pezzo schermi, da cui prende i valori.
 * Niente Math.random ne Date.
 */
'use strict';
const r2 = x => Math.round(x * 100) / 100;
module.exports = ({ esc, misura, colori }) => {
  const { NOTTE, ORO, AVORIO, SCURO, KO, OK, GRIGIO } = colori, CORNICE = '#33456B', PIEDE = 26, BORDO = 16, MENTO = 58;
  /** Uno schermo con il suo piede. dentro(w, h): quello che si legge, nelle misure del vetro. */
  const schermo = (k, x, y, w, h, dentro, extra) => { const v = { w: w - 2 * BORDO, h: h - PIEDE - BORDO - MENTO };
    return `<div class="ra ${k}" style="left:${r2(x)}px;top:${r2(y)}px;width:${r2(w)}px;height:${r2(h)}px;transform-origin:50% 60%;${extra || ''}"><div class="ra" style="left:${r2(w / 2 - w * 0.17)}px;top:${r2(h - PIEDE - 2)}px;width:${r2(w * 0.34)}px;height:${PIEDE}px;border-radius:0 0 12px 12px;background:#24324F;"></div>` +
      `<div class="ra ${k}-co" style="left:0;top:0;width:100%;height:${r2(h - PIEDE)}px;border-radius:28px;background:${CORNICE};box-shadow:0 26px 46px rgba(4,8,18,0.38);"></div><div class="ra" style="left:${BORDO}px;top:${BORDO}px;width:${r2(v.w)}px;height:${r2(v.h)}px;border-radius:16px;background:${AVORIO};overflow:hidden;">${dentro(v.w, v.h)}</div>` +
      `<div class="ra" style="left:${r2(w / 2 - 19)}px;top:${r2(h - PIEDE - MENTO / 2 - 19)}px;width:38px;height:38px;border-radius:50%;background:${ORO};"></div></div>`; };
  const numero = (s, w, h, top, col, k) => { const pt = misura(s, w - 40, Math.floor(h * 1.12), 60, 'm', 1).pt; return `<div class="ra ra-m ra-f ${k || ''}" style="left:0;top:${r2(top)}px;width:100%;height:${r2(h)}px;justify-content:center;font-size:${pt}px;line-height:1;white-space:nowrap;color:${col};">${esc(s)}</div>`; };
  /** Tre schermi, due sopra e uno sotto al centro, tra a e b. */
  const posti = (X, L, a, b) => { const g = 24, w = Math.min((L - g) / 2, 440), h = Math.min(390, (b - a - 20) / 2), y = a + Math.max(0, (b - a - 2 * h - 20) / 2), x = X + (L - 2 * w - g) / 2; return { w, h, q: [[x, y], [x + w + g, y], [X + (L - w) / 2, y + h + 20]] }; };
  const pieno = (voce, val, k) => (w, h) => { const pt = misura(voce, w - 32, 46, 36, 'i', 2), hv = pt.n * pt.pt * 1.18; return `<div class="ra ra-i ra-b" style="left:16px;top:12px;width:${r2(w - 32)}px;text-align:center;font-size:${pt.pt}px;line-height:1.18;color:${GRIGIO};">${esc(voce)}</div>` + numero(val, w, h - hv - 18, hv + 10, NOTTE, k); };

  return {
    apre: ({ rc, X, L, Y0, Y1, W, basso, P, titolo, titoloFine, to, colpi }) => { const A = rc.apertura, yt = basso ? Y0 + 18 : Y0 + 36, limite = yt + (basso ? 430 : 460), a = Math.min(limite, titoloFine(yt, limite, P)) + 34, z = posti(X, L, a, Y1), KY = r2(z.q[2][1] + z.h - PIEDE - MENTO / 2), giro = [-1.6, 1.6, 0];
      return { KY, fondo: P.fondo, html: k => titolo(yt, limite, P) + z.q.map((q, j) => schermo(`${k}-s${j}`, W / 2 + (q[0] - W / 2), q[1], z.w, z.h, pieno(A.voce, A.valori[j]), `transform:rotate(${giro[j]}deg);`)).join(''),
        // uno alla volta si fa avanti: tre risposte alla stessa domanda
        anima: () => colpi.forEach((t, j) => { to(`.u-s${j}`, { scale: 1.07, rotation: 0, duration: 0.16, ease: 'back.out(3)' }, t); to(`.u-s${j}-co`, { backgroundColor: KO, duration: 0.1 }, t); to(`.u-s${j}`, { scale: 1, duration: 0.35, ease: 'power2.out' }, t + 0.42); }) }; },

    pezzo: ({ s, k, P, te, griglia, X, L, basso, ft, to, evento, a, p, entraTesta, durata }) => { const g = griglia(3, te.a, te.b, 22, 270, true), w = Math.round(L * 0.41), xt = w + 34, lt = L - xt, f1 = Math.min(...s.schermi.map(v => misura(v[0], lt, 82, 50, 'm', 1).pt)), f2 = Math.min(...s.schermi.map(v => misura(v[2], lt, 52, 40, 'i', 1).pt)), passo = Math.max(p * 1.5, 0.7);
      return { fondo: P.fondo, html: te.html + te.testo(te.yx) + s.schermi.map((v, j) => `<div class="ra ${k}-r${j}" style="left:${X}px;top:${g.y(j)}px;width:${L}px;height:${g.h}px;">` + schermo(`${k}-m${j}`, 0, 0, w, g.h, (vw, vh) => numero(v[1], vw, vh, 0, NOTTE)) +
        `<div class="ra ${k}-c${j}" style="left:${xt}px;top:0;width:${lt}px;height:${g.h - PIEDE}px;display:flex;flex-direction:column;justify-content:center;gap:8px;"><div class="ra ra-m" style="position:relative;font-size:${f1}px;white-space:nowrap;color:${P.tit};">${esc(v[0])}</div><div class="ra ra-i ra-b" style="position:relative;font-size:${f2}px;line-height:1.16;color:${P.testo};">${esc(v[2])}</div></div></div>`).join(''),
        anima: t0 => { entraTesta(k, t0); s.schermi.forEach((v, j) => { const t = a + 0.1 + j * 0.1, q = a + 0.75 + j * passo; ft(`.${k}-m${j}`, { x: -L, rotation: -6 }, { x: 0, rotation: 0, duration: 0.45, ease: 'power3.out' }, t);
          ft(`.${k}-c${j}`, { opacity: 0, x: 90 }, { opacity: 1, x: 0, duration: 0.3, ease: 'power3.out' }, q); to(`.${k}-m${j}`, { scale: 1.06, duration: 0.12 }, q); to(`.${k}-m${j}`, { scale: 1, duration: 0.3, ease: 'back.out(2)' }, q + 0.12); evento(q, 'messaggio'); }); } }; },

    /** Ritorna html e animazioni della scena finale. fermo = [da, a]: quando tutto tace. */
    arrivo: ({ d, rc, PA, X, L, W, Y0, Y1, basso, scuro, C0, FINE, Q, invito, ft, to, evento, unito, TESTO }) => { const voci = rc.punti.find(s => s.pezzo === 'schermi').schermi, [, val, resto] = /^(\S+),\s*(.+)$/.exec(rc.arrivo.esito), z = posti(X, L, Y0 + 10, Y1 - 20), hg = basso ? 450 : 480, wg = Math.min(L, 720), yg = Y0 + (PA.logo ? 100 : 14), xg = X + (L - wg) / 2;
      const st = misura(d.chiusuraTitolo, L, basso ? 92 : 104, 64, 'm', 2), sx = misura(d.chiusuraTesto, L, 50, TESTO, 'i', 2), hT = st.n * st.pt * 1.06, hX = sx.n * sx.pt * 1.3, yT = yg + hg + 44, yX = yT + hT + 18, yp = yX + hX + 36;
      const chiaro = scuro || PA.tit === AVORIO, via = r2(C0 + 0.5 + Q), uno = r2(via + 0.3);
      const html = voci.map((v, j) => schermo('k-s' + j, z.q[j][0], z.q[j][1], z.w, z.h, pieno(v[0], v[1]))).join('') +
        schermo('k-uno', xg, yg, wg, hg, (w, h) => numero(val, w, h * 0.68, 6, NOTTE) + `<div class="ra ra-m" style="left:0;top:${r2(h * 0.7)}px;width:100%;text-align:center;font-size:${misura(resto, w - 60, 72, 48, 'm', 1).pt}px;white-space:nowrap;color:${OK};">${esc(resto)}</div>`, 'opacity:0;') +
        `<div class="ra ra-m ra-b k-t" style="left:${X}px;top:${r2(yT)}px;width:${L}px;font-size:${st.pt}px;color:${PA.tit};opacity:0;">${esc(d.chiusuraTitolo)}</div><div class="ra ra-i ra-b k-x" style="left:${X}px;top:${r2(yX)}px;width:${L}px;font-size:${sx.pt}px;color:${PA.testo};opacity:0;">${unito(d.chiusuraTesto)}</div>` +
        `<div class="ra ra-m ra-f k-p" style="left:${X}px;top:${r2(yp)}px;height:112px;padding:0 54px;border-radius:56px;white-space:nowrap;background:${chiaro ? ORO : NOTTE};color:${chiaro ? NOTTE : AVORIO};font-size:50px;opacity:0;">${esc(invito)}</div>`;
      const anima = () => { voci.forEach((v, j) => { ft('.k-s' + j, { scale: 0.86, opacity: 0 }, { scale: 1, opacity: 1, duration: 0.3, ease: 'back.out(1.6)' }, C0 + 0.08 + j * 0.05);   // poi fermi, fino a via
          const dx = r2(xg + wg / 2 - (z.q[j][0] + z.w / 2)), dy = r2(yg + hg * 0.5 - (z.q[j][1] + z.h / 2)); to('.k-s' + j, { x: dx, y: dy, duration: 0.3, ease: 'power3.in' }, via); to('.k-s' + j, { opacity: 0, duration: 0.06 }, uno); });
        to('.k-uno-co', { backgroundColor: OK, duration: 0.01 }, uno); ft('.k-uno', { opacity: 0, scale: 0.74 }, { opacity: 1, scale: 1, duration: 0.34, ease: 'back.out(2)' }, uno); evento(uno + 0.02, 'conferma');
        ft('.k-t', { opacity: 0, y: 80 }, { opacity: 1, y: 0, duration: 0.4, ease: 'power3.out' }, uno + 0.25); ft('.k-x', { opacity: 0, y: 40 }, { opacity: 1, y: 0, duration: 0.38, ease: 'power3.out' }, uno + 0.45); ft('.k-p', { opacity: 0, scale: 0.8 }, { opacity: 1, scale: 1, duration: 0.38, ease: 'back.out(1.8)' }, uno + 0.75);
        ft('.k-w', { scale: 1 }, { scale: 1.025, transformOrigin: '50% 42%', duration: r2(FINE - uno - 0.3), ease: 'none' }, uno + 0.3); };
      return { html, anima, fermo: Q ? [r2(C0 + 0.52), r2(uno)] : null, yFine: yp + 112 }; }
  };
};
