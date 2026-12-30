/**
 * Dati di un lancio di avatar.yml: controllo della forma e apertura della busta. Il contratto completo è in cima al workflow e nel README.
 *   node avatar/dati.js controlla <uscita>      scrive id, clip, run della voce e tipo di lancio in GITHUB_OUTPUT
 */
'use strict';
const fs = require('fs'), C = require('../video/consegna.js');
const { Fermo } = require('./esiti.js');
const LIMITI = require('./limiti.json');
const ID = /^[a-z0-9][a-z0-9-]{2,49}$/, CLIP = /^AV[A-Za-z0-9_-]{1,18}$/, RUN = /^[1-9][0-9]{5,19}$/;
const intero = (v, min, max) => Number.isInteger(v) && v >= min && v <= max;
/** Dati normalizzati; un campo sbagliato ferma il lancio con il suo nome, mai con il suo contenuto. */
function controlla(d) {
  if (!d || typeof d !== 'object' || Array.isArray(d)) throw new Fermo('dati', 'Non sono in JSON.');
  if (d.solo_pulizia === true) return { id: 'pulizia', pulizia: true };
  const ko = [], v = d.voce;
  if (!ID.test(String(d.id || ''))) ko.push('id');
  if (!CLIP.test(String(d.clip || ''))) ko.push('clip');
  if (!d.consegna || typeof d.consegna !== 'object') ko.push('consegna');
  if (v != null && !(typeof v === 'object' && RUN.test(String(v.run || '')) && intero(v.frase, 1, 400))) ko.push('voce');
  if (d.seme != null && !intero(d.seme, 1, 2000000000)) ko.push('seme');
  if (d.tetto_ore != null && !(typeof d.tetto_ore === 'number' && d.tetto_ore >= 1 && d.tetto_ore <= 30)) ko.push('tetto_ore');
  if (ko.length) throw new Fermo('dati', 'Campi da correggere: ' + ko.join(', ') + '.');
  return { id: d.id, clip: d.clip, voce: v ? { run: String(v.run), frase: v.frase } : null, seme: d.seme || 511, tetto: d.tetto_ore || LIMITI.tettoOre, consegna: d.consegna };
}
module.exports = { controlla, CLIP, ID };
if (require.main === module) {
  const out = o => fs.appendFileSync(process.env.GITHUB_OUTPUT || '/dev/null', Object.keys(o).map(k => k + '=' + String(o[k]).replace(/[\r\n]+/g, ' ')).join('\n') + '\n');
  try { const x = controlla((() => { try { return C.datiEvento(); } catch (e) { return null; } })()); out({ id: x.id, clip: x.clip || '', run: x.voce ? x.voce.run : '', frase: x.voce ? x.voce.frase : '', pulizia: !!x.pulizia }); console.log('dati del lancio: a posto'); }
  catch (e) { const f = e instanceof Fermo ? e : new Fermo('errore'); let id = 'senza-id'; try { const q = String(C.datiEvento().id || ''); if (ID.test(q)) id = q; } catch (x) { /* illeggibili */ } out({ id, codice: f.codice, motivo: f.message }); console.log('FERMO: ' + f.message); process.exit(1); }
}
