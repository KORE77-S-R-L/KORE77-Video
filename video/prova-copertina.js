/**
 * Prova del fotogramma di copertina: NODE_PATH=<node_modules con gsap e puppeteer-core> node video/prova-copertina.js [cartella per le immagini]
 * Con le scene la copertina e il primo punto (copertinaMs in hf-reel.js, regola di Dino del 2026-12-21). Per ogni scena, con i testi dell esempio, i
 * piu lunghi e le opzioni, nel reel, su TikTok (K-Hub usa lo stesso secondo) e a fondi pieni:
 * - da un quarto di secondo prima a uno dopo non si muove niente, letto dai tempi scritti nel progetto, con i punti piu corti e piu lunghi di standard e breve;
 * - nel taglio 3:4 della griglia i testi del primo punto entrano tutti, misurati in Chrome (HYPERFRAMES_BROWSER_PATH).
 * Reel senza scene e racconti: i secondi di sempre.
 * CORSA=1: le stesse prove con il taglio veloce fra i punti acceso (video/taglio.js). Il punto esce in corsa 0,22 s dopo la copertina: fermo di sicuro fino a 0,2 (audit, 2026-12-27).
 */
'use strict';
const fs = require('fs'), os = require('os'), path = require('path');
const H = require('./hf-reel.js'), M = require('./scene'), storia = require('./storia.js'), tipi = require('./scene/catalogo.json').tipi, { VARIANTI, dati } = require('./prova-dati.js');
const chrome = process.env.HYPERFRAMES_BROWSER_PATH || ['C:/Program Files/Google/Chrome/Application/chrome.exe', '/usr/bin/google-chrome', '/usr/bin/chromium'].find(f => fs.existsSync(f));
const risorse = path.join(__dirname, '../tutorial/assets'), mus = path.join(__dirname, 'musica'), foto = process.argv[2];
const CORSA = process.env.CORSA ? { passaggio: 'corsa' } : {}, FERMO = 0.25, DOPO = process.env.CORSA ? 0.2 : FERMO, BORDO = 8;   // secondi fermi prima e dopo (0,3 quasi ovunque: il minimo e propaga ed errore a fondi pieni nel reel breve piu corto); margine in px nel taglio
const SFONDO = /-mo-z$|^#b\d|^\.pf\d|^#logo|^#glow/;   // si muovono sempre un po e non sono testo: camera e fondi pieni, barra, alone
// scene dove si muove ancora solo un segno che pulsa, con i testi gia fermi: il segnale della corsia ferma, la casella vuota (tempi delle scene lunghe: prova-tempi.js)
const NOTE = { 'corsa corti': 1, 'corsa lunghi': 1, 'corsa sbaglia': 1, 'tabella corti': 1 };
const brani = [null].concat(fs.readdirSync(mus).filter(f => /\.json$/.test(f)).sort().map(f => JSON.parse(fs.readFileSync(path.join(mus, f), 'utf8'))).filter(m => m.bpm));
let n = 0, ko = 0; const male = x => { ko++; console.log('KO  ' + x); };

// senza scene e nei racconti il secondo resta quello di prima, con ogni musica e ogni durata; con le scene cade sempre nel primo punto
['standard', 'breve', 'racconto'].forEach(d => brani.forEach(m => { H.ritmo(m, d, 0); const R = H.R, c = H.copertinaMs(true) / 1000; n++;
  if (H.copertinaMs(false) !== Math.round(1000 * (R.COP + 1.6 + (R.PUNTO - 2) / 2)) || c <= R.COP || c >= R.COP + R.PUNTO) male('secondo ' + d + ' ' + (m ? m.bpm : 'senza musica')); }));
{ const v = ['standard', 'breve'].map(d => { H.ritmo(null, d, 0); return [H.copertinaMs(false), H.copertinaMs(true)]; }); H.ritmo(null, 'racconto', 0); v.push(require('./racconto').copertinaMs(H.R)); n++;
  if (v.join() !== '8450,9580,6150,6780,3060') male('secondi senza musica: ' + v); }

const RITMI = ['standard', 'breve'].flatMap(d => { const l = brani.map(m => { H.ritmo(m, d, 0); return { d, m, p: H.R.PUNTO }; }).sort((a, b) => a.p - b.p); return [l[0], l[l.length - 1]]; });
const base = fs.mkdtempSync(path.join(os.tmpdir(), 'copertina-')), finta = path.join(base, 'm.mp3'), casi = [], mosse = new Set(); fs.writeFileSync(finta, '');
for (const formato of ['reel', 'tiktok', 'pieno']) for (const t of Object.keys(tipi).filter(t => !process.env.TIPI || process.env.TIPI.split(',').indexOf(t) >= 0)) for (const misura of ['corti', 'lunghi'].concat(Object.keys(VARIANTI[t] || {}))) for (const r of RITMI) {
  const s = dati(tipi, t, misura, Object.assign({ tipo: t }, tipi[t].esempio)), no = M.controllaScena(s), chiave = t + ' ' + misura, nome = [formato, chiave, r.d, r.p].join(' '); n++;
  if (!no.length && M.controllaScena(s, r.d === 'breve' ? 'breve' : 'standard').length) { n--; continue; }   // il reel non la ammette (prova-tempi.js dice quali)
  if (no.length) { male(nome + ': dati della prova sbagliati, ' + no.join('; ')); continue; }
  const punto = { titolo: 'Titolo del punto da leggere', testo: 'Testo del punto, corto.' }, pieno = formato === 'pieno' ? { fondi: ['avorio', 'notte', 'avorio', 'oro', 'notte'] } : undefined;
  const d = { id: 'prova', titolo: 'Titolo di prova', sottotitolo: '', occhiello: 'Prova', modello: 'notte', durata: r.d, punti: [punto, punto, punto], chiusuraTitolo: 'Chiusura', chiusuraTesto: 'Testo.', logo: path.join(risorse, 'logo.png'), cuore: path.join(risorse, 'cuore.png'), mostra: Object.assign({ copertina: s, punti: [s, s, s], pieno }, CORSA) };
  storia.scegliMusica = () => r.m ? Object.assign({ volume: 1, da: 0 }, r.m, { file: finta }) : {};
  H.attivaTiktok(formato === 'tiktok', true);
  const dir = path.join(base, r === RITMI[0] ? 'p' + casi.length : 'q'), v = H.progetto(d, dir, 'reel'), c = H.copertinaMs(true) / 1000, m = new Set();
  const vedi = (sel, al, t0) => { if (!SFONDO.test(sel) && t0 < c + DOPO && t0 + (al.duration === undefined ? 0.5 : al.duration) + (al.stagger || 0) * 4 > c - FERMO) m.add(sel); };
  new Function('tl', v.tl.join('\n'))({ to: vedi, fromTo: (sel, da, al, t0) => vedi(sel, al, t0), set() {}, seek() {} });
  if (m.size) { mosse.add(chiave); if (!NOTE[chiave] || [...m].some(q => !/-(p\d|x\d-\d)$/.test(q))) male(nome + ' a ' + c.toFixed(2) + ': si muove ' + [...m].join(', ')); }
  if (r === RITMI[0]) casi.push({ nome, dir, c, primo: pieno ? '#s-p1' : '#s-p0', file: [formato, t, misura].join('-') });
}
if (!process.env.TIPI && !process.env.CORSA) Object.keys(NOTE).forEach(k => { n++; if (!mosse.has(k)) male(k + ': ora e fermo, togliere da NOTE'); });
console.log('movimenti: ' + n + ' casi, ritmi ' + RITMI.map(r => r.d + ' ' + r.p).join(', ') + ', senza tratto fermo ' + mosse.size + ' scene');

if (process.env.SOLO_TEMPI) { fs.rmSync(base, { recursive: true, force: true }); console.log((n - ko) + '/' + n); process.exit(ko ? 1 : 0); }
(async () => {
  const b = await require('puppeteer-core').launch({ executablePath: chrome, headless: true, args: ['--allow-file-access-from-files', '--no-sandbox'] });
  try {
    await Promise.all([0, 1].map(async () => { const p = await b.newPage(); await p.setViewport({ width: 1080, height: 1920 });
      for (let q; (q = casi.shift());) {
        await p.goto(require('url').pathToFileURL(path.join(q.dir, 'index.html')).href); await p.evaluate(() => document.fonts.ready); n++;
        const fuori = await p.evaluate((c, primo, BORDO) => {
          tl.seek(c, false); document.querySelectorAll('.clip').forEach(e => { if (!e.dataset.start) return; const a = +e.dataset.start, d = +e.dataset.duration; e.style.visibility = c >= a - 1e-6 && c < a + d - 1e-6 ? 'visible' : 'hidden'; });
          const vede = e => { for (let x = e; x && x !== document.body; x = x.parentElement) { const s = getComputedStyle(x); if (s.visibility === 'hidden' || +s.opacity < 0.02) return false; } return true; };
          const w = document.createTreeWalker(document.querySelector(primo), NodeFilter.SHOW_TEXT), no = []; let x, testi = 0;
          while ((x = w.nextNode())) { if (!x.textContent.trim() || !vede(x.parentElement)) continue; testi++; const g = document.createRange(); g.selectNodeContents(x);
            if ([...g.getClientRects()].some(k => k.top < 240 + BORDO || k.bottom > 1680 - BORDO || k.left < BORDO || k.right > 1080 - BORDO)) no.push(x.textContent.trim().slice(0, 30)); }
          // nessun testo sopra un altro: il nome del capo finiva sotto l etichetta a destra (promo, 2026-12-27); una scheda che copre l altra e voluta (facciata)
          const box = []; w.currentNode = w.root; while ((x = w.nextNode())) if (x.textContent.trim() && vede(x.parentElement)) { const g = document.createRange(); g.selectNodeContents(x); [...g.getClientRects()].forEach(k => box.push({ e: x.parentElement, s: x.textContent.trim().slice(0, 20), l: k.left, r: k.right, t: k.top, b: k.bottom })); }
          box.forEach((a, i) => box.slice(i + 1).forEach(k => { if (a.e !== k.e && a.e.closest('.mo-c') === k.e.closest('.mo-c') && Math.min(a.r, k.r) - Math.max(a.l, k.l) > 4 && Math.min(a.b, k.b) - Math.max(a.t, k.t) > 12) no.push(a.s + ' sopra ' + k.s); }));
          return testi < 3 ? no.concat('solo ' + testi + ' testi') : no;
        }, q.c, q.primo, BORDO);
        if (fuori.length) male(q.nome + ' fuori dal taglio 3:4: ' + fuori.join('; '));
        if (foto) await p.screenshot({ path: path.join(foto, q.file + '.png'), clip: { x: 0, y: 240, width: 1080, height: 1440 } });
      } }));
  } finally { await b.close(); fs.rmSync(base, { recursive: true, force: true }); }
  console.log(`${n - ko}/${n}`); process.exit(ko ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
