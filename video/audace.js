/**
 * Reel a tutto schermo (prova del 2026-12-25, stile: 'audace'): un solo racconto continuo con la camera che si muove, al posto delle schede.
 * Legge gli stessi dati delle scene (mostra): flusso in copertina, poi messaggi, accesso e tabella. Con altri tipi torna null e il reel resta quello di sempre.
 *   1. l ordine cade e sbatte contro una parete chiusa; la camera entra nella serratura
 *   2. le richieste arrivano una sull altra, verso chi guarda
 *   3. ogni richiesta si gira e dice chi puo farla, il conto resta grande in alto
 *   4. la lista si spunta e la serratura si apre
 *   5. la parete si divide e l ordine passa
 * Testi da leggere fra 250 e 1480 px in verticale e entro 960 px a destra; sfondi e oggetti riempiono tutto il fotogramma.
 */
'use strict';
const r2 = x => Math.round(x * 100) / 100;
const NOTTE = '#0F172A', NOTTE2 = '#1B2944', ORO = '#C9A962', AVORIO = '#F6EEDD', SCURO = '#8A6A1F', KO = '#C8432F', OK = '#2F8A50', INK = '#13203A';
const adatta = m => !!m && m.copertina && m.copertina.tipo === 'flusso' && m.copertina.daDato && Array.isArray(m.punti) && m.punti.length === 3 && ['messaggi', 'accesso', 'tabella'].every((t, i) => m.punti[i] && m.punti[i].tipo === t) &&
  m.punti[0].messaggi.length === m.punti[1].voci.length && m.punti[2].colonne.length === 2 && m.punti[2].righe.length === 3;

const css = `
  .au { position: absolute; } .au-m { font-family: Montserrat, sans-serif; font-weight: 800; letter-spacing: -0.02em; line-height: 1.06; }
  .au-i { font-family: Inter, sans-serif; font-weight: 400; line-height: 1.32; }
  .au-3 { transform-style: preserve-3d; }
  .au-f { display: flex; align-items: center; }
`;

function reel(d, o) {
  const { R, W, H, esc, corpo, finale, T, ANELLO } = o, m = d.mostra, el = [], tl = [], X = 72, L = 888;
  const T1 = R.COP, T2 = r2(R.COP + R.PUNTO), T3 = r2(R.COP + 2 * R.PUNTO), C0 = R.C0, p = R.BATTITO || 0.5;
  const clip = (id, a, b, html, z, traccia, st) => el.push(`<div id="${id}" class="clip" data-start="${r2(a)}" data-duration="${r2(b - a)}" data-track-index="${traccia}" style="position:absolute;left:0;top:0;width:${W}px;height:${H}px;overflow:hidden;z-index:${z};${st || ''}">${html}</div>`);
  const ft = (s, da, al, t) => tl.push(`tl.fromTo('${s}', ${JSON.stringify(da)}, ${JSON.stringify(al)}, ${r2(t)});`);
  const to = (s, al, t) => tl.push(`tl.to('${s}', ${JSON.stringify(al)}, ${r2(t)});`);
  const pieno = (st, html, id) => `<div class="au"${id ? ` id="${id}"` : ''} style="left:0;top:0;width:${W}px;height:${H}px;${st}">${html || ''}</div>`;
  const tit = (s, y, col, max, righe, id) => `<div class="au au-m" id="${id}" style="left:${X}px;top:${y}px;width:${L}px;font-size:${corpo(s, L, max, 56, 0.56, righe)}px;color:${col};text-wrap:balance;">${esc(s)}</div>`;

  // lucchetto con la serratura al centro (cx, cy); classi per muovere arco e corpo
  const lucchetto = (cx, cy, w, c1, c2, foro, k) => { const h = w * 1.3; return `<svg class="au ${k}" style="left:${r2(cx - w / 2)}px;top:${r2(cy - h * 0.68)}px;overflow:visible;" width="${w}" height="${r2(h)}" viewBox="0 0 200 260">` +
    `<path class="${k}-arco" d="M46 118V80a54 54 0 0 1 108 0v38" fill="none" stroke="${c2}" stroke-width="26" stroke-linecap="round"/><rect x="12" y="108" width="176" height="144" rx="26" fill="${c1}"/><rect x="12" y="108" width="176" height="20" rx="10" fill="#fff" opacity="0.16"/>` +
    `<circle cx="100" cy="170" r="19" fill="${foro}"/><path d="M92 178h16l7 42h-30z" fill="${foro}"/></svg>`; };
  // l ordine: un biglietto con le tacche ai lati
  const biglietto = (k, y, stato, col) => { const s = String(m.copertina.daDato).split(' '), num = s.pop(), h = 340, w = 840; return `<div class="au" id="${k}" style="left:${(W - w) / 2}px;top:${y}px;width:${w}px;height:${h}px;filter:drop-shadow(0 34px 40px rgba(0,0,0,0.45));">` +
    `<div class="au" style="left:0;top:0;width:${w}px;height:${h}px;border-radius:30px;background:${AVORIO};-webkit-mask:radial-gradient(circle 30px at 0 236px,#0000 98%,#000) left/51% 100% no-repeat,radial-gradient(circle 30px at 100% 236px,#0000 98%,#000) right/51% 100% no-repeat;"></div>` +
    `<div class="au" style="left:48px;top:234px;width:${w - 96}px;border-top:4px dashed rgba(15,23,42,0.28);"></div>` +
    `<div class="au au-m" style="left:52px;top:34px;font-size:44px;color:${SCURO};">${esc(s.join(' '))}</div><div class="au au-i" style="right:52px;top:36px;font-size:34px;color:#4A5966;">esempio</div>` +
    `<div class="au au-m" style="left:46px;top:70px;font-size:164px;line-height:1;color:${NOTTE};">${esc(num)}</div>` +
    `<div class="au au-m" id="${k}-via" style="left:52px;top:264px;font-size:48px;color:#4A5966;">${stato}</div>` + (col ? `<div class="au au-m" id="${k}-fine" style="left:52px;top:264px;font-size:48px;color:${col[1]};opacity:0;">${esc(col[0])}</div>` : '') + '</div>'; };
  const sfondoNotte = `background:radial-gradient(900px 1100px at 50% 24%, #24365C 0%, ${NOTTE} 70%);`;
  const colonna = (k, a, b) => `<div class="au" id="${k}" style="left:${W / 2 - 60}px;top:${a}px;width:120px;height:${b - a}px;background:linear-gradient(90deg,rgba(201,169,98,0) 0%,rgba(201,169,98,0.30) 50%,rgba(201,169,98,0) 100%);"></div><div class="au" style="left:${W / 2 - 5}px;top:${a}px;width:10px;height:${b - a}px;background:${ORO};"></div>`;
  const parete = 'background:linear-gradient(180deg,#FFF9EA 0%,#F6EEDD 34%,#E6D9BB 100%);';

  // 1) copertina. Il CSS e gia il primo fotogramma: serve uguale per il ritorno dell anello
  const YP = 905, KX = W / 2, KY = 1690, KW = 330;
  const copertina = k => pieno(sfondoNotte) + `<div class="au" id="${k}-mondo" style="left:0;top:0;width:${W}px;height:${H}px;transform-origin:${KX}px ${KY}px;">` + colonna(k + '-col', -200, YP) + biglietto(k + '-b', 262, 'Verso il gestionale', [m.copertina.guasto, KO]) +
    `<div class="au" id="${k}-par" style="left:-60px;top:${YP}px;width:${W + 120}px;height:${H - YP + 80}px;${parete}"><div class="au" style="left:0;top:0;width:100%;height:16px;background:${ORO};"></div></div>` +
    `<div class="au au-m" id="${k}-occ" style="left:${X}px;top:${YP + 62}px;font-size:34px;letter-spacing:0.12em;text-transform:uppercase;color:${SCURO};">${esc(d.occhiello || '')}</div>` +
    tit(d.titolo, YP + 118, NOTTE, 96, 4, k + '-tit') + lucchetto(KX, KY, KW, INK, '#3B4E73', ORO, k + '-luc') + '</div>';
  clip('s-au1', 0, T1, copertina('u'), 1, 1);
  // tre colpi: il biglietto cade, sbatte, risale piu in basso ogni volta
  const cad = YP - 340 - 262, colpi = [0.95, 0.95 + 4 * p, 0.95 + 7 * p];
  [[0, 0], [0.42, 1], [0.7, 2]].forEach(([risale, j]) => { const t = colpi[j]; if (j) to('#u-b', { y: cad * risale, rotation: j % 2 ? -3 : 2.4, duration: 0.42, ease: 'power2.out' }, t - 0.86);
    to('#u-b', { y: cad, rotation: 0, duration: 0.36, ease: 'power3.in' }, t - 0.36); to('#u-b', { scaleY: 0.93, duration: 0.05, transformOrigin: '50% 100%' }, t); to('#u-b', { scaleY: 1, duration: 0.18, ease: 'back.out(3)' }, t + 0.05);
    to('#u-par', { y: 12, duration: 0.05 }, t); to('#u-par', { y: 0, duration: 0.3, ease: 'elastic.out(1,0.4)' }, t + 0.05);
    [-7, 6, -3, 0].forEach((r, i) => to('.u-luc', { rotation: r, transformOrigin: '50% 40%', duration: 0.07 }, t + i * 0.07)); });
  to('#u-b-via', { opacity: 0, duration: 0.1 }, colpi[0]); to('#u-b-fine', { opacity: 1, duration: 0.15 }, colpi[0] + 0.05);
  // la camera entra nella serratura (tutta oro): lo sfondo oro della scena dopo comincia gia qui
  const zoom = 0.62; to('#u-mondo', { scale: 1.035, duration: r2(T1 - zoom - 0.1), ease: 'none' }, 0.05);
  to('#u-mondo', { scale: 62, y: H / 2 - KY - 30, duration: zoom, ease: 'power3.in' }, T1 - zoom);

  // 2) le richieste, su oro pieno
  const n = m.punti[0].messaggi.length, hc = 204, gc = 22, yc = 590;
  const camera = 'perspective:1500px;perspective-origin:50% 42%;';
  let s2 = `<div class="au" id="v-piano" style="left:0;top:0;width:${W}px;height:${H}px;background:radial-gradient(1100px 1300px at 50% 30%,#DCBF7C 0%,${ORO} 55%,#A98A45 100%);overflow:hidden;"><div class="au au-m" id="v-n" style="right:-70px;top:900px;font-size:1250px;line-height:0.8;color:#8A6A1F;opacity:0.2;">${n}</div></div>`;
  s2 += tit(d.punti[0].titolo, 250, NOTTE, 108, 2, 'v-t') + `<div class="au au-i" id="v-x" style="left:${X}px;top:482px;width:${L}px;font-size:46px;color:${NOTTE};">${esc(d.punti[0].testo)}</div>`;
  m.punti[0].messaggi.forEach((v, j) => { const y = yc + j * (hc + gc);
    s2 += `<div class="au" id="v-c${j}" style="left:${X}px;top:${y}px;width:${L}px;height:${hc}px;border-radius:30px;background:linear-gradient(100deg,${NOTTE2},${NOTTE});box-shadow:0 26px 50px rgba(40,26,0,0.42);backface-visibility:hidden;"><div class="au au-m au-f" style="left:40px;top:0;height:100%;font-size:136px;color:${ORO};">${j + 1}</div>` +
      `<div class="au au-m au-f" style="left:178px;top:0;width:${L - 210}px;height:100%;font-size:${corpo(v[1], L - 220, 62, 44, 0.6, 2)}px;line-height:1.12;color:${AVORIO};text-wrap:balance;"><span>${esc(v[1])}</span></div></div>`; });

  // 3) chi puo farle: ogni carta si gira sul posto, il conto resta in alto
  const voci = m.punti[1].voci, nostro = m.punti[1].nostro, mie = voci.filter(v => v[1] === nostro).length, hr = 138, gr = 15, yr = 748;
  let s3 = tit(d.punti[1].titolo, 250, AVORIO, 104, 2, 'w-t') +
    `<div class="au au-m" id="w-n" style="left:${X - 6}px;top:466px;font-size:276px;line-height:1;color:${ORO};white-space:nowrap;"><span style="position:relative;display:inline-block;width:0.64em;"><i id="w-n0" style="position:absolute;right:0;top:0;font-style:normal;line-height:1;">0</i><i id="w-n1" style="position:absolute;left:0;top:0;font-style:normal;line-height:1;opacity:0;">${mie}</i>&nbsp;</span><span id="w-su" style="display:inline-block;margin-left:34px;font-size:150px;color:${AVORIO};"> su ${voci.length}</span></div>` +
    `<div class="au au-i" id="w-es" style="right:${W - X - L}px;top:660px;font-size:34px;color:#B9C4D4;">esempio</div>`;
  voci.forEach((v, j) => { const mio = v[1] === nostro, y = yr + j * (hr + gr);
    s3 += `<div class="au" id="w-c${j}" style="left:${X}px;top:${y}px;width:${L}px;height:${hr}px;border-radius:26px;background:${NOTTE2};border:3px solid rgba(201,169,98,0.4);box-shadow:0 20px 40px rgba(0,0,0,0.4);backface-visibility:hidden;"><div class="au au-m au-f" style="left:36px;top:0;height:100%;font-size:62px;color:${AVORIO};">${esc(v[0])}</div>` +
      `<div class="au au-m au-f" id="w-e${j}" style="right:-3px;top:-3px;width:390px;height:${hr}px;border-radius:26px;background:${mio ? OK : KO};color:#fff;font-size:54px;justify-content:center;gap:22px;">` +
      (mio ? '<svg width="52" height="52" viewBox="0 0 52 52" fill="none" stroke="#fff" stroke-width="9" stroke-linecap="round" stroke-linejoin="round"><path d="M8 28l13 13 24-30"/></svg>' : '<svg width="44" height="54" viewBox="0 0 44 54"><path d="M11 24v-8a11 11 0 0 1 22 0v8" fill="none" stroke="#fff" stroke-width="7"/><rect x="2" y="22" width="40" height="30" rx="7" fill="#fff"/></svg>') + `${esc(v[1])}</div></div>`; });
  s3 += `<div class="au au-i" id="w-x" style="left:${X}px;top:${yr + voci.length * (hr + gr) + 14}px;width:${L}px;font-size:42px;color:#D5DCE7;text-wrap:balance;">${esc(d.punti[1].testo)}</div>`;
  const gigante = `<div id="w-g" class="au" style="left:0;top:0;width:${W}px;height:${H}px;opacity:0.5;">${lucchetto(760, 1560, 900, '#16223C', '#1C2A48', '#0A1020', 'w-gl')}</div>`;
  clip('s-au2', T1, T3 + 0.5, pieno(sfondoNotte) + gigante + `<div class="au au-3" id="v-cam" style="left:0;top:0;width:${W}px;height:${H}px;${camera}">${s2}${s3}</div>`, 2, 2);

  ft('#v-t', { opacity: 0.5, scale: 0.86, transformOrigin: '0% 100%' }, { opacity: 1, scale: 1, duration: 0.32, ease: 'power3.out' }, T1 - 0.03); ft('#v-x', { opacity: 0, y: 30 }, { opacity: 1, y: 0, duration: 0.4, ease: 'power3.out' }, T1 + 0.15);
  ft('#v-n', { y: 160, scale: 0.92 }, { y: -40, scale: 1.04, duration: R.PUNTO, ease: 'none' }, T1);
  // la camera non sta mai ferma: avanza piano su ogni quadro
  ft('#v-cam', { scale: 1 }, { scale: 1.035, duration: R.PUNTO - 0.3, ease: 'none', transformOrigin: '50% 45%' }, T1); to('#v-cam', { scale: 1, duration: 0.3, ease: 'power2.in' }, T2 - 0.3); to('#v-cam', { scale: 1.035, duration: R.PUNTO - 0.2, ease: 'none' }, T2 + 0.1);
  const giro = [-9, 8, -6, 7];
  for (let j = 0; j < n; j++) { const t = T1 - 0.34 + j * p * 1.5;   // una richiesta ogni battito e mezzo, da davanti a chi guarda
    ft('#v-c' + j, { opacity: 0, z: 1150, y: -260, rotation: giro[j], rotationX: -38 }, { opacity: 1, z: 0, y: 0, rotation: [-1.2, 0.9, -0.7, 1.1][j], rotationX: 0, duration: 0.5, ease: 'power3.in' }, t);
    for (let q = 0; q < j; q++) to('#v-c' + q, { z: -34, duration: 0.07, yoyo: true, repeat: 1 }, t + 0.48); }
  // fine del punto 2: il piano oro si inclina e sprofonda, le carte si girano
  const g = 0.55;
  to('#v-piano', { z: -2600, rotationX: 62, y: 700, opacity: 0, duration: g, ease: 'power2.in' }, T2 - 0.22); ['#v-t', '#v-x'].forEach(s => to(s, { opacity: 0, y: -90, duration: 0.22, ease: 'power2.in' }, T2 - 0.22));
  for (let j = 0; j < n; j++) { const t = T2 - 0.2 + j * 0.07; to('#v-c' + j, { rotationX: 90, duration: 0.2, ease: 'power2.in' }, t); to('#v-c' + j, { opacity: 0, duration: 0.01 }, t + 0.2); ft('#w-c' + j, { rotationX: -92, opacity: 1 }, { rotationX: 0, duration: 0.34, ease: 'back.out(1.5)' }, t + 0.2); tl.push(`tl.set('#w-c${j}', { opacity: 0 }, 0);`); }
  ft('#w-t', { opacity: 0, y: 70 }, { opacity: 1, y: 0, duration: 0.4, ease: 'power3.out' }, T2 + 0.05); ft('#w-n', { opacity: 0, z: 700 }, { opacity: 1, z: 0, duration: 0.42, ease: 'power3.out' }, T2 + 0.12); ft('#w-es', { opacity: 0 }, { opacity: 1, duration: 0.3 }, T2 + 0.4);
  ft('#w-g', { x: 160, y: 90 }, { x: -40, y: -30, duration: R.PUNTO + 0.4, ease: 'none' }, T2 - 0.2);
  let primo = false;
  voci.forEach((v, j) => { const t = T2 + 0.75 + j * p; ft('#w-e' + j, { opacity: 0, rotationY: 90 }, { opacity: 1, rotationY: 0, duration: 0.3, ease: 'back.out(1.4)', transformOrigin: '100% 50%' }, t);
    if (v[1] === nostro) { if (!primo) { primo = true; to('#w-n0', { opacity: 0, y: -90, duration: 0.18, ease: 'power2.in' }, t); ft('#w-n1', { opacity: 0, y: 110 }, { opacity: 1, y: 0, duration: 0.32, ease: 'back.out(1.8)' }, t + 0.12); if (mie === 1) to('#w-su', { x: -58, duration: 0.3, ease: 'power2.out' }, t + 0.05); } }
    else { to('#w-c' + j, { x: 10, duration: 0.05 }, t + 0.22); to('#w-c' + j, { x: -7, duration: 0.06 }, t + 0.27); to('#w-c' + j, { x: 0, duration: 0.09 }, t + 0.33); } });
  ft('#w-x', { opacity: 0, y: 26 }, { opacity: 1, y: 0, duration: 0.4, ease: 'power2.out' }, T2 + 0.75 + voci.length * p);

  // 4) la lista, sulla stessa parete della copertina: due meta uguali, che alla fine si aprono
  const righe = m.punti[2].righe, hl = 250, yl = 590;
  const lista = pieno(parete) + tit(d.punti[2].titolo, 250, NOTTE, 108, 2, '') .replace(' id=""', '') + `<div class="au au-i" style="left:${X}px;top:482px;width:${L}px;font-size:${corpo(d.punti[2].testo, L, 46, 36, 0.5, 1)}px;color:#3B4A54;">${esc(d.punti[2].testo)}</div>` +
    righe.map((r, j) => `<div class="au z-r${j}" style="left:${X}px;top:${yl + j * hl}px;width:${L}px;height:${hl}px;border-top:4px solid rgba(138,106,31,0.35);"><svg class="au" style="left:0;top:50px;overflow:visible;" width="150" height="150" viewBox="0 0 160 160"><rect x="7" y="7" width="146" height="146" rx="32" fill="#FFFCF5" stroke="${SCURO}" stroke-width="10"/><rect class="z-q${j}" x="2" y="2" width="156" height="156" rx="36" fill="${OK}" opacity="0"/><path class="z-s${j}" d="M42 84l28 28 50-62" fill="none" stroke="#fff" stroke-width="18" stroke-linecap="round" stroke-linejoin="round" stroke-dasharray="130" stroke-dashoffset="130"/></svg>` +
      `<div class="au au-m" style="left:210px;top:34px;font-size:${corpo(r[0], L - 215, 108, 70, 0.62, 1)}px;color:${NOTTE};white-space:nowrap;">${esc(r[0])}</div><div class="au au-m" style="left:213px;top:152px;font-size:56px;color:${SCURO};">${esc(r[1])}</div></div>`).join('') + lucchetto(KX, KY, KW, INK, '#3B4E73', ORO, 'z-luc');
  const meta = (id, a, b) => `<div class="au" id="${id}" style="left:0;top:0;width:${W}px;height:${H}px;clip-path:inset(0 ${b}px 0 ${a}px);">${lista}<div class="au z-bordo" style="left:${a ? W / 2 : W / 2 - 16}px;top:0;width:16px;height:${H}px;background:${ORO};opacity:0;"></div></div>`;
  clip('s-au4', T3 - 0.12, C0 + 1, `<div class="au" id="z-cam" style="left:0;top:0;width:${W}px;height:${H}px;${camera}"><div class="au au-3" id="z-p" style="left:0;top:0;width:${W}px;height:${H}px;transform-origin:50% 100%;">${meta('z-a', 0, W / 2)}${meta('z-b', W / 2, 0)}</div></div>`, 4, 4);
  ft('#z-p', { y: H + 100, rotationX: -64 }, { y: 0, rotationX: 0, duration: 0.62, ease: 'power3.out' }, T3 - 0.12);
  ft('#z-cam', { scale: 1 }, { scale: 1.03, duration: C0 - T3 - 0.7, ease: 'none', transformOrigin: '50% 45%' }, T3 + 0.5);
  righe.forEach((r, j) => { ft('.z-r' + j, { opacity: 0, y: 130 }, { opacity: 1, y: 0, duration: 0.42, ease: 'power3.out' }, T3 + 0.1 + j * 0.14); const t = T3 + 1.05 + j * p * 1.5;
    ft('.z-q' + j, { opacity: 0, scale: 0.5, transformOrigin: '50% 50%' }, { opacity: 1, scale: 1, duration: 0.22, ease: 'back.out(2)' }, t); to('.z-s' + j, { strokeDashoffset: 0, duration: 0.22, ease: 'power2.out' }, t + 0.08); });
  const ta = T3 + 1.05 + righe.length * p * 1.5; to('.z-luc-arco', { y: -34, duration: 0.22, ease: 'back.out(2.5)' }, ta); to('.z-luc', { scale: 1.12, transformOrigin: '50% 60%', duration: 0.12, yoyo: true, repeat: 1 }, ta);

  // 5) la parete si apre, l ordine passa
  const apre = 0.7; to('.z-bordo', { opacity: 1, duration: 0.05 }, C0 - 0.18); to('#z-a', { x: -W * 0.56, duration: apre, ease: 'power3.inOut' }, C0 - 0.18); to('#z-b', { x: W * 0.56, duration: apre, ease: 'power3.inOut' }, C0 - 0.18);
  const TT0 = 778, st = corpo(d.chiusuraTitolo, L, 100, 64, 0.6, 3);
  clip('s-au5', C0 - 0.18, R.FINE + 0.6, pieno(sfondoNotte) + colonna('k-col', -200, 620) + `<div class="au" id="k-arc" style="left:${W / 2 - 1300}px;top:1560px;width:2600px;height:2600px;border-radius:50%;background:linear-gradient(180deg,#E3C987 0%,${ORO} 8%,#A98A45 20%);box-shadow:0 0 160px rgba(201,169,98,0.5);"></div>` + biglietto('k-b', 300, 'Verso il gestionale', ['Arrivato', OK]) +
    `<div class="au" id="k-tx" style="left:${X}px;top:${TT0}px;width:${L}px;display:flex;flex-direction:column;align-items:flex-start;"><div class="au-m" id="k-t" style="font-size:${st}px;color:${AVORIO};text-wrap:balance;">${esc(d.chiusuraTitolo)}</div><div class="au-i" id="k-x" style="margin-top:28px;font-size:46px;color:#D5DCE7;text-wrap:balance;">${esc(d.chiusuraTesto)}</div>` +
    `<div class="au-m au-f" id="k-p" style="margin-top:44px;height:120px;padding:0 54px;border-radius:60px;background:${ORO};color:${NOTTE};font-size:44px;letter-spacing:0;">${o.invito}</div></div>`, 3, 3);
  ft('#k-b', { y: -760, rotation: -5 }, { y: 0, rotation: 0, duration: 0.6, ease: 'power3.out' }, C0 + 0.1); to('#k-b-via', { opacity: 0, duration: 0.1 }, C0 + 0.72); ft('#k-b-fine', { opacity: 0, scale: 1.5, transformOrigin: '0% 50%' }, { opacity: 1, scale: 1, duration: 0.28, ease: 'back.out(2)' }, C0 + 0.75);
  ft('#k-t', { opacity: 0, y: 80 }, { opacity: 1, y: 0, duration: 0.45, ease: 'power3.out' }, C0 + 0.3); ft('#k-x', { opacity: 0, y: 40 }, { opacity: 1, y: 0, duration: 0.4, ease: 'power3.out' }, C0 + 0.6); ft('#k-p', { opacity: 0, scale: 0.8 }, { opacity: 1, scale: 1, duration: 0.4, ease: 'back.out(1.8)' }, C0 + 0.9);
  ft('#k-arc', { y: 420 }, { y: 0, duration: 0.7, ease: 'power3.out' }, C0 + 0.62);

  finale(el, tl, T, R.FINE, R.DUR, R.BATTITO);
  const ar = r2(R.DUR - ANELLO); clip('s-rit', ar, R.DUR, copertina('rit'), 3, 3); to('#fine-velo', { opacity: 0, duration: ANELLO, ease: 'power1.inOut' }, ar);
  return { el, tl, dur: R.DUR, T };
}
module.exports = { adatta, css, reel };
