/**
 * Dove sta la scritta della voce clonata (video/scritta.js): NODE_PATH=<node_modules con gsap e puppeteer-core> node video/prova-scritta-voce.js [cartella per le immagini]
 * In ogni reel che puo avere la voce (con la foto, con 3 foto, solo testo; 9:16, 4:5 e TikTok; standard e breve) e in ogni momento in cui si vede, il suo
 * riquadro non tocca testi, foto, logo, barra o pulsanti. Una foto alta che esce sale di 24 px mentre sparisce: conta finche si vede almeno per meta. Le scene e i racconti non hanno la voce (video/prepara.js). Serve Chrome (HYPERFRAMES_BROWSER_PATH).
 */
'use strict';
const fs = require('fs'), os = require('os'), path = require('path'), H = require('./hf-reel.js'), S = require('./scritta.js'), storia = require('./storia.js');
const chrome = process.env.HYPERFRAMES_BROWSER_PATH || ['C:/Program Files/Google/Chrome/Application/chrome.exe', '/usr/bin/google-chrome', '/usr/bin/chromium'].find(f => fs.existsSync(f));
const risorse = path.join(__dirname, '../tutorial/assets'), foto = n => path.join(__dirname, 'foto', n + '.jpg'), dove = process.argv[2], TESTI = ['Voce generata con AI', 'Voce e personaggio generati con AI'];
if (process.env.GIU) Object.values(S.POSTI).forEach(p => { p.y += 100; });
storia.scegliMusica = () => ({});
(async () => {
  const base = fs.mkdtempSync(path.join(os.tmpdir(), 'dove-')), b = await require('puppeteer-core').launch({ executablePath: chrome, headless: true, args: ['--allow-file-access-from-files', '--no-sandbox'] }); let n = 0, ko = 0, visti = 0;
  try {
    const p = await b.newPage(), lungo = 'Un titolo di prova molto lungo che occupa tutte le righe che puo avere in copertina', punto = { titolo: 'Titolo del punto da leggere bene', testo: 'Testo del punto, lungo quanto basta per andare a capo almeno una volta nel riquadro.' };
    const FORMATI = { foto: { foto: foto('commessa-tablet') }, 'foto intera': { foto: foto('giacca-grigia') }, scene: { foto: foto('commessa-tablet'), scene: ['commessa-tablet', 'giacca-grigia', 'etichetta-bianca'].map(f => Object.assign({ file: foto(f), x: 0.5, y: 0.5, zoom: 1.4 }, punto)) }, testo: { formato: 'testo' } };
    for (const g of ['reel', 'reel45', 'tiktok']) for (const chi of Object.keys(FORMATI)) for (const durata of ['standard', 'breve']) for (const titolo of ['Titolo corto', lungo]) {
      H.attivaTiktok(false); if (g !== 'reel') H.formatoProva(g); if (g === 'tiktok') H.attivaTiktok(true);
      const dir = path.join(base, 'p' + n++), alto = g === 'reel45' ? 1350 : 1920, P = S.POSTI[g], nome = [g, chi, durata, titolo === lungo ? 'lungo' : 'corto'].join(' ');
      const v = H.progetto(Object.assign({ id: 'prova', conScritta: true, titolo, sottotitolo: 'Un sottotitolo di prova che si legge su due righe del reel, forse tre.', occhiello: 'Insights · Commercio elettronico', modello: n % 2 ? 'notte' : 'avorio', durata, punti: [punto, punto, punto], chiusuraTitolo: 'Chiusura', chiusuraTesto: 'Testo.', logo: path.join(risorse, 'logo.png'), cuore: path.join(risorse, 'cuore.png') }, FORMATI[chi]), dir, 'reel');
      await p.setViewport({ width: 1080, height: alto }); await p.goto(require('url').pathToFileURL(path.join(dir, 'index.html')).href); await p.evaluate(() => document.fonts.ready);
      const w = Math.max(...TESTI.map(t => S.misura(t, P).w)), tocca = await p.evaluate((r, da, a) => {
        const out = new Set(), clip = [...document.querySelectorAll('.clip[data-start]')], tl = window.__timelines.main; let quanti = 0; const vede = e => { let o = 1; for (let x = e; x && x !== document.body; x = x.parentElement) o *= +getComputedStyle(x).opacity; return o; };
        for (let t = da; t <= a; t += 0.1) {
          tl.seek(t); clip.forEach(c => { const s = +c.dataset.start; if (c.tagName !== 'AUDIO') c.style.visibility = t >= s && t < s + +c.dataset.duration ? 'visible' : 'hidden'; });
          document.querySelectorAll('.pi, .occ, .txt, .tit, .num, .riga, .barra, .btn, .url, .ph, #logo, #cuore').forEach(e => { const c = e.getBoundingClientRect(); if (getComputedStyle(e).visibility === 'hidden' || !c.width || vede(e) < 0.45) return; quanti++; if (Math.min(c.right, r.x + r.w) - Math.max(c.left, r.x) > 0 && Math.min(c.bottom, r.y + r.h + 4) - Math.max(c.top, r.y - 4) > 0) out.add((e.id || e.className) + ' a ' + t.toFixed(1)); });
        }
        return { quanti, l: [...out].slice(0, 4) };
      }, { x: P.x, y: P.y, w, h: P.h }, S.DA, S.DA + S.DURA);
      visti += tocca.quanti; if (tocca.l.length || !tocca.quanti) { ko++; console.log('KO  ' + nome + ': ' + (tocca.l.join('; ') || 'niente da misurare')); }
      if (dove && durata === 'standard' && titolo === lungo) for (const t of [2, 6]) {
        await p.evaluate(t => { window.__timelines.main.seek(t); document.querySelectorAll('.clip[data-start]').forEach(c => { const s = +c.dataset.start; if (c.tagName !== 'AUDIO') c.style.visibility = t >= s && t < s + +c.dataset.duration ? 'visible' : 'hidden'; }); }, t);
        const png = path.join(dir, 'e.png'); S.etichetta(TESTI[0], P, png); await p.evaluate((u, x, y) => { let e = document.getElementById('prova-e'); if (!e) { e = new Image(); e.id = 'prova-e'; document.body.append(e); } e.style.cssText = `position:absolute;z-index:99;left:${x}px;top:${y}px`; e.src = u; return e.decode(); }, 'data:image/png;base64,' + fs.readFileSync(png).toString('base64'), P.x, P.y);
        await p.screenshot({ path: path.join(dove, [g, chi, t].join('-').replace(/ /g, '-') + '.png') });
      }
      fs.rmSync(dir, { recursive: true, force: true });
    }
    // la prova si accorge: la stessa scritta 100 px piu in basso tocca la barra o la foto
    if (!process.env.GIU) { const r = require('child_process').spawnSync(process.execPath, [__filename], { env: Object.assign({}, process.env, { GIU: '1' }), encoding: 'utf8' }); n++; if (r.status !== 1 || !/KO  reel foto/.test(r.stdout)) { ko++; console.log('KO  la prova non si accorge di una scritta sopra la foto'); } }
  } finally { await b.close(); fs.rmSync(base, { recursive: true, force: true }); }
  console.log(`${n - ko}/${n}, ${visti} misure`); process.exit(ko ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
