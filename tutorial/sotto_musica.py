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


def sopra(mix_d, T, giu):
    """Per ogni frase di giu ('n:dB,...' o 'n,...'): voce sopra la musica in dB (RMS di voce-sola.wav contro musica.wav nella frase),
    nel log dopo ogni gradino (audit 24/12: si vede che la musica non sparisce). Nessuna musica: nessuna riga."""
    p = os.path.join(mix_d, 'musica.wav')
    if not giu or not os.path.exists(p): return []
    import numpy as np, soundfile as sf
    v, sr = sf.read(os.path.join(mix_d, 'voce-sola.wav'), dtype='float64'); m, _ = sf.read(p, dtype='float64'); out = []
    for k in sorted({int(x.split(':')[0]) for x in giu.split(',') if x.split(':')[0].strip().isdigit()}):
        if not 1 <= k <= len(T['frasi']): continue
        f = T['frasi'][k - 1]; i, j = int(f['start'] * sr), int((f['start'] + f['dur']) * sr)
        rv, rm = (float(np.sqrt(np.mean(a[i:j] ** 2))) + 1e-12 for a in (v, m))
        out.append((k, 20 * np.log10(rv / rm)))
    return out


def prova_sopra():
    import tempfile, numpy as np, soundfile as sf
    d = tempfile.mkdtemp(); sr = 48000; t = np.arange(4 * sr) / sr
    sf.write(os.path.join(d, 'voce-sola.wav'), 0.2 * np.sin(2 * np.pi * 180 * t), sr); sf.write(os.path.join(d, 'musica.wav'), 0.02 * np.sin(2 * np.pi * 220 * t), sr)
    T = {'frasi': [{'start': 0.5, 'dur': 1.0}, {'start': 2.0, 'dur': 1.5}]}
    r = sopra(d, T, '2:7,9:4'); assert len(r) == 1 and r[0][0] == 2 and abs(r[0][1] - 20) < 0.1, r
    assert sopra(d, T, '') == [] and sopra(d, T, '1')[0][0] == 1
    import shutil; shutil.rmtree(d); print('prova della voce sopra la musica: ok (20,0 dB attesi)', flush=True)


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
    for k, x in sopra(mix_d, T, os.environ.get('MUSICA_GIU', '')): print(f'musica sotto: frase {k} abbassata, voce sopra la musica {x:.1f} dB', flush=True)
    giu, voce = scegli(vm, vs)
    print(f'musica sotto: min {min(vm.values()):.2f}, sotto {SOGLIA:.2f}: {len(giu) + len(voce)}; musica piu bassa: {",".join(map(str, giu)) or "nessuna"}; '
          f'da rifare dalla voce (sotto anche senza musica): {",".join(map(str, voce)) or "nessuna"}', flush=True)
    open(os.path.join(mix_d, 'giu.txt'), 'w').write(','.join(map(str, giu)))
    open(os.path.join(mix_d, 'voce.txt'), 'w').write(','.join(map(str, voce)))


GRADINI = (4, 7, 10)   # dB di musica piu bassa sotto le frasi ancora sotto soglia (audit 24/12); al tetto la frase resta KO


def gradino(liv, giu):
    """Liv 'n:dB,...' con le frasi di giu ('n,...') al gradino successivo al loro (la prima volta GRADINI[0]); '' se sono gia tutte al tetto."""
    d = {int(k): float(v) for k, _, v in (x.partition(':') for x in liv.split(',') if x)}
    su = {int(k) for k in giu.split(',') if k.strip().isdigit()}
    mosse = False
    for k in su:
        dopo = [g for g in GRADINI if g > d.get(k, 0)]
        if dopo: d[k] = dopo[0]; mosse = True
    return ','.join(f'{k}:{d[k]:g}' for k in sorted(d)) if mosse else ''


def prova():
    assert gradino('', '32') == '32:4' and gradino('32:4', '32') == '32:7' and gradino('32:7,21:4', '32') == '21:4,32:10'
    assert gradino('32:10', '32') == '' and gradino('21:4,32:10', '32,21') == '21:7,32:10'
    assert scegli({1: 0.85, 2: 1.0, 3: 0.67}, {1: 0.85, 3: 1.0}) == ([3], [1])   # la 1 (anche senza musica) non abbassa la musica
    assert scegli({1: 1.0}, {}) == ([], [])
    assert scegli({4: 0.8}, {4: 0.9}) == ([4], [])
    print('prova di sotto_musica (scelta): ok', flush=True)


if __name__ == '__main__':
    if sys.argv[1:] == ['--prova']: prova(); sys.exit(0)
    if sys.argv[1:] == ['--prova-sopra']: prova_sopra(); sys.exit(0)
    if sys.argv[1:2] == ['--gradino']: print(gradino(*sys.argv[2:4])); sys.exit(0)
    main(*sys.argv[1:3])
