/**
 * Reel a racconto: scelte possibili, varieta e controllo dei dati, senza disegni e senza librerie. K-Hub tiene la stessa copia, parola per
 * parola, in K-Hub - Social Racconto.gs (un test ferma il rilascio se cambia una sola delle due): i dati si controllano prima del montaggio.
 */
'use strict';
const SIMBOLI = ['lucchetto', 'scheda', 'presa', 'capo', 'scontrino', 'report', 'tesserino', 'tabella'], PEZZI = ['richieste', 'conto', 'lista', 'pagina', 'errore', 'tabella', 'schermi', 'candidati'], APERTURE = ['blocco', 'schermi', 'candidati'];
const SCELTE = { apertura: ['parete', 'coda', 'strappo'], fondi: ['notte', 'avorio', 'oro'], posizioni: ['alto', 'basso'], uscite: ['affonda', 'sale', 'apre', 'lato', 'corsa'], camera: ['avanti', 'indietro', 'lato'], arrivo: ['cade', 'scorre', 'timbro'] };
const STILE0 = { apertura: 'parete', fondi: ['oro', 'notte', 'avorio'], posizioni: ['alto', 'alto', 'alto'], uscite: ['affonda', 'sale', 'apre'], camera: 'avanti', arrivo: 'cade' };
const FONDO_ARRIVO = { cade: 'notte', scorre: 'avorio', timbro: 'oro' };

/** Quante scelte due reel hanno in comune, posto per posto (apertura, simbolo, ordine dei pezzi, fondi, posizioni, uscite, camera, arrivo): 14 in tutto. Il taglio in corsa e il passaggio della casa, c e in ogni reel nuovo: non conta ne come uguale ne come diverso. */
function impronta(r) { const s = Object.assign({}, STILE0, r.stile || {}); return [r.apertura ? r.apertura.tipo : s.apertura, r.apertura ? r.apertura.tipo : r.blocco.simbolo].concat(r.punti.map(x => x.pezzo).join('-'), s.fondi, s.posizioni, s.uscite, s.camera, r.arrivo && r.arrivo.tipo || s.arrivo); }
const PESI = [2, 2, 2, 1, 1, 1, 0.5, 0.5, 0.5, 0.5, 0.5, 0.5, 1, 2];
function somiglianza(a, b) { const x = impronta(a), y = impronta(b); const p = PESI.map((q, i) => x[i] === 'corsa' && y[i] === 'corsa' ? 0 : q); return x.reduce((t, v, i) => t + (v === y[i] ? p[i] : 0), 0) / p.reduce((t, v) => t + v, 0); }
const SOGLIA = 0.4;   // oltre, due reel sembrano lo stesso modello
/** Motivi per cui un reel e troppo simile agli ultimi (dal piu recente): vuoto se va bene. */
function troppoSimile(r, ultimi) { const m = [], L = (ultimi || []).slice(0, 3); if (L[0]) { const x = impronta(r), y = impronta(L[0]); [[0, 'stessa apertura'], [1, 'stesso simbolo'], [2, 'stesso ordine dei pezzi'], [13, 'stesso arrivo']].forEach(([i, t]) => { if (x[i] === y[i]) m.push(t + ' del reel prima'); }); }
  L.forEach((u, i) => { const s = somiglianza(r, u); if (s > SOGLIA) m.push('uguale al ' + Math.round(s * 100) + '% al reel di ' + (i + 1) + ' prima'); }); return m; }
/** Stile per un racconto gia scritto (simbolo e ordine li decide il contenuto): il meno simile agli ultimi tre, sempre lo stesso a parita di dati. */
function scegliStile(r, ultimi) {
  const L = (ultimi || []).slice(0, 3), seme = String(r.oggetto && r.oggetto.valore || '').split('').reduce((t, c) => (t * 31 + c.charCodeAt(0)) % 9973, 7), S = SCELTE, tutti = [];
  S.apertura.forEach(apertura => S.arrivo.forEach(arrivo => S.camera.forEach(camera => S.fondi.forEach(f0 => S.fondi.forEach(f1 => S.fondi.forEach(f2 => { if (f0 === f1 || f1 === f2 || f2 === FONDO_ARRIVO[arrivo]) return;
    ['alto-basso-alto', 'basso-alto-basso', 'alto-alto-basso', 'basso-alto-alto', 'alto-alto-alto'].forEach(p => ['corsa-sale-apre', 'lato-corsa-sale', 'corsa-lato-affonda', 'sale-corsa-lato', 'affonda-corsa-apre', 'apre-corsa-affonda'].forEach(u => tutti.push({ apertura, fondi: [f0, f1, f2], posizioni: p.split('-'), uscite: u.split('-'), camera, arrivo }))); }))))));
  let meglio = null, voto = Infinity; for (let i = 0; i < tutti.length; i++) { const st = tutti[(i * 7 + seme) % tutti.length], q = Object.assign({}, r, { stile: st }), v = L.reduce((t, u, j) => t + somiglianza(q, u) * [1, 0.7, 0.5][j], 0) + troppoSimile(q, L).length; if (v < voto - 1e-9) { voto = v; meglio = st; } }
  return meglio;
}

/** Problemi dei dati (vuoto se vanno bene): con un problema il reel resta quello di sempre. */
function controlla(d) {
  const ko = [], r = d && d.racconto, t = (o, q, max, dove) => { const v = o && o[q]; if (typeof v !== 'string' || !v.trim() || v.length > max) ko.push(`${dove}${q} manca o supera ${max} caratteri`); };
  try {
    if (!r || typeof r !== 'object' || !r.oggetto || !r.blocco || !r.arrivo || !Array.isArray(r.punti) || r.punti.length !== 3) return ['servono oggetto, blocco, 3 punti e arrivo'];
    t(d, 'titolo', 72, ''); t(d, 'occhiello', 30, '');
    t(d, 'chiusuraTitolo', 40, ''); t(d, 'chiusuraTesto', 64, '');
    t(r.oggetto, 'nome', 18, 'oggetto: '); t(r.oggetto, 'valore', 10, 'oggetto: '); t(r.oggetto, 'stato', 24, 'oggetto: ');
    if (r.oggetto.esempio !== undefined && typeof r.oggetto.esempio !== 'boolean') ko.push('oggetto: esempio e un si o no');
    if (SIMBOLI.indexOf(r.blocco.simbolo) < 0) ko.push('blocco: simbolo sconosciuto');
    t(r.blocco, 'esito', 20, 'blocco: '); t(r.arrivo, 'esito', 20, 'arrivo: ');
    if (r.apertura !== undefined) { const q = r.apertura; if (!q || APERTURE.indexOf(q.tipo) < 0) ko.push('apertura: tipo sconosciuto'); else if (q.tipo === 'blocco') { t(q, 'nota', 24, 'apertura: '); if (!Array.isArray(q.tessere) || q.tessere.length !== 3 || !q.tessere.every(v => typeof v === 'string' && v.trim() && v.length <= 12)) ko.push('apertura: 3 tessere, massimo 12 caratteri'); }
      else if (q.tipo === 'candidati') { t(q, 'posto', 22, 'apertura: '); t(q, 'timbro', 12, 'apertura: '); if (!Array.isArray(q.candidati) || q.candidati.length !== 2 || !q.candidati.every(v => typeof v === 'string' && v.trim() && v.length <= 22)) ko.push('apertura: 2 candidati, massimo 22 caratteri'); if (q.promosso !== 0 && q.promosso !== 1) ko.push('apertura: promosso e 0 o 1'); }
      else { const v = q; t(v, 'voce', 26, 'apertura: '); if (!Array.isArray(v.valori) || v.valori.length !== 3 || !v.valori.every(x => typeof x === 'string' && x.trim() && x.length <= 5) || new Set(v.valori).size < 2) ko.push('apertura: 3 valori da 5 caratteri, non tutti uguali'); } }
    if (r.arrivo.tipo === 'candidati') { t(r.arrivo, 'posto', 22, 'arrivo: '); t(r.arrivo, 'esito', 12, 'arrivo: '); if (!r.apertura || r.apertura.tipo !== 'candidati') ko.push('arrivo: candidati vuole la stessa apertura'); }
    else if (r.arrivo.tipo !== undefined) { const q = r.punti.find(x => x && x.pezzo === 'schermi'); if (r.arrivo.tipo !== 'schermi in uno') ko.push('arrivo: tipo sconosciuto'); else if (!q) ko.push('arrivo: schermi in uno vuole il pezzo schermi'); if (!/^\S{1,5},\s*\S.*$/.test(r.arrivo.esito || '')) ko.push('arrivo: esito come "96, per tutti"'); }
    if (r.arrivo.pausa !== undefined) ko.push('arrivo: pausa non esiste, la musica non si puo fermare');
    if (r.stile !== undefined) { const s = r.stile; if (!s || typeof s !== 'object') ko.push('stile: non e un oggetto'); else {
      ['apertura', 'camera', 'arrivo'].forEach(q => { if (s[q] !== undefined && SCELTE[q].indexOf(s[q]) < 0) ko.push('stile: ' + q + ' sconosciuta'); });
      ['fondi', 'posizioni', 'uscite'].forEach(q => { if (s[q] !== undefined && !(Array.isArray(s[q]) && s[q].length === 3 && s[q].every(v => SCELTE[q].indexOf(v) >= 0))) ko.push('stile: ' + q + ' vuole 3 valori fra ' + SCELTE[q].join(', ')); });
      if (Array.isArray(s.uscite) && (s.uscite[2] === 'corsa' || s.uscite.filter(v => v === 'corsa').length > 2)) ko.push('stile: corsa solo fra un punto e l altro, al massimo due per reel');
      const f = s.fondi || STILE0.fondi; if (Array.isArray(f) && (f[0] === f[1] || f[1] === f[2] || f[2] === FONDO_ARRIVO[s.arrivo || STILE0.arrivo])) ko.push('stile: due scene di seguito sullo stesso fondo'); } }
    if (r.tiktok !== undefined) t(r.tiktok, 'chiusuraTesto', 60, 'tiktok: ');
    if (new Set(r.punti.map(x => x && x.pezzo)).size < 3) ko.push('punti: ogni pezzo una volta sola');
    r.punti.forEach((s, i) => { const w = 'punto ' + (i + 1) + ': ', q = (d.punti || [])[i], lista = (v, a, b) => Array.isArray(v) && v.length >= a && v.length <= b;
      t(q, 'titolo', 38, w); t(q, 'testo', 64, w);
      const riga = (v, limiti) => Array.isArray(v) && v.length === limiti.length && v.every((x, j) => typeof x === 'string' && x.trim() && x.length <= limiti[j]);
      if (s && s.esempio !== undefined && typeof s.esempio !== 'boolean') ko.push(w + 'esempio e un si o no');
      if (!s || PEZZI.indexOf(s.pezzo) < 0) ko.push(w + 'pezzo sconosciuto');
      else if (s.pezzo === 'richieste') { if (!lista(s.voci, 3, 4) || !s.voci.every(v => typeof v === 'string' && v.trim() && v.length <= 34)) ko.push(w + 'voci: da 3 a 4, massimo 34 caratteri'); else if (s.segni !== undefined && !(Array.isArray(s.segni) && s.segni.length === s.voci.length && s.segni.every(v => typeof v === 'string' && v.length <= 1))) ko.push(w + 'segni: uno per voce, un carattere o vuoto'); }
      else if (s.pezzo === 'conto') { if (s.numero !== undefined && s.numero !== false) ko.push(w + 'numero: solo false'); else if (!lista(s.voci, 3, 4) || !s.voci.every(v => riga(v, [13, 10]))) ko.push(w + 'voci: da 3 a 4, [cosa 13, chi 10]'); else if ((s.nostro === undefined) === (s.vuoto === undefined)) ko.push(w + 'conto: o nostro o vuoto, uno solo'); else { const c = s.voci.filter(v => v[1] === (s.nostro === undefined ? s.vuoto : s.nostro)).length; if (!c || c === s.voci.length) ko.push(w + 'nostro o vuoto: uno dei "chi", non tutti'); } }
      else if (s.pezzo === 'candidati') { if (!r.apertura || r.apertura.tipo !== 'candidati') ko.push(w + 'candidati vuole la stessa apertura'); t(s, 'capo', 28, w); t(q, 'testo', 34, w + 'candidati, frase in grande: '); if (!lista(s.risposte, 2, 2) || !s.risposte.every(v => typeof v === 'string' && v.trim() && v.length <= 28)) ko.push(w + 'risposte: 2, massimo 28 caratteri'); }
      else if (s.pezzo === 'schermi') { if (!lista(s.schermi, 3, 3) || !s.schermi.every(v => riga(v, [10, 5, 24]))) ko.push(w + 'schermi: 3, [chi 10, valore 5, come conta 24]'); }
      else if (s.pezzo === 'pagina') { if (!lista(s.campi, 3, 3) || !s.campi.every(v => riga(v, [8, 9, 10]))) ko.push(w + 'campi: 3, [campo 8, valore 9, fonte 10]'); else if (s.campi.some(v => /^color/i.test(v[0]) && !/blu/i.test(v[1]))) ko.push(w + 'campi: il capo si colora di blu, il colore deve essere un blu'); }
      else if (s.pezzo === 'tabella') { if (s.aperta !== undefined && s.aperta !== true) ko.push(w + 'aperta: solo true'); if (!riga(s.colonne, [16, 12])) ko.push(w + 'colonne: [16, 12]'); if (!lista(s.righe, 3, 3) || !s.righe.every(v => riga(v, [18, 9]))) ko.push(w + 'righe: 3, [cosa 18, valore 9]; l ultima si riempie per ultima'); }
      else if (s.pezzo === 'errore') { [['sbagliato', 34], ['giusto', 44]].concat(s.nota === undefined ? [] : [['nota', 40]]).forEach(([q, max]) => t(s, q, max, w)); }
      else if (!lista(s.righe, 3, 3) || !riga(s.righe[0], [11, 16, 16]) || !s.righe.slice(1).every(v => riga(v, [11, 16]))) ko.push(w + 'righe: la prima [cosa 11, prima 16, dopo 16], le altre due [cosa 11, prima 16]');
      else if (s.righe[0][1] === s.righe[0][2]) ko.push(w + 'righe: dopo la spunta lo stato deve cambiare'); });
  } catch (e) { ko.push('dati che il racconto non riesce a leggere'); }
  return ko;
}

module.exports = { SIMBOLI, PEZZI, APERTURE, SCELTE, STILE0, FONDO_ARRIVO, somiglianza, troppoSimile, scegliStile, controlla };
