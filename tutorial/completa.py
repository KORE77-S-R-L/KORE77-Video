"""Voce del video lungo completa (26/12, Orchestratore): un video previsto con la voce non passa mai con la voce assente o incompleta.
Le frasi montate devono essere tutte quelle del copione e ognuna si deve sentire nella traccia della voce. Senza librerie, cosi il
collaudo la prova davvero: misura_tutorial.py gira per intero solo nella finale di un lungo.
  python tutorial/completa.py --prova"""
import json, math, os, sys, tempfile, wave
from array import array

VOCE_DB = -40.0     # finestra di 0,1 s con voce: la stessa soglia di voce sopra la musica in misura_tutorial.py
VOCE_MIN_S = 0.3    # sotto, la frase e muta


def frasi_del_copione(cop): return sum(len(s.get('frasi') or []) for s in cop['scene'])


def secondi_di_voce(x, sr, frasi):
    """Secondi di voce di ogni frase { start, dur } nella traccia x (campioni fra -1 e 1)."""
    p = sr // 10; out = []
    for f in frasi:
        a, b = int(f['start'] * sr), min(len(x), int((f['start'] + f['dur']) * sr)); n = 0
        for k in range(a, b - p + 1, p):
            q = x[k:k + p]; n += 10 * math.log10(sum(float(v) * float(v) for v in q) / p + 1e-12) > VOCE_DB
        out.append(n / 10)
    return out


def problemi(previste, montate, secondi):
    """Vuoto se la voce e completa. previste: frasi del copione; montate: frasi di tempi.json; secondi: di voce per ogni frase montata."""
    if not previste: return ['copione senza frasi: voce non verificabile']
    if not montate or not any(s >= VOCE_MIN_S for s in secondi): return ['voce assente']
    ko = [] if montate == previste else [f'voce incompleta: {montate} frasi montate su {previste} del copione'] if montate < previste else [f'voce di un altro copione: {montate} frasi montate su {previste} del copione']
    return ko + [f'frase {i + 1} senza voce ({s:.1f} s)' for i, s in enumerate(secondi) if s < VOCE_MIN_S]


def ferma_se_diverse(previste, montate, dove='misura.json'):
    """Frasi montate diverse da quelle del copione: misura.json con il motivo e uscita, prima dei modelli pesanti (il passo la legge e fallisce)."""
    if previste and montate == previste: return
    ko = problemi(previste, montate, [VOCE_MIN_S] * montate)
    print('NON PASSA: ' + ko[0], flush=True)
    with open(dove, 'w') as f: json.dump({'esito': 'NON PASSA', 'non_passa': ko, 'frasi': []}, f, indent=1)
    sys.exit(0)


def minimo(secondi):
    i = min(range(len(secondi)), key=lambda k: secondi[k])
    return f'voce per frase: minimo {secondi[i]:.1f} s (frase {i + 1}), fermo sotto {VOCE_MIN_S:.1f} s'


def leggi(p):
    """Traccia WAV a 16 bit, primo canale: basta per la prova; la misura passa i campioni che ha gia letto."""
    with wave.open(p) as w:
        assert w.getsampwidth() == 2, 'serve un WAV a 16 bit'
        a = array('h'); a.frombytes(w.readframes(w.getnframes())); return [v / 32768 for v in a[::w.getnchannels()]], w.getframerate()


def prova():
    sr, frasi = 8000, [{'start': 0.5 + i * 2, 'dur': 1.5} for i in range(4)]
    cop = {'scene': [{'frasi': ['a', 'b']}, {'tipo': 'capitolo'}, {'frasi': ['c', 'd']}]}
    def giro(sentite, montate=4):   # traccia vera su disco, con un tono al posto delle frasi che si sentono
        x = array('h', [0]) * (sr * 9)
        for i in sentite:
            a = int(frasi[i]['start'] * sr)
            for k in range(int(1.5 * sr)): x[a + k] = int(6000 * math.sin(2 * math.pi * 220 * k / sr))
        with tempfile.TemporaryDirectory() as d:
            p = os.path.join(d, 'voce-sola.wav')
            with wave.open(p, 'wb') as w: w.setnchannels(1); w.setsampwidth(2); w.setframerate(sr); w.writeframes(x.tobytes())
            y, s = leggi(p)
        return problemi(frasi_del_copione(cop), montate, secondi_di_voce(y, s, frasi[:montate]))
    assert giro([0, 1, 2, 3]) == [], giro([0, 1, 2, 3])                               # voce completa
    assert giro([]) == ['voce assente'] and giro([], 0) == ['voce assente']           # voce assente
    assert giro([0, 1, 3]) == ['frase 3 senza voce (0.0 s)'], giro([0, 1, 3])         # una frase muta
    assert giro([0, 1, 2], 3) == ['voce incompleta: 3 frasi montate su 4 del copione']   # una frase mai montata
    assert problemi(0, 0, []) == ['copione senza frasi: voce non verificabile']
    assert minimo([2.0, 1.4, 3.0]) == 'voce per frase: minimo 1.4 s (frase 2), fermo sotto 0.3 s'
    with tempfile.TemporaryDirectory() as d:   # frasi in piu, in meno o nessuna: motivo in misura.json e uscita subito; uguali: si va avanti
        q = os.path.join(d, 'misura.json'); ferma_se_diverse(4, 4, q); assert not os.path.exists(q)
        for mo, mot in ((5, 'voce di un altro copione: 5 frasi montate su 4 del copione'), (3, 'voce incompleta: 3 frasi montate su 4 del copione'), (0, 'voce assente')):
            try: ferma_se_diverse(4, mo, q); raise AssertionError(f'{mo} frasi non fermate')
            except SystemExit as e: assert not e.code, e.code
            with open(q) as f: m = json.load(f)
            assert m['esito'] == 'NON PASSA' and m['non_passa'] == [mot], m
    # la misura vera la usa, con il copione e la traccia della voce, ed e bloccante
    m = open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'misura_tutorial.py'), encoding='utf-8').read()
    a = m.index('CO.ferma_se_diverse(CO.frasi_del_copione(cop), N)'); assert m.index("N = len(T['frasi'])") < a < m.index('sint = ') < m.index('scena_di[i + 1]'), 'il confronto dei numeri viene prima di tutto'
    assert 'for x in CO.problemi(CO.frasi_del_copione(cop), N, voce_s): soglia(False, x)' in m, 'misura_tutorial.py non controlla la voce completa'
    print('prova della voce completa: ok', flush=True)


if __name__ == '__main__' and sys.argv[1:] == ['--prova']: prova()
