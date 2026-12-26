// misura.js video cartella : fogli fitti (15 al secondo) e differenza fra fotogrammi, solo sulla scena (sopra le scritte)
const {execFileSync:x}=require('child_process'),fs=require('fs'),path=require('path');const [v,d]=process.argv.slice(2);fs.mkdirSync(d,{recursive:true});
const f=(...a)=>x('ffmpeg',['-v','error','-y',...a],{stdio:['ignore','inherit','inherit']});
const TS="drawtext=fontfile=video/font/Inter-Bold.otf:text='%{pts\\:flt}':fontsize=h/40:fontcolor=white:box=1:boxcolor=black@0.7:x=w-tw-20:y=20,";
const foglio=(n,da,a,col)=>f('-i',v,'-vf',`${TS}select='between(n,${da},${a})*not(mod(n-${da},2))',scale=300:-1,tile=${col}`,'-frames:v','1','-update','1',path.join(d,n));
foglio('1-apertura-0,0-1,1s.jpg',0,33,'9x2');foglio('2-cambio-scritta-1,6-2,0s.jpg',47,61,'8x1');foglio('3-chiusura-2,4-3,4s.jpg',71,101,'8x2');
const pezzo=(n,q,taglio,col)=>f('-i',v,'-vf',`${TS}select='${q.map(k=>`eq(n,${k})`).join('+')}',${taglio},tile=${col}`,'-frames:v','1','-update','1',path.join(d,n));
pezzo('4-giunte.jpg',[33,34,50,51,67,68,84,85],'crop=iw:ih*0.6:0:0,scale=480:-1','4x2');
pezzo('5-velina-1,0-2,4s.jpg',Array.from({length:15},(_,i)=>30+i*3),'crop=iw:ih*0.6:0:0,scale=400:-1','5x3');
pezzo('6-cartellino-2,6-2,9s.jpg',[78,80,81,82,83,84,85,87],'crop=iw:ih*0.6:0:0,scale=480:-1','4x2');
const W=108,H=112,b=x('ffmpeg',['-v','error','-i',v,'-vf',`crop=iw:ih*0.583:0:0,scale=${W}:${H},format=gray`,'-f','rawvideo','-'],{maxBuffer:1e8}),n=b.length/(W*H),D=[];
for(let i=1;i<n;i++){let s=0;for(let k=0;k<W*H;k++)s+=Math.abs(b[i*W*H+k]-b[(i-1)*W*H+k]);D.push(s/(W*H))}
let o=`fotogrammi ${n}, durata ${(n/30).toFixed(2)} s\ndifferenza media per decimo di secondo:\n`;for(let i=0;i<D.length;i+=3)o+=`${((i+1)/30).toFixed(1)}s ${(D.slice(i,i+3).reduce((a,c)=>a+c,0)/D.slice(i,i+3).length).toFixed(2)}\n`;
let ini=-1;const fermi=[];D.push(99);D.forEach((q,i)=>{if(q<.12){if(ini<0)ini=i}else{if(ini>=0&&i-ini>=6)fermi.push(`${(ini/30).toFixed(2)}-${(i/30).toFixed(2)} s`);ini=-1}});D.pop();
const sc=D.map((q,i)=>[i+1,q,Math.max(D[i-1]||0,D[i+1]||0)]).filter(z=>z[1]>1.5&&z[1]>z[2]*1.8).map(z=>`fotogramma ${z[0]} (${z[1].toFixed(1)} contro ${z[2].toFixed(1)})`);
o+=`tratti fermi di almeno 0,2 s: ${fermi.join(', ')||'nessuno'}\nscatti isolati: ${sc.join(', ')||'nessuno'}\nlettura: prima scritta 1,77 s; domanda ${((n-53)/30).toFixed(2)} s; Esempio ${(n/30).toFixed(2)} s\n`;fs.writeFileSync(path.join(d,'misure.txt'),o);console.log(o);
