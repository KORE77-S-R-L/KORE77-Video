/**
 * Rifinitura dell audio di reel e storie (2026-12-19, batch dei video "da studio"): effetti sonori leggeri a tempo e volume a norma.
 *
 * Uso: node video/rifinitura.js video.mp4 [tempi.json]
 *   tempi.json (scritto da video/hf-reel.js accanto al video): { dur, tagli: [s], cuore: [s], titolo: s }. Senza, i tagli si trovano
 *   con il rilevamento delle scene di ffmpeg (video del sito) e il cuore non ha il suo suono.
 *
 * Effetti sonori: sintetizzati qui (rumore filtrato e sinusoidi), quindi nessun file e nessuna licenza di terzi.
 *   - fruscio a ogni cambio di scena (rumore con un filtro che sale da 400 a 3.500 Hz, mezzo secondo, piano);
 *   - colpo morbido e basso quando entra il titolo;
 *   - doppio battito sordo (lub-dub) sul cuore finale di KORE77.
 * Volume: loudnorm in due passate a -14 LUFS integrati, picco vero -1,5 dB (il livello di Instagram, Facebook e LinkedIn), cosi ogni
 * reel suona come gli altri qualunque sia la musica. Il video non si ricodifica (copia del flusso), tranne quando pesa troppo:
 * oltre MAX_MBPS di media (foto con molta grana o molto dettaglio, es. team-remoto-stesso-tavolo il 2026-12-21: 5,7 Mbit/s contro
 * i soliti 2-3, artefatto da 50 MB che K-Hub non puo scaricare) si ricodifica con il tetto TETTO_MBPS. Gli altri restano identici.
 * Se qualcosa non riesce il video resta quello di prima: la rifinitura non ferma mai un montaggio.
 */
'use strict';
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

const SR = 48000;
const LUFS = -14, PICCO = -1.5, LRA = 11;
const MAX_MBPS = 5, TETTO_MBPS = 4;   // video sopra MAX_MBPS ricodificati a TETTO_MBPS: 3 video (storia e due reel, 71 s) restano sotto 40 MB
const LIV = { fruscio: 0.11, colpo: 0.32, cuore: 0.34 };   // picchi degli effetti (0-1): sotto la musica, si sentono senza disturbare

/** Generatore pseudocasuale con seme (stesso suono a ogni montaggio). */
function rnd(seme) { let s = seme >>> 0 || 1; return () => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296 * 2 - 1; }; }

/** Fruscio: rumore in un passa banda (biquadratico) con il centro che sale, inviluppo a campana, da sinistra a destra. */
function fruscio(seme) {
  const n = Math.round(SR * 0.5), L = new Float32Array(n), Rr = new Float32Array(n), r = rnd(seme);
  let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
  for (let i = 0; i < n; i++) {
    const t = i / n, f = 400 * Math.pow(3500 / 400, t), q = 1.4, w = 2 * Math.PI * f / SR, al = Math.sin(w) / (2 * q);
    const b0 = al, b2 = -al, a0 = 1 + al, a1 = -2 * Math.cos(w), a2 = 1 - al;
    const x = r();
    const y = (b0 * x + b2 * x2 - a1 * y1 - a2 * y2) / a0;
    x2 = x1; x1 = x; y2 = y1; y1 = y;
    const env = Math.pow(Math.sin(Math.PI * Math.min(1, t * 1.15)), 2);
    const v = y * env * 4;
    L[i] = v * (1 - 0.4 * t); Rr[i] = v * (0.6 + 0.4 * t);
  }
  return norma([L, Rr], LIV.fruscio);
}

/** Colpo morbido: sinusoide che scende da 95 a 48 Hz con decadimento rapido, piu un attacco di rumore filtrato appena udibile. */
function colpo(seme) {
  const n = Math.round(SR * 0.45), c = new Float32Array(n), r = rnd(seme);
  let fase = 0, lp = 0;
  for (let i = 0; i < n; i++) {
    const t = i / SR, f = 48 + 47 * Math.exp(-t * 18);
    fase += 2 * Math.PI * f / SR;
    lp += 0.08 * (r() - lp);
    // armoniche (2a e 3a) che si spengono prima: i telefoni non riproducono sotto i 150 Hz, cosi il colpo si sente anche li
    c[i] = (Math.sin(fase) + 0.45 * Math.sin(2 * fase) * Math.exp(-t * 6) + 0.25 * Math.sin(3 * fase) * Math.exp(-t * 10)) * Math.exp(-t * 9) * Math.min(1, t * 400) + lp * Math.exp(-t * 60) * 0.6;
  }
  return norma([c, c], LIV.colpo);
}

/** Battito del cuore: due tonfi (lub piu forte, dub piu leggero 0,26 s dopo) a 60 e 52 Hz. */
function cuore() {
  const n = Math.round(SR * 0.62), c = new Float32Array(n);
  const tonfo = (t0, f, a) => { for (let i = Math.round(t0 * SR); i < n; i++) { const t = i / SR - t0, w = 2 * Math.PI * f * t; c[i] += a * (Math.sin(w) + 0.5 * Math.sin(2 * w) * Math.exp(-t * 10) + 0.3 * Math.sin(3 * w) * Math.exp(-t * 16)) * Math.exp(-t * 14) * Math.min(1, t * 300); } };   // armoniche per i telefoni
  tonfo(0, 60, 1); tonfo(0.26, 52, 0.7);
  return norma([c, c], LIV.cuore);
}

function norma(ch, picco) {
  let m = 0; ch.forEach(a => a.forEach(v => { m = Math.max(m, Math.abs(v)); }));
  const k = m ? picco / m : 0;
  ch.forEach(a => { for (let i = 0; i < a.length; i++) a[i] *= k; });
  return ch;
}

/** Traccia degli effetti lunga dur secondi: ogni effetto sommato al suo secondo. */
function tracciaEffetti(tempi) {
  const n = Math.ceil(SR * tempi.dur), L = new Float32Array(n), Rr = new Float32Array(n);
  const metti = (ch, s) => { const o = Math.round(s * SR); for (let i = 0; i < ch[0].length && o + i < n; i++) if (o + i >= 0) { L[o + i] += ch[0][i]; Rr[o + i] += ch[1][i]; } };
  (tempi.tagli || []).forEach((s, k) => metti(fruscio(1000 + k), s - 0.22));   // il fruscio arriva al massimo sul taglio
  if (typeof tempi.titolo === 'number') metti(colpo(7), tempi.titolo);
  (tempi.cuore || []).forEach(s => metti(cuore(), s));
  return [L, Rr];
}

/** WAV stereo a 16 bit. */
function wav(ch, file) {
  const n = ch[0].length, b = Buffer.alloc(44 + n * 4);
  b.write('RIFF', 0); b.writeUInt32LE(36 + n * 4, 4); b.write('WAVE', 8); b.write('fmt ', 12); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20);
  b.writeUInt16LE(2, 22); b.writeUInt32LE(SR, 24); b.writeUInt32LE(SR * 4, 28); b.writeUInt16LE(4, 32); b.writeUInt16LE(16, 34); b.write('data', 36); b.writeUInt32LE(n * 4, 40);
  for (let i = 0; i < n; i++) { b.writeInt16LE(Math.max(-32767, Math.min(32767, Math.round(ch[0][i] * 32767))), 44 + i * 4); b.writeInt16LE(Math.max(-32767, Math.min(32767, Math.round(ch[1][i] * 32767))), 46 + i * 4); }
  fs.writeFileSync(file, b);
}

function durata(file) { return Number(execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', file], { encoding: 'utf8' }).trim()); }
/** Bitrate medio del flusso video in Mbit/s (dal flusso, o dal file intero se ffprobe non lo dice). */
function mbpsVideo(file, dur) {
  const s = execFileSync('ffprobe', ['-v', 'error', '-select_streams', 'v:0', '-show_entries', 'stream=bit_rate', '-of', 'csv=p=0', file], { encoding: 'utf8' }).trim();
  const b = Number(s);
  return Number.isFinite(b) && b > 0 ? b / 1e6 : fs.statSync(file).size * 8 / dur / 1e6;
}
/** Argomenti del video: copia del flusso, o ricodifica con il tetto se il video pesa troppo. */
function argomentiVideo(mbps) {
  if (!(mbps > MAX_MBPS)) return ['-c:v', 'copy'];
  const t = TETTO_MBPS * 1000;
  return ['-c:v', 'libx264', '-preset', 'medium', '-crf', '20', '-maxrate', t + 'k', '-bufsize', (2 * t) + 'k', '-profile:v', 'high', '-pix_fmt', 'yuv420p'];
}
function haAudio(file) { return /audio/.test(execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'stream=codec_type', '-of', 'csv=p=0', file], { encoding: 'utf8' })); }

/** Cambi di scena dal log di ffmpeg (select scene + showinfo, video del sito): almeno 1,2 s l uno dall altro, al massimo 12. */
function tagliDaLog(log, dur) {
  const t = [];
  String(log || '').replace(/pts_time:([0-9.]+)/g, (m, s) => { s = Number(s); if (s > 0.8 && s < dur - 0.5 && (!t.length || s - t[t.length - 1] >= 1.2)) t.push(s); return m; });
  return t.slice(0, 12);
}

/** Misure della prima passata di loudnorm (dallo stderr di ffmpeg). */
function misure(stderr) {
  const m = String(stderr || '').match(/\{[^{}]*"input_i"[^{}]*\}/);
  if (!m) return null;
  const j = JSON.parse(m[0]);
  return ['input_i', 'input_tp', 'input_lra', 'input_thresh', 'target_offset'].every(k => Number.isFinite(Number(j[k]))) ? j : null;
}

function main() {
  const [video, tempiFile] = process.argv.slice(2);
  if (!video) { console.error('uso: node video/rifinitura.js video.mp4 [tempi.json]'); process.exit(2); }
  if (!fs.existsSync(video)) { console.log('rifinitura: ' + video + ' non c e, niente da fare'); return; }
  const { spawnSync } = require('child_process');
  const dir = fs.mkdtempSync(path.join(path.dirname(path.resolve(video)), '.rif-'));
  try {
    const dur = durata(video);
    let tempi = null;
    try { if (tempiFile && fs.existsSync(tempiFile)) tempi = JSON.parse(fs.readFileSync(tempiFile, 'utf8')); } catch (e) { tempi = null; }
    if (!tempi) tempi = { tagli: tagliDaLog(spawnSync('ffmpeg', ['-hide_banner', '-i', video, '-vf', "select='gt(scene,0.3)',showinfo", '-an', '-f', 'null', '-'], { encoding: 'utf8' }).stderr, dur) };
    tempi.dur = dur;
    const fx = path.join(dir, 'effetti.wav');
    wav(tracciaEffetti(tempi), fx);
    const mix = haAudio(video) ? '[0:a]aresample=48000,aformat=channel_layouts=stereo[m];[m][1:a]amix=inputs=2:normalize=0:duration=first,' : '[1:a]';
    const p1 = spawnSync('ffmpeg', ['-hide_banner', '-i', video, '-i', fx, '-filter_complex', mix + 'loudnorm=I=' + LUFS + ':TP=' + PICCO + ':LRA=' + LRA + ':print_format=json', '-f', 'null', '-'], { encoding: 'utf8' });
    const m = misure(p1.stderr);
    const ln = 'loudnorm=I=' + LUFS + ':TP=' + PICCO + ':LRA=' + LRA + (m ? ':measured_I=' + m.input_i + ':measured_TP=' + m.input_tp + ':measured_LRA=' + m.input_lra + ':measured_thresh=' + m.input_thresh + ':offset=' + m.target_offset + ':linear=true' : '');
    const tmp = path.join(dir, 'uscita.mp4');
    const mbps = mbpsVideo(video, dur), argV = argomentiVideo(mbps);
    execFileSync('ffmpeg', ['-y', '-v', 'error', '-i', video, '-i', fx, '-filter_complex', mix + ln + ',aresample=48000[a]', '-map', '0:v', '-map', '[a]',
      ...argV, '-c:a', 'aac', '-b:a', '192k', '-ar', '48000', '-ac', '2', '-t', String(dur), '-movflags', '+faststart', tmp], { stdio: 'inherit' });
    if (Math.abs(durata(tmp) - dur) > 0.3) throw new Error('durata cambiata');
    fs.copyFileSync(tmp, video);
    console.log('rifinitura ok', video, (tempi.tagli || []).length + ' tagli', (tempi.cuore || []).length ? 'cuore' : '', m ? 'da ' + m.input_i + ' a ' + LUFS + ' LUFS' : 'loudnorm in una passata',
      argV[1] === 'copy' ? '' : 'video ricodificato da ' + mbps.toFixed(1) + ' a ' + mbpsVideo(video, dur).toFixed(1) + ' Mbit/s');
  } catch (e) {
    console.log('rifinitura non riuscita, resta il video di prima: ' + e.message);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

if (require.main === module) main();
module.exports = { tracciaEffetti, tagliDaLog, misure, fruscio, colpo, cuore, argomentiVideo };
