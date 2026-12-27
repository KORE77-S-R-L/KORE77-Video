/**
 * Che cosa finisce scaricabile da tutti (26/12, audit): legge video-lungo.yml e controlla ogni artefatto, poi esegue i passi veri di cifratura
 * dei media con una chiave finta. Un artefatto nuovo va scritto qui: senza, il collaudo si ferma.   node lungo/prova-artefatti.js
 */
'use strict';
const fs = require('fs'), os = require('os'), path = require('path'), assert = require('assert');
const { spawnSync } = require('child_process');
const yml = fs.readFileSync(path.join(__dirname, '..', '.github', 'workflows', 'video-lungo.yml'), 'utf8').replace(/\r/g, '');
// artefatto: percorsi ammessi. Cifrati (.enc), testi di controllo, oppure il video montato (uscita e parti)
const AMMESSI = { 'prova-consegna': ['prova-consegna'], 'ko-prepara': ['ko'], media: ['media.enc'], lavoro: ['lavoro'], personaggio: ['personaggio.enc'], 'voce-N': ['voce-N.enc'], 'non-capite-N': ['nc'], 'ko-audio': ['ko'], 'ko-montaggio': ['ko'], mix: ['mix.enc', 'tempi.json', 'tempi-veri.json'], resa: ['resa.enc'],
  'ko-finale': ['ko'], 'consegna-cifrata': ['consegna'], 'video-lungo-N': ['uscita', 'esito'] };
for (let i = 1; i <= 10; i++) AMMESSI[`video-lungo-N-p${i}`] = [`parti/${i}/parte`];
const passi = testo => testo.split(/\n(?= {6}- )/), pulisci = s => s.replace(/\$\{\{[^}]*\}\}/g, 'N').trim();
const carica = passi(yml).filter(p => /uses: actions\/upload-artifact@/.test(p)).map(p => {
  const riga = k => (new RegExp('\\n +' + k + ': ([^\\n]*)').exec(p) || [])[1] || '', v = pulisci(riga('path'));
  return { nome: pulisci(riga('name')).replace(/ +#.*/, ''), percorsi: v === '|' ? p.split(/\n +path: \|\n/)[1].split('\n').filter(r => /^ {12}\S/.test(r)).map(pulisci) : [v] };
});
assert.ok(carica.length > 15, 'artefatti letti: ' + carica.length);
// anche la cache del repository e leggibile dai run degli altri: solo ffmpeg
passi(yml).filter(p => /uses: actions\/cache/.test(p)).forEach(p => assert.ok(/\n +path: ~\/ffmpeg-statico\n/.test(p), 'cache non prevista: ' + p.slice(0, 200)));
carica.forEach(a => { assert.ok(AMMESSI[a.nome], 'artefatto non previsto: ' + a.nome); a.percorsi.forEach(p => { assert.ok(AMMESSI[a.nome].indexOf(p) >= 0, `${a.nome}: percorso non previsto ${p}`); assert.ok(!/(^|\/)(media|veri)(\/|$)/.test(p), 'originali in chiaro: ' + p); }); });
// 27/12 (audit): con Dino nel video niente esce in chiaro. Il blocco viene prima di ogni artefatto del lavoro finale e di nuovo prima delle parti; i difetti sono solo testi
const finale = yml.split('\n  finale:\n')[1].split('\n  esito:\n')[0], VIDEO = 'node lungo/blocco.js video scelta.json';
assert.ok(finale.indexOf(VIDEO) > 0 && finale.indexOf(VIDEO) < finale.indexOf('actions/upload-artifact@') && finale.indexOf(VIDEO) < finale.indexOf('tutorial/codifica.sh'), 'blocco prima degli artefatti');
const consegna = passi(finale).filter(p => /name: Consegna \(solo/.test(p))[0]; assert.ok(consegna.lastIndexOf(VIDEO) > consegna.indexOf('lungo/consegna.sh uscita') && consegna.lastIndexOf(VIDEO) < consegna.indexOf('mkdir -p parti;'), 'blocco prima delle parti in chiaro');
passi(finale).filter(p => p.indexOf(VIDEO) >= 0).forEach(p => assert.ok(!/continue-on-error/.test(p) && p.split('\n').filter(r => r.indexOf(VIDEO) >= 0).every(r => /^ {10}node lungo\/blocco\.js video scelta\.json( +#.*)?$/.test(r)), 'il blocco ferma il passo'));
passi(finale).filter(p => /upload-artifact@/.test(p) && !/name: ko-/.test(p)).forEach(p => assert.ok(!/always\(\)|failure\(\)|cancelled\(\)/.test(p), 'artefatto anche dopo un errore: ' + p.slice(0, 200)));
const tutti = passi(yml); tutti.forEach((p, i) => { if (/\n +name: ko-(audio|montaggio|finale)\n/.test(p)) assert.ok(/if: \$\{\{ !cancelled\(\) \}\}\n +run: node lungo\/blocco\.js ko ko/.test(tutti[i - 1]), 'difetti senza pulizia'); });
// i passi veri, con cartelle e chiave finte
const run = nome => { const p = passi(yml).filter(x => new RegExp('- name: ' + nome + '\\n').test(x)); assert.strictEqual(p.length, 1, nome); return p[0].split(/\n +run: \|\n/)[1].split('\n').filter(r => /^ {10}/.test(r)).map(r => r.slice(10)).join('\n'); };
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'art-')), sh = (cosa, cv) => spawnSync('bash', ['-e', '-c', cosa.replace(/\/tmp\//g, './t/')], { cwd: dir, env: Object.assign({}, process.env, { CV: cv }), encoding: 'utf8' });
try {
  const prepara = yml.split('\n  prepara:\n')[1].split('\n  voce:\n')[0]; assert.ok(prepara.indexOf('name: Cifra i media') < prepara.indexOf('name: lavoro\n') && prepara.indexOf('name: Media di Pixabay') < prepara.indexOf('name: Cifra i media'), 'ordine dei passi');
  for (const file of [['1.jpg', '3.mp4'], []]) {
    fs.rmSync(dir, { recursive: true, force: true }); fs.mkdirSync(path.join(dir, 't'), { recursive: true }); fs.mkdirSync(path.join(dir, 'lavoro', 'media'), { recursive: true }); fs.writeFileSync(path.join(dir, 'lavoro', 'copione.json'), '{}');
    file.forEach(f => fs.writeFileSync(path.join(dir, 'lavoro', 'media', f), 'ORIGINALE ' + f));
    let r = sh(run('Cifra i media'), 'chiave finta'); assert.strictEqual(r.status, 0, r.stderr); assert.deepStrictEqual(fs.readdirSync(path.join(dir, 'lavoro')), ['copione.json'], 'in lavoro nessun media'); assert.deepStrictEqual(fs.readdirSync(path.join(dir, 't')), [], 'chiave e tar cancellati');
    assert.ok(!fs.readFileSync(path.join(dir, 'media.enc')).includes('ORIGINALE'), 'cifrato');
    fs.copyFileSync(path.join(dir, 'media.enc'), path.join(dir, 'copia.enc')); assert.notStrictEqual(sh(run('Apri i media'), 'altra chiave').status, 0, 'chiave sbagliata: il montaggio si ferma');
    // troncato, a blocchi interi e no: come su GitHub (bash -e, senza pipefail), a fermarsi deve essere il passo
    const intero = fs.readFileSync(path.join(dir, 'copia.enc')); [16, 7, Math.floor(intero.length / 2)].forEach(q => { fs.writeFileSync(path.join(dir, 'media.enc'), intero.subarray(0, intero.length - q)); assert.notStrictEqual(sh(run('Apri i media'), 'chiave finta').status, 0, 'media.enc senza gli ultimi ' + q + ' byte: il montaggio si ferma'); });
    fs.rmSync(path.join(dir, 'lavoro', 'media'), { recursive: true, force: true });
    fs.copyFileSync(path.join(dir, 'copia.enc'), path.join(dir, 'media.enc')); r = sh(run('Apri i media'), 'chiave finta'); assert.strictEqual(r.status, 0, r.stderr); assert.deepStrictEqual(fs.readdirSync(path.join(dir, 'lavoro', 'media')).sort(), file, 'media uguali'); file.forEach(f => assert.strictEqual(fs.readFileSync(path.join(dir, 'lavoro', 'media', f), 'utf8'), 'ORIGINALE ' + f));
    assert.ok(!fs.existsSync(path.join(dir, 'media.enc')) && !fs.existsSync(path.join(dir, 't', 'k')));
  }
  fs.mkdirSync(path.join(dir, 'lavoro', 'media'), { recursive: true }); assert.notStrictEqual(sh(run('Cifra i media'), '').status, 0, 'senza chiave il run si ferma, mai in chiaro');
} finally { fs.rmSync(dir, { recursive: true, force: true }); }
console.log('prova degli artefatti: ok, ' + carica.length + ' artefatti');
