"""Righe KO per misura.json senza testo del copione (24/12, audit): l artefatto ko-* sta 3 giorni in un repo pubblico.
Una riga che contiene 4 parole consecutive di una frase del copione viene sostituita; le voci del dizionario restano.
  python3 tutorial/ko_sicuro.py copione.json ko/file.txt     (riscrive il file)
  python3 tutorial/ko_sicuro.py --prova"""
import json, re, sys

N = 4


def parole(t):
    return re.findall(r"[a-z0-9àèéìòóù]+", t.lower())


def ngrammi(cop):
    g = set()
    for s in cop.get('scene', []):
        for f in s.get('frasi', []) + [s.get('titolo') or '', s.get('testo') or '']:
            p = parole(f if isinstance(f, str) else '')
            g.update(tuple(p[i:i + N]) for i in range(len(p) - N + 1))
    for k in ('titolo', 'sottotitolo'):
        p = parole(cop.get(k) or ''); g.update(tuple(p[i:i + N]) for i in range(len(p) - N + 1))
    return g


def pulisci(righe, g):
    out = []
    for r in righe:
        p = parole(r)
        out.append('riga tolta: conteneva testo del copione' if any(tuple(p[i:i + N]) in g for i in range(len(p) - N + 1)) else r)
    return out


def prova():
    cop = {'titolo': 'Prezzi diversi sui canali', 'scene': [{'frasi': ['Lo stesso articolo ha un prezzo sul sito e un altro sul marketplace.']}]}
    g = ngrammi(cop)
    r = pulisci(['giuntura 21-22 volume +4.1 dB oltre 3,5', 'frase 1: marketplace pronunciata [m a r k], consonanti attese m-r-k-p-l-s',
                 'frase 1 non capita: lo stesso articolo ha un prezzo', 'titolo: prezzi diversi sui canali'], g)
    assert r[0].startswith('giuntura') and r[1].startswith('frase 1: marketplace'), r
    assert r[2] == r[3] == 'riga tolta: conteneva testo del copione', r
    print('prova di ko_sicuro: ok', flush=True)


if __name__ == '__main__':
    if sys.argv[1:] == ['--prova']: prova(); sys.exit(0)
    cop = json.load(open(sys.argv[1], encoding='utf-8')); f = sys.argv[2]
    righe = [l.rstrip('\n') for l in open(f, encoding='utf-8')]
    open(f, 'w', encoding='utf-8').write(''.join(x + '\n' for x in pulisci(righe, ngrammi(cop))))
