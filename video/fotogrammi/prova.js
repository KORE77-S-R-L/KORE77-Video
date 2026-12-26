// Fotogrammi fermi dei montaggi in lavorazione, senza rendere il video: node video/fotogrammi/prova.js cartella. Solo per i rami di prova.
const fs = require('fs'), path = require('path'), { execFileSync } = require('child_process'), H = require('../hf-reel.js'), pp = require('puppeteer-core');
const OUT = path.resolve(process.argv[2] || 'fotogrammi'), T = [0.6, 3.1, 3.5, 3.76, 3.79, 3.85, 7.6, 12.1, 14.3, 19.5];
const TM = [0.3, 1.5, 2.8, 4, 5.5, 7, 8, 9.5, 11, 12.5, 14, 15.5, 17, 18.5, 20, 21.5];
const LAVORI = [["eco","reel",[0.2,0.75,3.08,7.6,11.9,16.3,19.6]],["eco","reel45",[0.2,0.75,3.08,7.6,11.9,16.3,19.6]],["eco","tiktok",[0.2,0.75,3.08,7.6,11.9,16.3,19.6]],["asset","reel",[0.2,0.75,3.08,7.6,11.9,16.3,19.6]],["asset","reel45",[0.2,0.75,3.08,7.6,11.9,16.3,19.6]],["asset","tiktok",[0.2,0.75,3.08,7.6,11.9,16.3,19.6]],["kpi","reel",[0.2,2.6,3.08,7.6,11.9,16.3,18,20.1]],["kpi","reel45",[0.2,2.6,3.08,7.6,11.9,16.3,18,20.1]],["kpi","tiktok",[0.2,2.6,3.08,7.6,11.9,16.3,18,20.1]],["meri","reel",[0.2,2.4,3.08,7.6,11.9,16.3,18.3,20.5]],["meri","reel45",[0.2,2.4,3.08,7.6,11.9,16.3,18.3,20.5]],["meri","tiktok",[0.2,2.4,3.08,7.6,11.9,16.3,18.3,20.5]]];
(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const b = await pp.launch({ executablePath: process.env.HYPERFRAMES_BROWSER_PATH, headless: true, args: ['--allow-file-access-from-files', '--no-sandbox'] });
  for (const [q, f, ts] of LAVORI) {
    const d = JSON.parse(fs.readFileSync(path.join(__dirname, q + '.json'))), dir = path.resolve('/tmp/fot', q + '-' + f), nome = path.join(OUT, q + '-' + f);
    fs.mkdirSync(dir, { recursive: true });
    Object.assign(d, { musica: false, logo: path.join(__dirname, 'logo.png'), cuore: path.join(__dirname, 'cuore.png'), gsap: require.resolve('gsap/dist/gsap.min.js') });
    if (f !== 'storia') H.formatoProva(f); else H.formatoProva('reel');
    H.progetto(d, dir, f === 'storia' ? 'storia' : 'reel');
    const p = await b.newPage(); let ko = 0; p.on('pageerror', e => { ko++; console.log(q, f, 'ERRORE', e.message); });
    await p.setViewport({ width: 1080, height: H.GEO[f] ? H.GEO[f].H : 1920 }); await p.goto('file://' + path.join(dir, 'index.html')); await p.evaluate(() => document.fonts.ready);
    let i = 0; for (const t of ts) {
      await p.evaluate(t => { tl.seek(t, false); document.querySelectorAll('.clip').forEach(e => { const a = +e.dataset.start, d = +e.dataset.duration; e.style.visibility = t >= a && t < a + d ? 'visible' : 'hidden'; }); }, t);
      await p.screenshot({ path: nome + '-' + String(++i).padStart(2, '0') + '.png' });
    }
    await p.close(); console.log(q, f, ts.length, 'fotogrammi', ko ? 'CON ERRORI' : 'ok');
    execFileSync('ffmpeg', ['-v', 'error', '-y', '-i', nome + '-%02d.png', '-vf', 'scale=300:-1,tile=' + Math.min(7, ts.length) + 'x' + Math.ceil(ts.length / 7) + ':padding=6', '-frames:v', '1', nome + '-foglio.png']);
  }
  await b.close();
})().catch(e => { console.log(e); process.exit(1); });
