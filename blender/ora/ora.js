// Ora grande, disegno della scena Omnicanalita (24/1). Tutto dipende solo da t (secondi dalla fine della scatola 3D): nessun caso, nessuna data.
// Uso: node ora.js uscita.html 0,0.3,1.2 [colonne] [scala] [9x16|4x5]   -> pagina con i fotogrammi affiancati
const fs = require('fs'), path = require('path');
const W = 1080, H = 1920, X = 78, NOTTE = '#0F172A', ORO = '#C9A962', AVORIO = '#F6EEDD', INK = '#13203A', KO = '#C8432F', OK = '#2F8A50', SCURO = '#8A6A1F';
const M = [0, 2.5, 6.0, 10.0, 13.0];                                   // inizio di ogni momento e fine: battiti da 0,5 s
// 4:5: lo stesso disegno rimpicciolito tutto insieme, fra 130 e 950 px come nel motore. La scatola 3D si taglia dall alto, quindi l etichetta parte dallo stesso punto.
const FORMATI = { '9x16': { h: 1920, k: 1, dx: 0, dy: 0 }, '4x5': { h: 1350, k: 820 / 924, dx: 130 - X * 820 / 924, dy: 116 - 250 * 820 / 924 } };
const b01 = x => Math.max(0, Math.min(1, x)), dolce = x => { x = b01(x); return x * x * (3 - 2 * x); }, esce = x => 1 - Math.pow(1 - b01(x), 3);
const mix = (a, b, k) => a + (b - a) * k;
const FONDI = { notte: { f: 'radial-gradient(900px 1100px at 50% 24%,#24365C 0%,#0F172A 70%)', tit: AVORIO, sotto: '#D5DCE7', acc: ORO, riga: 'rgba(255,255,255,0.06)', bordo: 'rgba(201,169,98,0.4)' },
  avorio: { f: 'linear-gradient(180deg,#FFF9EA 0%,#F6EEDD 34%,#E6D9BB 100%)', tit: NOTTE, sotto: '#3B4A54', acc: SCURO, riga: '#FFFCF5', bordo: 'rgba(138,106,31,0.35)' } };
const ass = (x, y, w, st, h) => `<div style="position:absolute;left:${x}px;top:${y}px;width:${w}px;${st || ''}">${h || ''}</div>`;
const scarpa = c => `<svg viewBox="0 0 150 58" style="width:100%"><path d="M4 8Q14 13 34 11L58 6L70 4Q84 16 104 25Q138 34 145 41Q147 47 142 50L6 50L4 48Z M6 50V54H36V50 M4 44H143 M64 14L73 9M71 20L80 15M79 25L88 20" fill="none" stroke="${c}" stroke-width="3" stroke-linejoin="round" stroke-linecap="round"/></svg>`;
/** Etichetta della scatola: parte dove la lascia la scena 3D (etichetta.json: 294-792 x 369-673) e in 0,5 s diventa piccola, poi non si muove piu. */
function etichetta(t, G) {
  const k = dolce(t / 0.45), w = mix(498, 252 * G.k, k), x = mix(294, X * G.k + G.dx, k), y = mix(369, 250 * G.k + G.dy, k), s = w / 498;
  return `<div style="position:absolute;left:${x}px;top:${y}px;width:498px;height:304px;transform-origin:0 0;transform:scale(${s});background:#F4F0EA;border-radius:4px;box-shadow:0 14px 34px rgba(6,10,20,${0.38 * k})">
  <div style="position:absolute;left:30px;top:26px;font:700 30px Inter;letter-spacing:.06em;color:#17191F">NUMERO</div><div style="position:absolute;left:28px;top:62px;font:800 150px/1 Inter;letter-spacing:-.03em;color:#17191F">41</div>
  <div style="position:absolute;left:272px;top:118px;width:196px">${scarpa('#17191F')}</div><div style="position:absolute;left:28px;top:268px;width:440px;height:3px;background:#17191F"></div></div>`;
}
/** Contaminuti: caselle fisse, le cifre scorrono in verticale. m = minuti, anche con la virgola. */
const { larghezza } = require('./larghezza.js'), FM = __dirname + '/font/Montserrat-ExtraBold.otf';
const PT = 330, AL = 320, LC = '0123456789'.split('').map(c => larghezza(c, PT, FM) + 6), DUE = 96;
const lc = v => { const i = Math.floor(v), q = n => LC[((n % 10) + 10) % 10]; return mix(q(i), q(i + 1), v - i); };
function cifra(v, x, y, c) { const i = Math.floor(v), f = v - i, w = lc(v), q = n => ((n % 10) + 10) % 10; return `<div style="position:absolute;left:${x}px;top:${y}px;width:${w}px;height:${AL}px;overflow:hidden;font:800 ${PT}px/${AL}px Montserrat;color:${c}"><div style="position:absolute;left:${w / 2 - 200}px;width:400px;text-align:center;top:${-f * AL}px">${q(i)}<br>${q(i + 1)}</div></div>`; }
function ora(h, m, y, c) {
  const u = m % 10, d = Math.floor(m / 10) + (u > 9 ? u - 9 : 0), v = [Math.floor(h / 10), h % 10, d, u]; let x = X - 12, s = '';
  v.forEach((n, i) => { if (i === 2) { s += `<div style="position:absolute;left:${x}px;top:${y - 18}px;width:${DUE}px;text-align:center;font:800 ${PT * .8}px/${AL}px Montserrat;color:${ORO}">:</div>`; x += DUE; } s += cifra(n, x, y, c); x += lc(n); });
  return s;
}
const giorno = (s, P, k) => ass(X + 284, 330, 640, `font:800 62px/1.1 Montserrat;letter-spacing:-.01em;color:${P.acc};opacity:${k}`, s);
const frase = (r, P, y, k) => ass(X, y + (1 - k) * 26, 940, `font:800 78px/1.1 Montserrat;letter-spacing:-.02em;color:${P.tit};opacity:${k}`, r.join('<br>'));
/** Riga con il numero: "da" diventa "a" quando k passa da 0 a 1, e il riquadro cambia colore. */
function riga(nome, da, a, y, P, k, entra, col, spunta) {
  const v = da === a ? a : (k < .5 ? da : a), z = da === a ? 1 : 1 + .10 * Math.sin(Math.PI * b01(k));
  return `<div style="position:absolute;left:${X}px;top:${y + (1 - entra) * 40}px;width:924px;height:132px;border-radius:18px;background:${P.riga};border:3px solid ${P.bordo};box-sizing:border-box;opacity:${entra}"><div style="position:absolute;left:36px;top:0;font:800 60px/126px Montserrat;color:${P.tit}">${nome}</div>
  <div style="position:absolute;right:-3px;top:-3px;width:190px;height:132px;border-radius:18px;overflow:hidden;background:${col};transform:scale(${z})"><div style="position:absolute;inset:0;text-align:center;font:800 84px/130px Montserrat;color:#fff">${spunta ? '<svg viewBox="0 0 60 60" style="width:58px;vertical-align:-4px;margin-right:12px"><path d="M8 32L24 48L53 13" fill="none" stroke="#fff" stroke-width="10" stroke-linecap="round" stroke-linejoin="round"/></svg>' : ''}${v}</div></div></div>`;
}
function fumetto(r, y, k) { return `<div style="position:absolute;left:${X}px;top:${y}px;width:924px;transform-origin:120px 0;transform:scale(${mix(.86, 1, k)});opacity:${b01(k * 1.6)}"><div style="position:absolute;left:84px;top:-34px;border:26px solid transparent;border-bottom-color:${AVORIO};border-top:0;border-bottom-width:36px"></div><div style="background:${AVORIO};border-radius:34px;padding:44px 48px 48px;font:800 80px/1.12 Montserrat;letter-spacing:-.02em;color:${NOTTE}">${r.join('<br>')}</div></div>`; }
/** La pagina del sito con le misure: la 41 e barrata. */
function pagina(y, k, k2) {
  const n = [39, 40, 41, 42].map((v, i) => `<div style="position:absolute;left:${44 + i * 212}px;top:44px;width:200px;height:150px;border-radius:16px;box-sizing:border-box;border:4px solid #C9C2B2;background:${v === 41 ? '#ECE7DA' : 'transparent'};font:800 72px/142px Montserrat;text-align:center;color:${v === 41 ? '#8B857A' : NOTTE};overflow:hidden">${v}${v === 41 ? `<div style="position:absolute;left:18px;top:67px;width:${156 * k2}px;height:8px;border-radius:4px;background:#6E6A60;transform:rotate(-32deg);transform-origin:78px 4px"></div>` : ''}</div>`).join('');
  return `<div style="position:absolute;left:${X}px;top:${y + (1 - k) * 60}px;width:924px;height:366px;border-radius:26px;background:#FFFCF5;opacity:${k};overflow:hidden">${n}<div style="position:absolute;left:0;bottom:0;width:924px;height:130px;background:${ORO};color:${NOTTE};font:800 66px/128px Montserrat;text-align:center;transform:translateY(${(1 - k2) * 130}px)">Numero 41: esaurito</div></div>`;
}
const YO = 462, YC = 822;                                              // cima dell ora, cima del contenuto
function quadro(t, formato) {
  const G = FORMATI[formato || '9x16'];
  let i = 0; while (i < 3 && t >= M[i + 1]) i++; const s = t - M[i], P = i === 2 ? FONDI.avorio : FONDI.notte; let h = '';
  if (i === 0) h = giorno('Lunedì', P, dolce((s - .4) / .2)) + `<div style="opacity:${dolce((s - .4) / .2)};transform:translateY(${(1 - esce((s - .4) / .3)) * 40}px);position:absolute;inset:0">${ora(17, 2, YO, P.tit)}</div>` + fumetto(["Sul sito la 41 c'è.", 'Posso provarla?'], YC + 42, esce((s - .7) / .3)) + ass(X, 1216, 900, `font:400 44px Inter;color:${P.sotto};opacity:${dolce((s - .8) / .3)}`, 'Numeri di esempio');
  if (i === 1) h = giorno('Lunedì', P, 1) + ora(17, mix(2, 12, dolce(s / .8)), YO, P.tit) + riga('Negozio', 0, 0, YC, P, 1, esce((s - .5) / .3), KO) + riga('Magazzino', 0, 0, YC + 152, P, 1, esce((s - .8) / .3), KO) + frase(['Né in negozio', 'né in magazzino.', 'Esce a mani vuote.'], P, YC + 344, dolce((s - 1.1) / .3));
  if (i === 2) h = giorno('Il sabato dopo', P, 1) + ora(18, 30 + dolce((s - 1.65) / .4), YO, P.tit) + riga('Negozio', 1, 0, YC, P, b01((s - .5) / .3), 1, '#2B3B5E') + riga('Sito', 1, 0, YC + 152, P, b01((s - 2.0) / .3), 1, s >= .65 && s < 2.15 ? KO : OK, s >= 2.15) + frase(["Venduta un'altra 41."], P, YC + 344, dolce((s - .5) / .3)) + frase(['La cassa', 'avvisa il sito.'], P, YC + 430, dolce((s - 2.0) / .3));
  if (i === 3) h = giorno('Il lunedì dopo', P, 1) + ora(17, 2, YO, P.tit) + pagina(YC, esce((s - .1) / .35), dolce((s - .75) / .3)) + frase(['La cliente guarda', 'il sito da casa.'], P, YC + 426, dolce((s - .3) / .3));
  return `<div style="position:absolute;inset:0;background:${P.f}"></div><div style="position:absolute;left:0;top:0;width:${W}px;height:${H}px;transform-origin:0 0;transform:translate(${G.dx}px,${G.dy}px) scale(${G.k})">${h}</div>${etichetta(t, G)}`;
}
module.exports = { quadro, M, FORMATI };
if (require.main === module) {
  const [out, ts, col = 6, sc = .3, fo = '9x16', nudo] = process.argv.slice(2), T = ts.includes(':') ? (([a, b, p]) => Array.from({ length: Math.round((b - a) / p) + 1 }, (_, i) => a + i * p))(ts.split(':').map(Number)) : ts.split(',').map(Number), F = 'font/', s = +sc, A = FORMATI[fo].h, g = nudo ? 0 : 6;
  fs.writeFileSync(out, `<meta charset="utf-8"><style>@font-face{font-family:Montserrat;font-weight:800;src:url(${F}Montserrat-ExtraBold.otf)}@font-face{font-family:Inter;font-weight:400;src:url(${F}Inter-Regular.otf)}@font-face{font-family:Inter;font-weight:700 900;src:url(${F}Inter-Bold.otf)}body{margin:0;background:#000;display:grid;grid-template-columns:repeat(${col},${W * s}px);gap:${g}px}.q{position:relative;width:${W * s}px;height:${A * s}px;overflow:hidden}.q>div{position:absolute;width:${W}px;height:${A}px;transform:scale(${s});transform-origin:0 0;overflow:hidden}.q>b{position:absolute;right:6px;bottom:4px;color:#fff;font:14px Arial}</style>` + T.map(t => `<div class="q"><div>${quadro(t, fo)}</div>${g ? `<b>${t.toFixed(2)}</b>` : ''}</div>`).join(''));
}
