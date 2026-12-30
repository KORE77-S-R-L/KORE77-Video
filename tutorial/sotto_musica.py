"""Frasi riconosciute male con la musica sotto, misurate nel job audio prima del montaggio (24/12, Orchestratore: video lungo
51483426564 fermato alla finale dalle frasi 8, 9 e 20 a 0,84, 0,86 e 0,67). Stessa misura della finale (misura_tutorial.py):
Whisper medium sul taglio della frase nel mix, voto di voce.py, soglia 0,90. Per le frasi sotto soglia rilegge lo stesso taglio
della sola voce (voce-sola.wav): se anche la voce sola e sotto, la musica non c entra e abbassarla non serve (24/12, video lungo
51514281416: frase 1 a 0,85 prima e dopo i 4 dB). Scrive mix/giu.txt (frasi da 1 con la voce sola a posto: musica piu bassa) e
mix/voce.txt (frasi sotto anche senza musica: da rifare dalla voce), separati da virgole. Nel log solo numeri di frase e voti, mai
testi (repository pubblico, audit del 24/12).
  python tutorial/sotto_musica.py copione.json mix        python tutorial/sotto_musica.py --prova
26/12 (audit): in voce.txt anche le frasi sopra soglia a cui manca, pure nella voce sola, una parola che cambia il senso (senso.py)."""
import re, sys, os, json, subprocess
sys.path.insert(0, 'video'); import voce as V

SOGLIA = 0.90
TAGLIO_PRIMA, TAGLIO_DOPO = 0.05, 0.15   # secondi prima e dopo la frase nel taglio riletto (anche voce_tutorial.rileggi, 24/12)


MARGINE_SOPRA = 20.0   # dB di voce sopra la musica oltre i quali la musica non copre la frase (audit 24/12)


# 30/12 (video lungo 52715736210): fermato alla finale dalla frase 26 a 0,78, passata nel job audio e a 1,00 nella voce sola; la 15 al
# contrario. Una lettura sola di Whisper cambia da un giro all altro: prima di bocciare si rilegge con altri due tagli
TAGLI_CONFERMA = ((0.15, 0.25), (0.25, 0.10))   # secondi prima e dopo la frase; mai dentro le frasi vicine (tagli_conferma)


def tagli_conferma(frasi, j):
    """I due tagli della frase j (da 0), accorciati a meta della pausa con le vicine: mai parole di un altra frase. Senza spazio per un
    taglio diverso dal primo la lista e vuota e la frase resta bocciata."""
    f = frasi[j]; fine = f['start'] + f['dur']
    prima = (f['start'] - (frasi[j - 1]['start'] + frasi[j - 1]['dur'])) / 2 if j else f['start']
    dopo = (frasi[j + 1]['start'] - fine) / 2 if j + 1 < len(frasi) else float('inf')
    out = [(min(a, max(prima, 0.0)), min(b, max(dopo, 0.0))) for a, b in TAGLI_CONFERMA]
    diverso = lambda x, y: abs(x[0] - y[0]) + abs(x[1] - y[1]) >= 0.05
    return out if all(diverso(x, (TAGLIO_PRIMA, TAGLIO_DOPO)) for x in out) and diverso(*out) else []


CONFERME_MAX = 8   # frasi rilette al massimo in un video: oltre, il difetto e del mix e il passo deve finire nei suoi minuti


def confermata(sola, sp, altre, gravi=()):
    """Una frase letta male con la musica passa solo se la voce sola passa, la voce sta almeno MARGINE_SOPRA dB sopra la musica e TUTTE
    e due le riletture passano la stessa soglia (due letture buone su tre) senza perdere o aggiungere una parola che cambia il senso
    (gravi: senso.py sulle riletture). Un difetto vero si ripete e resta KO."""
    return not any(gravi) and sola >= SOGLIA and sp >= MARGINE_SOPRA and len(altre) == len(TAGLI_CONFERMA) and all(v >= SOGLIA for v in altre)


def prova_conferma():
    c = confermata
    assert c(1.0, 26.0, [0.95, 1.0]) and c(0.90, 20.0, [0.90, 0.90])
    assert not c(1.0, 26.0, [0.95, 0.89]) and not c(1.0, 26.0, [0.5, 0.6]), 'una rilettura sotto soglia: resta KO'
    assert not c(0.89, 26.0, [1.0, 1.0]) and not c(1.0, 19.9, [1.0, 1.0]), 'voce sola male o musica alta: resta KO'
    assert not c(1.0, 26.0, [1.0, 1.0], [[], [('non', 'manca')]]) and c(1.0, 26.0, [1.0, 1.0], [[], []]), 'il non perso in una rilettura: resta KO'
    assert not c(1.0, 26.0, []) and not c(1.0, 26.0, [1.0]) and not c(1.0, float('nan'), [1.0, 1.0])
    F = [{'start': 1.0, 'dur': 2.0}, {'start': 4.0, 'dur': 2.0}, {'start': 6.04, 'dur': 1.0}]
    assert tagli_conferma(F, 0) == [(0.15, 0.25), (0.25, 0.10)], tagli_conferma(F, 0)
    for j in range(3):
        for a, b in tagli_conferma(F, j):
            assert j == 0 or F[j]['start'] - a >= F[j - 1]['start'] + F[j - 1]['dur'], 'taglio dentro la frase prima'
            assert j == 2 or F[j]['start'] + F[j]['dur'] + b <= F[j + 1]['start'], 'taglio dentro la frase dopo'
    G_ = [{'start': 1.0, 'dur': 1.0}, {'start': 2.02, 'dur': 1.0}, {'start': 3.04, 'dur': 1.0}]
    assert tagli_conferma(G_, 1) == [], 'attaccata alle vicine: nessuna rilettura, resta KO'
    m = open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'misura_tutorial.py'), encoding='utf-8').read()
    assert 'if SM.confermata(vsola, sp_, altre_, gravi_):' in m and "soglia(vm[-1] >= 0.9, f'frase {j + 1} con la musica sotto riletta" in m, 'misura_tutorial.py senza la conferma o senza la soglia'
    print('prova della rilettura di conferma: ok', flush=True)


def in_dissolvenza(f, dur):
    """La frase (start, dur) con la rampa del gradino piu profondo tocca la dissolvenza d ingresso o d uscita della musica (audit 24/12:
    4 dB sotto la frase 1 nella dissolvenza davano un buco nella musica al controllo del mix, creato da noi): niente gradini li."""
    import audio as A
    r = A.rampa(max(GRADINI)); a, b = f['start'] - r, f['start'] + f['dur'] + r
    return a < A.DISS_IN or b > dur - A.DISS_OUT


def scegli(vm, vs, sp=None):
    """vm: voti con la musica (frase -> voto), vs: voti della sola voce, sp: voce sopra la musica in dB per le frasi sotto soglia.
    Musica giu solo dove la voce sola passa e la voce sta meno di MARGINE_SOPRA sopra la musica; dove sta gia oltre, abbassarla non
    serve (video lungo 51621597095: frase 7 a 0,86 con la voce 29 dB sopra, Whisper cambiava una parola breve in coda) e la frase va
    alla riparazione dalla voce, come quelle sotto anche senza musica."""
    sp = sp or {}; sotto = [j for j in sorted(vm) if vm[j] < SOGLIA]
    coperta = lambda j: sp.get(j, float('-inf')) < MARGINE_SOPRA
    return ([j for j in sotto if vs.get(j, 0) >= SOGLIA and coperta(j)],
            [j for j in sotto if vs.get(j, 0) < SOGLIA or not coperta(j)])


def sopra(mix_d, T, giu):
    """Per ogni frase di giu ('n:dB,...' o 'n,...'): voce sopra la musica in dB (RMS di voce-sola.wav contro musica.wav nella frase),
    nel log dopo ogni gradino (audit 24/12: si vede che la musica non sparisce). Nessuna musica: nessuna riga."""
    p = os.path.join(mix_d, 'musica.wav')
    if not giu or not os.path.exists(p): return []
    import numpy as np, soundfile as sf
    v, sr = sf.read(os.path.join(mix_d, 'voce-sola.wav'), dtype='float64'); m, _ = sf.read(p, dtype='float64'); out = []
    for k in sorted({int(x.split(':')[0]) for x in giu.split(',') if x.split(':')[0].strip().isdigit()}):
        if not 1 <= k <= len(T['frasi']): continue
        f = T['frasi'][k - 1]; i, j = int(f['start'] * sr), int((f['start'] + f['dur']) * sr)
        rv, rm = (float(np.sqrt(np.mean(a[i:j] ** 2))) + 1e-12 for a in (v, m))
        out.append((k, 20 * np.log10(rv / rm)))
    return out


def con_musica(presa, v, m, sr, start, dur):
    """La presa nuova (mono, a sr) al posto della vecchia nel mix: portata al livello RMS della vecchia (v = voce-sola.wav, nella frase
    da start per dur secondi) e sommata alla musica del mix (m = musica.wav) da start - TAGLIO_PRIMA, con TAGLIO_PRIMA prima e
    TAGLIO_DOPO dopo, come il taglio che rilegge sotto_musica (24/12, audit: la presa nuova si tiene solo se passa con la musica sopra)."""
    import numpy as np
    a, b = int(start * sr), int((start + dur) * sr); pre, dopo = int(TAGLIO_PRIMA * sr), int(TAGLIO_DOPO * sr)
    rv = float(np.sqrt(np.mean(v[a:b] ** 2))); rp = float(np.sqrt(np.mean(presa ** 2))) + 1e-12
    n = pre + len(presa) + dopo; mu = np.zeros(n); seg = m[max(0, a - pre):max(0, a - pre) + n]; mu[:len(seg)] = seg
    y = mu.copy(); y[pre:pre + len(presa)] += presa * (rv / rp); return y


def prova_sopra():
    import tempfile, numpy as np, soundfile as sf
    d = tempfile.mkdtemp(); sr = 48000; t = np.arange(4 * sr) / sr
    sf.write(os.path.join(d, 'voce-sola.wav'), 0.2 * np.sin(2 * np.pi * 180 * t), sr); sf.write(os.path.join(d, 'musica.wav'), 0.02 * np.sin(2 * np.pi * 220 * t), sr)
    T = {'frasi': [{'start': 0.5, 'dur': 1.0}, {'start': 2.0, 'dur': 1.5}]}
    r = sopra(d, T, '2:7,9:4'); assert len(r) == 1 and r[0][0] == 2 and abs(r[0][1] - 20) < 0.1, r
    assert sopra(d, T, '') == [] and sopra(d, T, '1')[0][0] == 1
    import shutil; shutil.rmtree(d); print('prova della voce sopra la musica: ok (20,0 dB attesi)', flush=True)
    # con_musica: presa al livello della vecchia, al posto giusto, musica sotto per tutta la durata
    v = np.zeros(4 * sr); v[sr:2 * sr] = 0.1 * np.sin(2 * np.pi * 200 * t[:sr]); m = 0.01 * np.ones(4 * sr)
    pr = 0.5 * np.sin(2 * np.pi * 200 * t[:int(1.2 * sr)]); y = con_musica(pr, v, m, sr, 1.0, 1.0); pre = int(TAGLIO_PRIMA * sr)
    assert len(y) == pre + len(pr) + int(TAGLIO_DOPO * sr) and abs(y[0] - 0.01) < 1e-9 and abs(y[-1] - 0.01) < 1e-9
    assert abs(np.sqrt(np.mean((y[pre:pre + len(pr)] - 0.01) ** 2)) - np.sqrt(np.mean(v[sr:2 * sr] ** 2))) < 1e-3
    print('prova della presa nuova con la musica sotto: ok', flush=True)


def parole_lette(testo, sentito):
    """[parole lette male] per frasi_riparate (25/12, audit): un errore qui perde solo l elenco, mai la misura del mix."""
    try: import riparate; return [riparate.parole_sbagliate(testo, sentito)]
    except Exception as e: print(f'parole lette male: non raccolte ({type(e).__name__})', flush=True); return []


def prova_parole():
    assert parole_lette('Sposta i dati.', 'Esposta i dati.') == [['Sposta']]
    vero = sys.modules.get('riparate')
    try: sys.modules['riparate'] = None; assert parole_lette('Sposta i dati.', 'Esposta i dati.') == []   # import che non riesce
    finally: sys.modules['riparate'] = vero


def lettura(cop, n, sentito):
    """26/12 (audit, secondo video, frase 18): grafie che Whisper scrive diverse per lo stesso suono ("come era" per "com'era").
    copione.letture = {"18": [["come era", "com'era"]]}: vale solo per quella frase e solo per quelle parole; la soglia non cambia.
    letture si riempie a mano, con l OK di audit frase per frase: mai da K-Hub ne dal copione di Claude."""
    for a, b in cop.get('letture', {}).get(str(n), []):
        s2 = re.sub(r'\b' + re.escape(a) + r'\b', lambda m: b, sentito, flags=re.I)
        if s2 != sentito: print(f'frase {n}: lettura equivalente ammessa', flush=True)
        sentito = s2
    return sentito


def main(cop_f, mix_d):
    from faster_whisper import WhisperModel
    import senso as SE   # 26/12 (audit): parole che cambiano il senso, anche sopra soglia
    wm = WhisperModel(os.environ.get('SOTTO_MODELLO', 'medium'), device='cpu', compute_type='int8')   # tiny solo nel collaudo dell esempio
    cop = json.load(open(cop_f, encoding='utf-8')); testi = [x for s in cop['scene'] for x in s.get('frasi', [])]
    V.dati_voce({'diz': cop.get('diz', []), 'dino': cop.get('dino', [])})   # 24/12: il dizionario del copione sostituisce quello di voce.py (scelte di Dino escluse), come nei reel
    T = json.load(open(os.path.join(mix_d, 'tempi.json'))); vm, vs, lette, perse = {}, {}, {}, set()
    veri = {int(x['n']) for x in T.get('veri') or []}   # 27/12 (audit): frasi vere di Dino, solo nel mix con gli estratti; altrimenti vuoto e non cambia niente

    def leggi(f, sorgente):
        subprocess.run(['ffmpeg', '-v', 'error', '-y', '-ss', f'{max(0, f["start"] - TAGLIO_PRIMA):.3f}', '-t', f'{f["dur"] + TAGLIO_PRIMA + TAGLIO_DOPO:.3f}', '-i', os.path.join(mix_d, sorgente),
                        '-ac', '1', '-ar', '16000', '/tmp/sm.wav'], check=True)
        s_, _ = wm.transcribe('/tmp/sm.wav', language='it', beam_size=5); return ' '.join(s.text for s in s_)

    for j, f in enumerate(T['frasi']):
        s = lettura(cop, j + 1, leggi(f, 'audio.wav')); vm[j + 1] = V.voto(testi[j], s)
        if j + 1 in veri:
            gv = SE.vere(testi[j], s)
            if gv: perse.add(j + 1); print(f'musica sotto: frase vera {j + 1}, {SE.dice(gv)}: esce, resta la voce', flush=True)
        g = SE.gravi(testi[j], s)
        if vm[j + 1] < SOGLIA or g:
            lette[j + 1] = parole_lette(testi[j], s)
            s2 = lettura(cop, j + 1, leggi(f, 'voce-sola.wav')); vs[j + 1] = V.voto(testi[j], s2)
            # 24/12 (audit): solo le parole lette diverse (diverse() di voce.py), mai la trascrizione intera
            print(f'musica sotto: frase {j + 1} riletta a {vm[j + 1]:.2f}, voce sola {vs[j + 1]:.2f}; diverse con la musica: {V.diverse(testi[j], s) or "nessuna"}'
                  + (f'; senza: {V.diverse(testi[j], s2)}' if vs[j + 1] < SOGLIA else ''), flush=True)
            fe = SE.ferme(g, SE.gravi(testi[j], s2))
            if fe: perse.add(j + 1); print(f'musica sotto: frase {j + 1}, {SE.dice(fe)} anche nella voce sola: da rifare dalla voce', flush=True)
    os.remove('/tmp/sm.wav')
    abb = {int(x.split(':')[0]) for x in os.environ.get('MUSICA_GIU', '').split(',') if x.split(':')[0].strip().isdigit()}
    sp = dict(sopra(mix_d, T, ','.join(map(str, sorted(abb | {j for j in vm if vm[j] < SOGLIA})))))
    for k, x in sorted(sp.items()): print(f'musica sotto: frase {k}' + (' abbassata' if k in abb else '') + f', voce sopra la musica {x:.1f} dB', flush=True)
    for j in [j for j in vm if vm[j] < SOGLIA and vs.get(j, 0) >= SOGLIA and in_dissolvenza(T['frasi'][j - 1], T['dur'])]:
        sp[j] = float('inf'); print(f'musica sotto: frase {j} nella dissolvenza della musica, niente gradini: riparazione dalla voce', flush=True)
    giu, voce = scegli(vm, vs, sp); giu = [j for j in giu if j not in perse]; voce = sorted(set(voce) | perse)
    print(f'musica sotto: min {min(vm.values()):.2f}, sotto {SOGLIA:.2f}: {len(giu) + len(voce)}; musica piu bassa: {",".join(map(str, giu)) or "nessuna"}; '
          f'da rifare dalla voce (sotto anche senza musica o con la voce gia {MARGINE_SOPRA:.0f} dB sopra): {",".join(map(str, voce)) or "nessuna"}', flush=True)
    try: json.dump(lette, open(os.path.join(mix_d, 'lette.json'), 'w', encoding='utf-8'), ensure_ascii=False)   # 25/12: per frasi_riparate (riparate.py)
    except Exception as e: print(f'parole lette male: elenco non scritto ({type(e).__name__})', flush=True)
    open(os.path.join(mix_d, 'giu.txt'), 'w').write(','.join(map(str, giu)))
    open(os.path.join(mix_d, 'voce.txt'), 'w').write(','.join(map(str, voce)))
    # frasi da rifare con la voce sola a posto (voce gia oltre MARGINE_SOPRA): la riparazione tiene una presa nuova solo se passa con la
    # musica sopra (voce_tutorial.py, SOTTO), al massimo 2 prese; frase:voto con la musica, il punteggio di prima nel log
    open(os.path.join(mix_d, 'sopra.txt'), 'w').write(','.join(f'{j}:{vm[j]:.2f}' for j in voce if vs.get(j, 0) >= SOGLIA and j not in perse))


GRADINI = (4, 7, 10)   # dB di musica piu bassa sotto le frasi ancora sotto soglia (audit 24/12); al tetto la frase resta KO


def gradino(liv, giu):
    """Liv 'n:dB,...' con le frasi di giu ('n,...') al gradino successivo al loro (la prima volta GRADINI[0]); '' se sono gia tutte al tetto."""
    d = {int(k): float(v) for k, _, v in (x.partition(':') for x in liv.split(',') if x)}
    su = {int(k) for k in giu.split(',') if k.strip().isdigit()}
    mosse = False
    for k in su:
        dopo = [g for g in GRADINI if g > d.get(k, 0)]
        if dopo: d[k] = dopo[0]; mosse = True
    return ','.join(f'{k}:{d[k]:g}' for k in sorted(d)) if mosse else ''


def prova_vere():
    """27/12 (audit): main vero con Whisper e ffmpeg finti. Una condizione persa in una frase vera la fa uscire; la stessa lettura su una frase della
    voce, o in un mix senza estratti, lascia gli stessi file di sempre."""
    import tempfile, shutil, types
    frasi = ["Se i dati non sono a posto, inserire l'AI amplificherebbe ulteriormente il problema.", 'Il sito resta aperto anche durante il passaggio.']
    d = tempfile.mkdtemp(); cop = os.path.join(d, 'c.json'); json.dump({'scene': [{'frasi': frasi}]}, open(cop, 'w', encoding='utf-8')); vero, fw, tg = subprocess.run, sys.modules.get('faster_whisper'), os.environ.pop('MUSICA_GIU', None)
    def giro(veri, sente):
        T = {'dur': 20, 'frasi': [{'start': 5.0, 'dur': 5.0}, {'start': 11.0, 'dur': 3.0}]}
        if veri is not None: T['veri'] = veri
        json.dump(T, open(os.path.join(d, 'tempi.json'), 'w')); ora = []
        class WM:
            def __init__(s, *a, **k): pass
            def transcribe(s, *a, **k): return [types.SimpleNamespace(text=sente(ora[-1]))], None
        def finto(c, **k): ora.append((0 if float(c[c.index('-ss') + 1]) < 10 else 1, 'sola' if 'voce-sola' in c[c.index('-i') + 1] else 'mix')); open('/tmp/sm.wav', 'w').close()
        subprocess.run = finto; sys.modules['faster_whisper'] = types.SimpleNamespace(WhisperModel=WM)
        try: main(cop, d)
        finally:
            subprocess.run = vero
            if fw is None: sys.modules.pop('faster_whisper', None)
            else: sys.modules['faster_whisper'] = fw
        return {x: open(os.path.join(d, x), encoding='utf-8').read() for x in ('giu.txt', 'voce.txt', 'sopra.txt', 'lette.json')}
    try:
        giusta, senza = (lambda x: frasi[x[0]]), (lambda x: frasi[0][3:] if x[0] == 0 else frasi[1]); solo_mix = lambda x: frasi[0][3:] if x == (0, 'mix') else frasi[x[0]]
        base = giro(None, senza); assert base == {'giu.txt': '', 'voce.txt': '', 'sopra.txt': '', 'lette.json': '{}'}, base   # il buco: il voto passa
        assert giro([], senza) == base and giro([{'n': 2, 'id': 'E1'}], senza) == base, 'la voce ricreata non cambia'
        assert giro([{'n': 1, 'id': 'E10'}], giusta) == base
        assert giro([{'n': 1, 'id': 'E10'}], senza)['voce.txt'] == '1' and giro([{'n': 1, 'id': 'E10'}], solo_mix)['voce.txt'] == '1', 'esce anche se la parola si perde solo con la musica'
    finally:
        shutil.rmtree(d)
        if tg is not None: os.environ['MUSICA_GIU'] = tg
    print('prova delle frasi vere (condizioni perse): ok', flush=True)


def prova():
    c_ = {'letture': {'18': [['come era', "com'era"]]}}; testo_ = "La grafica e rimasta com'era."
    assert lettura(c_, 18, 'La grafica e rimasta Come era.') == testo_ and lettura(c_, 17, 'rimasta come era') == 'rimasta come era' and lettura({}, 18, 'come era') == 'come era'
    assert lettura(c_, 18, 'come eravamo') == 'come eravamo'
    T_ = {'start': 1.0, 'dur': 2.0}; assert in_dissolvenza(T_, 100) and in_dissolvenza({'start': 95.0, 'dur': 2.0}, 100) and not in_dissolvenza({'start': 50.0, 'dur': 2.0}, 100)
    assert scegli({7: 0.86, 35: 0.89}, {7: 1.0, 35: 1.0}, {7: 22.0, 35: 15.0}) == ([35], [7])   # la 7 gia oltre il margine: riparazione
    assert scegli({7: 0.86}, {7: 1.0}, {7: 19.9}) == ([7], []) and scegli({7: 0.86}, {7: 0.8}, {7: 5.0}) == ([], [7])
    assert gradino('', '32') == '32:4' and gradino('32:4', '32') == '32:7' and gradino('32:7,21:4', '32') == '21:4,32:10'
    assert gradino('32:10', '32') == '' and gradino('21:4,32:10', '32,21') == '21:7,32:10'
    assert scegli({1: 0.85, 2: 1.0, 3: 0.67}, {1: 0.85, 3: 1.0}) == ([3], [1])   # la 1 (anche senza musica) non abbassa la musica
    assert scegli({1: 1.0}, {}) == ([], [])
    assert scegli({4: 0.8}, {4: 0.9}) == ([4], [])
    print('prova di sotto_musica (scelta): ok', flush=True)


if __name__ == '__main__':
    if sys.argv[1:] == ['--prova']: prova(); prova_parole(); prova_vere(); prova_conferma(); sys.exit(0)
    if sys.argv[1:] == ['--prova-sopra']: prova_sopra(); sys.exit(0)
    if sys.argv[1:2] == ['--gradino']: print(gradino(*sys.argv[2:4])); sys.exit(0)
    main(*sys.argv[1:3])
