/** Solo per le prove: riga di comando di Kaggle finta, passa tutto al server di avatar/prova.js. */
'use strict';
const fs = require('fs'), path = require('path'), a = process.argv.slice(2), p = a.indexOf('-p') >= 0 ? a[a.indexOf('-p') + 1] : '', file = {};
if (/create|version|push/.test(a[1])) for (const f of fs.readdirSync(p)) file[f] = fs.readFileSync(path.join(p, f)).toString('base64');
fetch(process.env.FINTO + '/kaggle', { method: 'POST', body: JSON.stringify({ a, file, token: process.env.KAGGLE_API_TOKEN }) }).then(r => r.json()).then(r => { for (const f of Object.keys(r.file || {})) fs.writeFileSync(path.join(p, f), Buffer.from(r.file[f], 'base64')); process.stdout.write(r.t || ''); process.exitCode = r.c || 0; }).catch(() => { process.exitCode = 1; });
