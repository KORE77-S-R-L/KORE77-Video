// fruscio, tagli e buchi: conversione contro presa di partenza (regola 3 di audit)
const L=require('./ltas.js');const E=(x,n=480)=>{const e=[];for(let i=0;i+n<=x.length;i+=n){let q=0;for(let k=0;k<n;k++)q+=x[i+k]**2;e.push(10*Math.log10(q/n+1e-14))}return e};
const mis=f=>{const x=L.pcm(f),e=E(x),pk=[...e].sort((a,b)=>a-b)[e.length*.95|0],r=e.map(v=>v-pk);
const giu=[...r].sort((a,b)=>a-b);const fondo=giu[giu.length*.05|0];
let buchi=0,run=0;for(let i=1;i<r.length;i++){if(r[i]<-40)run++;else{if(run>=2&&run<=8&&r[i-run-1]>-15&&r[i]>-15)buchi++;run=0}}
// fruscio nella voce: energia sopra 6 kHz rispetto al totale nei tratti sonori (differenza prima ripetuta)
let hi=0,to=0;for(let i=0;i<e.length;i++)if(r[i]>-12)for(let k=4;k<480;k++){const j=i*480+k;const d=x[j]-4*x[j-1]+6*x[j-2]-4*x[j-3]+x[j-4];hi+=d*d;to+=x[j]*x[j]}
let cl=0;for(const v of x)if(Math.abs(v)>.985)cl++;
let salti=0;for(let i=1;i<r.length-1;i++)if(r[i-1]>-10&&r[i]<-32)salti++;
return{fondo:+fondo.toFixed(1),acuti:+(10*Math.log10(hi/to)).toFixed(1),buchi,tagli:salti,clip:cl,s:+(x.length/48000).toFixed(1)}};
for(const f of process.argv.slice(2))console.log(f.padEnd(34),JSON.stringify(mis(f)));
