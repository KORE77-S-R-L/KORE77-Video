/** Google finto per prova-colab.js: sostituisce fetch. FINTO_SCOPE decide i permessi dati, FINTO_COLAB la risposta di Colab. */
'use strict';
const prima = globalThis.fetch;   // con avatar/prova.js il resto della rete va al suo server
const crypto = require('crypto'), P = JSON.stringify({ installed: { client_id: 'finto.apps', client_secret: 'finto' } }), vero = crypto.createHash;
crypto.createHash = (...a) => { const h = vero(...a), u = h.update.bind(h); let mio = false; h.update = (d, ...r) => { if (String(d) === P) mio = true; u(d, ...r); return h; }; const g = h.digest.bind(h); h.digest = e => mio && !process.env.FINTO_IMPRONTA ? 'd3127103bea2884c9f8269d17bcfa74b21356837672bb5b46067cecfe219fc5d' : g(e); return h; };
const S = 'openid https://www.googleapis.com/auth/userinfo.email https://www.googleapis.com/auth/colaboratory', R = (o, s) => new Response(typeof o === 'string' ? o : JSON.stringify(o), { status: s || 200 });
globalThis.fetch = async (u, o) => {
  u = String(u); if (u.startsWith('https://raw.githubusercontent.com/googlecolab/')) return R(P);
  if (u === 'https://oauth2.googleapis.com/token') { const b = new URLSearchParams(o.body), g = b.get('grant_type'); if (process.env.FINTO_GUASTO) return R('guasto', 503); if (process.env.FINTO_SCADUTO) return R({ error: 'invalid_grant' }, 400); if (g === 'authorization_code' && !(b.get('code') === '4/codice' && b.get('code_verifier').length > 42)) return R({ error: 'invalid_grant' }, 400);
    return R({ access_token: 'ACCESSO-FINTO-SEGRETO', scope: process.env.FINTO_SCOPE || S, refresh_token: g === 'authorization_code' ? 'RINNOVO-FINTO-SEGRETO' : undefined, id_token: 'x.' + Buffer.from(JSON.stringify({ email: process.env.FINTO_POSTA || 'prova@example.com' })).toString('base64url') + '.x' }); }
  if (u.startsWith('https://colab.research.google.com/tun/m/assignments')) return R(')]}\'\n{"assignments":[]}', Number(process.env.FINTO_COLAB || 200));
  if (process.env.FINTO) return prima(u, o);
  throw new Error('rete non prevista: ' + u);
};
