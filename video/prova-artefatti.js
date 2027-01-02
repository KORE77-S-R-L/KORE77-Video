/**
 * Che cosa finisce scaricabile da tutti nei reel (2026-12-26, audit): legge video.yml, prove-scene.yml e taratura.yml e controlla ogni artefatto e ogni cache.
 * Un file nuovo va scritto qui, dopo aver controllato che non sia voce, volto o musica originale: senza, la prova si ferma.
 *   node video/prova-artefatti.js        stesso metodo di lungo/prova-artefatti.js
 */
'use strict';
const fs = require('fs'), path = require('path');
const VIDEO = ['storia.mp4', 'reel.mp4', 'reel-45.mp4', 'reel-tt.mp4', 'reel-tt-suono.mp4', 'reel-tt-suono.json', 'reel-tt.tempi.json', 'voce.json', 'regia.json', 'controllo.json', 'copertina.json', 'controllo-*.jpg', 'verifica-*.jpg'];
const CON_VOCE = ['reel-voce.mp4', 'reel-45-voce.mp4', 'reel-tt-voce.mp4'];   // mai in un artefatto: solo con la consegna privata (2026-12-27)
const AMMESSI = {
  'video.yml': { artefatti: { 'Foglietto della consegna privata': { se: /consegna == 'true'/, percorsi: ['foglietto.json'] }, Artefatto: { se: /^steps\.dati\.outputs\.consegna != 'true'$/, percorsi: VIDEO } }, cache: ['~/ffmpeg-statico', '~/ecapa-0f99f2d0'], giorni: 1, chiaveConConsegna: true },
  // parole lette con la voce di Dino: solo mp3 cifrati e l esito in testo
  'taratura.yml': { artefatti: { 'Esito senza parole': { percorsi: ['esito.json'] }, Parte: { percorsi: ['esito.json', 'tar-*.mp3.enc'] }, Artefatto: { percorsi: ['esito.json', 'tar-*.mp3.enc'] } }, cache: ['~/ffmpeg-statico'], giorni: 1 },
  'prove-scene.yml': { artefatti: { 'Fogli da guardare': { percorsi: ['schede'] }, 'Fogli del feed': { percorsi: ['fogli-feed'] } }, cache: [], giorni: 3 }
};
const riga = (p, k) => ((new RegExp('\\n +' + k + ': ([^\\n]*)').exec(p) || [])[1] || '').replace(/ +#.*/, '').trim();
/** Problemi di un workflow, uno per riga; vuoto se va bene. */
function problemi(nome, testo) {
  const A = AMMESSI[nome], ko = [], passi = testo.replace(/\r/g, '').split(/\n(?= {6}- )/), visti = new Set();
  passi.filter(p => /uses: *actions\/upload-artifact/.test(p)).forEach(p => {
    const chi = (/^ {6}- name: ([^\n]*)/.exec(p) || [])[1] || 'senza nome', a = A.artefatti[chi], v = riga(p, 'path'); visti.add(chi);
    if (!a) { ko.push('artefatto non previsto: ' + chi); return; }
    if (a.se && !a.se.test(riga(p, 'if').replace(/^\$\{\{ *| *\}\}$/g, ''))) ko.push(chi + ': condizione cambiata');
    const percorsi = /^[|>]/.test(v) ? p.split(/\n +path: [^\n]*\n/)[1].split('\n').filter(r => /^ {12}\S/.test(r)).map(r => r.trim()) : [v];
    if (!percorsi.length) ko.push(chi + ': nessun percorso letto');
    percorsi.forEach(x => { if (!a.percorsi.includes(x)) ko.push(chi + ': percorso non previsto ' + x); });
    if (!(+riga(p, 'retention-days') >= 1 && +riga(p, 'retention-days') <= A.giorni)) ko.push(chi + ': resta piu di ' + A.giorni + ' giorni');
  });
  Object.keys(A.artefatti).filter(k => !visti.has(k)).forEach(k => ko.push('artefatto non trovato: ' + k));
  passi.filter(p => /uses: *actions\/cache/.test(p)).forEach(p => { if (!A.cache.includes(riga(p, 'path'))) ko.push('cache non prevista: ' + riga(p, 'path')); });
  // la chiave della voce si apre solo con la consegna privata
  // i dati del lancio mai in una variabile: GitHub le stampa nel log pubblico (2026-12-27)
  if (/^ *[A-Z_]+: .*(inputs\.dati|toJSON\(github\.event)/m.test(testo)) ko.push('dati del lancio in una variabile, visibili nel log');
  if (A.chiaveConConsegna) passi.filter(p => /secrets\.VOCE_/.test(p)).forEach(p => { if (!/&& steps\.dati\.outputs\.consegna == 'true'$/.test(riga(p, 'if'))) ko.push('chiave della voce senza consegna privata'); });
  if ((testo.match(/actions\/(upload-artifact|cache)/g) || []).length !== passi.filter(p => /uses: *actions\/(upload-artifact|cache)/.test(p)).length) ko.push('un passo non si legge');
  return ko;
}
let n = 0, male = 0; const esito = (ok, s) => { n++; if (!ok) male++; if (!ok || process.env.TUTTO) console.log((ok ? 'ok  ' : 'KO  ') + s); };
const leggi = f => fs.readFileSync(path.join(__dirname, '..', '.github', 'workflows', f), 'utf8').replace(/\r/g, '');
Object.keys(AMMESSI).forEach(f => { const k = problemi(f, leggi(f)); esito(!k.length, f + (k.length ? ': ' + k.join('; ') : '')); });
// il controllo si accorge davvero: ogni modifica sbagliata deve dare un problema
const y = leggi('video.yml'), voce = '            voce.json\n', guasti = {
  'chiave della voce senza consegna': y.replace("if: steps.librerie.outcome == 'success' && steps.dati.outputs.consegna == 'true'", "if: steps.librerie.outcome == 'success'"),
  'audio della voce da solo': y.replace(voce, voce + '            voce.wav\n'), 'tutti gli mp3': y.replace(voce, voce + '            *.mp3\n'), 'cartella intera': y.replace('path: foglietto.json', 'path: .'),
  'video in chiaro con la consegna privata': y.replace("if: steps.dati.outputs.consegna != 'true'", 'if: always()'), 'resta 90 giorni': y.replace('retention-days: 1   #', 'retention-days: 90   #'),
  'artefatto nuovo': y.replace('      - name: Artefatto\n', '      - uses: actions/upload-artifact@v4\n        with:\n          name: x\n          path: lavoro\n\n      - name: Artefatto\n'), 'cache della musica': y.replace('path: ~/ffmpeg-statico', 'path: video/musica')
};
guasti['foglio del reel in chiaro'] = y.replace(voce, voce + '            foglio-reel.jpg\n');   // puo avere volti: solo consegna privata
CON_VOCE.forEach(v => { guasti['torna ' + v] = y.replace(voce, voce + '            ' + v + '\n'); });
const tar = leggi('taratura.yml'), chiaro = tar.split('tar-*.mp3.enc\n          retention').join('tar-*.mp3\n          retention');
esito(chiaro !== tar && problemi('taratura.yml', chiaro).length === 2, 'si accorge: parole della taratura in chiaro, nei due artefatti');
const nelLog = tar.replace('\njobs:\n', '\nenv:\n  DATI: ${{ github.event.inputs.dati }}\njobs:\n'); esito(nelLog !== tar && problemi('taratura.yml', nelLog).length > 0, 'si accorge: parole della taratura nel log');
// voce nuova nella taratura (30/12): i segreti li vede solo riferimento.py, nell ambiente voce-5, e solo se i dati la chiedono
const pt = tar.split(/\n(?= {6}- )/), se5 = /\n {8}if: needs\.prepara\.outputs\.voce5 == 'true'\n/, seg = pt.filter(p => /secrets\.VOCE5_/.test(p)), leggi5 = pt.filter(p => /--solo/.test(p));
esito(seg.length === 1 && se5.test(seg[0]) && /\n {8}run: python3 -I -S video\/riferimento\.py \/tmp\/voce5\n/.test(seg[0]) && (seg[0].match(/VOCE5_[A-Z0-9_]+: /g) || []).length === 9, 'taratura: segreti della voce nuova in un passo solo');
esito((tar.match(/\n {4}environment: [^\n]*/g) || []).join() === "\n    environment: ${{ needs.prepara.outputs.voce5 == 'true' && 'voce-5' || '' }}", 'taratura: ambiente voce-5 solo con metodo 5');
esito(leggi5.length === 2 && se5.test(leggi5[0]) && !/secrets\./.test(leggi5[0]) && /if: needs\.prepara\.outputs\.voce5 != 'true'/.test(leggi5[1]) && /rm -rf [^\n]*\/tmp\/voce5 /.test(pt.filter(p => /name: Esito della parola/.test(p))[0]), 'taratura: una voce sola per lavoro, riferimento cancellato sempre');
Object.keys(guasti).forEach(g => esito(guasti[g] !== y && problemi('video.yml', guasti[g]).length > 0, 'si accorge: ' + g));
console.log(`${n - male}/${n}`); process.exit(male ? 1 : 0);
