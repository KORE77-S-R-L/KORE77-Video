"""Frasi riconosciute male con la musica sotto, misurate nel job audio prima del montaggio (24/12, Orchestratore: video lungo
51483426564 fermato alla finale dalle frasi 8, 9 e 20 a 0,84, 0,86 e 0,67). Stessa misura della finale (misura_tutorial.py):
Whisper medium sul taglio della frase nel mix, voto di voce.py, soglia 0,90. Per le frasi sotto soglia rilegge lo stesso taglio
della sola voce (voce-sola.wav): se anche la voce sola e sotto, la musica non c entra e abbassarla non serve (24/12, video lungo
51514281416: frase 1 a 0,85 prima e dopo i 4 dB). Scrive mix/giu.txt (frasi da 1 con la voce sola a posto: musica piu bassa) e
mix/voce.txt (frasi sotto anche senza musica: da rifare dalla voce), separati da virgole. Nel log solo numeri di frase e voti, mai
testi (repository pubblico, audit del 24/12).
  python tutorial/sotto_musica.py copione.json mix        python tutorial/sotto_musica.py --prova"""
import sys, os, json, subprocess
sys.path.insert(0, 'video'); import voce as V

SOGLIA = 0.90
TAGLIO_PRIMA, TAGLIO_DOPO = 0.05, 0.15   # secondi prima e dopo la frase nel taglio riletto (anche voce_tutorial.rileggi, 24/12)


def scegli(vm, vs):
    """vm: voti con la musica (frase -> voto), vs: voti della sola voce per le stesse frasi. Musica giu solo dove la voce sola passa."""
    sotto = [j for j in sorted(vm) if vm[j] < SOGLIA]
    return [j for j in sotto if vs.get(j, 0) >= SOGLIA], [j for j in sotto if vs.get(j, 0) < SOGLIA]


def main(cop_f, mix_d):
    from faster_whisper import WhisperModel
    wm = WhisperModel(os.environ.get('SOTTO_MODELLO', 'medium'), device='cpu', compute_type='int8')   # tiny solo nel collaudo dell esempio
    cop = json.load(open(cop_f, encoding='utf-8')); testi = [x for s in cop['scene'] for x in s.get('frasi', [])]
    V.dati_voce({'diz': cop.get('diz', []), 'dino': cop.get('dino', [])})   # 24/12: il dizionario del copione sostituisce quello di voce.py (scelte di Dino escluse), come nei reel
    T = json.load(open(os.path.join(mix_d, 'tempi.json'))); vm, vs = {}, {}

    def leggi(f, sorgente):
        subprocess.run(['ffmpeg', '-v', 'error', '-y', '-ss', f'{max(0, f["start"] - TAGLIO_PRIMA):.3f}', '-t', f'{f["dur"] + TAGLIO_PRIMA + TAGLIO_DOPO:.3f}', '-i', os.path.join(mix_d, sorgente),
                        '-ac', '1', '-ar', '16000', '/tmp/sm.wav'], check=True)
        s_, _ = wm.transcribe('/tmp/sm.wav', language='it', beam_size=5); return ' '.join(s.text for s in s_)

    for j, f in enumerate(T['frasi']):
        s = leggi(f, 'audio.wav'); vm[j + 1] = V.voto(testi[j], s)
        if vm[j + 1] < SOGLIA:
            s2 = leggi(f, 'voce-sola.wav'); vs[j + 1] = V.voto(testi[j], s2)
            print(f'musica sotto: frase {j + 1} riletta a {vm[j + 1]:.2f}, voce sola {vs[j + 1]:.2f}', flush=True)
    os.remove('/tmp/sm.wav')
    giu, voce = scegli(vm, vs)
    print(f'musica sotto: min {min(vm.values()):.2f}, sotto {SOGLIA:.2f}: {len(giu) + len(voce)}; musica piu bassa: {",".join(map(str, giu)) or "nessuna"}; '
          f'da rifare dalla voce (sotto anche senza musica): {",".join(map(str, voce)) or "nessuna"}', flush=True)
    open(os.path.join(mix_d, 'giu.txt'), 'w').write(','.join(map(str, giu)))
    open(os.path.join(mix_d, 'voce.txt'), 'w').write(','.join(map(str, voce)))


def prova():
    assert scegli({1: 0.85, 2: 1.0, 3: 0.67}, {1: 0.85, 3: 1.0}) == ([3], [1])   # la 1 (anche senza musica) non abbassa la musica
    assert scegli({1: 1.0}, {}) == ([], [])
    assert scegli({4: 0.8}, {4: 0.9}) == ([4], [])
    print('prova di sotto_musica (scelta): ok', flush=True)


if __name__ == '__main__':
    if sys.argv[1:] == ['--prova']: prova(); sys.exit(0)
    main(*sys.argv[1:3])
