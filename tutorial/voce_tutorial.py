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

def a16(p):
    import librosa
    return librosa.load(p, sr=16000, mono=True)[0]


def frasi(cop):
    out = []
    for s in cop['scene']:
        out += s.get('frasi', [])
    return out


def main(cop_f, parte, parti, rif, uscita):
    cop = json.load(open(cop_f, encoding='utf-8'))
    for a, b in cop.get('diz', []):
        if a.lower() not in dict(V.DIZ): V.DIZ.append((a.lower(), b))
    # grafie di prova solo per le frasi di questo run (23/12 notte, audit: marketplace senza t), es. GRAFIE=marketplace=marchiplèis
    for voce_g in [x for x in os.environ.get('GRAFIE', '').split(';') if '=' in x]:
        a, b = voce_g.split('=', 1); V.DIZ[:] = [(p, (b if p == a else g)) for p, g in V.DIZ]; print(f'grafia di prova: {a} -> {b}', flush=True)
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
        e, c = (float(x) for x in os.environ['ESPRESSIVITA'].split(','))
        orig = m   # il modello vero: m diventa il Tono qui sotto, che deve chiamare questo e non se stesso
        class Tono:
            sr = orig.sr
            def generate(self, *a, **k): k.update(exaggeration=e, cfg_weight=c); return orig.generate(*a, **k)
        m = Tono(); print(f'tono: exaggeration {e}, cfg {c}', flush=True)
    wm = WhisperModel('medium', device='cpu', compute_type='int8')
    import pronuncia as PR   # 23/12 notte: una presa con una parola del dizionario detta diversa vale meno (stessa regola della misura)
    DIZ_T = dict(V.DIZ); DIZ_T.update({a.lower(): b for a, b in cop.get('diz', [])})
    if not PR.disponibile(): print('pronuncia: modello dei fonemi assente, scelta senza', flush=True)
    voti = {}
    som = {}
    tempi_pr = {}   # 24/12, audit: tempi delle parole del dizionario nella presa scelta, la misura usa gli stessi
    for i in mie:   # 23/12 sera: la generazione di produzione V.genera (pulisci_bordi, scarto delle prese con lo scatto), mai una copia
        migliore, cadute = None, 0
        for giro in range(6 if scegli else 2):
            try: clip = V.genera(m, wm, [tutte[i]], 'reel')
            except V.Paracadute:
                cadute += 1; print(f'frase {i + 1} giro {giro + 1}: paracadute', flush=True)
                if cadute >= 2 and not migliore: raise
                continue
            sm = S.somiglianza(clip[0]) if scegli else 1.0
            pt = CM.piatto_frase(clip[0])   # 23/12, audit: una presa con un tratto piatto da 0,22 s si rifa, come lo scatto
            sb = max([x for x in CM.scatti_blocchi(clip[0]) if x is not None] or [0.0])   # stessa misura del controllo del mix (V.scatto la legge diversa)
            pr = PR.controlla(a16(clip[0]), tutte[i], wm, DIZ_T, V.voce_re) if PR.disponibile() else []
            pok = all(x[4] for x in pr)
            for x in pr: print(f'frase {i + 1} giro {giro + 1}: {x[0]} [{" ".join(x[1])}]' + ('' if x[4] else ' DIVERSA'), flush=True)
            ok = pok and pt < CM.VICINO_PIATTO and sb < CM.VICINO_SCATTO - 3   # 3 dB di margine: nella voce intera, dopo il volume, la stessa presa misura fino a 2 dB in piu
            print(f'frase {i + 1} giro {giro + 1}: somiglianza {sm:.3f} piatto {pt:.2f} s scatto {sb:.1f} dB', flush=True)
            if not migliore or (sm >= 0.48, pok, ok, sm) > (migliore[0] >= 0.48, migliore[4], migliore[2], migliore[0]):   # prima la somiglianza minima, poi la pronuncia, poi il piatto
                migliore = (sm, V.FRASI[-1]['voto'], ok, pt, pok); V.shutil.copyfile(clip[0], os.path.join(uscita, f'f-{i}.wav'))
                if pr: import soundfile as _sf; tempi_pr[i] = dict(campioni=_sf.info(clip[0]).frames, parole=list(PR.TEMPI))
            if ok and (not scegli or sm >= 0.56): break
        if not migliore[4]: print(f'AVVISO: frase {i + 1} con una parola del dizionario detta diversa in tutte le prese: la misura la fermera', flush=True)
        if not migliore[2]: print(f'AVVISO: frase {i + 1} con tratto piatto o scatto al bordo in tutte le prese ({migliore[3]:.2f} s), tenuta la migliore', flush=True)
        voti[i] = migliore[1]
        if scegli: som[i] = round(migliore[0], 3); print(f'frase {i + 1}: tenuta la presa con somiglianza {migliore[0]:.3f}' + ('' if migliore[0] >= 0.48 else ' SOTTO 0,48'), flush=True)
    json.dump(voti, open(os.path.join(uscita, f'voti-{"r" if rifai else ""}{parte}.json'), 'w'))
    if tempi_pr: json.dump(tempi_pr, open(os.path.join(uscita, f'pron-{parte}-{os.environ.get("GITHUB_RUN_ID", "locale")}.json'), 'w'))   # nome unico per strato   # le rifatte (voti-r*) si sovrappongono ai voti del run base
    print('parte', parte, 'frasi', len(mie), 'sotto 0,90:', sum(1 for v in voti.values() if v < V.SOGLIA), flush=True)


if __name__ == '__main__':
    main(sys.argv[1], int(sys.argv[2]), int(sys.argv[3]), sys.argv[4], sys.argv[5])
