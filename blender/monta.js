// monta.js cartella posizioni.json uscita : scritte sopra la scena (occhiello, titolo, "esempio", velo scuro). Due copie: titolo gia pieno al fotogramma 0 e copia con i tempi della copertina piatta.
const {execFileSync:x}=require('child_process'),fs=require('fs');const [dir,out]=process.argv.slice(2),F='video/font/';
const n=fs.readdirSync(dir).filter(f=>/^q\d{4}\.png$/.test(f)).length;if(n!==172)throw 'fotogrammi '+n;for(let i=0;i<n;i++)if(!fs.statSync(`${dir}/q${String(i).padStart(4,'0')}.png`).size)throw 'vuoto '+i;
// fotogramma 68: il bordo del cartellino spunta per pochi pixel nella fessura fra i pacchi di sopra; quel punto si prende dal fotogramma 67
x('ffmpeg',['-v','error','-y','-i',dir+'/q0068.png','-i',dir+'/q0067.png','-filter_complex','[1]crop=20:22:317:144[p];[0][p]overlay=317:144','-frames:v','1','-update','1','q68.png']);fs.copyFileSync('q68.png',dir+'/q0068.png');
['UN ORDINE NON ARRIVA','AL GESTIONALE: CHI PUÒ','INTERVENIRE DA VOI?'].forEach((t,i)=>fs.writeFileSync(`t${i}.txt`,t));
const W=1080,H=1920,b=Buffer.alloc(W*H*4);for(let y=0;y<H;y++){const u=Math.max(0,Math.min(1,(y-900)/170)),k=u*u*(3-2*u);for(let i=0;i<W;i++){const o=(y*W+i)*4;b[o]=12;b[o+1]=14;b[o+2]=22;b[o+3]=Math.round(255*.74*k)}}fs.writeFileSync('g.raw',b);
x('ffmpeg',['-v','error','-y','-f','rawvideo','-pix_fmt','rgba','-s','1080x1920','-i','g.raw','-frames:v','1','g.png']);
for(const [nome,occ,anima] of [['scena-3d','KORE77 INSIGHTS',false],['scena-confronto','ORDINE NON ARRIVATO',true]]){fs.writeFileSync('e.txt',anima?'esempio':'Ordini di esempio');fs.writeFileSync('o.txt',occ.split('').join('\u200a'));
 const T=(f,file,s,c,X,Y,al)=>`drawtext=fontfile=${F+f}:textfile=${file}:fontsize=${s}:fontcolor=${c}:x=${X}:y=${Y}${al||''}`;
 const fc='[1:v]format=rgba[g];[0:v][g]overlay=0:0[a];[a]drawbox=x=72:y=992:w=120:h=4:color=0xE3C987:t=fill,'+[T('Montserrat-Bold.otf','o.txt',anima?30:49,'0xE3C987',72,anima?1020:'1064-ascent'),
  ...[0,1,2].map(i=>T('Montserrat-ExtraBold.otf',`t${i}.txt`,56,'0xFFFBF4',72,anima?`'${1119+i*67}-ascent+24*pow(1-min(1\\,max(0\\,(t-${.12+i*.12})/0.45))\\,3)'`:`${1152+i*67}-ascent`,anima?`:alpha='min(1\\,max(0\\,(t-${.12+i*.12})/0.3))'`:'')),
  T('Inter-Regular.otf','e.txt',anima?34:47,anima?'0xFFFBF4':'0xD5D2CE',anima?'960-tw':72,anima?1020:'1660-ascent')].join(',')+',format=yuv420p[z]';
 x('ffmpeg',['-v','error','-y','-framerate','30','-i',dir+'/q%04d.png','-loop','1','-framerate','30','-i','g.png','-filter_complex',fc,'-map','[z]','-frames:v','172','-c:v','libx264','-preset','slow','-crf','16','-colorspace','bt709','-color_primaries','bt709','-color_trc','bt709','-movflags','+faststart',`${out}/${nome}.mp4`],{stdio:['ignore','inherit','inherit']})}
