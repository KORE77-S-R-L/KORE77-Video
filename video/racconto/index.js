/**
 * Reel a racconto (2026-12-25): un solo oggetto attraversa il video, a tutto schermo e con la camera che si muove. Tutto a pezzi: chi scrive il
 * reel sceglie i pezzi e li riempie con testi corti, senza disegni fatti apposta.
 *   racconto = { oggetto, blocco, punti: [3 pezzi], arrivo }
 *   oggetto: il biglietto che viaggia { nome, valore, stato, esempio }
 *   blocco: apertura, l oggetto sbatte su una parete chiusa e la camera entra nel simbolo { simbolo, esito }
 *   punti, in qualsiasi ordine e mai due uguali: richieste (arrivano verso chi guarda), conto (chi puo farlo, con il numero grande), lista (si spunta e apre il simbolo)
 *   arrivo: l oggetto arriva { esito }
 * Titolo, occhiello, titoli e testi dei punti e chiusura sono quelli di sempre (d.titolo, d.punti...), con limiti piu stretti.
 * Passaggi: li decide il pezzo che esce, cosi ogni ordine regge. Ogni elemento si anima per classe: un pezzo puo stare in pagina due volte (parete che si apre).
 * Limiti e uso: catalogo.json; prova: video/prova-racconto.js. Niente Math.random ne Date. Numeri e nomi inventati sempre con "esempio".
 */
'use strict';
const path = require('path'), { larghezza } = require('../../lungo/larghezza.js');
const r2 = x => Math.round(x * 100) / 100;
const esc = s => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const NOTTE = '#0F172A', NOTTE2 = '#1B2944', ORO = '#C9A962', AVORIO = '#F6EEDD', SCURO = '#8A6A1F', KO = '#C8432F', OK = '#2F8A50', INK = '#13203A', GRIGIO = '#4A5966';
const SIMBOLI = ['lucchetto', 'domanda', 'presa'], PEZZI = ['richieste', 'conto', 'lista'];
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
    : `<path class="${k}-arco" d="M46 118V80a54 54 0 0 1 108 0v38" fill="none" stroke="${c2}" stroke-width="26" stroke-linecap="round"/><rect x="12" y="108" width="176" height="144" rx="26" fill="${c1}"/><rect x="12" y="108" width="176" height="20" rx="10" fill="#fff" opacity="0.16"/><circle cx="100" cy="177" r="19" fill="${foro}"/><path d="M92 185h16l7 40h-30z" fill="${foro}"/>`;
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
  const PAR = scuro ? { fondo: 'background:linear-gradient(180deg,#2A3C62 0%,#1D2C4B 45%,#131F38 100%);', tit: AVORIO, testo: '#D5DCE7', acc: ORO, filo: 'rgba(201,169,98,0.4)', s1: AVORIO, s2: '#B9C4D4', foro: ORO, casella: NOTTE }
    : { fondo: 'background:linear-gradient(180deg,#FFF9EA 0%,#F6EEDD 34%,#E6D9BB 100%);', tit: NOTTE, testo: '#3B4A54', acc: SCURO, filo: 'rgba(138,106,31,0.35)', s1: INK, s2: '#3B4E73', foro: ORO, casella: '#FFFCF5' };
  const colonna = b => `<div class="ra" style="left:${W / 2 - 60}px;top:-200px;width:120px;height:${b + 200}px;background:linear-gradient(90deg,rgba(201,169,98,0) 0%,rgba(201,169,98,0.30) 50%,rgba(201,169,98,0) 100%);"></div><div class="ra" style="left:${W / 2 - 5}px;top:-200px;width:10px;height:${b + 200}px;background:${ORO};"></div>`;
  const esempio = (st, col) => `<div class="ra ra-i" style="font-size:${PICCOLO}px;line-height:1;color:${col};${st}">esempio</div>`;

  // il biglietto: hb altezza, le tacche seguono la riga tratteggiata
  const wb = Math.min(840, L), xb = X + L / 2 - wb / 2, xs = r2((W - wb) / 2), hb = basso ? 290 : 340;
  const biglietto = (k, x, y, esito, col) => { const b = rc.oggetto, rig = hb - 104, v = misura(b.valore, wb - 100, Math.round((rig - 78) * 1.02), 60, 'm', 1).pt, foro = (lato, px) => `radial-gradient(circle 28px at ${px} ${rig}px,#0000 98%,#000) ${lato}/51% 100% no-repeat`;
    const stato = (s, c, cl) => `<div class="ra ra-m ${cl}" style="left:50px;top:${rig + 26}px;font-size:${misura(s, wb - 100, 52, 40, 'm', 1).pt}px;white-space:nowrap;color:${c};${cl.endsWith('fine') ? 'opacity:0;' : ''}">${esc(s)}</div>`;
    return `<div class="ra ${k}" style="left:${x}px;top:${y}px;width:${wb}px;height:${hb}px;filter:drop-shadow(0 34px 40px rgba(0,0,0,0.45));"><div class="ra" style="left:0;top:0;width:${wb}px;height:${hb}px;border-radius:30px;background:${AVORIO};-webkit-mask:${foro('left', '0')},${foro('right', '100%')};"></div>` +
      `<div class="ra" style="left:46px;top:${rig - 2}px;width:${wb - 92}px;border-top:4px dashed rgba(15,23,42,0.28);"></div><div class="ra ra-m" style="left:52px;top:30px;font-size:44px;white-space:nowrap;color:${SCURO};">${esc(b.nome)}</div>` + (b.esempio ? esempio('right:52px;top:34px;', GRIGIO) : '') +
      `<div class="ra ra-m" style="left:46px;top:${r2(78 + (rig - 78 - v) / 2)}px;font-size:${v}px;line-height:1;white-space:nowrap;color:${NOTTE};">${esc(b.valore)}</div>${stato(b.stato, GRIGIO, k + '-via')}${stato(esito, col, k + '-fine')}</div>`; };

  // ombra sul basso delle scene chiare, solo scuro: la descrizione di TikTok e bianca
  const ombra = scuro ? `<div class="ra" style="left:0;top:${Y1}px;width:${W}px;height:${H - Y1}px;background:linear-gradient(180deg,rgba(8,13,26,0) 0%,rgba(8,13,26,0.72) 45%);"></div>` : '';

  // 1) blocco: il biglietto cade tre volte sulla parete, la camera entra nel simbolo. Il CSS e gia il primo fotogramma: serve uguale per l anello
  const yb = basso ? 50 : Y0 + 12, YP = basso ? 500 : scuro ? 905 : 840, KX = W / 2, KY = basso ? 1210 : scuro ? 1530 : 1570, KW = basso ? 226 : scuro ? 270 : 250, yt = YP + (basso ? 98 : 120);
  let TC, mt = basso ? 90 : 98; do { TC = misura(d.titolo, L, mt, 50, 'm', 4); mt = TC.pt - 2; } while (mt >= 50 && yt + TC.n * TC.pt * 1.06 > KY - KW * 0.885 - 16);   // il titolo non tocca mai il simbolo
  const copertina = (k, id) => pieno(notte) + `<div class="ra ${k}-mondo" style="left:0;top:0;width:${W}px;height:${H}px;transform-origin:${KX}px ${KY}px;">${colonna(YP)}${biglietto(k + '-b', xs, yb, rc.blocco.esito, KO)}` +
    `<div class="ra ${k}-par" style="left:-60px;top:${YP}px;width:${W + 120}px;height:${H - YP + 80}px;${PAR.fondo}"><div class="ra" style="left:0;top:0;width:100%;height:16px;background:${ORO};"></div></div>` +
    `<div class="ra ra-m" style="left:${X}px;top:${YP + (basso ? 44 : 58)}px;font-size:${PICCOLO}px;white-space:nowrap;color:${PAR.acc};">${esc(d.occhiello || '')}</div>` +
    `<div class="ra ra-m ra-b" style="left:${X}px;top:${yt}px;width:${L}px;font-size:${TC.pt}px;color:${PAR.tit};">${esc(d.titolo)}</div>${simbolo(sim, KX, KY, KW, PAR.s1, PAR.s2, PAR.foro, k + '-sim')}</div>`;
  clip('s-ra0', 0, R.COP, copertina('u'), 10, 1);
  const cad = YP - hb - yb, colpi = [0.95, 0.95 + 4 * p, 0.95 + 7 * p].filter(t => t < R.COP - 0.75), zoom = ZOOM;
  [[0, 0], [0.42, 1], [0.7, 2]].slice(0, colpi.length).forEach(([risale, j]) => { const t = colpi[j]; if (j) to('.u-b', { y: cad * risale, rotation: j % 2 ? -3 : 2.4, duration: 0.42, ease: 'power2.out' }, t - 0.86);
    to('.u-b', { y: cad, rotation: 0, duration: 0.36, ease: 'power3.in' }, t - 0.36); to('.u-b', { scaleY: 0.93, duration: 0.05, transformOrigin: '50% 100%' }, t); to('.u-b', { scaleY: 1, duration: 0.18, ease: 'back.out(3)' }, t + 0.05);
    to('.u-par', { y: 12, duration: 0.05 }, t); to('.u-par', { y: 0, duration: 0.3, ease: 'elastic.out(1,0.4)' }, t + 0.05); evento(t, j ? 'battuta' : 'errore');
    [-7, 6, -3, 0].forEach((r, i) => to('.u-sim', { rotation: r, transformOrigin: '50% 40%', duration: 0.07 }, t + i * 0.07)); });
  to('.u-b-via', { opacity: 0, duration: 0.1 }, colpi[0]); to('.u-b-fine', { opacity: 1, duration: 0.15 }, colpi[0] + 0.05);
  to('.u-mondo', { scale: 1.035, duration: r2(R.COP - zoom - 0.1), ease: 'none' }, 0.05); to('.u-mondo', { scale: 62, y: H / 2 - KY, duration: zoom, ease: 'power3.in' }, R.COP - zoom); evento(R.COP - zoom + 0.2, 'spostamento');

  // parti comuni dei punti: posto del logo in alto, poi titolo e testo; torna l altezza a cui comincia il contenuto
  const YT = Y0 + 96, segnato = (s, k, col) => s.esempio ? esempio(`right:${W - X - L}px;top:${Y0 + 17}px;`, col).replace('ra ra-i', 'ra ra-i ' + k + '-x') : '';
  const testata = (i, k, col, col2, senza) => { const q = d.punti[i], t = misura(q.titolo, L, 104, 64, 'm', 2), x = misura(q.testo, L, 50, TESTO, 'i', 2), y2 = YT + t.n * t.pt * 1.06 + 14;
    return { y: r2(senza ? y2 + 6 : y2 + x.n * x.pt * 1.3 + 26), html: `<div class="ra ra-m ra-b ${k}-t" style="left:${X}px;top:${YT}px;width:${L}px;font-size:${t.pt}px;color:${col};">${esc(q.titolo)}</div>` + (senza ? '' : `<div class="ra ra-i ra-b ${k}-x" style="left:${X}px;top:${r2(y2)}px;width:${L}px;font-size:${x.pt}px;color:${col2};">${esc(q.testo)}</div>`) }; };
  const entraTesta = (k, t) => { ft(`.${k}-t`, { opacity: 0, y: 60 }, { opacity: 1, y: 0, duration: 0.36, ease: 'power3.out' }, t); ft(`.${k}-x`, { opacity: 0, y: 30 }, { opacity: 1, y: 0, duration: 0.36, ease: 'power3.out' }, t + 0.15); };
  // gruppo di righe tra y e fine: altezza uguale per tutte, mai oltre max
  const griglia = (n, y, fine, gap, max) => { const h = Math.min(max, Math.floor((fine - y - gap * (n - 1)) / n)); return { h, y: j => r2(y + j * (h + gap)), fine: y + n * h + (n - 1) * gap }; };

  const DIS = {
    // le richieste arrivano da sotto, verso chi guarda, e si posano una sull altra
    richieste: (s, i, k) => { const n = s.voci.length, te = testata(i, k, NOTTE, NOTTE), g = griglia(n, te.y, Y1, 20, 240), num = Math.min(136, g.h - 40), giro = [-9, 8, -6, 7], posa = [-1.2, 0.9, -0.7, 1.1], a = ora(i), passo = p * 1.5;
      const corpo = Math.min(...s.voci.map(v => misura(v, L - 230, 64, 46, 'm', 2).pt));
      return { fondo: oro, html: `<div class="ra ra-m ${k}-n" style="right:-70px;top:${H - (basso ? 800 : 1020)}px;font-size:${basso ? 1000 : 1250}px;line-height:0.8;color:${SCURO};opacity:0.2;">${n}</div>` + te.html + segnato(s, k, NOTTE) + s.voci.map((v, j) => `<div class="ra ${k}-c${j}" style="left:${X}px;top:${g.y(j)}px;width:${L}px;height:${g.h}px;border-radius:30px;background:linear-gradient(100deg,${NOTTE2},${NOTTE});box-shadow:0 26px 50px rgba(40,26,0,0.42);"><div class="ra ra-m ra-f" style="left:40px;top:0;height:100%;font-size:${num}px;color:${ORO};">${j + 1}</div>` +
        `<div class="ra ra-m ra-f" style="left:180px;top:0;width:${L - 220}px;height:100%;font-size:${corpo}px;line-height:1.12;color:${AVORIO};"><span class="ra-b">${esc(v)}</span></div></div>`).join(''),
        anima: t0 => { entraTesta(k, t0); ft(`.${k}-n`, { y: 160 }, { y: -40, duration: R.PUNTO + 0.3, ease: 'none' }, a - 0.1);
          for (let j = 0; j < n; j++) { const t = a + 0.05 + j * passo; ft(`.${k}-c${j}`, { z: 760, y: 1000, rotation: giro[j], rotationX: 34 }, { z: 0, y: 0, rotation: posa[j], rotationX: 0, duration: 0.5, ease: 'power3.out' }, t); evento(t + 0.12, 'messaggio');
            for (let q = 0; q < j; q++) to(`.${k}-c${q}`, { z: -30, duration: 0.07, yoyo: true, repeat: 1 }, t + 0.3); } } }; },
    // ogni riga dice chi puo farla; in alto il conto di quelle nostre
    conto: (s, i, k) => { const n = s.voci.length, te = testata(i, k, AVORIO, '', true), mie = s.voci.filter(v => v[1] === s.nostro).length, x = misura(d.punti[i].testo, L, 50, TESTO, 'i', 2), hn = basso ? 210 : 230, fz = hn + 10, ytx = Y1 - x.n * x.pt * 1.3, g = griglia(n, te.y + hn + 14, ytx - 24, 14, 170), a = ora(i), we = Math.round(L * 0.45);
      const f1 = Math.min(...s.voci.map(v => misura(v[0], L - we - 60, 62, 40, 'm', 1).pt)), f2 = Math.min(...s.voci.map(v => misura(v[1], we - 110, 56, 40, 'm', 1).pt)), y3 = g.fine + 22;
      const ic = m => m ? '<svg width="50" height="50" viewBox="0 0 52 52" fill="none" stroke="#fff" stroke-width="9" stroke-linecap="round" stroke-linejoin="round"><path d="M8 28l13 13 24-30"/></svg>' : '<svg width="42" height="42" viewBox="0 0 42 42" fill="none" stroke="#fff" stroke-width="9" stroke-linecap="round"><path d="M8 8l26 26M34 8L8 34"/></svg>';
      return { fondo: notte, html: `<div class="ra ${k}-g" style="left:0;top:0;width:${W}px;height:${H}px;opacity:0.5;">${simbolo(sim, 760, H - 300, 900, '#16223C', '#1C2A48', '#0A1020', k + '-gs')}</div>` + te.html +
        `<div class="ra ra-m ra-f ${k}-n" style="left:${X - 6}px;top:${te.y}px;height:${hn}px;font-size:${fz}px;line-height:0.9;color:${ORO};white-space:nowrap;align-items:baseline;"><span style="position:relative;display:inline-block;width:0.66em;"><i class="${k}-n0" style="position:relative;display:inline-block;font-style:normal;">0</i><i class="${k}-n1" style="position:absolute;left:0;top:0;font-style:normal;opacity:0;">${mie}</i></span><span class="${k}-su" style="display:inline-block;margin-left:24px;font-size:${Math.round(fz * 0.56)}px;color:${AVORIO};">su ${n}</span></div>` +
        (s.esempio ? esempio(`right:${W - X - L}px;top:${r2(te.y + hn - 60)}px;`, '#B9C4D4').replace('ra ra-i', 'ra ra-i ' + k + '-es') : '') +
        s.voci.map((v, j) => { const mio = v[1] === s.nostro; return `<div class="ra ${k}-c${j}" style="left:${X}px;top:${g.y(j)}px;width:${L}px;height:${g.h}px;border-radius:26px;background:${NOTTE2};box-shadow:inset 0 0 0 3px rgba(201,169,98,0.4),0 20px 40px rgba(0,0,0,0.4);"><div class="ra ra-m ra-f" style="left:36px;top:0;height:100%;font-size:${f1}px;color:${AVORIO};white-space:nowrap;">${esc(v[0])}</div>` +
          `<div class="ra ra-m ra-f ${k}-e${j}" style="right:0;top:0;width:${we}px;height:${g.h}px;border-radius:26px;background:${mio ? OK : KO};color:#fff;font-size:${f2}px;justify-content:center;gap:18px;white-space:nowrap;opacity:0;">${ic(mio)}${esc(v[1])}</div></div>`; }).join('') +
        `<div class="ra ra-i ra-b ${k}-x" style="left:${X}px;top:${r2(y3)}px;width:${L}px;font-size:${x.pt}px;color:#D5DCE7;">${esc(d.punti[i].testo)}</div>`,
        anima: t0 => { const pp = Math.min(p, (R.PUNTO - 2.3) / n); ft(`.${k}-t`, { opacity: 0, y: 60 }, { opacity: 1, y: 0, duration: 0.36, ease: 'power3.out' }, t0); ft(`.${k}-n`, { opacity: 0, y: 70 }, { opacity: 1, y: 0, duration: 0.36, ease: 'power3.out' }, t0 + 0.08);
          ft(`.${k}-es`, { opacity: 0 }, { opacity: 1, duration: 0.3 }, t0 + 0.3); ft(`.${k}-g`, { x: 160, y: 90 }, { x: -40, y: -30, duration: R.PUNTO + 0.5, ease: 'none' }, a - 0.3); let primo = false;
          for (let j = 0; j < n; j++) { ft(`.${k}-c${j}`, { opacity: 0, y: 140 }, { opacity: 1, y: 0, duration: 0.36, ease: 'power3.out' }, t0 + 0.14 + j * 0.07); const t = a + 0.85 + j * pp, mio = s.voci[j][1] === s.nostro; ft(`.${k}-e${j}`, { opacity: 0, x: 90 }, { opacity: 1, x: 0, duration: 0.26, ease: 'back.out(1.6)' }, t); evento(t + 0.03, mio ? 'conferma' : 'errore');
            if (mio && !primo) { primo = true; to(`.${k}-n0`, { opacity: 0, y: -90, duration: 0.16, ease: 'power2.in' }, t); ft(`.${k}-n1`, { opacity: 0, y: 110 }, { opacity: 1, y: 0, duration: 0.32, ease: 'back.out(1.8)' }, t + 0.1); if (mie === 1) to(`.${k}-su`, { x: -Math.round(fz * 0.2), duration: 0.3, ease: 'power2.out' }, t + 0.05); } }
          ft(`.${k}-x`, { opacity: 0, y: 26 }, { opacity: 1, y: 0, duration: 0.36, ease: 'power2.out' }, a + 0.85 + n * pp); } }; },
    // la lista si spunta, lo stato cambia da prima a dopo e alla fine il simbolo si apre
    lista: (s, i, k) => { const n = s.righe.length, te = testata(i, k, PAR.tit, PAR.testo), kw = basso ? KW : scuro ? 230 : 330, ky = basso ? 0 : scuro ? 1585 : 1690, g = griglia(n, te.y + 4, basso ? Y1 - 10 : Math.min(Y1, ky - kw * 0.885 - (sim === 'lucchetto' ? kw * 0.17 + 56 : 48)), 0, 270), a = ora(i), q = Math.min(150, g.h - 70);
      const f1 = Math.min(Math.floor((g.h - 34) / 1.72), ...s.righe.map(r => misura(r[0], L - q - 60, 104, 56, 'm', 1).pt)), f2 = Math.max(40, Math.min(Math.round(f1 * 0.62), ...s.righe.map(r => Math.min(misura(r[1], L - q - 60, 58, 40, 'm', 1).pt, misura(r[2], L - q - 60, 58, 40, 'm', 1).pt)))), yy = (g.h - f1 * 1.06 - 6 - f2 * 1.06) / 2 + 2, ks = k + '-sim';
      return { fondo: PAR.fondo, html: te.html + segnato(s, k, PAR.testo) + s.righe.map((r, j) => `<div class="ra ${k}-r${j}" style="left:${X}px;top:${g.y(j)}px;width:${L}px;height:${g.h}px;border-top:4px solid ${PAR.filo};"><svg class="ra" style="left:0;top:${r2((g.h - q) / 2 - 2)}px;overflow:visible;" width="${q}" height="${q}" viewBox="0 0 160 160"><rect x="7" y="7" width="146" height="146" rx="32" fill="${PAR.casella}" stroke="${PAR.acc}" stroke-width="10"/><rect class="${k}-q${j}" x="2" y="2" width="156" height="156" rx="36" fill="${OK}" opacity="0"/><path class="${k}-s${j}" d="M42 84l28 28 50-62" fill="none" stroke="#fff" stroke-width="18" stroke-linecap="round" stroke-linejoin="round" stroke-dasharray="130" stroke-dashoffset="130" opacity="0"/></svg>` +
        `<div class="ra ra-m" style="left:${q + 50}px;top:${r2(yy)}px;font-size:${f1}px;color:${PAR.tit};white-space:nowrap;">${esc(r[0])}</div><div class="ra ra-m ${k}-d${j}" style="left:${q + 52}px;top:${r2(yy + f1 * 1.06 + 6)}px;font-size:${f2}px;white-space:nowrap;color:${PAR.acc};">${esc(r[1])}</div><div class="ra ra-m ${k}-f${j}" style="left:${q + 52}px;top:${r2(yy + f1 * 1.06 + 6)}px;font-size:${f2}px;white-space:nowrap;color:${scuro ? '#7FD19B' : '#23713F'};opacity:0;">${esc(r[2])}</div></div>`).join('') + (basso ? '' : simbolo(sim, KX, ky, kw, PAR.s1, PAR.s2, PAR.foro, ks)),
        anima: t0 => { const pp = Math.min(p * 1.5, (R.PUNTO - 1.9) / n); entraTesta(k, t0 - 0.1);
          for (let j = 0; j < n; j++) { ft(`.${k}-r${j}`, { opacity: 0, y: 130 }, { opacity: 1, y: 0, duration: 0.4, ease: 'power3.out' }, t0 + 0.05 + j * 0.12); const t = a + 1.05 + j * pp; evento(t, 'conferma');
            ft(`.${k}-q${j}`, { opacity: 0, scale: 0.5, transformOrigin: '50% 50%' }, { opacity: 1, scale: 1, duration: 0.22, ease: 'back.out(2)' }, t); to(`.${k}-s${j}`, { opacity: 1, duration: 0.02 }, t + 0.07); to(`.${k}-s${j}`, { strokeDashoffset: 0, duration: 0.22, ease: 'power2.out' }, t + 0.08);
            to(`.${k}-d${j}`, { opacity: 0, y: -26, duration: 0.12, ease: 'power2.in' }, t); ft(`.${k}-f${j}`, { opacity: 0, y: 30 }, { opacity: 1, y: 0, duration: 0.24, ease: 'back.out(1.6)' }, t + 0.12); }
          if (!basso) { const ta = a + 1.05 + n * pp; if (sim === 'lucchetto') to(`.${ks}-arco`, { y: -34, duration: 0.22, ease: 'back.out(2.5)' }, ta); else { to(`.${ks}-ch`, { opacity: 0, duration: 0.12 }, ta); to(`.${ks}-ap`, { opacity: 1, duration: 0.12 }, ta + 0.1); } to(`.${ks}`, { scale: 1.12, transformOrigin: '50% 60%', duration: 0.12, yoyo: true, repeat: 1 }, ta); } } }; }
  };

  // 2) i tre punti. Il pezzo che esce decide il passaggio: richieste affonda, la lista si apre in due, dopo il conto la scena nuova sale da sotto
  const camera = 'perspective:1500px;perspective-origin:50% 42%;', esce = rc.punti.map(s => s.pezzo === 'richieste' ? 'affonda' : s.pezzo === 'lista' ? 'apre' : 'sale');
  const quote = [9]; esce.forEach((e, i) => quote.push(quote[i] + (e === 'sale' ? 1 : -1)));   // chi sale sta sopra, chi affonda o si apre lascia vedere la scena sotto
  rc.punti.forEach((s, i) => { const k = 'p' + i, a = ora(i), b = ora(i + 1), prima = i ? esce[i - 1] : 'passa', D = DIS[s.pezzo](s, i, k), corpo = pieno(D.fondo, `<div class="ra ra-3 ${k}-cam" style="left:0;top:0;width:${W}px;height:${H}px;${camera}">${D.html}</div>${s.pezzo === 'richieste' ? ombra : ''}`, k + '-fo');
    const meta = (c, x, y, bordo) => `<div class="ra ${k}-${c}" style="left:0;top:0;width:${W}px;height:${H}px;clip-path:inset(0 ${y}px 0 ${x}px);opacity:0;">${corpo}<div class="ra" style="left:${bordo}px;top:0;width:16px;height:${H}px;background:${ORO};"></div></div>`;
    clip('s-ra' + (i + 1), Math.max(0, a - (i ? 0.3 : 0.02)), b + (esce[i] === 'sale' ? 0.6 : 0.5), pieno(camera, `<div class="ra ${k}-w" style="left:0;top:0;width:${W}px;height:${H}px;transform-origin:50% 100%;">${corpo}</div>${esce[i] === 'apre' ? meta('ma', 0, W / 2, W / 2 - 16) + meta('mb', W / 2, 0, W / 2) : ''}`), quote[i], i + 2);
    if (prima === 'sale') { ft(`.${k}-w`, { y: H + 100, rotationX: -58 }, { y: 0, rotationX: 0, duration: 0.55, ease: 'power3.out' }, a - 0.12); evento(a - 0.06, 'spostamento'); }
    if (prima === 'passa') ft(`.${k}-w`, { scale: 1.22, transformOrigin: '50% 50%' }, { scale: 1, duration: 0.45, ease: 'power3.out' }, a);
    D.anima(prima === 'sale' ? a + 0.08 : prima === 'passa' ? a + 0.02 : a + 0.12);
    // la camera avanza piano: nessun quadro resta fermo
    ft(`.${k}-cam`, { scale: 1 }, { scale: 1.022, duration: r2(R.PUNTO - 0.5), ease: 'none', transformOrigin: '50% 45%' }, a + 0.25);
    if (esce[i] === 'affonda') { to(`.${k}-w`, { scale: 0.5, y: H * 0.18, rotationX: 48, duration: 0.42, ease: 'power2.in' }, b - 0.24); to(`.${k}-w`, { opacity: 0, duration: 0.12 }, b - 0.02); evento(b - 0.14, 'spostamento'); }
    if (esce[i] === 'apre') { tl.push(`tl.set('.${k}-w', { opacity: 0 }, ${r2(b - 0.18)}); tl.set('.${k}-ma, .${k}-mb', { opacity: 1 }, ${r2(b - 0.18)});`); to(`.${k}-ma`, { x: -W * 0.56, duration: 0.66, ease: 'power3.inOut' }, b - 0.18); to(`.${k}-mb`, { x: W * 0.56, duration: 0.66, ease: 'power3.inOut' }, b - 0.18); evento(b, 'spostamento'); }
  });
  // la camera esce dal foro oro: velo oro che si toglie, solo se il primo punto non e gia oro
  if (rc.punti[0].pezzo !== 'richieste') { clip('s-raoro', R.COP - 0.02, R.COP + 0.4, pieno(`background:${ORO};`, '', 'velo-oro'), 11, 8); to('.velo-oro', { opacity: 0, duration: 0.32, ease: 'power2.out' }, R.COP); }

  // 3) arrivo
  const ya = Y0 + (basso ? 92 : 116), YC = ya + hb + 56, st = misura(d.chiusuraTitolo, L, basso ? 90 : 100, 64, 'm', 3).pt, sx = misura(d.chiusuraTesto, L, 50, TESTO, 'i', 2).pt, ult = esce[2], yArco = Math.min(H - 90, Math.max(Y1 + 60, H - 360));
  clip('s-ra4', C0 - 0.3, R.FINE + 0.6, `<div class="ra k-w" style="left:0;top:0;width:${W}px;height:${H}px;">${pieno(notte)}${colonna(ya + hb / 2)}<div class="ra k-arc" style="left:${W / 2 - 1300}px;top:${yArco}px;width:2600px;height:2600px;border-radius:50%;background:linear-gradient(180deg,#E3C987 0%,${ORO} 8%,#A98A45 20%);box-shadow:0 0 160px rgba(201,169,98,0.5);"></div>${ombra}${biglietto('k-b', X === 72 ? xs : xb, ya, rc.arrivo.esito, OK)}` +
    `<div class="ra" style="left:${X}px;top:${YC}px;width:${L}px;display:flex;flex-direction:column;align-items:flex-start;"><div class="ra-m ra-b k-t" style="font-size:${st}px;color:${AVORIO};">${esc(d.chiusuraTitolo)}</div><div class="ra-i ra-b k-x" style="margin-top:24px;font-size:${sx}px;color:#D5DCE7;">${esc(d.chiusuraTesto)}</div>` +
    `<div class="ra-m ra-f k-p" style="margin-top:36px;height:112px;padding:0 54px;border-radius:56px;background:${ORO};color:${NOTTE};font-size:46px;">${esc(invito)}</div></div></div>`, quote[3], 5);
  if (ult === 'sale') ft('.k-w', { y: H + 100 }, { y: 0, duration: 0.5, ease: 'power3.out' }, C0 - 0.12);
  ft('.k-b', { y: -H * 0.5, rotation: -5 }, { y: 0, rotation: 0, duration: 0.55, ease: 'power3.out' }, C0 + 0.1); to('.k-b-via', { opacity: 0, duration: 0.1 }, C0 + 0.68); ft('.k-b-fine', { opacity: 0, scale: 1.5, transformOrigin: '0% 50%' }, { opacity: 1, scale: 1, duration: 0.28, ease: 'back.out(2)' }, C0 + 0.72); evento(C0 + 0.74, 'conferma');
  ft('.k-t', { opacity: 0, y: 80 }, { opacity: 1, y: 0, duration: 0.42, ease: 'power3.out' }, C0 + 0.25); ft('.k-x', { opacity: 0, y: 40 }, { opacity: 1, y: 0, duration: 0.4, ease: 'power3.out' }, C0 + 0.5); ft('.k-p', { opacity: 0, scale: 0.8 }, { opacity: 1, scale: 1, duration: 0.4, ease: 'back.out(1.8)' }, C0 + 0.8);
  ft('.k-arc', { y: 420 }, { y: 0, duration: 0.7, ease: 'power3.out' }, C0 + 0.6);

  // nome in alto dalla seconda scena alla fine: il logo com e, su una targhetta avorio che si legge su ogni fondo
  clip('s-ralogo', R.COP + 0.1, R.FINE + 0.6, `<div class="ra ra-f ra-logo" style="left:${X}px;top:${Y0}px;height:76px;padding:0 14px;border-radius:20px;background:${AVORIO};box-shadow:0 8px 24px rgba(0,0,0,0.18);"><img src="assets/logo.png" alt="" style="height:66px;"></div>`, 14, 7);
  ft('.ra-logo', { opacity: 0, y: -30 }, { opacity: 1, y: 0, duration: 0.35, ease: 'power3.out' }, R.COP + 0.15);

  finale(el, tl, T, R.FINE, R.DUR, R.BATTITO); el[el.length - 1] = el[el.length - 1].replace('z-index:4;', 'z-index:20;');
  const ar = r2(R.DUR - ANELLO); clip('s-rit', ar, R.DUR, copertina('rit'), 12, 6); to('#fine-velo', { opacity: 0, duration: ANELLO, ease: 'power1.inOut' }, ar);
  return { el, tl, dur: R.DUR, T };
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
    if (new Set(r.punti.map(x => x && x.pezzo)).size < 3) ko.push('punti: ogni pezzo una volta sola');
    r.punti.forEach((s, i) => { const w = 'punto ' + (i + 1) + ': ', q = (d.punti || [])[i], lista = (v, a, b) => Array.isArray(v) && v.length >= a && v.length <= b;
      t(q, 'titolo', 38, w); t(q, 'testo', 64, w);
      const riga = (v, limiti) => Array.isArray(v) && v.length === limiti.length && v.every((x, j) => typeof x === 'string' && x.trim() && x.length <= limiti[j]);
      if (s && s.esempio !== undefined && typeof s.esempio !== 'boolean') ko.push(w + 'esempio e un si o no');
      if (!s || PEZZI.indexOf(s.pezzo) < 0) ko.push(w + 'pezzo sconosciuto');
      else if (s.pezzo === 'richieste') { if (!lista(s.voci, 3, 4) || !s.voci.every(v => typeof v === 'string' && v.trim() && v.length <= 34)) ko.push(w + 'voci: da 3 a 4, massimo 34 caratteri'); }
      else if (s.pezzo === 'conto') { if (!lista(s.voci, 3, 4) || !s.voci.every(v => riga(v, [13, 10]))) ko.push(w + 'voci: da 3 a 4, [cosa 13, chi 10]'); else if (!s.voci.some(v => v[1] === s.nostro)) ko.push(w + 'nostro: uno dei "chi"'); else if (s.voci.every(v => v[1] === s.nostro)) ko.push(w + 'almeno una voce non nostra'); }
      else if (!lista(s.righe, 3, 3) || !s.righe.every(v => riga(v, [11, 18, 18]))) ko.push(w + 'righe: 3, [cosa 11, prima 18, dopo 18]');
      else if (s.righe.some(v => v[1] === v[2])) ko.push(w + 'righe: dopo la spunta lo stato deve cambiare'); });
  } catch (e) { ko.push('dati che il racconto non riesce a leggere'); }
  return ko;
}

module.exports = { copertinaMs, reel, controlla, css, PEZZI, SIMBOLI };
