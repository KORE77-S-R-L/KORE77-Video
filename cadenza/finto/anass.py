# Solo per cadenza/prova-vera.js: prende il posto del modulo delle misure che arriva con i dati. Stessi nomi e stesse chiamate alle librerie; l'allineamento è quello di voce5.py.
import json,os,numpy as np,librosa,voce5 as V5
from scipy.signal import butter,sosfiltfilt
VOC=json.load(open(os.path.dirname(os.path.abspath(__file__))+'/mod/fono/vocab.json',encoding='utf-8')); HF=butter(4,3500,'high',fs=16000,output='sos'); LP=butter(4,[80,400],'band',fs=16000,output='sos')
def formanti(x,c):
    a=max(0,int((c-.04)*16000)); y=x[a:a+1440]
    if len(y)<1000: return None
    y=librosa.resample(y,orig_sr=16000,target_sr=10000,res_type='polyphase'); y=np.append(y[0],y[1:]-.97*y[:-1]); w=y[:250]*np.hamming(250)
    return None if (w**2).sum()<1e-7 else np.sort(np.angle(np.roots(librosa.lpc(w.astype(np.float64),order=10)))*10000/2/np.pi)[-2:]
def misura(nome,parole,x,Z,t0=0):
    O,sc=V5.allinea(Z,parole,VOC)
    for r in O:
        r['f']=nome
        if r['s'] in 'aeiou':
            F=formanti(x,r['t'])
            if F is not None: r['f1'],r['f2']=map(float,F)
    return O,sc
def righe(O,x):
    R=[]; h=sosfiltfilt(HF,x); b=sosfiltfilt(LP,x)
    for r in O:
        if r['s']=='s' and not r['dop']: i=int(r['t']*16000); q=slice(max(0,i-160),i+160); R.append(dict(p=r['p'],son=round(r['son'],1),calo=round(float(10*np.log10(np.mean(b[q]**2)+1e-10)),1),s=round(1000*float(np.mean(abs(h[q])))),v=None,a=np.float64(r['t']-.04),b=np.float64(r['t']+.04)))
    return R
