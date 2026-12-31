/**
 * Accesso a Google Colab con i soli permessi di Colab, da fare una volta sul PC. Il gettone va da Google al segreto COLAB_TOKEN dell'ambiente
 * avatar su GitHub passando solo dalla memoria: niente file, niente schermo. Servono node e gh già collegato.
 *   node avatar/colab-accesso.js <indirizzo google>
 */
'use strict';
const crypto = require('crypto'), { spawnSync, spawn } = require('child_process'), rl = require('readline');
const G = require('./colab-gettone.js'), REPO = 'KORE77-S-R-L/KORE77-Video', RITORNO = 'https://sdk.cloud.google.com/applicationdefaultauthcode.html';
const GH = process.env.GH_FINTO ? [process.execPath, process.env.GH_FINTO] : ['gh'];
const gh = (a, input) => { const r = spawnSync(GH[0], GH.slice(1).concat(a), { input, encoding: 'utf8', timeout: 60000 }); return { ok: r.status === 0, t: r.stdout || '' }; };
const domanda = t => new Promise(r => { const i = rl.createInterface({ input: process.stdin, output: process.stdout }); let d = false; i.question(t, x => { d = true; i.close(); r(x.trim()); }); i.on('close', () => { if (!d) r(''); }); });
let aperta = false;   // da qui in poi il consenso può essere già stato dato
async function accesso(posta) {
  if (!/^[^\s@]+@[^\s@]+\.[a-z]+$/i.test(posta || '')) throw new G.Stop('uso', 'Manca l\'indirizzo: node avatar/colab-accesso.js nome@dominio.it');
  if (!gh(['secret', 'list', '--env', 'avatar', '--repo', REPO]).ok) throw new G.Stop('github', 'GitHub non risponde o gh non è collegato: gh auth login');
  const p = await G.programma(), segreto = crypto.randomBytes(48).toString('base64url'), stato = crypto.randomBytes(16).toString('hex');
  const u = 'https://accounts.google.com/o/oauth2/auth?' + new URLSearchParams({ response_type: 'code', client_id: p.client_id, redirect_uri: RITORNO, scope: G.SCOPI.join(' '), state: stato, access_type: 'offline', prompt: 'consent', token_usage: 'remote', login_hint: posta, code_challenge: crypto.createHash('sha256').update(segreto).digest('base64url'), code_challenge_method: 'S256' });
  console.log('\nSi apre la pagina di Google. Tra i permessi richiesti non devono esserci Google Cloud o Drive: se ci sono, chiudila.\nIl nome Google o Google Cloud SDK può comparire come programma, e il codice può apparire su una pagina di Google Cloud: è normale.\nSe non si apre, copia questo indirizzo nel browser:\n\n' + u + '\n');
  if (!process.env.GH_FINTO) try { (process.platform === 'win32' ? spawn('rundll32', ['url.dll,FileProtocolHandler', u], { stdio: 'ignore' }) : spawn(process.platform === 'darwin' ? 'open' : 'xdg-open', [u], { stdio: 'ignore' })).on('error', () => {}); } catch (e) { /* c'è l'indirizzo scritto */ }
  aperta = true; const codice = await domanda('Incolla qui il codice mostrato da Google e premi Invio: '); if (!codice) throw new G.Stop('codice', 'Nessun codice.');
  const j = await G.scambia(p, { grant_type: 'authorization_code', code: codice, redirect_uri: RITORNO, code_verifier: segreto });
  let chi = ''; try { chi = JSON.parse(Buffer.from(j.id_token.split('.')[1], 'base64url')).email; } catch (e) { /* sotto */ }
  if (String(chi).toLowerCase() !== posta.toLowerCase()) throw new G.Stop('account', 'Hai scelto un altro account Google: rifai con quello giusto.');
  if (!j.refresh_token) throw new G.Stop('accesso', 'Google non ha dato un accesso che dura.');
  console.log('Permessi: solo email e Colab.');
  await G.risponde((await G.rinnova(p, j.refresh_token)).access_token); console.log('Colab accetta l\'accesso, e si rinnova da solo.');
  if (!gh(['secret', 'set', 'COLAB_TOKEN', '--env', 'avatar', '--repo', REPO], j.refresh_token).ok || !/^COLAB_TOKEN\b/m.test(gh(['secret', 'list', '--env', 'avatar', '--repo', REPO]).t)) throw new G.Stop('github', 'Il segreto non è arrivato su GitHub.');
  console.log('\nFATTO: segreto COLAB_TOKEN salvato su GitHub. Sul PC non resta niente.');
}
accesso(process.argv[2]).then(() => process.exit(0), e => { console.log('\nFERMO: ' + (e instanceof G.Stop ? e.message : 'errore non previsto (' + (e && e.name) + ').') + ' Su GitHub non è stato salvato niente di nuovo.'); if (aperta) console.log('Se avevi già premuto Consenti, l\'autorizzazione data a Google resta attiva. Per toglierla: https://myaccount.google.com/connections, voce Google o Google Cloud SDK.\nToglierla scollega anche gli altri programmi di Google Cloud che usano lo stesso accesso.'); process.exit(1); });
