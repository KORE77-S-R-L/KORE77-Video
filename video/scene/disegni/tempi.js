/**
 * Istanti delle scene. Nei video con la voce i dati hanno "tempi": secondi dall inizio della scena, gia calcolati dalla parola detta prima di
 * arrivare qui (e non si stringono mai). Nei reel non ci sono e vale base x D / 4,5. tempi(c, s) torna la funzione (j, base) => secondo dell elemento j.
 */
'use strict';
const tempi = (c, s) => (j, base) => { const v = Array.isArray(s.tempi) ? s.tempi[j] : null; return Number.isFinite(v) && v >= 0 ? v : c.istante(base * c.k); };
/** Prezzi, capi e giacenze inventati: i dati devono dirlo con esempio: true (la scritta a schermo la mette la scena). */
const esempio = (s, ko) => { if (s.esempio !== true) ko.push('serve esempio: true'); };
module.exports = { tempi, esempio };
