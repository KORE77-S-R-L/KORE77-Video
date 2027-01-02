// Test di video/suono.js: node video/prova-suono.js (l ultimo gruppo usa ffmpeg con un video finto; senza ffmpeg si salta e lo dice)
'use strict';
const assert = require('assert'), fs = require('fs'), os = require('os'), path = require('path');
const { execFile, execFileSync, spawnSync } = require('child_process');
const S = require('./suono.js');
const T0 = { dur: 25.9, tagli: [5.5, 10, 14.5, 19, 22.4], cuore: [23.5, 24.5], titolo: 0.25 };
const ev = (...x) => x.map(([t, tipo]) => ({ t, tipo }));
const REEL = ev([1.167, 'messaggio'], [2.3, 'messaggio'], [3.433, 'errore'], [6.233, 'comparsa'], [6.633, 'comparsa'], [7.067, 'comparsa'], [8.133, 'errore'], [10.633, 'battuta'], [10.767, 'battuta'], [10.933, 'battuta'], [12.8, 'conferma'], [15.5, 'conferma'], [16.333, 'conferma'], [17.133, 'conferma']);
const M = require('./scene/index.js'), cat = require('./scene/catalogo.json').tipi, tipi = Object.keys(cat);
/** Tempi di un reel finto con le scene g del catalogo; k: 1 reel breve, altrimenti normale. */
function tempi(g, k) {
  const ev = [], [C, P, H, F] = k === 1 ? [3.62, 3.31, 2.71, 2.8] : [5.6, 4.5, 3.4, 3.4], c0 = C + 3 * P, fine = c0 + H;
  g.forEach((t, i) => M.scena('s' + i, Object.assign({ tipo: t }, cat[t].esempio), { x: 72, y: 290, w: 828, h: 680 }, i ? C + (i - 1) * P : 0, i ? P : C, [], false, { eventi: ev, apre: !i }));
  return { dur: Math.round((fine + F) * 10) / 10, tagli: [C, C + P, C + 2 * P, c0, fine], cuore: [fine + 1.1, fine + 2.1], titolo: 0.25, eventi: ev.sort((a, b) => a.t - b.t) };
}
const leggi = x => S.leggi(Object.assign({}, T0, x), 25.9);
const prove = {
  'tempi mancanti o di un altro video: errore, mai tempi inventati': () => {
    [null, {}, { tagli: [] }, { tagli: [5] }, { tagli: [5, 'x'] }, { tagli: [10, 5] }, { tagli: [5, 30] }, { tagli: [5, 10], dur: 19 }].forEach(j => assert.throws(() => S.leggi(j, 25.9), JSON.stringify(j)));
    assert.throws(() => S.leggi(T0, NaN));
  },
  'eventi: tipi sconosciuti e tempi fuori dal video via, ordine di tempo, insieme suona il piu importante': () => {
    const r = S.riduci(ev([9, 'comparsa'], [2, 'boh'], [-1, 'errore'], [40, 'errore'], [NaN, 'errore'], [3, 'comparsa'], [3.033, 'errore'], [3.05, 'comparsa'], [4, 'battuta'], [4.133, 'battuta']).concat([null, 7, { t: '5', tipo: 'errore' }]), 25.9);
    assert.deepStrictEqual(r, ev([3.033, 'errore'], [4, 'battuta'], [4.133, 'battuta'], [9, 'comparsa']));
    assert.deepStrictEqual([S.riduci(undefined, 25.9), S.riduci('x', 25.9), S.riduci([], 25.9)], [[], [], []]);
    assert.ok(S.riduci(Array.from({ length: 200 }, (_, i) => ({ t: i * 0.11, tipo: 'battuta' })), 25.9).length <= 80);
  },
  'risolto: ultima conferma dal terzo taglio senza errori dopo, altrimenti la domanda finale': () => {
    assert.strictEqual(S.risolto(leggi({ eventi: REEL })), 17.133);
    assert.strictEqual(S.risolto(leggi({ eventi: REEL.concat(ev([18, 'errore'])) })), 19);
    assert.strictEqual(S.risolto(leggi({ eventi: ev([2, 'conferma']) })), 19, 'conferma in apertura: non basta');
    assert.strictEqual(S.risolto(leggi({})), 19);
  },
  'ogni effetto parte sul suo fotogramma, mai prima, e si stacca dal fondo': () => {
    const m = S.componi(leggi({ eventi: ev([2, 'messaggio'], [7, 'errore'], [12, 'conferma'], [16.5, 'spostamento'], [17.5, 'comparsa'], [18.1, 'battuta']) }), 'x');
    m.attesi.filter(e => e.tipo !== 'cuore').forEach(e => {
      const x = m.effetti[0], y = m.effetti[1], i = Math.round(e.t * 48000), pic = (a, b) => { let p = 0; for (let k = a; k < b; k++) p = Math.max(p, Math.abs(x[k]), Math.abs(y[k])); return p; };
      const prima = pic(i - 1440, i), dopo = pic(i, i + 3840); assert.ok(dopo > 0.03 && dopo > 3 * prima, e.tipo + ' ' + prima + ' ' + dopo);
    });
    S.stacchi(m, 1.6, 1).forEach(s => assert.ok(s.db > 0, s.tipo + ' ' + s.db));
  },
  'raffica di comparse: dalla terza piu leggera, distanziate restano uguali': () => {
    const forza = passo => { const t = [11, 11 + passo, 11 + 2 * passo], m = S.componi(leggi({ eventi: t.map(x => ({ t: x, tipo: 'comparsa' })) }), 'x');
      return t.map(x => { let p = 0; for (let k = Math.round(x * 48000); k < x * 48000 + 2400; k++) p = Math.max(p, Math.abs(m.effetti[0][k]) + Math.abs(m.effetti[1][k])); return p; }); };
    const a = forza(0.3), b = forza(0.6); assert.ok(a[2] < 0.75 * a[1], 'fitta ' + a); assert.ok(b[2] > 0.85 * b[1], 'larga ' + b);
  },
  'stesso reel, stesso suono; reel diverso, suono diverso': () => {
    const a = S.componi(leggi({ eventi: REEL }), 'uno'), b = S.componi(leggi({ eventi: REEL }), 'uno');
    assert.ok(Buffer.from(a.effetti[0].buffer).equals(Buffer.from(b.effetti[0].buffer)) && Buffer.from(a.fondo[1].buffer).equals(Buffer.from(b.fondo[1].buffer)));
    assert.ok(new Set(['a', 'b', 'c', 'd', 'e', 'f'].map(k => { const m = S.componi(S.leggi({ tagli: [2, 4, 5] }, 6), k); return m.tono + '/' + m.giro; })).size > 2);
  },
  'misure: fuori limite sempre detto, valori illeggibili bocciati': () => {
    const log = 'x I: -40.0 LUFS\nSummary:\n  Integrated loudness:\n    I:         -18.0 LUFS\n    Threshold: -28.5 LUFS\n  Loudness range:\n    LRA:         4.6 LU\n    LRA low:   -21.0 LUFS\n  True peak:\n    Peak:       -1.7 dBFS';
    const m = S.misureDaLog(log); assert.deepStrictEqual(m, { lufs: -18, lra: 4.6, picco: -1.7 }); assert.deepStrictEqual(S.fuori(m, 13), []);
    assert.strictEqual(S.misureDaLog('niente'), null); assert.strictEqual(S.misureDaLog('Summary: I: -inf LUFS'), null); assert.strictEqual(S.fuori(null, 9).length, 1);
    [[{ lufs: -19.1 }, 13], [{ lufs: -16.9 }, 13], [{ lra: 4.1 }, 13], [{ lra: 4.9 }, 13], [{ picco: -0.9 }, 13], [{}, 11.9]].forEach(([x, s]) => assert.strictEqual(S.fuori(Object.assign({}, m, x), s).length, 1, JSON.stringify(x)));
  },
  'scala del volume: scelta a -18 come sempre, poi -14, -15, -16, -17; il primo gradino e il volume degli altri canali, la finestra segue il gradino': () => {
    const L = require('./controllo-reel.limiti.json').volume, rif = /const LUFS = (-?\d+),/.exec(fs.readFileSync(path.join(__dirname, 'rifinitura.js'), 'utf8'));
    assert.deepStrictEqual([S.MISURE.lufs, S.MISURE.lufsMin, S.MISURE.lufsMax], [-18, -19, -17], 'la scelta resta a -18'); assert.deepStrictEqual(S.SCALA_VOLUME, [-14, -15, -16, -17]);
    assert.strictEqual(rif && Number(rif[1]), S.SCALA_VOLUME[0], 'rifinitura.js'); assert.strictEqual(L.lufs, S.SCALA_VOLUME[0], 'limiti del controllo');
    const I = L.intervalli['reel-tt-suono']; assert.deepStrictEqual([I.min, I.max, I.avvisoSotto], [S.MISURE.lufsMin, S.SCALA_VOLUME[0] + 1, S.SCALA_VOLUME[0] - 1], 'intervallo del controllo dei file finiti');
    const m = { lufs: -14.1, lra: 4.6, picco: -1.2 };
    assert.deepStrictEqual(S.fuori(m, 13, -14), []); assert.strictEqual(S.fuori(m, 13).length, 1, 'senza gradino vale -18'); assert.strictEqual(S.fuori(m, 13, -16).length, 1);
    [[{ lufs: -15.1 }, 13], [{ lufs: -12.9 }, 13], [{ lra: 4.1 }, 13], [{ lra: 4.9 }, 13], [{ picco: -0.9 }, 13], [{}, 11.9]].forEach(([x, s]) => assert.strictEqual(S.fuori(Object.assign({}, m, x), s, -14).length, 1, JSON.stringify(x)));
    assert.deepStrictEqual(S.fuori({ lufs: -18, lra: 4.6, picco: -1.7 }, 13, S.MISURE.lufs), []);
  },
  'toni: i tre approvati passano, mezzo dB oltre passa, di piu si ferma, in tutte e tre le bande': () => {
    [[-25.1, -23.4, -36.5], [-25.4, -23.5, -36.6], [-25.4, -23.5, -36.8]].forEach(v => assert.deepStrictEqual(S.stonati(v), []));
    S.BANDE.forEach((b, i) => { const v = x => { const o = S.BANDE.map(y => y[2]); o[i] = x; return S.stonati(o).length; };
      assert.deepStrictEqual([v(b[2] - 0.5), v(b[3] + 0.5), v(b[2] - 0.6), v(b[3] + 0.6), v(NaN)], [0, 0, 1, 1, 1], b[0]); });
  },
  'stile approvato: impronta giusta, e se cambia uno strumento, un accordo o un limite non esce niente': () => {
    assert.strictEqual(S.improntaSuono(), S.IMPRONTA, 'strumenti, accordi o parametri cambiati: serve un nuovo si di Dino sul suono, non una nuova impronta');
    const src = fs.readFileSync(path.join(__dirname, 'suono.js'), 'utf8'), prova = (a, b) => { assert.ok(src.split(a).length === 2, a);
      const m = { exports: {} }; new Function('module', 'exports', 'require', src.replace(a, () => b))(m, m.exports, Object.assign(x => require(x), { main: null })); return m.exports; };
    [['LAM = [45,', 'LAM = [44,'], ['0.30 * Math.sin(2 * f)', '0.31 * Math.sin(2 * f)'], ['TONI = [0, 2, -2, 3]', 'TONI = [0, 2, -2, 5]'], ['lraMax: 4.8', 'lraMax: 5.8'], ['BANDA_OLTRE = 0.5', 'BANDA_OLTRE = 0.8'], ['tetto: 1.5', 'tetto: 3'], ['tetto: [1.5, 1.5, 2]', 'tetto: [1.5, 1.5, 4]'], ['TENTATIVI = 5', 'TENTATIVI = 9']].forEach(([a, b]) => {
      const X = prova(a, b); assert.notStrictEqual(X.improntaSuono(), S.IMPRONTA, a); assert.throws(() => X.crea('x', 'y', 'z'), /approvati/, a); });
    assert.strictEqual(prova('// strumenti\n', '// altro commento\n\n').improntaSuono(), S.IMPRONTA, 'un commento non conta');
  },
  'livelli: una correzione piano, mai oltre 1,5 dB, nella direzione giusta, e la separazione degli effetti resta': () => {
    const c = Array.from({ length: 200 }, (_, i) => [1.5 + i * 0.1, -18 + 8 * Math.sin(i / 25)]), giu = S.guadagno(c, 6), su = S.guadagno(c, 4);
    const t = Array.from({ length: 259 }, (_, i) => i / 10); [giu, su].forEach(g => assert.ok(t.every(x => Math.abs(g(x)) <= 1.5 + 1e-9)));
    assert.ok(giu(5.4) < -0.5 && giu(13.3) > 0.5, 'dinamica alta: forte giu, piano su'); assert.ok(su(5.4) > 0.2 && su(13.3) < -0.2, 'dinamica bassa: il contrario');
    assert.ok(t.slice(1).every((x, i) => Math.abs(giu(x) - giu(t[i])) < 0.2), 'senza scatti');
    assert.strictEqual(S.guadagno([], 6), null); assert.strictEqual(S.guadagno(c, NaN), null);
    const m = S.componi(leggi({ eventi: REEL }), 'x'), a = S.stacchi(m, 1.6, 1), b = S.stacchi(S.accompagna(m, giu), 1.6, 1);
    a.forEach((x, i) => assert.ok(Math.abs(x.db - b[i].db) < 0.1, x.tipo));
  }
};
prove['toni: si corregge solo se serve, quanto basta, entro i massimi e uguale per effetti e fondo'] = () => {
  const spettro = v => { const o = new Float64Array(2048); [[60, 250], [250, 2000], [2000, 9000]].forEach(([a, z], b) => { const i0 = Math.ceil(a / 11.71875), i1 = Math.floor(z / 11.71875); for (let i = i0; i < i1; i++) o[i] = Math.pow(10, v[b] / 10) / (i1 - i0); }); return o; };
  const c = v => S.correzione(spettro(v), v);
  assert.strictEqual(c([-25.3, -23.4, -36.6]), null, 'gia nei limiti: non si tocca'); assert.strictEqual(c([-25.9, -23.9, -36]), null, 'sul bordo del limite: non si tocca');
  assert.strictEqual(c([-25.3, -23.4, -32]), null, 'troppo lontano: si ferma'); assert.strictEqual(c([-25.3, -23.4, NaN]), null);
  const g = c([-26, -23.2, -35.6]); assert.ok(g && g[2] < 0 && g[0] >= 0 && g.every((x, i) => Math.abs(x) <= S.TIMBRO.tetto[i]), JSON.stringify(g)); assert.deepStrictEqual(S.TIMBRO.tetto, [1.5, 1.5, 2]);
  const db = (tipo, f, h) => 10 * Math.log10(S.risposta(S.filtro(tipo, f, S.TIMBRO.q, -2), 2 * Math.PI * h / 48000));
  assert.ok(Math.abs(db('mensolaAlti', S.TIMBRO.freq[2], 20000) + 2) < 0.1 && Math.abs(db('mensolaAlti', S.TIMBRO.freq[2], 60)) < 0.05 && Math.abs(db('mensolaBassi', 250, 20) + 2) < 0.1 && Math.abs(db('campana', 700, 700) + 2) < 0.01, 'filtri larghi e dolci');
  const m = S.componi(leggi({ eventi: REEL }), 'x'), n = S.intona(m, [0.5, 0, -1.5]), a = S.stacchi(m, 1.6, 1), b = S.stacchi(n, 1.6, 1);
  assert.strictEqual(n.effetti[0].length, m.effetti[0].length); a.forEach((x, i) => assert.ok(Math.abs(x.db - b[i].db) < 1.5, x.tipo + ' ' + x.db + ' ' + b[i].db));
  const u = S.intona(m, [0, 0, 0]); assert.ok(u.effetti.concat(u.fondo).every((x, i) => x === m.effetti.concat(m.fondo)[i]), 'senza correzione gli stessi campioni');
};
prove['combinazioni: prima quella di sempre, poi al massimo quattro diverse, sempre nello stesso ordine'] = () => {
  const T = leggi({ eventi: REEL }), a = S.semi(T, 'x'), combo = s => { const m = S.componi(T, s); return m.tono + '/' + m.giro; };
  assert.strictEqual(a[0], 'x'); assert.strictEqual(a.length, 5); assert.deepStrictEqual(a, S.semi(T, 'x')); assert.strictEqual(new Set(a.map(combo)).size, 5, 'tutte diverse');
};
prove['motivi per K-Hub: codici della prova con meno problemi, mai testo libero'] = () => {
  const m = x => S.motivi(x).join();
  assert.strictEqual(m('nessun equilibrio nelle misure: 0/1.6:1 dinamica 5 LU, bassi -23.9 dB, alti -34.1 dB (dinamica prima 6.3) | 0/2:1 alti -35.9 dB (dinamica prima 4.1)'), 'toni', 'la dinamica di prima non conta');
  assert.strictEqual(m('nessun equilibrio nelle misure: 0/1.6:1 dinamica 5 LU, medi -22 dB'), 'dinamica,toni');
  assert.strictEqual(m('nessun equilibrio nelle misure: 0/1.3:1 un effetto coperto dal fondo (10.7 dB)'), 'effetti');
  assert.deepStrictEqual([m('strumenti, accordi o parametri diversi da quelli approvati (x)'), m('tagli non validi'), m('nessun equilibrio nelle misure: '), m()], ['stile', 'errore', 'errore', 'errore']);
};
const conVideo = spawnSync('ffmpeg', ['-version']).status === 0;
if (conVideo) prove['file vero: immagine identica, un solo audio e non quello di partenza, niente file se qualcosa non va'] = () => {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'prova-suono-')), f = n => path.join(d, n), gira = (...a) => spawnSync('node', [path.join(__dirname, 'suono.js')].concat(a.map(f)), { encoding: 'utf8' });
  try {
    const T = tempi(tipi.slice(0, 4), 0); fs.writeFileSync(f('t.json'), JSON.stringify(T)); let r = null;
    for (let n = 0; n < 4 && !(r && r.status === 0); n++) {   // l immagine decide tonalita e accordi: se con una il suono si ferma si prova la successiva
      execFileSync('ffmpeg', ['-y', '-v', 'error', '-f', 'lavfi', '-i', 'color=c=0x' + (100000 + n * 7919).toString(16).padStart(6, '0') + ':s=54x96:r=30:d=' + T.dur, '-f', 'lavfi', '-i', 'sine=f=3000:d=' + T.dur, '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-c:a', 'aac', f('v.mp4')]);
      fs.writeFileSync(f('u.mp4'), 'vecchio'); r = gira('v.mp4', 't.json', 'u.mp4');
      const es = JSON.parse(fs.readFileSync(f('u.json'), 'utf8')); assert.strictEqual(es.esito, r.status ? 'fermato' : 'ok'); assert.ok(r.status || (es.combinazione && es.tentativi >= 1 && es.tentativi <= 5 && es.correzione.toni.length === 3 && es.volume && [-14, -15, -16, -17, -18].indexOf(es.volume.bersaglio) >= 0 && Math.abs(es.volume.lufs - es.volume.bersaglio) <= 1), JSON.stringify(es)); assert.ok(!r.status || (es.motivi.length && es.motivi[0] !== 'tempo'), JSON.stringify(es));
      if (r.status) assert.ok(!fs.existsSync(f('u.mp4')), 'fermato: il file di prima non resta');
    }
    assert.strictEqual(r.status, 0, r.stderr); assert.ok(/toni -?[\d.]+ -?[\d.]+ -?[\d.]+ \(prima .+ dB\), livelli /.test(r.stdout) && /LUFS \(scala: -14 /.test(r.stdout), r.stdout);
    const md5 = x => execFileSync('ffmpeg', ['-v', 'error', '-i', f(x), '-map', '0:v', '-c', 'copy', '-f', 'md5', '-'], { encoding: 'utf8' });
    assert.strictEqual(md5('u.mp4'), md5('v.mp4'));
    // il fischio a 3 kHz del video di partenza non deve restare
    const db = x => Number(/mean_volume: (-?[\d.]+)/.exec(spawnSync('ffmpeg', ['-i', f(x), '-af', 'bandpass=f=3000:width_type=h:w=20,volumedetect', '-f', 'null', '-'], { encoding: 'utf8' }).stderr)[1]);
    assert.ok(db('v.mp4') - db('u.mp4') > 30, db('v.mp4') + ' ' + db('u.mp4'));
    // il controllo del file finito: il nostro suono passa, con sotto il 25% di altro audio no
    execFileSync('ffmpeg', ['-v', 'error', '-i', f('u.mp4'), '-i', f('v.mp4'), '-filter_complex', '[1:a]volume=0.25[m];[0:a][m]amix=inputs=2:normalize=0[a]', '-map', '0:v', '-map', '[a]', '-c:v', 'copy', '-c:a', 'aac', f('sporco.mp4')]);
    assert.ok(S.uguaglianza(f('u.mp4'), f('u.mp4')) > 0.999); const sp = S.uguaglianza(f('u.mp4'), f('sporco.mp4')); assert.ok(sp < S.SOLO_NOSTRO, 'sporco ' + sp);
    execFileSync('ffmpeg', ['-v', 'error', '-i', f('u.mp4'), '-af', 'apad=pad_dur=0.5', '-vn', f('lungo.wav')]); assert.strictEqual(S.uguaglianza(f('u.mp4'), f('lungo.wav')), 0, 'coda in piu');
    fs.writeFileSync(f('u.mp4'), 'vecchio'); assert.strictEqual(gira('v.mp4', 'manca.json', 'u.mp4').status, 1); assert.ok(!fs.existsSync(f('u.mp4')), 'il file di prima non resta');
    fs.writeFileSync(f('t2.json'), JSON.stringify(Object.assign({}, T, { dur: 19 }))); assert.strictEqual(gira('v.mp4', 't2.json', 'u.mp4').status, 1); assert.ok(!fs.existsSync(f('u.mp4')));
    assert.strictEqual(gira('v.mp4', 't.json', 'v.mp4').status, 2, 'mai sopra il video di partenza'); assert.ok(fs.existsSync(f('v.mp4')));
  } finally { fs.rmSync(d, { recursive: true, force: true }); }
};
// tutte le scene del catalogo, a gruppi di quattro, e i casi poveri di azioni: il suono rientra nei valori approvati oppure si ferma
let rientrati = 0;
const solo = process.argv[2] === '--gruppo' ? 'catalogo ' + Number(process.argv[3]) + ':' : '', gruppi = [];   // --gruppo n: un gruppo solo, lo lancia il giro completo
if (conVideo) {
  for (let i = 0; i < tipi.length; i += 4) gruppi.push([0, 1, 2, 3].map(k => tipi[(i + k) % tipi.length]));
  gruppi.push([], [tipi[0]], [tipi[1], tipi[2]]);
  gruppi.forEach((g, q) => { prove['catalogo ' + q + ': ' + (g.join(', ') || 'nessuna scena')] = () => {
    const d = fs.mkdtempSync(path.join(os.tmpdir(), 'prova-suono-')), T = tempi(g, q % 3);   // reel breve e normale
    try {
      const v = path.join(d, 'v.mp4'), j = path.join(d, 't.json');
      execFileSync('ffmpeg', ['-v', 'error', '-f', 'lavfi', '-i', 'color=c=0x' + (100000 + q * 7919).toString(16).padStart(6, '0') + ':s=54x96:r=30:d=' + T.dur, '-c:v', 'libx264', '-pix_fmt', 'yuv420p', v]);
      fs.writeFileSync(j, JSON.stringify(T));
      const t0 = Date.now(), u = path.join(d, 'u.mp4'); let r = null, no = '';
      try { r = S.crea(v, j, u); } catch (e) { no = e.message; assert.ok(/^nessun equilibrio nelle misure/.test(no), no); }
      console.log('      ' + (r ? JSON.stringify(r) : 'FERMATO ' + no) + ' ' + Math.round((Date.now() - t0) / 1000) + ' s');
      assert.strictEqual(fs.existsSync(u), !!r, 'fermato: nessun file');
      if (r) { const f = S.misura(u); assert.deepStrictEqual(S.fuori(f, r.stacco, r.bersaglio).concat(S.stonati(S.bande(u, f.lufs))), []);   // il file finito sta nei limiti approvati al volume tenuto
        assert.ok(r.bersaglio === S.MISURE.lufs || S.SCALA_VOLUME.indexOf(r.bersaglio) >= 0, 'volume fuori scala'); assert.ok(r.gradini.length === (r.bersaglio === S.MISURE.lufs ? S.SCALA_VOLUME.length : S.SCALA_VOLUME.indexOf(r.bersaglio) + 1), 'si tiene il primo gradino che passa'); rientrati++; }
    } finally { fs.rmSync(d, { recursive: true, force: true }); }
  }; });
} else { console.log('ffmpeg non trovato: prove sul file vero saltate'); if (process.env.CI) process.exit(1); }
prove['almeno un reel del catalogo rientra: i limiti non bloccano tutto'] = () => assert.ok(!conVideo || rientrati > 0);
let ko = 0;
const eCat = n => /^catalogo /.test(n), fai = n => { try { prove[n](); console.log('  ok  ' + n); } catch (e) { ko++; console.log('  KO  ' + n + '\n      ' + e.message); } };
if (solo) { Object.keys(prove).filter(n => n.startsWith(solo)).forEach(fai); console.log('rientrati ' + rientrati); process.exit(ko || !solo ? 1 : 0); }
/** I gruppi del catalogo girano insieme, uno per processore: in fila non stavano nei 14 minuti del workflow. */
const catalogo = () => new Promise(fine => { let q = 0, attivi = 0; const quanti = Math.max(1, Math.min(4, os.cpus().length));
  const via = () => { if (q >= gruppi.length && !attivi) return fine();
    while (attivi < quanti && q < gruppi.length) { const n = q++; attivi++;
      execFile('node', [__filename, '--gruppo', String(n)], { encoding: 'utf8', maxBuffer: 1e8 }, (e, out, err) => { attivi--;
        const m = /^rientrati (\d+)$/m.exec(out || ''); if (e || !m) { ko++; if (!/^  KO  /m.test(out || '')) console.log('  KO  catalogo ' + n + ' interrotto: ' + String(err || e).slice(0, 300)); }
        rientrati += m ? Number(m[1]) : 0; process.stdout.write((out || '').replace(/^rientrati .*\n?/m, '')); via(); }); } }; via(); });
(async () => {
Object.keys(prove).filter(n => !eCat(n) && !/^almeno un reel/.test(n)).forEach(fai);
if (conVideo) await catalogo();
Object.keys(prove).filter(n => /^almeno un reel/.test(n)).forEach(fai);
if (conVideo) console.log('reel del catalogo nei valori approvati: ' + rientrati + ' su ' + Object.keys(prove).filter(n => /^catalogo /.test(n)).length);
console.log(ko ? ko + ' falliti' : 'tutti superati'); process.exit(ko ? 1 : 0);
})();
