/**
 * Un fotogramma per ogni scena del video finito, a disegno completo, piu uno per ogni frase vera di Dino (27/12, audit: prima se ne guardavano
 * al massimo cinque): node lungo/scene-finite.js <video.mp4> <copione.json> <tempi.json> <cartella> [file dei motivi]      --prova
 * Scrive scena-NN.jpg (960 px) e scene.json (quale scena, che cosa, a che secondo). Li guarda Claude in K-Hub, scena per scena.
 * FERMA il video se un fotogramma manca, se la scena e vuota o se copione e tempi non hanno le stesse scene.
 */
'use strict';
const fs = require('fs'), path = require('path');
const { spawnSync } = require('child_process');
const { quadro, N, VUOTO_PX } = require('./controllo-video.js');
const PRIMA = 0.35;   // secondi prima della fine: tutto e entrato e la scena dopo non e ancora cominciata
const FERME = ['titolo', 'capitolo', 'finale'];   // queste entrano ed escono: si guardano al 70%
const MAX = 80, MAX_PEZZI = 160, FPS = 30, r2 = x => Math.round(x * 100) / 100;

/** Istante della scheda piu vicino a q, da a fino a fine, che nessun pezzo copre; null se non ce n e. */
function scoperto(P, a, q, fine) {
  let meglio = null;
  for (let x = a + 0.4; x < fine - 0.2; x += 0.1) if (!P.some(p => x > p.a - 0.1 && x < p.b + 0.1) && (meglio == null || Math.abs(x - q) < Math.abs(meglio - q))) meglio = x;
  return meglio;
}
/** [{ file, scena, tipo, t }] in ordine; errore se i conti non tornano.
 *  pezzi (28/12, lungo/sopra.js, in fotogrammi): uno a meta di ogni ripresa, e la scheda nell ultimo istante in cui si vede. Senza pezzi tutto come prima. */
function punti(cop, t, pezzi) {
  const sc = (cop || {}).scene || [], ts = (t || {}).scene || [], out = [], P = (pezzi || []).map(p => ({ n: p.n, a: p.f0 / FPS, b: p.f1 / FPS }));
  if (!sc.length || sc.length !== ts.length) throw new Error(`${sc.length} scene nel copione, ${ts.length} nei tempi`);
  sc.forEach((s, i) => {
    const a = ts[i].start, d = ts[i].dur; if (!(a >= 0 && d > 0)) throw new Error(`tempi della scena ${i + 1} non validi`);
    let q = FERME.includes(s.tipo) || d < 1.2 ? a + 0.7 * d : a + d - PRIMA;
    if (P.length) { q = scoperto(P, a, q, a + d); if (q == null) return; }   // scena tutta coperta: la scheda non si vede mai
    out.push({ scena: i + 1, tipo: s.tipo, t: r2(q) });
  });
  (t.veri || []).forEach(v => {
    const f = (t.frasi || [])[v.n - 1]; if (!f) throw new Error(`frase vera ${v.n} senza tempi`);
    const m = f.start + 0.6 * f.dur, i = ts.findIndex(x => m >= x.start && m < x.start + x.dur); out.push({ scena: i + 1, tipo: 'dino', t: r2(m) });
  });
  P.forEach(p => { const m = (p.a + p.b) / 2, i = ts.findIndex(x => m >= x.start && m < x.start + x.dur); if (i < 0) throw new Error(`pezzo ${p.n} fuori dalle scene`); out.push({ scena: i + 1, tipo: 'ripresa', pezzo: p.n, t: r2(m) }); });
  const max = P.length ? MAX_PEZZI : MAX; if (out.length > max) throw new Error(`${out.length} fotogrammi, al massimo ${max}`);
  return out.sort((x, y) => x.t - y.t).map((x, i) => Object.assign({ file: `scena-${String(i + 1).padStart(2, '0')}.jpg` }, x));
}
function ff(a, bin) { const r = spawnSync(process.env.FFMPEG || 'ffmpeg', ['-nostdin', '-v', 'error', '-y'].concat(a), { maxBuffer: 1 << 26 }); if (r.status !== 0) throw new Error('ffmpeg: ' + String(r.stderr).slice(0, 200)); return bin ? r.stdout : null; }
function scatta(video, cop, t, dove) {
  const fp = path.join(dove, 'pezzi-finali.json'), p = punti(cop, t, fs.existsSync(fp) ? JSON.parse(fs.readFileSync(fp, 'utf8')) : null), ko = [];
  p.forEach(x => {
    const f = path.join(dove, x.file);
    fs.rmSync(f, { force: true });
    try { ff(['-ss', String(x.t), '-i', video, '-frames:v', '1', '-vf', 'scale=960:-2', '-q:v', '4', f]); } catch (e) { fs.rmSync(f, { force: true }); }   // oltre la fine ffmpeg sbaglia: manca
    if (!fs.existsSync(f) || fs.statSync(f).size < 1000) { ko.push(`scena ${x.scena}: fotogramma mancante a ${x.t} s`); return; }
    const g = ff(['-i', f, '-vf', 'scale=320:180,format=gray', '-f', 'rawvideo', '-'], true);
    if (g.length !== N || !(quadro(g, 0).pieno >= VUOTO_PX)) ko.push(`scena ${x.scena} (${x.tipo}) vuota a ${x.t} s`);
  });
  fs.writeFileSync(path.join(dove, 'scene.json'), JSON.stringify(p));
  return { p, ko };
}
module.exports = { punti, scatta };

if (require.main === module) {
  const a = process.argv.slice(2);
  if (a[0] === '--prova') process.exit(prova());
  let ko, n = 0;
  try { const e = scatta(a[0], JSON.parse(fs.readFileSync(a[1], 'utf8')), JSON.parse(fs.readFileSync(a[2], 'utf8')), a[3]); ko = e.ko; n = e.p.length; } catch (e) { ko = ['fotogrammi delle scene: ' + e.message]; }
  if (ko.length && a[4]) { fs.mkdirSync(path.dirname(a[4]), { recursive: true }); fs.writeFileSync(a[4], ko.slice(0, 20).map(x => x + '\n').join('')); }
  console.log(ko.length ? ko.map(x => 'KO  ' + x).join('\n') : `scene: ${n} fotogrammi, nessuna vuota`); process.exit(ko.length ? 1 : 0);
}

function prova() {
  let ko = 0; const esito = (n, ok, x) => { if (!ok) ko++; console.log((ok ? 'ok  ' : 'KO  ') + n + (ok ? '' : ': ' + JSON.stringify(x))); };
  const cop = { scene: [{ tipo: 'titolo' }, { tipo: 'schema' }, { tipo: 'elenco' }, { tipo: 'finale' }] };
  const t = { scene: [{ start: 0, dur: 2 }, { start: 2, dur: 3 }, { start: 5, dur: 3 }, { start: 8, dur: 2 }], frasi: [{ start: 2, dur: 1 }, { start: 5, dur: 2 }], veri: [{ n: 2 }] };
  const p = punti(cop, t); esito('una per scena piu la frase vera', JSON.stringify(p.map(x => [x.scena, x.tipo, x.t])) === '[[1,"titolo",1.4],[2,"schema",4.65],[3,"dino",6.2],[3,"elenco",7.65],[4,"finale",9.4]]' && p[4].file === 'scena-05.jpg', p);
  const ferma = (n, c, x, re) => { let m = ''; try { punti(c, x); } catch (e) { m = e.message; } esito(n, re.test(m), m); };
  ferma('scene diverse', cop, { scene: t.scene.slice(1) }, /4 scene nel copione, 3 nei tempi/);
  ferma('tempi non validi', cop, { scene: t.scene.map(x => ({ start: x.start })) }, /non validi/);
  ferma('frase vera senza tempi', cop, Object.assign({}, t, { veri: [{ n: 9 }] }), /frase vera 9/);
  ferma('troppe', { scene: Array(81).fill({ tipo: 'schema' }) }, { scene: Array(81).fill({ start: 0, dur: 2 }) }, /81 fotogrammi/);
  const pz = punti(cop, t, [{ n: 'R1', f0: 60, f1: 120 }, { n: 'R2', f0: 150, f1: 240 }]);
  esito('con le riprese', JSON.stringify(pz.map(x => [x.scena, x.tipo, x.pezzo || ''])) === '[[1,"titolo",""],[2,"ripresa","R1"],[2,"schema",""],[3,"dino",""],[3,"ripresa","R2"],[4,"finale",""]]' && pz[2].t > 4.1 && pz[2].t < 4.9, pz);
  const d = fs.mkdtempSync(path.join(require('os').tmpdir(), 'scene-')), video = (n, filtro) => { const f = path.join(d, n + '.mp4'); ff(['-f', 'lavfi', '-i', 'color=c=#F5EDDA:s=1280x720:r=10:d=10', '-vf', filtro, '-c:v', 'libx264', '-preset', 'ultrafast', '-pix_fmt', 'yuv420p', f]); return f; };
  const box = 'drawbox=x=200:y=200:w=400:h=200:color=#28333A:t=fill';
  let e = scatta(video('buono', box), cop, t, d); esito('scene piene', !e.ko.length && fs.readdirSync(d).filter(x => /^scena-\d\d\.jpg$/.test(x)).length === 5 && JSON.parse(fs.readFileSync(path.join(d, 'scene.json'), 'utf8')).length === 5, e.ko);
  e = scatta(video('vuota', box + ":enable='lt(t,4)+gt(t,5)'"), cop, t, d); esito('una scena vuota', e.ko.length === 1 && /scena 2 \(schema\) vuota/.test(e.ko[0]), e.ko);
  let m = ''; try { const x = scatta(video('corto', box + ',trim=0:8.5'), cop, t, fs.mkdtempSync(path.join(d, 'c-'))); m = x.ko.join(); } catch (x) { m = x.message; } esito('video piu corto dei tempi', /scena 4: fotogramma mancante/.test(m), m);
  fs.rmSync(d, { recursive: true }); console.log(ko ? ko + ' KO' : 'prova delle scene: ok'); return ko ? 1 : 0;
}
