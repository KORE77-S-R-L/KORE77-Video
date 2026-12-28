/**
 * Il cerchio di Dino non copre mai il disegno (27/12): node lungo/prova-cerchio.js [cartella per le immagini]   (GSAP, puppeteer-core e Chrome)
 * Ogni tipo di immagine della libreria, con il suo esempio del catalogo e nei due temi, stretto come fa mostra.js: a disegno finito niente di
 * visibile tocca il cerchio con il bordo. La prova fallisce anche se, senza stringere, nessun tipo lo toccasse: vorrebbe dire che non misura piu.
 */
'use strict';
const fs = require('fs'), os = require('os'), path = require('path'), assert = require('assert');
const M = require('../video/scene'), VE = require('./veri.js'), cat = require('../video/scene/catalogo.json').tipi, tieni = process.argv[2], B = { x: 120, y: 190, w: 1680, h: 728 }, Q = VE.CERCHIO;
const chrome = process.env.HYPERFRAMES_BROWSER_PATH || ['C:/Program Files/Google/Chrome/Application/chrome.exe', '/usr/bin/google-chrome', '/usr/bin/chromium'].find(f => fs.existsSync(f));
(async () => {
  const dir = tieni || fs.mkdtempSync(path.join(os.tmpdir(), 'cerchio-')), as = path.join(dir, 'assets'), f = path.join(dir, 'p.html'); fs.mkdirSync(as, { recursive: true }); M.font(as);
  fs.copyFileSync(process.env.GSAP || require.resolve('gsap/dist/gsap.min.js'), path.join(as, 'gsap.min.js'));
  const b = await require('puppeteer-core').launch({ executablePath: chrome, headless: true, args: ['--allow-file-access-from-files', '--no-sandbox'] });
  let ko = 0, n = 0, larghi = 0;
  try {
    const p = await b.newPage(); await p.setViewport({ width: 1920, height: 1080 });
    const tocca = async (tipo, tema, stringi) => {
      const tl = [], s = Object.assign({ larga: true }, cat[tipo].esempio, { tempi: Array.from({ length: 14 }, (_, i) => 1 + i * 0.8) }), h = M.scena('q', s, B, 0, 30, tl, false, { tema, scala: 1.5 });
      fs.writeFileSync(f, `<!doctype html><meta charset="utf-8"><script src="assets/gsap.min.js"></script><style>*{box-sizing:border-box}body{margin:0}${M.css(tema)}</style><div id="root" style="position:relative;width:1920px;height:1080px;overflow:hidden;background:${M.TEMI[tema].fondo}"><div style="position:absolute;left:0;top:0;width:1920px;height:1080px;transform:scale(${stringi});transform-origin:${B.x}px ${B.y}px">${h}</div></div><script>var tl=gsap.timeline({paused:true});${tl.join('\n')}</script>`);
      await p.goto(require('url').pathToFileURL(f).href); await p.evaluate(() => document.fonts.ready);
      return p.evaluate((cx, cy, R) => {
        tl.seek(26); const o = [];
        document.querySelectorAll('#root *').forEach(e => {
          const g = getComputedStyle(e), scritta = [...e.childNodes].some(x => x.nodeType === 3 && x.textContent.trim()), dipinto = scritta || /^(svg|img|path|rect|circle|line)$/i.test(e.tagName) || g.backgroundColor !== 'rgba(0, 0, 0, 0)' || parseFloat(g.borderTopWidth) > 0;
          if (!dipinto) return; for (let v = e; v && v.id !== 'root'; v = v.parentElement) { const c = getComputedStyle(v); if (+c.opacity < 0.1 || c.visibility === 'hidden' || c.display === 'none') return; }
          const q = e.getBoundingClientRect(); if (!q.width || !q.height) return;
          if (Math.hypot(Math.max(q.left - cx, 0, cx - q.right), Math.max(q.top - cy, 0, cy - q.bottom)) < R) o.push(`${(e.textContent.trim() || e.tagName).slice(0, 24)} fino a ${Math.round(q.right)}x${Math.round(q.bottom)}`);
        });
        return o;
      }, Q.x + Q.d / 2, Q.y + Q.d / 2, Q.d / 2 + Q.bordo + 8);
    };
    for (const tipo of M.TIPI) {
      assert.ok(cat[tipo] && cat[tipo].esempio, tipo + ' senza esempio nel catalogo');
      for (const tema of Object.keys(M.TEMI)) { const x = await tocca(tipo, tema, VE.STRINGI); n++; if (x.length) { ko++; console.log(`KO  ${tipo} ${tema}: ${x.slice(0, 3).join(' | ')}`); } if (tieni && tema === 'avorio') await p.screenshot({ path: path.join(dir, `s-${tipo}.png`) }); }
      if ((await tocca(tipo, 'avorio', 1)).length) larghi++;
    }
    if (!larghi) { ko++; console.log('KO  senza stringere nessun tipo tocca il cerchio: la misura non vede piu niente'); }
  } finally { await b.close(); if (!tieni) fs.rmSync(dir, { recursive: true, force: true }); }
  console.log(`cerchio di Dino: ${n - ko}/${n} liberi, senza stringere ${larghi} tipi lo toccherebbero`); process.exit(ko ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
