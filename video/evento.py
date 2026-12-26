"""Dati del workflow presi dal file dell evento (GITHUB_EVENT_PATH) e scritti in un file (2026-12-27, audit). Mai da una variabile
d ambiente: GitHub stampa le variabili nel log, che in questo repository pubblico legge chiunque. Vale per i due avvii: workflow_dispatch
(inputs.dati, testo JSON) e repository_dispatch (client_payload, oggetto). Solo libreria standard, nel log mai i dati.
  python3 -I -S video/evento.py /tmp/dati.json        python3 -I -S video/evento.py --prova
"""
import json, os, sys


def dati(ev):
    """Testo dei dati: inputs.dati se c e, altrimenti client_payload in JSON (null se manca, come faceva toJSON)."""
    ev = ev if isinstance(ev, dict) else {}
    d = (ev.get('inputs') or {}).get('dati')
    return d if isinstance(d, str) and d else json.dumps(ev.get('client_payload'), ensure_ascii=False)


def prova():
    assert dati({'inputs': {'dati': '{"id": "a"}'}}) == '{"id": "a"}'
    assert json.loads(dati({'client_payload': {'id': 'b', 'parola': 'pi\u00f9'}, 'inputs': None})) == {'id': 'b', 'parola': 'pi\u00f9'}
    assert json.loads(dati({'inputs': {'dati': ''}, 'client_payload': {'id': 'c'}})) == {'id': 'c'}
    assert dati({}) == dati(None) == dati({'inputs': {}}) == 'null'
    print('prova dell evento: ok')


if __name__ == '__main__':
    if sys.argv[1:2] == ['--prova']: prova(); sys.exit(0)
    try:
        with open(os.environ['GITHUB_EVENT_PATH'], encoding='utf-8') as x: t = dati(json.load(x))
    except Exception as e:
        print('evento non letto:', type(e).__name__); t = 'null'
    with open(sys.argv[1], 'w', encoding='utf-8') as x: x.write(t)
