/**
 * Prova della zona del feed: NODE_PATH=<node_modules con gsap e puppeteer-core> node video/prova-feed.js [cartella per i fogli]
 * Nel feed di Facebook da telefono il reel 9:16 si vede ritagliato in 4:5 al centro (y 285-1635). Qui ogni famiglia di reel, dal primo all ultimo secondo:
 * tutto cio che si legge o ha significato (testi, schede e pulsanti, logo, barra, foto, disegni delle scene, simboli, cuore) sta fra FEED.su e FEED.giu di
 * video/hf-reel.js e, di lato, nello schermo. Si misura ogni PASSO secondi, quando l elemento si vede almeno per meta ed e fermo o quasi (meno di FERMO px
 * da un fotogramma all altro; sopra mezzo px, cioe mentre comincia a uscire, gli basta il bordo vero del ritaglio, y BORDO): chi entra o esce di corsa attraversa il bordo per forza. Dove una scatola nasconde (overflow) conta solo la parte che si vede.
 * Nel secondo della copertina conta anche chi si muove: deve stare nel 3:4 della griglia del profilo (y 240-1680). Fondi, ombre e decorazioni senza testo sono liberi.
 * Famiglie: con foto, solo testo, 3 foto con la sequenza rapida, scritta della voce, ogni scena (anche a fondi pieni e con il taglio veloce), ogni racconto di
 * prova-racconto.js e la ripresa continua, standard e breve. SOLO=parola solo i casi che la contengono. Serve Chrome (HYPERFRAMES_BROWSER_PATH).
 */
'use strict';
const fs = require('fs'), os = require('os'), path = require('path'), { execFileSync } = require('child_process');
const H = require('./hf-reel.js'), M = require('./scene'), S = require('./scritta.js'), RA = require('./racconto'), storia = require('./storia.js'), tipi = require('./scene/catalogo.json').tipi, { VARIANTI, dati } = require('./prova-dati.js');
const chrome = process.env.HYPERFRAMES_BROWSER_PATH || ['C:/Program Files/Google/Chrome/Application/chrome.exe', '/usr/bin/google-chrome', '/usr/bin/chromium'].find(f => fs.existsSync(f));
const risorse = path.join(__dirname, '../tutorial/assets'), foto = n => path.join(__dirname, 'foto', n + '.jpg'), fogli = process.argv[2], PASSO = 0.1, FERMO = 3, ARIA = 1, GRIGLIA = [240, 1680], BORDO = 285;
const base = fs.mkdtempSync(path.join(os.tmpdir(), 'feed-')), casi = [], solo = process.env.SOLO || '';
storia.scegliMusica = () => ({});
let n = 0, ko = 0; const male = x => { ko++; console.log('KO  ' + x); };

const lungo = 'Quando l\'e-commerce cresce, il gestionale va ripensato da capo e in fretta', sotto = 'Quando il dato più aggiornato sta in un file tenuto a mano, l\'azienda dipende da una persona sola. Ecco come si fa.';
const P = { corti: { titolo: 'Un dato solo', testo: 'Testo del punto, corto.' }, lunghi: { titolo: 'Titolo del punto da leggere bene fino in fondo', testo: 'Testo del punto lungo quanto ne ammette il reel: va a capo più volte e deve restare tutto dentro la zona.' } };
const monta = (nome, d, extra) => { if (nome.indexOf(solo) < 0) return; H.attivaTiktok(false); const dir = path.join(base, 'p' + casi.length), l = / lunghi/.test(nome), p = P[l ? 'lunghi' : 'corti'];
  const v = H.progetto(Object.assign({ id: 'prova', modello: 'notte', occhiello: 'Insights · Commercio elettronico', titolo: l ? lungo : 'Titolo corto', sottotitolo: l ? sotto : 'Un sottotitolo.', durata: 'standard', punti: [p, p, p], chiusuraTitolo: l ? 'Da dove partireste voi per rimettere in ordine i dati di prodotto?' : 'Voi da dove partite?', chiusuraTesto: l ? 'Nell\'articolo, i passi per arrivarci senza fermare il lavoro di chi vende ogni giorno.' : 'Nell\'articolo, come fare.', logo: path.join(risorse, 'logo.png'), cuore: path.join(risorse, 'cuore.png') }, d), dir, 'reel');
  casi.push(Object.assign({ nome, dir, dur: v.dur, cop: H.copertinaMs(!!v.mostra) / 1000 }, extra)); };

['standard', 'breve'].forEach(durata => ['corti', 'lunghi'].forEach(m => {
  ['commessa-tablet', 'giacca-grigia'].forEach(f => { monta(['foto', f, m, durata].join(' '), { foto: foto(f), durata }); monta(['voce', f, m, durata].join(' '), { foto: foto(f), durata, conScritta: true }, { fascia: S.POSTI.reel }); });
  monta(['testo', m, durata].join(' '), { formato: 'testo', durata });
  const tre = ['commessa-tablet', 'giacca-grigia', 'etichetta-bianca'].map((f, i) => Object.assign({ file: foto(f), x: 0.5, y: 0.5, zoom: i ? 1.4 : 1 }, P[m]));
  monta(['tre foto', m, durata].join(' '), { foto: foto('commessa-tablet'), scene: tre, altre: [foto('giacca-grigia'), foto('commessa-tablet')], durata });
}));
Object.keys(tipi).forEach(t => ['corti', 'lunghi'].concat(Object.keys(VARIANTI[t] || {})).forEach((m, i) => {
  const s = dati(tipi, t, m, Object.assign({ tipo: t }, tipi[t].esempio)), ammessa = ['standard', 'breve'].filter(q => !M.controllaScena(s, q).length); if (!ammessa.length) return;   // il reel non la ammette (prova-tempi.js)
  const durata = ammessa[(i + 1) % ammessa.length], nome = [t, m === 'corti' ? 'corti' : m === 'lunghi' ? 'lunghi' : m + ' lunghi'].join(' '), copie = () => [0, 1, 2].map(() => Object.assign({}, s)), fondi = [['oro', 'notte', 'avorio', 'oro', 'notte'], ['avorio', 'notte', 'oro', 'avorio', 'notte']][i % 2];
  monta('scena ' + nome + ' ' + durata, { durata, mostra: { copertina: Object.assign({}, s), punti: copie() } });
  monta('pieno ' + nome + ' ' + durata, { durata, titolo: 'Titolo di prova che va su due righe', punti: [0, 1, 2].map(() => ({ titolo: 'Titolo del punto da leggere', testo: 'Testo del punto, corto.' })), mostra: { copertina: Object.assign({}, s), punti: copie(), pieno: { fondi, chiusura: i % 2 ? undefined : Object.assign({}, s) } } });
  if (!i && !['standard'].some(q => [0, 1, 2].some(k => M.controllaScena(s, q, M.inCorsa(k)).length))) monta('corsa ' + nome, { mostra: { copertina: Object.assign({}, s), punti: copie(), passaggio: 'corsa' } });
}));
// racconti: gli stessi progetti di prova-racconto.js, con tutti i pezzi, le aperture, gli arrivi e i testi piu lunghi
if ('racconto'.indexOf(solo) >= 0 || /^racconto/.test(solo)) { const dir = path.join(base, 'racconti'); fs.mkdirSync(dir); execFileSync(process.execPath, [path.join(__dirname, 'prova-racconto.js'), 'pagine', 'reel', dir], { stdio: ['ignore', 'ignore', 'inherit'] });
  ['casi.json', 'continui.json'].forEach(f => Object.entries(JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8'))).forEach(([id, c]) => { const nome = 'racconto ' + id; if (nome.indexOf(solo) >= 0) casi.push({ nome, dir: path.join(dir, id), dur: c.R.DUR, cop: RA.copertinaMs(c.R) / 1000 }); })); }

/** Nel browser: gli elementi leggibili che escono, con il punto peggiore di ognuno. */
const leggi = (dur, cop, { su, giu, PASSO, FERMO, ARIA, GRIGLIA, BORDO }) => {
  const clip = [...document.querySelectorAll('.clip')].filter(e => e.dataset.start), root = document.getElementById('root'), q = [], peggio = new Map(); let misure = 0;
  window.vai = t => { tl.seek(t, false); clip.forEach(e => { const a = +e.dataset.start, d = +e.dataset.duration; e.style.visibility = t >= a - 1e-6 && t < a + d - 1e-6 ? 'visible' : 'hidden'; }); };
  const nome = e => e.id ? '#' + e.id : '.' + String(e.className.baseVal === undefined ? e.className : e.className.baseVal).trim().split(/\s+/).pop(), sfondo = e => e.closest('.ra-sfondo') || /-gs$/.test(String(e.className.baseVal || ''));
  const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT); let x; const schede = new Set();
  while ((x = w.nextNode())) { const e = x.parentElement; if (!x.data.trim() || /^(SCRIPT|STYLE)$/.test(e.tagName) || sfondo(e)) continue; const r = document.createRange(); r.selectNodeContents(x); q.push({ e, r, testo: x.data.trim().slice(0, 28), h: () => parseFloat(getComputedStyle(e).fontSize) });
    // la scheda, il pulsante o il timbro che porta il testo: conta intera
    for (let y = e; y && y !== root; y = y.parentElement) { const c = getComputedStyle(y); if (y.offsetHeight < 1300 && y.offsetWidth < 1300 && (c.backgroundColor !== 'rgba(0, 0, 0, 0)' || c.backgroundImage !== 'none' || parseFloat(c.borderTopWidth) > 5) && parseFloat(c.borderRadius)) schede.add(y); } }
  schede.forEach(e => q.push({ e, testo: 'scheda ' + nome(e) }));
  root.querySelectorAll('#logo, .ra-logo, #cuore, .barra, .mo-c, .ph').forEach(e => { if (!schede.has(e) && !(e.classList.contains('ph') && e.offsetHeight >= 1900)) q.push({ e, testo: nome(e) }); });
  root.querySelectorAll('.ph').forEach(e => { if (e.offsetHeight >= 1900) q.push({ e: e.querySelector('.ph-img'), testo: 'foto intera ' + nome(e) }); });
  root.querySelectorAll('svg').forEach(e => { if (!sfondo(e)) q.push({ e, svg: [...e.querySelectorAll('path, rect, circle')], testo: 'disegno ' + nome(e) }); });
  q.forEach(z => { const c = z.e.closest('.clip'); z.da = c ? +c.dataset.start : 0; z.a = c ? z.da + +c.dataset.duration : 1e9; });
  // prima dove sta, che costa poco: se e dentro la zona, che si veda o no non cambia nulla (tranne nel conto, una volta al secondo)
  const vede = z => { let op = 1; for (let y = z.e; y && y !== root; y = y.parentElement) { const c = getComputedStyle(y); if (c.visibility === 'hidden' || c.display === 'none' || (op *= +c.opacity) < 0.5) return false; } return true; };
  // coperto: in una griglia di punti l elemento non c e davvero (in prospettiva il riquadro e piu grande di lui) o ha davanti il fondo pieno di un altra scena
  document.head.insertAdjacentHTML('beforeend', '<style>#root *{pointer-events:auto!important}</style>');
  const pieno = e => { const c = getComputedStyle(e); return (/^rgb\(/.test(c.backgroundColor) || /gradient/.test(c.backgroundImage) && !/rgba|transparent/.test(c.backgroundImage)) && e.offsetHeight >= 900; };
  const coperto = (z, v) => { const mia = z.e.closest('.clip'), l = Math.max(2, v.l), r = Math.min(1078, v.r), t = Math.max(2, v.t), b = Math.min(1918, v.b); if (r <= l || b <= t) return true;
    const p = [0.06, 0.28, 0.5, 0.72, 0.94]; return p.flatMap(x => p.map(y => [x, y])).every(([x, y]) => { for (const e of document.elementsFromPoint(l + (r - l) * x, t + (b - t) * y)) { const sua = e.closest('.clip'); if (z.e === e || z.e.contains(e)) return false; if (sua && sua !== mia && pieno(e) && vede({ e })) return true; } return true; }); };
  const misura = (z, s) => { if (s < z.da - 1e-6 || s >= z.a - 1e-6) return null; let l = 1e9, r = -1e9, t = 1e9, b = -1e9; const piu = (c, z) => { if (!c.width && !c.height) return; l = Math.min(l, c.left - z); r = Math.max(r, c.right + z); t = Math.min(t, c.top - z); b = Math.max(b, c.bottom + z); };
    if (z.r) { [...z.r.getClientRects()].forEach(c => piu(c, 0)); const k = z.e.getBoundingClientRect().height / (z.e.offsetHeight || 1), h = z.h() * (k > 0.2 && k < 5 ? k : 1); t += h * 0.2; b -= h * 0.2; }   // inchiostro, non riquadro del carattere
    else if (z.svg) z.svg.forEach(e => { if (+getComputedStyle(e).opacity > 0.5 && !(e.parentElement.closest('g[opacity]') && +getComputedStyle(e.parentElement.closest('g[opacity]')).opacity < 0.5)) piu(e.getBoundingClientRect(), 0); }); else piu(z.e.getBoundingClientRect(), 0);
    const v = [l, r, t, b];   // prima del taglio della scatola: chi cresce o corre oltre il bordo si muove, anche se la parte che si vede resta uguale
    for (let y = z.e.parentElement; y && y !== root; y = y.parentElement) if (getComputedStyle(y).overflowY !== 'visible') { const c = y.getBoundingClientRect(); l = Math.max(l, c.left); r = Math.min(r, c.right); t = Math.max(t, c.top); b = Math.min(b, c.bottom); }
    return r - l < 1 || b - t < 1 || b <= 0 || t >= 1920 || r <= 0 || l >= 1080 ? null : { l, r, t, b, v }; };
  const segna = (z, v, s, di) => { const o = peggio.get(z); if (!o || di > o.di) peggio.set(z, { di, s: `${z.testo}: ${Math.round(v.t)}-${Math.round(v.b)}` + (v.l < 0 || v.r > 1080 ? ` (x ${Math.round(v.l)}-${Math.round(v.r)})` : '') + ` a ${s.toFixed(2)} s` }); };
  for (let s = 0; s < dur - 0.04; s += PASSO) { vai(s); const conta = Math.round(s / PASSO) % 10 === 0, a = q.map(z => { const v = misura(z, s); if (!v) return null; v.di = Math.max(su - v.t, v.b - giu, z.r ? Math.max(24 - v.l, v.r - 1056) : 0); return (conta || v.di > ARIA) && vede(z) ? v : null; }); if (conta) misure += a.filter(Boolean).length;
    a.forEach((v, i) => { if (v && v.di > ARIA && coperto(q[i], v)) a[i] = null; }); if (!a.some(v => v && v.di > ARIA)) continue; vai(s + 1 / 30); q.forEach((z, i) => { const v = a[i], u = v && v.di > ARIA && misura(z, s + 1 / 30), m = u ? Math.max(...u.v.map((x, j) => Math.abs(x - v.v[j]))) : 9; if (m > FERMO || m > 0.5 && v.t >= BORDO && v.b <= giu + su - BORDO) return; segna(z, v, s, v.di); }); }
  vai(cop); q.forEach(z => { const v = misura(z, cop); if (v && Math.max(GRIGLIA[0] - v.t, v.b - GRIGLIA[1]) > ARIA && vede(z)) segna(z, v, cop, 999); });
  return { misure, l: [...peggio.values()].sort((a, b) => b.di - a.di).map(v => v.s) };
};
(async () => {
  const K = { su: H.FEED.su, giu: H.FEED.giu, PASSO, FERMO, ARIA, GRIGLIA, BORDO }; let tot = 0;
  try {
    let provata = false; if (fogli) fs.mkdirSync(fogli, { recursive: true });
    await Promise.all(Array.from({ length: +process.env.INSIEME || 2 }, async () => { const b = await require('puppeteer-core').launch({ executablePath: chrome, headless: true, args: ['--allow-file-access-from-files', '--no-sandbox'] }); try { const p = await b.newPage(); await p.setViewport({ width: 1080, height: 1920 });
      for (let q; (q = casi.shift());) { await p.goto(require('url').pathToFileURL(path.join(q.dir, 'index.html')).href); await p.evaluate(() => document.fonts.ready); n++;
        const r = await p.evaluate(leggi, q.dur, q.cop, K); tot += r.misure; if (r.misure < 60) r.l.unshift('quasi niente da misurare: ' + r.misure);
        if (q.fascia && (q.fascia.y < H.FEED.su || q.fascia.y + q.fascia.h > H.GEO.reel.copTop + H.FASCIA - 6)) r.l.unshift('la scritta della voce esce dalla sua fascia');
        if (r.l.length) male(q.nome + '\n      ' + r.l.slice(0, +process.env.QUANTI || 6).join('\n      '));
        if (!provata) { provata = true; n++; const giu = 40 + (q.fascia ? H.FASCIA : 0), st = await p.addStyleTag({ content: `#root{top:-${giu}px}` });   // con la scritta della voce i testi partono gia piu in basso
          if (!(await p.evaluate(leggi, q.dur, q.cop, K)).l.length) male('la prova non si accorge di ' + q.nome + ' spostato di ' + giu + ' px'); await st.evaluate(e => e.remove()); }
        // fogli da guardare: a sinistra il 9:16 intero, a destra lo stesso fotogramma come nel feed
        if (fogli) { const tempi = [0.9, q.cop].concat([0.12, 0.3, 0.45, 0.62, 0.8].map(x => q.dur * x)), l = []; for (const s of tempi) { await p.evaluate(s => vai(s), s); l.push(await p.screenshot({ encoding: 'base64', type: 'jpeg', quality: 60 })); }
          const g = await b.newPage(); await g.setViewport({ width: 270 * tempi.length, height: 480 + 338 }); await g.setContent('<body style="margin:0;background:#888;display:flex;flex-wrap:wrap">' + l.map(u => `<img style="width:262px;height:466px;margin:4px" src="data:image/jpeg;base64,${u}">`).join('') + l.map(u => `<div style="width:262px;height:328px;margin:4px;background:url(data:image/jpeg;base64,${u}) 0 -69px/262px 466px"></div>`).join('')); await g.screenshot({ path: path.join(fogli, q.nome.replace(/[^a-z0-9-]+/gi, '-') + '.jpg'), type: 'jpeg', quality: 75 }); await g.close(); await p.bringToFront(); }
      } } finally { await b.close(); } }));
  } finally { fs.rmSync(base, { recursive: true, force: true }); }
  console.log(`${n - ko}/${n}, ${tot} misure fra ${K.su} e ${K.giu}`); process.exit(ko || !n ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
