/**
 * Provini delle riprese (28/12): K-Hub manda le clip candidate, qui si scaricano, si misurano e se ne prendono 6 fotogrammi, solo nel tratto che si
 * userebbe. Li guarda Claude in K-Hub, campo per campo; Apps Script non sa aprire un video. Nessuna voce, nessun montaggio, pochi minuti.
 *   provini: { v: 1, clip: [ { n: posto, id, url, da, a } ] }     al massimo 160 clip
 *   node lungo/provini.js <provini.json> <cartella>     scrive <n>-<id>-<1..6>.jpg (640 px) e provini.json con misure e motivi
 *   node lungo/provini.js --prova
 * Una clip che non si scarica o non si legge resta nell elenco con il motivo: per K-Hub vale NO. Le immagini vanno solo nel Drive privato.
 */
'use strict';
const fs = require('fs'), path = require('path');
const R = require('./riprese.js'), { PIXABAY } = require('./pezzi.js');
const FOTO = 6, MAX = 160, LUCE = [30, 225], FERMO = 0.8;

function controlla(x) {
  if (!x || x.v !== 1 || !Array.isArray(x.clip) || !x.clip.length || x.clip.length > MAX) return ['provini non validi'];
  const visti = new Set();
  return x.clip.flatMap((c, i) => { const k = c && c.n + '-' + c.id, ok = c && Number.isInteger(c.n) && c.n > 0 && c.n < 100 && /^[0-9]{1,12}$/.test(String(c.id)) && PIXABAY.test(String(c.url || '')) && c.da >= 0 && c.a - c.da >= 1 && c.a - c.da <= 30 && !visti.has(k); visti.add(k); return ok ? [] : [`provino ${i + 1} non valido`]; });
}
/** Secondi dei 6 fotogrammi: il centro di 6 parti uguali del tratto. */
const punti = (da, a) => Array.from({ length: FOTO }, (_, k) => Math.round((da + (a - da) * (k + 0.5) / FOTO) * 100) / 100);
function giudica(m) { return m.tagli ? 'ha un taglio nel tratto' : m.luce < LUCE[0] ? 'troppo scura' : m.luce > LUCE[1] ? 'troppo chiara' : m.fermo > FERMO ? 'ferma' : ''; }
function scatta(x, dir, prendi) {
  fs.mkdirSync(dir, { recursive: true });
  const out = x.clip.map(c => {
    const nome = `${c.n}-${c.id}`, f = path.join(dir, nome + '.tmp'), r = { n: c.n, id: String(c.id), da: c.da, a: c.a, foto: [], no: '' };
    try {
      if (!(prendi || R.scarica)(c.url, f)) throw new Error('non scaricata');
      const s = R.sonda(f); if (s.d < c.a - 0.05) throw new Error('piu corta del tratto');
      Object.assign(r, R.misura(f, c.da, c.a)); r.no = giudica(r);
      if (!r.no) punti(c.da, c.a).forEach((t, k) => { const g = `${nome}-${k + 1}.jpg`; R.ff(['-ss', String(t), '-i', f, '-frames:v', '1', '-vf', 'scale=640:-2', '-q:v', '4', path.join(dir, g)]); if (fs.statSync(path.join(dir, g)).size < 500) throw new Error('fotogramma non letto'); r.foto.push(g); });
    } catch (e) { r.no = String(e.message).slice(0, 80); r.foto.forEach(g => fs.rmSync(path.join(dir, g), { force: true })); r.foto = []; }
    fs.rmSync(f, { force: true }); return r;
  });
  fs.writeFileSync(path.join(dir, 'provini.json'), JSON.stringify({ v: 1, clip: out })); return out;
}
module.exports = { controlla, punti, giudica };

function prova() {
  const as = require('assert'), d = fs.mkdtempSync(path.join(require('os').tmpdir(), 'pv-')), U = n => `https://cdn.pixabay.com/v/${n}.mp4`, C = (n, id, x) => Object.assign({ n, id: String(id), url: U(id), da: 1, a: 4 }, x);
  as.deepStrictEqual(controlla({ v: 1, clip: [C(1, 11), C(1, 12)] }), []);
  for (const c of [C(1, 11, { url: 'https://evil.example/1.mp4' }), C(1, '../x'), C(0, 11), C(1, 11, { a: 1.5 }), C(1, 11, { a: 60 }), null]) as.strictEqual(controlla({ v: 1, clip: [c] }).length, 1); as.strictEqual(controlla({ v: 1, clip: [C(1, 11), C(1, 11)] }).length, 1); as.strictEqual(controlla({}).length, 1);
  const p = punti(1, 4); as.ok(p.length === 6 && p[0] > 1 && p[5] < 4, 'solo nel tratto usato');
  const crea = { 11: 'testsrc2=s=640x360:r=24:d=6', 12: 'color=c=0x050505:s=640x360:r=24:d=6', 13: 'color=c=0x708090:s=640x360:r=24:d=6', 14: 'testsrc2=s=640x360:r=24:d=3' };
  const prendi = (u, f) => { const id = u.match(/(\d+)\.mp4$/)[1]; if (id === '16') return false; if (id === '15') R.ff(['-f', 'lavfi', '-i', 'testsrc2=s=640x360:r=24:d=2.5', '-f', 'lavfi', '-i', 'color=c=white:s=640x360:r=24:d=3', '-filter_complex', '[0][1]concat=n=2:v=1', '-f', 'mp4', f]); else R.ff(['-f', 'lavfi', '-i', crea[id], '-f', 'mp4', f]); return true; };
  const o = scatta({ v: 1, clip: [11, 12, 13, 14, 15, 16].map(i => C(1, i)) }, d, prendi);
  as.deepStrictEqual(o.map(x => x.no), ['', 'troppo scura', 'ferma', 'piu corta del tratto', 'ha un taglio nel tratto', 'non scaricata']); as.strictEqual(o[0].foto.length, 6);
  as.deepStrictEqual(fs.readdirSync(d).filter(x => /\.jpg$/.test(x)).sort(), o[0].foto, 'solo i fotogrammi di quelle buone, nessuna clip'); as.ok(!fs.readdirSync(d).some(x => /tmp|mp4/.test(x)));
  as.ok(!R.scarica('https://evil.example/x.mp4', path.join(d, 'x'), () => { throw new Error('chiamato'); })); as.ok(!R.scarica(U(1), path.join(d, 'x'), a => { fs.writeFileSync(path.join(d, 'x'), Buffer.alloc(20000)); return { status: 0, stdout: 'https://evil.example/x' }; }) && !fs.existsSync(path.join(d, 'x')), 'rinvio fuori da pixabay.com');
  fs.rmSync(d, { recursive: true }); console.log('prova dei provini: ok');
}
if (require.main === module) {
  const [f, dir] = process.argv.slice(2);
  if (f === '--prova') prova();
  else { const x = JSON.parse(fs.readFileSync(f, 'utf8')), ko = controlla(x); if (ko.length) { console.error(ko.slice(0, 5).join('\n')); process.exit(3); } const o = scatta(x, dir); console.log(`provini: ${o.length} clip, ${o.filter(c => !c.no).length} da guardare`); o.filter(c => c.no).forEach(c => console.log(`posto ${c.n}: scartata, ${c.no}`)); }
}
