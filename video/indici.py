"""
Indici delle parole di un run di taratura per la matrice del workflow (2026-12-23): stampa [0, 1, ...] se i dati sono validi;
altrimenti scrive esito.json con l errore (motivo breve, niente dati nel log) e stampa [] cosi nessun job delle parole parte.
  python3 video/indici.py dati.json
"""
import sys, os, json, contextlib, subprocess, tempfile
import taratura as T


def prova():
    # lo stdout deve essere solo la lista, anche con dizionario e varianti nei dati che scartano voci (run del 22/12 22:20)
    d = tempfile.mkdtemp()
    dati = {'parole': [{'parola': 'CRM', 'frasi': ['Il {}.', 'Nel {} ci sono i dati.'], 'grafie': ['a']},
                       {'parola': 'PIM', 'frasi': ['Il {}.', 'Nel {} ci sono i dati.'], 'grafie': ['b']}],
            'diz': [['know-how', 'nou-au'], ['tech', 'tek'], ['<x>', 'y']], 'varianti': {'tech': ['tecco', 'te'], 'x y': 3}}
    for dd, atteso in ((dati, '[0, 1]\n'), ({'parole': 'no'}, '[]\n')):
        with open(d + '/d.json', 'w') as x: json.dump(dd, x)
        r = subprocess.run([sys.executable, os.path.abspath(__file__), d + '/d.json'], capture_output=True, text=True, cwd=d)
        assert r.returncode == 0 and r.stdout == atteso, (r.stdout, r.stderr)
    print('prova degli indici: ok')


if sys.argv[1:2] == ['--prova']: prova(); sys.exit(0)
try:
    # ogni altra stampa va su stderr: su stdout solo la lista, che il workflow passa a fromJSON (run del 22/12 22:20)
    with open(sys.argv[1]) as x, contextlib.redirect_stdout(sys.stderr): _, voci = T.leggi(json.load(x), tetto=False)
    print(json.dumps(list(range(len(voci)))))
except T.Errore as e:
    with open('esito.json', 'w') as x: json.dump({'esito': 'errore', 'motivo': str(e)}, x)
    print('[]')
except Exception:
    with open('esito.json', 'w') as x: json.dump({'esito': 'errore', 'motivo': 'dati non validi'}, x)
    print('[]')
