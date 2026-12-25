/**
 * Schede 4:5 del carosello con le scene di video/scene ferme sull ultimo istante (prova del 2026-12-25). Copertina e 3 punti: la
 * scheda finale resta quella di Google Slides. Testi interi del carosello. Scrive un progetto HyperFrames, una scheda ogni 5 secondi:
 *   node video/carosello-mostra.js dati.json cartella   poi il fotogramma a 4,4 s di ogni scheda (4.4, 9.4, 14.4, 19.4)
 */
'use strict';
const fs = require('fs');
const path = require('path');
const hf = require('./hf-reel.js');
const M = require('./scene');
const { esc, corpo, TEMI } = hf;

function progetto(d, dir) {
  const ko = M.controlla(d);
  if (ko.length) throw new Error('scene non valide: ' + ko.join('; '));
  const T = TEMI[d.modello] || TEMI.notte, assets = path.join(dir, 'assets'), W = 1080, H = 1350, X = 96, L = 888, tl = [], el = [];
  fs.rmSync(dir, { recursive: true, force: true }); fs.mkdirSync(assets, { recursive: true });
  fs.copyFileSync(d.logo, path.join(assets, 'logo.png'));
  fs.copyFileSync(d.gsap || require.resolve('gsap/dist/gsap.min.js'), path.join(assets, 'gsap.min.js'));
  const schede = [{ s: d.mostra.copertina, t: String(d.titolo).toUpperCase(), x: d.sottotitoloLungo || d.sottotitolo }]
    .concat(d.punti.map((p, k) => ({ s: d.mostra.punti[k], t: p.titolo, x: p.lungo || p.testo })));
  schede.forEach((c, k) => {
    const a = k * 5, tp = corpo(c.t, L, k ? 56 : 58, 40, k ? 0.68 : 0.72, k ? 2 : 3), xp = corpo(c.x, L, 38, 32, 0.53, 5);
    let h = M.scena('k' + k, c.s, { x: X, y: 84, w: L, h: k ? 590 : 540 }, a, 4.5, tl, false, { tema: d.modello });
    h += `<div class="col" style="left:${X}px;top:${k ? 716 : 664}px;width:${L}px;">` + (k ? '' : `<div class="occ" style="font-size:32px;margin-bottom:18px;">${esc(d.occhielloCarosello || d.occhiello)}</div>`) +
      `<div class="tit" style="width:${L}px;font-size:${tp}px;${k ? 'text-transform:none;' : ''}">${esc(c.t)}</div><div class="txt" style="width:${L}px;font-size:${xp}px;margin-top:24px;">${esc(c.x)}</div></div>`;
    h += `<img src="assets/logo.png" alt="" style="position:absolute;left:${X}px;top:1246px;width:230px;"><div class="occ" style="right:${X}px;top:1262px;font-size:32px;letter-spacing:0.06em;">${k ? (k + 1) + ' / 5' : 'Scorri &rarr;'}</div>`;
    el.push(`<div id="sk${k}" class="clip" data-start="${a}" data-duration="5" data-track-index="1" style="position:absolute;left:0;top:0;width:${W}px;height:${H}px;background:${T.fondo};">${h}</div>`);
  });
  const css = hf.css(T).replace(/width: 1080px; height: \d+px/g, `width: ${W}px; height: ${H}px`);
  fs.writeFileSync(path.join(dir, 'index.html'), `<!doctype html>
<html lang="it"><head><meta charset="UTF-8"><script src="assets/gsap.min.js"></script><style>${css}${M.font(assets)}${M.css(d.modello)}</style></head>
<body><div id="root" data-composition-id="main" data-start="0" data-duration="${schede.length * 5}" data-width="${W}" data-height="${H}" data-fps="30">
${el.join('\n')}
</div><script>
var tl = gsap.timeline({ paused: true });
${tl.join('\n')}
window.__timelines = window.__timelines || {}; window.__timelines["main"] = tl; tl.seek(0);
</script></body></html>
`, 'utf8');
}

if (require.main === module) progetto(JSON.parse(fs.readFileSync(process.argv[2], 'utf8')), process.argv[3]);
module.exports = { progetto };
