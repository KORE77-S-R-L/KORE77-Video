/**
 * Prova dei bordi delle foto: NODE_PATH=<node_modules con gsap e puppeteer-core> node video/prova-bordi.js [cartella con hf-reel.js]
 * L avvicinamento non deve tagliare la foto: loghi e scritte vicini al bordo restano interi (scala e Ecommerce Hub, 2026-12-26).
 * Per ogni formato, in copertina, scene e storia, dal primo all ultimo secondo: tutta la foto sta dentro il suo riquadro, il riquadro
 * non supera mai la misura piena, ci arriva alla fine, l ultimo fotogramma torna al primo, e la foto si muove davvero, sempre nello stesso verso, senza toccare la riga oro. Con la cartella di una versione vecchia fallisce.
 * Serve Chrome (HYPERFRAMES_BROWSER_PATH) e ffmpeg.
 */
'use strict';
const fs = require('fs'), os = require('os'), path = require('path');
const { execFileSync } = require('child_process');
const qui = path.resolve(process.argv[2] || __dirname), risorse = path.join(__dirname, '../tutorial/assets');
const chrome = process.env.HYPERFRAMES_BROWSER_PATH || ['C:/Program Files/Google/Chrome/Application/chrome.exe', '/usr/bin/google-chrome', '/usr/bin/chromium'].find(f => fs.existsSync(f));
const FORMATI = ['reel', 'reel45', 'tiktok', 'storia'], MISURE = { larga: [1200, 628], alta: [900, 1200] }, EPS = 0.6;

// un processo per formato: hf-reel.js tiene il formato in variabili del modulo
if (process.argv[3]) {
  const [, , , formato, dir] = process.argv, H = require(path.join(qui, 'hf-reel.js')), fuori = [];
  if (formato === 'tiktok') H.attivaTiktok(true);
  if (formato === 'reel45') { Object.assign(H.GEO.reel, H.GEO.reel45); H.attivaTiktok(false); }   // le misure del 4:5, che il modulo sceglie solo da riga di comando
  const punto = { titolo: 'Titolo del punto', testo: 'Testo del punto.' };
  const base = { id: 'prova', titolo: 'Titolo di prova', sottotitolo: 'Sottotitolo di prova', occhiello: 'Prova', modello: 'notte', punti: [punto, punto, punto], chiusuraTitolo: 'Fine', chiusuraTesto: 'Fine.', logo: path.join(risorse, 'logo.png'), cuore: path.join(risorse, 'cuore.png') };
  Object.keys(MISURE).forEach(m => {
    const foto = path.join(dir, m + '.jpg');
    const casi = { copertina: Object.assign({}, base, { foto }) };
    if (formato !== 'storia') casi.scene = Object.assign({}, base, { foto, scene: [0, 1, 2].map(() => Object.assign({ file: foto, zoom: 1 }, punto)) });
    Object.keys(casi).forEach(c => { const nome = m + '-' + c; H.progetto(casi[c], path.join(dir, nome), formato === 'storia' ? 'storia' : 'reel'); fuori.push({ nome, R: Object.assign({}, H.R), S: H.S }); });
  });
  fs.writeFileSync(path.join(dir, 'casi.json'), JSON.stringify(fuori));
  process.exit(0);
}

(async () => {
  const base = fs.mkdtempSync(path.join(os.tmpdir(), 'bordi-'));
  const b = await require('puppeteer-core').launch({ executablePath: chrome, headless: true, args: ['--allow-file-access-from-files', '--no-sandbox'] });
  let ko = 0, n = 0;
  const esito = (ok, testo) => { n++; if (!ok) ko++; console.log((ok ? 'ok  ' : 'KO  ') + testo); };
  try {
    const p = await b.newPage(); await p.setViewport({ width: 1080, height: 1920 });
    for (const formato of FORMATI) {
      const dir = path.join(base, formato); fs.mkdirSync(dir);
      Object.keys(MISURE).forEach(m => execFileSync('ffmpeg', ['-y', '-v', 'error', '-f', 'lavfi', '-i', 'testsrc=size=' + MISURE[m].join('x'), '-frames:v', '1', path.join(dir, m + '.jpg')]));
      execFileSync(process.execPath, [__filename, qui, formato, dir], { stdio: ['ignore', 'ignore', 'inherit'] });
      for (const c of JSON.parse(fs.readFileSync(path.join(dir, 'casi.json'), 'utf8'))) {
        await p.goto(require('url').pathToFileURL(path.join(dir, c.nome, 'index.html')).href);
        const alto = await p.evaluate(() => document.getElementById('root').offsetHeight), atteso = formato === 'reel45' ? 1350 : 1920;
        esito(alto === atteso, formato + ' ' + c.nome + ': pagina alta ' + alto);
        const R = c.R, giro = [];
        if (formato !== 'storia' && /copertina/.test(c.nome)) {   // anello: l ultimo fotogramma torna al primo anche con la foto
          await p.setViewport({ width: 1080, height: atteso }); await p.evaluate(() => document.fonts.ready);
          const scatto = async q => { await p.evaluate(q => { tl.seek(q, false); document.querySelectorAll('.clip').forEach(e => { const a = +e.dataset.start, d = +e.dataset.duration; e.style.visibility = q >= a - 1e-6 && q < a + d - 1e-6 ? 'visible' : 'hidden'; }); }, q); return 'data:image/png;base64,' + Buffer.from(await p.screenshot()).toString('base64'); };
          const diversi = await p.evaluate(async (a, z) => {
            const px = async u => { const i = new Image(); i.src = u; await i.decode(); const k = document.createElement('canvas'); k.width = i.width; k.height = i.height; const x = k.getContext('2d'); x.drawImage(i, 0, 0); return x.getImageData(0, 0, k.width, k.height).data; };
            const A = await px(a), Z = await px(z); let k = 0; for (let i = 0; i < A.length; i += 4) if (Math.max(Math.abs(A[i] - Z[i]), Math.abs(A[i + 1] - Z[i + 1]), Math.abs(A[i + 2] - Z[i + 2])) > 12) k++; return k;
          }, await scatto(0), await scatto(R.DUR - 1 / 30));
          esito(diversi <= 2000, formato + ' ' + c.nome + ': ultimo fotogramma uguale al primo (' + diversi + ' punti diversi)');
        }
        if (formato === 'storia') giro.push(['st-ph', 0, c.S.FINE]);
        else { giro.push(['cop-ph', 0, R.COP]); if (/scene/.test(c.nome)) [0, 1, 2].forEach(k => giro.push(['p' + k + '-ph', R.COP + k * R.PUNTO, R.COP + (k + 1) * R.PUNTO])); }
        for (const [id, a, z] of giro) {
          const r = await p.evaluate((id, a, z) => {
            const box = document.getElementById(id), foto = box.querySelector('.ph-img'), pieno = parseFloat(box.style.width), letti = [], riga = document.getElementById(id.replace(/-ph$/, '-riga'));
            for (let i of [0, 0.3, 0.6, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]) {
              tl.seek(a + (z - a) * i / 12, false);
              const q = box.getBoundingClientRect(), f = foto.getBoundingClientRect();
              letti.push({ t: (z - a) * i / 12, sotto: riga ? riga.getBoundingClientRect().top - q.bottom : 99, fuori: Math.max(q.left - f.left, f.right - q.right, q.top - f.top, f.bottom - q.bottom), largo: q.width / pieno, foto: f.width });
            }
            return letti;
          }, id, a, z);
          const fuori = Math.max(...r.map(x => x.fuori)), max = Math.max(...r.map(x => x.largo)), fine = r[r.length - 1].largo, cresce = r[r.length - 1].foto / r[0].foto - 1, indietro = r.some((x, i) => i && x.foto < r[i - 1].foto - 0.05), vicino = Math.min(...r.map(x => x.sotto));
          const nome = formato + ' ' + c.nome + ' ' + id;
          esito(fuori <= EPS, nome + ': foto intera' + (fuori > EPS ? ', fuori dal riquadro di ' + fuori.toFixed(1) + ' px' : ''));
          esito(max <= 1.001 && Math.abs(fine - 1) < 0.001, nome + ': riquadro alla misura piena alla fine e mai oltre (' + (fine * 100).toFixed(1) + '%)');
          esito(!indietro, nome + ': cresce sempre, senza tornare indietro');
          esito(vicino >= 20, nome + ': mai a meno di 20 px dalla riga oro (' + vicino.toFixed(0) + ')');
          esito(cresce > 0.025, nome + ': si avvicina del ' + (cresce * 100).toFixed(1) + '%');
        }
      }
    }
  } finally { await b.close(); fs.rmSync(base, { recursive: true, force: true }); }
  console.log(`${n - ko}/${n}`); process.exit(ko || !n ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
