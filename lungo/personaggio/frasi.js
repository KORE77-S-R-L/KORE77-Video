/**
 * Voce e testo delle sole frasi in cui compare il personaggio, pronti per l allineatore (27/12).
 *   node lungo/personaggio/frasi.js <copione.json> <cartella delle frasi f-<n-1>.wav> <uscita>
 * Stampa i numeri delle frasi separati da virgola, niente se nessuna. Mai testi nel log.
 */
'use strict';
const fs = require('fs'), path = require('path');
/** [{ n, testo }] con n da 1, nell ordine del video. */
function chieste(cop) {
  const out = []; let nf = 0;
  for (const s of cop.scene) { const f = s.frasi || []; if (Array.isArray(s.personaggio)) for (const k of [...new Set(s.personaggio.map(x => Number(x && x.frase)))].sort((a, b) => a - b)) if (Number.isInteger(k) && k >= 0 && k < f.length) out.push({ n: nf + k + 1, testo: String(f[k]) }); nf += f.length; }
  return out;
}
module.exports = { chieste };
if (require.main === module) {
  const [c, voce, esce] = process.argv.slice(2), ok = chieste(JSON.parse(fs.readFileSync(c, 'utf8'))).filter(x => fs.existsSync(path.join(voce, `f-${x.n - 1}.wav`)));
  fs.mkdirSync(esce, { recursive: true, mode: 0o700 });
  for (const x of ok) { fs.copyFileSync(path.join(voce, `f-${x.n - 1}.wav`), path.join(esce, `f-${x.n - 1}.wav`)); fs.writeFileSync(path.join(esce, `f-${x.n - 1}.lab`), x.testo.replace(/[’`]/g, "'") + '\n', { mode: 0o600 }); }
  process.stdout.write(ok.map(x => x.n).join(','));
}
