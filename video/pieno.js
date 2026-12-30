/**
 * Reel a fondi pieni (2026-12-26): lo stile dei reel a racconto con i disegni di video/scene. Ogni scena ha il suo fondo a tutto schermo, il titolo
 * grande in alto e il disegno sotto; i fondi entrano uno sull altro e si muovono sempre. Si accende dai dati, chi non lo chiede resta identico:
 *   mostra.pieno = { fondi: [copertina, punto 1, 2, 3, chiusura] fra notte, oro e avorio, mai due uguali di seguito;
 *                    chiusura: una scena (facoltativa) che resta in alto fino alla fine; segui: true = "Segui KORE77" (contenuto senza articolo sul sito); su TikTok l invito e sempre quello, perche il link non si tocca,
 *                    e tiktok (facoltativo) e il testo di chiusura solo per TikTok, quando quello normale parla dell articolo }
 * "Numeri di esempio" si legge una volta sola, dove c e il primo numero inventato. Il cuore sta su un fondo pulito per piu di due secondi con i due battiti, poi torna l apertura.
 * Niente Math.random ne Date.
 */
'use strict';
const path = require('path'), { larghezza } = require('../lungo/larghezza.js'), TAGLIO = require('./taglio.js');
const r2 = x => Math.round(x * 100) / 100;
const esc = s => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const FONDI = { notte: { a: '#0D1526', b: '#1C2C4E', luce: 'rgba(132,166,232,0.16)', bordo: 'rgba(4,8,18,0.55)', tit: '#F6EEDD', txt: '#D5DCE6', occ: '#C9A962', tema: 'notte' },
  oro: { a: '#B8954C', b: '#D9BC78', luce: 'rgba(255,244,214,0.42)', bordo: 'rgba(90,64,10,0.22)', tit: '#0F172A', txt: '#1B2436', occ: '#3D2E08', tema: 'oro' },
  avorio: { a: '#EADFC4', b: '#FFFAEE', luce: 'rgba(255,255,255,0.75)', bordo: 'rgba(90,64,10,0.16)', tit: '#0F172A', txt: '#3B4A54', occ: '#8A6A1F', tema: 'avorio' } };
const FONT = path.join(__dirname, 'font', 'Montserrat-ExtraBold.otf'), INTER = path.join(__dirname, 'font', 'Inter-Regular.otf');
const largo = (s, pt, f) => larghezza(s, pt, f) - (f === FONT ? s.length * pt * 0.02 : 0);
/** Corpo piu grande con cui il testo sta in w x h, a capo solo fra le parole. */
function misura(s, w, h, max, min, f, inter) {
  const p = String(s).split(' ');
  for (let pt = max; pt >= min; pt -= 2) {
    let n = 1, cur = ''; p.forEach(x => { const c = cur ? cur + ' ' + x : x; if (cur && largo(c, pt, f) > w - 6) { n++; cur = x; } else cur = c; });
    if (n * pt * inter <= h && p.every(x => largo(x, pt, f) <= w - 6)) return pt;
  }
  return 0;
}
/** "Numeri di esempio" piu grande dove ha una riga tutta sua, sotto il disegno. */
const grande = h => h.replace(/font-size:32px;(line-height:\d+px;[^"<>]*"[^<>]*>(?:Numeri|Dati)&nbsp;)/g, 'font-size:44px;$1')
  .replace(/color:#2A2411;([^"<>]*"[^<>]*>(?:Numeri|Dati)&nbsp;)/g, 'color:#120E04;$1');   // sull oro, nei punti scuri del riflesso, il marrone staccava solo 3,8 a 1 (prova-misura.js)
const CHIUSURA = 400, CODA = 4.2, CUORE = 300;   // secondi dopo la chiusura: cuore pulito e ritorno all apertura

function controlla(d, M) {
  const q = d && d.mostra && d.mostra.pieno, ko = [];
  if (!q || !Array.isArray(q.fondi) || q.fondi.length !== 5 || q.fondi.some(f => !Object.prototype.hasOwnProperty.call(FONDI, f))) return ['pieno: servono 5 fondi fra ' + Object.keys(FONDI).join(', ')];
  if (q.fondi.some((f, i) => i && f === q.fondi[i - 1])) ko.push('pieno: due scene di seguito sullo stesso fondo');
  if (q.tiktok !== undefined && (typeof q.tiktok !== 'string' || !q.tiktok || !misura(q.tiktok, 820, 140, 54, 42, INTER, 1.28))) ko.push('pieno: testo di chiusura per TikTok assente o troppo lungo');
  if (q.segui !== undefined && q.segui !== true) ko.push('pieno: segui solo true');
  if (q.chiusura !== undefined) M.controllaScena(q.chiusura, d.durata === 'breve' ? 'breve' : 'standard').forEach(x => ko.push('pieno, chiusura: ' + x));
  // la colonna piu stretta e quella del 4:5: se un testo non sta li, il reel non si fa in questo stile
  [[d.titolo, 330, 60], [d.chiusuraTitolo, 380, 60]].concat((d.punti || []).map(p => [p.titolo, 250, 60])).forEach(([s, h, min]) => { if (!s || !misura(s, 820, h, 124, min, FONT, 1.06)) ko.push('pieno: titolo che non sta grande: ' + s); });
  [[d.chiusuraTesto]].concat((d.punti || []).map(p => [p.testo])).forEach(([s]) => { if (!s || !misura(s, 820, 140, 54, 42, INTER, 1.28)) ko.push('pieno: testo troppo lungo: ' + s); });
  return ko;
}

const css = M => `.pi-a { position: absolute; } .pi-m { font-family: Montserrat, sans-serif; font-weight: 800; letter-spacing: -0.02em; line-height: 1.06; text-wrap: balance; }
  .pi-t { font-family: Inter, sans-serif; font-weight: 400; line-height: 1.28; text-wrap: balance; }
` + Object.keys(FONDI).map(f => M.css(FONDI[f].tema).replace(/^\s*\.mo/gm, `  .pz-${f} .mo`)).join('\n');

function reel(d, o) {
  const { R, W, H, X, L, Y0, Y1, M, battiti, ANELLO, fine, cuoreFondo, tiktok, eventi } = o, mo = d.mostra, q = mo.pieno, A = Y1 - Y0, el = [], tl = [];
  R.DUR = Math.round((R.FINE + CODA) * 10) / 10;
  const to = (s, al, t, dur, ease) => tl.push(`tl.to('${s}', ${JSON.stringify(Object.assign({}, al, { duration: r2(dur), ease: ease || 'power3.out' }))}, ${r2(t)});`);
  const ft = (s, da, al, t) => tl.push(`tl.fromTo('${s}', ${JSON.stringify(da)}, ${JSON.stringify(al)}, ${r2(t)});`);
  const clip = (id, a, b, html, z, tr) => el.push(`<div id="${id}" class="clip" data-start="${r2(a)}" data-duration="${r2(b - a)}" data-track-index="${tr}" style="position:absolute;left:0;top:0;width:${W}px;height:${H}px;overflow:hidden;z-index:${z};">${html}</div>`);
  const fondo = (k, f, st) => { const c = FONDI[f]; return `<div class="pi-a ${k}" style="left:0;top:0;width:${W}px;height:${H}px;overflow:hidden;background:${c.a};${st || ''}"><div class="pi-a ${k}-l" style="left:-900px;top:-300px;width:${W + 2700}px;height:${H + 600}px;background:repeating-linear-gradient(112deg,${c.a} 0px,${c.b} 190px,${c.a} 380px,${c.a} 520px);"></div>` +
    `<div class="pi-a ${k}-g" style="left:${-W}px;top:0;width:${W * 0.8}px;height:${H}px;background:linear-gradient(90deg,rgba(255,255,255,0) 0%,${c.luce} 50%,rgba(255,255,255,0) 100%);"></div><div class="pi-a" style="left:0;top:0;width:${W}px;height:${H}px;background:radial-gradient(900px 1300px at 50% 42%,rgba(0,0,0,0) 40%,${c.bordo} 100%);"></div></div>`; };
  const zona = (k, y, h, cls, stile, html, alto) => `<div class="pi-a ${k}" style="left:${X}px;top:${r2(Y0 + y)}px;width:${L}px;height:${h}px;display:flex;align-items:${alto ? 'flex-start' : 'center'};"><div class="${cls}" style="width:${L}px;${stile}">${html}</div></div>`;
  const titolo = (k, s, y, h, c, alto) => zona(k, y, h, 'pi-m', `font-size:${misura(s, L, h, 124, 56, FONT, 1.06)}px;color:${c};`, esc(s), alto);
  const testo = (k, s, y, h, c) => zona(k, y, h, 'pi-t', `font-size:${misura(s, L, h, 54, 40, INTER, 1.28)}px;color:${c};`, esc(s), true);
  // "Numeri di esempio" una volta sola, dove compare il primo numero inventato (M.scritte); dove la scritta ha una riga sua si deve leggere anche dal telefono
  const scritte = M.scritte(mo);
  // nel reel la scritta ingrandita, se non entra nel suo riquadro, sporge verso sinistra e non oltre il bordo destro
  const dentro = h => o.feed ? h.replace(/text-align:right;([^"<>]*font-size:44px;[^"<>]*"[^<>]*>(?:Numeri|Dati)&nbsp;)/g, 'text-align:right;direction:rtl;$1') : h;
  const disegno = (id, s, y, h, a, D, f, fermo, apre, corsa) => `<div class="pz-${f} ${id}-z" style="position:absolute;left:0;top:0;width:${W}px;height:${H}px;transform-origin:${r2(X + L / 2)}px ${r2(Y0 + y + h / 2)}px;">` + dentro(grande(M.scena(id, s, { x: X, y: Y0 + y, w: L, h }, a, D, tl, fermo, { tema: FONDI[f].tema, breve: d.durata === 'breve', eventi: fermo ? null : eventi, apre, scritta: scritte[mo.punti.indexOf(s) + 1] && s !== q.chiusura ? scritte[mo.punti.indexOf(s) + 1] : 'no', ...corsa }))) + '</div>';

  const tempi = [0, R.COP, r2(R.COP + R.PUNTO), r2(R.COP + 2 * R.PUNTO), R.C0, R.FINE];
  // apertura: gia tutta leggibile al primo fotogramma, uguale a quella che torna alla fine
  const C0 = FONDI[q.fondi[0]], cop = (id, fermo) => zona(id + '-o', 0, 56, 'pi-m', `font-size:44px;letter-spacing:0;color:${C0.occ};`, esc(d.occhiello || 'KORE77')) + titolo(id + '-t', d.titolo, 70, 330, C0.tit) + disegno(id + '-mo', mo.copertina, 430, A - 430, 0, R.COP, q.fondi[0], fermo, true);
  const entra = ['none', `clip-path:circle(0px at ${W / 2}px ${r2(Y0 + 800)}px);`, `transform:translateY(${H + 80}px);`, `transform:translateX(${W + 80}px);`, `clip-path:circle(0px at ${W / 2}px ${r2(Y0 + 500)}px);`];
  clip('s-fondi', 0, R.FINE + 0.7, q.fondi.map((f, i) => fondo('pf' + i, f, i ? entra[i] : '')).join(''), 1, 1);
  q.fondi.forEach((f, i) => {
    const a = tempi[i], b = tempi[i + 1];
    to(`.pf${i}-l`, { x: 900 }, 0, R.FINE + 0.7, 'none'); to(`.pf${i}-g`, { x: r2(W * 2.6) }, a + 0.3, 3.4, 'sine.inOut');
    if (i === 1 || i === 4) to('.pf' + i, { clipPath: `circle(${Math.round(H * 1.3)}px at ${W / 2}px ${r2(Y0 + (i === 1 ? 800 : 500))}px)` }, a - 0.22, 0.6, 'power2.in');
    // taglio veloce fra i punti (video/taglio.js): il fondo cambia sul battito, il contenuto corre
    const TG = mo.passaggio === 'corsa' && i > 0 && i < 4, arriva = TG && i > 1, corre = TG && i < 3;
    if (arriva) tl.push(`tl.set('.pf${i}', { x: 0, y: 0 }, ${r2(a)});`); else if (i === 2) to('.pf2', { y: 0 }, a - 0.3, 0.55, 'power3.inOut'); else if (i === 3) to('.pf3', { x: 0 }, a - 0.3, 0.55, 'power3.inOut');
    if (i && i < 4) {
      const p = d.punti[i - 1], c = FONDI[f], k = 'p' + i;
      const html = titolo(k + '-t', p.titolo, 0, 250, c.tit) + disegno(k + '-mo', mo.punti[i - 1], 290, A - 480, a, b - a, f, false, false, TG ? M.inCorsa(i - 1) : {}) + testo(k + '-x', p.testo, A - 150, 150, c.txt);
      clip('s-' + k, a, b, TG ? TAGLIO.avvolgi(k, html, W, H) : html, 2, 2);
      if (arriva) tl.push(...TAGLIO.entra(k, a)); else { ft(`.${k}-t`, { opacity: 0, y: 70 }, { opacity: 1, y: 0, duration: 0.32, ease: 'power3.out' }, a + 0.04); ft(`.${k}-x`, { opacity: 0, y: 40 }, { opacity: 1, y: 0, duration: 0.35, ease: 'power3.out' }, a + 0.55); }
    }
    if (i < 4) {   // chi esce lascia il posto prima che entri il fondo nuovo; la camera avanza sempre un po
      const k = i ? 'p' + i : 'cop'; ft(`.${k}-mo-z`, { scale: 1 }, { scale: 1.03, duration: r2(b - a - 0.3), ease: 'none' }, a);
      if (corre) tl.push(...TAGLIO.esce(k, b)); else {
      [`.${k}-t`, `.${k}-x`, `.${k}-o`].forEach((s, j) => { if (i ? j < 2 : j !== 1) to(s, { opacity: 0, y: -60 }, b - 0.24, 0.2, 'power2.in'); }); to(`.${k}-mo-z`, { opacity: 0 }, b - 0.2, 0.18, 'power2.in'); }
    }
  });
  clip('s-cop', 0, R.COP, cop('cop', false), 2, 2);

  // chiusura: il disegno che dice il risultato resta in alto fino alla fine
  const f = q.fondi[4], c = FONDI[f], hs = q.chiusura ? CHIUSURA : 0, ht = q.chiusura ? 380 : 400, y0 = q.chiusura ? hs + 30 : 130, scuro = f === 'notte', invito = q.segui || tiktok ? 'Segui KORE77' : 'Leggi su kore77.com';
  clip('s-fin', R.C0, R.FINE + 0.6, (q.chiusura ? disegno('fin-mo', q.chiusura, 0, hs, R.C0, R.FINE - R.C0, f) : '') + titolo('fin-t', d.chiusuraTitolo, y0, ht, c.tit) + testo('fin-x', (tiktok && q.tiktok) || d.chiusuraTesto, y0 + ht + 24, 150, c.txt) +
    `<div class="pi-a pi-m fin-b" style="left:${X}px;top:${r2(Y0 + y0 + ht + 200)}px;height:116px;padding:0 54px;border-radius:58px;display:flex;align-items:center;white-space:nowrap;letter-spacing:0;font-size:50px;background:${scuro ? '#C9A962' : '#0F172A'};color:${scuro ? '#0F172A' : '#F6EEDD'};">${invito}</div>`, 2, 2);
  ft('.fin-t', { opacity: 0, y: 70 }, { opacity: 1, y: 0, duration: 0.35, ease: 'power3.out' }, R.C0 + 0.05); ft('.fin-x', { opacity: 0, y: 40 }, { opacity: 1, y: 0, duration: 0.35, ease: 'power3.out' }, R.C0 + 0.45); ft('.fin-b', { opacity: 0, scale: 0.85 }, { opacity: 1, scale: 1, duration: 0.35, ease: 'back.out(1.8)' }, R.C0 + 0.8);

  // cuore su fondo pulito: prima esce, poi torna l apertura. Mai uno sopra l altro
  const F = R.FINE, ar = r2(R.DUR - ANELLO), via = r2(ar - 0.34);
  clip('s-fine', F, R.DUR, `<div id="fine-velo" class="pi-a" style="left:0;top:0;width:${W}px;height:${H}px;background:${cuoreFondo};"></div><img id="cuore" src="assets/cuore.png" alt="" style="position:absolute;left:${(W - CUORE) / 2}px;top:${(H - CUORE) / 2 - 40}px;width:${CUORE}px;">`, 4, 4);
  ft('#fine-velo', { opacity: 0 }, { opacity: 1, duration: 0.45, ease: 'power1.inOut' }, F); ft('#cuore', { opacity: 0, scale: 0.9 }, { opacity: 1, scale: 1, duration: 0.35, ease: 'power2.out' }, F + 0.45);
  battiti.forEach(t => { to('#cuore', { scale: 1.13 }, t, 0.09, 'power2.out'); to('#cuore', { scale: 1 }, t + 0.09, 0.14, 'power2.in'); to('#cuore', { scale: 1.08 }, t + 0.26, 0.08, 'power2.out'); to('#cuore', { scale: 1 }, t + 0.34, 0.16, 'power2.in'); });
  to('#cuore', { opacity: 0 }, via, 0.3, 'power1.in');
  clip('s-rit', ar, R.DUR, `<div class="pi-a rit-tutto" style="left:0;top:0;width:${W}px;height:${H}px;opacity:0;">${fondo('rf', q.fondi[0])}${cop('rit', true)}</div>`, 6, 6); to('.rit-tutto', { opacity: 1 }, ar, ANELLO - 0.05, 'power1.inOut');
  return { el, tl, dur: R.DUR, T: fine, mostra: true };
}
module.exports = { CHIUSURA, grande, reel, controlla, css, FONDI: Object.keys(FONDI) };
