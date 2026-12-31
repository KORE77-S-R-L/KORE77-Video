/**
 * Gettone di Google Colab: solo i tre permessi che servono, mai Google Cloud o Drive. Se sono di più ci si ferma. Il gettone non si stampa mai.
 * Il programma con cui ci si presenta a Google è quello della riga di comando di Colab, preso dal suo repository a versione e impronta fisse.
 */
'use strict';
const crypto = require('crypto');
const SCOPI = ['openid', 'https://www.googleapis.com/auth/userinfo.email', 'https://www.googleapis.com/auth/colaboratory'];
const PROGRAMMA = 'https://raw.githubusercontent.com/googlecolab/google-colab-cli/e8c602a92302388b72ee2af14549ece191826757/src/colab_cli/oauth_config.json';
const IMPRONTA = 'd3127103bea2884c9f8269d17bcfa74b21356837672bb5b46067cecfe219fc5d';
const TOKEN = 'https://oauth2.googleapis.com/token', SERVIZIO = 'https://colab.research.google.com/tun/m/assignments?authuser=0';
class Stop extends Error { constructor(codice, motivo) { super(motivo); this.codice = codice; } }
const chiedi = async (u, o) => { try { return await fetch(u, Object.assign({ signal: AbortSignal.timeout(60000) }, o)); } catch (e) { throw new Stop('rete', 'Google o GitHub non rispondono.'); } };
async function programma() {
  const b = Buffer.from(await (await chiedi(PROGRAMMA)).arrayBuffer());
  if (crypto.createHash('sha256').update(b).digest('hex') !== IMPRONTA) throw new Stop('programma', 'Il programma di accesso non è quello previsto.');
  return JSON.parse(b).installed;
}
/** Esattamente i tre permessi: uno in più è un rischio, uno in meno non basta. */
function permessi(scope) {
  const h = String(scope || '').split(/\s+/).filter(Boolean), corto = x => x.replace(/^https:\/\/www\.googleapis\.com\/auth\//, '');
  const troppi = h.filter(x => !SCOPI.includes(x)), meno = SCOPI.filter(x => !h.includes(x));
  if (troppi.length) throw new Stop('permessi', 'Google ha dato permessi in più: ' + troppi.map(corto).join(', ') + '.');
  if (meno.length) throw new Stop('permessi', 'Mancano dei permessi: ' + meno.map(corto).join(', ') + '.');
}
async function scambia(p, campi) {
  const r = await chiedi(TOKEN, { method: 'POST', body: new URLSearchParams(Object.assign({ client_id: p.client_id, client_secret: p.client_secret }, campi)) }), j = await r.json().catch(() => ({}));
  if (!r.ok || !j.access_token) throw new Stop('accesso', 'Google non accetta l\'accesso (' + String(j.error || r.status).replace(/[^\w ]/g, '').slice(0, 40) + ').');
  permessi(j.scope); return j;
}
const rinnova = (p, gettone) => scambia(p, { grant_type: 'refresh_token', refresh_token: gettone });
/** Sola lettura: l'elenco delle macchine accese. Dice se a Colab bastano questi permessi, senza accendere niente. */
async function risponde(accesso) {
  const r = await chiedi(SERVIZIO, { headers: { Authorization: 'Bearer ' + accesso, Accept: 'application/json', 'X-Colab-Client-Agent': 'colab-cli' }, redirect: 'manual' });
  if (r.status !== 200) throw new Stop('colab', 'Colab non accetta questo accesso ristretto (risposta ' + r.status + ').');
}
module.exports = { SCOPI, Stop, programma, permessi, scambia, rinnova, risponde };
