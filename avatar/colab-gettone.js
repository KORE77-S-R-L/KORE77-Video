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
// node aspetta solo 250 ms per ogni indirizzo: su una rete lenta si arrende subito (accesso del 2026-12-31)
try { require('net').setDefaultAutoSelectFamilyAttemptTimeout(5000); } catch (e) { /* versione di node senza questa scelta */ }
const NON_PARTITA = ['ENOTFOUND', 'EAI_AGAIN', 'ECONNREFUSED', 'ETIMEDOUT', 'ENETUNREACH', 'EHOSTUNREACH', 'UND_ERR_CONNECT_TIMEOUT'];
/** Fino a 4 tentativi se il collegamento non si è aperto. Una richiesta già partita si ripete solo se legge: il codice di Google vale una volta. */
const chiedi = async (u, o) => {
  for (let i = 1; ; i++) {
    try {
      const r = await fetch(u, Object.assign({ signal: AbortSignal.timeout(60000) }, o)); if (r.status !== 429 && r.status < 500) return r;
      throw Object.assign(new Error('passeggero'), { cause: { code: 'risposta ' + r.status } });   // guasto loro: si riprova domani, mai un accesso da rifare
    } catch (e) {
      const c = String((e.cause && (e.cause.code || (e.cause.errors && e.cause.errors[0] && e.cause.errors[0].code))) || e.name).replace(/[^\w ]/g, '').slice(0, 40);
      if (i >= 4 || !(NON_PARTITA.includes(c) || !(o && o.method))) throw new Stop('rete', new URL(u).hostname + ' non risponde (' + c + ').');
      await new Promise(r => setTimeout(r, 1500 * i));
    }
  }
};
async function programma() {
  const r = await chiedi(PROGRAMMA); if (!r.ok) throw new Stop('rete', 'Il programma di accesso non si scarica (risposta ' + r.status + ').');
  const b = Buffer.from(await r.arrayBuffer());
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
