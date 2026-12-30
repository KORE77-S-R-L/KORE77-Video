/**
 * Reel a racconto in una ripresa sola (2026-12-25, giro 2): il biglietto dell ordine non esce mai di scena. E il primo oggetto, diventa una delle
 * richieste, poi una riga del conto, poi la lista delle cose da fare, e alla fine arriva. Niente scene che ripartono da zero: cambia il fondo
 * attorno a lui, i testi sono pochi e grandi, e sfondo e luce si muovono sempre.
 *   racconto.continuo = { titoli: { apre: [a, b], raccoglie, conta, sblocca: [a, b], chiude }, richieste: [3 cose, la quarta e il biglietto], nostra: quale fate voi, noi, altri, lista: [3 cose] }
 * Misure su un palco di 888 x 1230, scalato nella zona libera di ogni formato: la stessa composizione per 9:16, 4:5 e TikTok. Nel 9:16 (o.feed) conta anche
 * l altezza della zona, e il palco resta centrato nella colonna. Niente Math.random ne Date.
 */
'use strict';
const r2 = x => Math.round(x * 100) / 100;
const NOTTE = '#0F172A', NOTTE2 = '#1B2944', ORO = '#C9A962', AVORIO = '#F6EEDD', SCURO = '#8A6A1F', KO = '#C8432F', OK = '#2F8A50', GRIGIO = '#4A5966';

module.exports = ({ esc, misura, simbolo }) => function continuo(d, o) {
  const { R, W, H, finale, T, ANELLO, invito, ev } = o, rc = d.racconto, c = rc.continuo, b = rc.oggetto, p = R.BATTITO || 0.5, el = [], tl = [];
  const s = o.feed ? Math.min(o.L / 888, (o.Y1 - o.Y0 - 8) / 1230) : o.L / 888, X = o.X + (o.feed ? (o.L - 888 * s) / 2 : 0), Y0 = o.Y0 + Math.max(0, (o.Y1 - o.Y0 - 1230 * s) / 2);
  const to = (q, al, t, dur, ease) => tl.push(`tl.to('${q}', ${JSON.stringify(Object.assign({}, al, { duration: r2(dur), ease: ease || 'power3.out' }))}, ${r2(t)});`);
  const evento = (t, tipo) => { if (ev) ev.push({ t: Math.round(Math.ceil(t * 30 - 1e-6) / 30 * 1000) / 1000, tipo }); };
  const clip = (id, a, z, html, da, tr) => el.push(`<div id="${id}" class="clip" data-start="${r2(da)}" data-duration="${r2(a - da)}" data-track-index="${tr}" style="position:absolute;left:0;top:0;width:${W}px;height:${H}px;overflow:hidden;z-index:${z};">${html}</div>`);
  const px = (x, y) => [r2(X + x * s), r2(Y0 + y * s)];   // dal palco allo schermo

  // fondi: fasci di luce larghi che scorrono, cosi nessun quadro e mai fermo
  const FONDI = { notte: ['#0D1526', '#1C2C4E', 'rgba(201,169,98,0.20)'], oro: ['#B8954C', '#D9BC78', 'rgba(255,244,214,0.42)'], avorio: ['#EADFC4', '#FFFAEE', 'rgba(255,255,255,0.75)'] };
  const fondo = (k, f, st) => { const [u, v, l] = FONDI[f]; return `<div class="ra ${k}" style="left:0;top:0;width:${W}px;height:${H}px;overflow:hidden;background:${u};${st || ''}"><div class="ra ${k}-l" style="left:-900px;top:-300px;width:${W + 2700}px;height:${H + 600}px;background:repeating-linear-gradient(112deg,${u} 0px,${v} 190px,${u} 380px,${u} 520px);"></div>` +
    `<div class="ra ${k}-g" style="left:${-W}px;top:0;width:${W * 0.8}px;height:${H}px;background:linear-gradient(90deg,rgba(255,255,255,0) 0%,${l} 50%,rgba(255,255,255,0) 100%);"></div><div class="ra" style="left:0;top:0;width:${W}px;height:${H}px;background:radial-gradient(900px 1300px at 50% 42%,rgba(0,0,0,0) 40%,${f === 'notte' ? 'rgba(4,8,18,0.55)' : 'rgba(90,64,10,0.22)'} 100%);"></div></div>`; };

  // biglietto: largo piu dello schermo quando e il protagonista, stretto quando sta con gli altri
  const G = { largo: { x: -300, w: 1560, h: 440 }, riga: { x: 0, w: 888, h: 212 }, lista: { x: 0, w: 888, h: 880 } };
  const slot = i => 300 + i * 234, yA = [6, 128];
  const carta = (k, g, y, dentro, extra) => `<div class="ra ${k}" style="left:${g.x}px;top:${y}px;width:${g.w}px;height:${g.h}px;border-radius:34px;background:${AVORIO};box-shadow:0 40px 70px rgba(4,8,18,0.42),inset 0 0 0 3px rgba(138,106,31,0.30);overflow:hidden;${extra || ''}">${dentro}</div>`;
  const nome = b.nome + ' ' + b.valore, fv = misura(b.valore, 760, 250, 90, 'm', 1).pt, stato = (t, col, k) => `<div class="ra ra-m ${k}" style="left:44px;top:338px;font-size:${misura(t, 780, 76, 50, 'm', 1).pt}px;white-space:nowrap;color:${col};${/fine|arr/.test(k) ? 'opacity:0;' : ''}">${esc(t)}</div>`;
  const pieno = k => `<div class="ra ${k}-in" style="left:300px;top:0;width:888px;height:440px;"><div class="ra ra-m" style="left:46px;top:34px;font-size:64px;white-space:nowrap;color:${SCURO};">${esc(b.nome)}</div><div class="ra ra-i ${k}-es" style="right:44px;top:44px;font-size:42px;line-height:1;white-space:nowrap;color:${GRIGIO};">Numeri di esempio</div>` +
    `<div class="ra ra-m" style="left:38px;top:${r2(92 + (232 - fv) / 2)}px;font-size:${fv}px;line-height:1;white-space:nowrap;color:${NOTTE};">${esc(b.valore)}</div><div class="ra" style="left:44px;top:318px;width:800px;border-top:5px dashed rgba(15,23,42,0.28);"></div>${stato(b.stato, GRIGIO, k + '-st')}${stato(rc.blocco.esito, KO, k + '-fine')}${stato(rc.arrivo.esito, OK, k + '-arr')}</div>`;
  const fr = Math.min(misura(nome, 436, 96, 56, 'm', 1).pt), fc = Math.min(...c.richieste.map(v => misura(v, 436, 96, 60, 'm', 1).pt)), corto = (k, t, pt) => `<div class="ra ra-m ra-f ${k}" style="left:40px;top:0;height:212px;font-size:${pt}px;white-space:nowrap;color:${NOTTE};">${esc(t)}</div>`;
  const chi = (k, t, mio) => `<div class="ra ra-m ra-f ${k}" style="right:0;top:0;width:350px;height:212px;justify-content:center;gap:16px;font-size:${misura(t, mio ? 210 : 300, 84, 50, 'm', 1).pt}px;color:#fff;background:${mio ? OK : '#4C5B74'};transform:translateX(900px);">${mio ? '<svg width="66" height="66" viewBox="0 0 52 52" fill="none" stroke="#fff" stroke-width="9" stroke-linecap="round" stroke-linejoin="round"><path d="M8 28l13 13 24-30"/></svg>' : ''}${esc(t)}</div>`;
  const fl = Math.min(...c.lista.map(v => misura(v, 640, 112, 64, 'm', 1).pt)), righe = c.lista.map((v, j) => `<div class="ra b-r${j}" style="left:44px;top:${212 + j * 216}px;width:800px;height:216px;border-top:5px ${j ? 'solid' : 'dashed'} rgba(15,23,42,0.18);opacity:0;"><svg class="ra b-q${j}" style="left:0;top:44px;overflow:visible;" width="124" height="124" viewBox="0 0 160 160"><rect x="7" y="7" width="146" height="146" rx="34" fill="#FFFCF5" stroke="${SCURO}" stroke-width="11"/>${j ? '' : `<rect class="b-ok" x="2" y="2" width="156" height="156" rx="38" fill="${OK}" opacity="0"/><path class="b-v" d="M42 84l28 28 50-62" fill="none" stroke="#fff" stroke-width="19" stroke-linecap="round" stroke-linejoin="round" stroke-dasharray="130" stroke-dashoffset="130" opacity="0"/>`}</svg><div class="ra ra-m ra-f" style="left:164px;top:0;height:210px;font-size:${fl}px;white-space:nowrap;color:${NOTTE};">${esc(v)}</div></div>`).join('');

  // titoli: uno per volta, sempre grandi
  const titolo = (k, t, y, h, col, su, n, lato) => { const una = misura(t, 888, 136, 80, 'm', n || 2), m = lato ? misura(t, lato, 136, 60, 'm', una.n > 1 ? 2 : 1) : una, w = lato || 888; return `<div class="ra ra-m ra-b ra-f ${k}" style="left:0;top:${y}px;width:${w}px;height:${h}px;font-size:${m.pt}px;line-height:1.02;color:${col};${su ? '' : 'opacity:0;transform:translateY(90px);'}"><span class="ra-b">${esc(t)}</span></div>`; };
  const Z = c.titoli, filo = (k, col, giu) => `<div class="ra" style="left:0;top:-900px;width:888px;height:${900 + giu}px;overflow:hidden;"><div class="ra ${k}" style="left:438px;top:0;width:12px;height:3200px;background:${col};"></div>` + [0, 1, 2, 3].map(i => `<div class="ra ${k}-p" style="left:426px;top:${i * 420}px;width:36px;height:120px;border-radius:18px;background:#FFF3CF;box-shadow:0 0 50px 14px rgba(255,226,150,0.55);"></div>`).join('') + '</div>';   // si ferma prima dei titoli
  const palco = (k, html) => `<div class="ra ${k}" style="left:${r2(X)}px;top:${r2(Y0)}px;width:888px;height:1230px;transform-origin:0 0;transform:scale(${r2(s * 1000) / 1000});"><div class="ra ${k}-c" style="left:0;top:0;width:888px;height:1230px;transform-origin:444px 500px;">${html}</div></div>`;
  const frase = (j, v, y, h, col, segno, via) => { const una = misura(v, 700, 92, 40, 'm', 1).pt, pt = !j && una >= 66 ? una : misura(v, 700, j ? 120 : 92, 54, 'm', 2).pt, scritta = (cl, c2, st) => `<div class="ra ra-m ra-f" style="left:150px;top:0;width:704px;height:${h}px;font-size:${pt}px;line-height:1.08;color:${c2};"><span class="ra-b"><span class="${cl}" style="${st}">${esc(v)}</span></span></div>`;
    return `<div class="ra e${j}" style="left:0;top:${y}px;width:888px;height:${h}px;border-radius:34px;background:${AVORIO};box-shadow:0 40px 70px rgba(4,8,18,0.42),inset 0 0 0 6px ${col};transform:${via};"><svg class="ra e${j}s" style="left:36px;top:${h / 2 - 42}px;transform:scale(0);transform-origin:50% 50%;" width="84" height="84" viewBox="0 0 74 74"><circle cx="37" cy="37" r="37" fill="${col}"/><path d="${segno}" fill="none" stroke="#fff" stroke-width="9" stroke-linecap="round" stroke-linejoin="round"/></svg>${scritta('', j ? NOTTE : GRIGIO, '')}${j ? '' : scritta('ra-sfondo e-sb', 'transparent', `background:linear-gradient(${KO},${KO}) 0 56% / 0% 11px no-repeat;`)}</div>`; };
  const LX = 444, LW = 310, LY = 842;   // lucchetto: foro al centro, l arco tocca il biglietto
  const apertura = k => fondo(k + '-f0', 'notte') + palco(k + '-pal0', filo(k + '-filo', ORO, 880) + `<div class="ra ${k}-lu" style="left:0;top:0;width:888px;height:1230px;transform-origin:444px 1000px;">${simbolo('lucchetto', LX, LY, LW, AVORIO, '#B9C6DC', ORO, k + '-sim')}</div>` + titolo(k + '-t0', Z.apre[0], 978, 252, AVORIO, true) + (k === 'u' ? titolo('u-t1', Z.apre[1], 978, 252, AVORIO) : ''));
  const big = (k, altro) => palco(k + '-pal', altro + carta(k === 'u' ? 'b-c' : k + '-c0', G.largo, yA[0], pieno(k === 'u' ? 'b' : k) + (k === 'u' ? `<div class="ra b-rg" style="left:0;top:0;width:888px;height:212px;opacity:0;">${corto('b-nm', nome, fr)}${c.capoLista ? corto('b-cl', c.capoLista, misura(c.capoLista, 500, 96, 56, 'm', 1).pt).replace('left:40px;', 'left:40px;opacity:0;') : ''}${chi('b-chi', c.altri, false)}</div>${righe}` : '')));

  const A = R.COP, B = r2(A + R.PUNTO - p), C = r2(B + R.PUNTO), D = r2(A + 3 * R.PUNTO), F = R.FINE;
  const cerchio = (k, [x, y]) => `clip-path:circle(0px at ${x}px ${y}px);`;
  // le richieste si leggono in fretta: un battito passa alla lista, che ha piu parole (R.TAGLI: anche gli effetti sonori lo seguono)
  R.TAGLI = [B, C];
  clip('s-fondi', F + 0.6, 6, apertura('u') + fondo('f1', 'oro', cerchio('f1', px(LX, LY))) + fondo('f2', 'notte', 'transform:translateY(' + (H + 80) + 'px);') + fondo('f3', 'avorio', cerchio('f3', px(444, slot(3) + 106))) + fondo('f4', 'notte', cerchio('f4', px(720, 330))) + palco('fil', `<div class="ra fil4" style="left:0;top:0;opacity:0;">${filo('w', ORO, 300)}</div>`), 0, 1);
  clip('s-ogg', F + 0.6, 8, big('u', c.richieste.map((v, j) => carta('r-c' + j, G.riga, slot(j), corto('r-n' + j, v, fc) + chi('r-chi' + j, j === c.nostra ? c.noi : c.altri, j === c.nostra), `transform:translateY(-1500px) rotate(${[-14, 11, -9][j]}deg);`)).join('') +
    (c.errore ? frase(0, c.errore[0], 536, 250, KO, 'M24 24l26 26M50 24L24 50', 'translateX(-1500px)') + frase(1, c.errore[1], 812, 330, '#8A6A1F', 'M18 37h36M40 23l14 14-14 14', 'translateY(1500px) rotate(3deg)') : '') + titolo('t2', Z.raccoglie, 0, 270, NOTTE) + titolo('t3', Z.conta, 0, 270, AVORIO) + `<div class="ra ra-m ra-f t4" style="${c.errore ? 'display:none;' : ''}left:-8px;top:0;height:270px;font-size:290px;line-height:0.9;letter-spacing:-0.04em;white-space:nowrap;color:${ORO};opacity:0;"><span style="font-size:124px;color:${AVORIO};margin-right:30px;letter-spacing:-0.02em;">Solo</span>1<span style="font-size:124px;color:${AVORIO};margin-left:30px;letter-spacing:-0.02em;">su ${c.richieste.length + 1}</span></div>` +
    titolo('t5', Z.sblocca[0], 0, 270, NOTTE, false, 2, 600) + titolo('t6', Z.sblocca[1], 0, 270, NOTTE)) +
    palco('lu2', `<div class="ra l2" style="left:0;top:0;width:888px;height:1230px;transform-origin:720px 420px;transform:translate(1100px,-900px) rotate(30deg);">${simbolo('lucchetto', 716, 430, 290, NOTTE2, '#8FA0BE', ORO, 'l2s')}</div>`) +
    palco('fin', titolo('t7', Z.chiude, 520, 420, AVORIO, false, 3) + `<div class="ra ra-m ra-f fp" style="left:0;top:984px;height:128px;padding:0 60px;border-radius:64px;white-space:nowrap;background:${ORO};color:${NOTTE};font-size:56px;opacity:0;">${esc(invito)}</div>`), 0, 2);

  // sfondo sempre in movimento, uguale per tutti i fondi; le luci sul filo corrono verso il lucchetto
  ['u-f0', 'f1', 'f2', 'f3', 'f4'].forEach((k, i) => { to(`.${k}-l`, { x: 900 }, 0, F + 0.6, 'none'); const a = [0, A, B, C, D][i]; to(`.${k}-g`, { x: W * 2.6 }, a + 0.3, 3.4, 'sine.inOut'); });
  tl.push(`tl.to('.u-filo-p', { y: 900, duration: ${r2(A)}, ease: 'none' }, 0);`, `tl.to('.w-p', { y: 1700, duration: ${r2(F - D + 0.6)}, ease: 'none' }, ${D});`);

  // A) l ordine scende, sbatte, riprova piu forte e taglia i bordi: poi si vede la domanda
  const u1 = 0.36, u2 = r2(u1 + Math.max(3 * p, 1.4)), u3 = r2(u2 + 2 * p);
  to('.b-c', { y: yA[1] - yA[0] }, 0, u1, 'none'); evento(u1, 'errore'); to('.b-st', { opacity: 0 }, u1, 0.08); to('.b-fine', { opacity: 1 }, u1 + 0.02, 0.12); to('.u-lu', { scaleY: 0.94 }, u1, 0.06); to('.u-lu', { scaleY: 1 }, u1 + 0.06, 0.25, 'back.out(3)');
  to('.b-c', { y: 40, rotation: -2.4 }, u1 + 0.05, u2 - u1 - 0.35, 'power2.out'); to('.b-c', { y: yA[1] - yA[0], rotation: 1.2 }, u2 - 0.24, 0.24, 'power3.in'); evento(u2, 'battuta'); to('.u-pal-c', { scale: 1.07 }, u2, 0.1); to('.u-pal-c', { scale: 1 }, u2 + 0.1, 0.5); to('.u-lu', { rotation: 5 }, u2, 0.07); to('.u-lu', { rotation: 0 }, u2 + 0.07, 0.4, 'back.out(4)');
  to('.u-t0', { opacity: 0, y: -90 }, u2 - 0.02, 0.18, 'power2.in'); to('.u-t1', { opacity: 1, y: 0 }, u2 + 0.12, 0.36);
  to('.b-c', { y: 60, rotation: -1.6 }, u2 + 0.1, u3 - u2 - 0.3, 'power2.out'); to('.b-c', { y: yA[1] - yA[0], rotation: 0 }, u3 - 0.2, 0.2, 'power3.in'); to('.b-c', { y: 96, rotation: -0.8 }, u3 + 0.02, A - u3 - 0.2, 'sine.out');

  // A -> B) il fondo oro si apre dal foro della serratura; l ordine diventa l ultima delle richieste
  to('.f1', { clipPath: `circle(${H * 1.3}px at ${px(LX, LY).map(v => v + 'px').join(' ')})` }, A - 0.18, 0.6, 'power2.in'); evento(A, 'spostamento');
  to('.u-t1', { opacity: 0, y: 120 }, A - 0.2, 0.2, 'power2.in');
  const taglia = (g, y, t, dur, e) => to('.b-c', { left: g.x, top: y, width: g.w, height: g.h, y: 0, rotation: 0 }, t, dur, e);
  to('.b-in', { opacity: 0 }, A - 0.05, 0.14); tl.push(`tl.fromTo('.b-nm', { left: 340 }, { left: 40, duration: 0.6, ease: 'power3.inOut' }, ${r2(A - 0.05)});`); taglia(G.riga, slot(3), A - 0.05, 0.6, 'power3.inOut'); to('.b-rg', { opacity: 1 }, A + 0.06, 0.16);
  to('.t2', { opacity: 1, y: 0 }, A + 0.35, 0.36);
  c.richieste.forEach((v, i) => { const j = c.richieste.length - 1 - i, t = A + 0.5 + i * Math.max(p, 0.5); to('.r-c' + j, { y: 0, rotation: [-1.4, 1.2, -0.9][j] }, t, 0.42, 'power3.in'); to('.r-c' + j, { rotation: [0.8, -0.8, 0.7][j] }, t + 0.42, 0.9, 'power2.out'); if (!i) evento(t + 0.42, 'battuta');
    to('.b-c', { y: 12 }, t + 0.42, 0.06); to('.b-c', { y: 0 }, t + 0.48, 0.25, 'back.out(3)'); for (let q = j + 1; q < c.richieste.length; q++) { to('.r-c' + q, { y: 12 }, t + 0.42, 0.06); to('.r-c' + q, { y: 0 }, t + 0.48, 0.25, 'back.out(3)'); } });
  to('.u-pal-c', { scale: 1.045 }, A + 2.2, B - A - 2.3, 'sine.inOut');

  // B -> C) le stesse carte, il fondo sale blu: a ognuna il suo chi, poi il numero
  to('.f2', { y: 0 }, B - 0.25, 0.55, 'power3.inOut'); evento(B, 'spostamento'); to('.t2', { opacity: 0, y: -90 }, B - 0.2, 0.2, 'power2.in'); to('.t3', { opacity: 1, y: 0 }, B + 0.12, 0.36); to('.u-pal-c', { scale: 1 }, B - 0.1, 0.5, 'power2.inOut');
  // con c.errore [detto di solito, vero motivo]: le richieste escono, resta l ordine con le due frasi sotto; se no a ognuna il suo chi e il conto
  if (c.errore) { c.richieste.forEach((v, j) => to('.r-c' + j, { x: j % 2 ? 1300 : -1300, rotation: j % 2 ? 14 : -14 }, B - 0.2 + j * 0.05, 0.42, 'power2.in')); taglia(G.riga, slot(0), B - 0.05, 0.55, 'power3.inOut'); const z = r2(B + 1.45), v = r2(z + 0.7);
    to('.e0', { x: 0, rotation: -1 }, B + 0.5, 0.42); to('.e0s', { scale: 1 }, z, 0.24, 'back.out(2.4)'); to('.e-sb', { backgroundSize: '100% 11px' }, z, 0.4, 'power2.inOut'); evento(z + 0.05, 'errore'); to('.e0', { scale: 0.96, opacity: 0.8 }, v - 0.1, 0.3);
    to('.e1', { y: 0, rotation: 0 }, v, 0.44, 'back.out(1.2)'); to('.e1s', { scale: 1 }, v + 0.3, 0.26, 'back.out(2.4)'); evento(v + 0.33, 'conferma'); to('.u-pal-c', { scale: 1.035 }, v + 0.5, C - v - 0.7, 'sine.inOut');
    to('.e0', { x: -1300, rotation: -12 }, C - 0.24, 0.4, 'power2.in'); to('.e1', { y: 1500 }, C - 0.2, 0.4, 'power2.in'); to('.t3', { opacity: 0, y: -90 }, C - 0.2, 0.2, 'power2.in'); } else {
  c.richieste.concat(0).forEach((v, j) => { const k = j < c.richieste.length ? 'r-c' + j : 'b-c', q = j < c.richieste.length ? 'r-chi' + j : 'b-chi', t = B + 0.75 + j * Math.max(p * 0.75, 0.36); to('.' + k, { rotation: 0, x: 0 }, t - 0.05, 0.2); to('.' + q, { x: 0 }, t, 0.26, 'power3.out'); to('.' + k, { x: -16 }, t + 0.1, 0.08); to('.' + k, { x: 0 }, t + 0.18, 0.25, 'back.out(3)'); });
  const n = r2(B + 0.75 + 4 * Math.max(p * 0.75, 0.36) + 0.25); to('.t3', { opacity: 0, y: -90 }, n - 0.2, 0.2, 'power2.in'); tl.push(`tl.fromTo('.t4', { opacity: 0, scale: 2.2, transformOrigin: '0% 60%' }, { opacity: 1, scale: 1, duration: 0.3, ease: 'power3.in', immediateRender: false }, ${r2(n - 0.05)});`); evento(n + 0.25, 'conferma');
  c.richieste.concat(0).forEach((v, j) => { const k = j < c.richieste.length ? 'r-c' + j : 'b-c'; if (j === c.nostra) { to('.' + k, { scale: 1.05, x: 10 }, n + 0.2, 0.3, 'back.out(2.5)'); } else to('.' + k, { x: 22 + j * 8 }, n + 0.25, C - n - 0.5, 'sine.inOut'); });
  to('.u-pal-c', { scale: 1.04 }, n + 0.3, C - n - 0.5, 'sine.inOut'); }

  // C -> D) le altre escono, l ordine si apre e diventa la lista; il lucchetto torna attaccato a lui
  to('.f3', { clipPath: `circle(${H * 1.3}px at ${px(444, slot(3) + 106).map(v => v + 'px').join(' ')})` }, C - 0.1, 0.55, 'power2.in'); evento(C, 'spostamento'); to('.u-pal-c', { scale: 1 }, C - 0.15, 0.4, 'power2.inOut');
  if (!c.errore) c.richieste.forEach((v, j) => to('.r-c' + j, { x: j % 2 ? 1300 : -1300, rotation: j % 2 ? 14 : -14 }, C - 0.22 + j * 0.05, 0.42, 'power2.in')); to('.t4', { opacity: 0, y: -160 }, C - 0.2, 0.22, 'power2.in');
  to('.b-chi', { x: 900 }, C - 0.12, 0.22, 'power2.in'); taglia(G.lista, 318, C - 0.05, 0.6, 'power3.inOut'); to('.b-c', { x: 0 }, C - 0.05, 0.4); to('.t5', { opacity: 1, y: 0 }, C + 0.3, 0.36);
  tl.push(`tl.to('.l2', { x: 0, y: 0, rotation: 8, duration: 0.5, ease: 'power3.in' }, ${r2(C + 0.25)});`); evento(C + 0.75, 'battuta'); to('.b-c', { rotation: 1.6, y: 14 }, C + 0.75, 0.08); to('.b-c', { rotation: 0, y: 0 }, C + 0.83, 0.4, 'back.out(3)'); to('.l2', { rotation: -3 }, C + 0.76, 0.6, 'back.out(3)');
  c.lista.forEach((v, j) => to('.b-r' + j, { opacity: 1 }, C + 0.4 + j * 0.12, 0.2)); if (c.capoLista) { to('.b-nm', { opacity: 0 }, C + 0.02, 0.12); to('.b-cl', { opacity: 1 }, C + 0.16, 0.16); }   // il biglietto diventa la lista: cambia anche l intestazione
  const k1 = r2(C + 1.75); to('.b-q0', { scale: 1.25, transformOrigin: '50% 50%' }, k1 - 0.1, 0.1); to('.b-q0', { scale: 1 }, k1, 0.3, 'back.out(3)'); to('.b-ok', { opacity: 1 }, k1 - 0.02, 0.08); to('.b-v', { opacity: 1 }, k1, 0.02); to('.b-v', { strokeDashoffset: 0 }, k1 + 0.02, 0.22, 'power2.out');
  const k2 = r2(k1 + 0.45); to('.l2s-arco', { y: -40 }, k2, 0.18, 'back.out(3)'); evento(k2, 'conferma'); to('.l2', { x: 62, y: -6, rotation: 6 }, k2 - 0.12, 0.3); to('.l2', { x: 620, y: 260, rotation: 70 }, k2 + 0.25, 0.4, 'power2.in');
  to('.t5', { opacity: 0, y: -90 }, k2 - 0.14, 0.18, 'power2.in'); to('.t6', { opacity: 1, y: 0 }, k2 + 0.48, 0.32);
  [1, 2].forEach(j => { const t = k2 + 0.9 + (j - 1) * 0.4; to('.b-r' + j, { x: 26 }, t, 0.14); to('.b-r' + j, { x: 0 }, t + 0.14, 0.3, 'back.out(3)'); }); to('.u-pal-c', { scale: 1.035 }, k2 + 0.4, D - k2 - 0.6, 'sine.inOut');

  // D -> fine) il biglietto si richiude, passa e arriva; poi si stringe nel cuore
  to('.f4', { clipPath: `circle(${H * 1.4}px at ${px(444, 500).map(v => v + 'px').join(' ')})` }, D - 0.15, 0.55, 'power2.in'); tl.push(`tl.set('.f4', { clipPath: 'circle(0px at ${px(444, 500).map(v => v + 'px').join(' ')})' }, ${r2(D - 0.3)});`); to('.fil4', { opacity: 1 }, D + 0.1, 0.2); evento(D, 'spostamento');
  to('.t6', { opacity: 0, y: -90 }, D - 0.2, 0.2, 'power2.in'); c.lista.forEach((v, j) => to('.b-r' + j, { opacity: 0 }, D - 0.1, 0.15)); to('.b-rg', { opacity: 0 }, D - 0.18, 0.13); to('.u-pal-c', { scale: 1 }, D - 0.1, 0.4);
  tl.push(`tl.set('.b-fine', { opacity: 0 }, ${D}); tl.set('.b-st', { opacity: 1 }, ${D});`); tl.push(`tl.fromTo('.b-in', { left: 0 }, { left: 300, duration: 0.5, ease: 'power3.inOut', immediateRender: false }, ${r2(D - 0.05)});`); to('.b-in', { opacity: 1 }, D - 0.02, 0.16); taglia(G.largo, 30, D - 0.05, 0.5, 'power3.inOut');
  const g = r2(D + 0.75); to('.b-c', { y: -34 }, D + 0.47, 0.14); to('.b-c', { y: 22 }, g - 0.14, 0.14, 'power3.in'); to('.b-c', { y: 0 }, g, 0.4, 'back.out(2.5)'); evento(g, 'conferma'); tl.push(`tl.set('.b-st', { opacity: 0 }, ${r2(D + 0.46)}); tl.set('.b-arr', { opacity: 1 }, ${r2(D + 0.46)});`);   /* cambio secco fra i due movimenti del biglietto: le due scritte non si sovrappongono mai */ to('.u-pal-c', { scale: 1.06 }, g, 0.1); to('.u-pal-c', { scale: 1 }, g + 0.1, 0.5);
  to('.t7', { opacity: 1, y: 0 }, g + 0.1, 0.4); to('.fp', { opacity: 1 }, g + 0.55, 0.3); to('.b-c', { y: 16, rotation: -1.2 }, g + 0.5, F - g - 0.6, 'sine.inOut');
  const cu = [(W / 2 - X) / s, ((H - 300) / 2 - 40 + 150 - Y0) / s]; to('.b-c', { x: r2(cu[0] - 444), y: r2(cu[1] - 250), scale: 0.16, rotation: 0, opacity: 0 }, F + 0.02, 0.5, 'power3.in');

  to('.b-es', { opacity: 0 }, r2(A - 0.2), 0.2, 'none');   // una volta sola: quando il biglietto torna nel finale la scritta non c e piu
  finale(el, tl, T, F, R.DUR, R.BATTITO, R.DUR - ANELLO - 0.34); el[el.length - 1] = el[el.length - 1].replace('z-index:4;', 'z-index:20;');
  const ar = r2(R.DUR - ANELLO); clip('s-rit', R.DUR, 21, `<div class="ra rit-tutto" style="left:0;top:0;width:${W}px;height:${H}px;opacity:0;">${apertura('rit')}${big('rit', '')}</div>`, ar, 6); to('.rit-tutto', { opacity: 1 }, ar, ANELLO, 'power1.inOut');
  return { el, tl, dur: R.DUR, T };
};
