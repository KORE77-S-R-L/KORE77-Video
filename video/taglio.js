/**
 * Taglio veloce fra due punti di un reel (scelta di Dino, 2026-12-27): il contenuto esce accelerando e quello nuovo entra gia in moto, stesso verso e
 * stessa velocita al taglio (3 x spazio / durata, circa 5600 px al secondo), con una sfocatura orizzontale. I fondi stanno fermi e cambiano sul battito.
 * Solo fra i punti, mai dalla copertina ne verso la chiusura. Lo usano hf-reel.js, pieno.js (mostra.passaggio = 'corsa') e racconto (uscite 'corsa').
 * Il campo che lo accende ha due nomi: mostra.passaggio = 'corsa' nei reel con le scene, racconto.corsa nei reel a racconto.
 * Chi lo chiede ha scelto il reel a mano: se il campo e sbagliato o una scena non regge, il montaggio si ferma con il motivo, mai un altro stile.
 *   avvolgi(k, html, W, H): il contenuto che corre, senza il fondo; esce(k, b) ed entra(k, a): le animazioni, con il taglio in b o in a.
 * Nessun suono in piu al taglio: cade gia sul battito. Chi entra deve essere gia visibile al taglio, se no corre un quadro vuoto. Niente Math.random ne Date.
 */
'use strict';
const r2 = x => Math.round(x * 100) / 100;
const USCITA = 0.3, ENTRATA = 0.32, SFOCA = '34 0', FERMO = 0.28;   // FERMO: da qui chi arriva si legge, mancano meno di 2 px e 0,6 di sfocatura
const avvolgi = (k, html, W, H) => `<svg style="position:absolute;left:0;top:0;" width="0" height="0"><filter id="${k}-sf" x="-20%" y="0%" width="140%" height="100%"><feGaussianBlur class="${k}-sfu" stdDeviation="0 0"/></filter></svg>` +
  `<div class="${k}-cor" style="position:absolute;left:0;top:0;width:${W}px;height:${H}px;">${html}</div>`;
const sfoca = (k, da, a) => `tl.set('.${k}-cor', { filter: 'url(#${k}-sf)' }, ${r2(da)}); tl.set('.${k}-cor', { filter: 'none' }, ${r2(a)});`;
const esce = (k, b) => [sfoca(k, b - USCITA, b), `tl.to('.${k}-cor', { x: -560, duration: ${USCITA}, ease: 'power2.in' }, ${r2(b - USCITA)});`,
  `tl.to('.${k}-sfu', { attr: { stdDeviation: '${SFOCA}' }, duration: ${USCITA}, ease: 'power1.in' }, ${r2(b - USCITA)});`];
const entra = (k, a) => [sfoca(k, a - 0.02, a + ENTRATA), `tl.fromTo('.${k}-cor', { x: 600 }, { x: 0, duration: ${ENTRATA}, ease: 'power2.out' }, ${r2(a)});`,
  `tl.fromTo('.${k}-sfu', { attr: { stdDeviation: '${SFOCA}' } }, { attr: { stdDeviation: '0 0' }, duration: ${ENTRATA}, ease: 'power1.out' }, ${r2(a)});`];
/** Motivo per cui il campo passaggio non va bene, '' se va bene o non c e. Un valore sbagliato ferma il montaggio: mai un altro cambio di scena scelto da soli (audit, 2026-12-27). */
const sbagliato = m => m && typeof m === 'object' && m.passaggio !== undefined && m.passaggio !== 'corsa' ? 'mostra.passaggio sconosciuto: si usa solo corsa, che vale per i due cambi fra i punti' : '';
/** Con il taglio chiesto e dei problemi: il messaggio con cui il montaggio si ferma, senza i testi del reel. '' se il taglio non c e o va tutto bene. */
const ferma = (m, ko) => sbagliato(m) || (m && m.passaggio !== undefined && ko.length ? 'taglio veloce chiesto ma il reel non regge, montaggio fermo: ' + ko.map(x => String(x).replace(/"[^"]*"/g, 'un testo').replace(/(grande|lungo): .*$/, '$1')).join('; ') : '');
module.exports = { avvolgi, esce, entra, sbagliato, ferma, USCITA, ENTRATA, FERMO };
