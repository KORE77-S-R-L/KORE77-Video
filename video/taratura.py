"""
Taratura delle parole della voce di Dino (2026-12-23): K-Hub manda una parola (es. ERP), 2-3 frasi con {} al posto della parola e
da 1 a 10 grafie da provare (es. "i ar pi"); qui ogni grafia si legge con la voce dei reel in ogni frase, 3 prese, e Whisper la
rilegge con lo stesso voto della produzione (video/voce.py: norm, ammesse, SOGLIA). Le grafie che passano escono in mp3: Dino le
ascolta in K-Hub (Impostazioni > Social) e ne conferma una con un clic; grafia e varianti entrano nel dizionario come dati.
Gli mp3 escono solo cifrati (video/cifra.py, passo a parte nel workflow): in esito.json audio = 'tar-N.mp3.enc'.

  python video/taratura.py dati.json rif.flac   (scrive esito.json e tar-N.mp3 nella cartella corrente)
  python video/taratura.py --prova              (controlli senza modelli: dati, varianti, voto)

Passa: in ogni frase almeno 2 prese su 3 sopra SOGLIA, contando le varianti proposte. Varianti proposte: come Whisper trascrive il
solo pezzo della parola quando il resto della frase e giusto, se la stessa trascrizione torna in almeno 2 prese di 2 frasi.
Repository pubblico: nel log solo indici e numeri, mai frasi o grafie.

Piu parole per run (2026-12-23, per tarare in poche ore le parole registrate da Dino): dati = { id, parole: [{ parola, frasi,
grafie }] (da 1 a 6), diz, varianti }, al massimo MAX_LETTURE letture (grafie x frasi) in tutto; esito.json = { esito, parole:
[{ parola, esito, motivo, grafie: [...] }] }, audio tar-P-G.mp3.enc. Il formato con una sola parola resta come prima.
Ogni grafia porta anche sentite: { trascrizione della sola parola: volte }, per le candidate del giro successivo.
esito.json si riscrive dopo ogni parola (esito 'parziale'): se il tempo finisce restano le parole gia fatte.
In parallelo (2026-12-23, workflow): --solo N fa solo la parola N (da 0) in un job della matrice e scrive esito.json come
{ esito, parola, grafie } con audio tar-(N+1)-G.mp3; video/unisci.py mette insieme le parti nell esito del run.
Voce nuova (2026-12-30): con metodo: 5 nei dati ogni grafia si legge con la voce dei video nuovi (video/voce5.py: stesso modello, riferimento,
testo_modello e finitura), qui conta solo se si capisce la parola. L esito della parola dice metodo: 5; senza riferimento c e un errore, mai la voce
di prima. Senza metodo, o con un altro valore, tutto resta com era e l esito non ha il campo.
"""
import sys, os, re, json, time, difflib, subprocess
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import voce as V

ID_OK = re.compile(r'taratura-[a-z0-9-]{1,51}')
FRASE_OK = re.compile(r"[A-Za-z0-9\u00c0-\u00ff {}.,;:!?'-]{3,100}")
PRESE = 3
INIZIO = time.time()
MINUTI_SOLO = 75   # una parola per job (--solo): Python ha 85 minuti in taratura.yml, 10 restano per mp3, cifratura e caricamento
MAX_PAROLE = 6
MAX_LETTURE = 40   # grafie x frasi di tutto il run: circa 1 minuto e mezzo ciascuna su CPU (3 prese e Whisper)
# voce nuova: 48-63 secondi a presa sulle frasi brevi (video lungo di prova del 30/12), quindi al massimo 20 letture (60 prese, circa un ora) a parola:
# 10 grafie con 2 frasi, 6 con 3. Le frasi restano tutte, le grafie in fondo tornano in non_provate e K-Hub le manda nel run dopo
LETTURE_5, PRESA_5 = 20, 60


class Errore(Exception):
    pass


def leggi_parola(d):
    """Una parola dei dati di K-Hub controllata: ogni campo con il suo formato, altrimenti Errore con un motivo breve."""
    if not isinstance(d, dict): raise Errore('dati non validi')
    parola = str(d.get('parola') or '').strip()
    if not V.PAROLA_OK.fullmatch(parola): raise Errore('parola non valida')
    frasi = d.get('frasi') if isinstance(d.get('frasi'), list) else []
    frasi = [str(f).strip() for f in frasi]
    if not 2 <= len(frasi) <= 3 or not all(FRASE_OK.fullmatch(f) and f.count('{}') == 1 and f.count('{') == 1 and f.count('}') == 1 for f in frasi):
        raise Errore('servono 2 o 3 frasi con {} al posto della parola')
    grafie = d.get('grafie') if isinstance(d.get('grafie'), list) else []
    grafie = list(dict.fromkeys(str(g).strip() for g in grafie))
    # fino a 10 grafie (regola di Dino del 23/12: prima di passare all italiano si provano davvero tutte le pronunce possibili)
    if not 1 <= len(grafie) <= 10 or not all(V.GRAFIA_OK.fullmatch(g) for g in grafie): raise Errore('servono da 1 a 10 grafie valide')
    return parola, frasi, grafie


def leggi(d, tetto=True):
    """Dati completi: (multi, [(parola, frasi, grafie) o Errore per parola]). Dizionario e varianti confermati entrano una volta."""
    if not isinstance(d, dict): raise Errore('dati non validi')
    multi = 'parole' in d
    elenco = d.get('parole') if multi else [d]
    if not isinstance(elenco, list) or not 1 <= len(elenco) <= MAX_PAROLE: raise Errore('servono da 1 a 6 parole')
    voci = []
    for p in elenco:
        try: voci.append(leggi_parola(p))
        except Errore as e:
            if not multi: raise
            voci.append(e)
    # tetto sulle letture: per tutto il run in fila, per parola quando ogni parola ha il suo job (--solo)
    for gruppo in ([voci] if tetto else [[v] for v in voci]):
        if sum(len(v[1]) * len(v[2]) for v in gruppo if isinstance(v, tuple)) > MAX_LETTURE: raise Errore('troppe grafie per un run')
    V.dati_voce({'diz': d.get('diz') or [], 'varianti': d.get('varianti') or {}})
    return multi, voci


def metodo5(d): return isinstance(d, dict) and d.get('metodo') == 5 and not isinstance(d.get('metodo'), bool)


def senza(parola):
    """Dizionario per la parola in prova: la sua grafia e quella da provare, non quella attuale."""
    return [(a, b) for a, b in V.DIZ if a != parola.lower()]


def pezzo(testo, parola, sentito):
    """Come Whisper ha trascritto la sola parola, se il resto della frase e uguale; None se ci sono altri errori."""
    t, s, p = V.norm(testo), V.norm(sentito), V.norm(parola)
    i0 = next((i for i in range(len(t)) if t[i:i + len(p)] == p), None)
    if i0 is None: return None
    i1 = i0 + len(p)
    fuori = []
    dentro = []
    for op, a1, a2, b1, b2 in difflib.SequenceMatcher(None, t, s, autojunk=False).get_opcodes():
        if op == 'equal':
            for k in range(a2 - a1):
                if i0 <= a1 + k < i1: dentro.append(s[b1 + k])
            continue
        if a1 >= i0 and a2 <= i1 or (a1 == a2 and i0 <= a1 <= i1): dentro.extend(s[b1:b2]); continue
        fuori.append(op)
    if fuori or not dentro: return None
    v = ' '.join(dentro)
    return None if v == ' '.join(p) or not V.GRAFIA_OK.fullmatch(v) else v


def voto(testo, sentito):
    return V.voto(testo, sentito)   # lo stesso voto della produzione (23/12: con punti e trattini tra lettere tolti)


def puro(t):
    """Parole per il voto puro (conferma automatica in K-Hub, 23/12): solo maiuscole, punteggiatura, punti e trattini tra lettere
    (U.I. = UI, e-commerce = ecommerce) e spazi multipli. Niente dizionario, numeri, varianti o ammesse."""
    t = re.sub(r'(?<=\w)[.-](?=\w)', '', str(t).lower())
    return re.sub(r'[^\w\s]', ' ', t).split()


def voto_puro(testo, sentito):
    return difflib.SequenceMatcher(None, puro(testo), puro(sentito), autojunk=False).ratio()


def parola_pura(parola, sentito):
    """Vero se Whisper ha scritto proprio la parola, con le sole normalizzazioni di puro(), parole contigue (revisione del 23/12):
    il voto puro sulla frase intera puo superare la soglia anche con la sola parola in taratura sbagliata."""
    p, s = puro(parola), puro(sentito)
    return bool(p) and any(s[i:i + len(p)] == p for i in range(len(s) - len(p) + 1))


def valuta(parola, frasi, sentiti):
    """sentiti[f][k]: trascrizione della presa k nella frase f. Varianti proposte, voti contandole ed esito."""
    in_frasi, volte, sentite = {}, {}, {}
    for f, prese in enumerate(sentiti):
        for s in prese:
            v = pezzo(frasi[f].replace('{}', parola), parola, s)
            if v:
                sentite[v] = sentite.get(v, 0) + 1
                in_frasi.setdefault(v, set()).add(f)
                volte[v] = volte.get(v, 0) + 1
    varianti = sorted(v for v in in_frasi if len(in_frasi[v]) >= 2 and volte[v] >= 2 and len(v) >= 4)   # come dati_voce in voce.py
    k = parola.lower()
    prima = list(V.VARIANTI.get(k, []))
    if varianti: V.VARIANTI[k] = prima + [v for v in varianti if v not in prima]
    try:
        voti = [[round(voto(frasi[f].replace('{}', parola), s), 2) for s in prese] for f, prese in enumerate(sentiti)]
    finally:
        if prima: V.VARIANTI[k] = prima
        else: V.VARIANTI.pop(k, None)
    puri = [[round(voto_puro(frasi[f].replace('{}', parola), s), 2) for s in prese] for f, prese in enumerate(sentiti)]
    giuste = [[parola_pura(parola, s) for s in prese] for prese in sentiti]
    passa = all(sum(1 for x in vv if x >= V.SOGLIA) >= 2 for vv in voti)
    tutti = [x for vv in voti for x in vv]
    return {'voti': voti, 'voti_puri': puri, 'parola_pura': giuste, 'media': round(sum(tutti) / len(tutti), 2), 'minimo': min(tutti), 'passa': passa, 'varianti': varianti, 'sentite': sentite}


class Nuova:
    """La voce dei video nuovi per una parola: mentre legge, il dizionario ha la grafia in prova al posto di quella confermata, come nel video vero."""
    def __init__(self, g, m): self.g, self.m = g, m

    def presa(self, parola, frase, grafia, out):
        """Scrive la presa finita, come esce nei video; False se e vuota."""
        import voce5
        testo, prima = frase.replace('{}', parola), list(V.DIZ)
        V.DIZ[:] = sorted(senza(parola) + [(parola.lower(), grafia)], key=lambda x: -len(x[0]))
        try:
            detto, cambiate = voce5.testo_modello(V, testo); w = self.g.grezza(self.m, detto)
            if V.presa_vuota(w, self.m.sr): return False
            self.g.finita(w.squeeze().detach().cpu().numpy(), self.m.sr, testo, cambiate, out); return True
        finally: V.DIZ[:] = prima


def nuova(Modello, solo, rif):
    """Voce5 pronta, o Errore se il riferimento non e arrivato. Semi diversi per ogni parola, come le parti di un video lungo."""
    import voce5
    try: g = voce5.Voce5(V, rif)
    except V.Paracadute as e: raise Errore(str(e))
    g.seme += 1009 * ((solo or 0) + 1); return Nuova(g, g.carica(Modello))


def tara(m, wm, ta, parola, frasi, grafie, nome, scadenza=None, dopo=None, v5=None):
    """Tutte le grafie di una parola: voti, varianti, mp3 delle grafie che passano (nome(g) senza .enc).
    PIM e KPI del 22-23/12 (10 grafie x 3 frasi lunghe x 3 prese, 25-55 s a presa) non finivano in tempo:
    - una grafia si ferma appena una frase non puo piu avere 2 prese giuste su 3 (non passerebbe comunque, interrotta);
    - con scadenza (secondi da epoca) non si comincia una grafia che non finirebbe in tempo: restano in non_provate;
    - dopo(risultati, non_provate) dopo ogni grafia, per scrivere l esito man mano.
    v5: la voce nuova (Nuova), con il suo tetto di letture; None = la voce dei reel di sempre."""
    risultati, t0 = [], time.time()
    avanzo = grafie[max(1, LETTURE_5 // len(frasi)):] if v5 else []
    grafie = grafie[:len(grafie) - len(avanzo)]
    for g, grafia in enumerate(grafie):
        stima = max((time.time() - t0) / len(risultati) * 1.2, len(frasi) * PRESE * PRESA_5 if v5 else 0) if risultati else 0
        if scadenza and risultati and time.time() + stima > scadenza:
            if dopo: dopo(sorted(risultati, key=lambda r: (not r['passa'], -r['media'])), grafie[g:] + avanzo)
            break
        sentiti, migliori, interrotta = [], [], False
        for f, frase in enumerate(frasi):
            prese, best = [], None
            for k in range(PRESE):
                tmp, piena = f'/tmp/t-{g}-{f}-{k}.wav', True
                if v5: piena = v5.presa(parola, frase, grafia, tmp)
                else:
                    w = m.generate(V.pron(frase).replace('{}', grafia), language_id='it', audio_prompt_path='/tmp/rif.wav',
                                   exaggeration=0.55, cfg_weight=0.4, temperature=0.6)
                    ta.save(tmp, w, m.sr)
                s = '' if not piena else ' '.join(x.text for x in wm.transcribe(tmp, language='it', beam_size=5)[0]).strip()
                prese.append(s)
                vt = voto(frase.replace('{}', parola), s)
                if best is None or vt > best[0]: best = (vt, tmp)
                if sum(1 for x in prese if voto(frase.replace('{}', parola), x) >= V.SOGLIA) + PRESE - k - 1 < 2:
                    interrotta = True; break
            sentiti.append(prese)
            migliori.append(best[1])
            if interrotta: break
        r = valuta(parola, frasi, sentiti)
        if interrotta: r['passa'], r['interrotta'] = False, True
        print(f'grafia {g + 1}: voti {r["voti"]} media {r["media"]} passa {r["passa"]} varianti {len(r["varianti"])}', flush=True)
        r['grafia'], r['audio'] = grafia, None
        if r['passa']:
            out = nome(g)
            ingressi, filtri = [], []
            for i, clip in enumerate(migliori):
                ingressi += ['-i', clip]
                filtri.append(f'[{i}:a]{"" if v5 else V.PULIZIA + ","}silenceremove=start_periods=1:start_threshold=-45dB,areverse,'
                              f'silenceremove=start_periods=1:start_threshold=-45dB,areverse,apad=pad_dur=0.6[a{i}]')
            cat = ''.join(f'[a{i}]' for i in range(len(migliori))) + f'concat=n={len(migliori)}:v=0:a=1,loudnorm=I=-16:TP=-1.5[o]'
            subprocess.run(['ffmpeg', '-v', 'error', '-y'] + ingressi + ['-filter_complex', ';'.join(filtri) + ';' + cat, '-map', '[o]',
                            '-ar', '44100', '-ac', '1', '-b:a', '96k', out], check=True)
            r['audio'] = out + '.enc'
        risultati.append(r)
        for x in os.listdir('/tmp'):
            if x.startswith('t-') and x.endswith('.wav'): os.remove('/tmp/' + x)
        if dopo: dopo(sorted(risultati, key=lambda r: (not r['passa'], -r['media'])), avanzo)
    risultati.sort(key=lambda r: (not r['passa'], -r['media']))
    return risultati


def main(dati_f, rif, solo=None):
    dati = json.load(open(dati_f)); multi, voci = leggi(dati, tetto=solo is None); cinque = metodo5(dati)
    if cinque and solo is None: raise Errore('la voce nuova si prova una parola per job (--solo)')
    if solo is not None:
        if not 0 <= solo < len(voci): raise Errore('parola fuori elenco')
        if isinstance(voci[solo], Errore): raise voci[solo]
    import torchaudio as ta
    from chatterbox.mtl_tts import ChatterboxMultilingualTTS
    from faster_whisper import WhisperModel
    if cinque: v5 = nuova(ChatterboxMultilingualTTS, solo, rif); m = v5.m
    else:
        v5 = None
        subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', rif, '-af', V.PULIZIA, '/tmp/rif.wav'], check=True)
        m = ChatterboxMultilingualTTS.from_pretrained(device='cpu')
    wm = WhisperModel('medium', device='cpu', compute_type='int8')
    base = list(V.DIZ)
    if solo is not None:
        parola, frasi, grafie = voci[solo]
        V.DIZ[:] = senza(parola)
        # esito scritto dopo ogni grafia: se il job scade restano quelle finite (non_provate: grafie da rimandare)
        def dopo(fatte, non_provate):
            d = dict({'esito': 'ok', 'parola': parola, 'grafie': fatte}, **({'metodo': 5} if cinque else {}))
            if non_provate: d['non_provate'] = non_provate
            scrivi(d)
        tara(m, wm, ta, parola, frasi, grafie, lambda g: f'tar-{solo + 1}-{g + 1}.mp3', scadenza=INIZIO + MINUTI_SOLO * 60, dopo=dopo, v5=v5)
        return
    if not multi:
        parola, frasi, grafie = voci[0]
        V.DIZ[:] = senza(parola)
        scrivi({'esito': 'ok', 'parola': parola, 'grafie': tara(m, wm, ta, parola, frasi, grafie, lambda g: f'tar-{g + 1}.mp3')})
        return
    fatte = []
    for p, v in enumerate(voci):
        if isinstance(v, Errore):
            fatte.append({'parola': '', 'esito': 'errore', 'motivo': str(v), 'grafie': []})
        else:
            parola, frasi, grafie = v
            print(f'parola {p + 1}', flush=True)
            V.DIZ[:] = senza(parola)
            try:
                fatte.append({'parola': parola, 'esito': 'ok', 'grafie': tara(m, wm, ta, parola, frasi, grafie, lambda g, p=p: f'tar-{p + 1}-{g + 1}.mp3')})
            except Exception as e:
                print('dettaglio:', type(e).__name__, V.PERCORSI.sub('...', str(e))[:300], flush=True)
                fatte.append({'parola': parola, 'esito': 'errore', 'motivo': 'taratura della parola non riuscita', 'grafie': []})
            V.DIZ[:] = base
        scrivi({'esito': 'ok' if p + 1 == len(voci) else 'parziale', 'parole': fatte})


def scrivi(d):
    with open('esito.json', 'w') as f: json.dump(d, f, ensure_ascii=False, indent=1)


def prova():
    assert leggi({'parola': 'ERP', 'frasi': ['Colleghiamo Shopify al vostro {}.', 'Il {} gestisce gli ordini.'], 'grafie': ['ì ar pì', 'iarpì', 'ì ar pì']}) == \
        (False, [('ERP', ['Colleghiamo Shopify al vostro {}.', 'Il {} gestisce gli ordini.'], ['ì ar pì', 'iarpì'])])
    # piu parole: una sbagliata resta come errore, le altre si fanno; tetti di parole e letture
    multi, voci = leggi({'parole': [{'parola': 'CRM', 'frasi': ['Il {}.', 'Nel {} ci sono i dati.'], 'grafie': ['sì ar èm']},
                                    {'parola': 'PIM', 'frasi': ['Il {}.'], 'grafie': ['pìm']}]})
    assert multi and voci[0][0] == 'CRM' and isinstance(voci[1], Errore)
    for cattivo in [{'parole': []}, {'parole': [{}] * 7}, {'parole': 'x'},
                    {'parole': [{'parola': 'W' + str(i), 'frasi': ['Il {}.', 'Un {}.', 'Del {}.'], 'grafie': ['a', 'b', 'c']} for i in range(5)]}]:
        try: leggi(cattivo); assert False, cattivo
        except Errore: pass
    for cattivo in [{'parola': 'ERP', 'frasi': ['Una {}.'], 'grafie': ['a']},
                    {'parola': 'ERP', 'frasi': ['Una {} e {}.', 'Il {}.'], 'grafie': ['a']},
                    {'parola': 'ERP', 'frasi': ['Una {}.', 'Il {} $(rm).'], 'grafie': ['a']},
                    {'parola': 'ERP', 'frasi': ['Una {}.', 'Il {}.'], 'grafie': ['a;b']},
                    {'parola': '<b>', 'frasi': ['Una {}.', 'Il {}.'], 'grafie': ['a']}, 'x']:
        try: leggi(cattivo); assert False, cattivo
        except Errore: pass
    # la parola in prova esce dal dizionario attuale, le altre restano
    diz0 = list(V.DIZ)
    V.DIZ[:] = senza('B2B')
    assert V.pron('Il {} del brand e il B2B.').replace('{}', 'bi tu bi') == 'Il bi tu bi del brènd e il B2B.'
    V.DIZ[:] = diz0
    assert pezzo('I dati arrivano nel CRM.', 'CRM', 'i dati arrivano nel siarem') == 'siarem'
    assert pezzo('I dati arrivano nel CRM.', 'CRM', 'I dati arrivano nel CRM.') is None
    assert pezzo('I dati arrivano nel CRM.', 'CRM', 'i fati arrivano nel siarem') is None
    assert pezzo('Una UI pulita.', 'UI', 'una uipulita') is None
    assert pezzo('Il canale D2C cresce.', 'D2C', 'il canale di tu si cresce.') == 'di tu si'
    # varianti: la stessa trascrizione in 2 frasi passa e alza i voti; una sola volta no
    fr = ['I dati arrivano nel {}.', 'Il {} cresce.']
    r = valuta('CRM', fr, [['i dati arrivano nel siarem', 'I dati arrivano nel CRM.', 'i dati arrivano nel siarem'],
                           ['il siarem cresce', 'il CRM cresce', 'il ciarem cresce']])
    assert r['varianti'] == ['siarem'] and r['passa'] and r['minimo'] < V.SOGLIA and r['sentite'] == {'siarem': 3, 'ciarem': 1}, r
    assert 'crm' not in V.VARIANTI
    r = valuta('CRM', fr, [['i dati arrivano nel siarem', 'I dati arrivano nel CRM.', 'i dati arrivano nel pippo'],
                           ['il pluto cresce', 'il CRM cresce', 'il ciarem cresce']])
    assert r['varianti'] == [] and not r['passa'], r
    # job paralleli: il tetto vale per parola (2 parole da 30 letture passano, in fila no)
    tante = {'parole': [{'parola': 'W' + str(i), 'frasi': ['Il {}.', 'Un {}.', 'Del {}.'], 'grafie': list('abcdefghij')} for i in range(2)]}
    try: leggi(tante); assert False
    except Errore: pass
    assert len(leggi(tante, tetto=False)[1]) == 2
    # voto puro: ogni normalizzazione ammessa ha il suo caso, e una parola diversa resta diversa
    assert voto_puro('Il CRM resta.', 'il crm resta') == 1.0                      # maiuscole
    assert voto_puro('Il CRM, oggi, resta!', 'Il CRM oggi resta.') == 1.0         # punteggiatura
    assert voto_puro('La UI conta.', 'La U.I. conta.') == 1.0                     # punti tra le lettere
    assert voto_puro('Il negozio e-commerce cresce.', 'Il negozio ecommerce cresce.') == 1.0   # trattini tra le lettere
    assert voto_puro('Il  CRM   resta.', 'Il CRM resta') == 1.0                   # spazi multipli
    assert voto_puro('Il CRM resta.', 'Il CMS resta.') < 1.0                     # parola diversa
    assert voto_puro('Il know-how resta.', 'Il nuau resta.') < V.SOGLIA          # niente varianti
    assert voto_puro('Il KORE77 cresce.', 'Il core 77 cresce.') < V.SOGLIA      # niente dizionario
    assert voto_puro('Sono trenta giorni.', 'Sono 30 giorni.') < 1.0             # niente numeri
    r = valuta('know-how', ['Il {} resta.', 'Del {} si parla.'], [['Il nuau resta.'] * 3, ['Del nuau si parla.'] * 3])
    assert r['voti'] == [[1.0] * 3] * 2 and all(x < V.SOGLIA for vv in r['voti_puri'] for x in vv), r
    assert r['parola_pura'] == [[False] * 3] * 2
    # parola pura: frase lunga con la sola parola sbagliata supera il voto puro ma non la parola pura
    f = 'Il negozio e-commerce cresce con il {} del team giusto e del metodo nuovo.'
    assert voto_puro(f.replace('{}', 'know-how'), f.replace('{}', 'nuau')) >= V.SOGLIA and not parola_pura('know-how', f.replace('{}', 'nuau'))
    assert parola_pura('know-how', f.replace('{}', 'Know-How')) and parola_pura('e-commerce', 'Il negozio ecommerce cresce.')
    assert not parola_pura('KORE77', 'Il metodo di core 77 cresce.') and parola_pura('KORE77', 'Il metodo di Kore77, cresce.')
    assert not parola_pura('UI', 'La guida conta.') and parola_pura('UI', 'La U.I. conta.')   # parole intere, non pezzi
    # tara con modello finto: grafia che non puo piu passare interrotta dopo 2 prese, scadenza che lascia grafie non provate
    class Wav: shape = (1, 16000)
    class Mod:
        sr, n, t = 16000, 0, ''
        def generate(self, t, **k): self.n += 1; self.t = t; return Wav()
    class Seg:
        def __init__(self, t): self.text = t
    class Wh:
        def transcribe(self, p, **k): return ([Seg(mod.t.replace('buona', 'CRM').replace('brutta', 'zzz'))], None)
    class Ta:
        @staticmethod
        def save(p, w, sr): open(p, 'w').close()
    mod, run, visti = Mod(), subprocess.run, []
    subprocess.run = lambda *a, **k: None
    try:
        r = tara(mod, Wh(), Ta, 'CRM', ['Il {} raccoglie i clienti.', 'Nel {} ci sono i dati.'], ['brutta', 'buona'], lambda g: f'/tmp/p-{g}.mp3')
        assert mod.n == 2 + 6, mod.n   # brutta: 2 prese e basta; buona: 2 frasi x 3 prese
        b = {x['grafia']: x for x in r}
        assert b['brutta']['interrotta'] and not b['brutta']['passa'] and b['buona']['passa'] and b['buona']['audio'] == '/tmp/p-1.mp3.enc'
        assert 'interrotta' not in b['buona'] and len(b['buona']['voti']) == 2 and len(b['brutta']['voti']) == 1
        mod.n = 0
        tara(mod, Wh(), Ta, 'CRM', ['Il {} raccoglie i clienti.'], ['buona', 'brutta', 'buona'], lambda g: f'/tmp/p-{g}.mp3',
             scadenza=time.time() - 1, dopo=lambda f, n: visti.append((len(f), n)))
        assert mod.n == 3 and visti == [(1, []), (1, ['brutta', 'buona'])], (mod.n, visti)   # la prima grafia si fa sempre
        prova_nuova(mod, Wh, Ta)
    finally:
        subprocess.run = run
    prova_aws()
    print('prova della taratura: ok')


def prova_aws():
    """Grafie di AWS da provare (2/1/2027, video/taratura-aws.json): dati che la taratura accetta cosi come sono, con la voce nuova, una run sola."""
    d = json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'taratura-aws.json'), encoding='utf-8')); diz0, var0 = list(V.DIZ), {k: list(x) for k, x in V.VARIANTI.items()}
    try: multi, voci = leggi(d, tetto=False)
    finally: V.DIZ[:] = diz0; V.VARIANTI.clear(); V.VARIANTI.update(var0)
    assert ID_OK.fullmatch(d['id']) and metodo5(d) and multi and len(voci) == 1 and not isinstance(voci[0], Errore), 'dati di AWS non validi'
    parola, frasi, grafie = voci[0]
    assert parola == 'AWS' and dict(V.DIZ)['aws'] == grafie[0] and len(frasi) * len(grafie) <= LETTURE_5, 'la grafia del dizionario e la prima, tutte le letture in una run'
    assert 'aws' not in dict(senza(parola)) and all(voto(f.replace('{}', parola), f.replace('{}', 'AWS')) == 1.0 and parola_pura(parola, f.replace('{}', 'A.W.S.')) for f in frasi)


def prova_nuova(mod, Wh, Ta):
    """Voce nuova con modello finto: dizionario con la grafia in prova solo mentre legge, tetto di letture, presa vuota, esito con il metodo."""
    import types, voce5
    assert [metodo5(x) for x in ({'metodo': 5}, {}, {'metodo': 4}, {'metodo': '5'}, {'metodo': True}, None)] == [True] + [False] * 5
    diz0, detti, grezze = list(V.DIZ), [], []
    class Suono:
        shape = (1, 16000)
        def squeeze(self): return self
        detach = cpu = numpy = squeeze
    class Finta:
        def grezza(self, m, detto): grezze.append(detto); m.t = detto.replace('caussa', 'causa').replace('buona', 'CRM').replace('brutta', 'zzz'); return Suono()
        def finita(self, y, sr, testo, cambiate, out): detti.append((testo, sorted(cambiate), dict(V.DIZ).get('crm'))); open(out, 'w').close()
    vuota, V.presa_vuota = V.presa_vuota, lambda w, sr: len(grezze) == 1
    try:
        V.DIZ[:] = senza('CRM'); base = list(V.DIZ); v5 = Nuova(Finta(), types.SimpleNamespace(sr=24000)); v5.m = mod; mod.n = 0
        r = tara(mod, Wh(), Ta, 'CRM', ['La causa sta nel {}.', 'Nel {} ci sono i dati.'], ['buona', 'brutta'], lambda g: f'/tmp/p-{g}.mp3', v5=v5)
        assert mod.n == 0 and V.DIZ == base, 'mai il modello di prima; il dizionario torna com era'
        assert grezze[0] == 'La caussa sta nel buona.' and detti[0] == ('La causa sta nel CRM.', ['causa'], 'buona'), (grezze[0], detti[0])
        assert r[0]['grafia'] == 'buona' and r[0]['passa'] and r[0]['voti'][0][0] == 0.0 and r[1]['interrotta'], r   # una presa vuota su 3 non boccia
        visti = []; tante = ['buona ' + x for x in 'abcdefghi']
        r = tara(mod, Wh(), Ta, 'CRM', ['Il {} conta.', 'Nel {} ci sono i dati.', 'Un {} fatto bene.'], tante, lambda g: f'/tmp/p-{g}.mp3', dopo=lambda f, n: visti.append(n), v5=v5)
        assert len(r) == 6 and visti[-1] == tante[6:], (len(r), visti[-1])   # 20 letture: 6 grafie con 3 frasi, le altre al run dopo
        visti = []; tara(mod, Wh(), Ta, 'CRM', ['Il {} conta.'], tante, lambda g: f'/tmp/p-{g}.mp3', scadenza=time.time() + 100, dopo=lambda f, n: visti.append(n), v5=v5)
        assert visti[-1] == tante[1:], visti   # non comincia una grafia che non finirebbe
    finally: V.presa_vuota = vuota; V.DIZ[:] = diz0
    try: nuova(None, 0, '/tmp/non-esiste/rif.flac'); assert False
    except Errore as e: assert str(e) == 'riferimento della voce nuova mancante'


if __name__ == '__main__':
    if sys.argv[1:2] == ['--prova']: prova(); sys.exit(0)
    try:
        main(sys.argv[1], sys.argv[2], int(sys.argv[4]) if sys.argv[3:4] == ['--solo'] and sys.argv[4:5] and sys.argv[4].isdigit() else None)
    except Errore as e:
        print('taratura non fatta:', e, flush=True); scrivi({'esito': 'errore', 'motivo': str(e)})
    except Exception as e:
        print('dettaglio:', type(e).__name__, V.PERCORSI.sub('...', str(e))[:300], flush=True)
        scrivi({'esito': 'errore', 'motivo': 'taratura non riuscita'})
