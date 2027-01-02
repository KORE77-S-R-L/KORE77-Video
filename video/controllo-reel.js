/**
 * Controllo tecnico del file finito di reel e storie (2027-01-02), sul modello di lungo/controllo-finito.js. PRIMA FASE: SOLO AVVISI.
 * Legge il file mp4 cosi come esce (dopo rifinitura, voce e scritta), non lo cambia mai e scrive controllo.json con un esito per misura:
 *   formato    tracce, codec, misura del quadro, fotogrammi al secondo fissi, audio AAC 48 kHz stereo lungo quanto il video (ffprobe)
 *   volume     volume integrato in LUFS contro il bersaglio (ebur128, sola misura)
 *   picco      picco vero in dBFS (ebur128 peak=true)
 *   nero       tratti neri (blackdetect con pix_th basso: il fondo notte dei reel non e nero)
 *   silenzio   buchi nel suono (silencedetect), tranne nella coda che sfuma
 *   fermo      immagine ferma (freezedetect)
 *   sfocatura, blocchi   solo il valore registrato (blurdetect, blockdetect): nessuna soglia
 * Ogni misura: { esito: ok | avviso | registrato, valore, soglia }. Un dato che non si legge e un avviso con codice non_letto, mai un ok.
 * Nel file solo numeri e codici, mai testo libero: il repository e pubblico. Soglie e motivi in video/controllo-reel.limiti.json.
 *
 * Uso: node video/controllo-reel.js [--lufs -14] [--esito controllo.json] [--limiti file.json] [--formato 1080x1920] [--blocca] video.mp4 [altri.mp4]
 *   --lufs    bersaglio del volume (di serie quello dei limiti, -14). TikTok con il suono nostro ha il suo intervallo nei limiti (scala del volume di suono.js, da -14 a -18), se non si da --lufs
 *   --esito   dove scrivere; se il file esiste gia le voci nuove si aggiungono (piu lanci con bersagli diversi, un file solo)
 *   --blocca  esce con 1 se c e almeno un avviso. Senza, ESCE SEMPRE CON 0, anche se ffmpeg manca o il file non si legge
 * ffmpeg e ffprobe dal PATH o dalle variabili FFMPEG e FFPROBE.
 */
'use strict';
const { spawnSync } = require('child_process');
const fs = require('fs'), path = require('path');
const TEMPO_MS = 180000;   // per comando: un reel di 30 s si legge in pochi secondi, oltre si rinuncia alla misura
const r2 = x => Math.round(x * 100) / 100, num = x => (typeof x === 'number' && isFinite(x) ? x : NaN);
const LIMITI = () => JSON.parse(fs.readFileSync(path.join(__dirname, 'controllo-reel.limiti.json'), 'utf8'));

/** "30/1" o "30000/1001" in fotogrammi al secondo. */
function rapporto(s) { const m = /^(\d+)(?:\/(\d+))?$/.exec(String(s || '')); return m && +(m[2] || 1) ? Number(m[1]) / Number(m[2] || 1) : NaN; }
const MUTO = -99;
/** Riepilogo di ebur128: { lufs, picco } oppure null. */
function volumeDaLog(log) {
  const s = String(log || ''), k = s.lastIndexOf('Summary:'), v = re => { const m = re.exec(s.substring(k)); return m ? Number(m[1]) : NaN; };
  const r = { lufs: v(/\bI:\s+(-?[\d.]+) LUFS/), picco: v(/\bPeak:\s+(-?[\d.]+|-inf) dBFS/) };
  if (/\bPeak:\s+-inf dBFS/.test(s.substring(k))) r.picco = MUTO;   // traccia tutta a zero: ffmpeg scrive -inf, qui il fondo scala della misura
  return k >= 0 && isFinite(r.lufs) && isFinite(r.picco) ? r : null;
}
/** Tratti di blackdetect, silencedetect o freezedetect: [{ da, durata }]. Un tratto aperto alla fine del file arriva fino a dur. */
function tratti(log, nome, dur) {
  const s = String(log || ''), o = [];
  if (nome === 'black') { for (const m of s.matchAll(/black_start:\s*(-?[\d.]+)\s+black_end:\s*(-?[\d.]+)/g)) o.push({ da: r2(+m[1]), durata: r2(+m[2] - +m[1]) }); return o; }
  const re = new RegExp(nome + '_(start|end):\\s*(-?[\\d.]+)', 'g'); let da = null;
  for (const m of s.matchAll(re)) {
    if (m[1] === 'start') da = Math.max(0, +m[2]);
    else if (da !== null) { o.push({ da: r2(da), durata: r2(+m[2] - da) }); da = null; }
  }
  if (da !== null && isFinite(dur) && dur > da) o.push({ da: r2(da), durata: r2(dur - da) });
  return o;
}
/** Valori di lavfi.blur o lavfi.block, uno per fotogramma guardato: { mediana, alto, fotogrammi } oppure null. */
function qualitaDaLog(log, chiave) {
  const v = []; for (const m of String(log || '').matchAll(new RegExp('lavfi\\.' + chiave + '=(-?[\\d.]+)', 'g'))) if (isFinite(+m[1])) v.push(+m[1]);
  if (!v.length) return null;
  v.sort((a, b) => a - b); const q = p => v[Math.min(v.length - 1, Math.floor(p * v.length))];
  return { mediana: r2(q(0.5)), alto: r2(q(0.95)), fotogrammi: v.length };
}
/** Misura del quadro attesa per questo file: reel-45 e in 4:5, gli altri in 9:16. */
function quadro(nome, L, forzato) {
  const m = /^(\d+)x(\d+)$/.exec(forzato || ''); if (m) return [+m[1], +m[2]];
  const b = path.basename(String(nome)).replace(/\.mp4$/i, ''), k = Object.keys(L.formato.altezze || {}).find(x => b === x || b.startsWith(x + '-'));
  return [L.formato.larghezza, k ? L.formato.altezze[k] : L.formato.altezza];
}

/**
 * d: quello che torna leggi(); L: i limiti; o: { lufs, formato, nome }. Torna { esito, lufs, misure } senza toccare niente.
 * Funzione pura: le prove la chiamano con dati finti.
 */
function esamina(d, L, o) {
  o = o || {}; d = d || {};
  const F = L.formato, V = L.volume, lufs = isFinite(num(o.lufs)) ? o.lufs : V.lufs, [lar, alt] = quadro(o.nome || '', L, o.formato), mis = {};
  const voce = (nome, valore, soglia, avvisi) => { mis[nome] = { esito: avvisi.length ? 'avviso' : 'ok', valore, soglia }; if (avvisi.length) mis[nome].avvisi = avvisi; };
  const nonLetto = (nome, soglia) => { mis[nome] = { esito: 'avviso', valore: null, soglia, avvisi: ['non_letto'] }; };

  // formato
  const sF = { tracce: 2, video: F.video, pix: F.pix, larghezza: lar, altezza: alt, fps: F.fps, audio: F.audio, hz: F.hz, canali: F.canali, scartoAudio: F.scartoAudio };
  if (!d.tracce) nonLetto('formato', sF);
  else {
    const v = d.video || {}, a = d.audio || {}, ko = [], fr = rapporto(v.r_frame_rate), fm = rapporto(v.avg_frame_rate), dv = num(Number(v.duration)), da = num(Number(a.duration)), dur = num(Number(d.durata));
    if (d.tracce !== 2 || !d.video || !d.audio) ko.push('tracce');
    if (d.video) {
      if (v.codec_name !== F.video) ko.push('video_codec');
      if (v.pix_fmt !== F.pix) ko.push('pix_fmt');
      if (v.width !== lar || v.height !== alt) ko.push('misura');
      if (!(Math.abs(fr - F.fps) < 0.01)) ko.push('fps');
      if (!(Math.abs(fr - fm) < 0.01)) ko.push('fps_variabile');
    }
    if (d.audio) {
      if (a.codec_name !== F.audio) ko.push('audio_codec');
      if (Number(a.sample_rate) !== F.hz) ko.push('hz');
      if (Number(a.channels) !== F.canali) ko.push('canali');
      if (!(Math.abs(da - dv) <= F.scartoAudio)) ko.push('audio_durata');
    }
    if (isNaN(dur)) ko.push('durata');
    voce('formato', { tracce: d.tracce, video: v.codec_name || null, pix: v.pix_fmt || null, larghezza: v.width || null, altezza: v.height || null, fps: isNaN(fr) ? null : r2(fr), fpsMedi: isNaN(fm) ? null : r2(fm),
      audio: a.codec_name || null, hz: Number(a.sample_rate) || null, canali: Number(a.channels) || null, durata: isNaN(dur) ? null : r2(dur), durataVideo: isNaN(dv) ? null : r2(dv), durataAudio: isNaN(da) ? null : r2(da), byte: Number(d.byte) || null }, sF, ko);
  }
  const dur = num(Number(d.durata));

  // volume e picco vero
  const base = path.basename(String(o.nome || '')).replace(/\.mp4$/i, ''), I = isFinite(num(o.lufs)) ? null : (V.intervalli || {})[base] || null;
  const sV = I ? { min: I.min, max: I.max, avvisoSotto: I.avvisoSotto } : { lufs, scarto: V.scarto }, sP = { max: V.piccoMax };
  if (!d.volume) { nonLetto('volume', sV); nonLetto('picco', sP); }
  else {
    // file con un intervallo suo (reel-tt-suono: scala del volume di suono.js): dentro va bene, sotto avvisoSotto lo dice con un codice suo
    if (I) voce('volume', d.volume.lufs, sV, d.volume.lufs > I.max + 1e-9 ? ['alto'] : d.volume.lufs < I.min - 1e-9 ? ['basso'] : d.volume.lufs < I.avvisoSotto - 1e-9 ? ['scala'] : []);
    else voce('volume', d.volume.lufs, sV, Math.abs(d.volume.lufs - lufs) <= V.scarto + 1e-9 ? [] : [d.volume.lufs > lufs ? 'alto' : 'basso']);
    voce('picco', d.volume.picco, sP, d.volume.picco <= V.piccoMax + 1e-9 ? [] : ['alto']);
  }
  // nero, silenzio, fermo: un elenco di tratti; vuoto = ok
  const elenco = (nome, t, soglia, conta) => { if (!Array.isArray(t)) return nonLetto(nome, soglia); const x = t.filter(conta); voce(nome, x, soglia, x.length ? ['trovato'] : []); };
  elenco('nero', d.nero, { pix_th: L.nero.pix_th, pic_th: L.nero.pic_th, durata: L.nero.durata }, t => t.durata >= L.nero.durata - 1e-9);
  elenco('silenzio', d.silenzio, { db: L.silenzio.db, durata: L.silenzio.durata, coda: L.silenzio.coda }, t => t.durata >= L.silenzio.durata - 1e-9 && !(t.da >= dur - L.silenzio.coda));
  elenco('fermo', d.fermo, { db: L.fermo.db, durata: L.fermo.durata }, t => t.durata >= L.fermo.durata - 1e-9);
  // sfocatura e blocchi: solo il valore
  mis.sfocatura = { esito: 'registrato', valore: d.sfocatura || null, soglia: null };
  mis.blocchi = { esito: 'registrato', valore: d.blocchi || null, soglia: null };
  return { esito: Object.keys(mis).some(k => mis[k].esito === 'avviso') ? 'avviso' : 'ok', lufs, misure: mis };
}

/** Legge il file con ffprobe e ffmpeg, in sola lettura. Ogni misura che non riesce resta vuota (esamina la segna non_letto). */
function leggi(f, L) {
  const lancia = (c, a) => { const r = spawnSync(process.env[c.toUpperCase()] || c, a, { encoding: 'utf8', maxBuffer: 1 << 28, timeout: TEMPO_MS }); return r.status === 0 ? r : null; };
  const d = {};
  try {
    const p = JSON.parse(lancia('ffprobe', ['-v', 'error', '-show_entries', 'stream=codec_type,codec_name,width,height,pix_fmt,r_frame_rate,avg_frame_rate,sample_rate,channels,duration:format=duration,size', '-of', 'json', f]).stdout);
    d.tracce = p.streams.length; d.video = p.streams.find(x => x.codec_type === 'video'); d.audio = p.streams.find(x => x.codec_type === 'audio');
    d.durata = Number(p.format.duration); d.byte = Number(p.format.size);
  } catch (e) { return d; }
  const base = ['-nostdin', '-hide_banner', '-nostats', '-i', f];
  if (d.audio) {
    const r = lancia('ffmpeg', base.concat(['-map', '0:a:0', '-vn', '-af', `silencedetect=n=${L.silenzio.db}dB:d=${L.silenzio.durata},ebur128=peak=true:framelog=verbose`, '-f', 'null', '-']));
    if (r) { d.volume = volumeDaLog(r.stderr); d.silenzio = tratti(r.stderr, 'silence', d.durata); }
  }
  if (d.video) {
    const r = lancia('ffmpeg', base.concat(['-map', '0:v:0', '-an', '-vf', `blackdetect=d=${L.nero.durata}:pic_th=${L.nero.pic_th}:pix_th=${L.nero.pix_th},freezedetect=n=${L.fermo.db}dB:d=${L.fermo.durata}`, '-f', 'null', '-']));
    if (r) { d.nero = tratti(r.stderr, 'black', d.durata); d.fermo = tratti(r.stderr, 'freeze', d.durata); }
    // i due filtri in due lanci: se a un ffmpeg ne manca uno, l altro si registra lo stesso
    ['blur', 'block'].forEach(k => {
      const q = lancia('ffmpeg', base.concat(['-map', '0:v:0', '-an', '-vf', `fps=${L.qualita.fps},${k}detect,metadata=mode=print:file=-`, '-f', 'null', '-']));
      if (q) d[k === 'blur' ? 'sfocatura' : 'blocchi'] = qualitaDaLog(q.stdout, k);
    });
  }
  return d;
}

/** Riga di comando. Torna il codice di uscita: 0 sempre, 1 solo con --blocca e almeno un avviso. */
function principale(argv) {
  const o = { file: [] }; let blocca = false, avvisi = 0;
  try {
    for (let i = 0; i < argv.length; i++) {
      const a = argv[i];
      if (a === '--blocca') blocca = true;
      else if (a === '--lufs') o.lufs = Number(argv[++i]);
      else if (a === '--esito') o.esito = argv[++i];
      else if (a === '--limiti') o.limiti = argv[++i];
      else if (a === '--formato') o.formato = argv[++i];
      else o.file.push(a);
    }
    if (o.lufs !== undefined && !isFinite(o.lufs)) { console.log('controllo del reel: --lufs non e un numero, uso il valore dei limiti'); delete o.lufs; }
    const L = o.limiti ? JSON.parse(fs.readFileSync(o.limiti, 'utf8')) : LIMITI(), dove = o.esito || 'controllo.json';
    let tutto = { versione: 1, fase: 'avvisi', file: {} };
    try { const v = JSON.parse(fs.readFileSync(dove, 'utf8')); if (v && v.versione === 1 && v.file && typeof v.file === 'object') tutto = v; } catch (e) { /* primo lancio */ }
    if (!o.file.length) console.log('controllo del reel: nessun file da guardare');
    o.file.forEach(f => {
      const nome = path.basename(f); let e;
      try { e = fs.existsSync(f) ? esamina(leggi(f, L), L, { lufs: o.lufs, formato: o.formato, nome }) : { esito: 'avviso', avvisi: ['manca'] }; } catch (x) { e = { esito: 'avviso', avvisi: ['non_letto'] }; }
      tutto.file[nome] = e;
      const m = e.misure || {}, ko = Object.keys(m).filter(k => m[k].esito === 'avviso').map(k => k + ' (' + m[k].avvisi.join(', ') + ')').concat(e.avvisi || []);
      if (e.esito === 'avviso') avvisi++;
      console.log((e.esito === 'ok' ? 'ok      ' : 'AVVISO  ') + nome + (m.volume && m.volume.valore !== null ? `  ${m.volume.valore} LUFS (bersaglio ${e.lufs}), picco ${m.picco.valore} dBFS` : '') + (ko.length ? '  ' + ko.join('; ') : ''));
    });
    fs.writeFileSync(dove, JSON.stringify(tutto, null, 1) + '\n');
  } catch (x) {
    console.log('controllo del reel non riuscito, il lavoro continua: ' + String(x && x.message).slice(0, 200));
    return blocca ? 1 : 0;
  }
  return blocca && avvisi ? 1 : 0;
}
module.exports = { esamina, leggi, principale, volumeDaLog, tratti, qualitaDaLog, quadro, rapporto, LIMITI };

if (require.main === module) process.exit(principale(process.argv.slice(2)));
