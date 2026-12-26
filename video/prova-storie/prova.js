// SOLO IN QUESTO RAMO: fotogrammi fermi delle tre storie, verticale e 4:5, un foglio per storia e formato
const fs=require('fs'),path=require('path'),{pathToFileURL}=require('url'),{execFileSync}=require('child_process'),ORIG=path.join(__dirname,'../hf-reel.js'),COPIA=path.join(__dirname,'../hf-reel-copia.js'),A=path.join(__dirname,'../../tutorial/assets'),U=path.resolve('fotogrammi');
fs.mkdirSync(U,{recursive:true});
// il formato si sceglie solo in main(): copia di servizio che lo espone, come fa main()
fs.writeFileSync(COPIA,fs.readFileSync(ORIG,'utf8')+`\nmodule.exports.formato = f => { G = GEO[f]; H = G.H; TT = f === 'tiktok'; TTM = TT; };\n`);const H=require(COPIA);
(async()=>{const b=await require('puppeteer-core').launch({executablePath:process.env.HYPERFRAMES_BROWSER_PATH,headless:true,args:['--allow-file-access-from-files','--no-sandbox','--disable-lcd-text']});let ko=0;
try{for(const [f,h] of [['reel45',1350],['tiktok',1920]]){const p=await b.newPage();await p.setViewport({width:1080,height:h});p.on('pageerror',e=>{ko++;console.log('ERRORE PAGINA '+e.message)});
for(const k of ['resi','ai','algoritmo']){const d=Object.assign({id:'prova',modello:'avorio',musica:false,logo:path.join(A,'logo.png'),cuore:path.join(A,'cuore.png')},require('./'+k+'.json')),dir=path.join('/tmp/storie',f+'-'+k);
H.formato(f);if(f==='tiktok')d.modello='notte';const dur=H.progetto(d,dir,'reel').dur;const pag=fs.readFileSync(path.join(dir,'index.html'),'utf8');if(!new RegExp('height: ?'+h+'px').test(pag)&&!pag.includes('data-height="'+h+'"')){ko++;console.log('FORMATO SBAGLIATO '+f+' '+k)}await p.goto(pathToFileURL(path.join(dir,'index.html')).href);await p.evaluate(()=>document.fonts.ready);
const t=[0,1.4,2.6,4.4,5.6,7,8.4,9.6,10.6,11.6,12.6,13.8,14.8,15.6,16.6,17.6,18.8,20.2,21.2,dur-4,dur-0.5];
for(let i=0;i<t.length;i++){await p.evaluate(s=>{tl.seek(s,false);document.querySelectorAll('.clip').forEach(e=>{const a=+e.dataset.start,q=+e.dataset.duration;e.style.visibility=s>=a-1e-6&&s<a+q-1e-6?'visible':'hidden'})},t[i]);await p.screenshot({path:path.join(U,f+'-'+k+'-'+String(i).padStart(2,'0')+'.png')})}
console.log(f,k,'durata',dur,'istanti',t.map(x=>x.toFixed(1)).join(' '));
execFileSync('ffmpeg',['-y','-v','error','-i',path.join(U,f+'-'+k+'-%02d.png'),'-vf','scale=400:-1,tile=7x3:padding=8','-frames:v','1',path.join(U,'foglio-'+f+'-'+k+'.png')])}}
}finally{await b.close()}process.exit(ko?1:0)})().catch(e=>{console.error(e);process.exit(1)});
