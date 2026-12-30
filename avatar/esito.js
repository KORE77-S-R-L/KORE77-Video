/** Esito unico per K-Hub: node avatar/esito.js <cartella>. Legge RISULTATI (needs in JSON) e scrive esito.json. Vale il primo passo che si è fermato. */
'use strict';
const fs = require('fs'), path = require('path'), { ESITI } = require('./esiti.js');
const ORDINE = ['prepara', 'lancia', 'chiave', 'ritira'];
function esito(needs, lancio, fine) {
  const o = k => (needs[k] || {}).outputs || {}, r = k => (needs[k] || {}).result, x = { v: 1, id: o('prepara').id || 'senza-id', run: lancio };
  // con la sessione finita male per la chiave conta il passo che lo spiega meglio, ma una clip consegnata vale sempre ok
  let codice = '', motivo = '', passo = '';
  if (o('ritira').consegnata === 'true') codice = 'ok';
  else if (o('prepara').pulizia === 'true' && r('prepara') === 'success') { codice = 'ok'; motivo = 'Pulizia fatta.'; }
  else for (const k of ORDINE) { if (o(k).codice) { codice = o(k).codice; motivo = o(k).motivo || ''; passo = k; break; } if (r(k) === 'cancelled') { codice = 'annullato'; passo = k; break; } if (r(k) === 'failure') { codice = 'errore'; passo = k; break; } }
  if (!ESITI[codice]) codice = 'errore';
  const num = v => (v === undefined || v === '' || !Number.isFinite(Number(v)) ? null : Number(v)), a = num(o('prepara').ore_prima), b = num(fine.ore_dopo);
  let misure = null; try { misure = JSON.parse(o('ritira').misure || 'null'); } catch (e) { /* resta null */ }
  return Object.assign(x, { esito: codice === 'ok' ? 'ok' : 'ko', codice, motivo: (motivo || ESITI[codice].motivo).slice(0, 300), riprova: ESITI[codice].riprova, passo, clip: o('prepara').clip || '', ore: a !== null && b !== null ? Math.max(0, Math.round((b - a) * 100) / 100) : null, rinnovo_ore: o('prepara').rinnovo || '', misure, pulito: fine.pulito === 'true' });
}
module.exports = { esito };
if (require.main === module) { const d = process.argv[2]; fs.mkdirSync(d, { recursive: true }); const x = esito(JSON.parse(process.env.RISULTATI), process.env.GITHUB_RUN_ID || '', { pulito: process.env.PULITO, ore_dopo: process.env.ORE_DOPO }); fs.writeFileSync(path.join(d, 'esito.json'), JSON.stringify(x));
  const fo = ((JSON.parse(process.env.RISULTATI).ritira || {}).outputs || {}).foglietto; if (fo) fs.writeFileSync(path.join(d, 'foglietto.json'), fo);
  console.log(`esito: ${x.codice}. ${x.motivo}`); if (process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, `**${x.codice}**: ${x.motivo}\n`); }
