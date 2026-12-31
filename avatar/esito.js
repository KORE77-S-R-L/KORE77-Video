/** Esito unico per K-Hub: node avatar/esito.js <cartella>. Legge RISULTATI (needs in JSON) e scrive esito.json. Vale il primo passo che si è fermato. */
'use strict';
const fs = require('fs'), path = require('path'), { ESITI } = require('./esiti.js');
const ORDINE = ['prepara', 'lancia', 'chiave', 'ritira'];
function esito(needs, lancio, fine) {
  const o = k => (needs[k] || {}).outputs || {}, r = k => (needs[k] || {}).result, x = { v: 1, id: o('prepara').id || 'senza-id', run: lancio };
  // con la sessione finita male per la chiave conta il passo che lo spiega meglio, ma una clip consegnata vale sempre ok
  let codice = '', motivo = '', passo = '';
  if (o('ritira').consegnata === 'true') codice = 'ok';
  else if (o('prepara').pulizia === 'true' && r('prepara') === 'success' && r('chiave') === 'success' && fine.pulito === 'true') { codice = 'ok'; motivo = 'Pulizia fatta.'; }
  else for (const k of ORDINE) { if (o(k).codice) { codice = o(k).codice; motivo = o(k).motivo || ''; passo = k; break; } if (r(k) === 'cancelled') { codice = 'annullato'; passo = k; break; } if (r(k) === 'failure') { codice = 'errore'; passo = k; break; } }
  if (!ESITI[codice]) codice = 'errore';
  if (o('prepara').pulizia === 'true' && codice === 'errore' && !passo) motivo = 'La pulizia non è finita.';
  const num = v => (v === undefined || v === '' || !Number.isFinite(Number(v)) ? null : Number(v)), dal = num(o('lancia').partita), al = num(o('ritira').finita) || num(fine.fermata);
  // ore della sessione: il suo log, o l'orologio se manca. 0 se non è mai partita, null se un annullamento non lo fa sapere
  const s = num(o('ritira').sessione_s) || (dal && al ? (al - dal) / 1000 : r('lancia') === 'cancelled' ? null : 0);
  // dove si è calcolato; le ore di Colab non contano fra quelle di Kaggle. Pulito vuol dire anche macchina di Colab spenta, se può essere stata chiesta
  const colab = o('lancia').passa === 'true' || (o('prepara').dove === 'colab' && r('prepara') === 'success'), dove = colab ? 'colab' : o('lancia').partita || o('lancia').busta ? 'kaggle' : '';
  const spenta = !colab || !r('ritira') || r('ritira') === 'skipped' || o('ritira').colab === 'skipped' || o('ritira').spenta === 'true';
  if (colab && o('lancia').passa === 'true' && passo === 'ritira') motivo = (motivo || ESITI[codice].motivo) + ' Prima Kaggle non aveva fatto partire il lavoro.';
  if (!spenta) motivo = 'Macchina di Colab forse ancora accesa. ' + (motivo || ESITI[codice].motivo);
  let misure = null; try { misure = JSON.parse(o('ritira').misure || 'null'); } catch (e) { /* resta null */ }
  return Object.assign(x, { esito: codice === 'ok' ? 'ok' : 'ko', codice, motivo: (motivo || ESITI[codice].motivo).slice(0, 300), riprova: ESITI[codice].riprova, passo, clip: o('prepara').clip || '', ore: s === null ? null : Math.max(0, Math.round(s / 36) / 100), rinnovo_ore: o('prepara').rinnovo || '', misure, pulito: fine.pulito === 'true' && spenta, dove });
}
module.exports = { esito };
if (require.main === module) { const d = process.argv[2]; fs.mkdirSync(d, { recursive: true }); const x = esito(JSON.parse(process.env.RISULTATI), process.env.GITHUB_RUN_ID || '', { pulito: process.env.PULITO, fermata: process.env.FERMATA }); fs.writeFileSync(path.join(d, 'esito.json'), JSON.stringify(x));
  const fo = ((JSON.parse(process.env.RISULTATI).ritira || {}).outputs || {}).foglietto; if (fo) fs.writeFileSync(path.join(d, 'foglietto.json'), fo);
  console.log(`esito: ${x.codice}. ${x.motivo}`); if (process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, `**${x.codice}**: ${x.motivo}\n`); }
