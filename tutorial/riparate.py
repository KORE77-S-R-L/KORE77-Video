"""Frasi riparate nel job audio, per K-Hub (25/12, contratto con audit e yt-lunghi): campo frasi_riparate di misura.json, con esito PASSA
e NON PASSA: [{ frase: da 1, parole: [parole del copione lette male, scritte come nel copione], prese: in quante prese sono cadute,
passata: true/false }]. Le prese sono quelle del job della voce e quelle della riparazione (cadute-*.json, scritte da
voce_tutorial.py); la lettura nel mix (cadute-mix.json) conta solo se nel job della voce la frase non era caduta, cosi la stessa
presa non vale due volte. Al massimo MAX_PAROLE parole per frase: artefatti in un repo pubblico, mai una frase del copione.
  python tutorial/riparate.py MIRE CARTELLA-CADUTE MIX USCITA.json          python tutorial/riparate.py --prova"""
import sys, os, json, glob, difflib
sys.path.insert(0, 'video'); import voce as V

MAX_PAROLE = 3


def parole_sbagliate(testo, sentito):
    """Parole del testo che Whisper ha letto diverse o saltato, scritte come nel testo e senza punteggiatura ai lati. Come V.sbagliate,
    ma anche le parole italiane; varianti approvate e trattini tra lettere valgono come nel voto."""
    if V.voto(testo, sentito) >= 0.9999: return []
    pezzi = []
    for tok in testo.split():
        orig = tok.strip('.,;:!?"()\'')
        for n in V.norm(tok): pezzi.append((n, orig))
    unite = V.norm(V.unisci(sentito)); out = []
    for op, i1, i2, _, _ in difflib.SequenceMatcher(None, [n for n, _ in pezzi], V.ammesse(testo, sentito), autojunk=False).get_opcodes():
        if op not in ('replace', 'delete'): continue
        for _, orig in pezzi[i1:i2]:
            if not orig or orig in out or (V.unisci(orig) != orig and V._dentro(V.norm(V.unisci(orig)), unite)): continue
            out.append(orig)
    return out


class Ascolto:
    """Whisper che tiene il testo letto in ogni tentativo di V.genera, per le frasi non capite: genera da solo dice le parole
    straniere sbagliate in tutte le prese, non quelle italiane. Un tentativo comincia con /tmp/f.wav e i tempi delle parole; la
    seconda lettura dello stesso file (dopo pulisci_bordi) sostituisce la prima; coda e taglio della coda leggono altri file."""
    def __init__(self, wm): self.wm, self.prese = wm, []
    def transcribe(self, f, **k):
        seg, info = self.wm.transcribe(f, **k); seg = list(seg)
        if f == '/tmp/f.wav':
            t = ' '.join(s.text for s in seg)
            if k.get('word_timestamps') or not self.prese: self.prese.append(t)
            else: self.prese[-1] = t
        return seg, info
    def cadute(self, testo): return [parole_sbagliate(testo, t) for t in self.prese if V.voto(testo, t) < V.SOGLIA]


def riassumi(frasi, voce, rip, mix, sotto):
    """frasi: numeri riparati; voce, rip, mix: { 'n': [[parole di una presa], ...] }; sotto: frasi ancora sotto soglia, None = non misurate
    (non passate: la finale poi scrive l esito vero). Solo frasi con parole lette male: una riparata per la giuntura non c entra."""
    out = []
    for n in frasi:
        k = str(n); prese = voce.get(k) or mix.get(k) or []; prese = [p for p in prese + rip.get(k, []) if p]
        conta = {}
        for p in prese:
            for x in dict.fromkeys(p): conta[x] = conta.get(x, 0) + 1
        if not conta: continue
        # piu di una presa: solo le parole cadute almeno due volte, se ce ne sono; prese = la meno frequente fra quelle elencate
        scelte = [x for x in conta if conta[x] >= 2] or list(conta)
        scelte = sorted(scelte, key=lambda x: -conta[x])[:MAX_PAROLE]
        out.append({'frase': n, 'parole': scelte, 'prese': min(conta[x] for x in scelte), 'passata': sotto is not None and n not in sotto})
    return out


def leggi(cartella, nomi):
    d = {}
    for f in sorted(glob.glob(os.path.join(cartella, nomi))):
        for k, v in json.load(open(f, encoding='utf-8')).items(): d.setdefault(k, []).extend(v)
    return d


def numeri(f):
    return {int(x) for x in open(f).read().split(',') if x.strip()} if os.path.exists(f) else None


def main(mire, cad_d, mix_d, uscita):
    frasi = sorted({int(x.split(':')[0]) for x in mire.split(',') if x.strip()})
    giu, voce = numeri(os.path.join(mix_d, 'giu.txt')), numeri(os.path.join(mix_d, 'voce.txt'))
    r = riassumi(frasi, leggi(cad_d, 'cadute-[0-9]*.json'), leggi(cad_d, 'cadute-r*.json'), leggi(cad_d, 'cadute-mix.json'),
                 None if giu is None or voce is None else giu | voce)
    for f in (uscita, os.path.join(mix_d, 'riparate.json')): json.dump(r, open(f, 'w', encoding='utf-8'), ensure_ascii=False)
    print('frasi riparate per la lettura: ' + ('; '.join(f'{x["frase"]} ({", ".join(x["parole"])}, {x["prese"]} prese, ' + ('passata' if x['passata'] else 'non passata') + ')' for x in r) or 'nessuna'), flush=True)


def finale(mix_d, vm, ko_d):
    """Elenco del job audio con l esito vero: voto della frase sul video finito (vm, da 0) almeno V.SOGLIA. Copia in ko_d per il job
    esito, se il video non passa. Un elenco mancante o illeggibile vale vuoto: non fa mai cadere la misura all ultimo passo."""
    try:
        r = json.load(open(os.path.join(mix_d, 'riparate.json'), encoding='utf-8'))
        for x in r: x['passata'] = bool(vm[x['frase'] - 1] >= V.SOGLIA)
        if r: os.makedirs(ko_d, exist_ok=True); json.dump(r, open(os.path.join(ko_d, 'riparate-finale.json'), 'w', encoding='utf-8'), ensure_ascii=False)
        return r
    except FileNotFoundError: return []
    except Exception as e: print('frasi riparate: elenco non letto,', type(e).__name__, flush=True); return []


def prova():
    import tempfile
    with tempfile.TemporaryDirectory() as d:
        ko = os.path.join(d, 'ko'); f = os.path.join(d, 'riparate.json')
        assert finale(d, [1.0], ko) == [] and not os.path.exists(ko)   # nessuna riparazione
        json.dump([dict(frase=n, parole=['dati'], prese=2, passata=n == 1) for n in (1, 2)], open(f, 'w'))
        r = finale(d, [0.88, 0.90], ko); assert [x['passata'] for x in r] == [False, True], r
        assert json.load(open(os.path.join(ko, 'riparate-finale.json'))) == r
        open(f, 'w').write('{rotto'); assert finale(d, [1.0], ko) == []
    t = 'Chi ha fretta, dati alla mano, sposta il re-platforming su Shopify.'
    assert parole_sbagliate(t, t) == []
    assert parole_sbagliate(t, 'Chi ha fretta, date alla mano, esposta il replatforming su Shopify.') == ['dati', 'sposta']
    assert parole_sbagliate(t, 'Chi ha fretta, dati alla mano, sposta il re-platforming su.') == ['Shopify']
    assert parole_sbagliate('Con il know-how giusto.', 'Con il no wow giusto.') == []   # variante approvata
    from types import SimpleNamespace as N
    class W:   # tre tentativi di genera: il primo riletto dopo la pulizia, letture della coda in mezzo
        testi = iter(['tutto sbagliato', 'Chi ha fretta', 'coda', t, 'Chi ha tetta date a mano e sposta'])
        def transcribe(self, f, **k): return (N(text=x) for x in [next(self.testi)]), None
    a = Ascolto(W())
    a.transcribe('/tmp/f.wav', word_timestamps=True); a.transcribe('/tmp/f.wav'); a.transcribe('/tmp/r0.wav', word_timestamps=True)
    a.transcribe('/tmp/f.wav', word_timestamps=True); a.transcribe('/tmp/f.wav', word_timestamps=True)
    assert a.prese == ['Chi ha fretta', t, 'Chi ha tetta date a mano e sposta'], a.prese
    assert len(a.cadute(t)) == 2 and 'dati' in a.cadute(t)[1], a.cadute(t)
    # 56 di 51741906126: 0,88 nel mix, poi prese cadute sulle stesse parole; 'mano' in una sola presa non entra
    r = riassumi([12, 56, 57], {}, {'56': [['sposta', 'dati'], ['dati', 'sposta', 'mano'], ['sposta', 'dati']]}, {'56': [['sposta', 'dati']]}, set())
    assert r == [{'frase': 56, 'parole': ['sposta', 'dati'], 'prese': 4, 'passata': True}], r
    r = riassumi([3], {'3': [['uno']]}, {}, {'3': [['uno']]}, {3}); assert r == [{'frase': 3, 'parole': ['uno'], 'prese': 1, 'passata': False}], r
    assert riassumi([3], {'3': [['uno']]}, {}, {}, None)[0]['passata'] is False   # non misurata: mai passata
    r = riassumi([4], {}, {'4': [['a', 'b', 'c', 'd', 'e']] * 2}, {}, set()); assert len(r[0]['parole']) == MAX_PAROLE, r
    print('prova di riparate: ok', flush=True)


if __name__ == '__main__':
    if sys.argv[1:] == ['--prova']: prova()
    else: main(*sys.argv[1:5])
