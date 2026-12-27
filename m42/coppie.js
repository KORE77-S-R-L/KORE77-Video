// node coppie.js: due frasi vicine della stessa presa, unite con la loro pausa, solo per misurare l'enfasi del tratto che si sente (presa 98)
const fs=require('fs'),{execFileSync:ex}=require('child_process'),J=f=>JSON.parse(fs.readFileSync(f)),OFF=Object.values(J('mappa42.json')).flat().length;
for(const [c,a,n] of [['/tmp/c1',25,111],['/tmp/c2',29,211]]){const P=J(c+'/fin/prese42.json'),g=z=>`${c}/r/gen/4-${P.OFF+z}-${n}.wav`,p=P[n].frasi[a].pausa;
 ex('ffmpeg',['-v','error','-y','-i',g(a),'-i',g(a+1),'-filter_complex',`[0]apad=pad_dur=${p}[x];[x][1]concat=n=2:v=0:a=1`,'-ar','48000','-ac','1','-c:a','pcm_s24le',`/tmp/r/gen/4-${OFF+a}-98.wav`],{stdio:['ignore','inherit','inherit']});console.log('coppia',a,a+1,'pausa',p)}
