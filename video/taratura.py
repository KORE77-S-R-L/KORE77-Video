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
"""
import sys, os, re, json, difflib, subprocess
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import voce as V

ID_OK = re.compile(r'taratura-[a-z0-9-]{1,51}')
FRASE_OK = re.compile(r"[A-Za-z0-9\u00c0-\u00ff {}.,;:!?'-]{3,100}")
PRESE = 3


class Errore(Exception):
    pass


def leggi(d):
    """Dati di K-Hub controllati: ogni campo con il suo formato, altrimenti Errore con un motivo breve."""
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
    V.dati_voce({'diz': d.get('diz') or [], 'varianti': d.get('varianti') or {}})
    # la parola in prova non deve essere sostituita dal dizionario attuale: la sua grafia e quella da provare
    V.DIZ[:] = [(a, b) for a, b in V.DIZ if a != parola.lower()]
    return parola, frasi, grafie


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
    return difflib.SequenceMatcher(None, V.norm(testo), V.ammesse(testo, sentito)).ratio()


def valuta(parola, frasi, sentiti):
    """sentiti[f][k]: trascrizione della presa k nella frase f. Varianti proposte, voti contandole ed esito."""
    in_frasi, volte = {}, {}
    for f, prese in enumerate(sentiti):
        for s in prese:
            v = pezzo(frasi[f].replace('{}', parola), parola, s)
            if v:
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
    passa = all(sum(1 for x in vv if x >= V.SOGLIA) >= 2 for vv in voti)
    tutti = [x for vv in voti for x in vv]
    return {'voti': voti, 'media': round(sum(tutti) / len(tutti), 2), 'minimo': min(tutti), 'passa': passa, 'varianti': varianti}


def main(dati_f, rif):
    parola, frasi, grafie = leggi(json.load(open(dati_f)))
    import torchaudio as ta
    from chatterbox.mtl_tts import ChatterboxMultilingualTTS
    from faster_whisper import WhisperModel
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', rif, '-af', V.PULIZIA, '/tmp/rif.wav'], check=True)
    m = ChatterboxMultilingualTTS.from_pretrained(device='cpu')
    wm = WhisperModel('medium', device='cpu', compute_type='int8')
    risultati = []
    for g, grafia in enumerate(grafie):
        sentiti, migliori = [], []
        for f, frase in enumerate(frasi):
            prese, best = [], None
            for k in range(PRESE):
                w = m.generate(V.pron(frase).replace('{}', grafia), language_id='it', audio_prompt_path='/tmp/rif.wav',
                               exaggeration=0.45, cfg_weight=0.4, temperature=0.6)
                tmp = f'/tmp/t-{g}-{f}-{k}.wav'
                ta.save(tmp, w, m.sr)
                s = ' '.join(x.text for x in wm.transcribe(tmp, language='it', beam_size=5)[0]).strip()
                prese.append(s)
                vt = voto(frase.replace('{}', parola), s)
                if best is None or vt > best[0]: best = (vt, tmp)
            sentiti.append(prese)
            migliori.append(best[1])
        r = valuta(parola, frasi, sentiti)
        print(f'grafia {g + 1}: voti {r["voti"]} media {r["media"]} passa {r["passa"]} varianti {len(r["varianti"])}', flush=True)
        r['grafia'], r['audio'] = grafia, None
        if r['passa']:
            out = f'tar-{g + 1}.mp3'
            ingressi, filtri = [], []
            for i, clip in enumerate(migliori):
                ingressi += ['-i', clip]
                filtri.append(f'[{i}:a]{V.PULIZIA},silenceremove=start_periods=1:start_threshold=-45dB,areverse,'
                              f'silenceremove=start_periods=1:start_threshold=-45dB,areverse,apad=pad_dur=0.6[a{i}]')
            cat = ''.join(f'[a{i}]' for i in range(len(migliori))) + f'concat=n={len(migliori)}:v=0:a=1,loudnorm=I=-16:TP=-1.5[o]'
            subprocess.run(['ffmpeg', '-v', 'error', '-y'] + ingressi + ['-filter_complex', ';'.join(filtri) + ';' + cat, '-map', '[o]',
                            '-ar', '44100', '-ac', '1', '-b:a', '96k', out], check=True)
            r['audio'] = out + '.enc'
        risultati.append(r)
    for x in os.listdir('/tmp'):
        if x.startswith('t-') and x.endswith('.wav'): os.remove('/tmp/' + x)
    risultati.sort(key=lambda r: (not r['passa'], -r['media']))
    scrivi({'esito': 'ok', 'parola': parola, 'grafie': risultati})


def scrivi(d):
    with open('esito.json', 'w') as f: json.dump(d, f, ensure_ascii=False, indent=1)


def prova():
    assert leggi({'parola': 'ERP', 'frasi': ['Colleghiamo Shopify al vostro {}.', 'Il {} gestisce gli ordini.'], 'grafie': ['ì ar pì', 'iarpì', 'ì ar pì']}) == \
        ('ERP', ['Colleghiamo Shopify al vostro {}.', 'Il {} gestisce gli ordini.'], ['ì ar pì', 'iarpì'])
    for cattivo in [{'parola': 'ERP', 'frasi': ['Una {}.'], 'grafie': ['a']},
                    {'parola': 'ERP', 'frasi': ['Una {} e {}.', 'Il {}.'], 'grafie': ['a']},
                    {'parola': 'ERP', 'frasi': ['Una {}.', 'Il {} $(rm).'], 'grafie': ['a']},
                    {'parola': 'ERP', 'frasi': ['Una {}.', 'Il {}.'], 'grafie': ['a;b']},
                    {'parola': '<b>', 'frasi': ['Una {}.', 'Il {}.'], 'grafie': ['a']}, 'x']:
        try: leggi(cattivo); assert False, cattivo
        except Errore: pass
    # la parola in prova esce dal dizionario attuale, le altre restano
    diz0 = list(V.DIZ)
    leggi({'parola': 'B2B', 'frasi': ['Il {} del brand.', 'Nel {}.'], 'grafie': ['bi tu bi']})
    assert V.pron('Il {} del brand.').replace('{}', 'bi tu bi') == 'Il bi tu bi del brènd.'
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
    assert r['varianti'] == ['siarem'] and r['passa'] and r['minimo'] < V.SOGLIA, r
    assert 'crm' not in V.VARIANTI
    r = valuta('CRM', fr, [['i dati arrivano nel siarem', 'I dati arrivano nel CRM.', 'i dati arrivano nel pippo'],
                           ['il pluto cresce', 'il CRM cresce', 'il ciarem cresce']])
    assert r['varianti'] == [] and not r['passa'], r
    print('prova della taratura: ok')


if __name__ == '__main__':
    if sys.argv[1:2] == ['--prova']: prova(); sys.exit(0)
    try:
        main(sys.argv[1], sys.argv[2])
    except Errore as e:
        print('taratura non fatta:', e, flush=True); scrivi({'esito': 'errore', 'motivo': str(e)})
    except Exception as e:
        print('dettaglio:', type(e).__name__, V.PERCORSI.sub('...', str(e))[:300], flush=True)
        scrivi({'esito': 'errore', 'motivo': 'taratura non riuscita'})
