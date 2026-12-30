/**
 * Frasi vere di Dino nei video lunghi (27/12). K-Hub le sceglie e le mette nella scena:
 *   veri: [ { frase: indice in scena.frasi, id, testo, durata } ]
 * La fonte dell intervista non arriva mai qui (28/12): che sia vera e completa lo controlla K-Hub prima di mandare la frase (_ylgEstrMontaggio_).
 * Il file arriva cifrato fuori da questo repository e si apre solo nel lavoro, in veri/<id>.mp4 accanto al copione: mai in un commit.
 * REGOLA: la ripresa si mostra solo se l audio di quella frase e davvero il suo (tempi.json, veri: [{ n: frase da 1, id, sha256 del file da cui
 * viene l audio }], scritto da lungo/estratti.js) e la durata torna. Se no resta la scena con la voce: mai il volto di Dino sulla voce ricreata. I motivi vanno in ripieghi.json.
 */
'use strict';
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { execFileSync } = require('child_process');
const RIPRESA = { w: 800, h: 900 };   // misura delle riprese ritagliate da K-Hub, e la minima accettata
// il volto nel video, senza il bordo (x, y, d), e il quadrato della ripresa che ci finisce dentro (dx, dy, lato): testa e cuffie intere, senza la parete di legno
const CERCHIO = { x: 1556, y: 797, d: 232, bordo: 9, dx: 70, dy: 60, lato: 620 };
const AVATAR = { w: 512, h: 512, dx: 0, dy: 0, lato: 512 };   // clip dell avatar (avatar/nel-video.js, 30/12): gia ritagliata sul volto, limiti suoi in avatar/limiti.json
const STRINGI = 0.83;   // quanto si stringe a sinistra l immagine sotto: tutta la libreria finisce prima del cerchio (misurato su ogni tipo, prova-cerchio.js)
const TRACCE = 0.04;   // secondi fra l inizio dell immagine e quello del suono nella ripresa: oltre, le labbra sono fuori
const SCARTO = 0.12;   // secondi fra la ripresa e la frase nel mix: oltre, l audio non e quello della ripresa

/** Durata, misure e presenza dell audio di una ripresa leggibile fino in fondo; null se rotta. */
function leggi(f) {
  try {
    const j = JSON.parse(execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'stream=codec_type,width,height,duration,start_time', '-of', 'json', f], { encoding: 'utf8' }));
    const v = j.streams.find(s => s.codec_type === 'video'), a = j.streams.find(s => s.codec_type === 'audio');
    execFileSync('ffmpeg', ['-nostdin', '-v', 'error', '-xerror', '-i', f, '-f', 'null', '-'], { stdio: 'pipe' });
    return v && a && Number(v.duration) > 0 ? { d: Number(v.duration), w: v.width, h: v.height, sfasa: Math.abs((Number(v.start_time) || 0) - (Number(a.start_time) || 0)) } : null;
  } catch (e) { return null; }
}
/** Frase vera come le altre a schermo e nei sottotitoli: maiuscola all inizio, un segno alla fine. Le parole non cambiano. */
function frase(s) { const x = String(s || '').trim(), m = x.charAt(0).toUpperCase() + x.slice(1); return /[.?!]$/.test(m) ? m : m.replace(/[,;:]$/, '') + '.'; }
/** Che cosa non va nella ripresa, vuoto se va bene: le stesse regole per l audio (estratti.js) e per l immagine. */
function difetto(m) { return !m ? 'ripresa assente o non leggibile' : m.w < RIPRESA.w || m.h < RIPRESA.h ? `ripresa di ${m.w}x${m.h}, serve almeno ${RIPRESA.w}x${RIPRESA.h}` : m.sfasa > TRACCE ? `immagine e suono della ripresa partono a ${Math.round(m.sfasa * 1000)} ms di distanza` : ''; }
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
      if (!/^[A-Za-z0-9_-]{1,20}$/.test(id) || !(k === Math.floor(k) && k >= 0 && k < (s.frasi || []).length) || !e.testo) return no('dati della frase non validi');
      const n = base + k + 1, f = T.frasi[n - 1], file = path.join(cartella, id + '.mp4');
      if (visti[id] || visti['n' + n]) return no(id + ': ripetuta');
      if (!audio[n] || audio[n].id !== id) return no(id + ': la frase ha la voce, la ripresa non si mostra');
      const m = fs.existsSync(file) ? leggi(file) : null, dif = difetto(m);
      if (dif) return no(id + ': ' + dif);
      if (crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex') !== audio[n].sha256) return no(id + ': ripresa diversa da quella dell audio');
      if (Math.abs(m.d - f.dur) > SCARTO) return no(`${id}: ripresa di ${m.d.toFixed(2)} s per una frase di ${f.dur.toFixed(2)} s`);
      visti[id] = visti['n' + n] = true;
      ok.push({ n, scena: i + 1, f, e, file, d: Math.min(m.d, f.dur) });
    });
  });
  return { ok, ripieghi };
}
/** Dino nel cerchio in basso a destra, sempre lo stesso posto nei video lunghi (Orchestratore, 27/12; misure di google-profilo): mai specchiato, senza nome.
 *  sopra: sotto c e un immagine della libreria, che montaggio.js ha gia stretto a sinistra;
 *  se no la scena di sempre arriva fin li sotto, e al suo posto resta la frase fra virgolette. */
function disegna(x, o) {
  const { C, H, esc, corpo, el, tl, assets, sopra } = o, r2 = v => Math.round(v * 100) / 100, id = (x.avatar ? 'av' : 'dv') + x.n, t = x.f.start, Q = Object.assign({}, CERCHIO, RIPRESA, x.avatar ? AVATAR : {}), s = Q.d / Q.lato, tempi = `data-start="${r2(t)}" data-duration="${r2(x.d)}"`;
  fs.copyFileSync(x.file, path.join(assets, id + '.mp4'));
  if (!sopra) {
    const testo = frase(x.e.testo), v = x.avatar ? '' : '"';   // le virgolette solo per le parole dette davvero
    el.push(`<div id="${id}" class="clip sc" ${tempi} data-track-index="40" style="z-index:98;background:${C.fondo};">` +
      `<div class="ab" style="left:0;top:0;width:1480px;height:${H}px;display:flex;flex-direction:column;justify-content:center;padding:0 0 40px 160px;">` +
      `<div class="h2" id="${id}-t" style="font-size:${corpo(testo, 84, 56, 60)}px;line-height:1.2;">${esc(v + testo + v)}</div>` +
      `<div id="${id}-r" style="width:120px;height:5px;margin:52px 0 0;background:${C.oro};transform-origin:0 50%;"></div></div></div>`);
    tl.push(`tl.fromTo("#${id}-t", { opacity: 0, y: 18 }, { opacity: 1, y: 0, duration: 0.4, ease: "power3.out" }, ${r2(t + 0.05)});`);
    tl.push(`tl.fromTo("#${id}-r", { scaleX: 0 }, { scaleX: 1, duration: 0.5, ease: "power3.out" }, ${r2(t + 0.25)});`);
  }
  el.push(`<div id="${id}-c" class="clip" ${tempi} data-track-index="42" style="position:absolute;left:${Q.x - Q.bordo}px;top:${Q.y - Q.bordo}px;width:${Q.d + 2 * Q.bordo}px;height:${Q.d + 2 * Q.bordo}px;border-radius:50%;background:linear-gradient(135deg, #384a51 50%, #cbab62 50%);box-shadow:0 5px 18px rgba(20,30,36,.3);z-index:99;"></div>`);
  // muta: l audio vero e gia nel mix; elemento a se, come le clip della libreria, tagliato a cerchio
  el.push(`<video id="${id}-v" class="clip" src="assets/${id}.mp4" muted playsinline ${tempi} data-media-start="0" data-track-index="41" style="position:absolute;left:${r2(Q.x - Q.dx * s)}px;top:${r2(Q.y - Q.dy * s)}px;width:${r2(Q.w * s)}px;height:${r2(Q.h * s)}px;object-fit:cover;clip-path:circle(${Q.d / 2}px at ${r2((Q.dx + Q.lato / 2) * s)}px ${r2((Q.dy + Q.lato / 2) * s)}px);z-index:100;"></video>`);
}
/** Quadrato dentro il cerchio nel video finito, e lo stesso pezzo nella ripresa: il controllo delle labbra confronta questi due. */
const confronto = R => { const q = Object.assign({}, CERCHIO, R), l = 2 * Math.floor(q.d * 0.336), k = q.lato / q.d, c = l * k; return { video: `crop=${l}:${l}:${q.x + (q.d - l) / 2}:${q.y + (q.d - l) / 2},`, ripresa: `scale=${R.w}:${R.h}:force_original_aspect_ratio=increase,crop=${R.w}:${R.h},crop=${Math.round(c)}:${Math.round(c)}:${Math.round(q.dx + (q.lato - c) / 2)}:${Math.round(q.dy + (q.lato - c) / 2)},` }; }, CONFRONTO = confronto(RIPRESA);
module.exports = { scegli, disegna, leggi, frase, difetto, SCARTO, RIPRESA, CERCHIO, CONFRONTO, STRINGI, AVATAR, confronto };
// node lungo/veri.js rimetti lavoro: le frasi vere aperte da veri-chiusi.sh tornano nel copione di questo lavoro
if (require.main === module && process.argv[2] === 'rimetti') {
  const d = process.argv[3], f = path.join(d, 'copione.json'), cop = JSON.parse(fs.readFileSync(f, 'utf8'));
  JSON.parse(fs.readFileSync(path.join(d, 'veri.json'), 'utf8')).forEach(x => { cop.scene[x.scena].veri = x.veri; }); fs.writeFileSync(f, JSON.stringify(cop, null, 1));
}
// node lungo/veri.js tutte copione tempi cartella scelta.json: uscita 0 solo se ogni frase con l audio vero ha la sua ripresa
if (require.main === module && process.argv[2] === 'tutte') {
  const [cop, T] = process.argv.slice(3, 5).map(f => JSON.parse(fs.readFileSync(f, 'utf8'))), x = scegli(cop, T, process.argv[5]), voluti = (T.veri || []).length, bene = voluti > 0 && x.ok.length === voluti, no = {};
  if (!bene) (T.veri || []).forEach(e => { no[e.id] = (x.ripieghi.filter(r => r.motivo.indexOf(e.id + ':') === 0)[0] || { motivo: e.id + ': esce con le altre, tutte o nessuna' }).motivo.slice(e.id.length + 2); });
  fs.writeFileSync(process.argv[6], JSON.stringify({ veri: bene, no })); process.exit(bene ? 0 : 1);
}
