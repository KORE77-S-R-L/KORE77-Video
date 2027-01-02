/**
 * Google Colab gratuito al posto di Kaggle: una T4 sola, un tentativo solo. La prova usa un volto disegnato e una voce di sintesi, la clip quelli veri.
 *   node avatar/colab-prova.js controlla                      permessi del gettone; senza segreto tutto resta spento
 *   node avatar/colab-prova.js prova <voce.wav> <cartella>    accende, misura, calcola con sessione.py, ritira
 *   node avatar/colab-prova.js clip <ingresso> <versioni>     lo stesso per una clip di avatar.yml; esito in codice e motivo, CHIAVE nell'ambiente
 *   node avatar/colab-prova.js ferma                          spegne la macchina di questo lancio e verifica
 * COLAB_TOKEN sta solo nell'ambiente dei passi. Le risposte della riga di comando possono contenere gettoni: nel log va solo quello che passa da pulito().
 */
'use strict';
const fs = require('fs'), path = require('path'), os = require('os'), crypto = require('crypto'), zlib = require('zlib'), { spawnSync, spawn } = require('child_process');
const CHIAVE = process.env.CHIAVE || ''; delete process.env.CHIAVE;   // prima di tutto: i programmi avviati da qui non la ricevono
const G = require('./colab-gettone.js'), { Stop } = G, P = require('./ponte.js'), { out } = require('./uscita.js'), LIMITI = require('./limiti.json'), L = LIMITI.colab;
const NOME = 'avatar-prova-' + (process.env.GITHUB_RUN_ID || '0') + '-' + (process.env.GITHUB_RUN_ATTEMPT || '1'), KH = 'content/kh';
const CASA = process.env.HOME || os.homedir(), CONF = path.join(CASA, '.config', 'colab-cli'), LANCIO = path.join(CONF, 'lancio.json');
const CLI = process.env.COLAB_FINTO ? [process.execPath, process.env.COLAB_FINTO] : ['colab'], T = Number(process.env.AVATAR_TEMPO || 1), MIN = 60000 * T;
// il gettone non passa ai programmi di Colab dall'ambiente; fail: su GitHub non c'è un portachiavi. Nessun nuovo tentativo se la scheda è negata o non c'è:
// un 503 può essere un limite d'uso o un blocco dell'account, e richieste ravvicinate possono allungarlo (google-colab-cli, segnalazione 432 di un utente)
const AMB = Object.assign({}, process.env, { PYTHON_KEYRING_BACKEND: 'keyring.backends.fail.Keyring', COLAB_CLI_ASSIGN_RETRIES: '0', COLAB_CLI_REQUEST_TIMEOUT: '300', PYTHONIOENCODING: 'utf8', NO_COLOR: '1' }); delete AMB.COLAB_TOKEN;
const pulito = t => String(t).replace(/https?:\/\/\S+/g, '<indirizzo>').replace(/[A-Za-z0-9_\-./+=]{36,}/g, '<...>').replace(/^::/gm, ': :');
const coda = t => pulito(t).split('\n').map(x => x.trim()).filter(x => x && !/keyring/i.test(x)).slice(-4).join(' | ').slice(0, 500);
function colab(a, s) { const r = spawnSync(CLI[0], CLI.slice(1).concat(a), { encoding: 'utf8', timeout: (s || 120) * 1000, maxBuffer: 1 << 26, env: AMB, input: '' }); return { ok: r.status === 0, t: r.stdout || '', tutto: (r.stdout || '') + '\n' + (r.stderr || '') }; }
/** Macchine accese sull'account; null se non si leggono. */
function accese(s) {
  const r = colab(['sessions'], s); if (!r.ok) return null;
  const v = [...r.t.matchAll(/^\[([^\]]+)\] (\S+) \| Hardware: (\S+) \| Shape: (\S+)/gm)].map(m => ({ nome: m[1], id: m[2], scheda: m[3], taglia: m[4] }));
  return v.length || /No active sessions found on server/.test(r.t) ? v : null;
}
/** Numero di esito che Colab mette nella risposta 503 alla richiesta della scheda, dal registro della riga di comando. Dal registro esce solo quel numero. */
const esitoColab = () => { try { const t = fs.readFileSync(path.join(CONF, 'colab.log'), 'utf8'), i = t.lastIndexOf('Response: 50'), m = i < 0 ? null : /"outcome"\s*:\s*(\d{1,2})\b/.exec(t.slice(i, i + 20000)); return m ? Number(m[1]) : null; } catch (e) { return null; } };
/** Che cosa si sa della macchina di questo lancio: chiesta, negata o accesa con il suo id. Sta su file perché il passo che spegne è un altro programma. */
const segna = o => fs.writeFileSync(LANCIO, JSON.stringify(o)), leggi = f => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch (e) { return null; } };
/** L'id che la riga di comando scrive appena Colab risponde: vale anche se il lancio si è interrotto subito dopo. */
const idNostro = () => { const x = (leggi(path.join(CONF, 'sessions.json')) || {})[NOME]; return x && x.endpoint || ''; };
async function entra() {
  const g = (process.env.COLAB_TOKEN || '').trim(), p = await G.programma(), j = await G.rinnova(p, g); console.log('::add-mask::' + j.access_token); await G.risponde(j.access_token);
  fs.mkdirSync(CONF, { recursive: true }); fs.writeFileSync(path.join(CONF, 'token.json'), JSON.stringify({ refresh_token: g, token_uri: 'https://oauth2.googleapis.com/token', client_id: p.client_id, client_secret: p.client_secret, scopes: G.SCOPI }), { mode: 0o600 });
  fs.writeFileSync(path.join(CONF, 'settings.json'), JSON.stringify({ enable_update_check: false }));
}
/** Niente unità pagate. Il consumo di Colab conta anche le unità gratuite (31/12/2026): deve essere zero prima di accendere, non a T4 accesa. */
function gratis(accesa, ancora) {
  const r = colab(['usage']), n = k => { const m = new RegExp(k + ': ([\\d.]+)').exec(r.t); return m ? Number(m[1]) : NaN; }, s = n('Current balance'), c = n('Usage rate');
  if (!r.ok || !(s >= 0) || !(c >= 0)) throw new Stop('conto', 'Non si legge se l\'uso è gratuito: ci si ferma.');
  console.log('Conto di Colab: saldo ' + s + ', consumo ' + c + '/ora.');
  if (s === 0 && c > 0 && ancora) return false;
  if (s > 0 || (c > 0 && !accesa)) throw new Stop('conto', `Sull'account ${s > 0 ? 'c\'è un saldo di unità di calcolo' : 'si stanno già consumando unità di calcolo'}: qui si usa solo il piano gratuito.`);
  return true;
}
/** Volto disegnato, 512x512: ovale, capelli, occhi, naso e bocca. Non somiglia a nessuno. */
function volto(n) {
  const px = Buffer.alloc(n * (n * 3 + 1)), e = (x, y, cx, cy, a, b) => ((x - cx) / a) ** 2 + ((y - cy) / b) ** 2 < 1;
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const x = i / n, y = j / n; let c = [196 - 40 * y, 206 - 40 * y, 214 - 30 * y];
    if (e(x, y, .5, 1.05, .42, .3)) c = [44, 62, 92]; if (e(x, y, .5, .72, .09, .14)) c = [206, 160, 134]; if (e(x, y, .5, .4, .225, .29)) c = [70, 48, 36];
    if (e(x, y, .5, .47, .185, .25)) { const l = 1 - .25 * Math.abs(x - .45) / .185; c = [232 * l, 188 * l, 162 * l]; }
    for (const s of [-1, 1]) { const o = .5 + s * .075; if (e(x, y, o, .385, .038, .008)) c = [70, 48, 36]; if (e(x, y, o, .43, .032, .016)) c = [246, 246, 244]; if (e(x, y, o, .43, .014, .015)) c = [52, 74, 60]; }
    if (e(x, y, .5, .535, .022, .01)) c = [196, 146, 122]; if (e(x, y, .5, .605, .055, .016)) c = [178, 92, 88]; if (e(x, y, .5, .605, .045, .003)) c = [96, 40, 40];
    const q = j * (n * 3 + 1) + 1 + i * 3; c.forEach((v, k) => { px[q + k] = Math.max(0, Math.min(255, v)); });
  }
  const crc = b => { let c = ~0; for (const v of b) { c ^= v; for (let k = 0; k < 8; k++) c = c & 1 ? (c >>> 1) ^ 0xedb88320 : c >>> 1; } return ~c >>> 0; };
  const pezzo = (t, d) => { const o = Buffer.alloc(12 + d.length); o.writeUInt32BE(d.length, 0); o.write(t, 4, 'latin1'); d.copy(o, 8); o.writeUInt32BE(crc(o.subarray(4, 8 + d.length)), 8 + d.length); return o; };
  const h = Buffer.alloc(13); h.writeUInt32BE(n, 0); h.writeUInt32BE(n, 4); h[8] = 8; h[9] = 2;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), pezzo('IHDR', h), pezzo('IDAT', zlib.deflateSync(px)), pezzo('IEND', Buffer.alloc(0))]);
}
/** Stessa ricetta di Kaggle, una versione sola; cambiano solo cartella, passaggio della chiave e parametri per la poca memoria. */
const ricetta = (sigla, impronta, fotogrammi) => ({ sigla, canale: 'file:///' + KH + '/chiave', impronta, fotogrammi, fps: LIMITI.fps, lato: LIMITI.lato, semi: [77], parla: { shift: 8, passi: 6, voce: 1.3 }, cartella: '/' + KH, opzioni: L.opzioni });
function basta(m) {
  const no = []; if (m.schede !== 1 || !/T4/.test(m.scheda)) no.push('scheda ' + (pulito(m.scheda) || 'assente')); else if (!(m.memoria >= L.memoria)) no.push(`memoria della scheda ${m.memoria} MB su ${L.memoria}`);
  if (!(m.ram >= L.ram)) no.push(`RAM ${m.ram} GB su ${L.ram}`); if (!(m.disco >= L.disco)) no.push(`disco ${m.disco} GB su ${L.disco}`);
  if (no.length) throw new Stop('macchina', 'La macchina non basta: ' + no.join(', ') + '.');
}
const carica = (da, a) => { if (!colab(['upload', '-s', NOME, da, KH + '/' + a], 300).ok) throw new Stop('colab', 'Un file non si carica.'); };
/** Righe della sessione che possono stare nel log, che è pubblico, quando volto e voce sono veri: solo frasi nostre, mai errori dei programmi. */
const SICURE = /^\[ *\d+s\] (programmi pronti|certificato di questa sessione|chiave ricevuta|aspetto la chiave|ingresso aperto|modello pronto|scheda \d|versione v\d|altra versione saltata|uscita cifrata|FINE:)/;
/** Segue la sessione riga per riga e, al certificato giusto, consegna la chiave chiusa. Con salva (dati veri) mette al sicuro ogni uscita appena è pronta; E.sicure: altre righe ammesse nel log. */
function calcola(W, k, sigla, tetto, E, salva) {
  return new Promise((bene, male) => {
    const c = spawn(CLI[0], CLI.slice(1).concat(['exec', '-s', NOME, '-f', path.join(__dirname, 'colab-lavoro.py'), '--timeout', '0']), { env: AMB, stdio: ['ignore', 'pipe', 'pipe'] });
    let resto = '', err = '', fine = '', data = false, nostra = false, guasto = null; const ferma = e => { guasto = guasto || e; c.kill('SIGKILL'); }, orologio = setTimeout(() => ferma(new Stop('tempo', `Oltre ${tetto} minuti: fermato.`)), tetto * MIN);
    const riga = r => {
      if (r.includes('sigla ' + sigla)) nostra = true; const m = /CERT (-----BEGIN CERTIFICATE-----\|(?:[A-Za-z0-9+/=]+\|)+-----END CERTIFICATE-----)\|/.exec(r);
      if (m) { if (nostra && !data) { data = true; try { const f = path.join(W, 'chiave'); fs.writeFileSync(f, P.chiusa(k, m[1].replace(/\|/g, '\n') + '\n')); carica(f, 'chiave'); console.log('certificato riconosciuto, chiave consegnata'); } catch (e) { ferma(e); } } return; }
      const q = /^\[picchi\] (\{.*\})/.exec(r); if (q) { try { E.picchi = JSON.parse(q[1]); } catch (e) { /* riga a metà */ } return; }
      if (salva && /^\[calcolo\]/.test(r)) { if (/out ?of ?memory|\bKilled\b/i.test(r)) E.memoria = true; return; }
      if (salva ? (E.sicure || SICURE).test(r) : /^\[ *\d+s\]|^\[prova\]|^\[calcolo\]/.test(r)) { console.log(pulito(r)); if (salva && /\] uscita cifrata/.test(r)) salva(r); const t = /^\[ *(\d+)s\] (.*)/.exec(r); if (t) { E.secondi = Number(t[1]); const v = /versione v1 fatta in (\d+) s/.exec(t[2]); if (v) E.calcolo_s = Number(v[1]); const f = /FINE: (.+)/.exec(t[2]); if (f) fine = f[1].trim(); } }
    };
    c.stdout.setEncoding('utf8').on('data', d => { resto += d; let i; while ((i = resto.indexOf('\n')) >= 0) { riga(resto.slice(0, i).replace(/\r$/, '')); resto = resto.slice(i + 1); } });
    c.stderr.setEncoding('utf8').on('data', d => { err = (err + d).slice(-4000); }); c.on('error', () => ferma(new Stop('colab', 'La riga di comando di Colab non parte.')));
    c.on('close', () => { clearTimeout(orologio); if (resto) riga(resto); if (guasto) male(guasto); else if (/^riuscito/.test(fine)) bene(); else if (fine) male(new Stop('calcolo', 'La sessione dice: ' + pulito(fine) + '.')); else male(new Stop('perso', 'Colab ha chiuso prima della fine, spesso per la memoria: ' + (coda(err) || 'nessun dettaglio') + '.')); });
  });
}
/** Le due metà arrivano con un altro nome e cambiano insieme: un ritiro a metà non rovina quello di prima. */
function scarica(W) {
  const ff = ['uscita.enc', 'uscita.key']; for (const f of ff) if (!colab(['download', '-s', NOME, KH + '/working/' + f, path.join(W, 'n-' + f)], 600).ok) return false;
  ff.forEach(f => fs.renameSync(path.join(W, 'n-' + f), path.join(W, f))); return true;
}
function apri(W, dir, privata) {
  try {
    const c = crypto.privateDecrypt({ key: privata, padding: crypto.constants.RSA_PKCS1_OAEP_PADDING, oaepHash: 'sha256' }, fs.readFileSync(path.join(W, 'uscita.key'))), f = path.join(W, 'k'); fs.writeFileSync(f, c, { mode: 0o600 });
    const t = spawnSync('openssl', ['enc', '-d', '-aes-256-cbc', '-pbkdf2', '-md', 'sha256', '-pass', 'file:' + f], { input: fs.readFileSync(path.join(W, 'uscita.enc')), maxBuffer: 1 << 28 }); fs.mkdirSync(dir, { recursive: true });
    if (t.status !== 0 || spawnSync('tar', ['-xf', '-', '--no-same-owner'], { cwd: dir, input: t.stdout }).status !== 0 || !fs.existsSync(path.join(dir, 'v1.mp4'))) throw new Error();
  } catch (e) { throw new Stop('ritiro', 'Il risultato non si apre.'); }
}
/** Una T4 gratuita accesa, riconosciuta e misurata. Al primo dubbio ci si ferma. */
async function accendi(E) {
  await entra();
  // appena spenta una macchina gratuita, Colab ne riporta ancora il consumo: si aspetta fino a 10 minuti che torni a zero, poi ci si ferma
  for (let i = 0; i < 10 && accese() && !accese().length && !gratis(false, true); i++) await new Promise(q => setTimeout(q, MIN));
  const prima = accese(); if (!prima) throw new Stop('colab', 'Le macchine accese non si leggono: non si parte.');
  if (prima.length) throw new Stop('occupato', 'Sull\'account c\'è già una macchina Colab accesa: non si tocca e non si parte.'); gratis();
  segna({ stato: 'chiesta' });
  const t0 = Date.now(), n = colab(['new', '-s', NOME, '--gpu', 'T4'], 400); if (!n.ok) {
    if (/Allocation refused|Backend rejected accelerator/.test(n.tutto)) { segna({ stato: 'negata' }); throw new Stop('negata', 'Colab non ha dato la T4: ' + coda(n.tutto) + '. Nessun altro tentativo.'); }
    // 502, 503, 504: Colab risponde che adesso la scheda non c'è. Lo stato resta chiesta: chi spegne guarda lo stesso se una macchina compare in ritardo
    const m = /Backend returned HTTP (50[234]) while allocating/.exec(n.tutto); if (m) { const o = esitoColab(); throw new Stop('occupata', `Colab non dà la T4 gratuita adesso (HTTP ${m[1]}${o === null ? '' : ', esito ' + o}): limite d'uso dell'account o posti finiti. Nessun altro tentativo in questo lancio, si riprova più tardi.`); }
    throw new Stop('incerta', 'Colab non ha risposto in modo chiaro alla richiesta: ' + coda(n.tutto) + '. Nessun altro tentativo.');
  }
  const id = idNostro(); if (!id) throw new Stop('incerta', 'La macchina accesa non si riconosce.'); segna({ stato: 'accesa', id });
  E.attesa_s = Math.round((Date.now() - t0) / 1000); const m = (accese() || []).find(x => x.id === id); if (!m || m.scheda !== 'T4' || m.taglia !== 'Standard') throw new Stop('macchina', 'La macchina non è una T4 normale.');
  gratis(true); console.log('T4 gratuita accesa');
  const r = colab(['exec', '-s', NOME, '-f', path.join(__dirname, 'colab-misura.py'), '--timeout', '300'], 600), j = /^\[prova\] (\{.*\})/m.exec(r.t); if (!r.ok || !j) throw new Stop('colab', 'La macchina non risponde: ' + coda(r.tutto) + '.');
  E.macchina = JSON.parse(j[1]); console.log('macchina: ' + pulito(j[1])); basta(E.macchina);
}
async function prova(voce, dir, E) {
  const fot = Number(process.env.FOTOGRAMMI || 81), tetto = L.minuti[fot]; if (!tetto) throw new Stop('uso', 'Fotogrammi non previsti.'); E.fotogrammi = fot;
  await accendi(E); const W = fs.mkdtempSync(path.join(os.tmpdir(), 'colab-')), I = path.join(W, 'i'); fs.mkdirSync(I);
  try {
    fs.writeFileSync(path.join(I, 'foto.png'), volto(LIMITI.lato)); fs.writeFileSync(path.join(I, 'testo.txt'), 'An illustrated person looks at the camera and talks calmly, plain light background, still camera.'); fs.copyFileSync(voce, path.join(I, 'voce.wav'));
    const k = Buffer.from(crypto.randomBytes(32).toString('hex')), dati = P.impacchetta(I, ['foto.png', 'testo.txt', 'voce.wav'], k), sigla = crypto.randomBytes(8).toString('hex'), c = crypto.generateKeyPairSync('rsa', { modulusLength: 3072, publicKeyEncoding: { type: 'spki', format: 'pem' }, privateKeyEncoding: { type: 'pkcs8', format: 'pem' } });
    fs.writeFileSync(path.join(W, 'e'), dati); fs.writeFileSync(path.join(W, 'l'), P.sessione(ricetta(sigla, crypto.createHash('sha256').update(dati).digest('hex'), fot), c.publicKey));
    carica(path.join(W, 'e'), 'input/ingresso.enc'); carica(path.join(W, 'l'), 'lavoro.py'); console.log('ingresso cifrato e sessione caricati');
    await calcola(W, k, sigla, tetto, E); if (!scarica(W)) throw new Stop('ritiro', 'Il risultato non si scarica.'); apri(W, dir, c.privateKey); console.log('clip di prova ritirata');
  } finally { fs.rmSync(W, { recursive: true, force: true }); }
}
/** Clip vera, dai file di avatar/ingresso.js: due versioni una dopo l'altra, la seconda solo se sta nel tempo. L'uscita si apre solo con la chiave della consegna. */
async function clip(ing, dir, E) {
  let pubblica; try { pubblica = crypto.createPublicKey(CHIAVE).export({ type: 'spki', format: 'pem' }); } catch (e) { throw new Stop('uso', 'La chiave della consegna non si legge.'); }
  const seme = require('./dati.js').controlla(require('../video/consegna.js').datiEvento()).seme, fot = JSON.parse(fs.readFileSync(path.join(ing, 'clip.json'), 'utf8')).fotogrammi; await accendi(E); const W = fs.mkdtempSync(path.join(os.tmpdir(), 'colab-'));
  try {
    const k = Buffer.from(crypto.randomBytes(32).toString('hex')), dati = P.impacchetta(ing, ['foto.png', 'testo.txt', 'voce.wav'], k), sigla = crypto.randomBytes(8).toString('hex');
    fs.writeFileSync(path.join(W, 'e'), dati); fs.writeFileSync(path.join(W, 'l'), P.sessione(Object.assign(ricetta(sigla, crypto.createHash('sha256').update(dati).digest('hex'), fot), { semi: [seme, seme + 11], in_fila: (L.clipMinuti - 10) * 60 }), pubblica));
    carica(path.join(W, 'e'), 'input/ingresso.enc'); carica(path.join(W, 'l'), 'lavoro.py'); console.log('ingresso cifrato e sessione caricati');
    let salve = false; const salva = () => { salve = scarica(W) || salve; if (salve) console.log('versione pronta al sicuro, ancora cifrata'); };
    try { await calcola(W, k, sigla, L.clipMinuti, E, salva); if (!salve) salva(); }
    catch (e) { if (!(e instanceof Stop) || !salve) throw e; console.log('La sessione si è fermata, ma una versione è già qui: ' + e.message); }
    if (!salve) throw new Stop('ritiro', 'Il risultato non si scarica.'); apri(W, dir, CHIAVE);
    for (const x of fs.readdirSync(dir)) if (!/^v[12]\.mp4$/.test(x)) fs.rmSync(path.join(dir, x), { recursive: true, force: true }); console.log('versioni ritirate: ' + fs.readdirSync(dir).length);
  } finally { fs.rmSync(W, { recursive: true, force: true }); }
}
/** Codice e frase per K-Hub, che ne mostra i primi 120 caratteri: subito che cosa è successo. */
function perKhub(x, E) {
  const poca = E.memoria || (E.picchi && E.picchi.libera < 0.7);
  if (['accesso', 'permessi', 'programma'].includes(x.codice)) return ['configurazione', 'Colab: ' + x.message]; if (x.codice === 'uso') return ['errore', x.message];
  if (x.codice === 'negata') return ['colab', 'Colab ha negato la scheda: oggi non dà una T4 gratuita. ' + x.message];
  if (x.codice === 'occupata') return ['occupata', x.message];
  if (x.codice === 'macchina') return ['colab', (/RAM/.test(x.message) ? 'RAM insufficiente su Colab. ' : 'Macchina di Colab non adatta. ') + x.message];
  if (['perso', 'calcolo'].includes(x.codice)) return ['calcolo', (poca ? 'RAM insufficiente su Colab, il calcolo si è chiuso. ' : 'Calcolo su Colab non riuscito. ') + x.message];
  return [['tempo', 'ritiro'].includes(x.codice) ? 'calcolo' : 'colab', 'Colab: ' + x.message];
}
/**
 * Spegne solo la macchina di questo lancio. Con l'id: quella e basta. Senza id, cioè se la richiesta non ha avuto risposta, si guarda per più di due
 * minuti, perché può comparire tardi: una sola T4 nuova è la nostra, più d'una non si toccano. Tutto sotto i 5 minuti che GitHub lascia dopo un annullamento.
 */
async function ferma() {
  const l = leggi(LANCIO), dormi = s => new Promise(q => setTimeout(q, s * 1000 * T)), t0 = Date.now(), passati = () => (Date.now() - t0) / 1000;
  const fine = (b, t) => { fs.rmSync(CONF, { recursive: true, force: true }); out({ spenta: b }); console.log(b ? t : 'ATTENZIONE: ' + t + ' Guardare colab.research.google.com > Gestisci sessioni.'); if (!b) process.exitCode = 1; };
  if (!l) return fine(true, 'niente da spegnere: non è stata chiesta nessuna macchina'); if (l.stato === 'negata') return fine(true, 'niente da spegnere: Colab ha negato la macchina');
  let id = l.id || idNostro();
  if (!id) {
    const viste = new Set(); let lette = 0, ultima = false;
    for (let i = 0; i < 11 && passati() < 150; i++) { if (i) await dormi(14); if ((id = idNostro())) break; const o = accese(25); ultima = !!o; if (o) { lette++; o.filter(x => x.scheda === 'T4').forEach(x => viste.add(x.id)); } }
    if (!id && viste.size > 1) return fine(false, 'sono comparse più macchine e non si sa quale sia di questo lancio: non ne è stata spenta nessuna.');
    if (!id && !viste.size) return lette >= 4 && ultima ? fine(true, `su Colab non è comparsa nessuna macchina in ${lette} letture`) : fine(false, 'le macchine accese non si leggono.');
    id = id || [...viste][0];
  }
  let vuote = 0;
  for (let i = 0; i < 8 && passati() < 200 && vuote < 2; i++) { if (i) await dormi(5); const o = accese(25); if (!o) { vuote = 0; continue; } if (o.some(x => x.id === id)) { vuote = 0; colab(['stop', '-s', id], 40); } else vuote++; }
  fine(vuote >= 2, vuote >= 2 ? 'su Colab non resta niente di questo lancio' : 'non è certo che la macchina di questo lancio sia spenta.');
}
module.exports = { perKhub, SICURE, ricetta, volto, basta, pulito, accendi, calcola, carica, colab, NOME, KH };
if (require.main === module) (async () => {
  const [c, a, b] = process.argv.slice(2), E = { esito: 'ko', codice: 'errore', motivo: '' }, dire = e => e instanceof Stop ? e : new Stop(e && e.codice || 'errore', 'Errore non previsto (' + (e && e.name) + ').');
  try {
    if (c === 'ferma') return await ferma();
    if (c === 'clip') {
      try { if (!process.env.COLAB_TOKEN) throw new Stop('accesso', 'Manca il segreto COLAB_TOKEN.'); await clip(a, b, E); }
      catch (e) { const [k, t] = perKhub(dire(e), E); out({ codice: k, motivo: t }); console.log('FERMO: ' + t); process.exitCode = 1; }
      if (E.picchi) console.log('consumi: ' + JSON.stringify(E.picchi)); if (E.secondi) out({ colab_s: E.secondi }); return;
    }
    if (!process.env.COLAB_TOKEN) { out({ acceso: false }); console.log('SPENTO: manca il segreto COLAB_TOKEN nell\'ambiente avatar'); return; }
    if (c === 'controlla') { await entra(); fs.rmSync(CONF, { recursive: true, force: true }); out({ acceso: true }); console.log('permessi giusti, Colab risponde'); return; }
    if (c !== 'prova') throw new Stop('uso', 'Comando non previsto.');
    try { await prova(a, b, E); E.esito = 'ok'; E.codice = 'ok'; } finally { fs.mkdirSync(b, { recursive: true }); }
  } catch (e) { const x = dire(e); E.codice = x.codice; E.motivo = x.message; console.log('FERMO: ' + x.message); process.exitCode = 1; }
  if (c === 'prova') { const j = JSON.stringify(E, null, 1); fs.writeFileSync(path.join(b, 'esito.json'), j + '\n'); console.log(j); if (process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, '```json\n' + j + '\n```\n'); }
})();
