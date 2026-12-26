// monta2.js cartella uscita.mp4 [scala fotogrammi]: scritte sopra la seconda scena. Prima "sul sito risulta disponibile", da 1,8 s la domanda.
const {execFileSync:x}=require('child_process'),fs=require('fs');const [dir,out]=process.argv.slice(2),F='video/font/';
const n=fs.readdirSync(dir).filter(f=>/^q\d{4}\.png$/.test(f)).length,uno=n<20;
const W=1080,H=1920,b=Buffer.alloc(W*H*4);for(let y=0;y<H;y++){const u=Math.max(0,Math.min(1,(y-1010)/200)),k=u*u*(3-2*u);for(let i=0;i<W;i++){const o=(y*W+i)*4;b[o]=12;b[o+1]=14;b[o+2]=22;b[o+3]=Math.round(255*.80*k)}}fs.writeFileSync('g.raw',b);
x('ffmpeg',['-v','error','-y','-f','rawvideo','-pix_fmt','rgba','-s','1080x1920','-i','g.raw','-frames:v','1','-update','1','g.png']);
const S=1.75,G=[['SUL SITO RISULTA','DISPONIBILE'],['E CHI LO DICE','AL CLIENTE?']];G.flat().forEach((t,i)=>fs.writeFileSync(`t${i}.txt`,t));fs.writeFileSync('e.txt','Esempio');fs.writeFileSync('r.txt','Sul sito è ancora disponibile');const RIGA=process.argv.includes('riga'),SR=2.75;      // riga piccola quando il coperchio ha coperto il cartello
fs.writeFileSync('o.txt','E-COMMERCE MODA'.split('').join('\u200a'));
const T=(f,file,s,c,Y,al)=>`drawtext=fontfile=${F+f}:textfile=${file}:fontsize=${s}:fontcolor=${c}:x=72:y=${Y}${al||''}`;
const filtro=tt=>'[0:v]scale=1080:1920:flags=lanczos[q];[1:v]format=rgba[g];[q][g]overlay=0:0,drawbox=x=72:y=1128:w=120:h=4:color=0xE3C987:t=fill,'+[T('Montserrat-Bold.otf','o.txt',46,'0xE3C987','1196-ascent'),
 ...[0,1].map(i=>T('Montserrat-ExtraBold.otf',`t${i}.txt`,72,'0xFFFBF4',`${1284+i*80}-ascent`,`:alpha='1-min(1\\,max(0\\,(${tt}-${S})/0.001))'`)),
 ...[0,1].map(i=>T('Montserrat-ExtraBold.otf',`t${i+2}.txt`,72,'0xFFFBF4',`${1284+i*80}-ascent`,`:alpha='min(1\\,max(0\\,(${tt}-${S})/0.001))'`)),
 ...(process.argv.includes('senza-esempio')?[]:[T('Inter-Regular.otf','e.txt',46,'0xD5D2CE','1446-ascent')]),...(RIGA?[T('Inter-Bold.otf','r.txt',42,'0xE3C987','1446-ascent',`:alpha='min(1\,max(0\,(${tt}-${SR})/0.2))'`).replace('x=72','x=300')]:[])].join(',')+',format=yuv420p[z]';
if(uno)for(const f of fs.readdirSync(dir).filter(f=>/^q\d{4}\.png$/.test(f)))x('ffmpeg',['-v','error','-y','-i',dir+'/'+f,'-i','g.png','-filter_complex',filtro((+f.slice(1,5)/30).toFixed(3)),'-map','[z]','-frames:v','1','-update','1',`${out}_${f}`],{stdio:['ignore','inherit','inherit']});
else x('ffmpeg',['-v','error','-y','-framerate','30','-i',dir+'/q%04d.png','-loop','1','-framerate','30','-i','g.png','-filter_complex',filtro('t'),'-map','[z]','-frames:v',String(n),'-c:v','libx264','-preset','slow','-crf','16','-colorspace','bt709','-color_primaries','bt709','-color_trc','bt709','-movflags','+faststart',out],{stdio:['ignore','inherit','inherit']});
