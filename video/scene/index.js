/**
 * Libreria unica delle scene che mostrano l esempio (2026-12-25), per reel (9:16, 4:5, TikTok), schede e video lunghi (16:9). Un file per
 * tipo, solo dati: nessun testo o numero di un singolo contenuto nel codice.
 *   { tipo, controlla(s, t, ko), disegna(c, s) }
 * controlla: t(campo, max) segna in ko un testo mancante o troppo lungo; gli altri problemi con ko.push.
 * disegna: c.box aggiunge un elemento, c.tw e c.to le animazioni (secondi dall inizio della scena). c.b riquadro, c.D durata, c.k = D / 4,5
 * per i tempi, c.C colori del tema, c.riga corpo che sta su una riga (mai sotto 32 px), c.esc. Niente Math.random ne Date.
 * scala: la scena si disegna per 1080 px di larghezza e si ingrandisce (1,5 su 1920: minimo 48 px).
 * Prezzi, capi e giacenze inventati: sempre con la scritta "esempio" a schermo. Mai nomi di clienti.
 */
'use strict';
const fs = require('fs');
const path = require('path');
const r2 = x => Math.round(x * 100) / 100;
const esc = s => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const vela = rgb => al => `rgba(${rgb},${al})`;
const NOTTE = { fondo: '#0F172A', carta: '#1B2944', carta2: '#111B30', bordo: 'rgba(201,169,98,0.45)', oro: '#C9A962', pieno: '#C9A962', suPieno: '#0F172A', avorio: '#F6EEDD', testo: '#B9C4D4', ko: '#E9806F', suKo: '#0F172A', ok: '#8CC492', velaKo: vela('233,128,111'), velaTesto: vela('185,196,212'), ombra: 'rgba(0,0,0,0.35)' };
const CHIARO = { fondo: '#F6EEDD', carta: '#FFFCF5', carta2: '#EFE4CC', bordo: 'rgba(138,106,31,0.45)', oro: '#8A6A1F', pieno: '#C9A962', suPieno: '#1F2A30', avorio: '#2E3B44', testo: '#3B4A54', ko: '#B23A2A', suKo: '#FFFFFF', ok: '#2F7345', velaKo: vela('178,58,42'), velaTesto: vela('59,74,84'), ombra: 'rgba(80,60,20,0.16)' };
// oro: fondo oro pieno dei reel a fondi pieni (video/pieno.js)
const SULL_ORO = { fondo: '#C9A962', carta: '#FFFCF5', carta2: '#F6EEDD', bordo: 'rgba(15,23,42,0.35)', oro: '#5E4510', pieno: '#0F172A', suPieno: '#F6EEDD', avorio: '#0F172A', testo: '#2A2411', ko: '#A32B1C', suKo: '#FFFFFF', ok: '#1F6B3C', velaKo: vela('163,43,28'), velaTesto: vela('42,36,17'), ombra: 'rgba(60,40,0,0.28)' };
const TEMI = { oro: SULL_ORO, notte: NOTTE, avorio: CHIARO, editoriale: CHIARO };
const EV = require('./disegni/eventi.js');
const { spariti } = require('./disegni/spariti.js');
const TAGLIO = require('../taglio.js');
const CAMPI = require('./catalogo.json').tipi;
const SCENE = Object.create(null);   // senza prototipo: un tipo come constructor non esiste
fs.readdirSync(__dirname).filter(f => /\.js$/.test(f) && f !== 'index.js').sort().forEach(f => { const m = require('./' + f); SCENE[m.tipo] = m; });
// corpo che fa stare il testo su una riga larga w (em: larghezza media di un carattere)
const riga = (s, w, max, em) => Math.max(32, Math.min(max, Math.floor(w / (Math.max(1, String(s || '').length) * em))));

function font(assets) {
  const dir = path.join(__dirname, '..', 'font');
  const f = [['Montserrat', 700, 'Montserrat-Bold.otf'], ['Montserrat', 800, 'Montserrat-ExtraBold.otf'], ['Inter', 400, 'Inter-Regular.otf'], ['Inter', 700, 'Inter-Bold.otf'], ['JetBrains Mono', 500, 'JetBrainsMono-Medium.woff2']].filter(x => fs.existsSync(path.join(dir, x[2])));   // un carattere che manca nella cartella resta quello installato
  f.forEach(x => fs.copyFileSync(path.join(dir, x[2]), path.join(assets, x[2])));
  return f.map(x => `@font-face { font-family: '${x[0]}'; font-weight: ${x[1]}; src: url(assets/${x[2]}); }`).join('\n');
}

const css = tema => { const C = TEMI[tema] || NOTTE; return `
  .mo { position: absolute; }
  .mo-c { position: absolute; background: ${C.carta}; border: 3px solid ${C.bordo}; border-radius: 22px; box-shadow: 0 20px 50px ${C.ombra}; overflow: hidden; }
  .mo-t { font-family: Montserrat, sans-serif; font-weight: 800; color: ${C.avorio}; line-height: 1.1; }
  .mo-l { font-family: Montserrat, sans-serif; font-weight: 700; color: ${C.oro}; line-height: 1.15; }
  .mo-m { font-family: 'JetBrains Mono', monospace; font-weight: 500; color: ${C.avorio}; white-space: pre; line-height: 1.4; }
  .mo-f { display: flex; align-items: center; justify-content: center; text-align: center; }
`; };

/**
 * La scritta di esempio, una volta sola per video, dove compaiono i primi numeri o codici inventati (Dino, 2026-12-26). La formula la sceglie il codice:
 * "Dati di esempio" se nel video c e una scena di SENZA_NUMERI (prodotti e codici inventati), se no "Numeri di esempio". Le situazioni generiche
 * senza cifre (chi ha gli accessi, un messaggio, chi decide) non sono dati: niente scritta.
 * Torna copertina e punti: 'si' (numeri), 'dati' o 'no'. Senza o.scritta (schede, video lunghi) la scena resta quella di sempre.
 */
function scritte(m) {
  const cifre = v => typeof v === 'number' ? true : typeof v === 'string' ? /\d/.test(v) : !!v && typeof v === 'object' && Object.keys(v).some(k => ['tipo', 'disegno', 'vuota', 'tempi', 'giusto', 'accesa', 'ferma', 'allarme', 'trovati'].indexOf(k) < 0 && cifre(v[k]));
  const l = [m.copertina].concat(m.punti), marca = l.map(s => /esempio(?!\.)/.test(scena('p', s, { x: 130, y: 80, w: 820, h: 560 }, 0, 4.5, [], false, {}))), senza = s => SENZA_NUMERI.indexOf(s.tipo) >= 0, con = l.findIndex((s, j) => marca[j] && cifre(s)), i = con >= 0 ? con : l.findIndex((s, j) => marca[j] && senza(s)), dati = l.some((s, j) => marca[j] && senza(s));
  return l.map((s, j) => j !== i ? 'no' : dati ? 'dati' : 'si');
}
const ETICHETTA = /(>|, )esempio(, |(?=<))/g;
const SENZA_NUMERI = ['capi'];   // sembrano schede vere: le cifre qui sono dentro codici e nomi, non sono numeri
function etichetta(h, q) { let n = 0; const v = q === 'dati' ? 'Dati' : 'Numeri'; return h.replace(ETICHETTA, (x, a, b) => q !== 'no' && !n++ ? a + (a === '>' ? v : v.toLowerCase()) + '&nbsp;di&nbsp;esempio' + b : a === '>' ? '>' : ''); }

/**
 * Frase finale sempre leggibile (2026-12-27): con le righe al massimo, e in quasi tutto il reel breve, restava ferma meno di un secondo. Se l ultimo
 * movimento finisce dopo D - LEGGI (l uscita comincia 0,24 prima del taglio: resta 1 secondo pieno) la scena intera si stringe, inizi e durate insieme:
 * l ordine non cambia mai. Fra un elemento e il successivo restano almeno PASSO secondi, o quelli di prima se erano meno; i tratti di c.tieni non scendono
 * sotto il loro minimo, e nei reel (o.scritta) ci arrivano se erano piu corti. Le altre scene non cambiano. Dove non basta: maxBreve in catalogo.json. I video con la voce (tempi) non si toccano. Prova: prova-tempi.js.
 */
// con il taglio veloce l uscita comincia 0,3 prima (o.corre): si stringe l animazione, il testo fermo resta 1 secondo pieno
const LEGGI = 1.24, PASSO = 0.25, leggi = o => o && o.corre ? 1 + TAGLIO.USCITA : LEGGI;
/** Funzione t => nuovo t, crescente. inizi: quando entra ogni elemento; tieni: [da, a, minimo]. */
function stringi(inizi, tieni, q, allunga) {
  const l = [...new Set([0].concat(inizi, ...tieni.map(x => [x[0], x[1]])))].sort((x, y) => x - y), n = [0];
  for (let i = 1; i < l.length; i++) {
    const g = l[i] - l[i - 1], m = tieni.filter(x => x[0] <= l[i - 1] && x[1] >= l[i]).map(x => g * Math.min(allunga ? Infinity : 1, x[2] / (x[1] - x[0])));
    n.push(n[i - 1] + Math.max(g * q, i > 1 || inizi.indexOf(0) >= 0 ? Math.min(g, PASSO) : 0, ...m));
  }
  return t => { let i = l.length - 1; while (i > 0 && l[i] > t) i--; const u = l[i + 1]; return u === undefined ? n[i] + (t - l[i]) * q : n[i] + (t - l[i]) * (n[i + 1] - n[i]) / (u - l[i]); };
}

/** La scena con i suoi tempi: fine (quando si ferma tutto) e, solo se finisce tardi, stretta: come stringerla (usata da scena e da prova-tempi.js). */
function fineLibera(s, b, D, o, chi) {
  const [id, a, fermo] = chi || ['p', 0, false], v = disegna(id, s, b, a, D, fermo, o);
  const reel = !!(o && o.scritta), corti = reel && v.tieni.some(x => x[1] - x[0] < x[2] - 1e-6);
  const F = D - leggi(o) + 1e-6;
  if (v.fine <= F && !corti || Array.isArray(s.tempi)) return v;
  for (let q = 1; q > 0.3; q -= 0.01) { v.stretta = stringi(v.inizi, v.tieni, q, reel); v.q = q; if (v.stretta(v.fine) <= F) break; }
  return v;
}

/** Disegna la scena. fermo: ogni elemento resta come nel primo fotogramma, con i valori di partenza delle animazioni (ritorno del reel ad anello, prova-anello.js). o: { tema, scala, eventi, apre }; eventi: elenco da riempire con { t, tipo } per il suono; apre: la scena apre il reel, il primo fotogramma non deve essere vuoto. */
function scena(id, s, b, a, D, tl, fermo, o) {
  const v = fineLibera(s, b, D, o, [id, a, fermo]), x = v.stretta ? disegna(id, s, b, a, D, fermo, o, v.stretta) : v;
  tl.push(...x.tl); if (o && Array.isArray(o.eventi)) o.eventi.push(...x.eventi);
  return x.html;
}
/** Un disegno; stretta (facoltativa): il tempo di ogni movimento. fine: quando si ferma tutto, senza i segni che pulsano (to con scale). */
function disegna(id, s, b, a, D, fermo, o, stretta) {   // c.nota(w): spazio per la scritta, w con "esempio" e 300 px con "Numeri di esempio" (prova-scritta.js)
  const q = o || {}, z = Number(q.scala) > 0 ? Number(q.scala) : 1, m = SCENE[s.tipo];
  if (!m) throw new Error('tipo di scena sconosciuto: ' + s.tipo);
  const tl = [], eventi = [], mosse = Object.create(null), ev = [];   // eventi per il suono: si leggono dall ultima animazione dell elemento
  const inizi = [], tieni = [], entrati = new Set(); let fine = 0;
  const ferma = (al, t) => { fine = Math.max(fine, t + (al.duration === undefined ? 0.5 : al.duration)); };
  const sposta = (al, t) => { const f = t + (al.duration === undefined ? 0.5 : al.duration); return stretta ? [Object.assign({}, al, { duration: Math.max(0.01, Math.round((stretta(f) - stretta(t)) * 1000) / 1000) }), stretta(t)] : [al, t]; };
  const c = {
    ev: (tipo, e) => { if (EV.TIPI.indexOf(tipo) < 0 || !mosse[e]) throw new Error('evento sbagliato: ' + tipo + ' ' + e); ev.push({ t: EV.visto(mosse[e]), tipo }); },
    id, D, k: D / 4.5, tieni: (da, al, min) => tieni.push(q.arriva && da < TAGLIO.FERMO ? [0, al, min + TAGLIO.FERMO] : [da, al, min]), C: TEMI[q.tema] || NOTTE, riga, esc, r2, fermo: !!fermo, reel: !!q.scritta, breve: !!q.breve, apre: !!q.apre, numeri: q.scritta === 'si' || q.scritta === 'dati', nota: w => q.scritta === 'si' || q.scritta === 'dati' ? 300 : w, nasc: fermo && !q.apre ? 'opacity:0;' : '', html: '',
    b: z === 1 ? b : { x: b.x / z, y: b.y / z, w: b.w / z, h: b.h / z },
    tw: (e, da, al, t) => { if (!entrati.has(e)) { entrati.add(e); inizi.push(t); } [al, t] = sposta(al, t); ferma(al, t); mosse[e] = { da, al, t }; tl.push(fermo ? `tl.set('#${id}-${e}', ${JSON.stringify(da)}, 0);` : `tl.fromTo('#${id}-${e}', ${JSON.stringify(da)}, ${JSON.stringify(al)}, ${r2(a + t)});`); },
    // struttura della scena (riquadri, nomi, valori di partenza): entra come tw; se la scena apre un reel verticale e gia al suo posto dal primo fotogramma e torna true (niente suono)
    entra: (e, da, al, t) => {
      if (!c.apre) { c.tw(e, da, al, t); return false; }
      const v = Object.assign({}, al); delete v.duration; delete v.ease;
      tl.push(fermo ? `tl.set('#${id}-${e}', ${JSON.stringify(v)}, 0);` : `tl.fromTo('#${id}-${e}', ${JSON.stringify(v)}, ${JSON.stringify(Object.assign({}, v, { duration: 0.01 }))}, ${r2(a)});`);
      return true;
    },
    to: (e, al, t) => { [al, t] = sposta(al, t); if (al.scale === undefined) ferma(al, t); mosse[e] = { al, t }; if (!fermo) tl.push(`tl.to('#${id}-${e}', ${JSON.stringify(al)}, ${r2(a + t)});`); },
    box: (e, x, y, w, h, cls, stile, html) => { c.html += `<div id="${id}-${e}" class="${cls}" style="left:${r2(x)}px;top:${r2(y)}px;width:${r2(w)}px;height:${r2(h)}px;${stile || ''}">${html || ''}</div>`; }
  };
  m.disegna(c, s);
  if (q.scritta) c.html = etichetta(c.html, q.scritta);
  if (!fermo) eventi.push(...EV.ordina(ev, a, D));
  return { tl, eventi, fine, inizi, tieni, html: z === 1 ? c.html : `<div style="position:absolute;left:0;top:0;transform:scale(${z});transform-origin:0 0;">${c.html}</div>` };
}

// punto e apertura piu corti, con tutte le musiche (prova-tempi.js controlla che siano questi)
const CORTI = { breve: [[3.19, false], [3.56, true]], standard: [[4.29, false], [5.41, true]] };
/** Testi che spariscono a meta scena, con i secondi in cui si leggono (disegni/spariti.js). */
function testiSpariti(s, D, o) { const tl = [], html = scena('p', s, { x: 72, y: 470, w: 888, h: 680 }, 0, D, tl, false, o); return spariti(s.tipo, html, tl, 'p', o && o.arriva ? TAGLIO.FERMO : 0); }

/**
 * Problemi di una scena (vuoto se va bene). reel: 'standard' o 'breve' (true vale breve): nessun testo sparisce prima di 1 secondo; nel breve alcuni elenchi hanno
 * meno righe (maxBreve) e alcuni tipi non si usano (soloStandard); promo non si usa in nessun reel (maiNeiReel). Senza reel (schede, video lunghi) niente di tutto questo.
 */
function controllaScena(s, reel, corsa) {   // corsa: { apre, arriva, corre } (inCorsa) per un punto con il taglio veloce, che entra gia pieno come un apertura
  const breve = reel === true || reel === 'breve', m = s && SCENE[s.tipo], ko = [];
  if (!m) return ['tipo sconosciuto'];
  // un errore nel controllo o nel disegno vale come dato non valido: mai un montaggio fermo
  try {
    m.controlla(s, (q, max) => { if (typeof s[q] !== 'string' || !s[q] || s[q].length > max) ko.push(`${q} manca o supera ${max} caratteri`); }, ko);
    if (breve) Object.entries(CAMPI[s.tipo].campi).forEach(([q, x]) => { if (x.maxBreve && Array.isArray(s[q]) && s[q].length > x.maxBreve) ko.push(`${q}: al massimo ${x.maxBreve} nel reel breve`); });
    if (!ko.length) scena('prova', s, { x: 130, y: 80, w: 820, h: 560 }, 0, 4.5, [], false, {});
    if (reel && CAMPI[s.tipo].maiNeiReel) ko.push('non si usa nei reel');
    else if (breve && CAMPI[s.tipo].soloStandard) ko.push('non si usa nel reel breve');
    else if (reel && !ko.length) CORTI[breve ? 'breve' : 'standard'].map(([D, apre]) => [D, { apre }]).concat(corsa ? [[CORTI[breve ? 'breve' : 'standard'][0][0], corsa]] : []).forEach(([D, come]) => testiSpariti(s, D, Object.assign({ breve, scritta: 'si' }, come)).forEach(x => { if (x.secondi < 0.98) ko.push(`nel reel ${breve ? 'breve' : 'standard'} "${x.testo}" resta leggibile solo ${x.secondi} s`); }));
  } catch (e) { ko.push('dati che la scena non riesce a disegnare'); }
  return ko;
}

/**
 * Limiti piu stretti per chi scrive i dati di un reel (vuoto se va bene): meno righe, e testi che stanno in almeno 40 px (maxReel e maxBreve in catalogo.json; secondo
 * revisore, 2026-12-27). Non bloccano un montaggio: un reel gia approvato non perde le scene per due caratteri. Schede e video lunghi non li hanno.
 */
function limitiReel(s, breve) {
  const m = s && CAMPI[s.tipo], ko = [];
  if (m) Object.entries(m.campi).forEach(([q, x]) => {
    const max = breve && x.maxBreve || x.maxReel, n = typeof s[q] === 'string' || Array.isArray(s[q]) ? s[q].length : 0;
    if (max && n > max && !(q === 'nota' && s.notaGrande)) ko.push(`${q}: al massimo ${max}${x.tipo === 'testo' ? ' caratteri' : ''} in un reel${breve && x.maxBreve ? ' breve' : ''}`);
  });
  return ko;
}

/** Con il taglio veloce, il punto k (0, 1, 2): chi arriva in corsa ha la struttura gia a schermo (apre), chi esce in corsa finisce un attimo prima. */
const inCorsa = k => ({ apre: k > 0, arriva: k > 0, corre: k < 2 });

/** Problemi dei dati di un reel (vuoto se vanno bene): con un problema il reel resta quello di sempre. */
function controlla(d, reel) {
  const m = d && d.mostra;
  if (!m || !m.copertina || !Array.isArray(m.punti) || m.punti.length !== 3) return ['servono copertina e 3 punti'];
  if (TAGLIO.sbagliato(m)) return [TAGLIO.sbagliato(m)];
  return [m.copertina].concat(m.punti).reduce((l, s, i) => l.concat(controllaScena(s, reel && (d.durata === 'breve' ? 'breve' : 'standard'), i && m.passaggio ? inCorsa(i - 1) : null).map(x => 'scena ' + i + ': ' + x)), []);
}

/** Una scena in piu, solo per chi la aggiunge (31/12, lungo/schermi.js): i reel non la vedono, TIPI e catalogo restano questi. */
const registra = m => { SCENE[m.tipo] = m; };
module.exports = { registra, inCorsa, scena, fineLibera, scritte, css, font, controlla, controllaScena, limitiReel, testiSpariti, CORTI, TIPI: Object.keys(SCENE), TEMI };
