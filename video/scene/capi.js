/** capi: tre capi uguali sempre in scena; una domanda li cerca, le schede dicono perche ne trova solo alcuni (2026-12-26, struttura "controprova").
 *  { esempio, disegno, e almeno uno fra: domanda + trovati (da 0 a 2: quali capi restano accesi, tutti o alcuni) con risposta (24, facoltativa se si trovano tutti) oppure assente (12: la scritta rossa sotto i capi non trovati, che allora non rimpiccioliscono);
 *    voce + valori (il cartellino di ogni capo; un valore vuoto e il campo che manca, bordo rosso) con prima (facoltativo: i valori di prima, che scattano nei nuovi) e vocePrima (facoltativa: il nome del campo prima dello scatto);
 *    regola: [[voce, valore], [voce, valore]] scritta sotto i capi, che si rimpiccioliscono }.
 *  fermi: true con trovati: solo i capi gia trovati, per la chiusura.
 *  Ogni capo sta sul suo cartoncino chiaro, cosi il blu si legge su qualunque fondo. La ricerca li passa tutti e tre, poi compaiono gli esiti: chi e
 *  trovato ha cornice verde, spunta e cresce; chi non lo e rimpicciolisce ma resta del suo colore, mai grigio e mai trasparente. tempi (facoltativo, secondi): cartellini, luce, risposta. */
'use strict';
const { capo, CAPI } = require('./disegni/capo.js');
const { tempi, esempio } = require('./disegni/tempi.js');
const { stringhe, vera, entro } = require('./disegni/spazio.js');
const VERDE = '#2F8A50';   // sul cartoncino chiaro, uguale in tutti i temi
const tre = (v, vuoti) => Array.isArray(v) && v.length === 3 && v.every(x => typeof x === 'string' && x.length <= 10 && (vuoti || x));
module.exports = {
  tipo: 'capi',
  controlla(s, t, ko) {
    esempio(s, ko);
    if (CAPI.indexOf(s.disegno) < 0) ko.push('disegno sconosciuto');
    if (s.fermi !== undefined && !(s.fermi === true && s.domanda == null && s.valori == null && s.regola == null)) ko.push('fermi: solo true, con trovati e nient altro');
    if (s.domanda == null && s.valori == null && s.regola == null && !s.fermi) ko.push('serve domanda, valori, regola o fermi');
    if (s.domanda != null || s.risposta != null || s.trovati != null || s.fermi) {
      if (!s.fermi) { t('domanda', 28); if (s.risposta != null) t('risposta', 24); if (s.assente != null) t('assente', 12); if (s.risposta == null && s.assente == null && (s.trovati || []).length !== 3) ko.push('se non si trovano tutti serve risposta o assente'); if (s.assente != null && (s.valori != null || (s.trovati || []).length === 3)) ko.push('assente: solo senza valori e con un capo non trovato'); }
      if (!Array.isArray(s.trovati) || !s.trovati.length || s.trovati.length > 3 || new Set(s.trovati).size !== s.trovati.length || s.trovati.some(x => [0, 1, 2].indexOf(x) < 0)) ko.push('trovati: da 1 a 3 indici diversi da 0 a 2');
    }
    if (s.valori != null || s.prima != null || s.voce != null) {
      t('voce', 12);
      if (!tre(s.valori, s.prima == null)) ko.push('valori: 3 da 10 caratteri, vuoti solo senza prima');
      if (s.vocePrima != null) { t('vocePrima', 12); if (s.prima == null) ko.push('vocePrima solo con prima'); }
      if (s.prima != null && !tre(s.prima, true)) ko.push('prima: 3 da 10 caratteri');
    }
    if (s.regola != null) {
      if (!Array.isArray(s.regola) || s.regola.length !== 2 || !s.regola.every(r => stringhe(r, [16, 10]))) ko.push('regola: 2 righe [voce 16, valore 10]');
      if (s.domanda != null || s.valori != null) ko.push('regola da sola, senza domanda e senza valori');
    }
  },
  disegna(c, s) {
    const { ev, id, b, C, box, tw, entra, to, riga, esc, r2 } = c, quando = tempi(c, s), g = 18, w = (b.w - 2 * g) / 3;
    // nei reel le etichette arrivano a 40 px, misurate con il font vero: a 32 non si leggevano dal telefono; se su una riga toccano i bordi vanno su due (2026-12-27)
    const voci = [s.voce, s.vocePrima].filter(Boolean), due = (x, q) => !!c.reel && /\S \S/.test(x || '') && vera(x, 40, q) > w - 60, corpo = (l, q, a2) => (a2 ? l.flatMap(x => x.split(' ')) : l).reduce((m, x) => entro(x, w - (a2 ? 36 : 12), m, q), 40);
    const v2 = voci.some(x => due(x, 'l')), n2 = due(s.assente, 't'), hv0 = 128 + (v2 ? 40 : 0);
    const hd = s.domanda ? 92 : 0, hr = s.risposta ? 92 : 0, hv = s.valori ? hv0 : s.assente ? (n2 ? 116 : 78) : 0, he = 56;
    const y0 = b.y + (hd ? hd + 20 : 0), H = b.h - (hd ? hd + 20 : 0) - (hr ? hr + 20 : 0) - he, px = Math.round(s.regola ? Math.min(w - 24, H * 0.3) : Math.min(w - 24, H - hv - 26)), hq = s.regola ? Math.min(190, (H - px - 48) / 2) : 0, alto = y0 + Math.max(0, (H - px - (s.regola ? 48 + 2 * hq : hv + 26)) / 2), yv = alto + px + 26;
    const X = j => b.x + j * (w + g), t0 = quando(0, 0.35), t1 = s.domanda ? quando(1, s.prima ? 1.55 : 0.2) : 0, passa = 0.9 * c.k, esito = t1 + passa + 0.12, t2 = s.domanda ? Math.max(esito + 0.45, quando(2, s.prima ? 3 : 1.6)) : 0, r0 = w - 8;
    const fl = c.reel ? corpo(voci, 'l', v2) : 32, yl = c.reel ? 6 : 14, yp = c.reel ? 54 + (v2 ? 40 : 0) : 50;
    // la gruccia oscilla dal primo fotogramma: i capi non sono mai fermi
    [0, 1, 2].forEach(j => {
      box('k' + j, X(j) + 4, alto - 12, r0, px + 24, 'mo', `box-sizing:border-box;border-radius:22px;background:#FFFCF5;box-shadow:0 14px 34px ${C.ombra};`);
      box('c' + j, X(j) + (w - px) / 2, alto, px, px, 'mo', `transform-origin:50% 0;`, capo(s.disegno, px, C, c.id + '-' + j));
      tw('c' + j, { rotation: j % 2 ? 2.4 : -2.4 }, { rotation: 0, duration: 1.2 * c.k, ease: 'back.out(3)' }, j * 0.05);
    });
    const verde = (j, ora, gia) => {   // cornice, spunta e capo piu grande, tutto insieme
      box('a' + j, X(j) + 4, alto - 12, r0, px + 24, 'mo', `box-sizing:border-box;border-radius:22px;border:8px solid ${VERDE};`, `<svg style="position:absolute;right:-6px;top:-6px;" width="66" height="66" viewBox="0 0 52 52"><circle cx="26" cy="26" r="24" fill="${VERDE}"/><path d="M15 27l8 8 15-17" fill="none" stroke="#fff" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"/></svg>`);
      tw('a' + j, gia ? { opacity: 1, scale: 0.97 } : { opacity: 0, scale: 0.9 }, { opacity: 1, scale: 1.04, duration: 0.28, ease: 'back.out(2)' }, ora); to('k' + j, { scale: 1.04, duration: 0.28, ease: 'back.out(2)' }, ora);
      if (!gia) ev('conferma', 'a' + j);
    };
    if (s.fermi) s.trovati.forEach((j, i) => verde(j, 0.1 + i * 0.08, true));
    if (s.domanda) {
      box('d', b.x, r2(b.y + Math.max(0, alto - 12 - 34 - hd - b.y)), b.w, hd, 'mo mo-f', `border-radius:30px;border-bottom-left-radius:6px;background:${C.pieno};color:${C.suPieno};font-family:Inter,sans-serif;font-weight:700;font-size:${riga(s.domanda, b.w - 70, 50, 0.56)}px;`, esc(s.domanda));
      if (!entra('d', { opacity: 0, y: 18 }, { opacity: 1, y: 0, duration: 0.3, ease: 'power3.out' }, 0)) ev('messaggio', 'd');
      [0, 1, 2].forEach(j => {
        const ora = t1 + passa * j / 3;   // la ricerca: il capo guardato si alza, gli altri aspettano
        ['k', 'c'].forEach(e => { to(e + j, { y: -18, duration: 0.1, ease: 'power2.out' }, ora); to(e + j, { y: 0, duration: 0.12, ease: 'power2.in' }, ora + passa / 3 - 0.02); });
        if (s.trovati.indexOf(j) >= 0) verde(j, esito + j * 0.1);
        else if (s.assente) {   // il capo non si rimpicciolisce: la scritta deve leggersi dal telefono
          box('m' + j, X(j) + 4, alto - 12, r0, px + 24, 'mo', 'box-sizing:border-box;border-radius:22px;border:8px solid #B23A2A;');
          const fa = riga(s.assente, r0 - 20, 46, 0.62);
          box('n' + j, X(j) + 4, yv, r0, n2 ? 108 : 70, 'mo mo-f mo-t', `border-radius:16px;background:#B23A2A;color:#fff;white-space:${n2 ? 'normal' : 'nowrap'};font-size:${c.reel && fa < 40 ? corpo([s.assente], 't', n2) : fa}px;`, n2 ? `<span style="width:${Math.round(r0 - 28)}px;">${esc(s.assente)}</span>` : esc(s.assente));
          tw('m' + j, { opacity: 0 }, { opacity: 1, duration: 0.2 }, esito + j * 0.1); tw('n' + j, { opacity: 0, y: -10 }, { opacity: 1, y: 0, duration: 0.25, ease: 'back.out(1.6)' }, esito + j * 0.1); ev('errore', 'n' + j);
        } else ['k', 'c'].forEach(e => to(e + j, { scale: 0.86, duration: 0.28, ease: 'power2.out' }, esito));
      });
      // la ricerca: una cornice oro che si ferma su un capo alla volta e salta di netto al successivo, senza passaggi: gli esiti arrivano dopo
      box('l', b.x + 4, alto - 30, r0, px + 24, 'mo', `box-sizing:border-box;border-radius:22px;border:8px solid #C9A962;opacity:0;`);
      tw('l', { opacity: 0 }, { opacity: 1, duration: 0.05 }, t1); ev('spostamento', 'l');
      [1, 2].forEach(j => to('l', { x: r2(X(j) - b.x), duration: 0.01 }, t1 + passa * j / 3));
      to('l', { opacity: 0, duration: 0.05 }, t1 + passa - 0.05);
      if (s.risposta) { box('r', b.x, b.y + b.h - he - hr, b.w, hr, 'mo mo-f mo-t', `border-radius:30px;border-bottom-right-radius:6px;box-sizing:border-box;border:4px solid ${s.trovati.length === 3 ? C.ok : C.ko};background:${C.carta};color:${C.avorio};font-size:${riga(s.risposta, b.w - 70, 52, 0.62)}px;opacity:0;`, esc(s.risposta));
      tw('r', { opacity: 0, y: 18 }, { opacity: 1, y: 0, duration: 0.3, ease: 'back.out(1.4)' }, t2); ev('messaggio', 'r'); }
    }
    if (s.valori) {
      const tutti = s.valori.concat(s.prima || []), fr = tutti.reduce((m, x) => Math.min(m, riga(x, w - 28, 44, 0.64)), 44), f = c.reel && fr < 40 ? tutti.reduce((m, x) => entro(x, w - 12, m, 't'), 40) : fr;
      const scritta = (k, x, op) => `<div class="mo mo-t mo-f" id="${id}-${k}" style="left:0;top:${yp}px;width:100%;height:66px;font-size:${f}px;${op ? 'opacity:0;' : ''}">${esc(x)}</div>`;
      if (s.prima && c.reel) c.tieni(c.apre ? 0 : 0.15, t0 + 0.6 * c.k, 1);   // i valori di prima si leggono prima di cambiare
      s.valori.forEach((v, j) => {
        const da = s.prima ? s.prima[j] : v, vuoto = !da, t = t0 + (s.prima ? 0.12 * j : 0.55 * j * c.k);
        box('v' + j, X(j), yv, w, hv, 'mo-c', `box-sizing:border-box;border-radius:14px;${vuoto ? `border:5px dashed ${C.ko};` : ''}`, `<div class="mo mo-l" style="left:0;top:${yl}px;width:100%;text-align:center;${v2 ? `height:84px;display:flex;align-items:center;justify-content:center;line-height:1.02;padding:0 18px;box-sizing:border-box;` : ''}font-size:${fl}px;">${s.vocePrima ? `<span id="${id}-w${j}">${esc(s.vocePrima)}</span><span id="${id}-u${j}" style="position:absolute;left:0;width:100%;${v2 ? "padding:0 18px;box-sizing:border-box;" : ""}opacity:0;">${esc(s.voce)}</span>` : esc(s.voce)}</div>` + scritta('p' + j, da) + (s.prima ? scritta('n' + j, v, true) : ''));
        if (s.prima) {   // scatto secco: il valore vecchio sparisce prima che compaia il nuovo
          entra('v' + j, { opacity: 0 }, { opacity: 1, duration: 0.15 }, 0);
          to('p' + j, { opacity: 0, duration: 0.05 }, t + 0.6 * c.k); tw('n' + j, { opacity: 0, scale: 1.25 }, { opacity: 1, scale: 1, duration: 0.18, ease: 'power3.out' }, t + 0.6 * c.k + 0.06); ev('conferma', 'n' + j);
          if (s.vocePrima) { to('w' + j, { opacity: 0, duration: 0.05 }, t + 0.6 * c.k); to('u' + j, { opacity: 1, duration: 0.12 }, t + 0.6 * c.k + 0.06); }
          if (vuoto) { box('z' + j, X(j), yv, w, hv, 'mo', `box-sizing:border-box;border-radius:14px;border:5px solid ${C.ok};opacity:0;`); to('z' + j, { opacity: 1, duration: 0.15 }, t + 0.6 * c.k + 0.06); if (c.reel) to('v' + j, { borderColor: 'rgba(0,0,0,0)', duration: 0.15 }, t + 0.6 * c.k + 0.06); }   // il campo compilato non resta tratteggiato
          else to('v' + j, { borderColor: C.ok, duration: 0.15 }, t + 0.6 * c.k + 0.06);
        } else { tw('v' + j, { opacity: 0, rotationY: 90 }, { opacity: 1, rotationY: 0, duration: 0.3, ease: 'power2.out' }, t); ev(vuoto ? 'errore' : 'comparsa', 'v' + j); }
      });
    }
    if (s.regola) {
      const fv = s.regola.map((v, j) => riga(v[1], b.w * 0.32, j ? 50 : 76, 0.64)), f = s.regola.reduce((p, v, j) => entro(v[0], b.w - 124 - vera(v[1], fv[j], 't'), p, 'l'), riga(s.regola[0][0].length >= s.regola[1][0].length ? s.regola[0][0] : s.regola[1][0], b.w * 0.54, 46, 0.62)), yq = alto + px + 24;
      s.regola.forEach((v, j) => {
        box('q' + j, b.x + 20, yq + j * (hq + 24), b.w - 40, hq, 'mo-c', `box-sizing:border-box;${j ? '' : `border:5px solid ${C.ok};`}`, `<div class="mo mo-l" style="left:34px;top:0;height:100%;display:flex;align-items:center;font-size:${f}px;">${esc(v[0])}</div><div class="mo mo-t" style="right:34px;top:0;height:100%;display:flex;align-items:center;font-size:${fv[j]}px;">${esc(v[1])}</div>`);
        tw('q' + j, { opacity: 0, y: 40 }, { opacity: 1, y: 0, duration: 0.35, ease: 'back.out(1.4)' }, quando(0, 0.3) + j * 1.1 * c.k); ev(j ? 'comparsa' : 'conferma', 'q' + j);
      });
    }
    box('es', b.x, b.y + b.h - 40, b.w, 40, 'mo', `text-align:right;font-family:Inter,sans-serif;font-size:32px;line-height:40px;color:${C.testo};`, 'esempio');
  }
};
