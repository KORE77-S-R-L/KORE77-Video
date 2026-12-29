/**
 * Reel (26 s) e storia (13 s) del video del sito con HyperFrames (2026-12-11, Dino: stesso motore e stessa cura dei reel del
 * carosello, video/hf-reel.js), al posto dei filtri di ffmpeg di video/sito-montaggio.js, che resta come riserva nel workflow.
 *
 * Uso: node video/hf-sito.js scaletta.json cartella-lavoro cartella-uscita
 * Nella cartella di lavoro servono i clip telefono-<n>.mp4 della ripresa (video/sito-ripresa.js). Esce con reel.mp4 e storia.mp4
 * (1080x1920). Il sito si vede sempre dentro un telefono; le parole stanno sopra, nella zona che Instagram non copre.
 * Movimento: il telefono entra dal basso, i clip si danno il cambio in dissolvenza, alla chiusura il telefono si fa piu piccolo
 * per lasciare posto alla frase e al pulsante; testi parola per parola come nei reel del carosello.
 */
'use strict';
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');
const { corpo, breve, TEMI, R, S, css, parole, finale, musica, esc, W, H, FPS, FEED, ritmo, copertinaMs, scriviCopertina } = require('./hf-reel');

const r2 = x => Math.round(x * 100) / 100;
const SX = R.SX, L = R.DX - R.SX;   // colonna dei testi: da 72 a 960 px (zona sicura di Instagram)
const LOGO = 'https://www.kore77.com/images/KORE77_footer.png', CUORE = 'https://www.kore77.com/images/KORE77_logo.png';

function durata(file) {
  return Number(execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', file], { encoding: 'utf8' }).trim()) || 0;
}

/**
 * Pezzo di un clip lungo "serve" secondi: dal punto voluto se c e abbastanza, altrimenti l ultimo tratto; se il clip e piu corto,
 * rallentato quanto basta (mai sotto 0,6), cosi lo schermo non resta mai vuoto.
 */
function pezzo(dur, da, serve) {
  if (dur >= da + serve) return { inizio: r2(da), vel: 1 };
  if (dur >= serve) return { inizio: r2(Math.max(0, dur - serve - 0.05)), vel: 1 };
  return { inizio: 0, vel: r2(Math.max(0.6, (dur - 0.05) / serve)) };
}

/** CSS in piu: telefono, schermo e pulsante del reel del sito. */
function cssSito(T) {
  const scuro = T.fondo === '#0F172A';
  return `
  #tel { position: absolute; transform-origin: 50% 100%; }
  .cornice { position: absolute; inset: 0; border-radius: 64px; background: #0B1220; box-shadow: 0 40px 90px rgba(0,0,0,${scuro ? '0.55' : '0.30'}), 0 0 0 2px ${scuro ? 'rgba(201,169,98,0.45)' : 'rgba(15,23,42,0.12)'}; }
  .schermo { position: absolute; overflow: hidden; border-radius: 50px; background: #F6EEDD; }
  .schermo video { position: absolute; left: 0; top: 0; width: 100%; height: 100%; object-fit: cover; }
  .isola { position: absolute; left: 50%; width: 150px; height: 40px; margin-left: -75px; border-radius: 20px; background: #0B1220; }
  `;
}

/**
 * Telefono (cornice, schermo, isola) con i clip dentro, uno per pezzo { file, a, b }: ogni clip e un <video> con i suoi tempi
 * (HyperFrames vuole i video temporizzati e il contenitore no), i successivi entrano in dissolvenza sopra il precedente.
 */
function telefono(lavoro, assets, pezzi, x, y, ph, tl) {
  const pw = 2 * Math.round(ph * 9 / 32), b = Math.round(ph * 0.012), XF = 0.4;
  const sw = pw - 2 * b, sh = ph - 2 * b;
  const v = pezzi.map((p, k) => {
    const src = path.join(lavoro, p.file);
    const dest = 'clip-' + k + '.mp4';
    fs.copyFileSync(src, path.join(assets, dest));
    const serve = r2(p.b - p.a + (k < pezzi.length - 1 ? XF : 0));
    const q = pezzo(durata(src), p.da || 0, serve * 1);
    if (k > 0) tl.push(`tl.fromTo('#tv${k}', { opacity: 0 }, { opacity: 1, duration: ${XF}, ease: 'power1.inOut' }, ${r2(p.a)});`);
    return `<video id="tv${k}" class="clip" src="assets/${dest}" muted playsinline data-start="${r2(p.a)}" data-duration="${serve}" data-media-start="${q.inizio}"` +
      (q.vel !== 1 ? ` data-playback-rate="${q.vel}"` : '') + ` data-track-index="1" style="z-index:${k + 1};"></video>`;
  });
  return `<div id="tel" style="left:${x}px;top:${y}px;width:${pw}px;height:${ph}px;z-index:1;"><div class="cornice"></div>` +
    `<div class="schermo" style="left:${b}px;top:${b}px;width:${sw}px;height:${sh}px;">${v.join('')}</div>` +
    `<div class="isola" style="top:${b + 22}px;z-index:20;"></div></div>`;
}

/** Clip di testo a tutto schermo sopra il telefono (come in video/hf-reel.js). */
function clipTesto(el, id, a, b, html) {
  el.push(`<div id="${id}" class="clip" data-start="${r2(a)}" data-duration="${r2(b - a)}" data-track-index="2" style="position:absolute;left:0;top:0;width:${W}px;height:${H}px;z-index:5;">${html}</div>`);
}

/** Righe di un testo, con la stessa stima di corpo(). */
function righeStimate(s, w, pt, em) { const cap = Math.max(1, Math.floor(w / (pt * em))); let n = 1, cur = -1; String(s).split(/\s+/).filter(Boolean).forEach(p => { if (cur >= 0 && cur + 1 + p.length > cap) { n++; cur = p.length; } else cur += 1 + p.length; }); return n; }

/** Reel: aggancio, i 3 punti, chiusura con LEGGI SU KORE77.COM, cuore. */
function reel(sc, lavoro, assets, clip) {
  const T = TEMI[sc.modello] || TEMI.notte, X = sc.testi, en = sc.lingua === 'en';
  const el = [], tl = [];
  el.push(`<div class="fill" style="background:${T.fondo};"></div><div class="glow" id="glow" style="left:-420px;top:-200px;"></div>`);
  tl.push(`tl.fromTo('#glow', { x: 0, y: 0 }, { x: 300, y: 700, duration: ${R.DUR}, ease: 'none' }, 0);`);
  // i testi stanno nella zona del feed (FEED in video/hf-reel.js), che ritaglia il 9:16 in 4:5; il telefono esce in basso, come a tutto schermo dietro la didascalia
  // telefono: alto 1130 da y 730 (in fondo a 1860); alla chiusura scala al 74% sul bordo in basso
  const PH = 1130, PY = 730, PX = Math.round((W - 2 * Math.round(PH * 9 / 32)) / 2);
  const A = R.COP + R.PUNTO, B = R.COP + 2 * R.PUNTO;
  el.push(telefono(lavoro, assets, [
    { file: clip(1), a: 0, b: A, da: 0 },
    { file: clip(2), a: A, b: B },
    { file: clip(3), a: B, b: R.C0 },
    { file: clip(4), a: R.C0, b: R.FINE + 0.6 }
  ], PX, PY, PH, tl));
  tl.push(`tl.fromTo('#tel', { y: 260, opacity: 0 }, { y: 0, opacity: 1, duration: 1.1, ease: 'power3.out' }, 0);`);
  tl.push(`tl.to('#tel', { scale: 0.74, duration: 0.8, ease: 'power3.inOut' }, ${r2(R.C0 - 0.3)});`);

  // 1) aggancio: occhiello, titolo, sottotitolo
  const titolo = String(X.titolo || '').toUpperCase(), sot = breve(X.sottotitolo, 90);
  const sotPt = corpo(sot, L, 40, 30, 0.53, 2), alto = pt => 80 + righeStimate(titolo, L, pt, 0.72) * pt * 1.21 + (sot ? 20 + righeStimate(sot, L, sotPt, 0.53) * sotPt * 1.42 : 0);
  let titPt = corpo(titolo, L, 76, 48, 0.72, 3); while (titPt > 48 && alto(titPt) > 400) titPt -= 2;   // i testi non escono dalla loro colonna
  clipTesto(el, 's-cop', 0, R.COP,
    `<div class="col" style="left:${SX}px;top:${FEED.su}px;width:${L}px;height:400px;justify-content:center;">` +
    `<div class="riga" id="cop-riga" style="width:120px;margin-bottom:22px;"></div>` +
    `<div class="occ" id="cop-occ" style="width:${L}px;margin-bottom:16px;">KORE77 Insights</div>` +
    `<div class="tit" id="cop-tit" style="width:${L}px;font-size:${titPt}px;">${parole(titolo)}</div>` +
    (sot ? `<div class="txt" id="cop-sot" style="width:${L}px;font-size:${sotPt}px;margin-top:20px;">${esc(sot)}</div>` : '') + `</div>`);
  tl.push(`tl.fromTo('#cop-riga', { scaleX: 0 }, { scaleX: 1, duration: 0.6, ease: 'power3.out' }, 0.3);`);
  tl.push(`tl.fromTo('#cop-occ', { opacity: 0, y: 16 }, { opacity: 1, y: 0, duration: 0.5, ease: 'power2.out' }, 0.45);`);
  tl.push(`tl.fromTo('#cop-tit .pi', { yPercent: 110 }, { yPercent: 0, duration: 0.7, ease: 'power3.out', stagger: 0.07 }, 0.6);`);
  if (sot) tl.push(`tl.fromTo('#cop-sot', { opacity: 0, y: 14 }, { opacity: 1, y: 0, duration: 0.6, ease: 'power2.out' }, 1.8);`);
  tl.push(`tl.to('#s-cop .col', { opacity: 0, y: -24, duration: 0.35, ease: 'power2.in' }, ${r2(R.COP - 0.4)});`);

  // barra di avanzamento dei 3 punti
  const bw = Math.round((L + 48) / 3);
  el.push(`<div id="s-barra" class="clip" data-start="${R.COP}" data-duration="${r2(R.C0 - R.COP)}" data-track-index="3" style="position:absolute;left:0;top:0;width:${W}px;height:${H}px;z-index:6;">` +
    [0, 1, 2].map(k => `<div class="barra" style="left:${SX + k * bw}px;top:${FEED.su}px;width:${bw - 12}px;"><i id="b${k}"></i></div>`).join('') + `</div>`);
  [0, 1, 2].forEach(k => tl.push(`tl.fromTo('#b${k}', { scaleX: 0 }, { scaleX: 1, duration: ${R.PUNTO}, ease: 'none' }, ${r2(R.COP + k * R.PUNTO)});`));

  // 2) i 3 punti: numero, titolo, testo breve
  (X.punti || []).slice(0, 3).forEach((p, k) => {
    const a = R.COP + k * R.PUNTO, b = a + R.PUNTO, id = 'p' + k;
    const testo = breve(p.testo, 90);
    const tPt = corpo(p.titolo, L, 66, 44, 0.68, 2), xPt = corpo(testo, L, 42, 30, 0.53, 2);
    clipTesto(el, 's-' + id, a, b,
      `<div class="col" style="left:${SX}px;top:${FEED.su + 14}px;width:${L}px;height:386px;justify-content:center;">` +
      `<div class="num" id="${id}-n" style="font-size:84px;margin-bottom:12px;">0${k + 1}</div>` +
      `<div class="tit" id="${id}-t" style="width:${L}px;font-size:${tPt}px;text-transform:none;">${parole(p.titolo)}</div>` +
      (testo ? `<div class="txt" id="${id}-x" style="width:${L}px;font-size:${xPt}px;margin-top:16px;">${esc(testo)}</div>` : '') + `</div>`);
    tl.push(`tl.fromTo('#${id}-n', { opacity: 0, x: -30 }, { opacity: 1, x: 0, duration: 0.6, ease: 'power3.out' }, ${r2(a + 0.15)});`);
    tl.push(`tl.fromTo('#${id}-t .pi', { yPercent: 110 }, { yPercent: 0, duration: 0.6, ease: 'power3.out', stagger: 0.05 }, ${r2(a + 0.35)});`);
    if (testo) tl.push(`tl.fromTo('#${id}-x', { opacity: 0, y: 14 }, { opacity: 1, y: 0, duration: 0.6, ease: 'power2.out' }, ${r2(a + 1.0)});`);
    tl.push(`tl.to('#s-${id} .col', { opacity: 0, y: -24, duration: 0.35, ease: 'power2.in' }, ${r2(b - 0.4)});`);
  });

  // 3) chiusura: la frase, il pulsante e l indirizzo sopra il telefono rimpicciolito (in alto a 1860 - 0,74 x 1130 = 1024)
  const ca = R.C0, cb = R.FINE + 0.6, ch = String(X.chiusura || '');
  const ctPt = corpo(ch, L, 72, 48, 0.68, 3);
  clipTesto(el, 's-chiusura', ca, cb,
    `<div class="col" style="left:${SX}px;top:${FEED.su}px;width:${L}px;height:680px;justify-content:center;align-items:center;text-align:center;">` +
    `<div class="tit" id="c-t" style="width:${L}px;font-size:${ctPt}px;text-transform:none;text-align:center;">${parole(ch)}</div>` +
    `<div class="btn" id="c-b" style="width:640px;margin-top:44px;">${en ? 'READ ON KORE77.COM' : 'LEGGI SU KORE77.COM'}</div>` +
    `<div class="url" id="c-u" style="margin-top:26px;">KORE77.COM/INSIGHTS</div></div>`);
  tl.push(`tl.fromTo('#c-t .pi', { yPercent: 110 }, { yPercent: 0, duration: 0.6, ease: 'power3.out', stagger: 0.05 }, ${r2(ca + 0.3)});`);
  tl.push(`tl.fromTo('#c-b', { opacity: 0, scale: 0.94 }, { opacity: 1, scale: 1, duration: 0.6, ease: 'back.out(1.6)' }, ${r2(ca + 1.0)});`);
  tl.push(`tl.fromTo('#c-u', { opacity: 0 }, { opacity: 1, duration: 0.5 }, ${r2(ca + 1.4)});`);

  finale(el, tl, T, R.FINE, R.DUR, R.BATTITO);
  return { el, tl, dur: R.DUR, T };
}

/** Storia (13 s): occhiello, titolo, LEGGI SU KORE77.COM (anche su Facebook, che non ha la bio), il sito nel telefono, cuore. */
function storia(sc, lavoro, assets, clip) {
  const T = TEMI[sc.modello] || TEMI.notte, X = sc.testi;
  const el = [], tl = [];
  el.push(`<div class="fill" style="background:${T.fondo};"></div><div class="glow" id="glow" style="left:-420px;top:-200px;"></div>`);
  tl.push(`tl.fromTo('#glow', { x: 0, y: 0 }, { x: 260, y: 600, duration: ${S.DUR}, ease: 'none' }, 0);`);
  const PH = 1000, PY = 860, PX = Math.round((W - 2 * Math.round(PH * 9 / 32)) / 2);
  el.push(telefono(lavoro, assets, [{ file: clip(1), a: 0, b: r2(S.FINE + 0.6), da: 0 }], PX, PY, PH, tl));
  tl.push(`tl.fromTo('#tel', { y: 220, opacity: 0 }, { y: 0, opacity: 1, duration: 1.1, ease: 'power3.out' }, 0.2);`);
  const titolo = String(X.titolo || '').toUpperCase(), titPt = corpo(titolo, L, 76, 48, 0.72, 3);
  const sot = breve(X.sottotitolo, 90), sotPt = corpo(sot, L, 38, 30, 0.53, 2);
  clipTesto(el, 's-st', 0, r2(S.FINE + 0.6),
    `<div class="col" style="left:${SX}px;top:230px;width:${L}px;height:580px;justify-content:center;align-items:center;text-align:center;">` +
    `<div class="riga" id="st-riga" style="width:120px;margin-bottom:22px;transform-origin:50% 50%;"></div>` +
    `<div class="occ" id="st-occ" style="width:${L}px;margin-bottom:16px;text-align:center;">KORE77 Insights</div>` +
    `<div class="tit" id="st-tit" style="width:${L}px;font-size:${titPt}px;text-align:center;">${parole(titolo)}</div>` +
    (sot ? `<div class="txt" id="st-sot" style="width:${L}px;font-size:${sotPt}px;margin-top:18px;text-align:center;">${esc(sot)}</div>` : '') +
    `<div class="btn" id="st-b" style="width:640px;margin-top:40px;">${sc.lingua === 'en' ? 'READ ON KORE77.COM' : 'LEGGI SU KORE77.COM'}</div></div>`);
  tl.push(`tl.fromTo('#st-riga', { scaleX: 0 }, { scaleX: 1, duration: 0.6, ease: 'power3.out' }, 0.4);`);
  tl.push(`tl.fromTo('#st-occ', { opacity: 0, y: 16 }, { opacity: 1, y: 0, duration: 0.5 }, 0.6);`);
  tl.push(`tl.fromTo('#st-tit .pi', { yPercent: 110 }, { yPercent: 0, duration: 0.7, ease: 'power3.out', stagger: 0.07 }, 0.8);`);
  if (sot) tl.push(`tl.fromTo('#st-sot', { opacity: 0, y: 14 }, { opacity: 1, y: 0, duration: 0.6 }, 1.9);`);
  tl.push(`tl.fromTo('#st-b', { opacity: 0, scale: 0.94 }, { opacity: 1, scale: 1, duration: 0.6, ease: 'back.out(1.6)' }, 2.6);`);
  finale(el, tl, T, S.FINE, S.DUR);
  return { el, tl, dur: S.DUR, T };
}

/** Progetto HyperFrames di un video (reel o storia) nella cartella dir. */
function progetto(sc, lavoro, dir, tipo) {
  const assets = path.join(dir, 'assets');
  fs.rmSync(dir, { recursive: true, force: true });
  fs.mkdirSync(assets, { recursive: true });
  fs.copyFileSync(path.join(lavoro, 'logo.png'), path.join(assets, 'logo.png'));
  fs.copyFileSync(path.join(lavoro, 'cuore.png'), path.join(assets, 'cuore.png'));
  fs.copyFileSync(require.resolve('gsap/dist/gsap.min.js'), path.join(assets, 'gsap.min.js'));
  // clip del telefono n, o l ultimo che c e (una scaletta fissa puo averne meno di 4)
  const clip = n => { for (let k = n; k >= 1; k--) if (fs.existsSync(path.join(lavoro, `telefono-${k}.mp4`))) return `telefono-${k}.mp4`; throw new Error('manca telefono-1.mp4'); };
  // tagli sul battito anche nei video del sito (2026-12-19): prima la musica, poi i tempi del reel (R) come in hf-reel.js
  const m = musica({ id: sc.id, musica: sc.musica }, assets);
  const da = tipo === 'storia' ? (m ? m.da : 0) : ritmo(m);
  const v = tipo === 'storia' ? storia(sc, lavoro, assets, clip) : reel(sc, lavoro, assets, clip);
  const audio = m ? `<audio id="musica" class="clip" src="assets/musica.mp3" data-start="0" data-duration="${v.dur}" data-media-start="${da}" data-track-index="9" data-volume="${r2(Math.min(1, m.volume * 0.9))}" data-fade-in="0.6" data-fade-out="1.5"></audio>` : '';
  const html = `<!doctype html>
<html lang="${sc.lingua === 'en' ? 'en' : 'it'}">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=${W}, height=${H}">
<script src="assets/gsap.min.js"></script>
<style>${css(v.T)}${cssSito(v.T)}</style>
</head>
<body>
<div id="root" data-composition-id="main" data-start="0" data-duration="${v.dur}" data-width="${W}" data-height="${H}" data-fps="${FPS}">
${v.el.join('\n')}
${audio}
</div>
<script>
var tl = gsap.timeline({ paused: true });
${v.tl.join('\n')}
window.__timelines = window.__timelines || {};
window.__timelines["main"] = tl;
tl.seek(0);
</script>
</body>
</html>
`;
  fs.writeFileSync(path.join(dir, 'index.html'), html, 'utf8');
  fs.writeFileSync(path.join(dir, 'package.json'), JSON.stringify({ name: 'kore77-video-sito', private: true, type: 'module' }, null, 2));
  return v;
}

async function main() {
  const [file, lavoro, uscita, solo] = process.argv.slice(2);
  if (!file || !lavoro || !uscita) { console.error('uso: node video/hf-sito.js scaletta.json lavoro uscita [reel]'); process.exit(2); }
  const sc = JSON.parse(fs.readFileSync(file, 'utf8'));
  if (!sc.testi || !Array.isArray(sc.testi.punti) || sc.testi.punti.length < 3) throw new Error('per il reel del sito servono i 3 punti');
  const LAV = path.resolve(lavoro);
  fs.mkdirSync(uscita, { recursive: true });
  for (const [u, n] of [[LOGO, 'logo.png'], [CUORE, 'cuore.png']]) {
    if (fs.existsSync(path.join(LAV, n))) continue;
    const r = await fetch(u);
    if (!r.ok) throw new Error(`${u}: HTTP ${r.status}`);
    fs.writeFileSync(path.join(LAV, n), Buffer.from(await r.arrayBuffer()));
  }
  process.env.HYPERFRAMES_NO_TELEMETRY = '1'; process.env.DO_NOT_TRACK = '1';
  const hf = process.env.HYPERFRAMES_BIN ? [process.env.HYPERFRAMES_BIN] : ['npx', '--no-install', 'hyperframes'];
  let cop = 0;
  for (const tipo of solo === 'reel' ? ['reel'] : ['reel', 'storia']) {
    const dir = path.join(LAV, 'hf-' + tipo), out = path.resolve(path.join(uscita, tipo + '.mp4'));
    const v = progetto(sc, LAV, dir, tipo);
    execFileSync(hf[0], hf.slice(1).concat(['render', dir, '-o', out, '--fps', String(FPS), '--quality', 'delivery', '--quiet']), { stdio: 'inherit', shell: process.platform === 'win32' });
    if (tipo === 'reel') cop = copertinaMs(false);
    console.log('ok', out, tipo, v.dur + ' s');
  }
  if (cop) scriviCopertina(uscita, cop);   // solo a montaggio finito: se manca la storia il reel lo rifa ffmpeg, con altri tempi
}

if (require.main === module) main().catch(e => { console.error(e.stack || e.message); process.exit(1); });
module.exports = { pezzo, progetto };
