/** Lettura degli avvisi di video/movimento.js (2026-12-27): messaggi di hyperframes 0.10.33. node video/prova-movimento.js */
'use strict';
const fs = require('fs'), os = require('os'), path = require('path'), { spawnSync } = require('child_process'), V = require('./movimento.js');
let n = 0, male = 0; const esito = (ok, s) => { n++; if (!ok) { male++; console.log('KO  ' + s); } }, ug = (a, b, s) => esito(JSON.stringify(a) === JSON.stringify(b), s + ': ' + JSON.stringify(a));
const f = (code, message) => ({ code, severity: 'warning', message }), T = '\u2013';
const fermo = (a, b) => f('dead_stretch', `Nothing on screen changes for ${(b - a).toFixed(2)} s (${a.toFixed(2)}${T}${b.toFixed(2)} s): start the next move within 3 s, or put data-hold on the element`);
const vuoto = (a, b) => f('blank_span', `Nothing is visible from ${a.toFixed(2)} s to ${b.toFixed(2)} s, between two hard cuts: check the data-start`);
const html = '<div id="s-ra1" class="clip" data-start="3.78" data-duration="4.12"></div><div id="s-fine" class="clip" data-start="20.7" data-duration="3.9"></div>';
const E = l => ({ film: { findings: l } });
ug(V.avvisi(E([fermo(16.48, 20.6), vuoto(11.11, 11.99)]), html), [{ tipo: 'vuoto', da: 11.11, a: 11.99 }, { tipo: 'fermo', da: 16.48, a: 20.6 }], 'fermo e vuoto, in ordine');
ug(V.avvisi(E([fermo(16.48, 20.6), fermo(16.48, 20.6)]), html).length, 1, 'lo stesso avviso una volta');
ug(V.avvisi(E([f('line_unread', 'Text is up from 5.00 s to 5.50 s'), f('dead_stretch', 'senza tempi')]), html), [], 'altre voci e testi senza tempi non contano');
ug(V.avvisi({}, html), [], 'niente avvisi');
ug(V.avvisi(E([fermo(20.9, 24.2)]), html, ['s-fine']), [], 'scena ferma apposta esclusa per nome');
ug(V.avvisi(E([fermo(18, 24.2)]), html, ['s-fine']).length, 1, 'un tratto che comincia prima di quella scena resta un avviso');
const d = fs.mkdtempSync(path.join(os.tmpdir(), 'mov-')), r = path.join(d, 'regia.json'), leggi = () => JSON.parse(fs.readFileSync(r, 'utf8')), L = [{ tipo: 'fermo', da: 1, a: 5 }];
V.scrivi(r, []); esito(!fs.existsSync(r), 'senza avvisi nessun file nuovo');
V.scrivi(r, L); ug(leggi(), { esito: 'ok', movimento: L }, 'avvisi in un file nuovo');
fs.writeFileSync(r, JSON.stringify({ esito: 'ripiego', formato: 'sito', motivo: 'x' })); V.scrivi(r, L);
ug(leggi(), { esito: 'ripiego', formato: 'sito', motivo: 'x', movimento: L }, 'il ripiego resta');
// non ferma mai un montaggio: comando che manca, che da errore, che risponde altro
fs.mkdirSync(path.join(d, 'p')); fs.writeFileSync(path.join(d, 'p', 'index.html'), html); fs.writeFileSync(path.join(d, 'rotto.js'), "#!/usr/bin/env node\nconsole.log('non json'); process.exit(3);\n", { mode: 0o755 });
[undefined, path.join(d, 'manca'), path.join(d, 'rotto.js')].forEach(bin => {
  const env = Object.assign({}, process.env); delete env.HYPERFRAMES_BIN; if (bin) env.HYPERFRAMES_BIN = bin;
  const x = spawnSync(process.execPath, [path.join(__dirname, 'movimento.js'), 'p', 'foglio'], { cwd: d, env, encoding: 'utf8' }); esito(x.status === 0 && /controllo saltato/.test(x.stdout) && /foglio del reel saltato/.test(x.stdout), 'si salta con ' + bin + ': ' + x.status + ' ' + x.stdout + x.stderr);
});
fs.rmSync(d, { recursive: true, force: true });
console.log(`${n - male}/${n}`); process.exit(male ? 1 : 0);
