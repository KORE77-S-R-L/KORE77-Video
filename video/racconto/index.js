/**
 * Reel a racconto (2026-12-25): un solo oggetto attraversa il video, a tutto schermo e con la camera che si muove. Tutto a pezzi: chi scrive il
 * reel sceglie i pezzi e li riempie con testi corti, senza disegni fatti apposta.
 *   racconto = { oggetto, blocco, punti: [3 pezzi], arrivo }
 *   oggetto: il biglietto che viaggia { nome, valore, stato, esempio }
 *   blocco: apertura, l oggetto sbatte su una parete chiusa e la camera entra nel simbolo { simbolo, esito }
 *   punti, in qualsiasi ordine e mai due uguali: richieste (arrivano verso chi guarda), conto (chi puo farlo, con il numero grande), lista (si spunta e apre il simbolo)
 *   arrivo: l oggetto arriva { esito }
 *   stile: come si presenta { apertura, fondi, posizioni, uscite, camera, arrivo }; senza, quello di STILE0. Lo sceglie scegliStile() guardando gli ultimi reel:
 *   la varieta riguarda tutto il reel (Orchestratore, 2026-12-25), non solo l apertura.
 * Titolo, occhiello, titoli e testi dei punti e chiusura sono quelli di sempre (d.titolo, d.punti...), con limiti piu stretti.
 * Passaggi: decide chi esce, cosi ogni ordine regge. Ogni elemento si anima per classe: un pezzo puo stare in pagina due volte (parete che si apre).
 * Limiti e uso: catalogo.json; prova: video/prova-racconto.js. Niente Math.random ne Date. Numeri e nomi inventati sempre con "esempio".
 */
'use strict';
const path = require('path'), { larghezza } = require('../../lungo/larghezza.js');
const r2 = x => Math.round(x * 100) / 100;
const esc = s => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const NOTTE = '#0F172A', NOTTE2 = '#1B2944', ORO = '#C9A962', AVORIO = '#F6EEDD', SCURO = '#8A6A1F', KO = '#C8432F', OK = '#2F8A50', INK = '#13203A', GRIGIO = '#4A5966';
const SIMBOLI = ['lucchetto', 'domanda', 'presa'], PEZZI = ['richieste', 'conto', 'lista'];
const SCELTE = { apertura: ['parete', 'coda', 'strappo'], fondi: ['notte', 'avorio', 'oro'], posizioni: ['alto', 'basso'], uscite: ['affonda', 'sale', 'apre', 'lato'], camera: ['avanti', 'indietro', 'lato'], arrivo: ['cade', 'scorre', 'timbro'] };
const STILE0 = { apertura: 'parete', fondi: ['oro', 'notte', 'avorio'], posizioni: ['alto', 'alto', 'alto'], uscite: ['affonda', 'sale', 'apre'], camera: 'avanti', arrivo: 'cade' };
const FONDO_ARRIVO = { cade: 'notte', scorre: 'avorio', timbro: 'oro' };
const PICCOLO = 42, TESTO = 48;   // sul telefono (390 px) 42 px diventano 15

const css = `
  .ra { position: absolute; } .ra-m { font-family: Montserrat, sans-serif; font-weight: 800; letter-spacing: -0.02em; line-height: 1.06; }
  .ra-i { font-family: Inter, sans-serif; font-weight: 400; line-height: 1.3; }
  .ra-3 { transform-style: preserve-3d; } .ra-f { display: flex; align-items: center; } .ra-b { text-wrap: balance; }
`;

const FONT = { m: path.join(__dirname, '..', 'font', 'Montserrat-ExtraBold.otf'), i: path.join(__dirname, '..', 'font', 'Inter-Regular.otf') };
const largo = (s, pt, f) => larghezza(s, pt, FONT[f]) - (f === 'm' ? s.length * pt * 0.02 : 0);   // 0.02: spaziatura stretta di .ra-m

/** Corpo piu grande che sta in "righe" righe su una larghezza, misurato con il font vero, e quante righe usa davvero. */
function misura(s, w, max, min, f, righe) {
  const p = String(s || '').split(/\s+/).filter(Boolean);
  for (let pt = max; ; pt -= 2) {
    let n = 1, cur = ''; p.forEach(x => { const c = cur ? cur + ' ' + x : x; if (cur && largo(c, pt, f) > w - 4) { n++; cur = x; } else cur = c; });
    if (pt <= min || (n <= righe && p.every(x => largo(x, pt, f) <= w - 4))) return { pt, n };
  }
}

/** Simbolo con il foro oro nel punto (cx, cy): da li passa la camera. Classi: k tutto, k-ch chiuso, k-ap aperto. */
function simbolo(tipo, cx, cy, w, c1, c2, foro, k) {
  const tile = `<rect x="12" y="4" width="176" height="248" rx="30" fill="${c1}"/><rect x="12" y="4" width="176" height="20" rx="10" fill="#fff" opacity="0.14"/>`;
  const vero = `<path class="${k}-ap" d="M52 118l34 36 64-84" fill="none" stroke="${foro}" stroke-width="26" stroke-linecap="round" stroke-linejoin="round" opacity="0"/>`;
  const dentro = tipo === 'domanda' ? tile + `<path class="${k}-ch" d="M64 78a37 37 0 1 1 55 32c-13 8-19 14-19 26" fill="none" stroke="${foro}" stroke-width="24" stroke-linecap="round"/>` + vero + `<circle class="${k}-ch" cx="100" cy="177" r="19" fill="${foro}"/>`
    : tipo === 'presa' ? tile + `<g class="${k}-ch"><circle cx="100" cy="80" r="15" fill="${foro}" opacity="0.55"/><circle cx="100" cy="177" r="21" fill="${foro}"/><rect x="52" y="54" width="96" height="172" rx="48" fill="none" stroke="${c2}" stroke-width="9"/><circle cx="100" cy="128" r="15" fill="${foro}" opacity="0.55"/></g>` + vero
    : `<path class="${k}-arco" d="M46 172V80a54 54 0 0 1 108 0v38" fill="none" stroke="${c2}" stroke-width="26" stroke-linecap="round"/><rect x="12" y="108" width="176" height="144" rx="26" fill="${c1}"/><rect x="12" y="108" width="176" height="20" rx="10" fill="#fff" opacity="0.16"/><circle cx="100" cy="177" r="19" fill="${foro}"/><path d="M92 185h16l7 40h-30z" fill="${foro}"/>`;
  return `<svg class="ra ${k}" style="left:${r2(cx - w / 2)}px;top:${r2(cy - w * 0.885)}px;overflow:visible;" width="${w}" height="${r2(w * 1.3)}" viewBox="0 0 200 260">${dentro}</svg>`;
}

const ZOOM = 0.62;   // secondi in cui la camera entra nel simbolo
/** Millisecondo della copertina per Instagram: biglietto fermo e scritte complete, appena prima che la camera entri nel simbolo. */
function copertinaMs(R) { return Math.round((R.COP - ZOOM - 0.12) * 1000); }

function reel(d, o) {
  const { R, W, H, finale, T, ANELLO, invito, ev } = o, scuro = !!o.scuro, rc = d.racconto, el = [], tl = [], X = o.X, L = o.L, Y0 = o.Y0, Y1 = o.Y1, basso = H < 1600, p = R.BATTITO || 0.5, C0 = R.C0;
  const ora = i => r2(R.COP + i * R.PUNTO), sim = rc.blocco.simbolo;
  const ft = (s, da, al, t) => tl.push(`tl.fromTo('${s}', ${JSON.stringify(da)}, ${JSON.stringify(al)}, ${r2(t)});`);
  const to = (s, al, t) => tl.push(`tl.to('${s}', ${JSON.stringify(al)}, ${r2(t)});`);
  const clip = (id, a, b, html, z, traccia) => el.push(`<div id="${id}" class="clip" data-start="${r2(a)}" data-duration="${r2(b - a)}" data-track-index="${traccia}" style="position:absolute;left:0;top:0;width:${W}px;height:${H}px;overflow:hidden;z-index:${z};">${html}</div>`);
  const pieno = (st, html, c) => `<div class="ra ${c || ''}" style="left:0;top:0;width:${W}px;height:${H}px;${st || ''}">${html || ''}</div>`;
  const evento = (t, tipo) => { if (ev) ev.push({ t: Math.round(Math.ceil(t * 30 - 1e-6) / 30 * 1000) / 1000, tipo }); };

  // fondi; scuro (TikTok, che scrive la descrizione in bianco sul basso): pareti blu e basso ombreggiato
  const notte = `background:radial-gradient(900px 1100px at 50% 24%, #24365C 0%, ${NOTTE} 70%);`, oro = `background:radial-gradient(1100px 1300px at 50% 30%,#DCBF7C 0%,${ORO} 55%,#A98A45 100%);`;
  const blu = { fondo: 'background:linear-gradient(180deg,#2A3C62 0%,#1D2C4B 45%,#131F38 100%);', tit: AVORIO, testo: '#D5DCE7', acc: ORO, filo: 'rgba(201,169,98,0.4)', s1: AVORIO, s2: '#B9C4D4', casella: NOTTE, buono: '#7FD19B', num: ORO, logo: true, carta: ['linear-gradient(100deg,#FFF9EA,#EFE4CB)', NOTTE, SCURO, 'rgba(0,0,0,0.45)'], fantasma: ['#233355', '#2A3C62', '#17233E'] };
  const PAL = { notte: Object.assign({}, blu, { fondo: notte, fantasma: ['#16223C', '#1C2A48', '#0A1020'] }),
    avorio: scuro ? blu : { fondo: 'background:linear-gradient(180deg,#FFF9EA 0%,#F6EEDD 34%,#E6D9BB 100%);', tit: NOTTE, testo: '#3B4A54', acc: SCURO, filo: 'rgba(138,106,31,0.35)', s1: INK, s2: '#3B4E73', casella: '#FFFCF5', buono: '#23713F', num: SCURO, logo: true, carta: [`linear-gradient(100deg,${NOTTE2},${NOTTE})`, AVORIO, ORO, 'rgba(40,26,0,0.35)'], fantasma: ['#E9DDC2', '#E2D4B4', '#F6EEDD'] },
    // sull oro nessun file ufficiale del logo si legge: li il nome non c e, c e nelle altre scene e nella chiusura
    oro: { fondo: oro, tit: NOTTE, testo: NOTTE, acc: '#4A3608', filo: 'rgba(15,23,42,0.35)', s1: INK, s2: '#2F4166', casella: '#FFFCF5', buono: '#0F4526', num: NOTTE, logo: false, carta: [`linear-gradient(100deg,${NOTTE2},${NOTTE})`, AVORIO, ORO, 'rgba(40,26,0,0.42)'], fantasma: ['#BD9B50', '#B59347', '#CBAC66'] } };
  const ST = Object.assign({}, STILE0, rc.stile || {});
  const colonna = b => `<div class="ra" style="left:${W / 2 - 60}px;top:-200px;width:120px;height:${b + 200}px;background:linear-gradient(90deg,rgba(201,169,98,0) 0%,rgba(201,169,98,0.30) 50%,rgba(201,169,98,0) 100%);"></div><div class="ra" style="left:${W / 2 - 5}px;top:-200px;width:10px;height:${b + 200}px;background:${ORO};"></div>`;
  const esempio = (st, col) => `<div class="ra ra-i" style="font-size:${PICCOLO}px;line-height:1;color:${col};${st}">esempio</div>`;

  // il biglietto: hb altezza, le tacche seguono la riga tratteggiata
  const W0 = Math.min(840, L), H0 = basso ? 290 : 340, wb = W0, hb = H0, xb = X + L / 2 - wb / 2, xs = r2((W - wb) / 2);
  const biglietto = (k, x, y, esito, col, mis) => { const wb = mis && mis.w || W0, hb = mis && mis.h || H0, b = rc.oggetto, rig = hb - 104, v = misura(b.valore, wb - (mis && mis.libero || 100), Math.round((rig - 78) * 1.02), 60, 'm', 1).pt, foro = (lato, px) => `radial-gradient(circle 28px at ${px} ${rig}px,#0000 98%,#000) ${lato}/51% 100% no-repeat`;
    const stato = (s, c, cl) => `<div class="ra ra-m ${cl}" style="left:50px;top:${rig + 26}px;font-size:${misura(s, wb - (mis && mis.libero || 100), 52, 40, 'm', 1).pt}px;white-space:nowrap;color:${c};${cl.endsWith('fine') ? 'opacity:0;' : ''}">${esc(s)}</div>`;
    return `<div class="ra ${k}" style="left:${x}px;top:${y}px;width:${wb}px;height:${hb}px;${mis && mis.parte ? '' : 'filter:drop-shadow(0 34px 40px rgba(0,0,0,0.45));'}"><div class="ra" style="left:0;top:0;width:${wb}px;height:${hb}px;border-radius:30px;background:${AVORIO};box-shadow:inset 0 0 0 3px rgba(138,106,31,0.28);-webkit-mask:${foro('left', '0')},${foro('right', '100%')};"></div>` +
      `<div class="ra" style="left:46px;top:${rig - 2}px;width:${wb - 92}px;border-top:4px dashed rgba(15,23,42,0.28);"></div>` + (mis && mis.parte === 'b2' ? '' : `<div class="ra ra-m" style="left:52px;top:30px;font-size:44px;white-space:nowrap;color:${SCURO};">${esc(b.nome)}</div>` + (b.esempio ? esempio('right:52px;top:34px;', GRIGIO) : '') +
      `<div class="ra ra-m" style="left:46px;top:${r2(78 + (rig - 78 - v) / 2)}px;font-size:${v}px;line-height:1;white-space:nowrap;color:${NOTTE};">${esc(b.valore)}</div>`) + (mis && mis.parte === 'b1' ? '' : stato(b.stato, GRIGIO, k + '-via') + stato(esito, col, k + '-fine')) + '</div>'; };

  // ombra sul basso delle scene chiare, solo scuro: la descrizione di TikTok e bianca
  const ombra = scuro ? `<div class="ra" style="left:0;top:${Y1}px;width:${W}px;height:${H - Y1}px;background:linear-gradient(180deg,rgba(8,13,26,0) 0%,rgba(8,13,26,0.72) 45%);"></div>` : '';

  // 1) blocco: l oggetto prova tre volte e non passa, poi la camera entra nel simbolo. Il CSS e gia il primo fotogramma: serve uguale per l anello.
  // Tre aperture diverse per composizione, colore di partenza e movimento; tutto fra 240 e 1680 px, dove taglia la griglia di Instagram
  const KX = W / 2, orlo = basso ? Y1 : scuro ? Y1 : 1660, colpi = [0.95, 0.95 + 4 * p, 0.95 + 7 * p].filter(t => t < R.COP - 0.75);
  const titolo = (yo, limite, P) => { const yt = yo + PICCOLO + 20; let c, mt = basso ? 90 : 98; do { c = misura(d.titolo, L, mt, 50, 'm', 4); mt = c.pt - 2; } while (mt >= 50 && yt + c.n * c.pt * 1.06 > limite);
    return `<div class="ra ra-m" style="left:${X}px;top:${yo}px;font-size:${PICCOLO}px;white-space:nowrap;color:${P.acc};">${esc(d.occhiello || '')}</div><div class="ra ra-m ra-b" style="left:${X}px;top:${yt}px;width:${L}px;font-size:${c.pt}px;color:${P.tit};">${esc(d.titolo)}</div>`; };
  const trema = t => [-7, 6, -3, 0].forEach((r, i) => to('.u-sim', { rotation: r, transformOrigin: '50% 40%', duration: 0.07 }, t + i * 0.07));
  const APRE = {
    // il biglietto cade su una parete: sopra notte, sotto la parete con titolo e simbolo
    parete: () => { const P = PAL.avorio, yb = basso ? 50 : Y0 + 12, YP = basso ? 500 : scuro ? 905 : 840, KY = basso ? 1210 : scuro ? 1530 : 1570, KW = basso ? 226 : scuro ? 270 : 250, cad = YP - hb - yb;
      return { KY, fondo: PAL.notte.fondo, html: k => `${colonna(YP)}${biglietto(k + '-b', xs, yb, rc.blocco.esito, KO)}<div class="ra ${k}-par" style="left:-60px;top:${YP}px;width:${W + 120}px;height:${H - YP + 80}px;${P.fondo}"><div class="ra" style="left:0;top:0;width:100%;height:16px;background:${ORO};"></div></div>` + titolo(YP + (basso ? 40 : 58), KY - KW * 0.885 - 16, P) + simbolo(sim, KX, KY, KW, P.s1, P.s2, ORO, k + '-sim'),
        anima: () => colpi.forEach((t, j) => { const risale = [0, 0.42, 0.7][j]; if (j) to('.u-b', { y: cad * risale, rotation: j % 2 ? -3 : 2.4, duration: 0.42, ease: 'power2.out' }, t - 0.86);
          to('.u-b', { y: cad, rotation: 0, duration: 0.36, ease: 'power3.in' }, t - 0.36); to('.u-b', { scaleY: 0.93, duration: 0.05, transformOrigin: '50% 100%' }, t); to('.u-b', { scaleY: 1, duration: 0.18, ease: 'back.out(3)' }, t + 0.05);
          to('.u-par', { y: 12, duration: 0.05 }, t); to('.u-par', { y: 0, duration: 0.3, ease: 'elastic.out(1,0.4)' }, t + 0.05); trema(t); }) }; },
    // titolo in alto, il biglietto spinge dal basso contro il simbolo e dietro si forma la coda
    coda: () => { const P = PAL.avorio, dy = basso ? 26 : 32, yb = basso ? orlo - hb - 3 * dy : Y1 - hb + 22, KW = basso ? 200 : scuro ? 220 : 280, urto = 70, KY = yb - urto - 14 - KW * 0.375;
      return { KY, fondo: P.fondo, html: k => titolo(basso ? Y0 : Y0 + 30, KY - KW * 0.885 - 20, P) + [2, 1, 0].map(j => `<div class="ra ${k}-z${j}" style="left:${xs + 26 * (j + 1)}px;top:${H + 60}px;width:${wb - 52 * (j + 1)}px;height:${hb}px;border-radius:30px;background:${['#EADFC8', '#D9CBAA', '#C6B58D'][j]};box-shadow:0 20px 34px rgba(0,0,0,0.28);"></div>`).join('') + simbolo(sim, KX, KY, KW, P.s1, P.s2, ORO, k + '-sim') + biglietto(k + '-b', xs, yb, rc.blocco.esito, KO),
        anima: () => colpi.forEach((t, j) => { to('.u-b', { y: 26, duration: 0.3, ease: 'power2.out' }, t - 0.5); to('.u-b', { y: -urto, duration: 0.2, ease: 'power3.in' }, t - 0.2); to('.u-b', { scaleY: 0.93, duration: 0.05, transformOrigin: '50% 0%' }, t); to('.u-b', { scaleY: 1, duration: 0.18, ease: 'back.out(3)' }, t + 0.05); to('.u-b', { y: 0, rotation: [1.6, -1.6, 0][j], duration: 0.45, ease: 'power2.out' }, t + 0.1);
          to('.u-z' + j, { y: yb + dy * (j + 1) - H - 60, duration: 0.42, ease: 'back.out(1.2)' }, t + 0.18); evento(t + 0.4, 'messaggio'); trema(t); }) }; },
    // un biglietto grande si strappa lungo la riga tratteggiata e in mezzo compare il simbolo
    strappo: () => { const P = PAL.oro, w = basso || scuro ? L : 936, h = basso ? 330 : 430, rig = h - 104, KW = basso ? 128 : 190, su = basso ? 110 : 150, giu = r2(KW * 1.26 + 48 - su), y0 = (basso ? Y0 : Y0 + 12) + su, x = scuro ? X : r2((W - w) / 2), KY = y0 - su + rig + 24 + KW * 0.885, m = { w, h };   // ogni meta ha solo le sue scritte
      // bordo a denti uguale per le due meta; quella sotto sale di 2 px sotto l altra, cosi da intero non si vede la giuntura. L ombra sta fuori dal taglio e segue lo strappo
      const denti = su => { const q = []; for (let i = 0; i * 26 <= W + 26; i++) q.push(`${i * 26}px ${y0 + rig + (i % 2 ? 9 : -9) - su}px`); return q; };
      const pezzo = (k, c) => `<div class="ra ${k}-${c}" style="left:0;top:0;width:${W}px;height:${H}px;filter:drop-shadow(0 30px 18px rgba(40,26,0,0.38));transform-origin:${c === 'b1' ? '30%' : '70%'} ${y0 + rig}px;"><div class="ra" style="left:0;top:0;width:${W}px;height:${H}px;clip-path:polygon(${c === 'b1' ? `${W + 26}px 0px,0px 0px,` + denti(0).join(',') : `${W + 26}px ${H}px,0px ${H}px,` + denti(2).join(',')});">${biglietto(k + '-b', x, y0, rc.blocco.esito, KO, Object.assign({ parte: c }, m))}</div></div>`;
      return { KY, fondo: P.fondo, html: k => simbolo(sim, KX, KY, KW, P.s1, P.s2, ORO, k + '-sim').replace('style="', 'style="opacity:0;') + pezzo(k, 'b1') + pezzo(k, 'b2') + titolo(y0 + h + giu + (basso ? 40 : 60), orlo, P),
        anima: () => { const [a, b, c] = colpi; [[a, 0]].concat(c ? [[c, 1]] : []).forEach(([t, j]) => [-9, 8, -5, 0].forEach((q, i) => { to('.u-b1', { x: q, duration: 0.06 }, t + i * 0.06); to('.u-b2', { x: -q, duration: 0.06 }, t + i * 0.06); }));
          const t = b || a + 0.6; to('.u-b1', { y: -24, rotation: -1.6, duration: 0.3, ease: 'power2.out' }, t - 0.5); to('.u-b2', { y: 14, rotation: 1.2, duration: 0.3, ease: 'power2.out' }, t - 0.5);
          to('.u-b1', { y: -su, rotation: -2.2, duration: 0.3, ease: 'back.out(1.4)' }, t); to('.u-b2', { y: giu, rotation: 1.8, duration: 0.3, ease: 'back.out(1.4)' }, t); ft('.u-sim', { opacity: 0, scale: 0.4, transformOrigin: '50% 60%' }, { opacity: 1, scale: 1, duration: 0.32, ease: 'back.out(2)' }, t + 0.08); if (c) trema(c);
          to('.u-b1', { rotation: 0, duration: 0.3 }, R.COP - ZOOM - 0.5); to('.u-b2', { rotation: 0, duration: 0.3 }, R.COP - ZOOM - 0.5); } }; }
  }[ST.apertura]();
  const KY = APRE.KY, zoom = ZOOM;
  const copertina = k => pieno(APRE.fondo) + `<div class="ra ${k}-mondo" style="left:0;top:0;width:${W}px;height:${H}px;transform-origin:${KX}px ${r2(KY)}px;">${APRE.html(k)}</div>` + (ST.apertura === 'strappo' ? ombra : '');
  clip('s-ra0', 0, R.COP, copertina('u'), 10, 1); APRE.anima(); colpi.forEach((t, j) => evento(t, j ? 'battuta' : 'errore'));
  to('.u-b-via', { opacity: 0, duration: 0.1 }, colpi[0]); to('.u-b-fine', { opacity: 1, duration: 0.15 }, colpi[0] + 0.05);
  to('.u-mondo', { scale: 1.035, duration: r2(R.COP - zoom - 0.1), ease: 'none' }, 0.05); to('.u-mondo', { scale: 62, y: r2(H / 2 - KY), duration: zoom, ease: 'power3.in' }, R.COP - zoom); evento(R.COP - zoom + 0.2, 'spostamento');

  // parti comuni dei punti: logo cosi com e sul fondo (blu e avorio), titolo e testo in alto o in basso; torna la zona libera per il contenuto [a, b]
  const logo = (k, P) => P.logo ? `<img class="ra ${k}-logo ra-logo" src="assets/logo.png" alt="" style="left:${X}px;top:${Y0 + 2}px;width:236px;">` : '';
  const zona = (i, k, P, s, sotto) => { const pos = ST.posizioni[i], q = d.punti[i], t = misura(q.titolo, L, 104, 64, 'm', 2), x = misura(q.testo, L, 50, TESTO, 'i', 2), ht = t.n * t.pt * 1.06, hx = x.n * x.pt * 1.3, YT = Y0 + (P.logo ? 96 : s.esempio ? 66 : 14), giu = pos === 'basso';
    const yt = giu ? Y1 - ht - 14 - hx : YT, yx = giu || !sotto ? yt + ht + 14 : Y1 - hx;
    return { giu, a: giu ? YT : r2(sotto ? yt + ht + 20 : yx + hx + 26), b: giu ? r2(yt - 40) : sotto ? r2(yx - 24) : Y1, yx,
      html: logo(k, P) + (s.esempio ? esempio(`right:${W - X - L}px;top:${Y0 + 17}px;`, P.testo).replace('ra ra-i', 'ra ra-i ' + k + '-es') : '') + `<div class="ra ra-m ra-b ${k}-t" style="left:${X}px;top:${r2(yt)}px;width:${L}px;font-size:${t.pt}px;color:${P.tit};">${esc(q.titolo)}</div>`,
      testo: y => `<div class="ra ra-i ra-b ${k}-x" style="left:${X}px;top:${r2(y)}px;width:${L}px;font-size:${x.pt}px;color:${P.testo};">${esc(q.testo)}</div>` }; };
  const entraTesta = (k, t) => { ft(`.${k}-t`, { opacity: 0, y: 60 }, { opacity: 1, y: 0, duration: 0.36, ease: 'power3.out' }, t); ft(`.${k}-x`, { opacity: 0, y: 30 }, { opacity: 1, y: 0, duration: 0.36, ease: 'power3.out' }, t + 0.15); ft(`.${k}-es`, { opacity: 0 }, { opacity: 1, duration: 0.3 }, t + 0.2); };
  // gruppo di righe tra y e fine: altezza uguale per tutte, mai oltre max
  const griglia = (n, y, fine, gap, max, centro) => { const h = Math.min(max, Math.floor((fine - y - gap * (n - 1)) / n)); const y1 = centro ? y + (fine - y - n * h - (n - 1) * gap) / 2 : y; return { h, y: j => r2(y1 + j * (h + gap)), fine: y1 + n * h + (n - 1) * gap }; };

  const DIS = {
    // le richieste arrivano da sotto, verso chi guarda, e si posano una sull altra
    richieste: (s, i, k, P) => { const n = s.voci.length, te = zona(i, k, P, s), g = griglia(n, te.a, te.b, 22, 330, te.giu), num = Math.min(170, g.h - 40), sf = te.giu ? 56 : 0, lw = L - sf, [cf, ct, cn, co] = P.carta, giro = [-9, 8, -6, 7], posa = [-1.2, 0.9, -0.7, 1.1], a = ora(i), passo = p * 1.5;
      const corpo = Math.min(...s.voci.map(v => misura(v, lw - 236, 86, 46, 'm', 2).pt));
      return { fondo: P.fondo, html: `<div class="ra ra-m ra-sfondo ${k}-n" style="right:-70px;top:${H - (basso ? 800 : 1020)}px;font-size:${basso ? 1000 : 1250}px;line-height:0.8;color:${P.fantasma[0]};">${n}</div>` + te.html + te.testo(te.yx) + s.voci.map((v, j) => `<div class="ra ${k}-c${j}" style="left:${X + (j % 2 ? sf : 0)}px;top:${g.y(j)}px;width:${lw}px;height:${g.h}px;border-radius:30px;background:${cf};box-shadow:0 26px 50px ${co};"><div class="ra ra-m ra-f" style="left:40px;top:0;height:100%;font-size:${num}px;color:${cn};">${j + 1}</div>` +
        `<div class="ra ra-m ra-f" style="left:180px;top:0;width:${lw - 220}px;height:100%;font-size:${corpo}px;line-height:1.12;color:${ct};"><span class="ra-b">${esc(v)}</span></div></div>`).join(''),
        anima: t0 => { entraTesta(k, t0); ft(`.${k}-n`, { y: 160, z: -260 }, { y: -40, z: -260, duration: R.PUNTO + 0.3, ease: 'none' }, a - 0.1);
          for (let j = 0; j < n; j++) { const t = a + 0.05 + j * passo; ft(`.${k}-c${j}`, { z: 760, y: 1000, rotation: giro[j], rotationX: 34 }, { z: 0, y: 0, rotation: posa[j], rotationX: 0, duration: 0.5, ease: 'power3.out' }, t); evento(t + 0.12, 'messaggio');
            for (let q = 0; q < j; q++) to(`.${k}-c${q}`, { z: -30, duration: 0.07, yoyo: true, repeat: 1 }, t + 0.3); } } }; },
    // ogni riga dice chi puo farla; in alto il conto di quelle nostre
    conto: (s, i, k, P) => { const n = s.voci.length, te = zona(i, k, P, s, true), si = v => s.vuoto ? v[1] !== s.vuoto : v[1] === s.nostro, mie = s.voci.filter(si).length, hn = basso ? 210 : 230, fz = hn + 10, g = griglia(n, te.a + hn + 14, te.b, 14, 210), a = ora(i), we = Math.round(L * 0.45);
      const f1 = Math.min(...s.voci.map(v => misura(v[0], L - we - 60, 62, 40, 'm', 1).pt)), f2 = Math.min(...s.voci.map(v => misura(v[1], we - 110, 56, 40, 'm', 1).pt)), y3 = te.giu ? te.yx : g.fine + 22;
      const ic = m => m ? '<svg width="50" height="50" viewBox="0 0 52 52" fill="none" stroke="#fff" stroke-width="9" stroke-linecap="round" stroke-linejoin="round"><path d="M8 28l13 13 24-30"/></svg>' : '<svg width="42" height="42" viewBox="0 0 42 42" fill="none" stroke="#fff" stroke-width="9" stroke-linecap="round"><path d="M8 8l26 26M34 8L8 34"/></svg>';
      return { fondo: P.fondo, html: `<div class="ra ${k}-g" style="left:0;top:0;width:${W}px;height:${H}px;opacity:0.6;">${simbolo(sim, te.giu ? 330 : 760, H - 300, 900, ...P.fantasma, k + '-gs')}</div>` + te.html +
        `<div class="ra ra-m ra-f ${k}-n" style="left:${X - 6}px;top:${te.a}px;height:${hn}px;font-size:${fz}px;line-height:0.9;color:${P.num};white-space:nowrap;align-items:baseline;"><span style="position:relative;display:inline-block;width:0.66em;"><i class="${k}-n0" style="position:relative;display:inline-block;font-style:normal;">0</i><i class="${k}-n1" style="position:absolute;left:0;top:0;font-style:normal;opacity:0;">${mie}</i></span><span class="${k}-su" style="display:inline-block;margin-left:24px;font-size:${Math.round(fz * 0.56)}px;color:${P.tit};">su ${n}</span></div>` +
        s.voci.map((v, j) => { const mio = si(v); return `<div class="ra ${k}-c${j}" style="left:${X}px;top:${g.y(j)}px;width:${L}px;height:${g.h}px;border-radius:26px;background:${NOTTE2};box-shadow:inset 0 0 0 3px rgba(201,169,98,0.4),0 20px 40px rgba(0,0,0,0.4);"><div class="ra ra-m ra-f" style="left:36px;top:0;height:100%;font-size:${f1}px;color:${AVORIO};white-space:nowrap;">${esc(v[0])}</div>` +
          `<div class="ra ra-m ra-f ${k}-e${j}" style="right:0;top:0;width:${we}px;height:${g.h}px;border-radius:26px;background:${mio ? OK : KO};color:#fff;font-size:${f2}px;justify-content:center;gap:18px;white-space:nowrap;opacity:0;">${ic(mio)}${esc(v[1])}</div></div>`; }).join('') +
        te.testo(y3),
        anima: t0 => { const pp = Math.min(p, (R.PUNTO - 2.3) / n); ft(`.${k}-t`, { opacity: 0, y: 60 }, { opacity: 1, y: 0, duration: 0.36, ease: 'power3.out' }, t0); ft(`.${k}-n`, { opacity: 0, y: 70 }, { opacity: 1, y: 0, duration: 0.36, ease: 'power3.out' }, t0 + 0.08);
          ft(`.${k}-es`, { opacity: 0 }, { opacity: 1, duration: 0.3 }, t0 + 0.3); ft(`.${k}-g`, { x: 160, y: 90 }, { x: -40, y: -30, duration: R.PUNTO + 0.5, ease: 'none' }, a - 0.3); let primo = false;
          for (let j = 0; j < n; j++) { ft(`.${k}-c${j}`, { opacity: 0, y: 140 }, { opacity: 1, y: 0, duration: 0.36, ease: 'power3.out' }, t0 + 0.14 + j * 0.07); const t = a + 0.85 + j * pp, mio = si(s.voci[j]); ft(`.${k}-e${j}`, { opacity: 0, x: 90 }, { opacity: 1, x: 0, duration: 0.26, ease: 'back.out(1.6)' }, t); evento(t + 0.03, mio ? 'conferma' : 'errore');
            if (mio && !primo) { primo = true; to(`.${k}-n0`, { opacity: 0, y: -90, duration: 0.16, ease: 'power2.in' }, t); ft(`.${k}-n1`, { opacity: 0, y: 110 }, { opacity: 1, y: 0, duration: 0.32, ease: 'back.out(1.8)' }, t + 0.1); if (mie === 1) to(`.${k}-su`, { x: -Math.round(fz * 0.2), duration: 0.3, ease: 'power2.out' }, t + 0.05); } }
          ft(`.${k}-x`, { opacity: 0, y: 26 }, { opacity: 1, y: 0, duration: 0.36, ease: 'power2.out' }, te.giu ? t0 + 0.15 : a + 0.85 + n * pp); } }; },
    // la lista si spunta, lo stato cambia da prima a dopo e alla fine il simbolo si apre
    lista: (s, i, k, P) => { const n = s.righe.length, te = zona(i, k, P, s), alza = sim === 'lucchetto' ? 0.17 : 0, kw = te.giu ? 170 : scuro ? 230 : 330, ky = basso ? 0 : te.giu ? te.a + kw * (0.885 + alza) + 24 : scuro ? 1585 : 1690, g = griglia(n, (te.giu && !basso ? ky + kw * 0.375 + 40 : te.a + 4), basso ? te.b - 10 : te.giu ? te.b : Math.min(Y1, ky - kw * (0.885 + alza) - (alza ? 56 : 48)), 0, 270), a = ora(i), q = Math.min(150, g.h - 70);
      const f1 = Math.min(Math.floor((g.h - 34) / 1.72), ...s.righe.map(r => misura(r[0], L - q - 60, 104, 56, 'm', 1).pt)), f2 = Math.max(40, Math.min(Math.round(f1 * 0.62), ...s.righe.map(r => Math.min(misura(r[1], L - q - 60, 58, 40, 'm', 1).pt, misura(r[2], L - q - 60, 58, 40, 'm', 1).pt)))), yy = (g.h - f1 * 1.06 - 6 - f2 * 1.06) / 2 + 2, ks = k + '-sim';
      return { fondo: P.fondo, html: te.html + te.testo(te.yx) + s.righe.map((r, j) => `<div class="ra ${k}-r${j}" style="left:${X}px;top:${g.y(j)}px;width:${L}px;height:${g.h}px;border-top:4px solid ${P.filo};"><svg class="ra" style="left:0;top:${r2((g.h - q) / 2 - 2)}px;overflow:visible;" width="${q}" height="${q}" viewBox="0 0 160 160"><rect x="7" y="7" width="146" height="146" rx="32" fill="${P.casella}" stroke="${P.acc}" stroke-width="10"/><rect class="${k}-q${j}" x="2" y="2" width="156" height="156" rx="36" fill="${OK}" opacity="0"/><path class="${k}-s${j}" d="M42 84l28 28 50-62" fill="none" stroke="#fff" stroke-width="18" stroke-linecap="round" stroke-linejoin="round" stroke-dasharray="130" stroke-dashoffset="130" opacity="0"/></svg>` +
        `<div class="ra ra-m" style="left:${q + 50}px;top:${r2(yy)}px;font-size:${f1}px;color:${P.tit};white-space:nowrap;">${esc(r[0])}</div><div class="ra ra-m ${k}-d${j}" style="left:${q + 52}px;top:${r2(yy + f1 * 1.06 + 6)}px;font-size:${f2}px;white-space:nowrap;color:${P.acc};">${esc(r[1])}</div><div class="ra ra-m ${k}-f${j}" style="left:${q + 52}px;top:${r2(yy + f1 * 1.06 + 6)}px;font-size:${f2}px;white-space:nowrap;color:${P.buono};opacity:0;">${esc(r[2])}</div></div>`).join('') + (basso ? '' : simbolo(sim, KX, ky, kw, P.s1, P.s2, ORO, ks)),
        anima: t0 => { const pp = Math.min(p * 1.5, (R.PUNTO - 1.9) / n); entraTesta(k, t0 - 0.1);
          for (let j = 0; j < n; j++) { ft(`.${k}-r${j}`, { opacity: 0, y: 130 }, { opacity: 1, y: 0, duration: 0.4, ease: 'power3.out' }, t0 + 0.05 + j * 0.12); const t = a + 1.05 + j * pp; evento(t, 'conferma');
            ft(`.${k}-q${j}`, { opacity: 0, scale: 0.5, transformOrigin: '50% 50%' }, { opacity: 1, scale: 1, duration: 0.22, ease: 'back.out(2)' }, t); to(`.${k}-s${j}`, { opacity: 1, duration: 0.02 }, t + 0.07); to(`.${k}-s${j}`, { strokeDashoffset: 0, duration: 0.22, ease: 'power2.out' }, t + 0.08);
            to(`.${k}-d${j}`, { opacity: 0, y: -26, duration: 0.12, ease: 'power2.in' }, t); ft(`.${k}-f${j}`, { opacity: 0, y: 30 }, { opacity: 1, y: 0, duration: 0.24, ease: 'back.out(1.6)' }, t + 0.12); }
          if (!basso) { const ta = a + 1.05 + n * pp; if (sim === 'lucchetto') to(`.${ks}-arco`, { y: -34, duration: 0.22, ease: 'back.out(2.5)' }, ta); else { to(`.${ks}-ch`, { opacity: 0, duration: 0.12 }, ta); to(`.${ks}-ap`, { opacity: 1, duration: 0.12 }, ta + 0.1); } to(`.${ks}`, { scale: 1.12, transformOrigin: '50% 60%', duration: 0.12, yoyo: true, repeat: 1 }, ta); } } }; }
  };

  // 2) i tre punti. Il pezzo che esce decide il passaggio: richieste affonda, la lista si apre in due, dopo il conto la scena nuova sale da sotto
  const camera = 'perspective:1500px;perspective-origin:50% 42%;', esce = ST.uscite;
  const quote = [9]; esce.forEach((e, i) => quote.push(quote[i] + (e === 'sale' || e === 'lato' ? 1 : -1)));   // chi sale sta sopra, chi affonda o si apre lascia vedere la scena sotto
  rc.punti.forEach((s, i) => { const k = 'p' + i, a = ora(i), b = ora(i + 1), prima = i ? esce[i - 1] : 'passa', P = PAL[ST.fondi[i]], D = DIS[s.pezzo](s, i, k, P), corpo = pieno(D.fondo, `<div class="ra ra-3 ${k}-cam" style="left:0;top:0;width:${W}px;height:${H}px;${camera}">${D.html}</div>${ST.fondi[i] === 'oro' ? ombra : ''}`, k + '-fo');
    const meta = (c, x, y, bordo) => `<div class="ra ${k}-${c}" style="left:0;top:0;width:${W}px;height:${H}px;clip-path:inset(0 ${y}px 0 ${x}px);opacity:0;">${corpo}<div class="ra" style="left:${bordo}px;top:0;width:16px;height:${H}px;background:${ORO};"></div></div>`;
    clip('s-ra' + (i + 1), Math.max(0, a - (i ? 0.3 : 0.02)), b + (esce[i] === 'sale' || esce[i] === 'lato' ? 0.6 : 0.5), pieno(camera, `<div class="ra ${k}-w" style="left:0;top:0;width:${W}px;height:${H}px;transform-origin:50% 100%;">${corpo}</div>${esce[i] === 'apre' ? meta('ma', 0, W / 2, W / 2 - 16) + meta('mb', W / 2, 0, W / 2) : ''}`), quote[i], i + 2);
    if (prima === 'sale') { ft(`.${k}-w`, { y: H + 100, rotationX: -58 }, { y: 0, rotationX: 0, duration: 0.55, ease: 'power3.out' }, a - 0.12); evento(a - 0.06, 'spostamento'); }
    if (prima === 'lato') { ft(`.${k}-w`, { x: W + 40 }, { x: 0, duration: 0.5, ease: 'power3.inOut' }, a - 0.2); evento(a - 0.06, 'spostamento'); }
    if (esce[i] === 'lato') to(`.${k}-w`, { x: -W * 0.45, duration: 0.5, ease: 'power3.inOut' }, b - 0.2);
    if (prima === 'passa') ft(`.${k}-w`, { scale: 1.22, transformOrigin: '50% 50%' }, { scale: 1, duration: 0.45, ease: 'power3.out' }, a);
    if (P.logo) ft(`.${k}-logo`, { opacity: 0 }, { opacity: 1, duration: 0.3 }, a + 0.2);
    D.anima(prima === 'sale' || prima === 'lato' ? a + 0.08 : prima === 'passa' ? a + 0.02 : a + 0.12);
    // la camera avanza piano: nessun quadro resta fermo
    const [da, al] = { avanti: [{ scale: 1 }, { scale: 1.022 }], indietro: [{ scale: 1.022 }, { scale: 1 }], lato: [{ x: 14 }, { x: -14 }] }[ST.camera];
    ft(`.${k}-cam`, da, Object.assign(al, { duration: r2(R.PUNTO - 0.5), ease: 'none', transformOrigin: '50% 45%' }), a + 0.25);
    if (esce[i] === 'affonda') { to(`.${k}-w`, { scale: 0.5, y: H * 0.18, rotationX: 48, duration: 0.42, ease: 'power2.in' }, b - 0.24); to(`.${k}-w`, { opacity: 0, duration: 0.12 }, b - 0.02); evento(b - 0.14, 'spostamento'); }
    if (esce[i] === 'apre') { tl.push(`tl.set('.${k}-w', { opacity: 0 }, ${r2(b - 0.18)}); tl.set('.${k}-ma, .${k}-mb', { opacity: 1 }, ${r2(b - 0.18)});`); to(`.${k}-ma`, { x: -W * 0.56, duration: 0.66, ease: 'power3.inOut' }, b - 0.18); to(`.${k}-mb`, { x: W * 0.56, duration: 0.66, ease: 'power3.inOut' }, b - 0.18); evento(b, 'spostamento'); }
  });
  // la camera esce dal foro oro: velo oro che si toglie, solo se il primo punto non e gia oro
  if (ST.fondi[0] !== 'oro') { clip('s-raoro', R.COP - 0.02, R.COP + 0.4, pieno(`background:${ORO};`, '', 'velo-oro'), 11, 8); to('.velo-oro', { opacity: 0, duration: 0.32, ease: 'power2.out' }, R.COP); }

  // 3) arrivo: cade dall alto sul blu, scorre da sinistra sull avorio, si posa davanti e prende il timbro sull oro
  const PA = PAL[FONDO_ARRIVO[ST.arrivo]], AR = ST.arrivo, bk = X === 72 ? xs : xb, st = misura(d.chiusuraTitolo, L, basso ? 90 : 100, 64, 'm', 3), sx = misura(d.chiusuraTesto, L, 50, TESTO, 'i', 2), hT = st.n * st.pt * 1.06, hX = sx.n * sx.pt * 1.3, ult = esce[2];
  const ya = AR === 'scorre' ? Y0 + 96 + hT + 20 + hX + 50 : Y0 + (PA.logo ? basso ? 92 : 116 : 10), YC = AR === 'scorre' ? Y0 + 96 : ya + hb + 56, yp = AR === 'scorre' ? ya + hb + 50 : YC + hT + 24 + hX + 36;
  const sfondo = AR === 'cade' ? `${colonna(ya + hb / 2)}<div class="ra k-arc" style="left:${W / 2 - 1300}px;top:${Math.min(H - 90, Math.max(Y1 + 60, H - 360))}px;width:2600px;height:2600px;border-radius:50%;background:linear-gradient(180deg,#E3C987 0%,${ORO} 8%,#A98A45 20%);box-shadow:0 0 160px rgba(201,169,98,0.5);"></div>${ombra}`
    : AR === 'scorre' ? [0, 1].map(j => `<div class="ra k-riga" style="left:0;top:${r2(ya + 70 + j * (hb - 150))}px;width:${W}px;height:10px;background:${ORO};transform-origin:0% 50%;"></div>`).join('') : ombra;
  const timbro = AR === 'timbro' ? `<svg class="ra k-tim" style="left:${bk + wb - 212}px;top:${r2(ya + hb - 178)}px;" width="190" height="190" viewBox="0 0 190 190"><circle cx="95" cy="95" r="88" fill="${OK}"/><circle cx="95" cy="95" r="74" fill="none" stroke="#fff" stroke-width="5" opacity="0.75"/><path d="M58 98l26 26 48-60" fill="none" stroke="#fff" stroke-width="17" stroke-linecap="round" stroke-linejoin="round"/></svg>` : '';
  clip('s-ra4', C0 - 0.3, R.FINE + 0.6, `<div class="ra k-w" style="left:0;top:0;width:${W}px;height:${H}px;">${pieno(PA.fondo)}${sfondo}${biglietto('k-b', bk, ya, rc.arrivo.esito, OK, AR === 'timbro' ? { libero: 270 } : null)}${timbro}${logo('k', PA)}` +
    `<div class="ra ra-m ra-b k-t" style="left:${X}px;top:${r2(YC)}px;width:${L}px;font-size:${st.pt}px;color:${PA.tit};">${esc(d.chiusuraTitolo)}</div><div class="ra ra-i ra-b k-x" style="left:${X}px;top:${r2(YC + hT + 20)}px;width:${L}px;font-size:${sx.pt}px;color:${PA.testo};">${esc(d.chiusuraTesto)}</div>` +
    `<div class="ra ra-m ra-f k-p" style="left:${X}px;top:${r2(yp)}px;height:112px;padding:0 54px;border-radius:56px;white-space:nowrap;background:${AR === 'cade' || scuro && AR === 'scorre' ? ORO : NOTTE};color:${AR === 'cade' || scuro && AR === 'scorre' ? NOTTE : AVORIO};font-size:46px;">${esc(invito)}</div></div>`, quote[3], 5);
  if (ult === 'sale') ft('.k-w', { y: H + 100 }, { y: 0, duration: 0.5, ease: 'power3.out' }, C0 - 0.12); if (ult === 'lato') ft('.k-w', { x: W + 40 }, { x: 0, duration: 0.5, ease: 'power3.inOut' }, C0 - 0.2);
  if (AR === 'cade') { ft('.k-b', { y: -H * 0.5, rotation: -5 }, { y: 0, rotation: 0, duration: 0.55, ease: 'power3.out' }, C0 + 0.1); ft('.k-arc', { y: 420 }, { y: 0, duration: 0.7, ease: 'power3.out' }, C0 + 0.6); }
  if (AR === 'scorre') { ft('.k-riga', { scaleX: 0 }, { scaleX: 1, duration: 0.4, ease: 'power2.out' }, C0 + 0.05); ft('.k-b', { x: -W - 60 }, { x: 0, duration: 0.55, ease: 'power3.out' }, C0 + 0.15); }
  if (AR === 'timbro') { ft('.k-b', { scale: 1.7, opacity: 0, rotation: 5 }, { scale: 1, opacity: 1, rotation: 0, duration: 0.5, ease: 'power3.out' }, C0 + 0.1); ft('.k-tim', { scale: 2.6, opacity: 0, rotation: 24, transformOrigin: '50% 50%' }, { scale: 1, opacity: 1, rotation: -10, duration: 0.24, ease: 'power3.in' }, C0 + 0.62); }
  to('.k-b-via', { opacity: 0, duration: 0.1 }, C0 + 0.68); ft('.k-b-fine', { opacity: 0, scale: 1.5, transformOrigin: '0% 50%' }, { opacity: 1, scale: 1, duration: 0.28, ease: 'back.out(2)' }, C0 + 0.72); evento(C0 + 0.74, 'conferma');
  ft('.k-t', { opacity: 0, y: 80 }, { opacity: 1, y: 0, duration: 0.42, ease: 'power3.out' }, C0 + 0.25); ft('.k-x', { opacity: 0, y: 40 }, { opacity: 1, y: 0, duration: 0.4, ease: 'power3.out' }, C0 + 0.5); ft('.k-p', { opacity: 0, scale: 0.8 }, { opacity: 1, scale: 1, duration: 0.4, ease: 'back.out(1.8)' }, C0 + 0.8);
  if (PA.logo) ft('.k-logo', { opacity: 0 }, { opacity: 1, duration: 0.3 }, C0 + 0.75);   // dopo che il biglietto si e fermato: non gli passa mai sopra

  finale(el, tl, T, R.FINE, R.DUR, R.BATTITO); el[el.length - 1] = el[el.length - 1].replace('z-index:4;', 'z-index:20;');
  const ar = r2(R.DUR - ANELLO); clip('s-rit', ar, R.DUR, copertina('rit'), 12, 6); to('#fine-velo', { opacity: 0, duration: ANELLO, ease: 'power1.inOut' }, ar);
  return { el, tl, dur: R.DUR, T };
}

/** Quante scelte due reel hanno in comune, posto per posto (apertura, simbolo, ordine dei pezzi, fondi, posizioni, uscite, camera, arrivo): 14 in tutto. */
function impronta(r) { const s = Object.assign({}, STILE0, r.stile || {}); return [s.apertura, r.blocco.simbolo].concat(r.punti.map(x => x.pezzo).join('-'), s.fondi, s.posizioni, s.uscite, s.camera, s.arrivo); }
const PESI = [2, 2, 2, 1, 1, 1, 0.5, 0.5, 0.5, 0.5, 0.5, 0.5, 1, 2];
function somiglianza(a, b) { const x = impronta(a), y = impronta(b); return x.reduce((t, v, i) => t + (v === y[i] ? PESI[i] : 0), 0) / PESI.reduce((t, v) => t + v, 0); }
const SOGLIA = 0.4;   // oltre, due reel sembrano lo stesso modello
/** Motivi per cui un reel e troppo simile agli ultimi (dal piu recente): vuoto se va bene. */
function troppoSimile(r, ultimi) { const m = [], L = (ultimi || []).slice(0, 3); if (L[0]) { const x = impronta(r), y = impronta(L[0]); [[0, 'stessa apertura'], [1, 'stesso simbolo'], [2, 'stesso ordine dei pezzi'], [13, 'stesso arrivo']].forEach(([i, t]) => { if (x[i] === y[i]) m.push(t + ' del reel prima'); }); }
  L.forEach((u, i) => { const s = somiglianza(r, u); if (s > SOGLIA) m.push('uguale al ' + Math.round(s * 100) + '% al reel di ' + (i + 1) + ' prima'); }); return m; }
/** Stile per un racconto gia scritto (simbolo e ordine li decide il contenuto): il meno simile agli ultimi tre, sempre lo stesso a parita di dati. */
function scegliStile(r, ultimi) {
  const L = (ultimi || []).slice(0, 3), seme = String(r.oggetto && r.oggetto.valore || '').split('').reduce((t, c) => (t * 31 + c.charCodeAt(0)) % 9973, 7), S = SCELTE, tutti = [];
  S.apertura.forEach(apertura => S.arrivo.forEach(arrivo => S.camera.forEach(camera => S.fondi.forEach(f0 => S.fondi.forEach(f1 => S.fondi.forEach(f2 => { if (f0 === f1 || f1 === f2 || f2 === FONDO_ARRIVO[arrivo]) return;
    ['alto-basso-alto', 'basso-alto-basso', 'alto-alto-basso', 'basso-alto-alto', 'alto-alto-alto'].forEach(p => ['affonda-sale-apre', 'lato-affonda-sale', 'apre-lato-affonda', 'sale-apre-lato'].forEach(u => tutti.push({ apertura, fondi: [f0, f1, f2], posizioni: p.split('-'), uscite: u.split('-'), camera, arrivo }))); }))))));
  let meglio = null, voto = Infinity; for (let i = 0; i < tutti.length; i++) { const st = tutti[(i * 7 + seme) % tutti.length], q = Object.assign({}, r, { stile: st }), v = L.reduce((t, u, j) => t + somiglianza(q, u) * [1, 0.7, 0.5][j], 0) + troppoSimile(q, L).length; if (v < voto - 1e-9) { voto = v; meglio = st; } }
  return meglio;
}

/** Problemi dei dati (vuoto se vanno bene): con un problema il reel resta quello di sempre. */
function controlla(d) {
  const ko = [], r = d && d.racconto, t = (o, q, max, dove) => { const v = o && o[q]; if (typeof v !== 'string' || !v.trim() || v.length > max) ko.push(`${dove}${q} manca o supera ${max} caratteri`); };
  try {
    if (!r || typeof r !== 'object' || !r.oggetto || !r.blocco || !r.arrivo || !Array.isArray(r.punti) || r.punti.length !== 3) return ['servono oggetto, blocco, 3 punti e arrivo'];
    t(d, 'titolo', 72, ''); t(d, 'occhiello', 30, ''); t(d, 'chiusuraTitolo', 40, ''); t(d, 'chiusuraTesto', 64, '');
    t(r.oggetto, 'nome', 18, 'oggetto: '); t(r.oggetto, 'valore', 10, 'oggetto: '); t(r.oggetto, 'stato', 24, 'oggetto: ');
    if (r.oggetto.esempio !== undefined && typeof r.oggetto.esempio !== 'boolean') ko.push('oggetto: esempio e un si o no');
    if (SIMBOLI.indexOf(r.blocco.simbolo) < 0) ko.push('blocco: simbolo sconosciuto');
    t(r.blocco, 'esito', 20, 'blocco: '); t(r.arrivo, 'esito', 20, 'arrivo: ');
    if (r.stile !== undefined) { const s = r.stile; if (!s || typeof s !== 'object') ko.push('stile: non e un oggetto'); else {
      ['apertura', 'camera', 'arrivo'].forEach(q => { if (s[q] !== undefined && SCELTE[q].indexOf(s[q]) < 0) ko.push('stile: ' + q + ' sconosciuta'); });
      ['fondi', 'posizioni', 'uscite'].forEach(q => { if (s[q] !== undefined && !(Array.isArray(s[q]) && s[q].length === 3 && s[q].every(v => SCELTE[q].indexOf(v) >= 0))) ko.push('stile: ' + q + ' vuole 3 valori fra ' + SCELTE[q].join(', ')); });
      const f = s.fondi || STILE0.fondi; if (Array.isArray(f) && (f[0] === f[1] || f[1] === f[2] || f[2] === FONDO_ARRIVO[s.arrivo || STILE0.arrivo])) ko.push('stile: due scene di seguito sullo stesso fondo'); } }
    if (new Set(r.punti.map(x => x && x.pezzo)).size < 3) ko.push('punti: ogni pezzo una volta sola');
    r.punti.forEach((s, i) => { const w = 'punto ' + (i + 1) + ': ', q = (d.punti || [])[i], lista = (v, a, b) => Array.isArray(v) && v.length >= a && v.length <= b;
      t(q, 'titolo', 38, w); t(q, 'testo', 64, w);
      const riga = (v, limiti) => Array.isArray(v) && v.length === limiti.length && v.every((x, j) => typeof x === 'string' && x.trim() && x.length <= limiti[j]);
      if (s && s.esempio !== undefined && typeof s.esempio !== 'boolean') ko.push(w + 'esempio e un si o no');
      if (!s || PEZZI.indexOf(s.pezzo) < 0) ko.push(w + 'pezzo sconosciuto');
      else if (s.pezzo === 'richieste') { if (!lista(s.voci, 3, 4) || !s.voci.every(v => typeof v === 'string' && v.trim() && v.length <= 34)) ko.push(w + 'voci: da 3 a 4, massimo 34 caratteri'); }
      else if (s.pezzo === 'conto') { if (!lista(s.voci, 3, 4) || !s.voci.every(v => riga(v, [13, 10]))) ko.push(w + 'voci: da 3 a 4, [cosa 13, chi 10]'); else if ((s.nostro === undefined) === (s.vuoto === undefined)) ko.push(w + 'conto: o nostro o vuoto, uno solo'); else { const c = s.voci.filter(v => v[1] === (s.nostro === undefined ? s.vuoto : s.nostro)).length; if (!c || c === s.voci.length) ko.push(w + 'nostro o vuoto: uno dei "chi", non tutti'); } }
      else if (!lista(s.righe, 3, 3) || !s.righe.every(v => riga(v, [11, 18, 18]))) ko.push(w + 'righe: 3, [cosa 11, prima 18, dopo 18]');
      else if (s.righe.some(v => v[1] === v[2])) ko.push(w + 'righe: dopo la spunta lo stato deve cambiare'); });
  } catch (e) { ko.push('dati che il racconto non riesce a leggere'); }
  return ko;
}

module.exports = { copertinaMs, reel, controlla, css, PEZZI, SIMBOLI, SCELTE, STILE0, somiglianza, troppoSimile, scegliStile };
