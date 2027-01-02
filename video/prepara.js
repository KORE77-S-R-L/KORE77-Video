/**
 * Workflow storia-video: controlla i dati mandati da K-Hub (repository_dispatch) o scritti a mano (workflow_dispatch),
 * scarica la foto dell articolo e i loghi dal sito, trova i font installati e scrive lavoro/dati.json per video/storia.js.
 * Accetta solo testi brevi e foto delle copertine di kore77.com: i dati arrivano da fuori, nessun comando viene da loro.
 *
 * Regia (dal 2026-12-09): il reel e la storia possono diventare
 *  - un video del sito: scaletta fissa in video/scalette/*.json con "slug" uguale all id (scritta a mano, vince sempre), oppure
 *    regia.formato "sito" di Claude con le scene scelte SOLO tra le chiavi di video/scene-sito.json (mai indirizzi o selettori);
 *    scrive lavoro/scaletta.json e l output sito=true (il workflow riprende kore77.com e monta con video/sito-montaggio.js);
 *  - un racconto per immagini: regia.formato "foto", 3 scene con una foto dell articolo (solo immagini di kore77.com),
 *    il punto da inquadrare, lo zoom, il movimento e i testi; storia.js le monta al posto dei 3 punti del reel.
 */
'use strict';
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');
const SCENE = require('./scene'), PIENO = require('./pieno.js');
const TAGLIO = require('./taglio.js');   // taglio veloce fra i punti
const RACCONTO = require('./racconto/index.js');
const SCRITTA = require('./scritta.js');   // scritta della voce clonata, campo scritta_ai
// testi e dati delle scene: niente caratteri di controllo, lunghezze e profondita limitate
const pulisciDati = (v, max = 60) => typeof v === 'string' ? v.replace(/[\u0000-\u001f\u007f]/g, ' ').substring(0, max) : typeof v === 'number' || typeof v === 'boolean' ? v : Array.isArray(v) ? v.slice(0, 12).map(x => pulisciDati(x, max)) : v && typeof v === 'object' ? Object.keys(v).slice(0, 14).reduce((o, k) => { o[k] = pulisciDati(v[k], max); return o; }, {}) : '';

// copertine di kore77.com o foto di Pixabay copiate da K-Hub su Drive (indirizzo pubblico lh3, K-Hub - Social Foto.gs),
// oppure foto libere di questo repository (video/foto, fonte e licenza in FONTI.md) al commit intero: il contenuto non puo cambiare
const FOTO_REPO_RE = /^https:\/\/raw\.githubusercontent\.com\/KORE77-S-R-L\/KORE77-Video\/[0-9a-f]{40}\/video\/foto\/[a-z0-9-]{1,80}\.jpg$/;
const FOTO_RE = /^https:\/\/(www\.kore77\.com\/images\/blog\/covers\/[A-Za-z0-9_-]+-og\.jpg|lh3\.googleusercontent\.com\/d\/[A-Za-z0-9_-]{20,80})$/;
const fotoOk = u => FOTO_RE.test(u) || FOTO_REPO_RE.test(u);
const LOGO = 'https://www.kore77.com/images/KORE77_footer.png';
const CUORE = 'https://www.kore77.com/images/KORE77_logo.png';
const MODELLI = ['notte', 'avorio', 'editoriale'];
const IMG_RE = /^https:\/\/www\.kore77\.com\/images\/blog\/(covers\/[A-Za-z0-9_-]+-og\.jpg|[0-9]+-[0-9]+\.webp)$/;
const MOVIMENTI = ['avvicina', 'allontana', 'scorri'];
const num = (v, m, M, d) => { v = Number(v); return Number.isFinite(v) ? Math.max(m, Math.min(M, v)) : d; };

/** Slug dell articolo dall id del carosello: --rAAAAMM e un carosello nuovo di un articolo aggiornato (K-Hub - Sito Articoli.gs). */
const slugArticolo = id => String(id).replace(/--r\d{6}$/, '');

/** Scaletta fissa del repo per questo articolo (campo "slug"), o null. */
function scalettaFissa(id) {
  const dir = path.join(__dirname, 'scalette');
  let el = [];
  try { el = fs.readdirSync(dir).filter(n => /\.json$/.test(n)); } catch (e) { el = []; }
  for (const n of el) {
    try { const j = JSON.parse(fs.readFileSync(path.join(dir, n), 'utf8')); if (j && j.slug === slugArticolo(id)) return j; } catch (e) { console.log('scaletta ' + n + ' non leggibile: ' + e.message); }
  }
  return null;
}

/** Scaletta del video del sito dalla regia di Claude: solo chiavi del catalogo, testi tagliati. Null se la regia non regge. */
function scalettaRegia(id, r, d) {
  const cat = JSON.parse(fs.readFileSync(path.join(__dirname, 'scene-sito.json'), 'utf8')).scene;
  const articolo = 'https://www.kore77.com/insights/' + slugArticolo(id) + '/';
  const chiavi = (Array.isArray(r.scene) ? r.scene : []).filter((k, i, a) => typeof k === 'string' && cat[k] && a.indexOf(k) === i).slice(0, 6);
  if (chiavi.length < 3) return null;
  const did = Array.isArray(r.didascalie) ? r.didascalie : [];
  const punti = (Array.isArray(r.punti) ? r.punti : []).slice(0, 3).map(p => ({ titolo: corto(p && p.titolo, 45), testo: corto(p && p.testo, 90) })).filter(p => p.titolo);
  if (punti.length !== 3) return null;
  const scena = (k, fmt) => { const s = JSON.parse(JSON.stringify(cat[k][fmt])); s.url = s.url.replace('{articolo}', articolo); return s; };
  const resto = chiavi.filter(k => k !== 'home');
  while (resto.length < 3) resto.push(resto.indexOf('articolo') < 0 ? 'articolo' : 'digital-core-check');
  return {
    id, slug: id, musica: d.musica || '', lingua: 'it', articolo, modello: d.modello,
    formati: {
      desktop: chiavi.map(k => scena(k, 'desktop')),
      telefono: ['home', resto[0], resto[1], resto[resto.length - 1]].map(k => scena(k, 'telefono'))
    },
    testi: {
      titolo: corto(r.titolo, 40) || corto(d.titolo, 40),
      sottotitolo: corto(r.sottotitolo, 90),
      didascalie: chiavi.map((k, i) => Object.assign({ titolo: corto(did[i] && did[i].titolo, 40), testo: corto(did[i] && did[i].testo, 90) }, cat[k].zoom ? { zoom: cat[k].zoom } : {})),
      telefono: { titolo: corto(r.telefono && r.telefono.titolo, 40) || 'Anche dal telefono', testo: corto(r.telefono && r.telefono.testo, 90) },
      punti,
      chiusura: corto(r.chiusura, 60) || 'Leggete l articolo su kore77.com'
    }
  };
}

/**
 * Indirizzo di un sito cliente ammesso nella ripresa: https, host con un punto, niente credenziali, porte, indirizzi IP o kore77.com.
 * K-Hub lo manda solo se compare tra i link dell articolo; qui si ricontrolla la forma.
 */
function sitoCliente(u) {
  try {
    const x = new URL(String(u || ''));
    if (x.protocol !== 'https:' || x.username || x.password || x.port || !/^[a-z0-9-]+(\.[a-z0-9-]+)+$/i.test(x.hostname)) return null;
    if (/(^|\.)kore77\.com$/i.test(x.hostname) || /^[0-9.]+$/.test(x.hostname) || /localhost/i.test(x.hostname)) return null;
    return x;
  } catch (e) { return null; }
}

/**
 * Scaletta del formato cliente (2026-12-09): il sito del cliente linkato nell articolo, solo guardato (pause e scorrimenti, mai clic),
 * home ed eventualmente una seconda pagina dello stesso sito, poi l articolo su kore77.com. Telefono: tre tratti del sito del cliente
 * (aggancio e 3 punti) e l articolo nella chiusura. Null se la regia non regge.
 */
function scalettaCliente(id, r, d) {
  const home = sitoCliente(r.url);
  if (!home) return null;
  // stesso criterio di K-Hub (_igvRegia_): seconda pagina diversa dalla home anche a meno della barra finale
  const senzaBarra = u => u.replace(/\/+$/, '');
  const pag = sitoCliente(r.pagina), seconda = pag && pag.hostname === home.hostname && senzaBarra(pag.href) !== senzaBarra(home.href) ? pag.href : '';
  const punti = (Array.isArray(r.punti) ? r.punti : []).slice(0, 3).map(p => ({ titolo: corto(p && p.titolo, 45), testo: corto(p && p.testo, 90) })).filter(p => p.titolo);
  if (punti.length !== 3) return null;
  const cat = JSON.parse(fs.readFileSync(path.join(__dirname, 'scene-sito.json'), 'utf8')).scene;
  const articolo = 'https://www.kore77.com/insights/' + slugArticolo(id) + '/';
  const art = fmt => { const s = JSON.parse(JSON.stringify(cat.articolo[fmt])); s.url = articolo; return s; };
  const desktop = [{ url: home.href, passi: [{ pausa: 1.5 }, { scorri: 800, s: 3 }, { pausa: 1 }, { scorri: 1700, s: 3 }, { pausa: 1.5 }] }];
  if (seconda) desktop.push({ url: seconda, passi: [{ pausa: 1.5 }, { scorri: 700, s: 3 }, { pausa: 1.5 }] });
  desktop.push(art('desktop'));
  const tratto = (u, da, a) => ({ url: u, passi: (da ? [{ scorri: da, s: 0.04 }] : []).concat([{ pausa: 1.5 }, { scorri: a, s: 3.2 }, { pausa: 2 }]) });
  const did = Array.isArray(r.didascalie) ? r.didascalie : [];
  return {
    id, slug: id, musica: d.musica || '', lingua: 'it', articolo, modello: d.modello, domini: [home.hostname],
    formati: {
      desktop,
      telefono: [
        { url: home.href, passi: [{ pausa: 2 }, { scorri: 700, s: 3 }, { pausa: 1.5 }, { scorri: 1500, s: 3 }, { pausa: 2 }] },
        seconda ? tratto(seconda, 0, 900) : tratto(home.href, 1700, 2500),
        tratto(home.href, seconda ? 1700 : 2700, seconda ? 2500 : 3500),
        art('telefono')
      ]
    },
    testi: {
      titolo: corto(r.titolo, 40) || corto(d.titolo, 40),
      sottotitolo: corto(r.sottotitolo, 90),
      didascalie: desktop.map((s, i) => ({ titolo: corto(did[i] && did[i].titolo, 40) || (i === desktop.length - 1 ? 'Il progetto su kore77.com' : ''), testo: corto(did[i] && did[i].testo, 90) })),
      telefono: { titolo: corto(r.telefono && r.telefono.titolo, 40) || 'Anche dal telefono', testo: corto(r.telefono && r.telefono.testo, 90) },
      punti,
      chiusura: corto(r.chiusura, 60) || 'Il progetto su kore77.com'
    }
  };
}

/**
 * Voce di Dino nel reel (2026-12-22, video/voce.py): K-Hub manda voce = { testi: [5 frasi: copertina, 3 punti, chiusura],
 * testi_tt: [5 frasi brevi per TikTok, facoltative], diz: [[parola, grafia]] e varianti: { parola: [trascrizioni] } confermate da
 * Dino con la taratura (facoltativi, controllati in voce.py) } solo con l interruttore acceso. Qui si accettano solo 5 frasi brevi di testo
 * (al massimo 16 parole, 8 per TikTok); altrimenti niente voce e il reel resta solo musica, come oggi. Null se non c e voce.
 */
const metodoOk = v => v.metodo === undefined || v.metodo === null || v.metodo === 5;
const cadenza = v => (v.cadenza === undefined || v.cadenza === null) && (v.forza === undefined || v.forza === null) ? 0 : require('./adattamento.js').parti(v);   // 30/12: adattamento della voce nuova, parti da ritirare; NaN = non valido
function voceDati(d) {
  const v = d && typeof d.voce === 'object' && d.voce ? d.voce : null;
  if (!v) return null;
  const frasi = (a, maxParole) => {
    const x = (Array.isArray(a) ? a : []).map(t => corto(t, 140));
    return x.length === 5 && x.every(t => t && t.split(' ').length <= maxParole) ? x : null;
  };
  const testi = frasi(v.testi, 16);
  if (SCRITTA.problema(d.scritta_ai)) return null;   // mai la voce clonata senza la scritta chiesta: il motivo lo da voceMotivo
  if (!metodoOk(v) || Number.isNaN(cadenza(v))) return null;
  if (!testi) { console.log('voce: servono 5 frasi brevi, reel solo musica (' + voceMotivo(d) + ')'); return null; }
  const out = { testi, testiTt: frasi(v.testi_tt || v.testiTt, 8) || [] };
  if (v.metodo === 5) out.metodo = 5;   // voce nuova (29/12, video/voce5.py): senza il campo la voce resta quella di prima
  if (cadenza(v)) out.cadenza = cadenza(v);
  if (d.scritta_ai) out.scritta_ai = d.scritta_ai;   // 2026-12-27: la mette video/scritta.js sui file con la voce; senza il campo voce.json resta quello di prima
  // dizionario e varianti confermati in K-Hub (2026-12-23): passano come testo corto, il formato lo controlla voce.py
  if (Array.isArray(v.diz)) out.diz = v.diz.slice(0, 300).filter(x => Array.isArray(x) && x.length === 2).map(x => [corto(x[0], 40), corto(x[1], 40)]);
  // conferme a mano di Dino (24/12): parole di diz che vincono anche sulle scelte fisse di voce.py
  if (Array.isArray(v.dino)) out.dino = v.dino.slice(0, 300).map(x => corto(x, 40)).filter(Boolean);
  if (v.varianti && typeof v.varianti === 'object' && !Array.isArray(v.varianti)) {
    out.varianti = {};
    Object.keys(v.varianti).slice(0, 300).forEach(k => { if (Array.isArray(v.varianti[k])) out.varianti[corto(k, 40)] = v.varianti[k].slice(0, 12).map(x => corto(x, 40)); });
  }
  return out;
}

/**
 * Perche la voce chiesta da K-Hub non parte (audit 2026-12-24, blocchi silenziosi): '' se la voce non e chiesta o i testi vanno bene.
 * Con un motivo prepara.js scrive voce.json { esito: 'paracadute', motivo } nell artefatto, cosi K-Hub avvisa Dino come per ogni
 * altro paracadute invece di pubblicare il reel solo musica in silenzio. Il motivo non contiene mai i testi.
 */
/** La voce di Dino parte solo con la consegna privata (2026-12-27, audit): senza, i video finirebbero in un artefatto che chiunque puo scaricare. */
function voceSenzaConsegna(d) { return d && typeof d.voce === 'object' && d.voce && d.consegna === undefined ? 'voce solo con la consegna privata' : ''; }
function voceMotivo(d) {
  const v = d && typeof d.voce === 'object' && d.voce ? d.voce : null;
  if (!v) return '';
  if (!metodoOk(v)) return 'metodo della voce sconosciuto';
  if (Number.isNaN(cadenza(v))) return 'adattamento della voce non valido';
  const x = (Array.isArray(v.testi) ? v.testi : []).map(t => corto(t, 140));
  if (x.length !== 5 || !x.every(Boolean)) return 'frasi della voce non valide (' + x.length + ' invece di 5)';
  const lunghe = x.filter(t => t.split(' ').length > 16).length;
  return lunghe ? 'frasi troppo lunghe (' + lunghe + ' oltre 16 parole)' : SCRITTA.problema(d.scritta_ai);
}

function errore(msg) { console.error('::error::' + msg); process.exit(1); }
/** Testi del reel: tagliati invece di fermare il workflow, cosi un testo lungo non fa perdere la storia. */
function corto(v, max) { return String(v === undefined || v === null ? '' : v).replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().substring(0, max); }
function testo(v, max, nome) {
  const s = String(v === undefined || v === null ? '' : v).replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim();
  if (s.length > max) errore(nome + ' troppo lungo (' + s.length + ' caratteri, massimo ' + max + ')');
  return s;
}
async function scarica(url, file) {
  const repo = FOTO_REPO_RE.test(url), leggi = () => fetch(url, { redirect: repo ? 'error' : 'follow' });   // dal repository mai un rinvio a un altro sito
  let r = await leggi();
  for (let i = 1; repo && i <= 3 && (r.status === 429 || r.status >= 500); i++) { await new Promise(ok => setTimeout(ok, i * 10000)); r = await leggi(); }   // GitHub limita gli indirizzi condivisi
  if (!r.ok) errore('download non riuscito: ' + url + ' (HTTP ' + r.status + ')');
  const b = Buffer.from(await r.arrayBuffer());
  if (b.length < 1000 || b.length > 15 * 1024 * 1024) errore('file inatteso da ' + url + ' (' + b.length + ' byte)');
  fs.writeFileSync(file, b);
}
function font(nome) {
  const f = execFileSync('fc-match', ['-f', '%{file}', nome], { encoding: 'utf8' }).trim();
  const famiglia = nome.split(':')[0].toLowerCase();
  if (!f || path.basename(f).toLowerCase().indexOf(famiglia) < 0) errore('font ' + nome + ' non installato (trovato ' + f + ')');
  return f;
}

/**
 * Dati dall evento di GitHub (2026-12-22): nel repository pubblico KORE77-Video il workflow non li passa piu come variabili
 * d ambiente, che GitHub stampa nel log visibile a tutti (testi non ancora pubblicati, regia, indirizzi). Si leggono dal file
 * dell evento: workflow_dispatch (inputs.dati) o repository_dispatch (client_payload).
 */
function datiEvento() {
  try {
    const ev = JSON.parse(fs.readFileSync(process.env.GITHUB_EVENT_PATH || '', 'utf8'));
    if (ev && ev.client_payload && typeof ev.client_payload === 'object' && Object.keys(ev.client_payload).length) return JSON.stringify(ev.client_payload);
    if (ev && ev.inputs && typeof ev.inputs.dati === 'string') return ev.inputs.dati;
  } catch (e) { /* nessun evento: dati vuoti */ }
  return '{}';
}
/** Nasconde nel log di GitHub (::add-mask::) gli indirizzi che non devono comparire: foto su Drive, siti dei clienti, altre immagini. */
function mascheraSensibili(d) {
  if (!process.env.GITHUB_ACTIONS) return;
  const r = d && typeof d.regia === 'object' && d.regia ? d.regia : {}, v = [];
  const add = u => { if (typeof u === 'string' && u.length > 3 && !/\s/.test(u)) v.push(u); };
  if (!/^https:\/\/www\.kore77\.com\//.test(String(d.foto || ''))) add(d.foto);
  [r.url, r.seconda].forEach(u => { add(u); try { add(new URL(u).hostname); add(new URL(u).hostname.replace(/^www\./, '')); } catch (e) { /* non e un indirizzo */ } });
  (Array.isArray(r.scene) ? r.scene : []).forEach(s => add(s && s.immagine));
  (Array.isArray(r.altre) ? r.altre : []).forEach(add);
  v.forEach(x => console.log('::add-mask::' + x));
}

async function main() {
  let d;
  try { d = JSON.parse(process.env.PAYLOAD && process.env.PAYLOAD !== 'null' && process.env.PAYLOAD !== '{}' ? process.env.PAYLOAD : (process.env.INPUT || datiEvento())); }
  catch (e) { errore('dati non leggibili: ' + e.message); }
  if (!d || typeof d !== 'object') errore('dati mancanti');
  mascheraSensibili(d);
  const id = String(d.id || '');
  if (!/^[a-z0-9-]{1,120}$/.test(id)) errore('id non valido');
  const foto = String(d.foto || '');
  // senza foto (2026-12-11): ammesso solo per il reel solo testo, la storia resta l immagine di K-Hub
  const senzaFoto = !foto && d.solo === 'reel' && d.regia && d.regia.formato === 'testo';
  if (!senzaFoto && !fotoOk(foto)) errore('foto non valida: solo le copertine di kore77.com, le foto di K-Hub su Drive o quelle di video/foto');
  const mov = Number(d.movimento);
  const dati = {
    id,
    occhiello: testo(d.occhiello, 60, 'occhiello'),
    titolo: testo(d.titolo, 140, 'titolo'),
    sottotitolo: testo(d.sottotitolo, 260, 'sottotitolo'),
    modello: MODELLI.indexOf(d.modello) >= 0 ? d.modello : 'notte',
    movimento: Number.isInteger(mov) && mov >= 0 && mov < 5 ? mov : 0,
    musica: d.musica === false ? false : (typeof d.musica === 'string' && /^[a-z0-9-]+\.mp3$/.test(d.musica) ? d.musica : ''),
    spessore: 0,
    durata: d.durata === 'breve' ? 'breve' : 'standard'   // reel breve (circa 20 s) scelto da K-Hub dai tempi di visione (2026-12-19)
  };
  if (!dati.titolo) errore('titolo mancante');
  // reel (facoltativo): i 3 punti e la chiusura del carosello; senza, si monta solo la storia
  const punti = (Array.isArray(d.punti) ? d.punti : []).slice(0, 3).map(p => ({ titolo: corto(p && p.titolo, 80), testo: corto(p && p.testo, 300) })).filter(p => p.titolo);
  const reel = punti.length === 3;
  if (reel) { dati.punti = punti; dati.chiusuraTitolo = corto(d.chiusuraTitolo, 80); dati.chiusuraTesto = corto(d.chiusuraTesto, 200); }
  // TikTok (2026-12-22): versione in piu del reel solo se K-Hub la chiede, con il gancio scritto per TikTok; senza, dati.json identico
  const tiktok = reel && d.tiktok === true;
  if (tiktok) { dati.tiktok = true; const g = corto(d.gancio, 90); if (g) dati.gancio = g; }
  // solo il reel: la storia e gia nella cartella del carosello (K-Hub la tiene), si monta solo il reel
  const soloReel = reel && d.solo === 'reel';
  if (senzaFoto && !reel) errore('senza foto si monta solo il reel solo testo, che vuole i 3 punti');
  const lavoro = path.resolve('lavoro');
  fs.mkdirSync(lavoro, { recursive: true });
  // regia: video del sito (scaletta fissa del repo o scelta di Claude dal catalogo) o racconto per immagini
  let scaletta = scalettaFissa(id), ripiego = '';
  // reel a racconto (2026-12-25, video/racconto): si controlla prima, perche se regge la regia non serve e se non regge il reel resta quello di
  // sempre, con la sua regia e la sua voce. I suoi testi stanno in racconto.testi: titolo e punti del carosello restano per la storia
  let racconto = null, koRacconto = [];
  if (!scaletta && reel && d.racconto && typeof d.racconto === 'object') {
    try { racconto = pulisciDati(d.racconto); if (d.racconto.testi) racconto.testi = pulisciDati(d.racconto.testi, 200);   // titolo e testi arrivano a 72: mai tagliati, se sono lunghi li boccia il controllo
      if (!/^collaudo-/.test(String(d.id || ''))) delete racconto.continuo;   // ripresa continua: solo nei collaudi, finche non e approvata un campo arrivato da K-Hub si ignora
      koRacconto = RACCONTO.controlla(RACCONTO.conTesti(Object.assign({}, dati, { racconto }))); } catch (e) { koRacconto = ['controllo del racconto non riuscito']; }
    if (koRacconto.length) racconto = null;
  }
  const regia = !racconto && d.regia && typeof d.regia === 'object' ? d.regia : {};
  if (!scaletta && regia.formato === 'sito') { scaletta = scalettaRegia(id, regia, dati); if (!scaletta) ripiego = 'regia del sito incompleta: formato standard'; }
  if (!scaletta && regia.formato === 'cliente') { scaletta = scalettaCliente(id, regia, dati); if (!scaletta) ripiego = 'regia del sito cliente incompleta: formato standard'; }
  if (scaletta) fs.writeFileSync(path.join(lavoro, 'scaletta.json'), JSON.stringify(scaletta, null, 2));
  // ripiego della regia (audit 2026-12-24): regia.json nell artefatto, K-Hub lo legge e lo segnala invece di non saperlo
  if (ripiego) { console.log(ripiego); fs.writeFileSync('regia.json', JSON.stringify({ esito: 'ripiego', formato: regia.formato, motivo: ripiego })); }
  if (!scaletta && regia.formato === 'foto' && reel) {
    const sc = (Array.isArray(regia.scene) ? regia.scene : []).slice(0, 3);
    if (sc.length === 3 && sc.every(s => s && IMG_RE.test(String(s.immagine || '')) && corto(s.titolo, 45))) {
      const scaricate = {};
      for (const s of sc) {
        if (!scaricate[s.immagine]) { scaricate[s.immagine] = path.join(lavoro, 'scena-' + Object.keys(scaricate).length + (/\.webp$/.test(s.immagine) ? '.webp' : '.jpg')); await scarica(s.immagine, scaricate[s.immagine]); }
      }
      dati.scene = sc.map(s => ({ file: scaricate[s.immagine], x: num(s.x, 0, 1, 0.5), y: num(s.y, 0, 1, 0.5), zoom: num(s.zoom, 1, 2.5, 1.4),
        movimento: MOVIMENTI.indexOf(s.movimento) >= 0 ? s.movimento : 'avvicina', titolo: corto(s.titolo, 45), testo: corto(s.testo, 140) }));
      // sequenza rapida di un momento della squadra (2026-12-20): da 2 a 5 altre foto dell articolo dopo le 3 scene
      const altre = (Array.isArray(regia.altre) ? regia.altre : []).filter((u, i, a) => typeof u === 'string' && IMG_RE.test(u) && a.indexOf(u) === i && !scaricate[u]).slice(0, 5);
      if (altre.length >= 2) {
        try {
          const file = [];
          for (const [k, u] of altre.entries()) { const f = path.join(lavoro, 'altra-' + k + (/\.webp$/.test(u) ? '.webp' : '.jpg')); await scarica(u, f); file.push(f); }
          dati.altre = file;
        } catch (eA) { console.log('altre foto non scaricate, reel con le 3 scene: ' + eA.message); }
      }
    } else console.log('regia delle foto incompleta: reel con i 3 punti');
  }
  // formato testo (2026-12-11): solo parole animate, video/hf-reel.js
  if (!scaletta && !dati.scene && regia.formato === 'testo' && reel) dati.formato = 'testo';
  // scene che mostrano l esempio (2026-12-25, video/scene): solo dati, testi ripuliti e controllati; se non reggono il reel resta quello di sempre
  const fermati = ko => { const x = TAGLIO.ferma(d.mostra, ko); if (x) errore(x); };   // taglio veloce: mai un altro stile in silenzio (audit, 2026-12-27)
  if (reel && !racconto && (scaletta || dati.scene)) fermati(['ci sono le foto o il video del sito']);
  if (!scaletta && !dati.scene && !racconto && reel && d.mostra && typeof d.mostra === 'object') {
    let m = null, ko;
    try { m = pulisciDati(d.mostra); ko = problemiScene(m, dati.durata); } catch (e) { ko = ['controllo delle scene non riuscito']; }
    fermati(ko);
    if (ko.length) { ripiego = 'scene non valide: ' + ko.length + ' problemi'; console.log(ripiego); fs.writeFileSync('regia.json', JSON.stringify({ esito: 'ripiego', formato: 'mostra', motivo: ko.join('; ') })); } else dati.mostra = m;
    // fondi pieni che non reggono: restano le scene di sempre, e anche questo si scrive in regia.json invece che solo nel log (audit 2026-12-27)
    if (dati.mostra) { const p = motivoPieno(dati); fermati(p ? [p] : []); if (p) { ripiego = p; delete dati.mostra.pieno; console.log(ripiego); fs.writeFileSync('regia.json', JSON.stringify({ esito: 'ripiego', formato: 'pieno', motivo: p })); } }
  }
  if (racconto) dati.racconto = racconto;
  else if (koRacconto.length) { ripiego = 'racconto non valido: ' + koRacconto.length + ' problemi'; console.log(ripiego); fs.writeFileSync('regia.json', JSON.stringify({ esito: 'ripiego', formato: 'racconto', motivo: koRacconto.join('; ') })); }
  if (!senzaFoto) await scarica(foto, path.join(lavoro, 'sorgente-foto.jpg'));
  await scarica(LOGO, path.join(lavoro, 'sorgente-logo.png'));
  await scarica(CUORE, path.join(lavoro, 'sorgente-cuore.png'));
  dati.foto = senzaFoto ? '' : path.join(lavoro, 'sorgente-foto.jpg');
  dati.logo = path.join(lavoro, 'sorgente-logo.png');
  dati.cuore = path.join(lavoro, 'sorgente-cuore.png');
  dati.fontTitolo = font('Montserrat:bold');
  dati.fontTesto = font('Inter:regular');
  // voce: solo per il reel del carosello (non per il video del sito), file a parte cosi dati.json resta identico
  // con le scene la voce non parte (audit 2026-12-25): i tempi delle scene con la voce non sono ancora provati; scritto in regia.json
  const senzaVoce = (!!dati.mostra || !!dati.racconto) && !!(d.voce && typeof d.voce === 'object');
  if (senzaVoce) { console.log('scene: la voce non parte, reel solo musica'); if (ripiego) console.log('regia.json resta quello del ripiego'); else fs.writeFileSync('regia.json', JSON.stringify({ esito: 'ok', formato: dati.racconto ? 'racconto' : 'mostra', voce: 'non partita: scene con la voce non ancora provate' })); }
  const voce = reel && !scaletta && !senzaVoce && !voceSenzaConsegna(d) ? voceDati(d) : null;
  if (voce && voce.scritta_ai) dati.conScritta = true;   // il reel lascia alla scritta della voce una fascia nella zona che si vede nel feed; senza, dati.json identico
  fs.writeFileSync(path.join(lavoro, 'dati.json'), JSON.stringify(dati, null, 2));
  if (voce) fs.writeFileSync(path.join(lavoro, 'voce.json'), JSON.stringify(voce, null, 2));
  // voce chiesta ma testi rifiutati (audit 2026-12-24): voce.json di paracadute nell artefatto (i passi della voce non partono e non lo
  // riscrivono), cosi K-Hub avvisa Dino; prima il reel usciva solo musica senza nessun avviso
  const vm = reel && !scaletta && !voce && !senzaVoce ? voceSenzaConsegna(d) || voceMotivo(d) : '';
  if (vm) fs.writeFileSync('voce.json', JSON.stringify({ esito: 'paracadute', motivo: vm }));
  // collaudo della voce (2026-12-22, audit-dicembre): id collaudo-<...> esce come artefatto collaudo-<...>, mai storia-<id>, cosi il
  // recupero orario di K-Hub non lo prende; collaudo.guasto ('modello' o 'chiave') simula il guasto e mostra il paracadute vero
  const collaudo = /^collaudo-/.test(id);
  const guasto = collaudo && d.collaudo && ['modello', 'chiave'].indexOf(d.collaudo.guasto) >= 0 ? d.collaudo.guasto : '';
  if (process.env.GITHUB_OUTPUT) fs.appendFileSync(process.env.GITHUB_OUTPUT, 'artefatto=' + (collaudo ? id : 'storia-' + id) + '\nguasto=' + guasto + '\nreel=' + (reel ? 'true' : 'false') + '\nsito=' + (scaletta ? 'true' : 'false') + '\nsolo=' + (soloReel ? 'reel' : '') + '\ntiktok=' + (tiktok ? 'true' : 'false') + '\nvoce=' + (voce ? 'true' : 'false') + (voce && voce.metodo === 5 ? '\nvoce5=true' : '') + (voce && voce.cadenza ? '\ncadenza=true' : '') + (d.consegna !== undefined ? '\nconsegna=true' : '') + '\n');   // consegna privata (2026-12-26): anche se malfatta, niente artefatto in chiaro
  console.log('dati pronti per ' + id + (scaletta ? ' con il video del sito' : dati.scene ? ' con il racconto per immagini' : reel ? ' con il reel' : '') + (soloReel ? ', solo il reel' : '') + ' (' + dati.modello + ', movimento ' + dati.movimento + ', font ' + path.basename(dati.fontTitolo) + ' e ' + path.basename(dati.fontTesto) + ')');
}
/** Le scene con le regole dei reel e la durata vera, le stesse di hf-reel.js: se no il reel le scarta dopo, senza regia.json, e K-Hub non avvisa (2026-12-27). */
function problemiScene(m, durata) { return SCENE.controlla({ mostra: m, durata }, true); }
/** Perche i fondi pieni non si usano ('' se vanno bene o non ci sono): breve, K-Hub ne tiene 120 caratteri, e senza i testi. */
function motivoPieno(dati) {
  if (!dati.mostra || !dati.mostra.pieno) return '';
  let ko; try { ko = PIENO.controlla(dati, SCENE); } catch (e) { ko = ['controllo non riuscito']; }
  return ko.length ? ('fondi pieni scartati (' + ko.length + '): ' + ko[0].replace(/^pieno[:,] /, '').replace(/(grande|lungo): .*$/, '$1').replace(/"[^"]*"/, 'un testo')).slice(0, 118) : '';
}
/** Prova senza rete: node video/prepara.js --prova (motivi del paracadute della voce, mai i testi nel motivo). */
function prova() {
  const assert = require('assert'), cinque = ['uno', 'due', 'tre', 'quattro', 'cinque'], lunga = new Array(17).fill('parola').join(' ');
  assert.strictEqual(voceMotivo({}), '');
  assert.deepStrictEqual([{}, { voce: { testi: cinque } }, { voce: { testi: cinque }, consegna: {} }].map(voceSenzaConsegna), ['', 'voce solo con la consegna privata', '']);
  assert.strictEqual(voceMotivo({ voce: { testi: cinque } }), '');
  // metodo della voce (29/12): assente = dati di prima identici, 5 = voce nuova, altro = paracadute con il motivo. Solo con --prova 5: un errore qui non ferma i video
  if (process.argv[3] === '5') {
    [undefined, null].forEach(m => assert.deepStrictEqual(voceDati({ voce: { testi: cinque, metodo: m } }), voceDati({ voce: { testi: cinque } })));
    assert.ok(!('metodo' in voceDati({ voce: { testi: cinque } })) && voceDati({ voce: { testi: cinque, metodo: 5 } }).metodo === 5 && voceMotivo({ voce: { testi: cinque, metodo: 5 } }) === '');
    [undefined, null].forEach(c => assert.deepStrictEqual(voceDati({ voce: { testi: cinque, metodo: 5, cadenza: c } }), voceDati({ voce: { testi: cinque, metodo: 5 } }))); assert.strictEqual(voceDati({ voce: { testi: cinque, metodo: 5, cadenza: 2 } }).cadenza, 2);
    [{ metodo: 5, cadenza: '2' }, { metodo: 5, cadenza: 0 }, { cadenza: 2 }, { metodo: 5, cadenza: 2, forza: 3 }, { metodo: 5, forza: 0.8 }].forEach(x => { const d = { voce: Object.assign({ testi: cinque }, x) }; assert.strictEqual(voceDati(d), null); assert.strictEqual(voceMotivo(d), 'adattamento della voce non valido'); });
    [4, '5', true].forEach(m => { assert.strictEqual(voceDati({ voce: { testi: cinque, metodo: m } }), null); assert.strictEqual(voceMotivo({ voce: { testi: cinque, metodo: m } }), 'metodo della voce sconosciuto'); });
  }
  assert.strictEqual(voceMotivo({ voce: { testi: cinque.slice(0, 4).concat([new Array(16).fill('parola').join(' ')]) } }), '');
  assert.strictEqual(voceMotivo({ voce: { testi: cinque.slice(0, 4).concat([lunga]) } }), 'frasi troppo lunghe (1 oltre 16 parole)');
  assert.strictEqual(voceDati({ voce: { testi: cinque.slice(0, 4).concat([lunga]) } }), null);
  assert.strictEqual(voceMotivo({ voce: { testi: cinque.slice(0, 3) } }), 'frasi della voce non valide (3 invece di 5)');
  assert.ok(!/parola/.test(voceMotivo({ voce: { testi: [lunga, lunga, lunga, lunga, lunga] } })), 'nel motivo mai i testi');
  // scritta della voce clonata: dentro voce.json solo se c e, un testo sbagliato ferma la voce con il motivo e mai il reel
  const conS = s => ({ voce: { testi: cinque }, scritta_ai: s });
  [undefined, null, ''].forEach(s => { assert.deepStrictEqual(voceDati(conS(s)), voceDati({ voce: { testi: cinque } })); assert.strictEqual(voceMotivo(conS(s)), ''); });
  assert.strictEqual(voceDati(conS('Voce generata con AI')).scritta_ai, 'Voce generata con AI'); assert.strictEqual(voceMotivo(conS('Voce generata con AI')), '');
  ['<b>x</b>', 'a', 5, 'W'.repeat(60)].forEach(s => { assert.strictEqual(voceDati(conS(s)), null); assert.ok(/^scritta_ai (non valida|troppo lunga)/.test(voceMotivo(conS(s)))); });
  // scene (2026-12-25): tipi inesistenti, anche i nomi degli oggetti di JavaScript, e dati rotti si scartano senza errori
  const buona = { tipo: 'corsa', evento: 'Urgenza', corsie: [['Team interno', 'Online', true], ['Fornitore', 'In attesa', false]] }, rotta = c => ({ mostra: { copertina: c, punti: [buona, buona, buona] } });
  assert.deepStrictEqual(SCENE.controlla(rotta(buona)), []);
  ['constructor', 'toString', '__proto__', 'inventato', '', null].forEach(t => assert.ok(SCENE.controlla(rotta({ tipo: t })).length, 'tipo da scartare: ' + t));
  SCENE.TIPI.forEach(t => assert.ok(SCENE.controlla(rotta({ tipo: t })).length, 'scena vuota da scartare: ' + t));
  [null, 'testo', 7, []].forEach(x => assert.ok(SCENE.controlla(rotta(x)).length));
  [undefined, null, {}, { mostra: 1 }, { mostra: { copertina: buona, punti: [buona] } }].forEach(x => assert.ok(SCENE.controlla(x).length));
  // le regole dei reel arrivano fin qui: promo mai, strati solo nello standard, codice al massimo 3 righe nel breve
  const es = require('./scene/catalogo.json').tipi, con = (t, x) => ({ copertina: buona, punti: [buona, Object.assign({}, es[t].esempio, x), buona] }), righe = n => ({ righe: Array.from({ length: n }, (x, i) => 'riga ' + i), allarme: 1 });
  assert.deepStrictEqual([['promo', {}], ['strati', {}], ['codice', righe(3)], ['codice', righe(4)]].map(([t, x]) => ['standard', 'breve'].map(d => problemiScene(con(t, x), d).length > 0)), [[true, true], [false, true], [false, false], [false, true]]);
  // fondi pieni: buoni, assenti, fondo ripetuto, titolo troppo lungo, chiusura non ammessa nei reel; il motivo e breve e senza i testi
  const pn = (x, y) => Object.assign({ titolo: 'Un titolo', chiusuraTitolo: 'Fine', chiusuraTesto: 'Testo.', durata: 'standard', punti: [1, 2, 3].map(i => ({ titolo: 'Punto ' + i, testo: 'Testo.' })), mostra: Object.assign(con('corsa', {}), { pieno: Object.assign({ fondi: ['notte', 'oro', 'notte', 'avorio', 'notte'] }, x) }) }, y), lungo_ = 'parolaccia '.repeat(30);
  assert.strictEqual(motivoPieno({ mostra: con('corsa', {}) }) + motivoPieno(pn()), '');
  [[{ fondi: ['notte', 'notte', 'oro', 'avorio', 'notte'] }], [{}, { titolo: lungo_ }], [{ chiusura: es.promo }], [{ fondi: 3 }]].forEach(a => { const x = motivoPieno(pn(...a)); assert.ok(/^fondi pieni scartati/.test(x) && x.length < 120 && !/parolaccia/.test(x), x); });
  // foto ammesse (2026-12-26): copertine del sito, Drive e video/foto di questo repository al commit intero, niente altro
  const c40 = 'a10a2ce'.padEnd(40, '0'), repo = 'https://raw.githubusercontent.com/KORE77-S-R-L/KORE77-Video/';
  ['https://www.kore77.com/images/blog/covers/1-1-og.jpg', 'https://lh3.googleusercontent.com/d/' + 'A'.repeat(33), repo + c40 + '/video/foto/giacca-grigia.jpg'].forEach(u => assert.ok(fotoOk(u), 'da ammettere: ' + u));
  ['main/video/foto/a.jpg', 'a10a2ce/video/foto/a.jpg', c40 + '/video/foto/../prepara.jpg', c40 + '/video/foto/x/a.jpg', c40 + '/video/a.jpg', c40 + '/video/foto/a.png', c40 + '/video/foto/a.jpg?x=1', c40 + '/video/foto/a.jpg#x', c40.toUpperCase() + '/video/foto/a.jpg', c40 + '/video/foto/a.jpg\n']
    .forEach(p => assert.ok(!fotoOk(repo + p), 'da rifiutare: ' + p));
  ['https://raw.githubusercontent.com/altri/KORE77-Video/' + c40 + '/video/foto/a.jpg', 'http' + repo.slice(5) + c40 + '/video/foto/a.jpg', 'https://upload.wikimedia.org/a.jpg'].forEach(u => assert.ok(!fotoOk(u), 'da rifiutare: ' + u));
  console.log('prepara.js: prova ok');
}
if (require.main === module) { if (process.argv[2] === '--prova') prova(); else main().catch(e => errore(e.message)); }
module.exports = { voceDati, voceMotivo, voceSenzaConsegna };
