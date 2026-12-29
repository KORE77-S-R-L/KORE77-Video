/**
 * Scritta della voce clonata nei reel (scelta di Dino, 2026-12-27), come lungo/scritta.js nei video lunghi. Il campo e lo stesso: scritta_ai nei dati del
 * montaggio, accanto a voce (es. "Voce generata con AI"). Assente o vuoto: nessuna scritta e i file restano quelli di prima, byte per byte.
 *   node video/scritta.js metti     dopo la voce: la mette sui file *-voce.mp4 e controlla sul video finito che si veda
 *   node video/scritta.js --prova   senza browser; dove sta rispetto a testi, foto e barra lo guarda video/prova-scritta-voce.js
 * Solo sui file con la voce: se la voce non riesce il reel solo musica esce senza scritta, che li sarebbe falsa. Al contrario una voce senza la scritta
 * chiesta non esce mai: i file con la voce si tolgono e voce.json diventa un paracadute con il motivo, come per ogni altro problema della voce.
 * In alto a sinistra, nella fascia libera sopra la barra di avanzamento e i testi, 6 secondi dalla prima frase. Nel reel la fascia sta dentro la zona del
 * feed (FEED di video/hf-reel.js): i testi le lasciano il posto quando prepara.js mette conScritta nei dati. L audio e copiato, non ricodificato.
 */
'use strict';
const fs = require('fs'), os = require('os'), path = require('path'), { spawnSync } = require('child_process');
const { larghezza } = require('../lungo/larghezza.js'), { TESTO_OK } = require('../lungo/scritta.js');
const FONT = path.join(__dirname, 'font', 'Inter-Bold.otf'), DA = 0.4, DURA = 6, MAX = 40, MIN = 30, ARIA = 20;   // DA: prima frase, inizi() di video/voce.py. 40 px sono 14 su un telefono largo 375
// x: colonna dei testi del formato, y e h: fascia libera sopra la barra (GEO di video/hf-reel.js); max: fino al bordo destro della colonna
const POSTI = { reel: { x: 72, y: 315, h: 64, max: 828, misura: '1080x1920' }, tiktok: { x: 72, y: 172, h: 64, max: 828, misura: '1080x1920' }, reel45: { x: 130, y: 8, h: 56, max: 820, misura: '1080x1350' } };
/** Corpo e larghezza del riquadro, null se il testo non sta su una riga nemmeno al corpo minimo. */
function misura(testo, posto) { for (let pt = MAX; pt >= MIN; pt--) { const w = 2 * Math.ceil((larghezza(testo, pt, FONT) + 2 * ARIA) / 2); if (w <= posto.max) return { pt, w }; } return null; }
/** Motivo per cui il testo non va bene, '' se va bene o non c e: senza il testo dentro, finisce in un log pubblico. */
function problema(testo) {
  if (testo === undefined || testo === null || testo === '') return '';
  if (typeof testo !== 'string' || !TESTO_OK.test(testo)) return 'scritta_ai non valida (3-60 caratteri, lettere, numeri, punti e virgole)';
  return Object.values(POSTI).every(p => misura(testo, p)) ? '' : 'scritta_ai troppo lunga per una riga del reel';
}
function lancia(cmd, args, o) {
  const r = spawnSync(cmd, args, Object.assign({ maxBuffer: 1 << 26, timeout: 480000 }, o));
  if (r.error || r.status !== 0) throw new Error(cmd + ' non riuscito: ' + String(r.error ? r.error.code : r.stderr).trim().split('\n').pop().slice(0, 160)); return r.stdout;
}
const posto = video => { const m = String(lancia('ffprobe', ['-v', 'error', '-select_streams', 'v:0', '-show_entries', 'stream=width,height', '-of', 'csv=p=0:s=x', video])).trim().split('\n')[0].trim(), n = path.basename(video), p = POSTI[/-45-/.test(n) ? 'reel45' : /-tt-/.test(n) ? 'tiktok' : 'reel']; if (p.misura !== m) throw new Error('misura del video non prevista: ' + m); return p; };
/** Etichetta con gli angoli tondi: fondo #0B1626 e lettere #FFFCF5, come nei video lunghi. */
function etichetta(testo, p, file) {
  const { pt, w } = misura(testo, p), R = 10, q = (v, l) => `max(${R}-${v},${v}-${l - 1 - R})`;
  lancia('ffmpeg', ['-nostdin', '-v', 'error', '-y', '-f', 'lavfi', '-i', `color=c=0x0B1626:s=${w}x${p.h}:d=1,format=rgba,drawtext=fontfile=Inter-Bold.otf:text='${testo}':x=(w-text_w)/2:y=(h-text_h)/2+${Math.round(pt*0.08)}:fontsize=${pt}:fontcolor=0xFFFCF5,` +
    `geq=r='r(X,Y)':g='g(X,Y)':b='b(X,Y)':a='255*clip(${R}+0.5-hypot(max(0,${q('X', w)}),max(0,${q('Y', p.h)})),0,1)'`, '-frames:v', '1', path.resolve(file)], { cwd: path.dirname(FONT) });
  return w;
}
/** Si vede davvero: nel riquadro, a meta del tempo, quasi tutto scuro con le lettere chiare. */
function vista(video, p, w) {
  const px = lancia('ffmpeg', ['-nostdin', '-v', 'error', '-ss', String(DA + DURA / 2), '-i', video, '-frames:v', '1', '-vf', `crop=${w - 2 * ARIA}:${p.h - 16}:${p.x + ARIA}:${p.y + 8},format=gray`, '-f', 'rawvideo', '-']);
  let ch = 0, sc = 0; for (const x of px) { if (x > 200) ch++; else if (x < 45) sc++; } return px.length > 0 && ch / px.length > 0.06 && sc / px.length > 0.4;
}
/** Mette la scritta su un video, sostituendolo solo se alla fine si vede. */
function metti(testo, video) {
  const ko = problema(testo); if (ko) throw new Error(ko);
  const p = posto(video), d = fs.mkdtempSync(path.join(os.tmpdir(), 'scritta-')), png = path.join(d, 'e.png'), nuovo = path.join(d, 'v.mp4');
  try {
    const w = etichetta(testo, p, png);
    lancia('ffmpeg', ['-nostdin', '-v', 'error', '-y', '-i', video, '-i', png, '-filter_complex', `[0:v][1:v]overlay=${p.x}:${p.y}:enable='between(t,${DA},${DA + DURA})'[v]`, '-map', '[v]', '-map', '0:a?', '-c:v', 'libx264', '-preset', 'medium', '-crf', '16', '-pix_fmt', 'yuv420p', '-c:a', 'copy', '-movflags', '+faststart', nuovo]);
    if (!vista(nuovo, p, w)) throw new Error('scritta della voce non visibile nel video finito');
    fs.copyFileSync(nuovo, video); return { x: p.x, y: p.y, w, h: p.h };
  } finally { fs.rmSync(d, { recursive: true, force: true }); }
}
/** Tutti i file con la voce della cartella. Torna i nomi, [] se non c e niente da fare. */
function tutti(dir) {
  const leggi = f => { try { return JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8')); } catch (e) { return null; } }, dati = leggi('lavoro/voce.json'), testo = dati && dati.scritta_ai;
  const file = fs.readdirSync(dir).filter(f => /^reel(-45|-tt)?-voce\.mp4$/.test(f)).sort(); if (!testo || !file.length) return [];
  try { file.forEach(f => metti(testo, path.join(dir, f))); return file; } catch (e) {
    file.forEach(f => fs.rmSync(path.join(dir, f), { force: true }));
    const v = Object.assign({}, leggi('voce.json'), { esito: 'paracadute', motivo: 'scritta della voce non messa' }); delete v.file; fs.writeFileSync(path.join(dir, 'voce.json'), JSON.stringify(v)); throw e;
  }
}
function prova() {
  const as = require('assert'), T = 'Voce generata con AI', d = fs.mkdtempSync(path.join(os.tmpdir(), 'scritta-prova-')), f = x => path.join(d, x), md5 = x => require('crypto').createHash('md5').update(fs.readFileSync(f(x))).digest('hex');
  try {
    ['', undefined, null, T, 'Voce e personaggio generati con AI'].forEach(x => as.strictEqual(problema(x), '')); ['<b>', 'a', "x'; y", 7, 'x: y'].forEach(x => as.ok(/non valida/.test(problema(x)), String(x)));
    as.ok(/troppo lunga/.test(problema('W'.repeat(60)))); as.strictEqual(misura(T, POSTI.reel).pt, MAX); as.strictEqual(misura('Voce e personaggio generati con AI', POSTI.reel45).pt, MAX);
    // fascia libera: sotto c e la barra, a sinistra e a destra la colonna dei testi
    const { GEO, FEED, FASCIA } = require('./hf-reel.js'); as.strictEqual(POSTI.reel.y, FEED.su); Object.keys(POSTI).forEach(g => { const p = POSTI[g], G = GEO[g]; as.ok(p.x === G.sx && p.x + p.max <= G.dx && p.y + p.h <= Math.min(G.barra, G.copTop) + (g === 'reel' ? FASCIA : 0) - 6, g); });
    const fai = (n, c, s) => lancia('ffmpeg', ['-nostdin', '-v', 'error', '-y', '-f', 'lavfi', '-i', `color=c=${c}:s=${s}:r=30:d=8`, '-f', 'lavfi', '-i', 'sine=f=300:d=8', '-c:v', 'libx264', '-preset', 'ultrafast', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-shortest', f(n)]);
    const suono = n => String(lancia('ffmpeg', ['-v', 'error', '-i', f(n), '-map', '0:a', '-c', 'copy', '-f', 'md5', '-'])), quadri = n => +String(lancia('ffprobe', ['-v', 'error', '-count_packets', '-select_streams', 'v:0', '-show_entries', 'stream=nb_read_packets', '-of', 'csv=p=0', f(n)])).trim().replace(/,.*/, '');
    const scrivi = x => { fs.mkdirSync(f('lavoro'), { recursive: true }); fs.writeFileSync(f('lavoro/voce.json'), JSON.stringify(Object.assign({ testi: [] }, x))); fs.writeFileSync(f('voce.json'), '{"esito":"ok","file":["reel-voce.mp4"],"frasi":[1]}'); };
    fai('reel.mp4', '0x2C3B4A', '1080x1920'); fai('reel-voce.mp4', '0x2C3B4A', '1080x1920'); fai('reel-45-voce.mp4', 'white', '1080x1350');
    const prima = ['reel.mp4', 'reel-voce.mp4', 'reel-45-voce.mp4'].map(md5), s = suono('reel-voce.mp4'), n = quadri('reel-voce.mp4');
    scrivi({}); as.deepStrictEqual(tutti(d), []); as.deepStrictEqual(['reel.mp4', 'reel-voce.mp4', 'reel-45-voce.mp4'].map(md5), prima, 'senza il campo i file non cambiano');
    const p = POSTI.reel, w = misura(T, p).w; as.strictEqual(vista(f('reel-voce.mp4'), p, w), false, 'senza scritta il controllo e rosso'); as.strictEqual(vista(f('reel-45-voce.mp4'), POSTI.reel45, w), false, 'rosso anche sul bianco');
    scrivi({ scritta_ai: T }); as.deepStrictEqual(tutti(d), ['reel-45-voce.mp4', 'reel-voce.mp4']); as.strictEqual(md5('reel.mp4'), prima[0], 'il reel solo musica non cambia');
    as.ok(vista(f('reel-voce.mp4'), p, w)); as.strictEqual(suono('reel-voce.mp4'), s, 'audio identico'); as.strictEqual(quadri('reel-voce.mp4'), n, 'stessi fotogrammi');
    const punto = (t, x, y) => lancia('ffmpeg', ['-v', 'error', '-ss', String(t), '-i', f('reel-voce.mp4'), '-frames:v', '1', '-vf', `crop=2:2:${x}:${y},format=gray`, '-f', 'rawvideo', '-'])[0], fondo = punto(3, 600, 900);
    [0.2, 6.6].forEach(t => as.ok(Math.abs(punto(t, p.x + 14, p.y + 8) - fondo) < 4, 'fuori dai 6 secondi non c e: ' + t)); as.ok(fondo - punto(0.6, p.x + 14, p.y + 8) > 15 && fondo - punto(6.2, p.x + 14, p.y + 8) > 15, 'c e per tutti i 6 secondi');
    // un file che non si puo scrivere: via tutte le voci, motivo in voce.json, il solo musica resta
    fs.writeFileSync(f('reel-voce.mp4'), 'rotto'); as.throws(() => tutti(d)); as.ok(!fs.existsSync(f('reel-voce.mp4')) && !fs.existsSync(f('reel-45-voce.mp4')) && fs.existsSync(f('reel.mp4')));
    as.deepStrictEqual(JSON.parse(fs.readFileSync(f('voce.json'), 'utf8')), { esito: 'paracadute', frasi: [1], motivo: 'scritta della voce non messa' });
  } finally { fs.rmSync(d, { recursive: true, force: true }); }
  console.log('scritta dei reel: prova passata');
}
if (require.main === module) {
  if (process.argv[2] === '--prova') prova();
  else if (process.argv[2] === 'metti') { try { console.log('scritta della voce: ' + (tutti(process.cwd()).join(', ') || 'nessuna')); } catch (e) { console.log('scritta della voce non messa, reel solo musica: ' + e.message); } }
  else { console.error('uso: metti | --prova'); process.exit(2); }
}
module.exports = { POSTI, DA, DURA, misura, problema, etichetta, metti, tutti };
