/**
 * Stampa il comando vero di un passo di video-lungo.yml, per le prove che lo eseguono con chiavi e file finti: cosi si prova quello che gira
 * in produzione e non una copia.   node lungo/passo.js <lavoro> "<nome del passo>" [espressione=valore ...]
 * Le espressioni ${{ ... }} vanno date tutte: una che manca ferma la prova.
 */
'use strict';
const fs = require('fs'), path = require('path');
function passo(lavoro, nome, valori) {
  const y = fs.readFileSync(path.join(__dirname, '..', '.github', 'workflows', 'video-lungo.yml'), 'utf8').replace(/\r/g, '');
  const l = (y.split('\n  ' + lavoro + ':\n')[1] || '').split(/\n  [a-z0-9]+:\n/)[0], p = l.split(/\n(?= {6}- )/).filter(x => new RegExp('^ {6}- name: ' + nome.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '(\\n| \\()').test(x));
  if (p.length !== 1) throw new Error(`${lavoro}, passo "${nome}": trovati ${p.length}`);
  const r = /\n {8}run: (\|\n)?/.exec(p[0]), resto = p[0].slice(r.index + r[0].length);
  const testo = r[1] ? resto.split('\n').map(x => x.replace(/^ {10}/, '')).join('\n') : resto.split('\n')[0];
  return testo.replace(/\$\{\{ *(.*?) *\}\}/g, (_, e) => { if (!valori || !(e in valori)) throw new Error('espressione senza valore: ' + e); return valori[e]; });
}
if (require.main === module) console.log(passo(process.argv[2], process.argv[3], Object.fromEntries(process.argv.slice(4).map(x => [x.slice(0, x.indexOf('=')), x.slice(x.indexOf('=') + 1)]))));
module.exports = { passo };
