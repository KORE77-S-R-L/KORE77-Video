"""
Prototipo dei video lunghi (mini-tutorial da un articolo di Insights, 23/12): voce di Dino frase per frase, con gli stessi
modello, impostazioni, pulizia, rifinitura, dizionario e voto di Whisper dei reel (video/voce.py). Una parte delle frasi per job,
cosi le parti girano in parallelo.

  python tutorial/voce_tutorial.py tutorial/copione.json PARTE PARTI /tmp/rif.flac uscita/
Scrive uscita/f-<n>.wav (48 kHz, rifinita) e uscita/voti-<parte>.json { n: voto }. Nel log solo i voti, mai i testi.
"""
import sys, os, json
sys.path.insert(0, 'video')
import voce as V

def frasi(cop):
    out = []
    for s in cop['scene']:
        out += s.get('frasi', [])
    return out


def main(cop_f, parte, parti, rif, uscita):
    cop = json.load(open(cop_f, encoding='utf-8'))
    V.dati_voce({'diz': cop.get('diz', []), 'dino': cop.get('dino', [])})   # 24/12: il dizionario del copione sostituisce quello di voce.py (scelte di Dino escluse), come nei reel
    V.DIZ.sort(key=lambda x: -len(x[0]))
    # 23/12, audit: in 5 minuti la soglia dei reel (30) lascia passare per caso prese al bordo; nei video lunghi una presa con lo scatto
    # oltre 25 si rifa (stessa misura V.scatto). Solo questo processo: i reel restano a 30.
    V.SCATTO_MAX = float(os.environ.get('SCATTO_VOCE', '25'))
    tutte = frasi(cop)
    mie = [i for i in range(len(tutte)) if i % parti == parte]
    rifai = [int(x) - 1 for x in os.environ.get('RIFAI', '').split(',') if x.strip()]   # solo queste frasi (1 = la prima), le altre restano del run base
    if rifai: mie = [i for i in mie if i in rifai]
    scegli = os.environ.get('SCEGLI') == '1'   # 23/12, audit: fino a 6 prese per frase, tenuta quella che somiglia di piu (>= 0,48)
    if scegli: import somiglianza as S
    sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); import controllo_mix as CM   # tratto piatto per presa (23/12)
    os.makedirs(uscita, exist_ok=True)
    from chatterbox.mtl_tts import ChatterboxMultilingualTTS
    from faster_whisper import WhisperModel
    import subprocess
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', rif, '-af', V.PULIZIA, '/tmp/rif.wav'], check=True)
    m = ChatterboxMultilingualTTS.from_pretrained(device='cpu')
    if os.environ.get('ESPRESSIVITA'):   # varianti di tono dei tutorial (23/12): exaggeration e cfg al posto di 0,45 e 0,4 dei reel, V.genera invariata
        # nomi propri (23/12 notte): con "e" l except ... as e della frase non capita cancellava il valore usato da generate (NameError)
        esp_e, esp_c = (float(x) for x in os.environ['ESPRESSIVITA'].split(','))
        orig = m   # il modello vero: m diventa il Tono qui sotto, che deve chiamare questo e non se stesso
        class Tono:
            sr = orig.sr
            def generate(self, *a, **k): k.update(exaggeration=esp_e, cfg_weight=esp_c); return orig.generate(*a, **k)
        m = Tono(); print(f'tono: exaggeration {esp_e}, cfg {esp_c}', flush=True)
    wm = WhisperModel('medium', device='cpu', compute_type='int8')
    voti = {}
    som = {}
    non_capite = []   # 23/12 sera (yt-lunghi): frasi che Whisper non capisce in nessuna presa, con le parole sbagliate, per K-Hub
    for i in mie:   # 23/12 sera: la generazione di produzione V.genera (pulisci_bordi, scarto delle prese con lo scatto), mai una copia
        migliore, cadute = None, 0
        for giro in range(6 if scegli else 2):
            try: clip = V.genera(m, wm, [tutte[i]], 'reel')
            except V.Paracadute as err:
                cadute += 1; print(f'frase {i + 1} giro {giro + 1}: paracadute', flush=True)
                if cadute >= 2 and not migliore:   # la frase non si capisce: si annota e si va avanti con le altre, la parte poi si ferma
                    non_capite.append({'frase': i + 1, 'motivo': str(err.args[0]) if err.args else '', 'parole': list(err.args[1]) if len(err.args) > 1 and err.args[1] else []})
                    print(f'NON CAPITA: frase {i + 1}, parole sbagliate in tutte le prese {non_capite[-1]["parole"]}', flush=True); break
                continue
            sm = S.somiglianza(clip[0]) if scegli else 1.0
            pt = CM.piatto_frase(clip[0]); fo = fondo_presa(clip[0]); ok = presa_ok(pt, fo, CM.VICINO_PIATTO)   # 23/12 piatto da 0,22 s, 24/12 fondo sporco: si rifa
            print(f'frase {i + 1} giro {giro + 1}: somiglianza {sm:.3f} piatto {pt:.2f} s fondo {fo:.1f} dB', flush=True)
            if not migliore or (sm >= 0.48, ok, sm) > (migliore[0] >= 0.48, migliore[2], migliore[0]):   # prima la somiglianza minima, poi il piatto
                migliore = (sm, V.FRASI[-1]['voto'], ok, pt, fo); V.shutil.copyfile(clip[0], os.path.join(uscita, f'f-{i}.wav'))
            if ok and (not scegli or sm >= 0.56): break
        if not migliore: continue   # frase non capita, gia annotata
        if not migliore[2]: print(f'AVVISO: frase {i + 1} con tratto piatto ({migliore[3]:.2f} s) o fondo sporco ({migliore[4]:.1f} dB) in tutte le prese, tenuta la migliore', flush=True)
        voti[i] = migliore[1]
        if scegli: som[i] = round(migliore[0], 3); print(f'frase {i + 1}: tenuta la presa con somiglianza {migliore[0]:.3f}' + ('' if migliore[0] >= 0.48 else ' SOTTO 0,48'), flush=True)
    if non_capite:   # niente voti: la parte non passa e il file va all esito (solo numeri di frase e parole del copione, pubblico)
        json.dump(non_capite, open(os.path.join(uscita, f'non-capite-{parte}.json'), 'w'), ensure_ascii=False)
        print('parte', parte, 'frasi non capite:', [x['frase'] for x in non_capite], flush=True); sys.exit(4)
    json.dump(voti, open(os.path.join(uscita, f'voti-{"r" if rifai else ""}{parte}.json'), 'w'))   # le rifatte (voti-r*) si sovrappongono ai voti del run base
    print('parte', parte, 'frasi', len(mie), 'sotto 0,90:', sum(1 for v in voti.values() if v < V.SOGLIA), flush=True)


# fondo della presa (24/12, video lungo 51483426564: frase 11 a -39,5 contro -42 della finale): la stessa misura di
# misura_tutorial.fondo (rumore fuori dalla voce, split a 30 dB, 20 ms di margine) sulla presa a 16 kHz; FONDO_MAX con 2 dB di
# margine perche livella puo alzare la frase. Una presa sporca si rifa come quella con il tratto piatto.
FONDO_MAX = -44.0


def fondo_presa(p):
    import numpy as np, librosa
    x = librosa.load(p, sr=16000, mono=True)[0]
    m = np.zeros(len(x), bool)
    for a, b in librosa.effects.split(x, top_db=30, frame_length=512, hop_length=160): m[max(0, a - 320):b + 320] = True
    z = x[~m]; z = z[np.abs(z) > 1e-7]
    return float(20 * np.log10(np.sqrt(np.mean(np.square(z))) + 1e-9)) if len(z) >= int(0.06 * 16000) else float('nan')


def presa_ok(pt, fo, vicino):   # vicino = CM.VICINO_PIATTO: CM e importato dentro main, qui non si vede (24/12, run 51505670945)
    """Senza tratto piatto vicino alla soglia e senza fondo sporco (nan = niente pause da misurare, come nella finale)."""
    return pt < vicino and (fo != fo or fo <= FONDO_MAX)


def prova():
    """Senza librerie (23/12 notte, frase 34 di 51421121024): un nome legato da except ... as X in main non deve essere usato da una
    funzione annidata (Python cancella X all uscita dall except: NameError alla presa dopo). Prova anche il caso vero del tono."""
    import ast
    albero = ast.parse(open(os.path.abspath(__file__), encoding='utf-8').read())
    fm = next(n for n in albero.body if isinstance(n, ast.FunctionDef) and n.name == 'main')
    presi = {h.name for h in ast.walk(fm) if isinstance(h, ast.ExceptHandler) and h.name}
    annidate = [n for n in ast.walk(fm) if isinstance(n, (ast.FunctionDef, ast.Lambda)) and n is not fm]
    usati = {x.id for f in annidate for x in ast.walk(f) if isinstance(x, ast.Name) and isinstance(x.ctx, ast.Load)}
    assert not (presi & usati), ('nomi di except usati da funzioni annidate', sorted(presi & usati))
    # vecchio codice ricostruito: il controllo lo deve fermare
    vecchio = 'def main():\n    e = 1\n    def g(): return e\n    try: pass\n    except ValueError as e: pass\n'
    fv = ast.parse(vecchio).body[0]
    pv = {h.name for h in ast.walk(fv) if isinstance(h, ast.ExceptHandler) and h.name}
    uv = {x.id for f in ast.walk(fv) if isinstance(f, ast.FunctionDef) and f is not fv for x in ast.walk(f) if isinstance(x, ast.Name) and isinstance(x.ctx, ast.Load)}
    assert pv & uv == {'e'}
    v = 0.22; assert presa_ok(0.05, -50.0, v) and presa_ok(0.05, float('nan'), v) and not presa_ok(0.05, -39.5, v) and not presa_ok(0.05, -43.0, v) and not presa_ok(0.25, -50.0, v)
    # nessun nome globale non definito nelle funzioni del modulo (24/12: CM usato fuori da main, NameError in produzione)
    import builtins
    albero = ast.parse(open(__file__, encoding='utf-8').read()); glob = set(dir(builtins)) | {n.id for n in ast.walk(albero) if isinstance(n, ast.Name) and isinstance(n.ctx, ast.Store) and n in [x for t in albero.body if not isinstance(t, ast.FunctionDef) for x in ast.walk(t)]} | {a.asname or a.name.split('.')[0] for t in albero.body if isinstance(t, (ast.Import, ast.ImportFrom)) for a in t.names} | {t.name for t in albero.body if isinstance(t, ast.FunctionDef)}
    for fn in [t for t in albero.body if isinstance(t, ast.FunctionDef) and t.name in ('presa_ok', 'fondo_presa')]:
        loc = {a.arg for a in fn.args.args} | {n.id for n in ast.walk(fn) if isinstance(n, ast.Name) and isinstance(n.ctx, ast.Store)} | {a.asname or a.name.split('.')[0] for n in ast.walk(fn) if isinstance(n, (ast.Import, ast.ImportFrom)) for a in n.names}
        usati = {n.id for n in ast.walk(fn) if isinstance(n, ast.Name) and isinstance(n.ctx, ast.Load)}
        assert usati <= loc | glob, (fn.name, sorted(usati - loc - glob))
    print('prova di voce_tutorial: ok (nessun nome di except usato da funzioni annidate)', flush=True)


if __name__ == '__main__' and sys.argv[1:] == ['--prova']:
    prova()
elif __name__ == '__main__':
    main(sys.argv[1], int(sys.argv[2]), int(sys.argv[3]), sys.argv[4], sys.argv[5])
