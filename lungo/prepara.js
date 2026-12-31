/**
 * Video lunghi, primo passo del workflow (23/12): legge i dati mandati da K-Hub (input "dati" di workflow_dispatch, letto dal file
 * dell evento e mai da variabili d ambiente: GitHub le stamperebbe nel log), li controlla e prepara la cartella di lavoro.
 *
 *   node lungo/prepara.js evento.json lavoro/ [uscita GITHUB_OUTPUT]
 * Scrive lavoro/copione.json (mai con le frasi vere di Dino: quelle in lavoro/veri.json, che lungo/veri-chiusi.sh cifra) e lavoro/media.tsv (scena, tipo, url: solo https://(sottodominio.)pixabay.com). Esce con 3 se i dati
 * non vanno: in quel caso lavoro/misura.json ha esito NON PASSA e il motivo, cosi K-Hub lo legge come per ogni altro fallimento.
 * Contratto: video-lungo-contratto.md (note delle sessioni) e la testata di lungo/montaggio.js.
 */
'use strict';
const fs = require('fs');
const path = require('path');
const { controlla } = require('./montaggio.js');
const BL = require('./blocco.js');

const CARTELLO = 1.8, CODA_PIU = 2;   // secondi, solo con la regia
const TONI = { a: '0.45,0.4', b: '0.55,0.4', c: '0.65,0.3' };   // varianti di tono provate il 23/12 (exaggeration, cfg)
const PIXABAY = /^https:\/\/(?:[a-z0-9-]+\.)*pixabay\.com\/[^\s"'<>\\]*$/i;   // stesso dominio di _vlPixabayOk_ in K-Hub
const PAROLA_OK = /^[A-Za-z0-9][A-Za-z0-9 .'-]{0,39}$/, GRAFIA_OK = /^[a-zA-Z\u00c0-\u00ff' -]{1,40}$/;   // come voce.py
const ID_OK = /^[a-z0-9][a-z0-9-]{2,59}$/;
const VERI_CAMPI = ['frase', 'id', 'testo', 'durata'];   // 28/12: soltanto questi. La fonte dell intervista resta in K-Hub, se arriva si butta

/** Frasi vere tolte dal copione: [{ scena da 0, veri }]. Senza consegna privata o cifrata si buttano: il video resta con la voce. */
function separaVeri(cop, chiuso) {
  const out = []; delete cop.estratti;   // campo di lavoro di K-Hub, con la fonte: qui non serve
  cop.scene = cop.scene.map((s, i) => {
    if (!s || !('veri' in s)) return s;
    const x = Object.assign({}, s), v = (Array.isArray(s.veri) ? s.veri : []).filter(e => e && typeof e === 'object').map(e => Object.fromEntries(VERI_CAMPI.filter(k => k in e).map(k => [k, e[k]])));
    delete x.veri; if (chiuso && v.length) out.push({ scena: i, veri: v }); return x;
  });
  return out;
}

function prepara(dati) {
  const ko = [];
  if (!dati || typeof dati !== 'object') return { ko: ['dati assenti o non in JSON'] };
  const id = String(dati.id || '');
  if (!ID_OK.test(id)) ko.push('id non valido (minuscole, cifre e trattini, 3-60 caratteri)');
  const tono = dati.tono == null ? 'a' : String(dati.tono);
  if (!TONI[tono]) ko.push('tono sconosciuto (a, b o c)');
  const cop = dati.copione;
  ko.push(...controlla(cop));
  if (cop && (!Array.isArray(cop.musica) || cop.musica.length !== 1)) ko.push('serve un brano solo nella musica');
  if (cop && Array.isArray(cop.musica) && cop.musica.some(m => !/^[a-z0-9-]{1,60}$/.test(String(m)) || !fs.existsSync(path.join(__dirname, '..', 'video', 'musica', m + '.mp3.enc')))) ko.push('brano sconosciuto (nomi di video/musica)');
  const diz = [];
  for (const d of (cop && Array.isArray(cop.diz) ? cop.diz : [])) {
    if (Array.isArray(d) && PAROLA_OK.test(String(d[0])) && GRAFIA_OK.test(String(d[1]))) diz.push([String(d[0]), String(d[1])]);
    else ko.push('voce del dizionario non valida');
  }
  // conferme a mano di Dino (24/12): parole di diz la cui grafia vince anche sulle scelte fisse di voce.py
  const dino = []; let scartate = 0;
  for (const p of (cop && Array.isArray(cop.dino) ? cop.dino : [])) {
    if (typeof p === 'string' && PAROLA_OK.test(p) && diz.some(d => d[0].toLowerCase() === p.toLowerCase())) dino.push(p.toLowerCase());
    else scartate++;   // dato sporco: la parola si scarta e il video va avanti (audit, 24/12)
  }
  if (scartate) console.log('conferme di Dino scartate (non valide o senza grafia nel dizionario): ' + scartate);
  // 25/12: prese gia pronte in un altro run di questo repository (artefatto frasi-pronte): la voce non si rifa, il resto e le misure uguali
  const da = dati.frasi_da == null ? '' : String(dati.frasi_da);
  if (da && !/^[1-9][0-9]{5,19}$/.test(da)) ko.push('frasi_da non valido (numero del run)');
  const media = [];
  const m = dati.media && typeof dati.media === 'object' ? dati.media : {};
  for (const k of Object.keys(m)) {
    const n = parseInt(k, 10);
    if (!(n >= 1) || !cop || !Array.isArray(cop.scene) || n > cop.scene.length) continue;
    // fino a 2 candidati per scena, nell ordine di K-Hub (24/12): se il primo non si scarica, il ciclo dei media prova il secondo
    const validi = (Array.isArray(m[k]) ? m[k] : []).filter(x => x && (x.tipo === 'foto' || x.tipo === 'video') && PIXABAY.test(String(x.url || ''))).slice(0, 2);
    validi.forEach((scelta, c) => media.push({ scena: n, candidato: c + 1, tipo: scelta.tipo, url: String(scelta.url), id: scelta.id, autore: String(scelta.autore || ''), pagina: PIXABAY.test(String(scelta.pagina || '')) ? String(scelta.pagina) : '' }));
  }
  // 27/12 (scelta di Dino): scritta della voce clonata, testo di K-Hub; assente o vuota = nessuna scritta (lungo/scritta.js)
  const scritta = dati.scritta_ai == null ? '' : String(dati.scritta_ai);
  if (scritta && !require('./scritta.js').TESTO_OK.test(scritta)) ko.push('scritta_ai non valida (3-60 caratteri, lettere, numeri, punti e virgole)');
  // 28/12: riprese vere sopra le schede, scelte da K-Hub (lungo/pezzi.js). Senza il campo niente cambia
  const regia = dati.regia == null ? null : dati.regia;
  if (regia && !ko.length) ko.push(...require('./pezzi.js').controlla(regia, cop));
  // 29/12: voce nuova (metodo 5, tutorial/voce5_lungo.py) con lo stesso campo dei reel, voce.metodo. Assente = la voce di sempre; solo con la
  // consegna privata, come nei reel: mai la voce in chiaro fra gli artefatti
  const metodo = dati.voce && typeof dati.voce === 'object' ? dati.voce.metodo : null;
  if (metodo != null && metodo !== 5) ko.push('metodo della voce sconosciuto');
  if (metodo === 5 && !BL.consegnaOk(dati.consegna)) ko.push('la voce nuova richiede la consegna privata');
  // 30/12: adattamento della voce nuova (video/adattamento.js), quante parti ritirare dalla busta. Assente = voce nuova di serie
  const cadenza = require('../video/adattamento.js').parti(dati.voce); if (Number.isNaN(cadenza)) ko.push('adattamento della voce non valido');
  if (ko.length) return { ko };
  const copione = Object.assign({}, cop, { diz, dino }, scritta ? { scritta_ai: scritta } : {}, metodo === 5 ? { metodo: 5 } : {}, cadenza ? { cadenza } : {}), veri = separaVeri(copione, BL.consegnaOk(dati.consegna) || fs.existsSync(path.join(__dirname, 'consegna.pub')));
  // 31/12 (voto alla cieca): con la regia il cartello del capitolo dura 1,8 s nella stessa pausa, e dopo la voce restano due secondi in piu per leggere la chiusura e per il video
  // successivo di YouTube. Le frasi e i loro tempi non cambiano: la voce gia fatta (frasi_da) resta quella
  if (regia) { if (copione.cartello === undefined) copione.cartello = CARTELLO; copione.scene = copione.scene.map(s => (s.tipo === 'finale' && s.coda === undefined ? Object.assign({}, s, { coda: CODA_PIU }) : s)); }
  if (metodo !== 5) delete copione.metodo;   // si accende solo da voce.metodo, mai dal copione
  if (!cadenza) delete copione.cadenza;
  const avatar = require('../avatar/nel-video.js').chiesti(dati, [].concat(...copione.scene.map(s => s.frasi || [])).length, BL.consegnaOk(dati.consegna));   // 30/12
  return { avatar, tieni: dati.tieni_frasi === true || dati.solo_voce === true, soloVoce: dati.solo_voce === true, id, tono, voce5: metodo === 5, ...(cadenza ? { cadenza } : {}), espressivita: TONI[tono], prova: dati.prova !== false, frasi_da: da, copione, veri, media, regia };
}

function main() {
  const [eventoF, dir, out] = process.argv.slice(2);
  fs.mkdirSync(dir, { recursive: true });
  let dati = null;
  try { dati = JSON.parse(JSON.parse(fs.readFileSync(eventoF, 'utf8')).inputs.dati); } catch (e) { dati = null; }
  const p = prepara(dati);
  const id = dati && ID_OK.test(String(dati.id || '')) ? String(dati.id) : 'senza-id';
  if (out) fs.appendFileSync(out, `id=${id}\n`);
  if (p.ko) {
    fs.writeFileSync(path.join(dir, 'misura.json'), JSON.stringify({ esito: 'NON PASSA', non_passa: p.ko.slice(0, 30), passo: 'dati' }, null, 1));
    console.log(`dati non validi: ${p.ko.length} problemi`); p.ko.slice(0, 30).forEach(x => console.log('KO: ' + x));
    process.exit(3);
  }
  fs.writeFileSync(path.join(dir, 'copione.json'), JSON.stringify(p.copione, null, 1));
  if (p.veri.length) fs.writeFileSync(path.join(dir, 'veri.json'), JSON.stringify(p.veri));
  fs.writeFileSync(path.join(dir, 'media.tsv'), p.media.map(x => `${x.scena}\t${x.candidato}\t${x.tipo}\t${x.url}`).join('\n') + (p.media.length ? '\n' : ''));
  fs.writeFileSync(path.join(dir, 'registro.json'), JSON.stringify({ fonte: 'Pixabay (licenza Pixabay, senza obbligo di citazione)', media: p.media.map(x => ({ scena: x.scena, candidato: x.candidato, tipo: x.tipo, id: x.id, autore: x.autore, pagina: x.pagina })) }, null, 1));
  if (p.avatar) fs.writeFileSync(path.join(dir, 'avatar.json'), JSON.stringify(p.avatar));   // numeri di frase e id, niente di riservato
  if (p.regia) fs.writeFileSync(path.join(dir, 'regia.json'), JSON.stringify(p.regia));
  if (out) fs.appendFileSync(out, `tono=${p.espressivita}\nprova=${p.prova}\nfrasi_da=${p.frasi_da}\n${p.voce5 ? 'voce5=true\n' : ''}${p.cadenza ? 'cadenza=true\n' : ''}${p.tieni ? 'tieni_frasi=true\n' : ''}${p.soloVoce ? 'solo_voce=true\n' : ''}`);
  const fr = [].concat(...p.copione.scene.map(s => s.frasi || []));
  console.log(`dati ok: ${p.copione.scene.length} scene, ${fr.length} frasi, ${fr.join(' ').split(/\s+/).length} parole, ${p.media.length} media${p.regia ? `, ${p.regia.pezzi.length} riprese` : ''}, tono ${p.tono}, ${p.prova ? 'prova' : 'vero'}${p.voce5 ? ', voce nuova' : ''}${p.cadenza ? ' con adattamento' : ''}`);
}

if (require.main === module) main();
module.exports = { prepara };
