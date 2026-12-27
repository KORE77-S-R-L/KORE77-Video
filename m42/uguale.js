// stesse parole? Vale solo la grafia: elisione scritta intera (com'era = come era), spazi attorno all'apostrofo e numeri in cifre fino a dieci
const NUM='zero uno due tre quattro cinque sei sette otto nove dieci'.split(' ');
const nn=s=>s.toLowerCase().normalize('NFC').replace(/[’`]/g,"'").replace(/\b(10|\d)\b/g,d=>NUM[+d]).replace(/[^a-zàèéìòù0-9]+/g,' ').trim();
const esc=s=>s.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
const forma=t=>new RegExp('^'+t.toLowerCase().normalize('NFC').replace(/[’`]/g,"'").split(/[^a-zàèéìòù0-9']+/).filter(Boolean).map(w=>{const p=w.split("'").filter(Boolean);return p.length===2?esc(p[0])+'[aeio]? ?'+esc(p[1]):p.map(esc).join(' ?')}).join(' ')+'$');
const uguale=(atteso,letto)=>forma(atteso).test(nn(letto));module.exports={nn,uguale};
if(require.main===module){const a=require('assert');a(uguale("rimasta com'era.","rimasta come era"));a(uguale("messo d'accordo","messo d 'accordo"));a(uguale("bastano tre prove","bastano 3 prove"));a(!uguale("ma se la causa","ma la causa"));a(!uguale("nessuno sa","nessuno fa"));a(!uguale("un cliente","un cliente e"));a(!uguale("l'attesa si","la tesa si"));a(uguale("più o meno","Più, o meno."));console.log('uguale: ok')}
