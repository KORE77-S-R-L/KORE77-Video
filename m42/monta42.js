// node monta42.js <gruppo>: prese -> montate come la voce 4 -> tagliate a frasi. Tiene le frasi giuste anche se nella presa un'altra e sbagliata.
// Scrive in /tmp/r/gen 4-<pezzo>-<n>.wav e 4-<OFF+frase>-<n>.wav, in /tmp/fin prese42.json
const fs=require('fs'),{execFileSync:ex}=require('child_process'),L=require('./ltas.js'),{scatti}=require('./scatto.js'),{nn,trova}=require('./uguale.js'),SR=48000,MAX=+(process.env.MAX||5),Q='/tmp/q/',G='/tmp/r/gen/',q=process.argv[2];
const mappa=JSON.parse(fs.readFileSync('mappa42.json')),nomi=Object.keys(mappa),PZ=Object.values(mappa).flat(),OFF=PZ.length,frasi=JSON.parse(fs.readFileSync('frasi.json')),primo=nomi.slice(0,nomi.indexOf(q)).reduce((s,k)=>s+mappa[k].length,0);
const med=a=>{a=[...a].sort((x,y)=>x-y);const m=a.length>>1;return a.length%2?a[m]:(a[m-1]+a[m])/2};
const ST={OFF};let n=100*nomi.indexOf(q);fs.mkdirSync(G,{recursive:true});fs.mkdirSync('/tmp/fin',{recursive:true});
const R=JSON.parse(fs.readFileSync(Q+'fin/misure.json','utf8').replace(/NaN/g,'null')).filter(r=>r.cond);
mappa[q].forEach((N,i)=>{const v=R.filter(r=>r.pezzo===i+1);let par=0;const ok=v.filter(r=>{if(r.errore||!r.sim_oggi5?.length)return false;r.t=med(r.sim_oggi5);r.tr=N.map(z=>trova(frasi[z],r.testo_letto));const b=r.tr.filter(Boolean).length;if(b===N.length)par++;return b&&r.t>=.785&&Math.min(...r.sim_oggi5)>=.74}).sort((a,b)=>b.tr.filter(Boolean).length-a.tr.filter(Boolean).length||b.t-a.t).slice(0,MAX);
 console.log(q,'pezzo',N[0]+'-'+N.at(-1),'prese',v.length,'tutte giuste',par,'in gara',ok.length);
 for(const r of ok){n++;const vel=Math.min(1.12,Math.max(.9,7.2/r.sillabe_s)).toFixed(3),src=Q+`r/gen/${r.cond}-${r.pezzo}-${r.presa}.wav`,O=`/tmp/mo/Q${n}`;fs.writeFileSync('/tmp/q.json',JSON.stringify({[N[0]-1]:[src]}));ex('node',['monta-fin.js','/tmp/q.json',O,'lento',vel]);const f=`${O}/p${String(N[0]).padStart(2,'0')}.wav`,x=L.pcm(f);
  // confini: dal tempo delle parole riconosciute, poi il silenzio lungo piu vicino
  const W=r.parole,tot=W.at(-1)[2]-W[0][1],pl=[];W.forEach(w=>nn(w[0]).split(' ').filter(Boolean).forEach(()=>pl.push(w)));const conta=N.map(z=>nn(frasi[z]).split(' ').length);let k=0;const fraz=[];
  for(let z=0;z<N.length-1;z++){k+=conta[z];const A=r.tr[z],C=r.tr[z+1];let t;if(A&&C)t=(pl[A[1]-1][2]+pl[C[0]][1])/2;else if(A)t=pl[A[1]-1][2]+.05;else if(C)t=pl[C[0]][1]-.05;else t=pl[Math.min(k,pl.length-1)][1];fraz.push((t-W[0][1])/tot)}
  const d=[];for(let j=0;j+960<=x.length;j+=480){let e=0;for(let m=0;m<960;m++)e+=x[j+m]**2;d.push(10*Math.log10(e/960+1e-14))}const pk=[...d].sort((a,b)=>a-b)[d.length*.95|0],S=[];for(let j=0;j<d.length;){if(d[j]>=pk-30){j++;continue}let e=j;while(e<d.length&&d[e]<pk-30)e++;if(e-j>=8)S.push([j,e]);j=e}
  const conf=fraz.map(z=>{const t=z*d.length,V=([a,b])=>(b-a)*Math.exp(-((((a+b)/2-t)/(d.length*.035))**2));return S.filter(([a,b])=>a>3&&b<d.length-3&&Math.abs((a+b)/2-t)<d.length*.09).sort((A,B)=>V(B)-V(A))[0]});
  const cl=x.reduce((s,v)=>s+(Math.abs(v)>=.999),0),sc=scatti(x)[0][0];ST[n]={q,src:src.split('/').at(-1),N,vel,t_grezzo:r.t,scatto:+sc.toFixed(1),clip:cl,frasi:{}};
  N.forEach((z,i)=>{const p=i?conf[i-1]:null,c=i<N.length-1?conf[i]:null;if(!r.tr[i]||(i&&!p)||(i<N.length-1&&!c)||(p&&c&&c[0]<=p[0]))return;const mg=([a,b])=>Math.min(12,(b-a)>>1),a=p?(p[1]-mg(p))*480:0,b=c?(c[0]+mg(c)+1)*480:x.length,y=x.slice(a,Math.min(b,x.length));for(let j=0;j<240;j++){if(p)y[j]*=j/240;if(c)y[y.length-1-j]*=j/240}
   ex('ffmpeg',['-nostdin','-v','error','-y','-f','f32le','-ar','48000','-ac','1','-i','pipe:0','-c:a','pcm_s24le',`${G}4-${OFF+z}-${n}.wav`].filter(v=>v!=='-nostdin'),{input:Buffer.from(new Float32Array(y).buffer),maxBuffer:1e9});ST[n].frasi[z]={pausa:c?+Math.max(0,((c[1]-mg(c))-(c[0]+mg(c)+1))*.01).toFixed(2):null,s:+(y.length/SR).toFixed(2)}});
  fs.copyFileSync(f,`${G}4-${1+primo+i}-${n}.wav`);console.log('   presa',n,'t',r.t.toFixed(3),'vel',vel,'scatto',ST[n].scatto,'clip',cl,'frasi',Object.keys(ST[n].frasi).join(' '))}});
fs.writeFileSync('/tmp/fin/prese42.json',JSON.stringify(ST,null,1));
// la presa gia' scelta delle frasi 18-20, tagliata con gli stessi margini: solo da rileggere
if(q==='qa')for(const z of[18,19,20])ex('ffmpeg',['-nostdin','-v','error','-y','-i','/tmp/mat/fin_'+z+'.ogg','-ar','48000','-ac','1',G+'4-'+(OFF+z)+'-99.wav']);
