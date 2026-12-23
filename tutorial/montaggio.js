/**
 * Prototipo dei video lunghi (mini-tutorial 16:9 da un articolo di Insights, 23/12). Stesso motore dei reel (HyperFrames: HTML e
 * GSAP resi fotogramma per fotogramma), stessi colori, font e cuore finale. Ogni scena ha un tipo (diagramma animato) e le sue
 * frasi: ogni elemento entra quando la voce di Dino lo nomina (tempi veri da tutorial/audio.py, tempi.json).
 *
 *   node tutorial/montaggio.js tutorial/copione.json tempi.json cartella-progetto [miniatura]
 * Con "miniatura" scrive solo la copertina 1280x720 (un fotogramma). Scrive anche capitoli.txt e sottotitoli.srt nella cartella.
 */
'use strict';
const fs = require('fs');
const path = require('path');

let W = 1920, H = 1080;
const FPS = 30;
const C = { fondo: '#0F172A', fondo2: '#16223A', carta: '#1B2944', bordo: 'rgba(201,169,98,0.35)', oro: '#C9A962', avorio: '#F6EEDD',
  testo: '#B9C4D4', tenue: '#6F7F98', ko: '#E07A6B', ok: '#7FB685' };
const r2 = x => Math.round(x * 100) / 100;
const esc = s => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const parole = s => esc(s).split(' ').map(p => `<span class="pm"><span class="pi">${p}</span></span>`).join(' ');

const ICONE = {
  persona: `<svg viewBox="0 0 48 48" width="100%" height="100%"><circle cx="24" cy="16" r="9" fill="none" stroke="currentColor" stroke-width="3"/><path d="M8 42c2-9 9-13 16-13s14 4 16 13" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round"/></svg>`,
  carrello: `<svg viewBox="0 0 48 48" width="100%" height="100%"><path d="M5 8h6l5 24h22l4-16H14" fill="none" stroke="currentColor" stroke-width="3" stroke-linejoin="round"/><circle cx="19" cy="39" r="3" fill="currentColor"/><circle cx="35" cy="39" r="3" fill="currentColor"/></svg>`,
  pacco: `<svg viewBox="0 0 48 48" width="100%" height="100%"><path d="M24 5 42 14v20L24 43 6 34V14z" fill="none" stroke="currentColor" stroke-width="3" stroke-linejoin="round"/><path d="M6 14l18 9 18-9M24 23v20" fill="none" stroke="currentColor" stroke-width="3"/></svg>`,
  busta: `<svg viewBox="0 0 48 48" width="100%" height="100%"><rect x="5" y="11" width="38" height="27" rx="3" fill="none" stroke="currentColor" stroke-width="3"/><path d="M6 13l18 14 18-14" fill="none" stroke="currentColor" stroke-width="3"/></svg>`,
  orologio: `<svg viewBox="0 0 48 48" width="100%" height="100%"><circle cx="24" cy="24" r="18" fill="none" stroke="currentColor" stroke-width="3"/><path d="M24 13v12l8 5" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round"/></svg>`,
  scudo: `<svg viewBox="0 0 48 48" width="100%" height="100%"><path d="M24 5l16 6v12c0 10-7 17-16 20C15 40 8 33 8 23V11z" fill="none" stroke="currentColor" stroke-width="3" stroke-linejoin="round"/></svg>`,
  database: `<svg viewBox="0 0 48 48" width="100%" height="100%"><ellipse cx="24" cy="11" rx="15" ry="6" fill="none" stroke="currentColor" stroke-width="3"/><path d="M9 11v26c0 3 7 6 15 6s15-3 15-6V11M9 24c0 3 7 6 15 6s15-3 15-6" fill="none" stroke="currentColor" stroke-width="3"/></svg>`,
  frecce: `<svg viewBox="0 0 48 48" width="100%" height="100%"><path d="M38 18A15 15 0 0 0 11 14M10 30a15 15 0 0 0 27 4" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round"/><path d="M38 8v10H28M10 40V30h10" fill="none" stroke="currentColor" stroke-width="3" stroke-linejoin="round"/></svg>`
};
const icona = (n, size, colore, id, extra) => `<div ${id ? `id="${id}"` : ''} class="ico" style="width:${size}px;height:${size}px;color:${colore || C.oro};${extra || ''}">${ICONE[n]}</div>`;

function css() {
  return `
  @font-face { font-family: Montserrat; font-weight: 400; src: url(assets/Montserrat-Regular.otf); }
  @font-face { font-family: Montserrat; font-weight: 700; src: url(assets/Montserrat-Bold.otf); }
  @font-face { font-family: Montserrat; font-weight: 800; src: url(assets/Montserrat-ExtraBold.otf); }
  @font-face { font-family: Inter; font-weight: 400; src: url(assets/Inter-Regular.otf); }
  @font-face { font-family: Inter; font-weight: 700; src: url(assets/Inter-Bold.otf); }
  * { margin: 0; padding: 0; box-sizing: border-box; }
  html, body { width: ${W}px; height: ${H}px; overflow: hidden; background: ${C.fondo}; }
  #root { position: relative; width: ${W}px; height: ${H}px; overflow: hidden; font-family: Inter, sans-serif; color: ${C.testo}; }
  .fill { position: absolute; left: 0; top: 0; width: ${W}px; height: ${H}px; }
  .sc { position: absolute; left: 0; top: 0; width: ${W}px; height: ${H}px; }
  .ab { position: absolute; }
  .pm { display: inline-block; overflow: hidden; vertical-align: top; padding-bottom: 0.08em; }
  .pi { display: inline-block; }
  .occ { font-family: Montserrat, sans-serif; font-weight: 700; letter-spacing: 0.2em; text-transform: uppercase; color: ${C.oro}; font-size: 24px; }
  .tit { font-family: Montserrat, sans-serif; font-weight: 800; text-transform: uppercase; color: ${C.avorio}; line-height: 1.08; letter-spacing: -0.01em; }
  .h2 { font-family: Montserrat, sans-serif; font-weight: 800; color: ${C.avorio}; font-size: 54px; line-height: 1.12; }
  .txt { color: ${C.testo}; font-size: 30px; line-height: 1.45; }
  .card { position: absolute; background: ${C.carta}; border: 2px solid ${C.bordo}; border-radius: 22px; box-shadow: 0 24px 60px rgba(0,0,0,0.35); }
  .lab { font-family: Montserrat, sans-serif; font-weight: 700; letter-spacing: 0.14em; text-transform: uppercase; font-size: 22px; color: ${C.oro}; }
  .prezzo { font-family: Montserrat, sans-serif; font-weight: 800; font-size: 64px; color: ${C.avorio}; }
  .chip { position: absolute; padding: 14px 30px; border-radius: 40px; border: 2px solid ${C.oro}; color: ${C.avorio}; font-family: Montserrat, sans-serif; font-weight: 700; font-size: 26px; white-space: nowrap; }
  .ico { position: absolute; }
  .riga { position: absolute; height: 4px; background: ${C.oro}; transform-origin: 0 50%; }
  .glow { position: absolute; width: 1600px; height: 1600px; border-radius: 50%; background: radial-gradient(circle, rgba(201,169,98,0.16) 0%, rgba(201,169,98,0) 60%); }
  .griglia { background-image: linear-gradient(rgba(201,169,98,0.05) 1px, transparent 1px), linear-gradient(90deg, rgba(201,169,98,0.05) 1px, transparent 1px); background-size: 80px 80px; }
  table.tb { position: absolute; border-collapse: separate; border-spacing: 8px; font-size: 24px; }
  table.tb td, table.tb th { background: ${C.carta}; border-radius: 10px; padding: 16px 18px; height: 78px; color: ${C.avorio}; text-align: left; vertical-align: middle; border: 2px solid transparent; }
  table.tb th { background: transparent; color: ${C.oro}; font-family: Montserrat, sans-serif; font-weight: 700; font-size: 21px; letter-spacing: 0.08em; text-transform: uppercase; height: 60px; }
  .foto { position: absolute; left: 0; top: 0; width: ${W}px; height: ${H}px; object-fit: cover; opacity: 0.22; filter: saturate(0.7); }
  .velo { position: absolute; left: 0; top: 0; width: ${W}px; height: ${H}px; background: linear-gradient(90deg, rgba(15,23,42,0.97) 30%, rgba(15,23,42,0.7)); }
  table.tb td.rl { font-family: Montserrat, sans-serif; font-weight: 800; color: ${C.oro}; font-size: 26px; }
  `;
}

function main() {
  const [copF, tempiF, dir, modo] = process.argv.slice(2);
  const cop = JSON.parse(fs.readFileSync(copF, 'utf8'));
  const T = JSON.parse(fs.readFileSync(tempiF, 'utf8'));
  const assets = path.join(dir, 'assets');
  fs.rmSync(dir, { recursive: true, force: true }); fs.mkdirSync(assets, { recursive: true });
  const qui = path.dirname(copF), font = path.join(qui, '..', 'video', 'font');
  for (const f of ['logo.png', 'cuore.png']) fs.copyFileSync(path.join(qui, 'assets', f), path.join(assets, f));
  if (fs.existsSync(path.join(qui, 'assets', 'copertina.jpg'))) fs.copyFileSync(path.join(qui, 'assets', 'copertina.jpg'), path.join(assets, 'copertina.jpg'));
  for (const f of fs.readdirSync(font).filter(f => f.endsWith('.otf'))) fs.copyFileSync(path.join(font, f), path.join(assets, f));
  fs.copyFileSync(process.env.GSAP || require.resolve('gsap/dist/gsap.min.js'), path.join(assets, 'gsap.min.js'));
  // foto di Pixabay (23/12 sera, come lungo/montaggio.js): tutorial/media/<n>.jpg, n = scena da 1, sfondo tenue della scena
  const media = {};
  cop.scene.forEach((s, i) => { const f = path.join(qui, 'media', `${i + 1}.jpg`); if (fs.existsSync(f)) { fs.copyFileSync(f, path.join(assets, `m${i + 1}.jpg`)); media[i] = `assets/m${i + 1}.jpg`; } });

  const el = [], tl = [];
  const add = s => tl.push(s);
  const tw = (sel, da, a, t) => add(`tl.fromTo(${JSON.stringify(sel)}, ${JSON.stringify(da)}, ${JSON.stringify(a)}, ${r2(t)});`);
  const to = (sel, a, t) => add(`tl.to(${JSON.stringify(sel)}, ${JSON.stringify(a)}, ${r2(t)});`);
  const entra = (sel, t, y) => tw(sel, { opacity: 0, y: y == null ? 24 : y }, { opacity: 1, y: 0, duration: 0.6, ease: 'power3.out' }, t);
  const pop = (sel, t) => tw(sel, { opacity: 0, scale: 0.85 }, { opacity: 1, scale: 1, duration: 0.5, ease: 'back.out(1.7)' }, t);
  const titolo = (sel, t) => tw(sel + ' .pi', { yPercent: 110 }, { yPercent: 0, duration: 0.65, ease: 'power3.out', stagger: 0.07 }, t);

  if (modo === 'miniatura') { W = 1280; H = 720; return miniatura(cop, dir); }

  // sfondo comune: fondo, griglia tenue, luce che si muove piano per tutto il video
  el.push(`<div class="fill" style="background:${C.fondo};"></div><div class="fill griglia" id="griglia"></div><div class="glow" id="glow" style="left:${W / 2 - 800}px;top:${H / 2 - 800}px;"></div>`);
  tw('#glow', { x: -380, y: -120 }, { x: 380, y: 120, duration: T.dur, ease: 'sine.inOut' }, 0);
  tw('#griglia', { backgroundPositionY: '0px' }, { backgroundPositionY: '80px', duration: T.dur, ease: 'none' }, 0);

  let nf = 0, capitolo = null;
  const capitoli = [{ t: 0, titolo: 'Introduzione' }];
  cop.scene.forEach((s, i) => {
    const sc = T.scene[i], id = 's' + i, F = [];
    for (const _ of (s.frasi || [])) F.push(T.frasi[nf++]);
    const fr = (k, q) => F[k].start + (q || 0) * F[k].dur;   // secondo dentro la frase k (q = frazione della sua durata)
    const fine = sc.start + sc.dur, sovra = s.tipo === 'capitolo' ? 0.3 : 0.5;
    let h = '';
    const E = (k, q) => fr(k, q);
    if (media[i] && s.tipo !== 'capitolo' && s.tipo !== 'finale') {
      h += `<img class="foto" id="${id}-fo" src="${media[i]}"><div class="velo"></div>`;
      tw(`#${id}-fo`, { scale: 1.08 }, { scale: 1, duration: sc.dur + 0.5, ease: 'none' }, sc.start);
    }
    if (s.tipo === 'capitolo') {
      capitolo = s; capitoli.push({ t: sc.start, titolo: s.titolo });
      h += `<div class="ab tit" id="${id}-n" style="left:160px;top:330px;font-size:190px;color:${C.oro};">${String(s.numero).padStart(2, '0')}</div>`;
      h += `<div class="riga" id="${id}-r" style="left:166px;top:560px;width:220px;"></div>`;
      h += `<div class="ab tit" id="${id}-t" style="left:160px;top:600px;width:1500px;font-size:76px;">${parole(s.titolo)}</div>`;
      tw(`#${id}-n`, { opacity: 0, x: -40 }, { opacity: 1, x: 0, duration: 0.6, ease: 'power3.out' }, sc.start + 0.1);
      tw(`#${id}-r`, { scaleX: 0 }, { scaleX: 1, duration: 0.6, ease: 'power3.out' }, sc.start + 0.3);
      titolo(`#${id}-t`, sc.start + 0.4);
    } else if (s.tipo === 'canali') {
      const w = 380, gap = 40, x0 = (W - (4 * w + 3 * gap)) / 2;
      s.canali.forEach(([n, p], j) => {
        h += `<div class="card" id="${id}-c${j}" style="left:${x0 + j * (w + gap)}px;top:300px;width:${w}px;height:300px;">` +
          `<div class="ab lab" style="left:36px;top:40px;">${esc(n)}</div>` +
          `<div class="ab prezzo" id="${id}-p${j}" style="left:36px;top:150px;">${esc(p)}</div></div>`;
      });
      h += `<div class="ab h2" id="${id}-x" style="left:0;width:${W}px;top:720px;text-align:center;">Nessuno l&#39;ha deciso.</div>`;
      h += `<div class="ab txt" id="${id}-y" style="left:0;width:${W}px;top:810px;text-align:center;">Lo stesso articolo, quattro prezzi.</div>`;
      pop(`#${id}-c0`, E(0, 0.15)); pop(`#${id}-c1`, E(0, 0.7)); pop(`#${id}-c2`, E(1, 0.25)); pop(`#${id}-c3`, E(1, 0.75));
      for (let j = 0; j < 4; j++) {
        to(`#${id}-p${j}`, { color: C.ko, duration: 0.3 }, E(2, 0) + j * 0.08);
        tw(`#${id}-c${j}`, { rotation: 0 }, { rotation: j % 2 ? 1.2 : -1.2, duration: 0.12, yoyo: true, repeat: 3, ease: 'sine.inOut' }, E(2, 0) + j * 0.08);
      }
      entra(`#${id}-x`, E(2, 0.05)); entra(`#${id}-y`, E(2, 0.55));
    } else if (s.tipo === 'titolo') {
      if (fs.existsSync(path.join(assets, 'copertina.jpg')))
        h += `<img class="fill" id="${id}-f" src="assets/copertina.jpg" style="object-fit:cover;opacity:0.35;filter:blur(6px) saturate(0.8);"><div class="fill" style="background:linear-gradient(90deg, rgba(15,23,42,0.96) 35%, rgba(15,23,42,0.55));"></div>`;
      h += `<div class="ab occ" id="${id}-o" style="left:160px;top:300px;">KORE77 Insights &middot; Mini-tutorial</div>`;
      h += `<div class="ab tit" id="${id}-t" style="left:160px;top:360px;width:1400px;font-size:104px;">${parole(cop.titolo)}</div>`;
      h += `<div class="ab txt" id="${id}-s" style="left:164px;top:628px;font-size:38px;color:${C.avorio};">${esc(cop.sottotitolo)}</div>`;
      ['Perché succede', 'Quanto costa', 'Come si rimette ordine'].forEach((c, j) => { h += `<div class="chip" id="${id}-k${j}" style="left:${164 + [0, 300, 570][j]}px;top:740px;">${esc(c)}</div>`; });
      if (s.frasi) {
        tw(`#${id}-f`, { scale: 1.08 }, { scale: 1, duration: sc.dur + 0.5, ease: 'none' }, sc.start);
        entra(`#${id}-o`, sc.start + 0.1, 12); titolo(`#${id}-t`, sc.start + 0.25); entra(`#${id}-s`, sc.start + 1.0);
        [0.12, 0.3, 0.5].forEach((q, j) => pop(`#${id}-k${j}`, E(0, q)));
      }
    } else if (s.tipo === 'silos') {
      const w = 360, gap = 50, x0 = (W - (4 * w + 3 * gap)) / 2;
      h += `<div class="ab h2" id="${id}-h" style="left:${x0}px;top:120px;">Ogni canale, il suo mondo</div>`;
      s.colonne.forEach(([n, str, chi], j) => {
        const x = x0 + j * (w + gap);
        h += `<div class="card" id="${id}-c${j}" style="left:${x}px;top:250px;width:${w}px;height:470px;">` +
          `<div class="ab lab" style="left:32px;top:34px;font-size:24px;">${esc(n)}</div>` +
          `<div class="ab" id="${id}-st${j}" style="left:32px;top:110px;width:${w - 64}px;height:110px;border-radius:14px;background:${C.fondo2};border:2px solid rgba(185,196,212,0.18);">` +
          icona('database', 44, C.testo, '', 'left:22px;top:33px;') + `<div class="ab txt" style="left:84px;top:34px;font-size:26px;color:${C.avorio};">${esc(str)}</div></div>` +
          `<div class="ab" id="${id}-pe${j}" style="left:32px;top:250px;width:${w - 64}px;height:110px;">` + icona('persona', 56, C.oro, '', 'left:22px;top:26px;') +
          `<div class="ab txt" style="left:96px;top:34px;font-size:26px;">${esc(chi)}</div></div>` +
          `<div class="ab" id="${id}-ok${j}" style="left:32px;top:392px;font-size:26px;color:${C.ok};font-weight:700;">&#10003; scelta sensata</div></div>`;
        h += `<div class="card" id="${id}-pr${j}" style="left:${x + 40}px;top:770px;width:${w - 80}px;height:120px;border-color:${C.ko};">` +
          `<div class="ab lab" style="left:28px;top:18px;font-size:18px;color:${C.ko};">Prezzo</div><div class="ab prezzo" style="left:28px;top:44px;font-size:48px;">${esc(['89,00 €', '79,00 €', '72,00 €', '84,00 €'][j])}</div></div>`;
      });
      entra(`#${id}-h`, sc.start + 0.1);
      for (let j = 0; j < 4; j++) { entra(`#${id}-c${j}`, E(0, 0.1) + j * 0.18, 40); entra(`#${id}-st${j}`, E(1, 0.1) + j * 0.12, 12); entra(`#${id}-pe${j}`, E(1, 0.45) + j * 0.12, 12); }
      for (let j = 0; j < 4; j++) {
        to(`#${id}-c${j}`, { borderColor: C.oro, scale: 1.03, duration: 0.3 }, E(2, j * 0.24));
        to(`#${id}-c${j}`, { borderColor: 'rgba(201,169,98,0.35)', scale: 1, duration: 0.3 }, E(2, j * 0.24 + 0.22));
        pop(`#${id}-ok${j}`, E(3, 0.1) + j * 0.12); tw(`#${id}-pr${j}`, { opacity: 0, y: 60 }, { opacity: 1, y: 0, duration: 0.55, ease: 'power3.out' }, E(4, 0.25) + j * 0.15);
      }
    } else if (s.tipo === 'riconcilia') {
      const cx = W / 2, cy = 470;
      h += `<div class="ab" id="${id}-ring" style="left:${cx - 260}px;top:${cy - 260}px;width:520px;height:520px;border-radius:50%;border:3px dashed ${C.bordo};"></div>`;
      ['Esporta', 'Confronta', 'Correggi', 'Ricomincia'].forEach((p, j) => {
        const a = -Math.PI / 2 + j * Math.PI / 2, x = cx + 260 * Math.cos(a), y = cy + 260 * Math.sin(a);
        h += `<div class="chip" id="${id}-p${j}" style="left:${x - 110}px;top:${y - 30}px;width:220px;text-align:center;background:${C.fondo};">${p}</div>`;
      });
      h += icona('persona', 150, C.avorio, id + '-u', `left:${cx - 75}px;top:${cy - 95}px;`);
      h += icona('frecce', 90, C.oro, id + '-fr', `left:${cx - 45}px;top:${cy + 70}px;`);
      h += `<div class="ab h2" id="${id}-a" style="left:0;width:${W}px;top:820px;text-align:center;font-size:46px;">Non compare in nessun organigramma.</div>`;
      h += `<div class="ab h2" id="${id}-b" style="left:0;width:${W}px;top:890px;text-align:center;font-size:46px;color:${C.oro};">Ma si paga ogni giorno.</div>`;
      pop(`#${id}-u`, E(0, 0.05)); entra(`#${id}-ring`, E(0, 0.15), 0);
      for (let j = 0; j < 4; j++) pop(`#${id}-p${j}`, E(0, 0.35) + j * 0.3);
      tw(`#${id}-fr`, { rotation: 0 }, { rotation: 360 * 3, duration: sc.dur, ease: 'none' }, sc.start);
      tw(`#${id}-ring`, { rotation: 0 }, { rotation: 90, duration: sc.dur, ease: 'none' }, sc.start);
      entra(`#${id}-a`, E(1, 0.05)); entra(`#${id}-b`, E(1, 0.5));
    } else if (s.tipo === 'hub') {
      const src = { x: 330, y: 540 }, ch = [['Sito', 250], ['Marketplace', 540], ['Rivenditori', 830]], cx = 1430;
      let svg = `<svg class="fill" viewBox="0 0 ${W} ${H}">`;
      ch.forEach(([, y], j) => { svg += `<path id="${id}-l${j}" d="M ${src.x + 230} ${src.y} C ${src.x + 600} ${src.y}, ${cx - 450} ${y}, ${cx - 200} ${y}" fill="none" stroke="${C.oro}" stroke-width="4" stroke-dasharray="1200" stroke-dashoffset="1200"/>`; });
      svg += '</svg>';
      h += svg;
      ch.forEach(([, y], j) => { h += `<div class="ab" id="${id}-d${j}" style="left:${src.x + 220}px;top:${src.y - 10}px;width:20px;height:20px;border-radius:50%;background:${C.avorio};box-shadow:0 0 18px ${C.oro};opacity:0;"></div>`; });
      h += `<div class="card" id="${id}-src" style="left:${src.x - 230}px;top:${src.y - 150}px;width:460px;height:300px;border-color:${C.oro};">` +
        icona('scudo', 70, C.oro, '', 'left:36px;top:36px;') + `<div class="ab lab" style="left:126px;top:46px;">Fonte di verità</div>` +
        `<div class="ab txt" style="left:126px;top:82px;font-size:26px;color:${C.avorio};">Gestionale</div>` +
        `<div class="ab prezzo" id="${id}-sp" style="left:36px;top:160px;">84,00 €</div></div>`;
      ch.forEach(([n, y], j) => {
        h += `<div class="card" id="${id}-c${j}" style="left:${cx - 200}px;top:${y - 100}px;width:440px;height:200px;">` +
          `<div class="ab lab" style="left:32px;top:30px;">${n}</div><div class="ab prezzo" id="${id}-p${j}" style="left:32px;top:80px;font-size:56px;">${['89,00 €', '79,00 €', '72,00 €'][j]}</div>` +
          `<div class="ab lab" id="${id}-cp${j}" style="left:290px;top:30px;font-size:18px;color:${C.ko};opacity:0;">copia</div></div>`;
      });
      h += `<div class="ab txt" id="${id}-k" style="left:0;width:${W}px;top:990px;text-align:center;font-size:30px;color:${C.avorio};">Una sola fonte di verità, da cui tutti attingono.</div>`;
      for (let j = 0; j < 3; j++) entra(`#${id}-c${j}`, E(0, 0.15) + j * 0.25, 30);
      pop(`#${id}-src`, E(1, 0.25)); entra(`#${id}-k`, E(1, 0.55));
      for (let j = 0; j < 3; j++) to(`#${id}-l${j}`, { strokeDashoffset: 0, duration: 0.9, ease: 'power2.inOut' }, E(2, 0.2) + j * 0.2);
      to(`#${id}-sp`, { color: C.oro, duration: 0.3 }, E(3, 0));
      for (let j = 0; j < 3; j++) {
        add(`tl.set("#${id}-d${j}", { opacity: 1 }, ${r2(E(3, 0.1) + j * 0.15)}); tl.to("#${id}-d${j}", { opacity: 0, duration: 0.2 }, ${r2(E(3, 0.1) + j * 0.15 + 1.1)});`);
        add(`tl.fromTo("#${id}-d${j}", { x: 0, y: 0 }, { x: ${cx - 200 - (src.x + 230)}, y: ${ch[j][1] - src.y}, duration: 1.2, ease: "power1.inOut" }, ${r2(E(3, 0.1) + j * 0.15)});`);
        add(`tl.set("#${id}-p${j}", { textContent: "84,00 €", color: "${C.ok}" }, ${r2(E(3, 0.1) + j * 0.15 + 1.2)});`);
        tw(`#${id}-c${j}`, { scale: 1 }, { scale: 1.04, duration: 0.18, yoyo: true, repeat: 1 }, E(3, 0.1) + j * 0.15 + 1.2);
      }
      for (let j = 0; j < 3; j++) { to(`#${id}-l${j}`, { opacity: 0.15, duration: 0.5 }, E(4, 0.05)); to(`#${id}-cp${j}`, { opacity: 1, duration: 0.3 }, E(4, 0.15) + j * 0.12); }
      add(`tl.set("#${id}-p1", { textContent: "79,00 €", color: "${C.ko}" }, ${r2(E(4, 0.75))});`);
      tw(`#${id}-c1`, { rotation: 0 }, { rotation: 1.5, duration: 0.1, yoyo: true, repeat: 3 }, E(4, 0.75));
      to(`#${id}-c1`, { borderColor: C.ko, duration: 0.3 }, E(4, 0.75));
    } else if (s.tipo === 'effetti') {
      const w = 500, gap = 60, x0 = (W - (3 * w + 2 * gap)) / 2, top = 280;
      h += `<div class="ab h2" id="${id}-h" style="left:${x0}px;top:110px;width:1700px;font-size:46px;">Dall&#39;interno è allineamento. <span style="color:${C.oro};">Dall&#39;esterno è un messaggio.</span></div>`;
      const pan = (j, t, corpo) => `<div class="card" id="${id}-c${j}" style="left:${x0 + j * (w + gap)}px;top:${top}px;width:${w}px;height:620px;"><div class="ab lab" style="left:36px;top:34px;">${t}</div>${corpo}</div>`;
      h += pan(0, 'Prezzo', `<div class="ab txt" style="left:36px;top:100px;font-size:28px;">Sito</div><div class="ab prezzo" style="left:36px;top:140px;font-size:52px;">89,00 €</div>` +
        `<div class="ab txt" style="left:270px;top:100px;font-size:28px;">Marketplace</div><div class="ab prezzo" style="left:270px;top:140px;font-size:52px;color:${C.ok};">79,00 €</div>` +
        icona('carrello', 90, C.avorio, id + '-cart', 'left:300px;top:240px;') +
        `<div class="ab txt" style="left:36px;top:400px;font-size:26px;">Margine</div><div class="ab" style="left:36px;top:450px;width:428px;height:26px;border-radius:13px;background:rgba(185,196,212,0.15);"><div id="${id}-mg" style="width:100%;height:100%;border-radius:13px;background:${C.oro};transform-origin:0 50%;"></div></div>`);
      h += pan(1, 'Giacenze', icona('pacco', 110, C.avorio, id + '-pk', 'left:195px;top:110px;') + `<div class="ab txt" style="left:0;width:${w}px;text-align:center;top:235px;font-size:28px;color:${C.avorio};">1 pezzo in magazzino</div>` +
        `<div class="chip" id="${id}-o1" style="left:36px;top:320px;font-size:22px;">Ordine dal sito</div><div class="chip" id="${id}-o2" style="left:36px;top:400px;font-size:22px;">Ordine dal marketplace</div>` +
        `<div class="ab" id="${id}-dv" style="left:36px;top:490px;font-size:30px;font-weight:700;color:${C.ko};">Venduto due volte</div>` +
        icona('busta', 54, C.ko, id + '-bu', 'left:400px;top:478px;'));
      h += pan(2, 'Fiducia', icona('orologio', 110, C.avorio, id + '-or', 'left:195px;top:110px;') +
        `<div class="ab txt" style="left:36px;top:260px;width:430px;font-size:28px;">I numeri non tornano: ogni modifica si controlla a mano.</div>` +
        `<div class="ab txt" style="left:36px;top:420px;font-size:26px;">Velocità dei cambi di prezzo</div><div class="ab" style="left:36px;top:470px;width:428px;height:26px;border-radius:13px;background:rgba(185,196,212,0.15);"><div id="${id}-vl" style="width:100%;height:100%;border-radius:13px;background:${C.ok};transform-origin:0 50%;"></div></div>`);
      entra(`#${id}-h`, E(0, 0.05));
      entra(`#${id}-c0`, E(1, 0.05), 40); tw(`#${id}-cart`, { x: -230, opacity: 0 }, { x: 0, opacity: 1, duration: 0.9, ease: 'power2.out' }, E(1, 0.55));
      tw(`#${id}-mg`, { scaleX: 1 }, { scaleX: 0.42, duration: 1.4, ease: 'power2.inOut' }, E(2, 0.1)); to(`#${id}-mg`, { backgroundColor: C.ko, duration: 0.6 }, E(2, 0.4));
      entra(`#${id}-c1`, E(3, 0.05), 40); entra(`#${id}-o1`, E(4, 0.35), 10); entra(`#${id}-o2`, E(4, 0.55), 10); pop(`#${id}-dv`, E(4, 0.85));
      pop(`#${id}-bu`, E(5, 0.25)); to(`#${id}-pk`, { opacity: 0.25, duration: 0.4 }, E(5, 0.6));
      entra(`#${id}-c2`, E(6, 0.05), 40); tw(`#${id}-vl`, { scaleX: 1 }, { scaleX: 0.25, duration: 1.6, ease: 'power2.inOut' }, E(6, 0.55)); to(`#${id}-vl`, { backgroundColor: C.ko, duration: 0.6 }, E(6, 0.7));
      tw(`#${id}-or`, { rotation: 0 }, { rotation: 360, duration: 2.5, ease: 'none' }, E(6, 0.3));
    } else if (s.tipo === 'promo') {
      const gg = ['Gio', 'Ven', 'Sab', 'Dom', 'Lun', 'Mar', 'Mer', 'Gio'], x0 = 380, dx = 185, y1 = 470, y2 = 660;
      h += `<div class="ab occ" id="${id}-o" style="left:160px;top:120px;">Esempio ipotetico</div>`;
      h += `<div class="ab h2" id="${id}-h" style="left:160px;top:160px;">Promozione di fine stagione &middot; <span style="color:${C.oro};">-30%</span></div>`;
      gg.forEach((g, j) => { h += `<div class="ab lab" id="${id}-g${j}" style="left:${x0 + j * dx}px;width:${dx}px;text-align:center;top:350px;color:${j === 4 ? C.avorio : C.tenue};">${g}</div>`; });
      [['Sito', y1], ['Marketplace', y2]].forEach(([n, y], j) => {
        h += `<div class="ab lab" id="${id}-n${j}" style="left:160px;top:${y + 30}px;color:${C.avorio};">${n}</div>`;
        h += `<div class="ab" id="${id}-base${j}" style="left:${x0}px;top:${y}px;width:${dx * 8}px;height:100px;border-radius:14px;background:${C.carta};"></div>`;
        h += `<div class="ab" id="${id}-b${j}" style="left:${x0}px;top:${y}px;width:${dx * 4.5}px;height:100px;border-radius:14px;background:${C.oro};transform-origin:0 50%;opacity:0.9;"></div>`;
      });
      h += `<div class="ab" id="${id}-ex" style="left:${x0 + dx * 4.5}px;top:${y2}px;width:${dx * 3.5}px;height:100px;border-radius:0 14px 14px 0;background:${C.ko};transform-origin:0 50%;"></div>`;
      h += `<div class="ab" id="${id}-fine" style="left:${x0 + dx * 4.5 - 2}px;top:390px;width:4px;height:420px;background:${C.avorio};transform-origin:50% 0;"></div>`;
      h += `<div class="ab lab" id="${id}-ft" style="left:${x0 + dx * 4.5 + 16}px;top:395px;font-size:20px;color:${C.avorio};">Fine promozione</div>`;
      h += `<div class="ab" id="${id}-pp" style="left:${x0 + dx * 4.5 + 20}px;top:${y1 + 30}px;font-size:28px;font-weight:700;color:${C.ok};">&#10003; prezzo pieno, in automatico</div>`;
      h += `<div class="chip" id="${id}-fe" style="left:${x0 + dx * 4.5 + 20}px;top:${y2 + 125}px;border-color:${C.ko};color:${C.ko};">A mano &middot; in ferie</div>`;
      for (let k = 0; k < 6; k++) h += icona('carrello', 46, C.avorio, `${id}-or${k}`, `left:${x0 + dx * 4.7 + k * 100}px;top:${y2 + 27}px;`);
      h += `<div class="card" id="${id}-reg" style="left:${W / 2 - 330}px;top:870px;width:660px;height:120px;border-color:${C.oro};">` +
        icona('scudo', 56, C.oro, '', 'left:30px;top:30px;') + `<div class="ab txt" style="left:110px;top:36px;font-size:30px;color:${C.avorio};">Una regola sola: inizio e fine</div></div>`;
      entra(`#${id}-o`, E(0, 0.05), 10); entra(`#${id}-h`, E(1, 0.1));
      gg.forEach((g, j) => entra(`#${id}-g${j}`, E(1, 0.3) + j * 0.05, 10));
      for (let j = 0; j < 2; j++) { entra(`#${id}-n${j}`, E(2, 0.0) + j * 0.5, 0); entra(`#${id}-base${j}`, E(2, 0.0) + j * 0.5, 0); tw(`#${id}-b${j}`, { scaleX: 0 }, { scaleX: 1, duration: 1.0, ease: 'power2.out' }, E(2, 0.1) + j * 0.5); }
      tw(`#${id}-fine`, { scaleY: 0 }, { scaleY: 1, duration: 0.6, ease: 'power2.out' }, E(3, 0.2)); entra(`#${id}-ft`, E(3, 0.4), 6);
      entra(`#${id}-pp`, E(4, 0.1), 10);
      tw(`#${id}-ex`, { scaleX: 0 }, { scaleX: 1, duration: 1.4, ease: 'power1.out' }, E(4, 0.5)); pop(`#${id}-fe`, E(4, 0.7));
      for (let k = 0; k < 6; k++) pop(`#${id}-or${k}`, E(5, 0.35) + k * 0.22);
      pop(`#${id}-reg`, E(6, 0.45)); to(`#${id}-ex`, { opacity: 0.35, duration: 0.6 }, E(6, 0.5));
    } else if (s.tipo === 'domande') {
      h += `<div class="ab occ" id="${id}-o" style="left:160px;top:140px;">Da dove partiamo</div>`;
      ['Prezzo', 'Giacenza', 'Cliente', 'Ordine'].forEach((d, j) => { h += `<div class="chip" id="${id}-d${j}" style="left:${160 + j * 250}px;top:200px;">${d}</div>`; });
      [['1', 'Dove nasce?'], ['2', 'Chi ha l&#39;ultima parola?']].forEach(([n, q], j) => {
        h += `<div class="card" id="${id}-q${j}" style="left:160px;top:${340 + j * 230}px;width:1600px;height:190px;">` +
          `<div class="ab tit" style="left:50px;top:40px;font-size:110px;color:${C.oro};">${n}</div><div class="ab h2" style="left:170px;top:62px;font-size:62px;">${q}</div></div>`;
      });
      h += `<div class="ab txt" id="${id}-z" style="left:160px;top:860px;font-size:34px;">Domande semplici. <span style="color:${C.avorio};">Risposte, raramente.</span></div>`;
      entra(`#${id}-o`, E(0, 0.1), 10);
      for (let j = 0; j < 4; j++) pop(`#${id}-d${j}`, E(1, 0.25 + j * 0.1));
      tw(`#${id}-q0`, { opacity: 0, x: -60 }, { opacity: 1, x: 0, duration: 0.6, ease: 'power3.out' }, E(2, 0));
      tw(`#${id}-q1`, { opacity: 0, x: -60 }, { opacity: 1, x: 0, duration: 0.6, ease: 'power3.out' }, E(3, 0));
      to(`#${id}-q0`, { opacity: 0.55, duration: 0.4 }, E(3, 0)); to(`#${id}-q0`, { opacity: 1, duration: 0.4 }, E(4, 0));
      entra(`#${id}-z`, E(4, 0.15));
    } else if (s.tipo === 'tabella') {
      h += `<div class="ab occ" id="${id}-o" style="left:110px;top:90px;">L&#39;esercizio</div>`;
      h += `<table class="tb" id="${id}-tb" style="left:100px;top:150px;width:1720px;"><tr><th style="width:190px;"></th>` + s.colonne.map((c, k) => `<th id="${id}-h${k}">${esc(c)}</th>`).join('') + '</tr>' +
        s.righe.map((r, j) => `<tr><td class="rl" id="${id}-r${j}">${esc(r[0])}</td>` + r.slice(1).map((c, k) => `<td id="${id}-x${j}-${k}"><span id="${id}-v${j}-${k}">${esc(c)}</span></td>`).join('') + '</tr>').join('') + '</table>';
      h += `<div class="ab h2" id="${id}-z" style="left:0;width:${W}px;top:780px;text-align:center;font-size:44px;">Cella vuota nella regola = <span style="color:${C.ko};">decide chi se ne accorge per primo</span></div>`;
      entra(`#${id}-o`, E(0, 0.05), 10); entra(`#${id}-tb`, E(0, 0.3), 20);
      add(`tl.set("#${id}-tb td:not(.rl), #${id}-tb th", { opacity: 0 }, ${r2(sc.start)});`);
      add(`tl.set("#${id}-tb td.rl", { opacity: 0 }, ${r2(sc.start)});`);
      s.righe.forEach((r, j) => entra(`#${id}-r${j}`, E(1, 0.2) + j * 0.15, 0));
      s.colonne.forEach((c, k) => entra(`#${id}-h${k}`, E(2, 0.22 + k * 0.15), 8));
      s.righe.forEach((r, j) => r.slice(1).forEach((c, k) => { add(`tl.to("#${id}-x${j}-${k}", { opacity: 1, duration: 0.3 }, ${r2(E(2, 0.9) + (j * 5 + k) * 0.02)});`); add(`tl.set("#${id}-v${j}-${k}", { opacity: 0 }, ${r2(sc.start)});`); }));
      let n = 0;
      s.righe.forEach((r, j) => r.slice(1).forEach((c, k) => { if (c) { to(`#${id}-v${j}-${k}`, { opacity: 1, duration: 0.25 }, E(3, 0.05) + (n++) * 0.09); } }));
      s.righe.forEach((r, j) => r.slice(1).forEach((c, k) => { if (!c) { to(`#${id}-x${j}-${k}`, { borderColor: C.ko, duration: 0.3 }, E(4, 0.15) + (j + k) * 0.06); } }));
      s.righe.forEach((r, j) => { if (!r[5]) tw(`#${id}-x${j}-4`, { backgroundColor: C.carta }, { backgroundColor: 'rgba(224,122,107,0.28)', duration: 0.4, yoyo: true, repeat: 3 }, E(5, 0.1) + j * 0.1); });
      entra(`#${id}-z`, E(5, 0.35));
    } else if (s.tipo === 'errori') {
      h += `<div class="ab h2" id="${id}-h" style="left:160px;top:120px;">Tre errori comuni</div>`;
      s.voci.forEach(([t, d], j) => {
        h += `<div class="card" id="${id}-c${j}" style="left:160px;top:${270 + j * 235}px;width:1600px;height:200px;">` +
          `<div class="ab tit" style="left:44px;top:46px;font-size:100px;color:${C.oro};">${j + 1}</div>` +
          `<div class="ab h2" style="left:150px;top:40px;font-size:46px;">${esc(t)}</div><div class="ab txt" style="left:152px;top:110px;font-size:30px;width:1400px;">${esc(d)}</div></div>`;
      });
      entra(`#${id}-h`, E(0, 0.05));
      for (let j = 0; j < 3; j++) {
        tw(`#${id}-c${j}`, { opacity: 0, x: -60 }, { opacity: 1, x: 0, duration: 0.6, ease: 'power3.out' }, E(j + 1, 0));
        to(`#${id}-c${j}`, { borderColor: C.oro, duration: 0.3 }, E(j + 1, 0));
        if (j) to(`#${id}-c${j - 1}`, { opacity: 0.45, borderColor: 'rgba(201,169,98,0.35)', duration: 0.4 }, E(j + 1, 0));
      }
    } else if (s.tipo === 'finale') {
      const fin = sc.start + sc.dur;
      h += `<img id="${id}-logo" class="ab" src="assets/logo.png" style="left:${W / 2 - 230}px;top:220px;width:460px;">`;
      h += `<div class="ab h2" id="${id}-a" style="left:0;width:${W}px;top:470px;text-align:center;font-size:58px;">Facciamo l&#39;esercizio insieme.</div>`;
      h += `<div class="chip" id="${id}-u" style="left:${W / 2 - 260}px;width:520px;text-align:center;top:600px;background:${C.oro};color:${C.fondo};font-size:32px;">${esc(cop.url)}</div>`;
      h += `<div class="fill" id="${id}-v" style="background:${C.avorio};opacity:0;"></div><img id="${id}-cu" class="ab" src="assets/cuore.png" style="left:${W / 2 - 150}px;top:${H / 2 - 170}px;width:300px;opacity:0;">`;
      entra(`#${id}-logo`, E(0, 0.05), 20); entra(`#${id}-a`, E(0, 0.3)); pop(`#${id}-u`, E(1, 0.2));
      const c0 = fin - 4.0;
      to(`#${id}-v`, { opacity: 1, duration: 0.7, ease: 'power1.inOut' }, c0);
      tw(`#${id}-cu`, { opacity: 0, scale: 0.9 }, { opacity: 1, scale: 1, duration: 0.5, ease: 'power2.out' }, c0 + 0.5);
      [c0 + 1.3, c0 + 2.3].forEach(t => { to(`#${id}-cu`, { scale: 1.12, duration: 0.09 }, t); to(`#${id}-cu`, { scale: 1, duration: 0.14 }, t + 0.09); to(`#${id}-cu`, { scale: 1.07, duration: 0.08 }, t + 0.26); to(`#${id}-cu`, { scale: 1, duration: 0.16 }, t + 0.34); });
      to(`#${id}-cu`, { opacity: 0, duration: 0.6 }, fin - 0.7);
    }
    const dur = sc.dur + (i < cop.scene.length - 1 ? sovra : 0);
    el.push(`<div id="${id}" class="clip sc" data-start="${r2(sc.start)}" data-duration="${r2(dur)}" data-track-index="${1 + (i % 2)}" style="z-index:${2 + i};">${h}</div>`);
    tw('#' + id, { opacity: 0 }, { opacity: 1, duration: i ? 0.5 : 0.8, ease: 'power1.out' }, sc.start);
    if (i < cop.scene.length - 1) to('#' + id, { opacity: 0, duration: sovra, ease: 'power1.in' }, sc.start + dur - sovra);
    // etichetta del capitolo in alto a sinistra durante le scene (non sulle schede dei capitoli, non nell introduzione)
    if (capitolo && s.tipo !== 'capitolo' && s.tipo !== 'finale')
      el.push(`<div id="${id}-cap" class="clip ab occ" data-start="${r2(sc.start)}" data-duration="${r2(sc.dur)}" data-track-index="5" style="left:60px;top:40px;font-size:20px;z-index:90;color:${C.tenue};">` +
        `<span style="color:${C.oro};">${String(capitolo.numero).padStart(2, '0')}</span> &middot; ${esc(capitolo.titolo)}</div>`);
  });

  // barra di avanzamento con i segni dei capitoli e logo piccolo (non sul finale)
  const finale = T.scene[T.scene.length - 1].start;
  let barra = `<div id="barra" class="clip ab" data-start="0" data-duration="${r2(finale)}" data-track-index="6" style="left:60px;top:${H - 34}px;width:${W - 120}px;height:4px;border-radius:2px;background:rgba(201,169,98,0.18);z-index:91;">` +
    `<div id="barra-i" style="width:100%;height:100%;border-radius:2px;background:${C.oro};transform-origin:0 50%;"></div>`;
  capitoli.slice(1).forEach(c => { barra += `<div class="ab" style="left:${(c.t / T.dur) * (W - 120) - 2}px;top:-5px;width:4px;height:14px;background:${C.avorio};opacity:0.6;"></div>`; });
  el.push(barra + '</div>');
  tw('#barra-i', { scaleX: 0 }, { scaleX: finale / T.dur, duration: finale, ease: 'none' }, 0);
  el.push(`<img id="logo-p" class="clip ab" src="assets/logo.png" data-start="0" data-duration="${r2(finale)}" data-track-index="7" style="left:${W - 250}px;top:${H - 92}px;width:180px;opacity:0.55;z-index:92;">`);

  scrivi(dir, el, tl, T.dur);
  // capitoli per la descrizione di YouTube (0:00 per primo, almeno 10 s ciascuno) e sottotitoli dalle frasi del copione
  const mmss = t => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`;
  fs.writeFileSync(path.join(dir, 'capitoli.txt'), capitoli.map(c => `${mmss(c.t)} ${c.titolo}`).join('\n') + '\n');
  const tutte = [].concat(...cop.scene.map(s => s.frasi || []));
  const ts = t => { const ms = Math.round(t * 1000); return `${String(Math.floor(ms / 3600000)).padStart(2, '0')}:${String(Math.floor(ms / 60000) % 60).padStart(2, '0')}:${String(Math.floor(ms / 1000) % 60).padStart(2, '0')},${String(ms % 1000).padStart(3, '0')}`; };
  fs.writeFileSync(path.join(dir, 'sottotitoli.srt'), T.frasi.map((f, k) => `${k + 1}\n${ts(f.start)} --> ${ts(f.start + f.dur)}\n${tutte[k]}\n`).join('\n'));
  console.log('progetto', dir, r2(T.dur) + ' s', cop.scene.length + ' scene', capitoli.length + ' capitoli');
}

function scrivi(dir, el, tl, dur) {
  const html = `<!doctype html>
<html lang="it">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=${W}, height=${H}">
<script src="assets/gsap.min.js"></script>
<style>${css()}</style>
</head>
<body>
<div id="root" data-composition-id="main" data-start="0" data-duration="${r2(dur)}" data-width="${W}" data-height="${H}" data-fps="${FPS}">
${el.join('\n')}
</div>
<script>
var tl = gsap.timeline({ paused: true });
${tl.join('\n')}
window.__timelines = window.__timelines || {};
window.__timelines["main"] = tl;
tl.seek(0);
</script>
</body>
</html>
`;
  fs.writeFileSync(path.join(dir, 'index.html'), html, 'utf8');
  fs.writeFileSync(path.join(dir, 'package.json'), JSON.stringify({ name: 'kore77-tutorial', private: true, type: 'module' }, null, 2));
}

/** Miniatura 1280x720: titolo grande, i quattro prezzi in conflitto, marchio. Un secondo di video, se ne prende il fotogramma a 0,5 s. */
function miniatura(cop, dir) {
  const el = [];
  let h = `<div class="fill" style="background:${C.fondo};"></div><div class="fill griglia"></div><div class="glow" style="left:-300px;top:-700px;"></div>`;
  h += `<div class="ab occ" style="left:70px;top:70px;font-size:22px;">Mini-tutorial &middot; Dati</div>`;
  h += `<div class="ab tit" style="left:66px;top:115px;width:760px;font-size:84px;">4 canali<br>4 prezzi</div>`;
  h += `<div class="ab tit" style="left:70px;top:330px;width:700px;font-size:44px;color:${C.oro};">Chi ha l&#39;ultima parola?</div>`;
  ['89,00 €', '79,00 €', '72,00 €', '84,00 €'].forEach((p, j) => {
    h += `<div class="card" style="left:${840 + (j % 2) * 210}px;top:${110 + Math.floor(j / 2) * 200}px;width:190px;height:170px;border-color:${j === 1 ? C.ko : C.bordo};transform:rotate(${[-3, 2, 2, -2][j]}deg);">` +
      `<div class="ab lab" style="left:20px;top:22px;font-size:15px;">${['Sito', 'Marketplace', 'Rivenditori', 'Gestionale'][j]}</div><div class="ab prezzo" style="left:20px;top:70px;font-size:38px;color:${j === 1 ? C.ko : C.avorio};">${p}</div></div>`;
  });
  h += `<img class="ab" src="assets/logo.png" style="left:70px;top:600px;width:220px;">`;
  el.push(`<div class="clip sc" data-start="0" data-duration="1" data-track-index="1">${h}</div>`);
  scrivi(dir, el, [], 1);
  console.log('miniatura', dir);
}

main();
