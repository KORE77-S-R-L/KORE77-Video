/**
 * Movimento del personaggio disegnato dai suoni della voce (27/12): bocca, palpebre, testa, sopracciglia, respiro. Nessun volto qui dentro:
 * il volto e una pagina a parte (vedi gira.js) che riceve questi numeri con disegna(stato). Stesso ingresso, stesso movimento, sempre.
 *   suoni: [{ p, a, b, acc }] in secondi dall inizio del filmato, p uno di: a e i o u j (vocali), m b p, f v, s z C S J, l n t d, r k g, _ (silenzio)
 * Metodo della bocca approvato da Dino il 27/12: la bocca anticipa il suono di 30 ms, chiusa davvero su m b p e nelle pause.
 */
'use strict';
const ANTICIPO = 0.03, MORBIDO = 0.03, SALITA = 0.09;
const RIPOSO = { w: 69, a: 0, s: 11, su: 9, d: 0, g: 0, t: 0, f: 0 };   // mezzo sorriso: larghezza, apertura, spessore, angoli, denti, lingua, tondo, labbro sotto i denti
const VOCALI = {
  a: { w: 62, a: 40, s: 12, su: 0, d: 9, g: 0.24, t: 0, f: 0 }, e: { w: 69, a: 24, s: 11, su: 1, d: 9, g: 0.24, t: 0, f: 0 }, i: { w: 74, a: 13, s: 9, su: 2, d: 9, g: 0.1, t: 0, f: 0 },
  o: { w: 43, a: 33, s: 9, su: 0, d: 3, g: 0, t: 1, f: 0 }, u: { w: 34, a: 17, s: 13, su: 0, d: 0, g: 0, t: 1, f: 0 }, j: { w: 72, a: 14, s: 9, su: 2, d: 9, g: 0.1, t: 0, f: 0 }
};
const CHIUSE = 'mbp', SUONI = new Set([...'aeiouj', ...CHIUSE, ...'fvszCSJlntdrkg_']), K = Object.keys(RIPOSO);
const sm = u => { u = Math.max(0, Math.min(1, u)); return u * u * (3 - 2 * u); };
const colpo = (t, c, w) => Math.exp(-((t - c) ** 2) / 2 / w / w);
const mista = (p, q, u) => { const o = {}; for (const k of K) o[k] = p[k] + (q[k] - p[k]) * u; return o; };
/** Numeri a caso sempre uguali per lo stesso seme. */
const sorte = seme => { let x = (Math.abs(Math.floor(seme)) % 2147483646) + 1; for (let i = 0; i < 5; i++) x = x * 16807 % 2147483647; return () => (x = x * 16807 % 2147483647) / 2147483647; };

/** Errori dei suoni, vuoto se vanno bene. */
function difetti(S, dur) {
  if (!Array.isArray(S) || !S.length) return ['nessun suono'];
  const ko = [];
  S.forEach((s, i) => {
    if (!SUONI.has(s.p)) ko.push(`suono ${i + 1} sconosciuto`);
    if (!(s.a >= -0.001 && s.b > s.a && s.b <= dur + 0.02)) ko.push(`suono ${i + 1}: tempi non validi`);
    if (i && s.a < S[i - 1].b - 0.002) ko.push(`suono ${i + 1}: comincia prima della fine di quello prima`);
  });
  return ko;
}

/** { dur, stato(t), battiti, cenni } dai suoni di un tratto. */
function prepara(suoni, dur, seme = 1) {
  const ko = difetti(suoni, dur); if (ko.length) throw new Error(ko.slice(0, 3).join('; '));
  // i vuoti fra due suoni sono silenzio, prima dell inizio e dopo la fine anche
  const S = []; let fine = -1;
  for (const s of suoni) { if (s.a > fine + 0.002) S.push({ p: '_', a: fine, b: s.a }); if (s.p === '_' && S.length && S[S.length - 1].p === '_') S[S.length - 1].b = s.b; else S.push({ ...s }); fine = s.b; }
  if (S[S.length - 1].p === '_') S[S.length - 1].b = dur + 1; else S.push({ p: '_', a: fine, b: dur + 1 });
  const vocale = i => { const s = S[i], v = { ...VOCALI[s.p] }; v.a *= s.acc ? 1 : 'ao'.includes(s.p) ? 0.66 : 0.82; if (s.p === 'a' && !s.acc) v.w = 65; return v; };
  const vicina = (i, d) => { for (let j = i + d; j >= 0 && j < S.length; j += d) { if (S[j].p === '_') return null; if (VOCALI[S[j].p]) return vocale(j); } return null; };
  S.forEach((s, i) => {
    if (s.p === '_') { s.v = RIPOSO; return; } if (VOCALI[s.p]) { s.v = vocale(i); return; }
    const p = vicina(i, -1), n = vicina(i, 1), m = mista(p || n || RIPOSO, n || p || RIPOSO, 0.6), e = x => x.includes(s.p);
    s.v = e(CHIUSE) ? { ...m, w: Math.max(56, m.w * 0.95), a: 0, s: 7, su: 0, d: 0, g: 0, t: m.t * 0.3, f: 0 }
      : e('fv') ? { ...m, w: 62, a: 12, s: 9, su: 0, d: 12, g: 0, t: 0, f: 1 }
        : e('szC') ? { ...m, w: m.w * 0.5 + 34, a: 10, s: 9, su: 1, d: 9, g: 0, t: m.t * 0.35, f: 0 }
          : e('SJ') ? { ...m, w: 54, a: 14, s: 11, su: 0, d: 9, g: 0, t: 0.35, f: 0 }
            : e('ln') ? { ...m, a: Math.min(20, m.a * 0.6 + 5), g: 0.55, d: 8 }
              : e('td') ? { ...m, a: Math.min(16, m.a * 0.5 + 4), g: 0.4, d: 8 } : { ...m, a: m.a * 0.72 };
  });
  const chiuse = S.filter(s => CHIUSE.includes(s.p) || s.p === '_');
  const bersaglio = t => { for (const s of S) if (t < s.b) return s.v; return RIPOSO; };
  function bocca(t0) {
    const t = t0 + ANTICIPO, o = {}; let W = 0, c = 1; for (const k of K) o[k] = 0;
    for (let d = -0.08; d <= 0.0801; d += 0.005) { const w = Math.exp(-d * d / 2 / MORBIDO / MORBIDO), v = bersaglio(t + d); W += w; for (const k of K) o[k] += v[k] * w; }
    for (const k of K) o[k] /= W;
    for (const s of chiuse) { const h = s.p === '_' ? (s.b - s.a) / 2 - 0.03 : Math.max(0.02, (s.b - s.a) / 2 - 0.012); c = Math.min(c, sm(Math.max(0, Math.abs(t - (s.a + s.b) / 2) - h) / SALITA)); }
    o.a *= c; if (o.a < 0.8) o.a = 0; return o;
  }
  const caso = sorte(seme * 7919 + Math.round(dur * 100)), pause = S.filter(s => s.p === '_' && s.b - s.a >= 0.25 && s.a > 0.3 && s.b < dur - 0.2), acc = S.filter(s => s.acc);
  // battiti ogni 3-5 s, mai uguali, nella pausa vicina o dove la bocca e piu chiusa: a occhi chiusi e bocca aperta sembra una smorfia
  const battiti = []; for (let t = 1.4 + caso() * 1.6; t < dur - 0.3; t += 3 + caso() * 2) { const p = pause.find(q => Math.abs((q.a + q.b) / 2 - t) < 0.7); if (p) t = p.a + 0.1; else { let m = 1e9, x = t; for (let u = Math.max(0.4, t - 0.6); u <= Math.min(dur - 0.3, t + 0.6); u += 0.02) { const a = bocca(u).a + bocca(u + 0.07).a + 2 * Math.abs(u - t); if (a < m) { m = a; x = u; } } t = x; } battiti.push(t); }
  // cenni piccoli sulle sillabe accentate piu lunghe, almeno 0,9 s fra uno e l altro; sopracciglia sui piu forti, ogni 2,5 s
  const cenni = [], alza = []; for (const s of [...acc].sort((x, y) => (y.b - y.a) - (x.b - x.a) || x.a - y.a)) { const t = (s.a + s.b) / 2; if (cenni.every(c => Math.abs(c.t - t) >= 0.9)) { cenni.push({ t, h: 3.2 + caso() }); if (alza.every(x => Math.abs(x - t) >= 2.5)) alza.push(t); } }
  const f1 = caso() * 6.28, f2 = caso() * 6.28, f3 = caso() * 6.28, onda = t => 1.9 * Math.sin(t * 0.62 + f1) + Math.sin(t * 1.37 + f2);
  const sguardi = []; for (let t = 1 + caso(); t < dur; t += 2.2 + caso() * 2) { sguardi.push({ a: t, b: t + 0.9 + caso() * 0.8, x: (caso() - 0.5) * 2, y: caso() * 0.5 }); }
  function stato(t) {
    let p = 0; for (const b of battiti) { const u = t - b; if (u > -0.08 && u < 0.17) p = Math.max(p, u < 0 ? (u + 0.08) / 0.08 : u < 0.035 ? 1 : 1 - (u - 0.035) / 0.135); }
    let y = 0, so = 0, re = 0, gx = 0.25 * Math.sin(t * 2.3), gy = 0; for (const c of cenni) y += c.h * colpo(t, c.t, 0.14);
    for (const a of alza) so = Math.max(so, sm((t - a + 0.24) / 0.2) * (1 - sm((t - a - 0.14) / 0.3)));
    for (const q of pause) re = Math.max(re, sm((t - q.a) / 0.35) * (1 - sm((t - q.b) / 0.7)));
    for (const g of sguardi) { const u = sm((t - g.a) / 0.12) * (1 - sm((t - g.b) / 0.12)); gx += g.x * u; gy += g.y * u; }
    return { t, bocca: bocca(t), palp: p * p * (3 - 2 * p), gradi: 0.75 * Math.sin(t * 1.13 + f3) + 0.35 * Math.sin(t * 2.35 + f1), dx: 1.3 * Math.sin(t * 0.93 + f2) + 0.5 * Math.sin(t * 2.1), dy: 0.65 * Math.sin(t * 1.45) + 0.545 * y - 1.9 * re,
      giro: onda(t), ritardo: onda(t - 0.12), sopr: 2.4 * so, respiro: Math.min(1.8, 0.9 * (0.5 - 0.5 * Math.cos(t * 1.75)) + 0.9 * re), gx, gy };
  }
  return { dur, S, stato, bocca, battiti, cenni: cenni.map(c => c.t).sort((a, b) => a - b), chiuse };
}

/** Le regole dell audit misurate sul movimento gia calcolato (27/12): vuoto se passa. */
function controlla(M, fps = 30) {
  const ko = [], n = Math.round(M.dur * fps), q = []; for (let i = 0; i < n; i++) q.push(M.stato(i / fps));
  for (const s of M.chiuse) if (s.p !== '_') { let min = 99; for (let t = s.a - 0.04; t <= s.b + 0.001; t += 0.004) min = Math.min(min, M.bocca(t).a); if (min > 0) ko.push(`bocca aperta su ${s.p} a ${s.a.toFixed(2)} s`); }
  for (const s of M.chiuse) if (s.p === '_' && Math.min(s.b, M.dur) - Math.max(0, s.a) >= 0.25) { const t = (Math.max(0, s.a) + Math.min(M.dur, s.b)) / 2; if (M.bocca(t).a > 0) ko.push(`bocca aperta nella pausa a ${t.toFixed(2)} s`); }
  if (q.some(x => Math.abs(x.gradi) > 2)) ko.push('testa oltre 2 gradi');
  if (q.some(x => !K.every(k => Number.isFinite(x.bocca[k])))) ko.push('numeri non validi');
  const parla = M.S.filter(s => s.p !== '_').reduce((x, s) => x + s.b - s.a, 0), aperte = q.filter(x => x.bocca.a > 3).length / fps; if (parla > 0.5 && aperte < 0.4 * parla) ko.push('bocca quasi sempre chiusa mentre parla');
  if (M.dur > 7 && !M.battiti.length) ko.push('nessun battito di palpebre');
  M.battiti.forEach((b, i) => { if (i && b - M.battiti[i - 1] < 2) ko.push('battiti troppo vicini'); });
  return ko;
}
module.exports = { prepara, controlla, difetti, SUONI, RIPOSO };
