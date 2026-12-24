"""Scatti nati dopo le tracce (24/12, Orchestratore: Dino ha sentito "qualche click strano" nel tutorial A con le prese tutte sotto
il tetto). La voce montata e il letto musicale li controlla gia controllo_mix.py (job audio); qui si guarda cio che viene dopo, su
tutta la durata e quindi anche sulle giunture, con la STESSA misura di voce.py scatto() (blocchi di 2 ms, picco oltre 6 kHz contro
il piu forte dei blocchi da 4 a 8 ms prima e dopo, tetto V.SCATTO_MAX):
  - il mix (audio.wav: voce e musica sommate, volume finale): scatto oltre il tetto dove ne la voce sola ne la musica sola (allo
    stesso livello, +-VICINI blocchi) arrivano a tetto - MARGINE_DB. Un attacco di consonante o un colpo del brano stanno gia
    nelle tracce e non contano; il ricampionamento di loudnorm alza di circa 6 dB gli spigoli gia presenti (collaudo 51534507246,
    toni sintetici dell esempio), per questo il confronto e con il tetto e non con il valore della traccia. 24/12: regola rimessa
    (revert di 6952699, audit): lo scatto a 3:16.60 dell esempio (30,2 dB nel collaudo 51557761053) e nato davvero nel mix, circa
    20 dB sopra le tracce; nei KO si stampa il valore delle tracce in quel punto;
  - la codifica (audio del video contro audio.wav): scatto oltre il tetto e oltre MARGINE_DB sopra il mix nello stesso punto.
Nel log solo tempi e numeri.
  python tutorial/scatti_mix.py mix/ video.mp4        python tutorial/scatti_mix.py --prova"""
import sys, os, subprocess
import numpy as np, soundfile as sf
sys.path.insert(0, 'video'); import voce as V

MARGINE_DB, VICINI, SR = 6.0, 5, 48000


def leggi(p):
    """Audio mono a 48 kHz (anche da un mp4)."""
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', p, '-vn', '-ac', '1', '-ar', str(SR), '-c:a', 'pcm_f32le', '/tmp/sx.wav'], check=True)
    x, _ = sf.read('/tmp/sx.wav', dtype='float32'); os.remove('/tmp/sx.wav'); return x


def curva(x):
    """r di voce.py scatto() per ogni blocco (stessa formula, senza il ciclo): -inf nei primi e negli ultimi 30 blocchi."""
    from scipy.signal import butter, sosfilt
    w = SR // 500; h = np.abs(sosfilt(butter(4, 6000, 'hp', fs=SR, output='sos'), x)); n = len(h) // w
    r = np.full(n, -np.inf)
    if n < 70: return r
    P = h[:n * w].reshape(n, w).max(axis=1); Q = np.sqrt((h[:n * w].reshape(n, w) ** 2).mean(axis=1)) + 1e-6
    j = np.arange(30, n - 30)
    lato = np.max(np.stack([Q[j - 4], Q[j - 3], Q[j - 2], Q[j + 2], Q[j + 3], Q[j + 4]]), axis=0)
    r[30:n - 30] = 20 * np.log10(np.maximum(P[30:n - 30], 1e-12) / lato); return r


def vicino(r, n):
    """Massimo di r entro +-VICINI blocchi, lungo n (le tracce possono differire di qualche blocco in coda)."""
    r = np.concatenate([r[:n], np.full(max(0, n - len(r)), -np.inf)])
    return np.max(np.stack([np.roll(r, k) for k in range(-VICINI, VICINI + 1)]), axis=0)


def elenco(k, r, dove, rif=None):
    out, ultimo = [], -1.0
    for j in k:
        t = j / 500
        if t - ultimo > 0.05: out.append((t, float(r[j]), dove, float(rif[j]) if rif is not None and j < len(rif) else float('nan')))
        ultimo = t
    return out


def scatti(video, mix, voce, musica):
    """Scatti nati nel mix o nella codifica: [(secondi, dB, 'mix' o 'codifica')], e lo scatto piu forte del video."""
    # tracce allo stesso livello del mix (il piano di 1e-6 di scatto() fa salire r col volume): mix = a voce + b musica, minimi quadrati
    L_ = min(len(mix), len(voce), len(musica)); A = np.stack([voce[:L_], musica[:L_]], axis=1).astype(np.float64)
    a, b = np.linalg.lstsq(A, mix[:L_].astype(np.float64), rcond=None)[0]
    ra = curva(mix); n = len(ra); rt = np.maximum(vicino(curva(voce * np.float32(abs(a))), n), vicino(curva(musica * np.float32(abs(b))), n))
    nel_mix = elenco(np.where((ra > V.SCATTO_MAX) & (rt < V.SCATTO_MAX - MARGINE_DB))[0], ra, 'mix', rt)
    rx = curva(video); m = len(rx); ram = vicino(ra, m)
    nella_cod = elenco(np.where((rx > V.SCATTO_MAX) & (rx > ram + MARGINE_DB))[0], rx, 'codifica', ram)
    fin = rx[np.isfinite(rx)]
    if not len(fin): return sorted(nel_mix + nella_cod), 0.0, None
    # dove sta lo scatto piu forte del video e quanto valgono li il mix e le tracce allo stesso livello (24/12, audit: 47,6 dB nel video
    # lungo 51541037304 con 0 scatti nati nel mix e nella codifica: senza il tempo non si poteva ascoltare)
    jm = int(np.argmax(np.where(np.isfinite(rx), rx, -np.inf)))
    forte = (jm / 500, float(rx[jm]), float(ram[jm]), float(vicino(rt, m)[jm]))   # rt: la piu forte delle due tracce allo stesso livello
    return sorted(nel_mix + nella_cod), float(fin.max()), forte


def controlla(mix_d, video):
    s, mx, fo = scatti(leggi(video), leggi(os.path.join(mix_d, 'audio.wav')), leggi(os.path.join(mix_d, 'voce-sola.wav')), leggi(os.path.join(mix_d, 'musica.wav')))
    dove = f' a {int(fo[0] // 60)}:{fo[0] % 60:05.2f} (mix li {fo[2]:.1f}, tracce allo stesso livello {fo[3]:.1f})' if fo else ''
    print(f'scatti del video finito: piu forte {mx:.1f} dB{dove}; nati nel mix {sum(x[2] == "mix" for x in s)}, nella codifica '
          f'{sum(x[2] == "codifica" for x in s)} (tetto {V.SCATTO_MAX:.0f}, margine {MARGINE_DB:.0f} dB)', flush=True)
    return [f'scatto nel video a {int(t // 60)}:{t % 60:05.2f}: {x:.1f} dB, nato nel{"la" if d == "codifica" else ""} {d} '
            f'({"mix" if d == "codifica" else "tracce"} {r:.1f} dB)' for t, x, d, r in s]


def prova():
    """Voce e musica sintetiche pulite, mix e video piu forti delle tracce: nessuno scatto. Poi un click di 2 ms dentro una frase e uno
    su una giuntura (fine di una frase), prima nel mix e poi solo nel video: tutti colti al tempo giusto. Infine curva() uguale a
    voce.py scatto() sullo stesso file."""
    t = np.arange(int(6 * SR)) / SR
    inv = np.clip(np.minimum(t / 0.05, (6 - t) / 0.05), 0, 1)
    frase = lambda a, b: np.clip(np.minimum((t - a) / 0.02, (b - t) / 0.02), 0, 1)   # frasi con 20 ms di attacco e di coda: giunture pulite
    voce = (0.2 * np.sin(2 * np.pi * 180 * t) * (0.6 + 0.4 * np.sin(2 * np.pi * 3 * t)) * (frase(0.5, 2.5) + frase(3.0, 5.5))).astype(np.float32)
    musica = (0.05 * np.sin(2 * np.pi * 220 * t) * inv).astype(np.float32)
    mix = (voce + musica) * np.float32(3.2)   # volume finale
    s, _, fo = scatti(mix, mix, voce, musica); assert s == [], f'mix pulito con scatti: {s}'
    clic = 0.5 * np.sign(np.sin(np.arange(96) * 1.7)).astype(np.float32)
    for dove, nome in ((1.5, 'dentro una frase'), (2.5, 'sulla giuntura')):
        a = int(dove * SR)
        m2 = mix.copy(); m2[a:a + 96] += clic
        for vid, mx_, dove_d in ((m2, m2, 'mix'), (m2, mix, 'codifica')):
            s, mx, fo = scatti(vid, mx_, voce, musica)
            assert abs(fo[0] - dove) < 0.01 and abs(fo[1] - mx) < 1e-9, f'scatto piu forte non al tempo del click: {fo}'   # 24/12: il tempo nel log
            assert len(s) == 1 and abs(s[0][0] - dove) < 0.01 and s[0][2] == dove_d, f'click {nome} ({dove_d}) non colto: {s}'
            print(f'prova degli scatti del video: click {nome} nato nel{"la" if dove_d == "codifica" else ""} {dove_d} a {dove:.2f} s colto ({s[0][1]:.1f} dB)', flush=True)
        if dove == 2.5:
            sf.write('/tmp/sp.wav', m2, SR, subtype='FLOAT'); a_, _ = V.scatto('/tmp/sp.wav'); os.remove('/tmp/sp.wav')
            r = curva(m2); assert abs(float(np.max(r[np.isfinite(r)])) - a_) < 0.01, 'curva diversa da voce.py scatto()'
    print('prova degli scatti del video: ok', flush=True)


if __name__ == '__main__':
    if sys.argv[1:] == ['--prova']: prova(); sys.exit(0)
    k = controlla(*sys.argv[1:3])
    for x in k: print('DIFETTO: ' + x, flush=True)
