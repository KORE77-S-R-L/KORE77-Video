/**
 * Scritta della voce clonata nei video lunghi (scelta di Dino del 27/12/2026): il testo arriva da K-Hub in scritta_ai (vuoto o assente = nessuna scritta).
 *   node lungo/scritta.js metti copione.json tempi.json prog       ultimo strato della pagina, uguale con il montaggio di sempre e con il palco
 *   node lungo/scritta.js controlla copione.json tempi.json video  il video finito la mostra davvero: uscita 1 se no
 *   node lungo/scritta.js --prova
 * Parte con la prima frase clonata e resta 6 secondi in tutto, mai sulle frasi vere di Dino (tempi.json, veri): se ne arriva una, si toglie e riprende dopo.
 */
'use strict';
const fs = require('fs'), path = require('path');
const { spawnSync } = require('child_process');
const TESTO_OK = /^[A-Za-z0-9\u00C0-\u017F][A-Za-z0-9\u00C0-\u017F .,]{2,59}$/, DURA = 6, MINIMO = 5, ARIA = 0.3;
const BOX = { x: 1100, y: 20, w: 760, h: 88 };   // 54 px: si legge anche sul telefono in verticale (un video 16:9 e largo 390 px). In alto a destra: a sinistra c e il capitolo, in basso a destra il cerchio di Dino, i titoli partono da 120
const conAvatar = (T, tt) => {   // 30/12: sopra ogni clip dell avatar la scritta c e sempre, oltre ai 6 secondi iniziali
  if (!Array.isArray(T.avatar) || !T.avatar.length) return tt;
  const p = tt.concat(T.avatar.map(x => (T.frasi || [])[x.n - 1]).filter(Boolean).map(f => [r2(f.start), r2(f.start + f.dur)])).sort((a, b) => a[0] - b[0]), out = [];
  p.forEach(x => { const u = out[out.length - 1]; if (u && x[0] <= u[1] + 0.5) u[1] = Math.max(u[1], x[1]); else out.push(x.slice()); }); return out;
};
const r2 = x => Math.round(x * 100) / 100, esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;');

/** Tratti [da, a] in cui la scritta si vede: 6 secondi in tutto fra le frasi clonate, a partire dalla prima. */
function tratti(T) {
  const fr = T.frasi || [], veri = (Array.isArray(T.veri) ? T.veri : []).map(x => fr[x.n - 1]).filter(Boolean).map(f => [f.start - ARIA, f.start + f.dur + ARIA]).sort((a, b) => a[0] - b[0]);
  const vere = new Set((T.veri || []).map(x => x.n)), prima = fr.findIndex((f, i) => !vere.has(i + 1));
  if (prima < 0) return [];
  let t = fr[prima].start, manca = DURA; const fine = fr[fr.length - 1].start + fr[fr.length - 1].dur, out = [];
  while (manca > 0.01 && t < fine) {
    const dentro = veri.find(v => t >= v[0] && t < v[1]); if (dentro) { t = dentro[1]; continue; }
    const dopo = veri.find(v => v[0] > t), a = Math.min(t + manca, fine, dopo ? dopo[0] : Infinity);
    if (a - t >= 1) { out.push([r2(t), r2(a)]); manca -= a - t; }
    t = a + 0.001;
  }
  return out;
}
function html(testo, tt) {
  return tt.map(([da, a], i) => `<div id="scritta-ai-${i}" class="clip" data-start="${da}" data-duration="${r2(a - da)}" data-track-index="${60 + i}" style="position:absolute;left:auto;right:${1920 - BOX.x - BOX.w}px;top:${BOX.y}px;height:${BOX.h}px;` +
    `line-height:${BOX.h}px;padding:0 22px;white-space:nowrap;font-family:Inter,Montserrat,sans-serif;font-weight:700;font-size:54px;color:#FFFCF5;background:#0B1626;border-radius:10px;z-index:100000;">${esc(testo)}</div>`).join('\n');
}
function metti(cop, T, prog) {
  if (!cop.scritta_ai) return [];
  if (!TESTO_OK.test(cop.scritta_ai)) throw new Error('scritta_ai non valida');
  const f = path.join(prog, 'index.html'), h = fs.readFileSync(f, 'utf8'), tt = conAvatar(T, tratti(T)); if (!tt.length) return [];
  if (h.indexOf('scritta-ai-0') >= 0) throw new Error('scritta gia messa');
  const m = h.match(/<div id="root"[^>]*>/); if (!m) throw new Error('pagina senza root');
  fs.writeFileSync(f, h.replace(m[0], () => m[0] + '\n' + html(cop.scritta_ai, tt))); return tt;
}
/** Il riquadro nel video: fondo scuro e lettere chiare. Quota di punti molto chiari e molto scuri nella fascia di destra, dove il testo c e sempre. */
function vista(px) { let ch = 0, sc = 0; for (const p of px) { if (p > 200) ch++; else if (p < 45) sc++; } return ch / px.length > 0.06 && sc / px.length > 0.4; }
function controlla(cop, T, video) {
  if (!cop.scritta_ai) return [];
  const ko = [], tt = conAvatar(T, tratti(T)), tot = tt.reduce((s, x) => s + x[1] - x[0], 0);
  if (tt.length && tot < MINIMO) ko.push('scritta della voce: solo ' + r2(tot) + ' secondi');
  tt.forEach(([da, a]) => { const w = 300, r = spawnSync(process.env.FFMPEG || 'ffmpeg', ['-nostdin', '-v', 'error', '-ss', String(r2((da + a) / 2)), '-i', video, '-frames:v', '1', '-vf', `crop=${w}:${BOX.h - 16}:${BOX.x + BOX.w - w - 24}:${BOX.y + 8},format=gray`, '-f', 'rawvideo', '-'], { maxBuffer: 1 << 24 });
    if (r.status !== 0 || !r.stdout.length || !vista(r.stdout)) ko.push('scritta della voce non visibile a ' + r2((da + a) / 2) + ' s'); });
  return ko;
}
function prova() {
  const as = require('assert'), os = require('os'), F = (...d) => { let t = 0.8; return d.map(x => { const f = { start: t, dur: x }; t += x + 0.4; return f; }); };
  as.deepStrictEqual(tratti({ frasi: F(4, 4, 4) }), [[0.8, 6.8]]);
  const v1 = tratti({ frasi: F(4, 4, 4), veri: [{ n: 1 }] }); as.strictEqual(v1[0][0], 5.2, 'si apre con Dino: parte con la prima frase clonata');
  const v2 = tratti({ frasi: F(2, 4, 8), veri: [{ n: 2 }] }); as.strictEqual(v2.length, 2, 'una frase vera in mezzo: si toglie e riprende'); as.ok(v2[0][1] <= 3.2 - ARIA + 0.01 && v2[1][0] >= 7.2 + ARIA - 0.01); as.ok(Math.abs(v2.reduce((s, x) => s + x[1] - x[0], 0) - DURA) < 0.05);
  as.deepStrictEqual(tratti({ frasi: F(3), veri: [{ n: 1 }] }), [], 'solo voce vera: nessuna scritta');
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'scritta-')), T = { frasi: F(4, 4) }, base = '<body><div id="root" data-x="1">\n<p>x</p></div></body>', leggi = () => fs.readFileSync(path.join(d, 'index.html'), 'utf8');
  fs.writeFileSync(path.join(d, 'index.html'), base); metti({}, T, d); as.strictEqual(leggi(), base, 'senza testo la pagina non cambia');
  metti({ scritta_ai: 'Voce generata con AI' }, T, d); as.ok(/id="scritta-ai-0" class="clip" data-start="0.8" data-duration="6"/.test(leggi()) && /Voce generata con AI<\/div>/.test(leggi()));
  as.throws(() => metti({ scritta_ai: 'Voce generata con AI' }, T, d), /gia messa/); as.throws(() => metti({ scritta_ai: '<b>x</b>' }, T, d), /non valida/);
  // rosso: un video senza la scritta si ferma, con la scritta passa
  const ff = (f, vf) => { const r = spawnSync(process.env.FFMPEG || 'ffmpeg', ['-nostdin', '-v', 'error', '-y', '-f', 'lavfi', '-i', 'color=c=0x2C3B4A:s=1920x1080:r=10:d=8', '-vf', vf, '-pix_fmt', 'yuv420p', path.join(d, f)]); as.strictEqual(r.status, 0, String(r.stderr)); return path.join(d, f); };
  const cop = { scritta_ai: 'Voce generata con AI' }, font = path.join(__dirname, '..', 'video', 'font', 'Inter-Bold.otf'); fs.copyFileSync(font, path.join(d, 'f.otf')); const qui = process.cwd(); process.chdir(d);
  const con = ff('con.mp4', `drawtext=fontfile=f.otf:text='Voce generata con AI':x=w-tw-82:y=42:fontsize=54:fontcolor=0xFFFCF5:box=1:boxcolor=0x0B1626:boxborderw=22`), senza = ff('senza.mp4', 'null'), chiaro = ff('chiaro.mp4', 'drawbox=c=white:t=fill'); process.chdir(qui);
  as.deepStrictEqual(controlla(cop, T, con), []); as.strictEqual(controlla(cop, T, senza).length, 1); as.strictEqual(controlla(cop, T, chiaro).length, 1); as.deepStrictEqual(controlla({}, T, senza), []);
  as.strictEqual(controlla(cop, { frasi: F(2) }, con).length, 1, 'meno di 5 secondi');
  fs.rmSync(d, { recursive: true, force: true }); console.log('scritta: prova passata');
}
if (require.main === module) {
  const [c, copF, temF, dove] = process.argv.slice(2), jl = f => JSON.parse(fs.readFileSync(f, 'utf8'));
  if (c === '--prova') prova();
  else if (c === 'metti') console.log('scritta della voce: ' + (metti(jl(copF), jl(temF), dove).map(x => x.join('-')).join(', ') || 'nessuna'));
  else if (c === 'controlla') { const ko = controlla(jl(copF), jl(temF), dove); ko.forEach(k => console.log('DIFETTO: ' + k)); process.exit(ko.length ? 1 : 0); }
  else { console.error('uso: metti | controlla | --prova'); process.exit(2); }
}
module.exports = { TESTO_OK, tratti, conAvatar, metti, controlla };
