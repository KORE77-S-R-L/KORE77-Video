"""
Adattamento della voce nuova (30/12): fonde nel modello di serie il file ritirato da video/adattamento.js. Si carica solo se i dati hanno
voce.cadenza. Il file e un LoRA: per ogni strato del modello e per ognuna delle sette matrici ci sono A (rango, ingresso) e B (uscita, rango), con
nome <strato>.<matrice>A e <strato>.<matrice>B, e la matrice diventa W + B A alfa / rango * forza.

Controllo severo prima di toccare il modello: solo pesi (weights_only), nomi giusti tutti e nessuno in piu, forme esatte, numeri finiti. Se qualcosa
non torna NonValido, e chi chiama si ferma: mai la voce di serie di nascosto. Nel log solo numeri.
    python video/cadenza.py --prova     modello finto piccolo; senza torch prova solo la lettura delle misure
"""
import json, math, os, sys

CASA, KO = '/tmp/voce5', '/tmp/cadenza-ko.txt'
MATRICI = dict(q_proj='self_attn', k_proj='self_attn', v_proj='self_attn', o_proj='self_attn', gate_proj='mlp', up_proj='mlp', down_proj='mlp')
INIZIO = 'adattamento della voce: '


class NonValido(Exception): pass


def segna(e, ko=None):
    """Motivo intero, anche nel file che il lavoro mette fra i difetti."""
    t = INIZIO + str(e)
    with open(ko or KO, 'w', encoding='utf-8') as f: f.write(t + '\n')
    return t


def misure(casa=None, ko=None):
    """Rango, alfa, forza e grafia ss scritti da adattamento.js. Se il ritiro non e riuscito, il suo motivo."""
    f = os.path.join(casa or CASA, 'cadenza.json'); pt = os.path.join(casa or CASA, 'cadenza.pt')
    if not os.path.exists(f) or not os.path.exists(pt):
        try: t = open(ko or KO, encoding='utf-8').read().strip()
        except OSError: t = ''
        raise NonValido(t[len(INIZIO):][:200] if t.startswith(INIZIO) else 'mancante')
    try: m = json.load(open(f, encoding='utf-8'))
    except ValueError: raise NonValido('misure non leggibili')
    num = lambda x, a: isinstance(x, (int, float)) and not isinstance(x, bool) and math.isfinite(x) and 0 < x <= a
    if not isinstance(m, dict) or not (num(m.get('rango'), 128) and isinstance(m['rango'], int) and num(m.get('alfa'), 512) and num(m.get('forza'), 2) and isinstance(m.get('ss'), bool)): raise NonValido('misure non valide')
    return dict(m, file=pt)


def fondi(t3, m):
    """Fonde l adattamento nei pesi di t3.tfmr, tutto o niente. Torna quante matrici ha cambiato."""
    import torch
    try: L = torch.load(m['file'], map_location='cpu', weights_only=True)
    except Exception as e: raise NonValido(f'file non leggibile ({type(e).__name__})')
    if not isinstance(L, dict) or not all(isinstance(k, str) and isinstance(v, torch.Tensor) for k, v in L.items()): raise NonValido('contenuto inatteso')
    W = {f'{i}.{n}': getattr(getattr(s, dove), n).weight for i, s in enumerate(t3.tfmr.layers) for n, dove in MATRICI.items()}
    attesi = {k + x for k in W for x in 'AB'}
    if set(L) != attesi: raise NonValido(f'nomi diversi dal modello: mancano {len(attesi - set(L))}, in piu {len(set(L) - attesi)}')
    r = m['rango']; storte = [k for k, w in W.items() if tuple(L[k + 'A'].shape) != (r, w.shape[1]) or tuple(L[k + 'B'].shape) != (w.shape[0], r)]
    if storte: raise NonValido(f'forme diverse dal modello in {len(storte)} matrici su {len(W)}')
    if any(not v.is_floating_point() or not torch.isfinite(v).all() for v in L.values()): raise NonValido('numeri non finiti')
    if not any(bool(L[k + 'A'].any()) and bool(L[k + 'B'].any()) for k in W): raise NonValido('adattamento vuoto')
    peso, scarto = m['alfa'] / r * m['forza'], 0.0
    with torch.no_grad():   # da qui niente puo piu fallire: una matrice alla volta, senza tenerle tutte in memoria
        for k, w in W.items():
            d = L[k + 'B'].float() @ L[k + 'A'].float() * peso; scarto = max(scarto, float(d.norm() / w.float().norm())); w.add_(d.to(w.dtype))
    print(f'voce nuova: adattamento fuso in {len(W)} matrici, rango {r}, forza {m["forza"]}, scarto massimo {scarto:.3f}', flush=True)
    return len(W)


def prova():
    import inspect, tempfile, types
    def cade(f, *a):
        try: f(*a)
        except NonValido as e: return str(e)
        raise AssertionError('doveva fermarsi')
    with tempfile.TemporaryDirectory() as d:
        ko = os.path.join(d, 'ko.txt'); buone = dict(rango=4, alfa=8, forza=.5, ss=False); j = os.path.join(d, 'cadenza.json'); pt = os.path.join(d, 'cadenza.pt')
        assert cade(misure, d, ko) == 'mancante'
        with open(ko, 'w') as f: f.write(INIZIO + 'parti arrivate 1 su 2 (HTTP 404)\n')
        assert cade(misure, d, ko) == 'parti arrivate 1 su 2 (HTTP 404)' and segna('x', ko) == INIZIO + 'x' == open(ko).read().strip()
        open(pt, 'w').close()
        def scrivi(x):
            with open(j, 'w') as f: f.write(x if isinstance(x, str) else json.dumps(x))
            return misure(d, ko)
        assert scrivi(buone) == dict(buone, file=pt)
        for x in ('{', '[]', *[dict(buone, **k) for k in (dict(rango=0), dict(rango=4.0), dict(alfa=None), dict(forza=0), dict(forza=float('nan')), dict(ss=1), dict(rango=True))]): cade(scrivi, x)
        # voce5.py: chiesto e non arrivato, la voce non parte; non chiesto, il file non si guarda nemmeno
        sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); import voce5, cadenza as C
        class Para(Exception): pass
        V = types.SimpleNamespace(Paracadute=Para); casa = C.CASA, C.KO; rif = os.path.join(d, 'rif'); open(rif, 'w').close()
        try:
            C.CASA, C.KO = os.path.join(d, 'vuota'), os.path.join(d, 'ko2.txt'); assert voce5.Voce5(V, rif).adatta is None and not os.path.exists(C.KO)
            try: voce5.Voce5(V, rif, 2); raise AssertionError('voce partita senza adattamento')
            except Para as e: assert str(e) == INIZIO + 'mancante' == open(C.KO).read().strip()
            C.CASA = d; scrivi(buone); assert voce5.Voce5(V, rif, 2).adatta['forza'] == .5
        finally: C.CASA, C.KO = casa
        assert 'weights_only=True' in inspect.getsource(fondi)
        try: import torch
        except ImportError: print('cadenza.py: prova ok (fusione saltata, manca torch)', flush=True); return
        torch.manual_seed(5); IN, SU = 8, 12
        lin = lambda a, b: torch.nn.Linear(a, b, bias=False)
        def modello():
            torch.manual_seed(1)
            s = lambda: types.SimpleNamespace(self_attn=types.SimpleNamespace(**{n: lin(IN, IN) for n in ('q_proj', 'k_proj', 'v_proj', 'o_proj')}), mlp=types.SimpleNamespace(gate_proj=lin(IN, SU), up_proj=lin(IN, SU), down_proj=lin(SU, IN)))
            return types.SimpleNamespace(tfmr=types.SimpleNamespace(layers=[s(), s(), s()]))
        pesi = lambda t: {f'{i}.{n}': getattr(getattr(s, w), n).weight.detach().clone() for i, s in enumerate(t.tfmr.layers) for n, w in MATRICI.items()}
        t = modello(); W0 = pesi(t); L = {}
        for k, w in W0.items(): L[k + 'A'] = torch.randn(4, w.shape[1]).half(); L[k + 'B'] = torch.randn(w.shape[0], 4).half()
        m = dict(buone, file=pt); torch.save(L, pt); assert fondi(t, m) == 21; W1 = pesi(t)
        for k, w in W0.items():   # stessa uscita del LoRA in parallelo: W x + B (A x) alfa / rango * forza
            x = torch.randn(w.shape[1]); assert torch.allclose(W1[k] @ x, w @ x + L[k + 'B'].float() @ (L[k + 'A'].float() @ x) * (8 / 4 * .5), atol=1e-5), k
        uno = '1.gate_proj'
        def male(perche, cambia=None, **k):
            q = {a: b.clone() for a, b in L.items()}; q = cambia(q) or q if cambia else q; torch.save(q, pt); t = modello(); e = cade(fondi, t, dict(m, **k)); assert perche in e, e
            assert all(torch.equal(a, W0[n]) for n, a in pesi(t).items()), 'modello toccato da un file non valido'
        male('mancano 1, in piu 0', lambda q: q.pop(uno + 'A') is None or q); male('mancano 0, in piu 1', lambda q: q.update({'3.q_projA': q['0.q_projA']}))
        male('mancano 1, in piu 1', lambda q: q.update({'1.gate_proj.A': q.pop(uno + 'A')})); male('in 1 matrici', lambda q: q.update({uno + 'A': torch.zeros(4, IN + 1)}))
        male('in 1 matrici', lambda q: q.update({uno + 'B': q[uno + 'B'].T})); male('in 21 matrici', rango=8); male('contenuto', lambda q: [1, 2]); male('contenuto', lambda q: q.update({'x': 3}))
        male('non finiti', lambda q: q[uno + 'A'].__setitem__((0, 0), float('nan'))); male('non finiti', lambda q: q.update({uno + 'A': torch.zeros(4, IN, dtype=torch.int8)})); male('vuoto', lambda q: {a: b * 0 for a, b in q.items()})
        with open(pt, 'wb') as f: f.write(b'non un file di pesi')
        assert 'file non leggibile' in cade(fondi, modello(), m)
        class Cattivo:   # codice dentro il file: weights_only non lo esegue
            def __reduce__(self): return os.mkdir, (os.path.join(d, 'eseguito'),)
        torch.save(Cattivo(), pt); assert 'file non leggibile' in cade(fondi, modello(), m) and not os.path.exists(os.path.join(d, 'eseguito'))
        os.remove(pt); assert 'file non leggibile' in cade(fondi, modello(), m)
    print('cadenza.py: prova ok, fusione compresa', flush=True)


if __name__ == '__main__' and sys.argv[1:] == ['--prova']: prova()
