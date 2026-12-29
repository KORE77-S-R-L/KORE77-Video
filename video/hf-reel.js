/**
 * Reel (26 s) e storia (13 s) di Instagram e Facebook con HyperFrames (HTML e GSAP resi fotogramma per fotogramma, Apache 2.0,
 * https://github.com/heygen-com/hyperframes), al posto dei filtri di ffmpeg di video/storia.js (2026-12-11, scelta di Dino:
 * niente zoom forti ne effetti anni 90, soggetti e scritte mai tagliati).
 *
 * Uso: node video/hf-reel.js dati.json cartella-progetto uscita.mp4 [reel|reel45|storia] (reel45: 1080x1350 per LinkedIn)
 * dati.json come per video/storia.js (occhiello, titolo, sottotitolo, modello, punti, chiusuraTitolo, chiusuraTesto, foto, logo,
 * cuore, musica) piu:
 *   fotoBox: [x1, y1, x2, y2] (0-1) riquadro del soggetto della foto di copertina, che resta sempre intero (facoltativo)
 *   formato: 'standard' (3 punti con la foto di copertina), 'foto' (3 scene ognuna con la sua foto) o 'testo' (solo parole animate)
 *   scene: per 'foto', 3 scene { file, box, titolo, testo }
 *   mostra: { copertina, punti: [3] } scene che mostrano l esempio al posto di foto e numeri (video/scene, prova del 2026-12-25)
 *   altre: per 'foto', da 2 a 5 foto in piu (momento della squadra, 2026-12-20): sequenza rapida a tempo di musica dopo le 3 scene
 * Inquadratura: la foto si vede intera dentro il riquadro, oppure ritagliata solo fuori dal riquadro del soggetto; lo spazio che
 * resta lo riempie la stessa foto sfocata e scurita (come le copertine del sito, scripts/blog-covers.mjs). Movimento: un solo
 * avvicinamento lento (4%) per scena, entrate dei testi parola per parola, dissolvenze. Si avvicina tutto il riquadro, da un po
 * piu piccolo alla misura piena, e non la foto dentro il riquadro: loghi e scritte vicini al bordo restano interi (2026-12-26).
 */
'use strict';
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');
const M = require('./scene');
const VERA = require('./scene/disegni/spazio.js').vera;
const EV = require('./scene/disegni/eventi.js');
const RA = require('./racconto/index.js');   // reel a racconto, a tutto schermo e a pezzi: solo con d.racconto
const PI = require('./pieno.js');   // reel a fondi pieni, solo se i dati lo chiedono
const TAGLIO = require('./taglio.js');   // taglio veloce fra i punti, solo se i dati lo chiedono

const W = 1080, FPS = 30;
let H = 1920;
// Geometria (2026-12-11): reel 9:16 di Instagram e Facebook, con le zone dell interfaccia in alto e in basso; reel45 4:5
// (1080x1350) per la pagina LinkedIn, che nel feed da computer mostra male il 9:16. Stessi testi, tempi e animazioni.
// sx/dx: colonna dei testi e dei loghi; fx/fw: riquadro delle foto. Nel 4:5 (2026-12-18) testi e loghi stanno tra 130 e 950 px
// (12% per lato): l app LinkedIn da telefono mostra il video nel feed a circa 0,69 e ne taglia il 7% per lato; regge anche il 2:3.
// FEED (2026-12-29, segnalato da Dino): nel feed di Facebook da telefono il 9:16 si vede ritagliato in 4:5 al centro, da y 285 a 1635. Tutto cio che si
// legge o ha significato sta fra su e giu in ogni momento: su e il bordo del ritaglio con 30 px di aria, giu il limite dell interfaccia a tutto schermo,
// piu stretto. Fuori solo fondi e decorazioni. Le misure del reel partono da qui; lo controlla video/prova-feed.js.
const FEED = { su: 315, giu: 1480 }, ALTA = FEED.giu - FEED.su;
const GEO = {
  // y0, y1: zona per racconti e fondi pieni. barra, logo (220x61), poi il contenuto; giu: dove finiscono i testi sotto una scena
  reel:   { sx: 72, dx: 960, fx: 72, fw: 936, H: 1920, y0: FEED.su, y1: FEED.giu, giu: FEED.giu, copTop: FEED.su, copFoto: 790, copGiu: FEED.giu, copCentra: 0.65, copRiga: 600, moCop: 620, moTop: FEED.su + 109, moH: 680, barra: FEED.su, logo: FEED.su + 24, pTop: FEED.su + 97, pAlt: ALTA - 97, fTop: FEED.su + 105, fH: 640, fTesto: FEED.su + 775, num: 220, tit: 72, txt: 50, cTop: FEED.su, cAlt: ALTA, cTit: 80 },
  reel45: { y0: 64, y1: 1286, giu: 0, sx: 130, dx: 950, fx: 80, fw: 920, H: 1350, copTop: 80, copFoto: 560, copGiu: 1240, copCentra: 0.5, copRiga: 330, moCop: 560, moTop: 186, moH: 640, barra: 70, logo: 96, pTop: 190, pAlt: 1080, fTop: 190, fH: 660, fTesto: 880, num: 160, tit: 64, txt: 44, cTop: 120, cAlt: 1110, cTit: 72 },
  // tiktok (2026-12-22, solo se richiesto): zone sicure di TikTok, piu larghe di quelle di Instagram: libera la fascia alta (240 px,
  // schede Per te e Seguiti), la colonna destra (170 px: cuore, commenti, condividi) e il basso (480 px: nome, didascalia, suono)
  tiktok: { y0: 250, y1: 1440, giu: 0, sx: 72, dx: 900, fx: 72, fw: 828, H: 1920, copTop: 250, copFoto: 600, copGiu: 1442, copCentra: 0.5, copRiga: 560, moCop: 640, moTop: 290, moH: 680, barra: 250, logo: 278, pTop: 290, pAlt: 1100, fTop: 290, fH: 600, fTesto: 930, num: 200, tit: 68, txt: 48, cTop: 290, cAlt: 1100, cTit: 76 }
};
// profilo tiktok attivo (main, tipo 'tiktok'): gancio a schermo come titolo della copertina, schede di 3 s, testi piu corti, niente
// logo piccolo durante i punti e logo nel finale sotto il cuore. Spento per reel, reel45 e storia: per loro il progetto resta identico.
let TT = false;
let EVENTI = [];   // tiktok con le scene: quando ogni elemento si vede, per il suono (video/suono.js)
let TTM = false;   // tiktok con le scene di video/scene: tempi del reel, le scene vanno lette
let G = GEO.reel;
const TEMI = {
  notte:      { fondo: '#0F172A', velo: 'rgba(15,23,42,0.78)', titolo: '#F8FAFC', testo: '#B9C4D4', accento: '#C9A962', bottone: '#C9A962', bottoneTesto: '#0F172A', finale: '#F6EEDD' },
  avorio:     { fondo: '#F6EEDD', velo: 'rgba(246,238,221,0.93)', titolo: '#2E3B44', testo: '#3B4A54', accento: '#8A6A1F', bottone: '#C9A962', bottoneTesto: '#1F2A30', finale: '#F6EEDD' },
  editoriale: { fondo: '#F6EEDD', velo: 'rgba(246,238,221,0.93)', titolo: '#0F172A', testo: '#3B4A54', accento: '#8A6A1F', bottone: '#0F172A', bottoneTesto: '#F6EEDD', finale: '#F6EEDD' }
};
// Reel: copertina, 3 punti da 4,5 s, chiusura, cuore. Zona sicura: FEED in verticale, entro 960 px a destra.
const R0 = { COP: 5.6, PUNTO: 4.5, CHIUSURA: 3.4, CODA: 3.4 };
const R0_BREVE = { COP: 3.8, PUNTO: 3.5, CHIUSURA: 2.6, CODA: 2.8 };   // reel breve (circa 20 s), scelto da K-Hub dai tempi di visione
const R0_RAC = { COP: 3.8, PUNTO: 4.5, CHIUSURA: 3.4, CODA: 2.8 };   // reel a racconto: l apertura dice tutto subito, quindi si entra nel simbolo entro 4 s
const R0_TT = { COP: 3.0, PUNTO: 3.0, CHIUSURA: 2.8, CODA: 3.4 };      // TikTok: gancio entro 3 s e schede di 2-3 s (circa 19 s)
const TITOLO = 0.25, TITOLO_ST = 0.35;
const ALTRA = 0.8;    // secondi per foto della sequenza rapida (sul battito: il numero intero di battiti piu vicino)
const ANELLO = 0.7;   // secondi finali del reel che tornano all apertura (reel ad anello)   // secondo in cui parte il titolo del reel (e il colpo della rifinitura)
const R = { COP: R0.COP, PUNTO: R0.PUNTO, CHIUSURA: R0.CHIUSURA, SX: 72, DX: 960 };
R.C0 = R.COP + 3 * R.PUNTO; R.FINE = R.C0 + R.CHIUSURA; R.DUR = Math.round((R.FINE + 3.4) * 10) / 10;

/**
 * Tagli sul battito (2026-12-19): con bpm e battito nel .json della musica, copertina, punti e chiusura durano un numero intero di
 * battiti (il piu vicino ai tempi di sempre) e la musica parte dal primo battito utile, cosi ogni scena entra sul battere e il cuore
 * finale batte a tempo. Senza bpm (o fuori 60-180) restano i tempi fissi. Ritorna il secondo del brano da cui partire.
 */
function ritmo(m, durata, nAltre) {
  const B = durata === 'racconto' ? R0_RAC : TT && !TTM ? R0_TT : durata === 'breve' ? R0_BREVE : R0;
  const bpm = m && Number(m.bpm), bt = m && Number(m.battito);
  const ok = bpm >= 60 && bpm <= 180 && Number.isFinite(bt) && bt >= 0;
  const p = ok ? 60 / bpm : 0, nb = x => ok ? r2(Math.max(1, Math.round(x / p)) * p) : x;
  R.COP = nb(B.COP); R.PUNTO = nb(B.PUNTO); R.CHIUSURA = nb(B.CHIUSURA); R.BATTITO = ok ? p : 0; R.TAGLI = null;   // TAGLI: i due tagli centrali, quando il racconto divide il tempo in un altro modo
  const na = Math.max(0, Math.min(5, Math.floor(Number(nAltre) || 0)));
  R.ALTRA = na ? nb(ALTRA) : 0; R.RAF = r2(na * R.ALTRA);   // sequenza rapida tra i 3 punti e la chiusura
  R.C0 = r2(R.COP + 3 * R.PUNTO + R.RAF); R.FINE = r2(R.C0 + R.CHIUSURA); R.DUR = Math.round((R.FINE + B.CODA) * 10) / 10;
  // racconto: il cuore esce prima che torni l apertura, quindi la coda si misura sul secondo battito: intero, un respiro, uscita, anello (Dino, 2026-12-26)
  // gli altri formati (il breve usciva a meta del secondo battito): almeno fino alla fine del secondo battito, chi ci stava gia resta identico
  { const b2 = battitiCuore(R.FINE, R.BATTITO)[1]; R.DUR = durata === 'racconto' ? Math.ceil((b2 + 0.7 + 0.34 + ANELLO) * 10 - 1e-6) / 10 : Math.max(R.DUR, Math.ceil((b2 + 0.5 + 0.6) * 10 - 1e-6) / 10); }
  if (!ok) return m ? m.da : 0;
  const da = Number(m.da) || 0;
  return r2(bt >= da ? bt - Math.floor((bt - da) / p) * p : bt + Math.ceil((da - bt) / p) * p);   // il battito piu vicino dopo "da"
}

/** Tempi dei tagli e dei battiti del cuore, per la rifinitura (effetti sonori a tempo, video/rifinitura.js). */
function tempiReel() {
  const raf = R.RAF ? [r2(R.COP + 3 * R.PUNTO)] : [];   // la sequenza rapida ha un solo fruscio, all inizio: i tagli dopo li porta la musica
  return { dur: R.DUR, tagli: [R.COP].concat(R.TAGLI || [r2(R.COP + R.PUNTO), r2(R.COP + 2 * R.PUNTO)], raf, [R.C0, R.FINE]), cuore: battitiCuore(R.FINE, R.BATTITO), titolo: TITOLO };
}
/**
 * Secondo della copertina del reel, in millesimi: K-Hub lo usa su Instagram e TikTok al posto di un valore fisso. Sempre il primo punto a testi
 * entrati, mai il titolo, che nella griglia sta gia sul carosello accanto (decisione di Dino del 2026-12-21; dal 2026-12-27 anche con le scene,
 * che prima mostravano l apertura). Senza scene i testi entrano in 1,6 s ed escono 0,4 s prima della fine: a meta del tempo in cui e tutto fermo.
 * Con le scene il disegno si completa tardi: poco prima che il punto esca, quando ha finito (video/prova-copertina.js, ogni scena e ogni ritmo).
 */
function copertinaMs(conScene) { return Math.round(1000 * (conScene ? R.COP + R.PUNTO - 0.52 : R.COP + 1.6 + (R.PUNTO - 2) / 2)); }
function scriviCopertina(dir, ms) { fs.writeFileSync(path.join(path.resolve(dir), 'copertina.json'), JSON.stringify({ ms })); }
function tempiStoria() { return { dur: S.DUR, tagli: [S.FINE], cuore: battitiCuore(S.FINE, 0), titolo: TITOLO_ST }; }

/** Secondi dei due doppi battiti del cuore finale: un secondo dopo l arrivo e il secondo dopo, sul battito della musica se c e. */
function battitiCuore(fine, p) {
  if (!p) return [r2(fine + 1.1), r2(fine + 2.1)];
  const a = fine + Math.ceil(1.0 / p) * p, b = a + Math.max(1, Math.round(1.0 / p)) * p;
  return [r2(a), r2(b)];
}
// Storia: foto, titolo, LEGGI SU KORE77.COM, cuore.
const S = { FINE: 9.6, DUR: 13 };

const r2 = x => Math.round(x * 100) / 100;
const esc = s => String(s === undefined || s === null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const profilo = d => /^(collaudo-)?profilo-/.test(String((d && d.id) || ''));
// Indirizzo sotto il pulsante del finale: per i post del profilo nessuno (decisione di Dino del 2026-12-21: SEGUI KORE77 e basta, niente dominio)
const urlFinale = d => profilo(d) ? '' : 'KORE77.COM/INSIGHTS';

/** Occhiello su una riga: 32 px; uno piu largo del riquadro scende quanto basta, mai sotto 30 (audit, 2026-12-27). Maiuscolo e spaziato 0,18 em, misurato con il font vero. */
const occPt = (d, L) => { const t = String(d.occhiello || 'KORE77 Insights').toUpperCase(), w = p => VERA(t, p, 'l') + t.length * p * 0.18; let p = 32; while (p > 30 && w(p) > L) p--; return p < 32 ? `font-size:${p}px;` : ''; };
/** Corpo piu grande (da max a min, a passi di 2) con cui il testo sta in maxRighe, con una stima della larghezza dei caratteri. */
function corpo(testo, larghezza, max, min, em, maxRighe) {
  const parole = String(testo || '').split(/\s+/).filter(Boolean);
  for (let pt = max; pt >= min; pt -= 2) {
    const cap = Math.max(1, Math.floor(larghezza / (pt * em)));
    if (pt > min && parole.some(p => p.length > cap)) continue;   // una parola lunga (DELL'E-COMMERCE) non va a capo a meta
    let righe = 0, cur = -1;
    parole.forEach(p => { if (cur < 0 || cur + 1 + p.length > cap) { righe++; cur = p.length; } else cur += 1 + p.length; });
    if (righe <= maxRighe) return pt;
  }
  return min;
}

/** Sottotitolo: e-commerce non si spezza sul trattino e l ultima riga ha almeno 12 caratteri (le ultime parole vanno a capo insieme). */
const LEGA = String.fromCharCode(160);
function uniti(s) { const p = String(s || '').split(/ +/); while (p.length > 1 && p[p.length - 1].length < 12) p.push(p.splice(-2).join(LEGA)); return p.join(' '); }
const sotHtml = s => esc(uniti(s)).replace(/[^ ]*e-commerce[^ ]*/gi, '<span style="white-space:nowrap;">$&</span>');

/** Righe vere di un testo in una larghezza, con il font della classe (t titolo, i testo). */
function righeVere(s, w, pt, f) { let n = 1, x = ''; String(s || '').split(/[ \n]+/).filter(Boolean).forEach(p => { const y = x ? x + ' ' + p : p; if (x && VERA(y.split(LEGA).join(' '), pt, f) > w) { n++; x = p; } else x = y; }); return n; }

/** Sottotitolo nelle righe che lasciano alla foto 490 px (spazio: altezza per foto e sottotitolo), 4 al massimo: prepara.js ammette 260 caratteri, K-Hub ne chiede 140. Se non ci sta restano le prime frasi intere, poi le prime parole, e il log lo dice. */
function accorcia(s, L, spazio) {
  s = String(s || '').trim(); const max = Math.max(1, Math.min(4, Math.floor((spazio - 490) / 56.8))), sta = x => righeVere(uniti(x), L, 40, 'i') <= max; if (sta(s)) return s;
  const taglia = (p, fine) => { while (p.length > 1 && !sta(p.join(' ') + fine)) p.pop(); return p.join(' ') + fine; };
  let t = taglia(s.split(/(?<=[.!?]) +/), ''); if (!sta(t)) t = taglia(t.split(/ +/), '…').replace(/[,;:.]…$/, '…');
  console.log('sottotitolo accorciato, piu di ' + max + ' righe: ' + t); return t;
}

/** Larghezza e altezza di un immagine (ffprobe, che arriva con ffmpeg). */
function misure(file) {
  const o = execFileSync('ffprobe', ['-v', 'error', '-select_streams', 'v:0', '-show_entries', 'stream=width,height', '-of', 'csv=p=0:s=x', file], { encoding: 'utf8' }).trim();
  const m = o.match(/(\d+)x(\d+)/);
  if (!m) throw new Error('misure non lette: ' + file);
  return { w: Number(m[1]), h: Number(m[2]) };
}

/**
 * Riquadro del soggetto dalla regia di prima (punto x, y e zoom di video/storia.js): la parte di foto che lo zoom mostrava, che qui
 * resta intera (mai piu tagli) e si allarga solo per riempire il riquadro.
 */
function boxDaZoom(s) {
  if (Array.isArray(s.box)) return s.box;
  const z = Math.max(1, Math.min(2.5, Number(s.zoom) || 1)), x = Math.max(0, Math.min(1, Number(s.x) || 0.5)), y = Math.max(0, Math.min(1, Number(s.y) || 0.5));
  if (z <= 1.05) return [0, 0, 1, 1];
  const m = 0.5 / Math.min(z, 1.8);   // zoom forti (fino a 2,5) tagliavano i soggetti: al massimo 1,8
  return [Math.max(0, x - m), Math.max(0, y - m), Math.min(1, x + m), Math.min(1, y + m)];
}

/** Riquadro del soggetto valido (0-1, almeno 5% per lato) o tutta la foto. */
function box(b) {
  if (!Array.isArray(b) || b.length !== 4) return [0, 0, 1, 1];
  const v = b.map(Number);
  if (v.some(x => !Number.isFinite(x) || x < 0 || x > 1) || v[2] - v[0] < 0.05 || v[3] - v[1] < 0.05) return [0, 0, 1, 1];
  return v;
}

/**
 * Posizione della foto dentro un riquadro fw x fh: si parte dal riquadro del soggetto allargato del 6% (margine per l avvicinamento
 * del 4%), lo si porta alle proporzioni del riquadro senza uscire dalla foto e lo si mostra intero (contain). Ritorna left, top,
 * width, height dell immagine in px del riquadro e il centro del soggetto per l origine dell avvicinamento.
 */
function inquadra(dim, b, fw, fh) {
  const iw = dim.w, ih = dim.h, A = fw / fh;
  let [x1, y1, x2, y2] = box(b).map((v, i) => v * (i % 2 ? ih : iw));
  const mx = (x2 - x1) * 0.06, my = (y2 - y1) * 0.06;
  x1 = Math.max(0, x1 - mx); x2 = Math.min(iw, x2 + mx); y1 = Math.max(0, y1 - my); y2 = Math.min(ih, y2 + my);
  let w = x2 - x1, h = y2 - y1;
  const cx = (x1 + x2) / 2, cy = (y1 + y2) / 2;
  // allarga il lato corto fino alle proporzioni del riquadro, dentro la foto
  if (w / h < A) w = Math.min(iw, h * A); else h = Math.min(ih, w / A);
  let rx = Math.max(0, Math.min(iw - w, cx - w / 2)), ry = Math.max(0, Math.min(ih - h, cy - h / 2));
  // la regione (rx, ry, w, h) va intera nel riquadro: scala di contain
  const s = Math.min(fw / w, fh / h);
  const left = (fw - w * s) / 2 - rx * s, top = (fh - h * s) / 2 - ry * s;
  return { left: r2(left), top: r2(top), width: r2(iw * s), height: r2(ih * s), ox: r2(left + cx * s), oy: r2(top + cy * s) };
}

/** Altezza del riquadro: con il soggetto che e tutta la foto, le proporzioni della foto (niente bande sfocate), tra 520 px e max. */
function altezzaRiquadro(f, b, w, max) {
  const v = box(b);
  if (v[0] > 0.01 || v[1] > 0.01 || v[2] < 0.99 || v[3] < 0.99) return max;
  return Math.max(520, Math.min(max, Math.round(w * f.dim.h / f.dim.w)));
}

/**
 * Riquadro con le proporzioni della parte di foto che si vede (2026-12-25): stessa inquadratura di prima, senza le fasce sfocate e senza
 * tagliare nulla in piu. Foto larga: riquadro piu basso (almeno MIN_FOTO); foto alta: piu stretto. Lo spazio che avanza resta al fondo.
 */
const MIN_FOTO = 360;
const SENZA_FASCE = () => TT || process.env.HF_SENZA_FASCE !== '0';   // dal 2026-12-26 anche nei reel 9:16 e 4:5; con 0 tornano le fasce sfocate
function misuraRiquadro(f, b, w, max) {
  const q = inquadra(f.dim, b, w, max), s = q.width / f.dim.w;
  const lar = Math.min(w, q.left + q.width) - Math.max(0, q.left), alt = Math.min(max, q.top + q.height) - Math.max(0, q.top);
  if (!(s > 0)) return { w, h: max };
  return { w: Math.round(Math.max(MIN_FOTO, lar)), h: Math.round(Math.max(MIN_FOTO, alt)) };
}

/**
 * Colore unico del marchio (2026-12-19): ombre appena fredde (blu notte), mezzitoni appena caldi (oro), contrasto +4%, saturazione -7%.
 * Le luci non si toccano, cosi bianchi e grafiche restano neutri; foto di Pixabay e copertine sembrano dello stesso servizio.
 */
const COLORE = 'eq=contrast=1.04:saturation=0.93,colorbalance=rs=-0.035:gs=-0.01:bs=0.045:rm=0.025:gm=0.008:bm=-0.025';

/** Copia la foto nel progetto (con il colore del marchio) e ne fa la versione sfocata e scurita per il fondo (HyperFrames vuole la sfocatura sul file). */
function preparaFoto(src, assets, nome) {
  let est = path.extname(src).toLowerCase() || '.jpg';
  let dest = path.join(assets, nome + est);
  try {
    const jpg = path.join(assets, nome + '.jpg');
    execFileSync('ffmpeg', ['-y', '-v', 'error', '-i', src, '-vf', COLORE, '-q:v', '2', jpg]);
    dest = jpg; est = '.jpg';
  } catch (eC) { fs.copyFileSync(src, dest); }   // se il filtro non riesce resta la foto com e
  const sf = path.join(assets, nome + '-sfocata.jpg');
  execFileSync('ffmpeg', ['-y', '-v', 'error', '-i', dest, '-vf', 'scale=540:-2,gblur=sigma=28,eq=brightness=-0.06:saturation=0.85', '-q:v', '4', sf]);
  return { file: 'assets/' + nome + est, sfocata: 'assets/' + nome + '-sfocata.jpg', dim: misure(dest) };
}

/** Parole in maschera per l entrata dal basso: <span class="pm"><span class="pi">parola</span></span>. */
function parole(testo, cls) {
  return String(testo || '').split(/\s+/).filter(Boolean).map(p => `<span class="pm"><span class="pi ${cls || ''}">${esc(p)}</span></span>`).join(' ');
}

const PARTE = 0.96, PARTE_ST = 0.95;   // misura del riquadro all inizio dell avvicinamento, nel reel e nella storia: finisce sempre a 1
/** Avvicinamento: cresce il riquadro intero, fino alla sua misura. La foto dentro resta ferma, quindi l avvicinamento non taglia nulla in piu. */
const avvicina = (id, da, durata, a) => `tl.fromTo('#${id}-c', { scale: ${da} }, { scale: 1, duration: ${durata}, ease: 'none' }, ${a});`;
/** Riquadro con la foto: fondo sfocato e foto inquadrata, dentro lo strato dell avvicinamento (cresce: per le foto a tutto schermo si avvicina la foto). */
function riquadroFoto(id, f, b, x, y, w, h, raggio, cresce, dentro) {   // dentro: { su, giu }, la foto intera sta fra queste due altezze del riquadro
  const q = inquadra(f.dim, b, w, dentro ? dentro.giu - dentro.su : h); if (dentro) { q.top = r2(q.top + dentro.su); q.oy = r2(q.oy + dentro.su); }
  const r = `<div class="ph" id="${id}" style="left:${x}px;top:${y}px;width:${w}px;height:${h}px;border-radius:${raggio}px;">` +
    `<img class="ph-sf" id="${id}-sf" src="${f.sfocata}" alt="">` +
    `<div class="ph-z" id="${id}-z" style="transform-origin:${q.ox}px ${q.oy}px;">` +
    `<img class="ph-img" src="${f.file}" alt="" style="left:${q.left}px;top:${q.top}px;width:${q.width}px;height:${q.height}px;"></div></div>`;
  return cresce ? `<div class="ph-c" id="${id}-c" style="transform-origin:${r2(x + w / 2)}px ${r2(y + h / 2)}px;">${r}</div>` : r;
}

function css(T) {
  return `
  * { margin: 0; padding: 0; box-sizing: border-box; }
  html, body { width: ${W}px; height: ${H}px; overflow: hidden; background: ${T.fondo}; }
  #root { position: relative; width: ${W}px; height: ${H}px; overflow: hidden; font-family: Inter, sans-serif; }
  .fill { position: absolute; left: 0; top: 0; width: ${W}px; height: ${H}px; }
  .ph { position: absolute; overflow: hidden; background: ${T.fondo}; box-shadow: 0 24px 60px rgba(0,0,0,0.28); }
  .ph-c { position: absolute; left: 0; top: 0; width: ${W}px; height: ${H}px; }
  .ph-sf { position: absolute; left: -4%; top: -4%; width: 108%; height: 108%; object-fit: cover; opacity: 0.9; }
  .ph-z { position: absolute; left: 0; top: 0; width: 100%; height: 100%; }
  .ph-img { position: absolute; }
  .col { position: absolute; display: flex; flex-direction: column; align-items: flex-start; }
  .col > * { position: relative !important; left: auto !important; top: auto !important; }
  .pm { display: inline-block; overflow: hidden; vertical-align: top; padding-bottom: 0.08em; }
  .pi { display: inline-block; }
  .occ { position: absolute; font-family: Montserrat, sans-serif; font-weight: 700; letter-spacing: 0.18em; text-transform: uppercase; color: ${T.accento}; font-size: 32px; }
  .tit { position: absolute; font-family: Montserrat, sans-serif; font-weight: 800; text-transform: uppercase; color: ${T.titolo}; line-height: 1.12; letter-spacing: -0.01em; }
  .txt { position: absolute; color: ${T.testo}; line-height: 1.42; font-weight: 400; }
  .num { position: absolute; font-family: Montserrat, sans-serif; font-weight: 800; color: ${T.accento}; line-height: 1; }
  .riga { position: absolute; height: 4px; background: ${T.accento}; transform-origin: 0 50%; }
  .barra { position: absolute; height: 4px; border-radius: 2px; background: rgba(201,169,98,0.28); overflow: hidden; }
  .barra i { position: absolute; left: 0; top: 0; height: 100%; width: 100%; background: ${T.accento}; transform-origin: 0 50%; }
  .btn { position: absolute; height: 100px; border-radius: 50px; background: ${T.bottone}; color: ${T.bottoneTesto}; font-family: Montserrat, sans-serif; font-weight: 800; font-size: 32px; letter-spacing: 0.06em; display: flex; align-items: center; justify-content: center; }
  .url { position: absolute; font-family: Montserrat, sans-serif; font-weight: 700; font-size: 32px; letter-spacing: 0.12em; color: ${T.accento}; }
  .glow { position: absolute; width: 1400px; height: 1400px; border-radius: 50%; background: radial-gradient(circle, rgba(201,169,98,0.22) 0%, rgba(201,169,98,0) 62%); }
  `;
}

/**
 * Testo da leggere in pochi secondi (2026-12-11, Dino: i punti del carosello sono troppo lunghi per 4,5 s): di solito arriva gia corto
 * dalla regia di Claude (corti); altrimenti, oltre max caratteri, la prima frase se sta in max + 30, se no il testo intero (corpo piu piccolo).
 */
function breve(s, max) {
  s = String(s || '').trim();
  if (s.length <= max) return s;
  const prima = (s.match(/^.+?[.!?](?=\s|$)/) || [s])[0];
  return prima.length <= max + 30 ? prima : s;
}

/** Misure del reel. Con la scritta della voce (video/scritta.js, FASCIA px in cima alla zona del feed) tutto il resto parte piu in basso; 4:5 e TikTok l hanno gia fuori dai testi. */
const FASCIA = 74;
function misureReel(d) {
  if (!d.conScritta || G !== GEO.reel) return G;
  const v = Object.assign({}, G); ['copTop', 'barra', 'logo', 'pTop', 'fTop'].forEach(k => { v[k] += FASCIA; }); v.pAlt -= FASCIA; v.fH -= FASCIA; return v;
}

/** Reel. Ritorna { html, script } del progetto. */
function reel(d, assets) {
  const G = misureReel(d);
  // racconto: la camera avanza fino al 3%, quindi 8 px in alto e 20 in basso restano liberi perche nulla esca dalla zona del feed
  if (d.racconto) return RA.reel(d, { R, W, H, X: G.sx, L: G.dx - G.sx, Y0: G.y0 + (G.giu ? 8 : 0), Y1: G.y1 - (G.giu ? 20 : 0), feed: !!G.giu, scuro: TT, ev: TTM ? EVENTI : null, finale, T: TT ? TEMI.notte : TEMI.avorio, ANELLO, invito: profilo(d) || TT ? 'Segui KORE77' : 'Leggi su kore77.com' });
  if (d.mostra && d.mostra.pieno) return PI.reel(d, { feed: !!G.giu, R, W, H, M, ANELLO, X: G.sx, L: G.dx - G.sx, Y0: G.y0, Y1: G.y1 - (G.giu ? 14 : 0), battiti: battitiCuore(R.FINE, R.BATTITO), fine: TEMI[d.modello] || TEMI.notte, cuoreFondo: TEMI.avorio.finale, tiktok: TT, eventi: EVENTI });
  const T = TEMI[d.modello] || TEMI.notte, ed = d.modello === 'editoriale', SX = G.sx, L = G.dx - G.sx, FX = G.fx, FW = G.fw;
  const fotoX = w => w <= L ? SX : FX;   // riquadro stretto: in riga con testo e logo (nel 4:5 le foto larghe sporgono dalla colonna)
  const formato = Array.isArray(d.scene) && d.scene.length === 3 ? 'foto' : d.formato === 'testo' ? 'testo' : 'standard';
  const mo = formato !== 'foto' && d.mostra ? d.mostra : null;
  const cop = formato === 'testo' || mo ? null : preparaFoto(d.foto, assets, 'copertina');
  const fotoScena = {};   // la stessa foto in piu scene si prepara una volta
  const scene = formato === 'foto' ? d.scene.map((s, k) => Object.assign({}, s, { box: boxDaZoom(s), f: fotoScena[s.file] || (fotoScena[s.file] = preparaFoto(s.file, assets, 'scena-' + k)) })) : null;
  const punti = scene || d.punti;
  const al = ed ? 'left' : 'left';
  const el = [], tl = [];
  const clip = (id, a, b, html, stile, z) => el.push(`<div id="${id}" class="clip" data-start="${r2(a)}" data-duration="${r2(b - a)}" data-track-index="${z || 1}" style="position:absolute;left:0;top:0;width:${W}px;height:${H}px;z-index:${z || 1};${stile || ''}">${html}</div>`);

  // fondo: colore del tema e, con le foto, la copertina sfocata sotto un velo; nel formato testo un alone oro che si sposta piano
  el.push(`<div class="fill" style="background:${T.fondo};"></div>`);
  if (cop) el.push(`<img class="fill" id="fondo-sf" src="${cop.sfocata}" alt="" style="object-fit:cover;opacity:0.55;"><div class="fill" style="background:${T.velo};"></div>`);
  else el.push(`<div class="glow" id="glow" style="left:-300px;top:200px;${mo ? 'opacity:0.4;' : ''}"></div>`);

  // 1) copertina
  // TikTok: il gancio (scritto per TikTok da K-Hub) e il titolo grande della copertina, il titolo dell articolo va sotto
  const titCop = TT && d.gancio ? d.gancio : d.titolo;
  const titPt = corpo(String(titCop || '').toUpperCase(), L, formato === 'testo' ? 96 : 66, 44, 0.72, formato === 'testo' ? 5 : TT ? 4 : 3);
  const sotTutto = TT && d.gancio ? breve(d.titolo, 90) : breve(d.sottotitolo, 120), altoTit = righeVere(String(titCop || '').toUpperCase(), L, titPt, 't') * titPt * 1.21, sot = mo ? sotTutto : accorcia(sotTutto, L, cop ? G.copGiu - G.copTop - 118 - 28 - altoTit : 2000);
  // sottotitolo a 40 px, si legge dal telefono (audit, 2026-12-27; con le scene resta com era): se prende una riga in piu la foto si accorcia, o senza foto i testi salgono, e il fondo non passa copGiu, il punto piu basso di prima
  const sotPt = mo ? corpo(sot, L, 36, 30, 0.53, 3) : 40, altoTesti = 118 + altoTit + 28 + (sot ? righeVere(uniti(sot), L, sotPt, 'i') : 0) * sotPt * 1.42;
  const copFoto = Math.min(G.copFoto, Math.floor(G.copGiu - G.copTop - altoTesti)), copRiga = Math.min(G.copRiga, Math.floor(G.copGiu + 8 - altoTesti));
  const moCop = G.giu ? Math.min(G.moCop, Math.floor(G.giu - G.copTop - altoTesti)) : G.moCop;   // titolo lungo: si abbassa la scena, i testi restano nella zona
  let h = '';
  let yT, ritorno = '';
  if (cop) {
    // foto bassa (16:9): il blocco foto e testi scende verso il centro della zona sicura invece di lasciare vuota la meta in basso
    const mis = SENZA_FASCE() ? misuraRiquadro(cop, d.fotoBox, FW, copFoto) : { w: FW, h: altezzaRiquadro(cop, d.fotoBox, FW, copFoto) };
    const fh = mis.h, fw = mis.w, fx = fotoX(fw), y0 = G.copTop + Math.round((copFoto - fh) * G.copCentra);
    h += riquadroFoto('cop-ph', cop, d.fotoBox, fx, y0, fw, fh, 20, true);
    h += `<div class="riga" id="cop-riga" style="left:${SX}px;top:${y0 + fh + 42}px;width:120px;"></div>`;
    h += `<div class="occ" id="cop-occ" style="left:${SX}px;top:${y0 + fh + 64}px;width:${L}px;${occPt(d, L)}">${esc(d.occhiello || 'KORE77 Insights')}</div>`;
    // ritorno (2026-12-19): la stessa apertura com e nel primo fotogramma, per l ultimo istante del reel (vedi anello)
    ritorno = riquadroFoto('rit-ph', cop, d.fotoBox, fx, y0, fw, fh, 20, true) +
      `<div class="riga" id="rit-riga" style="left:${SX}px;top:${y0 + fh + 42}px;width:120px;"></div>` +
      `<div class="occ" id="rit-occ" style="left:${SX}px;top:${y0 + fh + 64}px;width:${L}px;${occPt(d, L)}">${esc(d.occhiello || 'KORE77 Insights')}</div>`;
    yT = y0 + fh + 118;
  } else if (mo) {
    const b = { x: SX, y: G.copTop, w: L, h: moCop }, y1 = G.copTop + moCop;
    const sotto = p => `<div class="riga" id="${p}-riga" style="left:${SX}px;top:${y1 + 42}px;width:120px;"></div><div class="occ" id="${p}-occ" style="left:${SX}px;top:${y1 + 64}px;width:${L}px;${occPt(d, L)}">${esc(d.occhiello || 'KORE77 Insights')}</div>`;
    h += M.scena('cop-mo', mo.copertina, b, 0, R.COP, tl, false, { tema: d.modello, breve: d.durata === 'breve', eventi: EVENTI, apre: true, scritta: M.scritte(mo)[0] }) + sotto('cop');
    ritorno = M.scena('rit-mo', mo.copertina, b, 0, R.COP, tl, true, { tema: d.modello, breve: d.durata === 'breve', apre: true, scritta: M.scritte(mo)[0] }) + sotto('rit');
    yT = y1 + 118;
  } else {
    h += `<div class="riga" id="cop-riga" style="left:${SX}px;top:${copRiga}px;width:160px;"></div>`;
    h += `<div class="occ" id="cop-occ" style="left:${SX}px;top:${copRiga + 40}px;width:${L}px;${occPt(d, L)}">${esc(d.occhiello || 'KORE77 Insights')}</div>`;
    ritorno = `<div class="riga" id="rit-riga" style="left:${SX}px;top:${copRiga}px;width:160px;"></div>` +
      `<div class="occ" id="rit-occ" style="left:${SX}px;top:${copRiga + 40}px;width:${L}px;${occPt(d, L)}">${esc(d.occhiello || 'KORE77 Insights')}</div>`;
    yT = copRiga + 110;
  }
  h += `<div class="col" style="left:${SX}px;top:${yT}px;width:${L}px;">` +
    `<div class="tit" id="cop-tit" style="width:${L}px;font-size:${titPt}px;text-align:${al};">${parole(String(titCop || '').toUpperCase())}</div>` +
    `<div class="txt" id="cop-sot" style="width:${L}px;font-size:${sotPt}px;margin-top:28px;${mo ? '' : 'text-wrap:pretty;'}">${mo ? esc(sot) : sotHtml(sot)}</div></div>`;
  clip('s-cop', 0, R.COP, h, '', 2);
  if (cop) {
    // attacco (2026-12-19): la foto c e gia nel primo fotogramma (chi scorre decide in un secondo e mezzo), sale di poco mentre il riquadro comincia a crescere
    tl.push(`tl.fromTo('#cop-ph', { opacity: 0.55, y: 18 }, { opacity: 1, y: 0, duration: 0.5, ease: 'power3.out' }, 0);`);
    tl.push(avvicina('cop-ph', PARTE, R.COP, 0));
    // profondita a piani (2026-12-19): il fondo sfocato si allontana piano e scivola al contrario della foto, i testi restano fermi
    tl.push(`tl.fromTo('#fondo-sf', { scale: 1.12, y: -30 }, { scale: 1, y: 30, duration: ${r2(R.DUR - ANELLO)}, ease: 'none' }, 0);`);
    tl.push(`tl.fromTo('#cop-ph-sf', { scale: 1.1 }, { scale: 1, duration: ${R.COP}, ease: 'none' }, 0);`);
  } else {
    tl.push(`tl.fromTo('#glow', { x: 0, y: 0 }, { x: 260, y: 520, duration: ${r2(R.DUR - ANELLO)}, ease: 'none' }, 0);`);
  }
  // gancio (occhiello) visibile dal primo fotogramma, titolo subito dopo: niente secondi vuoti in apertura
  tl.push(`tl.fromTo('#cop-riga', { scaleX: 0.3 }, { scaleX: 1, duration: 0.5, ease: 'power3.out' }, 0);`);
  tl.push(`tl.fromTo('#cop-occ', { opacity: 0.6, y: 8 }, { opacity: 1, y: 0, duration: 0.35, ease: 'power2.out' }, 0);`);
  tl.push(`tl.fromTo('#cop-tit .pi', { yPercent: 110 }, { yPercent: 0, duration: 0.6, ease: 'power3.out', stagger: 0.06 }, ${TITOLO});`);
  tl.push(`tl.fromTo('#cop-sot', { opacity: 0, y: 14 }, { opacity: 1, y: 0, duration: 0.6, ease: 'power2.out' }, ${TT ? 0.9 : 1.5});`);
  // TikTok senza scene (2026-12-26): il suono segue i testi che compaiono, se no resta un fondo sempre uguale fuori dai limiti
  const segna = (t, ease, dura) => { if (TT && !mo) EVENTI.push(...EV.ordina([{ t: EV.visto({ da: { opacity: 0 }, al: { opacity: 1, duration: dura || 0.6, ease }, t }), tipo: 'comparsa' }], 0, R.DUR)); };
  segna(0.9, 'power2.out');
  // misura il titolo vero per mettere il sottotitolo subito sotto (lo stesso calcolo a ogni fotogramma: nessuna casualita)
  tl.push(`tl.to('#s-cop .ph, #s-cop .riga, #s-cop .occ, #s-cop .col${mo ? ', #cop-mo-w' : ''}', { opacity: 0, y: -24, duration: ${mo ? 0.15 : 0.35}, ease: 'power2.in' }, ${r2(R.COP - (mo ? 0.2 : 0.4))});`);

  // barra di avanzamento dei 3 punti e logo piccolo in alto
  const BW = G.sx === FX ? FW : L;
  el.push(`<div id="s-barra" class="clip" data-start="${R.COP}" data-duration="${r2(R.C0 - R.COP)}" data-track-index="3" style="position:absolute;left:0;top:0;width:${W}px;height:${H}px;z-index:3;">` +
    [0, 1, 2].map(k => `<div class="barra" style="left:${SX + k * Math.round(BW / 3)}px;top:${G.barra}px;width:${Math.round(BW / 3) - 12}px;"><i id="b${k}"></i></div>`).join('') +
    (TT ? '' : `<img id="logo" src="assets/logo.png" alt="" style="position:absolute;left:${SX}px;top:${G.logo}px;width:220px;">`) + '</div>');
  if (!TT) tl.push(`tl.fromTo('#logo', { opacity: 0 }, { opacity: 1, duration: 0.5 }, ${R.COP});`);
  [0, 1, 2].forEach(k => tl.push(`tl.fromTo('#b${k}', { scaleX: 0 }, { scaleX: 1, duration: ${R.PUNTO}, ease: 'none' }, ${r2(R.COP + k * R.PUNTO)});`));

  // 2) i 3 punti
  const ENTRA = mo ? 0.05 : 0;   // con le scene: la nuova entra appena la vecchia e uscita, senza scritte sovrapposte e con un vuoto mai sopra 0,3 s (audit 2026-12-25)
  const PRIMA = mo || R.RAF ? 0 : 0.1;   // senza scene la chiusura parte mentre l ultima scheda esce: niente schermo vuoto; tagli, voce e musica restano ai loro tempi (audit 2026-12-25)
  punti.forEach((p, k) => {
    const TG = mo && mo.passaggio === 'corsa', arriva = TG && k > 0, corre = TG && k < 2;   // taglio veloce fra i punti (video/taglio.js)
    const a = R.COP + k * R.PUNTO - (arriva ? 0 : ENTRA), b = R.COP + (k + 1) * R.PUNTO, id = 'p' + k;
    const conFoto = scene ? p.f : null, ms = mo ? mo.punti[k] : null;
    let x = '';
    let y0;
    if (conFoto) {
      const mis = SENZA_FASCE() ? misuraRiquadro(conFoto, p.box, FW, G.fH) : { w: FW, h: G.fH };
      x += riquadroFoto(id + '-ph', conFoto, p.box, fotoX(mis.w), G.fTop, mis.w, mis.h, 20, true);
      y0 = G.fTesto - (G.fH - mis.h);   // il testo segue la foto
    } else if (ms) {
      x += `<div id="${id}-mo" class="mo-s" style="position:absolute;left:0;top:0;width:${W}px;height:${H}px;">${M.scena(id + '-m', ms, { x: SX, y: G.moTop, w: L, h: G.moH }, a, b - a, tl, false, { tema: d.modello, breve: d.durata === 'breve', eventi: EVENTI, scritta: M.scritte(mo)[k + 1], ...(TG ? M.inCorsa(k) : {}) })}</div>`;
      y0 = G.moTop + G.moH + 44;
    } else y0 = G.pTop;
    const nPt = conFoto ? 64 : G.num;
    x += `<div class="col" style="left:${SX}px;top:${y0}px;width:${L}px;${conFoto || ms ? '' : 'height:' + G.pAlt + 'px;justify-content:center;'}">${ms ? '' : `<div class="num" id="${id}-n" style="font-size:${nPt}px;margin-bottom:${conFoto ? 12 : 30}px;">0${k + 1}</div>`}`;
    let tPt = corpo(p.titolo, L, conFoto ? 50 : ms ? 56 : G.tit, 38, 0.68, conFoto || ms ? 2 : 3);
    const testo = breve(p.testo, TT ? 80 : 110);
    let xPt = corpo(testo, L, conFoto ? 38 : G.txt, 30, 0.53, conFoto ? 3 : 4);
    // sotto una scena i testi finiscono dentro la zona: scende prima il testo, mai sotto 40, poi il titolo
    const fine = () => y0 + righeVere(p.titolo, L, tPt, 't') * tPt * 1.21 + 22 + righeVere(testo, L, xPt, 'i') * xPt * 1.42;
    if (ms && G.giu) { while (xPt > 40 && fine() > G.giu) xPt -= 2; while (tPt > 46 && fine() > G.giu) tPt -= 2; }
    x += `<div class="tit" id="${id}-t" style="width:${L}px;font-size:${tPt}px;text-transform:none;">${parole(p.titolo)}</div>`;
    x += `<div class="txt" id="${id}-x" style="width:${L}px;font-size:${xPt}px;margin-top:22px;">${esc(testo)}</div></div>`;
    clip('s-' + id, a, b, TG ? TAGLIO.avvolgi(id, x, W, H) : x, '', 2);
    if (conFoto) {
      tl.push(`tl.fromTo('#${id}-ph', { opacity: 0, clipPath: 'inset(0 0 100% 0 round 20px)' }, { opacity: 1, clipPath: 'inset(0 0 0% 0 round 20px)', duration: 0.8, ease: 'power3.out' }, ${r2(a)});`);
      tl.push(avvicina(id + '-ph', PARTE, R.PUNTO, r2(a)));
      tl.push(`tl.fromTo('#${id}-ph-sf', { scale: 1.1 }, { scale: 1, duration: ${R.PUNTO}, ease: 'none' }, ${r2(a)});`);   // fondo del riquadro al contrario: profondita
    }
    if (!ms) tl.push(`tl.fromTo('#${id}-n', { opacity: 0, x: -30 }, { opacity: 1, x: 0, duration: 0.6, ease: 'power3.out' }, ${r2(a + 0.15)});`);
    segna(a + 0.15, 'power3.out'); segna(a + 0.7, 'power2.out');
    if (arriva) tl.push(...TAGLIO.entra(id, a)); else {   // in corsa titolo e testo sono gia a schermo al taglio
    tl.push(`tl.fromTo('#${id}-t .pi', { yPercent: 110 }, { yPercent: 0, duration: 0.6, ease: 'power3.out', stagger: 0.05 }, ${r2(a + (ms ? 0.1 : 0.35))});`);
    tl.push(`tl.fromTo('#${id}-x', { opacity: 0, y: 14 }, { opacity: 1, y: 0, duration: 0.6, ease: 'power2.out' }, ${r2(a + (ms ? 0.5 : TT ? 0.7 : 1.0))});`);
    }
    if (corre) tl.push(...TAGLIO.esce(id, b)); else
    tl.push(`tl.to('#s-${id} .ph, #s-${id} .col${ms ? ', #s-' + id + ' .mo-s' : ''}', { opacity: 0, y: -24, duration: ${ms ? 0.15 : k === 2 && PRIMA ? 0.22 : 0.35}, ease: 'power2.in' }, ${r2(b - (ms ? 0.2 : k === 2 && PRIMA ? 0.24 : 0.4))});`);
    if (ms && !arriva) tl.push(`tl.fromTo('#${id}-mo', { opacity: 0 }, { opacity: 1, duration: 0.12, ease: 'none' }, ${r2(a)});`);
  });

  // 2b) sequenza rapida (momento della squadra, 2026-12-20): le altre foto a tutto schermo, una per battito, prima della chiusura
  const altre = scene && R.RAF && Array.isArray(d.altre) ? d.altre.slice(0, 5) : [];
  altre.forEach((file, k) => {
    const f = preparaFoto(file, assets, 'altra-' + k), a = r2(R.COP + 3 * R.PUNTO + k * R.ALTRA), id = 'a' + k;
    clip('s-' + id, a, r2(a + R.ALTRA), riquadroFoto(id + '-ph', f, [0, 0, 1, 1], 0, 0, W, H, 0, false, G.giu ? FEED : null), '', 2);
    tl.push(`tl.fromTo('#${id}-ph', { opacity: ${k ? 0.6 : 0}, scale: 1.06 }, { opacity: 1, scale: 1, duration: 0.3, ease: 'power3.out' }, ${a});`);
    segna(a, 'power3.out', 0.3);   // ogni foto della sequenza compare: senza, il tratto resta muto e il suono si ferma
    tl.push(`tl.fromTo('#${id}-ph-z', { scale: 1 }, { scale: 1.05, duration: ${R.ALTRA}, ease: 'none' }, ${a});`);
  });

  // 3) chiusura
  const ca = r2(R.C0 - ENTRA - PRIMA), cb = R.FINE + 0.6;
  const ctPt = corpo(d.chiusuraTitolo, L, G.cTit, 48, 0.68, 4), cxPt = corpo(d.chiusuraTesto, L, 42, 30, 0.53, 3);
  let c = '';
  c += `<div class="col" style="left:${SX}px;top:${G.cTop}px;height:${G.cAlt}px;justify-content:center;width:${L}px;">` +
    `<div class="tit" id="c-t" style="width:${L}px;font-size:${ctPt}px;text-transform:none;">${parole(d.chiusuraTitolo)}</div>` +
    `<div class="txt" id="c-x" style="width:${L}px;font-size:${cxPt}px;margin-top:30px;">${esc(d.chiusuraTesto)}</div>` +
    // TikTok: sullo schermo non si tocca nulla, quindi niente pulsante, solo la scritta
    (TT ? `<div class="url" id="c-b" style="margin-top:56px;font-size:44px;">${profilo(d) ? 'SEGUI KORE77' : urlFinale(d).split('/')[0]}</div>` :
      `<div class="btn" id="c-b" style="width:640px;margin-top:56px;">${profilo(d) ? 'SEGUI KORE77' : 'LEGGI SU KORE77.COM'}</div>`) +
    (!TT && urlFinale(d) ? `<div class="url" id="c-u" style="margin-top:34px;">${urlFinale(d)}</div>` : '') + '</div>';
  clip('s-chiusura', ca, cb, c, '', 2);
  tl.push(`tl.fromTo('#c-t .pi', { yPercent: 110 }, { yPercent: 0, duration: 0.6, ease: 'power3.out', stagger: 0.05 }, ${r2(ca + (mo || PRIMA ? 0 : 0.1))});`);
  tl.push(`tl.fromTo('#c-x', { opacity: 0, y: 14 }, { opacity: 1, y: 0, duration: 0.6, ease: 'power2.out' }, ${r2(ca + PRIMA + 0.7)});`);
  tl.push(`tl.fromTo('#c-b', { opacity: 0, scale: 0.94 }, { opacity: 1, scale: 1, duration: 0.6, ease: 'back.out(1.6)' }, ${r2(ca + PRIMA + 1.1)});`);
  segna(ca + PRIMA + 0.7, 'power2.out'); segna(ca + PRIMA + 1.1, 'back.out(1.6)');
  if (!TT && urlFinale(d)) tl.push(`tl.fromTo('#c-u', { opacity: 0 }, { opacity: 1, duration: 0.5 }, ${r2(ca + PRIMA + 1.5)});`);

  finale(el, tl, T, R.FINE, R.DUR, R.BATTITO);
  if (ritorno) anello(el, tl, ritorno, !!cop);
  return { el, tl, dur: R.DUR, T, mostra: !!mo };
}

/**
 * Anello (2026-12-19): negli ultimi ANELLO secondi il velo del finale si apre sull apertura del reel (foto, riga e gancio nello stato del
 * primo fotogramma) e il fondo torna dov era all inizio: quando Instagram riparte da capo non c e stacco e il reel si riguarda.
 */
function anello(el, tl, ritorno, foto) {
  const a = r2(R.DUR - ANELLO);
  el.push(`<div id="s-rit" class="clip" data-start="${a}" data-duration="${ANELLO}" data-track-index="3" style="position:absolute;left:0;top:0;width:${W}px;height:${H}px;z-index:3;">${ritorno}</div>`);
  if (foto) tl.push(`tl.set('#rit-ph', { opacity: 0.55, y: 18 }, 0); tl.set('#rit-ph-sf', { scale: 1.1 }, 0); tl.set('#rit-ph-c', { scale: ${PARTE} }, 0);`);
  tl.push(`tl.set('#rit-riga', { scaleX: 0.3 }, 0); tl.set('#rit-occ', { opacity: 0.6, y: 8 }, 0);`);
  // il fondo torna dov era all inizio: la foto sfocata o, nel formato testo, l alone oro
  tl.push(foto ? `tl.to('#fondo-sf', { scale: 1.12, y: -30, duration: ${ANELLO}, ease: 'power1.inOut' }, ${a});` : `tl.to('#glow', { x: 0, y: 0, duration: ${ANELLO}, ease: 'power1.inOut' }, ${a});`);
  tl.push(`tl.to('#fine-velo', { opacity: 0, duration: ${ANELLO}, ease: 'power1.inOut' }, ${a});`);
}

/** Finale comune: velo avorio, cuore di KORE77 che batte due volte, dissolvenza. */
function finale(el, tl, T, fine, dur, battito, via) {   // via: secondo in cui il cuore esce (racconto: prima che torni l apertura)
  el.push(`<div id="s-fine" class="clip" data-start="${r2(fine)}" data-duration="${r2(dur - fine)}" data-track-index="4" style="position:absolute;left:0;top:0;width:${W}px;height:${H}px;z-index:4;">` +
    `<div id="fine-velo" class="fill" style="background:${T.finale};"></div>` +
    `<img id="cuore" src="assets/cuore.png" alt="" style="position:absolute;left:${(W - 300) / 2}px;top:${(H - 300) / 2 - 40}px;width:300px;">` + '</div>');
  tl.push(`tl.fromTo('#fine-velo', { opacity: 0 }, { opacity: 1, duration: 0.6, ease: 'power1.inOut' }, ${r2(fine)});`);
  tl.push(`tl.fromTo('#cuore', { opacity: 0, scale: 0.9 }, { opacity: 1, scale: 1, duration: 0.5, ease: 'power2.out' }, ${r2(fine + 0.4)});`);
  battitiCuore(fine, battito || 0).forEach(t => {
    tl.push(`tl.to('#cuore', { scale: 1.13, duration: 0.09, ease: 'power2.out' }, ${r2(t)}); tl.to('#cuore', { scale: 1, duration: 0.14, ease: 'power2.in' }, ${r2(t + 0.09)});`);
    tl.push(`tl.to('#cuore', { scale: 1.08, duration: 0.08, ease: 'power2.out' }, ${r2(t + 0.26)}); tl.to('#cuore', { scale: 1, duration: 0.16, ease: 'power2.in' }, ${r2(t + 0.34)});`);
  });
  tl.push(`tl.to('#cuore', { opacity: 0, duration: ${via ? 0.3 : 0.5} }, ${r2(via || dur - 0.6)});`);
}

/** Storia (13 s): foto inquadrata, occhiello, titolo, sottotitolo, LEGGI SU KORE77.COM (SEGUI KORE77 per i post del profilo), cuore.
 *  Fino al 2026-12-21 LINK IN BIO: la storia esce anche su Facebook, dove la pagina non ha la bio. */
function storia(d, assets) {
  const T = TEMI[d.modello] || TEMI.notte, L = 920;
  const cop = preparaFoto(d.foto, assets, 'copertina');
  const el = [], tl = [];
  el.push(`<div class="fill" style="background:${T.fondo};"></div>`);
  el.push(`<img class="fill" src="${cop.sfocata}" alt="" style="object-fit:cover;opacity:0.5;"><div class="fill" style="background:${T.velo};"></div>`);
  const titPt = corpo(String(d.titolo || '').toUpperCase(), L, 66, 46, 0.72, 4), sotPt = 40, altoTit = righeVere(String(d.titolo || '').toUpperCase(), L, titPt, 't') * titPt * 1.21, sot = accorcia(d.sottotitolo, L, 1550 - 250 - 136 - 26 - altoTit);   // sottotitolo a 40 px come nel reel, e almeno 40 px liberi sopra il pulsante (1590): se serve la foto si accorcia (audit, 2026-12-27)
  const altaFoto = Math.min(700, Math.floor(1550 - 250 - 136 - altoTit - 26 - (sot ? righeVere(uniti(sot), L, sotPt, 'i') : 0) * sotPt * 1.42));
  // riquadro con le proporzioni della foto, come nel reel: riga e testi la seguono e, con una foto bassa, il blocco scende verso il centro
  const mis = SENZA_FASCE() ? misuraRiquadro(cop, d.fotoBox, L, altaFoto) : { w: L, h: altaFoto }, yF = 250 + Math.round((altaFoto - mis.h) * 0.65), yB = yF + mis.h;
  let h = riquadroFoto('st-ph', cop, d.fotoBox, 80, yF, mis.w, mis.h, 20, true);
  h += `<div class="riga" id="st-riga" style="left:80px;top:${yB + 50}px;width:120px;"></div>`;
  h += `<div class="occ" id="st-occ" style="left:80px;top:${yB + 80}px;width:${L}px;${occPt(d, L)}">${esc(d.occhiello || 'KORE77 Insights')}</div>`;
  h += `<div class="col" style="left:80px;top:${yB + 136}px;width:${L}px;"><div class="tit" id="st-tit" style="width:${L}px;font-size:${titPt}px;">${parole(String(d.titolo || '').toUpperCase())}</div>` +
    `<div class="txt" id="st-sot" style="width:${L}px;font-size:${sotPt}px;margin-top:26px;text-wrap:pretty;">${sotHtml(sot)}</div></div>`;
  h += `<div class="btn" id="st-b" style="left:${(W - 640) / 2}px;top:1590px;width:640px;">${profilo(d) ? 'SEGUI KORE77' : 'LEGGI SU KORE77.COM'}</div>`;
  el.push(`<div id="s-st" class="clip" data-start="0" data-duration="${r2(S.FINE + 0.6)}" data-track-index="2" style="position:absolute;left:0;top:0;width:${W}px;height:${H}px;z-index:2;">${h}</div>`);
  tl.push(`tl.fromTo('#st-ph', { opacity: 0.55, y: 18 }, { opacity: 1, y: 0, duration: 0.5, ease: 'power3.out' }, 0);`);   // attacco: la foto c e dal primo fotogramma
  tl.push(avvicina('st-ph', PARTE_ST, S.FINE, 0));
  tl.push(`tl.fromTo('#st-ph-sf', { scale: 1.1 }, { scale: 1, duration: ${S.FINE}, ease: 'none' }, 0);`);   // profondita a piani, come nel reel
  tl.push(`tl.fromTo('#st-riga', { scaleX: 0.3 }, { scaleX: 1, duration: 0.5, ease: 'power3.out' }, 0);`);
  tl.push(`tl.fromTo('#st-occ', { opacity: 0.6, y: 8 }, { opacity: 1, y: 0, duration: 0.35 }, 0);`);
  tl.push(`tl.fromTo('#st-tit .pi', { yPercent: 110 }, { yPercent: 0, duration: 0.6, ease: 'power3.out', stagger: 0.06 }, ${TITOLO_ST});`);
  tl.push(`tl.fromTo('#st-sot', { opacity: 0, y: 14 }, { opacity: 1, y: 0, duration: 0.6 }, 1.8);`);
  tl.push(`tl.fromTo('#st-b', { opacity: 0, scale: 0.94 }, { opacity: 1, scale: 1, duration: 0.6, ease: 'back.out(1.6)' }, 4.6);`);
  finale(el, tl, T, S.FINE, S.DUR);
  return { el, tl, dur: S.DUR, T };
}

/** Musica: come video/storia.js (scegliMusica), copiata nel progetto con inizio e volume del suo .json. */
function musica(d, assets) {
  const { scegliMusica } = require('./storia.js');
  const m = scegliMusica(d);
  if (!m.file) return null;
  fs.copyFileSync(m.file, path.join(assets, 'musica.mp3'));
  return m;
}

function progetto(d, dir, tipo) {
  const assets = path.join(dir, 'assets');
  fs.mkdirSync(assets, { recursive: true });
  fs.copyFileSync(d.logo, path.join(assets, 'logo.png'));
  fs.copyFileSync(d.cuore, path.join(assets, 'cuore.png'));
  fs.copyFileSync(d.gsap || require.resolve('gsap/dist/gsap.min.js'), path.join(assets, 'gsap.min.js'));
  const m = musica(d, assets);
  const da = tipo === 'storia' ? (m ? m.da : 0) : ritmo(m, tipo !== 'storia' && d.racconto ? 'racconto' : d.durata, Array.isArray(d.scene) && Array.isArray(d.altre) ? d.altre.length : 0);   // il reel taglia sul battito: tempi calcolati prima del montaggio
  EVENTI = [];
  const v = tipo === 'storia' ? (d.racconto ? RA.storia(d, { W, H, T: TEMI.avorio }) : storia(d, assets)) : reel(d, assets);
  v.tempi = v.tempi || (tipo === 'storia' ? tempiStoria() : tempiReel());
  if (TT && EVENTI.length) v.tempi.eventi = EVENTI.slice().sort((x, y) => x.t - y.t);
  const audio = m ? `<audio id="musica" class="clip" src="assets/musica.mp3" data-start="0" data-duration="${v.dur}" data-media-start="${da}" data-track-index="9" data-volume="${r2(Math.min(1, m.volume * 0.9))}" data-fade-in="0.6" data-fade-out="1.5"></audio>` : '';
  const html = `<!doctype html>
<html lang="it">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=${W}, height=${H}">
<script src="assets/gsap.min.js"></script>
<style>${css(v.T)}${d.racconto ? M.font(assets) + RA.css : d.mostra ? M.font(assets) + M.css(d.modello) + '.txt,.tit{text-wrap:balance}' + (d.mostra.pieno ? PI.css(M) : '') : ''}</style>
</head>
<body>
<div id="root" data-composition-id="main" data-start="0" data-duration="${v.dur}" data-width="${W}" data-height="${H}" data-fps="${FPS}">
${v.el.join('\n')}
${audio}
</div>
<script>
var tl = gsap.timeline({ paused: true });
${v.tl.join('\n')}
window.__timelines = window.__timelines || {};
window.__timelines["main"] = tl;
tl.seek(0);
</script>
</body>
</html>
`;
  fs.writeFileSync(path.join(dir, 'index.html'), html, 'utf8');
  fs.writeFileSync(path.join(dir, 'package.json'), JSON.stringify({ name: 'kore77-video', private: true, type: 'module' }, null, 2));
  return v;
}

function main() {
  const [datiFile, dir, uscita, tipo] = process.argv.slice(2);
  if (!datiFile || !dir || !uscita) { console.error('uso: node video/hf-reel.js dati.json cartella-progetto uscita.mp4 [reel|storia]'); process.exit(2); }
  const d = JSON.parse(fs.readFileSync(datiFile, 'utf8'));
  // reel45: lo stesso reel in 4:5 per LinkedIn
  if (tipo === 'reel45') { G = GEO.reel45; H = G.H; }
  if (tipo === 'tiktok') { G = GEO.tiktok; H = G.H; TT = true; d.modello = 'notte'; }   // solo quando il workflow lo chiede (dati con tiktok). Sempre scuro (2026-12-25): la descrizione di TikTok e bianca, sul chiaro non si legge
  if (tipo === 'storia' && !(/^collaudo-/.test(String(d.id || '')) && d.racconto && d.racconto.storia)) delete d.racconto;   // il racconto e solo del reel: la storia resta quella del carosello, identica
  if ((tipo || 'reel') === 'reel' || tipo === 'reel45' || tipo === 'tiktok') {
    if (d.scene && !(Array.isArray(d.scene) && d.scene.length === 3 && d.scene.every(s => s && s.file && fs.existsSync(s.file)))) delete d.scene;
    // una sola foto per le 3 scene: sembrano lo stesso fotogramma ripetuto, meglio i 3 punti (2026-12-11)
    if (d.scene && new Set(d.scene.map(s => s.file)).size < 2) delete d.scene;
    // sequenza rapida: solo con le scene e con almeno 2 foto che ci sono davvero
    if (d.altre) { d.altre = d.scene && Array.isArray(d.altre) ? d.altre.filter(f => typeof f === 'string' && fs.existsSync(f)).slice(0, 5) : []; if (d.altre.length < 2) delete d.altre; }
    const fermati = ko => { const x = TAGLIO.ferma(d.mostra, ko); if (x) throw new Error(x); };
    fermati(d.scene ? ['ci sono le foto'] : []);
    if (d.mostra) { const ko = M.controlla(d, true), oltre = [d.mostra.copertina].concat(d.mostra.punti).reduce((l, s) => l.concat(M.limitiReel(s, d.durata === 'breve')), []); if (!ko.length && oltre.length) console.log('scene oltre i limiti dei reel, montate lo stesso: ' + oltre.join('; ')); fermati(ko); if (ko.length) { console.log('scene mostra scartate, reel di sempre: ' + ko.join('; ')); delete d.mostra; } }
    if (d.mostra && d.mostra.pieno) { const ko = d.scene ? ['ci sono le foto'] : PI.controlla(d, M); fermati(ko); if (ko.length) { console.log('fondi pieni scartati, scene di sempre: ' + ko.join('; ')); delete d.mostra.pieno; } }
    if (d.racconto) { const x = RA.conTesti(d), ko = d.scene ? ['ci sono le foto'] : RA.controlla(x); if (ko.length) { console.log('racconto scartato: ' + ko.join('; ')); delete d.racconto; } else Object.assign(d, x); }
    TTM = TT && (!!d.mostra || !!d.racconto) && !d.scene;
    const p = (Array.isArray(d.punti) ? d.punti : []).filter(x => x && x.titolo);
    if (!d.scene && p.length < 3) throw new Error('per il reel servono i 3 punti del carosello');
  }
  fs.rmSync(dir, { recursive: true, force: true });
  fs.mkdirSync(dir, { recursive: true });
  const v = progetto(d, dir, tipo === 'storia' ? 'storia' : 'reel');
  process.env.HYPERFRAMES_NO_TELEMETRY = '1'; process.env.DO_NOT_TRACK = '1';   // niente dati d uso a HeyGen
  const hf = process.env.HYPERFRAMES_BIN ? [process.env.HYPERFRAMES_BIN] : ['npx', '--no-install', 'hyperframes'];
  execFileSync(hf[0], hf.slice(1).concat(['render', dir, '-o', path.resolve(uscita), '--fps', String(FPS), '--quality', 'delivery', '--quiet']), { stdio: 'inherit', shell: process.platform === 'win32' });
  fs.writeFileSync(path.resolve(uscita).replace(/\.mp4$/i, '') + '.tempi.json', JSON.stringify(v.tempi));   // per video/rifinitura.js
  if ((tipo || 'reel') === 'reel') scriviCopertina(path.dirname(path.resolve(uscita)), d.racconto ? RA.copertinaMs(R) : copertinaMs(!!v.mostra));
  console.log('ok', uscita, tipo || 'reel', d.formato || 'standard', v.dur + ' s', R.BATTITO ? 'sul battito (' + r2(60 / R.BATTITO) + ' bpm)' : '');
}

if (require.main === module) main();
module.exports = { copertinaMs, scriviCopertina, GEO, FEED, FASCIA, formatoProva: f => { G = GEO[f]; H = G.H; TT = f === 'tiktok'; ritmo(null, 'racconto', 0); }, attivaTiktok: (v, conScene) => { TT = !!v; TTM = TT && !!conScene; G = v ? GEO.tiktok : GEO.reel; H = G.H; }, urlFinale, inquadra, box, boxDaZoom, corpo, breve, progetto, TEMI, R, S, css, parole, finale, musica, esc, W, H, FPS, ritmo, battitiCuore, tempiReel };
