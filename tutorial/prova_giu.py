"""Gradini della musica (24/12, audit): confronta il mix senza abbassamenti (A) con lo stesso mix con MUSICA_GIU (B), frase:dB.
Sotto ogni frase indicata la musica (musica.wav, dopo il sidechain che dipende solo dalla voce) deve scendere dei dB chiesti, +-1,5,
misurata nella meta centrale della frase; il volume finale (audio.wav, loudnorm a -14) resta uguale entro 0,5 LU. Nel log solo numeri.
  python tutorial/prova_giu.py mixA mixB 1:4 12:10"""
import sys, os, json, re, subprocess
import numpy as np, soundfile as sf


def lufs(f):
    e = subprocess.run(['ffmpeg', '-nostats', '-i', f, '-af', 'ebur128', '-f', 'null', '-'], capture_output=True, text=True).stderr
    return float(re.findall(r'I:\s+(-?[\d.]+) LUFS', e)[-1])


def main(a, b, *chiesti):
    T = json.load(open(os.path.join(a, 'tempi.json')))['frasi']
    ma, sr = sf.read(os.path.join(a, 'musica.wav'), dtype='float64'); mb, _ = sf.read(os.path.join(b, 'musica.wav'), dtype='float64')
    for x in chiesti:
        k, db = x.split(':'); f = T[int(k) - 1]; i, j = int((f['start'] + f['dur'] / 4) * sr), int((f['start'] + 3 * f['dur'] / 4) * sr)
        giu = 20 * np.log10(np.sqrt(np.mean(ma[i:j] ** 2)) / np.sqrt(np.mean(mb[i:j] ** 2)))
        print(f'gradini della musica: frase {k} chiesti {float(db):.0f} dB, misurati {giu:.1f} dB', flush=True)
        assert abs(giu - float(db)) <= 1.5, f'frase {k}: musica {giu:.1f} dB piu bassa invece di {db}'
    la, lb = lufs(os.path.join(a, 'audio.wav')), lufs(os.path.join(b, 'audio.wav'))
    print(f'gradini della musica: volume {la:.1f} e {lb:.1f} LUFS', flush=True)
    assert abs(la - lb) <= 0.5, 'volume finale cambiato'
    print('prova dei gradini sul mix: ok', flush=True)


if __name__ == '__main__':
    main(*sys.argv[1:])
