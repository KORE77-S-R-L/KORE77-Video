"""Voci dell elenco da_ascoltare di misura.json per il click per frase (25/12, audit): solo elenco, nessun KO. Senza librerie, cosi il
collaudo la prova davvero: misura_tutorial.py gira per intero solo nella finale di un lungo.
  python tutorial/ascolto.py --prova"""
import math, sys

CLICK_ASCOLTO = 30.0


def numero(x):
    try: x = float(x)
    except (TypeError, ValueError): return None
    return x if math.isfinite(x) else None


def da_ascoltare_click(frase, click, t):
    """[] oppure una riga con dB e secondo dentro la frase. Un click non misurato (mancante, nan) si dice, mai un errore."""
    c, s = numero(click), numero(t)
    if c is None: return [f'frase {frase} click per frase non misurato']
    if c <= CLICK_ASCOLTO: return []
    return [f'frase {frase} click per frase {c:.1f} dB a ' + (f'{s:.2f} s' if s is not None else 'un punto non misurato') + ' (rilascio di occlusiva o click)']


def prova():
    assert da_ascoltare_click(1, 30.0, 1.0) == []
    assert da_ascoltare_click(56, 30.1, 5.224) == ['frase 56 click per frase 30.1 dB a 5.22 s (rilascio di occlusiva o click)']
    att = []
    for n, c in enumerate([12.0, 26.8, 30.0]): att.extend(da_ascoltare_click(n + 1, c, 0.5))
    assert att == [], att   # nessuna frase sopra: elenco vuoto
    for c in (float('nan'), None, float('inf'), 'x'): assert da_ascoltare_click(3, c, 1.0) == ['frase 3 click per frase non misurato'], c
    for t in (float('nan'), None): assert 'un punto non misurato' in da_ascoltare_click(3, 33.2, t)[0], t
    print('prova di ascolto: ok', flush=True)


if __name__ == '__main__' and sys.argv[1:] == ['--prova']: prova()
