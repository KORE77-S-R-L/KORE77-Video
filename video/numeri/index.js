/**
 * Reel a numeri (2026-12-26, Netcomm Forum): la stessa giacca in due negozi, un assistente AI ne sceglie una.
 * Si usa solo se i dati hanno "cifre" (il blocco intero, controllato qui): senza, i reel restano quelli di sempre.
 *   1) il verdetto: due schede, una scelta e una scartata (esempio dichiarato);
 *   2) che cosa chiede la cliente, i dati delle due schede riga per riga, la risposta dell assistente;
 *   3) facoltativa, solo se i dati hanno "numeri": due numeri di mercato con le fonti, uno cresce e uno si stringe di poco (non e un grafico in scala);
 *   4) i cartellini dei canali su un filo: il gestionale ha tutti i dati, agli altri mancano o sono diversi; la luce corre sul filo e li completa;
 *   5) sullo stesso filo risponde l assistente: consiglia anche il secondo negozio (esempio);
 *   6) quello al centro si gira ancora, cresce e resta solo: chi parla, che cosa fa e dove si legge. Poi il finale con il cuore di hf-reel.js.
 * Una scena entra scorrendo sopra quella di prima: mai un fotogramma vuoto. I numeri non scorrono mai: una cifra a meta strada sarebbe falsa.
 */
'use strict';
const blazer = require('./giacca.js');
const COL = { notte: '#0F172A', blu: '#1B2944', oro: '#C9A962', avorio: '#F6EEDD', carta: '#FFFCF5', scuro: '#1F2A30', testo: '#3B4A54', chiaro: '#D5DCE6', ko: '#B23A2A', ok: '#2F7345', spento: '#33415C' };
const TEMPI = [2.8, 6.2, 3.5, 4.9, 2.4, 3.4], ENTRA = 0.26;   // ogni frase resta almeno 2 secondi
const tempi = d => TEMPI.map((x, i) => i === 2 && !d.numeri ? 0 : x);
const LIMITI = { titolo: 64, nome: 30, valore: 6, fonti: 80, voce: 13, stato: 15, passo: 46 };
const r2 = x => Math.round(x * 100) / 100;
const esc = s => String(s === undefined || s === null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** Righe che al secondo negozio mancano, prezzo a parte: sui cartellini, prima con le parole della scheda (Manca) e poi con il dato. */
const mancanti = c => c.righe.filter(r => r[1] !== r[2] && r[1] !== c.prezzo);

/** Problemi dei dati (vuoto se vanno bene): testi e limiti. */
function controlla(d) {
  const ko = [], n = d.numeri, t = (v, m, k) => { if (typeof v !== 'string' || !v.trim() || v.length > m) ko.push(k + ': da 1 a ' + m + ' caratteri'); };
  if (n) { t(d.titolo, LIMITI.titolo, 'titolo'); t(n.fonti, LIMITI.fonti, 'fonti'); }
  if (n) ['su', 'giu'].forEach(k => { t(n[k] && n[k].valore, LIMITI.valore, k + ' valore'); t(n[k] && n[k].nome, LIMITI.nome, k + ' nome'); });
  if (n && !/20\d\d/.test(n.fonti || '')) ko.push('fonti: manca l anno');
  const a = d.apertura || {}, q = d.domanda || {}, c = d.confronto || {};
  t(a.titolo, 50, 'apertura titolo'); t(a.testo, 44, 'apertura testo');
  t(q.chi, 18, 'domanda chi'); t(q.chiede, 18, 'domanda chiede'); t(q.chiesta, 60, 'domanda chiesta');
  t(c.testo, 44, 'confronto testo'); t(c.risposta, 60, 'confronto risposta'); t(d.passiTitolo, 38, 'passi titolo');
  t(c.rispostaDopo, 76, 'confronto risposta dopo');
  if (!/esempio/i.test(a.testo || '')) ko.push('apertura: il testo deve dire che e un esempio');
  [['nomi', 2], ['esito', 2], ['canali', 3]].concat(c.verdetto ? [['verdetto', 2]] : []).forEach(([k, m]) => { if (!Array.isArray(c[k]) || c[k].length !== m) ko.push('confronto ' + k + ': ' + m); else c[k].forEach((x, i) => t(x, LIMITI.stato, 'confronto ' + k + ' ' + i)); });
  if (!Array.isArray(c.righe) || c.righe.length !== 3) ko.push('confronto: tre righe'); else if (mancanti(c).length !== 2) ko.push('confronto: due dati da completare oltre al prezzo'); else c.righe.forEach((r, i) => { t(r[0], LIMITI.voce, 'riga ' + i); t(r[1], LIMITI.stato, 'riga ' + i + ' in ordine'); t(r[2], LIMITI.stato, 'riga ' + i + ' da correggere'); });
  if (c.capo) t(c.capo, 22, 'confronto capo');
  if (d.bottone && !(Array.isArray(d.bottone) && d.bottone.length === 2 && d.bottone.every(x => typeof x === 'number' && x > 0 && x < 2))) ko.push('bottone: due numeri');   // punto della foto dove si appende il cartellino, in larghezze della foto
  t(c.prezzo, 8, 'confronto prezzo'); t(c.altroPrezzo, 8, 'confronto altro prezzo');
  if (!Array.isArray(d.passi) || d.passi.length !== 1) ko.push('passi: uno'); else d.passi.forEach((p, i) => t(p, LIMITI.passo, 'passo ' + i));
  t(d.chiusuraTitolo, 60, 'chiusura titolo');  if (d.invito) t(d.invito, 26, 'invito');
  return ko;
}

/** Persona in un tondo. */
const persona = (px, col, fondo) => `<svg width="${px}" height="${px}" viewBox="0 0 100 100" style="display:block;"><circle cx="50" cy="50" r="50" fill="${fondo}"/><circle cx="50" cy="38" r="17" fill="${col}"/><path d="M18 88 a32 30 0 0 1 64 0 a50 50 0 0 1 -64 0 Z" fill="${col}"/></svg>`;

/**
 * Scene del reel. o: { W, H, sx, w (colonna dei testi), top (prima riga utile), fine (ultima riga utile), corpo, foto (immagine vera del capo, se c e: assets/...), invito (testo del
 * pulsante, o vuoto), tempi (durate sul battito) }. Ritorna { el, tl, fine, tagli, eventi, ritorno }: elementi e movimenti, quando parte il
 * finale, i cambi di scena, le azioni per il suono e l apertura da rimettere negli ultimi istanti (reel ad anello).
 */
function scene(d, o) {
  const { W, H, sx, w, top, fine, corpo } = o, el = [], tl = [], alto = fine - top, k = Math.min(1, alto / 1180), t = [0], durate = o.tempi || tempi(d), eventi = [], suona = (q, tipo) => eventi.push({ t: r2(q), tipo });
  durate.forEach(x => t.push(r2(t[t.length - 1] + x)));
  const px = v => Math.round(v * k), c = d.confronto;
  const clip = (id, a, b, fondo, html, svela) => {
    const da = a ? r2(a - (svela || ENTRA)) : 0;   // svela: secondi di anticipo, la scena si scopre sul posto e non scorre
    if (a && !svela) tl.push(`tl.fromTo('#${id}w', { x: ${W} }, { x: 0, duration: 0.3, ease: 'power3.out' }, ${da});`);
    el.push(`<div id="${id}" class="clip" data-start="${da}" data-duration="${r2(b + 0.05 - da)}" data-track-index="${el.length % 2 ? 4 : 2}" style="position:absolute;left:0;top:0;width:${W}px;height:${H}px;z-index:2;overflow:hidden;"><div id="${id}w" style="position:absolute;left:0;top:0;width:${W}px;height:${H}px;background:${fondo};">${html}</div></div>`);
  };
  const box = (id, x, y, l, h, stile, html) => `<div id="${id}" style="position:absolute;left:${x}px;top:${y}px;width:${l}px;height:${h}px;${stile || ''}">${html || ''}</div>`;
  const F = 'font-family:Montserrat,sans-serif;font-weight:800;letter-spacing:-0.015em;', lab = Math.max(32, px(41));
  // titolo e testo di una scena: gia a posto, entrano con lo scorrimento della scena
  const testa = (id, a, titolo, testo, colT, colX, max, righe) => {
    const frasi = righe === 4 ? titolo.split(/(?<=\.) /) : [titolo], p = Math.min(...frasi.map(x => corpo(x, w, px(max || 84), 44, 0.57, righe === 4 ? 2 : righe || 2))), q = testo ? corpo(testo, w, px(50), 32, 0.53, 1) : 0;
    return `<div id="${id}" style="position:absolute;left:${sx}px;top:${top}px;width:${w}px;"><div class="tt" style="${F}font-size:${p}px;line-height:1.1;color:${colT};text-wrap:balance;">${frasi.map(x => `<div style="text-wrap:balance;">${esc(x)}</div>`).join('')}</div>${testo ? `<div class="tx" style="margin-top:${px(22)}px;font-size:${q}px;line-height:1.35;color:${colX};">${esc(testo)}</div>` : ''}</div>`;
  };
  // scheda di un negozio: foto della giacca, nome, righe (se ci sono) e fascia del verdetto
  const gap = px(26), cw = Math.floor((w - gap) / 2), piede = px(108);
  const stato = (id, tx, colr, largo, y, max) => `<div id="${id}" style="position:absolute;left:0;top:${y}px;${F}font-weight:700;letter-spacing:0;font-size:${corpo(tx, largo, px(max || 48), 32, 0.6, 1)}px;line-height:1.15;color:${colr};white-space:nowrap;">${esc(tx)}</div>`;
  const banda = (id, tx, fondo, largo) => `<div id="${id}" style="position:absolute;left:0;bottom:0;width:100%;height:${piede}px;background:${fondo};color:#fff;${F}font-size:${corpo(tx, largo, px(58), 36, 0.6, 1)}px;display:flex;align-items:center;justify-content:center;">${esc(tx)}</div>`;
  // la foto vera ha il fondo bianco: in un riquadro alto si vede intera dal bordo in alto, in uno basso si vedono collo e bottoni
  const foto = (l, h, g) => `<div style="position:absolute;left:0;top:0;width:${l}px;height:${h}px;background:radial-gradient(circle at 50% 42%, #F7F5F0, #DAD6CB);">${o.foto ? `<img src="${o.foto}" alt="" style="position:absolute;left:0;top:0;width:100%;height:100%;object-fit:${l < h ? 'contain' : 'cover'};object-position:50% ${l < h ? 0 : 16}%;mix-blend-mode:multiply;">` : `<div style="position:absolute;left:${Math.round((l - g) / 2)}px;top:${Math.round((h - g) / 2)}px;filter:drop-shadow(0 ${px(12)}px ${px(14)}px rgba(15,23,42,0.28));">${blazer(blazer.blu, g)}</div>`}</div>`;
  const nome = (y, tx) => `<div style="position:absolute;left:0;top:${y}px;width:100%;text-align:center;${F}font-size:${px(46)}px;line-height:1.2;color:${COL.scuro};">${esc(tx)}</div>`;
  const cornice = html => `<div style="position:absolute;left:0;top:0;width:100%;height:100%;border-radius:${px(28)}px;overflow:hidden;background:${COL.carta};">${html}</div>`;
  const vinto = `{ scale: 1.03, y: -10, duration: 0.35, ease: 'back.out(1.6)' }`, perso = `{ scale: 0.96, y: 16, rotation: 1.6, opacity: 0.93, duration: 0.45, ease: 'power2.out' }`;

  // 1) il verdetto: gia completo nel primo fotogramma, poi una scheda sale e l altra cade
  const ay = top + px(424), ah = fine - ay, fh = ah - piede - px(96);
  const apertura = x => testa(x + 't', 0, d.apertura.titolo, d.apertura.testo, COL.avorio, COL.oro, 88, 3) +
    [0, 1].map(j => box(x + 'c' + j, sx + j * (cw + gap), ay, cw, ah, '', cornice(foto(cw, fh, Math.round(cw * 1.02)) + nome(fh + px(20), c.nomi[j]) + banda(x + 'e' + j, c.esito[j], j ? COL.ko : COL.ok, cw - px(40))))).join('');
  const prima = tl.length, ritorno = `<div style="position:absolute;left:0;top:0;width:${W}px;height:${H}px;overflow:hidden;background:${COL.notte};">${apertura('rit')}</div>`;
  tl.length = prima;
  clip('n1', 0, t[1], COL.notte, apertura('n1'));
  tl.push(`tl.to('#n1c0', ${vinto}, 0.3); tl.to('#n1c1', ${perso}, 0.4);`);

  // 2) la richiesta della cliente, i dati delle due schede riga per riga, la risposta
  const q = d.domanda, av = px(110), bw = w - av - px(26), by = top + px(4), bh = px(278);
  const bolla = (id, y, h, fondo, colr, html) => box(id, sx + av + px(26), y, bw, h, `background:${fondo};color:${colr};border-radius:${px(36)}px;box-sizing:border-box;padding:0 ${px(44)}px;display:flex;flex-direction:column;justify-content:center;`, html);
  const nasce = (id, a) => tl.push(`tl.fromTo('#${id}', { opacity: 0, scale: 0.9, y: 24, transformOrigin: '0% 0%' }, { opacity: 1, scale: 1, y: 0, duration: 0.3, ease: 'back.out(1.5)', immediateRender: false }, ${r2(a)});`);

  const cy0 = top + px(398), ch = fine - cy0, fh3 = px(172), rh = px(146), nr = c.righe.length, ry = ch - piede - nr * rh;
  // con il verdetto la richiesta lascia il posto alla risposta
  const detto = (id, chi, tx, colr) => `<div style="font-size:${lab}px;line-height:1.15;color:${colr};margin-bottom:${px(8)}px;">${esc(chi)}</div><div style="${F}font-weight:700;letter-spacing:0;font-size:${Math.min(...[q.chiesta, c.risposta, tx].map(x => corpo(x, bw - px(88), px(50), 34, 0.56, 3)))}px;line-height:1.2;text-wrap:balance;">${esc(tx).replace(/ ([A-Z€])(?=[:.,\s]|$)/g, '&nbsp;$1')}</div>`;
  const consiglio = box('n3p', sx, by, av, av, '', persona(av, COL.scuro, COL.avorio)) + bolla('n3q', by, bh, COL.avorio, COL.scuro, detto('n3q', q.chiede, q.chiesta, COL.testo)) +
    box('n3i', sx, by, av, av, `border-radius:50%;background:${COL.oro};color:${COL.scuro};${F}font-size:${px(46)}px;display:flex;align-items:center;justify-content:center;`, 'AI') + bolla('n3r', by, bh, COL.blu, COL.avorio, detto('n3r', q.chi, c.risposta, COL.oro)) +
    `<div id="n3x" style="position:absolute;left:${sx}px;top:${by + bh + px(32)}px;width:${w}px;font-size:${corpo(c.testo, w, px(44), 32, 0.53, 1)}px;line-height:1.2;color:${COL.oro};">${esc(c.testo)}</div>`;
  const scheda = (j, p) => cornice(foto(cw, fh3, px(214)) + nome(fh3 + Math.max(0, Math.round((ry - fh3 - px(56)) / 2)), c.nomi[j]) +
    c.righe.map((r, i) => `<div style="position:absolute;left:${px(30)}px;top:${ry + i * rh}px;width:${cw - px(60)}px;height:${rh}px;border-top:2px solid rgba(46,59,68,0.14);"><div style="position:absolute;left:0;top:${px(14)}px;font-size:${Math.max(34, px(46))}px;line-height:1.15;color:${COL.testo};">${esc(r[0])}</div>${stato(p + 's' + j + i, r[1 + j], j && r[2] !== r[1] ? COL.ko : COL.ok, cw - px(60), px(70), 54)}</div>`).join('') + banda(p + 'e' + j, (c.verdetto || c.esito)[j], j ? COL.ko : COL.ok, cw - px(40)));
  clip('n3', t[1], t[2], COL.notte, [0, 1].map(j => box('n3c' + j, sx + j * (cw + gap), cy0, cw, ch, '', scheda(j, 'n3'))).join('') + consiglio);
  [0, 1].forEach(j => tl.push(`tl.set('#n3e${j}', { yPercent: 101 }, ${r2(t[1] - ENTRA)});`));
  for (let i = 0; i < nr; i++) [0, 1].forEach(j => tl.push(`tl.fromTo('#n3s${j}${i}', { opacity: 0, x: -14 }, { opacity: 1, x: 0, duration: 0.18, ease: 'power2.out' }, ${r2(t[1] + 0.6 + i * 0.6 + j * 0.15)});`));
  const vota = r2(t[1] + 3.1);
  tl.push(`tl.to('#n3x', { opacity: 0, duration: 0.15, ease: 'none' }, ${vota});`);
  suona(t[1] + 0.1, 'comparsa'); suona(vota, 'errore');
  tl.push(`tl.to('#n3e0, #n3e1', { yPercent: 0, duration: 0.25, ease: 'power3.out' }, ${vota}); tl.to('#n3c0', ${vinto}, ${vota}); tl.to('#n3c1', ${perso}, ${vota});`);

  tl.push(`tl.set('#n3i, #n3r', { opacity: 0 }, ${r2(t[1] - ENTRA)}); tl.to('#n3p, #n3q', { opacity: 0, y: -24, duration: 0.15, ease: 'power2.in' }, ${r2(vota + 0.1)});`); nasce('n3i', vota + 0.25); nasce('n3r', vota + 0.28);

  // 3) i due numeri di mercato, se ci sono
  if (d.numeri) {
  const n = d.numeri, y1 = top + px(400), h1 = px(312), y2 = y1 + h1, np = px(180), lp = corpo(n.su.nome.length > n.giu.nome.length ? n.su.nome : n.giu.nome, w, px(66), 40, 0.6, 1), fp = corpo(n.fonti, w, px(46), 34, 0.53, 2);
  const fascia = (id, y, h, fondo, col, v) => box(id, 0, y, W, h, `background:${fondo};color:${col};`, `<div class="nu" style="position:absolute;left:${sx - 6}px;top:${px(28)}px;transform-origin:0% 100%;${F}font-size:${np}px;line-height:1;white-space:nowrap;">${esc(v.valore)}</div><div style="position:absolute;left:${sx}px;top:${px(28) + np + px(16)}px;${F}font-weight:700;font-size:${lp}px;line-height:1.15;letter-spacing:0;">${esc(v.nome)}</div>`);
  clip('n4', t[2], t[3], COL.avorio, testa('n4t', t[2], d.titolo, '', COL.scuro, '', 76, 4) + fascia('n4a', y1, h1 + px(60), COL.oro, COL.scuro, n.su) + fascia('n4b', y2, H - y2 + 60, COL.notte, COL.avorio, n.giu) +
    `<div id="n4f" style="position:absolute;left:${sx}px;top:${fine - Math.round(fp * 1.3 * 2) - px(6)}px;width:${w}px;font-size:${fp}px;line-height:1.3;text-wrap:balance;color:${COL.chiaro};">${esc(n.fonti)}</div>`);
  tl.push(`tl.fromTo('#n4a .nu', { scale: 1 }, { scale: 1.12, duration: 0.8, ease: 'power3.inOut' }, ${r2(t[2] + 0.6)}); tl.fromTo('#n4b .nu', { scale: 1 }, { scale: 0.8, duration: 0.8, ease: 'power3.inOut' }, ${r2(t[2] + 0.6)});`);
  suona(t[2] + 0.05, 'comparsa');
  }

  // 4) i cartellini dei canali su un filo teso davanti al capo: uno ha un altro prezzo, poi il dato del primo corre sul filo e li mette d accordo
  const bottX = Math.round(sx + w / 2), bottY = top + px(430), tw = Math.min(600, Math.round(w * 0.74)), th = Math.min(770, H - bottY - 95 - px(130)), ty = bottY + 95, vicino = o.foto && d.bottone, lf = 2080;
  const taglio = Math.round(tw * 0.16), sp = Math.round(th * 0.14), fx = tw / 2, fy = 76;
  const sagoma = `M${taglio} 0 H${tw - taglio} L${tw} ${sp} V${th - 10} Q${tw} ${th} ${tw - 10} ${th} H10 Q0 ${th} 0 ${th - 10} V${sp} Z M${fx - 21} ${fy} a21 21 0 1 0 42 0 a21 21 0 1 0 -42 0 Z`;   // il foro e vuoto: si vede il capo
  const largo = Math.min(90, 2 * Math.max(0, Math.min(sx, W - sx - w) - 72)), passo = Math.round((w + 40 + largo) / 3), mw = passo - 20, mh = 506, cala = 74, xc = i => bottX + (i - 1) * passo, mc = Math.min(...c.canali.map(x => corpo(x, mw - 16, 46, 40, 0.57, 1))), mp = corpo(c.prezzo.length > c.altroPrezzo.length ? c.prezzo : c.altroPrezzo, mw - 30, 88, 40, 0.62, 1);
  const msag = `M44 0 H${mw - 44} L${mw} 48 V${mh - 8} Q${mw} ${mh} ${mw - 8} ${mh} H8 Q0 ${mh} 0 ${mh - 8} V48 Z`;
  const righe4 = mancanti(c), md = Math.min(...righe4.map(r => corpo(r[1].length > r[2].length ? r[1] : r[2], mw - 24, 48, 40, 0.6, 1)));
  const faccia = (id, prezzo, colP, colR, manca) => `<div id="${id}" style="position:absolute;left:0;top:158px;width:100%;white-space:nowrap;${F}"><div style="font-size:${mp}px;line-height:1.1;color:${colP};">${esc(prezzo)}</div>${righe4.map(r => `<div style="margin-top:12px;font-family:Inter,sans-serif;font-weight:400;letter-spacing:0;font-size:40px;line-height:1.15;color:${COL.testo};">${esc(r[0])}</div><div style="font-weight:700;letter-spacing:0;font-size:${md}px;line-height:1.2;color:${colR};">${esc(manca ? r[2] : r[1])}</div>`).join('')}</div>`;
  const mini = i => `<div id="n5m${i}" style="position:absolute;left:${xc(i) - mw / 2}px;top:${bottY}px;width:${mw}px;height:${cala + mh}px;text-align:center;"><div id="n5v${i}" style="position:absolute;left:0;top:${cala}px;width:${mw}px;height:${mh}px;filter:drop-shadow(18px 24px 20px rgba(0,0,0,0.55));"><svg width="${mw}" height="${mh}" style="position:absolute;left:0;top:0;"><path d="${msag}" fill="url(#n5carta)"/><circle cx="${mw / 2}" cy="42" r="12" fill="#1B1E24" stroke="#B9954F" stroke-width="8"/></svg><div style="position:absolute;left:0;top:100px;width:100%;${F}font-weight:700;letter-spacing:-0.03em;font-size:${mc}px;line-height:1.15;white-space:nowrap;color:${COL.testo};">${esc(c.canali[i])}</div>${i ? faccia('n5pa' + i, i === 2 ? c.altroPrezzo : c.prezzo, i === 2 ? COL.ko : COL.scuro, COL.ko, true) + faccia('n5pb' + i, c.prezzo, i === 2 ? COL.ok : COL.scuro, COL.ok) : faccia('n5p0', c.prezzo, COL.scuro, COL.scuro)}</div><svg width="${mw}" height="${cala + 50}" style="position:absolute;left:0;top:0;overflow:visible;"><path d="M${mw / 2} 0 C ${mw / 2 - 20} 40, ${mw / 2 - 14} 80, ${mw / 2} ${cala + 42} M${mw / 2} 0 C ${mw / 2 + 20} 40, ${mw / 2 + 14} 80, ${mw / 2} ${cala + 42}" fill="none" stroke="#DCC38C" stroke-width="4" stroke-linecap="round"/></svg></div>`;
  const arco = (a, b) => ` Q${(a + b) / 2} ${bottY + 26} ${b} ${bottY}`, corda = `M-60 ${bottY - 44} Q${xc(0) / 2} ${bottY + 6} ${xc(0)} ${bottY}${arco(xc(0), xc(1))}${arco(xc(1), xc(2))} Q${(xc(2) + W) / 2} ${bottY + 6} ${W + 60} ${bottY - 44}`;
  const filo = `<div id="n5t" style="position:absolute;left:0;top:0;width:${W}px;height:${H}px;z-index:2;"><svg width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" style="position:absolute;left:0;top:0;"><path d="${corda}" fill="none" stroke="#7D6236" stroke-width="8"/><path d="${corda}" fill="none" stroke="#A88D57" stroke-width="4"/><path id="n5l" pathLength="1" d="M${xc(0)} ${bottY}${arco(xc(0), xc(1))}${arco(xc(1), xc(2))}" fill="none" stroke="#FFD98A" stroke-width="12" stroke-linecap="round" stroke-dasharray="1 2" stroke-dashoffset="1" style="filter:drop-shadow(0 0 14px #FFC95C);"/></svg>${[0, 1, 2].map(mini).join('')}</div>`;
  // la firma sul cartellino: il motto sotto il logo sul telefono non si legge e resta fuori dal ritaglio
  const lw = tw - 84, lh = Math.round(lw * o.logo), fy6 = Math.max(130, Math.round(th * 0.24)), firma = `<div id="n6f" style="position:absolute;left:0;top:0;width:${tw}px;height:${th}px;"><img src="assets/logo.png" style="position:absolute;left:42px;top:${fy6}px;width:${lw}px;clip-path:polygon(0 0,100% 0,100% 70%,28.6% 70%,28.6% 100%,0 100%);"><div style="position:absolute;left:52px;right:52px;top:${fy6 + lh + 28}px;border-top:3px solid rgba(59,74,84,0.25);padding-top:26px;font-size:${th > 700 ? corpo(d.chiusuraTesto, tw - 104, 58, 40, 0.55, 3) : corpo(d.chiusuraTesto, tw - 104, 46, 40, 0.55, 2)}px;line-height:1.3;color:${COL.testo};text-wrap:balance;">${esc(d.chiusuraTesto)}</div>${o.invito ? `<div style="position:absolute;left:52px;right:52px;bottom:${Math.round(th * 0.08)}px;${F}letter-spacing:0;font-size:${corpo(o.invito, tw - 104, 44, 40, 0.68, 1)}px;line-height:1.2;white-space:nowrap;color:${COL.scuro};">${esc(o.invito)}</div>` : ''}</div>`;
  // spago: un capo passa dietro il cartellino e si rivede nel foro, l altro ci entra da davanti
  const spago = (x1, x2, z, cx) => `<svg width="${tw}" height="300" viewBox="${-tw / 2} 0 ${tw} 300" style="position:absolute;left:${bottX - tw / 2}px;top:${bottY}px;overflow:visible;pointer-events:none;z-index:${z};"><path d="M${x1} 12 C ${cx} 60, ${cx * 0.55} 120, ${x2} ${95 + fy}" fill="none" stroke="#7D6236" stroke-width="9" stroke-linecap="round"/><path d="M${x1} 12 C ${cx} 60, ${cx * 0.55} 120, ${x2} ${95 + fy}" fill="none" stroke="#DCC38C" stroke-width="5" stroke-linecap="round"/></svg>`;
  const appeso = (id, z, html) => `<div id="${id}" style="position:absolute;left:0;top:0;width:${W}px;height:${H}px;z-index:${z};">${html}</div>`, posto = `position:absolute;left:${bottX - tw / 2}px;top:${ty}px;width:${tw}px;height:${th}px;`;
  const [tz, tz2] = d.passiTitolo.split(/(?<=[.,:]) /), cT = Math.min(corpo(tz, w, px(92), 44, 0.6, tz2 ? 1 : 2), corpo(d.passi[0], w, px(92), 44, 0.6, 2)), titolone = (id, html, corpoT) => `<div id="${id}" style="position:absolute;left:${sx}px;top:${top}px;width:${w}px;z-index:4;${F}font-size:${corpoT || cT}px;line-height:1.1;color:${COL.avorio};text-wrap:balance;">${html}</div>`;
  const GIRA = 0.75, kx = sx + cw + gap, copia = box('n5k', kx, cy0, cw, ch, 'z-index:3;', scheda(1, 'n5k'));
  clip('n5', t[3], r2(t[6] + 0.6), 'transparent', `<div id="n5f" style="position:absolute;left:0;top:0;width:${W}px;height:${H}px;background:#15181D;">` + (vicino ? `<div style="position:absolute;left:0;top:0;width:${W}px;height:${H}px;overflow:hidden;"><img src="${o.foto}" style="position:absolute;left:${Math.round(bottX - d.bottone[0] * lf)}px;top:${Math.round(bottY - d.bottone[1] * lf)}px;width:${lf}px;filter:blur(2px) brightness(1.12) contrast(1.04);"></div>` : '') +
    `<div style="position:absolute;left:0;top:0;width:${W}px;height:${H}px;background:linear-gradient(180deg,rgba(15,23,42,0.94) 0,rgba(15,23,42,0.8) 23%,rgba(15,23,42,0) 42%,rgba(15,23,42,0) 77%,rgba(15,23,42,0.94) 95%);"></div></div>` + copia +
    appeso('n5o', 1, `<div style="position:absolute;left:0;top:0;transform:translate(46px,58px);"><div id="n5oc" style="${posto}filter:blur(34px);opacity:0.6;"><svg width="${tw}" height="${th}" style="overflow:visible;"><path d="${sagoma}" fill="#000" fill-rule="evenodd"/></svg></div></div>`) +
    appeso('n5g', 2, spago(-20, -4, 1, -72) + `<div id="n5c" style="${posto}z-index:2;"><svg width="${tw}" height="${th}" style="position:absolute;left:0;top:0;overflow:visible;"><defs><linearGradient id="n5carta" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#FCF6E8"/><stop offset="0.6" stop-color="#F3E9D3"/><stop offset="1" stop-color="#E8DCC1"/></linearGradient></defs><path d="${sagoma}" fill="url(#n5carta)" fill-rule="evenodd"/><circle cx="${fx}" cy="${fy}" r="26" fill="none" stroke="#8D6F33" stroke-width="12"/><circle cx="${fx}" cy="${fy}" r="27" fill="none" stroke="#D9B973" stroke-width="5"/></svg>${firma}</div>` + spago(20, 5, 3, 74)) +
    filo + titolone('n5a', `<div>${esc(tz)}</div>${tz2 ? `<div id="n5a2">${esc(tz2)}</div>` : ''}`) + titolone('n5b', d.passi[0].split(/(?<=,) /).map(x => `<div>${esc(x)}</div>`).join('')) + 
    `<div style="position:absolute;left:0;top:0;z-index:4;">${box('n5i', sx, by, av, av, `border-radius:50%;background:${COL.oro};color:${COL.scuro};${F}font-size:${px(46)}px;display:flex;align-items:center;justify-content:center;`, 'AI') + bolla('n5r', by, bh, COL.blu, COL.avorio, detto('n5r', q.chi, c.rispostaDopo, COL.oro))}</div>` +
    titolone('n6t', d.chiusuraTitolo.split(/(?<=\.) /).map(x => `<div>${esc(x)}</div>`).join(''), corpo(d.chiusuraTitolo.split(/(?<=\.) /).sort((a, b) => b.length - a.length)[0], w, px(80), 44, 0.6, 2)), GIRA);
  tl.push(`tl.set('#n6t', { opacity: 0 }, ${r2(t[3] - GIRA)});`);
  const pr = t[3], ini = r2(pr - GIRA), corre = r2(pr + 2.4), arriva = r2(corre + 0.75), pende = (a, dur, q) => tl.push(`tl.to('#n5g, #n5o', { rotation: ${a}, duration: ${dur}, ease: 'sine.inOut' }, ${r2(q)});`);
  const oscilla = (i, v, q) => tl.push(v.map(([a, dur, dt]) => `tl.to('#n5m${i}', { rotation: ${a}, duration: ${dur}, ease: 'sine.inOut' }, ${r2(q + dt)});`).join(' '));
  tl.push(`tl.set('#n5g, #n5o', { transformOrigin: '${bottX}px ${bottY}px', opacity: 0, rotation: 0 }, ${ini}); tl.set('#n5m0, #n5m1, #n5m2', { transformOrigin: '50% 0%', rotation: 0, opacity: 0 }, ${ini}); tl.set('#n5v0, #n5v1, #n5v2, #n5c, #n5oc', { transformPerspective: 1100, transformOrigin: '50% 50%', rotationY: 0 }, ${ini}); tl.set('#n5l, #n5pb1, #n5pb2, #n5b, #n5i, #n5r', { opacity: 0 }, ${ini});${tz2 ? ` tl.set('#n5a2', { opacity: 0 }, ${ini});` : ''}`);
  // la scheda del secondo negozio va al centro mentre dietro compare il capo, si gira e dal retro si aprono sul filo i suoi tre cartellini
  const gira = r2(pr - 0.12), apre = r2(gira + 0.2);
  tl.push(`tl.set('#n5k', { transformPerspective: 1400, scale: 0.96, y: 16, rotation: 1.6, opacity: 0.93 }, ${ini}); tl.set('#n5t, #n5a, #n5f', { opacity: 0 }, ${ini}); tl.fromTo('#n5f', { opacity: 0 }, { opacity: 1, duration: 0.2, ease: 'none', immediateRender: false }, ${r2(ini + 0.25)}); tl.set('#n3c1', { opacity: 0 }, ${ini}); tl.to('#n3c0', { x: ${-W * 0.6}, duration: 0.24, ease: 'power2.in' }, ${ini}); tl.to('#n3i, #n3r', { opacity: 0, y: -20, duration: 0.15, ease: 'power2.in' }, ${ini});`);
  tl.push(`tl.to('#n5k', { x: ${Math.round(bottX - kx - cw / 2)}, y: 0, rotation: 0, opacity: 1, duration: 0.42, ease: 'power2.inOut' }, ${r2(ini + 0.08)}); tl.fromTo('#n5k', { rotationY: 0, scale: 0.96 }, { rotationY: 88, scale: 0.8, duration: 0.2, ease: 'power2.in', immediateRender: false }, ${gira}); tl.set('#n5k', { opacity: 0 }, ${apre}); tl.to('#n5t', { opacity: 1, duration: 0.2, ease: 'none' }, ${r2(gira - 0.08)});`);
  tl.push([0, 1, 2].map(i => `tl.set('#n5m${i}', { opacity: 1 }, ${apre}); tl.fromTo('#n5m${i}', { x: ${(1 - i) * passo} }, { x: 0, duration: 0.46, ease: 'power3.out', immediateRender: false }, ${apre}); tl.fromTo('#n5v${i}', { rotationY: -88 }, { rotationY: 0, duration: 0.4, ease: 'back.out(1.3)', immediateRender: false }, ${apre});`).join(' '));
  tl.push(`tl.fromTo('#n5a', { opacity: 0, y: 20 }, { opacity: 1, y: 0, duration: 0.2, ease: 'power3.out', immediateRender: false }, ${r2(pr - 0.02)});`);
  // dondolano e si fermano, ognuno con la sua inclinazione
  [[-3.5, 1.2], [-3, 0.8], [-5, -1.6]].forEach(([a, b], i) => oscilla(i, [[a, 0.4, 0], [b * 1.8, 0.38, 0.4], [b, 0.34, 0.78]], apre + 0.04 + i * 0.05));
  // il cartellino sbagliato si fa notare
  tl.push(`tl.fromTo('#n5pa1, #n5pa2', { scale: 1 }, { scale: 1.08, duration: 0.16, repeat: 1, yoyo: true, ease: 'power2.out', immediateRender: false }, ${r2(pr + 1.15)});`);
  if (tz2) tl.push(`tl.fromTo('#n5a2', { opacity: 0, y: 16 }, { opacity: 1, y: 0, duration: 0.2, ease: 'power2.out', immediateRender: false }, ${r2(pr + 0.35)});`);
  // i dati corrono sul filo dal gestionale: al passaggio il secondo e il terzo si girano, completi
  tl.push(`tl.set('#n5l', { opacity: 1 }, ${corre}); tl.fromTo('#n5l', { attr: { 'stroke-dashoffset': 1 } }, { attr: { 'stroke-dashoffset': 0 }, duration: 0.75, ease: 'power1.inOut', immediateRender: false }, ${corre});`);
  oscilla(0, [[-2.2, 0.16, 0], [1.2, 0.4, 0.16]], corre); oscilla(1, [[1.6, 0.18, 0], [0.4, 0.44, 0.18]], corre + 0.38); oscilla(2, [[-3, 0.2, 0], [1.4, 0.36, 0.2], [-0.5, 0.36, 0.56]], arriva);
  [[1, r2(corre + 0.36)], [2, arriva]].forEach(([i, q]) => tl.push(`tl.fromTo('#n5v${i}', { rotationY: 0 }, { rotationY: 84, duration: 0.14, ease: 'power2.in', immediateRender: false }, ${q}); tl.set('#n5pa${i}', { opacity: 0 }, ${r2(q + 0.14)}); tl.set('#n5pb${i}', { opacity: 1 }, ${r2(q + 0.14)}); tl.fromTo('#n5v${i}', { rotationY: -84 }, { rotationY: 0, duration: 0.34, ease: 'back.out(1.6)', immediateRender: false }, ${r2(q + 0.14)});`));
  tl.push(`tl.to('#n5a', { opacity: 0, y: -20, duration: 0.12, ease: 'power2.in' }, ${corre}); tl.fromTo('#n5b', { opacity: 0, y: 20 }, { opacity: 1, y: 0, duration: 0.22, ease: 'power3.out', immediateRender: false }, ${r2(corre + 0.12)});`);
  suona(pr + 0.05, 'comparsa'); suona(corre, 'comparsa'); suona(corre + 0.5, 'comparsa'); suona(arriva + 0.14, 'comparsa');

  // 5) sotto i cartellini completi risponde l assistente
  const p5 = t[4], p6 = t[5];
  tl.push(`tl.to('#n5b', { opacity: 0, y: -20, duration: 0.12, ease: 'power2.in' }, ${r2(p5 - 0.05)});`);
  nasce('n5i', p5 + 0.04); nasce('n5r', p5 + 0.07); suona(p5 + 0.06, 'conferma');
  [0, 1, 2].forEach(i => oscilla(i, [[-1.8, 0.22, 0], [1, 0.4, 0.22], [[0.6, 0.2, -0.5][i], 0.4, 0.62]], p5 + 0.1 + i * 0.08));

  // 6) i due ai lati escono lungo il filo, quello al centro si gira ancora, cresce e diventa la firma; sopra, la risposta alla domanda dell inizio
  const scambia = r2(p6 + 0.18), sc0 = r2(mw / tw);
  tl.push(`tl.to('#n5i, #n5r', { opacity: 0, y: -20, duration: 0.14, ease: 'power2.in' }, ${r2(p6 - 0.08)}); tl.to('#n5m0', { x: ${-W * 0.75}, duration: 0.42, ease: 'power2.in' }, ${r2(p6 - 0.1)}); tl.to('#n5m2', { x: ${W * 0.75}, duration: 0.42, ease: 'power2.in' }, ${r2(p6 - 0.1)});`);
  tl.push(`tl.fromTo('#n5v1', { rotationY: 0 }, { rotationY: 88, duration: 0.18, ease: 'power2.in', immediateRender: false }, ${p6}); tl.set('#n5m1', { opacity: 0 }, ${scambia}); tl.set('#n5g, #n5o', { opacity: 1, rotation: -0.6 }, ${scambia}); tl.fromTo('#n5c, #n5oc', { rotationY: -88 }, { rotationY: 0, duration: 0.42, ease: 'back.out(1.3)', immediateRender: false }, ${scambia}); tl.fromTo('#n5g, #n5o', { scale: ${sc0} }, { scale: 1, duration: 0.42, ease: 'power3.out', immediateRender: false }, ${scambia}); tl.to('#n5t', { opacity: 0, duration: 0.25, ease: 'none' }, ${r2(p6 + 0.24)});`);
  tl.push(`tl.fromTo('#n6t', { opacity: 0, y: 20 }, { opacity: 1, y: 0, duration: 0.24, ease: 'power3.out', immediateRender: false }, ${r2(p6 + 0.14)});`);
  [[2.4, 0.36, 0.3], [-1.2, 0.38, 0.66], [0.4, 1.2, 1.04]].forEach(x => pende(x[0], x[1], p6 + x[2]));
  suona(scambia, 'comparsa');
  return { el, tl, fine: t[6], tagli: t.slice(1).filter((x, i, l) => !i || x !== l[i - 1]), eventi, ritorno };
}
module.exports = { controlla, scene, tempi, TEMPI, COL, LIMITI };
