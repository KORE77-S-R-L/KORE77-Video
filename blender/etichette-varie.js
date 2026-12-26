// etichette di spedizione inventate, diverse fra loro: al posto del testo righe di parole illeggibili, codici che non corrispondono a niente
const {execFileSync:x}=require('child_process');let s=2026;const r=()=>(s=(s*1103515245+12345)&0x7fffffff)/0x7fffffff,i=(a,b)=>a+Math.floor(r()*(b-a+1));
for(let k=0;k<16;k++){const f=[],W=900,H=600,alta=k%3===2,ink=['0x1c1c1c','0x26282c','0x33302c'][k%3];const b=(X,Y,w,h,c=ink)=>f.push(`drawbox=x=${X}:y=${Y}:w=${w}:h=${h}:color=${c}:t=fill`);
 const riga=(X,Y,L,h,c)=>{let p=X;while(p<X+L){const w=i(h,h*5);if(p+w>X+L)break;for(let q=p;q<p+w;q+=Math.round(h*.62))b(q,Y+(r()<.25?-Math.round(h*.25):0),Math.round(h*.42),h+(r()<.2?Math.round(h*.25):0),c);p+=w+Math.round(h*.7)}};
 const barre=(X,Y,L,h)=>{let p=X;while(p<X+L){const w=4*i(1,3);b(p,Y,w,h);p+=w+4*i(1,3)}};
 const qr=(X,Y,m)=>{for(let a=0;a<17;a++)for(let c=0;c<17;c++)if(!((a<8&&c<8)||(a>8&&c<8)||(a<8&&c>8))&&r()<.5)b(X+a*m,Y+c*m,m,m);for(const [a,c] of [[0,0],[10,0],[0,10]]){b(X+a*m,Y+c*m,7*m,7*m);b(X+(a+1)*m,Y+(c+1)*m,5*m,5*m,'0xF4F2EC');b(X+(a+2)*m,Y+(c+2)*m,3*m,3*m)}};
 if(alta){b(30,30,840,84);riga(60,56,360,30,'0xF4F2EC');barre(60,330,780,170);riga(260,530,380,24);for(let j=0;j<4;j++)riga(60,150+j*42,i(300,520),20,'0x55575c')}
 else if(k%3===1){qr(50,60,16);for(let j=0;j<5;j++)riga(370,70+j*50,i(260,470),j?20:32,j?'0x55575c':ink);b(40,370,820,4);barre(60,400,560,130);riga(60,550,320,18);b(690,400,150,130);b(702,412,126,106,'0xF4F2EC')}
 else{for(let j=0;j<4;j++)riga(50,50+j*48,i(280,500),j===1?30:20,j===1?ink:'0x55575c');b(40,260,820,4);b(600,40,4,220);riga(630,60,220,44);riga(630,130,180,20,'0x55575c');barre(50,300,470,190);riga(50,520,300,18);qr(590,300,15)}
 x('ffmpeg',['-v','error','-y','-f','lavfi','-i',`color=${['0xF4F2EC','0xEFEBE0','0xF2F3F3'][k%3]}:s=${W}x${H}`,'-vf',f.join(','),'-frames:v','1','-update','1',`blender/etichette/w${String(k).padStart(2,'0')}.png`])}
