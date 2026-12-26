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
  ['"Numeri di esempio" una volta sola, sulla prima immagine con numeri inventati, anche se la prima scena non si monta', () => {
    const conta = h => [(h.match(/(numeri|dati)&nbsp;di&nbsp;esempio/gi) || []).length, (h.replace(/(numeri|dati)&nbsp;di&nbsp;esempio/gi, '').match(/(>|, )esempio(, |(?=<))/g) || []).length];
    const c = copia(cop0), m1 = c.scene.findIndex((s, i) => i && s.frasi && s.frasi.length > 3), conf = () => { const q = mostra(); q[0].tempi = [[1], [2], [3], [4]]; return q; };
    c.scene[0].mostra = mostra(); c.scene[m1].mostra = conf(); const h = monta(c); assert.deepStrictEqual(h.ripieghi, []); assert.deepStrictEqual(conta(h.html), [1, 0]);
    assert.ok(/numeri&nbsp;di/i.test(h.html.split('<div id="m' + m1 + '-0"')[0]), 'sulla prima');
    delete c.scene[0].mostra[0].scena.capo; const g = monta(c); assert.strictEqual(g.ripieghi.length, 1); assert.deepStrictEqual(conta(g.html), [1, 0], 'la prima scena non si monta: la scritta passa alla seconda');
    c.scene[0].mostra = [{ da: [1], tempi: [[1]], scena: { tipo: 'frase', testo: 'Nessuno lo ha deciso' } }]; const p = monta(c); assert.deepStrictEqual([p.ripieghi, conta(p.html)], [[], [1, 0]]);
    assert.ok(/numeri&nbsp;di/i.test(p.html.split('<div id="m' + m1 + '-0"')[1]) && !/numeri&nbsp;di/i.test(p.html.split('<div id="m' + m1 + '-0"')[0]), 'la prima scena si monta ma non ha numeri: la scritta sta sulla seconda');
    delete c.scene[m1].mostra; assert.deepStrictEqual(conta(monta(c).html), [0, 0]);
  }],
  ['campo mancante: torna il tipo di sempre, il video esce', () => { const c = copia(cop0); c.scene[0].mostra = mostra(); delete c.scene[0].mostra[0].scena.capo; const m = monta(c); assert.strictEqual(m.ripieghi[0].tipo, 'scena'); assert.ok(/capo manca/.test(m.ripieghi[0].motivo.join()), m.ripieghi[0].motivo.join()); assert.ok(/id="s0"/.test(m.html) && !/id="m0-0"/.test(m.html)); }],
  ['parola che la voce non dice: torna il tipo di sempre', () => { const c = copia(cop0); c.scene[0].mostra = mostra(); c.scene[0].mostra[0].tempi[1] = [2, 'zucchine']; const m = monta(c); assert.ok(/non trovato nella voce/.test(m.ripieghi[0].motivo.join())); assert.ok(/id="s0"/.test(m.html)); }],
  ...[['tempo dopo la fine dell immagine', m => { m[0].tempi[3] = [cop0.scene[0].frasi.length]; m.push({ da: [cop0.scene[0].frasi.length], tempi: [[cop0.scene[0].frasi.length]], scena: { tipo: 'frase', testo: 'Nessuno lo ha deciso' } }); }, /arriva quando l immagine e finita/],
    ['tempi in ordine inverso', m => { m[0].tempi.reverse(); }, /prima del tempo/],
    ['ultima immagine troppo corta', m => { const f = prima[prima.length - 1].replace(/[.,:;?!]/g, '').split(' '), z = [prima.length, f[f.length - 1]]; m.push({ da: z, tempi: [z], scena: { tipo: 'frase', testo: 'Nessuno lo ha deciso' } }); }, /non si fa in tempo a leggerla/]
  ].map(([n, f, r]) => [n + ': torna il tipo di sempre', () => { const c = copia(cop0); c.scene[0].mostra = mostra(); f(c.scene[0].mostra); const m = monta(c); assert.ok(m.ripieghi.length === 1 && r.test(m.ripieghi[0].motivo.join()), JSON.stringify(m.ripieghi)); assert.ok(/id="s0"/.test(m.html)); }]),
  ['finale: le immagini finiscono quando entra il marchio, non a fine video', () => { const c = copia(cop0), u = c.scene[c.scene.length - 1], n = u.frasi.length; u.mostra = [{ da: [1], tempi: [[1]], scena: { tipo: 'frase', testo: 'Chi decide' } }]; const T = { scene: c.scene.map((x, i) => ({ start: i * 20, dur: 20 })), frasi: [] }; c.scene.forEach((x, i) => (x.frasi || []).forEach((y, k) => T.frasi.push({ start: i * 20 + k, dur: 0.9 }))); const { fineImmagini, scegli } = require('./mostra.js'), z = c.scene.length - 1, f = fineImmagini(c, T, z); assert.strictEqual(f, z * 20 + 13); T.frasi[T.frasi.length - 1].start = z * 20 + 17; assert.ok(fineImmagini(c, T, z) > z * 20 + 17); u.mostra[0].tempi = [[n]]; T.frasi[T.frasi.length - 1].dur = 0.6; assert.ok(/finita/.test(scegli(c, T).ripieghi[0].motivo.join())); }],
  ['due riprese nella stessa scena: la seconda parte dove finisce la prima', () => { const c = conClip(); c.scene[0].mostra[0] = { da: [1], clip: true, tempi: [[1]], scena: { tipo: 'frase', testo: 'Quattro prezzi' } }; const m = monta(c, { '1.mp4': clip('lunga.mp4', 40), '1.jpg': __filename }), q = [...m.html.matchAll(/data-duration="([\d.]+)" data-media-start="([\d.]+)"/g)].map(x => [+x[1], +x[2]]); assert.ok(q.length === 2 && q[0][1] === 0 && Math.abs(q[1][1] - q[0][0]) < 0.02, JSON.stringify(q)); }],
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
  ['miniatura approvata: domanda su una riga, un cartellino oro per canale, corpi interi con i testi del 25/12 e piu piccoli se lunghi', () => {
    const { miniatura } = require('./mostra.js'), q = f => { const c = copia(cop0); c.tema = 'avorio'; c.miniatura = 'Quale prezzo vale?'; c.scene[0].mostra = mostra(); f && f(c); return miniatura(c); }, px = h => [...h.matchAll(/font-size:(\d+)px/g)].map(x => +x[1]), h = q();
    assert.deepStrictEqual(px(h), [118, 55, 104, 55, 104, 55, 104, 55, 104]); ['Quale prezzo vale?', 'Sito', 'Marketplace', 'Rivenditori', 'Gestionale', 'clip-path'].forEach(x => assert.ok(h.includes(x), x));
    assert.strictEqual(h.split('border-radius:24px').length, 5); assert.ok(!/<br>/.test(h));
    const l = px(q(c => { c.miniatura = 'Chi decide il prezzo?'; c.scene[0].mostra[0].scena.canali[1][0] = 'Negozio fisico'; })); assert.ok(l[0] < 118 && l[0] >= 95 && l[1] < 55 && l[1] >= 48, String(l));
    // sotto i minimi leggibili a 168 px resta la miniatura di sempre: domanda troppo lunga, poi un nome troppo lungo
    assert.strictEqual(q(c => { c.miniatura = 'Quale magazzino comanda?'; }), null); assert.strictEqual(q(c => { c.scene[0].mostra[0].scena.canali[1][0] = 'Magazzino nord'; }), null);
    assert.strictEqual(q(c => { c.tema = 'notte'; }), h, 'avorio anche con il video scuro');
    // confronto solo per la miniatura: stessa miniatura senza immagini nelle scene; dati sbagliati o niente domanda = miniatura di sempre; quello delle scene vale prima
    const ca = mostra()[0].scena.canali, solo = v => q(c => { delete c.scene[0].mostra; c.confronto = v; });
    assert.strictEqual(solo(ca), h); [undefined, [ca[0]], [['Nome di canale troppo lungo', '1 \u20ac'], ca[0]], 'x'].forEach(v => assert.strictEqual(solo(v), null));
    assert.strictEqual(q(c => { delete c.scene[0].mostra; delete c.miniatura; c.confronto = ca; }), null); assert.strictEqual(q(c => { c.confronto = [ca[0], ca[1]]; }), h);
    // la durata di YouTube a 168 px copre da x 1021 e y 587 in poi (misurata sul confronto del 25/12): il quarto prezzo finisce prima
    const k = h.split('border-radius:24px')[3].slice(-200).match(/left:(\d+)px;top:(\d+)px;width:408px;height:200px/), g = h.split('border-radius:24px')[4].match(/rotate\((-?\d+)deg\)/), sotto = +k[2] + (200 + 55 * 1.05 + 4 + 104) / 2 + 184 * Math.abs(Math.sin(g[1] * Math.PI / 180)); assert.ok(+k[1] === 836 && sotto < 587, 'fine del quarto prezzo ' + sotto);
    [2, 3].forEach(n => { const z = q(c => { const m = c.scene[0].mostra[0]; m.scena.canali = m.scena.canali.slice(0, n); m.tempi = m.tempi.slice(0, n); }); assert.strictEqual(z.split('border-radius:24px').length, n + 1, n + ' canali'); });
    assert.strictEqual(q(c => { delete c.miniatura; }), null); assert.strictEqual(q(c => { c.miniatura = '\u4e00'; }), null);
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
