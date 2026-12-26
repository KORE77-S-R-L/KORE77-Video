const {execFileSync:x}=require('child_process');const [,,d,p]=process.argv;const W=270,H=480;
const f=i=>x('ffmpeg',['-v','error','-i',`${d}/${p}${String(i).padStart(4,'0')}.png`,'-vf',`scale=${W}:${H}:flags=area,format=rgb24`,'-f','rawvideo','-'],{maxBuffer:1e8});
const c={};const g=i=>c[i]||(c[i]=f(i));
for(const b of [17,34,51,68,85]){for(const i of [b-2,b-1,b,b+1]){const A=g(i),B=g(i+1);let s=[0,0,0],a=0,q=[0,0,0,0];for(let k=0;k<A.length;k++){const e=B[k]-A[k];s[k%3]+=e;a+=Math.abs(e);q[Math.floor(k/A.length*4)]+=Math.abs(e);}const n=A.length;console.log(`${i}>${i+1}${i+1==b?' GIUNTA':''} ass ${(a/n).toFixed(2)} medio RGB ${s.map(v=>(v/n*3).toFixed(2))} quarti ${q.map(v=>(v/n*4).toFixed(2))}`);}}
