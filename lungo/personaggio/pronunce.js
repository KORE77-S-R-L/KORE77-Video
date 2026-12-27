/**
 * Pronuncia delle parole italiane che mancano nel dizionario dell allineatore (27/12): regole di lettura, con i simboli di italian_cv 2.0.0 (CC0).
 *   node lungo/personaggio/pronunce.js <dizionario.dict> <cartella dei .lab> <uscita.dict>
 * Scrive il dizionario con le parole aggiunte. Nel log solo quante sono, mai quali. Una parola straniera o una sigla riceve la lettura italiana:
 * serve ai tempi, e se l allineatore non la riconosce suoni.js scarta la frase.
 */
'use strict';
const fs = require('fs'), path = require('path');
const VOC = 'aeiouàèéìíòóùú', CV = { à: 'a', è: 'e', é: 'e', ì: 'i', í: 'i', ò: 'ɔ', ó: 'o', ù: 'u', ú: 'u' };
const UNA = { b: 'b', d: 'd', f: 'f', j: 'i', k: 'k', l: 'l', m: 'm', n: 'n', p: 'p', r: 'r', t: 't', v: 'v', w: 'u', x: 'k s', y: 'i', z: 't͡s' };
const parole = t => t.toLowerCase().replace(/[’`]/g, "'").match(/[a-zàèéìíòóùú]+'?/g) || [];
/** Simboli separati da spazio, '' se non e una parola italiana leggibile. */
function pronuncia(parola) {
  const w = String(parola).toLowerCase().replace(/'/g, ''), out = []; if (!/^[a-zàèéìíòóùú]+$/.test(w)) return '';
  for (let i = 0; i < w.length;) {
    const c = w[i], r = w.slice(i), dopo = w[i + 1] || '', m = (re, s, n) => { if (!re.test(r)) return false; out.push(s); i += n; return true; };
    if (VOC.includes(c)) { out.push(CV[c] || c); i++; continue; }
    // gruppi con la i che non si legge (scia, cia, gia, glia) e quelli con la h
    if (m(/^sci(?=[aouàòóùú])/, 'ʃ', 3) || m(/^sc(?=[eièéìí])/, 'ʃ', 2) || m(/^gli(?=[aeouàèéòóùú])/, 'ʎ', 3) || m(/^gl(?=i)/, 'ʎ', 2) || m(/^gn/, 'ɲ', 2)) continue;
    if (m(/^cci(?=[aouàòóùú])/, 't͡ʃː', 3) || m(/^cc(?=[eièéìí])/, 't͡ʃː', 2) || m(/^cch/, 'kː', 3) || m(/^cc/, 'kː', 2) || m(/^c?qu/, r[0] === 'c' ? 'k k u' : 'k u', r[0] === 'c' ? 3 : 2)) continue;
    if (m(/^ci(?=[aouàòóùú])/, 't͡ʃ', 2) || m(/^c(?=[eièéìí])/, 't͡ʃ', 1) || m(/^ch/, 'k', 2) || m(/^[cq]/, 'k', 1)) continue;
    if (m(/^ggi(?=[aouàòóùú])/, 'd͡ʒː', 3) || m(/^gg(?=[eièéìí])/, 'd͡ʒː', 2) || m(/^ggh?/, 'ɡː', /^ggh/.test(r) ? 3 : 2) || m(/^gi(?=[aouàòóùú])/, 'd͡ʒ', 2) || m(/^g(?=[eièéìí])/, 'd͡ʒ', 1) || m(/^gh/, 'ɡ', 2) || m(/^g/, 'ɡ', 1)) continue;
    if (m(/^zz/, 't͡s', 2) || m(/^z(?=i[aeouàèéòóùú])/, 's', 1) || m(/^s(?=[bdgvlmnr])/, 'z', 1) || m(/^ss/, 'sː', 2) || m(/^s/, 's', 1)) continue;
    if (c === 'h') { i++; continue; }
    if (dopo === c && 'bdflmnprtv'.includes(c)) { out.push(c + 'ː'); i += 2; continue; }
    if (!UNA[c]) return ''; out.push(UNA[c]); i++;
  }
  return out.join(' ');
}
/** Righe da aggiungere al dizionario per i testi dati. */
function mancanti(dict, testi) {
  const ci = new Set(dict.split(/\r?\n/).map(l => l.split('\t')[0])), out = {};
  for (const t of testi) for (const w of parole(t)) if (!ci.has(w) && !out[w]) { const p = pronuncia(w); if (p) out[w] = p; }
  return Object.entries(out).map(([w, p]) => `${w}\t${p}`);
}
module.exports = { pronuncia, mancanti, parole };
if (require.main === module) {
  const [d, c, u] = process.argv.slice(2), dict = fs.readFileSync(d, 'utf8').trimEnd(), testi = fs.readdirSync(c).filter(f => f.endsWith('.lab')).map(f => fs.readFileSync(path.join(c, f), 'utf8')), r = mancanti(dict, testi);
  fs.writeFileSync(u, [dict, ...r].join('\n') + '\n'); console.log(`[personaggio] pronunce aggiunte: ${r.length}`);
}
