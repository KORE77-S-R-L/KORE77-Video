/**
 * Reel a numeri (2026-12-26, Netcomm Forum): due dati di mercato che sembrano contraddirsi, a tutto schermo, e perche succede.
 * Si usa solo se i dati hanno "cifre" (il blocco intero, controllato qui): senza, i reel restano quelli di sempre. Una scena segue l altra senza schede ne biglietti:
 *   1) i due numeri, uno sale e uno scende di poco (non e un grafico in scala), con le fonti scritte per tutta la scena;
 *   2) una griglia di vetrine accese dove se ne spegne la parte vera (23 e 1 = 4,35%);
 *   3) una vetrina si gira: dietro c e la scheda dati che legge un agente AI, con tre difetti;
 *   4) tre priorita, ognuna corregge una riga della stessa scheda;
 *   5) la risposta, con i due numeri dell apertura. Poi il finale con il cuore di hf-reel.js.
 * I numeri non scorrono mai: una cifra a meta strada sarebbe falsa.
 */
'use strict';
const COL = { notte: '#0F172A', blu: '#1B2944', oro: '#C9A962', avorio: '#F6EEDD', carta: '#FFFCF5', scuro: '#1F2A30', testo: '#3B4A54', chiaro: '#D5DCE6', ko: '#B23A2A', ok: '#2F7345', spento: '#33415C' };
const TEMPI = [4.5, 3.5, 6, 8.5, 4.7];   // ogni frase resta almeno 2 secondi
const PRIORITA = 2.4, USCITA = 0.26;
const LIMITI = { titolo: 64, nome: 30, valore: 6, fonti: 80, voce: 14, stato: 28, priorita: 46 };
const r2 = x => Math.round(x * 100) / 100;
const esc = s => String(s === undefined || s === null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** Problemi dei dati (vuoto se vanno bene): testi, limiti, e la griglia che deve dire la stessa proporzione del numero che scende. */
function controlla(d) {
  const ko = [], n = d.numeri || {}, t = (v, m, k) => { if (typeof v !== 'string' || !v.trim() || v.length > m) ko.push(k + ': da 1 a ' + m + ' caratteri'); };
  t(d.titolo, LIMITI.titolo, 'titolo'); t(n.fonti, LIMITI.fonti, 'fonti');
  ['su', 'giu'].forEach(k => { t(n[k] && n[k].valore, LIMITI.valore, k + ' valore'); t(n[k] && n[k].nome, LIMITI.nome, k + ' nome'); });
  if (!/20\d\d/.test(n.fonti || '')) ko.push('fonti: manca l anno');
  const s = d.selezione || {}, a = d.agente || {}, c = d.scheda || {};
  t(s.titolo, 38, 'selezione titolo'); t(s.testo, 54, 'selezione testo'); t(a.titolo, 38, 'agente titolo'); t(a.testo, 54, 'agente testo'); t(d.prioritaTitolo, 38, 'priorita titolo');
  const calo = Math.abs(parseFloat(String((n.giu && n.giu.valore) || '').replace(',', '.')));
  if (!(s.vetrine >= 12 && s.vetrine <= 24 && s.spente >= 1) || Math.abs(100 * s.spente / s.vetrine - calo) > 0.3) ko.push('selezione: le vetrine spente non sono la parte del numero che scende');
  if (!Array.isArray(c.righe) || c.righe.length !== 3) ko.push('scheda: tre righe'); else c.righe.forEach((r, i) => { t(r[0], LIMITI.voce, 'riga ' + i); t(r[1], LIMITI.stato, 'riga ' + i + ' prima'); t(r[2], LIMITI.stato, 'riga ' + i + ' dopo'); });
  if (!Array.isArray(c.esito) || c.esito.length !== 2) ko.push('scheda: due esiti'); else c.esito.forEach((x, i) => t(x, 30, 'esito ' + i));
  if (c.esempio !== true) ko.push('scheda: esempio deve essere true');
  if (!Array.isArray(d.priorita) || d.priorita.length !== 3) ko.push('priorita: tre'); else d.priorita.forEach((p, i) => t(p, LIMITI.priorita, 'priorita ' + i));
  t(d.chiusuraTitolo, 40, 'chiusura titolo'); t(d.chiusuraTesto, 64, 'chiusura testo');
  return ko;
}

/** Vetrina: tenda a strisce, vetro e porta. luce e il colore del vetro acceso. */
const vetrina = (px, luce, tenda) => `<svg width="${px}" height="${px}" viewBox="0 0 100 100" style="display:block;overflow:visible;"><rect x="10" y="36" width="80" height="54" rx="3" fill="${luce}"/><rect x="60" y="50" width="20" height="40" fill="${COL.notte}" opacity="0.55"/><rect x="18" y="50" width="32" height="24" fill="${COL.notte}" opacity="0.28"/><path d="M12 12 H88 L96 36 H4 Z" fill="${tenda}"/><path d="M4 36 a11.5 9 0 0 0 23 0 a11.5 9 0 0 0 23 0 a11.5 9 0 0 0 23 0 a11.5 9 0 0 0 23 0 Z" fill="${tenda}"/><path d="M31 12 L27 36 M50 12 V36 M69 12 L73 36" stroke="${COL.notte}" stroke-width="1.6" opacity="0.35"/></svg>`;

/**
 * Scene del reel. o: { W, H, sx, w (colonna dei testi), top (prima riga utile), fine (ultima riga utile), corpo, parole, invito (testo del
 * pulsante, o vuoto), tempi (durate sul battito) }. Ritorna { el, tl, fine, tagli, eventi, ritorno }: elementi e movimenti, quando parte il
 * finale, i cambi di scena, le azioni per il suono e l apertura da rimettere negli ultimi istanti (reel ad anello).
 */
function scene(d, o) {
  const { W, H, sx, w, top, fine, corpo, parole } = o, el = [], tl = [], alto = fine - top, k = Math.min(1, alto / 1180), t = [0], tempi = o.tempi || TEMPI, eventi = [], suona = (q, tipo) => eventi.push({ t: r2(q), tipo });
  tempi.forEach(x => t.push(r2(t[t.length - 1] + x)));
  const px = v => Math.round(v * k);
  const clip = (id, a, b, fondo, html) => el.push(`<div id="${id}" class="clip" data-start="${a}" data-duration="${r2(b - a)}" data-track-index="2" style="position:absolute;left:0;top:0;width:${W}px;height:${H}px;z-index:2;overflow:hidden;background:${fondo};">${html}</div>`);
  const box = (id, x, y, l, h, stile, html) => `<div id="${id}" style="position:absolute;left:${x}px;top:${y}px;width:${l}px;height:${h}px;${stile || ''}">${html || ''}</div>`;
  const F = 'font-family:Montserrat,sans-serif;font-weight:800;letter-spacing:-0.015em;';
  // titolo e testo di una scena: il titolo entra parola per parola, il testo subito sotto
  const testa = (id, a, titolo, testo, colT, colX, max, primo) => {
    const p = primo ? tp : corpo(titolo, w, px(max || 84), 44, 0.56, 2), q = testo ? corpo(testo, w, px(50), 34, 0.53, 2) : 0;
    if (!primo) tl.push(`tl.fromTo('#${id} .pi', { yPercent: 110 }, { yPercent: 0, duration: 0.45, ease: 'power3.out', stagger: 0.04 }, ${r2(a + 0.05)});`);
    if (testo) tl.push(`tl.fromTo('#${id} .tx', { opacity: 0, y: 14 }, { opacity: 1, y: 0, duration: 0.4, ease: 'power2.out' }, ${r2(a + 0.55)});`);
    return `<div id="${id}" style="position:absolute;left:${sx}px;top:${top}px;width:${w}px;"><div class="tt" style="${F}font-size:${p}px;line-height:1.1;color:${colT};text-wrap:balance;">${primo ? d.titolo.split(/(?<=\.) /).map(x => '<div style="text-wrap:balance;">' + esc(x) + '</div>').join('') : parole(titolo)}</div>${testo ? `<div class="tx" style="margin-top:${px(22)}px;font-size:${q}px;line-height:1.35;text-wrap:balance;color:${colX};">${esc(testo)}</div>` : ''}</div>`;
  };

  // 1) i due numeri: gia completi nel primo fotogramma, le due fasce si allontanano di poco
  const frasi = d.titolo.split(/(?<=\.) /), tp = Math.min(...frasi.map(x => corpo(x, w, px(88), 44, 0.545, 2)));
  const n = d.numeri, y1 = top + px(410), h1 = px(330), y2 = y1 + h1, np = px(190), piuLungo = n.su.nome.length > n.giu.nome.length ? n.su.nome : n.giu.nome, lp = corpo(piuLungo, w, px(66), 40, 0.6, 1);
  const fascia = (id, y, h, fondo, col, v) => box(id, 0, y, W, h, `background:${fondo};color:${col};`, `<div style="position:absolute;left:${sx - 6}px;top:${px(16)}px;${F}font-size:${np}px;line-height:1;white-space:nowrap;">${esc(v.valore)}</div><div style="position:absolute;left:${sx}px;top:${px(16) + np + px(24)}px;${F}font-weight:700;font-size:${lp}px;line-height:1.15;letter-spacing:0;">${esc(v.nome)}</div>`);
  const fp = corpo(n.fonti, w, px(46), 36, 0.53, 2);
  const apertura = x => testa(x + 't', 0, d.titolo, '', COL.scuro, '', 78, true) +
    fascia(x + 'a', y1, h1 + px(60), COL.oro, COL.scuro, n.su) + fascia(x + 'b', y2, H - y2 + 60, COL.notte, COL.avorio, n.giu) +
    `<div id="${x}f" style="position:absolute;left:${sx}px;top:${fine - Math.round(fp * 1.3 * 2) - px(6)}px;width:${w}px;font-size:${fp}px;line-height:1.3;text-wrap:balance;color:${COL.chiaro};">${esc(n.fonti)}</div>`;
  clip('n1', 0, t[1], COL.avorio, apertura('n1'));
  // la stessa apertura com e nel primo fotogramma, per gli ultimi istanti del reel
  const prima = tl.length, ritorno = `<div style="position:absolute;left:0;top:0;width:${W}px;height:${H}px;overflow:hidden;background:${COL.avorio};">${apertura('rit')}</div>`;
  tl.length = prima;
  tl.push(`tl.set('#rita', { y: ${px(20)} }, 0); tl.set('#ritb', { y: ${-px(8)} }, 0);`);
  tl.push(`tl.fromTo('#n1a', { y: ${px(20)} }, { y: ${-px(26)}, duration: ${r2(t[1] - USCITA)}, ease: 'sine.out' }, 0);`);
  tl.push(`tl.fromTo('#n1b', { y: ${-px(8)} }, { y: ${px(34)}, duration: ${r2(t[1] - USCITA)}, ease: 'sine.out' }, 0);`);
  // uscita: titolo, numeri e fonti insieme (mai un numero senza l altro), poi la fascia blu copre tutto e diventa il fondo della scena dopo
  tl.push(`tl.to('#n1t, #n1f, #n1a > div, #n1b > div', { opacity: 0, duration: 0.08, ease: 'none' }, ${r2(t[1] - USCITA)}); tl.to('#n1b', { y: ${-y2 - 20}, height: ${H + 80}, duration: 0.24, ease: 'power2.in' }, ${r2(t[1] - 0.24)});`);

  // 2) la griglia: vetrine accese, la parte vera si spegne
  const s = d.selezione, col = 5, passo = Math.floor(w / col), icona = Math.round(passo * 0.74), righe = Math.ceil(s.vetrine / col), gy = top + px(400), py = Math.min(passo, Math.floor((fine - gy) / righe)), spenta = [12, 8, 4];
  let g = '';
  for (let i = 0; i < s.vetrine; i++) {
    const r = Math.floor(i / col), nr = r === righe - 1 ? s.vetrine - r * col : col, x = sx + (col - nr) * passo / 2 + (i % col) * passo + (passo - icona) / 2, off = spenta.slice(0, s.spente).includes(i);
    g += box('v' + i, Math.round(x), gy + r * py, icona, icona, '', off ? `<div id="v${i}n" style="position:absolute;left:0;top:0;">${vetrina(icona, COL.spento, '#46546F')}</div><div id="v${i}s" style="position:absolute;left:0;top:0;">${vetrina(icona, '#FFE3A3', COL.oro)}</div>` : vetrina(icona, '#FFE3A3', COL.oro));
    // le luci si accendono a onda dal basso a sinistra
    tl.push(`tl.fromTo('#v${i}', { opacity: 0, y: 18 }, { opacity: 1, y: 0, duration: 0.3, ease: 'power2.out' }, ${r2(t[1] + 0.05 + (i % col + r) * 0.035)});`);
    if (off) suona(t[1] + 1.5, 'errore');
    if (off) tl.push(`tl.to('#v${i}s', { opacity: 0, duration: 0.08 }, ${r2(t[1] + 1.5)}); tl.to('#v${i}s', { opacity: 0.8, duration: 0.06 }, ${r2(t[1] + 1.64)}); tl.to('#v${i}s', { opacity: 0, duration: 0.1 }, ${r2(t[1] + 1.76)}); tl.to('#v${i}n', { scale: 0.9, y: 10, rotation: -9, opacity: 0.7, transformOrigin: '50% 100%', duration: 0.45, ease: 'back.out(2)' }, ${r2(t[1] + 1.8)});`);
  }
  // la camera entra in una vetrina accesa: e quella della scena dopo
  const scelta = 13, cx = sx + (scelta % col) * passo + passo / 2, cy = gy + Math.floor(scelta / col) * py + icona / 2;
  clip('n2', t[1], t[2], COL.notte, `<div id="n2g" style="position:absolute;left:0;top:0;width:${W}px;height:${H}px;transform-origin:${Math.round(cx)}px ${Math.round(cy)}px;">${g}</div>` + testa('n2t', t[1], s.titolo, s.testo, COL.avorio, COL.oro, tp / k));
  tl.push(`tl.fromTo('#n2g', { scale: 1 }, { scale: 1.03, duration: ${r2(tempi[1] - 0.45)}, ease: 'none' }, ${t[1]}); tl.to('#n2g', { scale: 4.2, x: ${Math.round(W / 2 - cx)}, y: ${Math.round(top + alto * 0.66 - cy)}, duration: 0.45, ease: 'power3.in' }, ${r2(t[2] - 0.45)}); tl.to('#n2t', { opacity: 0, duration: 0.2 }, ${r2(t[2] - 0.45)});`);

  // 3) e 4) la scheda: la stessa, prima con tre difetti, poi corretta da una priorita alla volta
  const c = d.scheda, cy0 = top + px(400), ch = px(700), ry = px(116), rh = px(150), rv = px(46), rs = px(54);
  const scheda = (id, quarta) => {
    let h = `<div style="position:absolute;left:${px(44)}px;top:${px(38)}px;${F}font-size:${px(46)}px;color:${COL.scuro};">Scheda prodotto</div>`;
    c.righe.forEach((r, i) => {
      const y = ry + i * rh, stato = (cls, tx, colr) => `<div id="${id}${cls}${i}" style="position:absolute;left:${px(44)}px;top:${px(68)}px;${F}font-weight:700;font-size:${corpo(tx, w - px(88), rs, 34, 0.6, 1)}px;letter-spacing:0;color:${colr};white-space:nowrap;">${esc(tx)}</div>`;
      h += `<div id="${id}r${i}" style="position:absolute;left:0;top:${y}px;width:100%;height:${rh}px;border-top:2px solid rgba(46,59,68,0.14);"><div style="position:absolute;left:${px(44)}px;top:${px(12)}px;font-size:${Math.max(34, rv)}px;color:${COL.testo};">${esc(r[0])}${i ? '' : ' (esempio)'}</div>${stato('k', r[1], COL.ko)}${quarta ? stato('o', r[2], COL.ok) : ''}</div>`;
    });
    const esito = (cls, tx, fondo) => `<div id="${id}${cls}" style="position:absolute;left:0;bottom:0;width:100%;height:${ch - ry - 3 * rh}px;background:${fondo};color:#fff;${F}font-size:${corpo(tx, w - px(80), px(58), 36, 0.6, 1)}px;display:flex;align-items:center;justify-content:center;">${esc(tx)}</div>`;
    return `<div style="position:absolute;left:0;top:0;width:100%;height:100%;border-radius:${px(28)}px;overflow:hidden;background:${COL.carta};">${h}${esito('ek', c.esito[0], COL.ko)}${quarta ? esito('eo', c.esito[1], COL.ok) : ''}</div>`;
  };
  const vp = Math.min(px(680), w);
  clip('n3', t[2], t[3], COL.notte, testa('n3t', t[2], d.agente.titolo, d.agente.testo, COL.avorio, COL.oro, tp / k) +
    box('n3v', sx + (w - vp) / 2, cy0 + (ch - vp) / 2, vp, vp, '', vetrina(vp, '#FFE3A3', COL.oro)) +
    box('n3c', sx, cy0, w, ch, 'filter:drop-shadow(0 24px 50px rgba(0,0,0,0.4));', scheda('n3', false) + `<div id="n3l" style="position:absolute;left:0;top:${ry}px;width:100%;height:${rh}px;background:linear-gradient(180deg,rgba(201,169,98,0) 0%,rgba(201,169,98,0.28) 100%);border-bottom:5px solid ${COL.oro};"></div>`));
  const gira = r2(t[2] + 1.1);   // la vetrina si gira: mezzo giro lei, mezzo giro la scheda
  tl.push(`tl.set('#n3c', { scaleX: 0 }, ${t[2]}); tl.fromTo('#n3v', { scale: 1.04 }, { scale: 1, duration: 1.1, ease: 'power2.out' }, ${t[2]}); tl.to('#n3v', { scaleX: 0, duration: 0.22, ease: 'power2.in' }, ${gira}); tl.set('#n3v', { opacity: 0 }, ${r2(gira + 0.22)}); tl.to('#n3c', { scaleX: 1, duration: 0.28, ease: 'power2.out' }, ${r2(gira + 0.22)});`);
  tl.push(`tl.set('#n3l', { opacity: 0 }, ${t[2]}); tl.set('#n3ek', { yPercent: 100 }, ${t[2]});`);
  suona(gira + 0.22, 'comparsa'); suona(gira + 3.4, 'errore');
  [0, 1, 2].forEach(i => {
    const a = r2(gira + 0.75 + i * 0.85);
    tl.push(`tl.set('#n3k${i}', { opacity: 0 }, ${t[2]}); tl.set('#n3l', { opacity: 1, y: ${i * rh} }, ${a}); tl.fromTo('#n3l', { scaleY: 0.05, transformOrigin: '50% 0%' }, { scaleY: 1, duration: 0.4, ease: 'none' }, ${a}); tl.fromTo('#n3k${i}', { opacity: 0, x: -12 }, { opacity: 1, x: 0, duration: 0.2, ease: 'power2.out', immediateRender: false }, ${r2(a + 0.32)});`);
  });
  tl.push(`tl.set('#n3l', { opacity: 0 }, ${r2(gira + 3.3)}); tl.to('#n3ek', { yPercent: 0, duration: 0.25, ease: 'power3.out' }, ${r2(gira + 3.35)});`);

  const passoP = PRIORITA, pr = d.priorita.map((p, i) => {
    const a = r2(t[3] + 0.55 + i * passoP), f = corpo(p, w - px(110), px(56), 36, 0.58, 2);
    tl.push(`tl.fromTo('#n4p${i}', { opacity: 0, y: 26 }, { opacity: 1, y: 0, duration: 0.25, ease: 'power3.out' }, ${a});`);
    suona(a, 'comparsa');
    if (i < 2) tl.push(`tl.to('#n4p${i}', { opacity: 0, y: -20, duration: 0.12, ease: 'power2.in' }, ${r2(a + passoP - 0.13)});`);
    tl.push(`tl.set('#n4o${i}', { opacity: 0 }, ${t[3]}); tl.to('#n4k${i}', { opacity: 0, duration: 0.08 }, ${r2(a + 0.5)}); tl.fromTo('#n4o${i}', { opacity: 0, y: 12 }, { opacity: 1, y: 0, duration: 0.2, ease: 'power2.out', immediateRender: false }, ${r2(a + 0.58)}); tl.fromTo('#n4r${i}', { backgroundColor: 'rgba(47,115,69,0.22)' }, { backgroundColor: 'rgba(47,115,69,0)', duration: 0.6, immediateRender: false }, ${r2(a + 0.58)});`);
    return `<div id="n4p${i}" style="position:absolute;left:${sx}px;top:${top + px(200)}px;width:${w}px;height:${px(170)}px;display:flex;align-items:center;"><div style="flex:none;width:${px(84)}px;height:${px(84)}px;border-radius:50%;background:${COL.scuro};color:${COL.avorio};${F}font-size:${px(48)}px;display:flex;align-items:center;justify-content:center;margin-right:${px(26)}px;">${i + 1}</div><div style="${F}font-weight:700;letter-spacing:0;font-size:${f}px;line-height:1.15;text-wrap:balance;color:${COL.scuro};">${esc(p)}</div></div>`;
  }).join('');
  clip('n4', t[3], t[4], COL.oro, testa('n4t', t[3], d.prioritaTitolo, '', COL.scuro, '', 74) + pr + box('n4c', sx, cy0, w, ch, 'filter:drop-shadow(0 20px 40px rgba(46,42,20,0.28));', scheda('n4', true)));
  const ok = r2(t[3] + 0.55 + 2 * passoP + 0.8);
  suona(ok, 'conferma');
  tl.push(`tl.set('#n4eo', { yPercent: 100 }, ${t[3]}); tl.to('#n4eo', { yPercent: 0, duration: 0.25, ease: 'power3.out' }, ${ok}); tl.fromTo('#n4c', { scale: 1 }, { scale: 1.015, duration: 0.18, yoyo: true, repeat: 1, ease: 'power1.inOut' }, ${ok});`);

  // 5) la risposta, con i due numeri dell apertura
  const cp = corpo(d.chiusuraTitolo, w, px(100), 52, 0.62, 4), xp = corpo(d.chiusuraTesto, w, px(48), 34, 0.53, 2);
  const picc = (id, v, fondo, colr, y) => box(id, sx, top + px(y), w, px(150), `background:${fondo};color:${colr};border-radius:${px(24)}px;display:flex;align-items:center;`, `<div style="width:${px(300)}px;padding-left:${px(30)}px;box-sizing:border-box;flex:none;${F}font-size:${px(84)}px;line-height:1;white-space:nowrap;">${esc(v.valore)}</div><div style="width:${w - px(330)}px;font-size:${corpo(piuLungo, w - px(330), px(50), 36, 0.62, 2)}px;line-height:1.1;font-weight:700;">${esc(v.nome)}</div>`);
  clip('n5', t[4], r2(t[5] + 0.6), COL.avorio, `<div id="n5t" style="position:absolute;left:${sx}px;top:${top + px(60)}px;width:${w}px;${F}font-size:${cp}px;line-height:1.1;color:${COL.scuro};text-wrap:balance;">${parole(d.chiusuraTitolo)}</div>` +
    picc('n5a', n.su, COL.oro, COL.scuro, 510) + picc('n5b', n.giu, COL.notte, COL.avorio, 684) +
    `<div id="n5x" style="position:absolute;left:${sx}px;top:${top + px(884)}px;width:${w}px;font-size:${xp}px;line-height:1.35;text-wrap:balance;color:${COL.testo};">${esc(d.chiusuraTesto)}</div>` +
    (o.invito ? `<div id="n5b2" style="position:absolute;left:${sx}px;top:${top + px(1070)}px;width:${Math.min(w, 640)}px;height:100px;border-radius:50px;background:${COL.oro};color:${COL.scuro};${F}font-size:32px;letter-spacing:0.06em;display:flex;align-items:center;justify-content:center;">${esc(o.invito)}</div>` : ''));
  if (o.invito) tl.push(`tl.fromTo('#n5b2', { opacity: 0, scale: 0.94 }, { opacity: 1, scale: 1, duration: 0.5, ease: 'back.out(1.6)' }, ${r2(t[4] + 1.9)});`);
  tl.push(`tl.fromTo('#n5t .pi', { yPercent: 110 }, { yPercent: 0, duration: 0.5, ease: 'power3.out', stagger: 0.05 }, ${r2(t[4] + 0.05)}); tl.fromTo('#n5a', { y: 40, opacity: 0 }, { y: 0, opacity: 1, duration: 0.4, ease: 'power3.out' }, ${r2(t[4] + 0.9)}); tl.fromTo('#n5b', { y: 40, opacity: 0 }, { y: 0, opacity: 1, duration: 0.4, ease: 'power3.out' }, ${r2(t[4] + 0.9)}); tl.fromTo('#n5x', { opacity: 0, y: 14 }, { opacity: 1, y: 0, duration: 0.4 }, ${r2(t[4] + 1.5)});`);
  return { el, tl, fine: t[5], tagli: t.slice(1), eventi, ritorno };
}
module.exports = { controlla, scene, TEMPI, COL, LIMITI };
