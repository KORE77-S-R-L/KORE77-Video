/**
 * Pezzi "candidati" del reel a racconto (2026-12-26): un posto libero, due tesserini e un timbro.
 *   racconto.apertura = { tipo: 'candidati', posto, candidati: [a sinistra, a destra], promosso: 0|1, timbro }: il timbro cade su uno dei due
 *   punto { pezzo: 'candidati', capo, risposte: [2] }: la frase di chi guida e le due risposte, una alla volta. I tesserini vengono dall apertura
 *   racconto.arrivo = { tipo: 'candidati', posto, esito }: la scelta si rifa e il timbro (esito) cade sull altro
 * I due tesserini tengono sempre lo stesso posto e lo stesso aspetto: nessuno dei due e grigio o rosso, l errore e di chi sceglie.
 * Niente Math.random ne Date.
 */
'use strict';
const r2 = x => Math.round(x * 100) / 100;
module.exports = ({ esc, misura, colori }) => {
  const { NOTTE, NOTTE2, ORO, AVORIO, SCURO, OK } = colori, G = 32, PERSONA = '#33456B';
  /** Tesserino: fessura, persona e che cosa fa. pt: corpo del testo, uguale per i due. */
  const corpo = (voci, w, max) => Math.min(...voci.map(v => misura(v, w - 48, max, 40, 'm', 2).pt));
  const alto = (voci, w, pt) => Math.max(...voci.map(v => misura(v, w - 48, pt, pt, 'm', 2).n)) * pt * 1.08;
  const tessera = (k, x, y, w, h, testo, pt, ht, extra) => { const q = Math.max(60, Math.min(w * 0.6, h - ht - 86)), cx = w / 2;
    return `<div class="ra ${k}" style="left:${r2(x)}px;top:${r2(y)}px;width:${r2(w)}px;height:${r2(h)}px;border-radius:34px;background:${AVORIO};box-shadow:0 0 0 0 ${ORO},0 28px 48px rgba(4,8,18,0.42);transform-origin:50% 60%;${extra || ''}"><div class="ra" style="left:${r2(cx - 44)}px;top:20px;width:88px;height:16px;border-radius:8px;background:${ORO};"></div>` +
      `<svg class="ra" style="left:${r2(cx - q / 2)}px;top:52px;" width="${r2(q)}" height="${r2(q)}" viewBox="0 0 100 100"><circle cx="50" cy="30" r="22" fill="${PERSONA}"/><path d="M8 100V92a42 34 0 0 1 84 0V100Z" fill="${PERSONA}"/></svg>` +
      `<div class="ra ra-m ra-b" style="left:24px;top:${r2(h - ht - 20)}px;width:${r2(w - 48)}px;height:${r2(ht)}px;text-align:center;font-size:${pt}px;line-height:1.08;color:${NOTTE};">${esc(testo)}</div></div>`; };
  const targa = (k, cx, y, wmax, h, testo) => { const pt = misura(testo, wmax - 120, Math.round(h * 0.56), 46, 'm', 1).pt, w = Math.min(wmax, misuraLarga(testo, pt) + 130), x = cx - w / 2;
    return { x, w, html: `<div class="ra ra-m ra-f ${k}" style="left:${r2(x)}px;top:${r2(y)}px;width:${r2(w)}px;height:${h}px;justify-content:center;border-radius:24px;background:${ORO};box-shadow:0 20px 36px rgba(4,8,18,0.35);font-size:${pt}px;white-space:nowrap;color:${NOTTE};">${esc(testo)}</div>` }; };
  const misuraLarga = (s, pt) => { let w = 100; while (misura(s, w, pt, pt - 1, 'm', 1).pt < pt) w += 10; return w; };
  /** Timbro girato, sopra la persona: non copre mai che cosa fa. */
  const timbro = (k, x, y, w, testo, col) => { const pt = misura(testo, w - 92, 76, 40, 'm', 1).pt, h = pt + 44; return `<div class="ra ra-m ra-f ${k}" style="left:${r2(x + 14)}px;top:${r2(y - h / 2)}px;width:${r2(w - 28)}px;height:${h}px;justify-content:center;border-radius:20px;border:9px solid ${col};box-sizing:border-box;background:#FFFCF5;font-size:${pt}px;white-space:nowrap;color:${col};opacity:0;transform:rotate(-9deg);">${esc(testo)}</div>`; };
  const cade = (to, ft, s, t) => { ft(s, { opacity: 0, scale: 2.3, rotation: -18 }, { opacity: 1, scale: 1, rotation: -9, duration: 0.18, ease: 'power3.in' }, t - 0.18); to(s, { scale: 1.06, duration: 0.07 }, t + 0.02); to(s, { scale: 1, duration: 0.22, ease: 'back.out(2)' }, t + 0.09); };
  const bordo = (px, col) => `0 0 0 ${px}px ${col},0 28px 48px rgba(4,8,18,0.42)`;

  return {
    apre: ({ rc, X, L, Y0, Y1, W, basso, P, titolo, titoloFine, to, ft, colpi }) => { const A = rc.apertura, yt = basso ? Y0 : Y0 + 10, limite = yt + (basso ? 400 : 460), a = Math.min(limite, titoloFine(yt, limite)) + (basso ? 32 : 56), hp = basso ? 104 : 128, tg = p => targa(p, X + L / 2, a, L, hp, A.posto), T0 = tg('x'),
      w = (L - G) / 2, y = a + hp + (basso ? 34 : 50), h = Math.min(basso ? 460 : 540, Y1 - y - 30), pt = corpo(A.candidati, w, 62), ht = alto(A.candidati, w, pt), giro = [-2.4, 2.4], x = j => X + j * (w + G), j = A.promosso;
      return { KX: T0.x + 30, KY: r2(a + hp / 2), fondo: P.fondo, html: k => titolo(yt, limite, P) + tg(k + '-targa').html + A.candidati.map((v, i) => tessera(`${k}-d${i}`, x(i), y, w, h, v, pt, ht, `transform:translateY(${i === j ? 34 : 18}px) rotate(${giro[i]}deg);`)).join('') + timbro(k + '-timbro', x(j), y + Math.min(h * 0.44, h - ht - 90), w, A.timbro, SCURO),
        anima: () => { const t = colpi[0]; [0, 1].forEach(i => ft('.u-d' + i, { y: i === j ? 34 : 18, rotation: giro[i] }, { y: 0, rotation: 0, duration: 0.3, ease: 'power2.out' }, 0)); cade(to, ft, '.u-timbro', t + 0.06); to('.u-d' + j, { scaleY: 0.96, duration: 0.05 }, t + 0.06); to('.u-d' + j, { scaleY: 1, duration: 0.25, ease: 'back.out(3)' }, t + 0.11);
          to('.u-d' + (1 - j), { y: 26, rotation: j ? -1.4 : 1.4, duration: 0.5, ease: 'power2.out' }, t + 0.3); to('.u-targa', { scale: 1.05, duration: 0.12 }, t + 0.3); to('.u-targa', { scale: 1, duration: 0.3, ease: 'back.out(2)' }, t + 0.42); } }; },

    pezzo: ({ s, k, P, te, rc, X, L, basso, ft, to, evento, a, p, fine }) => { const A = rc.apertura, w = (L - G) / 2, x = j => X + j * (w + G), alt = te.b - te.a, hc = basso ? 146 : 176, ptR = Math.min(...s.risposte.map(v => misura(v, w - 56, basso ? 54 : 62, 40, 'm', 2).pt)), hr = Math.max(...s.risposte.map(v => misura(v, w - 56, ptR, ptR, 'm', 2).n)) * ptR * 1.1 + 48;
      const pt = corpo(A.candidati, w, basso ? 44 : 50), ht = alto(A.candidati, w, pt), h = Math.min(basso ? 340 : 440, alt - hc - hr - 34 - 38 - 34 - (basso ? 62 : 70) * 1.2), ptF = misura(te.frase, L, basso ? 62 : 70, 48, 'm', 1).pt, hf = ptF * 1.2, tot = hc + 34 + hr + 38 + h + 34 + hf, y0 = te.a + (alt - tot) / 2, yr = y0 + hc + 34, yt = yr + hr + 38, ptC = misura(s.capo, L - 90, basso ? 62 : 72, 44, 'm', 1).pt, chiara = P.tit !== AVORIO;
      const coda = (cx, col) => `<div class="ra" style="left:${r2(cx - 19)}px;bottom:-17px;width:38px;height:38px;border-radius:0 0 8px 0;transform:rotate(45deg);background:${col};"></div>`, bc = chiara ? NOTTE2 : ORO, tc = chiara ? AVORIO : NOTTE, br = '#FFFCF5';
      return { fondo: P.fondo, html: te.html + `<div class="ra ra-m ${k}-x" style="left:${X}px;top:${r2(yt + h + 34)}px;width:${L}px;text-align:center;font-size:${ptF}px;white-space:nowrap;color:${P.tit};">${esc(te.frase)}</div>` +
        `<div class="ra ra-m ra-f ${k}-capo" style="left:${X}px;top:${r2(y0)}px;width:${L}px;height:${hc}px;flex-direction:column;justify-content:center;gap:6px;border-radius:28px;background:${bc};box-shadow:0 20px 36px rgba(4,8,18,0.3);font-size:${ptC}px;white-space:nowrap;color:${tc};transform-origin:50% 0%;"><div class="ra-i" style="font-size:40px;line-height:1.1;letter-spacing:0;color:${chiara ? '#E3C987' : NOTTE};">Il capo</div><div style="line-height:1.1;">${esc(s.capo)}</div></div>` +
        A.candidati.map((v, j) => tessera(`${k}-d${j}`, x(j), yt, w, h, v, pt, ht)).join('') + s.risposte.map((v, j) => `<div class="ra ra-m ra-f ${k}-r${j}" style="left:${r2(x(j))}px;top:${r2(yr)}px;width:${r2(w)}px;height:${r2(hr)}px;justify-content:center;text-align:center;border-radius:28px;background:${br};box-shadow:0 18px 32px rgba(4,8,18,0.28);font-size:${ptR}px;line-height:1.1;color:${NOTTE};transform-origin:50% 110%;">${coda(w / 2, br)}<span class="ra-b" style="position:relative;padding:0 28px;">${esc(v)}</span></div>`).join(''),
        // una frase alla volta; quella sotto il quadro chiude, e il tesserino di chi avvisa si accende
        anima: t0 => { ft(`.${k}-t`, { opacity: 0, y: 60 }, { opacity: 1, y: 0, duration: 0.36, ease: 'power3.out' }, t0); const passo = Math.max(p * 1.5, 0.7), u = [0, 1, 2].map(i => r2(a + 0.5 + i * passo)), z = r2(u[2] + passo + 0.1);
          [0, 1].forEach(j => ft(`.${k}-d${j}`, { y: 260, opacity: 0, rotation: j ? 5 : -5 }, { y: 0, opacity: 1, rotation: 0, duration: 0.45, ease: 'power3.out' }, t0 + 0.05 + j * 0.06));
          ft(`.${k}-capo`, { opacity: 0, scale: 0.8 }, { opacity: 1, scale: 1, duration: 0.3, ease: 'back.out(1.8)' }, u[0]); evento(u[0], 'messaggio');
          [0, 1].forEach(j => { ft(`.${k}-r${j}`, { opacity: 0, scale: 0.6 }, { opacity: 1, scale: 1, duration: 0.3, ease: 'back.out(1.8)' }, u[j + 1]); to(`.${k}-d${j}`, { y: -10, duration: 0.12 }, u[j + 1]); to(`.${k}-d${j}`, { y: 0, duration: 0.3, ease: 'back.out(2)' }, u[j + 1] + 0.12); evento(u[j + 1], 'messaggio'); });
          ft(`.${k}-x`, { opacity: 0, y: 30 }, { opacity: 1, y: 0, duration: 0.36, ease: 'power3.out' }, z); ft(`.${k}-d${1 - A.promosso}`, { boxShadow: bordo(0, chiara ? NOTTE2 : ORO) }, { boxShadow: bordo(12, chiara ? NOTTE2 : ORO), duration: 0.3, ease: 'power2.out' }, z); } }; },

    arrivo: ({ d, rc, PA, X, L, W, Y0, Y1, basso, scuro, C0, FINE, invito, ft, to, evento, unito, TESTO }) => { const A = rc.apertura, j = 1 - A.promosso, yp = Y0 + (PA.logo ? 100 : 14), hp = basso ? 96 : 116, tg = targa('k-targa', X + L / 2, yp, L, hp, rc.arrivo.posto), w = (L - G) / 2, x = i => X + i * (w + G), y = yp + hp + (basso ? 26 : 36);
      const st = misura(d.chiusuraTitolo, L, basso ? 84 : 98, 60, 'm', 2), sx = misura(d.chiusuraTesto, L, 50, TESTO, 'i', 2), hT = st.n * st.pt * 1.06, hX = sx.n * sx.pt * 1.3, pt = corpo(A.candidati, w, basso ? 48 : 56), ht = alto(A.candidati, w, pt), h = Math.min(basso ? 330 : 440, Y1 - y - 44 - hT - 18 - hX - 34 - 112), yT = y + h + 44, yX = yT + hT + 18, yb = yX + hX + 34, chiaro = scuro || PA.tit === AVORIO, t = r2(C0 + 0.95);
      const html = tg.html + A.candidati.map((v, i) => tessera('k-d' + i, x(i), y, w, h, v, pt, ht)).join('') + timbro('k-timbro', x(j), y + Math.min(h * 0.42, h - ht - 80), w, rc.arrivo.esito, OK) +
        `<div class="ra ra-m ra-b k-t" style="left:${X}px;top:${r2(yT)}px;width:${L}px;font-size:${st.pt}px;color:${PA.tit};opacity:0;">${esc(d.chiusuraTitolo)}</div><div class="ra ra-i ra-b k-x" style="left:${X}px;top:${r2(yX)}px;width:${L}px;font-size:${sx.pt}px;color:${PA.testo};opacity:0;">${unito(d.chiusuraTesto)}</div>` +
        `<div class="ra ra-m ra-f k-p" style="left:${X}px;top:${r2(yb)}px;height:112px;padding:0 54px;border-radius:56px;white-space:nowrap;background:${chiaro ? ORO : NOTTE};color:${chiaro ? NOTTE : AVORIO};font-size:50px;opacity:0;">${esc(invito)}</div>`;
      const anima = () => { ft('.k-targa', { y: -120, opacity: 0 }, { y: 0, opacity: 1, duration: 0.36, ease: 'back.out(1.4)' }, C0 + 0.06); [0, 1].forEach(i => ft('.k-d' + i, { y: 200, opacity: 0, rotation: i ? 4 : -4 }, { y: 0, opacity: 1, rotation: 0, duration: 0.42, ease: 'power3.out' }, C0 + 0.12 + i * 0.07));
        cade(to, ft, '.k-timbro', t); to('.k-d' + j, { scaleY: 0.96, duration: 0.05 }, t); to('.k-d' + j, { scaleY: 1, duration: 0.25, ease: 'back.out(3)' }, t + 0.05); evento(t, 'conferma');
        ft('.k-t', { opacity: 0, y: 80 }, { opacity: 1, y: 0, duration: 0.4, ease: 'power3.out' }, t + 0.25); ft('.k-x', { opacity: 0, y: 40 }, { opacity: 1, y: 0, duration: 0.38, ease: 'power3.out' }, t + 0.45); ft('.k-p', { opacity: 0, scale: 0.8 }, { opacity: 1, scale: 1, duration: 0.38, ease: 'back.out(1.8)' }, t + 0.75);
        ft('.k-w', { scale: 1 }, { scale: 1.02, transformOrigin: '50% 42%', duration: r2(FINE - t - 0.3), ease: 'none' }, t + 0.3); };
      return { html, anima, fermo: null, yFine: yb + 112 }; }
  };
};
