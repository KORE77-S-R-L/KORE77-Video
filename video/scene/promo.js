/** promo: la promozione finisce, ma resta accesa su un canale. Verde = prezzo giusto adesso, rosso = rimasto indietro.
 *  { capo, disegno, canali: [nome] da 2 a 4, pieno, sconto, giorno, accesa: indice, scritta, fisso: [nome, prezzo] un canale che non cambia (facoltativo) }. tempi (facoltativo, secondi): via, fine, scritta; poi, facoltativi, uno per
 *  riga (quando la promozione arriva su quel canale, o si nomina quello fisso) e quando si vede che un canale e rimasto acceso. */
'use strict';
const { capo, CAPI } = require('./disegni/capo.js');
const { tempi, esempio } = require('./disegni/tempi.js');
const { largo, fondo, stringhe, vera, entro } = require('./disegni/spazio.js');
module.exports = {
  tipo: 'promo',
  controlla(s, t, ko) {
    esempio(s, ko);
    t('capo', 18); t('pieno', 7); t('sconto', 7); t('giorno', 12); t('scritta', 24); if (CAPI.indexOf(s.disegno) < 0) ko.push('disegno sconosciuto');
    if (!Array.isArray(s.canali) || s.canali.length < 2 || s.canali.length > 4 || s.canali.some(v => typeof v !== 'string' || !v || v.length > 14)) ko.push('da 2 a 4 canali di 14 caratteri');
    if (!(s.canali && s.canali[s.accesa])) ko.push('accesa non indica un canale');
    if (s.fisso && !(stringhe(s.fisso, [14, 7]) && s.canali.length < 4)) ko.push('fisso [nome 14, prezzo 7], con al massimo 3 canali');
  },
  disegna(c, s) {
    const { ev, id, b, C, box, tw, entra, to, riga, esc, r2 } = c, quando = tempi(c, s), nomi = s.canali.concat(s.fisso ? [s.fisso[0]] : []), n = nomi.length, W = largo(c), bassa = !W && b.h < 480, st0 = bassa ? 12 : 20, hg = 96, hs = W ? 0 : bassa ? 64 : 84, gap = bassa ? 8 : 18, x = b.x, w = b.w, y0 = b.y + hg + st0, h = (b.h - hg - st0 - (W ? 0 : hs + st0) - gap * (n - 1)) / n;
    const t0 = quando(0, 0.6), t1 = Math.max(t0 + 0.8, quando(1, 1.9)), t2 = quando(2, 2.8), px = Math.round(hg), fn = Math.min(bassa ? Math.floor((h - 8) / 1.22) : 50, riga(nomi.reduce((m, q) => (q.length > m.length ? q : m), ''), w * (W ? 0.3 : 0.42), 50, 0.64)), fp = Math.min(72, Math.round(h * 0.6));
    const fc = entro(s.capo, w - px - 24 - 84 - Math.max(vera('Promozione', 36, 't'), vera(s.giorno, 36, 't')), 42, 't');   // il nome del capo non finisce sotto l etichetta a destra
    box('g', x, b.y, w, hg, 'mo', '', `<div class="mo" style="left:0;top:0;">${capo(s.disegno, px, C, c.id)}</div><div class="mo mo-t" style="left:${px + 24}px;top:4px;font-size:${fc}px;">${esc(s.capo)}</div><div class="mo" style="left:${px + 24}px;top:54px;font-family:Inter,sans-serif;font-size:32px;color:${C.testo};">esempio</div>` +
      `<div class="mo mo-f mo-t" id="${id}-gp" style="right:0;top:12px;height:72px;padding:0 30px;border-radius:36px;background:${C.pieno};color:${C.suPieno};font-size:36px;opacity:0;">Promozione</div><div class="mo mo-f mo-t" id="${id}-gl" style="right:0;top:12px;height:72px;padding:0 30px;border-radius:36px;border:4px solid ${C.oro};box-sizing:border-box;font-size:36px;opacity:0;">${esc(s.giorno)}</div>`);
    entra('g', { opacity: 0 }, { opacity: 1, duration: 0.3 }, 0);
    tw('gp', { opacity: 0, scale: 0.8 }, { opacity: 1, scale: 1, duration: 0.3, ease: 'back.out(1.6)' }, t0); ev('comparsa', 'gp'); to('gp', { opacity: 0, duration: 0.15 }, t1); tw('gl', { opacity: 0, y: -14 }, { opacity: 1, y: 0, duration: 0.25 }, t1 + 0.15);
    const st = `right:34px;top:0;height:100%;display:flex;align-items:center;font-size:${fp}px;`;
    nomi.forEach((v, j) => {
      const y = y0 + j * (h + gap), resta = j === s.accesa, fermo = j >= s.canali.length;
      box('r' + j, x, y, j === n - 1 && W ? fondo(c, s) : w, h, 'mo-c', 'box-sizing:border-box;', `<div class="mo mo-t" style="left:34px;top:0;height:100%;display:flex;align-items:center;font-size:${fn}px;">${esc(v)}</div>` +
        `<div class="mo mo-t" id="${id}-a${j}" style="${st}">${esc(fermo ? s.fisso[1] : s.pieno)}</div><div class="mo mo-t" id="${id}-s${j}" style="${st}color:${C.oro};opacity:0;">${esc(s.sconto)}</div><div class="mo mo-t" id="${id}-z${j}" style="${st}color:${C.ok};opacity:0;">${esc(s.pieno)}</div>`);
      entra('r' + j, { opacity: 0, x: -40 }, { opacity: 1, x: 0, duration: 0.35, ease: 'power3.out' }, 0.05 + j * 0.1);
      const tj = quando(3 + j, -1);
      if (fermo) { if (tj >= 0) { to('r' + j, { borderColor: C.oro, duration: 0.25 }, tj); to('r' + j, { borderColor: C.bordo, duration: 0.4 }, tj + 2); } return; }
      const d = j * 0.12, tv = tj >= 0 ? tj : t0 + d, tr = Math.max(t1 + 0.6, quando(3 + n, 0));
      to('a' + j, { opacity: 0, y: -18, duration: 0.15 }, tv); tw('s' + j, { opacity: 0, y: 22 }, { opacity: 1, y: 0, duration: 0.25 }, tv + 0.15); ev('comparsa', 's' + j);
      if (resta) { to('s' + j, { color: C.ko, duration: 0.3 }, tr); to('r' + j, { borderColor: C.ko, duration: 0.3 }, tr); }
      else { to('s' + j, { opacity: 0, y: -18, duration: 0.15 }, t1 + d); tw('z' + j, { opacity: 0, y: 22 }, { opacity: 1, y: 0, duration: 0.25 }, t1 + d + 0.15); ev('conferma', 'z' + j); to('r' + j, { borderColor: C.ok, duration: 0.3 }, t1 + d + 0.1); }
    });
    // 16:9: la scritta sta nella riga rimasta accesa, vicino al prezzo sbagliato; in verticale e una fascia sotto
    const za = y0 + s.accesa * (h + gap);
    if (W) box('z', x + w * 0.37, za + (h - 76) / 2, w * 0.36, 76, 'mo mo-f mo-t', `border-radius:38px;background:${C.ko};color:${C.suKo};font-size:${riga(s.scritta, w * 0.36 - 40, 42, 0.6)}px;`, esc(s.scritta));
    else box('z', x, b.y + b.h - hs, w, hs, 'mo mo-f mo-t', `border-radius:20px;background:${C.ko};color:${C.suKo};font-size:${riga(s.scritta, w - 50, 48, 0.6)}px;`, esc(s.scritta));
    tw('z', { opacity: 0, scale: 0.94 }, { opacity: 1, scale: 1, duration: 0.35, ease: 'back.out(1.5)' }, t2); ev('errore', 'z');
  }
};
