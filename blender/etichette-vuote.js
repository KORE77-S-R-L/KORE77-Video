// etichette senza scritte per la libreria delle riprese: restano solo codice a barre e disegno, il testo lo mette il montaggio
const {execFileSync:x}=require('child_process');const D='blender/etichette/';
const vf=(a,b,f)=>x('ffmpeg',['-v','error','-y','-i',D+a,'-vf',f,'-frames:v','1','-update','1',D+b]);
for(let k=0;k<16;k++){const n=String(k).padStart(2,'0');vf(`e${n}.png`,`v${n}.png`,'drawbox=x=0:y=0:w=900:h=132:color=0xF6F4EF:t=fill,drawbox=x=0:y=142:w=560:h=250:color=0xF6F4EF:t=fill,drawbox=x=0:y=534:w=560:h=66:color=0xF6F4EF:t=fill')}
for(const k of [37,38,39,40,41,42,43])vf(`s2_${k}.png`,`v2_${k}.png`,'drawbox=x=36:y=36:w=480:h=430:color=0xF4EFE4:t=fill');
x('ffmpeg',['-v','error','-y','-f','lavfi','-i','color=0x9A2A1E:s=1000x434','-frames:v','1','-update','1',D+'v2_rosso.png']);
