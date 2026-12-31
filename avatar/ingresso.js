/**
 * Prepara l'ingresso di una clip: aspetto (fotogramma, descrizione, impronte del volto) e voce, solo nella cartella del lavoro.
 *   node avatar/ingresso.js <cartella> [voce.wav già aperta]     CHIAVE nell'ambiente; scrive foto.png, testo.txt, voce.wav, riferimenti.json, clip.json
 */
'use strict';
const fs = require('fs'), path = require('path'), { execFileSync } = require('child_process');
const { Fermo } = require('./esiti.js'), LIMITI = require('./limiti.json');
const run = (c, a) => execFileSync(c, a, { stdio: ['ignore', 'pipe', 'ignore'], maxBuffer: 1 << 26 });
/** Fotogrammi da calcolare: pezzi da 81 con 9 in comune, più il silenzio davanti e un po' di coda. */
const fotogrammi = s => { const n = LIMITI.fotogrammiPrima + Math.ceil(s * LIMITI.fps) + 5; return 81 + 72 * Math.max(0, Math.ceil((n - 81) / 72)); };
function apriAspetto(tar, dir) {
  const voluti = ['foto.png', 'riferimenti.json', 'testo.txt'], b = fs.readFileSync(tar), dentro = {};
  // lettore minimo di tar: solo i tre file attesi, mai un percorso o un collegamento
  for (let p = 0; p + 512 <= b.length;) {
    const nome = b.toString('utf8', p, p + 100).replace(/\0.*$/s, '').replace(/^\.\//, ''), n = parseInt(b.toString('ascii', p + 124, p + 136).replace(/[\0 ]/g, ''), 8), tipo = String.fromCharCode(b[p + 156]);
    if (!nome && !n) { p += 512; if (b.subarray(p - 512, p).every(x => !x)) continue; }
    if (!Number.isFinite(n) || p + 512 + n > b.length) throw new Fermo('ingresso', 'Il pacchetto dell\'aspetto è rotto.');
    if ((tipo === '0' || tipo === '\0') && voluti.includes(nome)) dentro[nome] = b.subarray(p + 512, p + 512 + n);
    p += 512 + Math.ceil(n / 512) * 512;
  }
  if (voluti.some(x => !dentro[x] || !dentro[x].length)) throw new Fermo('ingresso', 'Nel pacchetto dell\'aspetto manca un file.');
  if (dentro['foto.png'].readUInt32BE(16) !== LIMITI.lato || dentro['foto.png'].readUInt32BE(20) !== LIMITI.lato) throw new Fermo('ingresso', `Il fotogramma deve essere ${LIMITI.lato}x${LIMITI.lato}.`);
  const rif = JSON.parse(dentro['riferimenti.json']), la = rif.labbra || {}; if (!Array.isArray(rif.volti)) throw new Fermo('ingresso', 'Mancano le impronte del volto.');
  if (la.v !== 1 || !Array.isArray(la.pesi) || la.pesi.length !== 100) throw new Fermo('ingresso', 'Nell\'aspetto manca il confronto fra labbra e voce: si aggiunge con avatar/pacchetto.py.');   // prima del calcolo, non dopo
  voluti.forEach(x => fs.writeFileSync(path.join(dir, x), dentro[x]));
}
function voce(da, dir) {
  let s = 0; try { s = Number(run('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', da])); } catch (e) { /* sotto */ }
  if (!(s >= 1)) throw new Fermo('ingresso', 'La voce manca, è rotta o dura meno di un secondo.');
  if (s > LIMITI.secondi + 0.02) throw new Fermo('dati', `La frase dura ${s.toFixed(1)} s, il massimo è ${LIMITI.secondi}.`);
  const fot = fotogrammi(s), tot = fot / LIMITI.fps;
  run('ffmpeg', ['-nostdin', '-v', 'error', '-y', '-i', da, '-af', `aresample=48000,adelay=${LIMITI.fotogrammiPrima * 1000 / LIMITI.fps}:all=1,apad=whole_dur=${tot}`, '-t', String(tot), '-ac', '1', '-c:a', 'pcm_s16le', path.join(dir, 'voce.wav')]);
  fs.writeFileSync(path.join(dir, 'clip.json'), JSON.stringify({ durata: s, fotogrammi: fot }));
  return { s, fot };
}
module.exports = { fotogrammi, apriAspetto, voce };
if (require.main === module) (async () => {
  const chiave = process.env.CHIAVE || ''; delete process.env.CHIAVE;
  const [dir, wav] = process.argv.slice(2), PE = require('../lungo/prendi-estratti.js'), D = require('./dati.js'), { esci } = require('./uscita.js');
  await esci(async () => {
    const dati = require('../video/consegna.js').datiEvento(); D.controlla(dati); fs.mkdirSync(dir, { recursive: true });
    const g = path.join(dir, 'ritiro'); await PE.prendi(g, dati, chiave, PE.OPZ, id => id === 'aspetto' || id === 'voce');
    const a = path.join(g, 'aspetto.mp4'), v = wav && fs.existsSync(wav) ? wav : path.join(g, 'voce.mp4');
    if (!fs.existsSync(a)) throw new Fermo('ingresso', 'Il fotogramma non è arrivato.');
    apriAspetto(a, dir); const x = voce(v, dir); fs.rmSync(g, { recursive: true, force: true }); console.log(`ingresso pronto: ${x.s.toFixed(2)} s, ${x.fot} fotogrammi`);
  });
})();
