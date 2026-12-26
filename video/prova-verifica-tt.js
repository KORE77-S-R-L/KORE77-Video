/** Prova di video/verifica-tt.js con un video finto: node video/prova-verifica-tt.js (serve ffmpeg, niente Chrome). */
'use strict';
const assert = require('assert'), fs = require('fs'), os = require('os'), path = require('path'), { execFileSync } = require('child_process');
const V = require('./verifica-tt.js');
// gli stessi valori di _ttCopertinaMs_ in K-Hub (tiktok.test.js)
assert.deepStrictEqual(['', 'una', 'a b c d e f g h i j', 'a b c d e f g h i j k l m n o p q r', 'a b c d e f g h i j k l m n o p q r s t u'].map(V.copertinaMs), [1600, 1600, 1600, 2070, 2070]);
assert.deepStrictEqual(V.momenti(26, 1600), [1.6, 7.02, 13, 20.02]);
// titoli che entrano (reel a numeri del 26/12), che escono (audit) e scena troppo corta per i due margini: il centro
assert.deepStrictEqual(V.momenti(30.9, 1650, [4.5, 8, 14, 22.5, 27.5]), [1.65, 9.6, 15.6, 24.1]);
assert.deepStrictEqual(V.momenti(20, 1600, [5.3, 6]), [1.6, 5.65, 10, 15.4]);
assert.deepStrictEqual(V.momenti(28.2, 1600, [4.5, 14.3]), [1.6, 7.61, 13.8, 21.71]);
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'verifica-tt-')), ff = a => execFileSync('ffmpeg', ['-v', 'error', '-y'].concat(a));
process.chdir(dir);
// 2 s muti in mezzo: il suono misurato li conta
ff(['-f', 'lavfi', '-i', 'testsrc=s=270x480:r=10:d=8', 'reel-tt.mp4']);
ff(['-i', 'reel-tt.mp4', '-f', 'lavfi', '-i', "aevalsrc='if(between(t,3,5),0,0.2*sin(880*t))':d=8:s=44100", '-c:v', 'copy', '-shortest', 'reel-tt-suono.mp4']);
fs.writeFileSync('dati.json', JSON.stringify({ gancio: Array(18).fill('parola').join(' '), titolo: 'corto' }));
const o = V.verifica('reel-tt.mp4', 'dati.json', 'reel-tt-suono.mp4');
assert.strictEqual(o.ms, 2070); assert.strictEqual(o.foto, 4); assert.strictEqual(o.durata, 8);
assert.ok(/^[0-9a-f]{32}$/.test(o.md5) && /^[0-9a-f]{32}$/.test(o.md5Suono) && o.md5 !== o.md5Suono);
assert.ok(o.suono.lufs < -5 && o.suono.lufs > -40, 'volume ' + o.suono.lufs); assert.ok(o.suono.muto > 1.7 && o.suono.muto < 2.4, 'muto ' + o.suono.muto);
assert.deepStrictEqual(JSON.parse(fs.readFileSync('verifica-tt.json', 'utf8')), o);
// senza versione con il suono lo si sa; video illeggibile: nessun fotogramma, K-Hub lo ferma
const senza = V.verifica('reel-tt.mp4', 'manca.json', 'manca.mp4'); assert.strictEqual(senza.suono, null); assert.strictEqual(senza.md5Suono, ''); assert.strictEqual(senza.ms, 1600);
[1, 2, 3, 4].forEach(n => fs.rmSync('verifica-tt-' + n + '.jpg'));
fs.writeFileSync('rotto.mp4', 'non e un video'); assert.strictEqual(V.verifica('rotto.mp4', 'dati.json').foto, 0); assert.ok(!fs.existsSync('verifica-tt-1.jpg'));
process.chdir(os.tmpdir()); fs.rmSync(dir, { recursive: true, force: true });
console.log('verifica-tt: tutto a posto');
