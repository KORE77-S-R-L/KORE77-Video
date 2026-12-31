/**
 * Schede dei video lunghi al livello di "Sito lento" (28/12): stesso contratto del copione (valori, titolo, capitolo, colonne, schema, sequenza, elenco,
 * tabella, finale), disegno nuovo a tutto schermo. Le usa montaggio.js quando i dati hanno la regia; senza, il video resta quello di sempre.
 * Ogni scheda e piena dal primo fotogramma e ha qualcosa che accade fino all ultimo, detto dalla voce: la voce nominata si accende, le cifre girano
 * fino al valore, il cursore apre la voce, il percorso avanza, i dati corrono dalla fonte ai canali. Niente oscillazioni messe per riempire.
 * Le righe si spezzano con le misure vere del font (larghezza.js): un testo che non ci sta riporta la scena al disegno di sempre, mai un taglio.
 * Meccaniche adattate dal catalogo HyperFrames (Apache-2.0): number-wheel, cursor-zoom-follow, marker-checklist-card; stacchi: cut-the-curve verso sinistra.
 *   node lungo/schede.js --prova
 */
'use strict';
const path = require('path');
const { larghezza } = require('./larghezza.js');
const FONT = n => path.join(__dirname, '..', 'video', 'font', n);
const MX = FONT('Montserrat-ExtraBold.otf'), IB = FONT('Inter-Bold.otf');
const K = { notte: '#0F172A', carta: '#FFFCF5', avorio: '#F6EEDD', sabbia: '#EFE4CC', riga: '#DDD2B8', oro: '#C9A962', oroScuro: '#8A6A1F', testo: '#1B2536', tenue: '#56616E', ko: '#B23A2A', ok: '#2F7345', scuro: '#1B2944', chiaro: '#D5DCE7' };
const MARGINI = { x0: 110, x1: 1810, y0: 64, y1: 926 };   // sotto i 926 px YouTube mette i sottotitoli
const r2 = x => Math.round(x * 100) / 100;
const esc = s => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
const nudo = s => String(s).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
class NonCiSta extends Error {}

/** Testo su al massimo n righe larghe w, dal corpo max al min: { px, righe }. Se non ci sta: errore, mai un testo tagliato. */
function adatta(s, w, max, min, n, font) {
  const p = String(s || '').trim().split(/\s+/);
  for (let px = max; px >= min; px -= 2) {
    const righe = []; let r = '';
    for (const x of p) { const q = r ? r + ' ' + x : x; if (larghezza(q, px, font) <= w) r = q; else { if (r) righe.push(r); r = x; } }
    righe.push(r);
    if (righe.length > n || righe.some(x => larghezza(x, px, font) > w)) continue;
    // ultima riga con una parola sola: si riequilibra se si puo
    if (righe.length > 1 && !righe[righe.length - 1].includes(' ')) { const su = righe[righe.length - 2].split(' '); if (su.length > 2) { const u = su.pop() + ' ' + righe[righe.length - 1]; if (larghezza(u, px, font) <= w) { righe[righe.length - 2] = su.join(' '); righe[righe.length - 1] = u; } } }
    return { px, righe };
  }
  throw new NonCiSta(String(s).slice(0, 60));
}
/** Stesso corpo per voci sorelle: il piu piccolo fra quelli che servono. */
const insieme = (l, w, max, min, n, font) => { const px = Math.min(...l.map(s => adatta(s, w, max, min, n, font).px)); return l.map(s => adatta(s, w, px, min, n, font)); };
const testo = (a, stile, extra) => `<div class="ab ${stile}" style="font-size:${a.px}px;white-space:nowrap;${extra || ''}">${a.righe.map(esc).join('<br>')}</div>`;

// icone a tratto, disegnate qui (24x24): scelte dalle parole della voce, "scheda" se nessuna calza
const ICONE = {
  sito: '<rect x="2.5" y="4" width="19" height="16" rx="2.5"/><path d="M2.5 9h19M6 6.5h.01M9 6.5h.01"/>',
  negozio: '<path d="M4 10v10h16V10M3 10l2-6h14l2 6a3 3 0 0 1-6 0 3 3 0 0 1-6 0 3 3 0 0 1-6 0zM10 20v-5h4v5"/>',
  foglio: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M3 9.3h18M3 14.6h18M9 4v16M15 4v16"/>',
  archivio: '<ellipse cx="12" cy="5.5" rx="8" ry="3"/><path d="M4 5.5v13c0 1.7 3.6 3 8 3s8-1.3 8-3v-13M4 12c0 1.7 3.6 3 8 3s8-1.3 8-3"/>',
  persone: '<circle cx="9" cy="8" r="3.6"/><path d="M2.5 20c.4-4 3-6 6.500-6s6.100 2 6.500 6M16 4.800a3.400 3.400 0 0 1 0 6.500M18 14.500c2 .8 3.200 2.600 3.500 5.500"/>',
  carrello: '<path d="M2.500 4H6l2.500 11h10l2.500-8H7"/><circle cx="9.500" cy="19.500" r="1.400"/><circle cx="17" cy="19.500" r="1.400"/>',
  prezzo: '<path d="M3 12V4h8l10 10-8 8z"/><circle cx="7.500" cy="8.500" r="1.300"/>',
  orologio: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3.500 2.500"/>',
  grafico: '<path d="M4 4v16h16M8.500 16v-4M13 16V8M17.500 16v-6"/>',
  posta: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3.500 7l8.500 6 8.500-6"/>',
  telefono: '<rect x="7" y="2.500" width="10" height="19" rx="2.500"/><path d="M11 18.500h2"/>',
  chiave: '<circle cx="8" cy="15" r="4.500"/><path d="M11.500 11.500L20 3M16 7l3 3"/>',
  codice: '<path d="M8 6l-6 6 6 6M16 6l6 6-6 6"/>',
  cerca: '<circle cx="10.500" cy="10.500" r="6.500"/><path d="M15.500 15.500L21 21"/>',
  pacco: '<path d="M12 2.500l9 4.700v9.600l-9 4.700-9-4.700V7.200zM3 7.200l9 4.800 9-4.800M12 12v9.500"/>',
  scaffale: '<path d="M3.500 2.500v19M20.500 2.500v19M3.500 11h17M3.500 19h17M7 11V6h5v5M14 11V7.500h3.500V11M7 19v-4h4v4M13 19v-5h4.500v5"/>',
  snodo: '<circle cx="12" cy="12" r="4"/><circle cx="4" cy="4.500" r="2"/><circle cx="20" cy="4.500" r="2"/><circle cx="4" cy="19.500" r="2"/><circle cx="20" cy="19.500" r="2"/><path d="M5.500 6l3.600 3.200M18.500 6l-3.600 3.200M5.500 18l3.600-3.200M18.500 18l-3.600-3.200"/>',
  regola: '<path d="M3 6h9M17 6h4M3 12h3M11 12h10M3 18h11M19 18h2"/><circle cx="14.500" cy="6" r="2.300"/><circle cx="8.500" cy="12" r="2.300"/><circle cx="16.500" cy="18" r="2.300"/>',
  spedizione: '<path d="M2 6h12v11H2zM14 10h4.500L22 13.500V17h-8z"/><circle cx="6.500" cy="18.500" r="1.800"/><circle cx="17.500" cy="18.500" r="1.800"/>',
  matita: '<path d="M4 20l1-5L16 4l4 4L9 19zM13.500 6.500l4 4"/>',
  giro: '<path d="M20 5v5h-5M4 19v-5h5M19 10a7.500 7.500 0 0 0-13.500-2.500M5 14a7.500 7.500 0 0 0 13.500 2.500"/>',
  uscita: '<path d="M13 3H5v18h14v-7M14 10l7-7M15.500 3H21v5.500"/>',
  calendario: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 2.500V7M16 2.500V7M8 14h.01M12 14h.01M16 14h.01M8 17.500h.01M12 17.500h.01"/>',
  scheda: '<path d="M6 2.500h8.500L19 7v14.500H6zM14 2.500V7.500h5M9 12h7M9 16h7"/>',
};
const PAROLE = [['snodo', /orchestrat|middleware|livello intermedi/], ['scaffale', /giacenz|scort|magazzin/], ['regola', /regol/], ['matita', /corregg|modific|aggiorn|scriv|riscriv/], ['giro', /ricominc|ripet|di nuovo|sincronizz/], ['uscita', /esport|invi[ao]|pubblic|condivid/], ['calendario', /lunedi|martedi|mercoledi|giovedi|venerdi|sabato|domenica|scadenz|calendar|data di/], ['foglio', /foglio|excel|csv|tabell|rivendit|listin/], ['negozio', /marketplace|negozi|punt[oi] vendita|amazon|vetrin/], ['archivio', /gestional|erp|databas|archivi|fonte|pim|crm|server/], ['carrello', /carrell|acquist|checkout|e-?commerce|ordin/], ['sito', /sito|web|pagin|piattaform|brows|online/], ['prezzo', /prezz|cost|scont|margin|euro|tariff/], ['spedizione', /spedizion|consegn|corrier|logistic/], ['pacco', /prodott|articol|catalog|pezz/], ['orologio', /temp|ore|giorn|attes|orari|scadenz|minut|settiman|mes[ei]/], ['grafico', /dat[oi]|numer|vendit|report|misur|crescit|analis/], ['posta', /mail|messagg|newsletter/], ['telefono', /telefon|app|smartphone|mobil/], ['chiave', /access|password|sicurezz|permess/], ['codice', /codic|svilupp|softwar|api|integrazion/], ['cerca', /cerc|trov|controll|verific|confront|domand/], ['persone', /person|client|utent|responsabil|commercial|team|chi/]];
const iconaDi = s => { const q = nudo(s), t = PAROLE.find(x => new RegExp('(^|[^a-z])(' + x[1].source + ')').test(q)); return t ? t[0] : 'scheda'; };
/** Voci accanto nella stessa scheda: mai due volte lo stesso disegno (31/12). Chi arriva secondo prende un disegno neutro libero, o nessuno. */
const NEUTRE = ['scheda', 'regola', 'foglio', 'cerca'];
const iconeDi = l => { const o = []; l.forEach(x => { let n = iconaDi(x); if (o.includes(n)) n = NEUTRE.find(y => !o.includes(y)) || n; o.push(n); }); return o; };
const icona = (n, lato, colore, stile) => `<svg class="ab" width="${lato}" height="${lato}" viewBox="0 0 24 24" fill="none" stroke="${colore}" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" style="${stile || ''}">${ICONE[n]}</svg>`;

/** Cifre a rullo (number-wheel): ogni cifra e una colonna 0-9 che scorre fino alla sua; il resto del testo sta fermo. */
function rullo(id, a) {
  let n = 0;
  const h = [...a.righe[0]].map(c => { if (!/\d/.test(c)) return c === ' ' ? '&nbsp;' : esc(c); const giro = 10 + Number(c); n++; return `<span class="ru" style="width:${r2(larghezza(c, a.px, MX))}px;"><span class="ru-s ${id}" data-n="${giro}">${Array.from({ length: giro + 1 }, (_, i) => `<span>${i % 10}</span>`).join('')}</span></span>`; }).join('');
  return { h: `<span class="ru-r" style="font-size:${a.px}px;">${h}</span>`, n };
}

const CSS = `
  .k-m { font-family: Montserrat, sans-serif; font-weight: 800; line-height: 1.1; letter-spacing: -0.01em; }
  .k-i { font-family: Inter, sans-serif; font-weight: 700; line-height: 1.28; }
  .k-c { position: absolute; background: ${K.carta}; border-radius: 26px; box-shadow: 0 26px 60px rgba(4,9,20,0.38); overflow: hidden; }
  .k-b { position: absolute; left: 0; top: 0; width: 100%; background: ${K.sabbia}; }
  .k-p { position: absolute; width: 15px; height: 15px; border-radius: 50%; background: ${K.oro}; }
  .k-lu { position: absolute; top: 0; height: 100%; width: 60%; left: 0; background: linear-gradient(90deg, rgba(255,255,255,0), rgba(255,255,255,0.95), rgba(255,255,255,0)); }
  .k-lo { position: absolute; top: 0; height: 100%; width: 20%; left: -21%; background: linear-gradient(90deg, rgba(201,169,98,0), rgba(201,169,98,0.34), rgba(201,169,98,0)); }
  .ru-r { display: inline-flex; line-height: 1; white-space: nowrap; }
  .ru { display: inline-block; height: 1em; overflow: hidden; }
  .ru-s { display: block; } .ru-s > span { display: block; height: 1em; line-height: 1em; text-align: center; }
`;
const FONDO = { notte: `radial-gradient(circle at 68% 40%, #263654 0%, #172239 45%, ${K.notte} 85%)`, avorio: `linear-gradient(160deg, ${K.carta} 0%, ${K.avorio} 45%, ${K.sabbia} 100%)`, oro: `linear-gradient(135deg, #D8BB78, ${K.oro})` };
const barra = (alta) => `<div class="k-b" style="height:${alta}px;">${[0, 1, 2].map(i => `<div class="k-p" style="left:${24 + i * 25}px;top:${(alta - 15) / 2}px;"></div>`).join('')}</div>`;
const CURSORE = id => `<svg id="${id}" class="ab" width="134" height="134" viewBox="0 0 24 24" style="left:-28px;top:-17px;z-index:40;filter:drop-shadow(0 6px 8px rgba(0,0,0,.35));"><path d="M5 3 L5 19 L9 15 L12 22 L15 20.5 L11.5 14 L18 14 Z" fill="#fff" stroke="#141C2B" stroke-width="1.3" stroke-linejoin="round"/></svg>`;

/** Contesto di una scena: tempi della voce e animazioni come righe della linea del tempo. */
const SFONDO = /^#\w+-(z|l\d+)$/;   // camera e tratteggi: movimento continuo, fino al taglio
const COMUNI = new Set(['della', 'delle', 'dello', 'degli', 'dalla', 'dalle', 'nella', 'nelle', 'sulla', 'sulle', 'alla', 'alle', 'agli', 'dopo', 'prima', 'ogni', 'solo', 'sono', 'come', 'quando', 'dove', 'anche', 'senza', 'questo', 'questa', 'quello', 'quella', 'tutti', 'tutto', 'loro', 'fuori']);
const COMPLETA = 1.5;   // secondi che servono a una riga per accendersi, prendere la spunta e restare ferma un attimo
const SPENTA = 0.45;   // voce che si legge gia ma non e ancora stata nominata
const FERMA = 0.5;   // scene-finite.js guarda a 0,35 dalla fine: li la scheda e finita
function contesto(id, i, s, sc, F, fine, tl, cop, coperti) {
  const a = sc.start, J = JSON.stringify;
  const c = { id, i, s, F, a, fine, D: fine - a, cop, h: [], sopra: [], deve: [], pieno: [] };   // deve: quello che nell ultimo fotogramma visibile e intero; pieno: gruppi di contenuto vero, uno almeno sempre in vista (controllo in incompiuta)
  // tutto fermo a FERMA secondi dal cambio scena (31/12): quello che comincia prima finisce prima, anche se l ultima voce arriva tardi. Le uscite, che cominciano dopo, e la chiusura restano com erano
  const stop = s.tipo === 'finale' ? Infinity : fine - FERMA, entro = (y, t, sel) => (!y.repeat && !SFONDO.test(sel) && y.duration && t < stop - 0.1 && t + y.duration > stop ? Object.assign({}, y, { duration: r2(stop - t) }) : y);
  c.da = (sel, x, y, t) => tl.push(`tl.fromTo(${J(sel)}, ${J(x)}, ${J(entro(y, t, sel))}, ${r2(t)});`);
  c.to = (sel, y, t) => tl.push(`tl.to(${J(sel)}, ${J(entro(y, t, sel))}, ${r2(t)});`);
  c.set = (sel, y, t) => tl.push(`tl.set(${J(sel)}, ${J(y)}, ${r2(t)});`);
  c.sorge = (sel, t, y) => c.da(sel, { opacity: 0, y: y || 60 }, { opacity: 1, y: 0, duration: 0.45, ease: 'power4.out' }, t);
  c.scocca = (sel, t) => c.da(sel, { opacity: 0, scale: 0.7 }, { opacity: 1, scale: 1, duration: 0.4, ease: 'back.out(1.6)' }, t);
  c.traccia = (sel, t, d) => c.da(sel, { strokeDashoffset: 1 }, { strokeDashoffset: 0, duration: d || 0.35, ease: 'power1.in' }, t);
  c.gira = (sel, t) => tl.push(`tl.to(${J(sel)}, { y: function (n, e) { return -Number(e.getAttribute('data-n')) + 'em'; }, duration: ${r2(Math.max(0.4, Math.min(1.3, stop - t - 0.35)))}, ease: 'power3.out', stagger: 0.07 }, ${r2(t)});`);
  /** Luce che corre su un dato non ancora arrivato, da t a u: finche si aspetta. */
  c.attesa = (sel, t, u) => { const n = Math.floor((u - t) / 1.1); if (n > 0) c.da(sel, { xPercent: -110 }, { xPercent: 180, duration: 1.1, ease: 'none', repeat: n - 1 }, t); };
  /** Una riga di luce che legge quello che c e gia, finche la voce non passa alla cosa dopo: al posto dei riquadri in attesa (31/12). */
  c.legge = (sel, t, u) => { const n = Math.floor((u - t) / 1.9); if (n > 0) c.da(sel, { xPercent: 0 }, { xPercent: 612, duration: 1.5, ease: 'none', repeat: n - 1, repeatDelay: 0.4 }, t); };
  /** Cursore: arriva da sotto, un tratto curvo per ogni tappa [t, x, y], preme quando arriva, esce. */
  c.cursore = (tappe, esce) => {
    c.sopra.push(`<div class="ab" id="${id}-cu" style="left:0;top:0;z-index:40;">${CURSORE(id + '-cf')}</div>`);
    c.set(`#${id}-cu`, { x: 1500, y: 1240 }, a);
    tappe.forEach(([t, x, y]) => { c.to(`#${id}-cu`, { x, duration: 0.6, ease: 'power2.inOut' }, t - 0.68); c.to(`#${id}-cu`, { y, duration: 0.6, ease: 'power3.out' }, t - 0.68); c.to(`#${id}-cf`, { scale: 0.84, transformOrigin: '20% 12%', duration: 0.08 }, t - 0.06); c.to(`#${id}-cf`, { scale: 1, duration: 0.2, ease: 'back.out(1.7)' }, t + 0.03); });
    if (esce) c.to(`#${id}-cu`, { x: 2050, y: -160, duration: 0.5, ease: 'power2.in' }, esce);
  };
  /** Momento in cui la voce nomina ogni voce (prima volta); se ne manca una, si distribuiscono sulle frasi dopo la prima come nel disegno di sempre. */
  /** Voci in fila (elenco, passi, righe, colonne): ognuna nella frase che ne parla, cercata in tutto il suo testo e sempre in avanti; solo quelle mai nominate si
   *  mettono in mezzo alle vicine (31/12: prima bastava una voce non trovata e si accendevano tutte a tempi uguali, fuori dalla voce). */
  c.inFila = (testi) => {
    const fr = s.frasi || [], k = testi.length, fermo = 1.6, m = fr.length; if (!F.length) return testi.map((_, j) => r2(a + 0.4 + j * 0.4));
    const rad = t => [...new Set(nudo(t).split(/[^a-z0-9]+/).filter(x => x.length > 3 && !COMUNI.has(x)).map(x => x.slice(0, Math.max(4, Math.min(6, x.length - 1)))))], R = testi.map(t => rad([].concat(t).join(' '))), T0 = testi.map(t => rad([].concat(t)[0])), quante = r => R.filter(l => l.includes(r)).length;   // il nome della voce pesa il doppio del dettaglio
    const P = fr.map(f => { const o = [], n = nudo(f), re = /[a-z0-9]+/g; let x; while ((x = re.exec(n))) o.push([x[0], x.index]); return o; });
    const v = R.map((l, j) => P.map(pf => { let p = 0, q = -1; l.forEach(r => { const h = pf.find(x => x[0].startsWith(r)); if (h) { p += (T0[j].includes(r) ? 1 : 0.5) / quante(r); if (q < 0 || h[1] < q) q = h[1]; } }); return [p, q]; }));
    // la scelta con piu parole in comune fra tutte quelle in ordine
    const B = Array.from({ length: k + 1 }, () => Array(m).fill(0)), da = B.map(l => l.map(() => 0));
    for (let j = k - 1; j >= 0; j--) for (let q = m - 1; q >= 0; q--) { const qui = (v[j][q][0] || -0.01) + Math.max(B[j + 1][q] - (j < k - 1 ? 0.7 : 0), q < m - 1 ? B[j + 1][q + 1] : -Infinity), poi = q < m - 1 ? B[j][q + 1] : -Infinity; if (qui >= poi) { B[j][q] = qui; da[j][q] = q; } else { B[j][q] = poi; da[j][q] = da[j][q + 1]; } }
    let t = [], q = 0; for (let j = 0; j < k; j++) { q = da[j][q]; const [p, w] = v[j][q]; t.push(p >= 0.4 ? F[q].start + F[q].dur * (w / fr[q].length) : null); if (q < m - 1 && j < k - 1 && B[j + 1][q + 1] >= B[j + 1][q] - 0.7) q++; }   // due voci nella stessa frase solo se si parla davvero di tutte e due
    for (let j = 0; j < k; j++) if (t[j] != null && j && t.slice(0, j).some(x => x != null && x > t[j] - 0.8)) t[j] = null;
    const prima = F[0].start + F[0].dur * (m > k ? 0.9 : 0.1), ultimo = Math.max(prima, c.fineVoce - 1.6);   // le voci mai nominate
    for (let j = 0; j < k; j++) if (t[j] == null) { let z = j; while (z < k && t[z] == null) z++; const x0 = j ? t[j - 1] : Math.min(prima, z < k ? t[z] - 0.8 : prima) , x1 = z < k ? t[z] : Math.max(x0, ultimo), n = z - j; for (let y = j; y < z; y++) t[y] = j ? x0 + ((x1 - x0) * (y - j + 1)) / (n + (z < k ? 1 : 0)) : x0 + ((x1 - x0) * (y - j)) / Math.max(1, z < k ? n : n - 1); }
    // sempre in ordine e dentro la scena, anche quando e corta
    const lo = a + 0.35, hi = Math.max(lo, fine - fermo), g = k > 1 ? Math.min(0.3, (hi - lo) / (k - 1)) : 0;
    t = t.map(x => Math.max(lo, Math.min(x, hi))); for (let j = 1; j < k; j++) t[j] = Math.max(t[j], t[j - 1] + g); for (let j = k - 1; j >= 0; j--) t[j] = Math.min(t[j], hi - (k - 1 - j) * g);
    return t.map(r2);
  };
  c.momenti = (nomi) => {
    const k = nomi.length, fr = s.frasi || [], fermo = 1.6;   // era 1,1: l ultima voce non faceva in tempo a scriversi
    const trova = n => { const p = nudo(n).split(/[^a-z0-9]+/).filter(x => x.length > 2).sort((x, y) => y.length - x.length)[0]; if (!p) return null; const rad = p.length > 5 ? p.slice(0, p.length - 1) : p; const l = []; for (let q = 0; q < fr.length; q++) { const m = nudo(fr[q]).search(new RegExp('(^|[^a-z0-9])' + rad)); if (m >= 0) l.push(F[q].start + F[q].dur * (m / fr[q].length)); } const vista = l.find(x => !(coperti || []).some(z => x > z[0] - 0.8 && x < z[1])); return vista == null ? (l.length ? l[0] : null) : vista; };
    let t = nomi.map(trova);
    if (t.some(x => x == null) || new Set(t.map(x => r2(x))).size < k) t = nomi.map((_, j) => { if (!F.length) return a + 0.4 + j * 0.4; const da = F.length > k ? 1 : 0, pos = da + (j * (F.length - da)) / k, f = F[Math.floor(pos)]; return f.start + f.dur * (0.1 + 0.8 * (pos - Math.floor(pos))); });
    return t.map(x => r2(Math.max(a + 0.35, Math.min(x, fine - fermo))));
  };
  /** Tratto piu lungo della scena in cui la scheda si vede, fra una ripresa e l altra: i passaggi chiave si mettono qui. */
  c.visibile = () => { let x = a, m = [a, fine], l = 0; for (const [p, q] of (coperti || []).filter(z => z[1] > a && z[0] < fine).concat([[fine, fine]])) { if (p - x > l) { l = p - x; m = [x, p]; } x = Math.max(x, q); } return m; };
  /** Tutti i tratti in cui la scheda si vede (31/12). */
  c.tratti = () => { const o = []; let x = a; for (const [p, q] of (coperti || []).filter(z => z[1] > a && z[0] < fine).concat([[fine, fine]])) { if (p - x >= 0.6) o.push([x, p]); x = Math.max(x, q); } return o.length ? o : [[a, fine]]; };
  /** Righe intere (31/12, voto alla cieca: una riga accesa e coperta a meta restava senza spunta). Ogni voce si accende dove la scheda si vede e fa in tempo a
   *  finire prima che una ripresa la copra: se no aspetta il tratto dopo, e se non c e entra poco prima dell ultimo. Torna { j, t, u } con u = fine del suo turno, mai oltre
   *  il tratto. salta: le voci nominate molto dopo l ultima volta che la scheda si vede non si mostrano (ne restano almeno due). */
  c.intere = (t, salta) => {
    const V = c.tratti(), ult = V[V.length - 1], k = t.length; let l = t.map((x, j) => ({ j, x }));
    if (salta) { const q = l.filter(y => y.x <= ult[1] + 4); if (q.length >= 2) l = q; }
    const passo = Math.min(0.4, Math.max(0.05, (ult[1] - V[0][0] - COMPLETA - 0.1) / Math.max(1, l.length)));
    l.sort((p, q) => p.x - q.x).forEach(y => { if (V.some(v => y.x >= v[0] && y.x <= v[1] - COMPLETA)) return; const w = V.find(v => v[0] > y.x - COMPLETA && v[1] - v[0] >= COMPLETA + 0.2 && v[1] - COMPLETA > y.x); y.x = w ? Math.max(y.x, w[0] + 0.15) : ult[1] - COMPLETA; });
    l.forEach((y, n) => { if (n) y.x = Math.max(y.x, l[n - 1].x + passo); });
    for (let n = l.length - 1; n >= 0; n--) y_(n); function y_(n) { const lim = n === l.length - 1 ? ult[1] - COMPLETA : l[n + 1].x - passo; l[n].x = Math.max(a + 0.02 + n * 0.02, Math.min(l[n].x, lim)); }
    l.forEach((y, n) => { const v = V.find(z => z !== ult && y.x > z[1] - COMPLETA && y.x < z[1]); if (v) y.x = Math.max(n ? l[n - 1].x + 0.05 : a + 0.02, v[1] - COMPLETA); });   // spinta in avanti fin sotto una copertura: torna indietro
    return l.map((y, n) => { const v = V.find(z => y.x < z[1] - 0.05) || ult, u = Math.min(n < l.length - 1 ? l[n + 1].x : fine, v[1]); return { j: y.j, t: r2(y.x), u: r2(u), fin: r2(v[1]) }; });
  };
  /** La prima voce e in scena dal primo fotogramma. */
  c.daSubito = T => { const v = c.tratti()[0]; T[0].t = r2(v[0] - a < 0.6 ? a + 0.05 : v[0]); T[0].fin = r2(v[1]); T[0].u = Math.min(T[0].u, T.length > 1 ? T[1].t : T[0].u); };
  c.fineVoce = F.length ? F[F.length - 1].start + F[F.length - 1].dur : fine;
  c.titolo = (s_, w) => { const x = adatta(s_, w || 1680, 76, 44, 1, MX); c.h.push(testo(x, 'k-m', `left:${MARGINI.x0}px;top:${MARGINI.y0 + 6}px;color:${c.fondo === 'notte' ? K.carta : K.testo};`)); return MARGINI.y0 + 6 + x.px * 1.1 + 40; };
  return c;
}
/** Invito della chiusura, se il copione non ne ha uno suo (campo invito). */
const INVITO = 'Vuoi capire dove intervenire? Scrivici';

/** Se una scena prima ha mostrato un valore diverso per la fonte e per ogni voce attorno, la mappa li porta tutti a quello della fonte. null se non e questo il caso. */
function allinea(cop, i, s) {
  if (s.attorno.length > 4) return null;
  const v = [].concat(...cop.scene.slice(0, i).filter(x => x.tipo === 'valori').map(x => x.voci)), di = n => (v.find(x => nudo(x[0]) === nudo(n)) || [])[1], centro = di(s.centro), l = s.attorno.map(di);
  if (!centro || !/^\d[\d.,]*\s*€$/.test(centro) || l.some(x => !x || !/€$/.test(x)) || l.every(x => x === centro)) return null;
  return { t: adatta(centro, 300, 44, 24, 1, MX), c: adatta(centro, 550, 104, 40, 1, MX), n: adatta(centro, 420, 88, 40, 1, MX), v: insieme(l, 420, 88, 40, 1, MX) };
}

/** Il titolo a tutto schermo si legge in un colpo (31/12): se e lungo e fatto di due parti resta la tesi, quella dopo i due punti. Mai un taglio
 *  su virgola, punto o domanda, e mai se la seconda parte da sola dipende dalla prima (quando, come, perche...): il senso cambierebbe. */
function titoloBreve(t) {
  t = String(t || '').trim(); if (t.length <= 44) return t;
  const m = t.match(/^(.{4,}?)\s*:\s+(.{12,})$/); if (!m || m[2].length > 52 || /^(quando|come|perch[eé]|cosa|che|chi|dove|quanto|quale|quali|ma|e|o|se|anche|non|senza|con|meglio)(?![a-zà-ù])/i.test(m[2])) return t;
  const x = m[2]; return x.charAt(0).toUpperCase() + x.slice(1);
}

const SCHEDE = {
  /** Il numero che cresce: una finestra per canale, il dato in caricamento finche la voce non lo dice, poi le cifre girano fino al valore. */
  valori(c) {
    c.fondo = 'notte';
    const { s, id, a } = c, k = s.voci.length, y0 = s.titolo ? c.titolo(s.titolo) : 120, gap = 36, w = (1700 - gap * (k - 1)) / k, alto = 880 - y0, t = c.momenti(s.voci.map(v => v[0]));
    const no = insieme(s.voci.map(v => v[0]), w - 76, 52, 26, 2, MX), va = insieme(s.voci.map(v => v[1]), w - 60, 150, 34, 1, MX), T = c.intere(t); T.forEach(x => { t[x.j] = x.t; });
    s.voci.forEach((v, j) => {
      const x = MARGINI.x0 + j * (w + gap), q = `${id}-v${j}`, r = rullo(q + 'r', va[j]), gi = Math.min(300, alto * 0.4);
      c.h.push(`<div class="k-c" id="${q}" style="left:${r2(x)}px;top:${y0}px;width:${r2(w)}px;height:${alto}px;">${barra(58)}<div class="ab" id="${q}l" style="left:0;top:58px;width:100%;height:10px;background:${K.oro};transform-origin:0 50%;transform:scaleX(0);"></div>` +
        icona(iconaDi(v[0]), gi, K.oroScuro, `left:30px;top:104px;`) + testo(no[j], 'k-m', `left:38px;top:${r2(130 + gi)}px;width:${r2(w - 76)}px;color:${K.testo};`) +
        `<div class="ab k-m" id="${q}s" style="left:38px;top:${alto - 200}px;font-size:130px;line-height:1;color:${K.riga};">?</div>` +
        `<div class="ab k-m" id="${q}n" style="left:38px;top:${r2(alto - 130 - va[j].px / 2)}px;color:${K.ko};opacity:0;line-height:1;">${r.h}</div></div>`);
      if (c.i) c.sorge(`#${q}`, a + 0.02 + j * 0.07, 90); else c.da(`#${q}`, { y: 140 + j * 60 }, { y: 0, duration: 0.6 + j * 0.08, ease: 'power4.out' }, a);
      c.to(`#${q}s`, { opacity: 0, duration: 0.2 }, t[j]); c.to(`#${q}n`, { opacity: 1, duration: 0.15 }, t[j]);
      if (r.n) c.gira(`.${q}r`, t[j]); else c.da(`#${q}n`, { y: 50 }, { y: 0, duration: 0.45, ease: 'power4.out' }, t[j]);
    });
    T.forEach(({ j, t: x, u, fin }) => { const q = `#${id}-v${j}`; c.to(q, { y: -26, duration: 0.35, ease: 'power3.out' }, x); c.to(q + 'l', { scaleX: 1, duration: Math.max(0.5, Math.min(u - x, 6, fin - x - 0.2)), ease: 'none' }, x); c.deve.push(q + 'n'); if (u < c.fine - 0.5) c.to(q, { y: 0, duration: 0.35, ease: 'power2.inOut' }, u); });
  },

  /** La domanda grande: il titolo riempie lo schermo e l evidenziatore avanza riga per riga mentre la voce lo presenta. */
  titolo(c) {
    c.fondo = 'avorio';
    const { id, a, cop, F } = c, prima = cop.scene.find(x => x.voci || x.colonne || x.attorno) || {}, nomi = (prima.voci || prima.colonne || prima.attorno || []).slice(0, 4).map(x => (Array.isArray(x) ? x[0] : x));
    const w = nomi.length ? 1120 : 1690, so = cop.sottotitolo ? adatta(cop.sottotitolo, w, 50, 30, 2, IB) : null, sotto = so ? 46 + so.righe.length * so.px * 1.28 : 0; const tit = titoloBreve(cop.titolo); let t; try { t = adatta(tit, w, 168, 84, 3, MX); } catch (e) { t = adatta(tit, w, 168, 60, 4, MX); } while (t.righe.length * t.px * 1.12 + sotto > 790) t = adatta(tit, w, t.px - 2, 60, 4, MX);
    const alto = t.righe.length * t.px * 1.12, tutto = alto + sotto, y0 = Math.max(100, (MARGINI.y0 + MARGINI.y1 - tutto) / 2);
    const d = Math.max(1.5, (F.length ? F[F.length - 1].start + F[F.length - 1].dur : c.fine) - a - 0.8), passo = d / (t.righe.length + (so ? 1 : 0)); let n = 0;
    t.righe.forEach((r, j) => {
      const y = y0 + j * t.px * 1.12, lr = larghezza(r, t.px, MX);
      c.h.push(`<div class="ab" id="${id}-e${j}" style="left:${MARGINI.x0 - 14}px;top:${r2(y + t.px * 0.6)}px;width:${r2(lr + 28)}px;height:${r2(t.px * 0.44)}px;background:${K.oro};opacity:0.62;border-radius:8px;transform-origin:0 50%;transform:scaleX(0);"></div>` +
        `<div class="ab k-m" style="left:${MARGINI.x0}px;top:${r2(y)}px;font-size:${t.px}px;color:${K.testo};white-space:nowrap;">${r.split(' ').map(p => `<span class="${id}-p${n++}" style="display:inline-block;">${esc(p)}</span>`).join(' ')}</div>`);
      c.to(`#${id}-e${j}`, { scaleX: 1, duration: passo, ease: 'none' }, a + 0.7 + j * passo);
    });
    let at = a + 0.02; for (let j = 0; j < n; j++) { c.da(`.${id}-p${j}`, { y: 70, opacity: 0 }, { y: 0, opacity: 1, duration: 0.3, ease: 'power4.out' }, at); at += 0.09 * Math.pow(0.88, j); }
    if (so) { c.h.push(testo(so, 'k-i', `left:${MARGINI.x0}px;top:${r2(y0 + alto + 46)}px;color:${K.tenue};" id="${id}-so`)); c.sorge(`#${id}-so`, a + 0.7, 40); }
    const h = Math.min(190, 780 / Math.max(1, nomi.length)), nn = nomi.length ? insieme(nomi, 310, 46, 24, 2, MX) : [], di = iconeDi(nomi);
    nomi.forEach((v, j) => {
      const y = 495 - (h * nomi.length) / 2 + j * h;
      c.h.push(`<div class="k-c" id="${id}-c${j}" style="left:1310px;top:${r2(y)}px;width:500px;height:${r2(h - 24)}px;background:${K.scuro};">${icona(di[j], 92, K.oro, `left:34px;top:${r2((h - 24 - 92) / 2)}px;`)}${testo(nn[j], 'k-m', `left:158px;top:${r2((h - 24 - nn[j].px * 1.1 * nn[j].righe.length) / 2)}px;color:${K.carta};`)}</div>`);
      c.da(`#${id}-c${j}`, { x: 620 }, { x: 0, duration: 0.5, ease: 'power4.out' }, a + 0.3 + (j * d * 0.72) / nomi.length);
    });
  },

  /** Numero del capitolo su un pannello oro che entra da destra e si ferma a sinistra. */
  capitolo(c) {
    c.fondo = 'notte';
    const { s, id, a } = c, t = adatta(s.titolo, 1040, 132, 60, 4, MX), n = String(s.numero || c.cop.scene.slice(0, c.i + 1).filter(x => x.tipo === 'capitolo').length); let q = 0;
    c.sfondo = `<div class="ab" id="${id}-o" style="left:0;top:0;width:640px;height:1080px;background:${FONDO.oro};"></div>`;
    c.da(`#${id}-o`, { x: 640 }, { x: 0, duration: 0.55, ease: 'power4.out' }, a);
    c.h.push(`<div class="ab k-m" id="${id}-n" style="left:0;top:230px;width:640px;text-align:center;font-size:520px;line-height:1;color:${K.notte};">${esc(n)}</div>`); c.da(`#${id}-n`, { x: 300 }, { x: 0, duration: 0.6, ease: 'power4.out' }, a);
    const y0 = 500 - (t.righe.length * t.px * 1.1) / 2;
    c.h.push(`<div class="ab k-m" style="left:750px;top:${r2(y0)}px;font-size:${t.px}px;color:${K.carta};white-space:nowrap;">${t.righe.map(r => r.split(' ').map(p => `<span class="${id}-p${q++}" style="display:inline-block;">${esc(p)}</span>`).join(' ')).join('<br>')}</div>`);
    let at = a + 0.05; for (let j = 0; j < q; j++) { c.da(`.${id}-p${j}`, { x: 230, opacity: 0.35 }, { x: 0, opacity: 1, duration: 0.45, ease: 'power4.out' }, at); at += 0.08 * Math.pow(0.86, j); }
    c.h.push(`<div class="ab" id="${id}-r" style="left:754px;top:${r2(y0 + t.righe.length * t.px * 1.1 + 44)}px;width:1000px;height:14px;border-radius:7px;background:${K.oro};transform-origin:0 50%;"></div>`);
    c.da(`#${id}-r`, { scaleX: 0 }, { scaleX: 1, duration: Math.max(0.8, c.D - 0.5), ease: 'none' }, a + 0.3);
  },

  /** Schermata con cursore: a sinistra le voci, a destra la voce aperta. La prima e aperta dal primo fotogramma, con le sue righe vere (31/12: prima c erano due
   *  riquadri vuoti in attesa della voce); il cursore apre le altre quando la voce le nomina. */
  colonne(c) {
    c.fondo = 'notte';
    const { s, id, a } = c, k = s.colonne.length, y0 = s.titolo ? c.titolo(s.titolo) : 90, alto = 915 - y0, nomi = s.colonne.map(x => x[0]), T = c.intere(c.inFila(s.colonne)), rl = 520, cor = 64, di = iconeDi(nomi);
    c.daSubito(T);
    const h = (alto - cor - 40) / k, nn = insieme(nomi, 330, 46, 24, 3, MX), ti = (() => { try { return insieme(nomi, 880, 92, 58, 1, MX); } catch (e) { return insieme(nomi, 880, 70, 40, 2, MX); } })(), righe = s.colonne.map(x => x.slice(1, 4).filter(Boolean)), altoR = n => Math.min(230, (alto - cor - 300) / Math.max(1, n)) - 18;
    let px = 74, rr; do { px -= 2; rr = righe.map(l => l.map(r => adatta(r, 960, px, 24, 3, IB))); } while (px > 24 && rr.some(l => l.some(x => x.righe.length * x.px * 1.28 > altoR(l.length) - 10))); px = Math.min(...[].concat(...rr).map(x => x.px), px);   // stesso corpo per tutte, e mai una riga sopra l altra
    let g = `<div class="ab" style="left:0;top:${cor}px;width:${rl}px;height:${alto - cor}px;background:${K.sabbia};"></div>`;
    nomi.forEach((n, j) => {
      const y = cor + 20 + j * h;
      g += `<div class="ab" id="${id}-a${j}" style="left:20px;top:${r2(y + 6)}px;width:${rl - 20}px;height:${r2(h - 12)}px;border-radius:20px 0 0 20px;background:${K.carta};opacity:0;overflow:hidden;"><div class="ab" id="${id}-b${j}" style="left:0;bottom:0;width:100%;height:10px;background:${K.oro};transform-origin:0 50%;transform:scaleX(0);"></div></div>` +
        `<div class="ab" id="${id}-r${j}" style="left:0;top:${r2(y)}px;">${icona(di[j], 84, K.oroScuro, `left:48px;top:${r2((h - 84) / 2)}px;`)}${testo(nn[j], 'k-m', `left:158px;top:${r2((h - nn[j].px * 1.1 * nn[j].righe.length) / 2)}px;color:${K.testo};`)}</div>`;
      c.da(`#${id}-r${j}`, { x: -120, opacity: 0 }, { x: 0, opacity: 1, duration: 0.4, ease: 'power4.out' }, a + 0.05 + j * 0.12);
    });
    const px0 = rl + 80, lato = 1700 - rl;
    nomi.forEach((n, j) => {
      const R = righe[j]; let y = 60;
      let p = icona(di[j], 150, K.oroScuro, `left:${px0}px;top:${cor + y}px;`) + testo(ti[j], 'k-m', `left:${px0 + 190}px;top:${r2(cor + y + 75 - ti[j].righe.length * ti[j].px * 0.55)}px;color:${K.testo};`); y += 200;
      const passo = Math.min(230, (alto - cor - y - 40) / Math.max(1, R.length));
      R.forEach((r, q) => { const x = adatta(r, 960, px, 24, 3, IB); p += `<div class="ab ${id}-l${j}-${q}" style="left:${px0}px;top:${r2(cor + y + q * passo)}px;width:${lato - 160}px;height:${r2(passo - 18)}px;border-radius:18px;background:${K.avorio};border-left:12px solid ${K.oro};overflow:hidden;"><div class="k-lo ${id}-lg${j}-${q}"></div></div>` + testo(x, `k-i ${id}-l${j}-${q}`, `left:${px0 + 50}px;top:${r2(cor + y + q * passo + (passo - 18 - x.px * 1.28 * x.righe.length) / 2)}px;color:${K.testo};`); });
      g += `<div class="ab" id="${id}-p${j}" style="left:0;top:0;width:1700px;height:${alto}px;opacity:0;">${p}</div>`; c.pieno.push(`#${id}-p${j}`);
    });
    c.h.push(`<div class="k-c" style="left:${MARGINI.x0}px;top:${y0}px;width:1700px;height:${alto}px;">${barra(cor)}${g}</div>`);
    T.forEach(({ j, t: x, u, fin }, n) => {
      c.to(`#${id}-a${j}`, { opacity: 1, duration: 0.1 }, x); c.to(`#${id}-b${j}`, { scaleX: 1, duration: Math.max(0.6, Math.min(u, fin - 0.3) - x - 0.1), ease: 'none' }, x);
      c.set(`#${id}-p${j}`, { opacity: 1 }, x); if (n) c.da(`#${id}-p${j}`, { y: 80 }, { y: 0, duration: 0.4, ease: 'power4.out' }, x);
      righe[j].forEach((_, q) => c.da(`.${id}-l${j}-${q}`, { x: 240, opacity: 0 }, { x: 0, opacity: 1, duration: 0.45, ease: 'power4.out' }, x + 0.12 + q * Math.min(0.5, Math.max(0.12, (u - x) / 6), (Math.min(u, fin) - x - 0.9) / 2)));
      const righeV = righe[j].length, via0 = n < T.length - 1 ? T[n + 1].t : c.fine - 1; c.tratti().forEach(([p, z]) => { for (let y = Math.max(x + 1.6, p + 0.2), m = 0; y + 1.5 < Math.min(z, via0); y += 1.7, m++) c.da(`.${id}-lg${j}-${m % righeV}`, { xPercent: 0 }, { xPercent: 612, duration: 1.5, ease: 'none', immediateRender: false }, y); });   // una riga per volta
      if (n < T.length - 1) { const via = T[n + 1].t; c.set(`#${id}-p${j}`, { opacity: 0 }, via); c.to(`#${id}-a${j}`, { opacity: 0, duration: 0.1 }, via); }
      else righe[j].forEach((_, q) => c.deve.push(`.${id}-l${j}-${q}`));   // resta aperta finche non si apre l altra; quelle dell ultima devono essere intere alla fine
    });
    c.cursore(T.slice(1).map(({ j, t: x }) => [x, MARGINI.x0 + 492, y0 + cor + 20 + j * h + h * 0.62]), null);   // a destra dei nomi, che arrivano a 488: mai sopra una parola (30/12)
  },

  /** Mappa: la fonte a sinistra (o al centro se le voci sono tante), i dati corrono sulle linee per tutta la scena e ogni voce nominata si accende. */
  schema(c) {
    c.fondo = 'notte';
    const { s, id, a } = c, k = s.attorno.length, y0 = s.titolo ? c.titolo(s.titolo) : 90, y1 = 910, due = k > 4, w = due ? 470 : 640, t = c.momenti(s.attorno), T = c.intere(t), di = iconeDi([s.centro].concat(s.attorno)), nn = insieme(s.attorno, w - 200, 54, 24, 2, MX), cw = due ? 500 : 620, cx = due ? 710 : MARGINI.x0, cy = (y0 + y1) / 2;
    const P0 = allinea(c.cop, c.i, s), lati = s.attorno.map((_, j) => (due ? j % 2 : 1)), conta = [lati.filter(x => !x).length, lati.filter(x => x).length], visti = [0, 0], vie = []; let linee = '', carte = '';
    const chT = P0 ? Math.min(620, y1 - y0) : 430, ce = adatta(s.centro, cw - 70, 84, 34, 2, MX);
    s.attorno.forEach((n, j) => {
      const d = lati[j], q = visti[d]++, h = Math.min(250, (y1 - y0) / conta[d]), y = cy + (q - conta[d] / 2) * h + h / 2, x = d ? 1810 - w : MARGINI.x0, sx = d ? cx + cw - 10 : cx + 10, ex = d ? x + 6 : x + w - 6, sy = cy + (q - (conta[d] - 1) / 2) * 90, mx = (sx + ex) / 2, P = `M${r2(sx)} ${r2(sy)} C${r2(mx)} ${r2(sy)} ${r2(mx)} ${r2(y)} ${r2(ex)} ${r2(y)}`;
      linee += `<path d="${P}" stroke="${K.oro}" stroke-opacity="0.28" stroke-width="26"/><path id="${id}-l${j}" d="${P}" stroke="${K.oro}" stroke-width="12" stroke-dasharray="34 26" stroke-linecap="round"/>`;
      c.da(`#${id}-l${j}`, { strokeDashoffset: 0 }, { strokeDashoffset: -r2(Math.round(c.D * 3) * 60), duration: c.D, ease: 'none' }, a);
      vie.push([sx, sy, ex, y]);
      carte += `<div class="k-c" id="${id}-n${j}" style="left:${x}px;top:${r2(y - (h - 34) / 2)}px;width:${w}px;height:${r2(h - 34)}px;">${icona(di[j + 1], 110, K.oroScuro, `left:36px;top:${r2((h - 34 - 110) / 2)}px;`)}${testo(nn[j], 'k-m', `left:176px;top:${r2(P0 ? 24 : (h - 34 - nn[j].px * 1.1 * nn[j].righe.length) / 2)}px;color:${K.testo};`)}${P0 ? `<div class="ab k-m" id="${id}-pv${j}" style="left:176px;top:${r2(h - 34 - 108)}px;line-height:1;font-size:${P0.v[j].px}px;color:${K.ko};white-space:nowrap;">${esc(P0.v[j].righe[0])}</div><div class="ab k-m" id="${id}-pn${j}" style="left:176px;top:${r2(h - 34 - 108)}px;line-height:1;color:${K.ok};opacity:0;">${rullo(id + '-pr' + j, P0.n).h}</div>` : ''}<div class="ab" id="${id}-f${j}" style="left:0;bottom:0;width:100%;height:12px;background:${K.ok};transform-origin:0 50%;transform:scaleX(0);"></div></div>`;
      c.da(`#${id}-n${j}`, { x: d ? 300 : -300, opacity: 0 }, { x: 0, opacity: 1, duration: 0.5, ease: 'power4.out' }, a + 0.1 + j * 0.12);
    });
    // la fonte: con i prezzi il dato cambia qui e parte; senza, il suo nome e basta. Niente barre finte al posto dei dati (31/12)
    let f = barra(62); const cc = P0 && cw >= 560 ? adatta(s.centro, cw - 220, 76, 30, 2, MX) : null;
    if (cc) f += icona(di[0] === 'scheda' ? 'archivio' : di[0], 120, K.oroScuro, 'left:35px;top:96px;') + testo(cc, 'k-m', `left:180px;top:${r2(156 - cc.px * 0.55 * cc.righe.length)}px;color:${K.testo};`);
    else if (P0) f += icona(di[0] === 'scheda' ? 'archivio' : di[0], 120, K.oroScuro, 'left:35px;top:92px;') + testo(ce, 'k-m', `left:35px;top:220px;color:${K.testo};`);
    else f += icona(di[0], 170, K.oroScuro, `left:${(cw - 170) / 2}px;top:92px;`) + testo(ce, 'k-m', `left:0;top:${r2(342 - ce.righe.length * ce.px * 0.55)}px;width:${cw}px;text-align:center;color:${K.testo};`);
    const yy = (cc ? 260 : 220 + ce.righe.length * ce.px * 1.1 + 30) + 130;
    if (P0) f += `<div class="ab k-m" style="left:35px;top:${r2(yy - 134)}px;font-size:${P0.c.px}px;line-height:1;color:${K.ok};white-space:nowrap;">${esc(P0.c.righe[0])}</div>`;
    if (P0) { const vo = insieme(s.attorno, cw - 200, 50, 24, 1, IB), ra = Math.min(96, (chT - yy - 30) / k); s.attorno.forEach((n, q) => { f += `<div class="ab" id="${id}-ro${q}" style="left:35px;top:${r2(yy + q * ra)}px;width:${cw - 70}px;height:${r2(ra - 14)}px;border-radius:16px;background:${K.sabbia};"></div>${testo(vo[q], 'k-i', `left:60px;top:${r2(yy + q * ra + (ra - 14 - vo[q].px * 1.28) / 2)}px;color:${K.testo};`)}<svg class="ab" width="62" height="62" viewBox="0 0 24 24" fill="none" stroke="${K.ok}" stroke-width="3.4" stroke-linecap="round" stroke-linejoin="round" style="left:${cw - 120}px;top:${r2(yy + q * ra + (ra - 14 - 62) / 2)}px;"><path id="${id}-ck${q}" pathLength="1" stroke-dasharray="1.05" stroke-dashoffset="1.05" d="M4.500 12.500l5 5L19.500 6.500"/></svg>`; }); }
    c.h.push(`<svg class="ab" style="left:0;top:0;" width="1920" height="1080" fill="none">${linee}</svg><div class="k-c" id="${id}-ce" style="left:${cx}px;top:${r2(cy - chT / 2)}px;width:${cw}px;height:${chT}px;box-shadow:0 0 0 6px ${K.oro},0 26px 60px rgba(4,9,20,.4);">${f}</div>${carte}`);
    // il valore parte dalla fonte, corre sulla sua linea e arriva nell attimo in cui il prezzo cambia; poi continua a essere distribuito, un canale per volta
    const viaggi = (j, x) => { const [x0, v0, x1, v1] = vie[j], t = P0.t, w = larghezza(t.righe[0], t.px, MX) + 40, q = `${id}-vi${j}`, giro = 1.5 * k; c.sopra.push(`<div class="ab k-m" id="${q}" style="left:0;top:0;padding:9px 20px;border-radius:30px;background:${K.oro};color:${K.notte};font-size:${t.px}px;line-height:1.1;white-space:nowrap;opacity:0;">${esc(t.righe[0])}</div>`); for (let y = x - 0.8, m = 0; y + 0.9 < c.fine - FERMA; y = x + (m++ + 1) * giro) { c.set('#' + q, { x: r2(x0 + 6), y: r2(v0 - 32), opacity: 1 }, y); c.to('#' + q, { x: r2(x1 - w * 0.75), duration: 0.8, ease: 'power1.inOut' }, y); c.to('#' + q, { y: r2(v1 - 32), duration: 0.8, ease: 'power2.inOut' }, y); c.to('#' + q, { opacity: 0, duration: 0.1 }, y + 0.76); } };
    if (P0) { const [p, q] = c.visibile(); s.attorno.forEach((_, j) => { const x = p + (q - p) * (0.26 + (0.55 * j) / k), ck = `#${id}-ck${j}`; c.to(ck, { strokeDashoffset: 0, duration: 0.35, ease: 'power1.in' }, x + 0.1); viaggi(j, x); c.to(`#${id}-pv${j}`, { opacity: 0, y: -40, duration: 0.2, ease: 'power2.in' }, x - 0.2); c.to(`#${id}-pn${j}`, { opacity: 1, duration: 0.1 }, x); c.gira(`.${id}-pr${j}`, x); c.to(`#${id}-n${j}`, { boxShadow: `0 0 0 8px ${K.ok}, 0 26px 60px rgba(4,9,20,0.38)`, duration: 0.25 }, x + 0.9); }); }
    T.forEach(({ j, t: x, u, fin }) => { c.to(`#${id}-n${j}`, { scale: 1.05, duration: 0.3, ease: 'power3.out' }, x); c.to(`#${id}-f${j}`, { scaleX: 1, duration: Math.max(0.3, Math.min(2.5, u - x, fin - x - 0.2)), ease: 'none' }, x); c.to(`#${id}-n${j}`, { scale: 1, duration: 0.3, ease: 'power2.inOut' }, Math.min(u, x + 2.5, fin - 0.45)); c.deve.push(`#${id}-n${j}`); });
  },

  /** L elenco: i punti si leggono tutti, spenti; ognuno si accende quando la voce ci arriva, la riga si riempie finche se ne parla, poi la spunta (una croce rossa se il
   *  titolo parla di errori). Ogni riga finisce prima che una ripresa copra il foglio (31/12: c.intere). */
  elenco(c) {
    c.fondo = 'notte';
    const { s, id, a } = c, T = c.intere(c.inFila(s.voci), true), k = T.length, y0 = s.titolo ? c.titolo(s.titolo) : 90, alto = 915 - y0, h = (alto - 40) / k, V = T.map(x => s.voci[x.j]), con = V.some(v => v[1]), no = /error|sbagli|problem|rischi|pericol/.test(nudo(s.titolo || '')), grande = Math.min(100, Math.max(64, h * 0.3));
    const nt = insieme(V.map(v => v[0]), 1300, grande, 34, con ? 1 : 2, MX), nd = insieme(V.map(v => v[1] || 'x'), 1300, Math.max(52, Math.round(grande * 0.55)), 26, h > 190 ? 2 : 1, IB); let g = '';
    V.forEach((v, j) => {
      const y = 20 + j * h, q = `${id}-v${j}`, ht = nt[j].righe.length * nt[j].px * 1.1, hd = v[1] ? nd[j].righe.length * nd[j].px * 1.28 + 12 : 0, yt = (h - ht - hd) / 2;
      g += `<div class="ab" id="${q}b" style="left:0;top:${r2(y)}px;width:1700px;height:${r2(h)}px;background:${K.sabbia};transform-origin:0 50%;transform:scaleX(0);"></div>${j ? `<div class="ab" style="left:40px;top:${r2(y - 1)}px;width:1620px;height:3px;background:${K.riga};"></div>` : ''}` +
        `<div class="ab k-m" id="${q}n" style="left:48px;top:${r2(y + h / 2 - 60)}px;width:120px;height:120px;border-radius:60px;background:${K.riga};color:${K.testo};font-size:68px;line-height:120px;text-align:center;">${j + 1}</div>` +
        `<div class="ab" id="${q}t" style="left:0;top:${r2(y)}px;opacity:${SPENTA};">${testo(nt[j], 'k-m', `left:220px;top:${r2(yt)}px;color:${K.testo};`)}${v[1] ? testo(nd[j], 'k-i', `left:220px;top:${r2(yt + ht + 12)}px;color:${K.tenue};`) : ''}</div>` +
        `<svg class="ab" width="110" height="110" viewBox="0 0 24 24" fill="none" stroke="${no ? K.ko : K.oroScuro}" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" style="left:1552px;top:${r2(y + h / 2 - 55)}px;"><path id="${q}c" pathLength="1" stroke-dasharray="1.05" stroke-dashoffset="1.05" d="${no ? 'M6 6L18 18M18 6L6 18' : 'M4.500 12.500l5 5L19.500 6.500'}"/></svg>`;
    });
    c.h.push(`<div class="k-c" style="left:${MARGINI.x0}px;top:${y0}px;width:1700px;height:${alto}px;">${g}<div class="k-lo" id="${id}-lo"></div></div>`); c.legge(`#${id}-lo`, a + 0.4, T[0].t);
    T.forEach(({ t: x, u, fin }, n) => {
      const q = `#${id}-v${n}`; c.da(q + 't', { x: 34, opacity: SPENTA }, { x: 0, opacity: 1, duration: 0.35, ease: 'power4.out' }, x);
      c.to(q + 'n', { backgroundColor: K.oro, duration: 0.2 }, x); c.to(q + 'b', { scaleX: 1, duration: Math.max(0.5, Math.min(u, fin - 0.1) - x - 0.5), ease: 'none' }, x);
      c.to(q + 'c', { strokeDashoffset: 0, duration: 0.35, ease: 'power1.in' }, Math.max(x + 0.3, Math.min(n < T.length - 1 ? u - 0.45 : Math.min(u - 0.9, Math.max(x + 0.6, u - 1.4)), fin - 0.85)));   // l ultima si vede intera per un secondo: a u - 0,45 la scena cambiava a meta disegno (31/12)
      if (n < T.length - 1) c.to(q + 'b', { opacity: 0.35, duration: 0.3 }, u);
      c.deve.push(q + 't', q + 'c');
    });
  },

  /** Il percorso: i numeri delle tappe segnano la strada, ogni tappa arriva quando la voce la nomina (31/12: prima erano tutte in vista da subito); quella in corso e grande. */
  sequenza(c) {
    c.fondo = 'avorio';
    const { s, id, a } = c, k = s.passi.length, y0 = s.titolo ? c.titolo(s.titolo) : 90, per = k > 3 ? Math.ceil(k / 2) : k, file = Math.ceil(k / per), gap = 90, w = (1700 - gap * (per - 1)) / per, h = Math.min(560, (905 - y0 - (file - 1) * 60) / file), T = c.intere(c.inFila(s.passi)), num = Math.min(120, h * 0.28), posto = h - num - 86, di = iconeDi(s.passi);
    c.daSubito(T);
    let max = 64, pp; do { pp = insieme(s.passi, w - 70, max, 24, 4, MX); max = pp[0].px - 2; } while (pp.some(x => x.righe.length * x.px * 1.1 > posto));   // mai sopra il numero
    const top = y0 + (905 - y0 - file * h - (file - 1) * 60) / 2;
    s.passi.forEach((p, j) => {
      const r = Math.floor(j / per), col = r % 2 ? per - 1 - (j % per) : j % per,   // tutti nella stessa griglia: la seconda riga torna indietro da sotto l ultimo (31/12)
        x = MARGINI.x0 + col * (w + gap), y = top + r * (h + 60), q = `${id}-s${j}`, ic = Math.min(130, num);
      if (j) c.h.push(`<div class="ab k-m" id="${q}g" style="left:${r2(x)}px;top:${r2(y + h / 2 - num * 0.8)}px;width:${r2(w)}px;text-align:center;font-size:${r2(num * 1.6)}px;line-height:1;color:${K.riga};">${j + 1}</div>`);
      c.h.push(`<div class="k-c" id="${q}" style="left:${r2(x)}px;top:${r2(y)}px;width:${r2(w)}px;height:${r2(h)}px;"><div class="ab" id="${q}b" style="left:0;top:0;width:100%;height:100%;background:${K.scuro};opacity:0;"></div><div class="ab" id="${q}f" style="left:0;bottom:0;width:100%;height:16px;background:${K.oro};transform-origin:${r % 2 ? 100 : 0}% 50%;transform:scaleX(0);"></div><div class="k-lo" id="${q}lo"></div>` +
        `<div class="ab k-m" style="left:32px;top:28px;font-size:${r2(num)}px;line-height:1;color:${K.oro};">${j + 1}</div>${icona(di[j], ic, K.oro, `right:32px;top:28px;`)}<div id="${q}t" style="color:${K.testo};">${testo(pp[j], 'k-m', `left:34px;bottom:44px;`)}</div></div>`);
      if (j < k - 1) { const giu = (j + 1) % per === 0, dir = r % 2 ? 180 : 0, ax = giu ? x + w / 2 - 28 : dir ? x - gap + 17 : x + w + 17, ay = giu ? y + h + 2 : y + h / 2 - 28; c.h.push(`<svg class="ab" id="${q}a" width="56" height="56" viewBox="0 0 24 24" fill="none" stroke="${K.oroScuro}" stroke-width="4" stroke-linecap="round" stroke-linejoin="round" style="left:${r2(ax)}px;top:${r2(ay)}px;transform:rotate(${giu ? 90 : dir}deg);"><path d="M3 12h17M13 5l7 7-7 7"/></svg>`); }
    });
    T.forEach(({ j, t: x, u, fin }, n) => {
      const q = `#${id}-s${j}`, z = Math.min(u, fin); if (n) { c.da(q, { opacity: 0, y: 90 }, { opacity: 1, y: 0, duration: 0.4, ease: 'power4.out' }, x); c.to(q + 'g', { opacity: 0, duration: 0.15 }, x); }
      c.to(q + 'b', { opacity: 1, duration: 0.2 }, x); c.to(q + 't', { color: K.carta, duration: 0.2 }, x); c.to(q, { scale: 1.04, duration: 0.3, ease: 'power3.out' }, x + 0.42); c.to(q + 'f', { scaleX: 1, duration: Math.max(0.6, z - x - 0.3), ease: 'none' }, x); c.to(q, { scale: 1, duration: 0.3, ease: 'power2.inOut' }, Math.max(x + 0.75, z < c.fine - 0.5 ? z - 0.4 : c.fine - 1)); c.legge(q + 'lo', x + 0.6, z); if (n) c.deve.push(q);   // la luce tiene viva la casella mentre la voce la spiega
      if (j < k - 1) c.da(q + 'a', { opacity: 0.25 }, { opacity: 1, duration: 0.2 }, Math.max(x + 0.5, z - 0.4));
    });
  },

  /** Il confronto: la tabella si legge intera, spenta; la riga di cui si parla si accende e una luce la legge da sinistra a destra, i buchi diventano rossi. Testo grande per
   *  il telefono (31/12, voto alla cieca: a 390 px di larghezza le caselle non si leggevano): se tutte le righe non ci stanno sopra i 52 px si va a pagine. */
  tabella(c) {
    c.fondo = 'notte';
    const { s, id, a } = c, nc = s.colonne.length, y0 = s.titolo ? c.titolo(s.titolo) : 90, alto = 915 - y0, w0 = 1700 * (nc > 4 ? 0.2 : 0.27), w = (1700 - w0) / nc, hh = 124, T = c.intere(c.inFila(s.righe), true), V = T.map(x => s.righe[x.j]), nr = V.length;
    const nh = insieme(s.colonne, w - 28, 46, 20, 2, MX), tutte = [].concat(...V.map(r => r.slice(1))).map(x => x || 'x');
    const prova = per => { const h = (alto - hh) / per; for (let m = 72; ; m -= 2) { const l = insieme(V.map(r => r[0]), w0 - 44, Math.min(60, m), 20, 3, MX), v = insieme(tutte, w - 36, m, 20, 4, IB); if (m <= 22 || (l.every(x => x.righe.length * x.px * 1.1 <= h - 24) && v.every(x => x.righe.length * x.px * 1.28 <= h - 24))) return { per, h, l, v, px: v[0].px }; } };
    let G = prova(nr); for (let per = nr - 1; per >= 2 && G.px < 52; per--) { const x = prova(per); if (x.px > G.px) G = x; }
    const { per, h, l: nl, v: cel } = G, pagine = Math.ceil(nr / per);
    let g = `<div class="ab" style="left:0;top:0;width:1700px;height:${hh}px;background:${K.scuro};"></div>` + s.colonne.map((x, q) => testo(nh[q], 'k-m', `left:${r2(w0 + q * w + 18)}px;top:${r2((hh - nh[q].righe.length * nh[q].px * 1.1) / 2)}px;color:${K.oro};`)).join('');
    for (let p = 0; p < pagine; p++) {
      const da = Math.min(p * per, Math.max(0, nr - per)), L = V.slice(da, da + per);   // l ultima pagina resta piena: riprende la riga di prima, gia accesa
      g += `<div class="ab" id="${id}-pg${p}" style="left:0;top:0;width:1700px;height:${alto}px;${p ? 'opacity:0;' : ''}">` + L.map((r, z) => {
        const j = da + z, y = hh + z * h, e = `${id}-g${p}r${z}`;
        return `<div class="ab" id="${e}" style="left:0;top:${r2(y)}px;width:1700px;height:${r2(h)}px;background:${K.sabbia};opacity:0;overflow:hidden;"><div class="k-lu ${e}u"></div></div><div class="ab" style="left:0;top:${r2(y)}px;width:1700px;height:3px;background:${K.riga};"></div>` + `<div class="ab" id="${e}n" style="left:0;top:0;opacity:${SPENTA};">` + testo(nl[j], 'k-m', `left:28px;top:${r2(y + (h - nl[j].righe.length * nl[j].px * 1.1) / 2)}px;color:${K.testo};`) + '</div>' +
          r.slice(1).map((v, q) => { const x = cel[j * nc + q]; return `<div class="ab" id="${e}x${q}" style="left:${r2(w0 + q * w)}px;top:${r2(y)}px;width:${r2(w)}px;height:${r2(h)}px;opacity:${SPENTA};">${v ? testo(x, 'k-i', `left:18px;top:${r2((h - x.righe.length * x.px * 1.28) / 2)}px;color:${K.testo};`) : `<div class="ab" style="left:10px;top:12px;width:${r2(w - 20)}px;height:${r2(h - 24)}px;border-radius:14px;border:5px dashed ${K.ko};background:rgba(178,58,42,.12);"></div>`}</div>`; }).join('');
      }).join('') + '</div>'; c.pieno.push(`#${id}-pg${p}`);
      L.forEach((r, z) => {
        const j = da + z, { t: x, u, fin } = T[j], e = `#${id}-g${p}r${z}`, tutti = [e + 'n'].concat(r.slice(1).map((_, q) => e + 'x' + q)), entra = T[p * per].t;
        if (j < p * per) { tutti.forEach(y => c.set(y, { opacity: 1 }, entra)); return; }   // gia letta nella pagina di prima
        c.to(e, { opacity: 1, duration: 0.2 }, x); tutti.forEach((y, q) => c.to(y, { opacity: 1, duration: 0.25 }, x + (q * Math.min(1, fin - x - 0.6)) / (nc * 1.2)));
        c.attesa(`.${id}-g${p}r${z}u`, x + 0.1, Math.min(fin - 0.1, Math.max(u, x + 1.3))); if (u < c.fine - 0.5) c.to(e, { opacity: 0, duration: 0.25 }, Math.min(u, fin - 0.35));
        if (p === pagine - 1) c.deve.push(...tutti);
      });
      if (p) { const x = T[p * per].t; c.set(`#${id}-pg${p - 1}`, { opacity: 0 }, x - 0.05); c.set(`#${id}-pg${p}`, { opacity: 1 }, x - 0.05); c.da(`#${id}-pg${p}`, { x: 120 }, { x: 0, duration: 0.35, ease: 'power4.out' }, x - 0.05); }
    }
    c.h.push(`<div class="k-c" style="left:${MARGINI.x0}px;top:${y0}px;width:1700px;height:${alto}px;">${g}<div class="k-lo" id="${id}-lo"></div></div>`); c.legge(`#${id}-lo`, a + 0.4, T[0].t);
  },

  /** La chiusura (31/12): a sinistra il marchio con il nome, l invito e l indirizzo grande; a destra i capitoli del video finche parla la voce, poi il posto del video
   *  successivo di YouTube (schermata finale: riquadro 16:9), con il cuore e il canale: e pieno anche se su YouTube non si mette niente. */
  finale(c) {
    c.fondo = 'avorio';
    const { id, a, cop } = c, fin = c.fine, c0 = Math.min(fin - 2, Math.max(a + 0.4, c.fineVoce + 0.15)), cap = cop.scene.filter(x => x.tipo === 'capitolo' && x.titolo).map(x => x.titolo).slice(0, 6), P = { x: 990, y: 226, w: 820, h: 462 }, L = 800;
    const inv = adatta(cop.invito || INVITO, L, 76, 40, 2, MX), ind = adatta('kore77.com', L, 150, 80, 1, MX), po = adatta('hello@kore77.com', L, 68, 40, 1, MX), can = adatta('Altri video sul canale KORE77', P.w, 46, 30, 1, IB);
    c.h.push(`<img class="ab" id="${id}-lo" src="assets/logo.png" style="left:${MARGINI.x0}px;top:96px;width:600px;clip-path:polygon(0 0, 100% 0, 100% 65%, 24.81% 65%, 24.81% 100%, 0 100%);">` +
      `<div class="ab" id="${id}-iv" style="left:0;top:0;">${testo(inv, 'k-m', `left:${MARGINI.x0}px;top:${r2(420 - inv.righe.length * inv.px * 0.55)}px;color:${K.testo};`)}</div>` +
      `<div class="ab" id="${id}-ev" style="left:${MARGINI.x0 - 14}px;top:${r2(530 + ind.px * 0.66)}px;width:${r2(larghezza('kore77.com', ind.px, MX) + 28)}px;height:${r2(ind.px * 0.42)}px;background:${K.oro};opacity:0.62;border-radius:8px;transform-origin:0 50%;transform:scaleX(0);"></div><div class="ab" id="${id}-in" style="left:0;top:0;">${testo(ind, 'k-m', `left:${MARGINI.x0}px;top:530px;color:${K.testo};`)}</div>` +
      `<div class="ab" id="${id}-po" style="left:0;top:0;">${testo(po, 'k-m', `left:${MARGINI.x0}px;top:${r2(560 + ind.px * 1.1 + 24)}px;color:${K.oroScuro};`)}</div>`);
    const dentro = `left:${P.x}px;top:${P.y}px;width:${P.w}px;height:${P.h}px;background:${K.scuro};`;
    if (cap.length) { const h = (P.h - 120) / cap.length, vv = insieme(cap, P.w - 170, 46, 24, 1, IB); c.h.push(`<div class="k-c" id="${id}-ca" style="${dentro}"><div class="ab k-m" style="left:44px;top:30px;font-size:42px;color:${K.oro};">In questo video</div>${vv.map((x, q) => `<div class="ab" id="${id}-ri${q}" style="left:44px;top:${r2(96 + q * h)}px;"><div class="ab k-m" style="left:0;top:${r2(h / 2 - 25)}px;font-size:44px;line-height:50px;color:${K.oro};">${q + 1}</div>${testo(x, 'k-i', `left:62px;top:${r2(h / 2 - x.px * 0.64)}px;color:${K.carta};`)}</div>`).join('')}</div>`); cap.forEach((_, q) => c.da(`#${id}-ri${q}`, { x: 120, opacity: 0 }, { x: 0, opacity: 1, duration: 0.35, ease: 'power4.out' }, a + 0.2 + q * 0.12)); c.to(`#${id}-ca`, { opacity: 0, duration: 0.2 }, c0); }
    c.h.push(`<div class="k-c" id="${id}-v" style="${dentro}background:${K.carta};opacity:0;"><img id="${id}-cu2" class="ab" src="assets/cuore.png" style="left:${P.w / 2 - 190}px;top:${P.h / 2 - 190}px;width:380px;height:380px;object-fit:contain;"></div><div class="ab" id="${id}-cn" style="left:0;top:0;opacity:0;">${testo(can, 'k-i', `left:${P.x}px;top:${P.y - 78}px;width:${P.w}px;text-align:center;color:${K.testo};`)}</div>`);
    const e = Math.min(a + 0.5, c0); c.da(`#${id}-lo`, { scale: 1.12, opacity: 0.2 }, { scale: 1, opacity: 1, duration: 0.45, ease: 'expo.out' }, a); c.da(`#${id}-iv`, { x: -90, opacity: 0 }, { x: 0, opacity: 1, duration: 0.45, ease: 'power4.out' }, e - 0.35); c.da(`#${id}-in`, { x: -90, opacity: 0 }, { x: 0, opacity: 1, duration: 0.45, ease: 'power4.out' }, e - 0.2); c.da(`#${id}-po`, { x: -90, opacity: 0 }, { x: 0, opacity: 1, duration: 0.45, ease: 'power4.out' }, e - 0.05);
    c.to(`#${id}-ev`, { scaleX: 1, duration: Math.min(2.4, fin - c0 - 0.6), ease: 'power1.inOut' }, c0 + 0.2);
    c.to(`#${id}-v`, { opacity: 1, duration: 0.2 }, c0); c.to(`#${id}-cn`, { opacity: 1, duration: 0.3 }, c0 + 0.1); c.da(`#${id}-cu2`, { scale: 0.8 }, { scale: 1, duration: 0.45, ease: 'power3.out' }, c0);
    for (let x = c0 + 0.8; x < fin - 0.6; x += 1.4) { c.to(`#${id}-cu2`, { scale: 1.12, duration: 0.09 }, x); c.to(`#${id}-cu2`, { scale: 1, duration: 0.14 }, x + 0.09); c.to(`#${id}-cu2`, { scale: 1.07, duration: 0.08 }, x + 0.26); c.to(`#${id}-cu2`, { scale: 1, duration: 0.16 }, x + 0.34); }   // il cuore di sempre, fino in fondo: l ultimo fotogramma e ancora la chiusura
  },
};

/**
 * Che cosa resta incompiuto in una scheda (31/12, voto alla cieca: spunta mancante, barra ferma, righe a segnaposto): si guarda l ultimo istante di ogni tratto in cui la
 * scheda si vede. Vuoto se va bene. Li niente e a meta di un entrata, nessun segno e disegnato a meta, nessuna barra e ferma a meta; alla fine tutto quello che la scheda
 * dichiara (c.deve) e intero, e in ogni mezzo secondo visibile c e contenuto vero (c.pieno). Nella pagina nessun riquadro segnaposto.
 */
function incompiuta(c, tl) {
  if (FERME_CARD.includes(c.s.tipo)) return [];
  const ko = [], E = {}, segna = (sel, da, y, t) => { (E[sel] = E[sel] || []).push({ da, y, t, f: t + (y.duration || 0) + (typeof y.stagger === 'number' ? y.stagger * 3 : 0) }); };
  new Function('tl', tl.join('\n'))({ fromTo: (q, da, y, t) => segna(q, da, y, t), to: (q, y, t) => segna(q, null, y, t), set: (q, y, t) => segna(q, null, Object.assign({}, y, { duration: 0 }), t) });
  const vale = (sel, p, x, base) => { let v = base; const l = (E[sel] || []).filter(e => e.y[p] !== undefined).sort((m, n) => m.t - n.t); if (l.length && l[0].da && l[0].da[p] !== undefined) v = l[0].da[p]; for (const e of l) { if (x < e.t) break; const d = e.da && e.da[p] !== undefined ? e.da[p] : v; v = x >= e.f || !e.y.duration ? e.y[p] : d + (e.y[p] - d) * ((x - e.t) / (e.f - e.t)); } return v; };
  const html = c.h.join(''), base = sel => { const m = html.match(new RegExp((sel[0] === '#' ? 'id="' : 'class="[^"]*') + sel.slice(1) + '"[^>]*style="[^"]*opacity:([\\d.]+)')); return m ? Number(m[1]) : 1; };
  if (/k-sk/.test(html)) ko.push('riquadro segnaposto');
  const V = c.tratti();
  V.forEach(([p, q], n) => {
    if (q - p < 1.2 && n < V.length - 1) return;   // un lampo in entrata: pezzi.js li toglie, qui niente fa in tempo
    const x = Math.min(q, c.fine - FERMA + 0.12) - 0.04;
    Object.keys(E).forEach(sel => {
      if (SFONDO.test(sel) || /-(cu|cf|vi\d+)$/.test(sel)) return;
      const off = vale(sel, 'strokeDashoffset', x, 1.05); if (E[sel].some(e => e.y.strokeDashoffset !== undefined) && off > 0.05 && off < 0.99) ko.push(sel + ' disegnato a meta');
      if (E[sel].some(e => e.y.scaleX !== undefined)) { const z = vale(sel, 'scaleX', x, 0); if (z > 0.02 && z < 0.98) ko.push(sel + ' riempita a meta'); }
      if (E[sel].some(e => e.y.opacity !== undefined && e.y.duration && x > e.t + 0.02 && x < e.f - 0.02)) ko.push(sel + ' a meta di un entrata');
    });
    if (n === V.length - 1) c.deve.forEach(sel => { if (E[sel] && E[sel].some(e => e.y.strokeDashoffset !== undefined) ? vale(sel, 'strokeDashoffset', x, 1.05) > 0.05 : vale(sel, 'opacity', x, base(sel)) < 0.98) ko.push(sel + ' non intera alla fine'); });
    if (c.pieno.length) for (let y = p + 0.3; y < q - 0.1; y += 0.5) if (!c.pieno.some(sel => vale(sel, 'opacity', y, base(sel)) > 0.9)) { ko.push('vuota a ' + r2(y)); break; }
  });
  return ko;
}
const FERME_CARD = ['titolo', 'capitolo', 'finale'];   // entrano ed escono, l evidenziatore corre: li guarda scene-finite.js

/** Una scena: { html, ko }. ko: il testo che non ci sta, e allora non si aggiunge niente alla linea del tempo. */
function scena(o) {
  const { s, i, sc, F, fine, cop, ultima } = o, id = 'k' + i, tl = [];
  if (!SCHEDE[s.tipo]) return { ko: 'tipo ' + s.tipo };
  const c = contesto(id, i, s, sc, F, fine, tl, cop, o.coperti);
  try { SCHEDE[s.tipo](c); } catch (e) { if (e instanceof NonCiSta) return { ko: 'testo troppo lungo: ' + e.message }; throw e; }
  const manca = incompiuta(c, tl);
  // stacco: si esce verso sinistra accelerando e si entra dalla stessa parte in frenata (cut-the-curve), una sola direzione per tutto il video
  if (i && s.tipo !== 'capitolo') c.da(`#${id}-k`, { x: 230, opacity: 0.35 }, { x: 0, opacity: 1, duration: 0.36, ease: 'power4.out' }, sc.start);
  if (!ultima && !(o.coperti || []).some(x => Math.abs(x[0] - fine) < 0.05 || (x[0] < fine - 0.05 && x[1] > fine - 0.05))) { c.to(`#${id}-k`, { x: -230, duration: 0.3, ease: 'power4.in' }, fine - 0.3); c.to(`#${id}-k`, { opacity: 0, duration: 0.16, ease: 'none' }, fine - 0.17); }
  // avvicinamento lento e continuo verso il centro della scheda: il 3,5% in tutto, i margini restano
  c.da(`#${id}-z`, { scale: 1 }, { scale: 1.035, duration: c.D, ease: 'none' }, sc.start);
  const st = 'left:0;top:0;width:1920px;height:1080px;';
  o.tl.push(...tl);
  return { manca, html: `<div id="${id}" class="clip sc" data-start="${r2(sc.start)}" data-duration="${r2(fine - sc.start)}" data-track-index="${1 + (i % 2)}" style="z-index:${2 + i};background:${FONDO[c.fondo]};">${c.sfondo || ''}<div class="ab" id="${id}-k" style="${st}"><div class="ab" id="${id}-z" style="${st}transform-origin:960px 500px;">${c.h.join('')}${c.sopra.join('')}</div></div></div>` };
}
module.exports = { scena, titoloBreve, iconeDi, CSS, adatta, iconaDi, MARGINI, SCHEDE, NonCiSta };

function prova() {
  const assert = require('assert'); let n = 0; const ok = (d, f) => { f(); n++; console.log('ok ' + d); };
  const es = JSON.parse(JSON.stringify(require('./esempio.json'))), una = (s, F, fine) => { const tl = []; const r = scena({ s, i: 1, sc: { start: 10 }, F: F || (s.frasi || []).map((_, j) => ({ start: 10 + j * 5, dur: 4.5 })), fine: fine || 12 + Math.max(1, (s.frasi || []).length) * 5, cop: es, tl, ultima: s.tipo === 'finale' }); return Object.assign(r, { tl }); };
  ok('tutti i tipi del copione hanno la scheda nuova', () => es.scene.forEach(s => { const r = una(s); assert(!r.ko, s.tipo + ' ' + r.ko); assert(r.tl.length > 5); assert(!/undefined|NaN|\u2014/.test(r.html + r.tl.join('')), s.tipo); }));
  ok('testo spezzato con le misure vere, mai oltre la larghezza', () => { const x = adatta('Una sola fonte, da cui tutti prendono il dato', 500, 90, 30, 4, MX); assert(x.righe.every(r => larghezza(r, x.px, MX) <= 500) && x.righe.length <= 4); });
  ok('un testo che non ci sta lascia la scena di sempre e nessuna animazione a meta', () => { const r = una({ tipo: 'elenco', titolo: 'x', frasi: ['a b c'], voci: [['Precipitevolissimevolmente'.repeat(4), ''], ['b', '']] }); assert(r.ko && !r.html && !r.tl.length); });
  ok('ogni voce si accende quando la voce la nomina', () => { const F = [{ start: 10, dur: 10 }], r = una({ tipo: 'valori', frasi: ['Sul sito costa cinquanta euro, sul marketplace costa sessanta euro'], voci: [['Sito', '50 €'], ['Marketplace', '60 €']] }, F, 22), t = j => Number(r.tl.find(x => x.includes('#k1-v' + j + 'n') && x.includes('opacity')).match(/, ([\d.]+)\);$/)[1]); assert(t(0) > 10 && t(0) < 12 && t(1) > 15 && t(1) < 18, t(0) + ' ' + t(1)); });
  ok('tempi sempre dentro la scena', () => es.scene.forEach(s => { const fine = 12 + Math.max(1, (s.frasi || []).length) * 5; una(s).tl.forEach(x => { const t = Number(x.match(/, (-?[\d.]+)\);$/)[1]); assert(t >= 9.3 && t <= fine, s.tipo + ' ' + x); }); }));
  ok('i prezzi diversi diventano quello della fonte, solo quando ci sono davvero', () => { const S = es.scene.find(x => x.tipo === 'schema'), i = es.scene.indexOf(S); assert(allinea(es, i, S)); assert.strictEqual(allinea(es, 0, S), null, 'senza valori prima'); assert.strictEqual(allinea({ scene: [{ tipo: 'valori', voci: [['Gestionale', '50 €'], ['Sito', '10%']] }] }, 1, { centro: 'Gestionale', attorno: ['Sito'] }), null); });
  ok('i passaggi chiave cadono dove la scheda si vede', () => { const c = contesto('k1', 1, {}, { start: 10 }, [], 40, [], es, [[9, 20], [27, 38]]); assert.deepStrictEqual(c.visibile(), [20, 27]); });
  ok('voci in fila: ognuna nella frase che ne parla, in ordine, e solo le mai nominate in mezzo alle vicine', () => {
    const F = [0, 1, 2, 3, 4].map(j => ({ start: 10 + j * 6, dur: 5 })), fr = ['Partiamo dai segnali.', 'Il commerciale aspetta il prezzo pieno.', 'A fine stagione gli sconti restano accesi.', 'Le estrazioni dei dati non coincidono.', 'Sono segnali comuni.'];
    const c = contesto('k1', 1, { frasi: fr }, { start: 9, dur: 32 }, F, 41, [], {}), t = c.inFila([['Campagne', 'prezzo pieno dopo mezza giornata'], ['Fine stagione', 'sconti rimasti'], ['Dati', 'estrazioni diverse']]);
    assert.ok(t[0] >= 16 && t[0] < 21 && t[1] >= 22 && t[1] < 27 && t[2] >= 28 && t[2] < 33, t.join());
    const u = c.inFila(['Campagne prezzo pieno', 'Qualcosa mai detto', 'Dati estrazioni diverse']); assert.ok(u[0] >= 16 && u[0] < 21 && u[2] >= 28 && u[1] > u[0] + 1 && u[1] < u[2] - 1, u.join());
    for (let n = 0; n < 3000; n++) { const R = q => (Math.abs(Math.sin(n * 12.9898 + q * 78.233)) * 43758.5453) % 1, m = 1 + Math.floor(R(1) * 5), k = 1 + Math.floor(R(2) * 7), P = ['prezzo', 'canale', 'regola', 'sconto', 'dati', 'cliente']; let x = 5; const G = Array.from({ length: m }, (_, j) => { const d = 0.8 + R(3 + j) * 5, f = { start: x, dur: d }; x += d + 0.2; return f; }), f = G.map((_, j) => 'La frase dice ' + P[Math.floor(R(20 + j) * 6)] + ' e ' + P[Math.floor(R(30 + j) * 6)] + '.');
      const z = contesto('k1', 1, { frasi: f }, { start: 4.8, dur: x - 4 }, G, x + 0.6, [], {}).inFila(Array.from({ length: k }, (_, j) => P[Math.floor(R(40 + j) * 6)])); assert.ok(z.length === k && z.every((y, j) => Number.isFinite(y) && y >= 5.1 && y <= Math.max(5.16, x + 0.6 - 1.59) && (!j || y >= z[j - 1])), n + ': ' + z.join()); }
    const w = c.inFila(['zzz', 'yyy', 'xxx']); assert.ok(w[0] < w[1] && w[1] < w[2] && w[2] <= 41 - 1.6, w.join());
  });
  ok('una voce coperta da una ripresa si accende quando torna a vedersi', () => { const F = [{ start: 10, dur: 5 }, { start: 16, dur: 5 }], c = contesto('k1', 1, { frasi: ['Il sito costa meno', 'Vince il sito, non il listino'] }, { start: 10 }, F, 24, [], es, [[10, 15.5]]); assert(c.momenti(['Sito', 'Listino'])[0] > 16); });
  ok('sotto una ripresa la scena finisce ferma', () => { const s = es.scene[0], F = s.frasi.map((_, j) => ({ start: 10 + j * 5, dur: 4.5 })), g = coperti => { const tl = []; scena({ s, i: 1, sc: { start: 10 }, F, fine: 32, cop: es, tl, coperti }); return tl.some(x => x.includes('"#k1-k"') && x.includes('-230')); }; assert(g([]) && !g([[32, 36]]) && !g([[28, 33]])); });
  ok('titolo a tutto schermo breve: la tesi, mai una frase tagliata', () => { assert.strictEqual(titoloBreve('Shopify Plus e gestionale: prezzi multimercato in un solo punto'), 'Prezzi multimercato in un solo punto'); assert.strictEqual(titoloBreve('Il prezzo giusto'), 'Il prezzo giusto'); const l = 'Un titolo lungo senza nessuna pausa dentro che resta intero come era'; assert.strictEqual(titoloBreve(l), l); });
  ok('titolo breve: mai un taglio che cambia il senso', () => ['Prezzi, sconti e promozioni per ogni mercato in Europa', 'Magento, addio: quando conviene davvero cambiare piattaforma', 'Quanto costa un ecommerce? Dipende da chi lo segue ogni giorno', 'Shopify Plus: come si gestiscono i prezzi di tanti mercati'].forEach(t => assert.strictEqual(titoloBreve(t), t)));
  ok('colonne: le righe dell ultima colonna sono controllate alla fine', () => { const i = es.scene.findIndex(x => x.tipo === 'colonne'), s = es.scene[i], F = s.frasi.map((_, j) => ({ start: 10 + j * 6, dur: 5.5 })), tl = [], c = contesto('k1', 1, s, { start: 10 }, F, 10 + s.frasi.length * 6 + 1, tl, es, []); SCHEDE.colonne(c); const u = s.colonne.length - 1, n = s.colonne[u].length - 1; assert.ok(n > 0); assert.deepStrictEqual(c.deve.filter(x => x.startsWith('.k1-l' + u + '-')).length, n, c.deve.join()); assert.deepStrictEqual(incompiuta(c, tl), []); c.to(c.deve[c.deve.length - 1], { opacity: 0.4, duration: 0.1 }, 15 + s.frasi.length * 6 - 5); assert.ok(/non intera alla fine/.test(incompiuta(c, tl).join())); });
  ok('chiusura: nome, invito, indirizzo grande, tutti i capitoli, e resta fino all ultimo fotogramma', () => { const cop = Object.assign({}, es, { scene: ['Uno', 'Due', 'Tre', 'Quattro', 'Cinque'].map(titolo => ({ tipo: 'capitolo', titolo })).concat({ tipo: 'finale', frasi: ['a b'] }) }), tl = [], r = scena({ s: cop.scene[5], i: 5, sc: { start: 10 }, F: [{ start: 10, dur: 4 }], fine: 21.5, cop, tl, ultima: true });
    ['kore77.com', 'hello@kore77.com', 'Scrivici', 'Cinque', 'assets/logo.png', 'canale KORE77'].forEach(x => assert(r.html.includes(x), x)); const via = tl.filter(x => /opacity":0[,}]/.test(x.replace(/^tl.fromTo\([^{]*\{[^}]*\}/, ''))); assert(via.every(x => x.includes('-ca"')), via.join()); });
  ok('voci accanto: mai due volte lo stesso disegno', () => { const l = iconeDi(['K-Orchestrator', 'Gestionale: dati di base', 'Shopify Plus: vetrina', 'Prodotti', 'Prezzi', 'Giacenze', 'Ordini']); assert.strictEqual(new Set(l).size, 7, l.join()); assert(l[0] !== l[1]); });
  ok('niente riquadri segnaposto e niente a meta sotto una ripresa, ovunque cada la copertura', () => { let q = 7; const rnd = () => (q = (q * 16807) % 2147483647) / 2147483647; const lunghi = es.scene.map(s => JSON.parse(JSON.stringify(s)));
    lunghi.push({ tipo: 'tabella', frasi: Array(6).fill('Il prezzo cambia con una promozione'), colonne: ['Prezzi ritoccati a mano', 'Regole centrali'], righe: [['Cambio prezzo', 'Canale per canale', 'Una modifica, arriva ovunque'], ['Promozione', 'Sconto da togliere a mano', 'Regola con inizio e fine'], ['Nuovo mercato', 'Settimane a ricostruire', 'Regola, campione, collegamento'], ['Domande a fine stagione', 'Memoria di un collega', 'Risposta nella regola']] });
    lunghi.forEach(s => { for (let n = 0; n < 60; n++) { const F = (s.frasi || []).map((_, j) => ({ start: 10 + j * 5, dur: 4.5 })), fine = 12 + Math.max(1, F.length) * 5, cop = []; let x = 10 + rnd() * 6; while (x < fine) { const d = 2.5 + rnd() * 6; cop.push([r2(x), r2(Math.min(fine, x + d))]); x += d + 1.3 + rnd() * 7; }
      const r = scena({ s, i: 1, sc: { start: 10 }, F, fine, cop: es, tl: [], coperti: cop, ultima: s.tipo === 'finale' }); assert(!r.ko, r.ko); assert.deepStrictEqual(r.manca, [], s.tipo + ' ' + JSON.stringify(cop) + ' fine ' + fine); } }); });
  ok('il controllo vede davvero una riga a meta, una spunta mancante e un riquadro segnaposto', () => { const c = contesto('k1', 1, { tipo: 'elenco' }, { start: 10 }, [], 30, [], es, [[20, 30]]); c.h.push('<div class="k-sk" id="k1-z9"></div><div class="ab" id="k1-t" style="opacity:0.45;">x</div>'); c.deve.push('#k1-t', '#k1-c'); const l = incompiuta(c, ['tl.to("#k1-b", {"scaleX":1,"duration":8}, 18);', 'tl.to("#k1-c", {"strokeDashoffset":0,"duration":0.35}, 25);']).join(' '); ['segnaposto', '#k1-b riempita a meta', '#k1-t non intera', '#k1-c non intera'].forEach(x => assert(l.includes(x), x + ' | ' + l)); });
  ok('elenco: l ultima spunta e finita un secondo prima che la scena cambi, le altre quando cambia il punto', () => { const r = una({ tipo: 'elenco', titolo: 'I segnali', frasi: ['a b c', 'd e f'], voci: [['Uno', ''], ['Due', '']] }), t = j => Number(r.tl.find(x => x.includes('v' + j + 'c') && x.includes('strokeDashoffset')).match(/, ([\d.]+)\);$/)[1]); assert(22 - (t(1) + 0.35) >= 1 && t(0) < t(1), t(0) + ' ' + t(1)); });
  ok('a fine scena ogni scheda e ferma, anche se la voce arriva all ultima voce troppo tardi', () => es.scene.filter(s => s.tipo !== 'finale').forEach(s => [0, 1].forEach(tardi => { const n = Math.max(1, (s.frasi || []).length), fine = 12 + n * 5, F = tardi ? (s.frasi || []).map((_, j) => ({ start: j === n - 1 ? fine - 0.9 : 10 + j * 0.5, dur: 0.4 })) : undefined, r = una(s, F, fine); assert(!r.ko, s.tipo + ' ' + r.ko);
    r.tl.forEach(x => { const t = Number(x.match(/, (-?[\d.]+)\);$/)[1]), d = [...x.matchAll(/duration"?: ?([\d.]+)/g)].pop(), g = Number((x.match(/stagger: ([\d.]+)/) || [])[1] || 0) * 4; if (/"repeat"/.test(x) || SFONDO.test((x.match(/\("([^"]+)"/) || [])[1]) || !d || t >= fine - 0.6) return; assert(t + Number(d[1]) + g <= fine - 0.35, s.tipo + ' ' + tardi + ' ' + x); }); })));
  ok('percorso: passi tutti uguali e in griglia, la seconda riga sotto la prima', () => [3, 4, 5, 6].forEach(k => { const R = una({ tipo: 'sequenza', titolo: 'Da dove cominciare', frasi: ['a b c'], passi: ['Mappare', 'Scegliere', 'Scrivere', 'Togliere', 'Concordare', 'Provare'].slice(0, k) }).html.match(/id="k1-s\d" style="left:[\d.]+px;top:[\d.]+px;width:[\d.]+px/g).map(x => x.match(/[\d.]+(?=px)/g).map(Number)), per = k > 3 ? Math.ceil(k / 2) : k; assert.strictEqual(R.length, k); assert.strictEqual(new Set(R.map(x => x[2])).size, 1); R.slice(per).forEach((x, j) => assert.strictEqual(x[0], R[per - 1 - j][0])); }));
  ok('gli errori hanno la croce, non la spunta', () => { const v = { tipo: 'elenco', frasi: ['a b c'], voci: [['Uno', ''], ['Due', '']] }; assert(una(Object.assign({ titolo: 'Tre errori comuni' }, v)).html.includes('M6 6L18 18')); assert(!una(Object.assign({ titolo: 'Tre domande' }, v)).html.includes('M6 6L18 18')); });
  ok('icone: calzanti, e scheda se nessuna parola calza', () => { assert.strictEqual(iconaDi('Marketplace'), 'negozio'); assert.strictEqual(iconaDi('Gestionale'), 'archivio'); assert.strictEqual(iconaDi('Zzz'), 'scheda'); });
  ok('niente oscillazioni infinite', () => es.scene.forEach(s => assert(!/yoyo|repeat":-1/.test(una(s).tl.join('')))));
  console.log(n + ' prove riuscite');
}
if (require.main === module && process.argv[2] === '--prova') prova();
