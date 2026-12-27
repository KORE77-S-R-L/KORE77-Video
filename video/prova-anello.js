/**
 * Prova dell anello dei reel: NODE_PATH=<node_modules con gsap e puppeteer-core> node video/prova-anello.js [cartella con hf-reel.js]
 * Ogni tipo di scena del catalogo in copertina, nei tre formati: l ultimo fotogramma deve essere uguale al primo (il reel riparte senza stacco).
 * E l apertura non puo essere vuota: al fotogramma 0 la scena deve coprire gia una parte del suo riquadro (PIENA) e, nel catalogo, "apertura"
 * dice i tipi che possono aprire un reel (la scelta automatica legge da li): deve dire la stessa cosa della misura.
 * Serve Chrome (HYPERFRAMES_BROWSER_PATH). Con la cartella di una versione vecchia si vede la prova fallire.
 * CORSA=1: le stesse prove con il taglio veloce fra i punti acceso (video/taglio.js). TIPI=capi,misura solo quelle scene.
 */
'use strict';
const fs = require('fs'), os = require('os'), path = require('path');
const qui = path.resolve(process.argv[2] || __dirname), tipi = require(path.join(qui, 'scene/catalogo.json')).tipi, risorse = path.join(__dirname, '../tutorial/assets');
const base = fs.mkdtempSync(path.join(os.tmpdir(), 'anello-'));
const chrome = process.env.HYPERFRAMES_BROWSER_PATH || ['C:/Program Files/Google/Chrome/Application/chrome.exe', '/usr/bin/google-chrome', '/usr/bin/chromium'].find(f => fs.existsSync(f));
const PIENA = 0.15;   // parte del riquadro della scena (a quadretti di 20 px) che al fotogramma 0 ha gia qualcosa di disegnato
const SOGLIA = 8;   // livelli su 255: nell ultimo fotogramma il velo del finale copre ancora mezzo punto per cento

// un processo per formato: hf-reel.js tiene il formato in variabili del modulo
if (process.argv[3]) {
  const formato = process.argv[3], dir = process.argv[4], H = require(path.join(qui, 'hf-reel.js')), punto = { titolo: 'Titolo del punto', testo: 'Testo del punto.' };
  if (formato === 'tiktok') H.attivaTiktok(true);
  const fuori = {};
  Object.keys(tipi).filter(t => !process.env.TIPI || process.env.TIPI.split(',').indexOf(t) >= 0).forEach(t => {
    const s = Object.assign({ tipo: t }, tipi[t].esempio), d = { id: 'prova', titolo: 'Titolo di prova', sottotitolo: 'Sottotitolo di prova', occhiello: 'Prova', modello: formato === 'chiaro' ? 'avorio' : 'notte', punti: [punto, punto, punto], chiusuraTitolo: 'Chiusura', chiusuraTesto: 'Testo.', logo: path.join(risorse, 'logo.png'), cuore: path.join(risorse, 'cuore.png'), mostra: Object.assign({ copertina: s, punti: [s, s, s] }, process.env.CORSA ? { passaggio: 'corsa' } : {}) };
    fuori[t] = H.progetto(d, path.join(dir, t), 'reel').dur;
  });
  fs.writeFileSync(path.join(dir, 'durate.json'), JSON.stringify(fuori)); process.exit(0);
}

// il cuore finale: il secondo battito finisce prima che torni l apertura, con ogni musica del catalogo e ogni durata (Dino, 2026-12-26)
{ const H = require(path.join(qui, 'hf-reel.js')), mus = path.join(__dirname, 'musica'), ko = [];
  const brani = [null].concat(fs.readdirSync(mus).filter(f => /\.json$/.test(f)).map(f => JSON.parse(fs.readFileSync(path.join(mus, f), 'utf8'))).filter(m => m.bpm));
  let n = 0; ['breve', 'standard'].forEach(d => brani.forEach(m => { H.ritmo(m, d, 0); const fine = H.battitiCuore(H.R.FINE, H.R.BATTITO)[1] + 0.5; n++; if (fine > H.R.DUR - 0.6 + 0.005) ko.push(d + ' ' + (m ? m.bpm : 'senza musica') + ': il secondo battito finisce a ' + fine.toFixed(2) + ', il cuore esce a ' + (H.R.DUR - 0.6).toFixed(2)); }));
  if (n < 20 || ko.length) { console.log('KO cuore finale:' + String.fromCharCode(10) + ko.join(String.fromCharCode(10))); process.exit(1); } console.log('cuore finale: ' + n + ' casi, due battiti interi'); }

// "Numeri di esempio" o "Dati di esempio", una volta sola per reel, sulla prima scena con numeri o dati inventati (Dino, 2026-12-26): ogni scena del catalogo in ogni posto
{ const M = require(path.join(qui, 'scene')), ko = [], senza = { tipo: 'errore', sbagliato: 'Prima lo strumento', giusto: 'Prima la strategia' }, R4 = { x: 130, y: 80, w: 820, h: 560 }; let n = 0, viste = 0;
  const conta = m => { const q = M.scritte(m); return [m.copertina].concat(m.punti).map((s, i) => (M.scena('p', s, R4, 0, 4.5, [], false, { scritta: q[i] }).match(/esempio(?!\.)/gi) || []).length); };
  Object.keys(tipi).forEach(t => { const s = Object.assign({ tipo: t }, tipi[t].esempio), prima = (M.scena('p', s, R4, 0, 4.5, [], false, {}).match(/esempio(?!\.)/g) || []).length;
    [[s, s, s, s], [senza, s, s, senza], [senza, senza, senza, s]].forEach((q, j) => { const c = conta({ copertina: q[0], punti: q.slice(1) }), tot = c.reduce((x, y) => x + y, 0), cifre = /\d/.test(JSON.stringify(Object.values(Object.assign({}, s, { trovati: null, vuota: null, giusto: null, accesa: null, ferma: null, allarme: null })))); n++; viste += tot; const h = [q[0]].concat(q.slice(1)).map((s, i) => M.scena('p', s, R4, 0, 4.5, [], false, { scritta: M.scritte({ copertina: q[0], punti: q.slice(1) })[i] })).join(''), voce = cifre && t !== 'capi' ? 'numeri' : 'dati'; const serve = prima && (cifre || t === 'capi'); if (tot !== (serve ? 1 : 0) || serve && !new RegExp(voce + '&nbsp;di&nbsp;esempio', 'i').test(h)) ko.push(t + ' caso ' + j + ': scritta ' + tot + ' volte ' + c + ', attesa ' + voce); }); });
  { const e = t => Object.assign({ tipo: t }, tipi[t].esempio, { esempio: true }), misto = M.scritte({ copertina: e('misura'), punti: [e('capi')] }), soli = M.scritte({ copertina: e('misura'), punti: [e('misura')] }); if (misto.join() !== 'dati,no' || soli.join() !== 'si,no') ko.push('video misto: ' + misto + ' / ' + soli); n++; }
  if (!viste || ko.length) { console.log('KO numeri di esempio:' + String.fromCharCode(10) + ko.join(String.fromCharCode(10))); process.exit(1); } console.log('numeri di esempio: ' + n + ' casi, mai piu di una volta'); }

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
        // quadretti del riquadro della scena che cambiano se la scena si nasconde: quelli che la scena copre
        const copre = await p.evaluate(() => { const l = [...document.querySelectorAll('[id^="cop-mo-"]')].map(e => e.getBoundingClientRect()).filter(q => q.width > 0); return { x: 72, w: 936, y: Math.min(...l.map(q => q.top)), z: Math.max(...l.map(q => q.bottom)) }; });
        const vela = v => p.evaluate(v => { let e = document.getElementById('prova-vela'); if (!e) { e = document.createElement('style'); e.id = 'prova-vela'; document.head.appendChild(e); } e.textContent = v ? '[id^="cop-mo-"], [id^="cop-mo-"] * { visibility: hidden !important; }' : ''; }, v);
        const pieno0 = await foto(0); await vela(true); const vuoto0 = await foto(0); await vela(false);
        const parte = await p.evaluate(async (a, z, q) => {
          const px = async u => { const i = new Image(); i.src = u; await i.decode(); const c = document.createElement('canvas'); c.width = i.width; c.height = i.height; const x = c.getContext('2d'); x.drawImage(i, 0, 0); return x.getImageData(0, 0, c.width, c.height); };
          const A = await px(a), Z = await px(z); let tot = 0, si = 0;
          for (let y = Math.round(q.y); y + 20 <= q.z; y += 20) for (let x = q.x; x + 20 <= q.x + q.w; x += 20) { tot++; let m = 0; for (let j = 0; j < 20; j += 1) for (let i = 0; i < 20; i += 1) { const o = ((y + j) * A.width + x + i) * 4; m = Math.max(m, Math.abs(A.data[o] - Z.data[o]), Math.abs(A.data[o + 1] - Z.data[o + 1]), Math.abs(A.data[o + 2] - Z.data[o + 2])); } if (m > 24) si++; }
          return si / tot;
        }, pieno0, vuoto0, copre);
        const pieno = parte >= PIENA, dichiarato = tipi[t].apertura === true;
        n++; if (!pieno || !dichiarato) ko++; console.log((!pieno || !dichiarato ? 'KO  ' : 'ok  ') + formato + ' ' + t + ': apertura piena al ' + Math.round(parte * 100) + '%' + (dichiarato ? '' : ', nel catalogo non puo aprire'));
        n++; if (punti > 50) ko++; console.log((punti > 50 ? 'KO  ' : 'ok  ') + formato + ' ' + t + (punti ? ': ' + punti + ' punti diversi' : ''));
      }
    }
  } finally { await b.close(); fs.rmSync(base, { recursive: true, force: true }); }
  console.log(`${n - ko}/${n}`); process.exit(ko || !n ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
