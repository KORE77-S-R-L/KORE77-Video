/**
 * Prova dell anello dei reel: NODE_PATH=<node_modules con gsap e puppeteer-core> node video/prova-anello.js [cartella con hf-reel.js]
 * Ogni tipo di scena del catalogo in copertina, nei tre formati: l ultimo fotogramma deve essere uguale al primo (il reel riparte senza stacco).
 * Serve Chrome (HYPERFRAMES_BROWSER_PATH). Con la cartella di una versione vecchia si vede la prova fallire.
 */
'use strict';
const fs = require('fs'), os = require('os'), path = require('path');
const qui = path.resolve(process.argv[2] || __dirname), tipi = require(path.join(qui, 'scene/catalogo.json')).tipi, risorse = path.join(__dirname, '../tutorial/assets');
const base = fs.mkdtempSync(path.join(os.tmpdir(), 'anello-'));
const chrome = process.env.HYPERFRAMES_BROWSER_PATH || ['C:/Program Files/Google/Chrome/Application/chrome.exe', '/usr/bin/google-chrome', '/usr/bin/chromium'].find(f => fs.existsSync(f));
const SOGLIA = 8;   // livelli su 255: nell ultimo fotogramma il velo del finale copre ancora mezzo punto per cento

// un processo per formato: hf-reel.js tiene il formato in variabili del modulo
if (process.argv[3]) {
  const formato = process.argv[3], dir = process.argv[4], H = require(path.join(qui, 'hf-reel.js')), punto = { titolo: 'Titolo del punto', testo: 'Testo del punto.' };
  if (formato === 'tiktok') H.attivaTiktok(true);
  const fuori = {};
  Object.keys(tipi).forEach(t => {
    const s = Object.assign({ tipo: t }, tipi[t].esempio), d = { id: 'prova', titolo: 'Titolo di prova', sottotitolo: 'Sottotitolo di prova', occhiello: 'Prova', modello: formato === 'chiaro' ? 'avorio' : 'notte', punti: [punto, punto, punto], chiusuraTitolo: 'Chiusura', chiusuraTesto: 'Testo.', logo: path.join(risorse, 'logo.png'), cuore: path.join(risorse, 'cuore.png'), mostra: { copertina: s, punti: [s, s, s] } };
    fuori[t] = H.progetto(d, path.join(dir, t), 'reel').dur;
  });
  fs.writeFileSync(path.join(dir, 'durate.json'), JSON.stringify(fuori)); process.exit(0);
}

(async () => {
  const { execFileSync } = require('child_process'), b = await require('puppeteer-core').launch({ executablePath: chrome, headless: true, args: ['--allow-file-access-from-files', '--no-sandbox', '--disable-lcd-text'] });
  let ko = 0, n = 0;
  try {
    const p = await b.newPage(); await p.setViewport({ width: 1080, height: 1920 });
    for (const formato of ['chiaro', 'notte', 'tiktok']) {
      const dir = path.join(base, formato); fs.mkdirSync(dir); execFileSync(process.execPath, [__filename, qui, formato, dir], { stdio: ['ignore', 'ignore', 'inherit'] });
      const durate = JSON.parse(fs.readFileSync(path.join(dir, 'durate.json'), 'utf8'));
      for (const t of Object.keys(durate)) {
        await p.goto(require('url').pathToFileURL(path.join(dir, t, 'index.html')).href); await p.evaluate(() => document.fonts.ready);
        const foto = async s => { await p.evaluate(s => { tl.seek(s, false); document.querySelectorAll('.clip').forEach(e => { const a = +e.dataset.start, d = +e.dataset.duration; e.style.visibility = s >= a - 1e-6 && s < a + d - 1e-6 ? 'visible' : 'hidden'; }); }, s); return 'data:image/png;base64,' + await p.screenshot({ encoding: 'base64' }); };
        const primo = await foto(0), ultimo = await foto(durate[t] - 1 / 30);
        const punti = await p.evaluate(async (a, z, soglia) => {
          const px = async u => { const i = new Image(); i.src = u; await i.decode(); const c = document.createElement('canvas'); c.width = i.width; c.height = i.height; const x = c.getContext('2d'); x.drawImage(i, 0, 0); return x.getImageData(0, 0, c.width, c.height).data; };
          const A = await px(a), Z = await px(z); let k = 0; for (let i = 0; i < A.length; i += 4) if (Math.max(Math.abs(A[i] - Z[i]), Math.abs(A[i + 1] - Z[i + 1]), Math.abs(A[i + 2] - Z[i + 2])) > soglia) k++; return k;
        }, primo, ultimo, SOGLIA);
        n++; if (punti > 50) ko++; console.log((punti > 50 ? 'KO  ' : 'ok  ') + formato + ' ' + t + (punti ? ': ' + punti + ' punti diversi' : ''));
      }
    }
  } finally { await b.close(); fs.rmSync(base, { recursive: true, force: true }); }
  console.log(`${n - ko}/${n}`); process.exit(ko || !n ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
