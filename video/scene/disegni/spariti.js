/**
 * Testi che spariscono o vengono sostituiti a meta scena (2026-12-27): quanto restano leggibili, dalla fine dell ingresso all inizio dell uscita.
 * La stessa scritta in piu punti conta insieme: finche una resta a schermo non e sparita (il cartellino del prezzo che viaggia, il prezzo vecchio sui canali). Contano solo testi con lettere o cifre: il punto interrogativo segnaposto e un segno.
 */
'use strict';
const VUOTI = /^(path|circle|rect|br|img|line)$/i, COPRE = { facciata: [['n', 'v']] };   // la finestra nuova copre la vecchia
// la stessa parola altrove dice un altra cosa: il Venduto del secondo ordine, la riga verde del codice, il nome della piattaforma vecchia
const DA_SOLI = { ordini: ['ov1'], codice: ['ok'], facciata: ['v'] };
/** Dalla pagina: per ogni elemento con id il testo che contiene, gli elementi che lo contengono e se nasce nascosto. */
function elementi(html) {
  const tutti = new Map(), pila = [];
  html.replace(/<(\/?)([a-z0-9]+)([^>]*)>|([^<]+)/gi, (x, chiude, tag, at, testo) => {
    if (testo !== undefined) { const t = testo.replace(/&nbsp;/g, ' ').trim(); if (t) pila.forEach(p => { if (p) tutti.get(p).testo += (tutti.get(p).testo ? ' ' : '') + t; }); return ''; }
    if (VUOTI.test(tag)) return '';
    if (chiude) { pila.pop(); return ''; }
    const id = (/ id="([^"]+)"/.exec(at) || [])[1]; if (id) tutti.set(id, { testo: '', dentro: pila.filter(Boolean), nasce: /opacity:0(;|")/.test(at) }); pila.push(id); return '';
  });
  return tutti;
}
/** html e tl di una scena che comincia a 0; torna [{ id, testo, secondi }]. fermo: secondo da cui la scena e ferma (entrata in corsa, video/taglio.js). */
function spariti(tipo, html, tl, id, fermo) {
  const el = elementi(html), l = [], v = [];
  new Function('tl', tl.join('\n'))({ to: (e, al, t) => l.push({ e: e.slice(1), t, al }), fromTo: (e, da, al, t) => l.push({ e: e.slice(1), t, al, da }), set() {} });
  l.sort((a, b) => a.t - b.t);
  const fine = m => m.t + (m.al.duration === undefined ? 0.5 : m.al.duration), entra = e => { const m = l.find(q => q.e === e && q.da && q.da.opacity === 0); return m ? fine(m) : 0; };
  el.forEach((x, e) => {
    if (!/[\p{L}\d]/u.test(x.testo)) return;
    const mosse = l.filter(m => m.e === e && m.al.opacity !== undefined), prima = Math.max(0, ...x.dentro.map(entra));
    let da = x.nasce || mosse[0] && mosse[0].da && mosse[0].da.opacity === 0 ? null : prima;
    mosse.forEach(m => { if (m.al.opacity > 0) { if (da === null) da = Math.max(prima, fine(m)); } else if (da !== null) { v.push({ e, testo: x.testo, da, a: m.t }); da = null; } });
    if (da !== null) v.push({ e, testo: x.testo, da, a: Infinity });
  });
  (COPRE[tipo] || []).forEach(([sopra, sotto]) => { const m = l.find(q => q.e === id + '-' + sopra), x = el.get(id + '-' + sotto); if (m && x) { v.filter(q => q.e === id + '-' + sotto).forEach(q => v.splice(v.indexOf(q), 1)); v.push({ e: id + '-' + sotto, testo: x.testo, da: 0, a: m.t }); } });
  if (fermo) v.forEach(x => { x.da = Math.max(x.da, fermo); });
  // la stessa scritta in piu punti conta una volta, finche almeno una resta a schermo
  const solo = x => (DA_SOLI[tipo] || []).some(q => x.e === id + '-' + q), uniti = []; v.filter(x => x.a > x.da).sort((a, b) => a.da - b.da).forEach(x => { const u = !solo(x) && uniti.find(q => !solo(q) && q.testo === x.testo && x.da <= q.a); if (u) u.a = Math.max(u.a, x.a); else uniti.push(Object.assign({}, x)); });
  return uniti.filter(x => x.a < Infinity).map(x => ({ id: x.e, testo: x.testo, secondi: Math.round((x.a - x.da) * 100) / 100 }));
}
module.exports = { spariti };
