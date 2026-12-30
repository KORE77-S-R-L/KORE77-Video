/**
 * Scarico e misure delle clip di Pixabay e di Coverr per la regia (28/12). Un modo solo per i provini e per il montaggio, con le stesse regole del passo
 * "Media di Pixabay": solo https, solo pixabay.com, storage.coverr.co o cdn.coverr.co (lungo/coverr.js) anche dopo i rinvii, peso massimo di lungo/limiti.json. Nel log mai gli indirizzi.
 *   node lungo/riprese.js scarica <regia.json> <cartella> [registro.json]     una clip per pezzo, <n>.mp4 a 1920x1080 e 30 fps, solo il tratto guardato; quelle che
 *                                                              mancano finiscono in ko/prepara.txt come "ripresa del pezzo R3 mancante" (le legge K-Hub)
 */
'use strict';
const fs = require('fs'), path = require('path'), crypto = require('crypto');
const { spawnSync } = require('child_process');
const { PIXABAY, FPS, scena3d } = require('./pezzi.js'), CV = require('./coverr.js');
const LIMITI = require('./limiti.json');

function ff(a, bin) { const r = spawnSync(process.env.FFMPEG || 'ffmpeg', ['-nostdin', '-v', 'error', '-y'].concat(a), { maxBuffer: 1 << 29 }); if (r.status !== 0) throw new Error('ffmpeg: ' + String(r.stderr).split('\n')[0].slice(0, 160)); return bin ? r.stdout : null; }
function sonda(f) {
  const r = spawnSync(process.env.FFPROBE || 'ffprobe', ['-v', 'error', '-select_streams', 'v:0', '-show_entries', 'stream=width,height:format=duration', '-of', 'json', f], { encoding: 'utf8' });
  try { const j = JSON.parse(r.stdout), s = j.streams[0]; if (r.status === 0 && s.width > 0 && Number(j.format.duration) > 0) return { w: s.width, h: s.height, d: Number(j.format.duration) }; } catch (e) { /* sotto */ }
  throw new Error('clip non leggibile');
}
/** Scarica un indirizzo in f; true se e arrivato. curl e la prova lo passano da fuori. */
function scarica(url, f, curl) {
  const fonte = [PIXABAY, CV.COVERR].find(x => x.test(String(url || ''))); if (!fonte) return false;   // un rinvio resta nella stessa fonte
  const r = (curl || (a => spawnSync('curl', a, { encoding: 'utf8' })))(['-fsSL', '--retry', '3', '--retry-delay', '10', '--proto', '=https', '--proto-redir', '=https', '--max-redirs', '3', '--max-filesize', String(LIMITI.mediaMaxByte), '--max-time', '120', '-o', f, '-w', '%{url_effective}', url]);
  if (r.status === 0 && fonte.test(String(r.stdout).trim()) && fs.existsSync(f) && fs.statSync(f).size > 10000) return true;
  fs.rmSync(f, { force: true }); return false;
}
/** Scena 3D nostra, copiata in f dal repository: true solo se l impronta e quella dell elenco. dir: cartella delle scene, la prova la passa da fuori. */
function scena(id, f, dir) {
  const s = scena3d(id), da = s && path.join(dir || process.env.SCENE_3D_DIR || path.join(__dirname, 'scene-3d'), s.file); if (!s || !fs.existsSync(da)) return false;
  const b = fs.readFileSync(da); if (crypto.createHash('sha256').update(b).digest('hex') !== s.sha256) return false;
  fs.writeFileSync(f, b); return true;
}
/** Un tratto della clip in grigio 96x54 a 12 fps: luce media, tagli dentro il tratto, quota di tempo ferma. */
function misura(f, da, a) {
  const W = 96, H = 54, S = W * H, b = ff(['-ss', String(da), '-t', String(a - da), '-i', f, '-an', '-vf', `fps=12,scale=${W}:${H}:flags=area,format=gray`, '-f', 'rawvideo', '-'], true), N = Math.floor(b.length / S);
  if (N < 10) throw new Error('tratto troppo corto');
  let s = 0, fermi = 0; const c = [0]; for (let i = 0; i < N * S; i++) s += b[i];
  for (let n = 1; n < N; n++) { let k = 0; for (let i = 0; i < S; i++) if (Math.abs(b[n * S + i] - b[(n - 1) * S + i]) > 18) k++; c.push(k / S); }
  for (let n = 3; n < N; n++) { let k = 0; for (let i = 0; i < S; i++) if (Math.abs(b[n * S + i] - b[(n - 3) * S + i]) > 6) k++; if (k / S < 0.003) fermi++; }
  const tagli = c.filter((x, n) => x > 0.3 && x > 2.5 * Math.max(c[n - 1] || 0, c[n + 1] || 0)).length;
  return { luce: Math.round(s / N / S), tagli, fermo: Math.round(100 * fermi / Math.max(1, N - 3)) / 100 };
}
module.exports = { ff, sonda, scarica, scena, misura, FPS, LIMITI };

if (require.main === module) {
  const [c, regF, dir, registro] = process.argv.slice(2); if (c !== 'scarica' || !dir) { console.error('uso: riprese.js scarica <regia.json> <cartella>'); process.exit(2); }
  const R = JSON.parse(fs.readFileSync(regF, 'utf8')), manca = []; fs.mkdirSync(dir, { recursive: true });
  let url = {}; try { CV.riempi(R.pezzi.map(p => p.clip)).forEach(c => { url[c.id] = c.url; }); } catch (e) { console.log(e.message); R.pezzi.forEach(p => { url[p.clip.id] = p.clip.url; }); }   // indirizzi di Coverr solo qui, mai in regia.json (va nell artefatto lavoro)
  for (const p of R.pezzi) {
    const tmp = path.join(dir, p.n + '.tmp'), out = path.join(dir, p.n + '.mp4'); let motivo = 'mancante';
    try {
      if (!(p.tipo === '3d' ? scena(p.clip.id, tmp) : scarica(url[p.clip.id], tmp))) throw new Error('mancante');
      const s = sonda(tmp), [da, a] = p.clip.visto; motivo = s.w < 1920 || s.h < LIMITI.altezzaMin ? `piccola, ${s.w}x${s.h}` : CV.diCoverr(p.clip.id) && !CV.intera(s.w, s.h) ? 'non 16:9' : s.d < a - 0.05 ? `corta, ${s.d.toFixed(1)} s` : '';
      if (!motivo) ff(['-ss', String(da), '-t', String(a - da), '-i', tmp, '-an', '-vf', 'scale=1920:1080:force_original_aspect_ratio=increase:flags=lanczos,crop=1920:1080,fps=' + FPS, '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '18', '-pix_fmt', 'yuv420p', out]);
    } catch (e) { motivo = motivo || 'non leggibile'; }
    fs.rmSync(tmp, { force: true }); if (motivo) { fs.rmSync(out, { force: true }); manca.push(`ripresa del pezzo ${p.n} ${motivo}`); }
  }
  console.log(`riprese della regia: ${R.pezzi.length - manca.length} su ${R.pezzi.length}`);
  if (registro && !manca.length) {   // crediti accanto a quelli delle immagini: li legge K-Hub per la descrizione
    const g = JSON.parse(fs.readFileSync(registro, 'utf8')), vere = R.pezzi.filter(p => p.tipo !== '3d'), tre = R.pezzi.filter(p => p.tipo === '3d').map(p => p.clip.id);
    g.media = (g.media || []).concat(vere.map(p => Object.assign({ pezzo: p.n, tipo: 'video', id: p.clip.id, autore: String(p.clip.autore || ''), pagina: PIXABAY.test(String(p.clip.pagina || '')) ? p.clip.pagina : '' }, CV.diCoverr(p.clip.id) ? { fonte: 'Coverr' } : {})));
    if (R.pezzi.some(p => CV.diCoverr(p.clip.id))) g.fonte = [g.fonte, 'Coverr (citazione obbligatoria nella descrizione: ' + CV.CREDITO + ')'].filter(Boolean).join('; ');
    if (tre.length) g.scene3d = tre;   // nostre: nessun credito, resta solo la traccia
    fs.writeFileSync(registro, JSON.stringify(g, null, 1));
  }
  if (manca.length) { fs.mkdirSync('ko', { recursive: true }); fs.appendFileSync(path.join('ko', 'prepara.txt'), manca.join('\n') + '\n'); manca.forEach(x => console.log(x)); process.exit(1); }
}
