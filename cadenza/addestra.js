/**
 * Un giro di addestramento della cadenza sulla T4 gratuita di Colab (contratto in cima a .github/workflows/cadenza.yml). Accensione, regole sul conto,
 * passaggio della chiave e spegnimento sono quelli della clip: avatar/colab-prova.js.
 *   node cadenza/addestra.js ingresso <casa>          ritira e apre le parti; tiene pronto il pacchetto per la sessione
 *   node cadenza/addestra.js calcola <casa>           accende, carica, segue la sessione e porta via ogni salvataggio, ancora cifrato
 *   node cadenza/addestra.js consegna <casa> <fuori>  apre l'ultimo salvataggio buono e prepara i file per il Drive privato. Gira sempre
 *   node cadenza/addestra.js esito <cartella>         esito.json per K-Hub, dagli esiti dei passi
 * Solo ascolto (2/1/2027): con ascolto: { voci: { nome: [forza, ss] } } nei dati (da 1 a 4 voci, forza fra 0 e 2) non si addestra. La busta porta dati-N e le parti
 * cadenza-N di una cadenza già pronta; la sessione rifà solo l'esame con quelle voci (stesse frasi, stessi semi) e torna soltanto ascolto.cms, chiuso con uscita.pem.
 * Il mix chiesto da Dino è la stessa cadenza a forza 0,8: mezza e nuova dell'ascolto del 2/1 erano la forza 0,6 e 1,0 dello stesso file. Se la macchina cade non si riprende: si rilancia.
 */
'use strict';
const fs = require('fs'), path = require('path'), crypto = require('crypto'), { spawnSync } = require('child_process');
const CHIAVE = process.env.CHIAVE || '';   // colab-prova.js la toglie dall'ambiente appena caricato
const C = require('../avatar/colab-prova.js'), { Stop } = require('../avatar/colab-gettone.js'), P = require('../avatar/ponte.js'), { out } = require('../avatar/uscita.js'), PE = require('../lungo/prendi-estratti.js'), consegna = require('../video/consegna.js'), PA = require('./parti.js'), AD = require('../video/adattamento.js');
const LIMITI = require('./limiti.json'), MB16 = 16 * 1024 * 1024, ID = /^[a-z0-9][a-z0-9-]{2,49}$/, sha = PA.sha;
const RIPROVA = { ok: 'mai', avanti: 'domani', dati: 'mai', configurazione: 'mai', ingresso: 'domani', colab: 'domani', calcolo: 'domani', consegna: 'domani', annullato: 'domani', errore: 'domani' };
const MOTIVI = { ok: 'Addestramento finito: resta da ascoltare.', avanti: 'Addestramento a metà: il lavoro fatto è salvo e si riprende da lì.', dati: 'I dati del lancio non sono validi.', configurazione: 'Manca un segreto o non è accettato.', ingresso: 'I dati cifrati non sono arrivati o non si aprono.', colab: 'Colab non ha fatto il calcolo.', calcolo: 'Il calcolo non è riuscito.', consegna: 'I file non sono arrivati nel Drive privato.', annullato: 'Il lancio è stato annullato.', errore: 'Errore imprevisto.' };
class No extends Error { constructor(codice, m) { super(m || MOTIVI[codice]); this.codice = codice; } }
/** Voci del solo ascolto, { nome: [forza, ss] }: null se i dati non lo chiedono, No se non valgono. Il nome finisce nei nomi dei file: niente trattini. */
function soloAscolto(d) {
  const a = d && d.ascolto; if (a === undefined || a === null) return null;
  const v = a && typeof a === 'object' && !Array.isArray(a) ? a.voci : null, k = v && typeof v === 'object' && !Array.isArray(v) ? Object.keys(v) : [];
  if (k.length < 1 || k.length > 4 || !k.every(n => /^[a-z][a-z0-9]{1,11}$/.test(n) && Array.isArray(v[n]) && v[n].length === 2 && typeof v[n][0] === 'number' && v[n][0] > 0 && v[n][0] <= 2 && typeof v[n][1] === 'boolean')) throw new No('dati', 'Le voci da ascoltare non sono valide.');
  return Object.fromEntries(k.map(n => [n, [v[n][0], v[n][1]]]));
}
function chiesto() { try { return soloAscolto(consegna.datiEvento()); } catch (e) { return null; } }
/** Righe della sessione che possono stare nel log pubblico: solo frasi nostre e numeri di giri e voci, mai misure, testi o errori dei programmi. */
const SICURE = /^\[ *\d+s\] (programmi pronti|modelli pronti|certificato di questa sessione|chiave ricevuta|aspetto la chiave|ingresso aperto$|ripresa: giri fatti \d+, voci provate \d+$|il lavoro di prima è di altri dati, si riparte da zero$|dati pronti$|giro \d+ di \d+$|(confronto|esame) \d+ di \d+$|uscita cifrata \d+$|guasto alle righe[ \d]*$|guasto in [\w.]{1,30} [\w.]{1,30} \d+(, [\w.]{1,30} [\w.]{1,30} \d+){0,2}$|FINE: [a-zà-ù' ,]+[A-Za-z]*$)|^\[installa\]/;

function richiesta() { const d = consegna.datiEvento(); if (!d || !ID.test(String(d.id || ''))) throw new No('dati'); return d; }
async function ingresso(casa) {
  const d = richiesta(); let e; try { e = consegna.apri(d, CHIAVE).e; } catch (x) { throw new No('dati', 'La busta della consegna non si apre.'); }
  const ids = nome => e.map(x => String(x && x.id)).filter(x => new RegExp('^' + nome + '-[1-9]$').test(x)).sort(), dati = ids('dati'), as = soloAscolto(d), cad = as ? ids('cadenza') : [], stato = as ? [] : ids('stato'); if (!dati.length) throw new No('dati', 'Mancano i dati dell\'addestramento.'); if (as && !cad.length) throw new No('dati', 'Manca la cadenza da ascoltare.');
  const rit = path.join(casa, 'r'), I = path.join(casa, 'i'); fs.mkdirSync(I, { recursive: true, mode: 0o700 });
  const opz = Object.assign({}, PE.OPZ, { tentativi: 6, pausa: t => 15000 * t * Number(process.env.AVATAR_TEMPO || 1), fermi: 3, tutte: true, tutto: 600000, tempo: 120000, coda: 'l\'addestramento si ferma' }), tutte = dati.concat(stato, cad);
  for (let i = 0; i < tutte.length; i += 5) { const q = tutte.slice(i, i + 5); if (await PE.prendi(rit, d, CHIAVE, opz, id => q.includes(id)) !== q.length) throw new No('ingresso', 'Una parte dei dati cifrati non è arrivata.'); }
  const apri = (nome, ii) => { try { fs.writeFileSync(path.join(I, nome + '.tar'), PA.unisci(ii.map(id => fs.readFileSync(path.join(rit, id + '.mp4')))), { mode: 0o600 }); } catch (x) { throw new No('ingresso', nome + ': ' + (x instanceof PA.No ? x.message : 'non si apre') + '.'); } };
  apri('dati', dati); if (stato.length) apri('stato', stato);
  if (as) {   // la cadenza già addestrata entra come lavoro fatto: la sessione la trova al posto del punto scelto (lora-1.pt)
    let x; try { x = AD.unisci(cad.map(id => fs.readFileSync(path.join(rit, id + '.mp4')))); } catch (z) { throw new No('ingresso', 'La cadenza da ascoltare non si apre.'); }
    if (x.m.rango !== LIMITI.lora.rango || x.m.alfa !== LIMITI.lora.alfa) throw new No('ingresso', 'La cadenza da ascoltare ha misure diverse da questo addestramento.');
    fs.writeFileSync(path.join(I, 'lora-1.pt'), x.b, { mode: 0o600 }); const t = spawnSync('tar', ['-cf', 'stato.tar', 'lora-1.pt'], { cwd: I }); fs.rmSync(path.join(I, 'lora-1.pt')); if (t.status !== 0) throw new No('ingresso', 'La cadenza da ascoltare non si prepara.');
  }
  fs.rmSync(rit, { recursive: true, force: true });
  const u = spawnSync('tar', ['-xOf', 'dati.tar', 'uscita.pem'], { cwd: I }); try { new crypto.X509Certificate(u.stdout); } catch (x) { throw new No('ingresso', 'Nei dati manca il certificato per l\'ascolto.'); } fs.writeFileSync(path.join(casa, 'uscita.pem'), u.stdout);
  const k = Buffer.from(crypto.randomBytes(32).toString('hex')), b = P.impacchetta(I, ['dati.tar'].concat(stato.length || as ? ['stato.tar'] : []), k); fs.rmSync(I, { recursive: true, force: true });   // da qui in chiaro non resta niente
  fs.writeFileSync(path.join(casa, 'ingresso.enc'), b); fs.writeFileSync(path.join(casa, 'k'), k, { mode: 0o600 }); console.log(`dati pronti e cifrati per la sessione, ${dati.length} parti` + (stato.length ? ', si riprende un lavoro a metà' : '') + (as ? ', solo ascolto di ' + Object.keys(as).length + ' voci' : ''));
}
/** Un salvataggio: prima l'elenco, poi i pezzi con la loro impronta. Se manca o cambia qualcosa resta quello di prima. */
function porta(casa, g) {
  const giu = (da, a) => C.colab(['download', '-s', C.NOME, C.KH + '/working/' + da, a], 300).ok, d = path.join(casa, 'n'); fs.rmSync(d, { recursive: true, force: true }); fs.mkdirSync(d);
  try {
    if (!giu(`u${g}.json`, path.join(d, 'u.json'))) return false; const m = JSON.parse(fs.readFileSync(path.join(d, 'u.json'), 'utf8')), pp = [];
    for (let i = 0; i < m.pezzi.length; i++) { const f = path.join(d, 'p' + i); if (!giu(`u${g}-${String(i).padStart(3, '0')}`, f)) return false; const b = fs.readFileSync(f); if (b.length !== m.pezzi[i].byte || sha(b) !== m.pezzi[i].sha256) return false; pp.push(b); }
    fs.writeFileSync(path.join(d, 'u.enc'), Buffer.concat(pp)); fs.writeFileSync(path.join(d, 'u.key'), Buffer.from(m.chiave, 'base64')); pp.forEach((_, i) => fs.rmSync(path.join(d, 'p' + i)));
    const s = path.join(casa, 'salvo'); fs.rmSync(s + '-', { recursive: true, force: true }); if (fs.existsSync(s)) fs.renameSync(s, s + '-'); fs.renameSync(d, s); fs.rmSync(s + '-', { recursive: true, force: true }); return true;
  } catch (e) { return false; }
}
async function calcola(casa, E) {
  if (!process.env.COLAB_TOKEN) throw new Stop('accesso', 'Manca il segreto COLAB_TOKEN.'); let pub; try { pub = crypto.createPublicKey(CHIAVE).export({ type: 'spki', format: 'pem' }); } catch (e) { throw new Stop('uso', 'La chiave della consegna non si legge.'); }
  const b = fs.readFileSync(path.join(casa, 'ingresso.enc')), k = fs.readFileSync(path.join(casa, 'k')), sigla = crypto.randomBytes(8).toString('hex'), T = path.join(casa, 't'), as = soloAscolto(richiesta()); fs.rmSync(path.join(casa, 'k')); fs.mkdirSync(T, { recursive: true });
  const cfg = Object.assign({ sigla, canale: 'file:///' + C.KH + '/chiave', cartella: '/' + C.KH, impronta: sha(b) }, LIMITI, as ? { ascolto: as } : {}), testo = f => fs.readFileSync(path.join(__dirname, f), 'utf8').replace(/\r/g, '');
  const s = testo('sessione.py').replace('__CFG__', () => JSON.stringify(cfg)).replace('__PUBBLICA__', () => pub.trim() + '\n').replace('__PACCHETTI__', () => testo('pacchetti.json').trim());
  await C.accendi(E); for (let i = 0; i * MB16 < b.length; i++) { const f = path.join(T, 'p'); fs.writeFileSync(f, b.subarray(i * MB16, (i + 1) * MB16)); C.carica(f, 'input/ingresso-' + String(i).padStart(3, '0')); }
  fs.writeFileSync(path.join(T, 'l'), s); C.carica(path.join(T, 'l'), 'lavoro.py'); fs.rmSync(path.join(casa, 'ingresso.enc')); console.log('ingresso cifrato e sessione caricati');
  let ultimo = 0, preso = 0; const prendi = r => { const m = /uscita cifrata (\d+)/.exec(r || ''); if (m) ultimo = Number(m[1]); if (ultimo > preso && porta(casa, ultimo)) { preso = ultimo; console.log('lavoro fatto fin qui al sicuro, ancora cifrato'); } };
  E.sicure = SICURE; try { await C.calcola(T, k, sigla, LIMITI.minuti, E, prendi); } finally { prendi(); }   // se la macchina c'è ancora, l'ultimo salvataggio rimasto indietro
}
/** Frasi e misure da ascoltare sotto il massimo (un file più grande K-Hub non lo ritira): tutte le voci, poi solo quella di oggi e la scelta, poi le sole misure. */
function ascolto(W, scelta, max) {
  const E = path.join(W, 'esame'), via = tieni => { for (const f of fs.existsSync(E) ? fs.readdirSync(E) : []) if (!tieni.some(n => f.startsWith(n + '-'))) fs.rmSync(path.join(E, f)); };
  for (const [come, tieni] of [['tutto', null], ['ridotto', ['oggi', scelta]], ['misure', []]]) { if (tieni) via(tieni); const a = spawnSync('tar', ['-cf', '-', '.'], { cwd: W, maxBuffer: 1 << 29 }); if (a.status === 0 && a.stdout.length <= max) return [come, a.stdout]; }
  return ['no', null];
}
/** Dall'ultimo salvataggio: a metà, lo stato in parti per ripartire; finito, la cadenza pronta per i montaggi più ascolto e file intero, chiusi per il PC di Dino. */
function prepara(casa, fuori) {
  const s = path.join(casa, 'salvo'); if (!fs.existsSync(path.join(s, 'u.enc'))) return null; const W = path.join(casa, 'a'); fs.rmSync(W, { recursive: true, force: true }); fs.mkdirSync(W, { recursive: true, mode: 0o700 }); fs.mkdirSync(fuori, { recursive: true });
  try {
    const pub = crypto.createPublicKey(CHIAVE).export({ type: 'spki', format: 'pem' }), kf = path.join(casa, 'kk'); let tar;
    try { fs.writeFileSync(kf, crypto.privateDecrypt({ key: CHIAVE, padding: crypto.constants.RSA_PKCS1_OAEP_PADDING, oaepHash: 'sha256' }, fs.readFileSync(path.join(s, 'u.key'))), { mode: 0o600 }); const t = spawnSync('openssl', ['enc', '-d', '-aes-256-cbc', '-pbkdf2', '-md', 'sha256', '-pass', 'file:' + kf], { input: fs.readFileSync(path.join(s, 'u.enc')), maxBuffer: 1 << 28 }); if (t.status !== 0) throw new Error('chiuso'); tar = t.stdout; } finally { fs.rmSync(kf, { force: true }); }
    if (spawnSync('tar', ['-xf', '-', '--no-same-owner'], { cwd: W, input: tar }).status !== 0) throw new Error('tar'); const S = JSON.parse(fs.readFileSync(path.join(W, 'stato.json'), 'utf8'));
    const as = chiesto(); if (as && S.fase !== 'fine') return null;   // solo ascolto a metà: niente da riprendere, si rilancia
    if (S.fase !== 'fine') { for (const x of PA.chiudi(tar, 'stato', pub)) fs.writeFileSync(path.join(fuori, x.id + '.ke1'), x.b); return { fase: S.fase, giri: S.giro, voci: S.fatti.length }; }
    const c = S.scelta, pem = path.join(casa, 'p.pem'), dc = path.join(casa, 'c'); fs.writeFileSync(pem, pub); fs.rmSync(dc, { recursive: true, force: true });
    if (!as) { const r = spawnSync(process.execPath, [path.join(__dirname, '..', 'video', 'adattamento.js'), 'prepara', path.join(W, 'lora.pt'), pem, dc, 'rango=' + LIMITI.lora.rango, 'alfa=' + LIMITI.lora.alfa, 'forza=' + c.forza, 'ss=' + (c.ss ? 'si' : 'no')], { encoding: 'utf8' }); if (r.status !== 0) throw new Error('parti');
    for (const f of fs.readdirSync(dc)) fs.copyFileSync(path.join(dc, f), path.join(fuori, f)); }   // solo ascolto: le parti per i video non si rifanno, in Drive restano quelle di prima
    const chiuso = (b, f) => { const q = spawnSync('openssl', ['cms', '-encrypt', '-aes-256-cbc', '-binary', '-outform', 'DER', '-recip', path.join(casa, 'uscita.pem'), '-keyopt', 'rsa_padding_mode:oaep', '-out', path.join(fuori, f)], { input: b }); if (q.status !== 0) throw new Error('cms'); };
    // da qui le parti per i video ci sono: quello che resta è in più e non deve mai farle scartare
    const max = Number(process.env.ASCOLTO_MAX) || LIMITI.ascolto_mb * 1024 * 1024, forse = (b, f) => { try { if (b.length > max) return false; chiuso(b, f); return true; } catch (e) { fs.rmSync(path.join(fuori, f), { force: true }); return false; } };
    if (!as && !forse(fs.readFileSync(path.join(W, 'lora.pt')), 'lora.cms')) console.log('file intero non preparato'); fs.rmSync(path.join(W, 'lora.pt'));
    let [come, a] = ascolto(W, c.nome, max); if (a && !forse(a, 'ascolto.cms')) come = 'no'; console.log('ascolto: ' + come);
    if (as && come !== 'tutto') throw new Error('cms');   // solo ascolto: senza tutte le frasi non c'è niente da consegnare
    return Object.assign({ fase: 'fine', giri: S.giro, voci: S.fatti.length, passa: c.passa === true, forza: c.forza, ss: c.ss === true, ascolto: come }, as ? { solo_ascolto: true } : {});
  } catch (e) { fs.rmSync(fuori, { recursive: true, force: true }); throw new No('consegna', 'L\'ultimo salvataggio non si apre o non si prepara (' + (/^(chiuso|tar|parti|cms)$/.test(e.message) ? e.message : e.name) + ').'); } finally { fs.rmSync(W, { recursive: true, force: true }); }
}
/** Esito unico: vale quello che è arrivato nel Drive, poi il primo passo che si è fermato. */
function esito(x) {
  const o = k => (x[k] || {}).outputs || {}, come = k => (x[k] || {}).outcome, f = (() => { try { return JSON.parse(o('prepara').fatto || 'null'); } catch (e) { return null; } })(), dopo = come('invia') === 'success' && !!f; let codice = '', motivo = '';
  if (dopo && f.fase === 'fine') { codice = 'ok'; if (!f.passa) motivo = 'Addestramento finito, ma nessuna versione supera da sola i controlli su parole e timbro: decide l\'ascolto.'; }
  else {
    for (const k of ['ingresso', 'calcola', 'prepara', 'invia']) { if (o(k).codice) { codice = o(k).codice; motivo = o(k).motivo; break; } if (come(k) === 'cancelled') { codice = 'annullato'; break; } if (come(k) === 'failure') { codice = k === 'invia' ? 'consegna' : 'errore'; break; } }
    if (codice === 'calcolo' && dopo && /da riprendere/.test(motivo)) { codice = 'avanti'; motivo = ''; }
  }
  if (codice === 'occupata') codice = 'colab';   // scheda non data da Colab (HTTP 503): per la cadenza resta colab con salvo false, il motivo dice 503
  if (!RIPROVA[codice]) codice = come('ingresso') ? 'errore' : 'annullato';
  return { v: 1, id: o('ingresso').id || 'senza-id', run: process.env.GITHUB_RUN_ID || '', esito: codice === 'ok' ? 'ok' : 'ko', codice, motivo: (motivo || MOTIVI[codice]).slice(0, 300), riprova: RIPROVA[codice], salvo: dopo, fatto: dopo ? f : null, spenta: !come('spegni') || come('spegni') === 'skipped' || o('spegni').spenta === 'true' };
}
module.exports = { SICURE, esito, prepara, porta, ascolto, soloAscolto };
if (require.main === module) (async () => {
  const [c, a, b] = process.argv.slice(2), E = {}, ferma = (codice, motivo) => { out({ codice, motivo }); console.log('FERMO: ' + motivo); process.exitCode = 1; };
  try {
    if (c === 'ingresso') { let id = ''; try { id = String(consegna.datiEvento().id || ''); } catch (e) { /* illeggibili */ } out({ id: ID.test(id) ? id : 'senza-id' }); await ingresso(a); }
    else if (c === 'calcola') { try { await calcola(a, E); console.log('sessione finita'); } catch (e) { const [k, t] = C.perKhub(e instanceof Stop ? e : new Stop(e && e.codice || 'errore', 'Errore non previsto (' + (e && e.name) + ').'), E); ferma(k, t); } if (E.picchi) console.log('consumi: ' + JSON.stringify(E.picchi)); }
    else if (c === 'consegna') { const f = prepara(a, b); out({ fatto: JSON.stringify(f), qualcosa: !!f }); console.log(f ? `da consegnare: ${fs.readdirSync(b).length} file, fase ${f.fase}` : 'nessun lavoro da consegnare'); }
    else if (c === 'esito') { const x = esito(JSON.parse(process.env.PASSI || '{}')); fs.mkdirSync(a, { recursive: true }); fs.writeFileSync(path.join(a, 'esito.json'), JSON.stringify(x)); console.log(`esito: ${x.codice}. ${x.motivo}`); if (process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, `**${x.codice}**: ${x.motivo}\n`); }
    else throw new No('errore', 'Comando non previsto.');
  } catch (e) { ferma(e.codice in RIPROVA ? e.codice : 'errore', e instanceof No ? e.message : 'Errore non previsto (' + (e && e.name) + ').'); }
})();
