"""
Prototipo dei video lunghi (mini-tutorial da un articolo di Insights, 23/12): voce di Dino frase per frase, con gli stessi
modello, impostazioni, pulizia, rifinitura, dizionario e voto di Whisper dei reel (video/voce.py). Una parte delle frasi per job,
cosi le parti girano in parallelo.

  python tutorial/voce_tutorial.py tutorial/copione.json PARTE PARTI /tmp/rif.flac uscita/
Scrive uscita/f-<n>.wav (48 kHz, rifinita) e uscita/voti-<parte>.json { n: voto }. Nel log solo i voti, mai i testi.
"""
import sys, os, re, json, time
sys.path.insert(0, 'video')
import voce as V

# rifacimenti dentro il job della voce (24/12, Orchestratore): una frase incerta o che non si attacca alle vicine si rifa con prese
# nuove fino a GIRI, tenuta la migliore; tetto per parte (GIRI_EXTRA_MAX giri oltre il primo, nessun giro in piu dopo MINUTI_EXTRA
# minuti dall avvio: il passo Voce ha 55 minuti, il job 75)
GIRI = 6
# 25/12 (audit): una regola sola sul piu basso fra il voto di V.genera e la rilettura, che ora leggono la stessa presa finita: da 0,90
# accettabile, da RV_COMODO comoda, in mezzo un solo secondo tentativo, sotto 0,90 si rifa fino a GIRI. Prima c era VOTO_SICURO = 0,95 sul
# voto di genera, nato per la 12 e la 32 di 51541037304: 0,93 e 0,91 sulla presa grezza, 0,81 e 0,85 nella finale. Ora le coprono la
# rilettura con la misura della finale, il secondo tentativo e la riparazione nel mix; con il voto sulla presa finita avrebbe rifatto
# fino a 6 volte prese a 0,94 con la voce giusta (12, 36 e 56 di 51741906126, misurate da yt-lunghi)
GIRI_EXTRA_MAX = 10
MINUTI_EXTRA = 40
GIRI_SOTTO = 2   # 24/12 (audit): prese nuove al massimo per una frase rifatta perche Whisper la legge male solo con la musica sotto
# 25/12 (audit; video lungo 51727554821): 5 frasi su 59 tenute al primo giro con la rilettura della voce sola fra 0,90 e 0,92, e la 56
# (0,91) caduta a 0,85 con la musica dopo il mix nuovo della riparazione. Sotto RV_COMODO una presa accettabile non ferma piu il giro:
# al massimo un'altra presa, una volta sola per frase, dentro puo_rifare(); la seconda resta solo se sostituisce() la vuole
# Da 0,93 a 0,96 (25/12, audit): lo stesso audio riceve voti diversi su runner diversi. Su 59 prese del lungo 51741906126 ne cambiano 4,
# fino a 0,07 (1,00 -> 0,93), e la 56 passa da 0,94 a 0,88, sotto soglia; quelle a 0,97 restano 0,97. Causa cercata e NON chiusa (run
# 51760916107, 51763447937): esclusi ordine delle letture, modello ricaricato, temperatura, numero di fili; forzare le istruzioni non
# rende uguali i voti e float32, uguale nei runner provati, costa il doppio. Non riaprire la ricerca: il margine e qui, la soglia resta 0,90
RV_COMODO = 0.96
GIRI_SOLO_SM = 3   # una presa che passa tutto con somiglianza fra 0,48 e 0,56: al massimo 3 giri, fuori dal tetto dei giri in piu
# riparazione nel job audio (24/12, audit): la presa rifatta non deve cambiare la durata della frase oltre la tolleranza, perche
# linea del tempo del montaggio e avatar sono costruiti sulle durate; DURATE = '12:5.90,33:4.80' (secondi della presa di prima)
DURATA_MIN_S, DURATA_PCT = 0.5, 0.15


def durata_ok(d, prima):
    return prima is None or abs(d - prima) <= max(DURATA_MIN_S, DURATA_PCT * prima)


def basta(tutto, sm_ok, mv, fatte):
    """Il giro della frase si ferma: presa che passa tutto, somiglianza a posto e voto comodo (o gia una presa in piu fatta). mv = il piu
    basso fra voto di genera e rilettura."""
    return tutto and sm_ok and (mv >= RV_COMODO or fatte >= 2)


def sostituisce(chiave, prima, in_piu, passa, rv, rv_prima):
    """La presa nuova prende il posto di quella tenuta. Con una presa gia accettabile (in_piu: secondo tentativo per la sola rilettura)
    solo se passa tutti i controlli, somiglianza comoda compresa, e la rilettura e davvero piu alta: a parita resta la prima (audit)."""
    return (passa and rv > rv_prima) if in_piu else chiave > prima


def puo_rifare(extra, secondi):
    return extra < GIRI_EXTRA_MAX and secondi < MINUTI_EXTRA * 60


def scelta(sm, ok, capita, unita, rv, eg, tiene=True, sporca=0.0, scatto=0.0):
    """Chiave della presa migliore: somiglianza minima (una voce che non sembra Dino non vince mai per la sola pronuncia), poi la presa
    che passa tutto, poi capita (pronuncia), pulita (piatto e fondo), unita alle vicine, durata tenuta, rilettura piu alta, salto piu
    piccolo, piu somigliante. 30/12: fra prese con lo scatto oltre il limite la meno sporca (sporca = 0 per tutte le altre: ordine di
    sempre); a parita di tutto quella con lo scatto piu basso."""
    return (sm >= 0.48, ok and capita and unita and tiene, capita, ok, unita, tiene, -sporca, rv, -eg, sm, -scatto)


def rileggi(wm, p, testo):
    """Voto della presa con la misura della finale e di sotto_musica.py: Whisper medium (beam 5) sul taglio della frase con
    TAGLIO_PRIMA secondi prima e TAGLIO_DOPO dopo (qui silenzio: nel mix sono le pause fra le frasi), mono a 16 kHz. (voto, sentito)"""
    import subprocess, sotto_musica as SM
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', p, '-af', f'adelay={round(SM.TAGLIO_PRIMA * 1000)}:all=1,apad=pad_dur={SM.TAGLIO_DOPO}',
                    '-ac', '1', '-ar', '16000', '/tmp/rl.wav'], check=True)
    s_, _ = wm.transcribe('/tmp/rl.wav', language='it', beam_size=5); sentito = ' '.join(s.text for s in s_); os.remove('/tmp/rl.wav')
    return V.voto(testo, sentito), sentito

def rileggi_musica(wm, p, testo, mix_d, f):
    """Come rileggi, ma con la presa nuova messa nel mix al posto della vecchia (sotto_musica.con_musica): voto e sentito."""
    import subprocess, numpy as np, soundfile as sf, sotto_musica as SM
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', p, '-ac', '1', '-ar', '48000', '-c:a', 'pcm_f32le', '/tmp/rm.wav'], check=True)
    x, sr = sf.read('/tmp/rm.wav', dtype='float64')
    v, _ = sf.read(os.path.join(mix_d, 'voce-sola.wav'), dtype='float64'); m, _ = sf.read(os.path.join(mix_d, 'musica.wav'), dtype='float64')
    v, m = (a.mean(axis=1) if a.ndim > 1 else a for a in (v, m))
    sf.write('/tmp/rm.wav', SM.con_musica(x, v, m, sr, f['start'], f['dur']).astype(np.float32), sr)
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', '/tmp/rm.wav', '-ac', '1', '-ar', '16000', '/tmp/rl.wav'], check=True); os.remove('/tmp/rm.wav')
    s_, _ = wm.transcribe('/tmp/rl.wav', language='it', beam_size=5); sentito = ' '.join(s.text for s in s_); os.remove('/tmp/rl.wav')
    return V.voto(testo, sentito), sentito


class Raccolta:
    """Whisper per V.genera che tiene il testo letto in ogni tentativo, e le parole su cui cadono le prese per frasi_riparate di
    misura.json (25/12). Informazione accessoria (audit): un errore qui perde solo l elenco, con una riga nel log, mai le prese ne i voti;
    gli errori veri di Whisper passano. Conta la lettura che da il voto, una per tentativo: la presa finita /tmp/r<k>.wav senza i tempi
    delle parole. Non contano la presa grezza (/tmp/f.wav, solo per i tempi), coda() sullo stesso r<k>.wav con i tempi e il taglio
    della coda (/tmp/rt.wav)."""
    def __init__(self, wm):
        self.wm, self.prese, self.cadute, self.rotta = wm, [], {}, False

    def sicuro(self, fa):
        try: return fa()
        except Exception as err:
            if not self.rotta: print(f'parole delle prese cadute: non raccolte ({type(err).__name__})', flush=True)
            self.rotta = True; self.cadute = {}

    def transcribe(self, *a, **k):
        seg, info = self.wm.transcribe(*a, **k); seg = list(seg)
        self.sicuro(lambda: self.annota(a[0], k, seg)); return seg, info

    def annota(self, f, k, seg):
        if re.fullmatch(r'/tmp/r\d+\.wav', str(f)) and not k.get('word_timestamps'): self.prese.append(' '.join(s.text for s in seg))

    def paracadute(self, n, testo):
        """Tutti i tentativi di genera sotto soglia: ognuno e una presa caduta."""
        def fa():
            import riparate as R
            self.cadute.setdefault(n, []).extend(R.parole_sbagliate(testo, t) for t in self.prese if V.voto(testo, t) < V.SOGLIA)
        self.sicuro(fa)

    def presa(self, n, testo, letta):
        def fa():
            import riparate as R
            self.cadute.setdefault(n, []).append(R.parole_sbagliate(testo, letta))
        self.sicuro(fa)

    def scrivi(self, f):
        def fa():
            with open(f, 'w', encoding='utf-8') as o: json.dump({} if self.rotta else self.cadute, o, ensure_ascii=False)
            if self.cadute: print(f'parole delle prese cadute: raccolte per {len(self.cadute)} frasi', flush=True)
        self.sicuro(fa)


def prova_raccolta():
    import tempfile
    from types import SimpleNamespace as N
    t = 'Chi ha fretta, dati alla mano, sposta tutto.'; TEMPI = {'word_timestamps': True}
    # tre tentativi di V.genera: grezza con i tempi, finita votata, coda con i tempi; poi il taglio della coda. Il primo e buono da
    # grezzo e cade da finito (conta), il secondo cade solo da grezzo (non conta), il terzo cade
    LETTE = [('/tmp/f.wav', TEMPI, t), ('/tmp/r0.wav', {}, 'Chi ha fretta'), ('/tmp/r0.wav', TEMPI, 'coda'),
             ('/tmp/f.wav', TEMPI, 'tutto sbagliato'), ('/tmp/r1.wav', {}, t), ('/tmp/r1.wav', TEMPI, 'coda'),
             ('/tmp/f.wav', TEMPI, t), ('/tmp/r2.wav', {}, 'Chi ha tetta date a mano e sposta'), ('/tmp/r2.wav', TEMPI, 'coda'), ('/tmp/rt.wav', {}, 'taglio')]
    def giro():
        class W:
            def __init__(self): self.i = iter(x for _, _, x in LETTE)
            def transcribe(self, f, **k): return (N(text=x) for x in [next(self.i)]), 'info'
        r = Raccolta(W()); out = []
        for f, k, _ in LETTE:
            s, info = r.transcribe(f, **k); out.append((s[0].text, info))
        r.paracadute(7, t); r.presa(8, t, 'Chi ha fretta, date alla mano, sposta tutto.')
        with tempfile.TemporaryDirectory() as d: r.scrivi(d + '/c.json'); return r, out, json.load(open(d + '/c.json', encoding='utf-8'))
    r, out, c = giro()
    assert r.prese == ['Chi ha fretta', t, 'Chi ha tetta date a mano e sposta'] and len(c['7']) == 2 and 'dati' in c['7'][1] and c['8'] == [['dati']], (r.prese, c)
    vero = sys.modules.get('riparate')
    def rotto(*a): raise RuntimeError('prova')
    for finto in (None, N(parole_sbagliate=rotto)):   # import che non riesce, poi funzione che solleva: stesse letture, elenco vuoto
        sys.modules['riparate'] = finto
        try: r2, out2, c2 = giro()
        finally: sys.modules['riparate'] = vero
        assert out2 == out and c2 == {} and r2.rotta, (out2, c2)
    r = Raccolta(N(transcribe=lambda *a, **k: ([N()], None))); s, _ = r.transcribe('/tmp/r0.wav'); assert len(s) == 1 and r.rotta   # annotazione rotta
    r.scrivi('/cartella/che/non/esiste.json')
    try: Raccolta(N(transcribe=rotto)).transcribe('/tmp/f.wav'); raise AssertionError('errore di Whisper nascosto')
    except RuntimeError: pass


def frasi(cop):
    out = []
    for s in cop['scene']:
        out += s.get('frasi', [])
    return out


def soglia_scatto(cop):
    """23/12, audit: in 5 minuti la soglia dei reel (30) lascia passare per caso prese al bordo; nei video lunghi una presa con lo scatto
    oltre 25 si rifa (stessa misura V.scatto). Voce nuova: 28, come SCATTO_PRESA del mix; 25 resta la mira (voce5_lungo.SCATTO_MIRA): fra 25 e 28
    la presa vale solo se non ce n e una migliore (31/12: una frase su 48 ferma il video 52861942901; 2 delle 9 prese approvate stanno a 25,1)."""
    return float(os.environ.get('SCATTO_VOCE') or (28 if cop.get('metodo') == 5 else 25))


def main(cop_f, parte, parti, rif, uscita):
    cop = json.load(open(cop_f, encoding='utf-8'))
    V.dati_voce({'diz': cop.get('diz', []), 'dino': cop.get('dino', [])})   # 24/12: il dizionario del copione sostituisce quello di voce.py (scelte di Dino escluse), come nei reel
    V.DIZ.sort(key=lambda x: -len(x[0]))
    V.SCATTO_MAX = soglia_scatto(cop)   # solo questo processo: i reel restano a 30
    tutte = frasi(cop)
    if cop.get('metodo') == 5:   # voce nuova (29/12), solo se i dati di K-Hub la chiedono: lungo/prepara.js
        import voce5_lungo; return voce5_lungo.main(cop, tutte, parte, parti, rif, uscita)
    mie = [i for i in range(len(tutte)) if i % parti == parte]
    rifai = [int(x) - 1 for x in os.environ.get('RIFAI', '').split(',') if x.strip()]   # solo queste frasi (1 = la prima), le altre restano del run base
    if rifai: mie = [i for i in mie if i in rifai]
    scegli = os.environ.get('SCEGLI') == '1'   # 23/12, audit: fino a 6 prese per frase, tenuta quella che somiglia di piu (>= 0,48)
    if scegli: import somiglianza as S
    sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); import controllo_mix as CM   # tratto piatto per presa (23/12)
    import senso as SE, sotto_musica as SM
    import soundfile as sf, giunture as G, bordi as B   # 24/12: intonazione delle giunture, la stessa misura della finale e del job audio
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
    mire = G.leggi_mire(os.environ.get('MIRE', ''))   # 24/12: frasi rifatte per una giuntura, intonazione di inizio e fine a cui mirare
    durate = {int(n) - 1: float(s) for n, s in (x.split(':') for x in os.environ.get('DURATE', '').split(',') if x.strip())}
    # 24/12 (audit): frasi rifatte perche lette male solo con la musica (SOTTO 'n:voto', SOTTO_MIX = cartella del mix): al massimo
    # GIRI_SOTTO prese, ognuna con tutti i controlli della voce sola, tenuta solo se passa anche con la musica sopra (rileggi_musica)
    sotto = {int(n) - 1: float(s) for n, s in (x.split(':') for x in os.environ.get('SOTTO', '').split(',') if x.strip())}
    tempi_mix = json.load(open(os.path.join(os.environ['SOTTO_MIX'], 'tempi.json')))['frasi'] if sotto else []
    asc = Raccolta(wm)   # 25/12: parole su cui cadono le prese, per frasi_riparate di misura.json (K-Hub)
    t0, extra, giri_fatti = time.time(), 0, []
    # 30/12: una frase a posto tranne lo scatto aspetta in fondo alla fila, con la sua presa: i giri in piu e i minuti della parte vanno prima
    # alle frasi capite male, come se la misura dello scatto non ci fosse
    fila, rinviate = list(mie), {}
    for i in fila:   # 23/12 sera: la generazione di produzione V.genera (pulisci_bordi, scarto delle prese con lo scatto), mai una copia
        ripresa = i in rinviate; migliore, cadute, fatte, primo_rv, da_giro = rinviate.pop(i, (None, 0, 0, None, 0))
        for giro in range(da_giro, GIRI_SOTTO if i in sotto else GIRI if scegli else 2):
            if migliore and migliore['solo_scatto'] and not ripresa:
                rinviate[i] = (migliore, cadute, fatte, primo_rv, giro); fila.append(i); break
            if giro:   # 24/12: tetto dei rifacimenti della parte, cosi il passo resta nel suo timeout
                solo_sm = bool(migliore) and migliore['chiave'][0] and migliore['chiave'][1]   # tutto a posto, si cerca solo piu somiglianza
                if solo_sm and giro >= GIRI_SOLO_SM:
                    break   # video-tutorial (24/12): oltre il terzo giro la somiglianza da sola non consuma i giri delle frasi che non passano
                if not puo_rifare(0 if solo_sm else extra, time.time() - t0):
                    print(f'frase {i + 1}: tetto dei rifacimenti della parte ({extra} giri in piu, {(time.time() - t0) / 60:.0f} minuti), tenuta la presa migliore', flush=True); break
                if not solo_sm: extra += 1
            fatte += 1
            asc.prese = []
            try: clip = V.genera(m, asc, [tutte[i]], 'reel')
            except V.Paracadute as err:
                cadute += 1; print(f'frase {i + 1} giro {giro + 1}: paracadute', flush=True)
                asc.paracadute(i + 1, tutte[i])
                if cadute >= 2 and not migliore:   # la frase non si capisce: si annota e si va avanti con le altre, la parte poi si ferma
                    non_capite.append({'frase': i + 1, 'motivo': str(err.args[0]) if err.args else '', 'parole': list(err.args[1]) if len(err.args) > 1 and err.args[1] else []})
                    print(f'NON CAPITA: frase {i + 1}, parole sbagliate in tutte le prese {non_capite[-1]["parole"]}', flush=True); break
                continue
            # 30/12: scatto con la misura e le soglie del mix meno 2 dB; quello che TAGLIO lascia a 40 ms dal bordo si ricuce, un altro vale come presa da rifare
            sporca, scatto, riga, _ = B.pulita(clip[0])
            if riga: print(f'frase {i + 1} giro {giro + 1}: {riga}', flush=True)
            sm = S.somiglianza(clip[0]) if scegli else 1.0
            pt = CM.piatto_frase(clip[0]); fo = fondo_presa(clip[0]); ok = presa_ok(pt, fo, CM.VICINO_PIATTO) and not sporca   # 23/12 piatto da 0,22 s, 24/12 fondo sporco: si rifa
            # la presa vale con il voto di genera E la rilettura con la misura della finale sopra soglia (24/12), se no un altro giro
            vg = V.FRASI[-1]['voto']; rv, sentito = rileggi(wm, clip[0], tutte[i]); mv = min(vg, rv); gr = SE.gravi(tutte[i], SM.lettura(cop, i + 1, sentito)); capita = mv >= V.SOGLIA and not gr   # 26/12 (audit): mai una presa che perde o aggiunge un "non"
            letta = sentito if rv < V.SOGLIA or gr else None   # presa caduta alla rilettura (o, sotto, con la musica)
            if i in sotto:
                rm_, sm_ = rileggi_musica(wm, clip[0], tutte[i], os.environ['SOTTO_MIX'], tempi_mix[i]); capita = capita and rm_ >= V.SOGLIA
                if letta is None and rm_ < V.SOGLIA: letta = sm_
                print(f'frase {i + 1} tentativo {giro + 1}: con la musica prima {sotto[i]:.2f}, dopo {rm_:.2f}; diverse: {V.diverse(tutte[i], sm_) or "nessuna"}', flush=True)
            if letta is not None: asc.presa(i + 1, tutte[i], letta)
            eg = G.errore(G.bordi_file(clip[0]), mire[i]) if i in mire else 0.0; unita = eg <= G.MIRA_ST
            du = sf.info(clip[0]).duration if i in durate else None; tiene = du is None or durata_ok(du, durate[i])
            print(f'frase {i + 1} giro {giro + 1}: somiglianza {sm:.3f} piatto {pt:.2f} s fondo {fo:.1f} dB voto {vg:.2f} riletta {rv:.2f}' + (f' {SE.dice(gr)}' if gr else '')
                  + (f' giuntura {eg:.1f} st' if i in mire else '') + (f' durata {du:.2f} s (prima {durate[i]:.2f})' if du is not None else ''), flush=True)
            chiave = scelta(sm, ok, capita, unita, mv, eg, tiene, sporca, scatto)
            passa = ok and capita and unita and tiene and (not scegli or sm >= 0.56)
            if not migliore or sostituisce(chiave, migliore['chiave'], primo_rv is not None, passa, mv, migliore['mv']):
                migliore = dict(chiave=chiave, solo_scatto=bool(sporca) and sm >= 0.48 and presa_ok(pt, fo, CM.VICINO_PIATTO) and capita and unita and tiene, sm=sm, voto=vg, rv=rv, mv=mv, ok=ok, capita=capita, unita=unita, tiene=tiene, du=du, eg=eg, pt=pt, fo=fo, scatto=scatto, conta=V.conta(tutte[i], sentito))
                V.shutil.copyfile(clip[0], os.path.join(uscita, f'f-{i}.wav'))
            if basta(ok and capita and unita and tiene, not scegli or sm >= 0.56, mv, fatte): break
            if ok and capita and unita and tiene and (not scegli or sm >= 0.56) and primo_rv is None: primo_rv = mv   # presa in piu per la rilettura
            if primo_rv is not None and fatte >= 2: break   # una presa in piu al massimo, anche se non passa: resta la prima
        if i in rinviate: continue   # si riprende dopo le altre
        giri_fatti.append(fatte)
        if primo_rv is not None and migliore:   # 25/12 (audit): da guardare sul prossimo lungo, se la presa in piu serve davvero
            print(f'frase {i + 1}: voto {primo_rv:.2f} (il piu basso fra genera e rilettura) sotto {RV_COMODO}, ' + (f'presa in piu {migliore["mv"]:.2f}, tenuta la seconda' if fatte >= 2 and migliore['mv'] != primo_rv
                  else ('presa in piu fatta, tenuta la prima' if fatte >= 2 else 'presa in piu non fatta (tetto), tenuta la prima')), flush=True)
        if not migliore: continue   # frase non capita, gia annotata
        if not migliore['ok']: print(f'AVVISO: frase {i + 1} con tratto piatto ({migliore["pt"]:.2f} s) o fondo sporco ({migliore["fo"]:.1f} dB) o scatto ({migliore["scatto"]:.1f} dB) in tutte le prese, tenuta la migliore', flush=True)
        if not migliore['capita']:   # solo numeri (repository pubblico): parole in piu, mancanti e diverse della rilettura
            c = migliore['conta']; print(f'AVVISO: frase {i + 1} incerta in tutte le prese: voto {migliore["voto"]:.2f}, riletta {migliore["rv"]:.2f} '
                                         f'(parole in piu {c[0]}, mancanti {c[1]}, diverse {c[2]}), tenuta la migliore', flush=True)
        if not migliore['tiene']: print(f'AVVISO: frase {i + 1} con la durata fuori tolleranza in tutte le prese ({migliore["du"]:.2f} s contro {durate[i]:.2f}), tenuta la migliore', flush=True)
        if not migliore['unita']: print(f'AVVISO: frase {i + 1} con la giuntura a {migliore["eg"]:.1f} st in tutte le prese, tenuta la migliore', flush=True)
        voti[i] = migliore['voto']
        if scegli: som[i] = round(migliore['sm'], 3); print(f'frase {i + 1}: tenuta la presa con somiglianza {migliore["sm"]:.3f}' + ('' if migliore['sm'] >= 0.48 else ' SOTTO 0,48'), flush=True)
    if giri_fatti:   # 24/12 (video-tutorial): costo dei rifacimenti per parte, da confrontare con il tetto dei minuti
        print(f'parte {parte}: giri medi {sum(giri_fatti) / len(giri_fatti):.1f}, massimi {max(giri_fatti)}, giri in piu {extra}, {(time.time() - t0) / 60:.1f} minuti', flush=True)
    if non_capite:   # niente voti: la parte non passa e il file va all esito (solo numeri di frase e parole del copione, pubblico)
        json.dump(non_capite, open(os.path.join(uscita, f'non-capite-{parte}.json'), 'w'), ensure_ascii=False)
        print('parte', parte, 'frasi non capite:', [x['frase'] for x in non_capite], flush=True); sys.exit(4)
    asc.scrivi(os.path.join(uscita, f'cadute-{"r" if rifai else ""}{parte}.json'))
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
    # 25/12 (audit): presa accettabile a 0,94 al primo giro, un'altra presa; a 0,97 nessuna; alla seconda presa ci si ferma sempre
    assert not basta(True, True, 0.94, 1), 'presa a 0,94 accettata subito'
    assert not basta(True, True, 0.91, 1) and basta(True, True, 0.97, 1) and basta(True, True, 0.94, 2) and not basta(False, True, 0.99, 1)
    k = lambda rv, sm: scelta(sm, True, True, True, rv, 0.0)   # secondo tentativo: peggiore o pari resta la prima, anche se somiglia di piu
    assert not sostituisce(k(0.91, 0.7), k(0.94, 0.6), True, True, 0.91, 0.94) and not sostituisce(k(0.94, 0.7), k(0.94, 0.6), True, True, 0.94, 0.94)
    assert sostituisce(k(1.0, 0.6), k(0.94, 0.6), True, True, 1.0, 0.94) and not sostituisce(k(1.0, 0.6), k(0.94, 0.6), True, False, 1.0, 0.94)
    assert sostituisce(k(0.94, 0.7), k(0.94, 0.6), False, True, 0.94, 0.94)   # fuori dal secondo tentativo vale scelta(), come prima
    assert not basta(True, False, 0.99, 1) and basta(True, True, RV_COMODO, 1)
    # due prese accettabili, 0,91 e 0,95: scelta() tiene la 0,95 (tutto il resto uguale)
    assert scelta(0.6, True, True, True, 0.95, 0.0) > scelta(0.6, True, True, True, 0.91, 0.0)
    # 30/12: fra due prese con lo scatto la meno sporca, anche se riletta peggio; fra due pulite l ordine di sempre, lo scatto solo a parita
    assert scelta(0.6, False, True, True, 0.95, 0.0, True, 1.0, 29.0) > scelta(0.6, False, True, True, 1.0, 0.0, True, 3.0, 31.0)
    assert scelta(0.6, True, True, True, 0.95, 0.0, True, 0.0, 27.0) > scelta(0.6, True, True, True, 0.91, 0.0, True, 0.0, 12.0)
    assert scelta(0.6, True, True, True, 0.95, 0.0, True, 0.0, 12.0) > scelta(0.6, True, True, True, 0.95, 0.0, True, 0.0, 27.0)
    prova_raccolta()
    print('prova di voce_tutorial: ok (nessun nome di except usato da funzioni annidate; presa in piu sotto 0,96)', flush=True)


if __name__ == '__main__' and sys.argv[1:] == ['--prova']:
    prova()
elif __name__ == '__main__':
    main(sys.argv[1], int(sys.argv[2]), int(sys.argv[3]), sys.argv[4], sys.argv[5])
