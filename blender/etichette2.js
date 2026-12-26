// etichette: NUMERO al posto di TAGLIA, e scontrino
const {execFileSync:x}=require('child_process'),fs=require('fs');
const ff=a=>x('ffmpeg',['-v','error','-y',...a]);const D='blender/etichette/',B='video/font/Inter-Bold.otf',R='video/font/Inter-Regular.otf';
fs.writeFileSync('x0.txt','NUMERO'.split('').join('\u200a'));
for(const k of [37,38,39,40,41,42,43]){ff(['-i',D+`s2_${k}.png`,'-vf',`drawbox=x=40:y=40:w=440:h=90:color=0xF4EFE4:t=fill,drawtext=fontfile=${B}:textfile=x0.txt:fontsize=62:fontcolor=0x1A1F2C:x=56:y=112-ascent`,'-frames:v','1','-update','1',`x${k}.png`]);fs.copyFileSync(`x${k}.png`,D+`s2_${k}.png`);fs.unlinkSync(`x${k}.png`)}
['CASSA 1','N. 41     1 PAIO','VENDUTO','SABATO'].forEach((t,i)=>fs.writeFileSync(`y${i}.txt`,t));
const T=(f,i,s,c,X,Y)=>`drawtext=fontfile=${f}:textfile=y${i}.txt:fontsize=${s}:fontcolor=${c}:x=${X}:y=${Y}-ascent`;
let tr='';for(let i=0;i<34;i++)tr+=`,drawbox=x=${50+i*27}:y=136:w=15:h=4:color=0x55524C:t=fill`;
ff(['-f','lavfi','-i','color=0xFCFAF5:s=1000x600','-vf',[T(R,0,62,'0x2A2A2A',50,98),T(R,1,62,'0x2A2A2A','950-tw',98)].join(',')+tr+','+[T(B,2,190,'0xA3241A','(1000-tw)/2',334),T(B,3,190,'0xA3241A','(1000-tw)/2',524)].join(','),'-frames:v','1','-update','1',D+'s2_scontrino.png']);
for(const f of fs.readdirSync('.'))if(/^[xy]\d\.txt$/.test(f))fs.unlinkSync(f);
