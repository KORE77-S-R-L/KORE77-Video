/**
 * Ponte con Kaggle, dalla sua riga di comando ufficiale. Il token è solo nell'ambiente del passo e non si stampa; delle risposte di Kaggle nel log
 * vanno solo parole nostre. Kernel e dataset sono sempre privati, e lo si verifica prima di caricare qualunque cosa.
 *   node avatar/ponte.js quota                    dove si calcola (AVATAR_DOVE), ore rimaste, toglie i resti di lanci vecchi
 *   node avatar/ponte.js spedisci <ingresso>      cifra, carica, lancia, aspetta la sessione e chiude la chiave per il suo certificato
 *   node avatar/ponte.js ritira <cartella>        aspetta la fine, scarica e apre
 *   node avatar/ponte.js pulisci                  toglie kernel e dataset di questo lancio e verifica
 */
'use strict';
const fs = require('fs'), path = require('path'), os = require('os'), crypto = require('crypto'), { spawnSync } = require('child_process');
const { Fermo } = require('./esiti.js'), { out, esci } = require('./uscita.js'), LIMITI = require('./limiti.json');
const PRE = 'avatar-lavoro-', nome = () => PRE + (process.env.GITHUB_RUN_ID || '0') + '-' + (process.env.GITHUB_RUN_ATTEMPT || '1');
const T = Number(process.env.AVATAR_TEMPO || 1);   // solo per le prove: accorcia le attese
const dormi = s => new Promise(r => setTimeout(r, s * 1000 * T)), minuti = m => m * 60000 * T;
const CLI = process.env.KAGGLE_FINTO ? [process.execPath, process.env.KAGGLE_FINTO] : ['kaggle'], WEB = 'https://www.kaggle.com';
function kg(...a) {
  const o = typeof a[a.length - 1] === 'object' ? a.pop() : {}, r = spawnSync(CLI[0], CLI.slice(1).concat(a), { encoding: 'utf8', timeout: (o.s || 120) * 1000, maxBuffer: 1 << 26, env: Object.assign({}, process.env, { PYTHONIOENCODING: 'utf8' }) });
  return { ok: r.status === 0, t: (r.stdout || '') + (r.stderr || '') };
}
/** Più tentativi per i guasti di rete. */
async function kgr(...a) { let r; for (let i = 0; i < 4; i++) { r = kg(...a); if (r.ok) return r; await dormi(15 * (i + 1)); } return r; }
async function utente() { const m = /username: ([a-z0-9][a-z0-9-]{1,50})\s*$/im.exec((await kgr('config', 'view')).t); if (!m) throw new Fermo('configurazione'); return m[1]; }
async function anonimo(url) { try { const r = await fetch(url, { redirect: 'manual', signal: AbortSignal.timeout(30000) }); if (r.body) await r.body.cancel(); return r.status; } catch (e) { return 0; } }
/** Vero solo con una risposta certa: chi non ha fatto l'accesso riceve 404. */
async function privato(tipo, u, n) { for (let i = 0; i < 4; i++) { const s = await anonimo(`${WEB}/${tipo}/${u}/${n}`); if (s === 404) return true; if (s >= 200 && s < 400) return false; await dormi(15); } return false; }
/** Nomi di tutti i nostri kernel o dataset; null se non si leggono fino in fondo, cioè fino a una pagina vuota. Senza ricerca: quella di Kaggle non trova i lavori in coda. */
function elenco(cosa) {
  const o = [];
  for (let p = 1; p <= 50; p++) {
    const r = kg(cosa, 'list', '-m', '-v', '--page-size', '100', '-p', String(p)); if (!r.ok) return null;
    const righe = /^ref,/m.test(r.t) ? [...r.t.matchAll(/^([\w-]+\/[\w-]+),/gm)].map(x => x[1]) : /not found|no (datasets|kernels) found/i.test(r.t) ? [] : null;
    if (!righe) return null; if (!righe.length) return o; o.push(...righe);
  }
  return null;
}
/** Lanci nostri rimasti su Kaggle, oltre a questo; null se non si sa. */
function resti(u) { const a = elenco('kernels'), b = elenco('datasets'), re = new RegExp(`^${u}/(${PRE}[0-9]+-[0-9]+)(?:-dati)?$`); return a && b ? [...new Set(a.concat(b).map(x => (re.exec(x) || [])[1]).filter(x => x && x !== nome()))] : null; }
/**
 * Dove si calcola: kaggle, colab, oppure misto, cioè Kaggle e, se rifiuta o la coda supera codaRiservaMinuti, Colab. Di serie misto. Senza il segreto
 * di Colab resta solo Kaggle, con la coda lunga di sempre.
 */
function dove(voluto, colab) {
  const v = String(voluto || '').trim() || 'kaggle-poi-colab'; if (!['kaggle', 'colab', 'kaggle-poi-colab'].includes(v)) throw new Fermo('configurazione', 'La variabile AVATAR_DOVE deve essere kaggle, colab o kaggle-poi-colab.', true);
  if (v === 'colab' && !colab) throw new Fermo('configurazione', 'AVATAR_DOVE chiede Colab, ma manca il segreto COLAB_TOKEN.', true);
  return v === 'colab' ? 'colab' : v === 'kaggle' || !colab ? 'kaggle' : 'misto';
}
const stato = (u, n) => { const r = kg('kernels', 'status', `${u}/${n}`), m = /KernelWorkerStatus\.([A-Z_]+)/.exec(r.t); return m ? m[1] : r.ok ? 'IGNOTO' : 'MUTO'; };
async function togli(u, n) {
  let bene = true;
  for (const [cosa, slug] of [['kernels', n], ['datasets', n + '-dati']]) {
    const ce = () => { const t = elenco(cosa); return t === null ? null : t.includes(`${u}/${slug}`); };
    let c = null; for (let i = 0; i < 4; i++) { kg(cosa, 'delete', '-y', `${u}/${slug}`); c = ce(); if (c === false) break; await dormi(10); }
    if (c !== false) bene = false;
  }
  return bene;
}
async function quota(tetto, pulizia) {
  const d = pulizia ? '' : dove(process.env.AVATAR_DOVE, process.env.COLAB_C_E === 'true'), u = await utente(), vecchi = resti(u); if (!vecchi) console.log('i lavori rimasti su Kaggle non si leggono');
  for (const v of vecchi || []) console.log('resto di un lancio vecchio: ' + (await togli(u, v) ? 'tolto' : 'NON tolto'));
  if (pulizia) { const r = resti(u); if (!r || r.length) throw new Fermo('kaggle', r ? 'Restano lavori vecchi da togliere: ' + r.length + '.' : 'Non si sa che cosa resta.'); console.log('su Kaggle non resta niente dei lanci vecchi'); return; }
  if (d === 'kaggle') { await ore(tetto); return out({ dove: d }); }
  // verso Colab si va solo sapendo che su Kaggle non gira più niente di nostro: mai due calcoli della stessa clip
  const libero = () => { const r = resti(u); if (!r || r.length) throw new Fermo('kaggle', 'Non è certo che i lanci vecchi siano tolti: Colab non parte.'); };
  if (d === 'colab') libero();
  try { await ore(tetto); out({ dove: d }); console.log('si calcola su ' + (d === 'colab' ? 'Colab' : 'Kaggle, con Colab di riserva')); }
  catch (e) { if (!(e instanceof Fermo)) throw e; libero(); out({ dove: 'colab' }); console.log((d === 'colab' ? 'ore di Kaggle non contate: ' : 'Kaggle non può: ') + e.message + ' Si calcola su Colab'); }
}
async function ore(tetto) {
  const r = await kgr('quota', '-v'), m = /^GPU,([\d.]+)h,([\d.]+)h,/m.exec(r.t);
  if (!m) throw new Fermo('kaggle', 'Le ore rimaste non si leggono.');
  const usate = Number(m[1]), resto = Math.min(Number(m[2]), tetto - usate), rin = (/^GPU,.*,(\d{4}-\d\d-\d\d)/m.exec(r.t) || [])[1] || '';
  console.log(`ore di questa settimana: ${usate.toFixed(1)} usate, ${Math.max(0, resto).toFixed(1)} disponibili per gli avatar`); out({ rinnovo: rin });
  if (resto < LIMITI.stimaOre) throw new Fermo('quota', `Ne servono ${LIMITI.stimaOre}, ne restano ${Math.max(0, resto).toFixed(1)}.`);
}
const ssl = (a, input) => { const r = spawnSync('openssl', a.concat(), { input, maxBuffer: 1 << 28, env: Object.assign({}, process.env, { MSYS_NO_PATHCONV: '1' }) }); if (r.status !== 0) throw new Fermo('errore', 'openssl non riuscito.'); return r.stdout; };
function chiusa(k, pem) { const f = path.join(os.tmpdir(), 'cert-' + crypto.randomBytes(6).toString('hex')); fs.writeFileSync(f, pem); try { return ssl(['cms', '-encrypt', '-aes-256-cbc', '-binary', '-outform', 'DER', '-recip', f, '-keyopt', 'rsa_padding_mode:oaep'], k).toString('base64'); } finally { fs.rmSync(f, { force: true }); } }
/** Tar e cifra i file, tutto in memoria tranne il risultato. La chiave non va sulla riga di comando. */
function impacchetta(dir, nomi, k) {
  const tar = spawnSync('tar', ['-cf', '-'].concat(nomi), { cwd: dir, maxBuffer: 1 << 28 }); if (tar.status !== 0) throw new Fermo('errore', 'Pacchetto non creato.');
  const f = path.join(os.tmpdir(), 'k-' + crypto.randomBytes(6).toString('hex')); fs.writeFileSync(f, k, { mode: 0o600 });
  try { return ssl(['enc', '-aes-256-cbc', '-pbkdf2', '-md', 'sha256', '-pass', 'file:' + f], tar.stdout); } finally { fs.rmSync(f, { force: true }); }
}
function sessione(cfg, pubblica) {
  const s = fs.readFileSync(path.join(__dirname, 'sessione.py'), 'utf8').replace(/\r/g, '');
  return s.replace('__CFG__', () => JSON.stringify(cfg)).replace('__PUBBLICA__', () => pubblica.trim() + '\n').replace('__PACCHETTI__', () => fs.readFileSync(path.join(__dirname, 'pacchetti.json'), 'utf8').trim());
}
/** Fino a quando si può restare in coda: dopo il calcolo voce e fotogramma si riprendono con gli stessi gettoni, che quindi devono valere ancora. */
function fineCoda(scadenze, coda) {
  const f = Math.min(Date.now() + minuti(coda || LIMITI.codaMinuti), ...scadenze.map(x => x - LIMITI.margineGettoniMinuti * 60000));
  if (!(f - Date.now() >= minuti(LIMITI.codaMinimaMinuti))) throw new Fermo('ingresso', 'Gli indirizzi dei file scadono troppo presto per la coda di Kaggle: serve una busta nuova.');
  return f;
}
let vista = false;   // la sessione di questo lancio è partita su Kaggle
/** Con la riserva: coda più corta e, se Kaggle rifiuta o non fa partire il lavoro, si passa a Colab solo dopo averlo tolto e verificato. */
async function spedisciOPassa(...a) {
  if (process.env.DOVE !== 'misto') return spedisci(...a);
  try { await spedisci(...a, LIMITI.codaRiservaMinuti); }
  catch (e) {
    if (!(e instanceof Fermo) || !['coda', 'kaggle'].includes(e.codice) || vista) throw e;
    console.log(e.message + ' Si toglie il lavoro da Kaggle'); if (!await togli(await utente(), nome())) throw new Fermo('kaggle', 'Il lavoro non risulta tolto: Colab non parte.');
    out({ passa: true }); console.log('su Kaggle non resta niente: si passa a Colab');
  }
}
async function spedisci(ing, seme, chiave, scadenze, coda) {
  fineCoda(scadenze, coda);   // subito, prima di caricare
  const u = await utente(), n = nome(), ds = n + '-dati', W = fs.mkdtempSync(path.join(os.tmpdir(), 'sped-')), D = path.join(W, 'd'), Q = path.join(W, 'k'); fs.mkdirSync(D); fs.mkdirSync(Q);
  let pubblica; try { pubblica = crypto.createPublicKey(chiave).export({ type: 'spki', format: 'pem' }); } catch (e) { throw new Fermo('errore', 'La chiave della consegna non si legge.'); }
  const clip = JSON.parse(fs.readFileSync(path.join(ing, 'clip.json'), 'utf8')), k = Buffer.from(crypto.randomBytes(32).toString('hex'));
  const dati = impacchetta(ing, ['foto.png', 'testo.txt', 'voce.wav'], k);
  // 1. contenitore con un file vuoto; il file cifrato parte solo se risulta privato
  fs.writeFileSync(path.join(D, 'dataset-metadata.json'), JSON.stringify({ title: ds.replace(/-/g, ' '), id: `${u}/${ds}`, licenses: [{ name: 'other' }] })); fs.writeFileSync(path.join(D, 'vuoto.txt'), 'vuoto');
  if (!kg('datasets', 'create', '-p', D).ok) throw new Fermo('kaggle', 'Il contenitore non si crea.');
  const pronto = async f => { for (let i = 0; i < 40; i++) { if (/ready/i.test(kg('datasets', 'status', `${u}/${ds}`).t) && kg('datasets', 'files', `${u}/${ds}`).t.includes(f)) return true; await dormi(8); } return false; };
  if (!await pronto('vuoto.txt')) throw new Fermo('kaggle', 'Il contenitore non è pronto.');
  const M = path.join(W, 'm'); fs.mkdirSync(M); kg('datasets', 'metadata', `${u}/${ds}`, '-p', M); const mt = fs.existsSync(path.join(M, 'dataset-metadata.json')) ? fs.readFileSync(path.join(M, 'dataset-metadata.json'), 'utf8') : '';
  if (!/"?is_?private\\?"?\s*:\s*true/i.test(mt) || !await privato('datasets', u, ds)) throw new Fermo('privato');
  fs.rmSync(path.join(D, 'vuoto.txt')); fs.writeFileSync(path.join(D, 'ingresso.enc'), dati);
  if (!kg('datasets', 'version', '-p', D, '-m', 'x', { s: 600 }).ok || !await pronto('ingresso.enc')) throw new Fermo('kaggle', 'Il file cifrato non si carica.');
  console.log('ingresso cifrato caricato, contenitore privato');
  // 2. lavoro
  const sigla = crypto.randomBytes(8).toString('hex'), cfg = { sigla, canale: `${process.env.GITHUB_SERVER_URL || 'https://github.com'}/${process.env.GITHUB_REPOSITORY}/releases/download/avatar-chiave-${process.env.GITHUB_RUN_ID}-${process.env.GITHUB_RUN_ATTEMPT}/c`, impronta: crypto.createHash('sha256').update(dati).digest('hex'), fotogrammi: clip.fotogrammi, fps: LIMITI.fps, lato: LIMITI.lato, semi: [seme, seme + 11], parla: { shift: 8, passi: 6, voce: 1.3 } };
  fs.writeFileSync(path.join(Q, 'lavoro.py'), sessione(cfg, pubblica));
  fs.writeFileSync(path.join(Q, 'kernel-metadata.json'), JSON.stringify({ id: `${u}/${n}`, title: n.replace(/-/g, ' '), code_file: 'lavoro.py', language: 'python', kernel_type: 'script', is_private: 'true', enable_gpu: 'true', enable_internet: 'true', dataset_sources: [`${u}/${ds}`], competition_sources: [], kernel_sources: [], model_sources: [] }));
  const fine = fineCoda(scadenze, coda);   // il caricamento può essere stato lento: si ricontrolla prima di far partire la sessione
  const p = kg('kernels', 'push', '-p', Q, '-t', String(LIMITI.tettoSessione), '--accelerator', 'NvidiaTeslaT4');
  if (!p.ok || !/successfully pushed/i.test(p.t)) throw new Fermo('kaggle', 'Il lavoro non è stato accettato.');
  await dormi(5); if (!await privato('code', u, n)) throw new Fermo('privato');
  console.log('lavoro in coda su Kaggle, privato'); fs.rmSync(W, { recursive: true, force: true });
  // 3. certificato: solo dal log del nostro kernel, letto con l'account, con la sigla di questo lancio
  let prima = '', muto = 0, partita = 0;
  for (;;) {
    const s = stato(u, n); if (s !== prima) { console.log('stato: ' + ({ QUEUED: 'in coda', RUNNING: 'partito', MUTO: 'Kaggle non risponde' }[s] || 'fermo')); prima = s; }
    if (s === 'MUTO') { if (++muto > 20) throw new Fermo('kaggle'); } else muto = 0;
    if (!partita && /^(RUNNING|COMPLETE|ERROR|CANCEL)/.test(s)) { partita = Date.now(); vista = true; out({ partita }); }
    if (/^(COMPLETE|ERROR|CANCEL)/.test(s)) throw new Fermo('calcolo', 'La sessione si è chiusa subito.');
    if (s === 'RUNNING') {
      const t = kg('kernels', 'logs', '-f', `${u}/${n}`, { s: 25 }).t, m = t.includes('sigla ' + sigla) && /CERT (-----BEGIN CERTIFICATE-----\|(?:[A-Za-z0-9+/=]+\|)+-----END CERTIFICATE-----)\|/.exec(t);
      if (m) { out({ busta: chiusa(k, m[1].replace(/\|/g, '\n') + '\n') }); console.log('sessione riconosciuta, chiave chiusa per il suo certificato'); return; }
    }
    // partita in tempo: prima del certificato installa i programmi, qualche minuto
    if (Date.now() > (partita ? partita + minuti(LIMITI.avvioMinuti) : fine)) throw new Fermo(partita ? 'chiave' : 'coda');
    await dormi(s === 'RUNNING' ? 5 : 60);
  }
}
async function ritira(dir, chiave) {
  const u = await utente(), n = nome(), fine = Date.now() + minuti(LIMITI.tettoSessione / 60 + 30); let s, muto = 0;
  for (;;) { s = stato(u, n); if (/^(COMPLETE|ERROR|CANCEL)/.test(s)) break; if (s === 'MUTO') { if (++muto > 20) throw new Fermo('kaggle'); } else muto = 0; if (Date.now() > fine) throw new Fermo('calcolo', 'Tempo finito.'); await dormi(60); }
  out({ finita: Date.now() }); const log = kg('kernels', 'logs', `${u}/${n}`).t.replace(/\\u([0-9a-f]{4})/g, (_, h) => String.fromCharCode(parseInt(h, 16))), f = [...log.matchAll(/FINE: ([a-zà-ú0-9 ,']{3,90})/gi)].pop(), detto = f ? f[1].trim() : '';
  const du = [...log.matchAll(/\[ *(\d+)s\]/g)].pop(); if (du) out({ sessione_s: du[1] });
  console.log('sessione finita: ' + (detto || 'senza esito'));
  if (/chiave non/.test(detto)) throw new Fermo('chiave');
  const G = fs.mkdtempSync(path.join(os.tmpdir(), 'rit-')); await kgr('kernels', 'output', `${u}/${n}`, '-p', G, '-o', '-q', { s: 900 });
  const e = path.join(G, 'uscita.enc'), c = path.join(G, 'uscita.key'); if (!fs.existsSync(e) || !fs.existsSync(c)) throw new Fermo('calcolo', detto ? 'Motivo: ' + detto + '.' : '');
  fs.mkdirSync(dir, { recursive: true }); const kf = path.join(G, 'k');
  try {
    fs.writeFileSync(kf, crypto.privateDecrypt({ key: chiave, padding: crypto.constants.RSA_PKCS1_OAEP_PADDING, oaepHash: 'sha256' }, fs.readFileSync(c)), { mode: 0o600 });
    const tar = ssl(['enc', '-d', '-aes-256-cbc', '-pbkdf2', '-md', 'sha256', '-pass', 'file:' + kf], fs.readFileSync(e));
    if (spawnSync('tar', ['-xf', '-', '--no-same-owner'], { cwd: dir, input: tar }).status !== 0) throw new Error();
  } catch (x) { throw new Fermo('calcolo', 'Il risultato non si apre.'); } finally { fs.rmSync(G, { recursive: true, force: true }); }
  for (const x of fs.readdirSync(dir)) if (!/^v[12]\.mp4$/.test(x)) fs.rmSync(path.join(dir, x), { recursive: true, force: true });
  if (!fs.readdirSync(dir).length) throw new Fermo('calcolo'); console.log('versioni ritirate: ' + fs.readdirSync(dir).length);
}
async function pulisci(tutto) {
  const u = await utente(); let b = await togli(u, nome()); const fermata = Date.now(); if (tutto) { const r = resti(u); b = b && !!r && !r.length; } out({ pulito: b, fermata });
  console.log(b ? 'su Kaggle non resta niente di questo lancio' : 'ATTENZIONE: su Kaggle resta qualcosa, lo toglie il prossimo lancio'); if (!b) process.exitCode = 1;
}
module.exports = { dove, fineCoda, sessione, impacchetta, chiusa, PRE };
if (require.main === module) {
  const [c, a] = process.argv.slice(2), chiave = process.env.CHIAVE || ''; delete process.env.CHIAVE;
  esci(async () => {
    if (!process.env.KAGGLE_API_TOKEN) throw new Fermo('configurazione');
    const D = () => require('./dati.js').controlla(require('../video/consegna.js').datiEvento());
    if (c === 'quota') { const d = D(); await quota(d.tetto, d.pulizia); } else if (c === 'spedisci') { const d = D(); let e; try { e = require('../video/consegna.js').apri(d, chiave).e; } catch (x) { throw new Fermo('dati', 'La busta della consegna non si apre.'); } await spedisciOPassa(a, d.seme, chiave, e.filter(x => x.id === 'aspetto' || x.id === 'voce').map(x => Number(x.scadenza) || 0)); } else if (c === 'ritira') await ritira(a, chiave); else if (c === 'pulisci') { let p = false; try { p = !!D().pulizia; } catch (x) { /* dati illeggibili: si toglie solo questo lancio */ } await pulisci(p); } else throw new Fermo('errore');
  });
}
