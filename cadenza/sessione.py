# Addestramento della cadenza su una scheda grafica gratuita: un piccolo adattamento (LoRA) della voce di serie, poi il confronto e l'esame con frasi mai
# viste. Nessuna chiave e nessun dato in questo file. Prima si installa e si scarica tutto, poi nasce in memoria il certificato, arriva la chiave chiusa
# e solo allora si aprono i dati. A ogni giro e a ogni voce provata il lavoro fatto si chiude con la chiave pubblica della consegna e si annuncia: chi
# segue lo porta via subito. Se nell'ingresso c'è già un lavoro a metà si riparte da lì. Il log è pubblico: dico() non riceve mai testi, misure o errori.
import subprocess as sp,os,time,shutil,glob,sys,json,math,base64,hashlib,random,threading,_thread,urllib.request as U
CFG=json.loads(r'''__CFG__''')
PUBBLICA='''__PUBBLICA__'''
PAC=json.loads(r'''__PACCHETTI__''')   # cadenza/pacchetti.json
T0=time.time(); BASH='/bin/bash'; L='/tmp/lavoro'; K='/dev/shm/k'; P='/tmp/pesi'; B=CFG['cartella']; O=B+'/working'; IN=L+'/in'; FIN=L+'/fin'
os.environ.update(TQDM_DISABLE='1',TOKENIZERS_PARALLELISM='false',PYTORCH_CUDA_ALLOC_CONF='expandable_segments:True',HF_HUB_DISABLE_PROGRESS_BARS='1')
def dico(*a): print('[%5ds]'%(time.time()-T0),*a,flush=True)
class Fermo(BaseException): pass   # non Exception: le funzioni che scartano una presa storta non lo devono inghiottire
aperto=False
def r(c):
    p=sp.run([BASH,'-c','set -eo pipefail; '+c],capture_output=True,text=True,errors='replace')
    if p.returncode:
        if not aperto: print('[installa]',(p.stdout+p.stderr).strip()[-900:].replace('\n',' | '),flush=True)   # qui i dati sono ancora chiusi
        raise Fermo('installazione non riuscita' if not aperto else 'un comando non è riuscito')
    return p.stdout
# ---------- memoria e tempo: ci si ferma prima che la macchina cada, il lavoro fatto è già al sicuro
poca=False
def libera(): return [int(x.split()[1]) for x in open('/proc/meminfo') if x.startswith('MemAvailable')][0]/2**20
def guardia():
    global poca; male=0
    while True:
        try: male=male+1 if libera()<CFG['ram_minima'] else 0
        except Exception: return
        if male>=2: poca=True; _thread.interrupt_main(); return
        time.sleep(1)
def tempo(serve):
    if time.time()-T0+serve>CFG['entro']: raise Fermo('da riprendere, il tempo di oggi è finito')
# ---------- programmi e modelli
CHATTER='git+https://github.com/resemble-ai/chatterbox@cc812d31d4a9b05452a1b906b086f5417a4cbd4a git+https://github.com/resemble-ai/Perth.git@ff1c8ac55a976971245cdd53c18d6131ca00d993'
REV='5bb1f6ee58e50c3b8d408bc82a6d3740c2db6e18'
SHA={'t3_mtl23ls_v3.safetensors':'5abca8321ede76f8e61f1cc0d19aea6c946b28871017ce8726f8a69203f05953','s3gen.pt':'9b9ff07e60b20c136e2b1b3d7563a24604e8d2c4c267888d1ee929dd0151d2a3'}
FONO=('facebook/wav2vec2-xlsr-53-espeak-cv-ft','2c733782da5604684829819a5eb744c193fe9398'); WHIS=('openai/whisper-large-v3','06f233fe06e710322aca913c1bc4249a0d71fce1'); ECAPA=('speechbrain/spkrec-ecapa-voxceleb','0f99f2d0ebe89ac095bcc5903c4dd8f72b367286')
def mancanti(blocco,versione):
    """Come in avatar/sessione.py: si tiene quello della macchina se va bene, altrimenti la versione fissa e cio che le serve."""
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
    q=mancanti(PAC,ce); open('/tmp/req.txt','w').write(q)
    if q: r(f'{sys.executable} -m pip install -q --no-input --no-deps --require-hashes --only-binary=:all: -r /tmp/req.txt')
    r(f'{sys.executable} -m pip install -q --no-input --no-deps {CHATTER}'); dico('programmi pronti,',q.count('\n'),'pacchetti a versione fissa')
def modelli():
    os.makedirs(P,exist_ok=True)
    for f in ('t3_mtl23ls_v3.safetensors','s3gen.pt','ve.pt','grapheme_mtl_merged_expanded_v1.json','conds.pt','Cangjie5_TC.json'):
        r(f'curl -fsSL --retry 5 -o {P}/{f} https://huggingface.co/ResembleAI/chatterbox/resolve/{REV}/{f}')
        if f in SHA and hashlib.sha256(open(f'{P}/{f}','rb').read()).hexdigest()!=SHA[f]: raise Fermo('un modello ha un\'impronta diversa')
    from huggingface_hub import snapshot_download as s
    s(FONO[0],revision=FONO[1],allow_patterns=['*.json','pytorch_model.bin']); s(WHIS[0],revision=WHIS[1],allow_patterns=['*.json','*.txt','model.safetensors']); s(ECAPA[0],revision=ECAPA[1]); dico('modelli pronti')
# ---------- chiave, ingresso, uscita
def chiave():
    os.makedirs(K,mode=0o700,exist_ok=True)
    r(f'openssl req -x509 -newkey rsa:3072 -nodes -keyout {K}/p.pem -out {K}/c.pem -days 2 -subj /CN=lavoro')
    dico('certificato di questa sessione, sigla',CFG['sigla']); dico('CERT',open(K+'/c.pem').read().replace('\n','|')); t=time.time(); g=0
    while time.time()-t<CFG.get('attesa_chiave',900):
        g+=1
        try:
            m=U.urlopen(CFG['canale'],timeout=30).read(20000)
            p=sp.run(['openssl','cms','-decrypt','-binary','-inform','DER','-recip',K+'/c.pem','-inkey',K+'/p.pem'],input=base64.b64decode(m),capture_output=True)
            if p.returncode==0 and len(p.stdout)==64: open(K+'/i','wb').write(p.stdout); os.remove(K+'/p.pem'); dico('chiave ricevuta'); return
        except Exception: pass
        if g%6==1: dico('aspetto la chiave')
        time.sleep(CFG.get('passo_chiave',5))
    raise Fermo('la chiave non è arrivata')
def apri():
    """L'ingresso arriva in pezzi numerati. Dentro: dati.tar e, se si riprende, stato.tar."""
    global aperto; pp=sorted(glob.glob(B+'/input/ingresso-*')); h=hashlib.sha256()
    for f in pp: h.update(open(f,'rb').read())
    if not pp or h.hexdigest()!=CFG['impronta']: raise Fermo('ingresso assente o diverso dal previsto')
    aperto=True; os.makedirs(IN,exist_ok=True); os.makedirs(FIN,exist_ok=True); os.makedirs(O,exist_ok=True)
    r(f'cat {B}/input/ingresso-* | openssl enc -d -aes-256-cbc -pbkdf2 -md sha256 -pass file:{K}/i | tar -xf - -C {L}')
    da=hashlib.sha256(open(L+'/dati.tar','rb').read()+json.dumps(CFG['lora'],sort_keys=True).encode()).hexdigest()
    r(f'tar -xf {L}/dati.tar -C {IN}; rm {L}/dati.tar; if [ -f {L}/stato.tar ]; then tar -xf {L}/stato.tar -C {FIN}; rm {L}/stato.tar; fi')
    os.remove(K+'/i'); [os.remove(f) for f in pp]
    dico('ingresso aperto'); S=json.load(open(FIN+'/stato.json')) if os.path.exists(FIN+'/stato.json') and not CFG.get('ascolto') else None   # solo ascolto: mai una ripresa
    if S and S.get('da')==da: ST.update(S)
    elif S: shutil.rmtree(FIN); os.makedirs(FIN); dico('il lavoro di prima è di altri dati, si riparte da zero')   # mai pesi e misure di due materiali insieme
    ST['da']=da
    if ST['giro'] or ST['fatti']: dico(f"ripresa: giri fatti {ST['giro']}, voci provate {len(ST['fatti'])}")
ST=dict(v=1,fase='dati',giro=0,per=[],fatti=[],scelta=None,presa=0,da=''); GEN=0   # da: impronta di dati e misure dell'addestramento; presa: secondi per una presa
def chiudi():
    """Tutto il lavoro fatto, cifrato e in pezzi da 16 MB, con un nome nuovo ogni volta: chi scarica non trova mai un file a metà. Restano gli ultimi due."""
    global GEN
    try: t=json.dumps(ST,allow_nan=False)
    except ValueError: raise Fermo('la perdita non è un numero, vale il salvataggio di prima')
    GEN+=1; n=f'{O}/u{GEN}'; open(FIN+'/stato.json','w').write(t); open(K+'/u.pem','w').write(PUBBLICA)
    r(f'openssl rand -hex 32 > {K}/u; tar -C {FIN} -cf - . | openssl enc -aes-256-cbc -pbkdf2 -md sha256 -pass file:{K}/u | split -b {CFG.get("pezzo",16777216)} -d -a 3 - {n}-; openssl pkeyutl -encrypt -pubin -inkey {K}/u.pem -pkeyopt rsa_padding_mode:oaep -pkeyopt rsa_oaep_md:sha256 -in {K}/u -out {K}/u.key')
    pp=[dict(byte=os.path.getsize(f),sha256=hashlib.sha256(open(f,'rb').read()).hexdigest()) for f in sorted(glob.glob(n+'-*'))]
    json.dump(dict(chiave=base64.b64encode(open(K+'/u.key','rb').read()).decode(),pezzi=pp),open(n+'.json','w')); os.remove(K+'/u'); dico('uscita cifrata',GEN)
    for f in glob.glob(f'{O}/u{GEN-2}[-.]*'): os.remove(f)
def puro(o): return {k:puro(v) for k,v in o.items()} if isinstance(o,dict) else [puro(v) for v in o] if isinstance(o,(list,tuple)) else None if isinstance(o,float) and not math.isfinite(o) else o   # NaN non è JSON
def salva_json(n,o): json.dump(puro(o),open(f'{FIN}/{n}','w'),ensure_ascii=False)
def leggi_json(n): return json.load(open(n,encoding='utf8'))
def carica16(f):
    import soundfile as sf,librosa; x,sr=sf.read(f,dtype='float32'); return x if sr==16000 else librosa.resample(x,orig_sr=sr,target_sr=16000)
pezzo=lambda n: carica16(f'{IN}/pezzi/{n}.flac')
# ---------- LoRA scritto a mano: solo T3 (llama), pesi originali fermi. Stesso formato letto da video/cadenza.py
M=None
def modello():
    global M
    from chatterbox.mtl_tts import ChatterboxMultilingualTTS as X
    M=X.from_local(P,'cuda',t3_model='v3')
def lora(t3,rango,alfa,drop):
    import torch; from torch import nn
    class Q(nn.Module):
        def __init__(s,b):
            super().__init__(); s.b=b; s.A=nn.Parameter(torch.randn(rango,b.in_features,device=b.weight.device)/math.sqrt(rango)*.5); s.B=nn.Parameter(torch.zeros(b.out_features,rango,device=b.weight.device)); s.k=alfa/rango; s.d=nn.Dropout(drop); s.forza=1.
        def forward(s,x): return s.b(x)+(s.d(x)@s.A.t()@s.B.t()).to(x.dtype)*s.k*s.forza
    t3.requires_grad_(False); N=[]
    for i,l in enumerate(t3.tfmr.layers):
        for g,n in [(l.self_attn,'q_proj'),(l.self_attn,'k_proj'),(l.self_attn,'v_proj'),(l.self_attn,'o_proj'),(l.mlp,'gate_proj'),(l.mlp,'up_proj'),(l.mlp,'down_proj')]:
            q=Q(getattr(g,n)); setattr(g,n,q); N.append((f'{i}.{n}',q))
    return N
def forza(N,f):
    for _,q in N: q.forza=f
def stato(N): return {n+k:getattr(q,k).detach().half().cpu().clone() for n,q in N for k in 'AB'}
def metti(N,S):
    import torch
    with torch.no_grad():
        for n,q in N: q.A.copy_(S[n+'A'].float()); q.B.copy_(S[n+'B'].float())
def scrivi_lora(p):
    import torch; torch.save(stato(N_),f'{FIN}/lora-{p}.pt')
def leggi_lora(p):
    import torch; return torch.load(f'{FIN}/lora-{p}.pt',map_location='cpu',weights_only=True)
def testo_tok(t):
    import torch.nn.functional as F; from chatterbox.mtl_tts import punc_norm
    x=M.tokenizer.text_to_tokens(punc_norm(t),language_id='it'); h=M.t3.hp; return F.pad(F.pad(x,(1,0),value=h.start_text_token),(0,1),value=h.stop_text_token)[0].long()
def esempi(voci):
    """voci: [(testo, wav16k float32, gruppo)] -> gettoni della voce, impronta, richiamo"""
    import torch; O_=[]
    for t,x,g in voci:
        with torch.inference_mode():
            z,n=M.s3gen.tokenizer.forward([x],max_len=None); e=torch.from_numpy(M.ve.embeds_from_wavs([x],sample_rate=16000)).mean(0)
        O_.append(dict(testo=t,g=g,voce=z[0,:int(n[0])].long().cpu().clone(),testo_tok=testo_tok(t).cpu(),imp=e.cpu().clone()))
    return O_
def perdita(lotto,insieme,rnd,cfg_drop=.15):
    """stessa forma dell'inferenza: condizioni | testo | BOS BOS gettoni -> gettoni EOS"""
    import torch,torch.nn.functional as F; from chatterbox.models.t3.modules.cond_enc import T3Cond
    t3=M.t3; h=t3.hp; d='cuda'; E=[];Y=[]
    for e in lotto:
        c=rnd.choice([q for q in insieme if q['g']==e['g'] and q is not e] or insieme); p=c['voce'][:150]
        if len(p)<150: p=torch.cat([p,rnd.choice(insieme)['voce']])[:150]
        co=T3Cond(speaker_emb=c['imp'][None].to(d),cond_prompt_speech_tokens=p[None].to(d),emotion_adv=.5*torch.ones(1,1,1,device=d))
        tt=e['testo_tok'][None].to(d); te=t3.text_emb(tt)
        if rnd.random()<cfg_drop: te=torch.zeros_like(te)
        te=te+t3.text_pos_emb(tt); v=e['voce'].to(d); s=torch.cat([torch.tensor([h.start_speech_token],device=d),v])
        se=t3.speech_emb(s[None])+t3.speech_pos_emb(s[None]); b=se[:,:1]
        E.append(torch.cat([t3.prepare_conditioning(co),te,b,se],1)[0]); Y.append(torch.cat([torch.full((E[-1].shape[0]-len(s),),-100,device=d),v,torch.tensor([h.stop_speech_token],device=d)]))
    n=max(map(len,E)); X=torch.stack([F.pad(e,(0,0,0,n-len(e))) for e in E]); Y=torch.stack([F.pad(y,(0,n-len(y)),value=-100) for y in Y]); A=torch.stack([(torch.arange(n,device=d)<len(e)).long() for e in E])
    o=t3.tfmr(inputs_embeds=X,attention_mask=A,use_cache=False).last_hidden_state
    m=Y!=-100; return F.cross_entropy(t3.speech_head(o[m]).float(),Y[m])
def addestra(N,TR,VA,passi,lr,lotto,ogni,salva,da=0,seme=7):
    """da: passi già fatti. Riprendendo, pesi e andamento della velocità sono quelli lasciati; la memoria dell'ottimizzatore riparte, con un avvio dolce."""
    import torch; rnd=random.Random(seme+da); torch.manual_seed(seme+da); W=[p for _,q in N for p in (q.A,q.B)]; o=torch.optim.AdamW(W,lr=lr,weight_decay=.01); sc=torch.amp.GradScaler('cuda'); tot=[]
    for p in W: p.requires_grad_(True)
    def prova():
        M.t3.eval(); q=random.Random(1); v=[]
        with torch.no_grad(),torch.autocast('cuda',torch.float16):
            for i in range(0,len(VA),4): v.append(float(perdita(VA[i:i+4],VA+TR[:40],q,0)))
        M.t3.train(); return sum(v)/len(v)
    M.t3.train(); fila=[]
    for p in range(da+1,passi+1):
        for g in o.param_groups: g['lr']=lr*min(1,(p-da)/40)*(.1+.9*.5*(1+math.cos(math.pi*p/passi)))
        if len(fila)<lotto: q=TR[:]; rnd.shuffle(q); fila+=q
        b,fila=fila[:lotto],fila[lotto:]; l=0.
        for j in range(0,len(b),4):   # mezzi lotti da 4: la scheda ha 15 GB
            c=b[j:j+4]
            with torch.autocast('cuda',torch.float16): h=perdita(c,TR,rnd)*len(c)/len(b)
            sc.scale(h).backward(); l+=float(h.detach())
        sc.unscale_(o); torch.nn.utils.clip_grad_norm_(W,1.); sc.step(o); sc.update(); o.zero_grad(set_to_none=True); tot.append(l)
        if p%ogni==0: v=prova(); salva(p,sum(tot)/len(tot),v); tot=[]
    M.t3.eval()
# ---------- ascolto e misure
def fono():
    """riconoscitore fonetico; i moduli dell'allineamento arrivano con i dati"""
    import torch,numpy as np; from huggingface_hub import hf_hub_download as h; from transformers import Wav2Vec2ForCTC
    if fono.m is None:
        c=IN+'/fono'; os.makedirs(c+'/mod/fono',exist_ok=True); shutil.copy(h(FONO[0],'vocab.json',revision=FONO[1]),c+'/mod/fono/vocab.json'); sys.path.insert(0,c)
        fono.m=Wav2Vec2ForCTC.from_pretrained(FONO[0],revision=FONO[1]).eval().float().cuda(); import anass; fono.a=anass
    def Z(x):
        y=(x-x.mean())/(x.std()+1e-6)
        with torch.inference_mode(): return torch.log_softmax(fono.m(torch.tensor(y.astype(np.float32))[None].cuda()).logits[0],-1).cpu().numpy()
    def mis(x,testo):
        """(punteggio allineamento, [s fra vocali], sillabe, inizio, fine) su 16 kHz"""
        p=testo.split(); z=Z(x); O_,sc=fono.a.misura('x',p,x,z)
        try: R=fono.a.righe(O_,x) if sc>-2.2 else []
        except Exception: R=[]
        n=sum(o['s'] in 'aeiou' for o in O_)
        return dict(sc=round(float(sc),2),s=[{k:(round(float(v),3) if isinstance(v,(float,int)) or hasattr(v,'dtype') else v) for k,v in q.items()} for q in R],sill=n,t=[(o['p'],o['s'],round(float(o['t']),2)) for o in O_])
    mis.Z=Z; mis.vocab=leggi_json(IN+'/fono/mod/fono/vocab.json'); return mis
fono.m=None
def orecchio():
    import torch; from transformers import WhisperForConditionalGeneration as W,AutoProcessor as Q
    p=Q.from_pretrained(WHIS[0],revision=WHIS[1]); m=W.from_pretrained(WHIS[0],revision=WHIS[1],dtype=torch.float16).eval().cuda()
    def f(X,b=8):
        o=[]
        for i in range(0,len(X),b):
            q=p(X[i:i+b],sampling_rate=16000,return_tensors='pt',return_attention_mask=True)
            with torch.inference_mode(): g=m.generate(q.input_features.half().cuda(),attention_mask=q.attention_mask.cuda(),language='it',task='transcribe',num_beams=3,max_new_tokens=220)
            o+=[t.strip() for t in p.batch_decode(g,skip_special_tokens=True)]
        return o
    return f
def impronta_():
    """timbro: solo dalla cartella già scaricata alla revisione fissa. Nella ricetta del modello pretrained_path è il nome su Hugging Face: senza cambiarlo i pesi arriverebbero dall'ultima revisione"""
    import torch,numpy as np; from huggingface_hub import snapshot_download as s; from speechbrain.inference.speaker import EncoderClassifier as E; from speechbrain.utils.fetching import FetchConfig
    c=s(ECAPA[0],revision=ECAPA[1],local_files_only=True); e=E.from_hparams(source=c,savedir='/tmp/ecapa',overrides={'pretrained_path':c},fetch_config=FetchConfig(allow_network=False),run_opts={'device':'cuda'})
    return lambda x:(lambda z:z/np.linalg.norm(z))(e.encode_batch(torch.tensor(x)[None].cuda())[0,0].detach().cpu().numpy())
def tono(x):
    """tono in semitoni sulla mediana, a passi di 10 ms, NaN dove non c'e voce (16 kHz)"""
    import parselmouth,numpy as np; p=parselmouth.Sound(x.astype(np.float64),16000).to_pitch_ac(time_step=.01,pitch_floor=65,pitch_ceiling=330); f=p.selected_array['frequency']; t=p.xs(); f=np.where(f>0,f,np.nan); m=np.nanmedian(f); return t,12*np.log2(f/m),float(m)
def profilo(x,testo,mis):
    """numeri di cadenza di una frase: ritmo, pause, movimento del tono, tono e distanza delle vocali"""
    import numpy as np; m=mis(x,testo)
    if not m['t']: return None
    t,s,med=tono(x); V=[o[2] for o in m['t'] if o[1] in 'aeiou']; f=[]
    for v in V: k=(t>v-.035)&(t<v+.035); f.append(float(np.nanmedian(s[k])) if np.isfinite(s[k]).any() else None)
    e=np.array([np.sqrt(np.mean(x[i:i+160]**2)) for i in range(0,len(x)-160,160)]); d=20*np.log10(e+1e-7); su=d>d.max()-38; k=np.where(su)[0]; q=su[k[0]:k[-1]+1]; pa=0;n=0;z_=0
    for z in q:
        if not z: z_+=1
        else:
            if z_>=15: pa+=z_;n+=1
            z_=0
    durata=len(q)*.01; g=s[np.isfinite(s)]; g=g[abs(g)<14]
    return dict(sc=m['sc'],s=m['s'],durata=round(durata,2),ritmo=round(m['sill']/durata,2),ritmo_netto=round(m['sill']/max(.1,durata-pa*.01),2),pause=n,pausa_s=round(pa*.01,2),tono_hz=round(med),tono_dev=round(float(np.std(g)),2),tono_esc=round(float(np.percentile(g,95)-np.percentile(g,5)),2),finale=round(float(np.nanmean(s[np.isfinite(s)][-12:])),2) if np.isfinite(s).any() else None,V=V,f=f,coda=round(len(x)/16000-(k[-1]+1)*.01,2))
def vicino(a,b):
    """quanto la frase b segue la stessa frase detta da lui: correlazione del tono sulle vocali e delle distanze fra vocali"""
    import numpy as np
    if not a or not b or len(a['V'])!=len(b['V']) or len(a['V'])<8: return None
    C=[(x,y) for x,y in zip(a['f'],b['f']) if x is not None and y is not None and abs(x)<14 and abs(y)<14]; A,D=np.log(np.clip(np.diff(a['V']),.03,2)),np.log(np.clip(np.diff(b['V']),.03,2)); c=lambda u,v:float(np.corrcoef(u,v)[0,1])
    return dict(tono=round(c(*zip(*C)),3) if len(C)>6 else None,tempi=round(c(A,D),3),scarto_tono=round(float(np.sqrt(np.mean([(x-y)**2 for x,y in C]))),2) if C else None)
def errori(vero,letto):
    """parole sbagliate su parole totali"""
    import re; w=lambda s:re.findall(r"[a-zàèéìòù0-9]+",s.lower().replace('perchè','perché')); a,b=w(vero),w(letto); D=list(range(len(b)+1))
    for i,x in enumerate(a,1):
        p,D[0]=D[0],i
        for j,y in enumerate(b,1): p,D[j]=D[j],min(D[j]+1,D[j-1]+1,p+(x!=y))
    return D[-1],len(a)
# ---------- dati di addestramento: solo parlato spontaneo, due ascolti concordi, testo allineato al suono, nessuna altra voce
def dati():
    """fonti.json: { fuori: [fonti lette o ripetute], vere: [[fonte, quante]], centro: [fonti della voce più pulita] }. La fonte è l'inizio del nome del pezzo."""
    import re,numpy as np
    FO=leggi_json(IN+'/fonti.json'); R=leggi_json(IN+'/rif/trascrizioni.json'); X={}; mis=fono(); im=impronta_(); W={}; er=0
    for q in R:
        x=X[q['n']]=pezzo(q['n']); q['src']=q['n'].rsplit('-',1)[0].split('-')[0]
        try: q['m']=mis(x,q['g'])
        except Exception: q['m']={}; er+=1
    if er>60: raise Fermo('troppi pezzi non si allineano al testo')
    for q in R: x=X[q['n']]; W[q['n']]=np.array([im(x[i:i+25600]) for i in range(0,max(1,len(x)-20000),12800)])
    C={s:(lambda c:c/np.linalg.norm(c))(np.concatenate([W[q['n']] for q in R if q['src']==s]).mean(0)) for s in {q['src'] for q in R}}; buone=[]
    for q in R:
        voce=round(float((W[q['n']]@C[q['src']]).min()),2); e,n=errori(q['g'],q['t']); q['dis']=round(e/max(1,n),3); g=q['g']; cs=len(g)/q['s']; sc=q['m'].get('sc',-9)
        if not (voce<.3 or e>max(1,.06*n) or re.search(r'\d',g) or n<5 or not 7<cs<26 or re.search('ottotitoli|amara',g) or not sc>-2.0) and q['src'] not in FO['fuori']: buone.append(q)
    rnd=random.Random(5); v=[q for q in buone if q['dis']==0 and 4<q['s']<9.5 and 12<=len(q['g'].split())<=30]; V=[]
    for s,n in FO['vere']: c=[q for q in v if q['src']==s]; rnd.shuffle(c); V+=sorted(c,key=lambda q:-len(q['m'].get('s',[])))[:n]
    rnd.shuffle(V); f=lambda q:dict(n=q['n'],testo=q['g'],g=q['src'],ss=re.sub('(?<=[aeiouàèéìòóù])s(?=[aeiouàèéìòóù])','ss',q['g'])); resto=[q for q in buone if q not in V]; rnd.shuffle(resto)
    if len(resto)<24+CFG['lora']['lotto'] or not V: raise Fermo('i pezzi buoni sono troppo pochi')
    salva_json('dati.json',dict(vere=[f(q) for q in V],prova=[f(q) for q in resto[:24]],treno=[f(q) for q in resto[24:]])); ST['fase']='addestramento'; dico('dati pronti'); chiudi()
# ---------- addestramento
N_=None
def punti(e):
    """Punti da provare: il migliore sulla prova, uno a circa un terzo e l'ultimo. Gli altri non servono più."""
    ps=[p for p,_,_ in ST['per']]; g=CFG['lora']['giri']; m=min((v,p) for p,_,v in ST['per'])[1]
    return m,sorted({m,ps[-1]}|({(g//3+1)*e}&set(ps)))
def allena():
    global N_; import torch
    D=leggi_json(FIN+'/dati.json'); c=CFG['lora']; e=max(1,len(D['treno'])//c['lotto']); torch.manual_seed(7); modello(); N_=lora(M.t3,c['rango'],c['alfa'],.05); ST['passi_giro']=e
    if ST['fase']!='addestramento': return
    TR,VA=[esempi([(q['testo'],pezzo(q['n']),q['g']) for q in D[k]]) for k in ('treno','prova')]
    if ST['giro']: metti(N_,leggi_lora(ST['giro']*e))
    def salva(p,tr,v):
        ST['giro']=p//e; ST['per'].append((p,tr,v)); scrivi_lora(p); tieni=punti(e)[1]
        for q,_,_ in ST['per']:
            if q not in tieni and os.path.exists(f'{FIN}/lora-{q}.pt'): os.remove(f'{FIN}/lora-{q}.pt')
        dico('giro',ST['giro'],'di',c['giri'])
        if ST['giro']==c['giri']: ST['fase']='confronto'
        chiudi()
    addestra(N_,TR,VA,e*c['giri'],c['lr'],c['lotto'],e,salva,ST['giro']*e); torch.cuda.empty_cache()
# ---------- confronto ed esame
def parla(testo,rif,seme,ex=.5,cfg=.5,temp=.6,rep=2.0):
    import torch; torch.manual_seed(seme)
    if parla.rif!=(rif,ex): M.prepare_conditionals(rif,exaggeration=ex); parla.rif=(rif,ex)
    vera=type(M.t3).inference; tetto=int(25*1.7*len(testo.split())/3.3)+25; M.t3.inference=lambda *a,**k:vera(M.t3,*a,**{**k,'max_new_tokens':tetto})
    return M.generate(testo,language_id='it',exaggeration=ex,cfg_weight=cfg,temperature=temp,repetition_penalty=rep).squeeze().numpy()
parla.rif=None
def finita5(y,testo,ss):
    """finitura della voce 5, uguale per tutte le voci a confronto (voce5.py arriva con i dati)"""
    import re,numpy as np,soundfile as sf,voce5 as V5; from scipy.signal import resample_poly as rp; sr=24000; p=testo.split(); ca={w for w in re.findall(r'[\w]+',testo.lower()) if V5.S_SOLA.search(w)} if ss else set()
    s=lambda x:V5.esse(x,FON.Z(x) if ca else None,p,ca,FON.vocab); y=y[:len(y)-960].astype(np.float64); R=s(rp(y,2,3)); ms=V5.soffi(rp(y,2,3),R,s) if R else []
    for i in reversed(range(len(ms))): y=V5.accorcia(y,sr,R[i]['a'],R[i]['b'],ms[i])
    y=rp(V5.finisci(y,sr),2,1); v=V5.velocita(V5.ritmo(rp(y,1,3),p)[0])
    if abs(v-1)>.005: sf.write(L+'/a5.wav',V5.livella(y),48000,subtype='PCM_24'); sp.run(['ffmpeg','-nostdin','-v','error','-y','-i',L+'/a5.wav','-af',f'atempo={v:.4f}','-ar','48000','-c:a','pcm_s24le',L+'/b5.wav'],check=True,capture_output=True); y=sf.read(L+'/b5.wav')[0]
    e=V5.espandi(y); a,b=V5.coda_ms(rp(y,1,3)),V5.coda_ms(rp(e,1,3))
    if a is None or b is None or b<=a: y=e
    y=V5.livella(y); x=rp(y,1,3).astype(np.float32); return y.astype(np.float32),x,round(float(V5.ritmo(x,p)[0]),2),round(v,3)
def regola(q): return (q['err'],sum(s['son']>0 for s in q.get('s',[])),not(4.2<=(q.get('ritmo5') or 9)<=6.4),q.get('tono_esc') is None,-q['timbro'])
def valuta(nome,frasi,prese,ss,ascolto=False):
    """genera e misura: frasi=[(id,testo,testo_ss,profilo vero o None)]. ascolto: la presa migliore di ogni frase resta da sentire, scelta con la stessa regola"""
    import numpy as np,soundfile as sf; from scipy.signal import resample_poly as rp; X=[];Y=[];Q=[]
    for i,t,s_,v in frasi:
        for p in range(prese):
            w=parla(s_ if ss else t,IN+'/rif/N.wav',1000+p)
            try: w,x,ri,ve=finita5(w,t,ss)
            except Exception: w=x=np.zeros(16000,np.float32); ri=ve=None
            X.append(x); Y.append(w if ascolto else None); Q.append(dict(c=nome,i=i,p=p,testo=t,ritmo5=ri,vel=ve))
    letti=ORE(X)
    for q,x,o,(i,t,s_,v) in zip(Q,X,letti,[f for f in frasi for _ in range(prese)]):
        q['letto']=o; q['err'],q['par']=errori(t,o)
        try: pr=profilo(x,t,FON) or {}
        except Exception: pr={}
        q['vic']=vicino(v,pr) if v else None; q['timbro']=round(float(np.nan_to_num(TIM(x)@CEN)),3); q.update({a:b for a,b in pr.items() if a not in('V','f')})
    if ascolto:
        os.makedirs(FIN+'/esame',exist_ok=True)
        for i,*_ in frasi: k=min((k for k,q in enumerate(Q) if q['i']==i),key=lambda k:regola(Q[k])); Q[k]['scelta']=True; sf.write(f'{FIN}/esame/{nome}-{i}-{Q[k]["p"]}.flac',rp(Y[k],1,2),24000,subtype='PCM_16')   # la voce nasce a 24 kHz
    return Q
def riassunto(Q):
    import numpy as np; me=lambda v:(lambda w:round(float(np.mean(w)),3) if w else None)([x for x in v if np.isfinite(x)]); m=lambda k:me([q[k] for q in Q if q.get(k) is not None]); S=[s for q in Q for s in q.get('s',[])]; vi=[q['vic'] for q in Q if q.get('vic')]; mv=lambda k:me([x[k] for x in vi if x[k] is not None])
    return dict(n=len(Q),parole_sbagliate=round(sum(q['err'] for q in Q)/max(1,sum(q['par'] for q in Q)),3),frasi_giuste=sum(q['err']==0 for q in Q),s_sonore=f"{sum(s['son']>0 for s in S)}/{len(S)}",timbro=m('timbro'),ritmo5=m('ritmo5'),ritmo=m('ritmo'),ritmo_netto=m('ritmo_netto'),pause=m('pause'),tono_dev=m('tono_dev'),tono_esc=m('tono_esc'),come_lui_tono=mv('tono'),come_lui_tempi=mv('tempi'),scarto_tono=mv('scarto_tono'))
def strumenti():
    global ORE,FON,TIM,CEN,FRASI,VERE; import numpy as np
    D=leggi_json(FIN+'/dati.json'); FRASI=leggi_json(IN+'/rif/frasi.json'); ORE=orecchio(); FON=fono(); TIM=impronta_(); VERE=[]
    ce=[f for s in leggi_json(IN+'/fonti.json')['centro'] for f in sorted(glob.glob(f'{IN}/pezzi/{s}-*.flac'))[::3]]; C=np.mean([TIM(carica16(f)) for f in ce],0); CEN=C/np.linalg.norm(C)
    if not np.isfinite(CEN).all(): raise Fermo('la misura del timbro non è un numero')
    for q in D['vere']: x=pezzo(q['n']); p=profilo(x,q['testo'],FON); VERE.append((q['n'],q['testo'],q['ss'],p)); q['pr']={a:b for a,b in (p or {}).items() if a not in('V','f')}; q['timbro']=round(float(TIM(x)@CEN),3)
    salva_json('vere.json',D['vere'])
def scegli(R,oggi,voci):
    """La più vicina a lui fra quelle che non perdono parole né timbro rispetto a oggi. Il secondo valore dice se almeno una passa."""
    o=R[oggi]; V=[k for k in voci if R[k]['come_lui_tono'] is not None and R[k]['parole_sbagliate']<=o['parole_sbagliate']+.015 and (R[k]['timbro'] or 0)>=(o['timbro'] or 0)-.03]
    return (max(V,key=lambda k:(R[k]['come_lui_tono'] or 0)+(R[k]['come_lui_tempi'] or 0)),True) if V else (voci[0],False)
def giri(che,file,lista,fai,prese):
    """Una voce alla volta: quelle già fatte in un altro lancio si saltano, dopo ognuna si salva."""
    T=leggi_json(f'{FIN}/{file}') if os.path.exists(f'{FIN}/{file}') else []; durata=ST['presa']*prese or CFG.get('stima_voce',600)   # prese: quante per voce
    T=[q for q in T if f"{che} {q['c']}" in ST['fatti']]
    for k,(nome,p,f,ss) in enumerate(lista,1):
        if f'{che} {nome}' in ST['fatti']: continue
        tempo(durata*1.2); t=time.time()
        if p: metti(N_,leggi_lora(p))
        forza(N_,f); T+=fai(nome,ss); salva_json(file,T); ST['fatti'].append(f'{che} {nome}'); durata=time.time()-t; ST['presa']=round(durata/prese,2); dico(che,k,'di',len(lista)); chiudi()
    return {k:riassunto([q for q in T if q['c']==k]) for k in dict.fromkeys(q['c'] for q in T)}
def confronta():
    if ST['fase']!='confronto': return
    m,ps=punti(ST['passi_giro']); vs=CFG['vere_sviluppo']; sv=[(f'd{i}',a,b,None) for i,(a,b) in enumerate(FRASI['sviluppo'])]+VERE[:vs]
    lista=[('oggi-ss',0,0.,True),('oggi',0,0.,False)]+[(f'p{p}-f{f}'+('-ss' if ss else ''),p,f,ss) for p in ps for f in ((1.,.6) if p==m else (1.,)) for ss in ((False,True) if p==m else (False,))]
    R=giri('confronto',"sviluppo.json",lista,lambda nome,ss:valuta(nome,sv,2,ss),2*len(sv)); k,_=scegli(R,'oggi-ss',sorted((v[0] for v in lista[2:]),key=lambda k:not k.startswith(f'p{m}-'))); salva_json('riassunti.json',R)
    ST['punto']=int(k[1:].split('-')[0]); ST['fase']='esame'
    for p in ps:
        if p!=ST['punto']: os.remove(f'{FIN}/lora-{p}.pt')
    chiudi()
def esame():
    """frasi mai viste: più prese a testa per la voce di oggi e per le nuove. Solo ascolto (CFG['ascolto'], { nome: [forza, ss] }): soltanto le voci chieste, niente scelta"""
    if ST['fase']!='esame': return
    A=CFG.get('ascolto'); p=ST['punto']; es=[(f'e{i}',a,b,None) for i,(a,b) in enumerate(FRASI['esame'])]+VERE[CFG['vere_sviluppo']:]; N={k:(float(v[0]),bool(v[1])) for k,v in A.items()} if A else {'nuova':(1.,False),'nuovass':(1.,True),'mezza':(.6,False),'mezzass':(.6,True)}
    R=giri('esame','esame.json',([] if A else [('oggi',p,0.,True)])+[(k,p,f,ss) for k,(f,ss) in N.items()],lambda nome,ss:valuta(nome,es,CFG['prese'],ss,True),CFG['prese']*len(es)); k,passa=(next(iter(N)),True) if A else scegli(R,'oggi',list(N)); salva_json('riassunti-esame.json',R)
    ST['scelta']=dict(nome=k,forza=N[k][0],ss=N[k][1],passa=passa); ST['fase']='fine'; os.rename(f'{FIN}/lora-{p}.pt',FIN+'/lora.pt'); chiudi()
esito='errore imprevisto'
def dove(f):
    """pacchetto, file e riga di un punto del codice: nomi di programmi, mai il messaggio"""
    p=f.filename.replace(os.sep,'/'); q=p.split('-packages/')[-1].split('/') if '-packages/' in p else ['python' if '/python3' in p or p[:1]=='<' else 'nostro',p.split('/')[-1]]
    return ' '.join(''.join(c for c in x if c.isascii() and (c.isalnum() or c in '_.'))[:30] or 'x' for x in (q[0],q[-1]))+f' {f.lineno}'
# ===== lavoro
try:
    installa(); modelli(); chiave(); apri(); threading.Thread(target=guardia,daemon=True).start()
    if ST['fase']=='dati': dati()
    if CFG.get('ascolto') and ST['fase']=='addestramento': ST['fase']='esame'; ST['punto']=1   # solo ascolto: la cadenza è già in lora-1.pt (cadenza/addestra.js ingresso), non si addestra
    allena()
    if ST['fase']!='fine': strumenti(); confronta(); esame()
    esito='riuscito'
except Fermo as e: esito=str(e)
except KeyboardInterrupt: esito='da riprendere, la memoria della macchina stava per finire' if poca else 'interrotto'
except Exception as e:
    import traceback; esito='da riprendere, la memoria della scheda è finita' if 'OutOfMemory' in type(e).__name__ else 'errore imprevisto, '+type(e).__name__
    if not aperto: print('[installa]',str(e)[:500].replace('\n',' | '),flush=True)
    tb=traceback.extract_tb(e.__traceback__); dico('guasto alle righe',*[f.lineno for f in tb if f.filename.endswith('lavoro.py')])   # solo numeri: il messaggio può contenere testi
    altri=[f for f in tb if not f.filename.endswith('lavoro.py')]
    if altri: dico('guasto in',', '.join(map(dove,altri[-3:])))   # gli ultimi tre passaggi nelle librerie, dal più esterno
finally:
    for d in (L,K,P): shutil.rmtree(d,ignore_errors=True)
    dico('FINE:',esito)
