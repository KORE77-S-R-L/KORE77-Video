"""Difetti del controllo del mix nati o peggiorati con i gradini della musica (24/12, collaudo della rampa): confronta il log di
controllo_mix.py del mix senza gradini (A) con quello con i gradini (B). Nuovo = tipo e tempo assenti in A; peggiorato = gia in A ma
con il valore salito di oltre PEGGIO (Orchestratore: una rampa sbagliata sopra un salto gia presente non deve passare). Stampa le righe.
  python3 tutorial/difetti_nuovi.py cm2.log cm3.log        python3 tutorial/difetti_nuovi.py --prova"""
import re, sys

PEGGIO = 1.0
R = re.compile(r"^DIFETTO: (.*? a \d+:[\d.]+): (-?[\d.]+)")


def leggi(righe):
    out = {}
    for r in righe:
        m = R.match(r.strip())
        if m: out[m.group(1)] = max(out.get(m.group(1), float("-inf")), float(m.group(2)))
    return out


def nuovi(a, b):
    A, B = leggi(a), leggi(b)
    return [f"{k}: {v:g}" + ("" if k not in A else f" (prima {A[k]:g})") for k, v in B.items() if k not in A or v > A[k] + PEGGIO]


def prova():
    a = ["DIFETTO: salto nella musica a 1:30.28: 8.1 dB fra due secondi vicini", "musica: salto massimo 8.4 dB"]
    assert nuovi(a, ["DIFETTO: salto nella musica a 1:30.28: 6.4 dB fra due secondi vicini"]) == []
    assert nuovi(a, ["DIFETTO: salto nella musica a 1:30.28: 9.2 dB fra due secondi vicini"]) == ["salto nella musica a 1:30.28: 9.2 (prima 8.1)"]
    assert nuovi(a, ["DIFETTO: salto nella musica a 1:32.25: 6.3 dB fra", "DIFETTO: buco nella musica a 0:02.01: 0.45 s sotto"]) == ["salto nella musica a 1:32.25: 6.3", "buco nella musica a 0:02.01: 0.45"]
    print("prova dei difetti nuovi: ok", flush=True)


if __name__ == "__main__":
    if sys.argv[1:] == ["--prova"]: prova(); sys.exit(0)
    for x in nuovi(open(sys.argv[1]).read().splitlines(), open(sys.argv[2]).read().splitlines()): print(x)
