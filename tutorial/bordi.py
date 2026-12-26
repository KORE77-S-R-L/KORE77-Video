"""Impulso ai bordi della presa (26/12, Orchestratore; primo video lungo: in 26 frasi su 59 a 40 ms dalla fine). TAGLIO di voce.py
(silenceremove, start_silence=0.04) a 40 ms dal bordo infila un campione vecchio e ripete quello prima (causa trovata da reel-linkedin):
l onda salta, in testa e in coda, e il passaggio a 48 kHz allarga il colpo. impulsi() lo misura, ricuci() lo toglie con due dissolvenze brevissime attorno al salto: stessa durata, e
fuori da quei pochi ms i campioni restano quelli di prima.
  python tutorial/bordi.py --prova        python tutorial/bordi.py cartella_delle_prese   (solo misura: numeri di frase e dB)"""
import sys, os, glob
import numpy as np
BORDO, INTORNO, GIUNTA = 0.040, 0.006, 0.0004   # dove TAGLIO lascia il salto; quanto si guarda attorno; tolleranza sulla giunta (prese vere: 39,96-40,04 ms)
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


def ricuci(x, sr):
    """(presa ricucita, bordi toccati)"""
    y = x.copy(); im = impulsi(x, sr); fatti = [n for n in ('testa', 'coda') if im[n][0] > EMERGE]; giu = lambda n: np.cos(np.linspace(0, np.pi / 2, n)); su = lambda n: np.sin(np.linspace(0, np.pi / 2, n))
    for n in fatti:
        fine = n == 'coda'; k = salto(x, sr, fine); a, b = int((CODA if fine else TESTA_PRIMA) * sr), int((CODA if fine else TESTA_DOPO) * sr)
        y[k - a:k] *= giu(a); y[k:k + b] *= su(b)
    return y, fatti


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
    f = np.flatnonzero(z != y); m = f[f > len(y) // 2]; assert (m[-1] - m[0]) / sr <= 0.0101 and np.ptp(f[f < len(y) // 2]) / sr <= 0.0051


if __name__ == '__main__':
    if sys.argv[1:] == ['--prova']: prova(); sys.exit(0)
    import soundfile as sf
    r = {}
    for f in glob.glob(os.path.join(sys.argv[1], 'f-*.wav')):
        x, sr = sf.read(f, dtype='float64'); r[int(os.path.basename(f)[2:-4]) + 1] = impulsi(x.mean(axis=1) if x.ndim > 1 else x, sr)
    for n in ('testa', 'coda'):
        v = {k: r[k][n][0] for k in sorted(r)}; print(f'bordi delle prese, {n}: impulso isolato di almeno 20 dB in {sum(x >= 20 for x in v.values())} frasi su {len(v)}; massimo {max(v.values()):.1f} dB (frase {max(v, key=v.get)})', flush=True)
