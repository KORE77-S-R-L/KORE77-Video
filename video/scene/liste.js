/** liste: due elenchi che dovrebbero dire la stessa cosa. Riga per riga si confrontano: uguale o da correggere a mano.
 *  { esempio, sinistra, destra, righe: [[nome, a sinistra, a destra]] da 3 a 5, giusta (facoltativo): sinistra o destra, quella lista non va in rosso; scritta; frase (facoltativa, 34): al posto di "1 su 3: scritta" }. tempi (facoltativo, secondi): una riga alla volta, poi scritta.
 *  Quante righe non tornano si conta dai dati, mai scritto a mano. */
'use strict';
const { tempi, esempio } = require('./disegni/tempi.js');
const { fondo, stringhe, largo } = require('./disegni/spazio.js');
module.exports = {
  tipo: 'liste',
  controlla(s, t, ko) {
    esempio(s, ko); t('sinistra', 13); t('destra', 13); t('scritta', 26); if (s.frase != null) t('frase', 34);
    if (s.giusta != null && s.giusta !== 'sinistra' && s.giusta !== 'destra') ko.push('giusta: sinistra o destra');
    if (!Array.isArray(s.righe) || s.righe.length < 3 || s.righe.length > 5 || !s.righe.every(r => stringhe(r, [9, 6, 6]))) ko.push('da 3 a 5 righe [nome 9, valore 6, valore 6]');
    else if (!s.righe.some(r => r[1] !== r[2])) ko.push('nessuna riga diversa');
  },
  disegna(c, s) {
    const { ev, b, C, box, tw, to, riga, esc } = c, quando = tempi(c, s), n = s.righe.length, hs = 84, W = largo(c), hx = W && !c.numeri ? 0 : 46, H = b.h - hs - 24 - hx, wm = Math.round(b.w * 0.1), w = (b.w - wm) / 2, x2 = b.x + w + wm, ht = 72, h = (H - ht - 16) / n, ko = s.righe.filter(r => r[1] !== r[2]).length;
    const fn = riga('000000000', w * 0.52 - 30, 42, 0.62), fv = riga('000000', w * 0.42 - 20, 46, 0.62);
    const subito = c.apre && !W;   // apre un reel verticale: fogli, nomi e valori gia nel primo fotogramma, si muovono solo segni e fascia
    // due fogli, leggermente inclinati uno verso l altro come sul tavolo di chi li confronta; in verticale fermi e subito leggibili: possono aprire il reel
    [[b.x, s.sinistra, -1], [x2, s.destra, 1]].forEach((f, k) => { box('f' + k, f[0], b.y, w, H, 'mo-c', 'box-sizing:border-box;border-radius:14px;', `<div class="mo mo-l" style="left:26px;top:16px;font-size:${riga(f[1], w - 60 - (hx || k ? 0 : 190), 38, 0.62)}px;">${esc(f[1])}</div>${hx || k ? '' : `<div class="mo" style="right:26px;top:20px;font-family:Inter,sans-serif;font-size:32px;color:${C.testo};">esempio</div>`}<div class="mo" style="left:0;top:${ht - 6}px;width:100%;height:3px;background:${C.bordo};"></div>`); if (!subito) tw('f' + k, { opacity: 0, x: !W ? 0 : f[2] * 50, rotation: !W ? 0 : f[2] * 2 }, { opacity: 1, x: 0, rotation: 0, duration: !W ? 0.3 : 0.45, ease: 'power3.out' }, k * (!W ? 0.05 : 0.12)); });
    // valori inventati: la scritta sta sotto i fogli; in 16:9 "esempio" sta nella testata del primo, "Numeri di esempio" non ci sta accanto al nome
    if (hx) { box('es', b.x, b.y + H + 8, b.w, 38, 'mo', `text-align:right;font-family:Inter,sans-serif;font-size:32px;line-height:38px;color:${C.testo};`, 'esempio'); if (!subito) tw('es', { opacity: 0 }, { opacity: 1, duration: 0.15 }, 0.1); }
    s.righe.forEach((r, j) => {
      const y = b.y + ht + 4 + j * h, t = quando(j, 0.6 + j * 0.5), diverso = r[1] !== r[2], col = diverso ? C.ko : C.ok;
      [[b.x, r[1], 'a'], [x2, r[2], 'b']].forEach(q => { box(q[2] + j, q[0] + 26, y, w - 52, h, 'mo', '', `<div class="mo" style="left:0;top:0;height:100%;display:flex;align-items:center;font-family:Inter,sans-serif;font-size:${fn}px;color:${C.testo};">${esc(r[0])}</div><div class="mo mo-t" id="${c.id}-${q[2]}v${j}" style="right:0;top:0;height:100%;display:flex;align-items:center;font-size:${fv}px;">${esc(q[1])}</div>`); if (!subito) tw(q[2] + j, { opacity: 0 }, { opacity: 1, duration: !W ? 0.15 : 0.3 }, (!W ? 0.02 : 0.3) + j * (!W ? 0.03 : 0.06)); });
      box('m' + j, b.x + w + 6, y + h / 2 - 32, wm - 12, 64, 'mo mo-f mo-t', `color:${col};font-size:60px;`, diverso ? '&ne;' : '='); tw('m' + j, { opacity: 0, scale: 0.6 }, { opacity: 1, scale: 1, duration: 0.3, ease: 'back.out(1.8)' }, t); ev(diverso ? 'errore' : 'conferma', 'm' + j);
      if (diverso) ['a', 'b'].filter(q => q !== { sinistra: 'a', destra: 'b' }[s.giusta]).forEach(q => to(q + 'v' + j, { color: C.ko, duration: 0.25 }, t));
    });
    const wf = fondo(c, s), z = s.frase || `${ko} su ${n}: ${s.scritta}`; box('z', b.x, b.y + b.h - hs, wf, hs, 'mo mo-f mo-t', `border-radius:20px;background:${C.ko};color:${C.suKo};font-size:${riga(z, wf - 50, 50, 0.6)}px;`, esc(z)); tw('z', { opacity: 0, scale: 0.94 }, { opacity: 1, scale: 1, duration: 0.35, ease: 'back.out(1.5)' }, quando(n, 0.6 + n * 0.5 + 0.2)); ev('errore', 'z');
  }
};
