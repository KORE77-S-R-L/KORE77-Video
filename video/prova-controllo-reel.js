/**
 * Prova di video/controllo-reel.js (2027-01-02): node video/prova-controllo-reel.js      (TUTTO=1 per vedere anche le righe ok)
 * Prima i casi con dati finti (nessun programma), poi video veri di 4-5 secondi fatti qui con ffmpeg (testsrc2, sine, colore pieno): uno
 * buono e uno per ogni difetto. Il controllo deve riconoscerli, uscire sempre con 0 senza --blocca e non toccare mai il video.
 * Serve ffmpeg (PATH o variabili FFMPEG e FFPROBE). Senza ffmpeg la parte con i video veri e un KO: non si salta in silenzio.
 */
'use strict';
const fs = require('fs'), os = require('os'), path = require('path'), crypto = require('crypto'), { spawnSync } = require('child_process');
const C = require('./controllo-reel.js'), L = C.LIMITI();
let n = 0, male = 0; const esito = (ok, s) => { n++; if (!ok) male++; if (!ok || process.env.TUTTO) console.log((ok ? 'ok  ' : 'KO  ') + s); };
const avvisi = e => Object.keys(e.misure || {}).filter(k => e.misure[k].esito === 'avviso').sort().join();

// 1. limiti: ogni gruppo dice perche, e i valori da cui dipendono le altre parti del repository
esito(['formato', 'volume', 'nero', 'silenzio', 'fermo', 'qualita'].every(k => L[k] && String(L[k].perche || '').length > 40), 'limiti: ogni soglia ha il suo perche');
esito(L.volume.lufs === -14 && L.formato.altezze['reel-45'] === 1350 && L.nero.pix_th < 0.09, 'limiti: -14 LUFS di serie, 4:5 per reel-45, nero sotto il fondo notte');
esito(!/\u2014/.test(fs.readFileSync(path.join(__dirname, 'controllo-reel.limiti.json'), 'utf8') + fs.readFileSync(path.join(__dirname, 'controllo-reel.js'), 'utf8')), 'niente trattini lunghi');

// 2. lettura dei log di ffmpeg
const LOG = '[Parsed_ebur128_1 @ 0] Summary:\n\n  Integrated loudness:\n    I:         -14.2 LUFS\n    Threshold: -24.2 LUFS\n\n  Loudness range:\n    LRA:         3.1 LU\n\n  True peak:\n    Peak:       -1.4 dBFS\n';
esito(JSON.stringify(C.volumeDaLog(LOG)) === '{"lufs":-14.2,"picco":-1.4}' && C.volumeDaLog('niente') === null && C.volumeDaLog(LOG.replace('-1.4 dBFS', 'x')) === null, 'volume e picco dal riepilogo, vuoto se manca un numero');
esito(JSON.stringify(C.tratti('[blackdetect @ 0] black_start:1 black_end:2.2 black_duration:1.2\n', 'black', 4)) === '[{"da":1,"durata":1.2}]', 'tratto nero');
esito(JSON.stringify(C.tratti('silence_start: 1.00002\nsilence_end: 2 | silence_duration: 0.99998\nsilence_start: 3.4\n', 'silence', 4)) === '[{"da":1,"durata":1},{"da":3.4,"durata":0.6}]', 'silenzi, anche quello aperto alla fine');
esito(JSON.stringify(C.tratti('lavfi.freezedetect.freeze_start: 1\nlavfi.freezedetect.freeze_duration: 3.5\nlavfi.freezedetect.freeze_end: 4.5\n', 'freeze', 5)) === '[{"da":1,"durata":3.5}]', 'tratto fermo');
esito(JSON.stringify(C.qualitaDaLog('lavfi.blur=4.0\nlavfi.blur=6.0\nlavfi.blur=5.0\n', 'blur')) === '{"mediana":5,"alto":6,"fotogrammi":3}' && C.qualitaDaLog('', 'block') === null, 'sfocatura: mediana e valore alto');
esito(C.quadro('reel-45.mp4', L).join('x') === '1080x1350' && C.quadro('x/reel-45-voce.mp4', L).join('x') === '1080x1350' && C.quadro('reel-tt-suono.mp4', L).join('x') === '1080x1920' && C.quadro('storia.mp4', L, '720x1280').join('x') === '720x1280', 'quadro atteso dal nome del file');
esito(C.rapporto('30/1') === 30 && Math.abs(C.rapporto('30000/1001') - 29.97) < 0.01 && isNaN(C.rapporto('0/0')), 'fotogrammi al secondo');

// 3. esamina con dati finti
const buono = () => ({ tracce: 2, durata: 26, byte: 9000000, video: { codec_name: 'h264', width: 1080, height: 1920, pix_fmt: 'yuv420p', r_frame_rate: '30/1', avg_frame_rate: '30/1', duration: '26.000' },
  audio: { codec_name: 'aac', sample_rate: '48000', channels: 2, duration: '26.02' }, volume: { lufs: -14.1, picco: -1.3 }, nero: [], silenzio: [], fermo: [], sfocatura: { mediana: 5, alto: 7, fotogrammi: 52 }, blocchi: { mediana: 1, alto: 2, fotogrammi: 52 } });
const casi = [
  ['file buono', () => {}, {}, ''],
  ['altra misura del quadro', d => { d.video.width = 720; d.video.height = 1280; }, {}, 'formato', 'misura'],
  ['reel 4:5 con il suo quadro', d => { d.video.height = 1350; }, { nome: 'reel-45.mp4' }, ''],
  ['reel 4:5 uscito in 9:16', () => {}, { nome: 'reel-45.mp4' }, 'formato', 'misura'],
  ['25 fotogrammi al secondo', d => { d.video.r_frame_rate = d.video.avg_frame_rate = '25/1'; }, {}, 'formato', 'fps'],
  ['fotogrammi variabili', d => { d.video.avg_frame_rate = '2997/125'; }, {}, 'formato', 'fps_variabile'],
  ['senza audio', d => { d.tracce = 1; delete d.audio; delete d.volume; delete d.silenzio; }, {}, 'formato,picco,silenzio,volume', 'tracce'],
  ['audio mono a 44,1 kHz', d => { d.audio.channels = 1; d.audio.sample_rate = '44100'; }, {}, 'formato', 'hz,canali'],
  ['audio piu corto del video', d => { d.audio.duration = '24.3'; }, {}, 'formato', 'audio_durata'],
  ['codec diverso', d => { d.video.codec_name = 'hevc'; d.video.pix_fmt = 'yuv420p10le'; }, {}, 'formato', 'video_codec,pix_fmt'],
  ['volume basso', d => { d.volume.lufs = -19; }, {}, 'volume', 'basso'],
  ['volume alto', d => { d.volume.lufs = -11.5; }, {}, 'volume', 'alto'],
  ['al limite dello scarto', d => { d.volume.lufs = -15; }, {}, ''],
  ['file a -18 con il suo bersaglio (--lufs)', d => { d.volume.lufs = -18.2; }, { lufs: -18 }, ''],
  ['un reel a -18 con il bersaglio di serie', d => { d.volume.lufs = -18.2; }, {}, 'volume', 'basso'],
  ['TikTok con il suono nostro a -14', d => { d.volume.lufs = -14.1; }, { nome: 'reel-tt-suono.mp4' }, ''],
  ['TikTok con il suono nostro a -15, ultimo gradino senza avviso', d => { d.volume.lufs = -15; }, { nome: 'x/reel-tt-suono.mp4' }, ''],
  ['TikTok con il suono nostro sceso a -16: avviso scala', d => { d.volume.lufs = -16.1; }, { nome: 'reel-tt-suono.mp4' }, 'volume', 'scala'],
  ['TikTok con il suono nostro rimasto a -18: avviso scala', d => { d.volume.lufs = -18.4; }, { nome: 'reel-tt-suono.mp4' }, 'volume', 'scala'],
  ['TikTok con il suono nostro sotto -19', d => { d.volume.lufs = -19.3; }, { nome: 'reel-tt-suono.mp4' }, 'volume', 'basso'],
  ['TikTok con il suono nostro sopra -13', d => { d.volume.lufs = -12.6; }, { nome: 'reel-tt-suono.mp4' }, 'volume', 'alto'],
  ['TikTok con il suono nostro e --lufs: vale --lufs', d => { d.volume.lufs = -16.1; }, { nome: 'reel-tt-suono.mp4', lufs: -14 }, 'volume', 'basso'],
  ['il reel di TikTok con la musica non ha intervallo', d => { d.volume.lufs = -16.1; }, { nome: 'reel-tt.mp4' }, 'volume', 'basso'],
  ['reel a -14 con il bersaglio a -18', () => {}, { lufs: -18 }, 'volume', 'alto'],
  ['picco vero oltre -1', d => { d.volume.picco = -0.4; }, {}, 'picco', 'alto'],
  ['nero di 1,2 s', d => { d.nero = [{ da: 8, durata: 1.2 }]; }, {}, 'nero', 'trovato'],
  ['silenzio a meta', d => { d.silenzio = [{ da: 10, durata: 0.9 }]; }, {}, 'silenzio', 'trovato'],
  ['silenzio nella coda che sfuma', d => { d.silenzio = [{ da: 25.2, durata: 0.8 }]; }, {}, ''],
  ['fermo di 4 s', d => { d.fermo = [{ da: 3, durata: 4 }]; }, {}, 'fermo', 'trovato'],
  ['volume non letto', d => { delete d.volume; }, {}, 'picco,volume', 'non_letto'],
  ['nero e fermo non letti', d => { delete d.nero; delete d.fermo; }, {}, 'fermo,nero', 'non_letto'],
  ['niente letto', d => { Object.keys(d).forEach(k => delete d[k]); }, {}, 'fermo,formato,nero,picco,silenzio,volume', 'non_letto'],
  ['sfocatura altissima: solo registrata', d => { d.sfocatura = { mediana: 99, alto: 999, fotogrammi: 52 }; d.blocchi = null; }, {}, '']
];
casi.forEach(([nome, guasta, o, atteso, codici]) => {
  const d = buono(); guasta(d); const e = C.esamina(d, L, o), primo = atteso.split(',')[0], cod = primo ? (e.misure[primo].avvisi || []).join() : '';
  esito(avvisi(e) === atteso && e.esito === (atteso ? 'avviso' : 'ok') && (!codici || cod === codici), nome + (avvisi(e) === atteso ? '' : ': ' + avvisi(e)) + (codici && cod !== codici ? ' codici ' + cod : ''));
});
const e0 = C.esamina(buono(), L, {});
esito(Object.keys(e0.misure).join() === 'formato,volume,picco,nero,silenzio,fermo,sfocatura,blocchi' && Object.keys(e0.misure).every(k => 'valore' in e0.misure[k] && 'soglia' in e0.misure[k]) && e0.misure.sfocatura.esito === 'registrato' && e0.misure.sfocatura.soglia === null, 'ogni misura ha esito, valore e soglia; sfocatura e blocchi senza soglia');

// 4. video veri
const FF = process.env.FFMPEG || 'ffmpeg', dir = fs.mkdtempSync(path.join(os.tmpdir(), 'controllo-reel-')), qui = path.join(__dirname, 'controllo-reel.js');
const c = x => path.join(dir, x);
const fa = (nome, a) => { const r = spawnSync(FF, ['-nostdin', '-v', 'error', '-y'].concat(a, ['-c:v', 'libx264', '-preset', 'ultrafast', '-pix_fmt', 'yuv420p', c(nome)]), { encoding: 'utf8' }); if (r.status !== 0) throw new Error(nome + ': ' + String(r.stderr || r.error).slice(0, 300)); return c(nome); };
const IMM = (s, d, r) => ['-f', 'lavfi', '-i', `testsrc2=s=${s || '1080x1920'}:r=${r || 30}:d=${d || 4}`], SUONO = d => ['-f', 'lavfi', '-i', `sine=f=440:r=48000:d=${d || 4}`], AAC = ['-c:a', 'aac', '-b:a', '128k', '-ar', '48000', '-ac', '2'];
const lancia = a => spawnSync(process.execPath, [qui].concat(a), { encoding: 'utf8', cwd: dir });
const sha = f => crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex');
try {
  // il seno di ffmpeg (ampiezza 1/8) misurato qui sta a -21,8 LUFS con il picco a -20,8 dBFS: +7,8 dB lo porta a -14, +3,8 a -18, +20,5 oltre il picco
  const video = {
    'reel.mp4': [[].concat(IMM(), SUONO(), ['-af', 'volume=7.8dB'], AAC), ''],
    'reel-tt-suono.mp4': [[].concat(IMM(), SUONO(), ['-af', 'volume=4.8dB'], AAC), 'volume'],   // sceso a -17 nella scala del volume: stesso lancio, intervallo suo, avviso scala
    'basso.mp4': [[].concat(IMM(), SUONO(), ['-af', 'volume=3.8dB'], AAC), ''],   // a -18: buono solo con --lufs -18
    'nero.mp4': [[].concat(IMM(), SUONO(), ['-vf', "drawbox=x=0:y=0:w=iw:h=ih:color=black:t=fill:enable='between(t,1,2.3)'", '-af', 'volume=7.8dB'], AAC), 'nero'],
    'silenzio.mp4': [[].concat(IMM(), SUONO(), ['-af', "volume=7.8dB,volume='if(between(t,1,2.2),0,1)':eval=frame"], AAC), 'silenzio'],
    'fermo.mp4': [[].concat(IMM(null, 5), SUONO(5), ['-vf', 'loop=loop=105:size=1:start=30', '-t', '5', '-af', 'volume=7.8dB'], AAC), 'fermo'],
    'piccolo.mp4': [[].concat(IMM('720x1280', 4, 25), SUONO(), ['-af', 'volume=7.8dB'], AAC), 'formato'],
    'mono.mp4': [[].concat(IMM(), ['-f', 'lavfi', '-i', 'sine=f=440:r=44100:d=4', '-af', 'volume=7.8dB', '-c:a', 'aac', '-ar', '44100', '-ac', '1']), 'formato'],
    'forte.mp4': [[].concat(IMM(), SUONO(), ['-af', 'volume=20.5dB'], AAC), 'picco,volume'],
    'muto.mp4': [[].concat(IMM(), ['-f', 'lavfi', '-i', 'anullsrc=r=48000:cl=stereo', '-t', '4'], AAC), 'silenzio,volume'],
    'senza-audio.mp4': [[].concat(IMM(), ['-an']), 'formato,picco,silenzio,volume']
  };
  // fondo notte dei reel (#0F172A) per tutto il video: non e nero. E fermo, ed e giusto che il fermo lo dica
  video['notte.mp4'] = [['-f', 'lavfi', '-i', 'color=c=0x0F172A:s=1080x1920:r=30:d=4'].concat(SUONO(), ['-af', 'volume=7.8dB'], AAC), 'fermo'];
  video['nero-pieno.mp4'] = [['-f', 'lavfi', '-i', 'color=c=black:s=1080x1920:r=30:d=4'].concat(SUONO(), ['-af', 'volume=7.8dB'], AAC), 'fermo,nero'];
  Object.keys(video).forEach(k => fa(k, video[k][0]));
  const prima = {}; Object.keys(video).forEach(k => { prima[k] = sha(c(k)); });

  const tt = 'basso.mp4', altri = Object.keys(video).filter(k => k !== tt);
  const r1 = lancia(['--esito', 'controllo.json'].concat(altri, ['non-esiste.mp4']));
  const r2 = lancia(['--esito', 'controllo.json', '--lufs', '-18', tt]);
  esito(r1.status === 0 && r2.status === 0, 'esce con 0 anche con difetti e file mancanti' + (r1.status === 0 ? '' : ': ' + r1.status + ' ' + r1.stderr));
  const J = JSON.parse(fs.readFileSync(c('controllo.json'), 'utf8')).file;
  esito(Object.keys(J).length === altri.length + 2 && J[tt] && J[tt].lufs === -18 && J['reel.mp4'].lufs === -14 && J['reel-tt-suono.mp4'].lufs === -14, 'un file solo per i due lanci, ognuno con il suo bersaglio');
  Object.keys(video).forEach(k => esito(avvisi(J[k]) === video[k][1], 'vero, ' + k + ': ' + (video[k][1] || 'nessun avviso') + (avvisi(J[k]) === video[k][1] ? '' : ', trovato ' + (avvisi(J[k]) || 'niente') + ' ' + JSON.stringify(J[k].misure))));
  const vicino = (x, y, s) => Math.abs(x - y) <= s, tr = (k, m) => (J[k].misure[m].valore || [])[0] || {};
  esito(vicino(J['reel.mp4'].misure.volume.valore, -14, 0.6) && vicino(J['reel-tt-suono.mp4'].misure.volume.valore, -17, 0.6) && J['reel-tt-suono.mp4'].misure.volume.avvisi.join() === 'scala' && J['reel-tt-suono.mp4'].misure.volume.soglia.avvisoSotto === -15 && vicino(J[tt].misure.volume.valore, -18, 0.6) && J['reel.mp4'].misure.formato.valore.fps === 30 && vicino(J['reel.mp4'].misure.formato.valore.durata, 4, 0.1), 'vero: volume, fotogrammi e durata misurati');
  esito(vicino(tr('nero.mp4', 'nero').da, 1, 0.1) && vicino(tr('nero.mp4', 'nero').durata, 1.3, 0.15), 'vero: il nero sta dove e stato messo ' + JSON.stringify(tr('nero.mp4', 'nero')));
  esito(vicino(tr('silenzio.mp4', 'silenzio').da, 1, 0.1) && vicino(tr('silenzio.mp4', 'silenzio').durata, 1.2, 0.15), 'vero: il silenzio sta dove e stato messo ' + JSON.stringify(tr('silenzio.mp4', 'silenzio')));
  esito(vicino(tr('fermo.mp4', 'fermo').da, 1, 0.15) && vicino(tr('fermo.mp4', 'fermo').durata, 3.5, 0.2), 'vero: il fermo sta dove e stato messo ' + JSON.stringify(tr('fermo.mp4', 'fermo')));
  esito(J['piccolo.mp4'].misure.formato.avvisi.join() === 'misura,fps' && J['mono.mp4'].misure.formato.avvisi.join() === 'hz,canali' && J['senza-audio.mp4'].misure.formato.avvisi.join() === 'tracce', 'vero: codici del formato');
  esito(J['notte.mp4'].misure.nero.esito === 'ok' && J['nero-pieno.mp4'].misure.nero.esito === 'avviso', 'vero: il fondo notte non e nero, il nero si');
  esito(J['non-esiste.mp4'].esito === 'avviso' && J['non-esiste.mp4'].avvisi.join() === 'manca', 'file che manca: avviso, non errore');
  const q = J['reel.mp4'].misure;
  esito(q.sfocatura.esito === 'registrato' && q.blocchi.esito === 'registrato' && q.sfocatura.valore && q.sfocatura.valore.fotogrammi >= 6 && q.blocchi.valore && isFinite(q.blocchi.valore.mediana), 'vero: sfocatura e blocchi registrati ' + JSON.stringify([q.sfocatura.valore, q.blocchi.valore]));
  esito(Object.keys(video).every(k => sha(c(k)) === prima[k]), 'nessun video e stato toccato');
  esito(!/[A-Za-z]:\\|\/tmp\/|\/home\//.test(fs.readFileSync(c('controllo.json'), 'utf8')), 'nel file nessun percorso');

  // --blocca, e i guasti dello strumento
  esito(lancia(['--esito', 'b.json', '--blocca', 'reel.mp4']).status === 0 && lancia(['--esito', 'b.json', '--blocca', 'nero.mp4']).status === 1, '--blocca: 0 sul buono, 1 con un avviso');
  const senza = spawnSync(process.execPath, [qui, '--esito', 's.json', 'reel.mp4'], { encoding: 'utf8', cwd: dir, env: Object.assign({}, process.env, { FFMPEG: 'ffmpeg-che-non-esiste', FFPROBE: 'ffprobe-che-non-esiste' }) });
  const S = JSON.parse(fs.readFileSync(c('s.json'), 'utf8')).file['reel.mp4'];
  esito(senza.status === 0 && S.esito === 'avviso' && S.misure.formato.avvisi.join() === 'non_letto', 'senza ffmpeg: esce con 0 e segna non letto');
  fs.writeFileSync(c('rotto.mp4'), 'non sono un video');
  esito(lancia(['--esito', 'r.json', 'rotto.mp4']).status === 0 && JSON.parse(fs.readFileSync(c('r.json'), 'utf8')).file['rotto.mp4'].misure.formato.avvisi.join() === 'non_letto', 'file che non e un video: esce con 0');
  esito(lancia(['--esito', path.join('cartella-che-non-esiste', 'x.json'), 'reel.mp4']).status === 0 && lancia(['--lufs', 'abc', '--esito', 'l.json', 'reel.mp4']).status === 0 && lancia([]).status === 0, 'esito che non si scrive, --lufs sbagliato, nessun file: esce con 0');
  fs.writeFileSync(c('v.json'), 'non sono json'); esito(lancia(['--esito', 'v.json', 'reel.mp4']).status === 0 && JSON.parse(fs.readFileSync(c('v.json'), 'utf8')).file['reel.mp4'].esito === 'ok', 'esito vecchio illeggibile: si riscrive');
} catch (x) { esito(false, 'video veri: ' + x.message); }
try { fs.rmSync(dir, { recursive: true, force: true }); } catch (x) { /* resta nella cartella temporanea */ }
console.log(`${n - male}/${n}`); process.exit(male ? 1 : 0);
