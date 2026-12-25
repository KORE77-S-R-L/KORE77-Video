/**
 * Prova dei reel a racconto: NODE_PATH=<node_modules con gsap e puppeteer-core> node video/prova-racconto.js [solo-limiti]
 * 1. I limiti del catalogo sono quelli del codice: al massimo passa, un carattere in piu no.
 * 2. Tutti e 6 gli ordini dei pezzi, nei tre formati, con i testi piu lunghi e piu corti ammessi: niente testi fuori dalla zona sicura o dal
 *    riquadro, sovrapposti o sotto MINIMO; l ultimo fotogramma uguale al primo.
 */
'use strict';
const fs = require('fs'), os = require('os'), path = require('path'), { pathToFileURL } = require('url'), { execFileSync } = require('child_process');
const RA = require('./racconto/index.js'), cat = require('./racconto/catalogo.json'), risorse = path.join(__dirname, '../tutorial/assets');
const MINIMO = 40, copia = x => JSON.parse(JSON.stringify(x));
const PAROLE = 'magazzino commerciale ordini prodotto campagna gestionale marketing dati nuovo cambiamento'.split(' ');
const lungo = n => { let s = '', i = n; while (s.length < n) { const w = PAROLE[i++ % PAROLE.length]; s += (s ? ' ' : '') + (s.length + w.length + 1 > n ? 'commerciale'.slice(0, Math.max(1, n - s.length - 1)) : w); } s = s.slice(0, n).trim(); return s + 'o'.repeat(n - s.length); };
const una = n => 'Commercializzazione'.slice(0, n);
const ORDINI = [[0, 1, 2], [0, 2, 1], [1, 0, 2], [1, 2, 0], [2, 0, 1], [2, 1, 0]], T = cat.testi, P = cat.parti, Z = cat.pezzi;
function dati(massimo, ordine, simbolo) {
  const t = (c, corto) => massimo ? lungo(c.max) : corto, u = (c, corto) => massimo ? una(c.max) : corto, n = massimo ? 4 : 3, giro = f => Array.from({ length: n }, (x, i) => f(i));
  const pezzi = [{ pezzo: 'richieste', esempio: true, voci: giro(() => t(Z.richieste.campi.voci.voce, 'Resi')) },
    { pezzo: 'conto', esempio: true, nostro: u(Z.conto.campi.nostro, 'Voi'), voci: giro(i => [t(Z.conto.campi.voci.voce[0], 'CRM'), i ? u(Z.conto.campi.voci.voce[1], 'Voi').replace(/.$/, 'x') : u(Z.conto.campi.nostro, 'Voi')]) },
    { pezzo: 'lista', esempio: true, righe: [0, 1, 2].map(() => [u(Z.lista.campi.righe.voce[0], 'Dati'), t(Z.lista.campi.righe.voce[1], 'No'), t(Z.lista.campi.righe.voce[2], 'Si').replace(/.$/, 'x')]) }];
  return { id: 'prova', modello: 'avorio', titolo: t(T.titolo, 'Titolo'), occhiello: t(T.occhiello, 'Prova'), chiusuraTitolo: t(T.chiusuraTitolo, 'Fine'), chiusuraTesto: t(T.chiusuraTesto, 'Testo.'), punti: [0, 1, 2].map(() => ({ titolo: t(T['punti.titolo'], 'Punto'), testo: t(T['punti.testo'], 'Testo.') })),
    logo: path.join(risorse, 'logo.png'), cuore: path.join(risorse, 'cuore.png'), musica: false,
    racconto: { oggetto: { nome: t(P.oggetto.campi.nome, 'Reso').slice(0, 18), valore: u(P.oggetto.campi.valore, '7'), stato: t(P.oggetto.campi.stato, 'In viaggio'), esempio: true }, blocco: { simbolo, esito: t(P.blocco.campi.esito, 'Fermo') }, punti: ordine.map(i => pezzi[i]), arrivo: { esito: t(P.arrivo.campi.esito, 'Qui') } } };
}

// un processo per formato: hf-reel.js tiene il formato in variabili del modulo
if (process.argv[2] === 'pagine') {
  const H = require('./hf-reel.js'), [, , , formato, dir] = process.argv, fuori = {};
  H.formatoProva(formato);
  ORDINI.forEach((o, i) => [true, false].forEach(m => { const d = dati(m, o, cat.parti.blocco.campi.simbolo.valori[i % 3]), id = o.join('') + (m ? '-lunghi' : '-corti'), ko = RA.controlla(d); if (ko.length) throw new Error(ko.join('; ')); H.progetto(d, path.join(dir, id), 'reel'); fuori[id] = { R: Object.assign({}, H.R), pezzi: d.racconto.punti.map(x => x.pezzo) }; }));
  fs.writeFileSync(path.join(dir, 'casi.json'), JSON.stringify(fuori)); process.exit(0);
}

let n = 0, ko = 0; const esito = (ok, s) => { n++; if (!ok) ko++; if (!ok || process.env.TUTTO) console.log((ok ? 'ok  ' : 'KO  ') + s); };
// 1) limiti
(() => {
  const base = () => dati(false, [0, 1, 2], 'lucchetto'), prova = (nome, max, metti) => { const a = base(), b = base(); metti(a, 'a'.repeat(max)); metti(b, 'a'.repeat(max + 1)); esito(!RA.controlla(a).length && RA.controlla(b).length > 0, 'limite ' + nome + ' ' + max + ': ' + RA.controlla(a).join('; ')); };
  ['titolo', 'occhiello', 'chiusuraTitolo', 'chiusuraTesto'].forEach(q => prova(q, T[q].max, (d, v) => { d[q] = v; }));
  ['titolo', 'testo'].forEach(q => prova('punti.' + q, T['punti.' + q].max, (d, v) => { d.punti[1][q] = v; }));
  ['oggetto', 'blocco', 'arrivo'].forEach(k => Object.keys(P[k].campi).filter(q => P[k].campi[q].tipo === 'testo').forEach(q => prova(k + '.' + q, P[k].campi[q].max, (d, v) => { d.racconto[k][q] = v; })));
  prova('richieste.voci', Z.richieste.campi.voci.voce.max, (d, v) => { d.racconto.punti[0].voci[1] = v; });
  Z.conto.campi.voci.voce.forEach((c, i) => prova('conto.voci ' + i, c.max, (d, v) => { d.racconto.punti[1].voci[2][i] = v; if (i) { d.racconto.punti[1].voci[1][1] = 'Altri'; } }));
  Z.lista.campi.righe.voce.forEach((c, i) => prova('lista.righe ' + i, c.max, (d, v) => { d.racconto.punti[2].righe[0][i] = v; }));
  esito(cat.parti.blocco.campi.simbolo.valori.join() === RA.SIMBOLI.join() && Object.keys(Z).join() === RA.PEZZI.join(), 'simboli e pezzi del catalogo');
  const guasti = { 'pezzo ripetuto': d => { d.racconto.punti[1] = copia(d.racconto.punti[0]); }, 'nessuno nostro': d => { d.racconto.punti[1].nostro = 'Altri'; }, 'tutti nostri': d => { d.racconto.punti[1].voci.forEach(v => { v[1] = 'Voi'; }); }, 'stato che non cambia': d => { d.racconto.punti[2].righe[0][2] = d.racconto.punti[2].righe[0][1]; }, 'due voci': d => { d.racconto.punti[0].voci.length = 2; }, 'cinque voci': d => { d.racconto.punti[0].voci = ['a', 'b', 'c', 'd', 'e']; }, 'simbolo': d => { d.racconto.blocco.simbolo = 'chiave'; }, 'senza arrivo': d => { delete d.racconto.arrivo; }, 'numero al posto del testo': d => { d.racconto.oggetto.valore = 7; }, 'punto nullo': d => { d.racconto.punti[2] = null; }, 'esempio scritto': d => { d.racconto.punti[0].esempio = 'si'; } };
  Object.keys(guasti).forEach(g => { const d = base(); guasti[g](d); esito(RA.controlla(d).length > 0, 'rifiuta: ' + g); });
  esito(RA.controlla(null).length && RA.controlla({}).length && RA.controlla({ racconto: 'x' }).length, 'rifiuta: vuoto');
})();
if (process.argv[2] === 'solo-limiti') { console.log(`${n - ko}/${n}`); process.exit(ko ? 1 : 0); }

// 2) pagine vere
(async () => {
  const chrome = process.env.HYPERFRAMES_BROWSER_PATH || ['C:/Program Files/Google/Chrome/Application/chrome.exe', '/usr/bin/google-chrome', '/usr/bin/chromium'].find(f => fs.existsSync(f));
  const base = fs.mkdtempSync(path.join(os.tmpdir(), 'racconto-')), b = await require('puppeteer-core').launch({ executablePath: chrome, headless: true, args: ['--allow-file-access-from-files', '--no-sandbox', '--disable-lcd-text'] });
  try {
    const p = await b.newPage(); let errori = []; p.on('pageerror', e => errori.push(e.message));
    for (const [formato, H, X, Z1, Y0, Y1] of [['reel', 1920, 72, 960, 250, 1480], ['reel45', 1350, 130, 950, 64, 1286], ['tiktok', 1920, 72, 900, 250, 1440]]) {
      const dir = path.join(base, formato); fs.mkdirSync(dir); execFileSync(process.execPath, [__filename, 'pagine', formato, dir], { stdio: ['ignore', 'ignore', 'inherit'] });
      await p.setViewport({ width: 1080, height: H }); const casi = JSON.parse(fs.readFileSync(path.join(dir, 'casi.json'), 'utf8'));
      for (const id of Object.keys(casi)) {
        const R = casi[id].R; errori = []; await p.goto(pathToFileURL(path.join(dir, id, 'index.html')).href); await p.evaluate(() => document.fonts.ready);
        const vai = s => p.evaluate(s => { tl.seek(s, false); document.querySelectorAll('.clip').forEach(e => { const a = +e.dataset.start, d = +e.dataset.duration; e.style.visibility = s >= a - 1e-6 && s < a + d - 1e-6 ? 'visible' : 'hidden'; }); }, s);
        const fermi = [['copertina', 0, 0], ['p0', R.COP + R.PUNTO - 0.32, 1], ['p1', R.COP + 2 * R.PUNTO - 0.32, 1], ['p2', R.C0 - 0.32, 1], ['arrivo', R.FINE - 0.1, 1]], male = [];
        for (const [nome, t, logo] of fermi) { await vai(t);
          (await p.evaluate((X, Z1, Y0, Y1, MINIMO, cop) => {
            const m = [], l = [], w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
            while (w.nextNode()) { const e = w.currentNode.parentElement; if (!w.currentNode.data.trim() || e.closest('script,style') || /-n(\s|$)/.test(e.className) && e.style.opacity === '0.2') continue;
              let o = 1, q = e, vis = true; while (q && q !== document.body) { const s = getComputedStyle(q); o *= +s.opacity; if (s.visibility === 'hidden') vis = false; q = q.parentElement; } if (!vis || o < 0.5) continue;
              const r = document.createRange(); r.selectNodeContents(w.currentNode); const f = r.getBoundingClientRect(), hh = parseFloat(getComputedStyle(e).fontSize), c = { left: f.left, right: f.right, top: f.top + hh * 0.24, bottom: f.bottom - hh * 0.2 };   // inchiostro, non riquadro del font
              l.push({ s: w.currentNode.data.trim(), c, px: parseFloat(getComputedStyle(e).fontSize), e }); }
            const log = document.querySelector('.ra-logo'); if (!cop && log) l.push({ s: 'LOGO', c: log.getBoundingClientRect(), px: 99, e: log });
            const sim = [...document.querySelectorAll('.u-sim')].map(q => q.getBoundingClientRect())[0]; if (cop && l.some(a => a.c.bottom > sim.top && a.c.top < sim.bottom && a.c.right > sim.left)) m.push('il titolo tocca il simbolo');
            if (l.length < 4) m.push('quasi vuoto');
            l.forEach((a, i) => { if (a.px < MINIMO) m.push('piccolo ' + a.px + ': ' + a.s); if (a.c.left < X - 24 || a.c.right > Z1 + 24 || a.c.top < (cop ? Math.min(Y0, 60) : Y0) - 16 || a.c.bottom > Y1 + 24) m.push('fuori zona: ' + a.s + ' ' + [a.c.left, a.c.top, a.c.right, a.c.bottom].map(Math.round));
              const s = a.e.closest('[style*="border-radius"], [style*="border-top: 4px solid"], [style*="border-top:4px solid"]'); if (s && s !== a.e) { const q = s.getBoundingClientRect(); if (a.c.right > q.right - 6 || a.c.left < q.left + 6 || a.c.top < q.top - 6 || a.c.bottom > q.bottom + 6) m.push('esce dal riquadro: ' + a.s); }
              l.slice(i + 1).forEach(z => { const x = Math.min(a.c.right, z.c.right) - Math.max(a.c.left, z.c.left), y = Math.min(a.c.bottom, z.c.bottom) - Math.max(a.c.top, z.c.top); if (x > 4 && y > 4) m.push('sovrapposti: ' + a.s + ' / ' + z.s + ' ' + Math.round(y)); }); });
            return m; }, X, Z1, Y0, Y1, MINIMO, !logo)).forEach(x => male.push(nome + ' ' + x)); }
        // copertina su Instagram: la griglia taglia il 9:16 a 3:4, tutto il contenuto deve stare fra 240 e 1680
        if (formato === 'reel') { await vai(require('./racconto').copertinaMs(R) / 1000);
          const f = await p.evaluate(() => [...document.querySelectorAll('#s-ra0 .ra-m, #s-ra0 .ra-i, #s-ra0 svg *')].map(e => { const c = e.getBoundingClientRect(); return c.width && +getComputedStyle(e).opacity > 0.3 && (c.top < 240 || c.bottom > 1680) ? (e.textContent.slice(0, 20) || e.tagName) + ' ' + Math.round(c.top) + '-' + Math.round(c.bottom) : null; }).filter(Boolean));
          if (f.length) male.push('copertina fuori dal taglio 3:4: ' + f.join(', ')); }
        // il simbolo della lista non copre mai le scritte mentre si apre: tutto il movimento, con lo spessore del tratto
        const il = casi[id].pezzi.indexOf('lista'), k = 'p' + il, coperte = new Set(); let visti = 0;
        for (let t = R.COP + il * R.PUNTO + 0.9; formato !== 'reel45' && t < R.COP + (il + 1) * R.PUNTO - 0.2; t += 1 / 15) { await vai(t);
          const q = await p.evaluate(k => { const s = document.querySelector('.' + k + '-w .' + k + '-sim'); if (!s) return null; const f = s.getScreenCTM().a, m = [];
            const pezzi = [...s.querySelectorAll('*')].filter(e => e.getBBox && !e.querySelector('*') && +getComputedStyle(e).opacity > 0.3).map(e => { const c = e.getBoundingClientRect(), z = (parseFloat(e.getAttribute('stroke-width')) || 0) / 2 * f; return { l: c.left - z, r: c.right + z, t: c.top - z, b: c.bottom + z }; });
            document.querySelectorAll('.' + k + '-w .ra-m').forEach(e => { const tx = [...e.childNodes].find(x => x.nodeType === 3); if (!tx || +getComputedStyle(e).opacity < 0.3) return; const r = document.createRange(); r.selectNodeContents(tx); const c = r.getBoundingClientRect(), h = parseFloat(getComputedStyle(e).fontSize);
              if (pezzi.some(z => c.right > z.l && c.left < z.r && c.bottom - h * 0.2 > z.t && c.top + h * 0.24 < z.b)) m.push(tx.data); }); return m; }, k);
          if (q) { visti++; q.forEach(x => coperte.add(x)); } }
        if (formato !== 'reel45' && !visti) male.push('simbolo della lista non trovato'); coperte.forEach(x => male.push('il simbolo copre: ' + x));
        await vai(0); const a = await p.screenshot({ encoding: 'base64' }); await vai(R.DUR - 1 / 30); const z = await p.screenshot({ encoding: 'base64' });
        const diversi = await p.evaluate(async (a, z) => { const px = async u => { const i = new Image(); i.src = 'data:image/png;base64,' + u; await i.decode(); const c = document.createElement('canvas'); c.width = i.width; c.height = i.height; const x = c.getContext('2d'); x.drawImage(i, 0, 0); return x.getImageData(0, 0, i.width, i.height).data; };
          const A = await px(a), B = await px(z); let k = 0; for (let i = 0; i < A.length; i += 4) if (Math.max(Math.abs(A[i] - B[i]), Math.abs(A[i + 1] - B[i + 1]), Math.abs(A[i + 2] - B[i + 2])) > 10) k++; return k; }, a, z);
        if (diversi > 50) male.push('anello: ' + diversi + ' punti diversi'); errori.forEach(e => male.push('errore: ' + e));
        esito(!male.length, formato + ' ' + id + (male.length ? '\n      ' + male.slice(0, 8).join('\n      ') : ''));
      }
    }
  } finally { await b.close(); fs.rmSync(base, { recursive: true, force: true }); }
  console.log(`${n - ko}/${n}`); process.exit(ko || !n ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
