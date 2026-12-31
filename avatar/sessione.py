# Sessione su scheda grafica: una frase, due versioni in parallelo. Nessuna chiave in questo file. La chiave dell'ingresso arriva chiusa con un
# certificato che nasce qui in memoria e non esce mai; l'uscita si chiude con la chiave pubblica della consegna e si apre solo fuori da qui.
import subprocess as sp,os,time,shutil,glob,sys,json,math,urllib.request as U,base64,hashlib,threading
CFG=json.loads(r'''__CFG__''')
PUBBLICA='''__PUBBLICA__'''
PAC=json.loads(r'''__PACCHETTI__''')   # avatar/pacchetti.json: versioni e impronte fisse, indirette comprese
T0=time.time(); L='/tmp/lavoro'; M='/tmp/ComfyUI/models'; K='/dev/shm/k'; B=CFG.get('cartella','/kaggle'); O=B+'/working'   # su Kaggle cartella e opzioni non ci sono: valgono i valori di serie
def dico(*a): print('[%5ds]'%(time.time()-T0),*a,flush=True)
class Fermo(Exception): pass
def r(c,**k):
    p=sp.run(c,shell=True,capture_output=True,text=True,**k)
    if p.returncode: dico('comando non riuscito:',(p.stdout+p.stderr).strip()[-900:]); raise Fermo('installazione non riuscita')
    return p.stdout
PESI=[('city96/Wan2.1-I2V-14B-480P-gguf','b4b6b3b3f0f64975fb33b1d5d1a46ca24e065f03','wan2.1-i2v-14b-480p-Q4_K_M.gguf','unet','d91f7139acadb42ea05cdf97b311e5099f714f11fbe4d90916500e2f53cbba82'),
 ('Comfy-Org/Wan-2.1','ddc3310a3aea914622253a6ef0f14b114ef62f3d','split_files/model_patches/wan2.1_infiniteTalk_single_fp16.safetensors','model_patches','bf212c5c647eaf1c019b2158d2edf4a360d97e38b746c4bac994fee485e09fc3'),
 ('Comfy-Org/Wan-Animate-2','e7181fe1896b7f2ce34120d1a3663413548240d7','loras/lightx2v_I2V_14B_480p_cfg_step_distill_rank64_bf16.safetensors','loras','85c4a61c30e0497aa44b91d93a893b624708461a56fe5485183b28fa07e2dfb3'),
 ('Comfy-Org/Wan-Animate-2','e7181fe1896b7f2ce34120d1a3663413548240d7','text_encoders/umt5_xxl_fp8_e4m3fn_scaled.safetensors','text_encoders','c3355d30191f1f066b26d93fba017ae9809dce6c627dda5f6a66eaa651204f68'),
 ('Comfy-Org/Wan-Animate-2','e7181fe1896b7f2ce34120d1a3663413548240d7','vae/Wan2_1_VAE_bf16.safetensors','vae','1ab9a32cc2c740f6e39d80d367ce5dcc28db8c71b79b28670546b8973e9d75f9'),
 ('Comfy-Org/Wan-Animate-2','e7181fe1896b7f2ce34120d1a3663413548240d7','clip_vision/clip_vision_h.safetensors','clip_vision','64a7ef761bfccbadbaa3da77366aac4185a6c58fa5de5f589b42a65bcc21f161'),
 ('Kijai/wav2vec2_safetensors','87847d3bc53702afda44078249e7c33e867827c4','wav2vec2-chinese-base_fp16.safetensors','audio_encoders','000813e441020f18cff844c969d2d5d4adc2a5ce46b2db1f23950b05d88805b4')]
COMFY='908b255d84823bcd8449ce149bdd1ef3706a6490'; GGUF='6ea2651e7df66d7585f6ffee804b20e92fb38b8a'
def scarica():
    from concurrent.futures import ThreadPoolExecutor as X
    def uno(q):
        repo,rev,f,dove,sha=q; n=os.path.basename(f); d=f'{M}/{dove}'; os.makedirs(d,exist_ok=True); t=time.time()
        for _ in range(3):
            if sp.run(['aria2c','-q','-x16','-s16','-k4M','--allow-overwrite=true','-d',d,'-o',n,f'https://huggingface.co/{repo}/resolve/{rev}/{f}']).returncode==0: break
        h=sp.run(['sha256sum',f'{d}/{n}'],capture_output=True,text=True).stdout[:64]
        if h!=sha: raise Fermo('un modello non si scarica o ha un\'impronta diversa')
        dico('modello pronto,','%.1f GB'%(os.path.getsize(f'{d}/{n}')/1e9),'in %.0f s'%(time.time()-t))
    with X(3) as x: list(x.map(uno,PESI))
def mancanti(blocco,versione):
    """Pacchetti da installare: come pip, si tiene quello della macchina se va bene, altrimenti la versione fissa e cio che le serve."""
    from pip._vendor.packaging.requirements import Requirement; from pip._vendor.packaging.utils import canonicalize_name
    via,coda={},list(blocco['radici'])
    while coda:
        q=Requirement(coda.pop(0)); nome=canonicalize_name(q.name)
        if nome in via or (q.marker and not q.marker.evaluate({'extra':''})): continue
        v=versione(nome)
        if v and q.specifier.contains(v,prereleases=True): continue
        via[nome]=blocco['pacchetti'][nome]; coda+=via[nome]['r']
    return ''.join('%s==%s %s\n'%(k,x['v'],' '.join('--hash=sha256:'+h for h in x['h'])) for k,x in sorted(via.items()))
def installa():
    from importlib import metadata
    def ce(x):
        try: return metadata.version(x)
        except metadata.PackageNotFoundError: return None
    r('apt-get -qq install -y aria2')
    r(f'git clone -q https://github.com/Comfy-Org/ComfyUI /tmp/ComfyUI && cd /tmp/ComfyUI && git checkout -q {COMFY}')
    r(f'git clone -q https://github.com/city96/ComfyUI-GGUF /tmp/ComfyUI/custom_nodes/ComfyUI-GGUF && cd /tmp/ComfyUI/custom_nodes/ComfyUI-GGUF && git checkout -q {GGUF}')
    q=mancanti(PAC,ce); open('/tmp/req.txt','w').write(q)
    if q: r(f'{sys.executable} -m pip install -q --no-input --no-deps --require-hashes --only-binary=:all: -r /tmp/req.txt')
    dico('programmi pronti,',q.count('\n'),'pacchetti a versione fissa')
SRV={}
def api(p,d=None,s=0): return json.loads(U.urlopen(U.Request(f'http://127.0.0.1:{8188+s}'+p,data=json.dumps(d).encode() if d else None,headers={'Content-Type':'application/json'}),timeout=60).read())
def accendi(s):
    e=dict(os.environ,CUDA_VISIBLE_DEVICES=str(s),HF_HUB_OFFLINE='1',PYTORCH_CUDA_ALLOC_CONF='expandable_segments:True')
    SRV[s]=sp.Popen([sys.executable,'main.py','--listen','127.0.0.1','--port',str(8188+s),'--database-url',f'sqlite:////tmp/db{s}.sqlite','--input-directory',L+'/in','--output-directory',L+'/out','--temp-directory',L+f'/t{s}','--disable-api-nodes','--disable-metadata','--preview-method','none']+CFG.get('opzioni',[]),cwd='/tmp/ComfyUI',stdout=open(f'/tmp/comfy{s}.log','w'),stderr=sp.STDOUT,env=e)
    for _ in range(150):
        if SRV[s].poll() is not None: break
        try: api('/system_stats',s=s); dico('scheda',s,'pronta'); return
        except Exception: time.sleep(2)
    raise Fermo('il programma di calcolo non parte')
def esegui(g,nome,s):
    t=time.time(); pid=api('/prompt',{'prompt':g},s)['prompt_id']
    while True:
        time.sleep(5)
        if SRV[s].poll() is not None: raise Fermo('il programma di calcolo si è chiuso')
        try: h=api('/history/'+pid,s=s)
        except Exception: continue
        if pid in h:
            if h[pid]['status']['status_str']!='success': raise Fermo('calcolo non riuscito, di solito per la memoria')
            dico('versione',nome,'fatta in %.0f s'%(time.time()-t)); return
n=lambda c,**i:{'class_type':c,'inputs':i}
def grafo(voce,testo,fot,seme,pref):
    c=CFG['parla']; g={'1':n('UnetLoaderGGUF',unet_name='wan2.1-i2v-14b-480p-Q4_K_M.gguf'),
     '2':n('LoraLoaderModelOnly',model=['1',0],lora_name='lightx2v_I2V_14B_480p_cfg_step_distill_rank64_bf16.safetensors',strength_model=1),
     '2b':n('ModelSamplingSD3',model=['2',0],shift=c['shift']),
     '3':n('CLIPLoader',clip_name='umt5_xxl_fp8_e4m3fn_scaled.safetensors',type='wan',device='default'),'4':n('VAELoader',vae_name='Wan2_1_VAE_bf16.safetensors'),
     '5':n('ModelPatchLoader',name='wan2.1_infiniteTalk_single_fp16.safetensors'),'6':n('AudioEncoderLoader',audio_encoder_name='wav2vec2-chinese-base_fp16.safetensors'),
     '7':n('LoadImage',image='foto.png'),'8':n('LoadAudio',audio=voce),'9':n('AudioEncoderEncode',audio_encoder=['6',0],audio=['8',0]),
     '10':n('CLIPTextEncode',clip=['3',0],text=testo),'11':n('ConditioningZeroOut',conditioning=['10',0]),
     'cv':n('CLIPVisionLoader',clip_name='clip_vision_h.safetensors'),'cw':n('CLIPVisionEncode',clip_vision=['cv',0],image=['7',0],crop='center'),'s':n('KSamplerSelect',sampler_name='euler')}
    acc=None
    for p in range(1+max(0,math.ceil((fot-81)/72))):   # pezzi da 81 fotogrammi con 9 in comune
        q=lambda x:f'{x}_{p}'
        i=dict(mode='single_speaker',model=['2b',0],model_patch=['5',0],positive=['10',0],negative=['11',0],vae=['4',0],width=CFG['lato'],height=CFG['lato'],length=81,clip_vision_output=['cw',0],start_image=['7',0],audio_encoder_output_1=['9',0],motion_frame_count=9,audio_scale=c['voce'])
        if acc: i['previous_frames']=acc
        g[q('t')]=n('WanInfiniteTalkToVideo',**i); g[q('sc')]=n('BasicScheduler',model=[q('t'),0],scheduler='simple',steps=c['passi'],denoise=1); g[q('r')]=n('RandomNoise',noise_seed=seme+p)
        g[q('g')]=n('CFGGuider',model=[q('t'),0],positive=[q('t'),1],negative=[q('t'),2],cfg=1); g[q('k')]=n('SamplerCustomAdvanced',noise=[q('r'),0],guider=[q('g'),0],sampler=['s',0],sigmas=[q('sc'),0],latent_image=[q('t'),3])
        g[q('d')]=n('VAEDecode',samples=[q('k'),0],vae=['4',0])
        if acc: g[q('f')]=n('ImageFromBatch',image=[q('d'),0],batch_index=[q('t'),4],length=4096); g[q('b')]=n('ImageBatch',image1=acc,image2=[q('f'),0]); acc=[q('b'),0]
        else: acc=[q('d'),0]
    g['z']=n('ImageFromBatch',image=acc,batch_index=0,length=fot); g['zz']=n('SaveImage',images=['z',0],filename_prefix=pref); return g
def chiave():
    os.makedirs(K,mode=0o700,exist_ok=True)
    r(f'openssl req -x509 -newkey rsa:3072 -nodes -keyout {K}/p.pem -out {K}/c.pem -days 2 -subj /CN=lavoro')
    dico('certificato di questa sessione, sigla',CFG['sigla']); dico('CERT',open(K+'/c.pem').read().replace('\n','|')); t=time.time(); g=0
    while time.time()-t<CFG.get('attesa_chiave',1500):
        g+=1
        try:
            m=U.urlopen(CFG['canale'],timeout=30).read(20000)
            p=sp.run(['openssl','cms','-decrypt','-binary','-inform','DER','-recip',K+'/c.pem','-inkey',K+'/p.pem'],input=base64.b64decode(m),capture_output=True)
            if p.returncode==0 and len(p.stdout)==64: open(K+'/i','wb').write(p.stdout); os.remove(K+'/p.pem'); dico('chiave ricevuta'); return
        except Exception: pass
        if g%6==1: dico('aspetto la chiave')
        time.sleep(CFG.get('passo_chiave',10))
    raise Fermo('la chiave non è arrivata')
def apri():
    e=(glob.glob(B+'/input/**/ingresso.enc',recursive=True) or [None])[0]
    if not e or hashlib.sha256(open(e,'rb').read()).hexdigest()!=CFG['impronta']: raise Fermo('ingresso assente o diverso dal previsto')
    os.makedirs(L+'/in',exist_ok=True); os.makedirs(L+'/fin',exist_ok=True); r(f'set -o pipefail; openssl enc -d -aes-256-cbc -pbkdf2 -md sha256 -pass file:{K}/i -in {e} | tar -xf - -C {L}/in',executable='/bin/bash'); os.remove(K+'/i'); dico('ingresso aperto')
def chiudi():
    """Stesso formato di lungo/consegna.sh: tar cifrato con una chiave a caso, chiusa con quella pubblica. Nome temporaneo e poi quello vero."""
    open(K+'/u.pem','w').write(PUBBLICA)
    r(f'set -eo pipefail; openssl rand -hex 32 > {K}/u; tar -C {L}/fin -cf - . | openssl enc -aes-256-cbc -pbkdf2 -md sha256 -pass file:{K}/u -out {O}/tmp.enc; openssl pkeyutl -encrypt -pubin -inkey {K}/u.pem -pkeyopt rsa_padding_mode:oaep -pkeyopt rsa_oaep_md:sha256 -in {K}/u -out {O}/tmp.key; mv {O}/tmp.enc {O}/uscita.enc; mv {O}/tmp.key {O}/uscita.key; rm -f {K}/u',executable='/bin/bash')
    dico('uscita cifrata, %.1f MB'%(os.path.getsize(O+'/uscita.enc')/1e6))
esito='errore imprevisto'
try:
    installa(); chiave(); apri(); scarica();   # i programmi di terzi si installano prima che esistano certificato e chiave: volto e voce sono ancora chiusi
    testo=open(L+'/in/testo.txt',encoding='utf8').read().strip(); blocco=threading.Lock(); male=[]
    def giro(s,seme,scheda=None):
        q=s if scheda is None else scheda   # di serie una scheda per versione
        try:
            nome='v%d'%(s+1); q in SRV or accendi(q); esegui(grafo('voce.wav',testo,CFG['fotogrammi'],seme,nome),nome,q)
            with blocco:
                r(f'ffmpeg -v error -y -framerate {CFG["fps"]} -i {L}/out/{nome}_%05d_.png -i {L}/in/voce.wav -map 0:v -map 1:a -c:v libx264 -crf 10 -preset slow -pix_fmt yuv420p -c:a aac -b:a 192k -shortest {L}/fin/{nome}.mp4'); chiudi()
        except Exception as e: male.append(1); dico('scheda',s,'ferma:',e if isinstance(e,Fermo) else type(e).__name__)
    entro=CFG.get('in_fila')   # con una scheda sola: secondi entro cui finire. Le versioni vanno una dopo l'altra, e la seconda parte solo se ci sta
    if entro:
        fatte=durata=0
        for s,x in enumerate(CFG['semi']):
            t=time.time()
            if s and (male or t-T0+durata*1.1>entro): dico('altra versione saltata: non sta nel tempo o la prima non è riuscita'); break
            giro(s,x,0); fatte+=1; durata=time.time()-t
    else:
        tt=[threading.Thread(target=giro,args=x) for x in enumerate(CFG['semi'])]; fatte=len(tt)
        for x in tt: x.start(); time.sleep(40)   # sfalsate: i modelli passano dalla memoria uno alla volta
        for x in tt: x.join()
    esito='riuscito, %d versioni'%(fatte-len(male)) if len(male)<fatte else 'nessuna versione riuscita'
except Fermo as e: esito=str(e)
except Exception as e: esito='errore imprevisto, '+type(e).__name__
finally:
    for x in SRV.values(): x.kill()
    for d in (L,K,'/tmp/ComfyUI'): shutil.rmtree(d,ignore_errors=True)
    for f in glob.glob(O+'/tmp.*'): os.remove(f)
    dico('FINE:',esito)
