/**
 * Storia a racconto (prova del 2026-12-26, solo con gli id collaudo-): una sola scena e una sola idea presa dal reel, 10 secondi, senza stacchi.
 * L oggetto e fermo al simbolo, la cosa che manca si spunta, la parete si apre e l oggetto passa. Si capisce senza audio: il titolo c e dal
 * primo fotogramma. Testi e segni fra 250 e 1580 px e fra 72 e 1008 px: sopra e sotto Instagram e Facebook mettono il nome e la risposta.
 * racconto.storia: { titolo, serve: [cosa, prima, dopo], fine, invito }; oggetto e blocco sono quelli del reel.
 */
'use strict';
const DUR = 10;
module.exports = ({ esc, misura, simbolo }) => function storia(d, o) {
  const { W, H, T } = o, rc = d.racconto, s = rc.storia, b = rc.oggetto, el = [], tl = [], X = 72, L = W - 144, r2 = x => Math.round(x * 100) / 100;
  const NOTTE = '#0F172A', NOTTE2 = '#1B2944', ORO = '#C9A962', AVORIO = '#F6EEDD', SCURO = '#8A6A1F', KO = '#C8432F', OK = '#2F8A50', INK = '#13203A';
  const ft = (q, da, al, t) => tl.push(`tl.fromTo('${q}', ${JSON.stringify(da)}, ${JSON.stringify(al)}, ${r2(t)});`), to = (q, al, t) => tl.push(`tl.to('${q}', ${JSON.stringify(al)}, ${r2(t)});`);
  const wb = 860, hb = 350, xb = (W - wb) / 2, yb = 262, rig = hb - 108, cad = 84, KW = 210, KY = r2(yb + hb + cad + KW * 0.83), YP = r2(KY + KW * 0.375), scende = 190;
  const v = misura(b.valore, wb - 100, 158, 80, 'm', 1).pt, foro = (lato, px) => `radial-gradient(circle 28px at ${px} ${rig}px,#0000 98%,#000) ${lato}/51% 100% no-repeat`;
  const stato = (x, c, k) => `<div class="ra ra-m ${k}" style="left:50px;top:${rig + 26}px;font-size:${misura(x, wb - 100, 56, 40, 'm', 1).pt}px;white-space:nowrap;color:${c};${k === 'st-b0' ? '' : 'opacity:0;'}">${esc(x)}</div>`;
  const carta = `<div class="ra st-carta" style="left:${xb}px;top:${yb}px;width:${wb}px;height:${hb}px;filter:drop-shadow(0 30px 34px rgba(40,26,0,0.35));"><div class="ra" style="left:0;top:0;width:${wb}px;height:${hb}px;border-radius:30px;background:#FFFCF5;box-shadow:inset 0 0 0 3px rgba(138,106,31,0.4);-webkit-mask:${foro('left', '0')},${foro('right', '100%')};"></div>` +
    `<div class="ra" style="left:46px;top:${rig - 2}px;width:${wb - 92}px;border-top:4px dashed rgba(15,23,42,0.28);"></div><div class="ra ra-m" style="left:52px;top:28px;font-size:50px;color:${SCURO};">${esc(b.nome)}</div>` + (b.esempio ? `<div class="ra ra-i" style="right:50px;top:30px;font-size:42px;line-height:1;color:#4A5966;">esempio</div>` : '') +
    `<div class="ra ra-m" style="left:46px;top:${r2(78 + (rig - 78 - v) / 2)}px;font-size:${v}px;line-height:1;white-space:nowrap;color:${NOTTE};">${esc(b.valore)}</div>${stato(b.stato, '#4A5966', 'st-b0')}${stato(rc.blocco.esito, KO, 'st-b1')}${stato(rc.arrivo.esito, OK, 'st-b2')}</div>`;
  const t1 = misura(s.titolo, L, 108, 64, 'm', 3), y1 = YP + 132, yr = r2(y1 + t1.n * t1.pt * 1.06 + 40), hr = 150, q = 96;
  const riga = `<div class="ra st-riga" style="left:${X}px;top:${yr}px;width:${L}px;height:${hr}px;border-radius:30px;background:#24365C;box-shadow:inset 0 0 0 3px rgba(201,169,98,0.5);"><svg class="ra" style="left:32px;top:${(hr - q) / 2}px;overflow:visible;" width="${q}" height="${q}" viewBox="0 0 160 160"><rect x="7" y="7" width="146" height="146" rx="32" fill="${NOTTE}" stroke="${ORO}" stroke-width="11"/><rect class="st-q" x="7" y="7" width="146" height="146" rx="32" fill="${OK}" opacity="0"/>` +
    `<path class="st-s" d="M42 84l28 28 50-62" fill="none" stroke="#fff" stroke-width="20" stroke-linecap="round" stroke-linejoin="round" stroke-dasharray="130" stroke-dashoffset="130" opacity="0"/></svg>` +
    `<div class="ra ra-m ra-f" style="left:160px;top:0;height:100%;font-size:62px;color:${AVORIO};white-space:nowrap;">${esc(s.serve[0])}</div>` + [[1, '#E3C987', 'st-p'], [2, '#7FD19B', 'st-d']].map(([i, c, k]) => `<div class="ra ra-m ra-f ${k}" style="right:36px;top:0;height:100%;font-size:52px;color:${c};white-space:nowrap;${i === 2 ? 'opacity:0;' : ''}">${esc(s.serve[i])}</div>`).join('') + '</div>';
  const parete = `<div class="ra" style="left:0;top:${YP}px;width:${W}px;height:${H - YP}px;background:linear-gradient(180deg,${NOTTE2} 0%,${NOTTE} 70%);border-top:12px solid ${ORO};box-sizing:border-box;"></div><div class="ra ra-m ra-b" style="left:${X}px;top:${y1}px;width:${L}px;font-size:${t1.pt}px;color:${AVORIO};">${esc(s.titolo)}</div>${riga}${simbolo(rc.blocco.simbolo, W / 2, KY, KW, INK, '#3B4E73', ORO, 'st-sim')}`;
  // la parete si apre in due meta: ognuna e la stessa scena tagliata
  const meta = (k, sx, dx) => `<div class="ra ${k}" style="left:0;top:0;width:${W}px;height:${H}px;clip-path:inset(0 ${dx}px 0 ${sx}px);">${parete}</div>`;
  const t2 = misura(s.fine, L, 104, 64, 'm', 3), y2 = yb + scende + hb + 84, hl = 96, yp = r2(y2 + t2.n * t2.pt * 1.06 + 56);
  el.push(`<div class="ra" style="left:0;top:0;width:${W}px;height:${H}px;background:linear-gradient(180deg,#FFF9EA 0%,#F6EEDD 34%,#E6D9BB 100%);"></div>`);
  el.push(`<div id="s-st" class="clip" data-start="0" data-duration="${DUR}" data-track-index="2" style="position:absolute;left:0;top:0;width:${W}px;height:${H}px;overflow:hidden;z-index:2;"><div class="ra st-mondo" style="left:0;top:0;width:${W}px;height:${H}px;">` +
    `<div class="ra st-luce" style="left:${W / 2 - 330}px;top:-100px;width:660px;height:${H + 200}px;opacity:0;background:linear-gradient(90deg,rgba(201,169,98,0),rgba(201,169,98,0.42),rgba(201,169,98,0));"></div>` +
    `<img class="ra st-logo ra-logo" src="assets/logo.png" alt="" style="left:${X}px;top:${yb - 6}px;width:380px;opacity:0;"><div class="ra ra-m ra-b st-fine" style="left:${X}px;top:${y2}px;width:${L}px;font-size:${t2.pt}px;color:${NOTTE};opacity:0;">${esc(s.fine)}</div>` +
    `<div class="ra ra-m st-inv" style="left:${X}px;top:${yp}px;color:${SCURO};font-size:54px;white-space:nowrap;opacity:0;">${esc(s.invito)}</div>` +
    `${meta('st-ma', 0, W / 2)}${meta('st-mb', W / 2, 0)}${carta}</div></div>`);
  const colpi = [0.36, 1.5, 2.55], APRE = 4.95;
  colpi.forEach((t, j) => { if (j) to('.st-carta', { y: cad * [0, 0.35, 0.6][j], rotation: j % 2 ? -3 : 2.4, duration: 0.42, ease: 'power2.out' }, t - 0.86);
    to('.st-carta', { y: cad, rotation: 0, duration: 0.36, ease: j ? 'power2.in' : 'none' }, t - 0.36); to('.st-carta', { scaleY: 0.93, duration: 0.05, transformOrigin: '50% 100%' }, t); to('.st-carta', { scaleY: 1, duration: 0.18, ease: 'back.out(3)' }, t + 0.05);
    [-7, 6, -3, 0].forEach((g, i) => to('.st-sim', { rotation: g, transformOrigin: '50% 40%', duration: 0.07 }, t + i * 0.07)); });
  to('.st-b0', { opacity: 0, duration: 0.1 }, colpi[0]); to('.st-b1', { opacity: 1, duration: 0.15 }, colpi[0] + 0.05);
  ft('.st-riga', { opacity: 0, y: 60 }, { opacity: 1, y: 0, duration: 0.42, ease: 'power3.out' }, 2.75);
  const t = 4.25; to('.st-q', { opacity: 1, duration: 0.15 }, t); to('.st-s', { opacity: 1, duration: 0.02 }, t + 0.06); to('.st-s', { strokeDashoffset: 0, duration: 0.24, ease: 'power2.out' }, t + 0.07);
  to('.st-p', { opacity: 0, y: -26, duration: 0.12 }, t); ft('.st-d', { opacity: 0, y: 30 }, { opacity: 1, y: 0, duration: 0.24, ease: 'back.out(1.6)' }, t + 0.12);
  if (rc.blocco.simbolo === 'lucchetto') to('.st-sim-arco', { y: -34, duration: 0.22, ease: 'back.out(2.5)' }, t + 0.35); else { to('.st-sim-ch', { opacity: 0, duration: 0.12 }, t + 0.35); to('.st-sim-ap', { opacity: 1, duration: 0.12 }, t + 0.45); }
  to('.st-carta', { y: 30, duration: 0.26, ease: 'back.out(1.6)' }, t + 0.3);   // si alza e lascia vedere l arco che si apre
  to('.st-ma', { x: -W * 0.62, duration: 0.7, ease: 'power3.inOut' }, APRE); to('.st-mb', { x: W * 0.62, duration: 0.7, ease: 'power3.inOut' }, APRE); to('.st-luce', { opacity: 1, duration: 0.3 }, APRE + 0.1); to('.st-luce', { opacity: 0, duration: 0.8 }, APRE + 1.1);
  to('.st-carta', { y: scende, duration: 0.6, ease: 'back.out(1.3)' }, APRE + 0.35); to('.st-b1', { opacity: 0, duration: 0.1 }, APRE + 0.75); ft('.st-b2', { opacity: 0, scale: 1.5, transformOrigin: '0% 50%' }, { opacity: 1, scale: 1, duration: 0.28, ease: 'back.out(2)' }, APRE + 0.8);
  ft('.st-fine', { opacity: 0, y: 70 }, { opacity: 1, y: 0, duration: 0.42, ease: 'power3.out' }, APRE + 0.85); ft('.st-logo', { opacity: 0 }, { opacity: 1, duration: 0.35 }, APRE + 1.2); ft('.st-inv', { opacity: 0, scale: 0.8 }, { opacity: 1, scale: 1, duration: 0.4, ease: 'back.out(1.8)' }, APRE + 1.6);
  ft('.st-mondo', { scale: 1 }, { scale: 1.02, transformOrigin: '50% 45%', duration: r2(DUR - APRE - 1.4), ease: 'none' }, APRE + 1.3);
  return { el, tl, dur: DUR, T, tempi: { dur: DUR, tagli: [APRE], cuore: [], titolo: 0.2 } };
};
