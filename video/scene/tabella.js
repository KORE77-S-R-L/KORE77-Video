/** tabella: si compila una casella alla volta. Una casella vuota e voluta solo se dichiarata in "vuota": bordo rosso tratteggiato, senza segnaposto.
 *  { colonne: [..] da 2 a 4, righe: [[..]] da 2 a 5, vuota: [riga, colonna] (facoltativa), scritta (con vuota, 40 caratteri, 50 se larga), fascia: true (facoltativo: la scritta su una fascia rossa piena, per i fondi dove il rosso si legge poco), larga (solo 16:9),
 *  esempio: true (facoltativo) scrive "esempio" sotto le righe, quando i dati non vengono dal testo; riempie: [riga, colonna] (facoltativa): la tabella parte gia piena e si riempie solo quella casella, in verde; tempi: uno solo;
 *  risposta: true (facoltativa, con riempie sull ultima riga): quella riga e una fascia unica staccata dalle altre, perche e la risposta e non un dato }. tempi (facoltativo, secondi): uno per riga, poi vuota; poi, facoltativi, uno per colonna. */
'use strict';
const { tempi } = require('./disegni/tempi.js');
const { fondo, entro } = require('./disegni/spazio.js');
// stretta (16:9 con la colonna del volto, larga 893 a scala 1): colonne larghe quanto il loro testo piu lungo, cosi il carattere non scende sotto 32
const STRETTA = 893, CAR = 19.9, SPAZIO = 44;
const lunghi = s => s.colonne.map((q, j) => s.righe.reduce((m, r) => Math.max(m, String(r[j] || '').length), String(q).length));
module.exports = {
  tipo: 'tabella',
  controlla(s, t, ko) {
    const w = s.larga ? 1010 : 820;   // px su 1080: larga solo nel 16:9, se no deve stare anche nel 4:5
    const n = Array.isArray(s.colonne) ? s.colonne.length : 0, max = n ? Math.min(18, Math.floor(((w - 12 * (n - 1)) / n - 36) / 19.9)) : 0;   // quanti caratteri stanno in una casella a 32 px
    if (n < 2 || n > 4 || s.colonne.some(v => typeof v !== 'string' || !v || v.length > max)) ko.push('da 2 a 4 colonne di ' + max + ' caratteri');
    if (!Array.isArray(s.righe) || s.righe.length < 2 || s.righe.length > 5 || s.righe.some(r => !Array.isArray(r) || r.length !== n)) { ko.push('da 2 a 5 righe con una casella per colonna'); return; }
    const v = s.vuota;
    s.righe.forEach((r, i) => r.forEach((x, j) => { const voluta = v && v[0] === i && v[1] === j; if (voluta ? x : !x || /^[\s?.\-]+$/.test(x) || String(x).length > max) ko.push(`casella ${i + 1},${j + 1} ${voluta ? 'voluta vuota ma scritta' : 'vuota, segnaposto o oltre ' + max + ' caratteri'}`); }));
    if (v && !(s.righe[v[0]] && v[1] > 0 && v[1] < n)) ko.push('vuota non indica una casella');
    if (v) t('scritta', s.larga ? 50 : 40); if (s.fascia !== undefined && !(s.fascia === true && v)) ko.push('fascia: solo true, con vuota');
    if (s.stretta && lunghi(s).reduce((a, x) => a + x * CAR + SPAZIO, 12 * (n - 1)) > STRETTA) ko.push('tabella troppo larga per la colonna del volto');
    if (s.riempie && (v || !(s.righe[s.riempie[0]] && s.riempie[1] > 0 && s.riempie[1] < n))) ko.push('riempie non indica una casella, o c e anche vuota');
    if (s.risposta !== undefined && !(s.risposta === true && n === 2 && s.riempie && s.riempie[0] === s.righe.length - 1 && String(s.righe[s.righe.length - 1][1]).length <= 6)) ko.push('risposta: solo true, con 2 colonne, riempie sull ultima riga e un valore di 6 caratteri al massimo');
  },
  disegna(c, s) {
    const { ev, id, b, C, box, tw, entra, apre, to, riga, esc } = c, quando = tempi(c, s), n = s.colonne.length, m = s.righe.length, bassa = b.h < 480, g = bassa ? 5 : 12, ht = bassa ? 48 : 60, hs = s.vuota ? (bassa ? 60 : 84) : 0, hx = s.esempio ? 46 : 0, w = (b.w - g * (n - 1)) / n, stacco = s.risposta ? 26 : 0, h = Math.min(150, (b.h - ht - hs - hx - stacco - (hs ? 16 : 0) - g * m) / m);
    const lungo = [].concat(s.colonne, ...s.righe).reduce((a, x) => (String(x).length > a.length ? String(x) : a), ''), L = s.stretta ? lunghi(s) : null, resto = L ? (b.w - g * (n - 1) - SPAZIO * n) / L.reduce((a, x) => a + x, 0) : 0;
    const W = j => (L ? L[j] * resto + SPAZIO : w), X = j => (L ? b.x + L.slice(0, j).reduce((a, x) => a + x * resto + SPAZIO + g, 0) : b.x + j * (w + g)), f = L ? Math.max(32, Math.min(44, Math.floor(resto / 0.64))) : [].concat(s.colonne, ...s.righe).reduce((p, x) => entro(x, w - 26, p, 't'), Math.max(32, Math.min(Math.floor((h - 6) / 1.15), riga(lungo, w - 44, 44, 0.64))));
    if (s.esempio) box('es', b.x, b.y + ht + m * (h + g) + stacco + 8, b.w, 38, 'mo', `text-align:right;font-family:Inter,sans-serif;font-size:32px;line-height:38px;color:${C.testo};`, 'esempio');
    if (s.riempie) {   // gia vista prima: niente righe che rientrano, conta solo la casella che mancava
      s.colonne.forEach((q, j) => box('t' + j, X(j), b.y, W(j), ht, 'mo mo-l', `display:flex;align-items:center;padding-left:18px;box-sizing:border-box;font-size:${Math.min(c.reel ? 40 : 38, f)}px;`, esc(q)));
      const casella = (x, i, j, e, stile, cl) => box(e, X(j), b.y + ht + g + i * (h + g), W(j), h, cl, `box-sizing:border-box;display:flex;align-items:center;padding-left:18px;font-size:${f}px;border-radius:14px;` + stile, esc(x));
      if (s.risposta) {   // etichetta a sinistra e valore a destra nella stessa fascia: prima manca il valore, poi arriva in verde
        const i = m - 1, y = b.y + ht + g + i * (h + g) + stacco, tq = quando(0, 1), F = Math.min(56, f + 8);
        s.righe.slice(0, i).forEach((r, k) => r.forEach((x, j) => casella(x, k, j, `x${k}-${j}`, 'box-shadow:none;' + (j ? `color:${C.avorio};` : `background:${C.pieno};color:${C.suPieno};`), 'mo-c ' + (j ? 'mo-l' : 'mo-t'))));
        box('vv', b.x, y, b.w, h, 'mo', `box-sizing:border-box;border:6px dashed ${C.ko};border-radius:14px;`);
        box('vp', b.x, y, b.w, h, 'mo-c', `box-sizing:border-box;box-shadow:none;border:6px solid ${C.ok};border-radius:14px;`);
        box('ve', b.x + 24, y, b.w - 200, h, 'mo mo-l', `display:flex;align-items:center;font-size:${entro(s.righe[i][0], b.w - 206, F, 't')}px;color:${C.avorio};`, esc(s.righe[i][0]));
        box('vn', b.x + b.w - 176, y, 144, h, 'mo mo-t', `display:flex;align-items:center;justify-content:flex-end;font-size:${entro(s.righe[i][1], 144, F + 14, 't')}px;color:${C.ok};`, esc(s.righe[i][1]));
        tw('vp', { opacity: 0 }, { opacity: 1, duration: 0.25 }, tq); tw('vn', { opacity: 0, scale: 0.7 }, { opacity: 1, scale: 1, duration: 0.35, ease: 'back.out(1.6)' }, tq); ev('conferma', 'vn');
        return;
      }
      s.righe.forEach((r, i) => r.forEach((x, j) => { if (s.riempie[0] !== i || s.riempie[1] !== j) casella(x, i, j, `x${i}-${j}`, 'box-shadow:none;' + (j ? `color:${C.avorio};` : `background:${C.pieno};color:${C.suPieno};`), 'mo-c ' + (j ? 'mo-l' : 'mo-t')); }));
      const [i, j] = s.riempie, t = quando(0, 1); casella('', i, j, 'vv', `border:6px dashed ${C.ko};`, 'mo'); casella(s.righe[i][j], i, j, 'vp', `box-shadow:none;border:6px solid ${C.ok};color:${C.ok};`, 'mo-c mo-l');
      tw('vp', { opacity: 0, scale: 0.9 }, { opacity: 1, scale: 1, duration: 0.35, ease: 'back.out(1.6)' }, t); ev('conferma', 'vp');
      return;
    }
    const reel = !Array.isArray(s.tempi);   // nei reel intestazioni, griglia e prima riga arrivano subito: niente fondo vuoto dopo il cambio di scena
    s.colonne.forEach((q, j) => { box('t' + j, X(j), b.y, W(j), ht, 'mo mo-l', `display:flex;align-items:center;padding-left:18px;box-sizing:border-box;font-size:${Math.min(c.reel ? 40 : 38, f)}px;`, esc(q)); entra('t' + j, { opacity: 0, y: -10 }, { opacity: 1, y: 0, duration: reel ? 0.2 : 0.3 }, reel ? j * 0.04 : Math.max(0.05, quando(m + 1 + j, -1) >= 0 ? quando(m + 1 + j, 0) : 0.05 + j * 0.12)); });
    s.righe.forEach((r, i) => {
      const t = quando(i, 0.2 + i * 0.65), y = b.y + ht + g + i * (h + g);
      const suona = apre ? r.findIndex((x, j) => j > 0 && !(s.vuota && s.vuota[0] === i && s.vuota[1] === j)) : 0;
      r.forEach((x, j) => {
        const vu = s.vuota && s.vuota[0] === i && s.vuota[1] === j, e = `x${i}-${j}`;
        if (!vu && !s.viva) { box('v' + e, X(j), y, W(j), h, 'mo', `box-sizing:border-box;border-radius:14px;border:3px dashed ${C.bordo};`); entra('v' + e, { opacity: 0 }, { opacity: 0.6, duration: reel ? 0.2 : 0.3 }, reel ? i * 0.04 : 0.15 + i * 0.06); }   // la griglia si vede subito, le parole arrivano
        box(e, X(j), y, W(j), h, 'mo-c ' + (j ? 'mo-l' : 'mo-t'), `box-sizing:border-box;display:flex;align-items:center;padding-left:18px;font-size:${f}px;border-radius:14px;box-shadow:none;` + (j ? `color:${C.avorio};` : `background:${C.pieno};color:${C.suPieno};`) + (vu ? 'background:transparent;border-style:dashed;' : ''), esc(x));
        if (s.viva && !vu) tw(e, { opacity: 0.4, x: 0 }, { opacity: 1, x: 0, duration: 0.28 }, t + j * 0.22);   // video lunghi (31/12): la tabella si legge intera, spenta, e ogni riga si accende. Mai caselle vuote in attesa
        else (j && !vu ? tw : entra)(e, { opacity: 0, x: -16 }, { opacity: 1, x: 0, duration: 0.28 }, t + j * 0.22); if (j === suona) ev('comparsa', e);   // un suono per riga
      });
    });
    if (s.vuota) {
      const tv = quando(m, 0.9 + m * 0.6), e = `x${s.vuota[0]}-${s.vuota[1]}`;
      to(e, { borderColor: C.ko, borderWidth: 6, duration: 0.25 }, tv); [0.3, 0.7].forEach(q => { to(e, { scale: 1.06, duration: 0.15 }, tv + q); to(e, { scale: 1, duration: 0.2 }, tv + q + 0.15); });
      const wf = fondo(c, s); box('z', b.x, b.y + b.h - hs, wf, hs, (s.fascia ? 'mo-k ' : '') + 'mo mo-f mo-t', (s.fascia ? 'border-radius:18px;background:#B23A2A;color:#fff;' : `color:${C.ko};`) + `font-size:${riga(s.scritta, wf - (s.fascia ? 70 : 40), 50, s.fascia ? 0.64 : 0.6)}px;`, esc(s.scritta));
      tw('z', { opacity: 0, y: 14 }, { opacity: 1, y: 0, duration: 0.35 }, tv + 0.2); ev('errore', 'z');
    }
  }
};
