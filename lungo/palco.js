/**
 * Palco (26/12, secondo video): il video e una pagina sola animata (lungo/palco/<nome>.html), non le scene della libreria.
 * copione.palco dice quale, copione.inizi [[inizio, voce_da, voce_a] per frase] sono i tempi veri della voce, gli stessi del mix.
 *   node lungo/palco.js monta <copione.json> <tempi.json> <prog>    mette il palco al posto di prog/index.html (capitoli e sottotitoli restano)
 *   node lungo/palco.js controlla <video.mp4> <tempi.json> [file dei motivi]      FERMA ogni video lungo, con o senza palco (28/12): immagine
 *     ferma oltre 4 s, ferma per piu del 10% del tempo fino alla fine della voce, schermo quasi vuoto. Una misura che non riesce vale NO.
 *     Taratura: "Sito lento" 1%, il montaggio automatico a schede bocciato 63%.
 *   node lungo/palco.js prova       controlli con dati finti
 */
'use strict';
const fs = require('fs'), path = require('path');
const { execFileSync } = require('child_process');
const FERMO_MAX = 4, QUOTA_MAX = 0.10, VUOTO_MAX = 3, FPS = 12, W = 480, H = 270;

/** I punti [secondo del video, secondo della pagina] del palco devono dire gli stessi secondi del mix. */
function coerenti(punti, T, tol = 0.02) {
  const ko = [];
  if (punti.length !== 2 * T.frasi.length + 2) return ['punti del palco e frasi non corrispondono'];
  punti.forEach((p, i) => { if (i && !(p[0] > punti[i - 1][0] && p[1] >= punti[i - 1][1])) ko.push(`tempi del palco non crescenti al punto ${i}`); });
  T.frasi.forEach((f, i) => { const v = f.voce; if (!v || Math.abs(punti[1 + 2 * i][0] - v[0]) > tol || Math.abs(punti[2 + 2 * i][0] - v[1]) > tol) ko.push(`frase ${i + 1}: palco e mix con tempi diversi`); });
  if (Math.abs(punti[punti.length - 1][0] - T.dur) > tol) ko.push('durata del palco diversa dal mix');
  return ko;
}

function monta(copF, tempiF, prog) {
  const cop = JSON.parse(fs.readFileSync(copF, 'utf8')), T = JSON.parse(fs.readFileSync(tempiF, 'utf8'));
  if (!/^[a-z0-9-]{1,60}$/.test(String(cop.palco || ''))) throw new Error('palco non valido');
  const h = fs.readFileSync(path.join(__dirname, 'palco', cop.palco + '.html'), 'utf8');
  const m = h.match(/const PUNTI=(\[\[.*?\]\]);/); if (!m) throw new Error('punti del palco mancanti');
  const ko = coerenti(JSON.parse(m[1]), T); if (ko.length) throw new Error(ko.join('; '));
  for (const f of ['gsap.min.js', 'logo.png', 'Montserrat-ExtraBold.otf', 'Montserrat-Bold.otf', 'Inter-Regular.otf']) if (!fs.existsSync(path.join(prog, 'assets', f))) throw new Error('manca assets/' + f);
  fs.writeFileSync(path.join(prog, 'index.html'), h);
  console.log(`palco ${cop.palco}: ${T.frasi.length} frasi con gli stessi tempi del mix, ${T.dur} s`);
}

/** quota di punti cambiati sotto lo 0,3% in 0,25 s = fermo (stessa misura di misura-fermo.js); quasi vuoto = 95,5% dello schermo in 20 toni. */
function misura(b, n, fine = Infinity) {
  const N = Math.floor(b.length / n), fermi = [], vuoti = []; let run = 0, tot = 0, q = 0, vr = 0;
  for (let i = 0; i <= N; i++) {
    let v = false, f = false;
    if (i < N) {
      const h = new Uint32Array(256); for (let k = 0; k < n; k++) h[b[i * n + k]]++;
      let mx = 0; for (let a = 0; a < 256; a++) { let c = 0; for (let k = 0; k < 20 && a + k < 256; k++) c += h[a + k]; mx = Math.max(mx, c); }
      v = 1 - mx / n < 0.045;
      if (i >= 3) { let c = 0; for (let k = 0; k < n; k++) if (Math.abs(b[i * n + k] - b[(i - 3) * n + k]) > 12) c++; f = c / n < 0.003; if (i / FPS <= fine) { tot++; if (f) q++; } }
    }
    if (v) vr++; else { if (vr) vuoti.push([(i - vr) / FPS, vr]); vr = 0; }
    if (f) run++; else { if (run) fermi.push([(i - run) / FPS - 0.25, run / FPS + 0.25]); run = 0; }
  }
  return { quota: tot ? q / tot : 0, fermi, vuoti };
}

function giudizio(m, fine) {
  const ko = [];
  if (!(m.quota <= QUOTA_MAX)) ko.push(`immagine ferma per il ${Math.round(m.quota * 100)}% del tempo, al massimo ${QUOTA_MAX * 100}%`);
  for (const [a, d] of m.fermi) { const x = Math.min(a + d, fine) - a; if (x > FERMO_MAX) ko.push(`immagine ferma ${x.toFixed(1)} s da ${a.toFixed(1)} s`); }
  for (const [a, k] of m.vuoti) if (k > VUOTO_MAX) ko.push(`schermo quasi vuoto per ${(k / FPS).toFixed(1)} s da ${a.toFixed(1)} s`);
  return ko;
}

/** Secondo in cui finisce la voce: da tempi.json, con o senza i campi voce del palco. */
function fineVoce(T) { const f = ((T || {}).frasi || []).slice(-1)[0] || {}; return f.voce ? f.voce[1] : f.start + f.dur; }

function controllaVideo(f, tempiF, motivi) {
  let ko;
  try {
    const fine = fineVoce(JSON.parse(fs.readFileSync(tempiF, 'utf8'))); if (!(fine > 0)) throw new Error('fine della voce non letta');
    const b = execFileSync(process.env.FFMPEG || 'ffmpeg', ['-nostdin', '-v', 'error', '-i', f, '-vf', `fps=${FPS},scale=${W}:${H},format=gray`, '-f', 'rawvideo', '-'], { maxBuffer: 2 ** 31 - 1, stdio: ['ignore', 'pipe', 'pipe'] });
    if (b.length / (W * H) < fine * FPS - 2) throw new Error('video piu corto della voce');
    const m = misura(b, W * H, fine), lungo = m.fermi.filter(x => x[0] < fine).reduce((a, x) => Math.max(a, Math.min(x[0] + x[1], fine) - x[0]), 0); ko = giudizio(m, fine);
    console.log(`fermo ${Math.round(m.quota * 100)}% fino alla fine della voce, tratto piu lungo ${lungo.toFixed(1)} s`);
  } catch (e) { ko = ['misura dei tratti fermi non riuscita: ' + String(e.message).split('\n')[0].slice(0, 160)]; }
  if (!ko.length) return;
  if (motivi) { fs.mkdirSync(path.dirname(motivi), { recursive: true }); fs.writeFileSync(motivi, ko.slice(0, 20).map(x => x + '\n').join('')); }
  console.error('IL VIDEO NON PASSA:\n- ' + ko.join('\n- ')); process.exit(1);
}

function prova() {
  const assert = require('assert'), n = 400, q = (v, x) => { const a = Buffer.alloc(n, 40); a.fill(200, 0, 100); a.fill(v, 100, 100 + (x || 0)); return a; };
  const muove = k => Array.from({ length: k }, (_, i) => q(i % 2 ? 90 : 150, 60)), ferma = k => Array.from({ length: k }, () => q(90, 60)), vuota = k => Array.from({ length: k }, () => Buffer.alloc(n, 40));
  const g = (l, fine = 99) => giudizio(misura(Buffer.concat(l), n, fine), fine);
  assert.deepStrictEqual(g([...muove(400), ...ferma(40), ...muove(24)]), []);
  assert.ok(/ferma/.test(g([...muove(24), ...ferma(60), ...muove(24)]).join()));
  assert.deepStrictEqual(g([...muove(24), ...ferma(90)], 2), []);   // coda senza voce
  // 28/12: tanti tratti fermi brevi, nessuno oltre 4 s: conta la somma
  const somma = g(Array.from({ length: 6 }, () => [...muove(12), ...ferma(36)]).flat()); assert.ok(somma.length === 1 && /ferma per il \d+% del tempo, al massimo 10%/.test(somma[0]), somma.join());
  assert.ok(giudizio({ quota: NaN, fermi: [], vuoti: [] }, 5).length === 1);
  assert.strictEqual(fineVoce({ frasi: [{ start: 1, dur: 2 }] }), 3); assert.strictEqual(fineVoce({ frasi: [{ start: 1, dur: 2, voce: [1.1, 2.8] }] }), 2.8); assert.ok(!(fineVoce({}) > 0));
  // il workflow la fa valere per ogni video, non solo con un palco, e il motivo arriva a K-Hub
  const yml = fs.readFileSync(path.join(__dirname, '..', '.github', 'workflows', 'video-lungo.yml'), 'utf8');
  const giro = (/\n {10}monta\(\) \{\n([\s\S]*?)\n {10}\}\n/.exec(yml) || [])[1] || '';   // 30/12: il montaggio e una funzione, che con l avatar si puo rifare
  assert.ok(/(^|\n) {12}node lungo\/palco\.js controlla muto\.mp4 tempi\.json ko\/montaggio\.txt/.test(giro) && /\n {10}else monta; fi\n/.test(yml) && /avatar-ko\.json; monta\n/.test(yml), 'la misura dei tratti fermi non vale per tutti i video');
  assert.deepStrictEqual(g([...muove(24), ...vuota(3), ...muove(24)]), []);
  assert.ok(/vuoto/.test(g([...muove(24), ...vuota(4), ...muove(24)]).join()));
  const T = { dur: 5, frasi: [{ voce: [0.3, 1] }, { voce: [2, 3] }] }, P = [[0, 0], [0.3, 0], [1, 1.2], [2, 2], [3, 3], [5, 6]];
  assert.deepStrictEqual(coerenti(P, T), []);
  assert.ok(coerenti(P, { dur: 5, frasi: [{ voce: [0.3, 1] }, { voce: [2.1, 3] }] }).length === 1);
  assert.ok(coerenti(P, { dur: 6, frasi: T.frasi }).length === 1 && coerenti(P.slice(1), T).length === 1);
  console.log('prova del palco: ok');
}

if (require.main === module) {
  const [m, a, b, c] = process.argv.slice(2);
  if (m === 'monta') monta(a, b, c); else if (m === 'controlla') controllaVideo(a, b, c); else if (m === 'prova') prova(); else { console.error('uso: palco.js monta | controlla | prova'); process.exit(2); }
}
