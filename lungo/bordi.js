/**
 * Bordi dei pezzi messi sopra le schede (28/12): lampi e resti. Si guarda solo attorno ai bordi: sul video intero la misura non distingue un
 * difetto da un disegno che si muove (estranei.js: 91 gruppi nel video bocciato, 93 in quello approvato).
 *   resto: la scheda cambia mentre il pezzo la copre in dissolvenza, e un disegno nuovo si vede per un attimo (Sito lento v1, 1:49)
 *   lampo: fra due tagli netti c e meno di 0,7 s, o dentro una ripresa c e un taglio che nessuno ha chiesto
 *   node lungo/bordi.js controlla <finale.mp4> <scheda.mp4> <pezzi-finali.json> [file dei motivi]     uscita 1 se non passa; una misura che non riesce vale NO
 *   node lungo/bordi.js --prova
 * Taratura del 28/12 sulle due versioni di Sito lento: la v1 cade su 12 bordi, fra cui il lampo a 1:49, la v2 passa. Entrate: v2 al massimo 0,4, v1 da 2
 * a 54; uscite: v2 al massimo 4,7, v1 da 13 a 98. I numeri sono la quota di punti cambiati fra due fotogrammi, pesata per quanto la scheda si vede.
 */
'use strict';
const fs = require('fs'), path = require('path');
const { spawnSync } = require('child_process');
const FPS = 30, X = 6, W = 96, H = 54, S = W * H, PX = 18;
const ENTRA = 2, ESCE = 7, CALMO = 1, LAMPO = 21, TAGLIO = 0.3, BUIO = { ripresa: 40, '3d': 26.5 };
const PRIMA = 15, DOPO = 27;   // fotogrammi di cui un bordo si puo spostare per trovare la scheda ferma

/** Video in grigio 96x54, un byte per punto. */
function leggi(f) {
  const r = spawnSync(process.env.FFMPEG || 'ffmpeg', ['-nostdin', '-v', 'error', '-i', f, '-an', '-vf', `fps=${FPS},scale=${W}:${H}:flags=area,format=gray`, '-f', 'rawvideo', '-'], { maxBuffer: 2 ** 31 - 1 });
  if (r.status !== 0 || !r.stdout || r.stdout.length < S * 30) throw new Error('video non letto: ' + String(r.stderr || (r.error || {}).message || '').slice(0, 120));
  return r.stdout;
}
const fotogrammi = b => Math.floor(b.length / S);
/** Quota (0-100) dei punti cambiati fra due fotogrammi. Oltre la fine: niente. */
function cambia(b, m, n) { const N = fotogrammi(b); if (m < 0 || n < 0 || m >= N || n >= N) return 0; let c = 0; for (let i = 0; i < S; i++) if (Math.abs(b[m * S + i] - b[n * S + i]) > PX) c++; return 100 * c / S; }
/** Quanto la scheda cambia sotto la dissolvenza di entrata che comincia a f0: i 2 fotogrammi prima contano per intero.
 *  taglio: entra con un taglio netto, conta solo quello che si vede prima. */
function entrata(b, f0, taglio) { let m = 0; for (let n = f0 - 2; n < f0 + (taglio ? -1 : X); n++) m = Math.max(m, cambia(b, n, n + 1) * Math.min(1, 1 - (n + 1 - f0) / X)); return m; }
/** Lo stesso per la dissolvenza di uscita che finisce a f1. */
function uscita(b, f1, taglio) { let m = 0; if (taglio) return 0; for (let n = f1 - X; n < f1; n++) m = Math.max(m, cambia(b, n, n + 1) * Math.min(1, (n + 1 - f1 + X) / X)); return m; }
const tocca = (P, i) => i > 0 && P[i - 1].f1 === P[i].f0;

/** Sposta i bordi con la scheda dove la scheda e ferma, il meno possibile; se non e mai ferma, taglio netto (n0 entrata, n1 uscita): sotto non resta niente. min: fotogrammi minimi di un pezzo e di una scheda.
 *  cambi: fotogrammi in cui cambia la scena sotto. Un bordo che cade li e un taglio netto e non si sposta: spostandolo si vedeva per un attimo la scheda di prima, o quella dopo ancora vuota. Torna gli spostamenti. */
function assesta(P, b, min, cambi) {
  const N = fotogrammi(b), mosse = [], cambio = n => (cambi || []).some(x => Math.abs(x - n) <= 1);
  const cerca = (da, a, voto, ok) => { let meglio = null; for (let d = 0; d <= Math.max(-da, a); d++) for (const s of d ? [-d, d] : [0]) { if (s < da || s > a || !ok(s)) continue; const v = voto(s); if (v <= CALMO) return s; if (!meglio || v < meglio.v - 0.01) meglio = { v, s }; } return meglio ? meglio.s : 0; };
  P.forEach((p, i) => {
    const q = P[i - 1], r = P[i + 1];
    if (p.f0 > 0 && !tocca(P, i) && cambio(p.f0)) { p.n0 = true; mosse.push(`${p.n} entra al cambio di scena`); }
    else if (p.f0 > 0 && !tocca(P, i)) { const s = cerca(-PRIMA, PRIMA, d => entrata(b, p.f0 + d), d => p.f0 + d > 0 && (!q || p.f0 + d - q.f1 >= min) && p.f1 - p.f0 - d >= min && p.f1 - d <= p.massimo); if (s) { p.f0 += s; p.massimo += s; mosse.push(`${p.n} entra ${s > 0 ? '+' : ''}${s}`); }
      if (entrata(b, p.f0) > ENTRA) { p.n0 = true; mosse.push(`${p.n} entra con un taglio`); } }
    if ((!r || r.f0 !== p.f1) && cambio(p.f1)) { p.n1 = true; mosse.push(`${p.n} esce al cambio di scena`); }
    else if (!r || r.f0 !== p.f1) { const s = cerca(-PRIMA, DOPO, d => uscita(b, p.f1 + d), d => p.f1 + d <= Math.min(p.massimo, N) && p.f1 + d - p.f0 >= min && (!r || r.f0 - p.f1 - d >= min)); if (s) { p.f1 += s; mosse.push(`${p.n} esce ${s > 0 ? '+' : ''}${s}`); }
      if (uscita(b, p.f1) > ESCE) { p.n1 = true; mosse.push(`${p.n} esce con un taglio`); } }
  });
  return mosse;
}

/** Difetti del video finito attorno ai bordi. P in fotogrammi: [{ n, tipo, f0, f1 }]. */
function difetti(fin, base, P) {
  const ko = [], N = fotogrammi(fin), t = f => (f / FPS).toFixed(2);
  if (!P.length) return ['nessun pezzo da controllare'];
  if (Math.abs(N - fotogrammi(base)) > 2) return [`video finito di ${N} fotogrammi, scheda di ${fotogrammi(base)}`];
  const c = new Float32Array(N); for (let n = 1; n < N; n++) c[n] = cambia(fin, n - 1, n) / 100;
  // 3 fotogrammi attorno e non 1: una clip a 25 fps portata a 30 ne ha uno doppio ogni 6, e un movimento veloce subito dopo sembrava un taglio (28/12)
  const netto = n => c[n] > TAGLIO && c[n] > 2.5 * Math.max(...[-3, -2, -1, 1, 2, 3].map(k => c[n + k] || 0));
  P.forEach((p, i) => {
    if (p.f1 > N) { ko.push(`${p.n}: oltre la fine del video`); return; }
    const su = tocca(P, i), giu = P[i + 1] && P[i + 1].f0 === p.f1;
    if (p.f0 > 0 && !su) { const v = entrata(base, p.f0, p.n0); if (v > ENTRA) ko.push(`${p.n}: a ${t(p.f0)} s si vede per un attimo un'altra scheda (${v.toFixed(1)})`); }
    if (!giu && p.f1 < N) { const v = uscita(base, p.f1, p.n1); if (v > ESCE) ko.push(`${p.n}: a ${t(p.f1)} s resta un'altra scheda sotto la dissolvenza (${v.toFixed(1)})`); }
    let s = 0, k = 0, d = 0;
    for (let n = p.f0 + X + 2; n < p.f1 - X - 2; n++) {
      if (netto(n)) ko.push(`${p.n}: taglio non previsto a ${t(n)} s`);
      if (n % 5 === 0) { k++; let q = 0; for (let j = 0; j < S; j++) { s += fin[n * S + j]; if (Math.abs(fin[n * S + j] - base[n * S + j]) > PX) q++; } d += q / S; }
    }
    if (!k) { ko.push(`${p.n}: troppo breve`); return; }
    const luce = s / k / S, min = BUIO[p.tipo] || BUIO.ripresa;
    if (luce < min) ko.push(`${p.n}: immagine troppo scura (${luce.toFixed(0)}, almeno ${min})`);
    if (d / k < 0.05) ko.push(`${p.n}: nel video finito non si vede`);
    // un lampo: un altro taglio netto a meno di 0,7 s da un bordo, fuori dal pezzo
    for (let n = p.f0 - LAMPO; !su && p.f0 > 0 && n < p.f0 - 1; n++) if (n > 0 && netto(n)) ko.push(`lampo: scheda di ${((p.f0 - n) / FPS).toFixed(2)} s prima di ${p.n} a ${t(n)} s`);
    for (let n = p.f1 + 2; !giu && n <= p.f1 + LAMPO && n < N; n++) if (netto(n)) ko.push(`lampo: scheda di ${((n - p.f1) / FPS).toFixed(2)} s dopo ${p.n} a ${t(n)} s`);
    if (i && !su && p.f0 - P[i - 1].f1 < LAMPO) ko.push(`lampo: scheda di ${((p.f0 - P[i - 1].f1) / FPS).toFixed(2)} s fra ${P[i - 1].n} e ${p.n}`);
  });
  return ko;
}
/** pezzi-finali.json, oppure l elenco fatto a mano di Sito lento ({ n, inizio, dura, vera }), per la taratura. */
function pezziDa(f) { return [].concat(JSON.parse(fs.readFileSync(f, 'utf8'))).map(p => (p.f0 !== undefined ? p : { n: p.n, tipo: p.vera ? 'ripresa' : '3d', f0: Math.round(p.inizio * FPS), f1: Math.round((p.inizio + p.dura) * FPS) })).sort((a, b) => a.f0 - b.f0); }
module.exports = { FPS, X, leggi, entrata, uscita, assesta, difetti, S, W, H };

function prova() {
  const as = require('assert'), N = 300, q = (f, g) => { const b = Buffer.alloc(N * S); for (let n = 0; n < N; n++) for (let i = 0; i < S; i++) b[n * S + i] = f(n, i % W, Math.floor(i / W), g); return b; };
  const scheda = cambio => (n, x, y) => (y > 40 && x < 40 && n >= cambio ? 210 : x > 60 && y < 20 ? 200 : 60), clip = (n, x, y) => 120 + ((x * 3 + y * 5 + n) % 40);
  const sopra = (b, P, filma) => { const o = Buffer.from(b); P.forEach((p, i) => { for (let n = p.f0; n < p.f1; n++) { const e = i && P[i - 1].f1 === p.f0 ? 1 : p.n0 ? 1 : (n - p.f0) / X, u = P[i + 1] && P[i + 1].f0 === p.f1 || p.n1 ? 1 : (p.f1 - n) / X, a = Math.max(0, Math.min(1, e, u)); for (let k = 0; k < S; k++) o[n * S + k] = Math.round(b[n * S + k] * (1 - a) + filma(n, k % W, Math.floor(k / W)) * a); } }); return o; };
  const P = () => [{ n: 'R1', tipo: 'ripresa', f0: 60, f1: 120, massimo: 140 }, { n: 'R2', tipo: 'ripresa', f0: 120, f1: 180, massimo: 220 }];
  let b = q(scheda(250)); as.deepStrictEqual(difetti(sopra(b, P(), clip), b, P()), [], 'buono');
  // sbagliate di proposito
  b = q(scheda(60)); as.ok(/R1: a 2\.00 s si vede per un attimo/.test(difetti(sopra(b, P(), clip), b, P()).join()), 'resto in entrata');
  { const x = P(); assesta(x, b, 36, [60, 180]); as.ok(x[0].n0 && x[1].n1 && x[0].f0 === 60 && x[1].f1 === 180, 'al cambio di scena taglio netto, nessuno spostamento'); as.deepStrictEqual(difetti(sopra(b, x, clip), b, x), []); }
  let p = P(); const m = assesta(p, b, 36); as.ok(m.length === 1 && p[0].f0 !== 60, 'bordo spostato: ' + m); as.deepStrictEqual(difetti(sopra(b, p, clip), b, p), [], 'dopo lo spostamento passa');
  b = q(scheda(179)); as.ok(/R2: a 6\.00 s resta/.test(difetti(sopra(b, P(), clip), b, P()).join()), 'resto in uscita'); p = P(); assesta(p, b, 36); as.deepStrictEqual(difetti(sopra(b, p, clip), b, p), []);
  b = q(scheda(250)); as.ok(/R1: taglio non previsto a 3\.00 s/.test(difetti(sopra(b, P(), (n, x, y) => (n >= 90 ? 250 - clip(n, x, y) + 40 * (x % 2) : clip(n, x, y))), b, P()).join()), 'taglio dentro la clip');
  // movimento veloce a 25 fps dentro un video a 30: un fotogramma doppio ogni 6, nessun taglio
  const m25 = (n, x, y) => { const k = Math.floor(n * 25 / 30), z = (x * 2 + y + Math.floor(k / 5) * 72 + [0, 24, 32, 46, 60][k % 5]) % 96; return z < 48 ? 60 : 170; }; as.deepStrictEqual(difetti(sopra(b, P(), m25), b, P()).filter(x => /taglio/.test(x)), [], 'clip a 25 fps');
  as.ok(/troppo scura/.test(difetti(sopra(b, P(), (n, x, y) => 15 + ((x + n) % 9)), b, P()).join())); as.ok(/non si vede/.test(difetti(b, b, P()).join()));
  const v = P(); v[1].f0 = 130; as.ok(/lampo: scheda di 0\.33 s fra R1 e R2/.test(difetti(sopra(b, v, clip), b, v).join()));
  const l = q((n, x, y) => (n >= 45 && n < 300 ? 230 - scheda(250)(n, x, y) / 2 : scheda(250)(n, x, y))); as.ok(/lampo: scheda di 0\.50 s prima di R1/.test(difetti(sopra(l, P(), clip), l, P()).join()), 'taglio della scheda appena prima');
  as.strictEqual(difetti(b, b, []).length, 1); as.ok(/fotogrammi/.test(difetti(b.subarray(0, 200 * S), b, P()).join()));
  b = q((n, x, y) => 60 + ((x * 7 + n * 9) % 90)); as.ok(difetti(sopra(b, P(), clip), b, P()).some(x => /si vede per un attimo/.test(x))); p = P(); assesta(p, b, 36); as.ok(p[0].n0 && p[1].n1, 'scheda mai ferma: taglio netto'); as.ok(!difetti(sopra(b, p, clip), b, p).some(x => /resta un'altra scheda/.test(x)));
  p = P(); p[0].massimo = 120; p[1].massimo = 180; b = q(scheda(177)); assesta(p, b, 36); as.ok(p[1].f1 <= 180, 'mai oltre il tratto guardato');
  as.throws(() => leggi('manca.mp4'), /non letto/); console.log('prova dei bordi: ok');
}
if (require.main === module) {
  const [c, f, b, z, m] = process.argv.slice(2);
  if (c === '--prova') prova();
  else if (c === 'controlla' && z) {
    let ko; try { ko = difetti(leggi(f), leggi(b), pezziDa(z)); } catch (e) { ko = ['bordi dei pezzi non misurati: ' + String(e.message).split('\n')[0].slice(0, 160)]; }
    if (ko.length && m) { fs.mkdirSync(path.dirname(m), { recursive: true }); fs.writeFileSync(m, ko.slice(0, 20).map(x => x + '\n').join('')); }
    console.log(ko.length ? 'BORDI NON PASSANO:\n- ' + ko.join('\n- ') : 'bordi dei pezzi: ok'); process.exit(ko.length ? 1 : 0);
  } else { console.error('uso: controlla <finale> <scheda> <pezzi> [motivi] | --prova'); process.exit(2); }
}
