"""Misura (temporanea, 25/12, audit): da dove deve partire il ritaglio della rilettura con la musica, e se le prese dalla quarta in poi servono. Nessun audio esce."""
import glob, json, os, re, subprocess, sys
sys.path.insert(0, 'video')
import numpy as np, soundfile as sf
import voce as V

A = ["Un indicatore verde nasconde team spenti.", "Tempi e costi non dicono tutto.", "Chi stava in ombra ora parla.", "Cambia la piattaforma, resta la fiducia.", "Si vince se cambiano le persone."]
B = ["Il dato giusto arriva prima.", "Un solo prezzo, ogni canale.", "Chi decide vede tutto.", "Il magazzino parla con il sito.", "Meno strumenti, più chiarezza."]
C = ["Una data di blocco, una di riapertura, e un nome da chiamare.", "Più budget accelera il progetto, ma su fondamenta fragili accelera il disordine."]
ANT = [0.0, 0.05, 0.1, 0.15, 0.2, 0.3, 0.4]


def leggi(wm, f, a, b, vuoto=0.0):
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-ss', f'{a:.2f}', '-t', f'{b - a:.2f}', '-i', f, '-vn', '-ac', '1', '-ar', '16000'] + (['-af', f'adelay={int(vuoto * 1000)}:all=1'] if vuoto else []) + ['/tmp/cm.wav'], check=True)
    return ' '.join(x.text for x in wm.transcribe('/tmp/cm.wav', language='it', beam_size=5)[0])


def giro(wm, testi, f, ini, fine, nome):
    for j, t in enumerate(testi):
        ris = []
        for an in ANT:
            a = max(0.0, ini[j] - an, fine[j - 1] + 0.05 if j else 0.0); b = min(fine[j] + 0.3, ini[j + 1] - 0.05 if j + 1 < len(testi) else fine[j] + 0.3)
            s = leggi(wm, f, a, b); ris.append(f'{an}:{V.voto(t, s):.2f}' + (f'({V.diverse(t, s)})' if V.voto(t, s) < 1 else ''))
        a = max(0.0, ini[j] - 0.1, fine[j - 1] + 0.05 if j else 0.0); s = leggi(wm, f, a, b, 0.3)
        print(f'TAGLIO {nome} frase {j + 1}:', ' '.join(ris), f'| 0.1 e 0,3 s di silenzio davanti: {V.voto(t, s):.2f}', f'| pausa prima {ini[j] - (fine[j - 1] if j else 0):.2f} s', flush=True)


def tagli(m, wm, testi, nome):
    video = glob.glob('art/**/reel.mp4', recursive=True)[0]
    V.inizi = lambda t: [0.4, 4.1, 7.6, 11.1, 14.9]; V.MIX.update(wm=wm, testi=testi, duck=V.DUCK)
    for g in range(2):
        clip = []
        for j, t in enumerate(testi):
            try: V.genera(m, wm, [t], f'{nome}{g}{j}')
            except V.Paracadute: pass
            clip.append(f'/tmp/voce-{nome}{g}{j}-0.wav')
        if not all(os.path.exists(c) for c in clip): print('giro saltato: presa mancante', flush=True); continue
        # negativo: la prima parola tolta davvero dalla clip (silenzio fino alla sua fine)
        senza = []
        for c in clip:
            w = [p for s in wm.transcribe(c, language='it', beam_size=5, word_timestamps=True)[0] for p in (s.words or [])]
            x, sr = sf.read(c); x = np.array(x, dtype=np.float32); x[:int(w[0].end * sr)] = 0.0; n = c[:-4] + '-n.wav'; sf.write(n, x, sr, subtype='PCM_16'); senza.append(n)
        for et, cl in (('intera', clip), ('senza prima parola', senza)):
            try: ini, tempo = V.mixa(video, {'dur': 19.8}, cl, '/tmp/out.mp4')
            except V.Paracadute as e: print('mix:', e, flush=True); continue
            giro(wm, testi, '/tmp/out.mp4', ini, [ini[j] + V.durata(f) / tempo for j, f in enumerate(cl)], f'{nome} giro {g + 1} {et}')


def vero(wm):
    """Il reel di oggi: la frase 3 ritagliata da punti diversi attorno all inizio della sua prima parola."""
    for f in ('reel-voce.mp4', 'reel-45-voce.mp4'):
        g = glob.glob('art/**/' + f, recursive=True)[0]; subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', g, '-vn', '-ac', '1', '-ar', '16000', '/tmp/tutto.wav'], check=True)
        w = [p for s in wm.transcribe('/tmp/tutto.wav', language='it', beam_size=5, word_timestamps=True)[0] for p in s.words]; k = next(i for i, p in enumerate(w) if V.norm(p.word) == ['chi'])
        a0, b = w[k].start, w[k + 5].end + 0.3; prima = w[k - 1].end; print(f'VERO {f}: Chi da {a0:.2f} a {w[k].end:.2f} s, parola prima finita a {prima:.2f}', flush=True)
        for d in np.arange(-0.7, 0.31, 0.05):
            if a0 + d > prima: s = leggi(wm, g, a0 + d, b); print(f'VERO {f} taglio {d:+.2f} s: {V.voto(A[2], s):.2f} {V.diverse(A[2], s)}', flush=True)


if __name__ == '__main__':
    c = int(sys.argv[1])
    from chatterbox.mtl_tts import ChatterboxMultilingualTTS
    from faster_whisper import WhisperModel
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', '/tmp/rif.flac', '-af', V.PULIZIA, '/tmp/rif.wav'], check=True)
    m = ChatterboxMultilingualTTS.from_pretrained(device='cpu')
    if os.path.exists('/tmp/lora.pt'): V.adatta(m, '/tmp/lora.pt')
    wm = WhisperModel('medium', device='cpu', compute_type='int8'); V.SIM['f'] = V.prepara_somiglianza()
    if os.path.exists('/tmp/tenuto.flac'): os.remove('/tmp/tenuto.flac')
    if c == 0: vero(wm); tagli(m, wm, A, 'a')
    elif c == 1: tagli(m, wm, B, 'b')
    else:
        for t in (A + B + C)[(c - 2) * 3:(c - 2) * 3 + 3]:
            for k in range(10):
                print(f'FRASE {(A + B + C).index(t) + 1} presa {k + 1}', flush=True)
                try: V.genera(m, wm, [t], 'p', tentativi=1)
                except V.Paracadute as e: print('  ', e, flush=True)
