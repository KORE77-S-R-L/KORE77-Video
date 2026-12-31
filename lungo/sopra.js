/**
 * Riprese sopra la scheda (28/12, da vere2.js di Sito lento): il video delle schede e gia fatto e muto, qui i pezzi della regia lo coprono ai tempi
 * veri della voce, con lo stesso colore per tutti. Lavora solo se nei dati c e la regia; la durata e i fotogrammi del video non cambiano.
 *   node lungo/sopra.js monta <scheda.mp4> <copione.json> <tempi.json> <regia.json> <cartella delle clip> <uscita.mp4> <pezzi-finali.json> [motivi]
 *   node lungo/sopra.js --prova
 * Taglio netto fra due pezzi, dissolvenza di 6 fotogrammi con la scheda, spostata dove la scheda e ferma, o taglio netto se non lo e mai (lungo/bordi.js). La scritta della voce
 * clonata si disegna qui, sopra i pezzi: con la regia la pagina non la mette. Una regola che non torna sui tempi veri ferma il video, con il motivo.
 */
'use strict';
const fs = require('fs'), path = require('path'), os = require('os');
// ffmpeg 6 (GitHub) legge il filtro da file con -filter_complex_script, dal 7 con -/filter_complex
const FC = Number((/version n?(\d+)/.exec(String(require('child_process').spawnSync(process.env.FFMPEG || 'ffmpeg', ['-version']).stdout)) || [0, 7])[1]) < 7 ? '-filter_complex_script' : '-/filter_complex';
const { ff, sonda, misura } = require('./riprese.js');
const { FPS, X, MIN_SCHEDA, SCENE_3D, controlla, colloca, regole } = require('./pezzi.js');
const B = require('./bordi.js'), SC = require('./scritta.js');
const LUCE = 80, GAMMA = [1.02, 1.4], GAMMA_3D = 1.18;   // le riprese scure si schiariscono fino a qui; sotto resta il controllo della luce di bordi.js

/** Gamma che porta la luce media verso LUCE, senza mai scurire. */
function gamma(luce, tipo) { const g = luce > 0 && luce < LUCE ? Math.log(luce / 255) / Math.log(LUCE / 255) : 1; return Math.round(Math.min(tipo === '3d' ? GAMMA_3D : GAMMA[1], Math.max(GAMMA[0], g)) * 100) / 100; }
/** Dominante di una ripresa: [u, v] da aggiungere perche i grigi tornino grigi. Conta solo i punti quasi grigi di luce media: un prato o un muro rosso non sono una dominante.
 *  Mediana, non media; se i grigi sono pochi non si tocca niente. Si toglie una parte (TINTA.parte), con un tetto, piu basso sulle tinte calde: lampade, legno e cartone restano caldi. */
const TINTA = { parte: 0.6, tetto: 4, caldo: 2, vicino: 20, quota: 0.2, w: 64, h: 36 };
function tinta(b) {
  const n = TINTA.w * TINTA.h, q = Math.floor(b.length / (n * 3)), U = [], V = [];
  for (let k = 0; k < q; k++) for (let i = 0, o = k * n * 3; i < n; i++) { const y = b[o + i], u = b[o + n + i] - 128, v = b[o + 2 * n + i] - 128; if (y >= 50 && y <= 210 && Math.hypot(u, v) <= TINTA.vicino) { U.push(u); V.push(v); } }
  if (!q || U.length < n * q * TINTA.quota) return [0, 0];
  const m = a => a.sort((x, y) => x - y)[a.length >> 1], g = (x, giu, su) => Math.max(-giu, Math.min(su, Math.round(-x * TINTA.parte))) || 0; return [g(m(U), TINTA.tetto, TINTA.caldo), g(m(V), TINTA.caldo, TINTA.tetto)];
}
const quadretti = (f, d) => require('child_process').execFileSync(process.env.FFMPEG || 'ffmpeg', ['-v', 'error', '-t', String(d), '-i', f, '-vf', `fps=2,scale=${TINTA.w}:${TINTA.h}:flags=area,format=yuv444p`, '-f', 'rawvideo', '-'], { maxBuffer: 1 << 26 });
/** Colore di un pezzo. Le scene 3D nostre nascono gia poco sature e con la grana: stessa dominante calda delle riprese, senza togliere altro colore, e poca luce in piu, che i neri restino neri. */
/** La tinta si toglie come il bilanciamento del bianco: un guadagno per canale, tarato sul grigio medio (120). I neri restano neri. */
const bil = p => { const [u, v] = p.tinta || [0, 0], k = x => Math.round((1 + x / 120) * 1000) / 1000; return u || v ? `colorchannelmixer=rr=${k(1.57 * v)}:gg=${k(-0.19 * u - 0.47 * v)}:bb=${k(1.86 * u)},` : ''; };
const tono = p => bil(p) + (p.tipo === '3d' ? `eq=gamma=${p.gamma}` : `eq=saturation=0.82:contrast=1.03:gamma=${p.gamma}`) + ',colorbalance=rm=0.02:bm=-0.02,';
/** Catena di ffmpeg: P in fotogrammi con gamma, scritta e tratti facoltativi. */
function catena(P, scritta, tt) {
  let g = `[0:v]fps=${FPS},format=yuv420p[b0];`;
  P.forEach((p, i) => {
    const n = p.f1 - p.f0, su = i && P[i - 1].f1 === p.f0, giu = P[i + 1] && P[i + 1].f0 === p.f1, e = [];
    if (!su && p.f0 > 0 && !p.n0) e.push(`fade=t=in:s=0:n=${X}:alpha=1`); if (!giu && !p.n1) e.push(`fade=t=out:s=${n - X}:n=${X}:alpha=1`);
    g += `[${i + 1}:v]fps=${FPS},scale=1920:1080:force_original_aspect_ratio=increase:flags=lanczos,crop=1920:1080,trim=end_frame=${n},setpts=PTS-STARTPTS,${tono(p)}` +
      `format=yuva420p${e.length ? ',' + e.join(',') : ''},setpts=PTS+${p.f0}/${FPS}/TB[p${i}];[b${i}][p${i}]overlay=eof_action=pass:format=auto[b${i + 1}];`;
  });
  // stesse misure della scritta nella pagina (lungo/scritta.js): 54 px, in alto a destra
  const s = scritta ? tt.map(([a, b]) => `drawtext=fontfile=f.otf:text='${scritta}':x=w-tw-82:y=42:fontsize=54:fontcolor=0xFFFCF5:box=1:boxcolor=0x0B1626:boxborderw=22:enable='between(t,${a},${b})',`).join('') : '';
  return g + `[b${P.length}]${s}format=yuv420p[v]`;
}
/** Monta; torna { ko, pezzi, quota }. Con ko non scrive il video. */
function monta(schedaF, cop, T, regia, dir, out) {
  let ko = controlla(regia, cop); if (ko.length) return { ko };
  const c = colloca(regia, cop, T); if (c.ko.length) return { ko: c.ko };
  const P = c.pezzi, base = B.leggi(schedaF);
  // le schermate stanno gia nella pagina, con i bordi di prima: dove una tocca una ripresa e taglio netto e il bordo non si sposta (se no si vedeva la scheda per un attimo)
  const S = require('./schermi.js').colloca(regia, cop, T, P).ok;
  const mosse = B.assesta(P, base, Math.round(MIN_SCHEDA * FPS), T.scene.slice(1).map(x => Math.round(x.start * FPS)).concat(...S.map(x => [Math.round(x.a * FPS), Math.round(x.b * FPS)]))); if (mosse.length) console.log('bordi spostati dove la scheda e ferma (fotogrammi): ' + mosse.join(', '));
  const r = regole(P, T, regia.regole, S); ko = r.ko; if (ko.length) return { ko, pezzi: P };
  for (const p of P) {
    p.file = path.resolve(dir, p.n + '.mp4'); const n = p.f1 - p.f0;
    try { const s = sonda(p.file); if (s.w < 1920 || s.h < 1080) ko.push(`${p.n} piccola, ${s.w}x${s.h}`); if (s.d * FPS < n - 1) ko.push(`${p.n} corta: servono ${(n / FPS).toFixed(1)} s, ne ha ${s.d.toFixed(1)}`); p.gamma = gamma(misura(p.file, 0, Math.min(s.d, n / FPS)).luce, p.tipo); if (p.tipo !== '3d') try { p.tinta = tinta(quadretti(p.file, n / FPS)); } catch (e) { p.tinta = [0, 0]; } } catch (e) { ko.push(`${p.n}: ${e.message}`); }
  }
  if (ko.length) return { ko, pezzi: P };
  const scritta = String(cop.scritta_ai || ''); if (scritta && !SC.TESTO_OK.test(scritta)) return { ko: ['scritta_ai non valida'] };
  const W = fs.mkdtempSync(path.join(os.tmpdir(), 'sopra-')), qui = process.cwd(), sch = path.resolve(schedaF), fuori = path.resolve(out);
  try {
    fs.copyFileSync(path.join(__dirname, '..', 'video', 'font', 'Inter-Bold.otf'), path.join(W, 'f.otf')); fs.writeFileSync(path.join(W, 'g.txt'), catena(P, scritta, scritta ? SC.conAvatar(T, SC.tratti(T)) : [])); process.chdir(W);   // il filtro in un file: con 40 pezzi supera la riga di comando di Windows
    ff(['-i', sch].concat(...P.map(p => ['-i', p.file]), [FC, 'g.txt', '-map', '[v]', '-an', '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '15', '-map_metadata', '-1', '-movflags', '+faststart', fuori]));
  } finally { process.chdir(qui); fs.rmSync(W, { recursive: true, force: true }); }
  P.forEach(p => { delete p.file; }); return { ko, pezzi: P, quota: r.quota };
}
module.exports = { monta, gamma, catena, tinta, bil };

function prova() {
  const as = require('assert'), d = fs.mkdtempSync(path.join(os.tmpdir(), 'sp-')), F = (n, a) => Array.from({ length: n }, (_, i) => `Frase finta numero ${a + i} sul magazzino.`);
  as.strictEqual(gamma(120), 1.02); as.strictEqual(gamma(10), 1.4); as.ok(gamma(60) > 1.1 && gamma(60) < 1.4); as.strictEqual(gamma(10, '3d'), 1.18); as.strictEqual(gamma(120, '3d'), 1.02);
  // dominante: grigio azzurrato corretto in parte e con il tetto, grigio neutro e prato lasciati stare
  const N0 = TINTA.w * TINTA.h, tinto = (u, v, y = 120) => Buffer.concat([Buffer.alloc(N0, y), Buffer.alloc(N0, 128 + u), Buffer.alloc(N0, 128 + v)]);
  as.deepStrictEqual([tinta(tinto(5, -5)), tinta(tinto(15, -12)), tinta(tinto(0, 0)), tinta(tinto(-30, -25)), tinta(tinto(8, 0, 20)), tinta(Buffer.alloc(0))], [[-3, 3], [-4, 4], [0, 0], [0, 0], [0, 0], [0, 0]]); as.deepStrictEqual(tinta(tinto(-15, 12)), [2, -2]);
  { const q = bil({ tinta: [-4, 4] }), y = ff(['-f', 'lavfi', '-i', 'color=c=0x707884:s=64x36:d=1', '-vf', q + 'format=yuv444p', '-frames:v', '1', '-f', 'rawvideo', '-'], true), n = ff(['-f', 'lavfi', '-i', 'color=c=0x000000:s=64x36:d=1', '-vf', q + 'format=yuv444p', '-frames:v', '1', '-f', 'rawvideo', '-'], true); as.ok(Math.abs(y[N0] - 128) <= 2 && Math.abs(y[2 * N0] - 128) <= 2, 'azzurro tolto da ffmpeg: ' + [y[N0], y[2 * N0]]); as.deepStrictEqual([n[N0], n[2 * N0]], [128, 128], 'nero fermo'); }
  as.strictEqual(tono({ tipo: 'ripresa', gamma: 1, tinta: [-3, 3] }), 'colorchannelmixer=rr=1.039:gg=0.993:bb=0.954,' + tono({ tipo: 'ripresa', gamma: 1 })); as.strictEqual(tono({ tipo: 'ripresa', gamma: 1, tinta: [0, 0] }), tono({ tipo: 'ripresa', gamma: 1 }));
  as.ok(/saturation/.test(tono({ tipo: 'ripresa', gamma: 1 })) && !/saturation/.test(tono({ tipo: '3d', gamma: 1 })));
  const cop = { scritta_ai: 'Voce generata con AI', scene: [{ tipo: 'titolo', frasi: F(3, 1) }, { tipo: 'elenco', frasi: F(5, 4) }] }, frasi = Array.from({ length: 8 }, (_, i) => ({ start: 0.6 + i * 2, dur: 1.7 })), T = { dur: 18, scene: [{ start: 0, dur: 6.6 }, { start: 6.6, dur: 11.4 }], frasi };
  const u = 'color=c=0x20303F:s=1920x1080:r=30:d=18';
  // la scheda cambia proprio dove entra la terza ripresa (frase 5, 8,6 s): il bordo si deve spostare
  ff(['-f', 'lavfi', '-i', u, '-vf', "drawbox=x=200:y=300:w=900:h=400:c=0xF5EDDA:t=fill,drawbox=x=200:y=760:w=900:h=200:c=0xC9A962:t=fill:enable='gte(t,8.62)'", '-c:v', 'libx264', '-preset', 'ultrafast', path.join(d, 's.mp4')]);
  const clip = [1, 2, 3, 4, 5]; clip.forEach(i => ff(['-f', 'lavfi', '-i', `testsrc2=s=1920x1080:r=30:d=4.5`, '-vf', `hue=h=${i * 60}`, '-c:v', 'libx264', '-preset', 'ultrafast', '-pix_fmt', 'yuv420p', path.join(d, `R${i}.mp4`)]));
  const Z = (n, f) => ({ n: 'R' + n, tipo: 'ripresa', da: [f], fino: [f], clip: { id: String(10 + n), url: 'https://cdn.pixabay.com/v/' + n + '.mp4', visto: [1, 5.4] } }), regia = { v: 1, pezzi: [Z(1, 1), Z(2, 2), Z(3, 5), Z(4, 6), Z(5, 8)] };
  const e = monta(path.join(d, 's.mp4'), cop, T, regia, d, path.join(d, 'f.mp4')); as.deepStrictEqual(e.ko, []); as.ok(e.quota >= 0.45);
  as.strictEqual(e.pezzi[0].f1, e.pezzi[1].f0); as.ok(e.pezzi[2].f0 !== 258, 'bordo della terza spostato');
  const s = B.leggi(path.join(d, 's.mp4')), f = B.leggi(path.join(d, 'f.mp4')); as.strictEqual(f.length, s.length, 'stessi fotogrammi'); as.deepStrictEqual(B.difetti(f, s, e.pezzi), []);
  as.deepStrictEqual(SC.controlla(cop, T, path.join(d, 'f.mp4')), [], 'la scritta sta sopra le riprese');
  // una scena 3D nostra fra le riprese: stesso montaggio, e la luce passa il controllo dei bordi
  const k = SCENE_3D[0]; ff(['-t', '4.4', '-i', path.join(__dirname, 'scene-3d', k.file), '-c:v', 'libx264', '-preset', 'ultrafast', path.join(d, 'R6.mp4')]);
  const m3 = { v: 1, pezzi: regia.pezzi.concat([{ n: 'R6', tipo: '3d', da: [7], fino: [7], clip: { id: k.id, visto: [0, 4.4] } }]) }, e3 = monta(path.join(d, 's.mp4'), cop, T, m3, d, path.join(d, 't.mp4')); as.deepStrictEqual(e3.ko, []); as.ok(e3.pezzi.some(p => p.tipo === '3d' && p.gamma <= GAMMA_3D));
  as.deepStrictEqual(B.difetti(B.leggi(path.join(d, 't.mp4')), s, e3.pezzi), [], 'con la scena 3D');
  // scritta non chiesta: nessun disegno in piu, e il controllo passa
  as.ok(!/drawtext/.test(catena(e.pezzi, '', [])) && /drawtext/.test(catena(e.pezzi, 'x', [[0, 6]]))); const senza = Object.assign({}, cop); delete senza.scritta_ai;
  as.deepStrictEqual(monta(path.join(d, 's.mp4'), senza, T, regia, d, path.join(d, 'q.mp4')).ko, []); as.deepStrictEqual(SC.controlla(senza, T, path.join(d, 'q.mp4')), []); as.ok(SC.controlla(cop, T, path.join(d, 'q.mp4')).length, 'nel video non c e');
  // sbagliate di proposito
  const no = (g, re, x) => { fs.rmSync(path.join(d, 'n.mp4'), { force: true }); const k = monta(path.join(d, 's.mp4'), cop, T, g, x || d, path.join(d, 'n.mp4')); as.ok(re.test(k.ko.join()) && !fs.existsSync(path.join(d, 'n.mp4')), re + ': ' + k.ko.join()); };
  no({ v: 1, pezzi: regia.pezzi.slice(0, 3) }, /3 riprese diverse/); no(regia, /R1: clip non leggibile/, os.tmpdir()); no({ v: 1, pezzi: [] }, /regia non valida/);
  const g = JSON.parse(JSON.stringify(regia)); g.pezzi[1].clip.id = '11'; no(g, /due volte/);
  fs.rmSync(d, { recursive: true, force: true }); console.log('prova delle riprese sopra la scheda: ok');
}
if (require.main === module) {
  const [c, s, cf, tf, rf, dir, out, pf, m] = process.argv.slice(2), jl = f => JSON.parse(fs.readFileSync(f, 'utf8'));
  if (c === '--prova') prova();
  else if (c === 'monta' && pf) {
    let e; try { e = monta(s, jl(cf), jl(tf), jl(rf), dir, out); } catch (x) { e = { ko: ['riprese non montate: ' + String(x.message).split('\n')[0].slice(0, 160)] }; }
    if (e.ko.length) { if (m) { fs.mkdirSync(path.dirname(m), { recursive: true }); fs.writeFileSync(m, e.ko.slice(0, 20).map(x => 'regia: ' + x + '\n').join('')); } console.error('LE RIPRESE NON PASSANO:\n- ' + e.ko.join('\n- ')); process.exit(1); }
    fs.writeFileSync(pf, JSON.stringify(e.pezzi)); console.log(`riprese sopra la scheda: ${e.pezzi.length}, ${Math.round(e.quota * 100)}% del video`);
  } else { console.error('uso: monta <scheda> <copione> <tempi> <regia> <clip> <uscita> <pezzi> [motivi] | --prova'); process.exit(2); }
}
