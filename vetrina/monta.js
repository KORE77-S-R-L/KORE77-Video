/**
 * Reel vetrina (2026-12-27): riprese vere e grafica 3D in un solo montaggio HyperFrames, con i tagli in corsa di motion-doctrine.
 * node vetrina/monta.js scaletta.json cartella [riprese.json] [cartella dei fotogrammi 3D]
 * Scrive index.html, ledger.json (controllo dei tagli con seam-gate) e tempi.json (video/suono.js). Una ripresa che manca diventa un cartello grigio
 * con scritto che cosa serve: la prova dei tagli gira lo stesso. riprese.json = { "id": { "file": "...", "da": 1.2, "x": 0.5, "luce": 0 } }; le clip restano sul PC, mai nel repo.
 */
'use strict';
const fs = require('fs'), path = require('path'), { execFileSync } = require('child_process');
const [, , SC, DIR, RIP, TRE] = process.argv, V = path.join(__dirname, '..', 'video'), W = 1080, H = 1920, FPS = 30, LARGO = 140, CORSA = 130;
const d = JSON.parse(fs.readFileSync(SC, 'utf8')), rip = RIP && fs.existsSync(RIP) ? JSON.parse(fs.readFileSync(RIP, 'utf8')) : {}, A = path.join(DIR, 'assets');
fs.mkdirSync(A, { recursive: true });
const q = s => Math.round(s * FPS) / FPS, n = x => +x.toFixed(4), esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;');
const ff = (...a) => execFileSync('ffmpeg', ['-nostdin', '-v', 'error', '-y', ...a], { stdio: ['ignore', 'inherit', 'inherit'] });
for (const f of ['Montserrat-ExtraBold.otf', 'Montserrat-Bold.otf', 'Inter-Bold.otf']) fs.copyFileSync(path.join(V, 'font', f), path.join(A, f));
fs.copyFileSync(path.join(__dirname, '..', 'tutorial', 'assets', 'cuore.png'), path.join(A, 'cuore.png'));
fs.copyFileSync(process.env.GSAP || require.resolve('gsap/dist/gsap.min.js'), path.join(A, 'gsap.min.js'));
// una sola correzione colore su riprese e 3D: ombre verso il blu, luci calde, poca saturazione, grana leggera
const COLORE = 'eq=contrast=1.05:saturation=0.88,colorbalance=rs=-0.03:bs=0.05:rm=0.01:bm=-0.01:rh=0.035:bh=-0.045,vignette=PI/5.5,noise=alls=5:allf=t+u';
const COLORE3D = 'eq=gamma=1.10:saturation=0.96,noise=alls=4:allf=t+u';   // il 3D nasce gia nei nostri colori: con la correzione delle riprese usciva troppo scuro
const CODA = ['-an', '-map_metadata', '-1', '-r', String(FPS), '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '14', '-g', '1', '-pix_fmt', 'yuv420p'];
let t = 0; const el = [], tl = [], seams = [], eventi = [], tagli = [], manca = [];
d.scene.forEach((s, i) => { s.a = q(t); s.b = q(t + s.dur); t = s.b; });
const FINE = t, cuore = d.scene.find(s => s.tipo === 'cuore');
d.scene.forEach((s, i) => {
  const w = 'w-' + s.id, dopo = d.scene[i + 1], tira = dopo && dopo.entra === 'tira', dur = n(s.b - s.a), larga = s.tipo === 'ripresa' ? W + 2 * LARGO : W;
  let dentro = '';
  if (s.tipo !== 'cuore') {
    const out = path.join(A, s.id + '.mp4'), r = rip[s.id];
    if (s.tipo === '3d' && TRE && fs.existsSync(path.join(TRE, s.id))) ff('-framerate', String(FPS), '-i', path.join(TRE, s.id, 'q%04d.png'), '-t', String(dur + 0.1), '-vf', `scale=${W}:${H}:flags=lanczos,` + COLORE3D, ...CODA, out);
    else if (r && fs.existsSync(r.file) && r.fascia) {   // sorgente HD: ingrandita al massimo 1,5 volte, occupa la parte alta e sfuma nel fondo
      const h = Math.round(1080 * r.fascia / 2) * 2;
      ff('-ss', String(r.da || 0), '-i', r.file, '-t', String(dur + 0.1), '-vf', `fps=${FPS},scale=-2:${h}:flags=lanczos,crop=${larga}:${h}:(iw-ow)*${r.x}:0,` + COLORE + `,format=rgba,geq=r='r(X,Y)':g='g(X,Y)':b='b(X,Y)':a='255*clip((${h}-Y)/520,0,1)'[k];color=0x0B1426:s=${larga}x${H}:r=${FPS}[f];[f][k]overlay=0:0:shortest=1,format=yuv420p`, ...CODA, out);
    } else if (r && fs.existsSync(r.file)) ff('-ss', String(r.da || 0), '-i', r.file, '-t', String(dur + 0.1), '-vf', `setpts=PTS/${r.svelto || 1},fps=${FPS},scale=${larga}:${H}:force_original_aspect_ratio=increase:flags=lanczos,crop=${larga}:${H}:(iw-ow)*${r.x === undefined ? 0.5 : r.x}:(ih-oh)*${r.y === undefined ? 0.5 : r.y},eq=brightness=${r.luce || 0}:gamma=${r.gamma || 1}:saturation=${r.sat || 1}${r.tinta ? ',colorbalance=' + r.tinta : ''},` + COLORE, ...CODA, out);
    else { manca.push(s.id); ff('-f', 'lavfi', '-i', `gradients=s=${larga}x${H}:c0=0x2b3a55:c1=0x6b5b45:duration=${dur + 0.1}:speed=0.05:r=${FPS}`, ...CODA, out); }
    dentro += `<video id="v-${s.id}" class="clip" src="assets/${s.id}.mp4" muted playsinline data-start="${n(s.a)}" data-duration="${dur}" data-track-index="${1 + i % 2}" style="position:absolute;left:${(W - larga) / 2}px;top:0;width:${larga}px;height:${H}px;"></video>`;
    if (manca.includes(s.id)) dentro += `<div style="position:absolute;left:100px;top:760px;width:880px;font:700 44px Inter;color:#fff8;">${s.tipo === '3d' ? '3D' : 'RIPRESA'}: ${esc(s.cerca || s.id)}</div>`;
    dentro += `<div class="ombra ${s.alto ? 'su' : 'giu'}"></div>`;
  }
  const attesa = s.ritardo || (i ? 0.12 : 0.1); let k = 0, passo = 0;
  const fermo = s.entra === 'spinge' || tira ? 1.16 : 1; dentro += `<div class="quadro" style="transform:scale(${n(1 / fermo)})">`;   // la scena si ferma ingrandita: il testo torna nei suoi margini
  if (s.righe) {
    dentro += `<div class="testo ${s.alto ? 'su' : 'giu'}" style="font-size:${s.corpo || (s.piccolo || s.alto ? 84 : 104)}px">` + s.righe.map(r => '<div>' + r.split(' ').map(p => `<span class="p" id="p-${s.id}-${k++}">${esc(p)}</span>`).join(' ') + '</div>').join('') + '</div>';
    for (let j = 0, g = 0.07; j < k; j++, g *= 0.84) { const at = n(s.a + attesa + passo); tl.push(`tl.set('#p-${s.id}-${j}',{opacity:1},${at});tl.fromTo('#p-${s.id}-${j}',{y:${j ? 48 : 72}},{y:0,duration:${j ? 0.18 : 0.22},ease:'power4.out'},${at});`); passo += g; }
    eventi.push({ t: n(s.a + attesa), tipo: s.suono || 'comparsa' });
  }
  if (s.esempio) dentro += '<div class="esempio">Numeri di esempio</div>';
  dentro += '</div>'; if (s.conferma) eventi.push({ t: q(s.a + s.conferma), tipo: 'conferma' });
  if (s.scheda) {
    dentro += `<div class="scheda" id="sch"><div class="nome">${esc(s.scheda[0])}</div><div class="riga"><span id="s-si">${esc(s.scheda[1])}</span><span id="s-no">${esc(s.scheda[2])}</span></div><div class="misure"><i>39</i><i>40</i><i id="m41">41<b id="barra"></b></i><i>42</i></div></div>`;
    const c = q(s.a + 1.05); tl.push(`tl.set('#sch',{opacity:1},${n(s.a + 0.1)});tl.fromTo('#sch',{y:80},{y:0,duration:0.3,ease:'power4.out'},${n(s.a + 0.1)});tl.set('#s-si',{opacity:0},${n(c)});tl.set('#s-no',{opacity:1},${n(c)});tl.fromTo('#s-no',{y:26},{y:0,duration:0.2,ease:'power4.out'},${n(c)});tl.fromTo('#barra',{scaleX:0},{scaleX:1,duration:0.22,ease:'power3.out'},${n(c)});tl.to('#m41',{color:'#8a93a6',duration:0.2},${n(c)});`);
    eventi.push({ t: n(c), tipo: 'conferma' });
  }
  if (s.tipo === 'cuore') {
    dentro += `<img id="cuore" src="assets/cuore.png" alt="" style="position:absolute;left:390px;top:770px;width:300px;">`;
    for (const b of [q(s.a + 1), q(s.a + 2)]) tl.push(`tl.to('#cuore',{scale:1.13,duration:0.09,ease:'power2.out'},${n(b)});tl.to('#cuore',{scale:1,duration:0.14,ease:'power2.in'},${n(b + 0.09)});tl.to('#cuore',{scale:1.08,duration:0.08,ease:'power2.out'},${n(b + 0.26)});tl.to('#cuore',{scale:1,duration:0.16,ease:'power2.in'},${n(b + 0.34)});`);
  }
  el.push(`<div id="${w}" class="w" style="z-index:${i + 1};background:${s.tipo === 'cuore' ? '#F6EEDD' : '#0B1426'}">${dentro}</div>`);
  // il taglio: stessa direzione e stessa velocita ai due lati; mai due scene insieme, mai uno stacco da fermo
  const a = n(s.a), b = n(s.b), GR = 1.16;
  tl.push(`tl.set('#${w}',{autoAlpha:${i ? 0 : 1}},0);`); if (i) { tl.push(`tl.set('#${w}',{autoAlpha:1},${a});`); tagli.push(a); }
  if (s.entra === 'x') tl.push(`tl.fromTo('#${w}',{x:${CORSA}},{x:0,duration:0.4,ease:'power4.out',immediateRender:false},${a});`);
  if (s.entra === 'tira') tl.push(`tl.fromTo('#${w}',{scale:1.2},{scale:${tira ? GR : 1},duration:0.4,ease:'power4.out',immediateRender:false},${a});`);
  else if (s.entra === 'spinge') tl.push(`tl.fromTo('#${w}',{scale:1.0},{scale:${GR},duration:0.4,ease:'power4.out',immediateRender:false},${a});`);
  else if (tira) tl.push(`tl.set('#${w}',{scale:${GR}},${a});`);
  if (dopo) {
    const asse = dopo.entra === 'x' ? 'x' : 'z', dir = asse === 'x' ? -1 : dopo.entra === 'tira' ? -1 : 1, D = 0.3;
    tl.push(asse === 'x' ? `tl.to('#${w}',{x:-${CORSA},duration:${D},ease:'power4.in'},${n(s.b - D)});` : `tl.to('#${w}',{scale:${dir < 0 ? 1 : 1.2},duration:${D},ease:'power4.in'},${n(s.b - D)});`);
    tl.push(`tl.set('#${w}',{autoAlpha:0},${b});`);
    seams.push({ id: s.id + ' > ' + dopo.id, cut: b, technique: asse === 'x' ? 'taglio in corsa' : dir < 0 ? 'arrivo' : 'spinta', exit: { selector: '#' + w, axis: asse, dir }, entry: { selector: '#w-' + dopo.id, axis: asse, dir } });
    if (asse === 'x') eventi.push({ t: b, tipo: 'spostamento' });
  }
});
const css = `@font-face{font-family:Mont;src:url(assets/Montserrat-ExtraBold.otf);font-weight:800}@font-face{font-family:Inter;src:url(assets/Inter-Bold.otf);font-weight:700}
*{box-sizing:border-box;margin:0}body{background:#0B1426}#root{position:relative;width:${W}px;height:${H}px;overflow:hidden;background:#0B1426}
.w{position:absolute;left:0;top:0;width:${W}px;height:${H}px;transform-origin:50% 45%}
.ombra{position:absolute;left:-${LARGO}px;width:${W + 2 * LARGO}px;height:1000px}.ombra.giu{bottom:0;background:linear-gradient(to top,rgba(8,14,28,.86) 0,rgba(8,14,28,.70) 45%,rgba(8,14,28,0) 100%)}.ombra.su{top:0;height:620px;background:linear-gradient(to bottom,rgba(8,14,28,.72) 0,rgba(8,14,28,0) 100%)}
.quadro{position:absolute;inset:0;transform-origin:50% 45%}
.testo{position:absolute;left:84px;width:876px;font-family:Mont;font-weight:800;line-height:1.06;color:#F6EEDD;letter-spacing:-.01em}.testo.giu{bottom:470px}.testo.su{top:262px}
.p{display:inline-block;opacity:0;will-change:transform}
.esempio{position:absolute;left:84px;bottom:470px;font:700 34px Inter;color:#F6EEDD;opacity:.85}
.scheda{position:absolute;left:84px;bottom:470px;width:760px;padding:48px 52px;border-radius:36px;background:#F6EEDD;color:#0F172A;opacity:0;box-shadow:0 30px 80px rgba(0,0,0,.45)}
.nome{font:800 84px Mont;letter-spacing:-.01em}.riga{position:relative;height:76px;margin-top:8px;font:700 56px Inter}.riga span{position:absolute;left:0;top:0}#s-si{color:#2E7D4F}#s-no{color:#9A6B12;opacity:0}
.misure{display:flex;gap:20px;margin-top:30px}.misure i{position:relative;font:700 44px Inter;border:3px solid #0F172A33;border-radius:16px;width:130px;height:96px;display:flex;align-items:center;justify-content:center}#m41{border-color:#0F172A}#barra{position:absolute;left:10px;right:10px;top:44px;height:5px;background:#9A6B12;transform-origin:0 50%;transform:scaleX(0)}`;
fs.writeFileSync(path.join(DIR, 'index.html'), `<!doctype html><html lang="it"><head><meta charset="UTF-8"><meta name="viewport" content="width=${W}, height=${H}"><script src="assets/gsap.min.js"></script><style>${css}</style></head><body>
<div id="root" data-composition-id="main" data-start="0" data-duration="${n(FINE)}" data-width="${W}" data-height="${H}" data-fps="${FPS}"${process.env.SCIA === '0' ? '' : ' data-motion-blur="on"'}>
${el.join('\n')}
</div><script>
var tl = gsap.timeline({ paused: true });
${tl.join('\n')}
window.__timelines = window.__timelines || {}; window.__timelines["main"] = tl; tl.seek(0);
</script></body></html>`);
fs.writeFileSync(path.join(DIR, 'ledger.json'), JSON.stringify({ fps: FPS, seams }, null, 1));
fs.writeFileSync(path.join(DIR, 'package.json'), '{"name":"kore77-vetrina","private":true,"type":"module"}');
fs.writeFileSync(path.join(DIR, 'tempi.json'), JSON.stringify({ dur: n(FINE), tagli, cuore: [n(cuore.a + 1), n(cuore.a + 2)], titolo: 0.1, eventi }));
const vere = d.scene.filter(s => s.tipo === 'ripresa').reduce((x, s) => x + s.dur, 0);
console.log(`dura ${n(FINE)} s, riprese ${n(vere)} s (${Math.round(vere / FINE * 100)}%), 3D ${d.scene.filter(s => s.tipo === '3d').reduce((x, s) => x + s.dur, 0)} s, mancano: ${manca.join(', ') || 'niente'}`);
