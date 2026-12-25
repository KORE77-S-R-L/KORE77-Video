/**
 * Fotogrammi della prova di profondita: apre pagina.html in Chrome senza finestra e salva i fotogrammi di "oggi" (zoom del 4%)
 * e "nuova" (camera nello spazio). Uso: node resa.js cartella_dati cartella_uscita larghezza secondi '{"x":0.05,"y":-0.01,"z":0.1}'
 */
const fs = require('fs'), path = require('path'), http = require('http'), pp = require('puppeteer-core');
const [dati, fuori, largo, sec, mossa] = process.argv.slice(2), S = 2, FPS = 30;
(async () => {
  const js = JSON.parse(fs.readFileSync(path.join(dati, 'piani.json'))), W = Number(largo) * S, H = Math.round(Number(largo) * js.h / js.w / 2) * 2 * S;
  const tre = path.dirname(path.dirname(require.resolve('three')));
  const srv = http.createServer((q, r) => {
    const p = new URL(q.url, 'http://x').pathname, f = p === '/' ? path.join(__dirname, 'pagina.html') : p.startsWith('/three/') ? path.join(tre, path.normalize(p.slice(7))) : path.join(dati, path.basename(p));
    if (!fs.existsSync(f)) { r.writeHead(404); return r.end(); }
    r.writeHead(200, { 'content-type': f.endsWith('.html') ? 'text/html' : f.endsWith('.js') ? 'text/javascript' : f.endsWith('.png') ? 'image/png' : 'application/octet-stream' }); fs.createReadStream(f).pipe(r);
  }).listen(0, '127.0.0.1');
  await new Promise(k => srv.on('listening', k));
  const b = await pp.launch({ executablePath: process.env.CHROME, headless: true, protocolTimeout: 300000, args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const p = await b.newPage(); p.on('console', m => console.log('pagina:', m.text())); p.on('pageerror', e => { console.error('ERRORE', e.message); process.exit(1); });
  await p.goto(`http://127.0.0.1:${srv.address().port}/?w=${W}&h=${H}`); await p.waitForFunction('window.pronta === true', { timeout: 120000 });
  const N = Math.round(Number(sec) * FPS), m = JSON.parse(mossa); let peggio = 0;
  for (const tipo of ['oggi', 'nuova']) {
    fs.mkdirSync(path.join(fuori, tipo), { recursive: true }); const t0 = Date.now();
    for (let i = 0; i < N; i++) {
      const o = await p.evaluate((a, t, c) => window.fotogramma(a, t, c), tipo, i / (N - 1), m);
      fs.writeFileSync(path.join(fuori, tipo, String(i).padStart(4, '0') + '.png'), Buffer.from(o.png, 'base64')); if (tipo === 'nuova' && !i) console.log('PRIMO fotogramma diverso dalla foto:', (100 * o.diversi / W / H).toFixed(3) + '% dei pixel');
      if (tipo === 'nuova') peggio = Math.max(peggio, o.vuoti);
    }
    console.log('TEMPO', tipo, ((Date.now() - t0) / 1000).toFixed(1) + ' s per', N, 'fotogrammi', W + 'x' + H);
  }
  console.log('VUOTI pixel scoperti nel fotogramma peggiore:', peggio, 'su', W * H);
  await b.close(); srv.close();
})().catch(e => { console.error(e); process.exit(1); });
