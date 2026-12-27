/** Prova delle frasi vere di Dino nel montaggio, con riprese FINTE (barre colorate e un tono): node lungo/prova-veri.js (GSAP, ffmpeg, ffprobe). */
'use strict';
const fs = require('fs'), os = require('os'), path = require('path'), assert = require('assert');
const { execFileSync } = require('child_process');
const qui = __dirname, tieni = process.argv[2], base = tieni || fs.mkdtempSync(path.join(os.tmpdir(), 'veri-')), copia = x => JSON.parse(JSON.stringify(x));
const cop0 = JSON.parse(fs.readFileSync(path.join(qui, 'esempio.json'), 'utf8')), FONTE = 'Nome Cognome, intervista di prova, agosto 2026';
fs.mkdirSync(base, { recursive: true });
const finta = (nome, s, o) => { const f = path.join(base, nome), v = Object.assign({ m: '960x1080', a: true }, o || {}); execFileSync('ffmpeg', ['-nostdin', '-v', 'error', '-y', '-f', 'lavfi', '-i', `testsrc2=s=${v.m}:r=25:d=${s}`, ...(v.a ? ['-f', 'lavfi', '-i', `sine=440:d=${s}`] : []), '-pix_fmt', 'yuv420p', '-preset', 'ultrafast', f]); return f; };
const si = cop0.scene.findIndex((s, i) => i && s.frasi && s.frasi.length > 2), prima = cop0.scene.slice(0, si).reduce((n, s) => n + (s.frasi || []).length, 0), N = prima + 2;   // seconda frase della scena si
const DUR = 3, vera = x => Object.assign({ frase: 1, id: 'collaudo-1', testo: 'il sito era solo il sintomo, non la causa', fonte: FONTE, durata: DUR }, x || {});
let n = 0; const impronta = f => require('crypto').createHash('sha256').update(fs.readFileSync(f)).digest('hex');
function monta(veri, file, audio, nome, mostra) {
  const c = copia(cop0), d = path.join(base, nome || String(++n)); fs.rmSync(d, { recursive: true, force: true }); if (veri) c.scene[si].veri = veri; if (mostra) c.scene[si].mostra = mostra;
  fs.mkdirSync(path.join(d, 'veri'), { recursive: true }); for (const k of Object.keys(file || {})) fs.copyFileSync(file[k], path.join(d, 'veri', k + '.mp4'));
  let t = 0.8; const scene = [], frasi = [];
  c.scene.forEach(x => { if (x.tipo === 'capitolo') { scene.push({ start: t, dur: 2.6 }); t += 2.6; return; } const a = t; x.frasi.forEach(() => { frasi.push({ start: t, dur: DUR }); t += DUR + 0.35; }); scene.push({ start: a, dur: t - a }); });
  fs.writeFileSync(path.join(d, 'copione.json'), JSON.stringify(c)); fs.writeFileSync(path.join(d, 'tempi.json'), JSON.stringify(Object.assign({ dur: t + 2, scene, frasi }, audio ? { veri: audio.map(a => typeof a === 'object' ? a : { n: a, id: String(veri && (veri.filter(v => prima + Number(v.frase) + 1 === a)[0] || {}).id || 'collaudo-1'), sha256: fs.existsSync(path.join(d, 'veri', 'collaudo-1.mp4')) ? impronta(path.join(d, 'veri', 'collaudo-1.mp4')) : '' }) } : {})));
  execFileSync('node', [path.join(qui, 'montaggio.js'), path.join(d, 'copione.json'), path.join(d, 'tempi.json'), path.join(d, 'prog')], { stdio: ['ignore', 'ignore', 'inherit'] });
  const l = f => { const p = path.join(d, 'prog', f); return fs.existsSync(p) ? fs.readFileSync(p, 'utf8') : ''; };
  return { html: l('index.html'), srt: l('sottotitoli.srt'), rip: JSON.parse(l('ripieghi.json') || '[]').map(x => x.motivo), t: frasi[N - 1].start, asset: fs.readdirSync(path.join(d, 'prog', 'assets')).filter(f => /^dv/.test(f)) };
}
const E1 = finta('e1.mp4', DUR), sempre = monta(), resta = (m, r) => { assert.strictEqual(m.html, sempre.html, 'scena di sempre'); assert.strictEqual(m.srt, sempre.srt); assert.deepStrictEqual(m.asset, []); assert.ok(m.rip.length >= 1 && r.test(m.rip.join(' | ')), JSON.stringify(m.rip)); };
const prove = [
  ['senza veri: progetto identico, nessun ripiego', () => { const m = monta(null, { 'collaudo-1': E1 }, [N]); assert.strictEqual(m.html, sempre.html); assert.deepStrictEqual(m.rip, []); }],
  ['frase vera: ripresa muta al secondo esatto, nel cerchio in basso a destra, nome e fonte mai, sottotitolo con le sue parole, il resto uguale', () => {
    const m = monta([vera()], { 'collaudo-1': E1 }, [N], tieni && 'vista'), t = Math.round(m.t * 100) / 100; assert.deepStrictEqual(m.rip, []); assert.deepStrictEqual(m.asset, [`dv${N}.mp4`]);
    assert.ok(m.html.includes(`<video id="dv${N}-v" class="clip" src="assets/dv${N}.mp4" muted playsinline data-start="${t}" data-duration="3"`), 'ripresa');
    ['&quot;Il sito era solo il sintomo, non la causa.&quot;', 'left:1547px;top:788px;width:250px;height:250px;border-radius:50%', 'clip-path:circle(116px at 134.71px 138.45px)'].forEach(x => assert.ok(m.html.includes(x), x)); assert.ok(!/Nome Cognome|intervista di prova|agosto 2026/i.test(m.html + m.srt), 'la fonte non si scrive');
    assert.ok(m.srt.split('\n\n')[N - 1].endsWith('Il sito era solo il sintomo, non la causa.')); assert.strictEqual(m.srt.split('\n\n').filter((x, i) => x !== sempre.srt.split('\n\n')[i]).length, 1);
    assert.strictEqual(m.html.split('\n').filter(r => !/dv\d+/.test(r)).join('\n'), sempre.html, 'la scena sotto non cambia');
  }],
  ['MAI il volto sulla voce ricreata: audio non scambiato, o scambiato su un altra frase', () => { resta(monta([vera()], { 'collaudo-1': E1 }), /ha la voce/); resta(monta([vera()], { 'collaudo-1': E1 }, []), /ha la voce/); resta(monta([vera()], { 'collaudo-1': E1 }, [N + 1]), /ha la voce/); resta(monta([vera()], { 'collaudo-1': E1 }, [{ n: N, id: 'collaudo-2', sha256: impronta(E1) }]), /ha la voce/); resta(monta([vera()], { 'collaudo-1': E1 }, [{ n: N, id: 'collaudo-1', sha256: 'altro' }]), /diversa da quella dell audio/); }],
  ['ripresa assente, rotta, senza audio, piccola o di durata diversa: resta la scena', () => {
    resta(monta([vera()], {}, [N]), /assente o non leggibile/);
    const r = path.join(base, 'rotta.mp4'), b = fs.readFileSync(E1); fs.writeFileSync(r, b.subarray(0, Math.floor(b.length / 2))); resta(monta([vera()], { 'collaudo-1': r }, [N]), /non leggibile/);
    resta(monta([vera()], { 'collaudo-1': finta('muta.mp4', DUR, { a: false }) }, [N]), /non leggibile/); resta(monta([vera()], { 'collaudo-1': finta('p.mp4', DUR, { m: '640x720' }) }, [N]), /640x720/);
    resta(monta([vera()], { 'collaudo-1': finta('l.mp4', DUR + 0.4) }, [N]), /3\.40 s per una frase di 3\.00/);
  }],
  ['dati sbagliati: nome con un percorso, frase inesistente, senza fonte, senza testo', () => [{ id: '../collaudo-1' }, { id: '' }, { frase: 99 }, { frase: -1 }, { frase: 1.5 }, { fonte: '' }, { testo: '' }].forEach(x => resta(monta([vera(x)], { 'collaudo-1': E1 }, [N]), /non validi/))],
  ['la stessa ripresa due volte, o due sulla stessa frase: solo la prima', () => { const a = monta([vera(), vera({ frase: 2 })], { 'collaudo-1': E1 }, [N, N + 1]); assert.deepStrictEqual(a.asset, [`dv${N}.mp4`]); assert.ok(/ripetuta/.test(a.rip.join())); const b = monta([vera(), vera({ id: 'collaudo-2' })], { 'collaudo-1': E1, 'collaudo-2': E1 }, [N]); assert.strictEqual(b.asset.length, 1); }],
  ['fonte vera obbligatoria: con un id vero serve il nome di Dino e il luogo, se no resta la voce', () => {
    ['Nome Cognome, intervista di prova', 'Dino Allodi', 'Dino Allodi, ', 'Intervista a Dino Allodi, radio'].forEach(fonte => resta(monta([vera({ id: 'E9', fonte })], { E9: E1 }, [N]), /fonte senza il nome/));
    const d = monta([vera({ id: 'E9', fonte: 'Dino Allodi, collaudo' })], { E9: E1 }, [{ n: N, id: 'E9', sha256: impronta(E1) }]); assert.deepStrictEqual(d.rip, []); assert.ok(!/collaudo|Dino Allodi/i.test(d.html), 'nome e fonte non scritti');
  }],
  ['immagine e suono della ripresa sfasati di 100 ms: resta la voce', () => {
    const f = path.join(base, 'sfasata.mp4'); execFileSync('ffmpeg', ['-nostdin', '-v', 'error', '-y', '-itsoffset', '0.1', '-i', E1, '-i', E1, '-map', '0:v', '-map', '1:a', '-c', 'copy', f]); resta(monta([vera()], { 'collaudo-1': f }, [N]), /partono a 100 ms/);
  }],
  ['sopra un immagine della libreria: solo il cerchio, e il disegno si stringe a sinistra per tutta l immagine; le altre immagini no', () => {
    const im = (da, testo) => ({ da: [da], tempi: [[da]], scena: { tipo: 'frase', testo } }), mostra = [im(1, 'Dove nasce il dato'), im(4, 'Chi decide')], scala = h => (h.match(/transform:scale\(0\.83\)/g) || []).length;
    const con = monta([vera()], { 'collaudo-1': E1 }, [N], null, mostra), senza = monta(null, {}, null, null, mostra); assert.deepStrictEqual([con.rip, senza.rip], [[], []]);
    assert.ok(con.html.includes(`id="dv${N}-c"`) && con.html.includes(`id="dv${N}-v"`) && !con.html.includes(`id="dv${N}-t"`) && !/sintomo, non la causa/.test(con.html), 'solo il cerchio'); assert.deepStrictEqual([scala(con.html), scala(senza.html)], [1, 0]);
    assert.ok(con.html.split(`id="m${si}-0"`)[1].split(`id="m${si}-1"`)[0].includes('scale(0.83)'), 'la prima immagine');
  }],
  ['testo con segni: mai codice nella pagina', () => { const m = monta([vera({ testo: 'a <b>x</b> & "y"' })], { 'collaudo-1': E1 }, [N]); assert.ok(!m.html.includes('<b>x') && m.html.includes('&lt;b&gt;x')); }]
];
let ko = 0;
for (const [nome, f] of prove) { try { f(); console.log('ok  ' + nome); } catch (e) { ko++; console.log('KO  ' + nome + ': ' + String(e.message).slice(0, 400)); } }
if (!tieni) fs.rmSync(base, { recursive: true, force: true });
console.log(`${prove.length - ko}/${prove.length}`); process.exit(ko ? 1 : 0);
