/** Capi disegnati per le scene (sagome, nessun marchio). capo(nome, px, C, sigla): svg nei colori del tema; sigla e unica nella pagina e uguale a parita di dati: due capi con le stesse sfumature non dipendono uno dall altro. */
'use strict';
const CAPI = {
  // il colore e del capo, non del tema: lo stesso capo resta uguale su fondo chiaro e scuro
  'blazer blu': { colore: '#2B4272', disegno: (f, l) => `<path d="M70 20 L48 30 Q26 40 20 70 L8 158 L36 166 L46 104 L44 190 L156 190 L154 104 L164 166 L192 158 L180 70 Q174 40 152 30 L130 20 L100 34 Z" fill="${f}"/>` +
    `<path d="M70 20 L58 66 L74 72 L68 84 L100 128 L132 84 L126 72 L142 66 L130 20 L100 100 Z" fill="none" stroke="${l}" stroke-width="3.5" stroke-linejoin="round"/>` +
    `<path d="M100 128 V190 M46 104 L50 74 M154 104 L150 74 M58 150 H84 M116 150 H142" fill="none" stroke="${l}" stroke-width="3"/><circle cx="108" cy="142" r="4" fill="${l}"/><circle cx="108" cy="162" r="4" fill="${l}"/>` },
  // blazer navy: luci e ombre di stoffa, revers tono su tono, bottoni di corno, nessun bordo oro
  'blazer navy': { colore: '#2A3F6B', disegno: f => '<defs>' +
    '<linearGradient id="bz-d" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#1D2D50"/><stop offset=".35" stop-color="#30477A"/><stop offset=".8" stop-color="#2A3F6B"/><stop offset="1" stop-color="#22345A"/></linearGradient>' +
    '<linearGradient id="bz-s" x1="1" y1="0" x2="0" y2="0"><stop offset="0" stop-color="#1A2948"/><stop offset=".35" stop-color="#2D4373"/><stop offset=".8" stop-color="#283C67"/><stop offset="1" stop-color="#1F3054"/></linearGradient>' +
    '<linearGradient id="bz-m" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#1B2A4B"/><stop offset=".45" stop-color="#2F4676"/><stop offset="1" stop-color="#1A2847"/></linearGradient>' +
    '<linearGradient id="bz-r" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#3B548A"/><stop offset="1" stop-color="#2C4272"/></linearGradient></defs>' +
    '<path d="M74 24 Q100 34 126 24 L124 60 L101 122 L76 60 Z" fill="#141E36"/><path d="M80 26 Q100 33 120 26 L117 34 Q100 40 83 34 Z" fill="#0E1629"/><path d="M95 32 h10 v5 h-10 Z" fill="#E9DFC8"/>' +
    '<path d="M50 33 Q31 40 26 68 Q18 112 15 160 Q24 167 37 166 Q41 132 48 98 Q52 62 50 33 Z" fill="url(#bz-m)"/><path d="M150 33 Q169 40 174 68 Q182 112 185 160 Q176 167 163 166 Q159 132 152 98 Q148 62 150 33 Z" fill="url(#bz-m)"/>' +
    '<path d="M15.4 154 Q25 160 37.8 160 M184.6 154 Q175 160 162.2 160" fill="none" stroke="#111B33" stroke-width="1"/>' +
    '<path d="M126 24 Q143 29 151 34 Q155 66 151 96 Q150 124 156 186 Q132 194 104 188 L99 124 Z" fill="url(#bz-s)"/>' +
    '<path d="M74 24 Q57 29 49 34 Q45 66 49 96 Q50 124 44 186 Q70 195 98 189 Q106 184 105 170 L104 124 Z" fill="url(#bz-d)"/>' +
    '<path d="M104 126 L105 170 Q106 184 98 189" fill="none" stroke="#121C35" stroke-width="1.4"/>' +
    '<path d="M74 24 Q66 29 62 36 L57 66 L70 69 L65 78 Q82 104 103 126 Q92 78 77 42 Z" fill="url(#bz-r)"/><path d="M126 24 Q134 29 138 36 L143 66 L130 69 L135 78 Q119 104 103 126 Q110 78 123 42 Z" fill="url(#bz-r)"/>' +
    '<path d="M62 36 L57 66 L70 69 L65 78 Q82 104 103 126 M138 36 L143 66 L130 69 L135 78 Q119 104 103 126" fill="none" stroke="#16213D" stroke-width=".9" stroke-linejoin="round"/>' +
    '<path d="M70 69 L79 57 M130 69 L121 57" fill="none" stroke="#1A2645" stroke-width=".8"/>' +
    '<path d="M64 84 Q82 108 101 126 M136 84 Q121 107 105 126" fill="none" stroke="#6B83B8" stroke-opacity=".35" stroke-width="1"/>' +
    '<path d="M66 100 Q63 124 65 142 M137 100 Q139 124 136 142" fill="none" stroke="#141F3A" stroke-opacity=".55" stroke-width="1"/>' +
    '<path d="M55 146 L83 149 L82.500 157 Q68 158 54.500 154.500 Z M145 146 L118 149 L118.500 157 Q132 158 145.500 154.500 Z" fill="#263A63" stroke="#16213D" stroke-width=".8"/>' +
    '<path d="M121 90.500 H140 V95 H121 Z" fill="#31487A" stroke="#16213D" stroke-width=".7"/>' +
    [134, 155].map(y => '<circle cx="99" cy="' + (y + 0.8) + '" r="4" fill="#0D1528"/><circle cx="99" cy="' + y + '" r="3.700" fill="#6B4A2B"/><circle cx="99" cy="' + y + '" r="2.500" fill="#855E38"/><path d="M98 ' + (y - 0.8) + 'h.1M100 ' + (y - 0.8) + 'h.1M98 ' + (y + 0.9) + 'h.1M100 ' + (y + 0.9) + 'h.1" stroke="#2A1B0E" stroke-width=".9" stroke-linecap="round"/>').join('') +
    [146, 151, 156].map(y => '<circle cx="33.500" cy="' + y + '" r="1.500" fill="#855E38"/><circle cx="166.500" cy="' + y + '" r="1.500" fill="#855E38"/>').join('') }
};
const capo = (nome, px, C, sigla) => { if (!sigla) throw new Error('capo senza sigla'); return `<svg width="${px}" height="${px}" viewBox="0 0 200 200" style="display:block;">${CAPI[nome].disegno(CAPI[nome].colore, '#C9A962').replace(/bz-([dsmr])/g, 'bz-$1-' + sigla)}</svg>`; };
module.exports = { capo, CAPI: Object.keys(CAPI) };
