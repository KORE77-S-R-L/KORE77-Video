"""
Indici delle parole di un run di taratura per la matrice del workflow (2026-12-23): stampa [0, 1, ...] se i dati sono validi;
altrimenti scrive esito.json con l errore (motivo breve, niente dati nel log) e stampa [] cosi nessun job delle parole parte.
  python3 video/indici.py dati.json
"""
import sys, json, contextlib
import taratura as T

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
