/**
 * Dai suoni dell allineatore (Montreal Forced Aligner, modello italiano CC0) a quelli del personaggio (27/12). Escono solo tipi di suono e tempi.
 *   node lungo/personaggio/suoni.js <cartella json> <tempi.json> <frasi: 3,4,7> <uscita.json>     --prova nel collaudo (prova-personaggio.js)
 */
'use strict';
const fs = require('fs'), path = require('path');
const { difetti } = require('./movimento.js');
const SCARTO = 0.12;   // secondi fra la durata allineata e quella della frase nel mix: oltre, non e la stessa frase
const TABELLA = [[/^(tʃ|ts|dz)/, 'C'], [/^dʒ/, 'J'], [/^[ʃʒ]/, 'S'], [/^[ɛe]/, 'e'], [/^[aɐɑ]/, 'a'], [/^[ɔo]/, 'o'], [/^[iɪ]/, 'i'], [/^[uʊw]/, 'u'], [/^j/, 'j'], [/^m|^ɱ/, 'm'], [/^b/, 'b'], [/^p/, 'p'], [/^f/, 'f'], [/^v/, 'v'], [/^s/, 's'], [/^z/, 'z'],
  [/^[nɲŋ]/, 'n'], [/^[lʎ]/, 'l'], [/^t/, 't'], [/^d/, 'd'], [/^[rɾ]/, 'r'], [/^[kc]/, 'k'], [/^[gɡɟ]/, 'g']];
const VOC = 'aeiou';
/** Tipo di suono; null se l allineatore non ha capito (spn) o il simbolo e nuovo. */
function tipo(f) { if (!f || /^(sil|sp|<eps>)$/.test(f)) return '_'; if (f === 'spn') return null; const p = f.replace(/[ˈˌ‿\u0361]/g, ''), r = TABELLA.find(x => x[0].test(p)); return r ? r[1] : null; }
/** Vocale accentata di ogni parola: l ultima se e scritta con l accento, se no la piu lunga fra le ultime tre, con un vantaggio alla penultima. */
function accenti(S, parole) {
  for (const [a, b, testo] of parole) {
    const v = S.filter(s => VOC.includes(s.p) && s.a >= a - 0.002 && s.b <= b + 0.002); if (!v.length || (v.length === 1 && String(testo).length < 4)) continue;
    if (/[àèéìòù]$/i.test(testo)) { v[v.length - 1].acc = true; continue; }
    const u = v.slice(-3), peso = s => (s.b - s.a) * (s === v[v.length - 2] ? 1.35 : 1); u.reduce((x, s) => (peso(s) > peso(x) ? s : x)).acc = true;
  }
  return S;
}
/** { S } dai livelli "phones" e "words" di una frase, o { ko }. */
function leggi(j, dur) {
  const t = (j || {}).tiers || {}, F = (t.phones || {}).entries, P = (t.words || {}).entries; if (!Array.isArray(F) || !Array.isArray(P) || !F.length) return { ko: 'allineamento senza suoni' };
  const S = []; for (const [a, b, f] of F) { const p = tipo(f); if (!p) return { ko: 'suono non riconosciuto' }; if (Number(b) > Number(a)) S.push({ p, a: Number(a), b: Math.min(Number(b), dur) }); }
  if (Math.abs(Number(F[F.length - 1][1]) - dur) > SCARTO && Math.abs(Number(j.end) - dur) > SCARTO) return { ko: 'durata diversa dalla frase' };
  const d = difetti(S, dur); if (d.length) return { ko: d[0] };
  if (S.filter(s => s.p !== '_').length < 3) return { ko: 'quasi solo silenzio' };
  return { S: accenti(S, P.filter(x => x[2])) };
}
module.exports = { tipo, accenti, leggi };
if (require.main === module) {
  const [dir, tempi, quali, esce] = process.argv.slice(2), T = JSON.parse(fs.readFileSync(tempi, 'utf8')), out = {}, no = {};
  for (const n of quali.split(',').map(Number)) { const f = path.join(dir, `f-${n - 1}.json`), r = !T.frasi[n - 1] ? { ko: 'frase inesistente' } : !fs.existsSync(f) ? { ko: 'non allineata' } : leggi(JSON.parse(fs.readFileSync(f, 'utf8')), T.frasi[n - 1].dur); if (r.ko) no[n] = r.ko; else out[n] = { dur: T.frasi[n - 1].dur, S: r.S }; }
  fs.writeFileSync(esce, JSON.stringify({ frasi: out, no })); console.log(`suoni pronti per ${Object.keys(out).length} frasi, scartate ${Object.keys(no).length}`);
}
