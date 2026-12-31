/** mercati (31/12): il prezzo base parte dalla fonte, il livello intermedio applica la regola di ogni mercato e i prezzi finali sono diversi, con la regola scritta accanto.
 *  Solo nei video lunghi (16:9): la usa lungo/schermi.js, i reel non la conoscono. Il conto deve tornare: base piu regola = prezzo, con mezzo euro di arrotondamento se il prezzo e intero e un centesimo se ha i decimali. Stesso controllo in K-Hub (_yscMercati_).
 *  { esempio, fonte, base, centro, mercati: [[nome 12, regola 11, prezzo 7]] 2 o 3, nota (facoltativa) }. tempi: base, regole, prezzi, nota. */
'use strict';
const { tempi, esempio } = require('../../video/scene/disegni/tempi.js');
const { entro, stringhe, vera } = require('../../video/scene/disegni/spazio.js');
const PIENO = /^prezzo base$/i;
// 1.250 € e 1250 € sono lo stesso prezzo: il punto e solo delle migliaia, i decimali vogliono la virgola
const num = s => { const m = String(s).replace(/\s/g, '').match(/^([+-]?)(\d{1,3}(?:\.\d{3})+(?:,\d{1,2})?|\d+(?:,\d{1,2})?)(€|%)$/); return m ? { v: (m[1] === '-' ? -1 : 1) * Number(m[2].replace(/\./g, '').replace(',', '.')), segno: m[1], pc: m[3] === '%', cent: m[2].includes(',') } : null; };
/** Prezzo che esce dalla regola; null se la regola non e un conto (+ 10 €, - 5%, prezzo base). */
function conto(base, regola) {
  const b = num(base); if (!b || b.pc || b.segno) return null; if (PIENO.test(String(regola).trim())) return b.v;
  const r = num(regola); return r && r.segno ? b.v + (r.pc ? b.v * r.v / 100 : r.v) : null;
}
module.exports = {
  tipo: 'mercati', conto,
  controlla(s, t, ko) {
    esempio(s, ko); if (s.larga !== true) ko.push('mercati solo nei video lunghi');
    t('fonte', 14); t('base', 7); t('centro', 20); if (s.nota != null) t('nota', 40);
    if (!Array.isArray(s.mercati) || s.mercati.length < 2 || s.mercati.length > 3 || !s.mercati.every(v => stringhe(v, [12, 11, 7]))) { ko.push('2 o 3 mercati [nome 12, regola 11, prezzo 7]'); return; }
    s.mercati.forEach(v => { const c = conto(s.base, v[1]), p = num(v[2]); if (c == null) ko.push(`regola "${v[1]}" non e un conto`); else if (!p || p.pc || p.segno || Math.abs(p.v - c) > (p.cent ? 0.01 : 0.5) + 1e-6) ko.push(`${v[0]}: con la regola il prezzo e ${String(Math.round(c * 100) / 100).replace('.', ',')} €`); else if (!PIENO.test(String(v[1]).trim()) && Math.abs(p.v - num(s.base).v) < 0.005) ko.push(`${v[0]}: la regola ${v[1]} lascia il prezzo uguale alla base`); });
    if (new Set(s.mercati.map(v => (num(v[2]) || {}).v)).size < 2) ko.push('i mercati hanno tutti lo stesso prezzo');
  },
  disegna(c, s) {
    const { id, b, C, box, tw, to, esc, r2 } = c, quando = tempi(c, s), n = s.mercati.length, hn = s.nota ? 76 : 0, H = b.h - (hn ? hn + 18 : 0), gap = 18, h = (H - gap * (n - 1)) / n, fw = Math.round(b.w * 0.2), cw = Math.round(b.w * 0.25), mw = Math.round(b.w * 0.42), cx = b.x + fw + Math.round(b.w * 0.04), mx = b.x + b.w - mw, L = mx - cx - cw, ym = b.y + H / 2, hf = 240;
    const t0 = quando(0, 0.5), t1 = Math.min(t0 + 2.5, Math.max(t0 + 0.5, quando(1, 1.5))), t2 = Math.min(t1 + 1.6, Math.max(t1 + 0.6, quando(2, 2.4))), t3 = Math.max(t2 + 0.5, quando(3, 3.2)), F = l => Math.min(...l);
    const centro = (y, px, colore, testo, e) => `<div class="mo mo-t"${e ? ` id="${id}-${e}"` : ''} style="left:0;width:100%;text-align:center;top:${r2(y)}px;font-size:${px}px;color:${colore};">${esc(testo)}</div>`;
    // regole e prezzi seguono il primo tempo da vicino: con la voce lontana i mercati restavano senza prezzo per nove secondi
    // linee: una dalla fonte, una per mercato
    c.html += `<svg class="mo" style="left:${b.x}px;top:${b.y}px;" width="${r2(b.w)}" height="${r2(H)}" fill="none" stroke="${C.pieno}" stroke-width="7"><path d="M${fw} ${r2(H / 2)}H${cx - b.x}"/>` + s.mercati.map((_, j) => { const y = j * (h + gap) + h / 2, x0 = cx - b.x + cw, x1 = mx - b.x; return `<path d="M${x0} ${r2(H / 2)}C${r2(x0 + L / 2)} ${r2(H / 2)} ${r2(x0 + L / 2)} ${r2(y)} ${x1} ${r2(y)}"/>`; }).join('') + '</svg>';
    box('f', b.x, ym - hf / 2, fw, hf, 'mo-c', 'box-sizing:border-box;', `<div class="mo mo-f mo-t" style="left:12px;width:${fw - 30}px;top:22px;height:88px;font-size:${entro(s.fonte, fw - 34, 40, 't')}px;">${esc(s.fonte)}</div>` + centro(134, entro(s.base, fw - 30, 72, 't'), C.oro, s.base, 'fb'));
    box('es', b.x, ym + 166, 320, 40, 'mo', `font-family:Inter,sans-serif;font-size:32px;line-height:40px;color:${C.testo};`, 'esempio');
    const lc = s.centro.length > 12 && / /.test(s.centro) ? (p => { let k = 1; p.forEach((_, q) => { if (q && Math.abs(p.slice(0, q).join(' ').length - p.slice(q).join(' ').length) < Math.abs(p.slice(0, k).join(' ').length - p.slice(k).join(' ').length)) k = q; }); return [p.slice(0, k).join(' '), p.slice(k).join(' ')]; })(s.centro.split(' ')) : [s.centro], pc = F(lc.map(x => entro(x, cw - 36, 50, 't')));
    // il livello intermedio: al centro, pieno d oro, con le manopole delle regole
    box('c', cx, ym - 160, cw, 320, 'mo', `box-sizing:border-box;border-radius:26px;background:${C.pieno};box-shadow:0 20px 50px ${C.ombra};`, `<svg class="mo" style="left:${r2(cw / 2 - 52)}px;top:26px;" width="104" height="104" viewBox="0 0 24 24" fill="none" stroke="${C.suPieno}" stroke-width="1.900" stroke-linecap="round"><path d="M3 6h9M17 6h4M3 12h3M11 12h10M3 18h11M19 18h2"/><circle cx="14.500" cy="6" r="2.300"/><circle cx="8.500" cy="12" r="2.300"/><circle cx="16.500" cy="18" r="2.300"/></svg>` +
      lc.map((x, q) => centro(150 + q * pc * 1.12 - (lc.length > 1 ? 6 : 0), pc, C.suPieno, x)).join('') + centro(252, 38, C.suPieno, 'Regole'));
    // nome, regola e prezzo sulla stessa fascia: si stringono insieme, con le misure vere, finche non si toccano
    const largo = (q, k, piu) => Math.max(...s.mercati.map(v => vera(v[k], q, 't'))) + piu; let pn = 46, pr = 38, pp = 72;
    while (Math.max(largo(pn, 0, 0), largo(pr, 1, 28)) + 18 + largo(pp, 2, 0) > mw - 56 && pp > 40) { pp -= 2; pn = Math.max(32, pn - 1); pr = Math.max(32, pr - 1); }
    s.mercati.forEach((v, j) => {
      const y = b.y + j * (h + gap), alto = pn * 1.1 + 12 + pr * 1.1 + 12, y0 = (h - alto) / 2;
      box('m' + j, mx, y, mw, h, 'mo-c', 'box-sizing:border-box;', `<div class="mo mo-t" style="left:28px;top:${r2(y0)}px;font-size:${pn}px;white-space:nowrap;">${esc(v[0])}</div>` +
        `<div class="mo mo-t" id="${id}-r${j}" style="left:28px;top:${r2(y0 + pn * 1.1 + 8)}px;padding:4px 14px;border-radius:12px;background:${C.carta2};color:${C.oro};font-size:${pr}px;white-space:nowrap;">${esc(v[1])}</div>` +
        `<div class="mo mo-t" id="${id}-p${j}" style="right:28px;top:${r2(h / 2 - pp * 0.55)}px;font-size:${pp}px;color:${C.ok};white-space:nowrap;">${esc(v[2])}</div>`);
      to('r' + j, { backgroundColor: C.pieno, color: C.suPieno, duration: 0.25 }, t1 + j * 0.12);   // le regole si leggono da subito, si accendono quando se ne parla
      box('v' + j, cx + cw - 70, ym - 30, 150, 60, 'mo mo-f mo-t', `border-radius:30px;background:${C.avorio};color:${C.fondo};font-size:34px;opacity:0;`, esc(v[2]));
      to('v' + j, { opacity: 1, duration: 0.1 }, t2 - 0.45); to('v' + j, { x: L - 10, duration: 0.5, ease: 'power1.inOut' }, t2 - 0.45); to('v' + j, { y: r2(y + h / 2 - ym), duration: 0.5, ease: 'power2.inOut' }, t2 - 0.45); to('v' + j, { opacity: 0, duration: 0.1 }, t2 + 0.05);
      tw('p' + j, { opacity: 0, x: -30 }, { opacity: 1, x: 0, duration: 0.3, ease: 'power3.out' }, t2); to('m' + j, { borderColor: C.ok, duration: 0.25 }, t2 + 0.1);
    });
    const q = entro(s.base, 130, 34, 't'); box('b', b.x + fw - 90, ym - 30, 150, 60, 'mo mo-f mo-t', `border-radius:30px;background:${C.avorio};color:${C.fondo};font-size:${q}px;opacity:0;`, esc(s.base));
    tw('fb', { scale: 1 }, { scale: 1.12, duration: 0.2 }, t0); to('fb', { scale: 1, duration: 0.25 }, t0 + 0.2);
    to('b', { opacity: 1, duration: 0.1 }, t0 + 0.05); to('b', { x: cx - b.x - fw + 110, duration: 0.55, ease: 'power2.inOut' }, t0 + 0.05); to('b', { opacity: 0, duration: 0.1 }, t0 + 0.55);
    if (s.nota) { box('n', b.x, b.y + b.h - hn, b.w, hn, 'mo mo-f mo-t', `font-size:${entro(s.nota, b.w - 40, 50, 't')}px;`, esc(s.nota)); tw('n', { opacity: 0, y: 14 }, { opacity: 1, y: 0, duration: 0.3 }, t3); }
  }
};
