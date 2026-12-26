/**
 * Prova della scritta "Numeri di esempio": NODE_PATH=<node_modules con gsap e puppeteer-core> node video/prova-scritta.js [cartella con hf-reel.js] [cartella per le immagini]
 * La scritta e larga il doppio di "esempio" (2026-12-26): in ogni tipo di scena che la porta, nei tre formati, in copertina e nei punti, con i testi
 * dell esempio e con i piu lunghi ammessi dal catalogo, e nei video lunghi in 16:9, anche accanto alla colonna del volto (lungo/mostra.js), non tocca altri testi, resta nel suo riquadro e nella scena, e non scende sotto i 32 px.
 * Serve Chrome (HYPERFRAMES_BROWSER_PATH).
 */
'use strict';
const fs = require('fs'), os = require('os'), path = require('path');
const qui = path.resolve(process.argv[2] || __dirname), foto = process.argv[3], M = require(path.join(qui, 'scene/index.js')), H = require(path.join(qui, 'hf-reel.js')), tipi = require(path.join(qui, 'scene/catalogo.json')).tipi;
const chrome = process.env.HYPERFRAMES_BROWSER_PATH || ['C:/Program Files/Google/Chrome/Application/chrome.exe', '/usr/bin/google-chrome', '/usr/bin/chromium'].find(f => fs.existsSync(f));
const testo = n => n <= 7 ? '1.290 €'.slice(0, n) : 'Magazzino commerciale nuovo di Milano centro'.slice(0, n).replace(/ $/, 'e');
const lungo = (c, es) => c.tipo === 'testo' ? testo(c.max) : c.tipo === 'elenco' && Array.isArray(c.voce) ? Array.from({ length: c.max }, (x, i) => c.voce.map((v, j) => lungo(v, (es && (es[i] || es[0]) || [])[j]))) :
  c.tipo === 'elenco' ? Array.from({ length: c.max }, (x, i) => lungo(c.voce, es && (es[i] || es[0]))) : c.tipo === 'coppia' ? c.voce.map(v => lungo(v)) : es;

// scene con le opzioni facoltative (2026-12-26), con i testi piu lunghi ammessi: non stanno nell esempio del catalogo e senza questi casi nessuno le misura
const righe = (n, x) => Array.from({ length: n }, (y, i) => [testo(18), i === n - 1 ? x : testo(18)]);
const VARIANTI = { tabella: { fascia: { colonne: [testo(18), testo(18)], righe: righe(5, ''), vuota: [4, 1], scritta: testo(40), fascia: true }, risposta: { vuota: undefined, scritta: undefined, colonne: [testo(18), testo(18)], righe: righe(5, '1.290€'), riempie: [4, 1], risposta: true } },
  misura: { tira: { prima: undefined, voce2: undefined, voce: testo(12), valore: '11.190 €', fumetto: testo(28), esito: testo(32), tira: true } },
  capi: { valori: { domanda: undefined, risposta: undefined, trovati: undefined, voce: testo(12), valori: [testo(10), testo(10), ''] }, regola: { domanda: undefined, risposta: undefined, trovati: undefined, regola: [[testo(16), testo(10)], [testo(16), testo(10)]] } },
  corsa: { sbaglia: { corsie: [[testo(22), testo(28), true], [testo(22), testo(28), false]], sbaglia: true } } };
const FORMATI = process.env.FORMATI ? process.env.FORMATI.split(',') : ['reel', 'reel45', 'tiktok', 'largo', 'colonna'];   // FORMATI=reel,tiktok per girarne solo alcuni, insieme agli altri

(async () => {
  const b = await require('puppeteer-core').launch({ executablePath: chrome, headless: true, args: ['--allow-file-access-from-files', '--no-sandbox'] });
  const f = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'scritta-')), 'p.html'); const as = path.join(path.dirname(f), 'assets'); fs.mkdirSync(as); let n = 0, ko = 0, visti = new Set();
  const caratteri = M.font(as);
  try {
    const p = await b.newPage(); await p.setViewport({ width: 1080, height: 1920 });
    for (const formato of FORMATI) for (const posto of ['copertina', 'punto']) for (const t of Object.keys(tipi).filter(t => !process.env.TIPI || process.env.TIPI.split(',').indexOf(t) >= 0)) for (const misura of ['corti', 'lunghi'].concat(formato === 'colonna' ? [] : Object.keys(VARIANTI[t] || {}))) {
      const W = formato === 'largo' || formato === 'colonna', col = formato === 'colonna'; if (W && posto === 'copertina' || col && ['confronto', 'frase', 'errore', 'tabella'].indexOf(t) < 0) continue;
      const G = W ? { H: 1080 } : H.GEO[formato], ap = posto === 'copertina', r = W ? { x: 120, y: 190, w: col ? 1340 : 1680, h: 728 } : { x: G.sx, y: ap ? G.copTop : G.moTop, w: G.dx - G.sx, h: ap ? G.moCop : G.moH }, es = tipi[t].esempio, s = Object.assign(W ? { larga: true } : {}, es, col ? { stretta: true } : null);
      if (misura === 'lunghi') Object.keys(tipi[t].campi).forEach(k => { const c = tipi[t].campi[k]; if (!c.facoltativo || es[k] !== undefined) s[k] = lungo(c, es[k]); });
      if (t === 'tabella') { s.esempio = true; if (misura === 'lunghi') { s.colonne = [testo(18), testo(18)]; s.righe = Array.from({ length: 5 }, (x, i) => [testo(18), i === 2 ? '' : testo(18)]); s.vuota = [2, 1]; } }
      const va = VARIANTI[t] && VARIANTI[t][misura]; if (va) Object.keys(va).forEach(k => { if (va[k] === undefined) delete s[k]; else s[k] = va[k]; });
      if (t === 'liste' && misura === 'lunghi') s.righe.forEach((q, i) => { if (i % 2) q[2] = '1.190€'; });
      if (t === 'misura' && misura === 'lunghi') s.prima = '11.190 €';
      if (t === 'accesso' && misura === 'lunghi') s.voci[0][1] = s.nostro;
      if (col && t === 'confronto') s.canali = s.canali.map(v => [v[0].slice(0, 12), v[1]]);   // oltre 12 caratteri lungo/mostra.js non usa la colonna
      const male = M.controllaScena(s); if (male.length) { n++; ko++; console.log('KO  ' + t + ' ' + misura + ': dati della prova sbagliati, ' + male.join('; ')); continue; }
      for (const voce of misura === 'lunghi' ? ['si', 'dati'] : ['si']) {   // le due formule: in un video misto "Dati di esempio" puo stare su qualunque scena
      const html = M.scena('p', s, r, 0, 4.5, [], false, { apre: ap, scritta: voce, scala: W ? 1.5 : 1 }); if (voce === 'dati' && !/dati&nbsp;di/i.test(html)) continue; const con = /(numeri|dati)&nbsp;di/i.test(html); if (con) visti.add(t);
      fs.writeFileSync(f, `<!doctype html><meta charset="utf-8"><style>${caratteri}*{margin:0}body{width:${W ? 1920 : 1080}px;height:${G.H}px;background:#0F172A;position:relative;overflow:hidden}${M.css('notte')}</style>${html}`);
      await p.setViewport({ width: W ? 1920 : 1080, height: W ? 1080 : 1920 }); await p.goto(require('url').pathToFileURL(f).href); await p.evaluate(() => document.fonts.ready);
      const q = await p.evaluate((r, stretto) => {
        const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT), tutti = []; let x;
        while ((x = w.nextNode())) if (x.textContent.trim()) { const g = document.createRange(); g.selectNodeContents(x); [...g.getClientRects()].forEach(c => tutti.push({ e: x.parentElement, s: x.textContent.trim(), l: c.left, r: c.right, t: c.top, b: c.bottom })); }
        const io = tutti.filter(c => /(numeri|dati)\u00a0di\u00a0esempio/i.test(c.s)), tocca = [];
        io.forEach(a => { tutti.filter(c => c.s !== a.s && !(c.e === a.e)).forEach(c => { const dx = Math.min(a.r, c.r) - Math.max(a.l, c.l), dy = Math.min(a.b, c.b) - Math.max(a.t, c.t); if (dx > -8 && dy > 4) tocca.push(c.s + ' (' + Math.round(dx) + ' x ' + Math.round(dy) + ')'); });
          const carta = a.e.closest('.mo-c'), k = carta ? carta.getBoundingClientRect() : { left: r.x, right: r.x + r.w, top: r.y, bottom: r.y + r.h }, fuori = Math.max(k.left - a.l, a.r - k.right, k.top - a.t, a.b - k.bottom); if (fuori > 1) tocca.push('fuori dal riquadro di ' + Math.round(fuori)); if (parseFloat(getComputedStyle(a.e).fontSize) < 32) tocca.push('piu piccola di 32 px'); });
        // dentro un riquadro nessun testo sopra un altro, scritta o no (26/12: Magazzino sopra Giacenza in 16:9); quelli nascosti in attesa non contano
        const vede = e => { for (let x = e; x && x !== document.body; x = x.parentElement) if (getComputedStyle(x).opacity === '0') return false; return true; };
        if (stretto) tutti.forEach((a, i) => tutti.slice(i + 1).forEach(c => { const k = a.e.closest('.mo-c'); if (!k || k !== c.e.closest('.mo-c') || a.e === c.e || !vede(a.e) || !vede(c.e)) return; const dx = Math.min(a.r, c.r) - Math.max(a.l, c.l), dy = Math.min(a.b, c.b) - Math.max(a.t, c.t); if (dx > 4 && dy > 10) tocca.push(a.s + ' sopra ' + c.s + ' (' + Math.round(dx) + ' x ' + Math.round(dy) + ')'); }));
        // nessun testo oltre il bordo del suo riquadro (26/12: flusso); mo-k segna le fasce, i fumetti e la carta di misura, e li si misura anche il testo che deve ancora comparire
        tutti.forEach(a => { const k = a.e.closest('.mo-c, .mo-k'); if (!k || !vede(a.e) && !k.classList.contains('mo-k')) return; const g = k.getBoundingClientRect(), z = Math.max(g.left - a.l, a.r - g.right, g.top - a.t, a.b - g.bottom); if (z > 0) tocca.push(a.s + ' fuori dal riquadro di ' + Math.round(z)); });
        return { righe: io.length, tocca };
      }, r, true);
      const ok = q.righe === (con ? 1 : 0) && !q.tocca.length; n++; if (!ok) ko++; console.log((ok ? 'ok  ' : 'KO  ') + [formato, posto, t, misura].concat(voce === 'dati' ? 'dati' : []).join(' ') + (ok ? '' : ': ' + (q.righe !== (con ? 1 : 0) ? q.righe + ' righe; ' : '') + q.tocca.join('; ')));
      if (foto) await p.screenshot({ path: path.join(foto, [t, formato, posto, misura].join('-') + '.png'), clip: { x: 0, y: r.y - 20, width: W ? 1920 : 1080, height: r.h + 40 } });
      }
    }
  } finally { await b.close(); }
  if (!process.env.TIPI && visti.size < (FORMATI.join() === 'colonna' ? 2 : 10)) { ko++; console.log('KO  scene con la scritta: solo ' + visti.size); }
  console.log(`${n - ko}/${n}, ${visti.size} tipi`); process.exit(ko ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
