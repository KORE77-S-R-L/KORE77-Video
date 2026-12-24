"""Frasi riconosciute male con la musica sotto, misurate nel job audio prima del montaggio (24/12, Orchestratore: video lungo
51483426564 fermato alla finale dalle frasi 8, 9 e 20 a 0,84, 0,86 e 0,67). Stessa misura della finale (misura_tutorial.py):
Whisper medium sul taglio della frase nel mix, voto di voce.py, soglia 0,90. Scrive mix/giu.txt con i numeri delle frasi sotto
soglia (da 1), separati da virgole: il workflow rifa il mix una volta sola con la musica piu bassa sotto di loro.
  python tutorial/sotto_musica.py copione.json mix"""
import sys, os, json, subprocess
sys.path.insert(0, 'video'); import voce as V

SOGLIA = 0.90


def main(cop_f, mix_d):
    from faster_whisper import WhisperModel
    wm = WhisperModel(os.environ.get('SOTTO_MODELLO', 'medium'), device='cpu', compute_type='int8')   # tiny solo nel collaudo dell esempio
    cop = json.load(open(cop_f, encoding='utf-8')); testi = [x for s in cop['scene'] for x in s.get('frasi', [])]
    for a, b in cop.get('diz', []):
        if a.lower() not in dict(V.DIZ): V.DIZ.append((a.lower(), b))
    T = json.load(open(os.path.join(mix_d, 'tempi.json'))); sotto, vm = [], []
    for j, f in enumerate(T['frasi']):
        subprocess.run(['ffmpeg', '-v', 'error', '-y', '-ss', f'{max(0, f["start"] - 0.05):.3f}', '-t', f'{f["dur"] + 0.2:.3f}', '-i', os.path.join(mix_d, 'audio.wav'),
                        '-ac', '1', '-ar', '16000', '/tmp/sm.wav'], check=True)
        s_, _ = wm.transcribe('/tmp/sm.wav', language='it', beam_size=5); vm.append(V.voto(testi[j], ' '.join(s.text for s in s_)))
        if vm[-1] < SOGLIA: sotto.append(j + 1); print(f'musica sotto: frase {j + 1} riletta a {vm[-1]:.2f}', flush=True)
    os.remove('/tmp/sm.wav')
    print(f'musica sotto: min {min(vm):.2f}, sotto {SOGLIA:.2f}: {len(sotto)}' + (f' (frasi {",".join(map(str, sotto))})' if sotto else ''), flush=True)
    open(os.path.join(mix_d, 'giu.txt'), 'w').write(','.join(map(str, sotto)))


if __name__ == '__main__':
    main(*sys.argv[1:3])
