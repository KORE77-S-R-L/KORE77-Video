"""
Controllo automatico di tutto il mix del video lungo (23/12, dopo l ascolto di Dino: rumore a 3:42 e musica che cambiava). Ferma il
job (exit 1) prima del montaggio se trova:
  - un rumore nella traccia della voce: almeno RUMORE_S secondi di suono piatto (flatness alta, come un fruscio) sopra il livello
    della voce meno 20 dB (a 3:42 era la coda di una frase con un secondo di rumore dopo l ultima parola);
  - uno scatto nella traccia della voce montata, con la STESSA misura dei reel (video/voce.py, scatto(), tarata il 23/12 sulla voce
    vera di Dino: massimo 19,0 dB, click in pausa 43,8): a blocchi di 2 ms, picco sopra 6 kHz contro il piu forte dei blocchi da 4 a
    8 ms prima e dopo, oltre SCATTO_MAX. Una sibilante resta alta anche nei blocchi vicini e non conta; la prima misura di stasera
    (finestre di 21 ms contro il mezzo secondo attorno, 12 dB) fermava il tutorial su 8 sibilanti vere (12,0-23,1 dB) negli stessi
    punti delle frasi del prototipo che Dino ha ascoltato senza sentire scatti. Qui si guarda anche fra una frase e l altra, dove
    nascono i click del montaggio; nel silenzio il confronto ha un pavimento a PAVIMENTO_DB (se no un soffio a -80 dBFS
    sembrerebbe uno scatto); sul mix restano il fondo scala e lo scarto sopra 4 kHz, solo stampato (la musica ha i suoi colpi);
  - un salto nel letto musicale (prima che si abbassi sotto la voce): due secondi vicini con piu di SALTO_DB di differenza, fuori
    da dissolvenza iniziale e finale (finestre di 1 s: con 200 ms i colpi di una musica ritmata davano 6-9 dB a ogni battuta; un
    cambio di brano o un giro del loop mal cucito restano sopra la soglia per piu di un secondo);
  - una cucitura del loop difettosa: dall incrocio fra due giri (150 ms prima) alla sua fine (150 ms dopo), uno scatto (stessa
    misura a 2 ms della voce) piu alto di 3 dB del massimo che il brano originale (brano.wav, un giro senza loop) ha da solo, cosi i
    colpi del brano non fanno scattare nulla (la prima versione, sopra 4 kHz a 21 ms, si perdeva nei colpi del ritmo: collaudo 23/12);
  - un buco nel letto: piu di 150 ms sotto il livello medio del brano originale di oltre BUCO_DB, piu lungo del buco piu lungo che
    il brano ha da solo (le finestre da 1 s del salto non lo vedrebbero);
  - piu brani della musica di quanti ne chiede il copione, o campioni a fondo scala.
Usa solo ffmpeg e il Python di sistema. Nel log solo tempi e numeri.
  python3 tutorial/controllo_mix.py mix/        python3 tutorial/controllo_mix.py --prova   (salto di campione all attacco, suoni sintetici)
"""
import sys, os, json, subprocess

FIN = 1024 / 48000          # una finestra di analisi del mix (21 ms)
ALLINEA = 2                 # finestre di tolleranza nel confronto del salto con il brano da solo (25/12)
FIN_V = 512 / 16000         # una finestra della voce (32 ms)
RUMORE_S, RUMORE_PIATTO = 0.30, 0.30
PICCO_DB = 12.0             # solo per lo scarto stampato del mix e per le cuciture (sotto)
SCATTO_MAX, PAVIMENTO_DB = 30.0, -66.0   # stessa soglia dei reel (voce.py SCATTO_MAX); un click in pausa sopra -36 dBFS si coglie
SALTO_DB = 6.0
# 30/12 (video lungo 52696183881 fermo per 31,5 dB a fine frase 15): la presa si sceglie gia con questa misura, 2 dB sotto le soglie del mix
SCATTO_PRESA, ATTACCO_PRESA = SCATTO_MAX - 2, 38.0
# attacco delle frasi (23/12 sera, audit): escluso dallo scatto pieno solo dopo un silenzio vero, con un controllo piu leggero al suo posto
ATTACCO_SILENZIO_DB, ATTACCO_SCATTO, ATTACCO_SALTO, ATTACCO_SALTO_ONDA = -45.0, 40.0, 0.25, 0.30
# 31/12 (video lungo 52947471774 fermo su due S forti, 0,27 e 0,33): un salto e un clic solo se esce dal suono attorno, vedi isolamento()
# (prese vere: S forti portate a 0,27-0,33, passano 92 su 100; un colpo di 5 volte aggiunge a 5 ms di fruscio circa 1 dB, il limite dell orecchio)
SALTO_ISOLATO = 5.0
# tetto assoluto (31/12, revisione): da qui in su e sempre un difetto, anche coperto dal suono. Non 0,50: le S pulite della voce ricreata
# arrivano a 0,73 (5 su 55 sopra 0,50 dopo una pausa, al livello del mix)
SALTO_TETTO = 0.75
CUCITURA_DB, BUCO_DB, BUCO_S = 3.0, 10.0, 0.15


def stats(f, spettro=True, prima=''):
    # la voce si guarda a 16 kHz (finestre di 512 = 32 ms): le frasi nascono a 24 kHz e sopra 12 kHz non c e niente, che a 48 kHz
    # schiaccerebbe la flatness anche di un fruscio vero
    sr, n = (16000, 512) if spettro else (48000, 1024)
    filtro = prima + f'aformat=sample_rates={sr}:channel_layouts=mono,asetnsamples=n={n}:p=0,' + (f'aspectralstats=win_size={n}:overlap=0:measure=flatness,' if spettro else '') + \
        'astats=metadata=1:reset=1:measure_overall=RMS_level+Peak_level+Number_of_samples:measure_perchannel=none,ametadata=print:file=/tmp/st.txt'
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', f, '-af', filtro, '-f', 'null', '-'], check=True)
    righe, cur = [], {}
    for l in open('/tmp/st.txt'):
        if l.startswith('frame:'):
            if cur: righe.append(cur)
            cur = {}
        elif '=' in l:
            k, v = l.strip().split('=', 1)
            try: cur[k.rsplit('.', 1)[-1]] = float(v)
            except ValueError: cur[k.rsplit('.', 1)[-1]] = -120.0
    if cur: righe.append(cur)
    os.remove('/tmp/st.txt')
    return righe


def scatti_blocchi(f, prima=''):
    """Scatto come voce.py scatto(), senza numpy: filtro passa alto a 6 kHz di ffmpeg (due biquad, circa il quarto ordine di voce.py),
    campioni letti da Python. Per ogni blocco di 2 ms il valore in dB (None nel silenzio sotto PAVIMENTO_DB e ai bordi)."""
    import array, math
    raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', f, '-af', prima + 'aformat=sample_rates=48000:channel_layouts=mono,highpass=f=6000:poles=2,highpass=f=6000:poles=2',
                          '-f', 's16le', '-'], capture_output=True, check=True).stdout
    a = array.array('h'); a.frombytes(raw[:len(raw) // 2 * 2])
    w = 96; n = len(a) // w; P, Q = [], []
    for j in range(n):
        b = a[j * w:(j + 1) * w]
        P.append(max(max(b), -min(b)) / 32768); Q.append(math.sqrt(sum(x * x for x in b) / w) / 32768)
    pav = 10 ** (PAVIMENTO_DB / 20); r = [None] * n
    for j in range(30, n - 30):
        if P[j] > pav: r[j] = 20 * math.log10(P[j] / max(max(Q[j - 4:j - 1]), max(Q[j + 2:j + 5]), pav))
    return r


BLOCCO = 96 / 48000   # 2 ms


def scatti_voce(f):
    """[(secondo, dB)] oltre SCATTO_MAX e il massimo."""
    r = scatti_blocchi(f); ok = [x for x in r if x is not None]
    return [(j * BLOCCO, x) for j, x in enumerate(r) if x is not None and x > SCATTO_MAX], (max(ok) if ok else 0.0)


def scatti_presa(f):
    """{'corpo': (dB, secondo), 'attacco': (dB, secondo)} di una presa sola, misurata come nella voce montata (30/12): fra gli zeri, con
    scatti_blocchi e la stessa finestra dell attacco di main(). audio.py la posa al millesimo, cioe a meta o all inizio di un blocco da
    2 ms, e il valore cambia di qualche dB: si misurano tutte e due le posizioni e vale la peggiore."""
    out = {'corpo': (0.0, 0.0), 'attacco': (0.0, 0.0)}
    for ms in (200, 201):
        for j, x in enumerate(scatti_blocchi(f, f'adelay={ms}:all=1,apad=pad_dur=0.2,')):
            if x is None: continue
            t = j * BLOCCO - ms / 1000; k = 'attacco' if -0.01 <= t <= 0.06 else 'corpo'
            if x > out[k][0]: out[k] = (x, t)
    return out


def campioni(f, sr, prima=''):
    import array
    raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', f, '-af', prima + f'aformat=sample_rates={sr}:channel_layouts=mono', '-f', 's16le', '-'], capture_output=True, check=True).stdout
    a = array.array('h'); a.frombytes(raw[:len(raw) // 2 * 2]); return a


def salto_campione(A, t0, t1):
    """(salto piu forte fra due campioni a 48 kHz, True se viene da un onda continua e non da un campione solo)"""
    i0, i1 = max(3, int(t0 * 48000)), min(len(A) - 3, int(t1 * 48000))
    if i1 <= i0: return 0.0, True
    k = max(range(i0, i1), key=lambda i: abs(A[i] - A[i - 1])); dk = A[k] - A[k - 1]
    # onda continua: i due campioni prima e i due dopo salgono (o scendono) nello stesso verso almeno a meta del salto piu forte
    onda = all((A[i] - A[i - 1]) * dk > 0 and abs(A[i] - A[i - 1]) >= abs(dk) / 2 for i in (k - 2, k - 1, k + 1, k + 2))
    return abs(dk) / 32768, onda


def isolamento(B, t0, t1, minimo):
    """(quante volte il colpo piu isolato supera il suono dei 5 ms prima e dopo, secondo). 31/12: il fruscio di una S forte fa salti da 0,25
    in su a ogni campione, un clic uno solo. B e la voce a 24 kHz (la frequenza delle prese: sopra 12 kHz non c e niente). Un filtro di
    predizione lineare (ordine 16, calcolato sul tratto stesso) toglie quello che la voce fa prevedere: la S si appiattisce, il clic resta
    intero, anche dentro la S. Il resto di ogni campione si confronta con il terzo quartile dei 5 ms prima e dopo (il lato piu forte), non
    con il massimo: una raffica di clic non si copre da sola. Sotto minimo un colpo non conta."""
    import math
    P, W, E = 16, 120, 10; i0, i1 = max(0, int((t0 - 0.01) * 24000)), min(len(B), int((t1 + 0.01) * 24000)); x = [v / 32768 for v in B[i0:i1]]; n = len(x)
    if n < 4 * W: return float('inf'), t0   # tratto troppo corto per misurarlo: vale la soglia del salto da sola
    h = [v * (0.5 - 0.5 * math.cos(2 * math.pi * i / (n - 1))) for i, v in enumerate(x)]
    r = [sum(a * b for a, b in zip(h, h[k:])) for k in range(P + 1)]; e = r[0] = r[0] * 1.0001 + 1e-9; c = [1.0]
    for i in range(1, P + 1):   # Levinson-Durbin
        k = -sum(c[j] * r[i - j] for j in range(i)) / e; z = c + [0.0]; c = [a + k * b for a, b in zip(z, z[::-1])]; e *= 1 - k * k
    y = [0.0] * P + [abs(sum(c[j] * x[i - j] for j in range(P + 1))) for i in range(P, n)]
    q = lambda v: sorted(v)[int(len(v) * 0.75)] / 1.15 if len(v) >= W // 2 else 0.0   # 1,15: terzo quartile di un fruscio di valore efficace 1
    meglio = (0.0, t0)
    for k in range(max(0, int(t0 * 24000) - i0), min(n, int(t1 * 24000) - i0)):
        if y[k] >= minimo: meglio = max(meglio, (y[k] / (max(q(y[max(0, k - W - E):max(0, k - E)]), q(y[k + E + 1:k + E + 1 + W])) + 1e-3), (i0 + k) / 24000))
    return meglio


def salto_presa(f, giu=0.0):
    """(dB del salto di campione sopra la soglia, secondo) all attacco di una presa sola, come nel mix (stessa finestra); 0 se non c e o se
    e il suono della voce. giu: quanto abbassare la soglia, come bordi.sporco."""
    import math
    p = 'atrim=0:0.2,asetpts=PTS-STARTPTS,adelay=200:all=1,apad=pad_dur=0.1,'; so = ATTACCO_SALTO * 10 ** (-giu / 20); sl, _ = salto_campione(campioni(f, 48000, p), 0.19, 0.26)
    if sl < so: return 0.0, 0.0
    iso, t = isolamento(campioni(f, 24000, p), 0.19, 0.26, so / 2)
    if iso >= SALTO_ISOLATO: return max(0.1, 20 * math.log10(sl / so)), t - 0.2
    # il tetto non scende con giu: una S pulita e forte sarebbe rifatta per niente; se livella la porta oltre, la ferma il mix e si ripara
    return (max(0.1, 20 * math.log10(sl / SALTO_TETTO)), t - 0.2) if sl >= SALTO_TETTO else (0.0, 0.0)


def mmss(t): return f'{int(t // 60)}:{t % 60:05.2f}'


VICINO_SCATTO, VICINO_PIATTO = 25.0, 0.22   # traguardo di audit (23/12): sopra questi valori la frase e da rifare, anche se passa


def piatto_frase(f):
    """Tratto piatto piu lungo (s) in una sola presa, con la stessa misura del controllo sulla voce intera: finestre con flatness
    da RUMORE_PIATTO in su e livello sopra quello della presa meno 20 dB. Per la scelta delle prese dei video lunghi (23/12)."""
    v = stats(f)
    liv = sorted(r.get('RMS_level', -120) for r in v if r.get('RMS_level', -120) > -60)
    voce = liv[int(len(liv) * 0.95)] if liv else -20
    run, peggiore = 0, 0
    for r in v + [{}]:
        if r.get('flatness', 0) >= RUMORE_PIATTO and r.get('RMS_level', -120) > voce - 20: run += 1
        else: peggiore = max(peggiore, run * FIN_V); run = 0
    return peggiore


def frase(T, t):
    """Numero (da 1) della frase che contiene il secondo t, 0 se cade fra due frasi."""
    for i, f in enumerate(T.get('frasi', [])):
        if f['start'] - 0.05 <= t <= f['start'] + f['dur'] + 0.05: return i + 1
    return 0


def main(d):
    T = json.load(open(os.path.join(d, 'tempi.json'))); fs = os.path.join(d, 'scatti.txt')
    if os.path.exists(fs): os.remove(fs)
    difetti, rotte = [], []   # rotte: la frase di ogni scatto, per la riparazione (30/12)
    # 1. rumore nella voce
    v = stats(os.path.join(d, 'voce-sola.wav'))
    liv = sorted(r.get('RMS_level', -120) for r in v if r.get('RMS_level', -120) > -60)
    voce = liv[int(len(liv) * 0.95)] if liv else -20
    run, da, peggiore, vicini = 0, 0, 0, []
    for i, r in enumerate(v + [{}]):
        if r.get('flatness', 0) >= RUMORE_PIATTO and r.get('RMS_level', -120) > voce - 20:
            if not run: da = i
            run += 1
        else:
            if run * FIN_V >= RUMORE_S: difetti.append(f'rumore nella voce a {mmss(da * FIN_V)} per {run * FIN_V:.2f} s')
            if run * FIN_V >= VICINO_PIATTO: vicini.append(f'piatto {run * FIN_V:.2f} s a {mmss(da * FIN_V)} (frase {frase(T, da * FIN_V)})')
            peggiore = max(peggiore, run * FIN_V); run = 0
    if os.environ.get('PROFILO'):   # solo per tarare: flatness e livello della voce in un intervallo, es. PROFILO=216:223
        a, b = (float(x) for x in os.environ['PROFILO'].split(':'))
        print('profilo:', ' '.join(f'{i * FIN_V:.2f}:{r.get("flatness", 0):.2f}/{r.get("RMS_level", -120):.0f}' for i, r in enumerate(v) if a <= i * FIN_V <= b), flush=True)
    print(f'voce: livello {voce:.1f} dBFS, tratto piatto piu lungo {peggiore:.2f} s (soglia {RUMORE_S})', flush=True)
    # 2. picchi improvvisi nella voce (alte frequenze); nel mix solo fondo scala, lo scarto si stampa per confronto
    def scarti(f):   # per ogni finestra: quanto supera, sopra 4 kHz, il massimo del mezzo secondo prima e dopo (None nel silenzio)
        h = stats(f, spettro=False, prima='highpass=f=4000:poles=2,highpass=f=4000:poles=2,')
        pk = [r.get('Peak_level', -120) for r in h]; w = int(0.5 / FIN); sc = []
        for i in range(len(pk)):
            intorno = pk[max(0, i - w):max(0, i - 1)] + pk[i + 2:i + w]
            sc.append(pk[i] - max(intorno) if intorno and pk[i] >= -70 else None)
        return sc
    def picchi(f):
        sc = scarti(f); ok = [e for e in sc if e is not None]
        return [(i * FIN, e) for i, e in enumerate(sc) if e is not None and e > PICCO_DB], (max(ok) if ok else 0)
    # 23/12 sera: i primi 60 ms di ogni frase non contano, l attacco dopo il silenzio non e uno scatto (frasi 1, 9 e 22 del tutorial:
    # tutti a 40 ms dall inizio). La fine invece conta: lo scatto vero del primo prototipo a 2:06.35 e a 30 ms dalla fine della frase 20
    # Solo se nei 100 ms prima c e silenzio vero (sotto ATTACCO_SILENZIO_DB): una frase attaccata alla precedente e una cucitura e conta.
    import math
    A, B = campioni(os.path.join(d, 'voce-sola.wav'), 48000), None
    def rms_db(t0, t1):
        b = A[max(0, int(t0 * 48000)):max(0, int(t1 * 48000))]
        return 20 * math.log10(max(math.sqrt(sum(x * x for x in b) / len(b)) / 32768, 1e-6)) if len(b) else -120.0
    frasi_t = T.get('frasi', [])
    bordi = [(f['start'] - 0.01, f['start'] + 0.06) for f in frasi_t if rms_db(f['start'] - 0.11, f['start'] - 0.01) < ATTACCO_SILENZIO_DB]
    fuori = lambda t: any(a <= t <= b for a, b in bordi)
    # al posto dello scatto pieno, nella finestra esclusa: niente click forte (oltre ATTACCO_SCATTO) e niente salto di campione
    r0 = scatti_blocchi(os.path.join(d, 'voce-sola.wav')); att_sc = att_sl = 0.0
    for a, b in bordi:
        sc = max([x for j, x in enumerate(r0[int(a / BLOCCO):int(b / BLOCCO) + 1]) if x is not None] or [0.0]); sl, onda = salto_campione(A, a, b)
        att_sc, att_sl = max(att_sc, sc), max(att_sl, sl)
        if sc >= ATTACCO_SCATTO: rotte.append(frase(T, a + 0.02)); difetti.append(f'click all attacco della frase {frase(T, a + 0.02)} a {mmss(a + 0.01)}: {sc:.1f} dB (soglia {ATTACCO_SCATTO:.0f})')
        # soglia alzata a ATTACCO_SALTO_ONDA (mai oltre) solo se lo scatto resta almeno 6 dB sotto ATTACCO_SCATTO e il salto e la voce che parte forte
        if ATTACCO_SALTO <= sl < ATTACCO_SALTO_ONDA and sc <= ATTACCO_SCATTO - 6 and onda:
            print(f'voce: soglia del salto alzata a {ATTACCO_SALTO_ONDA} sulla frase {frase(T, a + 0.02)} a {mmss(a + 0.01)}: salto {sl:.2f} da onda continua, scatto {sc:.1f} dB', flush=True)
        elif sl >= ATTACCO_SALTO:
            # 31/12: fermo solo se il salto esce dal suono attorno; in una frase nota va in rotte come gli altri scatti, e si ripara
            if B is None: B = campioni(os.path.join(d, 'voce-sola.wav'), 24000)
            iso, t = isolamento(B, a, b, ATTACCO_SALTO / 2)
            if iso < SALTO_ISOLATO and sl < SALTO_TETTO: print(f'voce: salto di campione {sl:.2f} all attacco della frase {frase(T, a + 0.02)} a {mmss(a + 0.01)}: suono della voce, {iso:.1f} volte i 5 ms vicini (clic da {SALTO_ISOLATO:.0f})', flush=True)
            else: rotte.append(frase(T, a + 0.02)); difetti.append(f'salto di campione all attacco della frase {frase(T, a + 0.02)} a {mmss(a + 0.01)}: {sl:.2f} del fondo scala (soglia {ATTACCO_SALTO}), {iso:.1f} volte i 5 ms vicini a {mmss(t)} (soglia {SALTO_ISOLATO:.0f}, o salto da {SALTO_TETTO})')
    print(f'voce: attacchi dopo un silenzio {len(bordi)} su {len(frasi_t)}, controllo leggero: scatto piu forte {att_sc:.1f} dB (soglia {ATTACCO_SCATTO:.0f}), salto di campione {att_sl:.2f} (soglia {ATTACCO_SALTO})', flush=True)
    pv, mxv = scatti_voce(os.path.join(d, 'voce-sola.wav'))
    pv = [(t, e) for t, e in pv if not fuori(t)]
    ultimo = -1
    for t, e in pv:
        if t - ultimo > 0.05: rotte.append(frase(T, t)); difetti.append(f'scatto nella voce a {mmss(t)}: {e:.1f} dB sui blocchi vicini (soglia {SCATTO_MAX:.0f})')
        ultimo = t
    m = stats(os.path.join(d, 'audio.wav'), spettro=False)
    pieno = sum(1 for r in m if r.get('Peak_level', -120) > -0.1)
    _, mxm = picchi(os.path.join(d, 'audio.wav'))
    if pieno: difetti.append(f'{pieno} finestre a fondo scala nel mix')
    r = scatti_blocchi(os.path.join(d, 'voce-sola.wav')); ultimo = -1
    for j, x in enumerate(r):
        if x is not None and x >= VICINO_SCATTO and not fuori(j * BLOCCO):
            if j * BLOCCO - ultimo > 0.05: vicini.append(f'scatto {x:.1f} dB a {mmss(j * BLOCCO)} (frase {frase(T, j * BLOCCO)})')
            ultimo = j * BLOCCO
    mxv = max([x for j, x in enumerate(r) if x is not None and not fuori(j * BLOCCO)] or [0.0])   # il piu forte fuori dai bordi delle frasi
    print(f'voce: scatto piu forte {mxv:.1f} dB (soglia {SCATTO_MAX:.0f}, misura dei reel)', flush=True)
    print(f'voce: vicino alla soglia (scatto da {VICINO_SCATTO:.0f} dB, piatto da {VICINO_PIATTO} s): {"; ".join(vicini[:20]) or "niente"}', flush=True)
    print(f'mix: finestre a fondo scala {pieno}, alte frequenze scarto massimo {mxm:.1f} dB (solo informativo: la musica ha i suoi colpi)', flush=True)
    # 3. letto musicale
    lf = os.path.join(d, 'letto.wav')
    if os.path.exists(lf):
        l = stats(lf, spettro=False); g = int(1.0 / FIN)
        rms = [sum(10 ** (r.get('RMS_level', -120) / 10) for r in l[i:i + g]) / g for i in range(0, len(l) - g, g)]
        import math
        db = [10 * math.log10(x + 1e-12) for x in rms]; sm, tm = 0, None
        # 25/12 (audit; i 17 brani della libreria superano tutti 6 dB nel giro a qualche allineamento, run 51712540501): un salto oltre
        # SALTO_DB e un difetto solo se il brano da solo (brano.wav, un giro, stesso guadagno) non ha lo stesso salto allo stesso punto
        # del giro, come per le cuciture; se il brano non si puo misurare li vale la regola di prima (KO sopra SALTO_DB), mai in silenzio
        cu = T.get('cuciture', []); X = T['musica'][0]['incrocio'] if T.get('musica') else 0; bs = os.path.join(d, 'brano.wav'); eb = None
        try:
            if os.path.exists(bs): eb = [10 ** (r.get('RMS_level', -120) / 10) for r in stats(bs, spettro=False)]
        except Exception as e_:
            print(f'musica: brano da solo non misurabile ({type(e_).__name__})', flush=True); eb = None
        def nel_brano(t):   # salto del brano da solo fra i due secondi attorno a t, allo stesso punto del giro (None se non misurabile)
            # 25/12: il piu alto fra gli allineamenti a +-ALLINEA finestre (+-43 ms). Il letto e il brano hanno le finestre da 1024
            # campioni spostate fino a mezza finestra: un colpo proprio sul confine fra i due secondi cadeva da parti diverse
            # (inspirational a 4:50.47: letto 6,58, brano allo stesso punto 4,94, allo stesso secondo pieno -32,6/-26,0 in tutti e due)
            if not eb: return None
            p = t - (cu[0] * sum(1 for c in cu if c <= t) if cu else 0); out = None
            for j in range(int(round(p / FIN)) - ALLINEA, int(round(p / FIN)) + ALLINEA + 1):
                u, v = eb[max(0, j - g):max(0, j)], eb[max(0, j):max(0, j + g)]
                if u and v: out = max(out or 0.0, abs(10 * math.log10(sum(v) / len(v) + 1e-12) - 10 * math.log10(sum(u) / len(u) + 1e-12)))
            return out
        for i in range(1, len(db)):
            t = i * g * FIN
            if t < 2 or t > T['dur'] - 6 or max(db[i], db[i - 1]) < -60: continue
            s = abs(db[i] - db[i - 1])
            if s > sm: sm, tm = s, t
            if s > SALTO_DB:
                sb_ = nel_brano(t)
                if sb_ is not None and s <= sb_ + 1: print(f'musica: salto del brano, non difetto: s {s:.2f}, brano {sb_:.2f} a {mmss(t)}', flush=True)
                else: difetti.append(f'salto nella musica a {mmss(t)}: {s:.1f} dB fra due secondi vicini')
        print(f'musica: salto massimo {sm:.1f} dB fra due secondi vicini (soglia {SALTO_DB}), brani {len(T.get("musica", []))}', flush=True)
        if tm is not None:   # 25/12 (audit: tre video lunghi di fila a 6,0 sulla soglia 6): da dove viene il salto massimo. Il letto fra due
            # cuciture e il brano con il suo guadagno, le rampe sotto le frasi e le dissolvenze (fuori dalla misura): lo stesso punto del
            # brano da solo (brano.wav, un giro) con lo stesso salto vuol dire il brano; vicino a una cucitura la cucitura; se no la rampa
            vic = min([abs(tm - c - X / 2) for c in cu] or [float('inf')]); sb = nel_brano(tm)
            dove = 'cucitura' if vic <= X / 2 + 1 else ('brano' if sb is not None and sb >= sm - 1 else 'rampa (non nel brano)')
            sbt = '-' if sb is None else f'{sb:.2f}'
            print(f'musica: salto massimo {sm:.2f} dB a {tm:.2f} s ({mmss(tm)}), nel brano da solo allo stesso punto {sbt} dB, '
                  f'cucitura piu vicina a {vic:.2f} s: {dove}', flush=True)
        bf = os.path.join(d, 'brano.wav')
        if T.get('cuciture') and not os.path.exists(bf): difetti.append('manca brano.wav: le cuciture del loop non si possono controllare')
        elif os.path.exists(bf):
            X = T['musica'][0]['incrocio'] if T.get('musica') else 0
            sb = [e for e in scatti_blocchi(bf) if e is not None]; mb = max(sb) if sb else 0
            sl = scatti_blocchi(lf); peggio = None; per = []
            for c in T.get('cuciture', []):
                zona = [e for e in sl[max(0, int((c - 0.15) / BLOCCO)):int((c + X + 0.15) / BLOCCO) + 1] if e is not None]
                e = max(zona) if zona else 0.0
                per.append(f'{mmss(c)} {e:.1f}')
                if peggio is None or e > peggio: peggio = e
                if e > mb + CUCITURA_DB: difetti.append(f'cucitura del loop a {mmss(c)}: scatto {e:.1f} dB, il brano da solo arriva a {mb:.1f}')
            def buchi(righe, da, a):   # tratti piu lunghi di BUCO_S sotto la media del brano di BUCO_DB: [(inizio, durata)]
                out, run = [], 0
                for i, r in enumerate(righe + [{}]):
                    t = i * FIN
                    if r and da <= t <= a and r.get('RMS_level', -120) < media - BUCO_DB: run += 1; continue
                    if run * FIN > BUCO_S: out.append(((i - run) * FIN, run * FIN))
                    run = 0
                return out
            b = stats(bf, spettro=False)
            import math
            media = 10 * math.log10(sum(10 ** (r.get('RMS_level', -120) / 10) for r in b) / max(1, len(b)) + 1e-12)
            propri = max([x for _, x in buchi(b, 0.5, len(b) * FIN - 0.5)] or [0])
            for t, x in buchi(l, 2, T['dur'] - 6):
                if x > propri + 0.1: difetti.append(f'buco nella musica a {mmss(t)}: {x:.2f} s sotto la media del brano di oltre {BUCO_DB:.0f} dB')
            print(f'musica: cuciture (scatto piu forte di ciascuna) {", ".join(per) or "nessuna"}; brano da solo {mb:.1f} dB, margine {CUCITURA_DB}; '
                  f'buco piu lungo del brano da solo {propri:.2f} s', flush=True)
    elif T.get('musica') and not os.environ.get('SENZA_LETTO'):   # solo il collaudo sul primo prototipo (senza letto.wav) lo salta
        difetti.append('manca letto.wav: il salto della musica non si puo controllare')
    if len(T.get('musica', [])) > T.get('brani_voluti', 1):
        difetti.append(f'{len(T["musica"])} brani nella musica, il copione ne vuole {T.get("brani_voluti", 1)}')
    for x in difetti[:20]: print('DIFETTO:', x, flush=True)
    if difetti and len(rotte) == len(difetti) and all(rotte):   # solo scatti dentro le frasi: chi chiama puo ripararle, se no si ferma
        open(fs, 'w').write(','.join(str(n) for n in sorted(set(rotte))))
        print(f'controllo del mix: {len(difetti)} difetti, solo scatti della voce nelle frasi {sorted(set(rotte))}', flush=True); sys.exit(1)
    if difetti:
        print(f'controllo del mix: {len(difetti)} difetti, il video si ferma qui (tratto piatto piu lungo nella voce {peggiore:.2f} s su {RUMORE_S})', flush=True); sys.exit(1)
    print(f'controllo del mix: nessun difetto (tratto piatto piu lungo nella voce {peggiore:.2f} s su {RUMORE_S})', flush=True)


def prova():
    """31/12: presa sintetica con 40 ms di quiete e una S (fruscio attorno a 6 kHz) che parte forte: da sola passa, con un clic vero no,
    dentro il suono, prima, sul taglio a 40 ms o in raffica."""
    import array, math, random, tempfile, wave
    g = random.Random(7); n = 9600; q = 960; f = os.path.join(tempfile.mkdtemp(), 'p.wav')
    def risuona(x, hz, r):   # un polo doppio: la forma del suono
        y, a, b = [], 0.0, 0.0; c = 2 * r * math.cos(2 * math.pi * hz / 24000)
        for v in x: a, b = v + c * a - r * r * b, a; y.append(a)
        return y
    def misura(x):
        w = wave.open(f, 'wb'); w.setnchannels(1); w.setsampwidth(2); w.setframerate(24000)
        w.writeframes(array.array('h', [int(max(-1, min(1, v)) * 32767) for v in x]).tobytes()); w.close()
        return salto_campione(campioni(f, 48000), 0.0, 0.06)[0], salto_presa(f)
    def porta(x, s):   # la presa con il salto piu forte dell attacco a s
        x = [v * min(1, max(0, k - q) / 360) for k, v in enumerate(x)]; m = max(abs(v) for v in x); x = [v / m * 0.5 for v in x]; k = s / misura(x)[0]; return [v * k + g.gauss(0, 0.0005) for v in x]
    esse = porta(risuona([g.gauss(0, 1) for _ in range(n)], 6000, 0.9), 0.33)
    for nome, x in (('S', esse),):
        sl, r = misura(x); print(f'prova del salto: {nome} forte, salto {sl:.2f}, {"passa" if r[0] == 0 else "FERMATA"}', flush=True); assert sl >= ATTACCO_SALTO and r[0] == 0, (nome, sl, r)
        for dove, k in (('nel suono', q + 400), ('10 ms prima', q - 240), ('a 40 ms', q)):
            for tipo in ('scalino', 'campione solo', 'campione vecchio del taglio', 'raffica'):
                for A in (0.4, 0.6, 0.9):
                    y = list(x)
                    if tipo == 'scalino': y[k:] = [v + A * math.exp(-j / 50) for j, v in enumerate(y[k:])]
                    if tipo == 'campione solo': y[k] += A
                    if tipo == 'campione vecchio del taglio': y[k] -= A / 2; y[k + 1] += A / 2
                    if tipo == 'raffica':
                        for j in range(0, 100, 20): y[k + j] += A
                    sl, r = misura(y); ok = r[0] > 0 and abs(r[1] - k / 24000) < 0.005
                    if not ok: print(f'prova del salto: {nome}, {tipo} da {A} {dove}: salto {sl:.2f}, NON PRESO {r}', flush=True)
                    assert ok or (dove == 'nel suono' and (A < 0.6 or tipo == 'campione vecchio del taglio')), (nome, dove, tipo, A)   # coperto dal suono; quello del taglio nasce nel quieto
    for s, fermo in ((0.65, False), (0.85, True)):   # fruscio pulito sotto e sopra SALTO_TETTO: decide solo il salto
        x = porta(risuona([g.gauss(0, 1) for _ in range(n)], 8000, 0.9), s); sl, r = misura(x); iso, _ = isolamento(campioni(f, 24000), 0.0, 0.06, 0.125)
        print(f'prova del salto: fruscio pulito, salto {sl:.2f}, {iso:.1f} volte i vicini, {"fermato dal tetto" if r[0] else "passa"}', flush=True); assert iso < SALTO_ISOLATO and (r[0] > 0) == fermo == (sl >= SALTO_TETTO), (sl, iso, r)
    print('prova del salto di campione: ok', flush=True)


if __name__ == '__main__':
    if sys.argv[1:] == ['--prova']: prova(); sys.exit(0)
    main(sys.argv[1])
