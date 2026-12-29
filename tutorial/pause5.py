"""
Pause fra le frasi con la voce nuova (metodo 5) nei video lunghi. Con la voce di sempre le pause sono quattro valori fissi (audio.py): in cinque
minuti si sente la macchina. Qui la pausa va da voce a voce, non da file a file (le prese nuove hanno una coda naturale di lunghezza diversa), e
dipende da come si parla: piu corta prima di "e", "ma", "quindi" e fra due frasi brevi, piu lunga dopo una frase lunga, una domanda o
a fine scena, mai due volte di fila la stessa. Stesse frasi, stesse pause: un mix rifatto torna identico.
  python tutorial/pause5.py --prova
"""
import re, sys, zlib

STACCO = 0.16   # secondi minimi fra la fine di una presa e l inizio della seguente: la rilettura (sotto_musica.TAGLIO_DOPO) non sente la vicina
BASE = {'?': 0.95, ':': 0.42, ';': 0.48, ',': 0.35}
PUNTO, FINE_SCENA = 0.62, 1.15
MINIMA, MASSIMA, UGUALI = 0.32, 1.4, 0.06
LEGAME = re.compile(r"^(?:e|ed|ma|però|quindi|così|poi|anche|perché|oppure|infatti|invece|cioè|o)\b", re.I)


def caso(testo, giro=0):
    """Da -1 a 1, sempre lo stesso per lo stesso testo."""
    return zlib.crc32(f'{giro}|{testo}'.encode()) % 2001 / 1000 - 1


def pausa(testo, dopo, prima=None):
    """Secondi di silenzio da voce a voce dopo testo. dopo: frase seguente nella stessa scena, None a fine scena. prima: la pausa precedente."""
    n, segno = len(testo.split()), testo.rstrip(' "\'»)')[-1:]
    p = BASE.get(segno, PUNTO) + max(-0.1, min(0.14, 0.012 * (n - 12)))
    if dopo is None: p = max(p, FINE_SCENA) + 0.15 * caso(testo)
    else:
        if LEGAME.match(dopo.strip()): p -= 0.13
        if n <= 7 and len(dopo.split()) <= 7: p -= 0.12
        p += 0.09 * caso(testo)
    p = max(MINIMA, min(MASSIMA, p))
    if prima is not None and abs(p - prima) < UGUALI: p = prima + (UGUALI if caso(testo, 1) > 0 or prima - UGUALI < MINIMA else -UGUALI)
    return round(p, 3)


def bordi(x, sr=16000):
    """(silenzio prima della voce, silenzio dopo) in secondi di una presa (campioni interi mono): voce entro 38 dB dal tratto piu forte, come finisci() di voce5.py."""
    q = sr // 100; e = [sum(v * v for v in x[i:i + q]) for i in range(0, len(x) - q + 1, q)]
    if not e or max(e) <= 0: return 0.0, 0.0
    s = max(e) * 10 ** -3.8; su = [i for i, v in enumerate(e) if v > s]
    return su[0] * 0.01, max(0.0, len(x) / sr - (su[-1] + 1) * 0.01)


def bordi_file(f):
    import array, subprocess
    a = array.array('h'); b = subprocess.run(['ffmpeg', '-v', 'error', '-nostdin', '-i', f, '-af', 'aformat=sample_rates=16000:channel_layouts=mono', '-f', 's16le', '-'], capture_output=True, check=True).stdout
    a.frombytes(b[:len(b) // 2 * 2]); return bordi(a)


def prova():
    lunga = 'Il sito vive su una piattaforma, il marketplace su un altra, i rivenditori su un foglio di calcolo, tutto diviso.'; m = lambda t, d: sum(pausa(f'{k} {t}', d) for k in range(60)) / 60
    assert m('Chi ha ragione?', 'Nessuno dei due, per ora, e si vede bene dai numeri.') > m('Lo stesso dato esiste in quattro versioni.', 'Nessuno dei due, per ora, e si vede bene dai numeri.') + 0.2
    assert m('Il prezzo cambia ogni volta sul sito.', 'Ma nessuno lo sa ancora davvero, in azienda, oggi.') < m('Il prezzo cambia ogni volta sul sito.', 'Nessuno lo sa ancora davvero, in azienda, a quanto pare.') - 0.1
    assert m(lunga, 'Resta da capire il perché di tutto questo lavoro.') > m('Resta un dato solo, quello giusto.', 'Resta da capire il perché di tutto questo lavoro.') and m('Fine.', None) > 1
    P, p = [], None
    for k in range(200): p = pausa(f'Frase numero {k} con qualche parola.', f'Frase numero {k + 1} con qualche parola.', p); P.append(p)
    assert all(abs(a - b) >= UGUALI - 0.0011 for a, b in zip(P, P[1:])) and all(MINIMA <= x <= MASSIMA + UGUALI for x in P), 'due pause uguali di fila'
    assert pausa('Uno.', 'Due.') == pausa('Uno.', 'Due.') and len({round(x, 2) for x in P}) > 8
    x = [0] * 1600 + [8000, -8000] * 4000 + [40, -40] * 2400; a, b = bordi(x); assert abs(a - 0.1) < 0.011 and abs(b - 0.3) < 0.011, (a, b)
    assert bordi([0] * 5000) == (0.0, 0.0)
    print('prova di pause5: ok', flush=True)


if __name__ == '__main__' and sys.argv[1:] == ['--prova']: prova()
