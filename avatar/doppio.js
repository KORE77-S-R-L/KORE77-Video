/** Clip già consegnata da un altro lancio con lo stesso id: ci si ferma prima di usare ore. GH_TOKEN con actions: read; id in ID_LANCIO. */
'use strict';
const { esci } = require('./uscita.js'), { Fermo } = require('./esiti.js');
esci(async () => {
  const r = await fetch(`https://api.github.com/repos/${process.env.GITHUB_REPOSITORY}/actions/artifacts?per_page=5&name=avatar-fatto-${encodeURIComponent(process.env.ID_LANCIO)}`, { headers: { Authorization: 'Bearer ' + process.env.GH_TOKEN, Accept: 'application/vnd.github+json' }, signal: AbortSignal.timeout(30000) });
  if (r.status !== 200) throw new Fermo('errore', `GitHub ha risposto ${r.status}.`);
  if ((await r.json()).artifacts.some(a => !a.expired)) throw new Fermo('doppio');
  console.log('nessun lancio già riuscito con questo id');
});
