/** Colab finto per prova-colab.js: riga di comando, macchina e sessione. Lo stato sta in un file (FINTO_STATO), i file della macchina in una cartella. */
'use strict';
const fs = require('fs'), path = require('path'), crypto = require('crypto'), { spawnSync } = require('child_process');
const F = process.env.FINTO_STATO, S = JSON.parse(fs.readFileSync(F, 'utf8')), D = S.dir, a = process.argv.slice(2), salva = () => fs.writeFileSync(F, JSON.stringify(S)), dopo = k => a[a.indexOf(k) + 1], dillo = t => fs.writeSync(1, t + '\n');
const ssl = (x, input) => { const r = spawnSync('openssl', x, { input, maxBuffer: 1 << 27, env: Object.assign({}, process.env, { MSYS_NO_PATHCONV: '1' }) }); if (r.status !== 0) throw new Error('openssl'); return r.stdout; }, muori = (t, c) => { fs.writeSync(2, t + '\n'); process.exit(c || 1); };
S.chiamate.push(a.filter(x => !/[\\/]/.test(x)).join(' ')); if (process.env.COLAB_TOKEN || process.env.CHIAVE) S.gettoneVisto = true; if (!fs.existsSync(path.join(process.env.HOME, '.config', 'colab-cli', 'token.json'))) S.senzaGettone = true; salva();
const DINO = { nome: '?', id: 'di-dino', scheda: 'T4' }, rem = x => path.join(D, x.replace(/^content[\\/]/, '')), c = a[0], dormi = ms => Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);
if (c === 'usage') dillo(`Current balance: ${S.unita || (S.chiesta && S.unitaPoi) || 0}.00 compute units\nUsage rate: ${S.consumo || (S.strascico && S.chiamate.filter(x => /^usage/.test(x)).length <= S.strascico && '1.32') || (S.mac.length ? '1.76' : '0.00')}/hr\nActive assignments: ${S.mac.length}`);
else if (c === 'sessions') { if (S.compare >= 0 && S.chiesta && S.compare-- === 0) { S.mac.push({ nome: '?', id: 'm-s-1', scheda: 'T4' }); } salva(); if (S.elencoMuto) muori('HTTP 500'); if (!S.mac.length) dillo('[colab] No active sessions found on server.'); for (const m of S.mac) dillo(`[${m.nome}] ${m.id} | Hardware: ${m.scheda} | Shape: Standard | Variant: GPU`); }
else if (c === 'new') {
  if (S.negata) muori('[colab] Allocation refused (precondition failed). https://colab.research.google.com/x?token=' + 'a'.repeat(60));
  S.chiesta = true; if (S.compare >= 0) { salva(); if (S.annullato) process.kill(process.ppid, 'SIGKILL'); muori('timed out'); }
  S.mac.push({ nome: S.persa ? '?' : dopo('-s'), id: 'm-s-1', scheda: S.altraScheda || 'T4' }); if (S.ancheDino) S.mac.push(DINO); if (S.elencoPoi) S.elencoMuto = true; salva(); if (S.persa) muori('timed out');
  fs.writeFileSync(path.join(process.env.HOME, '.config', 'colab-cli', 'sessions.json'), JSON.stringify({ [dopo('-s')]: { endpoint: 'm-s-1' } })); dillo('[colab] Session READY.');
} else if (c === 'stop') { if (!S.nonSiSpegne) S.mac = S.mac.filter(m => m.nome !== dopo('-s') && m.id !== dopo('-s')); if (S.dinoDopo) { S.mac.push(DINO); S.dinoDopo = false; } salva(); }
else if (c === 'upload') { const f = rem(a[a.length - 1]); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.copyFileSync(a[a.length - 2], f); }
else if (c === 'download') { const f = rem(a[a.length - 2]); if (!fs.existsSync(f)) muori('404'); fs.copyFileSync(f, a[a.length - 1]); }
else if (c === 'exec' && /misura/.test(dopo('-f'))) dillo('[prova] ' + JSON.stringify(Object.assign({ ram: 12.67, libera: 11.4, schede: 1, scheda: 'Tesla T4', memoria: 15360, disco: 70, shm: 5.8, processori: 2, python: '3.12.12' }, S.macchina)));
else if (c === 'exec' && process.env.FINTO_CADENZA) {   // addestramento: gira la sessione vera, con modelli e scheda finti (cadenza/finto/sessione.py)
  const l = fs.readFileSync(rem('content/kh/lavoro.py'), 'utf8'), u = D.replace(/\\/g, '/'), q = x => JSON.stringify(x), finto = fs.readFileSync(path.join(__dirname, '..', '..', 'cadenza', 'finto', 'sessione.py'), 'utf8').replace(/\r/g, '');
  const s = l.replace(/\/content\/kh/g, u + '/kh').replace('file://' + u, 'file:///' + u.replace(/^\//, '')).replace("BASH='/bin/bash'; L='/tmp/lavoro'; K='/dev/shm/k'; P='/tmp/pesi'", `BASH=${q(process.env.BASH_PROVA || '/bin/bash')}; L=${q(u + '/L')}; K=${q(u + '/K')}; P=${q(u + '/P')}`).replace('# ===== lavoro\n', () => finto);
  fs.writeFileSync(rem('content/kh/lavoro.py'), s); const r = spawnSync(process.env.PYTHON || 'python', ['-u', rem('content/kh/lavoro.py')], { stdio: ['ignore', 'inherit', 'pipe'], encoding: 'utf8', env: Object.assign({}, process.env, { PYTHONUTF8: '1' }) }); fs.writeFileSync(path.join(D, 'errori.txt'), r.stderr || '');
  if (r.status !== 0) muori('RuntimeError: Kernel restarting before the code finished.');
} else if (c === 'exec') {
  const l = fs.readFileSync(rem('content/kh/lavoro.py'), 'utf8'), cfg = JSON.parse(/r'''(\{.*\})'''/.exec(l)[1]), P = f => path.join(D, f); S.cfg = cfg; salva(); dillo('[    1s] programmi pronti, 3 pacchetti a versione fissa');
  ssl(['req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-keyout', P('p.pem'), '-out', P('c.pem'), '-days', '2', '-subj', '/CN=lavoro']); const cert = fs.readFileSync(P('c.pem'), 'utf8').replace(/\r/g, '').replace(/\n/g, '|');
  dillo('[    2s] certificato di questa sessione, sigla ' + (S.siglaFalsa || cfg.sigla)); dillo('[    2s] CERT ' + cert);
  const f = rem('content/kh/chiave'); for (let i = 0; !fs.existsSync(f); i++) { if (i > 100) { dillo('[  900s] FINE: la chiave non è arrivata'); process.exit(0); } dormi(50); } dormi(100);
  const k = ssl(['cms', '-decrypt', '-binary', '-inform', 'DER', '-recip', P('c.pem'), '-inkey', P('p.pem')], Buffer.from(fs.readFileSync(f, 'utf8'), 'base64')); fs.writeFileSync(P('i'), k); const e = fs.readFileSync(rem('content/kh/input/ingresso.enc'));
  if (crypto.createHash('sha256').update(e).digest('hex') !== cfg.impronta) throw new Error('impronta'); S.dentro = spawnSync('tar', ['-tf', '-'], { input: ssl(['enc', '-d', '-aes-256-cbc', '-pbkdf2', '-md', 'sha256', '-pass', 'file:' + P('i')], e), encoding: 'utf8' }).stdout.split(/\r?\n/).filter(Boolean); S.chiave = k.toString(); salva();
  dillo(`[picchi] {"libera": ${S.ramLibera || 1.9}, "scheda": 13700, "disco": 33.1}`); if (cfg.in_fila) dillo('[   40s] comando non riuscito: SEGNO_DEL_TESTO'), dillo('SEGNO_DEL_TESTO'); if (S.cade) muori('RuntimeError: Kernel restarting before the code finished.'); if (S.lento) dormi(60000);
  if (S.calcoloKo) { dillo('[  300s] FINE: il programma di calcolo si è chiuso'); dillo('[calcolo] Killed'); process.exit(0); }
  fs.mkdirSync(P('fin'), { recursive: true }); const versioni = cfg.semi.map((_, i) => 'v' + (i + 1)); for (const v of versioni) { fs.writeFileSync(P('fin/' + v + '.mp4'), 'clip ftyp'); const u = crypto.randomBytes(32).toString('hex'); fs.writeFileSync(P('u'), u); fs.mkdirSync(rem('content/kh/working'), { recursive: true });
  fs.writeFileSync(rem('content/kh/working/uscita.enc'), ssl(['enc', '-aes-256-cbc', '-pbkdf2', '-md', 'sha256', '-pass', 'file:' + P('u')], spawnSync('tar', ['-cf', '-', '.'], { cwd: P('fin') }).stdout));
  fs.writeFileSync(rem('content/kh/working/uscita.key'), crypto.publicEncrypt({ key: /-----BEGIN PUBLIC KEY-----[^]*?-----END PUBLIC KEY-----/.exec(l)[0], padding: crypto.constants.RSA_PKCS1_OAEP_PADDING, oaepHash: 'sha256' }, Buffer.from(u)));
  dillo(`[  700s] versione ${v} fatta in 610 s`); dillo('[  705s] uscita cifrata, 0.1 MB'); if (S.cadeDopo) { dormi(1500); muori('RuntimeError: Kernel restarting before the code finished.'); } dormi(cfg.semi.length > 1 ? 800 : 0); }
  dillo(`[  710s] FINE: riuscito, ${versioni.length} versioni`); dillo('[picchi] {"libera": 1.4, "scheda": 13750, "disco": 32.9}');
} else muori('comando ignoto');
