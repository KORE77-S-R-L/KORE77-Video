"""Parole che cambiano il senso della frase (audit, 26/12): con il voto da 0,90 una parola persa su 6 passa, e puo essere un "non". Nei
video lunghi il video si ferma se manca, cambia o si aggiunge una negazione, forse, quasi, solo o un numero, ma solo se succede anche
nella voce sola: se li la parola c e, e un errore di lettura con la musica sotto e la frase va fra quelle da ascoltare, come tutte le
altre parole mancanti. Prima si rifa la presa (voce_tutorial.py, sotto_musica.py). manca_grave di voce.py resta com e: vale per i reel.
Nel log e in misura.json solo numero della frase e parole, mai la frase (repository pubblico).
  python tutorial/senso.py --prova"""
import sys, re, difflib
from collections import Counter
sys.path.insert(0, 'video'); import voce as V

CLASSI = {p: k for k, ps in {'non': 'non', 'no': 'no', 'mai': 'mai', 'senza': 'senza', 'nessuno': 'nessuno nessuna nessun', 'niente': 'niente nulla', 'neanche': 'neanche nemmeno neppure',
                             'forse': 'forse', 'quasi': 'quasi', 'solo': 'solo sola soli soltanto solamente'}.items() for p in ps.split()}
SOLO_MANCANTI = {'no'}   # in piu no: Whisper la scambia con altre parole corte (come AGGIUNTE di voce.py)
# un, uno e una restano fuori: articoli, e Whisper scrive 1 per un
_N = 'zero due tre quattro cinque sei sette otto nove dieci undici dodici tredici quattordici quindici sedici diciassette diciotto diciannove cento cent mille mila milione milioni miliardo miliardi'
NUM = re.compile('(?:' + '|'.join(sorted(_N.split() + [d + f for d in 'vent trent quarant cinquant sessant settant ottant novant'.split() for f in ('', 'a', 'i')], key=len, reverse=True)) + '|uno|un)+')
ALTRI_NUM = {'meta', 'doppio', 'doppia', 'triplo', 'tripla'}
NON_NUM = {'un', 'uno', 'cent', 'vent', 'trent'}
MAX_PAROLE = 3


def numero(p):
    return p in ALTRI_NUM or (p not in NON_NUM and bool(NUM.fullmatch(p)))


def gravi(testo, sentito):
    """[(parola, 'manca' | 'in piu')]: parole di senso e numeri diversi fra testo e lettura. Una parola cambiata vale come mancante.
    Limite: una parola di senso solo spostata nella frase non si vede."""
    a, b = V.norm(V.unisci(testo)), V.ammesse(V.unisci(testo), V.unisci(sentito)); out = []
    ne = lambda t: len(re.findall(r'\bn[éè]\b', t.lower())); ne_t, ne_s = ne(testo), ne(sentito)
    orig = [w.strip('.,;:!?"()\'').lower() for w in V.unisci(testo).split()]; ne_i = set()   # posto dei "né" del testo: norm li confonde con "ne"
    k = 0
    for w in orig:
        n = len(V.norm(w))
        if w in ('né', 'nè'): ne_i.add(k)
        k += n
    for op, i1, i2, j1, j2 in difflib.SequenceMatcher(None, a, b, autojunk=False).get_opcodes():
        if op == 'equal': continue
        A, B = a[i1:i2], b[j1:j2]; ca, cb = (Counter(CLASSI[p] for p in x if p in CLASSI) for x in (A, B))
        out += [(p, 'manca') for p in (ca - cb).elements()]
        out += [(p, 'in piu') for p in (cb - ca).elements() if p not in SOLO_MANCANTI]
        if any(i in ne_i for i in range(i1, i2)) and 'ne' not in B: out.append(('né', 'manca'))
        if 'ne' in B and 'ne' not in A and ne_s > ne_t: out.append(('né', 'in piu'))
        na, nb = ([p for p in x if numero(p)] for x in (A, B))
        if ''.join(na) != ''.join(nb):   # uniti: due mila = duemila, mille e duecento = 1200
            if na: out += [(p, 'manca') for p in na if p not in nb] or [(na[0], 'manca')]
            elif not any(re.search(r'\d', p) for p in A): out += [(p, 'in piu') for p in nb]   # non KORE77 letto Kore settantasette
    return out


# Frasi vere di Dino (audit, 27/12): oltre a quelle di gravi, condizioni, limiti e condizionali. "Se i dati non sono a posto" senza il "se"
# diventa un'affermazione che Dino non ha fatto, e in una frase lunga il voto passa. Solo per le frasi vere: per la voce ricreata gravi resta com'e.
VERE = set('se qualora purche finche quando ma pero senza mai nessuno nessuna nessun niente nulla quasi circa spesso volte puo possono tranne salvo magari'.split())
CONDIZIONALE = re.compile(r'\w+(?:ebbe|ebbero|rei|remmo)')


def vere(testo, sentito):
    """Come gravi, con in piu le parole di VERE e i condizionali, ognuno uguale solo a se stesso. Una parola spostata conta come mancante e in piu."""
    a, b = V.norm(V.unisci(testo)), V.ammesse(V.unisci(testo), V.unisci(sentito)); out = gravi(testo, sentito)
    conta = lambda x: Counter(p for p in x if p not in CLASSI and (p in VERE or CONDIZIONALE.fullmatch(p)))
    for op, i1, i2, j1, j2 in difflib.SequenceMatcher(None, a, b, autojunk=False).get_opcodes():
        if op == 'equal': continue
        ca, cb = conta(a[i1:i2]), conta(b[j1:j2])
        out += [(p, 'manca') for p in (ca - cb).elements()] + [(p, 'in piu') for p in (cb - ca).elements()]
    return out


def ferme(con, sola):
    """Le parole gravi lette male con la musica e anche nella voce sola."""
    return [x for x in con if x in sola]


def dice(g):
    return ', '.join(f'"{p}" {t}' for p, t in g[:MAX_PAROLE])


def minuto(s):
    return f'{int(s) // 60}:{int(s) % 60:02d}'


def frase(n, start, testo, sentito, sola):
    """(KO, da ascoltare) della frase n sul video finito. sola: funzione che rilegge la voce senza musica, chiamata solo se serve."""
    import riparate
    g = gravi(testo, sentito); f = ferme(g, gravi(testo, sola())) if g else []; dubbie = [x for x in g if x not in f]
    ko = [f'frase {n}: {dice(f)}, anche nella voce sola'] if f else []
    att = [f'frase {n} a {minuto(start)}: {dice(dubbie)}, solo con la musica'] if dubbie else []
    dette = {p for p, _ in g}
    altre = [p for p in riparate.parole_sbagliate(testo, sentito) if not {CLASSI.get(x, x) for x in V.norm(p)} & dette and p.lower() not in dette][:MAX_PAROLE]
    if altre: att.append(f'frase {n} a {minuto(start)}: letta male o mancante: {", ".join(altre)}')
    return ko, att


def prova():
    t = 'Il prezzo non cambia quasi mai sui tre canali del gruppo.'; g = gravi
    assert g(t, t) == [] and V.voto(t, t.replace('non ', '')) >= V.SOGLIA, 'senza la parola il voto passa: e il caso da fermare'
    for p, att in (('non ', 'non'), ('quasi ', 'quasi'), ('mai ', 'mai'), ('tre ', 'tre')): assert g(t, t.replace(p, '')) == [(att, 'manca')], (p, g(t, t.replace(p, '')))
    assert g(t, t.replace('tre', 'quattro')) == [('tre', 'manca')] and g(t, t.replace('tre', '3')) == []
    assert g('Il prezzo cambia sui canali.', 'Il prezzo non cambia sui canali.') == [('non', 'in piu')]
    for p in ('mai', 'senza', 'forse', 'quasi', 'solo', 'due', 'niente'): assert g('Il prezzo cambia sui canali.', f'Il prezzo cambia {p} sui canali.') == [(p, 'in piu')], p
    assert g('Vale solo per il sito.', 'Vale per il sito.') == [('solo', 'manca')] and g('Nessuna sorpresa in cassa.', 'Sorpresa in cassa.') == [('nessuno', 'manca')]
    assert g('Nessun ordine perso.', 'Nessuno ordine perso.') == []
    # né e ne: norm toglie gli accenti
    assert g('Né sito né negozio.', 'Ne sito ne negozio.') == [] and g('Né sito né negozio.', 'Né sito e negozio.') == [('né', 'manca')]
    assert g('Il costo cala e resta basso.', 'Il costo cala né resta basso.') == [('né', 'in piu')] and g('Il costo resta basso.', 'Il costo ne resta basso.') == []
    assert g('Il costo ne risente.', 'Il costo risente.') == []
    # stesso numero scritto in un altro modo
    for x, y in (('Con milleduecento ordini.', 'Con 1.200 ordini.'), ('Con mille e duecento ordini.', 'Con 1200 ordini.'), ('Con duemila ordini.', 'Con due mila ordini.'), ('Il venti per cento torna.', 'Il 20% torna.'),
                 ('Un cliente su due.', '1 cliente su 2.'), ('Alle otto e trenta.', 'Alle 8:30.'), ('Un milione di ordini.', '1 milione di ordini.'), ('Vendi con KORE77 oggi.', 'Vendi con Kore settantasette oggi.')): assert g(x, y) == [], (x, y, g(x, y))
    assert g('Con duemila ordini.', 'Con dodicimila ordini.') == [('duemila', 'manca')] and g('Vale la metà.', 'Vale la.') == [('meta', 'manca')]
    assert not any(numero(p) for p in 'un uno una unita canali sito secondi meno settore unico ventola'.split()) and all(numero(p) for p in 'due sei ventuno ventotto centottanta duemilacinquecento'.split())
    assert g('Il know-how resta.', 'Il no wow resta.') == []   # variante approvata: niente "no"
    # frasi vere di Dino: ogni parola tolta da una frase lunga ferma, mentre il voto da solo passerebbe
    L = 'Il nostro gruppo di lavoro {} controlla i dati del catalogo e del magazzino prima di aprire il nuovo sito ai clienti.'
    for p in ('se', 'qualora', 'purché', 'finché', 'quando', 'ma', 'però', 'senza', 'mai', 'nessuno', 'nessuna', 'niente', 'quasi', 'circa', 'spesso', 'a volte', 'può', 'potrebbe', 'dovrebbe',
              'amplificherebbe', 'servirebbero', 'dovremmo', 'non', 'forse', 'solo', 'tre'):
        con, sz = L.format(p), L.format('').replace('  ', ' ')
        assert vere(con, con) == [], p
        assert vere(con, sz) and vere(con, sz)[0][1] == 'manca' and V.voto(con, sz) >= V.SOGLIA, (p, vere(con, sz), V.voto(con, sz))
        assert vere(sz, con) and all(x[1] == 'in piu' for x in vere(sz, con)), (p, vere(sz, con))
        assert vere(con, L.format('oggi')), p
    v10 = "Se i dati non sono a posto, inserire l'AI amplificherebbe ulteriormente il problema."   # il caso vero del 27/12
    assert vere(v10, v10[3:]) == [('se', 'manca')] and g(v10, v10[3:]) == [] and vere(v10, v10.replace('ficherebbe', 'fica')) == [('amplificherebbe', 'manca')]
    assert vere(v10, v10.replace('a posto', 'apposto')) == []   # sola grafia: decide il voto
    # video finito: ferma solo se manca anche nella voce sola
    n = t.replace('non ', ''); letture = []; sola = lambda s: lambda: letture.append(1) or s
    assert frase(7, 83.4, t, t, sola(n)) == ([], []) and not letture, 'voce sola riletta senza motivo'
    assert frase(7, 83.4, t, n, sola(n)) == (['frase 7: "non" manca, anche nella voce sola'], [])
    assert frase(7, 83.4, t, n, sola(t)) == ([], ['frase 7 a 1:23: "non" manca, solo con la musica'])
    assert frase(7, 83.4, t, n, sola(t.replace('tre ', ''))) == ([], ['frase 7 a 1:23: "non" manca, solo con la musica']), 'parole diverse nelle due letture'
    assert frase(7, 5, t, t.replace('gruppo', 'grumo'), sola(t)) == ([], ['frase 7 a 0:05: letta male o mancante: gruppo'])
    k, a = frase(7, 5, t, 'Altro.', sola('Altro.')); assert k and all(len(x.split(': ')[-1].split(', ')) <= MAX_PAROLE + 1 for x in k + a), (k, a)
    # collegamenti: senza, il controllo non vale niente
    d = __file__.replace('senso.py', ''); src = {f: open(d + f + '.py', encoding='utf-8').read() for f in ('misura_tutorial', 'sotto_musica', 'voce_tutorial')}
    assert 'SE.frase(j + 1, f["start"], testi[j], sentito,' in src['misura_tutorial'] and 'for x in k_: soglia(False, x)' in src['misura_tutorial'], 'misura_tutorial.py senza il controllo'
    assert 'SE.ferme(' in src['sotto_musica'] and 'capita = mv >= V.SOGLIA and not gr' in src['voce_tutorial'], 'riprese senza il controllo'
    print('prova delle parole che cambiano il senso: ok', flush=True)


if __name__ == '__main__' and sys.argv[1:] == ['--prova']: prova()
