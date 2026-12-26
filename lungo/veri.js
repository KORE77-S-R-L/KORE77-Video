/**
 * Frasi vere di Dino nei video lunghi (27/12). K-Hub le sceglie e le mette nella scena:
 *   veri: [ { frase: indice in scena.frasi, id, testo, fonte, durata } ]
 * Il file arriva cifrato fuori da questo repository e si apre solo nel lavoro, in veri/<id>.mp4 accanto al copione: mai in un commit.
 * REGOLA: la ripresa si mostra solo se l audio di quella frase e davvero il suo (tempi.json, veri: [{ n: frase da 1, id, sha256 del file da cui
 * viene l audio }], scritto da lungo/estratti.js) e la durata torna. Se no resta la scena con la voce: mai il volto di Dino sulla voce ricreata. I motivi vanno in ripieghi.json.
 */
'use strict';
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { execFileSync } = require('child_process');
const SCARTO = 0.12;   // secondi fra la ripresa e la frase nel mix: oltre, l audio non e quello della ripresa

/** Durata, misure e presenza dell audio di una ripresa leggibile fino in fondo; null se rotta. */
function leggi(f) {
  try {
    const j = JSON.parse(execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'stream=codec_type,width,height,duration', '-of', 'json', f], { encoding: 'utf8' }));
    const v = j.streams.find(s => s.codec_type === 'video'), a = j.streams.find(s => s.codec_type === 'audio');
    execFileSync('ffmpeg', ['-nostdin', '-v', 'error', '-xerror', '-i', f, '-f', 'null', '-'], { stdio: 'pipe' });
    return v && a && Number(v.duration) > 0 ? { d: Number(v.duration), w: v.width, h: v.height } : null;
  } catch (e) { return null; }
}
/** Frase vera come le altre a schermo e nei sottotitoli: maiuscola all inizio, un segno alla fine. Le parole non cambiano. */
function frase(s) { const x = String(s || '').trim(), m = x.charAt(0).toUpperCase() + x.slice(1); return /[.?!]$/.test(m) ? m : m.replace(/[,;:]$/, '') + '.'; }
/** Riprese da mostrare: { ok: [{ n, scena, f, e, file, d }], ripieghi: [{ scena, tipo, motivo }] }. */
function scegli(cop, T, cartella) {
  const ok = [], ripieghi = [], audio = {}, visti = {};
  (Array.isArray(T.veri) ? T.veri : []).forEach(x => { if (x && x.n) audio[x.n] = x; });
  let nf = 0;
  cop.scene.forEach((s, i) => {
    const base = nf; nf += (s.frasi || []).length;
    (Array.isArray(s.veri) ? s.veri : []).forEach(e => {
      const no = motivo => ripieghi.push({ scena: i + 1, tipo: 'ripresa di Dino', motivo });
      const k = e && Number(e.frase), id = String(e && e.id || '');
      if (!/^[A-Za-z0-9_-]{1,20}$/.test(id) || !(k === Math.floor(k) && k >= 0 && k < (s.frasi || []).length) || !e.testo || !e.fonte) return no('dati della frase non validi');
      const n = base + k + 1, f = T.frasi[n - 1], file = path.join(cartella, id + '.mp4');
      if (visti[id] || visti['n' + n]) return no(id + ': ripetuta');
      if (!audio[n] || audio[n].id !== id) return no(id + ': la frase ha la voce, la ripresa non si mostra');
      const m = fs.existsSync(file) ? leggi(file) : null;
      if (!m) return no(id + ': ripresa assente o non leggibile');
      if (crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex') !== audio[n].sha256) return no(id + ': ripresa diversa da quella dell audio');
      if (m.w < 960 || m.h < 1080) return no(`${id}: ripresa di ${m.w}x${m.h}, serve almeno 960x1080`);
      if (Math.abs(m.d - f.dur) > SCARTO) return no(`${id}: ripresa di ${m.d.toFixed(2)} s per una frase di ${f.dur.toFixed(2)} s`);
      visti[id] = visti['n' + n] = true;
      ok.push({ n, scena: i + 1, f, e, file, d: Math.min(m.d, f.dur) });
    });
  });
  return { ok, ripieghi };
}
/** Uno strato sopra tutto, a taglio netto: Dino a sinistra, la frase e la fonte a destra. La scena sotto non cambia. */
function disegna(x, o) {
  const { C, W, H, esc, corpo, el, tl, assets } = o, r2 = v => Math.round(v * 100) / 100, id = 'dv' + x.n, t = x.f.start;
  fs.copyFileSync(x.file, path.join(assets, id + '.mp4'));
  const testo = frase(x.e.testo), v = String(x.e.fonte).indexOf(','), nome = v > 0 ? x.e.fonte.slice(0, v) : x.e.fonte;
  const resto = v > 0 ? x.e.fonte.slice(v + 1).trim() : '', dove = resto.charAt(0).toUpperCase() + resto.slice(1), L = W / 2;
  el.push(`<div id="${id}" class="clip sc" data-start="${r2(t)}" data-duration="${r2(x.d)}" data-track-index="40" style="z-index:95;background:${C.fondo};">` +
    `<div class="ab" style="left:${L}px;top:0;width:${L}px;height:${H}px;display:flex;flex-direction:column;justify-content:center;padding:0 110px 60px 100px;">` +
    `<div class="h2" id="${id}-t" style="font-size:${corpo(testo, 64, 44, 60)}px;line-height:1.2;">${esc(testo)}</div>` +
    `<div id="${id}-r" style="width:120px;height:5px;margin:52px 0 30px;background:${C.oro};transform-origin:0 50%;"></div>` +
    `<div style="font-family:Montserrat, sans-serif;font-weight:700;font-size:34px;color:${C.avorio};">${esc(nome)}</div>` +
    (dove ? `<div class="txt" style="font-size:30px;margin-top:8px;">${esc(dove)}</div>` : '') + '</div></div>');
  // muta: l audio vero e gia nel mix; elemento a se, come le clip della libreria
  el.push(`<video id="${id}-v" class="clip" src="assets/${id}.mp4" muted playsinline data-start="${r2(t)}" data-duration="${r2(x.d)}" data-media-start="0" data-track-index="41" style="position:absolute;left:0;top:0;width:${L}px;height:${H}px;object-fit:cover;z-index:96;"></video>`);
  tl.push(`tl.fromTo("#${id}-t", { opacity: 0, y: 18 }, { opacity: 1, y: 0, duration: 0.4, ease: "power3.out" }, ${r2(t + 0.05)});`);
  tl.push(`tl.fromTo("#${id}-r", { scaleX: 0 }, { scaleX: 1, duration: 0.5, ease: "power3.out" }, ${r2(t + 0.25)});`);
}
module.exports = { scegli, disegna, leggi, frase, SCARTO };
// node lungo/veri.js tutte copione tempi cartella scelta.json: uscita 0 solo se ogni frase con l audio vero ha la sua ripresa
if (require.main === module && process.argv[2] === 'tutte') {
  const [cop, T] = process.argv.slice(3, 5).map(f => JSON.parse(fs.readFileSync(f, 'utf8'))), x = scegli(cop, T, process.argv[5]), voluti = (T.veri || []).length, bene = voluti > 0 && x.ok.length === voluti, no = {};
  if (!bene) (T.veri || []).forEach(e => { no[e.id] = (x.ripieghi.filter(r => r.motivo.indexOf(e.id + ':') === 0)[0] || { motivo: e.id + ': esce con le altre, tutte o nessuna' }).motivo.slice(e.id.length + 2); });
  fs.writeFileSync(process.argv[6], JSON.stringify({ veri: bene, no })); process.exit(bene ? 0 : 1);
}
