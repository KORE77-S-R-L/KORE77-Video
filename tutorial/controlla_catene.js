// Catene con && a meta di un passo (24/12, audit): in bash -e un comando che fallisce dentro "a && b" non ferma il passo se la
// catena non e l ultima riga, e il passo resta verde (0a326c9: due prove saltate in silenzio). Ogni riga di run, tranne l ultima,
// non deve avere && fuori dalle virgolette, a meno che finisca con "|| exit 1" o sia dentro un ramo che ne controlla l esito.
//   node tutorial/controlla_catene.js .github/workflows/video-lungo.yml     node tutorial/controlla_catene.js --prova
const fs = require('fs');
function senzaVirgolette(r) { return r.replace(/"(\\.|[^"\\])*"/g, '""').replace(/'[^']*'/g, "''"); }
function controlla(testo) {
  const righe = testo.replace(/\r\n/g, '\n').split('\n'), male = [];
  for (let i = 0; i < righe.length; i++) {
    const m = righe[i].match(/^(\s*)run: \|\s*$/); if (!m) continue;
    const ind = m[1].length, corpo = [];
    for (let k = i + 1; k < righe.length; k++) {
      const r = righe[k]; if (r.trim() && r.match(/^\s*/)[0].length <= ind) break;
      if (r.trim() && !r.trim().startsWith('#')) corpo.push([k + 1, r]);
    }
    corpo.slice(0, -1).forEach(([n, r]) => {
      const s = senzaVirgolette(r.replace(/\s#.*$/, ''));
      if (/&&/.test(s) && !/\|\|\s*exit 1\s*;?\s*$/.test(s) && !/^\s*(if|while|until|elif)\b/.test(s) && !/\[ -[nz] /.test(s.split('&&')[0]))
        male.push(`riga ${n}: ${r.trim().slice(0, 100)}`);
    });
  }
  return male;
}
if (process.argv[2] === '--prova') {
  const y = 'jobs:\n  a:\n    steps:\n      - name: x\n        run: |\n          a && b\n          c\n      - name: y\n        run: |\n          a && b || exit 1\n          node -e "x && y"\n          if a && b; then c; fi\n          d && e\n';
  const r = controlla(y);
  if (r.length !== 1 || !r[0].startsWith('riga 6')) { console.log('prova delle catene: SBAGLIATA', r); process.exit(1); }
  console.log('prova delle catene: ok'); process.exit(0);
}
const male = controlla(fs.readFileSync(process.argv[2], 'utf8'));
male.forEach(r => console.log('catena con && a meta passo, ' + r));
if (male.length) { console.log(`catene a meta passo: ${male.length}, il rilascio si ferma`); process.exit(1); }
console.log('catene a meta passo: nessuna');
