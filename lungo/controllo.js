/**
 * Controllo della scaletta di un video lungo, PRIMA della voce e del montaggio (25/12, audit): node lungo/controllo.js <scaletta.json> [ripieghi.json] [durata]
 * La scaletta la scrive lungo/montaggio.js. Per ora avvisa e basta: diventa un blocco quando altri video veri lo confermano.
 * Regole, ognuna con la sua prova rossa (--prova): segnaposto, immagine ferma troppo a lungo, quota di tempo ferma, stessa immagine ripetuta,
 * scritte uguali alla voce, tratti di voce senza immagine, ripieghi. Il video del 24/12 (una scheda ferma per capitolo) deve fallire.
 * Uno zoom lento non conta come cambio: qui contano solo gli ingressi delle scritte e dei disegni.
 */
'use strict';
const fs = require('fs');
const FERMO_MAX = 9, FERMO = 6, QUOTA_FERMA = 0.2, VUOTO_MAX = 1, UGUALE = 0.7, UGUALI_MAX = 0.25;
const nudo = s => String(s).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
/** Quota delle parole della scritta (almeno 3) gia dette nella frase, di seguito o no. */
const uguale = (scritta, frase) => { const a = nudo(scritta).split(' ').filter(x => x.length > 2), b = new Set(nudo(frase).split(' ')); return a.length < 3 ? 0 : a.filter(x => b.has(x)).length / a.length; };

function controlla(S, rip, dur) {
  const ko = [], m = {}, nome = x => `scena ${x.scena}.${x.immagine} (${x.tipo})`;
  if (!Array.isArray(S) || !S.length) return { ko: ['nessuna immagine della libreria: ogni capitolo e una scheda sola'], misure: m };
  let ferma = 0, max = 0, tot = 0, uguali = 0; const viste = {}, comeVoce = [];
  S.forEach((x, i) => {
    const p = [x.da].concat(x.ingressi.filter(t => t > x.da && t < x.a).sort((a, b) => a - b), [x.a]);
    for (let j = 1; j < p.length; j++) { const g = p[j] - p[j - 1]; tot += g; if (g > max) max = g; if (g > FERMO) ferma += g - FERMO; if (g > FERMO_MAX) ko.push(`${nome(x)}: ferma ${g.toFixed(1)} s da ${p[j - 1].toFixed(1)}`); }
    const testi = [x.titolo].concat(x.testi || []).filter(Boolean);
    testi.forEach(q => { if (/^\s*(\?+|\.{3}|\u2026|x{2,}|todo|tbd|lorem.*|ripiego)\s*$/i.test(q)) ko.push(`${nome(x)}: segnaposto "${q}"`); });
    if (testi.some(q => (x.voce || []).some(f => uguale(q, f) >= UGUALE))) { uguali++; comeVoce.push(nome(x)); }
    const k = x.tipo + '|' + testi.map(nudo).join('|'); if (viste[k]) ko.push(`${nome(x)}: uguale a ${viste[k]}`); else viste[k] = nome(x);
    if (i && S[i - 1].scena === x.scena && x.da - S[i - 1].a > VUOTO_MAX) ko.push(`${nome(x)}: ${(x.da - S[i - 1].a).toFixed(1)} s senza immagine prima`);
    if (i && S[i - 1].tipo === x.tipo && x.tipo !== 'propaga' && !!S[i - 1].clip === !!x.clip) ko.push(`${nome(x)}: stesso disegno della precedente`);
  });
  m.fermoMax = Math.round(max * 10) / 10; m.quotaFerma = Math.round(ferma / tot * 100) / 100; m.comeLaVoce = Math.round(uguali / S.length * 100) / 100; m.immagini = S.length; m.coperto = dur ? Math.round(tot / dur * 100) / 100 : null;
  if (m.quotaFerma > QUOTA_FERMA) ko.push(`ferma per il ${Math.round(m.quotaFerma * 100)}% del tempo`);
  if (m.comeLaVoce > UGUALI_MAX) ko.push(`scritte uguali alla voce in ${uguali} immagini su ${S.length}: ${comeVoce.join(', ')}`);
  if (m.coperto != null && m.coperto < 0.8) ko.push(`immagini solo per il ${Math.round(m.coperto * 100)}% del video`);
  const fondo = S.filter(x => x.tipo === 'frase' && !x.clip), tetto = dur ? Math.max(1, Math.round(dur / 75)) : null;   // 4 in 5 minuti
  m.frasiSuFondo = fondo.length;
  if (tetto != null && fondo.length > tetto) ko.push(`${fondo.length} frasi su fondo pieno, massimo ${tetto}: ${fondo.map(nome).join(', ')}`);
  S.forEach((x, i) => { if (i && x.tipo === 'frase' && S[i - 1].tipo === 'frase' && !x.clip && !S[i - 1].clip) ko.push(`${nome(x)}: due frasi su fondo pieno di fila`); });
  (rip || []).filter(r => r.tipo === 'clip').forEach(r => ko.push(`scena ${r.scena}: ripresa mancante (${r.motivo[0]})`));   // la resa regge, ma il video non esce
  (rip || []).filter(r => r.tipo === 'scena').forEach(r => ko.push(`scena ${r.scena}: tornata alla scheda di sempre (${r.motivo[0]})`));
  return { ko, misure: m };
}
module.exports = { controlla };

if (require.main === module) {
  if (process.argv[2] === '--prova') {
    const T = ['confronto', 'liste', 'margine', 'tabella'], buona = () => Array.from({ length: 12 }, (_, i) => ({ scena: 1 + Math.floor(i / 4), immagine: 1 + i % 4, tipo: T[i % 4], titolo: 'Titolo numero ' + i, testi: ['Voce ' + i], da: i * 10, a: i * 10 + 10, ingressi: [i * 10 + 1, i * 10 + 4, i * 10 + 7], voce: ['La frase parla di tutt altro argomento'] }));
    const con = f => { const S = buona(); f(S); return S; };
    // dalle righe vere di animazione: zoom, spostamento e alone di sfondo non sono cambi, un colore si
    const { ingressi } = require('./mostra.js'), zoom = ingressi(["tl.fromTo('#m1-v', {\"scale\":1}, {\"scale\":1.08,\"duration\":9}, 22);", "tl.to('#m1-glow', {\"opacity\":0.4,\"duration\":2}, 25);", "tl.to('#m1-x', {\"x\":20,\"duration\":2}, 26);"], 20, 30);
    if (zoom.length || ingressi(["tl.to('#a', {\"color\":\"red\",\"duration\":0.2}, 24);"], 20, 30).length !== 1) { console.log('KO  lettura dei movimenti'); process.exit(1); }
    const prove = [
      ['scaletta buona', buona(), [], null],
      ['segnaposto', con(S => { S[3].testi = ['?']; }), [], /segnaposto/],
      ['ferma 10 s', con(S => { S[2].ingressi = []; }), [], /ferma 10\.0 s/],
      ['ferma spesso sotto il massimo', con(S => S.forEach(x => { x.ingressi = [x.da + 1.5]; })), [], /ferma per il/],
      ['zoom lento senza ingressi', con(S => S.forEach(x => { x.ingressi = []; x.zoom = true; })), [], /ferma 10\.0 s/],
      ['immagine ripetuta', con(S => { S[7] = Object.assign({}, S[7], { tipo: S[1].tipo, titolo: S[1].titolo, testi: S[1].testi }); }), [], /uguale a scena 1\.2/],
      ['stesso disegno due volte di fila', con(S => { S[5].tipo = S[4].tipo; }), [], /stesso disegno/],
      ['scritte uguali alla voce', con(S => S.forEach((x, i) => { if (i % 2) { x.voce = ['Il prezzo cambia sul marketplace quando finisce']; x.titolo = 'Il prezzo cambia sul marketplace ' + i; } })), [], /uguali alla voce/],
      ['voce senza immagine', con(S => { S[1].da += 2; S[1].ingressi[0] += 2; }), [], /senza immagine/],
      ['scena tornata alla scheda di sempre', buona(), [{ scena: 5, tipo: 'scena', motivo: ['capo manca'] }], /tornata alla scheda/],
      ['ripresa mancante', buona(), [{ scena: 7, tipo: 'clip', motivo: ['clip assente'] }], /ripresa mancante/],
      ['troppe frasi su fondo pieno', con(S => [1, 5, 9].forEach(i => { S[i].tipo = 'frase'; S[i].scena = 10 + i; })), [], /frasi su fondo pieno, massimo/],
      ['due frasi di fila in capitoli diversi', con(S => { S[3].tipo = S[4].tipo = 'frase'; }), [], /due frasi su fondo pieno di fila/],
      ['solo zoom e alone nelle animazioni', con(S => { S[2].ingressi = zoom; }), [], /ferma 10\.0 s/],
      ['video del 24/12: nessuna immagine', [], [], /una scheda sola/]
    ];
    let ko = 0; prove.forEach(([n, S, r, atteso]) => { const e = controlla(S, r, 120).ko, ok = atteso ? e.some(x => atteso.test(x)) : !e.length; if (!ok) ko++; console.log((ok ? 'ok  ' : 'KO  ') + n + (ok ? '' : ': ' + JSON.stringify(e))); });
    process.exit(ko ? 1 : 0);
  }
  const l = f => (f && fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, 'utf8')) : []), e = controlla(l(process.argv[2]), l(process.argv[3]), Number(process.argv[4]) || null);
  console.log(JSON.stringify(e, null, 1)); process.exit(e.ko.length ? 2 : 0);
}
