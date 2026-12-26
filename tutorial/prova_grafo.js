// Quali job partono (26/12): le condizioni "if" vere del workflow, lette dal file, nei casi in cui giunte o ripara sono saltati, caduti o
// senza niente da rifare. Regola di GitHub: senza cancelled(), always(), failure() o success() nell if, il job parte solo se tutti quelli
// prima di lui (anche a distanza) sono riusciti; un job saltato fa saltare i seguenti.   node tutorial/prova_grafo.js file.yml [--rotto]
const fs = require('fs');
let y = fs.readFileSync(process.argv[2], 'utf8').replace(/\r\n/g, '\n');
if (process.argv[3] === '--rotto') y = y.replace(/(\n  audio:\n[\s\S]*?if: \$\{\{ )!cancelled\(\) && /, '$1');
const job = {}; let nome = '';
for (const r of y.slice(y.indexOf('\njobs:')).split('\n')) {
  let m;
  if ((m = r.match(/^  ([a-z-]+):\s*$/))) job[nome = m[1]] = { needs: [], se: '' };
  else if (nome && (m = r.match(/^    needs: \[?([^\]#]+)\]?/))) job[nome].needs = m[1].split(',').map(x => x.trim());
  else if (nome && (m = r.match(/^    if: (.*)$/))) job[nome].se = m[1].replace(/\s+#.*$/, '').replace(/^\$\{\{\s*|\s*\}\}$/g, '');
}
function avi(n, s = new Set()) { job[n].needs.forEach(k => { s.add(k); avi(k, s); }); return s; }
function gira(caso) {
  const res = {}, out = caso.out || {}, fatti = [];
  for (const n of Object.keys(job)) {   // nel file ogni job viene dopo quelli che aspetta
    const st = [...avi(n)].map(k => res[k]), se = job[n].se;
    const env = { success: () => st.every(x => x === 'success'), failure: () => st.includes('failure'), always: () => true, cancelled: () => !!caso.annullato,
      github: { event_name: caso.evento || 'workflow_dispatch', ref: 'refs/heads/main' }, needs: Object.fromEntries(job[n].needs.map(k => [k, { result: res[k], outputs: out[k] || {} }])) };
    const js = se.replace(/([a-z_]+(?:\.[a-z_]+)+)/g, '($1 || "")');   // un output assente vale vuoto
    const ok = (!se || !!Function(...Object.keys(env), 'return ' + js)(...Object.values(env))) && (/\b(success|failure|always|cancelled)\(/.test(se) || env.success());
    res[n] = ok ? (caso.ko || []).includes(n) ? 'failure' : 'success' : 'skipped'; if (ok) fatti.push(n);
  }
  return fatti.join(' ');
}
const M = { giunte: { matrice: '[{"frase":23,"mira":"23:180.0:-"}]' } }, V = { giunte: { matrice: '[]' } }, P = { prepara: { frasi_da: '123' } };
const CASI = [
  ['niente da rifare', { out: V }, 'prepara voce giunte audio montaggio finale'],
  ['una frase da rifare', { out: M }, 'prepara voce giunte ripara audio montaggio finale'],
  ['ripara caduto', { out: M, ko: ['ripara'] }, 'prepara voce giunte ripara audio montaggio finale'],
  ['giunte caduto', { ko: ['giunte'] }, 'prepara voce giunte audio montaggio finale'],
  ['prese di un altro run', { out: { ...P, ...M } }, 'prepara giunte ripara audio montaggio finale'],
  ['prese di un altro run, niente da rifare', { out: { ...P, ...V } }, 'prepara giunte audio montaggio finale'],
  ['voce caduta', { ko: ['voce'] }, 'prepara voce esito'],
  ['prepara caduto', { ko: ['prepara'] }, 'prepara esito'],
  ['audio caduto', { out: M, ko: ['audio'] }, 'prepara voce giunte ripara audio esito'],
  ['misura caduta', { out: V, ko: ['finale'] }, 'prepara voce giunte audio montaggio finale esito'],
  ['push', { evento: 'push' }, 'esempio'], ['pull request', { evento: 'pull_request' }, 'esempio']];
let male = 0;
for (const [n, c, atteso] of CASI) { const r = gira(c); if (r !== atteso) { male++; console.log('grafo, ' + n + ': ' + r + ' (atteso ' + atteso + ')'); } }
console.log(male ? 'prova del grafo: SBAGLIATA in ' + male + ' casi' : 'prova del grafo: ok, ' + CASI.length + ' casi'); process.exit(male ? 1 : 0);
