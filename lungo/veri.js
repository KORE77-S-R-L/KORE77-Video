/**
 * Frasi vere di Dino nei video lunghi (27/12). K-Hub le sceglie e le mette nella scena:
 *   veri: [ { frase: indice in scena.frasi, id, testo, fonte, durata } ]
 * Il file arriva cifrato fuori da questo repository e si apre solo nel lavoro, in veri/<id>.mp4 accanto al copione: mai in un commit.
 * REGOLA: la ripresa si mostra solo se l audio di quella frase e davvero il suo (tempi.json, veri: [numeri di frase da 1]) e la
 * durata torna. Se no resta la scena con la voce: mai il volto di Dino sulla voce ricreata. I motivi vanno in ripieghi.json.
 */
'use strict';
const fs = require('fs');
const path = require('path');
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
/** Riprese da mostrare: { ok: [{ n, scena, f, e, file, d }], ripieghi: [{ scena, tipo, motivo }] }. */
function scegli(cop, T, cartella) {
  const ok = [], ripieghi = [], audio = Array.isArray(T.veri) ? T.veri.map(Number) : [], visti = {};
  let nf = 0;
  cop.scene.forEach((s, i) => {
    const base = nf; nf += (s.frasi || []).length;
    (Array.isArray(s.veri) ? s.veri : []).forEach(e => {
      const no = motivo => ripieghi.push({ scena: i + 1, tipo: 'ripresa di Dino', motivo });
      const k = e && Number(e.frase), id = String(e && e.id || '');
      if (!/^[A-Za-z0-9_-]{1,20}$/.test(id) || !(k === Math.floor(k) && k >= 0 && k < (s.frasi || []).length) || !e.testo || !e.fonte) return no('dati della frase non validi');
      const n = base + k + 1, f = T.frasi[n - 1], file = path.join(cartella, id + '.mp4');
      if (visti[id] || visti['n' + n]) return no(id + ': ripetuta');
      if (audio.indexOf(n) < 0) return no(id + ': la frase ha la voce, la ripresa non si mostra');
      const m = fs.existsSync(file) ? leggi(file) : null;
      if (!m) return no(id + ': ripresa assente o non leggibile');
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
  const testo = String(x.e.testo).trim(), frase = testo.charAt(0).toUpperCase() + testo.slice(1), v = String(x.e.fonte).indexOf(','), nome = v > 0 ? x.e.fonte.slice(0, v) : x.e.fonte;
  const resto = v > 0 ? x.e.fonte.slice(v + 1).trim() : '', dove = resto.charAt(0).toUpperCase() + resto.slice(1), L = W / 2;
  el.push(`<div id="${id}" class="clip sc" data-start="${r2(t)}" data-duration="${r2(x.d)}" data-track-index="40" style="z-index:95;background:${C.fondo};">` +
    `<div class="ab" style="left:${L}px;top:0;width:${L}px;height:${H}px;display:flex;flex-direction:column;justify-content:center;padding:0 110px 60px 100px;">` +
    `<div class="h2" id="${id}-t" style="font-size:${corpo(frase, 64, 44, 60)}px;line-height:1.2;">${esc(frase)}</div>` +
    `<div id="${id}-r" style="width:120px;height:5px;margin:52px 0 30px;background:${C.oro};transform-origin:0 50%;"></div>` +
    `<div style="font-family:Montserrat, sans-serif;font-weight:700;font-size:34px;color:${C.avorio};">${esc(nome)}</div>` +
    (dove ? `<div class="txt" style="font-size:30px;margin-top:8px;">${esc(dove)}</div>` : '') + '</div></div>');
  // muta: l audio vero e gia nel mix; elemento a se, come le clip della libreria
  el.push(`<video id="${id}-v" class="clip" src="assets/${id}.mp4" muted playsinline data-start="${r2(t)}" data-duration="${r2(x.d)}" data-media-start="0" data-track-index="41" style="position:absolute;left:0;top:0;width:${L}px;height:${H}px;object-fit:cover;z-index:96;"></video>`);
  tl.push(`tl.fromTo("#${id}-t", { opacity: 0, y: 18 }, { opacity: 1, y: 0, duration: 0.4, ease: "power3.out" }, ${r2(t + 0.05)});`);
  tl.push(`tl.fromTo("#${id}-r", { scaleX: 0 }, { scaleX: 1, duration: 0.5, ease: "power3.out" }, ${r2(t + 0.25)});`);
}
module.exports = { scegli, disegna, leggi, SCARTO };
