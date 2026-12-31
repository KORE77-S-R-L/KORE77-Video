# Solo per cadenza/prova.js: prende il posto di modelli, scheda e misure. Dati, giri, salvataggi, ripresa, scelta e chiusura restano quelli veri.
import types,numpy as np_
FI=json.loads(os.environ['FINTO_CADENZA']); peso=[0]; TESTI=[]; bassa=[False]
if os.name=='nt': os.environ['TAR_OPTIONS']='--force-local'   # su Windows C: non è un altro computer
def r(c,vera_=r):
    try: return vera_(c)
    except Fermo: print(sp.run([BASH,'-c',c],capture_output=True,text=True,errors='replace').stderr[-1500:],file=sys.stderr); raise
def _modulo(n,**k): m=types.ModuleType(n); m.__dict__.update(k); sys.modules[n]=m
_modulo('torch',manual_seed=lambda s:None,cuda=types.SimpleNamespace(empty_cache=lambda:None),save=lambda o,f:open(f,'w').write(json.dumps(o)),load=lambda f,**k:json.load(open(f)))
_modulo('soundfile',write=lambda f,y,s,**k:open(f,'wb').write(b'%d '%s+y.tobytes()[:400]))
_modulo('scipy'); _modulo('scipy.signal',resample_poly=lambda y,a,b:y[::b])
def installa(): dico('programmi pronti, 3 pacchetti a versione fissa')
def modelli(): dico('modelli pronti')
def modello(): global M; M=types.SimpleNamespace(t3=None)
def lora(*a): return []
def stato(N): return dict(p=peso[0],x='x'*50000)
def metti(N,s): peso[0]=s['p']; print('PESI',s['p'],flush=True)
def esempi(v): return v
def addestra(N,TR,VA,passi,lr,lotto,ogni,salva,da=0,seme=7):
    for p in range(da+ogni,passi+1,ogni): peso[0]=p; salva(p,float('nan') if FI.get('nan')==p//ogni else 1.,[.9,.7,.5,.6,.65][p//ogni-1])
def pezzo(n): return np_.ones(80000,np_.float32)
def carica16(f): return np_.ones(16000,np_.float32)
def fono(): return lambda x,t:dict(sc=-1.,s=[],sill=9,t=[])
def impronta_(): return lambda x:np_.array([float('nan') if FI.get('timbro') and 'addestra' not in ST['fase'] and ST['fase']!='dati' else 1.,0.])
def orecchio(): return lambda X:[TESTI.pop(0) for _ in X]
def profilo(x,t,mis): return dict(sc=-1.,s=[dict(son=.1)],tono_esc=5.,V=[1],f=[1])
def vicino(a,b): return dict(tono=.5 if voce[0]!='mezza' else .9,tempi=float('nan'),scarto_tono=None)
voce=['']; valuta_=valuta
def valuta(nome,*a,**k): voce[0]=nome; print('VOCE',nome,flush=True); return valuta_(nome,*a,**k)
def parla(testo,rif,seme): return np_.ones(48000)
def finita5(y,testo,ss):
    TESTI.append(testo if not(FI.get('sbaglia') and voce[0]!='oggi') else 'tutto diverso da prima'); return np_.ones(4800,np_.float32),np_.ones(1600,np_.float32),5.,1.
chiudi_=chiudi
def chiudi():
    chiudi_(); print('SEGNO_DEL_TESTO',flush=True)
    if FI.get('cade')==GEN: time.sleep(2); os._exit(9)
    if FI.get('guasto')==GEN: json.loads('SEGNO_DEL_TESTO')   # un errore dentro una libreria, con un testo nel messaggio
    if FI.get('poca')==GEN: bassa[0]=True; time.sleep(6)
def libera(): return .3 if bassa[0] else 9.
