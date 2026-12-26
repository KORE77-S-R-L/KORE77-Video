/** Capi disegnati per le scene (sagome, nessun marchio). capo(nome, px, C): svg nei colori del tema. */
'use strict';
const CAPI = {
  // il colore e del capo, non del tema: lo stesso capo resta uguale su fondo chiaro e scuro
  'blazer blu': { colore: '#2B4272', disegno: (f, l) => `<path d="M70 20 L48 30 Q26 40 20 70 L8 158 L36 166 L46 104 L44 190 L156 190 L154 104 L164 166 L192 158 L180 70 Q174 40 152 30 L130 20 L100 34 Z" fill="${f}"/>` +
    `<path d="M70 20 L58 66 L74 72 L68 84 L100 128 L132 84 L126 72 L142 66 L130 20 L100 100 Z" fill="none" stroke="${l}" stroke-width="3.5" stroke-linejoin="round"/>` +
    `<path d="M100 128 V190 M46 104 L50 74 M154 104 L150 74 M58 150 H84 M116 150 H142" fill="none" stroke="${l}" stroke-width="3"/><circle cx="108" cy="142" r="4" fill="${l}"/><circle cx="108" cy="162" r="4" fill="${l}"/>` }
};
const capo = (nome, px, C) => `<svg width="${px}" height="${px}" viewBox="0 0 200 200" style="display:block;">${CAPI[nome].disegno(CAPI[nome].colore, '#C9A962')}</svg>`;
module.exports = { capo, CAPI: Object.keys(CAPI) };
