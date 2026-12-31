"""Impulso ai bordi della presa (26/12, Orchestratore; primo video lungo: in 26 frasi su 59 a 40 ms dalla fine). TAGLIO di voce.py
(silenceremove, start_silence=0.04) a 40 ms dal bordo infila un campione vecchio e ripete quello prima (causa trovata da reel-linkedin):
l onda salta, in testa e in coda, e il passaggio a 48 kHz allarga il colpo. impulsi() lo misura, ricuci() lo toglie con due dissolvenze brevissime attorno al salto: stessa durata, e
fuori da quei pochi ms i campioni restano quelli di prima.
  python tutorial/bordi.py --ricuci cartella 11,15   (30/12: ricuce le prese indicate; uscita 3 se nessuna cambia)
  python tutorial/bordi.py --prova        python tutorial/bordi.py cartella_delle_prese   (solo misura: numeri di frase e dB)"""
import sys, os, glob
import numpy as np
BORDO, INTORNO, GIUNTA = 0.040, 0.006, 0.0004   # dove TAGLIO lascia il salto; quanto si guarda attorno; tolleranza sulla giunta (prese vere: 39,96-40,04 ms)
LIVELLA = 5.0                                   # dB: il guadagno massimo di audio.livella (LIVELLA_MAX)
EMERGE = 6.0                                    # dB sopra i 20 ms vicini: sotto, il salto e coperto dalla voce e non si tocca
CODA, TESTA_PRIMA, TESTA_DOPO = 0.005, 0.003, 0.002   # dissolvenze: in testa 2 ms sulla voce, per non toccare l attacco


def alte(x, sr):
    from scipy.signal import butter, sosfilt
    return np.abs(sosfilt(butter(4, 6000, 'hp', fs=sr, output='sos'), x))


def punto(h, sr, fine):
    """Campione del colpo piu forte sopra 6 kHz attorno a BORDO secondi dall inizio o dalla fine."""
    c = len(h) - int(BORDO * sr) if fine else int(BORDO * sr); d = int(INTORNO * sr); a = max(0, c - d)
    return a + int(np.argmax(h[a:c + d]))


def isolato(h, sr, k):
    """dB del colpo in k sopra il piu forte dei 20 ms prima e dopo, esclusi i 2-3 ms attorno (pavimento -80 dBFS), e il suo picco in dBFS."""
    q = lambda a, b: float(h[max(0, k + int(a * sr)):max(1, k + int(b * sr))].max(initial=0.0)); db = lambda v: 20 * np.log10(max(v, 1e-9))
    p = db(q(-0.001, 0.0015)); return p - max(db(q(-0.020, -0.002)), db(q(0.003, 0.020)), -80.0), p


def impulsi(x, sr):
    """{'testa': (dB, picco), 'coda': (dB, picco)}"""
    h = alte(x, sr); return {n: isolato(h, sr, punto(h, sr, n == 'coda')) for n in ('testa', 'coda')}


def salto(x, sr, fine):
    """Campione del salto: la derivata seconda piu forte entro GIUNTA da BORDO (piu lontano sarebbe l attacco vero della voce)."""
    c = len(x) - int(BORDO * sr) if fine else int(BORDO * sr); d = int(GIUNTA * sr) + 1; a = max(2, c - d); y = x[a - 2:c + d]
    return a + int(np.argmax(np.abs(y[2:] - 2 * y[1:-1] + y[:-2])))


def ricuci(x, sr, lati=None):
    """(presa ricucita, bordi toccati). lati: solo quei bordi, senza guardare EMERGE"""
    y = x.copy(); im = impulsi(x, sr); fatti = lati or [n for n in ('testa', 'coda') if im[n][0] > EMERGE]; giu = lambda n: np.cos(np.linspace(0, np.pi / 2, n)); su = lambda n: np.sin(np.linspace(0, np.pi / 2, n))
    for n in fatti:
        fine = n == 'coda'; k = salto(x, sr, fine); a, b = int((CODA if fine else TESTA_PRIMA) * sr), int((CODA if fine else TESTA_DOPO) * sr)
        y[k - a:k] *= giu(a); y[k:k + b] *= su(b)
    return y, fatti


def sporco(m, giu=0.0):
    """dB oltre il limite della presa (0 = pulita)"""
    import controllo_mix as CM
    return max(0.0, m['corpo'][0] - (CM.SCATTO_PRESA - giu), m['attacco'][0] - (CM.ATTACCO_PRESA - giu), m['salto'][0])


def misura(f, giu=0.0):
    """scatti_presa piu il salto di campione all attacco (31/12), gia in dB oltre la sua soglia. La soglia del solo salto scende
    sempre di almeno LIVELLA: audio.livella puo alzare la frase dopo la scelta della presa. Le 5 volte sul suono vicino restano"""
    import controllo_mix as CM
    return dict(CM.scatti_presa(f), salto=CM.salto_presa(f, max(giu, LIVELLA)))


def pulita(f, giu=0.0):
    """30/12: scatto della presa f con la misura del mix (controllo_mix.scatti_presa). Entro il limite il file resta identico; oltre,
    se lo scatto sta sul salto di TAGLIO a 40 ms dal bordo si ricuce li, e la presa nuova resta solo se la misura scende. Torna (dB oltre il
    limite che restano, scatto piu forte, riga per il log o None, cambiata). giu: quanto abbassare il limite (la livella puo alzare la voce)."""
    import controllo_mix as CM, soundfile as sf
    m = misura(f, giu); s = prima = sporco(m, giu); alto = lambda q: max(q['corpo'][0], q['attacco'][0]); dice = lambda q: f'{q["corpo"][0]:.1f} dB (attacco {q["attacco"][0]:.1f}' + (f', salto di campione {q["salto"][0]:.1f} dB oltre il limite' if q['salto'][0] else '') + ')'; a0 = dice(m); fatti = []
    for _ in range(2):   # al massimo i due bordi
        if s <= 0: break
        x, sr = sf.read(f, dtype='int16'); lati = []
        if x.ndim > 1: break
        for k, lim in (('corpo', CM.SCATTO_PRESA), ('attacco', CM.ATTACCO_PRESA)):
            v, t = m[k]
            if v > lim - giu: lati += [n for n, c in (('testa', BORDO), ('coda', len(x) / sr - BORDO)) if abs(t - c) <= 0.005]
        if m['salto'][0] > 0 and abs(m['salto'][1] - BORDO) <= 0.005: lati.append('testa')
        lati = [n for n in dict.fromkeys(lati) if n not in fatti]
        if not lati: break
        y = x / 32768; z, _q = ricuci(y, sr, lati); d = z != y; w = x.copy(); w[d] = np.round(z[d] * 32768)   # fuori dalle dissolvenze: gli stessi campioni
        sf.write(f + '.r.wav', w, sr, subtype='PCM_16'); m2 = misura(f + '.r.wav', giu); s2 = sporco(m2, giu)
        if s2 >= s: os.remove(f + '.r.wav'); break
        os.replace(f + '.r.wav', f); m, s = m2, s2; fatti += lati
    return s, alto(m), None if prima <= 0 else f'scatto {a0} con la misura del mix' + (f', ricucito {" e ".join(fatti)} a 40 ms dal bordo: {dice(m)}' if fatti else ', non sui bordi del taglio' if s > 0 else ''), bool(fatti)


def prova():
    """Suono che attacca e si spegne piano, passato nel TAGLIO di voce.py del 26/12: il salto c e, ricucito sparisce, il resto non cambia."""
    import subprocess, tempfile, soundfile as sf
    taglio = 'silenceremove=start_periods=1:start_threshold=-45dB:start_silence=0.04'   # TAGLIO di voce.py del 26/12, fisso: la prova regge anche quando li si corregge
    sr = 24000; t = np.arange(2 * sr) / sr; a = np.where(t < 0.3, 0, np.where(t < 1.2, 0.3, 0.3 * np.exp(-(t - 1.2) * 12)))
    x = a * np.sin(2 * np.pi * 130 * t) + np.random.default_rng(1).uniform(-1, 1, len(t)) * 0.0006; d = tempfile.mkdtemp()
    sf.write(f'{d}/a.wav', x, sr, subtype='FLOAT')
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', f'{d}/a.wav', '-af', f'{taglio},areverse,{taglio},areverse', '-c:a', 'pcm_f32le', f'{d}/b.wav'], check=True)
    y, _ = sf.read(f'{d}/b.wav'); k = salto(y, sr, True); assert abs(len(y) - k - 0.04 * sr) < 0.002 * sr, (len(y), k)
    z, fatti = ricuci(y, sr); assert fatti == ['testa', 'coda'], fatti; p, q = impulsi(y, sr), impulsi(z, sr); print('prova dei bordi: prima', {n: round(float(v[0]), 1) for n, v in p.items()}, 'dopo', {n: round(float(v[0]), 1) for n, v in q.items()}, flush=True)
    assert len(z) == len(y) and q['coda'][0] < p['coda'][0] - 6 and q['coda'][1] < p['coda'][1]
    # 30/12: la stessa presa con la misura del mix: oltre il limite prima, dentro dopo, stessa durata; una pulita resta identica al byte
    for gu in np.arange(2.0, 40.0, 2.0):   # il salto piu piccolo che passa il limite, come in una presa vera
        q_ = np.clip(y * 1.0, -0.99, 0.99); k_ = salto(q_, sr, True); q_[k_] += 10 ** (-(42 - gu) / 20); sf.write(f'{d}/c.wav', q_, sr, subtype='PCM_16')
        import controllo_mix as CM
        if sporco(misura(f'{d}/c.wav')) > 1: break
    # 31/12: salto da circa 0,18 all attacco, sotto la soglia del mix ma non dopo i 5 dB di livella: la scelta della presa lo vede; un fruscio con lo stesso salto no
    import audio; assert LIVELLA == audio.LIVELLA_MAX
    r_ = np.random.default_rng(3); fr = r_.uniform(-1, 1, sr) * 0.16 * np.clip((np.arange(sr) - 960) / 360, 0, 1) + r_.uniform(-1, 1, sr) * 0.0005; cl = fr * 0.1; cl[960:1100] += 0.36 * np.exp(-np.arange(140) / 50); v_ = []
    for q_ in (fr, cl): sf.write(f'{d}/s.wav', q_, sr, subtype='PCM_16'); v_.append((CM.salto_campione(CM.campioni(f'{d}/s.wav', 48000), 0, 0.06)[0], CM.salto_presa(f'{d}/s.wav')[0], misura(f'{d}/s.wav')['salto'][0]))
    print('prova dei bordi: salto, oltre la soglia del mix, oltre quella della presa:', 'fruscio', np.round(v_[0], 2), 'clic', np.round(v_[1], 2), flush=True)
    assert all(0.1406 < v[0] < 0.25 and v[1] == 0 for v in v_) and v_[0][2] == 0 and v_[1][2] > 0, v_
    n0 = os.path.getsize(f'{d}/c.wav'); s, alto, riga, c = pulita(f'{d}/c.wav'); print('prova dei bordi:', riga, flush=True); assert s == 0 and c and os.path.getsize(f'{d}/c.wav') == n0, (s, alto, riga)
    b0 = open(f'{d}/c.wav', 'rb').read(); assert pulita(f'{d}/c.wav')[2:] == (None, False) and open(f'{d}/c.wav', 'rb').read() == b0
    q_ = np.array(sf.read(f'{d}/c.wav')[0]); q_[len(q_) // 2:len(q_) // 2 + 2] = 0.9; q_[len(q_) // 2 - 400:len(q_) // 2] = q_[len(q_) // 2 + 2:len(q_) // 2 + 402] = 0   # click a meta: non e un bordo, non si tocca e resta sporca
    sf.write(f'{d}/e.wav', q_, sr, subtype='PCM_16'); s, alto, riga, c = pulita(f'{d}/e.wav'); assert s > 0 and not c, (s, alto, riga)
    f = np.flatnonzero(z != y); m = f[f > len(y) // 2]; assert (m[-1] - m[0]) / sr <= 0.0101 and np.ptp(f[f < len(y) // 2]) / sr <= 0.0051


if __name__ == '__main__':
    if sys.argv[1:] == ['--prova']: prova(); sys.exit(0)
    if sys.argv[1:2] == ['--ricuci']:
        cambiate = 0
        for n in sys.argv[3].split(','):
            s, _, riga, c = pulita(os.path.join(sys.argv[2], f'f-{int(n) - 1}.wav'), 5.0); cambiate += c   # 5: il guadagno massimo di audio.livella
            print(f'frase {n}: ' + (riga or 'scatto non trovato nella presa'), flush=True)
        sys.exit(0 if cambiate else 3)
    import soundfile as sf
    r = {}
    for f in glob.glob(os.path.join(sys.argv[1], 'f-*.wav')):
        x, sr = sf.read(f, dtype='float64'); r[int(os.path.basename(f)[2:-4]) + 1] = impulsi(x.mean(axis=1) if x.ndim > 1 else x, sr)
    for n in ('testa', 'coda'):
        v = {k: r[k][n][0] for k in sorted(r)}; print(f'bordi delle prese, {n}: impulso isolato di almeno 20 dB in {sum(x >= 20 for x in v.values())} frasi su {len(v)}; massimo {max(v.values()):.1f} dB (frase {max(v, key=v.get)})', flush=True)
