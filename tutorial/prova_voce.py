"""Collaudo del job della voce dei video lunghi senza modelli (24/12, audit: NameError di CM in produzione nel run 51505670945,
la prova di prima non passava da main). Esegue davvero voce_tutorial.main su cinque frasi con modelli finti: la generazione
V.genera e sostituita da prese sintetiche (tono con pause, la prima presa della frase 1 con il fondo sporco), tutto il resto e
quello vero (scelta delle prese, piatto_frase, fondo_presa, presa_ok, file e voti). Servono ffmpeg, numpy e librosa.
  python3 tutorial/prova_voce.py [percorso di voce_tutorial.py]"""
import sys, os, json, types, tempfile, subprocess, importlib.util, io, contextlib
sys.path.insert(0, 'video'); sys.path.insert(0, 'tutorial')
import voce as V

# modelli finti: nessun peso scaricato
for nome, attr in (('chatterbox', {}), ('chatterbox.mtl_tts', {'ChatterboxMultilingualTTS': types.SimpleNamespace(from_pretrained=lambda **k: types.SimpleNamespace(sr=24000))}),
                   ('faster_whisper', {'WhisperModel': lambda *a, **k: None}), ('somiglianza', {'somiglianza': lambda f: 0.6})):
    sys.modules[nome] = types.SimpleNamespace(**attr)

d = tempfile.mkdtemp(); prese = []
# frasi della prova (24/12, rifacimenti dentro il job della voce): per ognuna come escono le prese, giro dopo giro
PRIMA, SECONDA, TERZA, QUARTA, QUINTA, SESTA = ('Prima frase di prova.', 'Seconda frase riletta male una volta.', 'Terza frase mai capita.',
                                                'Quarta frase della giuntura.', 'Quinta frase al limite.', 'Sesta frase della durata.')
# 30/12: scatto a meta nella prima presa, a 40 ms dalla fine (dove lo lascia TAGLIO) in tutte, a meta in tutte
META, BORDO, ROTTA = 'Frase con lo scatto a meta.', 'Frase con lo scatto sul bordo.', 'Frase sempre con lo scatto.'
giri = {}   # testo -> prese gia fatte
# secondo tentativo per la rilettura (25/12, audit): per ogni giro (voto di genera, rilettura), l ultimo si ripete; la prima
# presa dura 3 s, le altre 4. Poi i secondi della presa tenuta e i giri attesi (0 = GIRI)
MARGINE = {'Frase con la seconda peggiore.': (((0.94, 0.94), (0.97, 0.91)), 3, 2), 'Frase con il minimo pari.': (((0.94, 0.94), (1.0, 0.94)), 3, 2),
           'Frase con la seconda migliore.': (((0.93, 0.91), (1.0, 0.94)), 4, 2), 'Frase comoda.': (((0.97, 0.96), (1.0, 1.0)), 3, 1),
           'Frase sotto soglia alla rilettura.': (((0.97, 0.89),), 3, 0)}


def voti(t, k): return MARGINE[t][0][min(k, len(MARGINE[t][0])) - 1]   # k = prese gia fatte, da 1


def presa(sporca, hz=220, sec=3, click=None):
    f = os.path.join(d, f'presa-{len(prese)}.wav'); prese.append(sporca)
    voce = f"0.9*sin(2*PI*{hz}*t)*lt(mod(t\\,1.0)\\,0.7)"   # 0,7 s di tono e 0,3 s di pausa; rumore sporco a circa -38 dB, sotto la soglia di silenzio (voce - 30 dB) e sopra -44
    rumore = "+0.044*(random(0)-0.5)" if sporca else "+0.0005*(random(0)-0.5)"
    if click: rumore += f'+0.3*between(t\\,{click}\\,{click + 0.00003})'   # 30/12: scatto di un campione o due in una pausa
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'lavfi', '-i', f"aevalsrc='{voce}{rumore}':s=48000:d={sec}", '-c:a', 'pcm_s16le', f], check=True)
    return f


def genera(m, wm, testi, nome, solo=None, tentativi=3):
    t = testi[0]; k = giri.get(t, 0); giri[t] = k + 1
    # seconda: il caso vero di 51541037304 (frase 12), genera 0,93 e finale 0,81 al primo giro; quinta: solo il voto di genera al limite
    V.FRASI.append({'voto': voti(t, k + 1)[0] if t in MARGINE else 0.93 if t in (SECONDA, QUINTA) and k == 0 else 1.0})
    if t in MARGINE: return [presa(False, sec=3 if k == 0 else 4)]
    if t == META: return [presa(False, click=1.85 if k == 0 else None)]
    if t == BORDO: return [presa(False, click=2.96)]
    if t == ROTTA: return [presa(False, click=1.85)]
    if t == SESTA: return [presa(False, sec=3 if k == 0 else 5)]   # la sesta: la prima presa dura 3 s contro i 5 di quella da sostituire
    if t == QUARTA: return [presa(False, 230 if k == 0 else 150)]   # la quarta: la prima presa salta di 7 st dalla vicina (150 Hz)
    return [presa(t == PRIMA and k == 0)]   # la prima presa della prima frase ha il fondo sporco


def rileggi(wm, p, testo):
    """Rilettura finta con la misura della finale: la seconda frase riletta male solo al primo giro, la terza sempre."""
    k = giri.get(testo, 0)
    if testo in MARGINE: return voti(testo, k)[1], testo
    if testo == TERZA: return 0.80, testo + ' parola sbagliata in piu'
    if testo == SECONDA and k == 1: return 0.81, testo + ' altro'
    return 1.0, testo


def esegui(vt, frasi, uscita, **env):
    cop = os.path.join(d, 'copione.json'); json.dump({'diz': [['team', 'tiim'], ['marketplace', 'marchetto'], ['lock-in', 'lochin']], 'dino': ['lock-in'], 'scene': [{'tipo': 'testo', 'frasi': frasi}]}, open(cop, 'w'))
    rif = os.path.join(d, 'rif.wav'); subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'lavfi', '-i', 'sine=f=200:d=2', rif], check=True)
    out = os.path.join(d, uscita); log = io.StringIO()
    for k in ('MIRE', 'RIFAI', 'DURATE'): os.environ.pop(k, None)
    os.environ['SCEGLI'] = '1'; os.environ.update(env)
    with contextlib.redirect_stdout(log): vt.main(cop, 0, 1, rif, out)
    t = log.getvalue(); print(t, end=''); return out, t


def main(percorso):
    V.genera = genera
    spec = importlib.util.spec_from_file_location('voce_tutorial_prova', percorso); vt = importlib.util.module_from_spec(spec); spec.loader.exec_module(vt)
    vt.rileggi = rileggi
    # la quarta frase mira a 150 Hz all inizio (fine della frase prima, che resta): come la scrive il job audio
    out, t = esegui(vt, [PRIMA, SECONDA, TERZA, QUARTA, QUINTA], 'uscita', MIRE='4:150.0:-')
    assert all(os.path.exists(os.path.join(out, f'f-{i}.wav')) for i in range(5)), os.listdir(out)
    assert json.load(open(os.path.join(out, 'voti-0.json'))) == {'0': 1.0, '1': 1.0, '2': 1.0, '3': 1.0, '4': 1.0}
    # presa sporca: si rifa (23/12-24/12), la pulita della frase 1 e quella tenuta
    assert 'frase 1 giro 2' in t and 'frase 1 giro 3' not in t, 'la presa sporca si rifa una volta'
    assert prese[:2] == [True, False]
    assert vt.fondo_presa(os.path.join(out, 'f-0.wav')) <= vt.FONDO_MAX
    # rilettura con la misura della finale sotto 0,90 al primo giro: si rifa, al secondo passa e ci si ferma
    assert 'voto 0.93 riletta 0.81' in t.split('frase 2 giro 1:')[1].split('\n')[0], 'rilettura della finale non fatta'
    assert 'frase 2 giro 2' in t and 'frase 2 giro 3' not in t, 'frase riletta male: un secondo giro e basta'
    # mai capita: tutti i giri, poi tenuta la migliore con l avviso in soli numeri (niente testo nel log)
    assert f'frase 3 giro {vt.GIRI}' in t and f'frase 3 giro {vt.GIRI + 1}' not in t, 'la frase mai capita fa tutti i giri e non oltre'
    assert 'AVVISO: frase 3 incerta in tutte le prese: voto 1.00, riletta 0.80 (parole in piu 4, mancanti 0, diverse 0)' in t, t
    assert 'parola sbagliata' not in t and 'Terza frase' not in t, 'testo nel log'
    # giuntura: la prima presa salta di 7 st dalla mira, la seconda si attacca e vince
    assert 'frase 4 giro 2' in t and 'frase 4 giro 3' not in t, 'giuntura: un secondo giro e basta'
    assert float(t.split('frase 4 giro 1:')[1].split('giuntura ')[1].split(' st')[0]) > 4 and float(t.split('frase 4 giro 2:')[1].split('giuntura ')[1].split(' st')[0]) <= 1
    import giunture as G
    assert abs(G.bordi_file(os.path.join(out, 'f-3.wav'))[0] - 150) < 6, 'tenuta la presa che non si attacca'
    # voto di genera al limite (0,93) con la rilettura a posto: si rifa lo stesso
    assert 'frase 5 giro 2' in t and 'frase 5 giro 3' not in t, 'voto di genera sotto RV_COMODO: un secondo tentativo'
    # 24/12: il dizionario del copione vale (team) ma non cambia le scelte di Dino (marketplace): prima il copione era ignorato
    D = dict(V.DIZ); assert D['team'] == 'tiim', 'dizionario del copione ignorato'
    assert D['marketplace'] == V.SCELTE['marketplace'], 'scelta di Dino cambiata dal copione'
    assert D['lock-in'] == 'lochin', 'conferma a mano di Dino (dino) ignorata'   # 24/12
    assert 'parte 0: giri medi 2.8, massimi 6, giri in piu 8' in t, 'statistiche dei giri della parte'
    # riparazione (job audio): la presa che cambia la durata oltre la tolleranza si rifa, quella che la tiene vince
    giri.clear()
    out, t = esegui(vt, [SESTA], 'uscita-durata', DURATE='1:5.00')
    assert 'durata 3.00 s (prima 5.00)' in t and 'frase 1 giro 2' in t and 'frase 1 giro 3' not in t, t
    import soundfile as sf
    assert abs(sf.info(os.path.join(out, 'f-0.wav')).duration - 5) < 0.05, 'tenuta la presa che cambia la durata'
    assert vt.durata_ok(5.4, 5.0) and not vt.durata_ok(5.9, 5.0) and vt.durata_ok(9.0, 8.0) and not vt.durata_ok(9.3, 8.0)
    # 30/12: lo scatto si vede gia qui, con la misura del mix: a meta la presa si rifa, sul bordo si ricuce senza rifarla, sempre rotta fa tutti i giri
    import controllo_mix as CM
    giri.clear(); out, t = esegui(vt, [META, BORDO, ROTTA], 'uscita-scatti')
    assert 'frase 1 giro 2:' in t and 'frase 1 giro 3:' not in t and 'frase 2 giro 2:' not in t and f'frase 3 giro {vt.GIRI}:' in t, t
    assert 'ricucito coda' in t and 'AVVISO: frase 3' in t, t
    mis = [CM.scatti_presa(os.path.join(out, f'f-{i}.wav'))['corpo'][0] for i in range(3)]; assert max(mis[:2]) <= CM.SCATTO_PRESA < CM.SCATTO_MAX < mis[2], mis
    # 30/12: lo scatto non toglie giri a una frase capita male che viene dopo. Con 5 giri in piu per la parte la mai capita li ha tutti, come
    # senza la misura nuova; quella con lo scatto si riprende per ultima e resta la sua presa
    giri.clear(); prima, vt.GIRI_EXTRA_MAX = vt.GIRI_EXTRA_MAX, 5
    out, t = esegui(vt, [ROTTA, TERZA], 'uscita-conto'); vt.GIRI_EXTRA_MAX = prima
    assert f'frase 2 giro {vt.GIRI}:' in t, 'lo scatto ha tolto giri alla frase capita male'
    assert 'frase 1 giro 2:' not in t and 'frase 1: tetto dei rifacimenti' in t and t.index('frase 1: tetto') > t.index(f'frase 2 giro {vt.GIRI}:'), t
    assert os.path.exists(os.path.join(out, 'f-0.wav')) and json.load(open(os.path.join(out, 'voti-0.json'))) == {'0': 1.0, '1': 1.0}
    # secondo tentativo sotto RV_COMODO: uno solo, tenuto solo se il minimo dei due voti e davvero piu alto; sotto 0,90 fino a GIRI
    giri.clear(); out, t = esegui(vt, list(MARGINE), 'uscita-margine')
    for i, (_, sec, n) in enumerate(MARGINE.values()):
        n = n or vt.GIRI
        assert abs(sf.info(os.path.join(out, f'f-{i}.wav')).duration - sec) < 0.05, f'margine, frase {i + 1}: tenuta la presa sbagliata'
        assert f'frase {i + 1} giro {n}:' in t and f'frase {i + 1} giro {n + 1}:' not in t, f'margine, frase {i + 1}: giri diversi da {n}'
    # tetto dei rifacimenti della parte: con 2 giri in piu la frase mai capita si ferma al terzo, mai un giro infinito
    giri.clear(); vt.GIRI_EXTRA_MAX = 2
    out, t = esegui(vt, [TERZA], 'uscita-tetto')
    assert 'frase 1 giro 3' in t and 'frase 1 giro 4' not in t and 'tetto dei rifacimenti della parte (2 giri in piu' in t, t
    assert json.load(open(os.path.join(out, 'voti-0.json'))) == {'0': 1.0}
    assert vt.puo_rifare(0, 0) and not vt.puo_rifare(vt.GIRI_EXTRA_MAX, 0) and not vt.puo_rifare(0, vt.MINUTI_EXTRA * 60)
    # presa che passa tutto ma con somiglianza fra 0,48 e 0,56 (video-tutorial): al massimo GIRI_SOLO_SM giri, fuori dal tetto
    giri.clear(); sys.modules['somiglianza'].somiglianza = lambda f: 0.50
    out, t = esegui(vt, [QUINTA + ' Bis.'], 'uscita-somiglianza')
    sys.modules['somiglianza'].somiglianza = lambda f: 0.6
    assert f'frase 1 giro {vt.GIRI_SOLO_SM}' in t and f'frase 1 giro {vt.GIRI_SOLO_SM + 1}' not in t and 'giri in piu 0' in t, t
    # tetto dei minuti con un orologio finto che scade dopo la prima presa (audit): nessun giro in piu, presa tenuta, voti scritti
    class Orologio:
        n = 0
        def time(self): self.n += 1; return 0.0 if self.n == 1 else (vt.MINUTI_EXTRA + 1) * 60.0
    giri.clear(); vt.GIRI_EXTRA_MAX = 10; vt.time = Orologio()
    out, t = esegui(vt, [TERZA], 'uscita-orologio')
    assert 'frase 1 giro 2' not in t and f'tetto dei rifacimenti della parte (0 giri in piu, {vt.MINUTI_EXTRA + 1} minuti)' in t, t
    assert json.load(open(os.path.join(out, 'voti-0.json'))) == {'0': 1.0} and 'parte 0: giri medi 1.0, massimi 1, giri in piu 0' in t
    print('prova del job della voce: ok', flush=True)


if __name__ == '__main__':
    main(sys.argv[1] if len(sys.argv) > 1 else 'tutorial/voce_tutorial.py')
