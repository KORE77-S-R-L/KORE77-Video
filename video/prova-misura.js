/**
 * Prova della misura delle scritte nei reel con le scene: NODE_PATH=<node_modules con gsap e puppeteer-core> node video/prova-misura.js [dati.json | scrivi]
 * Ogni scritta visibile e ferma, in ogni scena (testi dell esempio, i piu lunghi ammessi in un reel e le opzioni), in 9:16, 4:5 e TikTok, anche a fondi
 * pieni, misura almeno MINIMO px veri: il corpo del carattere per tutte le scale. Eccezioni (audit, 2026-12-27):
 * - ACCESSORIE: elenco chiuso, minimo 32 (l occhiello troppo largo per una riga scende fino a 30, unica eccezione); una voce nuova solo con il si di audit;
 * - prova-misura.json: le scritte che erano gia sotto il minimo quel giorno, con la loro misura. Puo solo salire: "scrivi" alza o toglie, mai abbassa o aggiunge.
 * La scritta di esempio, che dice a chi guarda che i numeri sono inventati, stacca dal fondo almeno CONTRASTO a 1, letto dai pixel, su ogni fondo.
 * Con un file di dati misura quel reel, senza elenco: solo le accessorie. TIPI=capi,liste solo quelle scene. I racconti li misura prova-racconto.js.
 * CORSA=1: le stesse prove con il taglio veloce fra i punti acceso (video/taglio.js).
 */
'use strict';
const fs = require('fs'), os = require('os'), path = require('path');
const H = require('./hf-reel.js'), M = require('./scene'), PI = require('./pieno.js'), storia = require('./storia.js'), tipi = require('./scene/catalogo.json').tipi, { VARIANTI, dati } = require('./prova-dati.js');
const chrome = process.env.HYPERFRAMES_BROWSER_PATH || ['C:/Program Files/Google/Chrome/Application/chrome.exe', '/usr/bin/google-chrome', '/usr/bin/chromium'].find(f => fs.existsSync(f));
const risorse = path.join(__dirname, '../tutorial/assets'), ELENCO = path.join(__dirname, 'prova-misura.json'), MINIMO = 40, PICCOLO = 32, CONTRASTO = 4.5, PASSO = 0.3;
const TOLLERANZA = 0.2;   // px fra il Chrome di Windows, dove e nato l elenco, e quello di GitHub: sotto non e un cambio
const ACCESSORIE = [{ nome: 'scritta di esempio', testo: /^(Numeri|Dati)\sdi\sesempio$/ }, { nome: 'occhiello', id: /^(cop|rit|st)-occ$/, minimo: 30 }, { nome: 'indirizzo del sito', id: /^c-u$/ }, { nome: 'leggi su', id: /^(c|st)-b$/ }, { nome: 'sigla nel cerchio', testo: /^\S$/, cerchio: true }];
const arg = process.argv[2] || '', veri = arg && arg !== 'scrivi' ? JSON.parse(fs.readFileSync(arg, 'utf8')) : null, elenco = veri || !fs.existsSync(ELENCO) ? {} : JSON.parse(fs.readFileSync(ELENCO, 'utf8'));
const CORSA = process.env.CORSA ? { passaggio: 'corsa' } : {}, base = fs.mkdtempSync(path.join(os.tmpdir(), 'misura-')), casi = [], viste = new Map(), contrasti = new Map();
let n = 0, ko = 0; const male = x => { ko++; console.log('KO  ' + x); }, solo = t => !process.env.TIPI || process.env.TIPI.split(',').indexOf(t) >= 0;
storia.scegliMusica = () => ({});
// i limiti dei reel: con il testo piu lungo che ammettono la misura deve reggere, e un carattere in piu deve essere segnalato
const accorcia = (s, t) => { Object.entries(tipi[t].campi).forEach(([q, c]) => { if (c.maxReel && s[q] && s[q].length > c.maxReel) { n++; if (!M.limitiReel(s, false).some(x => x.indexOf(q + ':') === 0)) male(t + ' ' + q + ': oltre il limite dei reel, ma nessuno lo segnala'); s[q] = s[q].slice(0, c.maxReel); if (typeof s[q] === 'string') s[q] = s[q].replace(/ $/, 'e'); } }); return s; };
const monta = (formato, chiave, d) => {
  H.attivaTiktok(/tiktok$/.test(formato), true); if (/45$/.test(formato)) H.formatoProva('reel45');
  const dir = path.join(base, String(casi.length)), v = H.progetto(Object.assign({}, d, { id: 'prova', modello: 'notte', logo: path.join(risorse, 'logo.png'), cuore: path.join(risorse, 'cuore.png') }), dir, formato === 'storia' ? 'storia' : 'reel');
  casi.push({ formato, chiave, dir, dur: v.dur, lungo: String(d.occhiello).length > 28, alto: /45$/.test(formato) ? 1350 : 1920 });
};
if (veri) ['reel', 'reel45', 'tiktok'].forEach(f => { const problemi = M.controlla(veri, true).concat(veri.mostra.pieno ? PI.controlla(veri, M) : []); n++; if (problemi.length) male('dati: ' + problemi.join('; ')); monta(f, 'dati', veri); });
let giro = 0; if (!veri) for (const t of Object.keys(tipi).filter(solo)) for (const misura of ['corti', 'lunghi'].concat(Object.keys(VARIANTI[t] || {}))) {
  const s = accorcia(dati(tipi, t, misura, Object.assign({ tipo: t }, tipi[t].esempio)), t), durata = ['standard', 'breve'].find(q => !M.controllaScena(s, q).length); if (!durata) continue;   // il reel non la ammette: prova-tempi.js dice quali
  const punto = { titolo: 'Titolo del punto da leggere', testo: 'Testo del punto, corto.' }, d = { titolo: 'Titolo di prova', sottotitolo: '', occhiello: 'Prova', durata, punti: [punto, punto, punto], chiusuraTitolo: 'Chiusura', chiusuraTesto: 'Testo.' };
  ['reel', 'reel45', 'tiktok'].forEach(f => monta(f, t + ' ' + misura, Object.assign({}, d, { mostra: Object.assign({ copertina: Object.assign({}, s), punti: [s, s, s].map(x => Object.assign({}, x)) }, CORSA) })));
  const fondi = [['oro', 'notte', 'avorio', 'oro', 'notte'], ['avorio', 'notte', 'oro', 'avorio', 'notte'], ['notte', 'oro', 'notte', 'avorio', 'notte']][giro++ % 3];   // ogni fondo sotto la scritta di esempio, che sta nella copertina
  ['pieno', 'pieno45', 'pieno tiktok'].forEach(f => monta(f, t + ' ' + misura, Object.assign({}, d, { mostra: Object.assign({ copertina: Object.assign({}, s), punti: [s, s, s].map(x => Object.assign({}, x)), pieno: { fondi } }, CORSA) })));
}
// occhiello al limite di K-Hub (32 caratteri) e indirizzo del sito: una riga sola, nel reel senza scene, con la foto e solo testo
if (!veri && solo('occhiello')) ['reel', 'reel45', 'tiktok'].forEach(f => [path.join(__dirname, 'foto', 'commessa-tablet.jpg'), ''].forEach(foto => monta(f, 'occhiello lungo' + (foto ? ' con foto' : ''), { foto, formato: foto ? undefined : 'testo', occhiello: 'Insights · Commercio elettronicO', titolo: 'Titolo di prova', sottotitolo: '', durata: 'standard', punti: [1, 2, 3].map(i => ({ titolo: 'Punto ' + i, testo: 'Testo.' })), chiusuraTitolo: 'Chiusura', chiusuraTesto: 'Testo.' })));
// copertina senza scene e storia, con titolo e sottotitolo piu lunghi del registro: 40 px, niente uno sull altro, fondo entro il punto piu basso di prima (copGiu); nella storia 40 px sopra il pulsante
const GIU = { reel: H.FEED.giu, reel45: 1240, tiktok: 1442, storia: 1550 };
if (!veri && solo('sottotitolo')) ['reel', 'reel45', 'tiktok', 'storia'].forEach(f => ['giacca-grigia.jpg', 'commessa-tablet.jpg'].concat(f === 'storia' ? [] : '').forEach(foto => monta(f, 'sottotitolo lungo ' + (foto || 'solo testo'), { foto: foto && path.join(__dirname, 'foto', foto), formato: foto ? undefined : 'testo', occhiello: 'Prova', titolo: 'Quando l\'e-commerce cresce, il gestionale va ripensato da capo', sottotitolo: 'Quando il dato più aggiornato sta in un file tenuto a mano, l\'azienda dipende da una persona sola. Prima dell\'AI vanno sistemate le fondamenta: ecco come si fa.', durata: 'standard', punti: [1, 2, 3].map(() => ({ titolo: 'Punto', testo: 'Testo.' })), chiusuraTitolo: 'Chiusura', chiusuraTesto: 'Testo.' })));
// i testi piu lunghi che prepara.js lascia passare (titolo 140, sottotitolo 260), a frasi e in una frase sola: si accorcia il sottotitolo, mai la foto
if (!veri && solo('sottotitolo')) ['reel', 'reel45', 'tiktok', 'storia'].forEach(f => ['Il dato vive in un posto solo. Ogni canale lo legge da lì e nessuno lo ricopia. ', 'il dato vive in un posto solo e ogni canale lo legge da lì senza che nessuno lo ricopi a mano, '].forEach((s, i) => ['giacca-grigia.jpg'].concat(f === 'storia' ? [] : '').forEach(foto => monta(f, 'sottotitolo massimo ' + (i + 1) + ' ' + (foto || 'solo testo'), { foto: foto && path.join(__dirname, 'foto', foto), formato: foto ? undefined : 'testo', occhiello: 'Prova', titolo: 'Quando l\'e-commerce cresce, il gestionale va ripensato da capo. '.repeat(3).slice(0, 140).trim(), sottotitolo: s.repeat(4).slice(0, 260).trim(), durata: 'standard', punti: [1, 2, 3].map(() => ({ titolo: 'Punto', testo: 'Testo.' })), chiusuraTitolo: 'Chiusura', chiusuraTesto: 'Testo.' }))));
const luce = c => { const l = c.map(x => { x /= 255; return x <= 0.03928 ? x / 12.92 : Math.pow((x + 0.055) / 1.055, 2.4); }); return 0.2126 * l[0] + 0.7152 * l[1] + 0.0722 * l[2]; }, rapporto = (a, b) => (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
const leggi = (dur, PASSO) => {
  const clip = [...document.querySelectorAll('.clip')].filter(e => e.dataset.start), w = document.createTreeWalker(document.getElementById('root'), NodeFilter.SHOW_TEXT), testi = [], min = new Map(); let x, viste = 0, es = null;
  while ((x = w.nextNode())) if (x.textContent.trim() && !/^(SCRIPT|STYLE)$/.test(x.parentElement.tagName)) testi.push({ e: x.parentElement, s: x.textContent.trim().replace(/\s+/g, ' '), prima: 0 });
  const vai = window.vai = t => { tl.seek(t, false); clip.forEach(e => { const a = +e.dataset.start, d = +e.dataset.duration; e.style.visibility = t >= a - 1e-6 && t < a + d - 1e-6 ? 'visible' : 'hidden'; }); };
  for (let t = 0; t < dur; t += PASSO) { vai(t);
    testi.forEach(q => { let op = 1, k = 1; for (let y = q.e; y && y !== document.body; y = y.parentElement) { const c = getComputedStyle(y); if (c.visibility === 'hidden' || c.display === 'none' || (op *= +c.opacity) < 0.5) { q.prima = 0; return; } if (c.transform !== 'none') { const m = new DOMMatrix(c.transform); k *= Math.hypot(m.c, m.d); } }
      const px = parseFloat(getComputedStyle(q.e).fontSize) * k, ferma = q.prima && Math.abs(px - q.prima) < q.prima * 0.02; q.prima = px; if (!ferma) return; viste++;
      if (op > 0.98 && !es && /^(Numeri|Dati) di esempio$/.test(q.s)) { const r = q.e.getBoundingClientRect(); if (r.width) { es = { t, op }; q.e.dataset.es = 1; } }
      const cerchio = getComputedStyle(q.e).borderRadius === '50%', ch = q.s + (cerchio ? '|o' : ''), v = min.get(ch); if (!v || px < v.px) min.set(ch, { s: q.s, px, t, id: q.e.id || '', cerchio, righe: Math.round(q.e.offsetHeight / parseFloat(getComputedStyle(q.e).fontSize) / 1.3) }); }); }
  return { viste, es, l: [...min.values()] };
};
(async () => {
  const b = await require('puppeteer-core').launch({ executablePath: chrome, headless: true, args: ['--allow-file-access-from-files', '--no-sandbox'] });
  try {
    await Promise.all([0, 1, 2].map(async () => { const p = await b.newPage();
      for (let q; (q = casi.shift());) { const nome = q.formato + ' ' + q.chiave;
        await p.setViewport({ width: 1080, height: q.alto }); await p.goto(require('url').pathToFileURL(path.join(q.dir, 'index.html')).href); await p.evaluate(() => document.fonts.ready); n++;
        const r = await p.evaluate(leggi, q.dur, PASSO);
        if (r.viste < 20) male(nome + ': quasi nessuna scritta letta (' + r.viste + ')');
        r.l.forEach(v => { const acc = ACCESSORIE.find(a => (!a.testo || a.testo.test(v.s)) && (!a.id || a.id.test(v.id)) && (!a.cerchio || v.cerchio)), dove = nome + ': "' + v.s.slice(0, 40) + '" ' + v.px.toFixed(1) + ' px a ' + v.t.toFixed(1) + ' s';
          if (acc) { const m = acc.minimo && q.lungo ? acc.minimo : PICCOLO; if (v.px < m - 0.05) male(dove + ', meno di ' + m + ' (' + acc.nome + ')'); if (v.righe > 1 && /^(occhiello|indirizzo)/.test(acc.nome)) male(dove + ', va a capo (' + acc.nome + ')'); return; }
          const k = q.chiave + ' | ' + v.s, o = viste.get(k); if (!o || v.px < o.px) viste.set(k, { px: v.px, dove }); });
        if (/^sottotitolo/.test(q.chiave)) { const y = await p.evaluate(() => ['ph', 'riga', 'occ', 'tit', 'sot'].map(i => document.getElementById('cop-' + i) || document.getElementById('st-' + i)).filter(Boolean).map(e => { let t = 0; for (let x = e; x && x.id !== 'root'; x = x.offsetParent) t += x.offsetTop; const g = document.createRange(); g.selectNodeContents(e); return { id: e.id, su: t, giu: t + e.offsetHeight, alta: e.offsetHeight, ultima: /-sot$/.test(e.id) ? Math.max(...[...g.getClientRects()].filter((r, i, l) => r.bottom > l[l.length - 1].bottom - 10).map(r => r.right)) - e.getBoundingClientRect().left : 999 }; }));
          n++; y.forEach((v, i) => { if (i && v.su < y[i - 1].giu) male(nome + ': ' + v.id + ' tocca ' + y[i - 1].id); }); if (/-ph$/.test(y[0].id) && /giacca/.test(q.chiave) && y[0].alta < 490) male(nome + ': foto alta solo ' + y[0].alta + ' px, accorciare il sottotitolo'); if (y[y.length - 1].ultima < 150) male(nome + ': in fondo al sottotitolo resta una parola corta'); if (y[y.length - 1].giu > GIU[q.formato]) male(nome + ': i testi arrivano a ' + y[y.length - 1].giu + ', oltre ' + GIU[q.formato]); }
        if (r.es) {   // il fondo vero dietro la scritta: fotografato con il testo trasparente, conta il punto peggiore
          const z = await p.evaluate(t => { vai(t); const e = document.querySelector('[data-es]'), g = document.createRange(), w = document.createTreeWalker(e, NodeFilter.SHOW_TEXT); let x; while ((x = w.nextNode())) if (/di\sesempio/.test(x.textContent)) break; g.selectNodeContents(x); const k = g.getBoundingClientRect(), c = getComputedStyle(e).color; e.style.color = 'transparent'; return { x: k.left, y: k.top, width: k.width, height: k.height, c }; }, r.es.t);
          const png = await p.screenshot({ encoding: 'base64', clip: { x: z.x, y: z.y, width: z.width, height: z.height } });
          const px = await p.evaluate(async u => { const i = new Image(); i.src = u; await i.decode(); const c = document.createElement('canvas'); c.width = i.width; c.height = i.height; const g = c.getContext('2d'); g.drawImage(i, 0, 0); const d = g.getImageData(0, 0, i.width, i.height).data, o = []; for (let j = 0; j < d.length; j += 4 * 7) o.push([d[j], d[j + 1], d[j + 2]]); return o; }, 'data:image/png;base64,' + png);
          const testo = luce(z.c.match(/[\d.]+/g).slice(0, 3).map(Number)), peggio = Math.min(...px.map(x => rapporto(testo, luce(x)))); n++;
          contrasti.set(q.formato, Math.min(peggio, contrasti.get(q.formato) || 99)); if (peggio < CONTRASTO) male(nome + ': la scritta di esempio stacca solo ' + peggio.toFixed(1) + ' a 1');
        }
      } }));
  } finally { await b.close(); fs.rmSync(base, { recursive: true, force: true }); }
  const oggi = {}, nuovo = {}; viste.forEach((v, k) => { if (v.px < MINIMO - 0.05) oggi[k] = Math.floor(v.px * 10) / 10; });
  Object.keys(oggi).forEach(k => { n++; if (elenco[k] === undefined) male(viste.get(k).dove + ', meno di ' + MINIMO); else if (oggi[k] < elenco[k] - TOLLERANZA) male(viste.get(k).dove + ', era ' + elenco[k] + ': puo solo salire'); });
  Object.keys(elenco).filter(k => solo(k.split(' ')[0])).forEach(k => { n++; if (oggi[k] === undefined || oggi[k] > elenco[k] + TOLLERANZA) { if (arg !== 'scrivi') male('"' + k + '" ora e ' + (oggi[k] || 'a posto') + ': aggiornare l elenco con scrivi'); } });
  if (arg === 'scrivi' && !ko) { Object.keys(elenco).forEach(k => { if (!solo(k.split(' ')[0])) nuovo[k] = elenco[k]; else if (oggi[k] !== undefined) nuovo[k] = Math.max(oggi[k], elenco[k]); }); fs.writeFileSync(ELENCO, JSON.stringify(nuovo, null, 1) + '\n'); }
  console.log('contrasto della scritta di esempio, il peggiore: ' + ([...contrasti].map(([f, v]) => f + ' ' + v.toFixed(1)).join(', ') || 'non c e'));
  if (process.env.NASCI) fs.writeFileSync(process.env.NASCI, JSON.stringify(oggi, null, 1) + '\n');
  console.log(`${n - ko}/${n}` + (veri ? '' : ', ' + Object.keys(elenco).length + ' scritte ancora da alzare')); process.exit(ko ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
