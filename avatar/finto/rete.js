/** Solo per le prove: ogni richiesta in rete va al server finto di avatar/prova.js (FINTO), con il sito vero nel percorso. Il codice vero non sa niente. */
'use strict';
const vera = globalThis.fetch;
globalThis.fetch = (u, o) => { const x = new URL(String(u)); return vera(x.hostname === '127.0.0.1' ? x : `${process.env.FINTO}/${x.hostname}${x.pathname}${x.search}`, o); };
