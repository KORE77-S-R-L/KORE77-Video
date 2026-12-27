/**
 * Personaggio disegnato nei video lunghi (27/12): dice con la voce ricreata le frasi scelte da K-Hub, nel cerchio delle riprese vere. SPENTO finche
 * K-Hub non manda il campo:   personaggio: [ { frase: indice in scena.frasi } ]
 * I filmati muti li fa lungo/personaggio/gira.js nello stesso lavoro, in personaggio/p<n>.mp4 con personaggio.json. Regole di Dino e audit:
 *  - mai accanto a una ripresa vera: fra i due almeno una scena intera, se no resta la scena senza personaggio;
 *  - se manca qualcosa o i tempi non tornano il video esce lo stesso, senza personaggio, e il motivo va in ripieghi.json per K-Hub;
 *  - nel cerchio niente nome e niente fonte.
 */
'use strict';
const fs = require('fs'), path = require('path'), crypto = require('crypto');
const VE = require('./veri.js');
const SCARTO = 0.05;   // secondi fra il filmato e le frasi nel mix: oltre, la bocca non segue la voce

/** { ok: [{ n, scena, frasi, f: { start }, d, file }], ripieghi }. veri = le riprese vere gia scelte, mostra = { indice di scena: immagini della libreria }. */
function scegli(cop, T, cartella, veri, mostra) {
  const ok = [], ripieghi = [], chiesto = [], reali = new Set((veri || []).map(x => x.scena)); let nf = 0, dati = null;
  cop.scene.forEach((s, i) => { const base = nf, tot = (s.frasi || []).length; nf += tot; if (!Array.isArray(s.personaggio) || !s.personaggio.length) return; chiesto.push({ scena: i + 1, frasi: [...new Set(s.personaggio.map(x => Number(x && x.frase)))].filter(k => Number.isInteger(k) && k >= 0 && k < tot).map(k => base + k + 1), brutte: s.personaggio.some(x => !(Number.isInteger(Number(x && x.frase)) && x.frase !== null && Number(x.frase) >= 0 && Number(x.frase) < tot)) }); });
  if (!chiesto.length) return { ok, ripieghi };
  try { dati = JSON.parse(fs.readFileSync(path.join(cartella, 'personaggio.json'), 'utf8')); } catch (e) { dati = null; }
  for (const c of chiesto) {
    const no = motivo => ripieghi.push({ scena: c.scena, tipo: 'personaggio', motivo });
    if (c.brutte || !c.frasi.length) { no('dati delle frasi non validi'); continue; }
    if ([c.scena - 1, c.scena, c.scena + 1].some(x => reali.has(x))) { no('accanto a una ripresa vera di Dino'); continue; }
    if (!(mostra || {})[c.scena - 1]) { no('scena senza immagini della libreria: il cerchio coprirebbe il disegno'); continue; }
    if (!dati || !Array.isArray(dati.fatti)) { no('filmati assenti'); continue; }
    const presi = [], persi = new Set(c.frasi);
    for (const x of dati.fatti) {
      if (!x || !Array.isArray(x.frasi) || !x.frasi.length || !x.frasi.every((n, k) => c.frasi.includes(n) && n === x.frasi[0] + k)) continue;
      const a = T.frasi[x.frasi[0] - 1], z = T.frasi[x.frasi[x.frasi.length - 1] - 1], file = path.join(cartella, `p${x.frasi[0]}.mp4`), dur = z.start + z.dur - a.start;
      if (!fs.existsSync(file) || crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex') !== x.sha256 || Math.abs(x.dur - dur) > SCARTO) continue;
      x.frasi.forEach(n => persi.delete(n)); presi.push({ n: x.frasi[0], scena: c.scena, frasi: x.frasi, f: { start: a.start }, d: Math.min(x.dur, dur), file });
    }
    // tutte le frasi chieste nella scena o nessuna: il personaggio non sparisce a meta di un discorso
    if (persi.size) { const m = (dati.no || []).find(y => y.scena === c.scena); no(m ? String(m.motivo).slice(0, 120) : `frase ${[...persi][0]} senza filmato valido`); } else ok.push(...presi);
  }
  return { ok, ripieghi };
}
/** Il cerchio: stessa misura, stesso posto e stesso bordo delle riprese vere, entra con la frase e resta fino all ultima del tratto. */
function disegna(x, { el, tl, assets }) {
  const r2 = v => Math.round(v * 100) / 100, Q = VE.CERCHIO, id = 'pd' + x.n, t = r2(x.f.start), tempi = `data-start="${t}" data-duration="${r2(x.d)}"`;
  fs.copyFileSync(x.file, path.join(assets, id + '.mp4'));
  el.push(`<div id="${id}-c" class="clip" ${tempi} data-track-index="44" style="position:absolute;left:${Q.x - Q.bordo}px;top:${Q.y - Q.bordo}px;width:${Q.d + 2 * Q.bordo}px;height:${Q.d + 2 * Q.bordo}px;border-radius:50%;background:linear-gradient(135deg, #384a51 50%, #cbab62 50%);box-shadow:0 5px 18px rgba(20,30,36,.3);z-index:99;"></div>`);
  el.push(`<video id="${id}-v" class="clip" src="assets/${id}.mp4" muted playsinline ${tempi} data-media-start="0" data-track-index="43" style="position:absolute;left:${Q.x}px;top:${Q.y}px;width:${Q.d}px;height:${Q.d}px;object-fit:cover;clip-path:circle(${Q.d / 2}px at 50% 50%);z-index:100;"></video>`);
  tl.push(`tl.fromTo(["#${id}-c", "#${id}-v"], { opacity: 0 }, { opacity: 1, duration: 0.2, ease: "power2.out" }, ${t});`);
}
/** Dopo il montaggio: scelta.json dice se nel video c e il personaggio, letto dai file davvero montati. blocco.js ferma ogni uscita in chiaro. */
function segna(prog, scelta) { const j = JSON.parse(fs.readFileSync(scelta, 'utf8')); j.personaggio = fs.readdirSync(path.join(prog, 'assets')).some(f => /^pd\d+\.mp4$/.test(f)); fs.writeFileSync(scelta, JSON.stringify(j)); return j.personaggio; }
module.exports = { scegli, disegna, segna, SCARTO };
if (require.main === module) { const [c, a, b] = process.argv.slice(2); if (c !== 'segna' || !a || !b) { console.log('uso: personaggio.js segna <progetto> <scelta.json>'); process.exit(2); } console.log('personaggio nel video: ' + (segna(a, b) ? 'si' : 'no')); }
