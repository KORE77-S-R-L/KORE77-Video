/**
 * Reel a racconto (2026-12-25): un solo oggetto attraversa il video, a tutto schermo e con la camera che si muove. Tutto a pezzi: chi scrive il
 * reel sceglie i pezzi e li riempie con testi corti, senza disegni fatti apposta.
 *   racconto = { oggetto, blocco, punti: [3 pezzi], arrivo }
 *   oggetto: il biglietto che viaggia { nome, valore, stato, esempio }
 *   blocco: apertura, l oggetto sbatte su una parete chiusa e la camera entra nel simbolo { simbolo, esito }
 *   punti, tre in qualsiasi ordine e mai due uguali: richieste (arrivano verso chi guarda), conto (chi puo farlo, con il numero grande), lista (la prima si spunta e apre
 *   il simbolo, le altre restano da fare), pagina (la scheda prodotto che si completa, ogni dato dalla sua fonte)
 *   arrivo: l oggetto arriva { esito }
 *   stile: come si presenta { apertura, fondi, posizioni, uscite, camera, arrivo }; senza, quello di STILE0. Lo sceglie scegliStile() guardando gli ultimi reel:
 *   la varieta riguarda tutto il reel (Orchestratore, 2026-12-25), non solo l apertura.
 * Titolo, occhiello, titoli e testi dei punti e chiusura sono quelli di sempre (d.titolo, d.punti...), con limiti piu stretti.
 * Passaggi: decide chi esce, cosi ogni ordine regge. Ogni elemento si anima per classe: un pezzo puo stare in pagina due volte (parete che si apre).
 * Limiti e uso: catalogo.json; prova: video/prova-racconto.js. Niente Math.random ne Date. Numeri e nomi inventati sempre con "esempio".
 */
'use strict';
const path = require('path'), { larghezza } = require('../../lungo/larghezza.js');
const { SIMBOLI, PEZZI, SCELTE, STILE0, FONDO_ARRIVO, somiglianza, troppoSimile, scegliStile, controlla } = require('./scelte.js');   // scelte e controlli, uguali in K-Hub
const r2 = x => Math.round(x * 100) / 100;
const esc = s => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const NOTTE = '#0F172A', NOTTE2 = '#1B2944', ORO = '#C9A962', AVORIO = '#F6EEDD', SCURO = '#8A6A1F', KO = '#C8432F', OK = '#2F8A50', INK = '#13203A', GRIGIO = '#4A5966';
const PICCOLO = 42, OCC = 50, TESTO = 50;   // PICCOLO solo per "esempio"; tutto il resto ha le maiuscole alte almeno 34 px quando il testo lo permette

const css = `
  .ra { position: absolute; } .ra-m { font-family: Montserrat, sans-serif; font-weight: 800; letter-spacing: -0.02em; line-height: 1.06; }
  .ra-i { font-family: Inter, sans-serif; font-weight: 400; line-height: 1.3; }
  .ra-3 { transform-style: preserve-3d; } .ra-f { display: flex; align-items: center; } .ra-b { text-wrap: balance; }
`;

/** Riga piccola: articoli e preposizioni brevi restano con la parola dopo, mai soli a fine riga. */
const unito = s => esc(s).replace(/(^|\s)(il|lo|la|i|gli|le|un|una|di|da|a|e|in|per) (?=\S)/gi, '$1$2&nbsp;');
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

// giacca, nelle misure del simbolo: sagoma con le maniche lunghe, poi revers, chiusura e bottoni
const CAPO = 'M82 30L60 39Q50 44 47 58L36 132L54 136L64 84V148H136V84L146 136L164 132L153 58Q150 44 140 39L118 30Z', REVERS = 'M82 30L76 54L87 60L83 68L100 96L117 68L113 60L124 54L118 30M100 96V148', BOTTONI = 'M107 108h.01M107 126h.01';
/** Simbolo con il foro oro nel punto (cx, cy): da li passa la camera. Classi: k tutto, k-ch chiuso, k-ap aperto. */
/** Simboli che dicono di che cosa si parla, non un blocco da aprire: stanno in copertina e nel passaggio, mai accanto alla lista. */
const SOLO_COPERTINA = new Set(['capo', 'scontrino', 'report', 'tesserino', 'tabella']);
function simbolo(tipo, cx, cy, w, c1, c2, foro, k) {
  const tile = `<rect x="12" y="4" width="176" height="248" rx="30" fill="${c1}"/><path d="M13.7 24A30 30 0 0 1 42 4H158A30 30 0 0 1 186.3 24Z" fill="#fff" opacity="0.14"/>`;
  // scheda prodotto: il capo e solo un contorno, il colore manca (campione vuoto accanto agli altri due); il campione oro e il foro
  const dentro = tipo === 'scheda' ? tile + `<path class="${k}-ch" d="${CAPO}" fill="none" stroke="${foro}" stroke-width="6" stroke-linejoin="round" stroke-dasharray="11 7"/><path class="${k}-ch" d="${REVERS}" fill="none" stroke="${foro}" stroke-width="4" stroke-linejoin="round"/><g class="${k}-ap" opacity="0"><path d="${CAPO}" fill="${foro}"/><path d="${REVERS}" fill="none" stroke="${c1}" stroke-width="4" stroke-linejoin="round"/></g><circle cx="48" cy="177" r="13" fill="${c2}"/><circle cx="152" cy="177" r="13" fill="${c2}"/><circle cx="100" cy="177" r="21" fill="${foro}"/><rect x="52" y="216" width="96" height="10" rx="5" fill="${c2}"/>`
    : tipo === 'presa' ? (() => { const sp = (c, dy, o) => `<g class="${k}-${c}"${o ? ' opacity="0"' : ''}><g transform="translate(0 ${dy})"><path d="M100 -14V14" stroke="${c2}" stroke-width="14" stroke-linecap="round"/><rect x="70" y="58" width="14" height="42" rx="6" fill="${c2}"/><rect x="116" y="58" width="14" height="42" rx="6" fill="${c2}"/><path d="M66 10H134Q146 10 146 22V50Q146 66 130 66H70Q54 66 54 50V22Q54 10 66 10Z" fill="${c1}"/></g></g>`;
      return sp('ch', 0) + sp('ap', 58, 1) + `<path d="M100 236V262" stroke="${c2}" stroke-width="14" stroke-linecap="round"/><rect x="32" y="122" width="136" height="116" rx="30" fill="${c1}"/><g class="${k}-ch"><rect x="66" y="122" width="22" height="14" rx="4" fill="${c2}"/><rect x="112" y="122" width="22" height="14" rx="4" fill="${c2}"/></g><path d="M113 138L74 185H98L87 220L127 169H103Z" fill="${foro}"/>`; })()   // spina staccata dalla presa; aperto: inserita
    : tipo === 'scontrino' ? `<path d="M30 4H170V244L152.5 228L135 244L117.5 228L100 244L82.5 228L65 244L47.5 228L30 244Z" fill="${c1}"/><path d="M54 40H146M54 68H118M54 96H132" fill="none" stroke="${c2}" stroke-width="12" stroke-linecap="round"/><circle cx="100" cy="165" r="41" fill="${foro}"/><path d="M117 146a24 24 0 1 0 0 38M70 158H106M70 172H102" fill="none" stroke="${c1}" stroke-width="8" stroke-linecap="round"/>`   // conto con la moneta: un costo
    : tipo === 'report' ? tile + `<path d="M44 46H112" stroke="${c2}" stroke-width="12" stroke-linecap="round"/><rect x="44" y="76" width="30" height="140" rx="6" fill="${c2}"/><rect x="85" y="90" width="30" height="126" rx="6" fill="${foro}"/><rect x="126" y="104" width="30" height="112" rx="6" fill="${c2}"/>`   // tre barre diverse per lo stesso numero
    : tipo === 'tabella' ? `<rect x="-16" y="40" width="232" height="180" rx="20" fill="${c1}"/><rect x="0" y="58" width="84" height="32" rx="7" fill="${c2}"/><rect x="94" y="58" width="106" height="32" rx="7" fill="${c2}" opacity="0.45"/><rect x="0" y="100" width="84" height="32" rx="7" fill="${c2}"/><rect x="94" y="100" width="106" height="32" rx="7" fill="${c2}" opacity="0.45"/><rect x="1" y="147" width="198" height="58" rx="10" fill="none" stroke="${foro}" stroke-width="6" stroke-dasharray="13 9" stroke-linecap="round"/><circle cx="100" cy="177" r="15" fill="${foro}"/>`   // due righe piene, la terza vuota: da li entra la camera
    : tipo === 'tesserino' ? `<path d="M62 -8L92 44M138 -8L108 44" stroke="${c2}" stroke-width="13" stroke-linecap="round"/><rect x="22" y="40" width="156" height="212" rx="28" fill="${c1}"/><rect x="76" y="54" width="48" height="12" rx="6" fill="${foro}"/><circle cx="100" cy="106" r="24" fill="${c2}"/><path d="M52 214V188a48 44 0 0 1 96 0V214Q148 224 138 224H62Q52 224 52 214Z" fill="${c2}"/><circle cx="100" cy="177" r="17" fill="${foro}"/>`   // tesserino di una persona, con la spilla del ruolo
    : tipo === 'capo' ? `<path d="M100 66V22a12 12 0 1 0-12-12M76 62L100 44L124 62" fill="none" stroke="${c2}" stroke-width="7" stroke-linecap="round" stroke-linejoin="round"/><g transform="translate(100 177) scale(1.56) translate(-100 -108)"><path d="${CAPO}" fill="${c1}"/><path d="M80 30L76 54L87 60L83 68L100 96L117 68L113 60L124 54L120 30Z" fill="${c2}"/><path d="M100 96V148M64 84V120M136 84V120M71 124H88M112 124H129" fill="none" stroke="${c2}" stroke-width="3" stroke-linecap="round"/></g><circle cx="100" cy="177" r="11" fill="${foro}"/>`
    : `<path class="${k}-arco" d="M46 172V80a54 54 0 0 1 108 0v38" fill="none" stroke="${c2}" stroke-width="26" stroke-linecap="round"/><rect x="12" y="108" width="176" height="144" rx="26" fill="${c1}"/><path d="M12.7 128A26 26 0 0 1 38 108H162A26 26 0 0 1 187.3 128Z" fill="#fff" opacity="0.16"/><circle cx="100" cy="177" r="19" fill="${foro}"/><path d="M92 185h16l7 40h-30z" fill="${foro}"/>`;
  return `<svg class="ra ${k}" style="left:${r2(cx - w / 2)}px;top:${r2(cy - w * 0.885)}px;overflow:visible;" width="${w}" height="${r2(w * 1.3)}" viewBox="0 0 200 260">${dentro}</svg>`;
}

const ZOOM = 0.62;   // secondi in cui la camera entra nel simbolo
/** Millisecondo della copertina per Instagram: biglietto fermo e scritte complete, appena prima che la camera entri nel simbolo. */
function copertinaMs(R) { return Math.round((R.COP - ZOOM - 0.12) * 1000); }

function reel(d, o) {
  if (d.racconto.continuo) return continuo(d, o);
  const { R, W, H, finale, T, ANELLO, invito, ev } = o, scuro = !!o.scuro, rc = d.racconto, el = [], tl = [], X = o.X, L = o.L, Y0 = o.Y0, Y1 = o.Y1, basso = H < 1600, p = R.BATTITO || 0.5;
  // arrivo con l elenco da salvare (rc.arrivo.lista, solo nei collaudi): tre battiti passano dai primi due punti all arrivo, che va letto con calma
  const elenco = /^collaudo-/.test(d.id || '') && Array.isArray(rc.arrivo.lista) && rc.arrivo.lista.length >= 3 && rc.arrivo.lista.length <= 5 ? rc.arrivo.lista.map(String) : null;
  if (elenco) { R.TAGLI = [r2(R.COP + R.PUNTO - 2 * p), r2(R.COP + 2 * R.PUNTO - 3 * p)]; R.C0 = r2(R.COP + 3 * R.PUNTO - 3 * p); }
  const C0 = R.C0, ora = i => !elenco ? r2(R.COP + i * R.PUNTO) : [R.COP].concat(R.TAGLI, C0)[i], sim = rc.blocco.simbolo;
  const ft = (s, da, al, t) => tl.push(`tl.fromTo('${s}', ${JSON.stringify(da)}, ${JSON.stringify(al)}, ${r2(t)});`);
  const to = (s, al, t) => tl.push(`tl.to('${s}', ${JSON.stringify(al)}, ${r2(t)});`);
  const clip = (id, a, b, html, z, traccia) => el.push(`<div id="${id}" class="clip" data-start="${r2(a)}" data-duration="${r2(b - a)}" data-track-index="${traccia}" style="position:absolute;left:0;top:0;width:${W}px;height:${H}px;overflow:hidden;z-index:${z};">${html}</div>`);
  const pieno = (st, html, c) => `<div class="ra ${c || ''}" style="left:0;top:0;width:${W}px;height:${H}px;${st || ''}">${html || ''}</div>`;
  const evento = (t, tipo) => { if (ev) ev.push({ t: Math.round(Math.ceil(t * 30 - 1e-6) / 30 * 1000) / 1000, tipo }); };

  // fondi; scuro (TikTok, che scrive la descrizione in bianco sul basso): pareti blu e basso ombreggiato
  const notte = `background:radial-gradient(900px 1100px at 50% 24%, #24365C 0%, ${NOTTE} 70%);`, oro = `background:radial-gradient(1100px 1300px at 50% 30%,#DCBF7C 0%,${ORO} 55%,#A98A45 100%);`;
  const blu = { fondo: 'background:linear-gradient(180deg,#2A3C62 0%,#1D2C4B 45%,#131F38 100%);', tit: AVORIO, testo: '#D5DCE7', acc: ORO, filo: 'rgba(201,169,98,0.4)', s1: AVORIO, s2: '#B9C4D4', casella: NOTTE, buono: '#7FD19B', num: ORO, logo: false, carta: ['linear-gradient(100deg,#FFF9EA,#EFE4CB)', NOTTE, SCURO, 'rgba(0,0,0,0.45)'], fantasma: ['#233355', '#2A3C62', '#17233E'] };
  const PAL = { notte: Object.assign({}, blu, { fondo: notte, fantasma: ['#16223C', '#1C2A48', '#0A1020'] }),
    avorio: scuro ? blu : { fondo: 'background:linear-gradient(180deg,#FFF9EA 0%,#F6EEDD 34%,#E6D9BB 100%);', tit: NOTTE, testo: '#3B4A54', acc: SCURO, filo: 'rgba(138,106,31,0.35)', s1: INK, s2: '#3B4E73', casella: '#FFFCF5', buono: '#23713F', num: SCURO, logo: true, carta: [`linear-gradient(100deg,${NOTTE2},${NOTTE})`, AVORIO, ORO, 'rgba(40,26,0,0.35)'], fantasma: ['#E9DDC2', '#E2D4B4', '#F6EEDD'] },
    // il logo sta solo sull avorio: sul blu meta cuore sparisce e sull oro non si legge, e ricolorarlo non si puo. Il cuore c e sempre in chiusura
    oro: { fondo: oro, tit: NOTTE, testo: NOTTE, acc: '#4A3608', filo: 'rgba(15,23,42,0.35)', s1: INK, s2: '#2F4166', casella: '#FFFCF5', buono: '#072A14', num: NOTTE, logo: false, carta: [`linear-gradient(100deg,${NOTTE2},${NOTTE})`, AVORIO, ORO, 'rgba(40,26,0,0.42)'], fantasma: ['#BD9B50', '#B59347', '#CBAC66'] } };
  const ST = Object.assign({}, STILE0, rc.stile || {});
  const colonna = b => `<div class="ra" style="left:${W / 2 - 60}px;top:-200px;width:120px;height:${b + 200}px;background:linear-gradient(90deg,rgba(201,169,98,0) 0%,rgba(201,169,98,0.30) 50%,rgba(201,169,98,0) 100%);"></div><div class="ra" style="left:${W / 2 - 5}px;top:-200px;width:10px;height:${b + 200}px;background:${ORO};"></div>`;
  // la scritta che i numeri sono inventati sta una volta sola, dove compare il primo numero (Dino, 2026-12-26): -1 il biglietto, 0-2 i punti, null nessuna
  const cifra = x => /\d/.test(JSON.stringify(x)), og = rc.oggetto, ES = og.esempio && cifra([og.valore, og.stato, rc.blocco.esito]) ? -1 : (() => { const i = rc.punti.findIndex(s => s.esempio && (s.pezzo === 'conto' || cifra(s))); return i >= 0 ? i : null; })();
  const NUMERI = ES === null ? '' : 'Numeri di esempio';   // senza numeri inventati non serve
  const esempio = (st, col) => `<div class="ra ra-i ra-es" style="font-size:${PICCOLO}px;line-height:1;white-space:nowrap;color:${col};${st}">${NUMERI}</div>`;

  // il biglietto: hb altezza, le tacche seguono la riga tratteggiata
  const W0 = Math.min(840, L), H0 = basso ? 290 : 340, wb = W0, hb = H0, xb = X + L / 2 - wb / 2, xs = r2((W - wb) / 2);
  const biglietto = (k, x, y, esito, col, mis) => { const wb = mis && mis.w || W0, hb = mis && mis.h || H0, b = rc.oggetto, rig = hb - 104, v = misura(b.valore, wb - (mis && mis.libero || 100), Math.round((rig - 78) * 1.02), 60, 'm', 1).pt, foro = (lato, px) => `radial-gradient(circle 28px at ${px} ${rig}px,#0000 98%,#000) ${lato}/51% 100% no-repeat`;
    const stato = (s, c, cl) => `<div class="ra ra-m ${cl}" style="left:50px;top:${rig + 26}px;font-size:${misura(s, wb - (mis && mis.libero || 100), 52, 40, 'm', 1).pt}px;white-space:nowrap;color:${c};${cl.endsWith('fine') ? 'opacity:0;' : ''}">${esc(s)}</div>`;
    return `<div class="ra ${k}" style="left:${x}px;top:${y}px;width:${wb}px;height:${hb}px;${mis && mis.parte ? '' : 'filter:drop-shadow(0 34px 40px rgba(0,0,0,0.45));'}"><div class="ra" style="left:0;top:0;width:${wb}px;height:${hb}px;border-radius:30px;background:${AVORIO};box-shadow:inset 0 0 0 3px rgba(138,106,31,0.28);-webkit-mask:${foro('left', '0')},${foro('right', '100%')};"></div>` +
      `<div class="ra" style="left:46px;top:${rig - 2}px;width:${wb - 92}px;border-top:4px dashed rgba(15,23,42,0.28);"></div>` + (mis && mis.parte === 'b2' ? '' : `<div class="ra ra-m" style="left:52px;top:28px;font-size:${misura(b.nome, wb - 104, 50, 44, 'm', 1).pt}px;white-space:nowrap;color:${SCURO};">${esc(b.nome)}</div>` +
      `<div class="ra ra-m" style="left:46px;top:${r2(78 + (rig - 78 - v) / 2)}px;font-size:${v}px;line-height:1;white-space:nowrap;color:${NOTTE};">${esc(b.valore)}</div>`) + (mis && mis.parte === 'b1' ? '' : stato(b.stato, GRIGIO, k + '-via') + stato(esito, col, k + '-fine')) + '</div>'; };

  // ombra sul basso delle scene chiare, solo scuro: la descrizione di TikTok e bianca
  const velo = (c, st) => scuro ? `<div class="ra" style="left:0;top:${Y1}px;width:${W}px;height:${H - Y1}px;background:linear-gradient(180deg,rgba(${c},0) 0%,rgba(${c},0.5) 35%,rgba(${c},0.8) 100%);${st || ''}"></div>` : '', ombra = velo('74,54,8'), ombraBlu = scuro ? `<div class="ra" style="left:0;top:${Y1}px;width:${W}px;height:${H - Y1}px;background:linear-gradient(180deg,rgba(8,13,26,0) 0%,rgba(8,13,26,0.72) 45%);"></div>` : '';   // l ombra ha sempre la tinta della scena: oro sull oro, blu sul blu

  // 1) blocco: l oggetto prova tre volte e non passa, poi la camera entra nel simbolo. Il CSS e gia il primo fotogramma: serve uguale per l anello.
  // Tre aperture diverse per composizione, colore di partenza e movimento; tutto fra 240 e 1680 px, dove taglia la griglia di Instagram
  const KX = W / 2, orlo = basso ? Y1 : scuro ? Y1 : 1660, colpi = [0.36, 0.36 + 4 * p, 0.36 + 7 * p].filter(t => t < R.COP - 0.75);
  // la scritta sta accanto all occhiello se c e posto, misurato con il font vero (in TikTok 18 lettere larghe la toccavano); se no va su una riga sua, sotto
  const sotto = ES === -1 && largo(d.occhiello || '', PICCOLO, 'm') > L - 44 - largo(NUMERI.replace(/&nbsp;/g, ' '), PICCOLO, 'i');
  const titolo = (yo, limite, P) => { const yt = yo + OCC + 18 + (sotto ? PICCOLO + 14 : 0), po = misura(d.occhiello || '', L - 20 - (ES === -1 && !sotto ? 400 : 0), OCC, PICCOLO, 'm', 1).pt; let c, mt = basso ? 90 : 98; do { c = misura(d.titolo, L, mt, 50, 'm', 4); mt = c.pt - 2; } while (mt >= 50 && yt + c.n * c.pt * 1.06 > limite);
    return `<div class="ra ra-m" style="left:${X}px;top:${yo}px;font-size:${po}px;white-space:nowrap;color:${P.acc};">${esc(d.occhiello || '')}</div>${ES === -1 ? esempio(sotto ? `left:${X}px;top:${yo + OCC + 12}px;` : `right:${W - X - L}px;top:${yo + 6}px;`, P.testo) : ''}<div class="ra ra-m ra-b" style="left:${X}px;top:${yt}px;width:${L}px;font-size:${c.pt}px;color:${P.tit};">${esc(d.titolo)}</div>`; };
  const trema = t => [-7, 6, -3, 0].forEach((r, i) => to('.u-sim', { rotation: r, transformOrigin: '50% 40%', duration: 0.07 }, t + i * 0.07));
  const APRE = {
    // il biglietto cade su una parete: sopra notte, sotto la parete con titolo e simbolo
    parete: () => { const P = PAL.avorio, yb = basso ? 50 : Y0 + 12, KW = basso ? 180 : 200, cad = basso ? 62 : 84, KY = r2(yb + hb + cad + KW * 0.83), YP = r2(KY + KW * 0.375);   // il simbolo sta in piedi sulla parete, in mezzo alla strada: il biglietto ci sbatte sopra
      return { KY, fondo: PAL.notte.fondo, html: k => `${colonna(YP)}${simbolo(sim, KX, KY, KW, blu.s1, blu.s2, ORO, k + '-sim')}${biglietto(k + '-b', xs, yb, rc.blocco.esito, KO)}<div class="ra ${k}-par" style="left:-60px;top:${YP}px;width:${W + 120}px;height:${H - YP + 80}px;${P.fondo}"><div class="ra" style="left:0;top:0;width:100%;height:16px;background:${ORO};"></div></div>` + titolo(YP + (basso ? 48 : 58), basso ? Y1 : Math.min(Y1, 1480), P),
        anima: () => colpi.forEach((t, j) => { const risale = [0, 0.42, 0.7][j]; if (j) to('.u-b', { y: cad * risale, rotation: j % 2 ? -3 : 2.4, duration: 0.42, ease: 'power2.out' }, t - 0.86);
          to('.u-b', { y: cad, rotation: 0, duration: j ? 0.38 : 0.36, ease: j ? 'power2.in' : 'none' }, t - (j ? 0.38 : 0.36)); to('.u-b', { scaleY: 0.93, duration: 0.05, transformOrigin: '50% 100%' }, t); to('.u-b', { scaleY: 1, duration: 0.18, ease: 'back.out(3)' }, t + 0.05);
          to('.u-par', { y: 12, duration: 0.05 }, t); to('.u-par', { y: 0, duration: 0.3, ease: 'elastic.out(1,0.4)' }, t + 0.05); trema(t); }) }; },
    // titolo in alto, il biglietto spinge dal basso contro il simbolo e dietro si forma la coda
    coda: () => { const P = PAL.avorio, dy = basso ? 26 : 32, yb = basso ? orlo - hb - 3 * dy : Y1 - hb + 22, KW = basso ? 200 : scuro ? 220 : 280, urto = 70, KY = yb - urto - 14 - KW * 0.375;
      return { KY, fondo: P.fondo, html: k => titolo(basso ? Y0 : Y0 + 30, KY - KW * 0.885 - 20, P) + [2, 1, 0].map(j => `<div class="ra ${k}-z${j}" style="left:${xs + 26 * (j + 1)}px;top:${H + 60}px;width:${wb - 52 * (j + 1)}px;height:${hb}px;border-radius:30px;background:${['#EADFC8', '#D9CBAA', '#C6B58D'][j]};box-shadow:0 20px 34px rgba(0,0,0,0.28);"></div>`).join('') + simbolo(sim, KX, KY, KW, P.s1, P.s2, ORO, k + '-sim') + biglietto(k + '-b', xs, yb, rc.blocco.esito, KO),
        // il primo colpo e gia in viaggio al fotogramma 0
        anima: () => colpi.forEach((t, j) => { if (j) to('.u-b', { y: 26, duration: 0.3, ease: 'power2.out' }, t - 0.5); to('.u-b', { y: -urto, duration: j ? 0.2 : 0.36, ease: j ? 'power3.in' : 'none' }, t - (j ? 0.2 : 0.36)); to('.u-b', { scaleY: 0.93, duration: 0.05, transformOrigin: '50% 0%' }, t); to('.u-b', { scaleY: 1, duration: 0.18, ease: 'back.out(3)' }, t + 0.05); to('.u-b', { y: 0, rotation: [1.6, -1.6, 0][j], duration: 0.45, ease: 'power2.out' }, t + 0.1);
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
  const zona = (i, k, P, s, sotto) => { const pos = ST.posizioni[i], q = d.punti[i], t = misura(q.titolo, L, 104, 64, 'm', 2), x = misura(q.testo, L, 50, TESTO, 'i', 2), ht = t.n * t.pt * 1.06, hx = x.n * x.pt * 1.3, YT = Y0 + (P.logo ? 96 : i === ES ? 66 : 14), giu = pos === 'basso';
    const yt = giu ? Y1 - ht - 14 - hx : YT, yx = giu || !sotto ? yt + ht + 14 : Y1 - hx;
    return { giu, a: giu ? YT : r2(sotto ? yt + ht + 20 : yx + hx + 26), b: giu ? r2(yt - 40) : sotto ? r2(yx - 24) : Y1, yx,
      html: logo(k, P) + (i === ES ? esempio(`right:${W - X - L}px;top:${Y0 + 17}px;`, P.testo).replace('ra ra-i', 'ra ra-i ' + k + '-es') : '') + `<div class="ra ra-m ra-b ${k}-t" style="left:${X}px;top:${r2(yt)}px;width:${L}px;font-size:${t.pt}px;color:${P.tit};">${esc(q.titolo)}</div>`,
      testo: y => `<div class="ra ra-i ra-b ${k}-x" style="left:${X}px;top:${r2(y)}px;width:${L}px;font-size:${x.pt}px;color:${P.testo};">${unito(q.testo)}</div>` }; };
  const entraTesta = (k, t) => { ft(`.${k}-t`, { opacity: 0, y: 60 }, { opacity: 1, y: 0, duration: 0.36, ease: 'power3.out' }, t); ft(`.${k}-x`, { opacity: 0, y: 30 }, { opacity: 1, y: 0, duration: 0.36, ease: 'power3.out' }, t + 0.15); ft(`.${k}-es`, { opacity: 0 }, { opacity: 1, duration: 0.3 }, t + 0.2); };
  // gruppo di righe tra y e fine: altezza uguale per tutte, mai oltre max
  const griglia = (n, y, fine, gap, max, centro) => { const h = Math.min(max, Math.floor((fine - y - gap * (n - 1)) / n)); const y1 = centro ? y + (fine - y - n * h - (n - 1) * gap) / 2 : y; return { h, y: j => r2(y1 + j * (h + gap)), fine: y1 + n * h + (n - 1) * gap }; };

  const DIS = {
    // le richieste arrivano da sotto, verso chi guarda, e si posano una sull altra
    richieste: (s, i, k, P) => { const n = s.voci.length, te = zona(i, k, P, s), g = griglia(n, te.a, te.b, 22, 330, te.giu), num = Math.min(120, g.h - 60), sf = te.giu ? 56 : 0, lw = L - sf, [cf, ct, cn, co] = P.carta, giro = [-9, 8, -6, 7], posa = [-1.2, 0.9, -0.7, 1.1], a = ora(i), passo = p * 1.5;
      const corpo = Math.min(...s.voci.map(v => misura(v, lw - 236, 86, 46, 'm', 2).pt));
      return { fondo: P.fondo, html: `<div class="ra ra-m ra-sfondo ${k}-n" style="right:-70px;top:${H - (basso ? 800 : 1020)}px;font-size:${basso ? 1000 : 1250}px;line-height:0.8;color:${P.fantasma[0]};">${n}</div>` + te.html + te.testo(te.yx) + s.voci.map((v, j) => `<div class="ra ${k}-c${j}" style="left:${X + (j % 2 ? sf : 0)}px;top:${g.y(j)}px;width:${lw}px;height:${g.h}px;border-radius:30px;background:${cf};box-shadow:0 26px 50px ${co};"><div class="ra ra-m ra-f" style="left:40px;top:0;height:100%;font-size:${num}px;color:${cn};">${j + 1}</div>` +
        `<div class="ra ra-m ra-f" style="left:180px;top:0;width:${lw - 220}px;height:100%;font-size:${corpo}px;line-height:1.12;color:${ct};"><span class="ra-b">${esc(v)}</span></div></div>`).join(''),
        anima: t0 => { entraTesta(k, t0); ft(`.${k}-n`, { y: 160, z: -260 }, { y: -40, z: -260, duration: R.PUNTO + 0.3, ease: 'none' }, a - 0.1);
          for (let j = 0; j < n; j++) { const t = a + 0.05 + j * passo; ft(`.${k}-c${j}`, { z: 760, y: 1000, rotation: giro[j], rotationX: 34 }, { z: 0, y: 0, rotation: posa[j], rotationX: 0, duration: 0.5, ease: 'power3.out' }, t); evento(t + 0.12, 'messaggio');
            for (let q = 0; q < j; q++) to(`.${k}-c${q}`, { z: -30, duration: 0.07, yoyo: true, repeat: 1 }, t + 0.3); } } }; },
    // ogni riga dice chi puo farla; in alto il conto di quelle nostre
    conto: (s, i, k, P) => { const n = s.voci.length, te = zona(i, k, P, s, true), si = v => s.vuoto ? v[1] !== s.vuoto : v[1] === s.nostro, mie = s.voci.filter(si).length, hn = basso ? 210 : 230, fz = hn + 10, g = griglia(n, te.a + hn + 14, te.b, 14, 210), a = ora(i), we = Math.round(L * 0.45);
      const f1 = Math.min(...s.voci.map(v => misura(v[0], L - we - 60, 62, 40, 'm', 1).pt)), f2 = Math.min(...s.voci.map(v => misura(v[1], we - 104, 58, 40, 'm', 1).pt)), y3 = te.giu ? te.yx : g.fine + 22;
      const ic = m => !m && s.vuoto === undefined ? '' : m ? '<svg width="50" height="50" viewBox="0 0 52 52" fill="none" stroke="#fff" stroke-width="9" stroke-linecap="round" stroke-linejoin="round"><path d="M8 28l13 13 24-30"/></svg>' : '<svg width="42" height="42" viewBox="0 0 42 42" fill="none" stroke="#fff" stroke-width="9" stroke-linecap="round"><path d="M8 8l26 26M34 8L8 34"/></svg>';
      return { fondo: P.fondo, html: `<div class="ra ${k}-g" style="left:0;top:0;width:${W}px;height:${H}px;opacity:0.6;">${simbolo(sim, te.giu ? 330 : 760, H - 300, 900, ...P.fantasma, k + '-gs')}</div>` + te.html +
        `<div class="ra ra-m ra-f ${k}-n" style="left:${X - 6}px;top:${te.a}px;height:${hn}px;font-size:${fz}px;line-height:0.9;color:${P.num};white-space:nowrap;align-items:baseline;"><span style="position:relative;display:inline-block;width:0.66em;"><i class="${k}-n0" style="position:relative;display:inline-block;font-style:normal;">0</i>${Array.from({ length: mie }, (x, q) => `<i class="${k}-n${q + 1}" style="position:absolute;left:0;top:0;font-style:normal;opacity:0;">${q + 1}</i>`).join('')}</span><span class="${k}-su" style="display:inline-block;margin-left:24px;font-size:${Math.round(fz * 0.56)}px;color:${P.tit};">su ${n}</span></div>` +
        s.voci.map((v, j) => { const mio = si(v); return `<div class="ra ${k}-c${j}" style="left:${X}px;top:${g.y(j)}px;width:${L}px;height:${g.h}px;border-radius:26px;background:${NOTTE2};box-shadow:inset 0 0 0 3px rgba(201,169,98,0.4),0 20px 40px rgba(0,0,0,0.4);"><div class="ra ra-m ra-f" style="left:36px;top:0;height:100%;font-size:${f1}px;color:${AVORIO};white-space:nowrap;">${esc(v[0])}</div>` +
          `<div class="ra ra-m ra-f ${k}-e${j}" style="right:0;top:0;width:${we}px;height:${g.h}px;border-radius:26px;background:${mio ? OK : s.vuoto === undefined ? '#4C5B74' : KO};color:#fff;font-size:${f2}px;justify-content:center;gap:18px;white-space:nowrap;opacity:0;">${ic(mio)}${esc(v[1])}</div></div>`; }).join('') +
        te.testo(y3),
        anima: t0 => { const pp = Math.min(p, (R.PUNTO - 2.3) / n); ft(`.${k}-t`, { opacity: 0, y: 60 }, { opacity: 1, y: 0, duration: 0.36, ease: 'power3.out' }, t0); ft(`.${k}-n`, { opacity: 0, y: 70 }, { opacity: 1, y: 0, duration: 0.36, ease: 'power3.out' }, t0 + 0.4);   // prima la domanda, poi il numero
          ft(`.${k}-es`, { opacity: 0 }, { opacity: 1, duration: 0.3 }, t0 + 0.3); ft(`.${k}-g`, { x: 160, y: 90 }, { x: -40, y: -30, duration: R.PUNTO + 0.5, ease: 'none' }, a - 0.3); let fatte = 0;
          for (let j = 0; j < n; j++) { ft(`.${k}-c${j}`, { opacity: 0, y: 50 }, { opacity: 1, y: 0, duration: 0.36, ease: 'power3.out' }, t0 + 0.14 + j * 0.07); const t = a + 0.85 + j * pp, mio = si(s.voci[j]); ft(`.${k}-e${j}`, { opacity: 0, x: 90 }, { opacity: 1, x: 0, duration: 0.26, ease: 'back.out(1.6)' }, t); evento(t + 0.03, mio ? 'conferma' : s.vuoto === undefined ? 'messaggio' : 'errore');
            if (mio) { to(`.${k}-n${fatte}`, { opacity: 0, y: -90, duration: 0.16, ease: 'power2.in' }, t); fatte++; ft(`.${k}-n${fatte}`, { opacity: 0, y: 110 }, { opacity: 1, y: 0, duration: 0.32, ease: 'back.out(1.8)' }, t + 0.1); if (fatte === 1) to(`.${k}-su`, { x: -Math.round(fz * 0.2), duration: 0.3, ease: 'power2.out' }, t + 0.05); else if (fatte === 2) to(`.${k}-su`, { x: 0, duration: 0.3, ease: 'power2.out' }, t + 0.05); } }
          ft(`.${k}-x`, { opacity: 0, y: 26 }, { opacity: 1, y: 0, duration: 0.36, ease: 'power2.out' }, te.giu ? t0 + 0.15 : a + 0.85 + (n - 1) * pp); } }; },
    // la prima cosa si spunta e apre il simbolo, che sta accanto; le altre due restano da fare: tocca a chi guarda
    lista: (s, i, k, P) => { const n = 3, te = zona(i, k, P, s), kw = basso ? 190 : 216, Lr = SOLO_COPERTINA.has(sim) ? L : L - kw - 34, g = griglia(n, te.a + 4, te.b - 4, 0, 270, te.giu), a = ora(i), q = Math.min(118, g.h - 60), xt = q + 34, lt = Lr - xt - 4, ks = k + '-sim', ky = sim !== 'lucchetto' ? r2(g.y(0) + g.h / 2 + kw * 0.255) : r2((g.y(0) + g.fine) / 2 + kw * 0.255);
      const f1 = Math.min(Math.floor((g.h - 34) / 1.72), ...s.righe.map(r => misura(r[0], lt, 104, 50, 'm', 1).pt)), f2 = Math.max(40, Math.min(Math.round(f1 * 0.66), ...s.righe.map(r => Math.min(...r.slice(1).map(v => misura(v, lt, 58, 40, 'm', 1).pt))))), yy = (g.h - f1 * 1.06 - 6 - f2 * 1.06) / 2 + 2, chiaro = scuro || P.logo === false && P.tit === AVORIO;
      return { fondo: P.fondo, html: te.html + te.testo(te.yx) + s.righe.map((r, j) => `<div class="ra ${k}-r${j}" style="left:${X}px;top:${g.y(j)}px;width:${Lr}px;height:${g.h}px;border-top:4px solid ${P.filo};"><svg class="ra" style="left:0;top:${r2((g.h - q) / 2 - 2)}px;overflow:visible;" width="${q}" height="${q}" viewBox="0 0 160 160"><rect class="${k}-o${j}" x="7" y="7" width="146" height="146" rx="32" fill="${P.casella}" stroke="${P.acc}" stroke-width="10"/>` + (j ? '' : `<rect class="${k}-q0" x="2" y="2" width="156" height="156" rx="36" fill="${OK}" opacity="0"/><path class="${k}-s0" d="M42 84l28 28 50-62" fill="none" stroke="#fff" stroke-width="18" stroke-linecap="round" stroke-linejoin="round" stroke-dasharray="130" stroke-dashoffset="130" opacity="0"/>`) + '</svg>' +
        `<div class="ra ra-m" style="left:${xt}px;top:${r2(yy)}px;font-size:${f1}px;color:${P.tit};white-space:nowrap;">${esc(r[0])}</div><div class="ra ra-m ${k}-d${j}" style="left:${xt + 2}px;top:${r2(yy + f1 * 1.06 + 6)}px;font-size:${f2}px;white-space:nowrap;color:${P.acc};">${esc(r[1])}</div>` + (j ? '' : `<div class="ra ra-m ${k}-f0" style="left:${xt + 2}px;top:${r2(yy + f1 * 1.06 + 6)}px;font-size:${f2}px;white-space:nowrap;color:${P.buono};opacity:0;">${esc(r[2])}</div>`) + '</div>').join('') + (SOLO_COPERTINA.has(sim) ? '' : simbolo(sim, r2(X + L - kw / 2 - 4), ky, kw, chiaro ? blu.s1 : P.s1, chiaro ? blu.s2 : P.s2, ORO, ks)),
        anima: t0 => { const t = a + 1.25, ta = sim === 'presa' ? t - 0.25 : t + 0.42; entraTesta(k, t0 - 0.1); if (!SOLO_COPERTINA.has(sim)) ft(`.${ks}`, { opacity: 0, x: 120 }, { opacity: 1, x: 0, duration: 0.4, ease: 'power3.out' }, t0 + 0.25);
          for (let j = 0; j < n; j++) ft(`.${k}-r${j}`, { opacity: 0, y: 60 }, { opacity: 1, y: 0, duration: 0.4, ease: 'power3.out' }, t0 + 0.05 + j * 0.12);
          evento(t, 'conferma'); ft(`.${k}-q0`, { opacity: 0, scale: 0.5, transformOrigin: '50% 50%' }, { opacity: 1, scale: 1, duration: 0.22, ease: 'back.out(2)' }, t); to(`.${k}-s0`, { opacity: 1, duration: 0.02 }, t + 0.07); to(`.${k}-s0`, { strokeDashoffset: 0, duration: 0.22, ease: 'power2.out' }, t + 0.08);
          to(`.${k}-d0`, { opacity: 0, y: -26, duration: 0.12, ease: 'power2.in' }, t); ft(`.${k}-f0`, { opacity: 0, y: 30 }, { opacity: 1, y: 0, duration: 0.24, ease: 'back.out(1.6)' }, t + 0.12);
          if (SOLO_COPERTINA.has(sim)) { /* niente simbolo */ } else if (sim === 'lucchetto') to(`.${ks}-arco`, { y: -34, duration: 0.22, ease: 'back.out(2.5)' }, ta); else { to(`.${ks}-ch`, { opacity: 0, duration: 0.12 }, ta); to(`.${ks}-ap`, { opacity: 1, duration: 0.12 }, ta + 0.1); } if (!SOLO_COPERTINA.has(sim)) to(`.${ks}`, { scale: 1.1, transformOrigin: '50% 60%', duration: 0.12, yoyo: true, repeat: 1 }, ta); evento(ta, 'spostamento');
          [1, 2].forEach(j => { const w = ta + 0.25 + j * Math.max(p, 0.45); to(`.${k}-o${j}`, { scale: 1.14, transformOrigin: '50% 50%', duration: 0.16, yoyo: true, repeat: 1 }, w); to(`.${k}-d${j}`, { x: 14, duration: 0.16, yoyo: true, repeat: 1 }, w); evento(w, 'messaggio'); }); } }; },
    // quello che si dice di solito, sbarrato, e sotto quello che serve davvero
    errore: (s, i, k, P) => { const te = zona(i, k, P, s), a = ora(i), no = s.nota ? misura(s.nota, L, 48, 40, 'm', 1) : null, hn = no ? no.n > 1 ? 118 : 74 : 0, h = Math.min(860, te.b - te.a), y0 = te.giu ? te.b - h : te.a, h1 = Math.round((h - hn - 26) * 0.42), h2 = h - hn - 26 - h1, lw = L - 170, m1 = misura(s.sbagliato, lw, 84, 46, 'm', 2), m2 = misura(s.giusto, lw, 104, 50, 'm', h2 > 300 ? 3 : 2);
      const riga = (c, y, hh, bordo, segno, dentro) => `<div class="ra ${k}-${c}" style="left:${X}px;top:${r2(y)}px;width:${L}px;height:${hh}px;border-radius:30px;background:${AVORIO};box-shadow:inset 0 0 0 5px ${bordo},0 26px 50px rgba(4,8,18,0.35);"><svg class="ra ${k}-${c}s" style="left:36px;top:${r2(hh / 2 - 37)}px;" width="74" height="74" viewBox="0 0 74 74"><circle cx="37" cy="37" r="37" fill="${bordo}"/><path d="${segno}" fill="none" stroke="#fff" stroke-width="9" stroke-linecap="round" stroke-linejoin="round"/></svg>${dentro}</div>`;
      const testo = (v, pt, hh, col, st) => `<div class="ra ra-m ra-f" style="left:138px;top:0;width:${lw}px;height:${hh}px;font-size:${pt}px;line-height:1.1;color:${col};"><span class="ra-b"><span class="${st ? 'ra-sfondo ' + k + '-sb' : ''}" style="${st || ''}">${esc(v)}</span></span></div>`;
      return { fondo: P.fondo, html: te.html + te.testo(te.yx) + riga('c0', y0, h1, KO, 'M24 24l26 26M50 24L24 50', testo(s.sbagliato, m1.pt, h1, GRIGIO) + testo(s.sbagliato, m1.pt, h1, 'transparent', `background:linear-gradient(${KO},${KO}) 0 56% / 0% 9px no-repeat;`)) + riga('c1', y0 + h1 + 26, h2, OK, 'M20 38l12 12 22-26', testo(s.giusto, m2.pt, h2, NOTTE)) +
        (s.nota ? `<div class="ra ra-m ra-f ${k}-no" style="left:${X}px;top:${r2(y0 + h - hn + 8)}px;height:${hn - 8}px;width:${L}px;font-size:${no.pt}px;line-height:1.1;${no.n > 1 ? '' : 'white-space:nowrap;'}color:${P.acc};"><span class="ra-b">${esc(s.nota)}</span></div>` : ''),
        anima: t0 => { entraTesta(k, t0); const t = a + 1.15, v = r2(t + 0.7); ft(`.${k}-c0`, { opacity: 0, x: -260, rotation: -3 }, { opacity: 1, x: 0, rotation: -1, duration: 0.42, ease: 'power3.out' }, t0 + 0.15); ft(`.${k}-c0s`, { scale: 0, transformOrigin: '50% 50%' }, { scale: 1, duration: 0.24, ease: 'back.out(2.4)' }, t);
          to(`.${k}-sb`, { backgroundSize: '100% 9px', duration: 0.4, ease: 'power2.inOut' }, t); evento(t + 0.05, 'errore'); to(`.${k}-c0`, { scale: 0.96, opacity: 0.82, duration: 0.3 }, v - 0.1);
          ft(`.${k}-c1`, { opacity: 0, y: 260, rotation: 2.5 }, { opacity: 1, y: 0, rotation: 0, duration: 0.44, ease: 'back.out(1.3)' }, v); ft(`.${k}-c1s`, { scale: 0, transformOrigin: '50% 50%' }, { scale: 1, duration: 0.26, ease: 'back.out(2.4)' }, v + 0.3); evento(v + 0.33, 'conferma'); if (s.nota) ft(`.${k}-no`, { opacity: 0, y: 24 }, { opacity: 1, y: 0, duration: 0.3, ease: 'power2.out' }, v + 0.6); } }; },
    // la scheda prodotto si completa: ogni dato arriva dalla sua fonte e il capo, da contorno, prende colore
    pagina: (s, i, k, P) => { const te = zona(i, k, P, s), a = ora(i), hz = Math.min(te.b - te.a, 860), y0 = r2(te.giu ? te.b - hz : te.a), bar = 54, hr = Math.min(132, Math.floor((hz - bar - 40) * 0.2)), hf = hz - bar - 3 * hr - 24, wf = Math.min(300, Math.round(hf * 0.9)), li = L - 72, b = rc.oggetto, wv = li - wf - 40;
      const nm = misura(b.valore, wv, 120, 56, 'm', 1).pt, es = misura(rc.blocco.esito, wv, 54, 40, 'm', 2), ff = Math.min(...s.campi.map(v => misura(v[2], 272, 50, 40, 'm', 1).pt)), wt = Math.max(...s.campi.map(v => largo(v[2], ff, 'm'))) + 44, xv = 208, fc = Math.min(...s.campi.map(v => misura(v[1], li - xv - wt - 12, 54, 40, 'm', 1).pt));
      const capo = (f, c, o) => { const u = c === 'vuoto', l = u ? NOTTE2 : '#B9C6DC'; return `<g class="${k}-${c}" opacity="${o}" fill="none" stroke-linejoin="round" stroke-linecap="round"><path d="${CAPO}" fill="${f}" stroke="${NOTTE2}" stroke-width="4" ${u ? 'stroke-dasharray="8 7"' : ''}/><path d="${REVERS}" stroke="${l}" stroke-width="3"/><path d="${BOTTONI}" stroke="${l}" stroke-width="6"/></g>`; };
      return { fondo: P.fondo, html: te.html + te.testo(te.yx) + `<div class="ra ${k}-pag" style="left:${X}px;top:${y0}px;width:${L}px;height:${hz}px;border-radius:30px;background:#FFFCF5;box-shadow:0 30px 60px rgba(0,0,0,0.38);overflow:hidden;"><div class="ra" style="left:0;top:0;width:100%;height:${bar}px;background:${NOTTE2};"></div>` + [0, 1, 2].map(j => `<div class="ra" style="left:${34 + j * 34}px;top:17px;width:20px;height:20px;border-radius:50%;background:${ORO};opacity:${1 - j * 0.28};"></div>`).join('') +
        `<div class="ra" style="left:36px;top:${bar + 24}px;width:${wf}px;height:${hf - 24}px;border-radius:20px;background:#EFE4CB;"></div><svg class="ra" style="left:36px;top:${bar + 24}px;" width="${wf}" height="${hf - 24}" viewBox="24 18 152 142">${capo('none', 'vuoto', 1)}${capo('#2B4272', 'pieno', 0)}</svg>` +
        `<div class="ra ra-m" style="left:${36 + wf + 40}px;top:${r2(bar + 24 + (hf - 24) / 2 - nm * 0.98)}px;font-size:${nm}px;line-height:1;white-space:nowrap;color:${NOTTE};">${esc(b.valore)}</div><div class="ra ra-m ${k}-manca" style="left:${36 + wf + 40}px;top:${r2(bar + 24 + (hf - 24) / 2 + 22)}px;width:${wv}px;font-size:${es.pt}px;color:${KO};">${esc(rc.blocco.esito)}</div>` +
        `<svg class="ra ${k}-visto" style="left:${36 + wf + 40}px;top:${r2(bar + 24 + (hf - 24) / 2 + 18)}px;opacity:0;" width="84" height="84" viewBox="0 0 84 84"><circle cx="42" cy="42" r="40" fill="${OK}"/><path d="M24 43l13 13 23-28" fill="none" stroke="#fff" stroke-width="9" stroke-linecap="round" stroke-linejoin="round"/></svg>` +
        s.campi.map((v, j) => { const y = bar + hf + 12 + j * hr; return `<div class="ra" style="left:36px;top:${y}px;width:${li}px;height:${hr}px;border-top:3px solid rgba(138,106,31,0.3);"><div class="ra ra-i ra-f" style="left:0;top:0;height:100%;font-size:${Math.min(...s.campi.map(v => misura(v[0], xv - 6, 48, 40, 'i', 1).pt))}px;color:${GRIGIO};white-space:nowrap;">${esc(v[0])}</div><div class="ra ${k}-b${j}" style="left:${xv}px;top:${r2(hr / 2 - 9)}px;width:170px;height:18px;border-radius:9px;background:${j ? '#DDD2B8' : KO};"></div>` +
          `<div class="ra ra-m ra-f ${k}-v${j}" style="left:${xv}px;top:0;height:100%;font-size:${fc}px;color:${NOTTE};white-space:nowrap;opacity:0;">${esc(v[1])}</div><div class="ra ra-m ra-f ${k}-e${j}" style="right:0;top:${r2(hr * 0.14)}px;height:${r2(hr * 0.72)}px;padding:0 20px;border-radius:20px;background:${NOTTE2};color:${AVORIO};font-size:${ff}px;white-space:nowrap;opacity:0;">${esc(v[2])}</div></div>`; }).join('') + '</div>',
        anima: t0 => { const pp = Math.min(p * 1.5, (R.PUNTO - 2.1) / 3); entraTesta(k, t0); ft(`.${k}-pag`, { opacity: 0, y: 220, rotationX: 24 }, { opacity: 1, y: 0, rotationX: 0, duration: 0.5, ease: 'power3.out' }, t0 + 0.05);
          for (let j = 0; j < 3; j++) { const t = a + 1 + j * pp; ft(`.${k}-e${j}`, { opacity: 0, x: 200 }, { opacity: 1, x: 0, duration: 0.3, ease: 'back.out(1.4)' }, t); to(`.${k}-b${j}`, { opacity: 0, duration: 0.1 }, t + 0.16); ft(`.${k}-v${j}`, { opacity: 0, x: 60 }, { opacity: 1, x: 0, duration: 0.24, ease: 'power3.out' }, t + 0.2); evento(t + 0.2, 'conferma');
            if (!j) { to(`.${k}-pieno`, { opacity: 1, duration: 0.3 }, t + 0.24); to(`.${k}-manca`, { opacity: 0, x: 40, duration: 0.2, ease: 'power2.in' }, t + 0.24); } }
          ft(`.${k}-visto`, { opacity: 0, scale: 0.4, transformOrigin: '50% 50%' }, { opacity: 1, scale: 1, duration: 0.3, ease: 'back.out(2.2)' }, a + 1.35 + 2 * pp); } }; }
  };

  // 2) i tre punti. Il pezzo che esce decide il passaggio: richieste affonda, la lista si apre in due, dopo il conto la scena nuova sale da sotto
  const camera = 'perspective:1500px;perspective-origin:50% 42%;', esce = ST.uscite;
  const quote = [9]; esce.forEach((e, i) => quote.push(quote[i] + (e === 'sale' || e === 'lato' ? 1 : -1)));   // chi sale sta sopra, chi affonda o si apre lascia vedere la scena sotto
  rc.punti.forEach((s, i) => { const k = 'p' + i, a = ora(i), b = ora(i + 1), prima = i ? esce[i - 1] : 'passa', P = PAL[ST.fondi[i]], D = DIS[s.pezzo](s, i, k, P), vela = ST.fondi[i] === 'oro' ? ombra : '', sotto = s.pezzo === 'lista', corpo = pieno(D.fondo, `${sotto ? vela : ''}<div class="ra ra-3 ${k}-cam" style="left:0;top:0;width:${W}px;height:${H}px;${camera}">${D.html}</div>${sotto ? '' : vela}`, k + '-fo');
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
  // la camera esce dal foro oro: la scena nuova si apre a cerchio dentro l oro, che resta un anello; solo se il primo punto non e gia oro
  if (ST.fondi[0] !== 'oro') { clip('s-raoro', R.COP - 0.02, R.COP + 0.4, pieno(`background:${ORO};`, '', 'velo-oro'), 8, 8); ft('.p0-w', { clipPath: 'circle(0px at 50% 50%)' }, { clipPath: 'circle(1300px at 50% 50%)', duration: 0.22, ease: 'none' }, R.COP - 0.04); }

  // 3) arrivo: cade dall alto sul blu, scorre da sinistra sull avorio, si posa davanti e prende il timbro sull oro
  const PA = PAL[FONDO_ARRIVO[ST.arrivo]], AR = ST.arrivo, bk = X === 72 ? xs : xb, st = misura(d.chiusuraTitolo, L, basso ? 90 : 100, 64, 'm', 3), sx = misura(d.chiusuraTesto, L, 50, TESTO, 'i', 2), hT = st.n * st.pt * 1.06, hX = sx.n * sx.pt * 1.3, ult = esce[2];
  const ya = AR === 'scorre' ? Y0 + 96 + hT + 20 + hX + 50 : Y0 + (PA.logo ? basso ? 92 : 116 : 10), YC = AR === 'scorre' || elenco ? Y0 + 96 : ya + hb + 56;
  // elenco: la scheda del prodotto diventa la scheda da salvare, una riga per verifica; le spunte arrivano una alla volta, le righe stanno ferme
  const el0 = Y0 + 96 + hT + 20 + hX + 34, elN = elenco ? elenco.length : 0, elH = Math.min(148, Math.floor((Y1 - 112 - 40 - el0 - 54) / (elN || 1))), elQ = Math.min(62, elH - 44), elF = elenco ? Math.min(...elenco.map(v => misura(v, L - 28 - elQ - 18 - (basso ? 10 : 26), 62, 40, 'm', 1).pt)) : 0;
  const yp = elenco ? el0 + 54 + elN * elH + 40 : AR === 'scorre' ? ya + hb + 50 : YC + hT + 24 + hX + 36;
  const scheda = !elenco ? '' : `<div class="ra k-el" style="left:${X}px;top:${r2(el0)}px;width:${L}px;height:${54 + elN * elH}px;border-radius:30px;background:#FFFCF5;box-shadow:0 30px 60px rgba(40,26,0,0.3);overflow:hidden;"><div class="ra" style="left:0;top:0;width:100%;height:54px;background:${NOTTE2};"></div>` + [0, 1, 2].map(j => `<div class="ra" style="left:${34 + j * 34}px;top:17px;width:20px;height:20px;border-radius:50%;background:${ORO};opacity:${1 - j * 0.28};"></div>`).join('') +
    elenco.map((v, j) => `<div class="ra" style="left:28px;top:${54 + j * elH}px;width:${L - 56}px;height:${elH}px;${j ? 'border-top:3px solid rgba(138,106,31,0.3);' : ''}"><svg class="ra" style="left:0;top:${r2((elH - elQ) / 2)}px;overflow:visible;" width="${elQ}" height="${elQ}" viewBox="0 0 160 160"><rect x="7" y="7" width="146" height="146" rx="32" fill="#FFFCF5" stroke="${SCURO}" stroke-width="11"/><rect class="k-eq${j}" x="2" y="2" width="156" height="156" rx="36" fill="${OK}" opacity="0"/><path class="k-es${j}" d="M42 84l28 28 50-62" fill="none" stroke="#fff" stroke-width="19" stroke-linecap="round" stroke-linejoin="round" stroke-dasharray="130" stroke-dashoffset="130" opacity="0"/></svg><div class="ra ra-m ra-f" style="left:${elQ + 18}px;top:0;height:100%;font-size:${elF}px;color:${NOTTE};white-space:nowrap;">${esc(v)}</div></div>`).join('') + '</div>';
  const sfondo = elenco ? FONDO_ARRIVO[AR] === 'oro' ? ombra : ombraBlu : AR === 'cade' ? `${colonna(ya + hb / 2)}<div class="ra k-arc" style="left:${W / 2 - 1300}px;top:${Math.min(H - 90, Math.max(Y1 + 60, H - 360))}px;width:2600px;height:2600px;border-radius:50%;background:linear-gradient(180deg,#E3C987 0%,${ORO} 8%,#A98A45 20%);box-shadow:0 0 160px rgba(201,169,98,0.5);overflow:hidden;">${velo('74,54,8', `left:${1300 - W / 2}px;top:${Y1 - Math.min(H - 90, Math.max(Y1 + 60, H - 360))}px;`)}</div>`
    : AR === 'scorre' ? [0, 1].map(j => `<div class="ra k-riga" style="left:0;top:${r2(ya + 70 + j * (hb - 150))}px;width:${W}px;height:10px;background:${ORO};transform-origin:0% 50%;"></div>`).join('') : ombra;
  const timbro = AR === 'timbro' && !elenco ? `<svg class="ra k-tim" style="left:${bk + wb - 212}px;top:${r2(ya + hb - 178)}px;" width="190" height="190" viewBox="0 0 190 190"><circle cx="95" cy="95" r="88" fill="${OK}"/><circle cx="95" cy="95" r="74" fill="none" stroke="#fff" stroke-width="5" opacity="0.75"/><path d="M58 98l26 26 48-60" fill="none" stroke="#fff" stroke-width="17" stroke-linecap="round" stroke-linejoin="round"/></svg>` : '';
  clip('s-ra4', C0 - 0.3, R.FINE + 0.6, `<div class="ra k-w" style="left:0;top:0;width:${W}px;height:${H}px;">${pieno(PA.fondo)}${sfondo}${elenco ? scheda : biglietto('k-b', bk, ya, rc.arrivo.esito, OK, AR === 'timbro' ? { libero: 270 } : null)}${timbro}${logo('k', PA)}` +
    `<div class="ra" style="left:${X}px;top:${r2(YC)}px;width:${L}px;height:${r2(hT + 20 + hX)}px;display:flex;flex-direction:column;justify-content:center;gap:20px;"><div class="ra ra-m ra-b k-t" style="position:relative;font-size:${st.pt}px;color:${PA.tit};">${esc(d.chiusuraTitolo)}</div><div class="ra ra-i ra-b k-x" style="position:relative;font-size:${sx.pt}px;color:${PA.testo};">${unito(d.chiusuraTesto)}</div></div>` +
    `<div class="ra ra-m ra-f k-p" style="left:${X}px;top:${r2(yp)}px;height:112px;padding:0 54px;border-radius:56px;white-space:nowrap;background:${AR === 'cade' || scuro && AR === 'scorre' ? ORO : NOTTE};color:${AR === 'cade' || scuro && AR === 'scorre' ? NOTTE : AVORIO};font-size:50px;">${esc(invito)}</div></div>`, quote[3], 5);
  if (ult === 'sale') ft('.k-w', { y: H + 100 }, { y: 0, duration: 0.5, ease: 'power3.out' }, C0 - 0.12); if (ult === 'lato') ft('.k-w', { x: W + 40 }, { x: 0, duration: 0.5, ease: 'power3.inOut' }, C0 - 0.2);
  if (elenco) { ft('.k-el', { x: -W - 60 }, { x: 0, duration: 0.5, ease: 'power3.out' }, C0 + 0.05);
    elenco.forEach((v, j) => { const t = C0 + (j + 2) * p * 1.5; ft('.k-eq' + j, { opacity: 0, scale: 0.5, transformOrigin: '50% 50%' }, { opacity: 1, scale: 1, duration: 0.22, ease: 'back.out(2)' }, t); to('.k-es' + j, { opacity: 1, duration: 0.02 }, t + 0.07); to('.k-es' + j, { strokeDashoffset: 0, duration: 0.22, ease: 'power2.out' }, t + 0.08); evento(t, 'conferma'); }); }
  if (elenco) { /* la scheda ha gia i suoi movimenti */ } else if (AR === 'cade') { ft('.k-b', { y: -H * 0.5, rotation: -5 }, { y: 0, rotation: 0, duration: 0.55, ease: 'power3.out' }, C0 + 0.1); ft('.k-arc', { y: 420 }, { y: 0, duration: 0.7, ease: 'power3.out' }, C0 + 0.6); }
  if (AR === 'scorre' && !elenco) { ft('.k-riga', { scaleX: 0 }, { scaleX: 1, duration: 0.4, ease: 'power2.out' }, C0 + 0.05); ft('.k-b', { x: -W - 60 }, { x: 0, duration: 0.55, ease: 'power3.out' }, C0 + 0.15); }
  if (AR === 'timbro' && !elenco) { ft('.k-b', { scale: 1.7, opacity: 0, rotation: 5 }, { scale: 1, opacity: 1, rotation: 0, duration: 0.5, ease: 'power3.out' }, C0 + 0.1); ft('.k-tim', { scale: 2.6, opacity: 0, rotation: 24, transformOrigin: '50% 50%' }, { scale: 1, opacity: 1, rotation: -10, duration: 0.24, ease: 'power3.in' }, C0 + 0.62); }
  if (!elenco) { to('.k-b-via', { opacity: 0, duration: 0.1 }, C0 + 0.68); ft('.k-b-fine', { opacity: 0, scale: 1.5, transformOrigin: '0% 50%' }, { opacity: 1, scale: 1, duration: 0.28, ease: 'back.out(2)' }, C0 + 0.72); evento(C0 + 0.74, 'conferma'); }
  ft('.k-t', { opacity: 0, y: 80 }, { opacity: 1, y: 0, duration: 0.42, ease: 'power3.out' }, C0 + 0.25); ft('.k-x', { opacity: 0, y: 40 }, { opacity: 1, y: 0, duration: 0.4, ease: 'power3.out' }, C0 + 0.5); ft('.k-p', { opacity: 0, scale: 0.8 }, { opacity: 1, scale: 1, duration: 0.4, ease: 'back.out(1.8)' }, C0 + 0.8);
  // dopo l arrivo la camera continua ad avanzare piano, come nei punti: il cartello finale non resta mai fermo
  ft('.k-w', { scale: 1 }, { scale: 1.03, transformOrigin: '50% 42%', duration: r2(R.FINE - C0 - 0.4), ease: 'none' }, C0 + 0.8);
  if (PA.logo) ft('.k-logo', { opacity: 0 }, { opacity: 1, duration: 0.3 }, C0 + 0.75);   // dopo che il biglietto si e fermato: non gli passa mai sopra

  finale(el, tl, T, R.FINE, R.DUR, R.BATTITO, R.DUR - ANELLO - 0.34); el[el.length - 1] = el[el.length - 1].replace('z-index:4;', 'z-index:20;');
  const ar = r2(R.DUR - ANELLO); clip('s-rit', ar, R.DUR, copertina('rit'), 12, 6); to('#fine-velo', { opacity: 0, duration: ANELLO, ease: 'power1.inOut' }, ar);
  return { el, tl, dur: R.DUR, T };
}

const TESTI = ['titolo', 'occhiello', 'punti', 'chiusuraTitolo', 'chiusuraTesto'];
/**
 * Dati con i testi del racconto (racconto.testi) al posto di quelli del carosello, che restano intatti per la storia e per il reel di sempre se il
 * racconto si scarta. Senza racconto.testi i dati sono gli stessi.
 */
function conTesti(d) {
  const x = d && d.racconto && d.racconto.testi, o = Object.assign({}, d);
  if (x && typeof x === 'object') TESTI.forEach(k => { if (x[k] !== undefined) o[k] = x[k]; });
  return o;
}

const continuo = require('./continuo.js')({ esc, misura, simbolo });

const storia = require('./storia.js')({ esc, misura, simbolo });

module.exports = { storia, conTesti, copertinaMs, reel, controlla, css, PEZZI, SIMBOLI, SCELTE, STILE0, somiglianza, troppoSimile, scegliStile };
