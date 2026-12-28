/**
 * I cancelli dei video lunghi tutti insieme (28/12): un video finto che passa e tre sbagliati di proposito, ognuno fermato con un motivo leggibile.
 *   node lungo/prova-cancelli.js        ffmpeg, bash e zip; su GitHub anche python3
 * I comandi sono quelli veri di video-lungo.yml: si leggono da li, cosi un cancello tolto o reso solo un avviso fa cadere la prova.
 * Il motivo si guarda in misura.json, scritto dal passo vero del job esito: e quello che legge K-Hub. Nessuna voce, nessuna rete.
 */
'use strict';
const fs = require('fs'), os = require('os'), path = require('path'), assert = require('assert');
const { spawnSync } = require('child_process');
const RADICE = path.join(__dirname, '..'), GH = !!process.env.GITHUB_ACTIONS, DUR = 130, FPS = 12;
const yml = fs.readFileSync(path.join(RADICE, '.github', 'workflows', 'video-lungo.yml'), 'utf8').replace(/\r/g, '');
/** Riga del workflow che comincia cosi, senza commento: una sola, mai condizionata e mai resa innocua. */
function comando(inizio) {
  const r = yml.split('\n').map(x => x.trim()).filter(x => x.startsWith(inizio)); assert.strictEqual(r.length, 1, `${inizio}: ${r.length} righe nel workflow`);
  const c = r[0].replace(/ {3}#.*$/, ''); assert.ok(!/\|\| true/.test(c), inizio + ' solo un avviso'); return c;
}
const MONTAGGIO = [comando('node lungo/scritta.js controlla'), comando('node lungo/palco.js controlla')], FINALE = [comando('node lungo/controllo-finito.js uscita'), comando('node lungo/scene-finite.js uscita')];
const python = ['python3', 'python'].find(p => { const r = spawnSync(p, ['-c', 'print(1)']); return r.status === 0 && String(r.stdout).trim() === '1'; });
if (GH) assert.ok(python, 'python3 mancante su GitHub');

const W = fs.mkdtempSync(path.join(os.tmpdir(), 'cancelli-'));
const testo = (d, f) => (fs.existsSync(path.join(d, f)) ? fs.readFileSync(path.join(d, f), 'utf8') : '');
function bash(d, righe, env) { return spawnSync('bash', ['-e', '-o', 'pipefail', '-c', righe], { cwd: d, encoding: 'utf8', env: Object.assign({}, process.env, env) }); }
const FRASI = Array.from({ length: 26 }, (_, i) => ({ start: 0.8 + i * 4.8, dur: 4 }));
/** Copione e tempi inventati: 5 scene, 26 frasi. */
function dati() {
  const scene = [['titolo', 2], ['schema', 8], ['elenco', 8], ['valori', 7], ['finale', 1]]; let n = 0;
  const cop = { scritta_ai: 'Voce generata con AI', scene: scene.map(([tipo, k]) => ({ tipo, frasi: Array.from({ length: k }, () => `Frase inventata numero ${++n}.`) })) };
  const inizi = scene.map((_, i) => (i ? 0.8 + scene.slice(0, i).reduce((s, x) => s + x[1], 0) * 4.8 - 0.4 : 0));
  return { cop, tempi: { dur: DUR, scene: inizi.map((a, i) => ({ start: a, dur: (inizi[i + 1] || DUR) - a })), frasi: FRASI.slice() } };
}
/** Quadro finto con un blocco chiaro che si muove. x: posizione del blocco nel tempo; scritta: la dicitura della voce. */
function video(nome, x, scritta) {
  const f = path.join(W, nome + '.mp4'); fs.copyFileSync(path.join(RADICE, 'video', 'font', 'Inter-Bold.otf'), path.join(W, 'f.otf'));
  const sc = scritta ? `,drawtext=fontfile=f.otf:text='Voce generata con AI':x=w-tw-82:y=42:fontsize=54:fontcolor=0xFFFCF5:box=1:boxcolor=0x0B1626:boxborderw=22:enable='lt(t,7)'` : '';
  const r = spawnSync(process.env.FFMPEG || 'ffmpeg', ['-nostdin', '-v', 'error', '-y', '-f', 'lavfi', '-i', `color=c=0x2C3B4A:s=1920x1080:r=${FPS}:d=${DUR}`, '-f', 'lavfi', '-i', `color=c=0xF5EDDA:s=560x320:r=${FPS}:d=${DUR}`, '-f', 'lavfi', '-i', `sine=f=300:r=48000:d=${DUR}`,
    '-filter_complex', `[0][1]overlay=x='${x}':y=380${sc}[v]`, '-map', '[v]', '-map', '2:a', '-c:v', 'libx264', '-preset', 'ultrafast', '-pix_fmt', 'yuv420p', '-c:a', 'aac', f], { cwd: W });
  assert.strictEqual(r.status, 0, String(r.stderr)); return f;
}
/** I passi di montaggio e finale su un video. Torna { passo che lo ferma o '', motivi per K-Hub }. */
function giro(nome, file, cambia) {
  const d = path.join(W, 'g-' + nome), x = dati(); if (cambia) cambia(x);
  ['lavoro', 'mix', 'uscita'].forEach(k => fs.mkdirSync(path.join(d, k), { recursive: true })); fs.symlinkSync(path.join(RADICE, 'lungo'), path.join(d, 'lungo'), 'junction');
  fs.writeFileSync(path.join(d, 'lavoro', 'copione.json'), JSON.stringify(x.cop)); ['tempi.json', 'mix/tempi.json'].forEach(f => fs.writeFileSync(path.join(d, f), JSON.stringify(x.tempi)));
  fs.copyFileSync(file, path.join(d, 'muto.mp4')); fs.copyFileSync(file, path.join(d, 'uscita', 'video.mp4'));
  let fermo = '';
  for (const [passo, righe] of [['montaggio', MONTAGGIO], ['finale', FINALE]]) for (const r of righe) { if (fermo) break; if (bash(d, r).status !== 0) fermo = passo; }
  return { fermo, motivi: fermo ? motivi(d, fermo) : [] };
}
/** misura.json come la scrive il job esito. Senza python (in locale) si leggono gli stessi file dei motivi. */
function motivi(d, passo) {
  if (!python) return ['montaggio.txt', 'finale.txt'].flatMap(f => testo(path.join(d, 'ko'), f).split('\n')).filter(Boolean);
  const riga = yml.split('\n').map(x => x.trim()).filter(x => x.startsWith('python3 -c "import json, os; r = dict')); assert.strictEqual(riga.length, 1);
  fs.mkdirSync(path.join(d, 'esito'), { recursive: true });
  const r = bash(d, riga[0].replace(/^python3/, python), { R: 'prepara=success voce=success audio=success ' + (passo === 'montaggio' ? 'montaggio=failure finale=skipped' : 'montaggio=success finale=failure') }); assert.strictEqual(r.status, 0, r.stderr);
  const m = JSON.parse(testo(path.join(d, 'esito'), 'misura.json')); assert.deepStrictEqual([m.esito, m.passo], ['NON PASSA', passo]); return m.non_passa.slice(1);
}
const dico = (n, m) => console.log(`${n}\n${m.map(x => '      ' + x).join('\n')}`);

(async () => {
  try {
    const muove = "60+mod(t*330\\,1200)", buono = video('buono', muove, true);
    let g = giro('buono', buono); assert.deepStrictEqual(g, { fermo: '', motivi: [] }); console.log('ok  video buono: passa tutti i cancelli');

    // 1. troppo fermo: si muove 1,5 s ogni 5, nessun tratto oltre 4 s. Senza palco: prima di oggi passava
    g = giro('fermo', video('fermo', "60+240*floor(mod(t\\,25)/5)+min(mod(t\\,5)\\,1.5)*160", true));
    assert.strictEqual(g.fermo, 'montaggio'); assert.ok(/^immagine ferma per il \d+% del tempo, al massimo 10%$/.test(g.motivi[0]), g.motivi.join()); dico('ok  video troppo fermo: fermato', g.motivi);

    // 2. senza la scritta della voce generata; e con una frase che manca
    g = giro('senza-scritta', video('senza-scritta', muove, false));
    assert.strictEqual(g.fermo, 'montaggio'); assert.ok(/^scritta della voce non visibile a /.test(g.motivi[0]), g.motivi.join()); dico('ok  video senza la scritta della voce: fermato', g.motivi);
    // 28/12, scelta di Dino: bastano le etichette dei canali. Senza scritta_ai lo stesso video passa
    g = giro('scritta-non-chiesta', path.join(W, 'senza-scritta.mp4'), x => { delete x.cop.scritta_ai; });
    assert.deepStrictEqual(g, { fermo: '', motivi: [] }); console.log('ok  scritta non chiesta: il video senza scritta passa');
    g = giro('frase', buono, x => { x.tempi.frasi.splice(13, 1); });
    assert.strictEqual(g.fermo, 'finale'); assert.ok(/^file finito: voce ferma 5\.60 s prima della frase 14$/.test(g.motivi[0]), g.motivi.join()); dico('ok  video con una frase mancante: fermato', g.motivi);

    // 3. consegna sbagliata: indirizzi di un altro lancio, o chiusi con un altra chiave. Niente parte e in chiaro resta solo il foglietto (lo controlla giro)
    const P = require('./prova-privata.js'), altra = require('crypto').generateKeyPairSync('rsa', { modulusLength: 2048, privateKeyEncoding: { type: 'pkcs8', format: 'pem' }, publicKeyEncoding: { type: 'spki', format: 'pem' } }).privateKey;
    try {
      let c = await P.giro(true, P.privateKey, Object.assign(P.busta(P.ID), { lancio: 'b'.repeat(32) }));
      assert.ok(c.f.esito === 'ko' && c.f.motivo === 'indirizzi della consegna non validi' && !c.f.file && !Object.keys(c.presi).length, JSON.stringify(c.f)); dico('ok  consegna di un altro lancio: niente consegnato', [c.f.motivo]);
      c = await P.giro(true, altra); assert.ok(c.f.esito === 'ko' && c.f.motivo === 'indirizzi non leggibili con questa chiave' && !Object.keys(c.presi).length, JSON.stringify(c.f)); dico('ok  consegna con un\'altra chiave: niente consegnato', [c.f.motivo]);
      c = await P.giro(true, P.privateKey); assert.strictEqual(c.f.esito, 'ok'); console.log('ok  consegna giusta: video e resto arrivati, su GitHub solo il foglietto');
    } finally { P.pulisci(); }
  } finally { fs.rmSync(W, { recursive: true, force: true }); }
  console.log('prova dei cancelli: ok' + (python ? '' : ' (senza python: misura.json non scritta, letti i file dei motivi)'));
})().catch(e => { console.error(e); process.exit(1); });
