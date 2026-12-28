/**
 * Controllo del file finito, che FERMA il video (27/12, audit: tre file di prova con 1,68 s di audio mancante che volume e durata dichiarata
 * non mostravano): node lungo/controllo-finito.js <video.mp4> <tempi.json> [file dei motivi]      node lungo/controllo-finito.js --prova
 * Traccia video e audio attese, durata nei limiti e uguale a quella del montaggio, audio decodificato lungo quanto il video, nessun salto fra
 * i pacchetti, nessun buco (la musica c e sempre: sotto BUCO_DB per BUCO_S e un difetto), nessuna pausa della voce oltre PAUSA_MAX.
 * Un dato che non si legge vale NO. Taratura sul video di prova v4.2: 225 s, nessun salto, nessun tratto sotto -55 dB.
 */
'use strict';
const { spawnSync } = require('child_process');
const fs = require('fs');
const DUR_MIN = 120, DUR_MAX = 420;   // secondi: il copione ammesso (25-70 frasi) sta fra 135 e 370; oltre 420 non basterebbero le 10 parti
const SCARTO_TEMPI = 0.15, SCARTO_AUDIO = 0.1, SALTO = 0.005;
const BUCO_DB = -55, BUCO_S = 0.25, SFUMA = 2;   // SFUMA: in coda la musica finisce, li non si guarda
const PAUSA_MAX = 4.5;   // la piu lunga voluta e 4,3 s: domanda, respiro e cartello del capitolo
const PASSO = 0.05;
const num = x => (typeof x === 'number' && isFinite(x) ? x : NaN), s2 = x => x.toFixed(2);

/** d: { video, audio } da ffprobe, pacchetti [secondi], campioni (secondi decodificati), livelli [dB ogni PASSO]; t: tempi.json. Torna i motivi. */
function esamina(d, t) {
  const ko = [], v = d.video || {}, a = d.audio || {}, dv = num(Number(v.duration)), da = num(d.campioni), dt = num((t || {}).dur);
  if (v.codec_name !== 'h264' || v.width !== 1920 || v.height !== 1080 || v.pix_fmt !== 'yuv420p') ko.push(`traccia video non attesa (${[v.codec_name, v.width, v.height, v.pix_fmt].join(' ')})`);
  if (a.codec_name !== 'aac' || Number(a.sample_rate) !== 48000) ko.push(`traccia audio non attesa (${[a.codec_name, a.sample_rate].join(' ')})`);
  if (!(dv >= DUR_MIN && dv <= DUR_MAX)) ko.push(`durata ${isNaN(dv) ? 'non letta' : s2(dv) + ' s'}, ammessa da ${DUR_MIN} a ${DUR_MAX}`);
  if (!(Math.abs(dv - dt) <= SCARTO_TEMPI)) ko.push(`video di ${s2(dv)} s, montaggio di ${s2(dt)}`);
  if (!(Math.abs(dv - da) <= SCARTO_AUDIO)) ko.push(`audio decodificato di ${s2(da)} s, video di ${s2(dv)}`);
  const p = d.pacchetti || [], passi = p.slice(1).map((x, i) => x - p[i]);
  if (p.length < 100 || p.some(x => isNaN(num(x)))) ko.push('pacchetti audio non letti');
  else {
    const giusto = passi.slice().sort((x, y) => x - y)[passi.length >> 1];
    passi.forEach((x, i) => { if (Math.abs(x - giusto) > SALTO) ko.push(`salto di ${s2(x - giusto)} s nella traccia audio a ${s2(p[i + 1])}`); });
  }
  const l = d.livelli || [];
  if (!l.length) ko.push('livello del suono non letto');
  let g = 0; const chiudi = i => { if (g * PASSO >= BUCO_S - 1e-9) ko.push(`buco nel suono di ${s2(g * PASSO)} s a ${s2((i - g) * PASSO)}`); g = 0; };
  const n = Math.min(l.length, Math.floor((dv - SFUMA) / PASSO) || 0);
  for (let i = 0; i < n; i++) if (l[i] >= BUCO_DB) chiudi(i); else g++;   // NaN conta come buco
  chiudi(n);
  const f = (t || {}).frasi || [], fine = x => (x.voce ? x.voce[1] : x.start + x.dur), inizio = x => (x.voce ? x.voce[0] : x.start);
  if (!f.length || f.some(x => isNaN(num(inizio(x))) || isNaN(num(fine(x))))) ko.push('tempi delle frasi non letti');
  else f.forEach((x, i) => { const z = inizio(x) - (i ? fine(f[i - 1]) : 0); if (z > PAUSA_MAX) ko.push(`voce ferma ${s2(z)} s prima della frase ${i + 1}`); });
  return ko;
}
function leggi(f) {
  const cmd = (c, a, bin) => { const r = spawnSync(process.env[c.toUpperCase()] || c, a, { maxBuffer: 1 << 29 }); if (r.status !== 0) throw new Error(`${c} non riuscito: ${String(r.stderr).slice(0, 200)}`); return bin ? r.stdout : JSON.parse(r.stdout); };
  const st = cmd('ffprobe', ['-v', 'error', '-show_entries', 'stream=codec_type,codec_name,width,height,pix_fmt,sample_rate,duration', '-of', 'json', f]).streams;
  if (st.length !== 2) throw new Error(`${st.length} tracce invece di 2`);
  const pac = cmd('ffprobe', ['-v', 'error', '-select_streams', 'a:0', '-show_entries', 'packet=pts_time', '-of', 'json', f]).packets.map(x => Number(x.pts_time));
  const b = cmd('ffmpeg', ['-nostdin', '-v', 'error', '-i', f, '-vn', '-ac', '1', '-ar', '16000', '-f', 's16le', '-'], true), n = 16000 * PASSO, liv = [];
  for (let i = 0; i + n * 2 <= b.length; i += n * 2) { let q = 0; for (let k = 0; k < n; k++) { const x = b.readInt16LE(i + k * 2) / 32768; q += x * x; } liv.push(10 * Math.log10(q / n + 1e-12)); }
  return { video: st.find(x => x.codec_type === 'video'), audio: st.find(x => x.codec_type === 'audio'), pacchetti: pac, campioni: b.length / 2 / 16000, livelli: liv };
}
module.exports = { esamina, leggi };

if (require.main === module) {
  if (process.argv[2] === '--prova') process.exit(prova());
  let ko;
  try { ko = esamina(leggi(process.argv[2]), JSON.parse(fs.readFileSync(process.argv[3], 'utf8'))); } catch (e) { ko = ['non letto: ' + e.message]; }
  if (ko.length && process.argv[4]) { fs.mkdirSync(require('path').dirname(process.argv[4]), { recursive: true }); fs.writeFileSync(process.argv[4], ko.slice(0, 20).map(x => 'file finito: ' + x + '\n').join('')); }
  console.log(ko.length ? ko.map(x => 'KO  file finito: ' + x).join('\n') : 'file finito: ok'); process.exit(ko.length ? 1 : 0);
}

function prova() {
  const buono = () => ({ video: { codec_name: 'h264', width: 1920, height: 1080, pix_fmt: 'yuv420p', duration: '200' }, audio: { codec_name: 'aac', sample_rate: '48000' }, campioni: 200.02,
    pacchetti: Array.from({ length: 9376 }, (_, i) => (i - 1) * 1024 / 48000), livelli: Array(4000).fill(-25) });
  const tempi = () => ({ dur: 200, frasi: Array.from({ length: 40 }, (_, i) => ({ start: 0.8 + i * 4.8, dur: 4 })) });
  const casi = [
    ['file buono', () => {}, null],
    ['altra misura del quadro', d => { d.video.width = 1280; }, /traccia video/],
    ['senza traccia audio', d => { d.audio = undefined; }, /traccia audio/],
    ['troppo corto', (d, t) => { d.video.duration = 100; d.campioni = t.dur = 100; t.frasi = t.frasi.slice(0, 20); }, /durata 100\.00 s/],
    ['troppo lungo', (d, t) => { d.video.duration = 430; d.campioni = t.dur = 430; }, /durata 430\.00 s/],
    ['durata non letta', d => { d.video.duration = undefined; }, /durata non letta/],
    ['video diverso dal montaggio', d => { d.video.duration = 199; d.campioni = 199; }, /montaggio di 200/],
    ['audio di 1,68 s in meno', d => { d.campioni = 198.32; }, /audio decodificato di 198\.32/],
    ['salto fra i pacchetti', d => { d.pacchetti = d.pacchetti.map((x, i) => (i > 4000 ? x + 1.68 : x)); }, /salto di 1\.68 s/],
    ['pacchetti non letti', d => { d.pacchetti = []; }, /pacchetti audio non letti/],
    ['buco di 0,3 s', d => { d.livelli.fill(-90, 1000, 1006); }, /buco nel suono di 0\.30 s a 50\.00/],
    ['livello non letto', d => { d.livelli.fill(NaN, 1000, 1010); }, /buco nel suono/],
    ['coda che sfuma', d => { d.livelli.fill(-90, 3965); }, null],
    ['voce ferma 6 s', (d, t) => { t.frasi.splice(20, 1); }, /voce ferma 5\.60 s prima della frase 21/],
    ['senza tempi', (d, t) => { delete t.frasi; }, /tempi delle frasi/]
  ];
  let ko = 0; const esito = (n, m, atteso) => { const ok = atteso ? m.length && m.some(x => atteso.test(x)) : !m.length; if (!ok) ko++; console.log((ok ? 'ok  ' : 'KO  ') + n + (ok ? '' : ': ' + JSON.stringify(m))); };
  casi.forEach(([n, f, atteso]) => { const d = buono(), t = tempi(); f(d, t); esito(n, esamina(d, t), atteso); });
  // file veri: la lettura vede quello che la durata dichiarata non dice
  const dir = fs.mkdtempSync(require('path').join(require('os').tmpdir(), 'finito-')), tt = { dur: 130, frasi: tempi().frasi.slice(0, 26) };
  const fa = (n, af) => { const f = `${dir}/${n}.mp4`, r = spawnSync(process.env.FFMPEG || 'ffmpeg', ['-nostdin', '-v', 'error', '-y', '-f', 'lavfi', '-i', 'color=c=white:s=1920x1080:r=5:d=130', '-f', 'lavfi', '-i', 'sine=f=300:r=48000:d=130', '-af', af, '-c:v', 'libx264', '-preset', 'ultrafast', '-pix_fmt', 'yuv420p', '-c:a', 'aac', f]); if (r.status !== 0) throw new Error(String(r.stderr)); return f; };
  [['vero: buono', 'anull', null], ['vero: 1,68 s tolti a meta', "aselect='not(between(t,60,61.68))'", /salto di 1\.6|audio decodificato/], ['vero: finisce prima', 'atrim=0:128', /audio decodificato/], ['vero: silenzio di 0,4 s', "volume='if(between(t,60,60.4),0,1)':eval=frame", /buco nel suono/]]
    .forEach(([n, af, atteso], i) => esito(n, esamina(leggi(fa('v' + i, af)), tt), atteso));
  fs.rmSync(dir, { recursive: true });
  console.log(ko ? ko + ' KO' : 'prova del file finito: ok'); return ko ? 1 : 0;
}
