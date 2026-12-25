/** Due canali affiancati, con chi li segue e il prezzo: base delle scene avvio e scadenza (26/12). */
'use strict';
const { stringhe } = require('./spazio.js');
const controlla = (s, t, ko) => { t('pieno', 7); t('sconto', 7); if (!Array.isArray(s.canali) || s.canali.length !== 2 || !s.canali.every(v => stringhe(v, [14, 24]))) ko.push('due canali [nome 14, chi lo segue 24]'); };
/** h: altezza delle due schede. Prezzi impilati: a pieno, s sconto, z di nuovo pieno. Torna x e larghezza delle schede. */
function schede(c, s, h) {
  const { id, b, C, box, entra, riga, esc } = c, gap = 28, w = (b.w - gap) / 2, fp = Math.min(104, Math.round(h * 0.4)), x = j => b.x + j * (w + gap);
  s.canali.forEach((v, j) => {
    const st = `left:34px;bottom:22px;font-size:${fp}px;`;
    box('r' + j, x(j), b.y, w, h, 'mo-c', 'box-sizing:border-box;', `<div class="mo mo-t" style="left:34px;top:22px;font-size:${riga(v[0], w - 70, 46, 0.64)}px;">${esc(v[0])}</div><div class="mo" style="left:34px;top:78px;font-family:Inter,sans-serif;font-size:32px;color:${C.testo};">${esc(v[1])}</div>` +
      `<div class="mo mo-t" id="${id}-a${j}" style="${st}">${esc(s.pieno)}</div><div class="mo mo-t" id="${id}-s${j}" style="${st}color:${C.oro};opacity:0;">${esc(s.sconto)}</div><div class="mo mo-t" id="${id}-z${j}" style="${st}color:${C.ok};opacity:0;">${esc(s.pieno)}</div>`);
    entra('r' + j, { opacity: 0, y: 30 }, { opacity: 1, y: 0, duration: 0.35, ease: 'power3.out' }, 0.05 + j * 0.1);
  });
  return { x, w };
}
module.exports = { controlla, schede };
