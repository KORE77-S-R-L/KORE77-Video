/** Fine di un passo: codice e motivo negli output del lavoro. Un errore non previsto non mostra mai il suo testo. */
'use strict';
const fs = require('fs'), { Fermo } = require('./esiti.js');
const out = o => { if (process.env.GITHUB_OUTPUT) fs.appendFileSync(process.env.GITHUB_OUTPUT, Object.keys(o).map(k => k + '=' + String(o[k]).replace(/[\r\n]+/g, ' ')).join('\n') + '\n'); };
async function esci(f) {
  try { await f(); }
  catch (e) { const x = e instanceof Fermo ? e : new Fermo('errore', `(${e && e.name || 'Error'}${e && e.code ? ' ' + String(e.code).replace(/[^\w]/g, '') : ''})`); out({ codice: x.codice, motivo: x.message }); console.log('FERMO: ' + x.message); process.exitCode = 1; }
}
module.exports = { out, esci };
