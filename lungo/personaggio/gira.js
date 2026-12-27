/**
 * Filmati del personaggio disegnato (27/12): apre la pagina del volto in Chrome senza rete e fotografa un fotogramma alla volta.
 *   node lungo/personaggio/gira.js <volto.html | volto.b64 (gzip e base64)> <copione.json> <tempi.json> <suoni.json> <cartella d uscita>
 * Contratto del volto, sostituibile senza toccare questo codice: una pagina sola, senza file esterni, con un canvas quadrato #c, INQUADRA [x, y, lato]
 * (il quadrato del canvas che finisce nel cerchio), disegna(stato di movimento.js), e il titolo "fatto" quando e pronta. Il volto vero e un segreto.
 * Scrive p<n>.mp4 (muto, quadrato) per ogni tratto di frasi vicine e personaggio.json. Un errore toglie il tratto, mai il video.
 */
'use strict';
const fs = require('fs'), path = require('path'), os = require('os'), zlib = require('zlib'), crypto = require('crypto');
const { spawn, execFileSync } = require('child_process');
const { prepara, controlla } = require('./movimento.js');
const FPS = 30, LATO = 464;   // due volte il cerchio, per una riduzione netta

/** Tratti: frasi scelte una dopo l altra nella stessa scena, un filmato solo che resta per tutte. [{ n, frasi: [n], scena, start, dur, S }] */
function tratti(cop, T, suoni) {
  const out = [], no = []; let nf = 0;
  cop.scene.forEach((s, i) => {
    const base = nf, tot = (s.frasi || []).length; nf += tot; if (!Array.isArray(s.personaggio)) return;
    const k = [...new Set(s.personaggio.map(x => Number(x && x.frase)))].filter(x => Number.isInteger(x) && x >= 0 && x < tot).sort((a, b) => a - b); let g = [];
    const chiudi = () => { if (!g.length) return; const n = g[0], manca = g.find(x => !(suoni.frasi || {})[x]); if (manca) no.push({ scena: i + 1, n, motivo: `frase ${manca}: ${(suoni.no || {})[manca] || 'senza suoni'}` });
      else { const a = T.frasi[n - 1].start, z = T.frasi[g[g.length - 1] - 1], S = []; for (const x of g) { const o = T.frasi[x - 1].start - a; for (const q of suoni.frasi[x].S) S.push({ ...q, a: q.a + o, b: q.b + o }); } out.push({ n, frasi: g, scena: i + 1, start: a, dur: z.start + z.dur - a, S }); } g = []; };
    k.forEach(x => { const n = base + x + 1; if (g.length && n !== g[g.length - 1] + 1) chiudi(); g.push(n); }); chiudi();
  });
  return { ok: out, no };
}
function leggiVolto(f) { const b = fs.readFileSync(f); return /\.b64$/.test(f) ? zlib.gunzipSync(Buffer.from(b.toString('utf8').trim(), 'base64')) : b; }
const trovaChrome = () => [process.env.CHROME, process.env.HYPERFRAMES_BROWSER_PATH, 'C:/Program Files/Google/Chrome/Application/chrome.exe', '/usr/bin/google-chrome', '/usr/bin/chromium'].find(x => x && fs.existsSync(x));
/** Un Chrome solo, senza rete: ogni indirizzo esterno porta a un nome che non esiste, e se la pagina ci prova ci si ferma. */
async function browser(pagina) {
  const bin = trovaChrome(); if (!bin) throw new Error('Chrome non trovato');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'volto-')); fs.writeFileSync(path.join(dir, 'v.html'), pagina, { mode: 0o600 });
  const c = spawn(bin, ['--headless=new', '--no-first-run', '--no-sandbox', '--hide-scrollbars', '--host-resolver-rules=MAP * ~NOTFOUND', '--remote-debugging-port=0', '--remote-debugging-address=127.0.0.1', '--user-data-dir=' + path.join(dir, 'p'), 'about:blank'], { stdio: ['ignore', 'ignore', 'pipe'] });
  const via = async () => { c.kill(); await new Promise(o => setTimeout(o, 800)); try { fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 400 }); } catch (e) { fs.rmSync(path.join(dir, 'v.html'), { force: true }); } };
  try {
    const u = await new Promise((ok, no) => { let s = ''; c.stderr.on('data', d => { s += d; const m = s.match(/ws:\/\/\S+/); if (m) ok(m[0]); }); c.on('exit', () => no(new Error('Chrome si e chiuso'))); setTimeout(() => no(new Error('Chrome non risponde')), 60000); });
    const w = new WebSocket(u); await new Promise((o, x) => { w.onopen = o; w.onerror = () => x(new Error('Chrome non raggiunto')); });
    let n = 0, ses; const at = {}, fuori = []; let rotta = false; w.onmessage = e => { const m = JSON.parse(e.data); if (m.method === 'Network.requestWillBeSent' && !/^(file|data|blob|about):/.test(m.params.request.url)) fuori.push(1); if (m.method === 'Runtime.exceptionThrown') rotta = true; if (m.id && at[m.id]) { at[m.id][m.error ? 1 : 0](m.error ? new Error(m.error.message) : m.result); delete at[m.id]; } };
    const cmd = (method, params = {}) => new Promise((o, x) => { const i = ++n, t = setTimeout(() => x(new Error('Chrome fermo')), 180000); at[i] = [v => { clearTimeout(t); o(v); }, v => { clearTimeout(t); x(v); }]; w.send(JSON.stringify({ id: i, method, params, ...(ses ? { sessionId: ses } : {}) })); });
    const { targetId } = await cmd('Target.createTarget', { url: 'about:blank' }); ses = (await cmd('Target.attachToTarget', { targetId, flatten: true })).sessionId; await cmd('Runtime.enable'); await cmd('Network.enable'); await cmd('Page.enable');
    // il testo di un errore della pagina non va mai nel log: potrebbe contenere pezzi del volto
    const val = async x => { const r = await cmd('Runtime.evaluate', { expression: x, awaitPromise: true, returnByValue: true }); if (r.exceptionDetails) throw new Error('errore nella pagina del volto'); return r.result.value; };
    await cmd('Page.navigate', { url: 'file:///' + path.join(dir, 'v.html').replace(/\\/g, '/').replace(/^\//, '') }); const t0 = Date.now(); while (await val('document.title') !== 'fatto') { if (rotta) throw new Error('errore nella pagina del volto'); if (Date.now() - t0 > 240000) throw new Error('volto non pronto'); await new Promise(o => setTimeout(o, 300)); }
    if (!await val("typeof disegna==='function'&&Array.isArray(INQUADRA)&&INQUADRA.length===3&&INQUADRA.every(Number.isFinite)&&INQUADRA[0]>=0&&INQUADRA[1]>=0&&INQUADRA[2]>0&&INQUADRA[0]+INQUADRA[2]<=c.width&&INQUADRA[1]+INQUADRA[2]<=c.height")) throw new Error('volto fuori contratto');
    await val(`window.__o=document.createElement('canvas');__o.width=__o.height=${LATO};window.__x=__o.getContext('2d');__x.imageSmoothingQuality='high';window.__f=q=>{disegna(q);const [x,y,l]=INQUADRA;__x.drawImage(c,x,y,l,l,0,0,${LATO},${LATO});return __o.toDataURL('image/png').slice(22)};1`);
    return { foto: async q => { const b = Buffer.from(await val('__f(' + JSON.stringify(q) + ')'), 'base64'); if (fuori.length) throw new Error('la pagina del volto cerca la rete'); return b; }, via };
  } catch (e) { await via(); throw e; }
}
/** Il filmato vero: durata giusta, niente fotogrammi vuoti, la bocca si muove quando parla. */
function guarda(f, dur) {
  const n = 58, b = execFileSync('ffmpeg', ['-nostdin', '-v', 'error', '-xerror', '-i', f, '-vf', `scale=${n}:${n},format=gray`, '-f', 'rawvideo', '-'], { maxBuffer: 2 ** 30 }), N = b.length / n / n, ko = [];
  if (Math.abs(N / FPS - dur) > 0.05) ko.push(`filmato di ${(N / FPS).toFixed(2)} s, ne servono ${dur.toFixed(2)}`);
  let mossi = 0; for (let i = 0; i < N; i++) { const q = b.subarray(i * n * n, (i + 1) * n * n); let a = 255, z = 0, d = 0; for (let k = 0; k < q.length; k++) { a = Math.min(a, q[k]); z = Math.max(z, q[k]); if (i) d += Math.abs(q[k] - b[(i - 1) * n * n + k]); } if (z - a < 30) { ko.push('fotogramma vuoto ' + (i + 1)); break; } if (d / q.length > 0.05) mossi++; }
  if (mossi < 0.4 * N) ko.push('personaggio quasi fermo'); return ko;
}
async function gira(volto, cop, T, suoni, uscita) {
  const { ok, no } = tratti(cop, T, suoni), fatti = []; fs.mkdirSync(uscita, { recursive: true }); let b = null;
  const scrivi = () => fs.writeFileSync(path.join(uscita, 'personaggio.json'), JSON.stringify({ fatti, no }));
  try {
    if (ok.length) b = await browser(leggiVolto(volto));
    for (const x of ok) {
      const M = prepara(x.S, x.dur, x.n), k1 = controlla(M, FPS); if (k1.length) { no.push({ scena: x.scena, n: x.n, motivo: k1[0] }); continue; }
      const f = path.join(uscita, `p${x.n}.mp4`), N = Math.round(x.dur * FPS), t0 = Date.now(), ff = spawn('ffmpeg', ['-nostdin', '-v', 'error', '-y', '-f', 'image2pipe', '-framerate', String(FPS), '-c:v', 'png', '-i', '-', '-c:v', 'libx264', '-preset', 'medium', '-crf', '14', '-g', '10', '-pix_fmt', 'yuv420p', f].filter(v => v !== '-nostdin'), { stdio: ['pipe', 'ignore', 'pipe'] });
      const fine = new Promise((o, e) => { ff.on('close', c => (c ? e(new Error('ffmpeg uscito con ' + c)) : o())); ff.on('error', e); }); ff.stdin.on('error', () => {});
      for (let i = 0; i < N; i++) if (!ff.stdin.write(await b.foto(M.stato(i / FPS)))) await Promise.race([new Promise(o => ff.stdin.once('drain', o)), fine]);
      ff.stdin.end(); await fine; const k2 = guarda(f, x.dur); if (k2.length) { fs.rmSync(f, { force: true }); no.push({ scena: x.scena, n: x.n, motivo: k2[0] }); continue; }
      fatti.push({ n: x.n, frasi: x.frasi, dur: N / FPS, sha256: crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex') }); console.log(`personaggio alla frase ${x.n}: ${N} fotogrammi in ${Math.round((Date.now() - t0) / 1000)} s`);
    }
  } catch (e) { ok.filter(x => !fatti.some(y => y.n === x.n) && !no.some(y => y.n === x.n)).forEach(x => no.push({ scena: x.scena, n: x.n, motivo: String(e.message).slice(0, 120) })); } finally { if (b) await b.via(); scrivi(); }
  no.forEach(x => console.log(`personaggio saltato alla frase ${x.n}: ${x.motivo}`)); return { fatti, no };
}
module.exports = { tratti, gira, guarda, LATO, FPS };
if (require.main === module) { const [v, ...a] = process.argv.slice(2), j = f => JSON.parse(fs.readFileSync(f, 'utf8')); gira(v, j(a[0]), j(a[1]), j(a[2]), a[3]).then(() => process.exit(0), e => { console.log('personaggio non fatto: ' + String(e.message).slice(0, 120)); process.exit(1); }); }
