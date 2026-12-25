/**
 * Scene che mostrano l esempio invece di descriverlo (prova del 2026-12-25): le scene del video lungo (lungo/montaggio.js: schema,
 * sequenza, elenco) ripensate per lo schermo del telefono, per i reel (9:16 e 4:5) e per le schede del carosello.
 * Ogni scena disegna in un riquadro { x, y, w, h } e aggiunge le animazioni alla timeline a partire dal secondo a.
 *   codice { file, righe: [..], allarme: indice, ok, ko }        finestra con il codice che si scrive e poi una riga che si rompe
 *   flusso { da, daDato, ponte, a, aDato: [voce, valore], guasto, domanda }  due sistemi collegati: il ponte cambia e il valore,
 *          segnato come esempio, non arriva piu
 *   passi  { voci: [[quando, nome]], detto, conclusione }        la stessa promessa ripetuta, cancellata ogni volta
 *   strati { cima, sotto: [dal basso in alto], sola }            l elemento da solo cade, con le fondamenta sotto resta in piedi
 * Scritte mai sotto i 32 px su 1080 (circa 12 px su un telefono).
 */
'use strict';
const fs = require('fs');
const path = require('path');
const r2 = x => Math.round(x * 100) / 100;
const esc = s => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const C = { carta: '#1B2944', carta2: '#111B30', bordo: 'rgba(201,169,98,0.45)', oro: '#C9A962', avorio: '#F6EEDD', testo: '#B9C4D4', ko: '#E9806F', ok: '#8CC492' };
const TIPI = ['codice', 'flusso', 'passi', 'strati'];
// corpo che fa stare il testo su una riga larga w (em: larghezza media di un carattere)
const riga = (s, w, max, em) => Math.max(32, Math.min(max, Math.floor(w / (Math.max(1, String(s || '').length) * em))));

function font(assets) {
  const dir = path.join(__dirname, 'font');
  const f = [['Montserrat', 700, 'Montserrat-Bold.otf'], ['Montserrat', 800, 'Montserrat-ExtraBold.otf'], ['Inter', 400, 'Inter-Regular.otf'], ['Inter', 700, 'Inter-Bold.otf'], ['JetBrains Mono', 500, 'JetBrainsMono-Medium.woff2']];
  f.forEach(x => fs.copyFileSync(path.join(dir, x[2]), path.join(assets, x[2])));
  return f.map(x => `@font-face { font-family: '${x[0]}'; font-weight: ${x[1]}; src: url(assets/${x[2]}); }`).join('\n');
}

const css = () => `
  .mo { position: absolute; }
  .mo-c { position: absolute; background: ${C.carta}; border: 3px solid ${C.bordo}; border-radius: 22px; box-shadow: 0 20px 50px rgba(0,0,0,0.35); overflow: hidden; }
  .mo-t { font-family: Montserrat, sans-serif; font-weight: 800; color: ${C.avorio}; line-height: 1.1; }
  .mo-l { font-family: Montserrat, sans-serif; font-weight: 700; color: ${C.oro}; line-height: 1.15; }
  .mo-m { font-family: 'JetBrains Mono', monospace; font-weight: 500; color: ${C.avorio}; white-space: pre; line-height: 1.4; }
  .mo-f { display: flex; align-items: center; justify-content: center; text-align: center; }
`;

/** Disegna la scena. fermo: solo il primo fotogramma, senza animazioni (ritorno del reel ad anello). */
function scena(id, s, b, a, D, tl, fermo) {
  const tw = (q, da, al, t) => { if (!fermo) tl.push(`tl.fromTo('#${id}-${q}', ${JSON.stringify(da)}, ${JSON.stringify(al)}, ${r2(a + t)});`); };
  const to = (q, al, t) => { if (!fermo) tl.push(`tl.to('#${id}-${q}', ${JSON.stringify(al)}, ${r2(a + t)});`); };
  const k = D / 4.5;   // i tempi sono scritti per 4,5 s e seguono la durata della scena
  let h = '';
  const box = (q, x, y, w, hh, cls, stile, html) => { h += `<div id="${id}-${q}" class="${cls}" style="left:${r2(x)}px;top:${r2(y)}px;width:${r2(w)}px;height:${r2(hh)}px;${stile || ''}">${html || ''}</div>`; };
  const nasc = fermo ? 'opacity:0;' : '';

  if (s.tipo === 'codice') {
    const n = s.righe.length, testa = 74, piede = 92, passo = (b.h - testa - piede - 30) / n;
    const lungo = s.righe.reduce((m, x) => (x.length > m.length ? x : m), '');
    const fs_ = Math.min(38, riga(lungo, b.w - 80, 38, 0.602), Math.floor(passo * 0.62));
    let g = `<div class="mo" style="left:0;top:0;width:100%;height:${testa}px;background:${C.carta2};"></div>`;
    ['#E9806F', '#E3C26F', '#8CC492'].forEach((c, j) => { g += `<div class="mo" style="left:${30 + j * 34}px;top:27px;width:20px;height:20px;border-radius:50%;background:${c};"></div>`; });
    g += `<div class="mo mo-m" style="left:150px;top:14px;font-size:32px;color:${C.testo};">${esc(s.file)}</div>`;
    g += `<div class="mo" id="${id}-al" style="left:0;top:${testa + 15 + s.allarme * passo}px;width:100%;height:${passo}px;background:rgba(233,128,111,0.22);border-left:10px solid ${C.ko};opacity:0;"></div>`;
    s.righe.forEach((x, j) => {
      const col = /^\s*\/\//.test(x) ? C.testo : C.avorio;
      const t = esc(x).replace(/\b(async|function|const|await|return)\b/g, `<span style="color:${C.oro};">$1</span>`);
      g += `<div class="mo mo-m" id="${id}-r${j}" style="left:40px;top:${r2(testa + 15 + j * passo + (passo - fs_ * 1.4) / 2)}px;font-size:${fs_}px;color:${col};${j > 1 ? nasc : ''}">${t}</div>`;
    });
    g += `<div class="mo" style="left:0;bottom:0;width:100%;height:${piede}px;background:${C.carta2};"></div>`;
    g += `<div class="mo mo-l" id="${id}-ok" style="left:40px;bottom:26px;font-size:${riga(s.ok, b.w - 80, 36, 0.62)}px;color:${C.ok};opacity:0;">${esc(s.ok)}</div>`;
    g += `<div class="mo mo-l" id="${id}-ko" style="left:40px;bottom:26px;font-size:${riga(s.ko, b.w - 80, 36, 0.62)}px;color:${C.ko};opacity:0;">${esc(s.ko)}</div>`;
    box('w', b.x, b.y, b.w, b.h, 'mo-c', '', g);
    // il codice si scrive da sinistra a destra, una riga ogni quarto di secondo
    s.righe.forEach((x, j) => { if (j > 1) tw('r' + j, { clipPath: 'inset(0 100% 0 0)' }, { clipPath: 'inset(0 0% 0 0)', duration: 0.24, ease: 'none' }, (j - 1) * 0.24); });
    const f = 0.1 + (n - 1) * 0.24;
    tw('ok', { opacity: 0, y: 10 }, { opacity: 1, y: 0, duration: 0.3 }, f);
    const g0 = Math.max(f + 1.1, D * 0.55);
    to('ok', { opacity: 0, duration: 0.15 }, g0); to('al', { opacity: 1, duration: 0.15 }, g0); to('w', { borderColor: C.ko, duration: 0.2 }, g0);
    tw('ko', { opacity: 0, y: 10 }, { opacity: 1, y: 0, duration: 0.3 }, g0 + 0.12);
    [[-9, 0], [7, 0.06], [-4, 0.12], [0, 0.18]].forEach(m => to('w', { x: m[0], duration: 0.06 }, g0 + m[1]));
  } else if (s.tipo === 'flusso') {
    const cw = 300, ch = Math.round(b.h * 0.36), y = b.y + 10, ym = y + ch / 2, x2 = b.x + b.w - cw, l0 = b.x + cw, L = b.w - 2 * cw, dw = Math.min(176, L - 60), cx = l0 + L / 2;
    box('l1', l0, ym - 3, L / 2, 6, 'mo', `background:${C.oro};transform-origin:0 50%;`);
    box('l2', cx, ym - 3, L / 2, 6, 'mo', `background:${C.oro};transform-origin:0 50%;`);
    [0, 1, 2].forEach(j => box('d' + j, l0 - 11, ym - 11, 22, 22, 'mo', `border-radius:50%;background:${C.avorio};opacity:0;`));
    const barre = s.daDato ? `<div class="mo mo-m" style="left:32px;top:${ch - 76}px;font-size:${riga(s.daDato, cw - 64, 36, 0.602)}px;color:${C.oro};">${esc(s.daDato)}</div>` : [0.8, 0.55, 0.68].map((q, j) => `<div class="mo" style="left:34px;top:${ch - 104 + j * 28}px;width:${Math.round((cw - 74) * q)}px;height:12px;border-radius:6px;background:${j === 1 ? C.oro : 'rgba(185,196,212,0.45)'};"></div>`).join('');
    const cella = s.aDato ? `<div class="mo" style="right:28px;top:36px;font-family:Inter,sans-serif;font-size:32px;color:${C.testo};">esempio</div><div class="mo mo-l" style="left:32px;top:${ch - 112}px;font-size:32px;">${esc(s.aDato[0])}</div>` +
      `<div class="mo mo-t" id="${id}-v" style="left:32px;top:${ch - 68}px;font-size:44px;">${esc(s.aDato[1])}</div><div class="mo mo-t" id="${id}-v2" style="left:32px;top:${ch - 68}px;font-size:44px;color:${C.ko};opacity:0;">?</div>` : [0, 1, 2, 3, 4, 5].map(j => `<div class="mo" style="left:${34 + (j % 3) * 78}px;top:${ch - 104 + Math.floor(j / 3) * 42}px;width:66px;height:30px;border-radius:6px;background:${j === 4 ? C.oro : 'rgba(185,196,212,0.35)'};"></div>`).join('');
    box('a', b.x, y, cw, ch, 'mo-c', '', `<div class="mo mo-t" style="left:32px;top:30px;width:${cw - 60}px;font-size:${riga(s.da, cw - 64, 44, 0.64)}px;">${esc(s.da)}</div>${barre}`);
    box('b', x2, y, cw, ch, 'mo-c', '', `<div class="mo mo-t" style="left:32px;top:30px;width:${cw - 60}px;font-size:${riga(s.a, cw - 64, 44, 0.64)}px;">${esc(s.a)}</div>${cella}`);
    box('p', cx - dw / 2, ym - 44, dw, 88, 'mo mo-f mo-l', `border-radius:44px;border:4px solid ${C.oro};background:#0F172A;color:${C.avorio};font-size:40px;`, esc(s.ponte));
    box('g', cx - 230, y + ch + 22, 460, 56, 'mo mo-f mo-l', `color:${C.ko};font-size:${riga(s.guasto, 440, 46, 0.62)}px;opacity:0;`, esc(s.guasto));
    box('x', cx + dw / 2 + 2, ym - 30, L / 2 - dw / 2 - 4, 60, 'mo mo-f mo-t', `color:${C.ko};font-size:52px;opacity:0;`, '&times;');
    const yq = y + ch + 100, hq = b.y + b.h - yq;
    const om = `<svg class="mo" style="left:44px;top:${r2(hq / 2 - 62)}px;" width="124" height="124" viewBox="0 0 124 124" fill="none" stroke="${C.oro}" stroke-width="5" stroke-dasharray="11 9"><circle cx="62" cy="62" r="57"/><circle cx="62" cy="48" r="19"/><path d="M27 100c5-22 19-31 35-31s30 9 35 31"/></svg>`;
    box('q', b.x, yq, b.w, hq, 'mo-c', `border-style:dashed;border-color:${C.oro};`, om + `<div class="mo mo-t" style="left:206px;top:0;width:${b.w - 240}px;height:100%;display:flex;align-items:center;font-size:${riga(s.domanda, b.w - 250, 62, 0.62)}px;">${esc(s.domanda)}</div>`);
    tw('a', { opacity: 0, x: -30 }, { opacity: 1, x: 0, duration: 0.35, ease: 'power3.out' }, 0.05);
    tw('b', { opacity: 0, x: 30 }, { opacity: 1, x: 0, duration: 0.35, ease: 'power3.out' }, 0.15);
    tw('l1', { scaleX: 0 }, { scaleX: 1, duration: 0.25, ease: 'none' }, 0.3); tw('l2', { scaleX: 0 }, { scaleX: 1, duration: 0.25, ease: 'none' }, 0.55);
    tw('p', { opacity: 0, scale: 0.8 }, { opacity: 1, scale: 1, duration: 0.3, ease: 'back.out(1.6)' }, 0.4);
    [0, 1, 2].forEach(j => { const t = 0.75 + j * 0.3; to('d' + j, { opacity: 1, duration: 0.05 }, t); to('d' + j, { x: L, duration: 0.55, ease: 'none' }, t); to('d' + j, { opacity: 0, duration: 0.05 }, t + 0.52); });
    const g0 = 2.0 * k;
    to('p', { borderColor: C.ko, color: C.ko, duration: 0.15 }, g0); to('l2', { backgroundColor: 'rgba(233,128,111,0.35)', duration: 0.15 }, g0); to('b', { borderColor: C.ko, opacity: s.aDato ? 1 : 0.55, duration: 0.25 }, g0);
    if (s.aDato) { to('v', { opacity: 0, duration: 0.2 }, g0 + 0.1); to('v2', { opacity: 1, duration: 0.2 }, g0 + 0.3); }
    to('x', { opacity: 1, duration: 0.15 }, g0); tw('g', { opacity: 0, y: -8 }, { opacity: 1, y: 0, duration: 0.25 }, g0 + 0.05);
    [[-7, 0], [6, 0.06], [0, 0.12]].forEach(m => to('p', { x: m[0], duration: 0.06 }, g0 + m[1]));
    tw('q', { opacity: 0, y: 40 }, { opacity: 1, y: 0, duration: 0.4, ease: 'power3.out' }, 2.5 * k);
  } else if (s.tipo === 'passi') {
    const n = s.voci.length, gap = 18, hc = 112, hr = (b.h - hc - gap * n) / n, wn = Math.round(b.w * 0.47);
    const fd = riga(s.detto, b.w - wn - 50, 46, 0.52), fn = riga(s.voci.reduce((m, v) => (v[1].length > m.length ? v[1] : m), ''), wn - 80, 58, 0.64);
    s.voci.forEach((v, j) => {
      const y = b.y + j * (hr + gap), xd = wn + 10, wd = b.w - xd - 36;
      box('c' + j, b.x, y, b.w, hr, 'mo-c', '', `<div class="mo mo-l" style="left:36px;top:${r2(hr / 2 - 52)}px;font-size:34px;">${esc(v[0])}</div>` +
        `<div class="mo mo-t" style="left:35px;top:${r2(hr / 2 - 8)}px;font-size:${fn}px;">${esc(v[1])}</div>` +
        `<div class="mo" style="left:${xd}px;top:0;width:${wd}px;height:100%;display:flex;align-items:center;font-family:Inter,sans-serif;color:${C.testo};font-size:${fd}px;"><span style="position:relative;white-space:nowrap;">${esc(s.detto)}<i id="${id}-k${j}" class="mo" style="left:-6px;top:52%;width:calc(100% + 12px);height:6px;border-radius:3px;background:${C.ko};transform-origin:0 50%;"></i></span></div>`);
      const t = (0.1 + j * 0.65) * k;
      tw('c' + j, { opacity: 0, x: -50 }, { opacity: 1, x: 0, duration: 0.35, ease: 'power3.out' }, t);
      tw('k' + j, { scaleX: 0 }, { scaleX: 1, duration: 0.25, ease: 'power2.inOut' }, j < n - 1 ? t + 0.6 * k : 2.35 * k);
      if (j < n - 1) to('c' + j, { opacity: 0.78, duration: 0.3 }, t + 0.65 * k); else to('c' + j, { borderColor: C.oro, duration: 0.2 }, t + 0.2);
    });
    box('z', b.x, b.y + b.h - hc, b.w, hc, 'mo mo-f mo-t', `border-radius:22px;background:${C.ko};color:#0F172A;font-size:${riga(s.conclusione, b.w - 60, 50, 0.64)}px;`, esc(s.conclusione));
    tw('z', { opacity: 0, scale: 0.92 }, { opacity: 1, scale: 1, duration: 0.35, ease: 'back.out(1.6)' }, 2.65 * k);
  } else if (s.tipo === 'strati') {
    const m = s.sotto.length, terra = b.y + b.h - 24, hs = Math.min(150, (b.h - 130) / (m + 1)), g = 14, wc = Math.round(b.w * 0.44);
    box('t', b.x, terra, b.w, 5, 'mo', `background:rgba(185,196,212,0.4);border-radius:3px;`);
    s.sotto.forEach((v, j) => {
      const w = Math.round(b.w * (m === 1 ? 0.8 : 0.94 - j * (0.26 / (m - 1)))), y = terra - (j + 1) * hs - j * g;
      box('s' + j, b.x + (b.w - w) / 2, y, w, hs, 'mo-c mo-f mo-t', `border-color:${C.oro};font-size:${riga(v, w - 60, 50, 0.64)}px;`, esc(v));
      tw('s' + j, { opacity: 0, x: j % 2 ? 380 : -380 }, { opacity: 1, x: 0, duration: 0.45, ease: 'power3.out' }, (1.75 + j * 0.4) * k);
    });
    box('c', b.x + (b.w - wc) / 2, terra - hs, wc, hs, 'mo-c mo-f mo-t', `border-color:${C.oro};font-size:${riga(s.cima, wc - 50, 58, 0.66)}px;transform-origin:0% 100%;`, esc(s.cima));
    box('o', b.x, terra - hs - 170, b.w, 60, 'mo mo-f mo-l', `color:${C.ko};font-size:${riga(s.sola, b.w - 40, 42, 0.62)}px;opacity:0;`, esc(s.sola));
    tw('c', { opacity: 0, y: -220 }, { opacity: 1, y: 0, duration: 0.35, ease: 'bounce.out' }, 0.05);
    to('c', { rotation: -11, borderColor: C.ko, duration: 0.35, ease: 'power2.in' }, 0.6 * k); tw('o', { opacity: 0 }, { opacity: 1, duration: 0.25 }, 0.75 * k);
    to('o', { opacity: 0, duration: 0.2 }, 1.55 * k);
    to('c', { rotation: 0, y: -m * (hs + g) - 40, borderColor: 'rgba(201,169,98,0.45)', duration: 0.4, ease: 'power2.out' }, 1.6 * k);
    to('c', { y: -m * (hs + g), duration: 0.25, ease: 'bounce.out' }, (1.75 + m * 0.4) * k + 0.1);
    to('c', { backgroundColor: C.oro, color: '#0F172A', borderColor: C.oro, duration: 0.25 }, (1.75 + m * 0.4) * k + 0.3);
  } else throw new Error('tipo di scena sconosciuto: ' + s.tipo);
  return h;
}

/** Problemi dei dati (vuoto se vanno bene): con un problema il reel resta quello di sempre. */
function controlla(d) {
  const ko = [], m = d && d.mostra;
  if (!m || !m.copertina || !Array.isArray(m.punti) || m.punti.length !== 3) return ['servono copertina e 3 punti'];
  [m.copertina].concat(m.punti).forEach((s, i) => {
    const n = 'scena ' + i, t = (q, max) => { if (typeof s[q] !== 'string' || !s[q] || s[q].length > max) ko.push(`${n}: ${q} manca o supera ${max} caratteri`); };
    if (!s || TIPI.indexOf(s.tipo) < 0) { ko.push(n + ': tipo sconosciuto'); return; }
    if (s.tipo === 'codice') { t('file', 24); t('ok', 38); t('ko', 38); if (!Array.isArray(s.righe) || s.righe.length < 3 || s.righe.length > 6 || s.righe.some(x => String(x).length > 38)) ko.push(n + ': da 3 a 6 righe di 38 caratteri'); if (!(s.allarme >= 0 && s.allarme < (s.righe || []).length)) ko.push(n + ': allarme fuori dalle righe'); }
    if (s.tipo === 'flusso') { t('da', 12); t('a', 12); t('ponte', 5); t('guasto', 16); t('domanda', 26); if (s.daDato && String(s.daDato).length > 14) ko.push(n + ': daDato supera 14 caratteri'); if (s.aDato && !(Array.isArray(s.aDato) && s.aDato.length === 2 && s.aDato.every(v => v && String(v).length <= 10))) ko.push(n + ': aDato [voce, valore] di 10 caratteri'); }
    if (s.tipo === 'passi') { t('detto', 22); t('conclusione', 28); if (!Array.isArray(s.voci) || s.voci.length < 2 || s.voci.length > 3 || s.voci.some(v => !v || !v[0] || !v[1] || v[0].length > 6 || v[1].length > 11)) ko.push(n + ': 2 o 3 voci [quando, nome]'); }
    if (s.tipo === 'strati') { t('cima', 10); t('sola', 32); if (!Array.isArray(s.sotto) || s.sotto.length < 1 || s.sotto.length > 2 || s.sotto.some(v => !v || v.length > 24)) ko.push(n + ': 1 o 2 strati'); }
  });
  return ko;
}

module.exports = { scena, css, font, controlla };
