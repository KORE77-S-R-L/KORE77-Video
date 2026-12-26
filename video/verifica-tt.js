/**
 * Fotogrammi e misure della versione per TikTok (audit, 2026-12-26): node video/verifica-tt.js <reel-tt.mp4> [dati.json] [reel-tt-suono.mp4]
 * reel-tt.mp4 ha testi, tempi e suono suoi: K-Hub li controlla prima di ogni invio (anche con Buffer). Scrive nella cartella corrente:
 * - verifica-tt-1.jpg: il fotogramma che K-Hub manda come copertina; verifica-tt-2, 3 e 4: gli stessi momenti del reel (0,27 0,5 0,77);
 * - verifica-tt.json: { ms, foto, durata, md5, md5Suono, suono: { lufs, picco, muto } }. K-Hub manda come copertina proprio ms e confronta md5 con il file
 *   che sta per inviare. foto minore di 4 = controllo non riuscito, il video non parte.
 * I nomi non sono verifica-N.jpg: i numeri degli altri formati non si spostano e una versione di K-Hub che non li conosce li ignora.
 */
'use strict';
const fs = require('fs'), path = require('path'), crypto = require('crypto'), { spawnSync } = require('child_process');
const PAROLE = 18, MIN = 1600, MARGINE = 200;
/** Millisecondi della copertina: la stessa formula di _ttCopertinaMs_ (K-Hub - TikTok.gs). K-Hub manda i ms scritti qui: quelli del fotogramma guardato. */
function copertinaMs(gancio) {
  const n = Math.max(1, Math.min(PAROLE, String(gancio || '').split(/\s+/).filter(Boolean).length));
  return Math.max(MIN, 250 + 600 + 60 * (n - 1) + MARGINE);
}
/**
 * Secondi dei 4 fotogrammi: copertina e gli stessi momenti del reel. Un momento nei primi ENTRA secondi di una scena si sposta a testi entrati,
 * negli ultimi ESCE torna a prima che escano, in una scena troppo corta sta al centro (2026-12-26): un titolo a meta strada sembra tagliato e il controllo fermerebbe un video buono.
 */
const ENTRA = 1.6, ESCE = 0.5;
function momenti(durata, ms, tagli) {
  const t = (Array.isArray(tagli) ? tagli : []).filter(x => typeof x === 'number' && x > 0).sort((a, b) => a - b), r2 = x => Math.round(x * 100) / 100;
  return [ms / 1000].concat([0.27, 0.5, 0.77].map(q => {
    const s = durata * q, da = t.filter(x => x <= s).pop() || 0, a = t.find(x => x > s) || durata, primo = da ? da + ENTRA : 0, ultimo = a - ESCE;
    return r2(primo > ultimo ? (da + a) / 2 : Math.min(Math.max(s, primo), ultimo));
  }));
}
/** Tagli del montaggio, da reel-tt.tempi.json accanto al video (video/hf-reel.js). Senza, i momenti restano quelli del reel. */
function tagliDi(video) { try { return JSON.parse(fs.readFileSync(video.replace(/\.mp4$/i, '') + '.tempi.json', 'utf8')).tagli; } catch (e) { return []; } }
const lancia = (cosa, arg) => { const r = spawnSync(cosa, arg, { encoding: 'utf8', maxBuffer: 1 << 26 }); return { ok: r.status === 0, out: String(r.stdout || ''), err: String(r.stderr || '') }; };
const md5 = f => crypto.createHash('md5').update(fs.readFileSync(f)).digest('hex');
/** Volume, picco e secondi muti (sotto -45 dB per almeno 0,4 s). null se il file non ha un suono leggibile. */
function suono(f) {
  const r = lancia('ffmpeg', ['-hide_banner', '-nostats', '-i', f, '-vn', '-af', 'ebur128=peak=true,silencedetect=n=-45dB:d=0.4', '-f', 'null', '-']).err;
  const fine = r.slice(r.lastIndexOf('Summary:')), l = fine.match(/I:\s+(-?[\d.]+|-inf) LUFS/), p = fine.match(/Peak:\s+(-?[\d.]+|-inf) dBFS/);
  if (r.lastIndexOf('Summary:') < 0 || !l) return null;
  const muto = (r.match(/silence_duration: ([\d.]+)/g) || []).reduce((t, x) => t + Number(x.split(' ')[1]), 0);
  return { lufs: l[1] === '-inf' ? -99 : Number(l[1]), picco: p && p[1] !== '-inf' ? Number(p[1]) : -99, muto: Math.round(muto * 10) / 10 };
}
function verifica(video, dati, conSuono) {
  const d = dati && fs.existsSync(dati) ? JSON.parse(fs.readFileSync(dati, 'utf8')) : {}, ms = copertinaMs(d.gancio || d.titolo);
  const durata = Number(lancia('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', video]).out.trim()) || 0;
  let foto = 0;
  if (durata) momenti(durata, ms, tagliDi(video)).forEach((s, i) => {
    const f = 'verifica-tt-' + (i + 1) + '.jpg';
    fs.rmSync(f, { force: true });
    if (lancia('ffmpeg', ['-v', 'error', '-y', '-ss', String(s), '-i', video, '-frames:v', '1', '-vf', 'scale=540:-2', '-q:v', '4', f]).ok && fs.existsSync(f) && fs.statSync(f).size > 0) foto++;
  });
  const s = conSuono && fs.existsSync(conSuono) ? conSuono : null;
  const o = { ms, foto, durata: Math.round(durata * 10) / 10, md5: md5(video), md5Suono: s ? md5(s) : '', suono: s ? suono(s) : null };
  fs.writeFileSync('verifica-tt.json', JSON.stringify(o));
  return o;
}
module.exports = { copertinaMs, momenti, verifica };
if (require.main === module) {
  const [video, dati, conSuono] = process.argv.slice(2);
  if (!video || !fs.existsSync(video)) { console.log('versione per TikTok non chiesta: niente da verificare'); process.exit(0); }
  console.log(path.basename(video) + ':', JSON.stringify(verifica(video, dati, conSuono)));
}
