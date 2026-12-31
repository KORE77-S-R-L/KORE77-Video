"""Labbra e voce vanno insieme? Il volume da solo non lo dice: su riprese vere, a tempo per forza, dà ritardi a caso fra -3 e +6 fotogrammi (31/12).
Qui la voce prevede la bocca (apertura, mandibola, larghezza, labbra in fuori) con una regressione imparata da riprese vere, e si cerca il ritardo
in cui la previsione somiglia di più alla bocca vista. Se nessun ritardo spicca la misura dice che non lo sa: non sposta e non promuove.
I numeri imparati vengono da voce e volto veri: stanno solo in riferimenti.json dentro l'aspetto cifrato, mai nel repository, mai su Kaggle o Colab.
   python avatar/labbra.py impara <modelli> <uscita.json> <ripresa.mp4>...     sul PC, con riprese verticali o quadrate dove il volto parla sempre
Formati: pt = punti del volto (fotogrammi, 478, 2) in pixel, bs = elenco di espressioni di MediaPipe, voce = float32 mono a 16 kHz, 25 fotogrammi al secondo."""
import numpy as np
SEGNI, BANDE, VICINI, LARGO = ('apertura', 'mandibola', 'larghezza', 'fuori'), 20, 2, 14   # LARGO: ritardi provati, in fotogrammi
def piano(x): return x - np.convolve(np.pad(x, 12, 'edge'), np.ones(25) / 25, 'valid')
def bocca(pt, bs):
    d = lambda a, b: np.hypot(*(pt[:, a] - pt[:, b]).T); fw = d(454, 234); e = lambda k: np.array([b[k] for b in bs], float)
    return np.stack([piano(x) for x in ((d(13, 14) + d(82, 87) + d(312, 317)) / 3 / fw, e('jawOpen'), d(61, 291) / fw, e('mouthPucker'))], 1)
def suono(voce):
    """Energia in 20 bande, una riga per fotogramma, con i due fotogrammi vicini da ogni parte."""
    n = len(voce) // 640; f = np.fft.rfftfreq(1024, 1 / 16000); m = lambda x: 2595 * np.log10(1 + x / 700); c = 700 * (10 ** (np.linspace(m(80), m(6000), BANDE + 2) / 2595) - 1)
    B = np.array([np.clip(np.minimum((f - c[i]) / (c[i + 1] - c[i]), (c[i + 2] - f) / (c[i + 2] - c[i + 1])), 0, None) for i in range(BANDE)]); a = np.pad(voce, (80, 800)); w = np.hanning(800)
    L = np.log(np.array([np.abs(np.fft.rfft(a[i * 640:i * 640 + 800] * w, 1024)) ** 2 for i in range(n)]) @ B.T + 1e-9); L = np.apply_along_axis(piano, 0, np.maximum(L, L.max() - 9))
    return np.hstack([np.roll(L, k, 0) for k in range(-VICINI, VICINI + 1)])
def impara(coppie, forza=2000.):
    """coppie: [(bocca, suono)] di riprese vere. Regressione con freno, tutto in numeri semplici."""
    X = np.vstack([s[:min(len(b), len(s))] for b, s in coppie]); Y = np.vstack([(b / b.std(0))[:min(len(b), len(s))] for b, s in coppie]); mu, sd = X.mean(0), X.std(0) + 1e-3; X = (X - mu) / sd
    W = np.linalg.solve(X.T @ X + forza * np.eye(X.shape[1]), X.T @ Y); r = lambda x: np.round(x, 5).tolist(); return dict(v=1, media=r(mu), scarto=r(sd), pesi=r(W))
def valido(l): return isinstance(l, dict) and l.get('v') == 1 and np.shape(l.get('pesi')) == (BANDE * (2 * VICINI + 1), len(SEGNI)) and len(l.get('media', [])) == len(l.get('scarto', [])) == BANDE * (2 * VICINI + 1)
def confronta(b, s, l):
    """Ritardo in fotogrammi (positivo: labbra in ritardo sulla voce), somiglianza a quel ritardo e distacco dal migliore degli altri ritardi, lontano da lì."""
    n = min(len(b), len(s))
    if n < 4 * LARGO: return dict(ritardo=0, sincronia=0., distacco=0.)
    b, y = b[:n], (s[:n] - np.array(l['media'])) / np.array(l['scarto']) @ np.array(l['pesi']); c = lambda x, z: float(np.nan_to_num(np.corrcoef(x, z)[0, 1])) if x.std() > 1e-9 and z.std() > 1e-9 else 0.
    C = np.array([np.mean([c(b[max(0, k):n + min(0, k), i], y[max(0, -k):n - max(0, k), i]) for i in range(len(SEGNI))]) for k in range(-LARGO, LARGO + 1)])
    q = int(C.argmax()); lontani = np.delete(C, range(max(0, q - 3), min(len(C), q + 4))); return dict(ritardo=q - LARGO, sincronia=round(float(C[q]), 2), distacco=round(float(C[q] - lontani.max()), 2))
def principale(modelli, uscita, *riprese):
    import json, os, subprocess as sp, tempfile, misura as M
    k = []
    for f in riprese:
        t = float(sp.run(['ffprobe', '-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', f], capture_output=True, check=True).stdout)
        for i in range(5, int(t) - 11, 9):   # 9 secondi alla volta, come una clip
            with tempfile.TemporaryDirectory() as d:
                x = os.path.join(d, 'x.mkv'); sp.run(['ffmpeg', '-nostdin', '-v', 'error', '-y', '-ss', str(i), '-t', '9', '-i', f, '-vf', 'scale=432:-2,fps=25', '-c:v', 'libx264', '-crf', '12', '-preset', 'ultrafast', '-c:a', 'pcm_s16le', x], check=True); F = M.leggi(x); pt, bs, visti = M.punti(F, modelli)
                if visti < .98 * len(F): print('saltato', i); continue
                s = suono(M.ascolta(x, 0)); k.append((bocca(pt, bs), s))
    assert sum(len(b) for b, _ in k) >= 1500, 'serve almeno un minuto di parlato'; json.dump(impara(k), open(uscita, 'w')); print('imparato da', len(k), 'pezzi')
if __name__ == '__main__': import sys; assert sys.argv[1:2] == ['impara']; principale(*sys.argv[2:])
