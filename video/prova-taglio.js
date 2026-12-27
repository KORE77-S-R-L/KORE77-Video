/**
 * Prova del taglio veloce (video/taglio.js): node video/prova-taglio.js. Ogni scena, con i testi dell esempio, i piu lunghi e le opzioni, in ogni posto dei tre
 * punti, nel reel standard e breve con i tagli di tutte le musiche, a fondo unico e a fondi pieni:
 * - chi esce in corsa e fermo da almeno 1 secondo pieno quando comincia a muoversi; chi arriva ha titolo, testo e la struttura della scena gia a schermo;
 * - i testi che spariscono a meta scena si leggono almeno 1 secondo, contato da quando la corsa e finita;
 * - il taglio c e solo fra i punti: due per reel, mai dalla copertina ne verso la chiusura, e senza mostra.passaggio non resta traccia;
 * - le due meta hanno la stessa velocita al taglio.
 */
'use strict';
const fs = require('fs'), os = require('os'), path = require('path'), M = require('./scene'), H = require('./hf-reel.js'), T = require('./taglio.js'), storia = require('./storia.js'), tipi = require('./scene/catalogo.json').tipi, { VARIANTI, dati } = require('./prova-dati.js');
const mus = path.join(__dirname, 'musica'), r = { x: 72, y: 470, w: 888, h: 680 }, risorse = path.join(__dirname, '../tutorial/assets');
let n = 0, ko = 0; const male = x => { ko++; console.log('KO  ' + x); }, vero = (x, chi) => { n++; if (!x) male(chi); };
const mosse = tl => { const l = []; new Function('tl', tl.join('\n'))({ to: (e, al, t) => l.push([e, t, al]), fromTo: (e, da, al, t) => l.push([e, t, al, da]), set: (e, al, t) => l.push([e, t, Object.assign({ duration: 0 }, al)]) }); return l; };
const ferma = l => Math.max(...l.filter(m => m[3] || m[2].scale === undefined).map(m => m[1] + (m[2].duration === undefined ? 0.5 : m[2].duration)));

// velocita al taglio: 3 x spazio / durata per power2 (cubica), uguale entro il 2%
{ const l = mosse(T.esce('p', 4).concat(T.entra('p', 4))).filter(m => m[0] === '.p-cor' && m[2].x !== undefined), v = [3 * 560 / T.USCITA, 3 * l[1][3].x / T.ENTRATA];
  vero(l[0][2].x === -560 && l[0][2].ease === 'power2.in' && l[1][2].ease === 'power2.out' && Math.abs(v[0] / v[1] - 1) < 0.02, 'velocita diverse al taglio: ' + v);
  const manca = 1 - T.FERMO / T.ENTRATA; vero(l[1][3].x * manca ** 3 < 2 && 34 * manca ** 2 < 0.6, 'a FERMO chi arriva si muove ancora'); }

const brani = [null].concat(fs.readdirSync(mus).filter(f => /\.json$/.test(f)).map(f => JSON.parse(fs.readFileSync(path.join(mus, f), 'utf8'))).filter(m => m.bpm)), durate = {};
['standard', 'breve'].forEach(d => { durate[d] = [...new Set(brani.map(m => { H.ritmo(m, d, 0); return H.R.PUNTO; }))]; });
// la copertina e un fotogramma del primo punto: deve cadere almeno 0,2 secondi prima che il punto esca in corsa
['standard', 'breve'].forEach(d => brani.forEach(m => { H.ritmo(m, d, 0); const resta = H.R.COP + H.R.PUNTO - T.USCITA - H.copertinaMs(true) / 1000; vero(resta >= 0.2, 'copertina ' + d + ' ' + (m ? m.bpm : 'senza musica') + ': a ' + resta.toFixed(2) + ' s dalla corsa'); }));
const casi = []; Object.keys(tipi).forEach(t => ['corti', 'lunghi'].concat(Object.keys(VARIANTI[t] || {})).forEach(m => casi.push([t + ' ' + m, dati(tipi, t, m, Object.assign({ tipo: t }, tipi[t].esempio))])));
const fuori = {};
casi.forEach(([chi, s]) => ['standard', 'breve'].forEach(d => { if (M.controllaScena(s, d).length) return; [0, 1, 2].forEach(k => {
  const come = M.inCorsa(k), no = M.controllaScena(s, d, come); if (no.length) { (fuori[chi + ' ' + d] = fuori[chi + ' ' + d] || []).push(k + 1 + ': ' + no[0]); return; }
  durate[d].forEach(D => { const o = Object.assign({ scritta: 'si', breve: d === 'breve' }, come), tl = []; M.scena('p', s, r, 0, D, tl, false, o); const nome = [chi, d, 'punto', k + 1, D].join(' ');
    vero(D - (come.corre ? T.USCITA : 0.24) - ferma(mosse(tl)) >= 0.98, nome + ': ferma solo ' + (D - (come.corre ? T.USCITA : 0.24) - ferma(mosse(tl))).toFixed(2) + ' s');
    M.testiSpariti(s, D, o).forEach(x => vero(x.secondi >= 0.98, nome + ': "' + x.testo + '" si legge ' + x.secondi + ' s')); });
}); }));
vero(!Object.keys(fuori).length, 'scene che vanno bene solo senza il taglio veloce: ' + JSON.stringify(fuori, null, 1));

// il progetto intero: tagli contati, niente animazioni di ingresso su titolo e testo di chi arriva, fondi pieni fermi, nessuna traccia senza il campo
storia.scegliMusica = () => ({}); const base = fs.mkdtempSync(path.join(os.tmpdir(), 'taglio-'));
const s = Object.assign({ tipo: 'corsa' }, tipi.corsa.esempio), punto = { titolo: 'Un titolo di prova', testo: 'Un testo di prova che si legge.' };
['reel', 'reel45', 'tiktok'].forEach(f => ['standard', 'breve'].forEach(durata => [false, true].forEach(pieno => [undefined, 'corsa'].forEach(passaggio => {
  H.attivaTiktok(f === 'tiktok', true); if (f === 'reel45') H.formatoProva(f); const dir = path.join(base, 'p');
  const v = H.progetto({ id: 'prova', titolo: 'Titolo', occhiello: 'Prova', sottotitolo: 'Sotto', punti: [punto, punto, punto], chiusuraTitolo: 'Fine', chiusuraTesto: 'Il testo', durata, modello: 'notte', musica: false, logo: path.join(risorse, 'logo.png'), cuore: path.join(risorse, 'cuore.png'),
    mostra: Object.assign({ copertina: s, punti: [s, Object.assign({}, s), Object.assign({}, s)] }, pieno ? { pieno: { fondi: ['notte', 'oro', 'avorio', 'notte', 'oro'] } } : {}, passaggio ? { passaggio } : {}) }, dir, 'reel');
  const nome = [f, durata, pieno ? 'pieno' : 'fondo unico', passaggio || 'senza'].join(' '), R = H.R, l = mosse(v.tl), corse = l.filter(m => /-cor$/.test(m[0]) && m[2].x !== undefined), t = [1, 2].map(k => R.COP + k * R.PUNTO), a = (x, y) => Math.abs(x - y) < 0.011;
  if (!passaggio) { vero(!corse.length && !/-cor"|-sfu/.test(v.el.join('')), nome + ': c e traccia del taglio veloce'); return; }
  vero(corse.length === 4 && t.every(c => corse.some(m => !m[3] && a(m[1] + T.USCITA, c)) && corse.some(m => m[3] && a(m[1], c))), nome + ': tagli ' + JSON.stringify(corse.map(m => m[1])) + ' invece di ' + t);
  vero(!l.some(m => (pieno ? /^\.p[23]-[tx]$/ : /^#p[12]-(t|x|mo)$/).test(m[0]) && m[3] && m[3].opacity === 0 || /^#p[12]-t \.pi/.test(m[0])), nome + ': titolo o testo entrano dopo il taglio');
  vero(!v.tempi.eventi || !v.tempi.eventi.some(e => t.some(c => e.tipo === 'spostamento' && e.t > c - 0.3 && e.t < c + 0.01)), nome + ': c e un suono in piu al taglio');
  if (pieno) vero([2, 3].every(i => l.some(m => m[0] === '.pf' + i && m[2].duration === 0 && a(m[1], t[i - 2])) && !l.some(m => m[0] === '.pf' + i && m[2].duration > 0)), nome + ': il fondo non cambia sul battito');
}))));
// un valore sbagliato ferma il montaggio, in prepara.js e qui sotto in hf-reel.js, prima di disegnare
['altro', '', null, true, ['corsa'], ['corsa', 'corsa', 'corsa']].forEach(q => vero(T.sbagliato({ passaggio: q }) && M.controlla({ mostra: { copertina: s, punti: [s, s, s], passaggio: q } }, true).length, 'passaggio accettato: ' + JSON.stringify(q)));
vero(!T.sbagliato(undefined) && !T.sbagliato({}) && !T.sbagliato({ passaggio: 'corsa' }), 'passaggio giusto rifiutato');
fs.writeFileSync(path.join(base, 'd.json'), JSON.stringify({ id: 'prova', titolo: 'T', punti: [punto, punto, punto], mostra: { copertina: s, punti: [s, s, s], passaggio: 'altro' } }));
fs.writeFileSync(path.join(base, 'e.json'), JSON.stringify({ id: 'prova', titolo: 'T', punti: [punto, punto, punto], mostra: { copertina: s, punti: [s, Object.assign({ tipo: 'promo' }, tipi.promo.esempio), s], passaggio: 'corsa' } }));
const corto = Object.assign({ tipo: 'promo' }, tipi.promo.esempio), prova = mostra => ({ id: 'collaudo-taglio', solo: 'reel', regia: { formato: 'testo' }, titolo: 'Titolo', punti: [punto, punto, punto], mostra }), lancia = d => { const q = path.join(base, 'pr'); fs.mkdirSync(q, { recursive: true }); const v = require('child_process').spawnSync(process.execPath, [path.join(__dirname, 'prepara.js')], { cwd: q, encoding: 'utf8', env: Object.assign({}, process.env, { INPUT: JSON.stringify(d), PAYLOAD: '', GITHUB_ACTIONS: '', GITHUB_OUTPUT: '' }) }), r = fs.existsSync(path.join(q, 'regia.json')); fs.rmSync(q, { recursive: true, force: true }); return { v, r }; };
// prepara.js vero: con il taglio chiesto si ferma con il motivo e non scrive il ripiego; senza il campo non si ferma mai
[['valore sbagliato', { copertina: s, punti: [s, s, s], passaggio: 'altro' }, /passaggio sconosciuto/], ['scena non ammessa', { copertina: s, punti: [s, corto, s], passaggio: 'corsa' }, /taglio veloce chiesto/], ['fondi sbagliati', { copertina: s, punti: [s, s, s], pieno: { fondi: ['oro', 'oro', 'oro', 'oro', 'oro'] }, passaggio: 'corsa' }, /taglio veloce chiesto/]].forEach(([chi, mostra, motivo]) => {
  const a = lancia(prova(mostra)); vero(a.v.status === 1 && motivo.test(a.v.stderr) && !a.r, 'prepara.js, ' + chi + ': non si ferma, ' + a.v.status + ' ' + a.v.stderr.slice(-160));
  vero(T.ferma(Object.assign({}, mostra, { passaggio: undefined }), ['x']) === '', 'senza il campo si ferma lo stesso');
});
vero(T.ferma({ passaggio: 'corsa' }, ['nel reel "Testo segreto" resta poco']).indexOf('segreto') < 0, 'nel motivo c e un testo del reel');
{ const v = require('child_process').spawnSync(process.execPath, [path.join(__dirname, 'hf-reel.js'), path.join(base, 'd.json'), path.join(base, 'q'), path.join(base, 'q.mp4')], { encoding: 'utf8' }); vero(v.status !== 0 && /passaggio sconosciuto/.test(v.stderr) && !fs.existsSync(path.join(base, 'q')), 'hf-reel.js non si ferma: ' + v.status + ' ' + v.stderr.slice(-200));
  const w = require('child_process').spawnSync(process.execPath, [path.join(__dirname, 'hf-reel.js'), path.join(base, 'e.json'), path.join(base, 'q'), path.join(base, 'q.mp4')], { encoding: 'utf8' }); vero(w.status !== 0 && /taglio veloce chiesto/.test(w.stderr) && !fs.existsSync(path.join(base, 'q')), 'hf-reel.js monta con una scena non ammessa: ' + w.stderr.slice(-200));
  fs.writeFileSync(path.join(base, 'f.json'), JSON.stringify(prova({ copertina: s, punti: [s, s, s], pieno: { fondi: ['oro', 'oro', 'oro', 'oro', 'oro'] }, passaggio: 'corsa' })));
  const z = require('child_process').spawnSync(process.execPath, [path.join(__dirname, 'hf-reel.js'), path.join(base, 'f.json'), path.join(base, 'q'), path.join(base, 'q.mp4')], { encoding: 'utf8' }); vero(z.status !== 0 && /taglio veloce chiesto.*fondo/.test(z.stderr) && !fs.existsSync(path.join(base, 'q')), 'hf-reel.js monta con i fondi pieni sbagliati: ' + z.stderr.slice(-200)); }
fs.rmSync(base, { recursive: true, force: true });
console.log((n - ko) + '/' + n); process.exit(ko ? 1 : 0);
