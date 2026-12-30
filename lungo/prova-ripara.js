/**
 * Riparazione delle frasi con l adattamento della voce nuova (30/12): tutorial/ripara.sh VERO in una cartella finta, con librerie, voce e ritiro finti.
 * L adattamento si ritira solo qui, prima delle librerie; se non arriva nessuna frase si rifa e restano le prese di prima. Senza il campo niente ritiro.
 */
'use strict';
const fs = require('fs'), os = require('os'), path = require('path'), assert = require('assert'), { spawnSync } = require('child_process');
if (!fs.existsSync('/usr/bin/python3')) { if (process.env.CI) throw new Error('manca python3'); console.log('riparazione con l adattamento: non provata qui, manca python3'); }
else {
  const D = fs.mkdtempSync(path.join(os.tmpdir(), 'ripara-')), scrivi = (f, t, m) => { fs.mkdirSync(path.dirname(path.join(D, f)), { recursive: true }); fs.writeFileSync(path.join(D, f), t, { mode: m || 0o644 }); };
  const R5 = '/tmp/voce5/rif.flac', c5 = fs.existsSync('/tmp/voce5');
  try {
    fs.mkdirSync(path.join(D, 'tutorial')); fs.copyFileSync(path.join(__dirname, '..', 'tutorial', 'ripara.sh'), path.join(D, 'tutorial', 'ripara.sh'));
    scrivi('video/cifra.py', 'def decifra(k, b): return b\n'); scrivi('video/voce/tenuto.flac.enc', 'x'); scrivi('tutorial/installa_voce.sh', 'echo librerie >> "$FATTO"\n');
    scrivi('bin/python', '#!/bin/bash\ncase "$*" in *--durate*) echo 3.0;; *voce_tutorial.py*) echo voce >> "$FATTO"; mkdir -p "${@: -1}"; echo "{}" > "${@: -1}/voti-r0.json";; esac\n', 0o755);
    scrivi('video/adattamento.js', "require('fs').appendFileSync(process.env.FATTO, 'ritiro ' + process.env.CHIAVE + '\\n'); process.exit(Number(process.env.ESCE));\n");
    if (!c5) fs.mkdirSync('/tmp/voce5'); if (!fs.existsSync(R5)) fs.writeFileSync(R5, 'x');
    const caso = (cop, esce) => {
      scrivi('lavoro/copione.json', JSON.stringify(Object.assign({ metodo: 5 }, cop))); scrivi('fatto', ''); fs.rmSync(path.join(D, 'rip'), { recursive: true, force: true }); fs.writeFileSync('/tmp/kt', '00'); if (cop.cadenza) fs.writeFileSync('/tmp/kc', 'chiave-finta');
      const r = spawnSync('bash', ['tutorial/ripara.sh', '2:150.0:-', 'a', 'prese', 'rip'], { cwd: D, encoding: 'utf8', env: Object.assign({}, process.env, { PATH: path.join(D, 'bin') + ':' + process.env.PATH, FATTO: path.join(D, 'fatto'), ESCE: String(esce || 0) }) });
      return { r: r.status, log: r.stdout + r.stderr, f: fs.readFileSync(path.join(D, 'fatto'), 'utf8').trim().split('\n').join(), voti: fs.existsSync(path.join(D, 'rip', 'voti-r0.json')) };
    };
    let g = caso({}); assert.ok(g.r === 0 && g.f === 'librerie,voce' && g.voti, g.log);
    g = caso({ cadenza: 2 }); assert.ok(g.r === 0 && g.f === 'ritiro chiave-finta,librerie,voce' && g.voti, g.log); assert.ok(!fs.existsSync('/tmp/kc') && !/chiave-finta/.test(g.log), 'chiave tolta subito e mai nel log');
    g = caso({ cadenza: 2 }, 1); assert.ok(g.r !== 0 && g.f === 'ritiro chiave-finta' && !g.voti && /nessuna frase rifatta/.test(g.log), g.log); assert.ok(!fs.existsSync('/tmp/kc'));
  } finally { fs.rmSync(D, { recursive: true, force: true }); ['/tmp/kt', '/tmp/kc', R5].forEach(f => fs.rmSync(f, { force: true })); if (!c5) fs.rmSync('/tmp/voce5', { recursive: true, force: true }); }
  console.log('riparazione con l adattamento: ok');
}
