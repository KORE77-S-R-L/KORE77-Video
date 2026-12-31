/** gh finto per colab-accesso.js: tiene il segreto ricevuto da standard input in un file. */
'use strict';
const fs = require('fs'), a = process.argv.slice(2), f = process.env.FINTO_SEGRETO;
if (process.env.FINTO_GH_KO) process.exit(1);
if (a[1] === 'set') fs.writeFileSync(f, JSON.stringify({ a, v: fs.readFileSync(0, 'utf8') })); else if (fs.existsSync(f)) console.log('COLAB_TOKEN\t2026-12-31'); else console.log('KAGGLE_TOKEN\t2026-12-30');
