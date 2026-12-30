/**
 * Clip dell'avatar nel montaggio dei video lunghi: tipo a sé, con limiti suoi (limiti.json). Le riprese vere restano in lungo/veri.js con la loro
 * regola, e un avatar non può prendere il loro posto né passare per una di loro. Un dubbio su una clip la toglie: il video esce con la sola voce.
 *   node avatar/nel-video.js metti <copione> <tempi> <avatar.json> <clip/> <frasi/> [regia]   aggiunge avatar: [{ n, id, sha256 }] a tempi.json e scrive avatar-scelta.json
 *   node avatar/nel-video.js immagini <muto.mp4> <copione> <tempi> <clip/>                      nel video finito le labbra stanno al loro istante: uscita 1 se no
 *   node avatar/nel-video.js togli <tempi> <avatar-scelta.json> <motivo>                        toglie le clip già messe: il video si rimonta con la sola voce
 *   node avatar/nel-video.js nota <misura.json> <avatar-scelta.json>                            campo avatar di misura.json, per K-Hub
 */
'use strict';
const fs = require('fs'), path = require('path'), crypto = require('crypto');
const VE = require('../lungo/veri.js'), LIMITI = require('./limiti.json'), { CLIP } = require('./dati.js');
const SCARTO = 0.12, ETICHETTA = /\bAI\b/, DI_CHE = /\b(volto|immagine|avatar)\b/i, sha = f => crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex'), jl = f => JSON.parse(fs.readFileSync(f, 'utf8'));
/** Dal lancio: { clip: [{ frase da 1, id }], no: { id: motivo } }, o null se non chiesto. Mai un errore: senza le condizioni si resta alla voce. */
const SOLA = 'resterebbe una sola apparizione';
function chiesti(dati, frasi, privata) {
  const a = dati && dati.avatar; if (a == null) return null; const o = { clip: [], no: {} }, l = Array.isArray(a.clip) ? a.clip : [], fuori = (c, m) => { o.no[CLIP.test(String(c && c.id)) ? c.id : '?'] = m; };
  const tutti = !privata ? 'serve la consegna privata' : a.etichetta_ai !== true ? 'manca etichetta_ai' : !ETICHETTA.test(String(dati.scritta_ai || '')) || !DI_CHE.test(String(dati.scritta_ai || '')) ? 'la scritta nel video deve dire che il volto è generato con AI' : '';
  const visti = {};
  l.forEach(c => {
    if (tutti) return fuori(c, tutti);
    if (!c || !CLIP.test(String(c.id)) || !Number.isInteger(c.frase) || c.frase < 1 || c.frase > frasi) return fuori(c, 'dati non validi');
    if (visti[c.id] || visti['n' + c.frase]) return fuori(c, 'ripetuta');
    if (o.clip.length >= LIMITI.perVideo) return fuori(c, `più di ${LIMITI.perVideo} in un video`);
    visti[c.id] = visti['n' + c.frase] = true; o.clip.push({ frase: c.frase, id: c.id });
  });
  return o;
}
function difetto(m) { return !m ? 'clip assente o non leggibile' : m.w !== LIMITI.lato || m.h !== LIMITI.lato ? `clip di ${m.w}x${m.h}, serve ${LIMITI.lato}x${LIMITI.lato}` : m.d > LIMITI.secondi + 0.05 ? `clip di ${m.d.toFixed(1)} s, il massimo è ${LIMITI.secondi}` : m.sfasa > 0.04 ? 'immagine e suono della clip non partono insieme' : ''; }
/** Clip da disegnare, dai tempi già controllati: { n, scena, f, e: { id, testo }, file, d, avatar: true }. Si ricontrolla l'impronta. */
function scegli(cop, T, cartella) {
  const out = []; let nf = 0; const vere = new Set((T.veri || []).map(x => x.n)), per = {}; (Array.isArray(T.avatar) ? T.avatar : []).forEach(x => { per[x.n] = x; });
  cop.scene.forEach((s, i) => (s.frasi || []).forEach(t => { const n = ++nf, x = per[n]; if (!x || vere.has(n) || !CLIP.test(String(x.id))) return; const file = path.join(cartella, x.id + '.mp4'); if (!fs.existsSync(file) || sha(file) !== x.sha256) return; out.push({ n, scena: i + 1, f: T.frasi[n - 1], e: { id: x.id, testo: t }, file, d: Math.min(T.frasi[n - 1].dur, LIMITI.secondi), avatar: true }); }));
  return out;
}
function metti(cop, T, av, cartella, frasi, regia) {
  const { sincronia } = require('../lungo/estratti.js'), no = Object.assign({}, av.no), si = [], vere = new Set((T.veri || []).map(x => x.n));
  av.clip.forEach(c => {
    const file = path.join(cartella, c.id + '.mp4'), wav = path.join(frasi, `f-${c.frase - 1}.wav`), f = T.frasi[c.frase - 1], via = m => { no[c.id] = m; };
    if (cop.palco || cop.colonna) return via('questo tipo di montaggio non ha il cerchio');
    if (!f || vere.has(c.frase)) return via(f ? 'in quella frase c è già una ripresa vera' : 'frase inesistente');
    const m = fs.existsSync(file) ? VE.leggi(file) : null, d = difetto(m); if (d) return via(d);
    if (Math.abs(m.d - f.dur) > SCARTO) return via(`clip di ${m.d.toFixed(2)} s per una frase di ${f.dur.toFixed(2)} s: la voce è cambiata`);
    let s = 'voce del video assente'; try { if (fs.existsSync(wav)) s = sincronia(wav, file, 0); } catch (e) { s = 'voce non leggibile'; } if (s) return via('la voce del video non è quella della clip: ' + s);
    const x = { n: c.frase, id: c.id, sha256: sha(file) };
    if (regia) { let ko; try { ko = require('../lungo/pezzi.js').colloca(regia, cop, Object.assign({}, T, { avatar: si.concat(x) })).ko; } catch (e) { ko = ['regia non leggibile']; } if (ko.length) return via('una ripresa della regia copre quella frase'); }
    si.push(x);
  });
  if (av.clip.length > 1 && si.length === 1) { no[si[0].id] = SOLA; si.pop(); }   // chieste in più punti: più apparizioni o nessuna
  return { messi: si, no };
}
module.exports = { chiesti, scegli, metti, difetto };
if (require.main === module) {
  const [c, ...a] = process.argv.slice(2), js = (f, x) => fs.writeFileSync(f, JSON.stringify(x, null, 1));
  if (c === 'metti') {
    const T = jl(a[1]), r = metti(jl(a[0]), T, jl(a[2]), a[3], a[4], a[5] && fs.existsSync(a[5]) ? jl(a[5]) : null); delete T.avatar; if (r.messi.length) T.avatar = r.messi; js(a[1], T);
    js('avatar-scelta.json', { messi: r.messi.map(x => x.id), motivi: Object.keys(r.no).map(k => `${k}: ${r.no[k]}`) }); console.log('avatar: ' + (r.messi.map(x => `${x.id} alla frase ${x.n}`).join(', ') || 'nessuno') + Object.keys(r.no).map(k => `; ${k} resta la voce, ${r.no[k]}`).join(''));
  } else if (c === 'immagini') {
    const T = jl(a[2]), { immagine } = require('../lungo/estratti.js'), l = scegli(jl(a[1]), T, a[3]); let ko = l.length !== (T.avatar || []).length; const no = [], tutte = ko;
    l.forEach(x => { const m = immagine(a[0], x.file, x.f.start, x.d, VE.confronto(VE.AVATAR)); console.log(`frase ${x.n}: avatar, ${m || 'immagine al suo posto'}`); if (m) { ko = true; no.push(x.e.id); } }); if (ko && a[4]) js(a[4], tutte ? [] : no); process.exit(ko ? 1 : 0);
  } else if (c === 'togli') {
    // con l elenco delle clip sbagliate si tolgono solo quelle; senza elenco, o vuoto, tutte
    const T = jl(a[0]), s = jl(a[1]), no = a[3] && fs.existsSync(a[3]) ? jl(a[3]) : [], via = k => !no.length || no.includes(k), resta0 = (T.avatar || []).filter(x => !via(x.id)), sola = resta0.length === 1 && s.messi.length > 1 ? resta0[0].id : '', resta = sola ? [] : resta0;
    delete T.avatar; if (resta.length) T.avatar = resta; js(a[0], T); js(a[1], { messi: resta.map(x => x.id), motivi: s.messi.filter(via).map(k => `${k}: tolto, ${a[2]}`).concat(sola ? `${sola}: ${SOLA}` : [], s.motivi) }); console.log(`avatar tolto, ${a[2]}: ` + (resta.length ? `si rimonta con le altre ${resta.length}` : 'si rimonta con la sola voce'));
  } else if (c === 'nota') { if (fs.existsSync(a[0]) && fs.existsSync(a[1])) { const m = jl(a[0]), s = jl(a[1]); m.avatar = { messi: s.messi, motivi: s.motivi.slice(0, 10), etichetta_ai: s.messi.length > 0 }; js(a[0], m); } }
  else { console.error('uso: metti | immagini | togli | nota'); process.exit(2); }
}
