"""
Voce narrante dei reel con la voce di Dino (2026-12-22): Chatterbox Multilingual (MIT) clona la voce da un riferimento cifrato
(video/voce/rif.flac.enc, chiave nel secret VOCE_CHIAVE) e legge una frase per scena scritta da Claude in K-Hub.

Uso nel workflow (passo "Voce", solo se K-Hub manda "voce" nei dati e l interruttore di K-Hub e acceso):
  python video/voce.py lavoro/voce.json rif.flac [lora.pt]
  lavoro/voce.json (scritto da video/prepara.js): { testi: [5 frasi], testiTt: [5 frasi o vuoto] }
  Per ogni video gia montato (reel.mp4, reel-45.mp4 con le frasi di testi; reel-tt.mp4 con testiTt) scrive accanto la versione
  <nome>-voce.mp4: stesso video (copiato), audio rifatto con la voce sopra la musica abbassata. La voce si genera una volta sola
  per reel e 4:5 (stessi tempi della regia). Scrive sempre voce.json: { esito: 'ok', file: [...] } oppure
  { esito: 'paracadute', motivo }: in quel caso nessun file -voce, K-Hub usa i video solo musica e avvisa Dino.
  python video/voce.py --prova   (controlli senza modelli: dizionario, tempi delle scene, esito)
  lora.pt (facoltativo, cifrato in video/voce/lora.pt.enc): adattamento LoRA del modello alla voce di Dino, addestrato su Kaggle
  dalle sue interviste e dai suoi vocali (pochi MB, il modello intero da 2 GB non serve); senza, la voce clonata dal solo riferimento.

Impostazioni scelte da Dino: espressivita 0.55 (tono B, 23/12: la 0.45 del 22/12 era piu piatta della sua voce vera, 7,7 contro 8,9 semitoni), cfg 0.4, temperatura 0.6, riferimento del telefono
con pulizia leggera (il podcast suonava metallico), musica abbassata sotto la voce, -14 LUFS. Ogni frase: migliore di 3 tentativi (fino a 6 se poco somigliante)
riletti da Whisper; sotto SOGLIA il paracadute, cosi non esce mai una frase sbagliata. Nel log solo i voti, mai i testi
(repository pubblico: i testi non sono ancora pubblicati).
Parole imparate (2026-12-22): quando una frase e bocciata, voce.json porta anche parole: [...] con le parole straniere sbagliate
in tutti i tentativi (confronto fra testo e trascrizione); K-Hub le aggiunge da solo alle parole da evitare nel parlato.
"""
import sys, os, re, json, difflib, unicodedata, subprocess, shutil, wave, math, struct, time

SOGLIA = 0.9
PULIZIA = 'highpass=f=80,afftdn=nr=12:nf=-35:tn=1'
# silenzi tolti in testa e in coda tenendone 40 ms, poi volume e dissolvenze di 10 ms: senza, una frase poteva cominciare o finire
# di colpo su un suono (bordi fino a -10 dBFS contro -23 al massimo nelle registrazioni vere di Dino, misura del 23/12)
TAGLIO = 'silenceremove=start_periods=1:start_threshold=-45dB:start_silence=0.04'
RIFINITURA = (PULIZIA + ',' + TAGLIO + ',areverse,' + TAGLIO + ',areverse,loudnorm=I=-16:TP=-1.5'
              + ',afade=t=in:d=0.01,areverse,afade=t=in:d=0.01,areverse')


# musica sotto la voce: 3 dB meno abbassata di prima (soglia da 0.015 a 0.022, stesso andamento; richiesta di Dino del 23/12
# sulla prova v5, misurata: abbassamento mediano da 22,6 a 19,6 dB)
DUCK = 'threshold=0.022:ratio=10:attack=15:release=450:makeup=1'
DUCK_FORTE = 'threshold=0.015:ratio=10:attack=15:release=450:makeup=1'   # abbassata della v5 (23/12): se una frase non si capisce con la musica
# tenuta (25/12, audit; video-tutorial nei lunghi): le ultime sillabe deboli scendono sotto la soglia del DUCK e la musica risale
# (collaudo del reel collaudo-coda-mix: voce sotto la musica negli ultimi 300 ms di parlato in 3 frasi su 5, fino a -13,6 dB). La
# chiave del sidechain riceve anche un tono a TENUTA_DB (RMS) solo sulla coda: dagli ultimi TENUTA_CODA s della frase a fine frase +
# TENUTA_DOPO, fino all inizio della frase dopo se parte entro TENUTA_UNISCI (come tutorial/audio.py, d2b1cd2 di video-tutorial: il
# tono su tutta la frase toccava il corpo, e nel collaudo-tenuta i bordi delle prese). Il tono sta solo nella chiave, il suono no;
# dopo il tratto la musica risale con il release di sempre. None: chiave di prima (solo voce).
TENUTA_DB, TENUTA_CODA, TENUTA_DOPO, TENUTA_UNISCI = -12.0, 0.4, 0.15, 0.6
MIX = {'duck': DUCK, 'wm': None, 'testi': [], 'abbassata': None, 'volume': None, 'conta': []}   # abbassata del reel in corso, Whisper e testi per il controllo con la musica
CON_MUSICA_MIN = 0.85   # con la musica piu bassa: sotto, la frase non si capisce davvero e scatta il paracadute (regola A, 23/12)
# scatto (seconda definizione, vedi scatto()): oltre, la presa si rifa. Taratura del 23/12: 20 frasi vere di Dino max 19,0 dB
# (mediana 15,4), 10 prese sintetiche pulite max 26,4; click di 2 ms a +-0,5 colti tutti, in pausa da 43,8 e a meta vocale da 34,8
# Margini: 11 dB sopra il vero, 3,6 dB sopra le sintetiche pulite. Limite noto: uno scatto debole (click a +-0,1, circa -34 dBFS)
# a meta di una vocale puo passare (colti 6 su 16); quelli in pausa si colgono quasi tutti (5 su 6).
SCATTO_MAX = 30.0
# scatti del reel finito (25/12, audit, come tutorial/scatti_mix.py e tutorial/controllo_mix.py dei lunghi): riferimento dei blocchi
# vicini mai sotto FONDO_SCATTI_DB oltre 6 kHz (senza, contro lo zero prima dell attacco o sotto un intro muto ogni attacco valeva
# 31-46 dB: collaudo-tenuta del 25/12, 4 falsi scatti, paracadute anche con la chiave di main); dove una frase attacca dopo un
# silenzio (fine della frase prima oltre 110 ms prima) controllo leggero da 10 ms prima a 60 ms dopo l inizio, soglia ATTACCO_SCATTO.
FONDO_SCATTI_DB, ATTACCO_SCATTO, ATTACCO_PRIMA, ATTACCO_DOPO, ATTACCO_SILENZIO = -60.0, 40.0, 0.01, 0.06, 0.11
# scatti nel reel finito (24/12, B2 dell audit): uno scatto conta se supera SCATTO_MAX e la sola musica, nello stesso punto (+-6 ms),
# resta piu bassa di SCATTO_MIX_MARGINE dB. I colpi di batteria arrivano da soli a 33-43 dB (6 reel usciti, misura del 24/12) e
# stanno uguali nel mix; gli scatti della voce trovati stavano da 21,8 a 35,3 dB sopra la musica. Stesso margine dei video lunghi.
SCATTO_MIX_MARGINE = 6.0
# fine della presa (25/12, audit; lungo 51696648500 rosso per 30,3 dB a 1:09.95, fine della frase 14): scatto_fine() la misura come
# tutorial/controllo_mix.py misura la traccia della voce montata (pavimento PAVIMENTO_DB = -66). Fra le prese che passano gia tutti i
# controlli vince prima quella con la fine sotto FINE_MAX, poi l ordine di sempre; nessun tentativo in piu. 29 e non SCATTO_MAX: il
# livellamento delle frasi alza la voce fino a +0,5 dB contro il pavimento fisso del controllo.
FINE_MAX, PAVIMENTO_FINE_DB = 29.0, -66.0
# se la presa scelta ha la fine da FINE_MAX in su (25/12, Orchestratore e audit): le si toglie la coda dopo la fine del
# parlato piu TAGLIO_MARGINE, con TAGLIO_DISSOLVENZA; la presa tagliata vale solo se la fine scende e rilettura e somiglianza non
# peggiorano (somiglianza: tolleranza TAGLIO_SIM, il rumore della misura ECAPA fra due letture della stessa voce)
TAGLIO_MARGINE, TAGLIO_DISSOLVENZA, TAGLIO_SIM = 0.05, 0.01, 0.005


# somiglianza alla voce vera (criterio 5 del 23/12, audit): 0,547 e il 5o percentile delle 20 registrazioni vere del campione tenuto da
# parte, prese UNA PER UNA (circa 2 s l una), ognuna contro il centro calcolato senza di lei; non viene da coppie (le coppie, piu lunghe,
# stanno piu in alto: 25/12, p5 0,72). 0,48 e il massimo di una voce vera non sua (0,445) piu 0,035. Una frase sotto 0,547 si rifa finche
# restano tentativi; il reel tiene la voce solo se la MEDIA delle frasi e almeno 0,547 e nessuna frase e sotto 0,48 (25/12, audit).
SOMIGLIANZA_MIN, SOMIGLIANZA_FRASE = 0.547, 0.48
NON_MISURATA = 'somiglianza non misurata'   # motivo a parte (K-Hub: guasto dello strumento), mai confuso con voce poco somigliante
# prese in piu nei reel (25/12, audit; 10 prese per 12 frasi, 113 su 120 capite): con 3 prese un reel di frasi corte perderebbe la voce
# circa 3 volte su 10, con 6 il 2-4%. Solo per una frase ancora sotto SOMIGLIANZA_MIN dopo le prese normali e solo entro
# PRESE_MINUTI dall avvio (una presa dura circa 72 s nel runner; il passo della voce si ferma a 35 minuti)
PRESE_PIU, PRESE_MINUTI, AVVIO = 3, 18, [None]
# pausa prima del "no" che chiude una frase (26/12, audit; confronto dei motori: con la sola virgola 1 presa buona su 8, 48 su 61 nelle altre
# frasi). Soglie della prova del 26/12: silenzio da 80 a 600 ms e volume del "no" da -8 a +10 dB sulla parola prima. Una presa fuori non vale:
# fino a PRESE_NO prese in piu, sempre entro PRESE_MINUTI; se non ne passa nessuna il reel esce con la sola musica, mai con una presa scartata
NO_PAUSA, NO_VOLUME, PRESE_NO = (80, 600), (-8.0, 10.0), 9
VOCE5 = [None]   # voce nuova (29/12, video/voce5.py): solo con voce.metodo = 5 nei dati di K-Hub; None = tutto come prima, il file non si carica nemmeno
REEL = [False]   # regole del 25/12 solo per i reel (main le accende): i video lunghi usano genera() con i loro criteri
SIM = {'f': None}   # somiglianza alla voce vera (ECAPA): None se non disponibile, e la scelta della presa resta quella di prima


def prepara_somiglianza(tenuto='/tmp/tenuto.flac', ecapa='/tmp/ecapa-src'):
    """Somiglianza di una frase alla voce vera di Dino (23/12): ECAPA (speechbrain, revisione fissata nel workflow) contro il centro
    delle sue registrazioni tenute da parte (mai usate come riferimento della voce), a coppie di frasi rifinite come in produzione:
    stessa misura del criterio 5. Se manca qualcosa torna None e il reel esce senza voce (25/12, audit: controlla_voce)."""
    try:
        if not (os.path.exists(tenuto) and os.path.isdir(ecapa)): print('somiglianza: non disponibile', flush=True); return None
        import numpy as np, librosa, soundfile as sf, torch
        from speechbrain.inference.speaker import EncoderClassifier
        ec = EncoderClassifier.from_hparams(source=ecapa, savedir='/tmp/ecapa', run_opts={'device': 'cpu'})
        def emb(x): e = ec.encode_batch(torch.tensor(x).unsqueeze(0)).squeeze().detach().numpy(); return e / np.linalg.norm(e)
        def w16(p): return librosa.load(p, sr=16000, mono=True)[0]
        y = w16(tenuto); seg = []
        for a, b in librosa.effects.split(y, top_db=35):
            if seg and (a - seg[-1][1]) / 16000 < 0.6: seg[-1][1] = b
            else: seg.append([a, b])
        ten = []
        for a, b in [p for p in seg if (p[1] - p[0]) / 16000 >= 0.8]:
            sf.write('/tmp/ten.wav', y[a:b], 16000); rifinisci('/tmp/ten.wav', '/tmp/ten-r.wav'); ten.append(w16('/tmp/ten-r.wav'))
        for f in ('/tmp/ten.wav', '/tmp/ten-r.wav'): os.remove(f)
        coppie = [np.concatenate([ten[i], np.zeros(2400, np.float32), ten[i + 1]]) for i in range(0, len(ten) - 1, 2)]
        if len(coppie) < 5: print('somiglianza: registrazioni vere insufficienti', flush=True); return None
        M = np.mean([emb(c) for c in coppie], axis=0); M /= np.linalg.norm(M)
        print(f'somiglianza: pronta ({len(coppie)} coppie vere)', flush=True)
        def misura(f):   # una misura che si rompe a meta vale non misurata, mai un errore generico della voce
            try: return float(np.dot(emb(w16(f)), M))
            except Exception as e: print('somiglianza: misura non riuscita,', type(e).__name__, flush=True); return None
        return misura
    except Exception as e:
        print('somiglianza: non disponibile,', type(e).__name__, flush=True); return None


def avviso_coda(migliore, i, nome):
    """Tutte le prese con la coda rumorosa: si tiene la meno sporca e si scrive fra gli avvisi, senza paracadute (prima fase, 23/12)."""
    if migliore[4]: AVVISI.append(f'coda della frase {i + 1} di {nome}')


def fine_misurata(e):
    """La fine di una presa come numero finito, altrimenti None (25/12, audit): con nan ogni confronto e falso, quindi una fine nan non
    farebbe mai scattare ne la scelta ne il taglio senza dirlo. None vuol dire non misurata: vale l ordine di sempre, e genera lo scrive."""
    return float(e) if isinstance(e, (int, float)) and math.isfinite(e) else None


def meglio(a, b):
    """La presa a e migliore di b? Prima la lettura (voto pieno da 0,97, poi sopra SOGLIA, poi il resto), poi la somiglianza come
    soglia (sopra SOMIGLIANZA_MIN o no), poi il voto piu alto, solo a parita la piu somigliante: una presa somigliante ma impastata
    non vince su una chiara e abbastanza somigliante (audit del 23/12). Regola della fine (25/12, audit): se a e b passano entrambe
    tutti i controlli di oggi (voto da 0,97, somiglianza da SOMIGLIANZA_MIN, coda pulita) e hanno la fine misurata (sesto valore,
    scatto_fine), la fine sotto FINE_MAX vince per prima; altrimenti l ordine di sempre. Una presa che non passa non vince mai per la
    fine: le prese che passano stanno gia sopra tutte le altre nell ordine di sempre."""
    if b is None: return True
    if REEL[0]:   # 25/12 (audit): sotto SOMIGLIANZA_FRASE il reel perde la voce, quindi prima una presa capita e abbastanza sua
        vale = lambda p: p[0] >= SOGLIA and (p[3] is None or p[3] >= SOMIGLIANZA_FRASE)
        if vale(a) != vale(b): return vale(a)
    passa = lambda p: p[0] >= 0.97 and (p[3] is None or p[3] >= SOMIGLIANZA_MIN) and not (p[4] if len(p) > 4 else 0.0)
    fa, fb = fine_misurata(a[5] if len(a) > 5 else None), fine_misurata(b[5] if len(b) > 5 else None)   # nan o inf: non misurata
    if passa(a) and passa(b) and fa is not None and fb is not None and (fa < FINE_MAX) != (fb < FINE_MAX): return fa < FINE_MAX
    livello = lambda p: 2 if p[0] >= 0.97 else 1 if p[0] >= SOGLIA else 0
    if livello(a) != livello(b): return livello(a) > livello(b)
    ca, cb = (a[4] if len(a) > 4 else 0.0), (b[4] if len(b) > 4 else 0.0)   # coda pulita prima, fra le sporche la meno sporca
    if (ca > 0) != (cb > 0): return ca == 0
    if ca != cb: return ca < cb
    soglia = lambda p: p[3] is None or p[3] >= SOMIGLIANZA_MIN
    if soglia(a) != soglia(b): return soglia(a)
    if a[0] != b[0]: return a[0] > b[0]
    return a[3] is not None and b[3] is not None and a[3] > b[3]


def isole(x, sr):
    """Tratti di suono (inizio, fine in campioni) sopra -40 dB dal massimo della presa, a blocchi di 10 ms."""
    import librosa
    return [(int(a), int(b)) for a, b in librosa.effects.split(x, top_db=40, frame_length=int(sr * 0.032), hop_length=int(sr * 0.01))]


def pulisci_bordi(x, sr, fine):
    """Toglie i suoni brevi che Chatterbox lascia attorno al parlato. Diagnosi del 23/12 (8 prese della stessa frase): dopo l ultima
    parola isole di 10-190 ms, fino a 1,6 s dopo; il taglio del silenzio le teneva perche stanno sopra -45 dBFS, ed era lo scatto
    sentito da Dino dopo la frase. Dopo: via le isole che cominciano oltre la fine dell ultima parola di Whisper + 0,1 s. Prima: via
    le isole sotto gli 80 ms misurati (suoni sotto i 50 ms circa: la finestra di 32 ms le allarga) seguite da almeno 150 ms di
    silenzio (una parola vera, anche e, dura di piu). Margini di 20 ms prima e 60 dopo."""
    iv = isole(x, sr)
    if not iv or fine is None: return x
    tieni = [p for p in iv if p[0] / sr <= fine + 0.1] or iv[:1]
    while len(tieni) > 1 and (tieni[0][1] - tieni[0][0]) / sr < 0.08 and (tieni[1][0] - tieni[0][1]) / sr >= 0.15: tieni.pop(0)
    return x[max(0, tieni[0][0] - int(0.02 * sr)):min(len(x), tieni[-1][1] + int(0.06 * sr))]


def coda(f, wm):
    """Suono attaccato dopo l ultima parola (23/12, taratura sulle registrazioni vere di Dino). A blocchi di 20 ms, voce = 95esimo
    percentile dei blocchi sopra -60 dB. m1: secondi sopra voce -35 dopo la fine dell ultima parola di Whisper (+40 ms); m6: secondi
    sopra voce -35 dopo la fine dell energia della voce (ultimo blocco sopra voce -25, senza Whisper); dopo: secondi dalla fine
    dell ultima parola alla fine della presa. None se Whisper non sente parole."""
    import numpy as np, soundfile as sf
    p = [w for s in wm.transcribe(f, language='it', beam_size=5, word_timestamps=True)[0] for w in (s.words or [])]
    if not p: return None
    e = p[-1].end
    x, sr = sf.read(f, dtype='float32')
    if x.ndim > 1: x = x.mean(axis=1)
    n = int(sr * 0.02); k = len(x) // n
    if k < 5: return None
    db = 10 * np.log10((x[:k * n].reshape(k, n) ** 2).mean(axis=1) + 1e-12); t = np.arange(k) * 0.02
    voce = float(np.percentile(db[db > -60], 95)) if (db > -60).any() else -20.0
    sopra = np.where(db > voce - 25)[0]; ev = (sopra[-1] + 1) * 0.02 if len(sopra) else 0.0
    return {'m1': round(float((db[t >= e + 0.04] > voce - 35).sum() * 0.02), 2), 'm6': round(float((db[t >= ev] > voce - 35).sum() * 0.02), 2),
            'dopo': round(float(len(x) / sr - e), 2)}


def eccesso_coda(c):
    """0 se la coda e pulita, altrimenti quanto supera la soglia peggiore (1,2 = 20% oltre): fra prese tutte cattive vince la meno sporca."""
    if not c: return 0.0
    x = max(c['m1'] / CODA_M1, c['m6'] / CODA_M6, c['dopo'] / CODA_DOPO)
    return round(x, 3) if x >= 1.0 else 0.0


def scatto(f):
    """Scatto piu forte di una frase rifinita (23/12, seconda definizione). Uno scatto e un impulso acuto che sale e scende in pochi
    ms: a blocchi di 2 ms, picco oltre 6 kHz di un blocco contro il piu forte dei blocchi da 4 a 8 ms prima e dopo. Una fricativa
    (s, z, f) o l attacco di una consonante restano alti dopo e non contano; la prima definizione (contro il fondo di 50 ms) dava
    valori alti anche alle frasi vere. Esclusi i primi e gli ultimi 60 ms (attacco e dissolvenza). Valore in dB e secondo."""
    import numpy as np, soundfile as sf
    from scipy.signal import butter, sosfilt
    x, sr = sf.read(f, dtype='float32')
    if x.ndim > 1: x = x.mean(axis=1)
    w = sr // 500; h = np.abs(sosfilt(butter(4, 6000, 'hp', fs=sr, output='sos'), x)); n = len(h) // w
    if n < 70: return 0.0, 0.0
    P = h[:n * w].reshape(n, w).max(axis=1); Q = np.sqrt((h[:n * w].reshape(n, w) ** 2).mean(axis=1)) + 1e-6
    lato = np.full(n, np.inf)
    for j in range(30, n - 30): lato[j] = max(Q[j - 4:j - 1].max(), Q[j + 2:j + 5].max())
    r = 20 * np.log10(P / lato); j = int(np.argmax(r))
    return float(r[j]), j * w / sr


def curva_scatto(x, sr, fondo=0.0):
    """r di scatto() per ogni blocco di 2 ms (stessa formula senza il ciclo, come tutorial/scatti_mix.py): -inf nei primi e negli
    ultimi 30 blocchi, vuota sotto i 70 blocchi."""
    import numpy as np
    from scipy.signal import butter, sosfilt
    if x.ndim > 1: x = x.mean(axis=1)
    w = sr // 500; h = np.abs(sosfilt(butter(4, 6000, 'hp', fs=sr, output='sos'), x)); n = len(h) // w
    r = np.full(max(n, 0), -np.inf)
    if n < 70: return r
    P = h[:n * w].reshape(n, w).max(axis=1); Q = np.sqrt((h[:n * w].reshape(n, w) ** 2).mean(axis=1)) + 1e-6
    j = np.arange(30, n - 30)
    lato = np.maximum(np.max(np.stack([Q[j - 4], Q[j - 3], Q[j - 2], Q[j + 2], Q[j + 3], Q[j + 4]]), axis=0), fondo)   # fondo 0: scatto() identico
    r[30:n - 30] = 20 * np.log10(np.maximum(P[30:n - 30], 1e-12) / lato); return r


def scatto_bordi(f):
    """Solo diagnosi (24/12 sera, audit): lo scatto ai bordi della presa rifinita, che scatto() non guarda (primi e ultimi 60 ms).
    La presa si misura con 0,2 s di silenzio attorno, come finisce nel mix. Torna (dB all inizio, ms dall inizio, dB alla fine,
    ms dalla fine) nei primi e negli ultimi 120 ms, fine con i 6 ms dopo (lo scatto di un arresto netto cade nel blocco a meta). Non decide nulla: va solo nel log dei tentativi."""
    import numpy as np, soundfile as sf
    x, sr = sf.read(f, dtype='float32')
    if x.ndim > 1: x = x.mean(axis=1)
    z = np.zeros(int(0.2 * sr), np.float32); r = curva_scatto(np.concatenate([z, x, z]), sr); nb = len(x) * 500 // sr
    if nb < 120: return None
    a = r[100:160]; b = r[100 + nb - 60:100 + nb + 3]; ia = int(np.argmax(a)); ib = int(np.argmax(b))   # +3: l ultimo blocco a meta
    return float(a[ia]), ia * 2, float(b[ib]), (60 - ib) * 2


def scatto_fine(f, banda=None):
    """Scatto alla fine della presa come lo misura tutorial/controllo_mix.py (scatti_blocchi) nella traccia della voce montata (25/12,
    lungo 51696648500: 30,3 dB a 1:09.95 alla fine della frase 14, dove scatto() non guarda perche esclude gli ultimi 60 ms). Come
    in tutorial/audio.py la presa va fra gli zeri (0,2 s prima e dopo, adelay e apad) e poi a 48 kHz; come in controllo_mix, mono,
    due passa alto di ffmpeg a 6 kHz, s16le, blocchi di 96 campioni (2 ms), picco del blocco contro il piu forte RMS dei blocchi da
    4 a 8 ms prima e dopo, con il pavimento a PAVIMENTO_FINE_DB, e niente valore sotto il pavimento. Il ricampionamento alza gli
    spigoli (23,8 dB nella presa, 30,3 nel mix) e lo zero dopo la presa conta solo fino al pavimento. Con banda=(basso, alto) la
    stessa misura in quella banda, solo per il log (tic sentito a 4:16.686 del lungo bm3, fino a 5,5 kHz). Torna (dB, ms dalla fine)
    negli ultimi 120 ms, fine con i 6 ms dopo; (0.0, 0) se la presa e corta."""
    import numpy as np, soundfile as sf
    filtro = ('highpass=f=6000:poles=2,highpass=f=6000:poles=2' if banda is None else
              f'highpass=f={banda[0]}:poles=2,highpass=f={banda[0]}:poles=2,lowpass=f={banda[1]}:poles=2,lowpass=f={banda[1]}:poles=2')
    raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', f, '-af', 'adelay=200:all=1,apad=pad_dur=0.2,aformat=sample_rates=48000:channel_layouts=mono,'
                          + filtro, '-f', 's16le', '-'], capture_output=True, check=True).stdout
    a = np.frombuffer(raw[:len(raw) // 2 * 2], dtype='<i2').astype(np.float64)
    w = 96; n = len(a) // w; nb = int(sf.info(f).frames * 500 // sf.info(f).samplerate)
    if nb < 120 or n < 100 + nb + 8: return 0.0, 0
    B = a[:n * w].reshape(n, w) / 32768; P = np.abs(B).max(axis=1); Q = np.sqrt((B ** 2).mean(axis=1)); pav = 10 ** (PAVIMENTO_FINE_DB / 20)
    alto, dove = 0.0, 0
    for j in range(100 + nb - 60, 100 + nb + 3):
        if P[j] <= pav: continue
        e = 20 * np.log10(P[j] / max(Q[j - 4:j - 1].max(), Q[j + 2:j + 5].max(), pav))
        if e > alto: alto, dove = float(e), (100 + nb - j) * 2
    return alto, dove


def fine_parlato(x, sr):
    """Fine del parlato in secondi (25/12): ultimi tre tratti di 10 ms di fila sopra il piu alto fra il fondo (5o percentile) + 10 dB
    e il massimo meno 45 dB. Una s finale (fruscio 25-35 dB sotto le vocali) resta parlato; un click da solo (un tratto) no."""
    import numpy as np
    w = sr // 100; n = len(x) // w
    if n < 5: return len(x) / sr
    e = 20 * np.log10(np.sqrt((x[:n * w].reshape(n, w).astype(np.float64) ** 2).mean(axis=1)) + 1e-9)
    su = e > max(np.percentile(e, 5) + 10, e.max() - 45)
    for j in range(n - 1, 1, -1):
        if su[j] and su[j - 1] and su[j - 2]: return (j + 1) * w / sr
    return len(x) / sr


def taglia_coda(f, out):
    """La presa tagliata dopo la fine del parlato + TAGLIO_MARGINE, con TAGLIO_DISSOLVENZA in fondo, in out. Torna i ms tolti (0 se
    non c e niente da togliere: out non si scrive)."""
    import numpy as np, soundfile as sf
    x, sr = sf.read(f, dtype='float32')
    if x.ndim > 1: x = x.mean(axis=1)
    fine = int(min(len(x), round((fine_parlato(x, sr) + TAGLIO_MARGINE) * sr)))
    if fine >= len(x) - int(0.005 * sr): return 0
    y = x[:fine].copy(); d = int(TAGLIO_DISSOLVENZA * sr); y[-d:] *= np.linspace(1, 0, d, dtype=np.float32)
    sf.write(out, y, sr, subtype='PCM_16'); return round((len(x) - fine) * 1000 / sr)


def coda_tagliata(f, fine0, v0, s0, testo, wm, out='/tmp/rt.wav'):
    """Seconda strada della fine (25/12): solo quando la presa scelta ha la fine da FINE_MAX in su. Taglia la coda della presa scelta,
    la rilegge con Whisper, rimisura somiglianza e scatto_fine (con gli zeri e il pavimento, come nel mix). Tiene la presa tagliata
    solo se la fine scende e ne voto ne somiglianza peggiorano. Torna (file da usare, riga per il log o None, ms tolti, fine)."""
    ms = taglia_coda(f, out)
    if not ms: return f, None, 0, fine0
    ft = scatto_fine(out)[0]
    vt = voto(testo, ' '.join(s.text for s in wm.transcribe(out, language='it', beam_size=5)[0]))
    st = SIM['f'](out) if SIM['f'] and s0 is not None else None
    regge = ft < fine0 and vt >= v0 and (st is None or st >= s0 - TAGLIO_SIM)
    riga = (f'coda tagliata di {ms} ms: fine {fine0:.1f}->{ft:.1f} dB, rilettura {v0:.2f}->{vt:.2f}'
            + (f', somiglianza {s0:.3f}->{st:.3f}' if st is not None else '') + ('' if regge else ', tenuta la presa intera'))
    return (out, riga, ms, ft) if regge else (f, riga, ms, fine0)


def scatti_mix(uscita, video, attacchi=(), fondo=None):
    """Scatti della voce nel reel finito (24/12, B2 dell audit): la misura di scatto() su tutto l audio, bordi delle frasi compresi,
    contro lo stesso reel con la sola musica. Il reel con la voce del 23/12 (profilo-7440767504899153921) aveva uno scatto di 32,7 dB
    a fine frase (musica 8,7), dove la misura della presa non guarda (primi e ultimi 60 ms); il collaudo del 24/12 notte ne aveva
    quattro fino a 44 dB con le prese tutte sotto 28,2 (anche dentro le frasi: il loudnorm del mix alza gli spigoli di circa 6 dB,
    misura dei video lunghi). Torna [(secondi, dB, dB della sola musica)], un elemento ogni 50 ms al massimo."""
    import numpy as np, soundfile as sf
    r = []
    for k, f in enumerate((uscita, video)):
        subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', f, '-vn', '-ac', '1', '-ar', '48000', '-c:a', 'pcm_f32le', f'/tmp/smx{k}.wav'], check=True)
        r.append(curva_scatto(sf.read(f'/tmp/smx{k}.wav', dtype='float32')[0], 48000, 10 ** (FONDO_SCATTI_DB / 20) if fondo is None else fondo))
        os.remove(f'/tmp/smx{k}.wav')
    v, m = r; out, ultimo = [], -1.0
    soglia = np.full(len(v), SCATTO_MAX)   # 25/12: negli attacchi dopo un silenzio (secondi, da scatti_mix_ko) soglia ATTACCO_SCATTO
    for a, b in attacchi: soglia[max(0, int(a / 0.002)):max(0, int(b / 0.002) + 1)] = ATTACCO_SCATTO
    for j in np.nonzero(v > soglia)[0]:
        a, b = max(0, j - 3), min(len(m), j + 4)
        mu = float(m[a:b].max()) if a < b else float('-inf')   # oltre la fine della sola musica (scheda allungata): nessun colpo
        if v[j] - mu > SCATTO_MIX_MARGINE and j * 0.002 - ultimo > 0.05:
            out.append((round(j * 0.002, 3), round(float(v[j]), 1), round(mu, 1))); ultimo = j * 0.002
    return out


def scatti_mix_ko(video, uscita, ini, clip, tempo):
    """Paracadute se il reel finito ha uno scatto della voce (24/12). Nel log tempo, frase e valore della presa da sola nello stesso
    punto: alto = scatto gia nella presa (bordi), basso = nato nel mix. Misura non riuscita: paracadute (meglio il reel solo musica)."""
    fine = [ini[j] + durata(f) / tempo for j, f in enumerate(clip)]
    att = [(ini[j] - ATTACCO_PRIMA, ini[j] + ATTACCO_DOPO) for j in range(len(clip)) if j == 0 or fine[j - 1] <= ini[j] - ATTACCO_SILENZIO]
    try: sm = scatti_mix(uscita, video, att)
    except Exception as e: raise Paracadute(f'scatti di {video} non misurati ({type(e).__name__})')
    if not sm: return
    for t, db, mu in sm[:5]:
        fr = next((j for j in range(len(clip)) if ini[j] - 0.1 <= t <= fine[j] + 0.1), None); pr = ''
        if fr is not None:
            try:
                import soundfile as sf
                import numpy as np   # presa con 0,2 s di silenzio attorno: anche i suoi bordi si misurano (scatto() li esclude)
                x, sr = sf.read(clip[fr], dtype='float32'); x = x.mean(axis=1) if x.ndim > 1 else x; z = np.zeros(int(0.2 * sr), np.float32)
                c = curva_scatto(np.concatenate([z, x, z]), sr); k = int((t - ini[fr]) * tempo / 0.002) + 100
                pr = f', presa da sola {float(c[max(0, k - 3):k + 4].max()):.1f} ({min(t - ini[fr], fine[fr] - t):.3f} s dal bordo)' if 0 <= k < len(c) else ''
            except Exception: pr = ''
        print(f'{video}: scatto della voce a {t:.3f} s, {db:.1f} dB (musica {mu:.1f})' + (f', frase {fr + 1} a {t - ini[fr]:.3f} s{pr}' if fr is not None else ''), flush=True)
    raise Paracadute(f'scatto della voce nel montaggio di {video} ({max(x[1] for x in sm):.1f} dB)')


def rifinisci(src, out):
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', src, '-af', RIFINITURA, '-ar', '48000', '-c:a', 'pcm_s16le', out], check=True)
# pronunce scelte da Dino a orecchio (prove del 21-22/12); le parole si cercano intere, senza distinguere maiuscole;
# prodotti K-: la K si legge chèi (Dino, 22/12)
DIZ = [('kore77.com', 'kòresettantasette puntocòm'), ('kore77', 'kòresettantasette'), ('shopify', 'sciopifài'), ('brand', 'brènd'),
       ('fashion', 'fescion'), ('luxury', 'luxury'), ('digital core', 'digital còr'), ('kpi', 'kèipiài'), ('api', 'èi pi ài'),
       ('aws', 'èi dàbliu ès'),   # all inglese, come la dice Dino (ascolto del 2/1/2027); grafia di partenza, la taratura prova le altre (video/taratura-aws.json)
       ('b2b', 'bitubì'), ('roi', 'ròi'), ('seo', 'sèo'), ('lock-in', 'lòk-in'), ('know-how', 'nóuhau'), ('tech', 'tèk'),
       ('e-commerce', 'i-còmmers'), ('marketplace', 'màrket-pleis'), ('pricing', 'praising'), ('retail', 'reteil'), ('team', 'tìm'), ('ai', 'intelligenza artificiale'),
       ('k-hub', 'chèi-hab'), ('k-orchestrator', 'chèi-orchestrèitor'), ('k-platform', 'chèi-plàtform')]
VIDEO = [('reel.mp4', 'testi'), ('reel-45.mp4', 'testi'), ('reel-tt.mp4', 'testiTt')]


PAROLA_OK = re.compile(r"[A-Za-z0-9][A-Za-z0-9 .'-]{0,39}")
GRAFIA_OK = re.compile(r"[a-zA-Z\u00c0-\u00ff' -]{1,40}")


# grafie scelte da Dino all ascolto delle prove 20 e 21 (22/12): fisse, i dati di K-Hub non le cambiano mai
SCELTE = {'kore77.com': 'kòresettantasette puntocòm', 'kore77': 'kòresettantasette', 'know-how': 'nóuhau', 'lock-in': 'lòk-in', 'tech': 'tèk', 'fashion': 'fescion', 'b2b': 'bitubì',
          'luxury': 'luxury', 'marketplace': 'màrket-pleis', 'pricing': 'praising', 'retail': 'reteil'}   # Dino, 23/12; marketplace 24/12 (taratura: màrket-pleis 1,00 in tutte le prese, màrchepleis oscillava fra 0,80 e 1,00)


def dati_voce(v):
    """Dizionario e varianti confermati da Dino con la taratura di K-Hub (dati.voce.diz e varianti, 2026-12-23): completano DIZ e
    VARIANTI senza un rilascio. Una parola gia nel dizionario prende la grafia confermata; le voci malformate si scartano.
    dino (24/12, reel-linkedin, audit e Orchestratore): parole la cui grafia in diz e una conferma a mano di Dino in K-Hub; vincono
    anche sulle SCELTE (l ultima scelta di Dino conta). Senza dino tutto come prima."""
    nuove, scarti = 0, 0
    dino = {p.strip().lower() for p in (v.get('dino') or []) if isinstance(p, str)}
    for x in v.get('diz') or []:
        a, b = (str(x[0]).strip(), str(x[1]).strip()) if isinstance(x, (list, tuple)) and len(x) == 2 else ('', '')
        if not PAROLA_OK.fullmatch(a) or not GRAFIA_OK.fullmatch(b): scarti += 1; continue
        k = a.lower()
        if k in SCELTE and k not in dino: scarti += 1; continue   # scelta di Dino: cambia solo con un rilascio o una sua nuova conferma a mano
        i = next((j for j, (c, _) in enumerate(DIZ) if c == k), None)
        if i is None: DIZ.append((k, b)); nuove += 1
        else: DIZ[i] = (k, b)
    if nuove: DIZ.sort(key=lambda x: -len(x[0]))   # parole lunghe prima: kore77.com prima di kore77
    var = v.get('varianti') if isinstance(v.get('varianti'), dict) else {}
    for p, lista in var.items():
        if not PAROLA_OK.fullmatch(str(p)) or not isinstance(lista, list): scarti += 1; continue
        # almeno 4 caratteri (revisione del 23/12): una variante corta come "no" o "lo" nasconderebbe errori veri
        ok = [str(x).strip() for x in lista if GRAFIA_OK.fullmatch(str(x).strip()) and len(str(x).strip()) >= 4]
        scarti += len(lista) - len(ok)
        if ok: VARIANTI.setdefault(str(p).lower(), []).extend(x for x in ok if x not in VARIANTI.get(str(p).lower(), []))
    # su stderr (23/12): indici.py scrive su stdout solo la lista per la matrice del workflow
    if scarti: print('dizionario dai dati: voci scartate', scarti, file=sys.stderr, flush=True)


# sigle che in italiano sono anche parole (23/12 sera, ascolto di Dino del tutorial): "ai rivenditori" diventava "intelligenza artificiale
# rivenditori". Queste si leggono come sigla solo scritte in maiuscolo; le altre voci restano senza distinzione di maiuscole.
SOLO_MAIUSCOLE = {'ai', 'api'}


def voce_re(a):
    """Espressione e flag per trovare la voce a del dizionario in un testo (stessa regola di pron)."""
    if a.lower() in SOLO_MAIUSCOLE: return r'(?<![\w-])' + re.escape(a.upper()) + r'(?![\w-])', 0
    return r'(?<![\w-])' + re.escape(a) + r'(?![\w-])', re.I


# virgola prima del "no" o "sì" che chiude una frase di contrasto (25/12: "a gennaio no." usciva "gennaio 9"). Solo nel testo letto da
# Chatterbox: pron serve solo a generare, sottotitoli, schermo e rilettura tengono il testo scritto. Non tocca il no che fa parte della
# frase ("la risposta è no", "abbiamo scelto di no", "diciamo no") ne i gruppi di una parola sola ("quella no", "Spesso no").
NO_LEGATO = set('''è era sarà sia fosse di che un il del al e ed o né non più meno anche ancora già perché se come forse magari proprio certo sempre invece ora
 dico dici dice diciamo dite dicono dire direi detto diceva rispondo risponde rispondiamo rispondono rispondere risposto'''.split())
NO_FINALE = re.compile(r"([^\s,;:.!?…]+\s+)([^\s,;:.!?…]+)(\s+(?:no|sì)(?=[.!…]|\s*$))", re.I)


def stacca_no(t):
    return NO_FINALE.sub(lambda m: m.group(0) if m.group(2).lower() in NO_LEGATO else m.group(1) + m.group(2) + ',' + m.group(3), t)


NO_STACCATO = re.compile(r",\s+no(?=[.!…]|\s*$)", re.I)


def no_isolati(testo):
    """Quali "no" della frase stanno da soli dopo la virgola (scritta o messa da stacca_no), e quanti "no" ha in tutto. Il "sì" non si
    misura: le soglie vengono solo da prove sul "no"."""
    t = stacca_no(testo); soli = {m.end() for m in NO_STACCATO.finditer(t)}
    tutti = [m.end() for m in re.finditer(r'\bno\b', t, re.I)]
    return [i for i, e in enumerate(tutti) if e in soli], len(tutti)


def misura_no(f, wm, testo):
    """Per ogni "no" isolato: ms di silenzio prima (15 dB sotto la parola prima) e dB del "no" contro la parola prima. Stesso conto del
    confronto dei motori del 26/12. None se Whisper non trova la parola: la presa non vale. Un "no" finale sentito male e l ultima parola."""
    import numpy as np, librosa
    W = [(p.word, p.start, p.end) for s in wm.transcribe(f, language='it', beam_size=5, word_timestamps=True)[0] for p in (s.words or [])]
    quali, quanti = no_isolati(testo); dove = [i for i, p in enumerate(W) if norm(p[0]) == ['no']]
    if len(dove) == quanti: dove = [dove[i] for i in quali]
    elif quali == [quanti - 1] and re.search(r'\bno\W*$', testo, re.I): dove = [len(W) - 1]
    else: return None
    if not dove or min(dove) < 1: return None
    x = librosa.load(f, sr=16000, mono=True)[0]; db = 20 * np.log10(librosa.feature.rms(y=x, frame_length=320, hop_length=160)[0] + 1e-7)
    p90 = lambda a, b: float(np.percentile(db[int(a * 100):max(int(b * 100), int(a * 100) + 1)], 90)); esce = []
    for i in dove:
        (_, a, b), (_, c, d) = W[i - 1:i + 1]; q, n = p90(a, b), p90(c, d); m = k = 0
        for v in db[int((a + b) * 50):int((c + d) * 50)]: k = k + 1 if v <= q - 15 else 0; m = max(m, k)
        esce.append((m * 10, round(n - q, 1)))
    return esce


def no_buono(m):
    return bool(m) and all(NO_PAUSA[0] <= p <= NO_PAUSA[1] and NO_VOLUME[0] <= d <= NO_VOLUME[1] for p, d in m)


def pron(t):
    t = stacca_no(t)
    for a, b in DIZ:
        p, fl = voce_re(a)
        t = re.sub(p, b, t, flags=fl)
    return t


UNITA = 'zero uno due tre quattro cinque sei sette otto nove dieci undici dodici tredici quattordici quindici sedici diciassette diciotto diciannove'.split()
DECINE = ' _ venti trenta quaranta cinquanta sessanta settanta ottanta novanta'.split(' ')


def numero(n):
    """Numero in lettere come lo scrive Claude nei testi (2500 = duemilacinquecento): Whisper scrive spesso le cifre."""
    if n < 20:
        return UNITA[n]
    if n < 100:
        d, u = DECINE[n // 10], n % 10
        return (d[:-1] if u in (1, 8) else d) + (UNITA[u] if u else '')
    if n < 1000:
        c, r = n // 100, n % 100
        s = 'cento' if c == 1 else UNITA[c] + 'cento'
        return s + ((numero(r)[1:] if r // 10 == 8 else numero(r)) if r else '')
    if n < 1000000:
        m, r = n // 1000, n % 1000
        return ('mille' if m == 1 else numero(m) + 'mila') + (numero(r) if r else '')
    m, r = n // 1000000, n % 1000000
    return ('un milione' if m == 1 else numero(m) + ' milioni') + (' ' + numero(r) if r else '')


def norm(t):
    t = unicodedata.normalize('NFKD', t.lower()); t = ''.join(c for c in t if not unicodedata.combining(c))
    t = t.replace('kore 77', 'kore77').replace('core 77', 'kore77').replace('core77', 'kore77')
    t = re.sub(r'(?<=\d)[.,](?=\d{3}\b)', '', t).replace('%', ' per cento')
    t = re.sub(r'\b\d{1,9}\b', lambda x: numero(int(x.group())), t)
    return re.sub(r'[^a-z0-9 ]+', ' ', t).split()


# Come Whisper trascrive le pronunce approvate da Dino (prove 20 e 22 del 2026-12-22): valgono come la parola giusta, solo se la
# parola e nel testo. Sostituita solo la sequenza esatta: le parole vicine restano nel confronto e un loro errore abbassa il voto.
VARIANTI = {'lock-in': ['l occhin', 'locchino', 'locchin', 'lo chin', 'locking', 'lock in'],
            'know-how': ['no wow', 'nuwow', 'nu wow', 'nou au', 'no au', 'now how', 'no how', 'nuau', 'nu au'],   # nuau e nu au: prova del 23/12
            # controllo delle 18 frasi del 23/12 (6 prese): pronunce giuste che Whisper scrive in un altro modo
            'tech': ['tec'], 'fashion': ['fescion'], 'clic': ['click'], 'il roi': ['i roi']}
# 'con kore77' sentito 'concorre 77' NON e una variante (revisione del 23/12): la fusione si sente anche a orecchio, la regia evita
# 'con KORE77' finche la taratura non trova una grafia che regge


def ammesse(testo, sentito):
    """Parole sentite da Whisper con le varianti approvate riportate alla parola scritta."""
    t, s = norm(testo), norm(sentito)
    for parola, varianti in VARIANTI.items():
        p = norm(parola)
        if not any(t[i:i + len(p)] == p for i in range(len(t))): continue
        for v in sorted((norm(x) for x in varianti), key=len, reverse=True):
            i = 0
            while i + len(v) <= len(s):
                if s[i:i + len(v)] == v: s = s[:i] + p + s[i + len(v):]; i += len(p)
                else: i += 1
    return s


def unisci(t):
    """Punti e trattini tra lettere tolti (re-platforming = replatforming, U.I. = UI), come puro() della taratura (23/12)."""
    return re.sub(r'(?<=\w)[.-](?=\w)', '', str(t))


def _dentro(p, lista):
    return bool(p) and any(lista[i:i + len(p)] == p for i in range(len(lista) - len(p) + 1))


def voto(testo, sentito):
    """Voto di produzione: quello di sempre, oppure quello con punti e trattini tra lettere tolti, cosi un trattino di Whisper non
    boccia una parola detta giusta (controllo delle frasi del 23/12). Il secondo vale solo se ogni parola con un punto o un trattino
    tra lettere, nel testo o nel sentito, si ritrova unita e uguale dall altra parte (re-platforming = replatforming, e-commerce =
    ecommerce): togliere il trattino non deve avvicinare un errore vero (lock-in sentito login, K-Hub sentito Khab; revisione del
    23/12). Le parole attaccate restano errori (seotecnica, nelluxury)."""
    a = difflib.SequenceMatcher(None, norm(testo), ammesse(testo, sentito)).ratio()
    T, S = norm(unisci(testo)), norm(unisci(sentito))
    rx = re.compile(r'\w[.-]\w')
    if not all(_dentro(norm(unisci(w)), altra) for frase, altra in ((testo, S), (sentito, T)) for w in frase.split() if rx.search(w)):
        return a
    return max(a, difflib.SequenceMatcher(None, T, ammesse(unisci(testo), unisci(sentito))).ratio())


def inizi(tempi):
    """Secondo in cui parte ogni frase: copertina, 3 punti, chiusura (tagli di video/hf-reel.js: COP, +PUNTO, +2 PUNTI, [sequenza
    rapida], C0 = inizio della chiusura, FINE)."""
    t = [float(x) for x in tempi.get('tagli', [])]
    if len(t) < 5: return None
    return [0.4] + [round(x + 0.2, 2) for x in (t[0], t[1], t[2], t[-2])]


FRASI = []   # esito frase per frase del reel (23/12, prova generale in K-Hub): voto e scatto della presa usata, tentativi
CODA = {'cattive': 0}   # prese con la coda rumorosa (23/12, prima fase: si rifanno, mai paracadute), nel riepilogo settimanale
CODA_M1, CODA_M6, CODA_DOPO = 0.30, 0.15, 0.45   # taratura del 23/12 (24 frasi vere, 12 prese, 14 negativi): massimi buoni 0,20 / 0,08 / 0,39
SCATTI = {'max': None, 'rifatte': 0}   # per lo stato della voce in K-Hub (riepilogo settimanale dal 28/12): scatto piu alto fra le prese misurate, prese rifatte per scatto


AVVISI = []   # cose non misurate che non fermano il reel, in voce.json (avvisi)


def esito(dati):
    if FRASI: dati = dict(dati, frasi=list(FRASI))
    if VOCE5[0]: dati = dict(dati, metodo=5, **({'cadenza': True} if getattr(VOCE5[0], 'adatta', None) else {}))
    if AVVISI: dati = dict(dati, avvisi=list(AVVISI))
    if SCATTI['max'] is not None: dati = dict(dati, coda=dict(CODA))
    if SCATTI['max'] is not None: dati = dict(dati, scatti={'max': round(SCATTI['max'], 1), 'rifatte': SCATTI['rifatte']})
    with open('voce.json', 'w') as f: json.dump(dati, f)
    print('voce:', dati.get('esito'), dati.get('motivo', ''), ' '.join(dati.get('file', [])), flush=True)


class Paracadute(Exception):
    def __init__(self, msg, parole=None):
        super().__init__(msg); self.parole = parole or []


# forme italiane tronche che finiscono in consonante: mai fra le parole da evitare (revisione di audit-dicembre, 22/12)
TRONCHE = {'alcun', 'allor', 'amor', 'ancor', 'andar', 'aver', 'bel', 'ben', 'buon', 'ciascun', 'cuor', 'dir', 'dottor',
           'dover', 'esser', 'far', 'fin', 'gran', 'han', 'ingegner', 'mal', 'nessun', 'nord', 'ognun', 'ovest', 'poter',
           'professor', 'pur', 'qual', 'qualcun', 'quel', 'san', 'saper', 'signor', 'son', 'tal', 'tener', 'veder', 'voler',
           'vuol', 'suol', 'maggior', 'miglior', 'peggior', 'minor', 'finor', 'neppur', 'oppur', 'eppur', 'ognor', 'talor', 'tuttor',
           'lasciar', 'star', 'parlar', 'trovar', 'metter', 'prender', 'venir', 'favor', 'fuor', 'ragion', 'invan', 'almen', 'nemmen', 'valor', 'onor', 'suor', 'cavalier', 'monsignor', 'senator', 'pian',
           'vien', 'tien', 'perfin', 'infin', 'comun', 'direttor', 'creder', 'legger', 'scriver', 'vender', 'comprar', 'pagar',
           'portar', 'restar', 'tornar', 'arrivar', 'pensar', 'cambiar', 'sentir', 'finir', 'capir', 'viver'}


def straniera(p):
    """Parola da imparare: nel dizionario, sigla, con lettere non italiane o finale in consonante (piu di 3 lettere).
    Le parole italiane comuni e i numeri non finiscono mai fra quelle da evitare."""
    q = ''.join(c for c in unicodedata.normalize('NFKD', p.lower()) if not unicodedata.combining(c))
    if any(q == a for a, _ in DIZ): return True
    if re.fullmatch(r'[0-9.,%]+', q) or q in TRONCHE: return False
    if re.search(r'[A-Z].*[A-Z0-9]', p) and len(p) >= 2: return True
    return bool(re.search(r'[kwxyj]', q)) or (len(q) > 3 and q[-1] not in 'aeiou')


def diverse(testo, sentito):
    """Solo diagnosi (24/12 sera, audit): le parole lette diverse da Whisper, 'attesa->sentita' (o '(manca)', '(in piu)'), per le
    frasi sotto soglia; nel log solo queste, non la trascrizione intera. Es. marketplace->market place."""
    a, b = norm(testo), norm(sentito); out = []
    for op, i1, i2, j1, j2 in difflib.SequenceMatcher(None, a, b, autojunk=False).get_opcodes():
        if op != 'equal': out.append((' '.join(a[i1:i2]) or '(in piu)') + '->' + (' '.join(b[j1:j2]) or '(manca)'))
    return '; '.join(out)


def sbagliate(testo, sentito):
    """Parole straniere del testo che la trascrizione non ritrova (sostituite o mancanti)."""
    pezzi = []   # (parola normalizzata, parola originale)
    for tok in testo.split():
        orig = tok.strip('.,;:!?"()\'')
        for n in norm(tok): pezzi.append((n, orig))
    ok = difflib.SequenceMatcher(None, [n for n, _ in pezzi], norm(sentito), autojunk=False).get_opcodes()
    out = []
    for op, i1, i2, _, _ in ok:
        if op in ('replace', 'delete'):
            for _, orig in pezzi[i1:i2]:
                if orig and straniera(orig) and orig not in out: out.append(orig)
    return out


def durata(f):
    return float(subprocess.run(['ffprobe', '-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', f], capture_output=True, text=True, check=True).stdout)


def presa_vuota(w, sr, minimo=0.3):
    """Presa senza voce (23/12 notte: \"forcing EOS token\" in tutti i giri dava un array vuoto e il job cadeva con ValueError)."""
    try: return int(w.numel()) < int(minimo * sr)
    except AttributeError: return len(w) < int(minimo * sr)


def altra_presa(m, grave=False):
    """Dopo le prese normali serve un altra presa? Solo se la migliore e sotto SOMIGLIANZA_MIN (o erano tutte vuote) o ha perso o
    aggiunto una parola che cambia la frase (grave, manca_grave: 25/12, audit), e c e tempo."""
    if AVVIO[0] is not None and time.monotonic() - AVVIO[0] >= PRESE_MINUTI * 60: return False
    return m is None or grave or (m[3] is not None and m[3] < SOMIGLIANZA_MIN)


def genera(m, wm, testi, nome, solo=None, tentativi=3):
    """Prese di ogni frase. Con solo=j rifa la sola frase j (ripresa per la musica, 23/12): stesso file, le altre restano."""
    if VOCE5[0]: return VOCE5[0].genera(m, wm, testi, nome, solo, tentativi)
    import torch, torchaudio as ta
    clip = []
    if nome == 'reel' and solo is None: FRASI.clear(); MIX['testi'] = list(testi)   # solo le frasi di questo reel, anche se una generazione precedente si e fermata a meta
    for i, testo in enumerate(testi):
        out = f'/tmp/voce-{nome}-{i}.wav'
        if solo is not None and i != solo: clip.append(out); continue
        migliore, sbagli, scatti, sporche, fini, grave = None, None, 0, 0, [], False
        col_no, senza_pausa, mis_no = REEL[0] and bool(no_isolati(testo)[0]), 0, {}
        for k in range(tentativi + (PRESE_NO if col_no else PRESE_PIU if REEL[0] and solo is None else 0)):   # col no anche nella ripresa per la musica
            serve_no = col_no and migliore is not None and migliore[0] < SOGLIA   # nessuna presa buona con il "no" staccato
            if k == tentativi and altra_presa(migliore, grave or serve_no): print(f'{nome} frase {i + 1}: {"nessuna presa buona con il no staccato" if serve_no else "parola mancante o in piu" if grave else "ancora poco somigliante"}, fino a {PRESE_NO if serve_no else PRESE_PIU} prese in piu', flush=True)
            if k >= tentativi and (not altra_presa(migliore, grave or serve_no) or (k >= tentativi + PRESE_PIU and not serve_no and migliore is not None)): k -= 1; break
            w = m.generate(pron(testo), language_id='it', audio_prompt_path='/tmp/rif.wav', exaggeration=0.55, cfg_weight=0.4, temperature=0.6)
            if presa_vuota(w, m.sr): print(f'{nome} frase {i + 1} tentativo {k + 1}: presa vuota, scartata', flush=True); continue   # 23/12 notte: EOS forzato, prima crash
            ta.save('/tmp/f.wav', w, m.sr)
            seg = list(wm.transcribe('/tmp/f.wav', language='it', beam_size=5, word_timestamps=True)[0])
            parole_t = [p for s in seg for p in (s.words or [])]
            x = w.squeeze(0).detach().cpu()
            xp = pulisci_bordi(x.numpy(), m.sr, parole_t[-1].end if parole_t else None)
            if len(xp) < len(x): ta.save('/tmp/f.wav', torch.from_numpy(xp.copy()).unsqueeze(0), m.sr)   # tolti suoni attorno al parlato
            rifinisci('/tmp/f.wav', f'/tmp/r{k}.wav'); sc, _ = scatto(f'/tmp/r{k}.wav')
            # 25/12 (audit): il voto che sceglie e sulla presa finita, quella che esce (misura su 90 prese: rifinisci ne cambia 15, 7 attraverso
            # SOGLIA); cosi anche coda_tagliata confronta due letture della stessa catena. La lettura di prima serve solo ai tempi delle parole
            sentito = ' '.join(s.text for s in wm.transcribe(f'/tmp/r{k}.wav', language='it', beam_size=5)[0])
            v = voto(testo, sentito); gr = manca_grave(testo, sentito) if REEL[0] else None
            if gr: v = min(v, SOGLIA - 0.01)   # 25/12 (audit): bocciata anche sopra 0,90
            if col_no:   # 26/12 (audit): qui la presa vale solo con la lettura piena, la pausa e il volume del "no" (regola del confronto)
                try: mn = misura_no(f'/tmp/r{k}.wav', wm, testo)
                except Exception as e: mn = None; print('no non misurato,', type(e).__name__, flush=True)
                mis_no[k] = mn; senza_pausa += 0 if no_buono(mn) else 1
                print(f'{nome} frase {i + 1} tentativo {k + 1}: ' + ('no non trovato' if not mn else ', '.join(f'no dopo {p} ms, {d:+.1f} dB' for p, d in mn)) + ('' if no_buono(mn) else ', presa non valida'), flush=True)
                if v < 0.97 or not no_buono(mn): v = min(v, SOGLIA - 0.01)
            SCATTI['max'] = sc if SCATTI['max'] is None else max(SCATTI['max'], sc)
            try: bo = scatto_bordi(f'/tmp/r{k}.wav')   # solo diagnosi: bordi della presa nel log, anche se poi scatta il paracadute
            except Exception: bo = None
            try: fi = scatto_fine(f'/tmp/r{k}.wav'); fv = scatto_fine(f'/tmp/r{k}.wav', (300, 5500))   # 25/12: misura e scelta, nessun tentativo in piu
            except Exception: fi = fv = None
            if fi and fine_misurata(fi[0]) is None:   # 25/12 (audit): mai un nan che passa in silenzio
                print(f'{nome} frase {i + 1} tentativo {k + 1}: fine non misurata ({fi[0]}), vale l ordine di sempre', flush=True); fi = None
            if fi: fini.append(fi[0])
            if sc > SCATTO_MAX: scatti += 1; SCATTI['rifatte'] += 1; v = min(v, SOGLIA - 0.01)   # scatto: la presa non vale, si rifa (23/12)
            try: cd = coda(f'/tmp/r{k}.wav', wm)   # coda rumorosa: la presa si rifa, ma da sola non toglie mai la voce (prima fase)
            except Exception as e: cd = None; print('coda non misurata,', type(e).__name__, flush=True)
            ec = eccesso_coda(cd)
            if ec: CODA['cattive'] += 1; sporche += 1
            sim = SIM['f'](f'/tmp/r{k}.wav') if SIM['f'] else None
            try: sb = sbagliate(testo, sentito)   # solo diagnostica: non deve mai far cadere la voce
            except Exception: sb = []
            sbagli = sb if sbagli is None else [p for p in sbagli if p in sb]   # sbagliate in tutti i tentativi
            print(f'{nome} frase {i + 1} tentativo {k + 1}: {v:.2f} scatto {sc:.1f} dB' + (f' somiglianza {sim:.3f}' if sim is not None else '')
                  + (f' coda {cd["m1"]:.2f}/{cd["m6"]:.2f}/{cd["dopo"]:.2f}' if cd else '') + (' coda rumorosa' if ec else '')
                  + (f' bordi {bo[0]:.1f} dB a {bo[1]} ms dall inizio, {bo[2]:.1f} dB a {bo[3]} ms dalla fine' if bo else '')
                  + (f' fine {fi[0]:.1f} dB a {fi[1]} ms (300-5500 Hz {fv[0]:.1f} dB a {fv[1]} ms)' if fi else '')
                  + (f' diverse: {dv}' if v < SOGLIA and (dv := diverse(testo, sentito)) else '') + (f' manca {gr}' if gr else ''), flush=True)
            if meglio((v, k, sc, sim, ec, fi[0] if fi else None), migliore): migliore, grave = (v, k, sc, sim, ec, fi[0] if fi else None), bool(gr)
            if v >= 0.97 and (sim is None or sim >= SOMIGLIANZA_MIN) and not ec: break   # meno somigliante: si rifa finche restano tentativi
        if migliore is None:   # tutte le prese vuote: frase non capita, come le altre (K-Hub la elenca)
            raise Paracadute(f'frase {i + 1} di {nome} non capita (prese vuote)', [])
        if migliore[5] is not None:   # 25/12 (audit): quanto spesso nessuna presa ha la fine bassa, prima di decidere su tentativi in piu
            bas = sum(1 for e in fini if e < FINE_MAX)
            print(f'{nome} frase {i + 1}: fine della presa scelta {migliore[5]:.1f} dB, prese con la fine sotto {FINE_MAX:.0f}: {bas} su {len(fini)}'
                  + ('' if bas else f', fine alta tenuta {migliore[5]:.1f} dB'), flush=True)
        esito_f = dict({'voto': round(migliore[0], 2), 'tentativi': k + 1, 'scatto': round(migliore[2], 1)}, **({'somiglianza': round(migliore[3], 3)} if migliore[3] is not None else {}),
                       **({'fine': round(migliore[5], 1)} if migliore[5] is not None else {}), **({'no': mis_no[migliore[1]]} if mis_no.get(migliore[1]) else {}),
                       **({'coda': migliore[4]} if migliore[4] else {}), **({'coda_rifatte': sporche - (1 if migliore[4] else 0)} if sporche - (1 if migliore[4] else 0) else {}))
        avviso_coda(migliore, i, nome)
        if nome == 'reel' and solo is None: FRASI.append(esito_f)
        if migliore[0] < SOGLIA and scatti == k + 1:
            raise Paracadute(f'frase {i + 1} di {nome} con uno scatto in tutti i tentativi')
        if migliore[0] < SOGLIA and senza_pausa and not sbagli:   # il testo e letto giusto, manca lo stacco; una parola straniera sempre sbagliata resta il motivo
            raise Paracadute(f'frase {i + 1} di {nome}: nessuna presa buona con il no staccato, {k + 1} tentativi')
        if migliore[0] < SOGLIA:
            raise Paracadute(f'frase {i + 1} di {nome} non capita ({migliore[0]:.2f})', sbagli)
        presa = f'/tmp/r{migliore[1]}.wav'
        if migliore[5] is not None and migliore[5] >= FINE_MAX:   # 25/12 (audit): la presa scelta ha la fine alta, seconda strada
            try:
                presa, riga, ms, ft = coda_tagliata(presa, migliore[5], migliore[0], migliore[3], testo, wm)
                if col_no and presa != f'/tmp/r{migliore[1]}.wav' and not no_buono(misura_no(presa, wm, testo)): raise ValueError('no')   # il taglio non deve toccare il "no"
                if riga: print(f'{nome} frase {i + 1}: {riga}', flush=True)
                if presa != f'/tmp/r{migliore[1]}.wav': esito_f.update(fine=round(ft, 1), taglio_ms=ms)
            except Exception as e: presa = f'/tmp/r{migliore[1]}.wav'; print('coda non tagliata,', type(e).__name__, flush=True)
        shutil.copyfile(presa, out)
        if nome == 'reel' and solo is not None and solo < len(FRASI): FRASI[solo].update(esito_f, tentativi=FRASI[solo].get('tentativi', 0) + k + 1)
        clip.append(out)
    return clip


ALLUNGA_MAX = 2.0   # secondi di scheda finale aggiunti al TikTok (durata libera); i reel di IG, FB e LinkedIn non si allungano
ATEMPO_MAX = 1.05   # accelerazione massima, ultimo rimedio prima del paracadute (Dino vuole la voce naturale)


def posa(start, durate, dur, allunga=0.0):
    """Dove posare le frasi: (inizi, secondi aggiunti al video, tempo) oppure None. Rimedi in ordine, se la voce sfora la fine
    (dur - 0,5 s): pause fra le frasi da 0,3 a 0,15 s, poi la scheda finale allungata fino ad allunga, poi la voce accelerata
    al massimo di ATEMPO_MAX (2026-12-22, TikTok senza voce per una frase finale lunga)."""
    def calcola(pausa, tempo):
        ini, fine = [], 0.0
        for j, d in enumerate(durate):
            s = max(start[j], fine + pausa) if j else start[j]   # mai due frasi sovrapposte: se una sfora, la successiva slitta
            ini.append(round(s, 3)); fine = s + d / tempo
        return ini, fine - (dur - 0.5)
    for pausa, tempo, al in ((0.3, 1.0, 0.0), (0.15, 1.0, 0.0), (0.15, 1.0, allunga), (0.15, ATEMPO_MAX, allunga)):
        ini, oltre = calcola(pausa, tempo)
        if oltre <= al: return ini, (round(oltre, 3) if oltre > 0 else 0.0), tempo
    return None


def finestre_tenuta(ini, fini):
    """Finestre (inizio, fine) in secondi del tono della chiave, come tenuta() di tutorial/audio.py: per ogni frase da
    max(inizio, fine - TENUTA_CODA) a fine + TENUTA_DOPO; se la frase dopo parte entro TENUTA_UNISCI dalla fine, fino al suo inizio;
    finestre che si toccano unite (il tono non si somma mai a se stesso)."""
    fr = sorted(zip(ini, fini)); out = []
    for k, (a, b) in enumerate(fr):
        s, e = max(a, b - TENUTA_CODA), b + TENUTA_DOPO
        if k + 1 < len(fr) and fr[k + 1][0] - b < TENUTA_UNISCI: e = max(e, fr[k + 1][0])
        s, e = round(s, 3), round(e, 3)
        if out and s <= out[-1][1]: out[-1] = (out[-1][0], max(out[-1][1], e))
        else: out.append((s, e))
    return out


def chiave_duck(ini, fini, durata_s, tono_db=TENUTA_DB):
    """Pezzo di filter_complex che da [v1] (la voce) fa [key], la chiave del sidechain: con tono_db None la sola voce come prima,
    altrimenti voce piu un tono a 1 kHz di tono_db RMS nelle finestre_tenuta (aevalsrc lungo durata_s, piu del video)."""
    if tono_db is None: return '[v1]anull[key];'
    amp = 10 ** (tono_db / 20) * 2 ** 0.5
    w = '+'.join(f'between(t,{a:.3f},{b:.3f})' for a, b in finestre_tenuta(ini, fini)) or '0'
    return (f"aevalsrc='{amp:.5f}*sin(2*PI*1000*t)*({w})':s=48000:d={durata_s:.2f},aformat=sample_rates=48000:channel_layouts=stereo[tk];"
            '[v1][tk]amix=inputs=2:normalize=0:duration=longest[key];')


def mixa(video, tempi, clip, uscita):
    start = inizi(tempi)
    if not start: raise Paracadute('tempi delle scene mancanti per ' + video)
    dur = float(tempi.get('dur', 0))
    p = posa(start, [durata(f) for f in clip], dur, ALLUNGA_MAX if video == 'reel-tt.mp4' else 0.0)
    if not p: raise Paracadute(f'voce di {video} oltre il reel anche con pause brevi e scheda allungata')
    ini, extra, tempo = p
    ing, d, n = ['-i', video], '', len(clip)
    for j, f in enumerate(clip):
        ing += ['-i', f]; d += f'[{j + 1}]' + (f'atempo={tempo},' if tempo != 1.0 else '') + f'adelay={round(ini[j] * 1000)}:all=1[s{j}];'
    vid = []
    if extra:   # scheda finale allungata: ultimo fotogramma fermo, musica che continua nel silenzio
        d += f'[0:v]tpad=stop_mode=clone:stop_duration={extra}[vv];'
        vid = ['-map', '[vv]', '-c:v', 'libx264', '-preset', 'medium', '-crf', '18', '-pix_fmt', 'yuv420p']
    fini = [ini[j] + durata(f) / tempo for j, f in enumerate(clip)]
    fc = (d + ''.join(f'[s{j}]' for j in range(n)) + f'amix=inputs={n}:normalize=0,aformat=sample_rates=48000:channel_layouts=stereo,volume=1.4,apad[v];'
          '[v]asplit[v1][v2];[0:a]aformat=sample_rates=48000:channel_layouts=stereo' + (f',apad=pad_dur={extra}' if extra else '') + '[mu];'
          + chiave_duck(ini, fini, dur + extra + 5) + '[mu][key]sidechaincompress=' + MIX['duck'] + '[md];'
          '[md][v2]amix=inputs=2:normalize=0:duration=first,loudnorm=I=-14:TP=-2[out]')   # picco -2 (23/12): con -1,5 l AAC arrivava a -0,9
    cmd = lambda fc: ['ffmpeg', '-v', 'error', '-y'] + ing + ['-filter_complex', fc] + (vid or ['-map', '0:v', '-c:v', 'copy']) + ['-map', '[out]', '-c:a', 'aac', '-b:a', '192k', '-ar', '48000', uscita]
    subprocess.run(cmd(fc), check=True)
    try: v1 = volume(uscita)
    except (AttributeError, ValueError) as e:
        v1 = None; print(f'{video}: picco non misurato,', type(e).__name__, flush=True); AVVISI.append(f'picco di {video} non misurato')
    lim = ritocco(v1['picco']) if v1 else None
    if lim is not None:   # picco vero oltre -1 dBTP dopo l AAC (collaudo del 23/12: -0,9 con TP -2): una sola seconda passata
        if fc.count('loudnorm=I=-14:TP=-2[out]') != 1: raise Paracadute(f'seconda passata del picco di {video}: loudnorm del mix non trovato')
        subprocess.run(cmd(fc.replace('loudnorm=I=-14:TP=-2[out]', f'loudnorm=I=-14:TP=-2,aresample=192000,alimiter=limit={lim}:level=0:attack=1:release=50,aresample=48000[out]')), check=True)
        v2 = volume(uscita)
        print(f'{video}: picco {v1["picco"]:.1f} dBTP e {v1["lufs"]:.1f} LUFS, con il limitatore a {20 * math.log10(lim):.1f} dB: {v2["picco"]:.1f} dBTP e {v2["lufs"]:.1f} LUFS', flush=True)
        if v2['picco'] > -1.0: raise Paracadute(f'picco di {video} oltre -1 dBTP anche dopo la seconda passata')
        if abs(v2['lufs'] + 14) > 0.5: raise Paracadute(f'volume di {video} a {v2["lufs"]:.1f} LUFS dopo la seconda passata del picco')
    if extra or tempo != 1.0: print(f'{video}: scheda finale +{extra:.1f} s, voce a {tempo}x', flush=True)
    scatti_mix_ko(video, uscita, ini, clip, tempo)   # 24/12: anche ai bordi delle frasi e dopo il loudnorm del mix
    return ini, tempo


def ritocco(picco):
    """Se il picco vero supera -1 dBTP (soglia del criterio 3), il limite (lineare) del limitatore della seconda e ultima passata, None
    se non serve. Stesso loudnorm, poi un limitatore a -3,5 dB su 192 kHz (cosi tiene anche i picchi fra i campioni) che tocca solo
    i picchi: il volume resta quello di loudnorm. Con loudnorm a TP -3,5 i collaudi del 23/12 davano -14,4, -14,6 e -14,7 LUFS (fuori
    dalla tolleranza di 0,5) e un picco di partenza a +0,3: il limite di loudnorm non e rigido."""
    return round(10 ** (-3.5 / 20), 3) if picco > -1.0 else None


def volume(f):
    """LUFS integrati e true peak (dBTP) di un file, con ebur128 di ffmpeg (23/12)."""
    import re
    r = subprocess.run(['ffmpeg', '-nostats', '-i', f, '-af', 'ebur128=peak=true', '-f', 'null', '-'], capture_output=True, text=True).stderr
    r = r[r.rfind('Summary:'):]
    return {'lufs': float(re.search(r'I:\s+(-?[\d.]+) LUFS', r).group(1)), 'picco': float(re.search(r'Peak:\s+(-?[\d.]+) dBFS', r).group(1))}


def margine_coda(vo, mu, a, b, sr, ultimi=0.3, passo=0.05):
    """Voce sopra la musica abbassata alla fine del parlato di una frase (25/12, audit; video-tutorial nei lunghi: le ultime sillabe
    deboli scendono sotto la soglia del sidechain e la musica risale, voce e musica alla pari per circa 250 ms). vo e mu gia filtrati
    nella banda che si vuole (300-5500 Hz), a e b inizio e fine della frase in campioni. Fine del parlato con fine_parlato; sugli
    ultimi 300 ms, a finestre da 50 ms, dB di voce sopra la musica. Torna (minimo, media) in dB, None se il parlato e piu corto."""
    import numpy as np
    b = min(b, len(vo), len(mu))
    if b - a < int(ultimi * sr): return None
    e = a + int(fine_parlato(vo[a:b], sr) * sr); s = e - int(ultimi * sr); w = int(passo * sr)
    if s < a: return None
    db = lambda x: 10 * np.log10(float(np.mean(x.astype(np.float64) ** 2)) + 1e-12)
    fin = [db(vo[k:k + w]) - db(mu[k:k + w]) for k in range(s, e - w + 1, w)]
    return (round(float(min(fin)), 1), round(float(db(vo[s:e]) - db(mu[s:e])), 1)) if fin else None


def rami_mix(video, ini, clip, tempo, tono_db=TENUTA_DB, mix=None):
    """I due rami del mix del reel prima del volume finale: (musica abbassata, voce) mono a 48 kHz, con la stessa chiave di mixa()
    (tono_db come in chiave_duck). Con mix (percorso di un wav) anche il mix intero come in mixa(), loudnorm compreso, senza AAC."""
    import soundfile as sf
    n = len(clip); dur = durata(video); fini = [ini[j] + durata(f) / tempo for j, f in enumerate(clip)]
    fc = (''.join(f'[{j + 1}]' + (f'atempo={tempo},' if tempo != 1.0 else '') + f'adelay={round(ini[j] * 1000)}:all=1[s{j}];' for j in range(n))
          + ''.join(f'[s{j}]' for j in range(n)) + f'amix=inputs={n}:normalize=0,aformat=sample_rates=48000:channel_layouts=stereo,volume=1.4,apad[v];'
          + ('[v]asplit=3[v1][v2][v3];' if mix else '[v]asplit[v1][v2];') + '[0:a]aformat=sample_rates=48000:channel_layouts=stereo[mu];'
          + chiave_duck(ini, fini, dur + 5, tono_db) + '[mu][key]sidechaincompress=' + MIX['duck'] + '[md]'
          + (';[md]asplit[md][md2];[md2][v3]amix=inputs=2:normalize=0:duration=first,loudnorm=I=-14:TP=-2[out]' if mix else ''))
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', video] + sum([['-i', f] for f in clip], []) + ['-filter_complex', fc, '-map', '[md]', '-t', str(dur),
                    '-ac', '1', '-ar', '48000', '/tmp/sm-mu.wav', '-map', '[v2]', '-t', str(dur), '-ac', '1', '-ar', '48000', '/tmp/sm-vo.wav']
                   + (['-map', '[out]', '-t', str(dur), '-ar', '48000', '-c:a', 'pcm_s16le', mix] if mix else []), check=True)
    mu, vo = sf.read('/tmp/sm-mu.wav', dtype='float32')[0], sf.read('/tmp/sm-vo.wav', dtype='float32')[0]
    for x in ('/tmp/sm-mu.wav', '/tmp/sm-vo.wav'): os.remove(x)
    return mu, vo


def salto_musica(mu, e, sr, dopo=0.5, passo=0.05):
    """Salto massimo della musica (dB fra due finestre da 50 ms consecutive) da 50 ms prima a dopo secondi dopo la fine della frase
    e (in campioni): dice se la musica torna su di colpo quando finisce la tenuta (criterio 3 dell audit, 25/12). None se fuori."""
    import numpy as np
    w = int(passo * sr); a = e - w; b = min(len(mu), e + int(dopo * sr))
    if a < 0 or b - a < 2 * w: return None
    db = [10 * np.log10(float(np.mean(mu[k:k + w].astype(np.float64) ** 2)) + 1e-12) for k in range(a, b - w + 1, w)]
    return round(float(max(db[i + 1] - db[i] for i in range(len(db) - 1))), 1)


def sopra_frasi(vo, mu, ini, clip, tempo):
    """dB di voce sopra la musica frase per frase: blocchi da 100 ms dove la voce e sopra -40 dBFS (misura del 23/12)."""
    import numpy as np
    out = []
    for j, f in enumerate(clip):
        a, b = int(ini[j] * 48000), int((ini[j] + durata(f) / tempo) * 48000); vb, mb = [], []
        for k in range(a, min(b, len(vo), len(mu)) - 4799, 4800):
            pv = float(np.mean(vo[k:k + 4800] ** 2))
            if 10 * np.log10(pv + 1e-12) > -40: vb.append(pv); mb.append(float(np.mean(mu[k:k + 4800] ** 2)))
        out.append(round(float(10 * np.log10(np.mean(vb) / (np.mean(mb) + 1e-12))), 1) if vb else None)
    return out


def finestre_lunghi(vo, mu, ini, fini, sr=48000):
    """Misura della coda e del corpo dei lunghi (25/12, audit; /tmp/fin.py di prova-punto.yml di video-tutorial): blocchi da 50 ms,
    parlato dove la voce (media di 2 blocchi) supera -40 dBFS; finestre da 450 ms con almeno 5 blocchi di parlato, voce sopra la
    musica nella banda 300-5500 sui soli blocchi di parlato. Coda = finestre che iniziano negli ultimi 0,6 s della frase o fino a
    0,15 s dopo; corpo = finestre tutte dentro la frase prima di quel tratto. Torna [(coda minimo, corpo mediana)] per frase, None
    dove non ci sono finestre."""
    import numpy as np
    from scipy.signal import butter, sosfilt
    h = int(0.05 * sr); nb = min(len(vo), len(mu)) // h; bp = butter(4, [300, 5500], 'bp', fs=sr, output='sos')
    blocchi = lambda x: (x[:nb * h].astype(np.float64).reshape(nb, h) ** 2).mean(axis=1)
    ev, bv, bm = blocchi(vo), blocchi(sosfilt(bp, vo.astype(np.float64))), blocchi(sosfilt(bp, mu.astype(np.float64)))
    parla = 10 * np.log10(np.convolve(ev, np.ones(2) / 2, 'same') + 1e-12) > -40; fin = []
    for q in range(0, nb - 9):
        sel = parla[q:q + 9]
        if sel.sum() >= 5: fin.append((10 * np.log10(bv[q:q + 9][sel].mean() / (bm[q:q + 9][sel].mean() + 1e-12)), q * 0.05))
    out = []
    for a, e in zip(ini, fini):
        cb = [x for x, s in fin if a <= s and s + 0.45 <= e - 0.6]; cc = [x for x, s in fin if e - 0.6 <= s <= e + 0.15]
        out.append((round(float(min(cc)), 1) if cc else None, round(float(np.median(cb)), 1) if cb else None))
    return out


def confronto_tenuta(video, ini, clip, tempo):
    """Tenuta con e senza sulle stesse prese, prima del controllo con la musica sotto (25/12, audit, criteri dei lunghi): coda e
    corpo con finestre_lunghi, rilettura di Whisper con la musica sotto (capisce) sul mix intero.
    Solo nel log: MIX['conta'] torna com era. Il controllo dei salti del letto abbassato (25/12) e tolto: nei reel misurava il ducking
    delle frasi, 9-12 falsi difetti a reel (audit). Torna {tono_db: (finestre, voti)}."""
    import soundfile as sf
    fini = [ini[j] + durata(f) / tempo for j, f in enumerate(clip)]
    conta0 = list(MIX.get('conta', [])); ris = {}
    try:
        for td in (None, TENUTA_DB):
            md, vo = rami_mix(video, ini, clip, tempo, td, mix='/tmp/ct-mix.wav')
            fl = finestre_lunghi(vo, md, ini, fini)
            vt = capisce('/tmp/ct-mix.wav', ini, clip, tempo) if MIX.get('wm') and MIX.get('testi') else None; ris[td] = (fl, vt)
            print('tenuta, misura dei lunghi, ' + ('senza tenuta' if td is None else f'tenuta sulla coda {td:.0f} dB') + ': '
                  + ', '.join(f'frase {j + 1} coda {c} corpo {m}' + (f' Whisper {vt[j]:.2f}' if vt else '') for j, (c, m) in enumerate(fl)), flush=True)
        if None in ris and TENUTA_DB in ris:
            (f0, v0), (f1, v1) = ris[None], ris[TENUTA_DB]
            d = lambda a, b: None if a is None or b is None else round(b - a, 1)
            print('tenuta, confronto sulle stesse prese (tenuta meno senza): ' + ', '.join(
                f'frase {j + 1} coda {d(f0[j][0], f1[j][0])} corpo {d(f0[j][1], f1[j][1])}' + (f' Whisper {v1[j] - v0[j]:+.2f}' if v0 and v1 else '')
                for j in range(len(f0))), flush=True)
    finally:
        MIX['conta'] = conta0
        for x in ('/tmp/ct-mix.wav',):
            if os.path.exists(x): os.remove(x)
    return ris


def sopra_musica(video, ini, clip, tempo):
    """dB di voce sopra la musica abbassata, frase per frase (23/12, stessa misura del montaggio di prova): i due rami del mix prima
    del volume finale (che li alza insieme), blocchi da 100 ms dove la voce e sopra -40 dBFS. Soglia d attenzione 10 dB (audit).
    25/12: nel log anche la fine delle frasi (margine_coda), sulle stesse prese senza tenuta, a -20 dB e con la tenuta del mix."""
    mu, vo = rami_mix(video, ini, clip, tempo); out = sopra_frasi(vo, mu, ini, clip, tempo)
    try:   # 25/12 (audit): fine delle frasi, corpo e salto della musica dopo la fine, solo nel log, mai un errore che tocca il reel
        from scipy.signal import butter, sosfilt
        sos = butter(4, [300, 5500], 'bp', fs=48000, output='sos'); fini = [int((ini[j] + durata(f) / tempo) * 48000) for j, f in enumerate(clip)]
        for td in [None, -20.0, -14.0, -12.0] + ([TENUTA_DB] if TENUTA_DB not in (None, -20.0, -14.0, -12.0) else []):
            m2, v2 = (mu, vo) if td == TENUTA_DB else rami_mix(video, ini, clip, tempo, td); vf, mf = sosfilt(sos, v2), sosfilt(sos, m2)
            cd = [margine_coda(vf, mf, int(ini[j] * 48000), fini[j], 48000) for j in range(len(clip))]
            co = out if td == TENUTA_DB else sopra_frasi(v2, m2, ini, clip, tempo); sa = [salto_musica(m2, e, 48000) for e in fini]
            print('fine delle frasi, ' + ('senza tenuta' if td is None else f'tenuta sulla coda {td:.0f} dB') + (' (quella del mix)' if td == TENUTA_DB else '')
                  + ' (coda: voce sopra la musica negli ultimi 300 ms di parlato, 300-5500 Hz, minimo a 50 ms / media; corpo: voce sopra la musica'
                  ' nella frase; salto: salto massimo della musica nei 500 ms dopo la fine): '
                  + ', '.join(f'frase {j + 1} coda ' + (f'{c[0]:.1f}/{c[1]:.1f}' if c else 'corta') + f' corpo {co[j]} salto {sa[j]}'
                              for j, c in enumerate(cd)), flush=True)
    except Exception as e: print('fine delle frasi: non misurata,', type(e).__name__, flush=True)
    return out


def capisce(uscita, ini, clip, tempo):
    """Voto di Whisper di ogni frase riletta dal reel finito, con la musica sotto (23/12): stesso voto della presa. Il ritaglio non
    entra mai nelle frasi vicine (revisione dell audit: con pause brevi Whisper leggerebbe parole in piu). Nel log, per le frasi sotto
    1,00, i numeri delle parole in piu, mancanti e diverse e quali sono (25/12, audit), mai la trascrizione intera. Voce nuova: solo i numeri."""
    out, fine = [], [ini[j] + durata(f) / tempo for j, f in enumerate(clip)]; MIX['conta'] = []
    for j, f in enumerate(clip):
        a = max(0.0, ini[j] - 0.1, fine[j - 1] + 0.05 if j else 0.0)
        b = min(fine[j] + 0.3, ini[j + 1] - 0.05 if j + 1 < len(clip) else fine[j] + 0.3)
        subprocess.run(['ffmpeg', '-v', 'error', '-y', '-ss', f'{a:.2f}', '-t', f'{b - a:.2f}', '-i', uscita,
                        '-vn', '-ac', '1', '-ar', '16000', '/tmp/cm.wav'], check=True)
        sentito = ' '.join(x.text for x in MIX['wm'].transcribe('/tmp/cm.wav', language='it', beam_size=5)[0])
        testo = MIX['testi'][j]; v = voto(testo, sentito); gr = manca_grave(testo, sentito)
        out.append(min(v, SOGLIA - 0.01) if gr else v); MIX['conta'].append(conta(testo, sentito) + (importante(testo, sentito) or bool(gr),))
        if v < 1.0 and VOCE5[0]: print(f'frase {j + 1} con la musica sotto: {v:.2f}, parole in piu %d, mancanti %d, diverse %d, importante %s' % MIX['conta'][-1] + (', bocciata' if gr else ''), flush=True)
        elif v < 1.0: print(f'frase {j + 1} con la musica sotto: {v:.2f}, parole in piu %d, mancanti %d, diverse %d, importante %s' % MIX['conta'][-1] + (f': {dv}' if (dv := diverse(testo, sentito)) else '') + (f', manca {gr}, bocciata' if gr else ''), flush=True)
    os.remove('/tmp/cm.wav')
    return out


NUMERI = {numero(n) for n in range(2, 1000)} | set('mille mila milione milioni miliardo miliardi metà doppio triplo'.split())
NEGAZIONI = {'non', 'no', 'né', 'mai', 'senza', 'nessuno', 'nessuna', 'nessun', 'niente', 'nulla', 'neanche', 'nemmeno', 'neppure'}
AGGIUNTE = {'non', 'mai', 'senza'}   # lette ma non scritte: senza "no" e "né", che Whisper scambia con altre parole corte


def manca_grave(testo, sentito):
    """Parola che manca e cambia la frase anche sopra SOGLIA (25/12, audit: 6 parole con una in meno danno 0,91): la prima o l ultima,
    un nome (dizionario o maiuscola dentro la frase), un numero o una negazione. Torna la parola, None se non ne manca. Una parola letta
    diversa resta alla regola di prima (importante), tranne numeri e negazioni: li la frase dice un altra cosa. Vale anche al contrario: una negazione sentita che nel testo non c e
    (aggiunta, o al posto di un altra parola) rovescia la frase."""
    T, tipo, capo = [], [], True
    for w in unisci(testo).split():
        q = w.strip('.,;:!?"()\'').lower()
        nome = any(norm(q) == norm(unisci(a)) for a, _ in DIZ) or (not capo and w.strip('"(\'')[:1].isupper())
        k = 'forte' if q in NEGAZIONI or q in NUMERI or re.fullmatch(r'[\d.,%]*\d[\d.,%]*', q) else 'nome' if nome else ''
        for n in norm(w): T.append(n); tipo.append(k)
        capo = w[-1:] in '.!?:'
    S = ammesse(unisci(testo), unisci(sentito))
    for op, i1, i2, j1, j2 in difflib.SequenceMatcher(None, T, S, autojunk=False).get_opcodes():
        if op in ('insert', 'replace'):
            piu = next((w for w in S[j1:j2] if w in AGGIUNTE), None)
            if piu: return piu + ' (in piu)'
        for i in range(i1, i2):
            if op == 'delete' and (tipo[i] or i == 0 or i == len(T) - 1): return T[i]
            if op == 'replace' and tipo[i] == 'forte': return T[i]
    return None


def controlla_voce(valori):
    """La voce del reel e abbastanza la sua (25/12, audit; criterio 5 approvato il 23/12)? Nessuna frase sotto SOMIGLIANZA_FRASE e media
    almeno SOMIGLIANZA_MIN, altrimenti Paracadute: il reel intero esce con la sola musica, mai a meta. Il motivo dice frase e valore
    (K-Hub lo mette in Da sistemare). Una frase non misurata toglie la voce con un motivo suo, NON_MISURATA: e un guasto dello strumento,
    non della voce, e una regola che si spegne quando il controllo manca non e una regola."""
    mis = [(j + 1, s) for j, s in enumerate(valori) if s is not None and math.isfinite(s)]
    it = lambda x: f'{x:.3f}'.replace('.', ',')
    basse = [f'frase {n} ({it(s)})' for n, s in mis if s < SOMIGLIANZA_FRASE]
    if basse: raise Paracadute('voce poco somigliante: ' + ', '.join(basse) + f', minimo {it(SOMIGLIANZA_FRASE)}')
    if len(mis) < len(valori) or not mis: raise Paracadute(NON_MISURATA)
    media, (n, s) = sum(s for _, s in mis) / len(mis), min(mis, key=lambda x: x[1])
    if media < SOMIGLIANZA_MIN: raise Paracadute(f'voce poco somigliante: media {it(media)}, minimo {it(SOMIGLIANZA_MIN)}, la piu bassa e la frase {n} ({it(s)})')
    return media


def conta(testo, sentito):
    """Parole in piu, mancanti e diverse del sentito rispetto al testo (solo numeri per il log)."""
    op = difflib.SequenceMatcher(None, norm(testo), norm(sentito)).get_opcodes()
    return (sum(x[4] - x[3] for x in op if x[0] == 'insert'), sum(x[2] - x[1] for x in op if x[0] == 'delete'),
            sum(x[2] - x[1] for x in op if x[0] == 'replace'))


def importante(testo, sentito):
    """La parola letta diversa e un nome del dizionario o una cifra (KORE77, Shopify, numeri, percentuali)? Li una parola letta male dice
    una cosa diversa (audit del 23/12)."""
    imp = set()
    for w in testo.split():
        if re.search(r'\d|%', w): imp |= set(norm(w))
    for a, _ in DIZ: imp |= set(norm(a))
    T = norm(testo)
    return any(w in imp for x in difflib.SequenceMatcher(None, T, norm(sentito)).get_opcodes() if x[0] == 'replace' for w in T[x[1]:x[2]])


def scrivi_musica(v):
    """Voti con la musica sotto e parola importante in voce.json (frasi[j]), anche quando poi scatta il paracadute."""
    for j, x in enumerate(v):
        if j < len(FRASI):
            FRASI[j]['con_musica'] = round(x, 2)
            if j < len(MIX['conta']): FRASI[j]['diversa_importante'] = bool(MIX['conta'][j][3])


def male(j, v, conti):
    """Regola A (23/12): la frase j non si capisce con la musica sotto."""
    return v[j] < SOGLIA and (v[j] < CON_MUSICA_MIN or conti[j][0] or conti[j][1] or conti[j][3])


RIPRESE_MAX = 2   # nuove prese di una frase che non si capisce con la musica sotto, una sola frase per reel (audit del 23/12)


def con_musica(misura, rimixa, riprendi=None, scrivi=None):
    """Ogni frase deve capirsi anche con la musica sotto (23/12, collaudo v7: una frase a 0,89 con la musica e 1,00 da sola). Se no il
    mix si rifa con l abbassata della v5. Se anche cosi una frase resta sotto SOGLIA, paracadute (meglio il reel solo musica che una
    parola non capita) se vale almeno una (regola A dell audit, 23/12): voto sotto CON_MUSICA_MIN, parole in piu o mancanti, parola
    diversa del dizionario o cifra. Altrimenti e solo una parola letta un po diversa sul mix (quarto collaudo del 23/12: 0,88 con
    tutte e due le abbassate) e la voce resta, con la musica piu bassa."""
    scrivi = scrivi or scrivi_musica
    v = misura()
    if min(v) >= SOGLIA: scrivi(v); return v, 'normale'
    print(f'frase {v.index(min(v)) + 1} con la musica sotto: {min(v):.2f}, musica piu bassa', flush=True)
    MIX['duck'] = DUCK_FORTE; rimixa(); v = misura(); scrivi(v); conti = list(MIX['conta']) or [(0, 0, 0, False)] * len(v)
    cattive = [j for j in range(len(v)) if male(j, v, conti)]
    if riprendi and len(cattive) == 1:   # una presa sfortunata: prima del paracadute, nuove prese della sola frase (al massimo 2)
        j = cattive[0]
        for t in range(RIPRESE_MAX):
            if not riprendi(j): continue
            rimixa(); v = misura(); scrivi(v); conti = list(MIX['conta']) or [(0, 0, 0, False)] * len(v)
            if not male(j, v, conti): break
        passata = not any(male(i, v, conti) for i in range(len(v)))
        print(f'frase {j + 1} ripresa per la musica: {"passata" if passata else "non passata"} ({t + 1} prese)', flush=True)
        if j < len(FRASI): FRASI[j]['ripresa_musica'] = 'passata' if passata else 'non passata'
    for j, x in enumerate(v):
        if male(j, v, conti):
            raise Paracadute(f'frase {j + 1} non si capisce con la musica sotto')
    if min(v) < SOGLIA: print(f'frase {v.index(min(v)) + 1}: uguale con la musica piu bassa, una parola letta diversa, voce tenuta', flush=True)
    return v, 'forte'


def controlla_principale(video, tempi, clip, uscita, r):
    """Dopo il montaggio del formato principale: rilettura con la musica sotto (decide l abbassata anche per gli altri formati), poi
    voce sopra la musica e volume del 9:16, solo informazione (23/12)."""
    FASE[0] = 'controllo della voce con la musica non riuscito'
    if video == 'reel.mp4':   # 25/12 (audit): la fine delle frasi con e senza tenuta esce anche se dopo la musica sotto va in paracadute
        try: confronto_tenuta(video, r[0], clip, r[1])
        except Exception as e: print('tenuta, confronto: non misurato,', type(e).__name__, flush=True)
    R = [r]   # la ripresa cambia la durata della frase: inizi e tempo si rileggono dall ultimo mix

    def rimixa(): R[0] = mixa(video, tempi, clip, uscita)

    def riprendi(j):
        try:
            genera(MIX['m'], MIX['wm'], MIX['testi'], 'reel', solo=j, tentativi=1); s = SIM['f'](clip[j]) if SIM['f'] else None
            if s is not None and s < SOMIGLIANZA_FRASE: print(f'frase {j + 1} ripresa per la musica: somiglianza {s:.3f}, presa non valida', flush=True); return False
            return True
        except Paracadute as e: print(f'frase {j + 1} ripresa per la musica: presa non valida ({e})', flush=True); return False
    voti, MIX['abbassata'] = con_musica(lambda: capisce(uscita, R[0][0], clip, R[0][1]), rimixa, riprendi=riprendi if MIX.get('m') else None)
    r = R[0]
    if REEL[0]:   # 25/12 (audit): stessa regola sulle clip che sono davvero nel reel, dopo tagli della coda e riprese
        fin = [SIM['f'](f) if SIM['f'] else None for f in clip]
        for j, s in enumerate(fin):
            if j < len(FRASI) and s is not None: FRASI[j]['somiglianza'] = round(float(s), 3)
        print('somiglianza delle frasi nel reel: ' + ' '.join('-' if s is None else f'{s:.3f}' for s in fin), flush=True); controlla_voce(fin)
    FASE[0] = 'montaggio della voce non riuscito'
    if video == 'reel.mp4':
        try:
            for j, x in enumerate(sopra_musica(video, r[0], clip, r[1])):
                if j < len(FRASI) and x is not None: FRASI[j]['sopra'] = x
        except Exception as e: print('voce sopra la musica: non misurata,', type(e).__name__, flush=True)
        try: MIX['volume'] = volume(uscita)
        except Exception as e: print('volume: non misurato,', type(e).__name__, flush=True)


def controlla_secondario(video, tempi, clip, uscita, r):
    """Rilettura con la musica sotto anche per il 4:5 di LinkedIn (25/12, audit): mixa() ricalcola per ogni formato inizi, tempo, musica
    e picco, quindi si misura il file che esce, con la stessa funzione e le stesse soglie del 9:16. Una frase che non si capisce:
    Paracadute, monta() lascia questo formato solo musica con il motivo. Abbassata, conti e voti del 9:16 tornano com erano."""
    R, duck, conta0 = [r], MIX['duck'], list(MIX.get('conta') or [])

    def rimixa(): R[0] = mixa(video, tempi, clip, uscita)
    try:
        v, abb = con_musica(lambda: capisce(uscita, R[0][0], clip, R[0][1]), rimixa, scrivi=lambda x: None)
        print(f'{video}: rilettura con la musica sotto ' + ' '.join(f'{x:.2f}' for x in v) + (', musica piu bassa' if abb == 'forte' else ''), flush=True)
    finally: MIX['duck'], MIX['conta'] = duck, conta0


def monta(lavori, clip, mixa_f=None, dopo=None, dopo_altri=None):
    """Stessa voce su piu formati (23/12): il primo (reel.mp4 se c e) e il principale, se non riesce paracadute per tutti; gli altri
    (4:5 di LinkedIn) a parte: se uno non riesce resta solo musica, il motivo va in voce.json (senza_voce) e il 9:16 tiene la voce."""
    mixa_f = mixa_f or mixa; fatti, senza = [], {}
    for n, (video, tempi, _) in enumerate(sorted(lavori, key=lambda l: l[0] != 'reel.mp4')):
        uscita = video[:-4] + '-voce.mp4'
        if n == 0:
            r = mixa_f(video, tempi, clip, uscita)
            if dopo: dopo(video, tempi, clip, uscita, r)
            fatti.append(uscita); continue
        try:
            r = mixa_f(video, tempi, clip, uscita)
            if dopo_altri: dopo_altri(video, tempi, clip, uscita, r)
            fatti.append(uscita)
        except Exception as e:
            if os.path.exists(uscita): os.remove(uscita)
            senza[video] = str(e) if isinstance(e, Paracadute) else 'montaggio della voce non riuscito'
            print(f'{video}: senza voce ({senza[video]})', flush=True)
    return fatti, senza


def adatta(m, lora):
    """Applica al modello l adattamento LoRA addestrato su Kaggle (stessa configurazione di prova-kaggle/addestra.py) e lo fonde."""
    import torch
    from peft import LoraConfig, get_peft_model
    t3 = m.t3
    t3.tfmr = get_peft_model(t3.tfmr, LoraConfig(r=32, lora_alpha=64, lora_dropout=0.0,
                             target_modules=['q_proj', 'k_proj', 'v_proj', 'o_proj', 'gate_proj', 'up_proj', 'down_proj']))
    r = t3.tfmr.load_state_dict(torch.load(lora, map_location='cpu'), strict=False)
    mancano = [k for k in r.missing_keys if 'lora_' in k]
    if mancano: raise Paracadute(f'adattamento della voce incompleto ({len(mancano)} pesi mancanti)')
    t3.tfmr = t3.tfmr.merge_and_unload(); t3.eval()
    print('voce addestrata caricata', flush=True)


PERCORSI = re.compile(r"""/(?:tmp|home)/[^\s'"]*""")   # percorsi tolti dal dettaglio degli errori nel log pubblico
FASE = ['avvio della voce non riuscito']   # motivo breve per voce.json, registro e mail; il dettaglio tecnico solo nel log


def main(voce_f, rif, lora=None):
    v = json.load(open(voce_f))
    dati_voce(v); AVVIO[0] = time.monotonic()
    lavori = []   # (video, tempi, chiave dei testi)
    for video, chiave in VIDEO:
        testi = v.get(chiave) or []
        if os.path.exists(video) and len(testi) == 5:
            tf = video[:-4] + '.tempi.json'
            if not os.path.exists(tf): raise Paracadute('tempi delle scene mancanti per ' + video)
            lavori.append((video, json.load(open(tf)), chiave))
    if not any(c == 'testi' for _, _, c in lavori): raise Paracadute('nessun reel montato con i tempi della regia')
    if v.get('metodo') is not None:   # 29/12: un metodo che non si conosce o senza riferimento ferma la voce, mai quella di prima di nascosto
        if v['metodo'] != 5: raise Paracadute('metodo della voce sconosciuto')
        import voce5; VOCE5[0] = voce5.Voce5(sys.modules[__name__], cadenza=v.get('cadenza'))
    import torch  # noqa: F401
    from chatterbox.mtl_tts import ChatterboxMultilingualTTS
    from faster_whisper import WhisperModel
    FASE[0] = 'riferimento della voce non leggibile'
    if not VOCE5[0]: subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', rif, '-af', PULIZIA, '/tmp/rif.wav'], check=True)
    SIM['f'] = prepara_somiglianza()   # prima dei modelli grandi: senza lo strumento il reel esce subito solo musica
    if os.path.exists('/tmp/tenuto.flac'): os.remove('/tmp/tenuto.flac')   # registrazioni vere: solo per il centro della somiglianza
    if not SIM['f']: raise Paracadute(NON_MISURATA)
    FASE[0] = 'modello della voce non caricato'
    if VOCE5[0]: SIM['f'] = VOCE5[0].somiglianza(SIM['f']); m = VOCE5[0].carica(ChatterboxMultilingualTTS)   # pesi v3 di serie, cosi e stata approvata; con voce.cadenza si fonde l adattamento
    else:
        m = ChatterboxMultilingualTTS.from_pretrained(device='cpu')
        if lora: adatta(m, lora)
    wm = WhisperModel('medium', device='cpu', compute_type='int8'); MIX['wm'] = wm; MIX['m'] = m
    FASE[0] = 'sintesi della voce non riuscita'
    fatti, parole = [], []
    # prima reel e 4:5 (voce generata una volta sola, stessi tempi): se non riesce, paracadute per tutti
    REEL[0] = True
    clip = genera(m, wm, v['testi'], 'reel'); controlla_voce([f.get('somiglianza') for f in FRASI])
    MIX['duck'] = DUCK; MIX['abbassata'] = None; MIX['volume'] = None
    FASE[0] = 'montaggio della voce non riuscito'
    f2, senza = monta([l for l in lavori if l[2] == 'testi'], clip, dopo=controlla_principale, dopo_altri=controlla_secondario); fatti += f2
    # poi TikTok, a parte: se una sua frase non passa il controllo resta solo musica, gli altri reel tengono la voce
    for video, tempi, chiave in lavori:
        if chiave == 'testiTt':   # TikTok (spento) usa le sue frasi, rilette anche loro con la musica sotto (23/12, punto 9 del piano)
            uscita = video[:-4] + '-voce.mp4'; testi_reel, duck_reel = MIX['testi'], MIX['duck']
            try:
                clip_tt = genera(m, wm, v['testiTt'], 'tt'); controlla_voce([SIM['f'](f) if SIM['f'] else None for f in clip_tt]); r = mixa(video, tempi, clip_tt, uscita)
                MIX['testi'] = list(v['testiTt']); print('TikTok: rilettura con la musica sotto', flush=True)
                con_musica(lambda: capisce(uscita, r[0], clip_tt, r[1]), lambda: mixa(video, tempi, clip_tt, uscita), scrivi=lambda x: None)
                fatti.append(uscita)
            except Paracadute as e:
                if os.path.exists(uscita): os.remove(uscita)
                print('TikTok senza voce:', e, flush=True)
                parole = e.parole
            except Exception as e:   # rilettura o montaggio non riusciti: TikTok solo musica, gli altri reel tengono la voce
                if os.path.exists(uscita): os.remove(uscita)
                print('TikTok senza voce: controllo non riuscito,', type(e).__name__, flush=True)
            finally: MIX['testi'], MIX['duck'] = testi_reel, duck_reel   # voce.json e abbassata restano quelli del reel
    esito(dict({'esito': 'ok', 'file': fatti}, **({'parole': parole} if parole else {}), **({'abbassata': MIX['abbassata']} if MIX['abbassata'] else {}), **({'volume': MIX['volume']} if MIX['volume'] else {}), **({'senza_voce': senza} if senza else {})))


def _bordi(f):
    with wave.open(f) as w:
        n, sr = w.getnframes(), w.getframerate(); x = struct.unpack('<%dh' % (n * w.getnchannels()), w.readframes(n))[::w.getnchannels()]
    k = sr // 1000
    return [20 * math.log10(max(abs(v) for v in p) / 32768 + 1e-9) for p in (x[:k], x[-k:])], n / sr


def prova_bordi():
    """Una clip che comincia e finisce di colpo su un suono: dopo la rifinitura i bordi stanno a -23 dBFS o sotto (23/12)."""
    if not shutil.which('ffmpeg'):
        print('prova dei bordi: saltata, manca ffmpeg', flush=True); return
    sr = 24000
    with wave.open('/tmp/bordo.wav', 'wb') as w:
        w.setnchannels(1); w.setsampwidth(2); w.setframerate(sr)
        w.writeframes(b''.join(struct.pack('<h', int(16000 * math.cos(2 * math.pi * 220 * i / sr))) for i in range(sr)))
    prima, _ = _bordi('/tmp/bordo.wav')
    assert max(prima) > -23, prima   # la prova ha senso solo se il bordo di partenza e forte
    rifinisci('/tmp/bordo.wav', '/tmp/bordo-r.wav')
    dopo, sec = _bordi('/tmp/bordo-r.wav')
    assert max(dopo) <= -23 and sec > 0.9, (dopo, sec)
    print(f'prova dei bordi: ok (da {max(prima):.0f} a {max(dopo):.0f} dBFS)', flush=True)


def prova_scatti_bordi():
    """scatto_bordi (24/12 sera): una presa che si ferma di colpo a meta onda ha lo scatto alla fine, la stessa con 40 ms di
    dissolvenza no; il valore finisce nel log dei tentativi di genera() e non cambia nulla di cosa esce."""
    import numpy as np, soundfile as sf, inspect
    sr = 24000; t = np.arange(int(1.0017 * sr)) / sr; g = np.random.default_rng(5)   # finisce a meta onda: gradino netto, come le prese del 24/12
    x = (0.3 * np.sin(2 * np.pi * 150 * t) + 0.001 * g.standard_normal(len(t))).astype(np.float32)
    sf.write('/tmp/pb-netta.wav', x, sr)
    y = x.copy(); n = int(0.04 * sr); y[-n:] *= np.linspace(1, 0, n, dtype=np.float32); y[:n] *= np.linspace(0, 1, n, dtype=np.float32)
    sf.write('/tmp/pb-morbida.wav', y, sr)
    a, b = scatto_bordi('/tmp/pb-netta.wav'), scatto_bordi('/tmp/pb-morbida.wav')
    assert a[2] > SCATTO_MAX and a[3] <= 4, a   # fine netta: scatto oltre la soglia negli ultimi ms
    assert b[2] < SCATTO_MAX and b[0] < SCATTO_MAX, b   # dissolvenza: niente scatto ai bordi
    assert scatto_bordi(f'/tmp/pb-netta.wav') == a and len(a) == 4
    src = inspect.getsource(genera)
    assert "bo = scatto_bordi(f'/tmp/r{k}.wav')" in src and "bordi {bo[0]:.1f} dB" in src, 'genera senza i bordi nel log'
    assert src.index('scatto_bordi') < src.index('raise Paracadute'), 'bordi misurati dopo il paracadute'
    assert "if v < SOGLIA and (dv := diverse(testo, sentito))" in src, 'genera senza le parole diverse nel log'
    assert diverse('Vendiamo sul marketplace.', 'vendiamo sul market place') == 'marketplace->market place', diverse('Vendiamo sul marketplace.', 'vendiamo sul market place')
    assert diverse('Le feste fermano tutto.', 'le feste fermano tutto') == ''
    assert diverse('Gennaio incalza.', 'gennaio') == 'incalza->(manca)'
    print('prova dei bordi delle prese: ok', flush=True)


def prova_somiglianza_reel():
    """25/12 (audit): media almeno 0,547 e nessuna frase sotto 0,48; la parola mancante che boccia anche sopra 0,90."""
    def prova_v(v):
        try: controlla_voce(v); return ''
        except Paracadute as e: return str(e)
    assert 'frase 3 (0,470)' in prova_v([0.65, 0.65, 0.47, 0.65, 0.65]), 'frase a 0,47: la voce doveva cadere'
    assert prova_v([0.62, 0.62, 0.49, 0.62, 0.62]) == '', 'frase a 0,49 con media buona: la voce doveva restare'
    assert 'media 0,500' in prova_v([0.5] * 5), 'tutte a 0,50: media bassa, la voce doveva cadere'
    assert 'frase 1 (0,400), frase 5 (0,452)' in prova_v([0.4, 0.7, 0.7, 0.7, 0.452]) and prova_v([0.48] + [0.6] * 4) == ''
    assert all(prova_v(x) == NON_MISURATA for x in ([None] * 5, [0.7, 0.7, None, 0.7, 0.7], [0.7, float('nan'), 0.7, 0.7, 0.7], [])), 'somiglianza non misurata: la voce doveva cadere'
    assert 'poco' not in NON_MISURATA
    a, b = (1.0, 0, 10, 0.45, 0.0, 20.0), (0.92, 1, 10, 0.50, 0.0, 20.0)
    prima = REEL[0]
    try:
        REEL[0] = False; assert meglio(a, b), 'video lunghi: scelta cambiata'
        REEL[0] = True; assert meglio(b, a) and not meglio(a, b) and not meglio((0.8, 2, 10, 0.7, 0.0, 20.0), b), 'presa sotto 0,48 scelta con una buona'
    finally: REEL[0] = prima
    g, t = manca_grave, 'Chi stava in ombra ora parla.'
    # negazione che nel testo non c e: aggiunta, al posto di un altra parola, e quelle gia nel testo che restano valide
    n = 'Il costo del progetto cala ogni mese per tutti i negozi del gruppo.'
    assert voto(n, n.replace('cala', 'non cala')) >= SOGLIA, 'la frase di prova deve passare il voto'
    for x, y in (('cala', 'non cala'), ('cala', 'mai cala'), ('ogni', 'senza'), ('tutti', 'non')): assert g(n, n.replace(x, y)) in ('non (in piu)', 'mai (in piu)', 'senza (in piu)'), ('negazione in piu', x, y)
    assert g('Il costo cala.', 'Il costo non cala.') == 'non (in piu)'
    for x in ('Il sito non si ferma mai.', 'Senza fretta, senza errori.'): assert g(x, x) is None, x
    for x, y in (('Il costo cala e resta basso.', 'Il costo cala né resta basso.'), ('Il costo ne risente poco.', 'Il costo no risente poco.')): assert g(x, y) is None, ('falso allarme', y)
    assert voto(t, 'stava in ombra ora parla') > SOGLIA and g(t, 'Stava in ombra ora parla.') == 'chi' and g(t, 'Chi stava in ombra ora.') == 'parla'
    assert g(t, t) is None and g(t, 'Chi stava ombra ora parla') is None and g(t, 'Che stava in ombra ora parla') is None
    t = 'Tempi e costi non dicono tutto su Milano con 3 canali.'
    assert g(t, t) is None and g(t, 'Tempi e costi dicono tutto su Milano con 3 canali') == 'non' and g(t, 'Tempi e costi non dicono tutto su con tre canali') == 'milano'
    assert g(t, 'Tempi e costi non dicono tutto su Milano con canali') == 'tre' and g(t, 'Tempi e costi ben dicono tutto su Milano con tre canali') == 'non'
    assert g('Il B2B cresce ancora.', 'Il bitubi cresce ancora') is None and g('Vale la metà del totale.', 'Vale la del totale') == 'meta'
    assert g('Il re-platforming parte bene.', 'Il replatforming parte bene') is None and g('Vendi con KORE77 ogni giorno.', 'Vendi con Kore 77 ogni giorno') is None
    # stesso numero in cifre o in lettere: nessun allarme; non sentito come no: bocciata
    for a, b in (('Servono due magazzini oggi.', 'Servono 2 magazzini oggi'), ('Servono 2 magazzini oggi.', 'Servono due magazzini oggi'), ('Il 20% dei resi torna.', 'Il venti per cento dei resi torna'),
                 ('Il venti per cento dei resi torna.', 'Il 20% dei resi torna'), ('Con 1.200 ordini al mese.', 'Con milleduecento ordini al mese')):
        assert g(a, b) is None and voto(a, b) == 1.0, ('numero uguale preso per errore', a, b)
    assert g('Servono venti magazzini oggi.', 'Servono trenta magazzini oggi') == 'venti' and g('Il costo non cala mai qui.', 'Il costo no cala mai qui') == 'non'
    # rilettura del reel finito: la prima parola tolta davvero boccia la frase anche a 0,91, intera vale 1,00
    import types, inspect
    nomi = ('subprocess', 'durata', 'con_musica'); vero = {k: globals()[k] for k in nomi}; mix = dict(MIX); sim = SIM['f']; fr = list(FRASI)
    try:
        def ff(cmd, check): open(cmd[-1], 'w').close()
        letto = ['Chi stava in ombra ora parla.']
        globals()['subprocess'] = types.SimpleNamespace(run=ff); globals()['durata'] = lambda f: 2.0
        MIX.update(testi=['Chi stava in ombra ora parla.'], conta=[], wm=types.SimpleNamespace(transcribe=lambda *a, **k: ([types.SimpleNamespace(text=letto[0])], None)))
        assert capisce('x', [0.4], ['a'], 1.0) == [1.0]
        letto[0] = 'Stava in ombra ora parla.'; v = capisce('x', [0.4], ['a'], 1.0)
        assert v[0] < SOGLIA and male(0, v, MIX['conta']), ('prima parola mancante: la frase doveva essere bocciata', v)
        # dopo il montaggio: stessa regola sulle clip che sono nel reel
        REEL[0] = True; globals()['con_musica'] = lambda *a, **k: ([1.0] * 5, 'normale'); MIX['m'] = None; FRASI[:] = [{} for _ in range(5)]
        for s, cade in (([0.6, 0.6, 0.47, 0.7, 0.7], True), ([0.62, 0.62, 0.49, 0.62, 0.62], False), ([0.5] * 5, True)):
            SIM['f'] = lambda f: s[int(f)]
            try: controlla_principale('altro.mp4', {}, list('01234'), 'u', ([0] * 5, 1.0)); caduta = False
            except Paracadute: caduta = True
            assert caduta == cade and [x['somiglianza'] for x in FRASI] == s, ('controllo dopo il montaggio', s, caduta)
        SIM['f'] = None
        try: controlla_principale('altro.mp4', {}, list('01234'), 'u', ([0] * 5, 1.0)); motivo = ''
        except Paracadute as e: motivo = str(e)
        assert motivo == NON_MISURATA, ('dopo il montaggio senza strumento', motivo)
    finally: globals().update(vero); MIX.clear(); MIX.update(mix); SIM['f'] = sim; FRASI[:] = fr; REEL[0] = prima
    # modello della somiglianza assente: il job finisce, il reel resta solo musica e voce.json dice quel motivo
    import tempfile
    d = tempfile.mkdtemp(); open(d + '/reel.mp4', 'w').write('x'); json.dump({'tagli': [4, 8, 12, 16, 19], 'dur': 20}, open(d + '/reel.tempi.json', 'w'))
    json.dump({'testi': ['a.', 'b.', 'c.', 'd.', 'e.']}, open(d + '/v.json', 'w')); open(d + '/reel-45-voce.mp4', 'w').close()
    for p in ('torch', 'chatterbox', 'faster_whisper'): os.makedirs(d + '/finti/' + p, exist_ok=True)
    open(d + '/finti/torch/__init__.py', 'w').close(); open(d + '/finti/chatterbox/__init__.py', 'w').close()
    open(d + '/finti/chatterbox/mtl_tts.py', 'w').write("class ChatterboxMultilingualTTS:\n    from_pretrained = lambda **k: open('modello-caricato', 'w')\n"); open(d + '/finti/faster_whisper/__init__.py', 'w').write('WhisperModel = None\n')
    os.makedirs(d + '/bin'); open(d + '/bin/ffmpeg', 'w').write('#!/bin/sh\nexit 0\n'); os.chmod(d + '/bin/ffmpeg', 0o755)
    # il main vero cancella il campione tenuto: qui ne vede uno finto nella cartella della prova, mai quello in /tmp (25/12, run 51808982665
    # del video lungo: la prova girava dopo l apertura del campione e la voce non lo trovava piu)
    open(d + '/tenuto-finto.flac', 'w').write('finto')
    avvio = ("import runpy, sys, os; os.path.isdir = lambda p, f=os.path.isdir: False if p == '/tmp/ecapa-src' else f(p); "
             "finto = lambda p: 'tenuto-finto.flac' if p == '/tmp/tenuto.flac' else p; "
             "os.path.exists = lambda p, f=os.path.exists: f(finto(p)); os.remove = lambda p, f=os.remove: f(finto(p)); "
             "import subprocess as S; S.run = (lambda *a, **k: None) if os.name == 'nt' else S.run; "   # Windows non vede il finto ffmpeg qui sotto
             "sys.argv = sys.argv[1:]; runpy.run_path(sys.argv[0], run_name='__main__')")
    r = subprocess.run([sys.executable, '-c', avvio,
                        os.path.abspath(__file__), 'v.json', 'rif'], cwd=d, env=dict(os.environ, PYTHONPATH=d + '/finti', PATH=d + '/bin:' + os.environ['PATH']), capture_output=True, text=True)
    e = json.load(open(d + '/voce.json'))
    assert r.returncode == 0 and e['esito'] == 'paracadute' and e['motivo'] == NON_MISURATA and open(d + '/reel.mp4').read() == 'x' and not os.path.exists(d + '/reel-45-voce.mp4') and not os.path.exists(d + '/modello-caricato'), (r.returncode, e, r.stdout[-300:], r.stderr[-300:])
    assert not os.path.exists(d + '/tenuto-finto.flac'), 'il main non cancella piu il campione tenuto'
    assert 'metodo' not in e and VOCE5[0] is None, 'senza il campo metodo la voce nuova non deve entrare'
    if sys.argv[2:3] == ['5'] and not os.path.exists('/tmp/voce5'):   # voce nuova (--prova 5) chiesta ma senza riferimento, o metodo sconosciuto: paracadute con il suo motivo
        for metodo, motivo in ((5, 'riferimento della voce nuova mancante'), (6, 'metodo della voce sconosciuto')):
            json.dump({'testi': ['a.', 'b.', 'c.', 'd.', 'e.'], 'metodo': metodo}, open(d + '/v.json', 'w'))
            r = subprocess.run([sys.executable, '-c', "import sys; sys.path.insert(0, sys.argv.pop(1)); " + avvio, os.path.dirname(os.path.abspath(__file__)), os.path.abspath(__file__), 'v.json', 'rif'], cwd=d, env=dict(os.environ, PYTHONPATH=d + '/finti'), capture_output=True, text=True)
            e = json.load(open(d + '/voce.json')); assert r.returncode == 0 and e['esito'] == 'paracadute' and e['motivo'] == motivo and not os.path.exists(d + '/modello-caricato'), (r.returncode, e, r.stderr[-300:])
    src = inspect.getsource(main)
    assert "clip = genera(m, wm, v['testi'], 'reel'); controlla_voce([f.get('somiglianza') for f in FRASI])" in src and src.index('REEL[0] = True') < src.index('clip = genera('), 'main senza la regola della somiglianza'
    assert 'if gr: v = min(v, SOGLIA - 0.01)' in inspect.getsource(genera), 'genera senza la parola mancante'
    print('prova della somiglianza del reel e della parola mancante: ok', flush=True)


def prova_scatto_fine():
    """scatto_fine e scelta fra le prese (25/12, lungo 51696648500, frase 14): un click a 48 ms dalla fine della presa, nel fondo dopo
    l ultima vocale, scatto() non lo vede (esclude gli ultimi 60 ms) e scatto_fine si; la stessa presa senza click resta sotto
    FINE_MAX. Fra due prese che passano tutti i controlli vince quella con la fine sotto FINE_MAX anche se meno somigliante; una presa
    che non passa non vince mai per la fine, e genera non fa tentativi in piu."""
    import numpy as np, soundfile as sf, inspect, types
    ok_a, ok_b = (1.0, 0, 10, 0.60, 0.0, 31.0), (1.0, 1, 10, 0.55, 0.0, 20.0)
    ok_a, ok_b = (1.0, 0, 10, 0.60, 0.0, 31.0), (1.0, 1, 10, 0.55, 0.0, 20.0)
    assert meglio(ok_b, ok_a) and not meglio(ok_a, ok_b), 'fra prese buone la fine sotto FINE_MAX non vince'
    for no in [(0.92, 2, 10, 0.70, 0.0, 10.0), (1.0, 3, 10, 0.70, 1.2, 10.0), (1.0, 4, 10, 0.50, 0.0, 10.0)]:   # voto, coda, somiglianza
        assert not meglio(no, ok_a) and meglio(ok_a, no), ('presa che non passa scelta per la fine', no)
    assert meglio((1.0, 1, 10, 0.60, 0.0, 25.0), (1.0, 0, 10, 0.55, 0.0, 20.0)) and meglio((1.0, 1, 10, 0.60, 0.0, 35.0), (1.0, 0, 10, 0.55, 0.0, 31.0))
    assert meglio((1.0, 1, 10, 0.60, 0.0, None), (1.0, 0, 10, 0.55, 0.0, 20.0)) and meglio((1.0, 1, 10, 0.60), (1.0, 0, 10, 0.55, 0.0, 20.0))
    nan = float('nan')   # fine nan o inf: non misurata, ordine di sempre in tutti e due i versi
    assert meglio((1.0, 1, 10, 0.60, 0.0, nan), (1.0, 0, 10, 0.55, 0.0, 20.0)) and not meglio((1.0, 1, 10, 0.55, 0.0, 20.0), (1.0, 0, 10, 0.60, 0.0, nan))
    assert meglio((1.0, 1, 10, 0.60, 0.0, float('inf')), (1.0, 0, 10, 0.55, 0.0, 20.0)) and fine_misurata(nan) is None and fine_misurata(27.6) == 27.6
    assert "fine non misurata ({fi[0]}), vale l ordine di sempre" in inspect.getsource(genera), 'genera senza la fine non misurata nel log'
    src = inspect.getsource(genera)
    assert 'meglio((v, k, sc, sim, ec, fi[0] if fi else None), migliore)' in src, 'genera senza la fine nella scelta'
    assert 'fine alta tenuta' in src and "'fine': round(migliore[5], 1)" in src, 'genera senza la fine nel log o nell esito'
    assert src.count('m.generate(') == 1 and 'for k in range(tentativi + (PRESE_NO if col_no else PRESE_PIU if REEL[0] and solo is None else 0)):' in src, 'tentativi in piu per la fine'
    assert 'if v >= 0.97 and (sim is None or sim >= SOMIGLIANZA_MIN) and not ec: break' in src, 'cambiata la fine dei tentativi'
    assert 'coda_tagliata(presa, migliore[5], migliore[0], migliore[3], testo, wm)' in src and 'if migliore[5] is not None and migliore[5] >= FINE_MAX:' in src, 'genera senza la seconda strada'
    assert 'shutil.copyfile(presa, out)' in src, 'genera copia la presa intera anche dopo il taglio'
    assert src.count("wm.transcribe(f'/tmp/r{k}.wav', language='it', beam_size=5)") == 1, 'cambiata la lettura del voto: Raccolta di tutorial/voce_tutorial.py la riconosce dal nome e dai tempi assenti'
    if not shutil.which('ffmpeg'): print('prova della fine delle prese: misure saltate, manca ffmpeg', flush=True); return
    sr = 24000; g = np.random.default_rng(11)
    fondo = lambda s: (0.001 * g.standard_normal(int(s * sr))).astype(np.float32)   # -60 dBFS, come il fondo delle prese vere
    t = np.arange(int(1.6 * sr)) / sr; env = np.minimum(1, np.minimum(t, 1.6 - t) / 0.03)
    voc = (env * (0.3 * np.sin(2 * np.pi * 140 * t) + 0.1 * np.sin(2 * np.pi * 280 * t))).astype(np.float32)
    x = np.concatenate([fondo(0.04), voc + fondo(1.6), fondo(0.1)])
    sf.write('/tmp/pf0.wav', x, sr)
    y = x.copy(); c = len(y) - int(0.048 * sr); y[c] += 0.1; y[c + 1] -= 0.1   # click a 48 ms dalla fine, nel fondo
    sf.write('/tmp/pf1.wav', y, sr)
    a, b, s1 = scatto_fine('/tmp/pf0.wav'), scatto_fine('/tmp/pf1.wav'), scatto('/tmp/pf1.wav')[0]
    print(f'prova della fine delle prese: pulita {a[0]:.1f} dB a {a[1]} ms, click {b[0]:.1f} dB a {b[1]} ms, scatto() {s1:.1f} dB', flush=True)
    assert s1 <= SCATTO_MAX, s1   # scatto() non guarda gli ultimi 60 ms: il click gli sfugge
    assert a[0] < FINE_MAX and b[0] > SCATTO_MAX and abs(b[1] - 48) <= 4, (a, b)
    # presa senza silenzio (25/12, audit): la vocale riempie tutto il file, nessun fondo da misurare; la fine resta un numero finito
    tv = np.arange(int(1.2 * sr)) / sr; piena = (0.3 * np.sin(2 * np.pi * 140 * tv) + 0.1 * np.sin(2 * np.pi * 280 * tv)).astype(np.float32)
    sf.write('/tmp/pf-piena.wav', piena, sr); sf.write('/tmp/pf-zero.wav', np.zeros(int(1.2 * sr), np.float32), sr)
    p, zz = scatto_fine('/tmp/pf-piena.wav'), scatto_fine('/tmp/pf-zero.wav')
    print(f'prova della fine delle prese: senza silenzio {p[0]:.1f} dB a {p[1]} ms, tutta zero {zz[0]:.1f} dB', flush=True)
    assert fine_misurata(p[0]) is not None and fine_misurata(zz[0]) is not None and zz[0] == 0.0, (p, zz)
    assert fine_parlato(piena, sr) == len(piena) / sr or fine_parlato(piena, sr) > 1.15, fine_parlato(piena, sr)
    # seconda strada: una s finale (fruscio acuto per 80 ms) e dopo 120 ms di fondo con il click a 48 ms dalla fine.
    # Il finto Whisper sente l ultima parola solo se la s c e ancora tutta (la presa tagliata non arriva prima della fine della s)
    testo = 'Le vendite crescono sempre di piu nei mesi.'
    def presa_s(liv):
        s = (liv * g.standard_normal(int(0.08 * sr))).astype(np.float32)
        z = np.concatenate([fondo(0.04), voc + fondo(1.6), s + fondo(0.08), fondo(0.12)]); k = len(z) - int(0.048 * sr); z[k] += 0.1; z[k + 1] -= 0.1
        return z, (0.04 + 1.6 + 0.08)
    def finto(fine_s):
        def trascrivi(f, **k):
            ok = sf.info(f).duration >= fine_s - 0.005
            return [types.SimpleNamespace(text=testo if ok else testo.rsplit(' ', 1)[0])], None
        return types.SimpleNamespace(transcribe=trascrivi)
    xs, fs_ = presa_s(0.02)   # s a circa -34 dBFS: parlato, resta
    sf.write('/tmp/pt-s.wav', xs, sr); f0 = scatto_fine('/tmp/pt-s.wav')[0]
    usa, riga, ms, ft = coda_tagliata('/tmp/pt-s.wav', f0, 1.0, None, testo, finto(fs_), out='/tmp/pt-s-t.wav')
    print(f'prova della coda tagliata: {riga}', flush=True)
    assert f0 >= FINE_MAX and usa == '/tmp/pt-s-t.wav' and ft < FINE_MAX and ms > 40, ('nessuna presa buona: fine alta tenuta', f0, riga)
    assert sf.info(usa).duration >= fs_, 'tagliata la s finale'
    xq, fq = presa_s(0.0012)   # s quasi nel fondo (-58 dBFS): il taglio la mangia e la rilettura peggiora, si tiene la presa intera
    sf.write('/tmp/pt-q.wav', xq, sr); f1 = scatto_fine('/tmp/pt-q.wav')[0]
    usa, riga, ms, ft = coda_tagliata('/tmp/pt-q.wav', f1, 1.0, None, testo, finto(fq), out='/tmp/pt-q-t.wav')
    print(f'prova della coda tagliata, s finale: {riga}', flush=True)
    assert ms > 0 and usa == '/tmp/pt-q.wav' and ft == f1 and 'tenuta la presa intera' in riga, ('s finale: passato il taglio che la mangia', riga)
    print('prova della fine delle prese: ok', flush=True)


def prova_margine_coda():
    """margine_coda (25/12): una frase con il corpo a -10 dB, le ultime sillabe deboli a -38 dB per 250 ms e poi silenzio, sopra una
    musica a -25 dB: sulla coda la voce sta sotto la musica, sul corpo sopra. La finestra segue la fine del parlato, non della presa."""
    import numpy as np
    sr = 48000; g = np.random.default_rng(13); n = lambda s, db: (10 ** (db / 20) * g.standard_normal(int(s * sr))).astype(np.float32)
    vo = np.concatenate([n(1.0, -10), n(0.25, -38), np.zeros(int(0.2 * sr), np.float32)]); mu = n(len(vo) / sr, -25)
    c = margine_coda(vo, mu, 0, len(vo), sr)
    corpo = margine_coda(np.concatenate([n(1.0, -10), np.zeros(int(0.2 * sr), np.float32)]), mu[:int(1.2 * sr)], 0, int(1.2 * sr), sr)
    print(f'prova della fine delle frasi sotto la musica: coda {c}, senza coda debole {corpo}', flush=True)
    assert corpo is not None and corpo[0] > 10, corpo   # stessa frase senza la coda debole: voce sopra
    assert c is not None and c[0] < -10 and c[1] < corpo[1] - 5, (c, corpo)   # ultime sillabe 13 dB sotto la musica: il difetto si vede
    assert margine_coda(vo[:int(0.2 * sr)], mu, 0, int(0.2 * sr), sr) is None   # frase piu corta di 300 ms
    import inspect
    assert 'margine_coda(vf, mf,' in inspect.getsource(sopra_musica), 'sopra_musica senza la fine delle frasi'
    src = inspect.getsource(controlla_principale); assert src.index('confronto_tenuta(video, r[0], clip, r[1])') < src.index('con_musica('), 'fine delle frasi dopo il controllo con la musica'
    print('prova della fine delle frasi sotto la musica: ok', flush=True)
    prova_tenuta()


def prova_tenuta():
    """Tenuta del sidechain (25/12): finestre unite e chiave di mixa(); poi la stessa catena di mixa() su voce e musica finte, con una
    coda debole a -38 dBFS per 250 ms: con la tenuta la voce sta sopra la musica sulla coda di almeno 2 dB in piu che senza."""
    import numpy as np, soundfile as sf, inspect
    from scipy.signal import butter, sosfilt
    assert finestre_tenuta([0.5, 2.0, 5.0], [1.5, 2.6, 6.0]) == [(1.1, 2.0), (2.2, 2.75), (5.6, 6.15)], finestre_tenuta([0.5, 2.0, 5.0], [1.5, 2.6, 6.0])
    assert finestre_tenuta([0.5, 1.7], [1.5, 1.9]) == [(1.1, 2.05)], finestre_tenuta([0.5, 1.7], [1.5, 1.9])   # frase corta: si toccano, unite
    assert chiave_duck([1.0], [2.0], 10, None) == '[v1]anull[key];' and 'between(t,1.600,2.150)' in chiave_duck([1.0], [2.0], 10)
    assert "chiave_duck(ini, fini, dur + extra + 5) + '[mu][key]sidechaincompress='" in inspect.getsource(mixa), 'mixa senza la tenuta'
    assert "chiave_duck(ini, fini, dur + 5, tono_db)" in inspect.getsource(rami_mix), 'misura senza la stessa chiave del mix'
    if not shutil.which('ffmpeg'): print('prova della tenuta: misure saltate, manca ffmpeg', flush=True); return
    sr = 48000; g = np.random.default_rng(21); bp = butter(4, [300, 5500], 'bp', fs=sr, output='sos')
    rum = lambda s, db: (10 ** (db / 20) * sosfilt(butter(4, [100, 8000], 'bp', fs=sr, output='sos'), g.standard_normal(int(s * sr))) / 0.6).astype(np.float32)
    sf.write('/tmp/pt-mu.wav', rum(4.0, -22), sr)
    vo = np.concatenate([np.zeros(int(0.5 * sr), np.float32), rum(1.2, -12), rum(0.25, -38), np.zeros(int(2.05 * sr), np.float32)]); sf.write('/tmp/pt-vo.wav', vo, sr)
    def margine(td):
        fc = ('[1]aformat=sample_rates=48000:channel_layouts=stereo,volume=1.4[v];[v]asplit[v1][v2];[0]aformat=sample_rates=48000:channel_layouts=stereo[mu];'
              + chiave_duck([0.5], [1.95], 9, td) + '[mu][key]sidechaincompress=' + DUCK + '[md]')
        subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', '/tmp/pt-mu.wav', '-i', '/tmp/pt-vo.wav', '-filter_complex', fc,
                        '-map', '[md]', '-ac', '1', '/tmp/pt-md.wav', '-map', '[v2]', '-ac', '1', '/tmp/pt-v2.wav'], check=True)
        md, v2 = sf.read('/tmp/pt-md.wav')[0], sf.read('/tmp/pt-v2.wav')[0]; vb, mb = sosfilt(bp, v2), sosfilt(bp, md)
        db = lambda x: 10 * np.log10(float(np.mean(x ** 2)) + 1e-12); a, b = int(0.6 * sr), int(1.1 * sr)   # corpo, prima della coda
        return margine_coda(vb, mb, int(0.5 * sr), int(2.15 * sr), sr), round(db(vb[a:b]) - db(mb[a:b]), 1)
    (senza, c0), (con, c1) = margine(None), margine(TENUTA_DB)
    print(f'prova della tenuta: coda a -38 dBFS sopra la musica, senza tenuta {senza}, con tenuta a {TENUTA_DB:.0f} dB {con}; corpo {c0} -> {c1}', flush=True)
    assert con[0] >= senza[0] + 2, ('la tenuta non tiene giu la musica sulla coda', senza, con)
    assert abs(c1 - c0) <= 1.0, ('la tenuta tocca il corpo della frase', c0, c1)
    # misura dei lunghi (25/12): coda debole sotto la musica, corpo sopra
    fl = finestre_lunghi(vo, rum(len(vo) / sr, -22), [0.5], [1.95], sr)[0]
    assert fl[0] is not None and fl[1] is not None and fl[0] < fl[1] - 5, ('finestre dei lunghi', fl)
    piatta = (0.1 * g.standard_normal(sr)).astype(np.float32); gradino = piatta.copy(); gradino[int(0.7 * sr):] *= 10 ** (10 / 20)
    assert salto_musica(piatta, int(0.5 * sr), sr) < 1.5 and 8.5 < salto_musica(gradino, int(0.5 * sr), sr) < 11.5, 'salto della musica sbagliato'
    assert salto_musica(piatta, 100, sr) is None
    prova_margine_taglio()


def prova_margine_taglio():
    """Margine del taglio della coda (25/12, audit): sulle prese vere tagliate senza margine la dissolvenza si sentiva sulla vocale
    finale (frase 5, 76 ms, ascolto di yt-lunghi). Il taglio non arriva mai prima della fine del parlato + 50 ms."""
    import numpy as np, soundfile as sf
    sr = 48000; g = np.random.default_rng(23); tt = np.arange(int(0.3 * sr)) / sr
    coda = (0.03 * np.exp(-tt / 0.06) * np.sin(2 * np.pi * 180 * tt)).astype(np.float32)   # vocale che si spegne
    x = np.concatenate([(0.3 * g.standard_normal(int(0.6 * sr))).astype(np.float32), coda, np.zeros(int(0.25 * sr), np.float32)])
    sf.write('/tmp/pm.wav', x, sr, subtype='PCM_16')
    assert TAGLIO_MARGINE >= 0.05, ('margine del taglio sotto 50 ms: la dissolvenza si sente sulla vocale finale', TAGLIO_MARGINE)
    ms = taglia_coda('/tmp/pm.wav', '/tmp/pm-t.wav'); y = sf.read('/tmp/pm-t.wav')[0] if ms else x
    fp = fine_parlato(sf.read('/tmp/pm.wav', dtype='float32')[0], sr)
    assert ms > 0 and len(y) / sr >= fp + 0.05 - 1 / sr, ('taglio prima della fine del parlato + 50 ms', fp, len(y) / sr, ms)
    for f in ('/tmp/pm.wav', '/tmp/pm-t.wav'):
        if os.path.exists(f): os.remove(f)
    print(f'prova del margine del taglio: ok (fine del parlato {fp:.3f} s, taglio a {len(y) / sr:.3f} s, {ms} ms tolti)', flush=True)
    print('prova della tenuta: ok', flush=True)


def prova_scatti():
    """Pulizia dei bordi e misura dello scatto (23/12): servono numpy, scipy e librosa, quindi girano dopo le librerie della voce."""
    try:
        import numpy as np, soundfile as sf
    except ImportError:
        print('prova degli scatti: saltata, mancano le librerie', flush=True); return
    prova_scatti_bordi()
    prova_scatto_fine()
    prova_margine_coda()
    sr = 24000; t = np.arange(int(1.5 * sr)) / sr
    inv = np.sin(np.pi * t / 1.5) ** 0.5   # 1,5 s di "parlato": voce a 150 Hz e un po di fruscio acuto, come le vocali vere
    parlato = (inv * (0.3 * np.sin(2 * np.pi * 150 * t) + 0.004 * np.random.default_rng(3).standard_normal(len(t)))).astype(np.float32)
    z = lambda s: np.zeros(int(s * sr), np.float32); blip = (0.2 * np.random.default_rng(1).uniform(-1, 1, int(0.03 * sr))).astype(np.float32)
    x = np.concatenate([z(0.1), blip[:int(0.02 * sr)], z(0.3), parlato, z(0.4), blip, z(0.5), blip, z(0.2)])
    y = pulisci_bordi(x, sr, 0.4 + 1.5 - 0.05)   # fine dell ultima parola come la darebbe Whisper
    assert abs(len(y) / sr - (1.5 + 0.08)) < 0.06, len(y) / sr   # restano il parlato e i margini: via i suoni prima e dopo
    assert len(pulisci_bordi(x, sr, None)) == len(x)   # senza tempi di Whisper non si taglia nulla
    voce_tronca = np.concatenate([parlato[:sr], z(0.2), parlato[:int(0.4 * sr)]])   # ultima parola staccata: resta
    assert len(pulisci_bordi(voce_tronca, sr, 1.0 + 0.2 + 0.35)) >= len(voce_tronca) - int(0.01 * sr)
    # negativi (revisione del 23/12): click di 2 ms in una pausa tra due parole e a meta di un tratto stabile, lontani dai picchi
    pulita = np.concatenate([z(0.2), parlato, z(0.15), parlato[:int(0.8 * sr)], z(0.2)])
    pulita += (0.0005 * np.random.default_rng(5).standard_normal(len(pulita))).astype(np.float32)
    sf.write('/tmp/sc0.wav', pulita, sr)
    click = (np.random.default_rng(7).uniform(-0.5, 0.5, int(0.002 * sr))).astype(np.float32)
    def con(t):
        y = pulita.copy(); c = int(t * sr); y[c:c + len(click)] += click; sf.write('/tmp/sc1.wav', y, sr); return scatto('/tmp/sc1.wav')
    a = scatto('/tmp/sc0.wav')[0]; (b, tb), (c, tc) = con(0.2 + 1.5 + 0.075), con(0.2 + 0.75)
    assert a <= SCATTO_MAX < min(b, c) and abs(tb - 1.775) < 0.01 and abs(tc - 0.95) < 0.01, (a, b, tb, c, tc)
    print(f'prova degli scatti: ok (pulita {a:.1f} dB, click in pausa {b:.1f} dB, a meta parola {c:.1f} dB)', flush=True)
    prova_scatti_mix(np, sf, parlato, click, sr)


def prova_attacchi_mix(np, sf):
    """Pavimento e attacchi nel controllo del reel finito (25/12, audit; prove come tutorial/scatti_mix.py). Intro della musica muta,
    presa che parte dallo zero digitale con 2 ms di fiato (circa -40 dBFS oltre 6 kHz) e poi un seno, come le prese vere:
    1) nessun paracadute; 2) senza pavimento lo stesso attacco supera SCATTO_MAX (la prova prova qualcosa); 3) un click vero del mix
    20 ms dopo l attacco, dentro la finestra leggera: preso; 4) lo stesso attacco a meta frase (fine della frase prima a 50 ms, niente
    finestra leggera): con il pavimento resta sotto SCATTO_MAX o viene preso, mai ignorato per la finestra."""
    s2 = 48000; n = int(3 * s2); g = np.random.default_rng(17)
    mus = np.zeros(n, np.float32); mus[int(1.5 * s2):] = (0.05 * np.sin(2 * np.pi * 110 * np.arange(n - int(1.5 * s2)) / s2)).astype(np.float32)
    a = int(0.4 * s2); dur = int(0.6 * s2); tt = np.arange(dur) / s2
    from scipy.signal import butter, sosfilt
    fiato = sosfilt(butter(4, 4000, 'hp', fs=s2, output='sos'), g.standard_normal(int(0.002 * s2))) * 0.02
    voce = (0.3 * np.sin(2 * np.pi * 220 * tt) * np.clip(tt / 0.005, 0, 1)).astype(np.float32); voce[:len(fiato)] += fiato.astype(np.float32)
    mix = mus.copy(); mix[a:a + dur] += voce
    sf.write('/tmp/sat-mu.wav', mus, s2, subtype='FLOAT'); sf.write('/tmp/sat-0.wav', mix, s2, subtype='FLOAT'); sf.write('/tmp/sat-c.wav', voce, s2, subtype='FLOAT')
    senza = float(np.max(curva_scatto(mix, s2)[int(0.39 / 0.002):int(0.46 / 0.002)]))
    con = float(np.max(curva_scatto(mix, s2, 10 ** (FONDO_SCATTI_DB / 20))[int(0.39 / 0.002):int(0.46 / 0.002)]))
    assert senza > SCATTO_MAX, ('2) l attacco senza pavimento non supera la soglia: la prova non prova niente', senza)
    scatti_mix_ko('/tmp/sat-mu.wav', '/tmp/sat-0.wav', [0.4], ['/tmp/sat-c.wav'], 1.0)   # 1) nessun paracadute
    clic = np.zeros(96, np.float32); clic[0], clic[1] = 0.25, -0.25
    m2 = mix.copy(); c = a + int(0.02 * s2); m2[c:c + 96] += clic; sf.write('/tmp/sat-1.wav', m2, s2, subtype='FLOAT')
    s = scatti_mix('/tmp/sat-1.wav', '/tmp/sat-mu.wav', [(0.39, 0.46)])
    assert any(abs(x[0] - c / s2) < 0.006 for x in s), ('3) click del mix sull attacco non preso', s)
    try: scatti_mix_ko('/tmp/sat-mu.wav', '/tmp/sat-1.wav', [0.4], ['/tmp/sat-c.wav'], 1.0); assert False, '3) click sull attacco senza paracadute'
    except Paracadute: pass
    s4 = scatti_mix('/tmp/sat-0.wav', '/tmp/sat-mu.wav')   # 4) nessuna finestra: vale SCATTO_MAX con il pavimento
    assert all(x[1] > SCATTO_MAX for x in s4), s4
    for f in ('/tmp/sat-mu.wav', '/tmp/sat-0.wav', '/tmp/sat-1.wav', '/tmp/sat-c.wav'): os.remove(f)
    print(f'prova degli attacchi del mix: ok (attacco dopo lo zero {senza:.1f} dB senza pavimento, {con:.1f} con; click sull attacco preso; '
          f'senza finestra {len(s4)} punti)', flush=True)


def prova_scatti_mix(np, sf, parlato, click, sr):
    """Scatti nel reel finito (24/12): colpi di batteria ogni 0,5 s gia oltre SCATTO_MAX nella sola musica e voce pulita sopra: nessuno
    scatto; un click di 2 ms nella voce, dentro la frase o sull ultima sillaba (dove la presa non e misurata): colto al tempo giusto."""
    if not shutil.which('ffmpeg'): print('prova degli scatti del mix: saltata, manca ffmpeg', flush=True); return
    s2 = 48000; t = np.arange(int(4 * s2)) / s2
    mus = (0.05 * np.sin(2 * np.pi * 110 * t) + 0.003 * np.random.default_rng(11).standard_normal(len(t))).astype(np.float32)
    colpo = np.random.default_rng(13).uniform(-0.6, 0.6, int(0.002 * s2)).astype(np.float32)
    for k in range(1, 8): c = int(k * 0.5 * s2); mus[c:c + len(colpo)] += colpo
    voce = np.interp(np.arange(int(1.5 * s2)) / s2, np.arange(len(parlato)) / sr, parlato).astype(np.float32)
    mix = mus.copy(); a = int(1.2 * s2); mix[a:a + len(voce)] += voce
    sf.write('/tmp/scm-mu.wav', mus, s2, subtype='FLOAT'); sf.write('/tmp/scm-0.wav', mix, s2, subtype='FLOAT')
    colpi = float(np.max(curva_scatto(mus, s2)))
    assert colpi > SCATTO_MAX, colpi   # i colpi da soli superano la soglia: senza il confronto con la musica sarebbero scatti
    assert scatti_mix('/tmp/scm-0.wav', '/tmp/scm-mu.wav') == [], scatti_mix('/tmp/scm-0.wav', '/tmp/scm-mu.wav')
    cl = np.interp(np.arange(int(0.002 * s2)) / s2, np.arange(len(click)) / sr, click).astype(np.float32)
    for dove, nome in ((1.83, 'dentro la frase'), (2.68, 'sull ultima sillaba')):
        m2 = mix.copy(); c = int(dove * s2); m2[c:c + len(cl)] += cl; sf.write('/tmp/scm-1.wav', m2, s2, subtype='FLOAT')
        s = scatti_mix('/tmp/scm-1.wav', '/tmp/scm-mu.wav')
        assert len(s) == 1 and abs(s[0][0] - dove) < 0.006, (nome, s)
        print(f'prova degli scatti del mix: click {nome} colto a {s[0][0]:.3f} s ({s[0][1]:.1f} dB, musica {s[0][2]:.1f})', flush=True)
    sf.write('/tmp/scm-2.wav', m2, s2, subtype='FLOAT'); x, _ = scatto('/tmp/scm-2.wav'); r = curva_scatto(m2, s2)
    assert abs(float(np.max(r)) - x) < 0.01, (float(np.max(r)), x)   # stessa misura di scatto()
    # paracadute del montaggio: niente col reel pulito, paracadute con lo scatto sull ultima sillaba; e mixa lo chiama davvero
    sf.write('/tmp/scm-c.wav', voce, s2, subtype='FLOAT')
    scatti_mix_ko('/tmp/scm-mu.wav', '/tmp/scm-0.wav', [1.2], ['/tmp/scm-c.wav'], 1.0)
    try: scatti_mix_ko('/tmp/scm-mu.wav', '/tmp/scm-1.wav', [1.2], ['/tmp/scm-c.wav'], 1.0); assert False, 'scatto senza paracadute'
    except Paracadute as e: assert 'scatto della voce' in str(e), e
    import inspect; assert 'scatti_mix_ko(video, uscita, ini, clip, tempo)' in inspect.getsource(mixa), 'mixa senza il controllo degli scatti'
    for f in ('/tmp/scm-mu.wav', '/tmp/scm-0.wav', '/tmp/scm-1.wav', '/tmp/scm-2.wav', '/tmp/scm-c.wav'): os.remove(f)
    prova_attacchi_mix(np, sf)
    print(f'prova degli scatti del mix: ok (colpi della musica {colpi:.1f} dB, voce pulita senza scatti)', flush=True)


def prova_voto_finita():
    """Il voto che sceglie e quello della presa finita (25/12, audit): prima presa buona da grezza e rovinata da rifinisci, si passa
    alla seconda; prima presa buona solo da finita, basta lei."""
    import types
    frase = 'una frase di prova detta bene'; rovinata = 'una frase di prova'
    class Onda:
        def squeeze(self, n): return self
        def detach(self): return self
        def cpu(self): return self
        def numpy(self): return [0.0] * 10
        def __len__(self): return 10
    class Modello:
        sr = 24000
        def generate(self, *a, **k): return Onda()
    class Orecchio:
        def __init__(self, grezze, finite): self.g, self.f, self.n = grezze, finite, -1
        def transcribe(self, f, **k):
            if f == '/tmp/f.wav': self.n += 1; testo = self.g[self.n]
            else: testo = self.f[int(re.search(r'r(\d)\.wav$', f).group(1))]
            return [types.SimpleNamespace(text=testo, words=[])], None
    copie = []
    finti = {'presa_vuota': lambda w, sr: False, 'pulisci_bordi': lambda x, sr, fine: x, 'rifinisci': lambda a, b: None, 'scatto': lambda f: (10.0, 0),
             'scatto_bordi': lambda f: None, 'scatto_fine': lambda f, *a: None, 'coda': lambda f, wm: None, 'eccesso_coda': lambda c: 0.0,
             'shutil': types.SimpleNamespace(copyfile=lambda a, b: copie.append(a))}
    vero, sim, scatti, mod = {k: globals()[k] for k in finti}, SIM['f'], dict(SCATTI), {k: sys.modules.get(k) for k in ('torch', 'torchaudio')}
    try:
        globals().update(finti); SIM['f'] = None
        sys.modules['torch'], sys.modules['torchaudio'] = types.ModuleType('torch'), types.SimpleNamespace(save=lambda *a: None)
        for caso, grezze, finite, attesa in (('rovinata da rifinisci', [frase] * 3, [rovinata, frase, frase], '/tmp/r1.wav'),
                                            ('buona solo da finita', [rovinata] * 3, [frase] * 3, '/tmp/r0.wav')):
            copie.clear(); genera(Modello(), Orecchio(grezze, finite), [frase], 'prova')
            assert copie == [attesa], ('scelta sul voto della presa non finita', caso, copie)
        # prese in piu (25/12, audit): solo nei reel, solo sotto 0,547, solo se c e tempo; si ferma alla prima buona
        for caso, reel, passati, sims, prese, scelta in (('bassa tre volte', True, 0, [0.4, 0.41, 0.42, 0.5, 0.6, 0.7], 5, 4), ('sempre bassa', True, 0, [0.4, 0.41, 0.42, 0.5, 0.45, 0.44], 6, 3),
                ('buona alla terza', True, 0, [0.4, 0.41, 0.6, 0.7, 0.7, 0.7], 3, 2), ('video lungo', False, 0, [0.4, 0.41, 0.42, 0.6, 0.6, 0.6], 3, 2), ('tempo finito', True, PRESE_MINUTI * 60 + 1, [0.4, 0.41, 0.42, 0.6, 0.6, 0.6], 3, 2)):
            REEL[0] = reel; AVVIO[0] = time.monotonic() - passati; SIM['f'] = lambda f: sims[int(re.search(r'r(\d)\.wav$', f).group(1))]
            o = Orecchio([frase] * 6, [frase] * 6); copie.clear(); genera(Modello(), o, [frase], 'prova')
            assert (o.n + 1, copie) == (prese, [f'/tmp/r{scelta}.wav']), ('prese in piu', caso, o.n + 1, copie)
        # stesse prese in piu quando manca una parola che conta, o c e un non in piu, con la somiglianza buona; mai oltre il tempo
        t = 'Il costo cala ogni mese.'; senza, col = 'costo cala ogni mese', 'Il costo non cala ogni mese'
        for caso, reel, passati, lette, prese, esce in (('parola mancante', True, 0, [senza] * 3 + [t] * 3, 4, True), ('non in piu', True, 0, [col] * 4 + [t] * 2, 5, True), ('sempre mancante', True, 0, [senza] * 6, 6, False),
                ('mancante, tempo finito', True, PRESE_MINUTI * 60 + 1, [senza] * 3 + [t] * 3, 3, False), ('mancante, video lungo', False, 0, [senza] * 3 + [t] * 3, 3, False)):
            REEL[0] = reel; AVVIO[0] = time.monotonic() - passati; SIM['f'] = lambda f: 0.7
            o = Orecchio([t] * 6, lette); copie.clear()
            try: genera(Modello(), o, [t], 'prova'); uscita = True
            except Paracadute: uscita = False
            assert (o.n + 1, uscita, copie) == (prese, esce, [f'/tmp/r{prese - 1}.wav'] if esce else []), ('prese in piu per la parola', caso, o.n + 1, uscita, copie)
    finally:
        globals().update(vero); SIM['f'] = sim; SCATTI.update(scatti); REEL[0] = False; AVVIO[0] = None
        for k, x in mod.items():
            if x is None: sys.modules.pop(k, None)
            else: sys.modules[k] = x
    print('prova del voto sulla presa finita: ok', flush=True)


def prova_no():
    """Pausa e volume del "no" (26/12, audit): quali frasi, la misura su un suono fatto apposta, e genera() con il tetto di prese."""
    import types
    f, g = 'Un ordine bloccato a Natale si nota, una novità spostata a gennaio no.', 'Le novità aspettano, la stabilità resta.'
    for t, atteso in ((f, ([0], 1)), (f.replace(' no.', ', no.'), ([0], 1)), ('No al buio: le novità aspettano, la stabilità no', ([1], 2)), ('Il vostro ecommerce no. Il magazzino resta aperto.', ([0], 1)),
                      (g, ([], 0)), ('Rispondiamo sempre, anche quando la risposta è no.', ([], 1)), ('Il listino cambia ogni giorno, no?', ([], 1)), ('La vetrina può aspettare, il magazzino sì.', ([], 0))):
        assert no_isolati(t) == atteso, (t, no_isolati(t))
    # le otto prese del confronto (run 51939176759) e le due approvate da Dino (run 51929854208): (voto, pausa, volume, buona)
    for v, p, d, buona in ((1, 0, 3.7, 0), (1, 30, -21.4, 0), (1, 0, 1.2, 0), (1, 30, -12.2, 0), (1, 110, 3.5, 1), (.92, 80, .7, 0), (1, 100, 11.0, 0), (.89, 120, -5.7, 0), (1, 160, 1.5, 1), (1, 170, -2.3, 1)):
        assert (v >= 0.97 and no_buono([(p, d)])) == bool(buona), (v, p, d)
    assert not no_buono(None) and not no_buono([]) and not no_buono([(110, float('nan'))]) and not no_buono([(110, 0.0), (0, 0.0)])
    P = lambda *w: types.SimpleNamespace(transcribe=lambda *a, **k: ([types.SimpleNamespace(text='', words=[types.SimpleNamespace(word=x, start=a, end=b) for x, a, b in w])], None))
    try: import numpy as np, librosa, soundfile as sf  # noqa: F401
    except ImportError: print('prova del no, misura: saltata, mancano le librerie', flush=True)
    else:
        def suono(ms, db, a=0.2):
            n = lambda s: int(16000 * s); y = lambda s, k: k * np.sin(2 * np.pi * 220 * np.arange(n(s)) / 16000)
            sf.write('/tmp/no.wav', np.concatenate([y(0.5, a), np.zeros(n(ms / 1000)), y(0.3, a * 10 ** (db / 20)), np.zeros(n(0.05))]), 16000); e = 0.5 + ms / 1000
            return misura_no('/tmp/no.wav', P((' gennaio', 0.0, 0.5), (' no.', e, e + 0.3)), 'Si sposta tutto a gennaio no.')
        for ms, db, buona in ((0, 0, False), (40, 0, False), (120, 0, True), (300, -5, True), (120, -12, False), (120, 12, False), (900, 0, False)):
            m = suono(ms, db, 0.1); assert abs(m[0][0] - ms) <= 25 and abs(m[0][1] - db) < 1 and no_buono(m) == buona, ('misura del no', ms, db, m)
        assert misura_no('/tmp/no.wav', P((' gennaio', 0.0, 0.5), (' nove', 0.6, 0.8)), 'Tutto a gennaio no.') is not None   # finale sentito male: l ultima parola
        assert misura_no('/tmp/no.wav', P((' solo', 0.0, 0.5)), 'A gennaio no. Il sito resta aperto.') is None and misura_no('/tmp/no.wav', P(), f) is None
        os.remove('/tmp/no.wav')
    class Onda:
        squeeze = lambda self, n: self
        detach = cpu = lambda self: self
        numpy = lambda self: [0.0] * 10
        __len__ = lambda self: 10
    fatte, copie, chieste = [], [], []
    class Modello:
        sr = 24000
        def generate(self, *a, **k): fatte.append(1); return Onda()
    num = lambda x: int(re.search(r'r(\d+)\.wav$', x).group(1))
    finti = {'presa_vuota': lambda w, sr: False, 'pulisci_bordi': lambda x, sr, fine: x, 'rifinisci': lambda a, b: None, 'scatto': lambda x: (10.0, 0), 'scatto_bordi': lambda x: None, 'scatto_fine': lambda x, *a: None,
             'coda': lambda x, wm: None, 'eccesso_coda': lambda c: 0.0, 'misura_no': None, 'shutil': types.SimpleNamespace(copyfile=lambda a, b: copie.append(a))}
    vero, sim, scatti, avvio, reel = {k: globals()[k] for k in finti}, SIM['f'], dict(SCATTI), AVVIO[0], REEL[0]; mod = {k: sys.modules.get(k) for k in ('torch', 'torchaudio')}
    try:
        globals().update(finti); sys.modules['torch'], sys.modules['torchaudio'] = types.ModuleType('torch'), types.SimpleNamespace(save=lambda *a: None)
        male_, bene, tardi = (30, 0.0), (110, 0.0), PRESE_MINUTI * 60 + 1
        storto = f.replace('ordine', 'orgine')
        # caso, frase, reel, secondi passati, prima presa col no buono, lettura delle prese prima, somiglianza, sola frase, prese fatte, presa usata
        for caso, t, r, passati, buona, letta, s, solo, prese, usata in (('buona subito', f, True, 0, 0, f, 0.7, None, 1, 0), ('buona alla nona', f, True, 0, 8, f, 0.7, None, 9, 8), ('mai', f, True, 0, 99, f, 0.7, None, 12, None),
                ('mai, tempo finito', f, True, tardi, 99, f, 0.7, None, 3, None), ('lettura non piena', f, True, 0, 0, storto, 0.7, None, 12, None), ('buona ma poco somigliante', f, True, 0, 0, f, 0.5, None, 6, 0),
                ('frase senza no', g, True, 0, 99, g, 0.7, None, 1, 0), ('video lungo', f, False, 0, 99, f, 0.7, None, 1, 0), ('ripresa per la musica, buona alla quarta', f, True, 0, 3, f, 0.7, 0, 4, 3),
                ('ripresa, mai', f, True, 0, 99, f, 0.7, 0, 10, None), ('ripresa, tempo finito', f, True, tardi, 99, f, 0.7, 0, 1, None), ('ripresa, frase senza no', g, True, 0, 99, g.replace('resta', 'cade'), 0.7, 0, 1, None)):
            fatte.clear(); copie.clear(); chieste.clear(); REEL[0] = r; AVVIO[0] = time.monotonic() - passati; SIM['f'] = lambda x: s
            globals()['misura_no'] = lambda x, wm, t: chieste.append(x) or [bene if num(x) >= buona else male_]
            wm = types.SimpleNamespace(transcribe=lambda x, **k: ([types.SimpleNamespace(text=letta, words=[])], None)); motivo = ''
            try: genera(Modello(), wm, [t], 'prova', solo=solo, tentativi=1 if solo is not None else 3)
            except Paracadute as e: motivo = str(e); assert not e.parole, caso
            assert (len(fatte), copie) == (prese, [] if usata is None else [f'/tmp/r{usata}.wav']), ('prese del no', caso, len(fatte), copie, motivo)
            assert bool(motivo) == (usata is None) and ('no staccato' in motivo) == (usata is None and caso != 'lettura non piena' and t is f), (caso, motivo)
            assert bool(chieste) == (r and t is f), ('misura fuori posto', caso)
    finally:
        globals().update(vero); SIM['f'] = sim; SCATTI.update(scatti); REEL[0] = reel; AVVIO[0] = avvio
        for k, x in mod.items():
            if x is None: sys.modules.pop(k, None)
            else: sys.modules[k] = x
    print('prova della pausa del no: ok', flush=True)


def prova_presa_vuota():
    """genera() con un modello finto che da solo prese vuote: Paracadute (frase non capita), mai ValueError (23/12 notte)."""
    import types
    for mod in ('torch', 'torchaudio'):   # senza librerie (prima prova del workflow): genera esce prima di usarle
        if mod not in sys.modules:
            try: __import__(mod)
            except ImportError: sys.modules[mod] = types.ModuleType(mod)
    class Finto:
        sr = 24000
        def generate(self, *a, **k): return types.SimpleNamespace(numel=lambda: 0)
    try: genera(Finto(), None, ['Una frase di prova.'], 'prova')
    except Paracadute as err: return ('non capita', 'prese vuote') if 'prese vuote' in str(err.args[0]) else ('altro', str(err.args[0]))
    return ('nessun errore', '')


def prova():
    assert pron('Il brand KORE77 su kore77.com') == 'Il brènd kòresettantasette su kòresettantasette puntocòm'   # attaccato, scelta di Dino del 2026-12-22
    assert pron('AI e API nel team B2B') == 'intelligenza artificiale e èi pi ài nel tìm bitubì'
    assert pron('Said, aida, brandy') == 'Said, aida, brandy'   # solo parole intere
    assert pron('I servizi AWS, poi aws: laws e AWS-like.') == 'I servizi èi dàbliu ès, poi èi dàbliu ès: laws e AWS-like.'   # sigla detta all inglese (2/1/2027), solo da sola
    assert straniera('AWS') and sbagliate('I servizi AWS crescono.', 'i servizi a vu esse crescono') == ['AWS'] and norm('Su AWS.') == ['su', 'aws']
    for t in ('Un ordine bloccato a Natale si nota, una novità spostata a gennaio{} no.', 'Le novità aspettano, la stabilità{} no',
              'Un ordine bloccato a Natale{} no.', "Ad agosto l'ufficio chiude. Il vostro ecommerce{} no.", 'La vetrina può aspettare, il magazzino{} sì.'):
        assert pron(t.format('')) == t.format(',') and pron(t.format(',')) == t.format(','), t   # testi veri del registro: una virgola, mai due
    for t in ('Rispondiamo sempre, anche quando la risposta è no.', 'Il sistema saprebbe farlo da solo, ma abbiamo scelto di no.', 'Diciamo più no che sì', 'Quando diciamo no',
              'La competenza per farla funzionare davvero, quella no.', 'Spesso no', 'Budget sì, risposte no', "Spieghiamo perché rispondiamo sempre, anche quando la risposta è no.",
              'Il sistema saprebbe pubblicare il listino da solo, ma abbiamo scelto di no.', 'Il listino cambia ogni giorno, no?', 'Il listino cambia ogni giorno no?', 'La risposta è sì.', 'Hanno detto sì.', 'Il prezzo cambia, il tempo invece no.', 'Il listino resta uguale, per ora no.', 'Dopo le feste direi no.', 'A Natale no, a gennaio.', 'Un ordine no lo so.', 'Il listino di novembre.'):
        assert pron(t) == t, t   # il no che fa parte della frase resta attaccato
    assert pron('Ai rivenditori arriva tutto') == 'Ai rivenditori arriva tutto'   # Ai a inizio frase resta la preposizione
    assert presa_vuota([], 24000) and presa_vuota([0.0] * 100, 24000) and not presa_vuota([0.0] * 24000, 24000)   # presa vuota scartata, non crash
    assert prova_presa_vuota() == ('non capita', 'prese vuote')
    assert pron('Arriva ai rivenditori, Ai clienti e alle api: AI') == 'Arriva ai rivenditori, Ai clienti e alle api: intelligenza artificiale'   # preposizione italiana (23/12)
    assert pron('K-Hub e K-Orchestrator') == 'chèi-hab e chèi-orchestrèitor'
    # cifre di Whisper uguali ai numeri in lettere dei testi (TikTok senza voce per 2500 contro duemilacinquecento, 2026-12-22)
    assert norm('2.500 ordini in un giorno, il 30% su kore77.com') == norm('Duemilacinquecento ordini in un giorno, il trenta per cento su kore77.com')
    # rimedi in ordine quando la voce sfora: pause brevi, scheda allungata (solo TikTok), voce accelerata al massimo del 5%
    assert posa([0.4, 3, 6, 9, 12], [2, 2, 2, 2, 2], 20) == ([0.4, 3, 6, 9, 12], 0.0, 1.0)
    assert posa([0.4, 3, 6, 9, 12], [2.9, 2.9, 2.9, 2.9, 2.5], 15.8) == ([0.4, 3.45, 6.5, 9.55, 12.6], 0.0, 1.0)   # pause da 0,15 s
    assert posa([0.4, 3, 6, 9, 12], [2.9, 2.9, 2.9, 2.9, 2.5], 15.8, 2.0)[1:] == (0.0, 1.0)   # se basta la pausa, niente scheda
    assert posa([0.4, 3, 6, 9, 12], [3, 3, 3, 3, 4.2], 15.8, 2.0)[1:] == (1.9, 1.0)   # scheda allungata, voce intatta
    assert posa([0.4, 3, 6, 9, 12], [2.9, 2.9, 2.9, 2.9, 2.75], 15.8)[2] == ATEMPO_MAX   # reel IG: accelerata del 5%
    assert posa([0.4, 3, 6, 9, 12], [3, 3, 3, 3, 4.5], 15.8) is None
    assert posa([0.4, 3, 6, 9, 12], [3, 3, 3, 3, 9], 15.8, 2.0) is None   # troppo lunga anche cosi: paracadute
    assert [numero(n) for n in (1, 21, 28, 100, 180, 1000, 1001, 2026, 21000, 1500000)] == ['uno', 'ventuno', 'ventotto', 'cento', 'centottanta', 'mille', 'milleuno', 'duemilaventisei', 'ventunomila', 'un milione cinquecentomila']
    assert norm("L'articolo è su Core 77.com") == ['l', 'articolo', 'e', 'su', 'kore77', 'com']
    assert inizi({'tagli': [5.6, 10.1, 14.6, 19.1, 22.5]}) == [0.4, 5.8, 10.3, 14.8, 19.3]
    assert inizi({'tagli': [5.6, 10.1, 14.6, 19.1, 22.3, 25.7]})[4] == 22.5   # con la sequenza rapida la chiusura e il penultimo taglio
    assert inizi({'tagli': [3.0]}) is None
    assert sbagliate('Per un brand B2B contano i numeri.', 'per un brand bitubi contano i numeri') == ['B2B']
    assert sbagliate('Lavoriamo con il luxury, nel fashion.', 'lavoriamo con il lacsuri nel fescion') == ['luxury', 'fashion']
    assert sbagliate('Il sito non ha mai rallentato.', 'il sito non ha rallentato') == []   # parole italiane mai imparate
    assert sbagliate('Ordini in 2500 giorni.', 'ordini in duemila giorni') == []
    assert sbagliate('Il know-how resta.', 'il nou au resta') == ['know-how']
    assert not straniera('per') and not straniera('Il') and straniera('KPI') and straniera('Shopify') and straniera('checkout') and not straniera('città')
    assert not straniera('nessun') and not straniera('quel') and not straniera('Signor') and straniera('Julian')
    assert not any(straniera(p) for p in ('maggior', 'miglior', 'Peggior', 'vuol')) and straniera('brand') and straniera('retail') and straniera('budget')   # la maggior parte, vuol dire
    assert PERCORSI.sub('...', "Command '['ffmpeg', '-i', '/tmp/rif.flac']' returned 254") == "Command '['ffmpeg', '-i', '...']' returned 254"
    # varianti delle pronunce approvate: valgono solo se la parola e nel testo, la soglia resta 0,9 e gli errori vicini contano
    voto = lambda a, b: difflib.SequenceMatcher(None, norm(a), ammesse(a, b)).ratio()
    assert voto('Niente lock-in.', "Niente l'occhin.") == 1.0 and voto('Niente lock-in.', 'Niente locchino.') == 1.0
    assert voto('Il know-how resta in azienda.', 'Il no wow resta in azienda.') == 1.0
    assert voto('Niente lock-in.', "Niente l'occhin rosso.") < SOGLIA
    assert voto('Il know-how resta in azienda.', 'Il no wow resta in Spagna.') < SOGLIA
    assert ammesse('Niente rischi.', 'niente locchino') == ['niente', 'locchino']
    # dizionario dai dati di K-Hub: parole nuove, grafia confermata che cambia, voci malformate scartate (2026-12-23)
    diz0, var0 = list(DIZ), {k: list(x) for k, x in VARIANTI.items()}
    dati_voce({'diz': [['CRM', 'sì ar èm'], ['brand', 'brend'], ['x<script>', 'a'], ['ERP', 'ì ar pì;rm'], 'rotto'],
               'varianti': {'CRM': ['siarem', 'C R M <b>', 'no'], 'SaaS': 'non una lista'}})
    assert pron('Il CRM del brand su kore77.com') == 'Il sì ar èm del brend su kòresettantasette puntocòm'
    assert 'erp' not in dict(DIZ) and VARIANTI['crm'] == ['siarem'] and 'saas' not in VARIANTI
    DIZ[:] = diz0; VARIANTI.clear(); VARIANTI.update(var0)
    assert difflib.SequenceMatcher(None, norm('Il know-how tecnico resta vostro.'), ammesse('Il know-how tecnico resta vostro.', 'Il NUAU tecnico resta vostro.')).ratio() == 1.0
    assert difflib.SequenceMatcher(None, norm('Il know-how tecnico resta vostro.'), ammesse('Il know-how tecnico resta vostro.', 'Il NU AU Tecnico resta vostro.')).ratio() == 1.0
    vt = lambda t, s: difflib.SequenceMatcher(None, norm(t), ammesse(t, s)).ratio()
    # voto con punti e trattini tra lettere tolti (23/12): il trattino di Whisper non boccia, le parole attaccate si
    vg = globals()['voto']   # in prova() voto e anche una lambda locale
    rp = 'Il replatforming si fa senza fermare le vendite.'
    assert vt(rp, 'Il re-platforming si fa senza fermare le vendite.') < SOGLIA and vg(rp, 'Il re-platforming si fa senza fermare le vendite.') == 1.0
    assert vg(rp, 'Il replapforming si fa senza fermare le vendite.') < SOGLIA   # lettera sbagliata: resta errore
    assert vg('La SEO tecnica porta traffico che resta.', 'La seotecnica porta traffico che resta.') < SOGLIA   # attaccate: errore
    assert vg('Nel luxury ogni dettaglio del brand pesa.', 'Nelluxury, ogni dettaglio del brand pesa.') < SOGLIA
    assert vg('La UI resta chiara.', 'La U.I. resta chiara.') == 1.0 and vg('Il vostro e-commerce cresce.', 'Il vostro e commerce cresce.') == 1.0
    assert vg('Niente lock-in: il codice resta vostro.', 'Niente lock in, il codice resta vostro.') == 1.0
    assert vg('Abbiamo migrato 2.500 prodotti.', 'Abbiamo migrato duemilacinquecento prodotti.') == 1.0
    assert vg('Leggi su kore77.com.', 'Leggi su Core 77.com.') == 1.0
    for t, s in (('Ogni progetto tech con KORE77 parte in trenta giorni.', 'Ogni progetto TEC concorre 77 parte in 30 giorni.'), ('Il know-how resta vostro.', 'Il nuovo WAU resta vostro.')):
        assert vg(t, s) < SOGLIA and vg(t, s) >= vt(t, s)
    # errori veri del controllo delle frasi: il voto con i trattini tolti non li avvicina (revisione del 23/12)
    for t, s in (('Niente lock-in: il codice resta vostro.', 'Niente login, il codice resta vostro.'),
                 ('Niente lock-in: il codice del vostro negozio resta sempre vostro.', 'Niente login, il codice del vostro negozio resta sempre vostro.'),
                 ('Con K-Hub il team vede tutto in un solo posto.', 'Con Khab, il team vede tutto in un solo posto.'),
                 ('Il vostro team tech resta al centro del progetto.', 'Il vostro Steam tech resta al centro del progetto.'),
                 ('Il know-how tecnico deve restare dentro la vostra azienda.', 'Il nuovo WAU tecnico deve restare dentro la vostra azienda.'),
                 ('Il vostro e-commerce cresce ogni mese.', 'Il vostro commerce cresce ogni mese.')):
        assert vg(t, s) == vt(t, s), (t, s)
    assert vg('Niente lock-in: il codice del vostro negozio resta sempre vostro.', 'Niente login, il codice del vostro negozio resta sempre vostro.') < SOGLIA
    assert vg('Con K-Hub il team vede tutto in un solo posto.', 'Con KHub, il team vede tutto in un solo posto.') == 1.0
    assert vg('Il vostro e-commerce cresce ogni mese.', 'Il vostro ecommerce cresce ogni mese.') == 1.0
    assert vt('Ogni progetto tech con KORE77 parte in trenta giorni.', 'Ogni progetto TEC con CORE77 parte in 30 giorni.') == 1.0
    assert vt('Ogni progetto tech con KORE77 parte in trenta giorni.', 'Ogni progetto TEC concorre 77 parte in 30 giorni.') < SOGLIA
    assert vt('Misurate il ROI di ogni campagna, non solo i clic.', 'misurate i roi di ogni campagna, non solo i click.') == 1.0
    assert vt('Il fashion vive di stagioni.', 'Il fescion vive di stagioni.') == 1.0
    assert vt('Il concorso premia il tecnico.', 'Il concorre premia il tec.') < SOGLIA   # varianti solo se la parola e nel testo
    # grafie scelte da Dino all ascolto della prova 20 e 21 (22/12): non cambiarle senza una sua nuova scelta
    assert all(dict(DIZ)[k] == v for k, v in SCELTE.items()), 'grafia diversa dalla scelta di Dino'
    dati_voce({'diz': [['know-how', 'nou-àu'], ['KORE77', 'kòre settantasette'], ['kore77.com', 'kòre settantasette punto com']]})
    assert dict(DIZ)['know-how'] == 'nóuhau' and dict(DIZ)['kore77'] == 'kòresettantasette' and dict(DIZ)['kore77.com'] == 'kòresettantasette puntocòm'   # i dati non toccano le scelte
    assert 'nóuhau' in pron('Il know-how resta.')
    # 24/12: con la parola in dino la conferma a mano di Dino vince sulla SCELTA; le altre SCELTE restano
    dati_voce({'diz': [['know-how', 'nou-àu'], ['tech', 'tecc']], 'dino': ['Know-How']})
    assert dict(DIZ)['know-how'] == 'nou-àu' and dict(DIZ)['tech'] == 'tèk', 'dino non applicato o applicato a tutto'
    DIZ[:] = [(k, SCELTE.get(k, b)) for k, b in DIZ]   # ripristino per i controlli che seguono
    dati_voce({'diz': [['tech', 'tecc']], 'dino': []}); assert dict(DIZ)['tech'] == 'tèk', 'dino vuoto: la SCELTA deve restare'
    t0 = dict(DIZ)['team']; dati_voce({'diz': [['team', 'tiim']], 'dino': ['team']}); assert dict(DIZ)['team'] == 'tiim', 'parola in dino fuori dalle SCELTE: come prima'
    DIZ[:] = [(k, t0 if k == 'team' else b) for k, b in DIZ]
    # scatti nello stato (23/12): in voce.json solo se misurati, con un decimale (in una cartella a parte: il voce.json del workflow resta)
    import tempfile; qui = os.getcwd(); os.chdir(tempfile.mkdtemp())
    esito({'esito': 'ok'}); assert 'scatti' not in json.load(open('voce.json'))
    SCATTI.update(max=31.27, rifatte=1); FRASI.append({'voto': 1.0, 'tentativi': 2, 'scatto': 18.2}); esito({'esito': 'paracadute', 'motivo': 'prova (autotest)'})
    assert json.load(open('voce.json'))['scatti'] == {'max': 31.3, 'rifatte': 1} and json.load(open('voce.json'))['frasi'][0]['tentativi'] == 2
    SCATTI.update(max=None, rifatte=0); FRASI.clear(); os.remove('voce.json'); os.chdir(qui)
    # con la musica sotto (23/12): passa, passa con la musica piu bassa, paracadute
    assert conta('fermarsi non vuol dire spegnere', 'fermarsi non vuole dire spegnere le luci') == (2, 0, 1), conta('fermarsi non vuol dire spegnere', 'fermarsi non vuole dire spegnere le luci')
    assert conta('buone feste a tutti', 'buone feste') == (0, 2, 0) and conta('a b', 'a b') == (0, 0, 0)
    assert ritocco(-0.9) == 0.668 and ritocco(-0.1) == 0.668 and ritocco(0.3) == 0.668 and ritocco(-1.0) is None and ritocco(-1.9) is None
    MIX['duck'] = DUCK; rif = []
    assert con_musica(lambda: [1.0, 0.95], lambda: rif.append(1)) == ([1.0, 0.95], 'normale') and not rif and MIX['duck'] == DUCK
    seq = iter([[1.0, 0.89], [1.0, 1.0]])
    assert con_musica(lambda: next(seq), lambda: rif.append(1)) == ([1.0, 1.0], 'forte') and rif == [1] and MIX['duck'] == DUCK_FORTE
    try: con_musica(lambda: [0.8, 1.0], lambda: None); assert False
    except Paracadute as e: assert 'frase 1' in str(e)
    # regola A (23/12): uguale con la musica piu bassa e una parola comune diversa: voce tenuta; paracadute sotto 0,85, con una parola
    # in piu o mancante, o con la parola diversa del dizionario o cifra
    MIX['conta'] = [(0, 0, 0, False), (0, 0, 1, False)]
    assert con_musica(lambda: [1.0, 0.88], lambda: None) == ([1.0, 0.88], 'forte')
    for c, v2 in (((0, 1, 0, False), 0.88), ((1, 0, 0, False), 0.88), ((0, 0, 1, True), 0.88), ((0, 0, 1, False), 0.84)):
        MIX['conta'] = [(0, 0, 0, False), c]
        try: con_musica(lambda: [1.0, v2], lambda: None); assert False, c
        except Paracadute as e: assert 'frase 2' in str(e)
    assert importante('il 30% degli ordini', 'il 13% degli ordini') and importante('prova con shopify oggi', 'prova con spotify oggi')
    assert not importante('giacenze e listini sotto controllo', 'giacenza e listini sotto controllo')
    # ripresa per la musica (23/12): una frase che non passa si riprende (al massimo 2 volte), due frasi cattive vanno subito al paracadute
    FRASI[:] = [{'voto': 1.0}, {'voto': 1.0}]; MIX['conta'] = [(0, 0, 0, False), (0, 0, 0, False)]; prese = []
    seq = iter([[1.0, 0.8], [1.0, 0.8], [1.0, 1.0]])
    assert con_musica(lambda: next(seq), lambda: None, riprendi=lambda j: prese.append(j) or True)[1] == 'forte' and prese == [1] and FRASI[1]['ripresa_musica'] == 'passata'
    FRASI[:] = [{'voto': 1.0}, {'voto': 1.0}]; prese = []
    try: con_musica(lambda: [1.0, 0.8], lambda: None, riprendi=lambda j: prese.append(j) or True); assert False
    except Paracadute as e: assert 'frase 2' in str(e) and prese == [1, 1] and FRASI[1]['ripresa_musica'] == 'non passata'
    prese = []
    try: con_musica(lambda: [0.8, 0.8], lambda: None, riprendi=lambda j: prese.append(j) or True); assert False
    except Paracadute as e: assert 'frase 1' in str(e) and prese == []
    FRASI.clear(); MIX['duck'] = DUCK
    MIX['conta'] = []
    # TikTok (23/12): stessa regola, ma voce.json resta quello del reel (scrivi a vuoto)
    FRASI.append({'voto': 1.0}); MIX['conta'] = [(0, 0, 0, False), (0, 0, 0, False)]; seq = iter([[0.8, 1.0], [1.0, 1.0]])
    assert con_musica(lambda: next(seq), lambda: None, scrivi=lambda x: None) == ([1.0, 1.0], 'forte') and FRASI == [{'voto': 1.0}]
    FRASI.clear(); MIX['conta'] = []; MIX['duck'] = DUCK
    MIX['duck'] = DUCK
    # scelta della presa (23/12): la lettura viene prima della somiglianza
    assert meglio((1.0, 1, 10, 0.60), (1.0, 0, 10, 0.55)) and not meglio((0.92, 1, 10, 0.70), (1.0, 0, 10, 0.55))
    # coda (23/12): soglie della taratura, la presa vera al limite (dopo 0,39) passa; coda pulita prima; 3 cattive: avviso, niente paracadute
    assert eccesso_coda({'m1': 0.20, 'm6': 0.08, 'dopo': 0.39}) == 0.0 and eccesso_coda(None) == 0.0
    assert eccesso_coda({'m1': 0.30, 'm6': 0, 'dopo': 0.1}) == 1.0 and eccesso_coda({'m1': 0, 'm6': 0.15, 'dopo': 0.1}) == 1.0 and eccesso_coda({'m1': 0, 'm6': 0, 'dopo': 0.54}) == 1.2
    assert meglio((1.0, 1, 10, 0.55, 0.0), (1.0, 0, 10, 0.65, 1.3)) and meglio((1.0, 1, 10, 0.6, 1.1), (1.0, 0, 10, 0.6, 1.5)) and not meglio((0.92, 1, 10, 0.6, 0.0), (1.0, 0, 10, 0.6, 1.3))
    avviso_coda((1.0, 2, 10, 0.6, 1.1), 2, 'reel'); avviso_coda((1.0, 0, 10, 0.6, 0.0), 0, 'reel'); assert AVVISI == ['coda della frase 3 di reel']; AVVISI.clear()
    assert not meglio((0.98, 1, 10, 0.65), (1.0, 0, 10, 0.56)) and meglio((0.97, 1, 10, 0.56), (1.0, 0, 10, 0.50)) and not meglio((1.0, 1, 10, 0.55), (1.0, 0, 10, 0.60))   # somiglianza come soglia (audit del 23/12)
    assert meglio((0.95, 1, 10, None), (0.92, 0, 10, None)) and meglio((0.89, 0, 10, 0.9), None) and not meglio((0.5, 1, 10, 0.9), (0.91, 0, 10, 0.4))
    # 4:5 a parte (23/12): se il suo montaggio non riesce il 9:16 tiene la voce; se non riesce il 9:16, paracadute per tutti
    import tempfile; qui = os.getcwd(); os.chdir(tempfile.mkdtemp())
    def finto(rotto):
        def f(video, tempi, clip, uscita):
            open(uscita, 'w').close()
            if video == rotto: raise Paracadute('voce di ' + video + ' oltre il reel')
        return f
    lav = [('reel-45.mp4', {}, 'testi'), ('reel.mp4', {}, 'testi')]
    fatti, senza = monta(lav, [], finto('reel-45.mp4'))
    assert fatti == ['reel-voce.mp4'] and list(senza) == ['reel-45.mp4'] and not os.path.exists('reel-45-voce.mp4'), (fatti, senza)
    assert monta(lav, [], finto('nessuno')) == (['reel-voce.mp4', 'reel-45-voce.mp4'], {})
    # 25/12 (audit): il 4:5 si rilegge da solo. Frase coperta solo li = 4:5 solo musica con il motivo e 9:16 con la voce; se si capisce nulla cambia
    vero, prima = {k: globals()[k] for k in ('capisce', 'mixa')}, (MIX['duck'], MIX['conta']); letti = []
    try:
        for caso, voti45, atteso in (('coperta', [1.0, 0.7], (['reel-voce.mp4'], {'reel-45.mp4': 'frase 2 non si capisce con la musica sotto'})),
                                     ('capita', [1.0, 0.95], (['reel-voce.mp4', 'reel-45-voce.mp4'], {}))):
            letti.clear(); MIX['duck'], MIX['conta'] = DUCK, [(0, 0, 0, False)] * 2

            def capisce_finto(uscita, ini, clip, tempo):
                letti.append(uscita); MIX['conta'] = [(0, 0, 0, False), (0, 1, 0, False) if voti45[1] < SOGLIA else (0, 0, 0, False)]; return list(voti45)
            mf = lambda *a: finto('nessuno')(*a) or ([0.0, 1.0], 1.0)
            globals()['capisce'], globals()['mixa'] = capisce_finto, mf
            assert monta(lav, [], mf, dopo_altri=controlla_secondario) == atteso, caso
            assert letti and set(letti) == {'reel-45-voce.mp4'}, ('si rilegge solo il 4:5', caso, letti)
            assert MIX['duck'] == DUCK and MIX['conta'] == [(0, 0, 0, False)] * 2, ('abbassata e conti del 9:16 toccati', caso)
    finally:
        globals().update(vero); MIX['duck'], MIX['conta'] = prima
    print('prova della rilettura del 4:5: ok', flush=True)
    try: monta(lav, [], finto('reel.mp4')); assert False
    except Paracadute: pass
    for x in os.listdir('.'): os.remove(x)
    os.chdir(qui)
    prova_voto_finita()
    print('prova della voce: ok')


def prova_tmp(prove, file=('/tmp/tenuto.flac', '/tmp/rif.flac', '/tmp/chiave-voce')):
    """Le prove lasciano /tmp come l hanno trovato (25/12): i file della voce aperti prima di --prova ci sono ancora, identici. Quelli
    veri non si toccano mai; se mancano se ne mette uno finto, tolto alla fine. Nel log solo il nome, mai il contenuto."""
    import hashlib
    leggi = lambda f: hashlib.sha256(open(f, 'rb').read()).hexdigest() if os.path.exists(f) else None
    messi = [f for f in file if not os.path.exists(f)]
    for f in messi: open(f, 'w').write('finto della prova')
    prima = {f: leggi(f) for f in file}
    try:
        for p in prove: p()
        toccati = [f for f in file if leggi(f) != prima[f]]
        assert not toccati, ('le prove hanno cancellato o cambiato', toccati)
    finally:
        for f in messi:
            if os.path.exists(f): os.remove(f)
    print('prova dei file della voce in /tmp: ok, intatti', flush=True)


if __name__ == '__main__':
    if sys.argv[1:2] == ['--prova']: prova_tmp((prova, prova_no, prova_somiglianza_reel, prova_bordi, prova_scatti))
    if sys.argv[1:2] == ['--prova'] and sys.argv[2:3] == ['5']: import voce5, riferimento; voce5.prova(sys.modules[__name__]); riferimento.prova()   # voce nuova: solo se chiesta, un suo errore non ferma la voce di sempre
    if sys.argv[1:2] == ['--prova']: sys.exit(0)
    try: main(sys.argv[1], sys.argv[2], sys.argv[3] if len(sys.argv) > 3 and os.path.exists(sys.argv[3]) else None)
    except Paracadute as e:
        for f in os.listdir('.'):
            if f.endswith('-voce.mp4'): os.remove(f)
        esito(dict({'esito': 'paracadute', 'motivo': str(e)}, **({'parole': e.parole} if e.parole else {})))
    except Exception as e:
        for f in os.listdir('.'):
            if f.endswith('-voce.mp4'): os.remove(f)
        if VOCE5[0]:   # voce nuova: mai il testo dell'errore, potrebbe citare una parola; bastano tipo, file e riga
            tb = e.__traceback__
            while tb and tb.tb_next: tb = tb.tb_next
            print('dettaglio:', type(e).__name__, '%s:%d' % (os.path.basename(tb.tb_frame.f_code.co_filename), tb.tb_lineno) if tb else '', flush=True)
        else: print('dettaglio:', type(e).__name__, PERCORSI.sub('...', str(e))[:300], flush=True)
        esito({'esito': 'paracadute', 'motivo': FASE[0]})
