/**
 * Prova delle immagini nuove dei video lunghi, senza resa: node lungo/prova-mostra.js (serve GSAP; ffmpeg e ffprobe per le clip).
 * Ogni ripiego si prova rosso: campo mancante, parola che la voce non dice, clip rotta, corta o assente. Il montaggio deve uscire sempre.
 */
'use strict';
const fs = require('fs'), os = require('os'), path = require('path'), assert = require('assert');
const { execFileSync } = require('child_process');
const FF = process.env.FFMPEG || 'ffmpeg', base = fs.mkdtempSync(path.join(os.tmpdir(), 'mostra-')), qui = __dirname;
const cop0 = JSON.parse(fs.readFileSync(path.join(qui, 'esempio.json'), 'utf8')), copia = x => JSON.parse(JSON.stringify(x));
let n = 0;
function monta(cop, media) {
  const d = path.join(base, String(++n)); fs.mkdirSync(path.join(d, 'media'), { recursive: true });
  for (const k of Object.keys(media || {})) fs.copyFileSync(media[k], path.join(d, 'media', k));
  let t = 0.8; const scene = [], frasi = [];
  cop.scene.forEach(x => { if (x.tipo === 'capitolo') { scene.push({ start: t, dur: 2.6 }); t += 2.6; return; } const a = t; x.frasi.forEach(y => { const q = y.split(' ').length * 0.38; frasi.push({ start: t, dur: q }); t += q + 0.35; }); scene.push({ start: a, dur: t - a }); });
  fs.writeFileSync(path.join(d, 'copione.json'), JSON.stringify(cop)); fs.writeFileSync(path.join(d, 'tempi.json'), JSON.stringify({ dur: t + 2, scene, frasi }));
  execFileSync('node', [path.join(qui, 'montaggio.js'), path.join(d, 'copione.json'), path.join(d, 'tempi.json'), path.join(d, 'prog')], { stdio: ['ignore', 'ignore', 'inherit'] });
  const l = f => { const p = path.join(d, 'prog', f); return fs.existsSync(p) ? JSON.parse(fs.readFileSync(p, 'utf8')) : null; };
  return { html: fs.readFileSync(path.join(d, 'prog', 'index.html'), 'utf8'), ripieghi: l('ripieghi.json'), scaletta: l('scaletta.json'), colonna: l('colonna.json') };
}
const parola = (f, k) => f.replace(/[.,:;?!]/g, '').split(' ')[k], prima = cop0.scene[0].frasi;
const mostra = () => [
  { da: [1], titolo: 'Un blazer, quattro prezzi', tempi: [[1, parola(prima[0], 4)], [2], [3], [4]], scena: { tipo: 'confronto', esempio: true, capo: 'Blazer blu notte', disegno: 'blazer blu', canali: [['Sito', '189 \u20ac'], ['Marketplace', '159 \u20ac'], ['Rivenditori', '95 \u20ac'], ['Gestionale', '175 \u20ac']] } }];
const conClip = () => { const c = copia(cop0); c.tema = 'avorio'; c.scene[0].mostra = mostra(); c.scene[0].mostra[0].tempi[3] = [3]; c.scene[0].mostra.push({ da: [4], clip: true, tempi: [[4]], scena: { tipo: 'frase', testo: 'Nessuno lo ha deciso' } }); return c; };
const clip = (f, s) => { const p = path.join(base, f); execFileSync(FF, ['-nostdin', '-v', 'error', '-y', '-f', 'lavfi', '-i', `testsrc2=s=320x180:r=30:d=${s}`, '-g', '10', '-pix_fmt', 'yuv420p', p]); return p; };
const prove = [
  ['senza mostra: nessun file nuovo e nessuna immagine della libreria', () => { const m = monta(cop0); assert.ok(m.ripieghi === null && m.scaletta === null && !/mo-c|id="m0-/.test(m.html) && /id="barra"/.test(m.html)); }],
  ['mostra valido: immagini al posto del tipo di sempre, ingressi in ordine nella scaletta', () => { const c = copia(cop0); c.scene[0].mostra = mostra(); const m = monta(c); assert.deepStrictEqual(m.ripieghi, []); assert.strictEqual(m.scaletta.length, 1); const q = m.scaletta[0].ingressi; assert.ok(q.length >= 4 && q.every((x, i) => !i || x > q[i - 1]), String(q)); assert.ok(/id="m0-0"/.test(m.html) && !/id="s0"/.test(m.html) && !/id="barra"/.test(m.html)); }],
  ['campo mancante: torna il tipo di sempre, il video esce', () => { const c = copia(cop0); c.scene[0].mostra = mostra(); delete c.scene[0].mostra[0].scena.capo; const m = monta(c); assert.strictEqual(m.ripieghi[0].tipo, 'scena'); assert.ok(/capo manca/.test(m.ripieghi[0].motivo.join()), m.ripieghi[0].motivo.join()); assert.ok(/id="s0"/.test(m.html) && !/id="m0-0"/.test(m.html)); }],
  ['parola che la voce non dice: torna il tipo di sempre', () => { const c = copia(cop0); c.scene[0].mostra = mostra(); c.scene[0].mostra[0].tempi[1] = [2, 'zucchine']; const m = monta(c); assert.ok(/non trovato nella voce/.test(m.ripieghi[0].motivo.join())); assert.ok(/id="s0"/.test(m.html)); }],
  ...[['tempo dopo la fine dell immagine', m => { m[0].tempi[3] = [cop0.scene[0].frasi.length]; m.push({ da: [cop0.scene[0].frasi.length], tempi: [[cop0.scene[0].frasi.length]], scena: { tipo: 'frase', testo: 'Nessuno lo ha deciso' } }); }, /arriva quando l immagine e finita/],
    ['tempi in ordine inverso', m => { m[0].tempi.reverse(); }, /prima del tempo/],
    ['ultima immagine troppo corta', m => { const f = prima[prima.length - 1].replace(/[.,:;?!]/g, '').split(' '), z = [prima.length, f[f.length - 1]]; m.push({ da: z, tempi: [z], scena: { tipo: 'frase', testo: 'Nessuno lo ha deciso' } }); }, /non si fa in tempo a leggerla/]
  ].map(([n, f, r]) => [n + ': torna il tipo di sempre', () => { const c = copia(cop0); c.scene[0].mostra = mostra(); f(c.scene[0].mostra); const m = monta(c); assert.ok(m.ripieghi.length === 1 && r.test(m.ripieghi[0].motivo.join()), JSON.stringify(m.ripieghi)); assert.ok(/id="s0"/.test(m.html)); }]),
  ['attorno: il primo prezzo c e dal primo fotogramma, gli altri entrano ai loro istanti; posto o prezzi sbagliati tornano al tipo di sempre', () => {
    const q = p => { const c = copia(cop0); c.scene[0].mostra = mostra(); c.scene[0].mostra[0].scena = { tipo: 'attorno', esempio: true, capo: 'Blazer blu notte', disegno: 'blazer blu', prezzi: p }; c.scene[0].mostra[0].tempi = [[1], [2], [3], [4]]; return monta(c); };
    const P = [['Sito', '189 \u20ac', 'cartellino'], ['Rivenditori', '95 \u20ac', 'listino', 'ingrosso'], ['Gestionale', '175 \u20ac', 'finestra']], m = q(P); assert.ok(m.html.includes('>ingrosso<'));
    assert.deepStrictEqual(m.ripieghi, []); assert.strictEqual(m.scaletta[0].da, 0); assert.ok(m.scaletta[0].ingressi.filter(x => x > 1).length >= 3); ['Sito', 'Rivenditori', 'Gestionale', '>esempio<'].forEach(x => assert.ok(m.html.includes(x))); assert.strictEqual(m.html.split('>?<').length, 3);   // il posto degli altri due si vede prima del prezzo
    [[P[0]], [P[0], ['Sito', '189 \u20ac', 'muro']], P.concat(P)].forEach(x => assert.ok(/da 2 a 4 prezzi/.test(q(x).ripieghi[0].motivo.join())));
  }],
  ['domanda: prende il posto del titolo all ultimo tempo; senza titolo torna il tipo di sempre', () => {
    const q = f => { const c = copia(cop0); c.scene[0].mostra = mostra(); f(c.scene[0].mostra[0]); return monta(c); }, m = q(x => { x.domanda = 'Chi decide?'; });
    assert.deepStrictEqual(m.ripieghi, []); assert.ok(/id="m0-0-d"[^>]*opacity:0/.test(m.html) && m.html.includes("tl.to('#m0-0-h', { opacity: 0")); assert.ok(!/m0-0-d/.test(q(() => {}).html));
    assert.ok(/domanda senza titolo/.test(q(x => { x.domanda = 'Chi decide?'; delete x.titolo; }).ripieghi[0].motivo.join()));
  }],
  ['taglio della ripresa: ingrandisce solo se il copione lo indica, valori sbagliati lasciano il progetto identico', () => {
    const v = clip('taglio.mp4', 40), q = x => { const c = conClip(), z = c.scene[0].mostra; if (x) z[z.length - 1].taglio = x; return monta(c, { '1.mp4': v }).html; }, base0 = q();
    assert.strictEqual(q([50, 50, 3]), base0); assert.ok(q([50, 0, 1.5]).includes('left:-480px;top:0px;width:2880px;height:1620px'));
  }],
  ['difetti di disegno: scritte delle copie mai insieme, numeri fuori dalle barre che crescono, bordo anche alla casella vuota, cuore al centro', () => {
    const q = s => { const c = copia(cop0); c.scene[0].mostra = [{ da: [1], titolo: 'Prova', tempi: [[1], [2], [3], [4]], scena: s }]; const m = monta(c); assert.deepStrictEqual(m.ripieghi, []); return m.html; }, E = ' \u20ac';
    const a = q({ tipo: 'copie', esempio: true, prima: 'Una copia ovunque', giusto: 'Un originale', prezzo: '189' + E, sbagliato: '159' + E, quale: 1, nomi: ['Sito', 'Marketplace', 'Gestionale'] }); assert.ok(/tl\.to\('#m0-0s-at'/.test(a));
    const b = q({ tipo: 'margine', esempio: true, voci: [['Sito', 189, 70, 0], ['Marketplace', 159, 70, 32]], scritta: '32 vanno in commissioni' }); assert.ok(/id="m0-0s-0s0"[^>]*><\/div>/.test(b) && /id="m0-0s-0q0"[^>]*>70/.test(b));
    const t = q({ tipo: 'tabella', esempio: true, colonne: ['Dato', 'Chi decide'], righe: [['Giacenza', 'Il conteggio'], ['Prezzo', '']], vuota: [1, 1], scritta: 'Chi decide?' }); assert.ok(t.includes('id="m0-0s-vx1-1"'));
    const c = copia(cop0), u = c.scene[c.scene.length - 1]; u.invito = ['Chi decide?', 'Scriveteci']; u.coda = 8; u.mostra = [{ da: [1], tempi: [[1]], scena: { tipo: 'frase', testo: 'Chi decide' } }];
    const h = monta(c).html, l = h.match(/id="s\d+-logo"[^>]*cuore\.png" style="left:(\d+)px;top:\d+px;width:(\d+)px/); assert.ok(l, 'niente invito'); assert.strictEqual(+l[1] * 2 + +l[2], 1920); assert.ok(!/id="s\d+-cu"/.test(h) && h.includes('hello@kore77.com'));
  }],
  ['velo sulla ripresa: solo se il copione lo indica con un colore valido, altrimenti progetto identico', () => {
    const v = clip('velo.mp4', 40), q = x => { const c = conClip(), z = c.scene[0].mostra; if (x) z[z.length - 1].velo = x; return monta(c, { '1.mp4': v }).html; }, base0 = q();
    assert.strictEqual(q('rosso'), base0); assert.ok(!base0.includes('#F9FAFE00') && q('#F9FAFE').includes('#F9FAFE00 24%'));
  }],
  ['finale: le immagini finiscono quando entra il marchio, non a fine video', () => { const c = copia(cop0), u = c.scene[c.scene.length - 1], n = u.frasi.length; u.mostra = [{ da: [1], tempi: [[1]], scena: { tipo: 'frase', testo: 'Chi decide' } }]; const T = { scene: c.scene.map((x, i) => ({ start: i * 20, dur: 20 })), frasi: [] }; c.scene.forEach((x, i) => (x.frasi || []).forEach((y, k) => T.frasi.push({ start: i * 20 + k, dur: 0.9 }))); const { fineImmagini, scegli } = require('./mostra.js'), z = c.scene.length - 1, f = fineImmagini(c, T, z); assert.strictEqual(f, z * 20 + 13); T.frasi[T.frasi.length - 1].start = z * 20 + 17; assert.ok(fineImmagini(c, T, z) > z * 20 + 17); u.mostra[0].tempi = [[n]]; T.frasi[T.frasi.length - 1].dur = 0.6; assert.ok(/finita/.test(scegli(c, T).ripieghi[0].motivo.join())); }],
  ['due riprese nella stessa scena: la seconda parte dove finisce la prima', () => { const c = conClip(); c.scene[0].mostra[0] = { da: [1], clip: true, tempi: [[1]], scena: { tipo: 'frase', testo: 'Quattro prezzi' } }; const m = monta(c, { '1.mp4': clip('lunga.mp4', 40), '1.jpg': __filename }), q = [...m.html.matchAll(/data-duration="([\d.]+)" data-media-start="([\d.]+)"/g)].map(x => [+x[1], +x[2]]); assert.ok(q.length === 2 && q[0][1] === 0 && Math.abs(q[1][1] - q[0][0]) < 0.02, JSON.stringify(q)); }],
  ['la prima immagine c e dal primo fotogramma, la voce parte dopo; le altre scene cominciano con la voce', () => { const c = copia(cop0); c.scene[0].mostra = mostra(); const m = monta(c); assert.strictEqual(m.scaletta[0].da, 0); assert.ok(/id="m0-0" class="clip sc" data-start="0"/.test(m.html)); }],
  ['colonna del volto: spenta e identica a oggi, accesa solo in apertura e chiusura con i secondi esatti, mai sul marchio', () => {
    const c = copia(cop0), u = c.scene.length - 1, q = () => [{ da: [1], tempi: [[1]], scena: { tipo: 'frase', testo: 'Chi decide' } }], m1 = c.scene.findIndex((s, i) => i && i < u && s.frasi && s.frasi.length);
    c.scene[0].mostra = mostra(); c.scene[u].mostra = q(); c.scene[m1].mostra = q();
    const no = monta(c), falso = monta(Object.assign(copia(c), { colonna: 'true' })), si = monta(Object.assign(copia(c), { colonna: true })); assert.ok(no.colonna === null && falso.html === no.html);
    assert.deepStrictEqual(si.ripieghi, []); assert.deepStrictEqual(si.colonna.map(x => [x.parte, x.scena]), [['apertura', 1], ['chiusura', u + 1]]);
    const fine = si.scaletta.filter(x => x.scena === u + 1).pop().a; assert.strictEqual(si.colonna[1].a, fine); assert.strictEqual(si.colonna[0].da, si.scaletta[0].da);
    const pezzo = (h, i) => h.split('<div id="m' + i + '-0" class="clip sc"')[1].split('class="clip')[0]; assert.notStrictEqual(pezzo(si.html, 0), pezzo(no.html, 0)); assert.strictEqual(pezzo(si.html, m1), pezzo(no.html, m1), 'le scene in mezzo restano intere');
    // un immagine che non ci sta: tornano intere tutte e due le parti, mai un vuoto senza volto
    const lungo = Object.assign(copia(c), { colonna: true }); lungo.scene[0].mostra[0].titolo = 'MMMMMMMMMMMM MMMMMMMMMMM MMMMMMMMMMMM'; const l = monta(lungo);
    assert.deepStrictEqual(l.colonna, []); assert.deepStrictEqual([l.ripieghi.length, l.ripieghi[0].tipo, l.ripieghi[0].scena], [1, 'colonna', 1]); assert.ok(/titolo troppo largo/.test(l.ripieghi[0].motivo.join()));
    lungo.colonna = false; assert.strictEqual(l.html, monta(lungo).html, 'senza una parte il progetto e quello di sempre');
    // il titolo piu largo del disegno scende di corpo, mai sotto 56
    const { larghezza } = require('./larghezza.js'), F = path.join(qui, '..', 'video', 'font', 'Montserrat-ExtraBold.otf'), T = 'Quattro prezzi, nessuna fonte comune', g = Object.assign(copia(c), { colonna: true }); g.scene[0].mostra[0].titolo = T;
    const px = Number(/id="m0-0-h"[^>]*font-size:(\d+)px/.exec(monta(g).html)[1]); assert.ok(px >= 56 && px < 68 && larghezza(T, px, F) <= 1340 && larghezza(T, px + 1, F) > 1340, 'corpo ' + px);
    assert.strictEqual(larghezza('\u4e00', 68, F), Infinity);
  }],
  ['tabella stretta: colonne larghe quanto il testo, troppo lunga rifiutata', () => {
    const M = require('../video/scene'), s = r => ({ tipo: 'tabella', larga: true, stretta: true, colonne: ['Dato', 'Dove nasce', 'Se non tornano'], righe: r });
    assert.deepStrictEqual(M.controllaScena(s([['Prezzo', 'Gestionale', 'Vale la fonte'], ['Ordine', 'Sito', 'Vale il sito']])), []);
    assert.ok(/colonna del volto/.test(M.controllaScena(s([['Prezzo di vendit', 'Gestionale azien', 'Vale la fonte di'], ['Ordine', 'Sito', 'Vale il sito']])).join()));
  }],
  ['critiche del 25/12: apertura gia composta, promozione in tre momenti, tabella con la prima riga, invito', () => {
    const M = require('../video/scene'), E = ' \u20ac', L = o => Object.assign({ larga: true, esempio: true }, o), due = [['Sito', 'Automatico'], ['Marketplace', 'A mano']];
    const b = { x: 80, y: 126, w: 1120, h: 485 }, dis = (s, o) => { const tl = []; return { h: M.scena('p', s, b, 0, 12, tl, false, Object.assign({ tema: 'avorio' }, o)), tl }; };
    [L({ tipo: 'avvio', canali: due, pieno: '189' + E, sconto: '149' + E, fisso: ['Rivenditori', '95' + E], nota: 'non cambia' }), L({ tipo: 'scadenza', canali: due, pieno: '189' + E, sconto: '149' + E, giorno: 'Luned\u00ec', compito: 'Togliere lo sconto', assenza: 'In ferie' }), L({ tipo: 'giorni', titolo: 'Ordini', prezzo: '149' + E, giorni: [['Luned\u00ec', 2], ['Marted\u00ec', 3], ['Gioved\u00ec', 4]], scritta: 'Nove in meno' })].forEach(s => {
      assert.deepStrictEqual(M.controllaScena(s), [], s.tipo); assert.ok(dis(s).tl.length); assert.ok(M.controllaScena(Object.assign({}, s, { esempio: false })).length, s.tipo + ' senza esempio');
    });
    // due prezzi ci sono dal primo fotogramma: nessuna animazione li fa entrare
    const k = L({ tipo: 'confronto', capo: 'Blazer', disegno: 'blazer blu', canali: [['Sito', '189' + E], ['Marketplace', '159' + E], ['Rivenditori', '95' + E, 'ingrosso']], gia: 2, scritta: 'Quale vale?' }), q = dis(k, { apre: true }).tl.join('\n');
    assert.deepStrictEqual(M.controllaScena(k), []); assert.ok(!/fromTo\('#p-p[01]'/.test(q) && /fromTo\('#p-p2'/.test(q)); assert.ok(M.controllaScena(Object.assign({}, k, { gia: 4 })).length);
    // la prima riga si compila con le sue colonne
    const r = L({ tipo: 'tabella', misura: true, prima: true, colonne: ['Dato', 'Dove nasce', 'Chi risponde'], righe: [['Prezzo', 'Gestionale', 'Commerciale'], ['Ordine', 'Sito', 'Vendite']], tempi: [0, 9, 9, 0, 3, 6] });
    assert.deepStrictEqual(M.controllaScena(r), []); const x = dis(r).tl.join('\n'); assert.ok(/'#p-x0-1'.*, 3\.35\)/.test(x) && /'#p-x0-2'.*, 6\.35\)/.test(x), 'celle della prima riga');
    assert.ok(/troppo larga/.test(M.controllaScena(Object.assign({}, r, { righe: [['Prezzo di vendita!', 'Gestionale interno', 'Commerciale estero'], ['a', 'b', 'c']] })).join()));
    assert.ok(!/ su \d:/.test(dis(L({ tipo: 'liste', sinistra: 'A', destra: 'B', conta: false, scritta: 'Due da correggere', righe: [['x', '1', '2'], ['y', '1', '1'], ['z', '3', '4']] })).h));
  }],
  ['schermate vuote: copie, origine, avviso e prezzo sbagliato che si propaga', () => {
    const M = require('../video/scene'), E = ' \u20ac', L = o => Object.assign({ larga: true, esempio: true }, o), b = { x: 80, y: 126, w: 1120, h: 485 };
    const dis = s => { const tl = []; return { h: M.scena('p', s, b, 0, 12, tl, false, { tema: 'avorio' }), tl: tl.join('\n') }; };
    const cp = L({ tipo: 'copie', prima: 'Una copia in ogni programma', giusto: 'Un originale valido per tutti', prezzo: '189' + E, sbagliato: '159' + E, quale: 1, nomi: ['Sito', 'Marketplace', 'Gestionale'] });
    const or = L({ tipo: 'origine', comodo: ['Gestionale', 'il primo'], vero: ['Foglio', 'qui si decide'], domanda: 'Da dove arriva?', prezzo: '189' + E, scelta: 'Scelto', giusta: 'La fonte vera', nota: 'Anche un foglio' });
    const av = L({ tipo: 'avviso', capo: 'Blazer', clienti: ['Primo cliente', 'Secondo cliente'], arriva: 'Pacco in arrivo', manca: 'Nessun pacco', messaggio: 'Ci dispiace, non disponibile' });
    [cp, or, av].forEach(s => { assert.deepStrictEqual(M.controllaScena(s), [], s.tipo); assert.ok(/>esempio</.test(dis(s).h), s.tipo + ': scritta esempio'); assert.ok(M.controllaScena(Object.assign({}, s, { esempio: false })).length, s.tipo + ' senza esempio'); });
    assert.ok(M.controllaScena(Object.assign({}, cp, { sbagliato: cp.prezzo })).length); assert.ok(M.controllaScena(Object.assign({}, cp, { quale: 3 })).length);
    const fi = L({ tipo: 'firma', sopra: 'Prezzo sul sito', prezzi: ['189' + E, '159' + E, '119' + E], listino: ['Il suo listino', '95' + E], ordine: 'Ordine', riga: '20 blazer', firma: 'Firma', domanda: 'Conviene ancora ordinare?' });
    assert.deepStrictEqual(M.controllaScena(fi), []); assert.ok(/>esempio</.test(dis(fi).h)); assert.ok(M.controllaScena(Object.assign({}, fi, { prezzi: ['1', '2'] })).length);
    // attesa: la scritta arriva dopo la casella vuota; senza, come prima
    const tb = L({ tipo: 'tabella', colonne: ['Dato', 'Chi decide'], righe: [['Prezzo', 'Vendite'], ['Cliente', '']], vuota: [1, 1], scritta: 'Nessuna regola', tempi: [0, 1, 5] });
    assert.ok(/'#p-z'.*, 5\.2\)/.test(dis(tb).tl)); assert.ok(/'#p-z'.*, 7\.2\)/.test(dis(Object.assign({ attesa: 2.2 }, tb)).tl)); assert.ok(M.controllaScena(Object.assign({}, tb, { attesa: 9 })).length);
    // guasto: il prezzo nuovo e rosso ovunque; senza, verde come prima
    const pr = L({ tipo: 'propaga', fonte: 'Gestionale', prima: '189' + E, dopo: '18' + E, canali: ['Sito', 'Marketplace'], nota: 'Arriva ovunque' });
    assert.deepStrictEqual(M.controllaScena(pr), []); assert.ok(/#2F7345/i.test(dis(pr).tl) && !/#B23A2A/i.test(dis(pr).tl)); const g = dis(Object.assign({ guasto: true }, pr)).tl; assert.ok(/#B23A2A/i.test(g) && !/#2F7345/i.test(g));
  }],
  ['segnaposto nella tabella: scartata', () => { const c = copia(cop0); c.scene[0].mostra = [{ da: [1], tempi: [[1], [2]], scena: { tipo: 'tabella', colonne: ['Dato', 'Chi decide'], righe: [['Prezzo', '?'], ['Ordine', 'Vendite']] } }]; assert.ok(/segnaposto/.test(monta(c).ripieghi[0].motivo.join())); }],
  ['clip buona: usata come ripresa', () => { const m = monta(conClip(), { '1.mp4': clip('buona.mp4', 12), '1.jpg': __filename }); assert.deepStrictEqual(m.ripieghi, []); assert.ok(/<video id="m0-1-v"/.test(m.html)); assert.strictEqual(m.scaletta[1].clip, true); }],
  ['clip rotta: si usa la foto', () => { const p = path.join(base, 'rotta.mp4'), b = fs.readFileSync(clip('buona2.mp4', 12)); fs.writeFileSync(p, b.subarray(0, Math.floor(b.length / 3))); const m = monta(conClip(), { '1.mp4': p, '1.jpg': __filename }); assert.ok(/non leggibile, usata la foto/.test(m.ripieghi[0].motivo.join()), JSON.stringify(m.ripieghi)); assert.ok(!/<video/.test(m.html) && /m0-1\.jpg/.test(m.html)); }],
  ['clip piu corta della scena: si usa la foto, mai un fermo immagine', () => { const m = monta(conClip(), { '1.mp4': clip('corta.mp4', 1), '1.jpg': __filename }); assert.ok(/clip di 1 s per/.test(m.ripieghi[0].motivo.join()), JSON.stringify(m.ripieghi)); assert.ok(!/<video/.test(m.html)); }],
  ['ne clip ne foto: fondo pieno, scritta senza targa', () => { const m = monta(conClip()); assert.ok(/clip assente, nessuna foto/.test(m.ripieghi[0].motivo.join())); assert.ok(!/<video|m0-1\.jpg/.test(m.html)); assert.strictEqual(m.scaletta[1].clip, false); }]
];
let ko = 0;
for (const [nome, f] of prove) { try { f(); console.log('ok  ' + nome); } catch (e) { ko++; console.log('KO  ' + nome + ': ' + String(e.message).slice(0, 300)); } }
fs.rmSync(base, { recursive: true, force: true });
console.log(`${prove.length - ko}/${prove.length}`); process.exit(ko ? 1 : 0);
