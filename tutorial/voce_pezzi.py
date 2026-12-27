"""
Voce 4 dei video lunghi a pezzi (27/12, audit): 2-3 frasi dette di seguito con una presa sola (lungo/pezzi.js le divide, video/voce4.py le
dice e le misura). Una frase che non va fa rifare il pezzo intero, mai lei da sola. Usato da voce_tutorial.py solo se il copione ha "pezzi".

  scrivi(...)   una parte: uscita/f-<i>.wav, voti-<parte>.json, pause-<parte>.json { n: secondi dopo la frase n, da 1 }, pezzi-<parte>.json
  python tutorial/voce_pezzi.py --prova
Nel log solo numeri, tranne le parole delle frasi non capite (gia pubbliche in non-capite, come prima).
"""
import json, os, shutil, sys, time

MINUTI = 44.0       # il passo Voce ne ha 55: restano il caricamento dei modelli e le riletture
MINUTI_PEZZO = 3.0  # sotto, un pezzo non fa nemmeno le tre prese minime: la parte si ferma e lo dice
GIRI = 2            # chiamate per pezzo: la seconda solo se la rilettura di una frase non va


def miei(cop, parte, parti, rifai=()):
    """Indici dei pezzi di questa parte. rifai: frasi da 1, ognuna porta con se il suo pezzo intero."""
    pz, pp = cop['pezzi'], cop.get('pezzi_parti') or []
    n = sum(len(s.get('frasi', [])) for s in cop['scene'])
    if [x for p in pz for x in p] != list(range(1, n + 1)): raise SystemExit('pezzi del copione non validi: ogni frase una volta, in ordine')
    if len(pp) != len(pz) or any(type(x) is not int or x < 0 for x in pp): raise SystemExit('parti dei pezzi non valide')
    if parti > 1 and any(x >= parti for x in pp): raise SystemExit(f'parti dei pezzi oltre {parti}')   # nessuno le direbbe
    k = [i for i in range(len(pz)) if parti == 1 or pp[i] == parte]
    return [i for i in k if set(pz[i]) & set(rifai)] if rifai else k


def scrivi(cop, tutte, parte, parti, v4, m, wm, controlla, uscita, rifai=(), minuti=MINUTI, ora=time.time):
    """controlla(file, testo, n) -> (voto, None o motivo, parole). Torna 0, oppure 4 se una frase o un pezzo non passano."""
    os.makedirs(uscita, exist_ok=True)
    voti, pause, note, no = {}, {}, [], []
    lista, t0 = miei(cop, parte, parti, rifai), ora()
    for q, k in enumerate(lista):
        ns = cop['pezzi'][k]; testi = [tutte[n - 1] for n in ns]; fatto, perche, parole = None, '', {}
        for giro in range(GIRI):
            resto = (minuti - (ora() - t0) / 60) / (len(lista) - q)   # quello che un pezzo non usa resta agli altri
            if resto < MINUTI_PEZZO and giro: break
            r = v4.pezzo(m, wm, testi, max(MINUTI_PEZZO, resto), nome=f'p{k + 1}g{giro + 1}')
            if not r.get('file'): perche, parole = str(r.get('motivo') or 'nessuna presa valida'), {}; print(f'pezzo {k + 1} (frasi {ns}) giro {giro + 1}: {perche}, prese {r.get("prese", 0)}', flush=True); break   # ha gia finito il suo tempo
            if len(r['file']) != len(ns) or len(r['pause']) != len(ns) - 1: raise SystemExit(f'pezzo {k + 1}: {len(r["file"])} file e {len(r["pause"])} pause per {len(ns)} frasi')
            c = [controlla(f, t, n) for f, t, n in zip(r['file'], testi, ns)]
            print(f'pezzo {k + 1} (frasi {ns}) giro {giro + 1}: prese {r.get("prese", 0)}, ' + ', '.join(f'{a} {b}' for a, b in r['misure'].items()) + ', rilette ' + ' '.join(f'{x[0]:.2f}' for x in c), flush=True)
            cadute = [i for i, x in enumerate(c) if x[1]]
            if not cadute: fatto = (r, c); break
            perche = 'rilettura'; parole = {ns[i]: list(c[i][2]) for i in cadute}
        if not fatto:
            # rilettura: solo le frasi cadute, con le parole. Altra misura: tutto il pezzo, senza parole, con il nome della misura
            no += [{'frase': n, 'motivo': 'non capita nel pezzo', 'parole': parole[n]} for n in parole] or [{'frase': n, 'motivo': f'voce del pezzo {k + 1}: {perche}'[:120], 'parole': []} for n in ns]
            continue
        r, c = fatto
        for i, n in enumerate(ns):
            shutil.copyfile(r['file'][i], os.path.join(uscita, f'f-{n - 1}.wav')); voti[n - 1] = round(c[i][0], 3)
            if i < len(ns) - 1: pause[n] = round(max(0.0, float(r['pause'][i])), 3)
        note.append({'pezzo': k + 1, 'frasi': ns, 'prese': r.get('prese', 0), 'misure': r['misure']})
    if no:
        json.dump(no, open(os.path.join(uscita, f'non-capite-{parte}.json'), 'w', encoding='utf-8'), ensure_ascii=False)
        print('parte', parte, 'pezzi non riusciti, frasi:', [x['frase'] for x in no], flush=True); return 4
    s = ('r' if rifai else '') + str(parte)
    for nome, x in (('voti', voti), ('pause', pause), ('pezzi', note), ('cadute', {})): json.dump(x, open(os.path.join(uscita, f'{nome}-{s}.json'), 'w'))
    print(f'parte {parte}: {len(lista)} pezzi, {len(voti)} frasi, {(ora() - t0) / 60:.1f} minuti', flush=True); return 0


def leggi_pause(cop, voce):
    """{ frase da 1: pausa vera } per audio.py; None se il copione non e a pezzi. Una pausa che manca ferma il mix: mai una inventata dentro un pezzo."""
    if not cop.get('pezzi'): return None
    p = {}
    for f in sorted(x for x in os.listdir(voce) if x.startswith('pause-') and x.endswith('.json')):   # pause-r* dopo i numeri: vince la rifatta
        p.update({int(k): float(v) for k, v in json.load(open(os.path.join(voce, f))).items()})
    manca = [n for q in cop['pezzi'] for n in q[:-1] if n not in p]
    if manca: raise SystemExit(f'pause del pezzo mancanti dopo le frasi {manca}')
    return {n: p[n] for q in cop['pezzi'] for n in q[:-1]}


def prova():
    import tempfile
    F = 'Una frase di prova detta con calma.'
    def cop(pezzi, parti, scene=None): return {'pezzi': pezzi, 'pezzi_parti': parti, 'scene': scene or [{'tipo': 'valori', 'frasi': [F] * sum(map(len, pezzi))}]}
    class Finta:
        def __init__(self, cade=()): self.cade, self.chiamate = set(cade), []
        def pezzo(self, m, wm, testi, minuti, nome='p'):
            self.chiamate.append((nome, len(testi), minuti))
            if len(self.chiamate) in self.cade: return {'motivo': 'timbro 2, parole 1', 'cadute': ['timbro', 'parole', 'timbro'], 'prese': 3}
            fs = [os.path.join(self.d, f'{nome}-{i}.wav') for i in range(len(testi))]
            for f in fs: open(f, 'w').write(f)
            return {'file': fs, 'pause': [0.3] * (len(testi) - 1), 'misure': {'timbro': .83, 'durata': 9.0}, 'frasi': [], 'prese': 3}
    bene = lambda f, t, n: (0.97, None, [])
    def gira(c, v, controlla=bene, **k):
        d = tempfile.mkdtemp(); v.d = tempfile.mkdtemp(); u = os.path.join(d, 'u'); tutte = [x for s in c['scene'] for x in s.get('frasi', [])]
        e = scrivi(c, tutte, k.pop('parte', 0), k.pop('parti', 1), v, None, None, controlla, u, **k); return e, u, sorted(os.listdir(u))
    leggi = lambda u, n: json.load(open(os.path.join(u, n), encoding='utf-8'))
    c = cop([[1, 2, 3], [4, 5]], [1, 0])
    v = Finta(); e, u, f = gira(c, v, parte=1, parti=8); assert e == 0 and f == ['cadute-1.json', 'f-0.wav', 'f-1.wav', 'f-2.wav', 'pause-1.json', 'pezzi-1.json', 'voti-1.json'], f
    assert leggi(u, 'pause-1.json') == {'1': 0.3, '2': 0.3} and v.chiamate[0][1] == 3
    v = Finta(); e, u, f = gira(c, v, parte=5, parti=8); assert e == 0 and leggi(u, 'voti-5.json') == {} and not v.chiamate   # parte senza pezzi: passa lo stesso
    v = Finta(); e, u, f = gira(c, v, rifai=[5]); assert e == 0 and 'f-3.wav' in f and 'f-4.wav' in f and 'f-0.wav' not in f and 'pause-r0.json' in f   # una frase rifatta porta il pezzo intero
    v = Finta(); e, u, f = gira(cop([[1]], [0]), v); assert e == 0 and leggi(u, 'pause-0.json') == {}   # frase sola
    # rilettura che cade una volta: il pezzo intero di nuovo, mai la frase sola
    giri = []
    def una(f, t, n): giri.append(n); return (0.6, 'voto', ['prova']) if len(giri) == 2 else (0.97, None, [])
    v = Finta(); e, u, f = gira(c, v, una, parte=1, parti=8); assert e == 0 and [x[1] for x in v.chiamate] == [3, 3] and giri == [1, 2, 3, 1, 2, 3], (giri, v.chiamate)
    v = Finta(); e, u, f = gira(c, v, lambda f, t, n: (0.6, 'voto', ['prova']) if n == 2 else (0.97, None, [])); assert e == 4 and [x for x in f if x.startswith('voti')] == []
    assert leggi(u, 'non-capite-0.json') == [{'frase': 2, 'motivo': 'non capita nel pezzo', 'parole': ['prova']}] and len(v.chiamate) == 3   # gli altri pezzi si fanno lo stesso
    v = Finta([1]); e, u, f = gira(c, v); x = leggi(u, 'non-capite-0.json'); assert e == 4 and [y['frase'] for y in x] == [1, 2, 3] and all('timbro 2' in y['motivo'] and not y['parole'] for y in x)   # dice quale misura
    # 70 frasi, 35 pezzi in 8 parti: ognuna una volta sola, e il tempo si divide fra i pezzi
    g = cop([[i, i + 1] for i in range(1, 71, 2)], [i % 8 for i in range(35)]); viste = []
    for p in range(8):
        v = Finta(); e, u, f = gira(g, v, parte=p, parti=8); viste += [x for x in f if x.startswith('f-')]; assert e == 0 and abs(v.chiamate[0][2] - MINUTI / len(v.chiamate)) < 0.1
    assert len(viste) == len(set(viste)) == 70
    for rotto in (cop([[1, 2], [4]], [0, 0]), cop([[1, 2]], [9]), cop([[1, 2]], [])):
        try: gira(rotto, Finta(), parti=8); raise AssertionError('pezzi sbagliati accettati')
        except SystemExit: pass
    # pause per il mix
    d = tempfile.mkdtemp(); json.dump({'1': 0.3, '2': 0.4}, open(d + '/pause-1.json', 'w')); json.dump({'4': 0.2}, open(d + '/pause-0.json', 'w'))
    assert leggi_pause(c, d) == {1: 0.3, 2: 0.4, 4: 0.2} and leggi_pause({'scene': []}, d) is None
    json.dump({'4': 0.5}, open(d + '/pause-r0.json', 'w')); assert leggi_pause(c, d)[4] == 0.5
    os.remove(d + '/pause-1.json')
    try: leggi_pause(c, d); raise AssertionError('pausa mancante accettata')
    except SystemExit: pass
    print('prova di voce_pezzi: ok')


if __name__ == '__main__' and sys.argv[1:] == ['--prova']: prova()
