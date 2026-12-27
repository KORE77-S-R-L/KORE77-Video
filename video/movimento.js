/**
 * Tratti fermi e vuoti di un reel (2026-12-27, con l audit): avvisi, mai un blocco. Legge la pagina gia preparata da hf-reel.js con
 * `hyperframes check` (versione fissata nel workflow) e tiene solo due voci: dead_stretch (niente si muove per piu di 3 secondi) e
 * blank_span (niente sullo schermo fra due scene). Provati su reel approvati e su copie rovinate: le altre voci di check danno avvisi
 * anche sui reel buoni e restano fuori. Gli avvisi vanno in regia.json, campo movimento: [{ tipo: fermo|vuoto, da, a }] in secondi.
 * Uso: node video/movimento.js hf-reel [foglio]     foglio: anche foglio-reel.jpg, tutto il reel in una pagina. Solo con la consegna
 * privata: il repository e pubblico e un reel puo avere volti nelle foto.
 * Errore, tempo scaduto o risposta che non si legge: si salta, esce sempre con 0.
 */
'use strict';
const fs = require('fs'), path = require('path'), { spawnSync } = require('child_process');
const TEMPO_MS = 60000, INIZIO = Date.now(), CODICI = { dead_stretch: 'fermo', blank_span: 'vuoto' };
const FERME = [];   // scene ferme apposta, per id della clip: un tratto tutto dentro una di queste non e un avviso
const r2 = n => Math.round(n * 100) / 100;

/** Clip della pagina: [{ id, da, a }]. */
function clip(html) {
  return (String(html).match(/<div id="s-[^>]*>/g) || []).map(t => { const v = k => (new RegExp(k + '="([^"]*)"').exec(t) || [])[1], da = +v('data-start'); return { id: v('id'), da, a: da + +v('data-duration') }; });
}
/** Avvisi da un esito di check --json. Il tratto si legge dal testo ("11.11 s to 11.99 s", "16.48–20.60 s"): senza due tempi non e un avviso. */
function avvisi(esito, html, ferme) {
  const out = [], C = clip(html).filter(c => (ferme || FERME).includes(c.id));
  (function giro(x) {
    if (Array.isArray(x)) return x.forEach(giro);
    if (!x || typeof x !== 'object') return;
    if (typeof x.code === 'string' && x.severity) {
      const tipo = CODICI[x.code], m = tipo && /(\d+(?:\.\d+)?)(?: s)?(?: to |[\u2013-])(\d+(?:\.\d+)?) s/.exec(String(x.message || ''));
      if (m) { const da = r2(+m[1]), a = r2(+m[2]); if (a > da && !C.some(c => da >= c.da - 0.05 && a <= c.a + 0.05) && !out.some(y => y.tipo === tipo && y.da === da)) out.push({ tipo, da, a }); }
      return;
    }
    Object.keys(x).forEach(k => giro(x[k]));
  })(esito);
  return out.sort((a, b) => a.da - b.da).slice(0, 10);
}
/** Aggiunge gli avvisi a regia.json senza toccare il ripiego gia scritto da prepara.js; senza avvisi il file resta com e. */
function scrivi(file, lista) {
  if (!lista.length) return;
  let j = {}; try { j = JSON.parse(fs.readFileSync(file, 'utf8')) || {}; } catch (e) { j = {}; }
  fs.writeFileSync(file, JSON.stringify(Object.assign({ esito: 'ok' }, j, { movimento: lista })));
}
function lancia(args) {
  const bin = process.env.HYPERFRAMES_BIN; if (!bin) throw new Error('HYPERFRAMES_BIN mancante');
  // 60 secondi in tutto, controllo e foglio insieme. timeout di sistema dove c e: chiude anche Chrome, non solo il comando
  const resta = TEMPO_MS - (Date.now() - INIZIO); if (resta < 5000) throw new Error('tempo finito');
  const linux = process.platform === 'linux', c = linux ? ['timeout', ['-k', '3', String(Math.floor(resta / 1000)), bin].concat(args)] : [process.execPath, [bin].concat(args)];
  const r = spawnSync(c[0], c[1], { encoding: 'utf8', timeout: resta + 5000, maxBuffer: 64e6, env: Object.assign({}, process.env, { HYPERFRAMES_NO_TELEMETRY: '1', DO_NOT_TRACK: '1', CI: '1' }) });   // CI: niente processo di check che resta acceso 5 minuti
  if (r.error || r.status === 124 || r.status === 137 || r.status === null) throw new Error(r.error ? r.error.code || r.error.message : 'tempo scaduto');
  return r.stdout || '';
}
function main() {
  const [dir, foglio] = process.argv.slice(2), quanto = () => ' (' + Math.round((Date.now() - INIZIO) / 1000) + ' s)';
  try {
    const html = fs.readFileSync(path.join(dir, 'index.html'), 'utf8'), t = lancia(['check', dir, '--json', '--no-cache']), l = avvisi(JSON.parse(t.slice(t.indexOf('{'))), html);
    scrivi('regia.json', l);
    console.log('movimento: ' + (l.length ? l.map(x => 'AVVISO ' + x.tipo + ' ' + x.da + '-' + x.a + ' s').join(', ') : 'nessun tratto fermo o vuoto') + quanto());
  } catch (e) { console.log('movimento: controllo saltato, ' + String(e.message).split('\n')[0].slice(0, 120) + quanto()); }
  if (foglio !== 'foglio') return;
  try {
    const f = path.resolve('foglio-movimento'); fs.rmSync(f, { recursive: true, force: true }); lancia(['snapshot', dir, '--review', '--json', '-o', f]);
    fs.copyFileSync(path.join(f, 'review-beats.jpg'), 'foglio-reel.jpg'); fs.rmSync(f, { recursive: true, force: true }); console.log('foglio del reel fatto' + quanto());
  } catch (e) { console.log('foglio del reel saltato, ' + String(e.message).split('\n')[0].slice(0, 120) + quanto()); }
}
if (require.main === module) { main(); process.exit(0); }
module.exports = { clip, avvisi, scrivi, CODICI, FERME };
