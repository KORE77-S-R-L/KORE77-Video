/**
 * Larghezza vera di una riga di testo, letta dagli avanzamenti del font (cmap e hmtx), senza browser e senza librerie. Le coppie di lettere
 * accostate non contano: la misura e uguale o un poco piu larga del vero, mai piu stretta. Un carattere che il font non ha: Infinity.
 */
'use strict';
const fs = require('fs');
const visti = {};
function leggi(file) {
  if (visti[file]) return visti[file];
  const b = fs.readFileSync(file), tab = {};
  for (let i = 0; i < b.readUInt16BE(4); i++) { const p = 12 + i * 16; tab[b.toString('latin1', p, p + 4)] = b.readUInt32BE(p + 8); }
  const em = b.readUInt16BE(tab.head + 18), nh = b.readUInt16BE(tab.hhea + 34), c = tab.cmap;
  let q = 0;
  for (let i = 0; i < b.readUInt16BE(c + 2); i++) { const o = c + b.readUInt32BE(c + 8 + i * 8); if (b.readUInt16BE(o) === 4) q = o; }
  if (!q) throw new Error('font senza tabella dei caratteri: ' + file);
  const n = b.readUInt16BE(q + 6) / 2, u = (x, i) => b.readUInt16BE(q + 14 + x * n * 2 + (x ? 2 : 0) + i * 2);
  const glifo = k => {
    for (let i = 0; i < n; i++) if (k <= u(0, i)) {
      const da = u(1, i), delta = u(2, i), r = u(3, i); if (k < da) return 0;
      if (!r) return (k + delta) & 65535;
      const g = b.readUInt16BE(q + 14 + 3 * n * 2 + 2 + i * 2 + r + (k - da) * 2); return g ? (g + delta) & 65535 : 0;
    }
    return 0;
  };
  return (visti[file] = { em, avanza: k => { const g = glifo(k); return g ? b.readUInt16BE(tab.hmtx + Math.min(g, nh - 1) * 4) : Infinity; } });
}
const larghezza = (s, px, file) => { const f = leggi(file); let w = 0; for (const x of String(s)) w += f.avanza(x.codePointAt(0)); return (w * px) / f.em; };
module.exports = { larghezza };
