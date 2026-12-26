// SOLO IN QUESTO RAMO: Tre dirigenti per TikTok senza e con la pausa prima dell esito, suono generato da noi, nessuna musica e nessun segreto
const fs=require('fs'),{execFileSync:x}=require('child_process'),A='tutorial/assets/',U='pausa';fs.mkdirSync(U,{recursive:true});
const b=JSON.parse(fs.readFileSync('video/fotogrammi/kpi.json'));Object.assign(b,{musica:false,id:'collaudo-pausa',logo:A+'logo.png',cuore:A+'cuore.png'});delete b.foto;
const q=(f)=>+x('ffprobe',['-v','error','-show_entries','format=duration','-of','csv=p=0',f]).toString();
for(const n of ['prima','dopo']){const d=JSON.parse(JSON.stringify(b));if(n==='dopo')d.racconto.arrivo.pausa=true;fs.writeFileSync(`${U}/${n}.json`,JSON.stringify(d));
x('node',['video/hf-reel.js',`${U}/${n}.json`,'hf-'+n,`${U}/${n}-muto.mp4`,'tiktok'],{stdio:'inherit'});x('node',['video/suono.js',`${U}/${n}-muto.mp4`,`${U}/${n}-muto.tempi.json`,`${U}/${n}.mp4`],{stdio:'inherit'});
const t=JSON.parse(fs.readFileSync(`${U}/${n}-muto.tempi.json`)),C0=t.tagli[3];
if(n==='dopo'){const a=C0+0.6,z=C0+1.14;fs.renameSync(`${U}/dopo.mp4`,`${U}/dopo-intero.mp4`);   // il suono trattiene il fiato: scende in 80 ms e torna pieno sul colpo
x('ffmpeg',['-y','-v','error','-i',`${U}/dopo-intero.mp4`,'-c:v','copy','-af',`volume='if(lt(t,${a}),1,if(lt(t,${a}+0.08),1-0.95*(t-${a})/0.08,if(lt(t,${z}),0.05,1)))':eval=frame`,'-c:a','aac','-b:a','192k',`${U}/dopo.mp4`])}
x('ffmpeg',['-y','-v','error','-ss',String(C0-3),'-i',`${U}/${n}.mp4`,'-c:v','libx264','-crf','18','-c:a','aac',`${U}/${n}-finale.mp4`]);
x('ffmpeg',['-y','-v','error','-ss',String(C0),'-t','4.2','-i',`${U}/${n}.mp4`,'-vf','fps=5,scale=300:-1,tile=7x3:padding=6','-frames:v','1',`${U}/foglio-${n}.png`]);console.log(n,'durata',q(`${U}/${n}.mp4`),'arrivo',C0,JSON.stringify(t.tagli))}
