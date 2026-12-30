/**
 * Consegna alla sessione di Kaggle la chiave dell'ingresso, già chiusa per il suo certificato usa e getta: un file in una release di prova di questo
 * repository, tolta appena letta e comunque entro 15 minuti. Gira in un lavoro senza segreti e senza programmi di terzi: è l'unico con contents: write.
 *   BUSTA=... GH_TOKEN=... node avatar/chiave.js metti       pubblica, aspetta la lettura, toglie e verifica
 *   GH_TOKEN=... node avatar/chiave.js togli                 toglie tutto quello che resta, anche di lanci vecchi
 */
'use strict';
const { esci } = require('./uscita.js'), { Fermo } = require('./esiti.js');
const API = 'https://api.github.com', R = process.env.GITHUB_REPOSITORY, UP = 'https://uploads.github.com', T = Number(process.env.AVATAR_TEMPO || 1);
const PRE = 'avatar-chiave-', TAG = `${PRE}${process.env.GITHUB_RUN_ID}-${process.env.GITHUB_RUN_ATTEMPT}`, MASSIMO = 15 * 60, dormi = s => new Promise(r => setTimeout(r, s * 1000 * T));
async function gh(m, url, corpo, tipo) {
  const r = await fetch(url.startsWith('http') ? url : API + url, { method: m, redirect: 'error', signal: AbortSignal.timeout(30000), headers: Object.assign({ Authorization: 'Bearer ' + process.env.GH_TOKEN, Accept: 'application/vnd.github+json' }, tipo ? { 'Content-Type': tipo } : {}), body: corpo });
  const t = await r.text(); let j = null; try { j = JSON.parse(t); } catch (e) { /* vuoto */ } return { s: r.status, j };
}
async function togli() {
  let resta = true;
  for (let i = 0; i < 4 && resta; i++) {
    if (i) await dormi(10);
    const a = await gh('GET', `/repos/${R}/releases?per_page=100`), b = await gh('GET', `/repos/${R}/git/matching-refs/tags/${PRE}`); if (a.s !== 200 || b.s !== 200) continue;
    for (const x of a.j.filter(q => String(q.tag_name).startsWith(PRE))) await gh('DELETE', `/repos/${R}/releases/${x.id}`);
    for (const x of b.j.filter(q => String(q.ref).startsWith('refs/tags/' + PRE))) await gh('DELETE', `/repos/${R}/git/${x.ref}`);
    const c = await gh('GET', `/repos/${R}/releases?per_page=100`), d = await gh('GET', `/repos/${R}/git/matching-refs/tags/${PRE}`);
    resta = !(c.s === 200 && d.s === 200 && !c.j.some(q => String(q.tag_name).startsWith(PRE)) && !d.j.length);
  }
  console.log(resta ? 'ATTENZIONE: la chiave chiusa è ancora pubblicata' : 'chiave chiusa tolta, verificato'); if (resta) throw new Fermo('chiave', 'La release con la chiave chiusa va tolta a mano.');
}
async function metti() {
  const b = String(process.env.BUSTA || ''); if (!/^[A-Za-z0-9+/]{400,8000}={0,2}$/.test(b)) throw new Fermo('chiave');
  await togli();
  let letta = false;
  try {
    const r = await gh('POST', `/repos/${R}/releases`, JSON.stringify({ tag_name: TAG, name: 'Passaggio tecnico', body: '', prerelease: true, make_latest: 'false' }), 'application/json'); if (r.s !== 201) throw new Fermo('chiave', `GitHub ha risposto ${r.s}.`);
    const a = await gh('POST', `${UP}/repos/${R}/releases/${r.j.id}/assets?name=c`, b, 'text/plain'); if (a.s !== 201) throw new Fermo('chiave', `GitHub ha risposto ${a.s}.`);
    console.log('chiave chiusa pubblicata');
    for (let t = 0; t < MASSIMO; t += 15) { await dormi(15); const x = await gh('GET', `/repos/${R}/releases/assets/${a.j.id}`); if (x.s === 200 && x.j.download_count > 0) { letta = true; await dormi(45); break; } }
    console.log(letta ? 'chiave letta' : 'nessuna lettura in 15 minuti');
  } finally { await togli(); }
}
esci(process.argv[2] === 'metti' ? metti : togli);
