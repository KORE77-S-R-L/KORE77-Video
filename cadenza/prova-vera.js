/**
 * La sessione dell'addestramento con i programmi e i modelli veri, senza scheda: stesso Python e stessi pacchetti della macchina di Colab, voce di sintesi
 * (espeak-ng), pochissimi passi. Qui si vede se una versione nuova di una libreria rompe un passo, prima di accendere una T4. Gira in cadenza-vera.yml.
 *   node cadenza/prova-vera.js base <file>    pacchetti già presenti su Colab che la sessione guarda o usa, per pip
 *   node cadenza/prova-vera.js allena         dati, un giro, macchina persa, ripresa, secondo giro, inizio del confronto; poi il solo ascolto (2/1/2027):
 *                                             due voci a forza diversa dalla cadenza appena salvata, senza addestrare
 *   node cadenza/prova-vera.js esame          dati, confronto, esame, chiusura e consegna; l'addestramento qui è saltato, i pesi restano quelli iniziali
 *   node cadenza/prova-vera.js tutto          una cosa dopo l'altra come su Colab, con due riprese e tutte le voci: circa mezz'ora, solo a mano
 *   node cadenza/prova-vera.js orecchio       Whisper large-v3, quello vero: nel giro intero ce n'è uno piccolo
 * Che cosa cambia rispetto a Colab: 'cuda' diventa 'cpu', i calcoli misti sono a bfloat16. Quindi non dice niente su memoria e tempi della scheda.
 */
'use strict';
const fs = require('fs'), os = require('os'), path = require('path'), crypto = require('crypto'), assert = require('assert'), { spawn, spawnSync } = require('child_process');
const K = crypto.generateKeyPairSync('rsa', { modulusLength: 2048, publicKeyEncoding: { type: 'spki', format: 'pem' }, privateKeyEncoding: { type: 'pkcs8', format: 'pem' } }); process.env.CHIAVE = K.privateKey;   // prima di addestra.js
const A = require('./addestra.js'), P = require('../avatar/ponte.js'), LIMITI = require('./limiti.json'), sha = b => crypto.createHash('sha256').update(b).digest('hex'), testo = f => fs.readFileSync(path.join(__dirname, f), 'utf8').replace(/\r/g, '');
const W = path.join(os.tmpdir(), 'prova-vera'), KH = W + '/kh', PY = process.env.PYTHON || 'python', fai = (c, ...a) => { const r = spawnSync(c, a, { encoding: 'utf8', maxBuffer: 1 << 28 }); assert.strictEqual(r.status, 0, c + ': ' + (r.stderr || r.error)); return r.stdout; };
const WHIS = "('openai/whisper-large-v3','06f233fe06e710322aca913c1bc4249a0d71fce1')", PICCOLO = "('openai/whisper-tiny','169d4a4341b33bc18d8881c4b69c2e104e1cc0af')";
// l'elenco pubblico di Google di quello che c'è sulla macchina con la scheda, a una data fissa
const COLAB = 'https://raw.githubusercontent.com/googlecolab/backend-info/04889d6f9d4c31b82fac63c95fb4133bd2f2c3f3/pip-freeze.gpu.txt', ALTRI = ['torch', 'torchaudio', 'numpy', 'setuptools', 'wheel', 'sympy', 'networkx', 'jinja2', 'mpmath', 'markupsafe', 'audioread', 'standard-aifc', 'standard-sunau', 'standard-chunk', 'audioop-lts'];

async function base(f) {
  const r = await fetch(COLAB); assert.ok(r.ok); const nome = x => x.toLowerCase().replace(/[-_.]+/g, '-'), miei = new Set(Object.keys(JSON.parse(testo('pacchetti.json')).pacchetti).concat(ALTRI));
  const q = (await r.text()).split(/\r?\n/).map(x => /^([\w.-]+)==([\w.+]+)$/.exec(x)).filter(m => m && miei.has(nome(m[1]))).map(m => m[1] + '==' + m[2].replace(/\+cu\d+$/, '+cpu')); assert.ok(q.length > 40, 'elenco di Colab troppo corto'); fs.writeFileSync(f, q.join('\n') + '\n'); console.log(q.join(' '));
}
/** Voce di sintesi: frasi inventate, parlate da espeak-ng in tre modi. Stessi nomi e formati dei dati veri. */
function dati(D) {
  const chi = ['La casa editrice', 'Il nostro cliente', 'Una piccola impresa', 'La squadra di vendita', 'Il capo del progetto', 'Chi lavora in negozio'], cosa = ['presenta ogni mese una proposta', 'decide di usare un servizio diverso', 'prepara con cura la visita', 'racconta la storia di un prodotto', 'controlla ogni cosa due volte', 'chiede una risposta alle persone'], come = ['per capire cosa desidera chi compra', 'e poi misura il risultato con cura', 'senza perdere tempo in lunghe riunioni'];
  const frase = i => `${chi[i % 6]} ${cosa[(i * 5 + Math.floor(i / 6)) % 6]} ${come[i % 3]}.`, R = []; for (const x of ['pezzi', 'rif', 'fono']) fs.mkdirSync(path.join(D, x), { recursive: true });
  const dillo = (t, voce, v, f) => { fai('espeak-ng', '-v', voce, '-s', String(v), '-w', W + '/e.wav', t); fai('ffmpeg', '-v', 'error', '-y', '-i', W + '/e.wav', '-ar', /flac$/.test(f) ? '16000' : '24000', '-ac', '1', f); return Number(fai('ffprobe', '-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', f)); };
  for (const [src, n, voce] of [['alfa', 38, 'it+m3'], ['beta', 4, 'it+m3']]) for (let i = 0; i < n; i++) { const nome = `${src}-${String(i).padStart(2, '0')}`, t = frase(i + (src === 'beta' ? 40 : 0)); R.push({ n: nome, s: dillo(t, voce, 150 + i % 3 * 8, path.join(D, 'pezzi', nome + '.flac')), g: t, t }); }
  dillo(frase(3) + ' ' + frase(4), 'it+m3', 155, path.join(D, 'rif', 'N.wav')); const s = (n, x) => fs.writeFileSync(path.join(D, n), JSON.stringify(x)), corta = 'Ogni mese la casa cambia una cosa.', ss = t => t.replace(/([aeiou])s(?=[aeiou])/g, '$1ss');
  s('rif/trascrizioni.json', R); s('rif/frasi.json', { sviluppo: [], esame: [[corta, ss(corta)]] }); s('fonti.json', { fuori: ['beta'], vere: [['alfa', 2]], centro: ['beta'] });
  // come nei dati veri: con numpy 2 l'indice dell'allineamento va riportato a intero
  fs.writeFileSync(path.join(D, 'fono/voce5.py'), testo('../video/voce5.py').replace('k -= B[t, k]', 'k -= int(B[t, k])')); fs.writeFileSync(path.join(D, 'fono/anass.py'), testo('finto/anass.py'));
  fai('openssl', 'req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-keyout', W + '/casa.key', '-out', path.join(D, 'uscita.pem'), '-days', '2', '-subj', '/CN=casa');
  fai('tar', '-C', D, '-cf', W + '/dati.tar', 'pezzi', 'rif', 'fono', 'fonti.json', 'uscita.pem'); console.log(`voce di sintesi: ${R.length} pezzi, da ${Math.min(...R.map(q => q.s)).toFixed(1)} a ${Math.max(...R.map(q => q.s)).toFixed(1)} s`);
}
/** La sessione vera, con le sostituzioni minime contate una per una: se il codice cambia e una non torna più, la prova si ferma. */
function sessione(cfg, whisper, cade, senza) {
  let s = testo('sessione.py'); const cambia = (a, b, quante) => { const n = s.split(a).length - 1; assert.ok(quante ? n === quante : n > 0, `sostituzione di ${a}: ${n}`); s = s.split(a).join(b); };
  cambia("'cuda',torch.float16", "'cpu',torch.bfloat16", 2); cambia("'cuda'", "'cpu'"); cambia('.cuda()', '.cpu()'); cambia('dtype=torch.float16', 'dtype=torch.float32', 1); cambia('q.input_features.half()', 'q.input_features', 1); if (whisper) cambia(WHIS, whisper, 1);
  // qui la voce è finta e il messaggio si può vedere; anche gli errori che la sessione scarta in silenzio devono uscire, se no una libreria rotta passerebbe
  cambia('except Exception: ', 'except Exception: _visto(); '); cambia("    import traceback; esito=", "    import traceback; traceback.print_exc(); esito=", 1);
  cambia('class Fermo(BaseException): pass', "def _visto():\n    if aperto: import traceback; print('SCARTATO',flush=True); traceback.print_exc()\nclass Fermo(BaseException): pass", 1);
  if (senza) {   // niente addestramento e due voci in meno: la prova dell'esame deve stare nei tempi
    cambia('# ===== lavoro\n', 'def addestra(N,TR,VA,passi,lr,lotto,ogni,salva,da=0,seme=7):\n    for p in range(da+ogni,passi+1,ogni): salva(p,1.,1./p)\n# ===== lavoro\n', 1); cambia('((1.,.6) if p==m else (1.,))', '(1.,)', 1); cambia("'mezza':(.6,False),", '', 1);
  }
  if (cade) cambia('# ===== lavoro\n', `chiudi_=chiudi\ndef chiudi():\n    chiudi_()\n    if GEN==${cade}: time.sleep(1); os._exit(9)\n`, 1);
  return s.replace('__CFG__', () => JSON.stringify(cfg)).replace('__PUBBLICA__', () => K.publicKey.trim() + '\n').replace('__PACCHETTI__', () => testo('pacchetti.json').trim());
}
/** Un lancio: ingresso cifrato, sessione, chiave per il suo certificato, ultimo salvataggio. Le righe devono passare anche dal filtro del log pubblico. */
async function lancio(nome, cade, stato, senza, piu) {
  const I = W + '/i', casa = W + '/casa', k = Buffer.from(crypto.randomBytes(32).toString('hex')); for (const d of [I, KH, casa]) fs.rmSync(d, { recursive: true, force: true }); for (const d of [I, KH + '/input', KH + '/working', casa + '/salvo']) fs.mkdirSync(d, { recursive: true });
  fs.copyFileSync(W + '/dati.tar', I + '/dati.tar'); if (stato) fs.writeFileSync(I + '/stato.tar', stato); const b = P.impacchetta(I, ['dati.tar'].concat(stato ? ['stato.tar'] : []), k); fs.writeFileSync(KH + '/input/ingresso-000', b);
  const cfg = Object.assign({}, LIMITI, { sigla: 'prova', canale: 'file://' + KH + '/chiave', cartella: KH, impronta: sha(b), passo_chiave: 1, lora: Object.assign({}, LIMITI.lora, { giri: 2 }), vere_sviluppo: 1, prese: 1 }, piu); fs.writeFileSync(KH + '/lavoro.py', sessione(cfg, PICCOLO, cade, senza));
  console.log(`::group::${nome}`); const log = [], t = Date.now(); await new Promise(bene => { const c = spawn(PY, ['-u', KH + '/lavoro.py'], { stdio: ['ignore', 'pipe', 'inherit'] }); let r = ''; c.stdout.setEncoding('utf8').on('data', d => { r += d; let i; while ((i = r.indexOf('\n')) >= 0) { const x = r.slice(0, i); r = r.slice(i + 1); log.push(x); const m = /CERT (\S+ \S+\|.*-----END CERTIFICATE-----)\|/.exec(x); if (m) fs.writeFileSync(KH + '/chiave', P.chiusa(k, m[1].replace(/\|/g, '\n') + '\n')); else console.log(x); } }); c.on('close', bene); });
  console.log('::endgroup::'); console.log(`${nome}: ${Math.round((Date.now() - t) / 1000)} s`); const L = log.join('\n'), nn = fs.readdirSync(KH + '/working').map(f => /^u(\d+)\.json$/.exec(f)).filter(Boolean).map(m => +m[1]), g = Math.max(0, ...nn);
  assert.ok(g, nome + ': nessun salvataggio'); const u = JSON.parse(fs.readFileSync(`${KH}/working/u${g}.json`, 'utf8')), pp = u.pezzi.map((p, i) => fs.readFileSync(`${KH}/working/u${g}-${String(i).padStart(3, '0')}`)); pp.forEach((p, i) => assert.strictEqual(sha(p), u.pezzi[i].sha256)); fs.writeFileSync(casa + '/salvo/u.enc', Buffer.concat(pp)); fs.writeFileSync(casa + '/salvo/u.key', Buffer.from(u.chiave, 'base64'));
  const kk = W + '/kk'; fs.writeFileSync(kk, crypto.privateDecrypt({ key: K.privateKey, padding: crypto.constants.RSA_PKCS1_OAEP_PADDING, oaepHash: 'sha256' }, fs.readFileSync(casa + '/salvo/u.key'))); const S = W + '/s', tar = spawnSync('openssl', ['enc', '-d', '-aes-256-cbc', '-pbkdf2', '-md', 'sha256', '-pass', 'file:' + kk, '-in', casa + '/salvo/u.enc'], { maxBuffer: 1 << 28 }).stdout; fs.rmSync(S, { recursive: true, force: true }); fs.mkdirSync(S); assert.strictEqual(spawnSync('tar', ['-xf', '-', '-C', S], { input: tar }).status, 0);
  return { L, tar, casa, S, ST: JSON.parse(fs.readFileSync(S + '/stato.json', 'utf8')), json: n => JSON.parse(fs.readFileSync(`${S}/${n}`, 'utf8')) };
}
const numero = x => typeof x === 'number' && Number.isFinite(x), vedi = (nome, x) => { assert.ok(x, 'NON TORNA: ' + nome); console.log('ok   ' + nome); };
/** Ogni riga deve passare dal filtro del log pubblico, e niente deve essersi rotto in silenzio. */
function pulite(...xx) {
  const righe = xx.flatMap(x => x.L.split('\n')).filter(x => /^\[ *\d+s\]/.test(x) && !/ CERT /.test(x)); vedi('ogni riga della sessione passa dal filtro del log', righe.every(x => A.SICURE.test(x)));
  const via = xx.reduce((n, x) => n + (x.L.match(/^SCARTATO$/gm) || []).length, 0); console.log('errori che la sessione scarta da sola: ' + via); vedi('pochi scarti', via <= 2);
}
const nuova = () => { fs.rmSync(W, { recursive: true, force: true }); fs.mkdirSync(W, { recursive: true }); dati(W + '/d'); };
async function allena() {
  nuova();
  const a = await lancio('1. dati e primo giro, poi la macchina si perde', 2); vedi('dati e giro 1 salvati', a.ST.fase === 'addestramento' && a.ST.giro === 1 && numero(a.ST.per[0][1]) && numero(a.ST.per[0][2])); const D = a.json('dati.json'); vedi('divisione dei pezzi', D.vere.length === 2 && D.prova.length === 24 && D.treno.length >= 8 && D.vere.every(q => /ss/.test(q.ss)));
  const b = await lancio('2. ripresa: secondo giro e prime due voci, poi la macchina si perde', 3, a.tar); vedi('ripresa dal giro 1', /ripresa: giri fatti 1, voci provate 0/.test(b.L) && !/giro 1 di/.test(b.L) && /giro 2 di 2/.test(b.L)); vedi('due voci salvate', b.ST.fase === 'confronto' && b.ST.fatti.length === 2); vedi('misure delle frasi vere', b.json('vere.json').every(q => numero(q.timbro) && numero(q.pr.tono_esc) && numero(q.pr.sc)));
  pulite(a, b); return b;
}
async function allenaEAscolto() { await soloAscolto(await allena()); }   // insieme: l'esame da solo sta già vicino al tempo massimo del lavoro
function finita(c, esame) {
  vedi('finita', /FINE: riuscito/.test(c.L) && c.ST.fase === 'fine' && !!c.ST.scelta);
  const Q = c.json('sviluppo.json').concat(c.json('esame.json')); console.log(`prese: ${Q.length}, misurate ${Q.filter(q => numero(q.ritmo5)).length}, con tono ${Q.filter(q => numero(q.tono_esc)).length}, confrontate con la frase vera ${Q.filter(q => q.vic).length}, con parole ${Q.filter(q => q.letto).length}`); console.log(JSON.stringify(c.json('riassunti-esame.json')));
  vedi('timbro di ogni presa', Q.every(q => numero(q.timbro))); vedi('finitura della voce', Q.filter(q => numero(q.ritmo5)).length >= Q.length * .8); vedi('misure di cadenza', Q.filter(q => numero(q.tono_esc)).length >= Q.length * .8); vedi('confronto con la frase vera', Q.some(q => q.vic)); vedi('parole lette', Q.filter(q => q.letto).length >= Q.length * .8); vedi('frasi da ascoltare', fs.readdirSync(c.S + '/esame').length === esame);
  fs.copyFileSync(W + '/d/uscita.pem', c.casa + '/uscita.pem'); const f = A.prepara(c.casa, W + '/fuori'), n = fs.readdirSync(W + '/fuori').sort(); console.log(JSON.stringify(f), n.join(' ')); vedi('consegna: parti per i video, ascolto e file intero', f.fase === 'fine' && f.ascolto === 'tutto' && ['ascolto.cms', 'cadenza-1.ke1', 'lora.cms'].every(x => n.includes(x)));
  pulite(c);
}
async function esame() { nuova(); finita(await lancio('dati, confronto, esame e chiusura', 0, null, true), 8); }
/** Solo ascolto (2/1/2027): dalla cadenza già pronta, senza addestrare, due voci a forza diversa; torna soltanto l'ascolto. Come lo prepara addestra.js ingresso. */
async function soloAscolto(c) {
  const voci = { nuovass: [1, true], mix: [0.8, true] }, d = W + '/sa'; fs.rmSync(d, { recursive: true, force: true }); fs.mkdirSync(d); fs.copyFileSync(c.S + '/' + fs.readdirSync(c.S).filter(f => /^lora-\d+\.pt$/.test(f)).sort()[0], d + '/lora-1.pt'); fai('tar', '-C', d, '-cf', W + '/sa.tar', 'lora-1.pt');
  fs.rmSync('/tmp/lavoro', { recursive: true, force: true });   // macchina nuova, come su Colab: dopo una macchina persa qui resta il lavoro di prima
  const a = await lancio('solo ascolto: due voci dalla cadenza pronta', 0, fs.readFileSync(W + '/sa.tar'), true, { ascolto: voci }); vedi('solo ascolto finito senza addestrare', /FINE: riuscito/.test(a.L) && a.ST.fase === 'fine' && a.ST.giro === 0 && !/giro \d|confronto \d/.test(a.L) && /esame 2 di 2/.test(a.L));
  const Q = a.json('esame.json'), n = fs.readdirSync(a.S + '/esame').map(f => f.split('-')[0]).sort().join(); vedi('solo le voci chieste, stesse frasi', a.ST.fatti.join() === 'esame nuovass,esame mix' && n === 'mix,mix,nuovass,nuovass' && Q.length === 4 && Q.every(q => numero(q.timbro)) && new Set(Q.map(q => q.i)).size === 2 && a.ST.scelta.nome === 'nuovass' && a.ST.scelta.forza === 1);
  fs.copyFileSync(W + '/d/uscita.pem', a.casa + '/uscita.pem'); fs.writeFileSync(W + '/ev.json', JSON.stringify({ inputs: { dati: JSON.stringify({ ascolto: { voci } }) } })); process.env.GITHUB_EVENT_PATH = W + '/ev.json'; fs.rmSync(W + '/fuori', { recursive: true, force: true });
  const f = A.prepara(a.casa, W + '/fuori'), nn = fs.readdirSync(W + '/fuori'); delete process.env.GITHUB_EVENT_PATH; console.log(JSON.stringify(f), nn.join(' ')); vedi('consegna: solo ascolto.cms', f.solo_ascolto === true && f.ascolto === 'tutto' && nn.join() === 'ascolto.cms'); pulite(a);
}
async function tutto() {
  const b = await allena(), c = await lancio('3. ripresa: resto del confronto, esame e chiusura', 0, b.tar); vedi('ripresa dalla terza voce', /voci provate 2/.test(c.L) && !/confronto [12] di/.test(c.L)); finita(c, 10);
}
/** Solo il riconoscitore grande, con la stessa funzione della sessione. */
async function orecchio() {
  fs.rmSync(W, { recursive: true, force: true }); fs.mkdirSync(W, { recursive: true }); const t = 'La casa editrice presenta ogni mese una nuova proposta.'; fai('espeak-ng', '-v', 'it+m3', '-s', '145', '-w', W + '/e.wav', t); fai('ffmpeg', '-v', 'error', '-y', '-i', W + '/e.wav', '-ar', '16000', '-ac', '1', W + '/e.flac');
  const s = sessione({ cartella: KH, entro: 9e9, ram_minima: .1 }).split('# ===== lavoro\n')[0] + `installa(); os.makedirs(P,exist_ok=True)\nfrom huggingface_hub import snapshot_download as s\ns(WHIS[0],revision=WHIS[1],allow_patterns=['*.json','*.txt','model.safetensors']); dico('modello pronto'); import numpy as np\nx=carica16('${W}/e.flac'); o=orecchio()([x,np.zeros(16000,np.float32)]); dico('letto',o); assert 'editrice' in o[0].lower() and len(o)==2; dico('ORECCHIO A POSTO')\n`;
  fs.writeFileSync(W + '/o.py', s); assert.strictEqual(spawnSync(PY, ['-u', W + '/o.py'], { stdio: 'inherit' }).status, 0);
}
const [c, x] = process.argv.slice(2); ({ base, allena: allenaEAscolto, esame, tutto, orecchio })[c](x).then(() => console.log('PROVA RIUSCITA'), e => { console.log(e && e.stack); process.exitCode = 1; });
