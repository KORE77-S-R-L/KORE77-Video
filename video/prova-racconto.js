/**
 * Prova dei reel a racconto: NODE_PATH=<node_modules con gsap e puppeteer-core> node video/prova-racconto.js [solo-limiti]
 * 1. I limiti del catalogo sono quelli del codice: al massimo passa, un carattere in piu no.
 * 2. Tutti e 6 gli ordini dei pezzi e tutte le scelte di stile (ogni pezzo su ogni fondo, in alto e in basso), nei tre formati, con i testi piu lunghi e piu corti ammessi: niente testi fuori dalla zona sicura o dal
 *    riquadro, sovrapposti o sotto MINIMO; l ultimo fotogramma uguale al primo.
 */
'use strict';
const fs = require('fs'), os = require('os'), path = require('path'), { pathToFileURL } = require('url'), { execFileSync } = require('child_process');
const RA = require('./racconto/index.js'), cat = require('./racconto/catalogo.json'), risorse = path.join(__dirname, '../tutorial/assets');
const { FEED } = require('./hf-reel.js');   // reel: con le tolleranze qui sotto (16 px in alto, 24 in basso) i testi fermi stanno nella zona del feed; ogni momento lo guarda prova-feed.js
const MINIMO = 40, copia = x => JSON.parse(JSON.stringify(x));
const PAROLE = 'magazzino commerciale ordini prodotto campagna gestionale marketing dati nuovo cambiamento'.split(' ');
const lungo = n => { let s = '', i = n; while (s.length < n) { const w = PAROLE[i++ % PAROLE.length]; s += (s ? ' ' : '') + (s.length + w.length + 1 > n ? 'commerciale'.slice(0, Math.max(1, n - s.length - 1)) : w); } s = s.slice(0, n).trim(); return s + 'o'.repeat(n - s.length); };
const una = n => 'Commercializzazione'.slice(0, n);
const ORDINI = [[0, 1, 2], [0, 2, 1], [1, 0, 2], [1, 2, 0], [2, 0, 1], [2, 1, 0], [0, 1, 3], [3, 0, 1], [1, 3, 0], [2, 3, 1], [4, 0, 2], [1, 4, 0], [2, 1, 4], [5, 0, 4], [0, 5, 1], [4, 2, 5], [6, 1, 2], [2, 6, 0], [1, 0, 6], [7, 2, 0], [2, 7, 1], [0, 1, 7]], T = cat.testi, P = cat.parti, Z = cat.pezzi;
// stili che coprono ogni coppia pezzo-fondo-posizione, ogni apertura, uscita, camera e arrivo: a ogni caso quello che ne aggiunge di piu
function stili(casi) {
  const S = RA.SCELTE, visti = new Set(), tutti = [], arrivo = { cade: 'notte', scorre: 'avorio', timbro: 'oro' };
  S.fondi.forEach(a => S.fondi.forEach(b => S.fondi.forEach(c => S.arrivo.forEach(f => { if (a !== b && b !== c && c !== arrivo[f]) for (let m = 0; m < 8; m++) S.apertura.forEach(q => S.uscite.forEach((u, i) => tutti.push({ apertura: q, fondi: [a, b, c], posizioni: [0, 1, 2].map(j => S.posizioni[m >> j & 1]), uscite: [0, 1, 2].map(j => S.uscite[(i + j) % 4]), camera: S.camera[(i + m) % 3], arrivo: f }))); }))));
  return casi.map(({ ordine, massimo }) => { let meglio, voto = -1, prese; for (const s of tutti) { const c = ordine.map((o, j) => [o, s.fondi[j], s.posizioni[j]].join()).concat(ordine.map((o, j) => o + s.uscite[j]), s.apertura + s.arrivo, s.apertura + massimo, s.arrivo + massimo, s.camera), v = c.filter(x => !visti.has(x)).length; if (v > voto) { voto = v; meglio = s; prese = c; } } if (!voto) visti.clear(); prese.forEach(x => visti.add(x)); return meglio; });
}
function dati(massimo, ordine, simbolo, stile) {
  const t = (c, corto) => massimo ? lungo(c.max) : corto, u = (c, corto) => massimo ? una(c.max) : corto, n = massimo ? 4 : 3, giro = f => Array.from({ length: n }, (x, i) => f(i));
  const pezzi = [{ pezzo: 'richieste', esempio: true, voci: giro(() => t(Z.richieste.campi.voci.voce, 'Resi')) },
    { pezzo: 'conto', esempio: true, nostro: u(Z.conto.campi.nostro, 'Voi'), voci: giro(i => [t(Z.conto.campi.voci.voce[0], 'CRM'), i ? u(Z.conto.campi.voci.voce[1], 'Voi').replace(/.$/, 'x') : u(Z.conto.campi.nostro, 'Voi')]) },
    { pezzo: 'lista', esempio: true, righe: [0, 1, 2].map(q => [u(Z.lista.campi.righe.voce[0], 'Dati'), t(Z.lista.campi.righe.voce[1], 'No')].concat(q ? [] : [t(Z.lista.campi.righe.voce[2], 'Si').replace(/.$/, 'x')])) },
    { pezzo: 'pagina', esempio: true, campi: [0, 1, 2].map(() => [u(Z.pagina.campi.campi.voce[0], 'Peso'), u(Z.pagina.campi.campi.voce[1], '1 kg'), u(Z.pagina.campi.campi.voce[2], 'PIM')]) },
    { pezzo: 'errore', sbagliato: t(Z.errore.campi.sbagliato, 'No'), giusto: t(Z.errore.campi.giusto, 'Si'), ...(massimo ? { nota: t(Z.errore.campi.nota, 'Nota') } : {}) },
    { pezzo: 'tabella', esempio: true, colonne: [0, 1].map(q => t(Z.tabella.campi.colonne.voce[q], 'Voce')), righe: [0, 1, 2].map(() => [t(Z.tabella.campi.righe.voce[0], 'Resi'), massimo ? '1.234,56€' : '8']) },
    { pezzo: 'schermi', esempio: true, schermi: ['12000', '10800', '96'].map((v, i) => [t(Z.schermi.campi.schermi.voce[0], 'IT'), massimo ? '1.' + v.slice(0, 3) : v.slice(0, 3), t(Z.schermi.campi.schermi.voce[2], 'Con resi')]) }];
  pezzi.push({ pezzo: 'candidati', capo: t(Z.candidati.campi.capo, 'Si parte.'), risposte: [0, 1].map(() => t(Z.candidati.campi.risposte.voce, 'No.')) });
  return { id: 'prova', modello: 'avorio', titolo: t(T.titolo, 'Titolo'), occhiello: t(T.occhiello, 'Prova'), chiusuraTitolo: t(T.chiusuraTitolo, 'Fine'), chiusuraTesto: t(T.chiusuraTesto, 'Testo.'), punti: [0, 1, 2].map(() => ({ titolo: t(T['punti.titolo'], 'Punto'), testo: t(T['punti.testo'], 'Testo.') })),
    logo: path.join(risorse, 'logo.png'), cuore: path.join(risorse, 'cuore.png'), musica: false,
    racconto: { oggetto: { nome: t(P.oggetto.campi.nome, 'Reso').slice(0, 18), valore: u(P.oggetto.campi.valore, '7'), stato: t(P.oggetto.campi.stato, 'In viaggio'), esempio: true }, blocco: { simbolo, esito: t(P.blocco.campi.esito, 'Fermo') }, punti: ordine.map(i => pezzi[i]), arrivo: { esito: t(P.arrivo.campi.esito, 'Qui') }, ...(stile ? { stile } : {}) } };
}

// un processo per formato: hf-reel.js tiene il formato in variabili del modulo
if (process.argv[2] === 'pagine') {
  const H = require('./hf-reel.js'), [, , , formato, dir] = process.argv, fuori = {};
  H.formatoProva(formato);
  const casi = []; [0, 1, 2].forEach(g => ORDINI.forEach((o, i) => casi.push({ ordine: o, massimo: (i + g) % 2 === 0, simbolo: cat.parti.blocco.campi.simbolo.valori[(i + g) % 3] }))); const st = stili(casi);
  casi.forEach((c, i) => { const s = i ? st[i] : undefined, d = dati(c.massimo, c.ordine, c.simbolo, s), id = i + '-' + c.ordine.join('') + (c.massimo ? '-lunghi' : '-corti') + (s ? '-' + s.apertura + '-' + s.arrivo : ''), ko = (() => { if (d.racconto.punti.some(x => x.pezzo === 'candidati')) { const io = c.ordine.indexOf(7); d.punti[io].testo = c.massimo ? 'La frase scomoda era quella utile1' : 'Si.'; d.racconto.apertura = { tipo: 'candidati', posto: c.massimo ? 'Prossimo responsabile1' : 'Capo', candidati: c.massimo ? ['Segnala tutti i proble', 'Commerciale magazzino1'] : ['Avvisa', 'Tace'], promosso: i % 2, timbro: c.massimo ? 'Promosso1234' : 'Si' }; d.racconto.arrivo = { tipo: 'candidati', posto: c.massimo ? 'Prossimo responsabile1' : 'Capo', esito: c.massimo ? 'Promosso1234' : 'Si' }; } else if (d.racconto.punti.some(x => x.pezzo === 'schermi')) { d.racconto.apertura = { tipo: 'schermi', voce: c.massimo ? 'Capi venduti in novembre o' : 'Capi', valori: ['120', '108', '96'] }; d.racconto.oggetto.esempio = true; d.racconto.punti.forEach(x => delete x.esempio); d.racconto.arrivo = { tipo: 'schermi in uno', esito: c.massimo ? '1.200, per tutti' : '96, per tutti' }; } else if (i >= casi.length - 4) d.racconto.apertura = { tipo: 'blocco', tessere: c.massimo ? ['Commerciale1', 'Magazzino123', 'Contabilita1'] : ['CRM', 'ERP', 'PIM'], nota: c.massimo ? 'Commerciale e magazzino1' : 'Uno' }; if (!d.racconto.apertura && c.massimo && i % 4 === 0) d.racconto.oggetto.valore = '1290,50 kg'; if (i % 8 && d.racconto.oggetto.esempio && /\d/.test(JSON.stringify([d.racconto.oggetto.valore, d.racconto.oggetto.stato, d.racconto.blocco.esito, d.racconto.apertura && d.racconto.apertura.valori || '']))) d.occhiello = d.occhiello.slice(0, 18); return RA.controlla(d); })(); if (ko.length) throw new Error(ko.join('; ')); H.progetto(d, path.join(dir, id), 'reel'); fuori[id] = { R: Object.assign({}, H.R), stile: s || RA.STILE0, pezzi: d.racconto.punti.map(x => x.pezzo), numeri: d.racconto.punti.some(x => x.esempio && (x.pezzo === 'conto' || /\d/.test(JSON.stringify(x)))) || !!d.racconto.oggetto.esempio && /\d/.test(d.racconto.oggetto.valore + d.racconto.oggetto.stato + d.racconto.blocco.esito + (d.racconto.apertura && d.racconto.apertura.valori || '')) }; });
  fs.writeFileSync(path.join(dir, 'casi.json'), JSON.stringify(fuori));
  // ripresa continua: titolo accanto al lucchetto su una riga, su due, e con le parole piu lunghe che regge
  const continui = {}; ['Fatevi dare', "Fatevi dare dall'agenzia", "Fatevi consegnare dal fornitore", "Fatevi dare dall'agenzia"].forEach((s, i) => { const d = dati(false, [0, 1, 2], 'lucchetto'); d.id = 'collaudo-continuo-' + i; d.racconto.oggetto = { nome: 'Ordine', valore: '1042', stato: 'Verso il gestionale', esempio: true }; d.racconto.blocco.esito = 'Non è nel gestionale'; d.racconto.arrivo.esito = 'Arrivato';
    d.racconto.continuo = { titoli: { apre: ['Un ordine non arriva', 'Chi interviene da voi?'], raccoglie: 'Le ultime urgenze', conta: 'Quante ne risolvete voi?', sblocca: [s, 'Ora potete entrare'], chiude: "L'autonomia comincia dagli accessi" }, richieste: ['Prezzi', 'Giacenze', 'Campagna'], nostra: 0, noi: 'Voi', altri: 'Agenzia', lista: ['Credenziali', 'Formazione', 'Istruzioni'] }; if (i === 3) Object.assign(d.racconto.continuo, { errore: ['Non sappiamo farlo', 'Non abbiamo le credenziali'] });
    H.progetto(d, path.join(dir, d.id), 'reel'); continui[d.id] = { titolo: s, R: Object.assign({}, H.R) }; });
  fs.writeFileSync(path.join(dir, 'continui.json'), JSON.stringify(continui)); process.exit(0);
}

let n = 0, ko = 0; const esito = (ok, s) => { n++; if (!ok) ko++; if (!ok || process.env.TUTTO) console.log((ok ? 'ok  ' : 'KO  ') + s); };
// 1) limiti
(() => {
  const base = () => dati(false, [0, 1, 2], 'lucchetto'), prova = (nome, max, metti) => { const a = base(), b = base(); metti(a, 'a'.repeat(max)); metti(b, 'a'.repeat(max + 1)); esito(!RA.controlla(a).length && RA.controlla(b).length > 0, 'limite ' + nome + ' ' + max + ': ' + RA.controlla(a).join('; ')); };
  ['titolo', 'occhiello', 'chiusuraTitolo', 'chiusuraTesto'].forEach(q => prova(q, T[q].max, (d, v) => { d[q] = v; }));
  ['titolo', 'testo'].forEach(q => prova('punti.' + q, T['punti.' + q].max, (d, v) => { d.punti[1][q] = v; }));
  ['oggetto', 'blocco', 'arrivo'].forEach(k => Object.keys(P[k].campi).filter(q => P[k].campi[q].tipo === 'testo').forEach(q => prova(k + '.' + q, P[k].campi[q].max, (d, v) => { d.racconto[k][q] = v; })));
  prova('richieste.voci', Z.richieste.campi.voci.voce.max, (d, v) => { d.racconto.punti[0].voci[1] = v; });
  Z.conto.campi.voci.voce.forEach((c, i) => prova('conto.voci ' + i, c.max, (d, v) => { d.racconto.punti[1].voci[2][i] = v; if (i) { d.racconto.punti[1].voci[1][1] = 'Altri'; } }));
  Z.lista.campi.righe.voce.forEach((c, i) => prova('lista.righe ' + i, c.max, (d, v) => { d.racconto.punti[2].righe[0][i] = v; }));
  Z.pagina.campi.campi.voce.forEach((c, i) => prova('pagina.campi ' + i, c.max, (d, v) => { d.racconto.punti[2] = { pezzo: 'pagina', campi: [['Peso', '1', 'PIM'], ['Peso', '1', 'PIM'], ['Peso', '1', 'PIM']] }; d.racconto.punti[2].campi[1][i] = v; }));
  { const tb = f => (d, v) => { const x = { pezzo: 'tabella', colonne: ['A', 'B'], righe: [['a', '1'], ['b', '2'], ['c', '3']] }; f(x, v); d.racconto.punti[2] = x; }; Z.tabella.campi.colonne.voce.forEach((c, i) => prova('tabella.colonne ' + i, c.max, tb((x, v) => { x.colonne[i] = v; }))); Z.tabella.campi.righe.voce.forEach((c, i) => prova('tabella.righe ' + i, c.max, tb((x, v) => { x.righe[2][i] = v; }))); }
  prova('apertura.nota', 24, (d, v) => { d.racconto.apertura = { tipo: 'blocco', tessere: ['A', 'B', 'C'], nota: v }; }); prova('apertura.tessere', 12, (d, v) => { d.racconto.apertura = { tipo: 'blocco', tessere: ['A', v, 'C'], nota: 'N' }; });
  ['sbagliato', 'giusto', 'nota'].forEach(q => prova('errore.' + q, Z.errore.campi[q].max, (d, v) => { d.racconto.punti[2] = Object.assign({ pezzo: 'errore', sbagliato: 'No', giusto: 'Si' }, { [q]: v }); }));
  esito(cat.parti.blocco.campi.simbolo.valori.join() === RA.SIMBOLI.join() && Object.keys(Z).join() === RA.PEZZI.join(), 'simboli e pezzi del catalogo');
  const vicino = Object.assign({}, RA.STILE0);
  const guasti = { 'stile sconosciuto': d => { d.racconto.stile = Object.assign({}, vicino, { apertura: 'botola' }); }, 'due fondi': d => { d.racconto.stile = Object.assign({}, vicino, { fondi: ['oro', 'notte'] }); }, 'stesso fondo di seguito': d => { d.racconto.stile = Object.assign({}, vicino, { fondi: ['oro', 'oro', 'avorio'] }); }, 'fondo uguale all arrivo': d => { d.racconto.stile = Object.assign({}, vicino, { arrivo: 'scorre' }); }, 'nostro e vuoto': d => { d.racconto.punti[1].vuoto = 'Vox'; }, 'pezzo ripetuto': d => { d.racconto.punti[1] = copia(d.racconto.punti[0]); }, 'nessuno nostro': d => { d.racconto.punti[1].nostro = 'Altri'; }, 'tutti nostri': d => { d.racconto.punti[1].voci.forEach(v => { v[1] = 'Voi'; }); }, 'stato che non cambia': d => { d.racconto.punti[2].righe[0][2] = d.racconto.punti[2].righe[0][1]; }, 'due voci': d => { d.racconto.punti[0].voci.length = 2; }, 'cinque voci': d => { d.racconto.punti[0].voci = ['a', 'b', 'c', 'd', 'e']; }, 'simbolo': d => { d.racconto.blocco.simbolo = 'chiave'; }, 'senza arrivo': d => { delete d.racconto.arrivo; }, 'numero al posto del testo': d => { d.racconto.oggetto.valore = 7; }, 'punto nullo': d => { d.racconto.punti[2] = null; }, 'pausa': d => { d.racconto.arrivo.pausa = true; }, 'esempio scritto': d => { d.racconto.punti[0].esempio = 'si'; } };
  Object.keys(guasti).forEach(g => { const d = base(); guasti[g](d); esito(RA.controlla(d).length > 0, 'rifiuta: ' + g); });
  // segni delle richieste: un < o una & restano testo, non rompono la pagina
  { const d = base(), q = fs.mkdtempSync(path.join(os.tmpdir(), 'segni-')), s = d.racconto.punti.find(x => x.pezzo === 'richieste'); s.segni = s.voci.map((v, j) => ['<', '&', '"', '='][j]); esito(!RA.controlla(d).length, 'segni: ' + RA.controlla(d).join('; ')); require('./hf-reel.js').progetto(d, q, 'reel');
    const h = fs.readdirSync(q).filter(f => f.endsWith('.html')).map(f => fs.readFileSync(path.join(q, f), 'utf8')).join(''); esito(['&lt;', '&amp;', '&quot;'].every(x => h.includes('>' + x + '</div>')) && !/>[<&"]<\/div>/.test(h), 'segni scritti come testo'); fs.rmSync(q, { recursive: true, force: true }); }
  // conto al contrario: si contano tutte tranne quelle senza nessuno
  { const d = base(); delete d.racconto.punti[1].nostro; d.racconto.punti[1].vuoto = 'Vox'; d.racconto.punti[1].voci[2][1] = 'Fornitore'.slice(0, 10); esito(!RA.controlla(d).length, 'conto con vuoto: ' + RA.controlla(d).join('; ')); }
  // varieta: sei reel di fila, ogni stile scelto guardando i tre prima; mai apertura o arrivo del reel prima, mai troppo simile
  { const fatti = []; ORDINI.filter(o => o.indexOf(7) < 0).forEach((o, i) => { const r = dati(false, o, RA.SIMBOLI[i % 3]).racconto; r.stile = RA.scegliStile(r, fatti); const m = RA.troppoSimile(r, fatti), d = dati(false, o, RA.SIMBOLI[i % 3], r.stile); esito(!m.length && !RA.controlla(d).length, 'varieta reel ' + (i + 1) + ': ' + m.concat(RA.controlla(d)).join('; ')); fatti.unshift(r); });
    const r = fatti[0]; esito(RA.troppoSimile(r, [r]).length >= 5, 'due reel uguali si vedono'); esito(JSON.stringify(RA.scegliStile(r, fatti)) === JSON.stringify(RA.scegliStile(r, fatti)), 'stessi dati, stesso stile'); }
  // regole del finale nei tre formati, con ogni arrivo: nome leggibile nell invito, niente logo piccolo, in TikTok una scritta e non un pulsante
  { const H = require('./hf-reel.js'); ['reel', 'reel45', 'tiktok'].forEach(f => RA.SCELTE.arrivo.forEach(a => { const d = base(), q = fs.mkdtempSync(path.join(os.tmpdir(), 'finale-')), fondi = { cade: ['oro', 'notte', 'oro'], scorre: ['oro', 'notte', 'oro'], timbro: ['oro', 'avorio', 'notte'] }[a]; d.racconto.stile = Object.assign({}, vicino, { arrivo: a, fondi }); H.formatoProva(f); H.progetto(d, q, f);
    const h = fs.readFileSync(path.join(q, 'index.html'), 'utf8'), m = /<div class="ra ra-m ra-f k-p" style="([^"]*)">([^<]*)</.exec(h); esito(m && /KORE77|kore77\.com/.test(m[2]) && !/ra-logo"/.test(h) && /border-radius/.test(m[1]) === (f !== 'tiktok'), 'finale ' + f + ' ' + a + ': ' + (m ? m[2] : 'invito non trovato')); fs.rmSync(q, { recursive: true, force: true }); })); H.formatoProva('reel'); }
  // la scritta di esempio: numeri, dati senza numeri, situazione generica; mai due e mai la parola da sola
  { const H = require('./hf-reel.js'), scritte = metti => { const d = base(), q = fs.mkdtempSync(path.join(os.tmpdir(), 'esempio-')); d.racconto.oggetto = { nome: 'Scheda', valore: 'Giacca', stato: 'In viaggio', esempio: true }; metti(d.racconto.punti); const ko = RA.controlla(d); H.formatoProva('reel'); H.progetto(d, q, 'reel'); const h = fs.readFileSync(path.join(q, 'index.html'), 'utf8'); fs.rmSync(q, { recursive: true, force: true }); return ko.concat([...new Set([...h.matchAll(/>([^<>]*\besempio)<\/div>/gi)].map(x => x[1]))]).join(); };
    const conto = (x, e) => Object.assign({ pezzo: 'conto', nostro: 'Voi', voci: [['CRM', 'Voi'], ['Ordini', 'Altri'], ['Resi', 'Altri']], esempio: e }, x);
    [['conto con il numero', p => { p[1] = conto({}, true); }, 'Numeri di esempio'], ['conto senza numero', p => { p[1] = conto({ numero: false }, true); }, 'Dati di esempio'], ['scheda senza numeri', p => { p[1] = { pezzo: 'pagina', esempio: true, campi: [['Colore', 'Blu', 'PIM'], ['Taglia', 'Media', 'PIM'], ['Tessuto', 'Lana', 'PIM']] }; }, 'Dati di esempio'], ['tabella senza numeri', p => { p[1] = { pezzo: 'tabella', esempio: true, colonne: ['Voce', 'Stato'], righe: [['Taglie', 'Complete'], ['Foto', 'Mancano'], ['Prezzi', 'Vecchi']] }; }, 'Dati di esempio'], ['situazione generica', p => { p[1] = conto({ numero: false }, false); }, '']].forEach(([nome, metti, atteso]) => { const v = scritte(metti); esito(v === atteso, 'scritta di esempio, ' + nome + ': "' + v + '"'); }); }
  // scelte.js e catalogo.json hanno una copia in K-Hub: se cambiano, si riallinea K-Hub e poi si aggiornano qui le impronte (file con fine riga LF)
  Object.entries({ 'scelte.js': '72c713349ab1c2266471342c4b10a9535dc126a685e49e4862e9556b78346f9d', 'catalogo.json': '75d76868182928d2531b571e5093db3fcfe1517a62c417945a6ef4d6caee95e5' }).forEach(([f, h]) => { const x = require('crypto').createHash('sha256').update(fs.readFileSync(path.join(__dirname, 'racconto', f), 'utf8').replace(/\r\n/g, '\n')).digest('hex'); esito(x === h, f + ' cambiato: riallinea K-Hub, poi metti qui ' + x); });
  esito(RA.controlla(null).length && RA.controlla({}).length && RA.controlla({ racconto: 'x' }).length, 'rifiuta: vuoto');
})();
// 1b) testi del racconto a parte (audit 2026-12-25): la storia resta identica, un racconto scartato lascia il reel di sempre con la sua regia e la sua voce
(() => {
  const { spawnSync } = require('child_process'), tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'prepara-')), finto = path.join(tmp, 'finto.js');
  fs.writeFileSync(finto, "globalThis.fetch=async()=>({ok:true,arrayBuffer:async()=>new Uint8Array(2000).buffer});const c=require('child_process');c.execFileSync=(x,a)=>'/f/'+a[2].split(':')[0]+'.otf';");
  const foto = 'https://www.kore77.com/images/blog/covers/prova-og.jpg', scene = [1, 2, 3].map(i => ({ immagine: 'https://www.kore77.com/images/blog/' + i + '-' + i + '.webp', titolo: 'Scena ' + i, testo: 'Testo' }));
  const base = { id: 'prova-racconto', foto, titolo: 'Titolo del carosello', occhiello: 'Occhiello', sottotitolo: 'Sottotitolo', modello: 'notte', movimento: 1, punti: [1, 2, 3].map(i => ({ titolo: 'Punto ' + i, testo: 'Testo ' + i })), chiusuraTitolo: 'Chiusura', chiusuraTesto: 'Testo', regia: { formato: 'foto', scene }, voce: { testi: ['Uno.', 'Due.', 'Tre.', 'Quattro.', 'Cinque.'], canali: [] } };
  const fai = d => { const dir = fs.mkdtempSync(path.join(tmp, 'g-')), r = spawnSync(process.execPath, ['-r', finto, path.join(__dirname, 'prepara.js')], { cwd: dir, encoding: 'utf8', env: Object.assign({}, process.env, { INPUT: JSON.stringify(d), PAYLOAD: '', GITHUB_ACTIONS: '', GITHUB_OUTPUT: '' }) });
    const leggi = f => fs.existsSync(path.join(dir, f)) ? fs.readFileSync(path.join(dir, f), 'utf8').split(JSON.stringify(dir).slice(1, -1)).join('') : ''; if (r.status) console.log(r.stderr || r.stdout); return { dati: leggi('lavoro/dati.json'), voce: leggi('lavoro/voce.json'), regia: leggi('regia.json') }; };
  const x = dati(false, [0, 1, 2], RA.SIMBOLI[0]), testi = { titolo: 'T'.repeat(30) + ' ' + 't'.repeat(41), occhiello: x.occhiello, punti: x.punti, chiusuraTitolo: x.chiusuraTitolo, chiusuraTesto: 'Una chiusura lunga proprio quanto il limite, sessantaquattro qui' };
  const prima = fai(base), buono = fai(Object.assign({}, base, { racconto: Object.assign({}, x.racconto, { testi }) })), rotto = fai(Object.assign({}, base, { racconto: Object.assign({}, x.racconto, { testi: Object.assign({}, testi, { titolo: 't'.repeat(73) }) }) }));
  const conC = id => { const y = fai(Object.assign({}, base, { id, racconto: Object.assign({}, x.racconto, { testi, continuo: { nostra: 0 } }) })); return y.dati ? JSON.parse(y.dati).racconto : null; }, cK = conC('k-hub-1'), cC = conC('collaudo-1');
  esito(cK && !cK.continuo && cC && !!cC.continuo, 'ripresa continua: ignorata se arriva da K-Hub, ammessa solo nei collaudi');
  // moduli caricati da ogni reel: esistono e sono nel repository (un file dimenticato fuori dal commit fermerebbe tutti i montaggi)
  const visti = new Set(), mancano = [], segui = f => { if (visti.has(f)) return; visti.add(f); const g = spawnSync('git', ['ls-files', '--error-unmatch', path.basename(f)], { cwd: path.dirname(f) }); if (!fs.existsSync(f) || g.status) { mancano.push(path.relative(__dirname, f)); return; }
    if (/\.js$/.test(f)) for (const m of fs.readFileSync(f, 'utf8').matchAll(/require\('(\.[^']+)'\)/g)) { const q = path.resolve(path.dirname(f), m[1]); segui([q, q + '.js', q + '.json', path.join(q, 'index.js')].find(z => fs.existsSync(z) && fs.statSync(z).isFile()) || q + '.js'); } };
  ['prepara.js', 'hf-reel.js'].forEach(f => segui(path.join(__dirname, f))); esito(!mancano.length && visti.has(path.join(__dirname, 'racconto', 'continuo.js')), 'moduli del montaggio tutti nel repository' + (mancano.length ? ': manca ' + mancano.join(', ') : ''));
  esito(prima.dati && rotto.dati === prima.dati && rotto.voce === prima.voce && /"racconto"/.test(rotto.regia) && !prima.regia, 'racconto scartato: dati e voce del reel di sempre identici');
  const B = JSON.parse(buono.dati || '{}'), P = JSON.parse(prima.dati || '{}'); esito(B.titolo === P.titolo && JSON.stringify(B.punti) === JSON.stringify(P.punti) && !B.scene && !buono.voce && B.racconto.testi.titolo === testi.titolo && B.racconto.testi.chiusuraTesto === testi.chiusuraTesto, 'racconto buono: testi del carosello intatti, quelli del racconto interi');
  esito(JSON.stringify(RA.conTesti(B).punti) === JSON.stringify(x.punti) && RA.conTesti(P).titolo === P.titolo && !RA.controlla(RA.conTesti(B)).length, 'il reel legge i testi del racconto');
  fs.rmSync(tmp, { recursive: true, force: true });
})();
if (process.argv[2] === 'solo-limiti') { console.log(`${n - ko}/${n}`); process.exit(ko ? 1 : 0); }

// 2) pagine vere
(async () => {
  const chrome = process.env.HYPERFRAMES_BROWSER_PATH || ['C:/Program Files/Google/Chrome/Application/chrome.exe', '/usr/bin/google-chrome', '/usr/bin/chromium'].find(f => fs.existsSync(f));
  const base = fs.mkdtempSync(path.join(os.tmpdir(), 'racconto-')), b = await require('puppeteer-core').launch({ executablePath: chrome, headless: true, args: ['--allow-file-access-from-files', '--no-sandbox', '--disable-lcd-text'] });
  try {
    const p = await b.newPage(); let errori = []; p.on('pageerror', e => errori.push(e.message));
    for (const [formato, H, X, Z1, Y0, Y1] of [['reel', 1920, 72, 960, FEED.su + 16, FEED.giu - 24], ['reel45', 1350, 130, 950, 64, 1286], ['tiktok', 1920, 72, 900, 250, 1440]]) {
      const dir = path.join(base, formato); fs.mkdirSync(dir); execFileSync(process.execPath, [__filename, 'pagine', formato, dir], { stdio: ['ignore', 'ignore', 'inherit'] });
      await p.setViewport({ width: 1080, height: H }); const casi = JSON.parse(fs.readFileSync(path.join(dir, 'casi.json'), 'utf8'));
      for (const id of Object.keys(casi).slice(0, +process.env.CASI || 99)) {
        const R = casi[id].R; errori = []; await p.goto(pathToFileURL(path.join(dir, id, 'index.html')).href); await p.evaluate(() => document.fonts.ready);
        const quanti = (a, z) => p.evaluate(async (a, z) => { const px = async u => { const i = new Image(); i.src = 'data:image/png;base64,' + u; await i.decode(); const c = document.createElement('canvas'); c.width = i.width; c.height = i.height; const x = c.getContext('2d'); x.drawImage(i, 0, 0); return x.getImageData(0, 0, i.width, i.height).data; };
          const A = await px(a), B = await px(z); let k = 0; for (let i = 0; i < A.length; i += 4) if (Math.max(Math.abs(A[i] - B[i]), Math.abs(A[i + 1] - B[i + 1]), Math.abs(A[i + 2] - B[i + 2])) > 10) k++; return k; }, a, z);
        const vai = s => p.evaluate(s => { tl.seek(s, false); document.querySelectorAll('.clip').forEach(e => { const a = +e.dataset.start, d = +e.dataset.duration; e.style.visibility = s >= a - 1e-6 && s < a + d - 1e-6 ? 'visible' : 'hidden'; }); }, s);
        const fermi = [['copertina', 0, 0], ['copertina di Instagram', RA.copertinaMs(R) / 1000, 0], ['p0', R.COP + R.PUNTO - 0.32, 1], ['p1', R.COP + 2 * R.PUNTO - 0.32, 1], ['p2', R.C0 - 0.32, 1], ['arrivo', R.FINE - 0.1, 1]], male = [];
        for (const [nome, t, logo] of fermi) { await vai(t);
          (await p.evaluate((X, Z1, Y0, Y1, MINIMO, cop, nome, formato) => {
            const m = [], l = [], w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
            while (w.nextNode()) { const e = w.currentNode.parentElement; if (!w.currentNode.data.trim() || e.closest('script,style') || e.classList.contains('ra-sfondo')) continue;
              let o = 1, q = e, vis = true; while (q && q !== document.body) { const s = getComputedStyle(q); o *= +s.opacity; if (s.visibility === 'hidden') vis = false; q = q.parentElement; } if (!vis || o < 0.5) continue;
              const r = document.createRange(); r.selectNodeContents(w.currentNode); const f = r.getBoundingClientRect(), hh = parseFloat(getComputedStyle(e).fontSize), c = { left: f.left, right: f.right, top: f.top + hh * 0.24, bottom: f.bottom - hh * 0.2 };   // inchiostro, non riquadro del font
              l.push({ s: w.currentNode.data.trim(), c, px: parseFloat(getComputedStyle(e).fontSize), e }); }
            [...document.querySelectorAll('.ra-logo')].forEach(e => { let q = e, v = true; while (q && q !== document.body) { const s = getComputedStyle(q); if (s.visibility === 'hidden' || +s.opacity < 0.5) v = false; q = q.parentElement; } if (v) l.push({ s: 'LOGO', c: e.getBoundingClientRect(), px: 99, e }); });
            { const z = document.querySelector('.k-tim'), v = z && z.getBoundingClientRect(); if (nome === 'arrivo' && v) l.forEach(a => { if (a.c.right > v.left + 12 && a.c.left < v.right && a.c.bottom > v.top + 12 && a.c.top < v.bottom) m.push('il timbro copre: ' + a.s); }); }
            const u = document.querySelector('.u-sim'), sim = u && u.getBoundingClientRect(); if (u && cop && +getComputedStyle(u).opacity > 0.5 && l.some(a => a.c.bottom > sim.top && a.c.top < sim.bottom && a.c.right > sim.left)) m.push('una scritta tocca il simbolo');
            { const g = nome === 'arrivo' ? 'k' : /^p\d$/.test(nome) ? nome : '', a = g && l.find(z => z.e.classList.contains(g + '-t')), z = g && l.find(q => q.e.classList.contains(g + '-x')), vuoto = a && z ? z.c.top - a.c.bottom : 0;   // titolo e testo restano insieme (nel conto in alto il testo sta sotto le righe)
              if (vuoto > 90 && !l.some(q => q.c.top > a.c.bottom - 4 && q.c.bottom < z.c.top + 4)) m.push('vuoto fra titolo e testo: ' + Math.round(vuoto)); }
            if (l.length < 4) m.push('quasi vuoto');
            l.forEach((a, i) => { if (a.px < MINIMO) m.push('piccolo ' + a.px + ': ' + a.s); if (a.c.left < X - 24 || a.c.right > Z1 + 24 || a.c.top < (cop && formato !== 'reel' ? Math.min(Y0, 60) : Y0) - 16 || a.c.bottom > Y1 + 24) m.push('fuori zona: ' + a.s + ' ' + [a.c.left, a.c.top, a.c.right, a.c.bottom].map(Math.round));
              const s = a.e.closest('[style*="border-radius"], [style*="border-top: 4px solid"], [style*="border-top:4px solid"]'); if (s && s !== a.e) { const q = s.getBoundingClientRect(); if (a.c.right > q.right - 6 || a.c.left < q.left + 6 || a.c.top < q.top - 6 || a.c.bottom > q.bottom + 6) m.push('esce dal riquadro: ' + a.s); }
              l.slice(i + 1).forEach(z => { const x = Math.min(a.c.right, z.c.right) - Math.max(a.c.left, z.c.left), y = Math.min(a.c.bottom, z.c.bottom) - Math.max(a.c.top, z.c.top); if (x > 4 && y > 4) m.push('sovrapposti: ' + a.s + ' / ' + z.s + ' ' + Math.round(y)); }); });
            return m; }, X, Z1, Y0, Y1, MINIMO, !logo, nome, formato)).forEach(x => male.push(nome + ' ' + x)); }
        // arrivo che cade dall alto: prima di cadere il biglietto non si vede da nessuna parte (29/12: con la scena che sale restava fermo in basso per 0,2 s)
        { const b = []; for (let q = Math.ceil((R.C0 - 0.3) * 30); q < Math.round((R.C0 + 0.1) * 30); q++) { await vai(q / 30);
          if (await p.evaluate(() => { const e = document.querySelector('.k-b'); if (!e || !document.querySelector('.k-arc') || document.querySelector('.k-m0')) return false; const c = e.getBoundingClientRect(); let o = 1; for (let y = e; y && y !== document.body; y = y.parentElement) { const s = getComputedStyle(y); if (s.visibility === 'hidden') return false; o *= +s.opacity; } return o > 0.02 && c.bottom > 2 && c.top < innerHeight - 2; })) b.push((q / 30).toFixed(2)); }
          if (b.length) male.push('il biglietto si vede prima di cadere, a ' + b.join(', ') + ' s'); }
        // copertina su Instagram: la griglia taglia il 9:16 a 3:4, tutto il contenuto deve stare fra 240 e 1680
        if (formato === 'reel') { await vai(require('./racconto').copertinaMs(R) / 1000);
          const f = await p.evaluate(() => [...document.querySelectorAll('#s-ra0 .ra-m, #s-ra0 .ra-i, #s-ra0 svg *')].map(e => { const c = e.getBoundingClientRect(); return c.width && +getComputedStyle(e).opacity > 0.3 && (c.top < 240 || c.bottom > 1680) ? (e.textContent.slice(0, 20) || e.tagName) + ' ' + Math.round(c.top) + '-' + Math.round(c.bottom) : null; }).filter(Boolean));
          if (f.length) male.push('copertina fuori dal taglio 3:4: ' + f.join(', ')); }
        // il numero gigante sta sempre dietro le schede: con e senza, i pixel delle schede non cambiano (l ordine del browser nei click qui non fa fede)
        if (casi[id].pezzi.includes('richieste')) { const ir = casi[id].pezzi.indexOf('richieste'), kr = 'p' + ir; await vai(R.COP + (ir + 1) * R.PUNTO - 0.35);
          const box = await p.evaluate(k => [...document.querySelectorAll('.' + k + '-w [class*="' + k + '-c"]')].filter(e => /-c\d$/.test(e.className)).map(e => { const c = e.getBoundingClientRect(); return { x: c.left + 40, y: c.top + 30, width: c.width - 80, height: c.height - 60 }; }), kr);
          const foto = async () => { const r = []; for (const clip of box) r.push(await p.screenshot({ encoding: 'base64', clip })); return r; }, con = await foto(); await p.addStyleTag({ content: '.ra-sfondo{visibility:hidden!important}' }); const senza = await foto(); await p.evaluate(() => document.head.lastElementChild.remove());
          if (box.length < 3) male.push('schede non trovate'); for (let q = 0; q < box.length; q++) { const n = await quanti(con[q], senza[q]); if (n > 500) /* davanti sono migliaia, 20-40 e solo il bordo ridisegnato */ male.push('il numero dello sfondo passa davanti alla scheda ' + (q + 1) + ': ' + n + ' punti'); } }
        // il simbolo della lista non copre mai le scritte mentre si apre: tutto il movimento, con lo spessore del tratto
        const il = casi[id].pezzi.indexOf('lista'), k = 'p' + il, coperte = new Set(); let visti = 0;
        for (let t = R.COP + il * R.PUNTO + 0.15; il >= 0 && t < R.COP + (il + 1) * R.PUNTO - 0.2; t += 1 / 15) { await vai(t);
          const q = await p.evaluate(k => { const s = document.querySelector('.' + k + '-w .' + k + '-sim'); if (!s) return null; const f = s.getScreenCTM().a, m = [];
            const pezzi = [...s.querySelectorAll('*')].filter(e => e.getBBox && !e.querySelector('*') && +getComputedStyle(e).opacity > 0.3).map(e => { const c = e.getBoundingClientRect(), z = (parseFloat(e.getAttribute('stroke-width')) || 0) / 2 * f; return { l: c.left - z, r: c.right + z, t: c.top - z, b: c.bottom + z }; });
            document.querySelectorAll('.' + k + '-w .ra-m').forEach(e => { const tx = [...e.childNodes].find(x => x.nodeType === 3); if (!tx || +getComputedStyle(e).opacity < 0.3) return; const r = document.createRange(); r.selectNodeContents(tx); const c = r.getBoundingClientRect(), h = parseFloat(getComputedStyle(e).fontSize);
              if (pezzi.some(z => c.right > z.l && c.left < z.r && c.bottom - h * 0.2 > z.t && c.top + h * 0.24 < z.b)) m.push(tx.data); }); return m; }, k);
          if (q) { visti++; q.forEach(x => coperte.add(x)); } }
        if (il >= 0 && !visti) male.push('simbolo della lista non trovato'); coperte.forEach(x => male.push('il simbolo copre: ' + x));
        // fogli dei fotogrammi da guardare: SCHEDE=cartella
        if (process.env.SCHEDE) { fs.mkdirSync(process.env.SCHEDE, { recursive: true }); let j = 0; for (const t of [0, RA.copertinaMs(R) / 1000, R.COP + 0.15, R.COP + R.PUNTO - 0.35, R.COP + R.PUNTO + 0.05, R.COP + 2 * R.PUNTO - 0.35, R.COP + 2 * R.PUNTO + 0.05, R.C0 - 0.35, R.C0 + 0.1, R.FINE - 0.1]) { await vai(t); await p.screenshot({ path: path.join(process.env.SCHEDE, formato + '-' + id.padStart(2, '0') + '-' + (j++) + '.jpg'), type: 'jpeg', quality: 60 }); } }
        // finale (Dino, 2026-12-26): il cuore si vede almeno 2,2 s e fa due doppi battiti interi prima di uscire, a ogni fotogramma
        { const c = []; for (let q = Math.ceil(R.FINE * 30); q < R.DUR * 30 - 1; q++) { await vai(q / 30); c.push(await p.evaluate(() => { const e = document.querySelector('#cuore'), g = getComputedStyle(e), v = e.closest('.clip'); return { o: v && getComputedStyle(v).visibility === 'hidden' ? 0 : +g.opacity, k: g.transform === 'none' ? 1 : new DOMMatrix(g.transform).a }; })); }
          const si = c.filter(x => x.o > 0.9), cime = si.filter((x, i) => i && si[i + 1] && x.k > 1.04 && x.k > si[i - 1].k && x.k >= si[i + 1].k), grandi = cime.filter(x => x.k > 1.09).length;
          if (c.filter(x => x.o > 0.5).length / 30 < 2.2) male.push('cuore visibile solo ' + (c.filter(x => x.o > 0.5).length / 30).toFixed(1) + ' s'); if (grandi !== 2 || cime.length !== 4) male.push('battiti del cuore: ' + grandi + ' grandi e ' + (cime.length - grandi) + ' piccoli, ne servono 2 e 2');
          if (si.length && si[si.length - 1].k > 1.02) male.push('il cuore esce a meta battito'); }
        // la scritta che i numeri sono di esempio: una volta sola in tutto il video (piu il ritorno all apertura)
        { const e = await p.evaluate(() => new Set([...document.querySelectorAll('.clip:not(#s-rit) *')].filter(x => !x.children.length && /^((numeri|dati) di )?esempio$/i.test(x.textContent.trim())).map(x => x.closest('.clip').id)).size); const atteso = casi[id].numeri ? 1 : 0; if (e !== atteso) male.push('scritta di esempio: ' + e + ' volte, attese ' + atteso); }
        await vai(0); const a = await p.screenshot({ encoding: 'base64' }); await vai(R.DUR - 1 / 30); const z = await p.screenshot({ encoding: 'base64' });
        const diversi = await quanti(a, z);
        if (diversi > 50) male.push('anello: ' + diversi + ' punti diversi'); errori.forEach(e => male.push('errore: ' + e));
        esito(!male.length, formato + ' ' + id + (male.length ? '\n      ' + male.slice(0, 8).join('\n      ') : ''));
      }
      // ripresa continua, a ogni fotogramma: il lucchetto (arco compreso, anche mentre si apre) non tocca mai il titolo; "in viaggio" e "arrivato" mai insieme, e il cambio cade a biglietto fermo
      const continui = JSON.parse(fs.readFileSync(path.join(dir, 'continui.json'), 'utf8'));
      for (const id of Object.keys(continui)) { const { R, titolo } = continui[id], male = new Set(); let visti = 0, prima = null, cambio = 0; await p.goto(pathToFileURL(path.join(dir, id, 'index.html')).href); await p.evaluate(() => document.fonts.ready);
        const vai = s => p.evaluate(s => { tl.seek(s, false); document.querySelectorAll('.clip').forEach(e => { const a = +e.dataset.start, d = +e.dataset.duration; e.style.visibility = s >= a - 1e-6 && s < a + d - 1e-6 ? 'visible' : 'hidden'; }); }, s);
        for (let q = Math.ceil(R.TAGLI[1] * 30); q < R.C0 * 30; q++) { await vai(q / 30);
          const r = await p.evaluate((X, Z1) => { const s = document.querySelector('.l2 svg'), f = s.getScreenCTM().a, m = []; let v = 0;
            const pezzi = [...s.querySelectorAll('path,rect,circle')].filter(e => +getComputedStyle(e).opacity > 0.3).map(e => { const c = e.getBoundingClientRect(), z = (parseFloat(e.getAttribute('stroke-width')) || 0) / 2 * f; return { l: c.left - z, r: c.right + z, t: c.top - z, b: c.bottom + z }; });
            for (const k of ['.t5', '.t6']) { const e = document.querySelector(k); if (+getComputedStyle(e).opacity < 0.05) continue; v = 1; const w = document.createRange(); w.selectNodeContents(e.querySelector('span')); const h = parseFloat(getComputedStyle(e).fontSize), righe = [...w.getClientRects()];
              if (righe.length > 2) m.push('titolo su ' + righe.length + ' righe'); righe.forEach(c => { if (c.left < X - 24 || c.right > Z1 + 24) m.push('titolo fuori zona'); if (pezzi.some(z => c.right > z.l && c.left < z.r && c.bottom - h * 0.2 > z.t && c.top + h * 0.24 < z.b)) m.push('il lucchetto tocca il titolo ' + k); }); }
            return { m, v }; }, X, Z1); visti += r.v; r.m.forEach(x => male.add(x)); }
        for (let q = Math.ceil(R.C0 * 30); q < (R.C0 + 1.4) * 30; q++) { await vai(q / 30);
          const r = await p.evaluate(() => { const o = k => +getComputedStyle(document.querySelector(k)).opacity, c = document.querySelector('.b-c').getBoundingClientRect(); return { st: o('.b-st'), ar: o('.b-arr'), y: c.top }; });
          if (r.st > 0.02 && r.ar > 0.02 || r.st < 0.98 && r.ar < 0.98) male.add('le due scritte del biglietto si sovrappongono'); if (prima && !prima.ar && r.ar) { cambio++; if (Math.abs(r.y - prima.y) > 6) male.add('il cambio cade mentre il biglietto si muove: ' + Math.round(r.y - prima.y) + ' px'); } prima = r; }
        if (!visti || cambio !== 1) male.add('titolo o cambio non trovato'); esito(!male.size, formato + ' ripresa continua: ' + titolo + (male.size ? '\n      ' + [...male].join('\n      ') : '')); }
    }
  } finally { await b.close(); fs.rmSync(base, { recursive: true, force: true }); }
  console.log(`${n - ko}/${n}`); process.exit(ko || !n ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
